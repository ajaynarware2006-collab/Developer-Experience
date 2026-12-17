import os
import secrets
from urllib.parse import quote, urlencode

import requests
from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse

from backend.repositories.user_repository import (
    create_user, get_user_by_email, get_user_by_github_id, get_user_by_google_id,
    update_github_data, update_google_data,
)
from backend.schemas.user import UserCreate
from backend.services import signup_service
from backend.services.jwt_service import create_access_token, verify_state_token

load_dotenv()

router = APIRouter(prefix="/devxp", tags=["Authentication"])

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "0") == "1"

GITHUB_CLIENT_ID = os.getenv("GITHUB_CLIENT_ID")
GITHUB_CLIENT_SECRET = os.getenv("GITHUB_CLIENT_SECRET")
GITHUB_REDIRECT_URI = os.getenv("GITHUB_REDIRECT_URI", "http://localhost:8000/devxp/auth/github/callback")
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
GOOGLE_REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI", "http://localhost:8000/devxp/auth/google/callback")


# ---------------------------------------------------------------- helpers
def _fail(message: str) -> RedirectResponse:
    """OAuth errors go back to the login page instead of showing raw JSON in the browser."""
    return RedirectResponse(f"{FRONTEND_URL}/login?error={quote(message)}", status_code=302)


def _logged_in(user_id: int) -> RedirectResponse:
    token = create_access_token(user_id)
    # token travels in the URL *fragment*: it never reaches server logs / referrers
    return RedirectResponse(f"{FRONTEND_URL}/auth/callback#token={token}", status_code=302)


def github_authorize_url(state: str) -> str:
    if not GITHUB_CLIENT_ID:
        raise HTTPException(500, "GITHUB_CLIENT_ID is not configured in backend/.env")
    return "https://github.com/login/oauth/authorize?" + urlencode({
        "client_id": GITHUB_CLIENT_ID, "redirect_uri": GITHUB_REDIRECT_URI,
        "scope": "read:user user:email", "state": state,
    })


def _github_identity(code: str) -> dict:
    token_res = requests.post(
        "https://github.com/login/oauth/access_token", headers={"Accept": "application/json"}, timeout=15,
        data={"client_id": GITHUB_CLIENT_ID, "client_secret": GITHUB_CLIENT_SECRET, "code": code,
              "redirect_uri": GITHUB_REDIRECT_URI})
    token = token_res.json().get("access_token") if token_res.status_code == 200 else None
    if not token:
        raise ValueError("GitHub did not accept the login code. Please try again.")
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    user_res = requests.get("https://api.github.com/user", headers=headers, timeout=15)
    if user_res.status_code != 200:
        raise ValueError("Could not read your GitHub profile.")
    gh = user_res.json()
    email = None
    emails_res = requests.get("https://api.github.com/user/emails", headers=headers, timeout=15)
    if emails_res.status_code == 200:
        verified = [e for e in emails_res.json() if e.get("verified")]
        verified.sort(key=lambda e: not e.get("primary"))
        email = verified[0]["email"] if verified else None
    return {"id": str(gh["id"]), "login": gh["login"], "name": gh.get("name") or gh["login"],
            "avatar": gh.get("avatar_url"), "email": email.strip().lower() if email else None, "token": token}


# ---------------------------------------------------------------- signup
@router.post("/signup")
def signup_user(data: UserCreate):
    """Does NOT create the account yet: it e-mails a code and keeps a pending sign-up. The account is created on /verifycode."""
    try:
        signup_service.start_signup(data.name, data.email, data.password)
    except signup_service.SignupError as error:
        raise HTTPException(error.status, str(error))
    return {"pending": True, "email": data.email.strip().lower(), "message": "We sent a 6-digit code to your email. Your account is created once you verify it."}


# ---------------------------------------------------------------- github
@router.get("/auth/github")
def github_login():
    state = secrets.token_urlsafe(32)
    response = RedirectResponse(github_authorize_url(state), status_code=302)
    response.set_cookie("github_oauth_state", state, httponly=True, secure=COOKIE_SECURE, samesite="lax", max_age=600, path="/")
    return response


@router.get("/auth/github/callback")
def github_callback(request: Request, code: str | None = None, state: str | None = None, error: str | None = None):
    if error or not code or not state:
        return _fail("GitHub login was cancelled.")
    connect = verify_state_token(state, "github_connect")
    if connect is None:
        saved = request.cookies.get("github_oauth_state")
        if not saved or not secrets.compare_digest(saved, state):
            return _fail("Invalid GitHub OAuth state. Use the same host (localhost OR 127.0.0.1) for the app, the API and GITHUB_REDIRECT_URI.")
    try:
        gh = _github_identity(code)
    except (ValueError, requests.RequestException) as e:
        return _fail(str(e))

    # ---- logged-in user connecting GitHub
    if connect is not None:
        uid = int(connect["uid"])
        owner = get_user_by_github_id(gh["id"])
        if owner and owner.id != uid:
            return RedirectResponse(f"{FRONTEND_URL}/app/integrations?error={quote('That GitHub account is already linked to another DevXP user.')}", status_code=302)
        update_github_data(uid, gh["id"], gh["login"], gh["avatar"], gh["token"])
        return RedirectResponse(f"{FRONTEND_URL}/app/integrations?connected=github", status_code=302)

    # ---- login / sign-up with GitHub
    user = get_user_by_github_id(gh["id"])
    if user:
        user = update_github_data(user.id, gh["id"], gh["login"], gh["avatar"], gh["token"])
    else:
        if not gh["email"]:
            return _fail("Your GitHub account has no verified email. Verify one on GitHub and try again.")
        existing = get_user_by_email(gh["email"])
        if existing:
            user = update_github_data(existing.id, gh["id"], gh["login"], gh["avatar"], gh["token"], claim=True)
        else:
            user = create_user(name=gh["name"], email=gh["email"], password=secrets.token_urlsafe(32), github_id=gh["id"],
                               github_username=gh["login"], github_avatar_url=gh["avatar"], github_access_token=gh["token"],
                               email_verified=True)
    response = _logged_in(user.id)
    response.delete_cookie("github_oauth_state", path="/")
    return response


# ---------------------------------------------------------------- google
@router.get("/auth/google")
def google_login():
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(500, "GOOGLE_CLIENT_ID is not configured in backend/.env")
    state = secrets.token_urlsafe(32)
    url = "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode({
        "client_id": GOOGLE_CLIENT_ID, "redirect_uri": GOOGLE_REDIRECT_URI, "response_type": "code",
        "scope": "openid email profile", "access_type": "online", "state": state, "prompt": "select_account"})
    response = RedirectResponse(url, status_code=302)
    response.set_cookie("google_oauth_state", state, httponly=True, secure=COOKIE_SECURE, samesite="lax", max_age=600, path="/")
    return response


@router.get("/auth/google/callback")
def google_callback(request: Request, code: str | None = None, state: str | None = None, error: str | None = None):
    if error or not code or not state:
        return _fail("Google login was cancelled.")
    saved = request.cookies.get("google_oauth_state")
    if not saved or not secrets.compare_digest(saved, state):
        return _fail("Invalid Google OAuth state. Use the same host (localhost OR 127.0.0.1) for the app, the API and GOOGLE_REDIRECT_URI.")
    try:
        token_res = requests.post("https://oauth2.googleapis.com/token", timeout=15, data={
            "client_id": GOOGLE_CLIENT_ID, "client_secret": GOOGLE_CLIENT_SECRET, "code": code,
            "redirect_uri": GOOGLE_REDIRECT_URI, "grant_type": "authorization_code"})
        access = token_res.json().get("access_token") if token_res.status_code == 200 else None
        if not access:
            return _fail("Google did not accept the login code. Please try again.")
        info_res = requests.get("https://www.googleapis.com/oauth2/v2/userinfo", headers={"Authorization": f"Bearer {access}"}, timeout=15)
    except requests.RequestException:
        return _fail("Could not reach Google. Check your internet connection.")
    if info_res.status_code != 200:
        return _fail("Could not read your Google profile.")
    g = info_res.json()
    gid, email = g.get("id"), (g.get("email") or "").strip().lower()
    if not gid or not email or not g.get("verified_email"):
        return _fail("Your Google email is missing or not verified.")

    user = get_user_by_google_id(gid)
    if not user:
        existing = get_user_by_email(email)
        if existing:
            user = update_google_data(existing.id, gid, g.get("picture"), claim=True)
        else:
            user = create_user(name=g.get("name") or email.split("@")[0], email=email, password=secrets.token_urlsafe(32),
                               google_id=gid, google_avatar_url=g.get("picture"), email_verified=True)
    response = _logged_in(user.id)
    response.delete_cookie("google_oauth_state", path="/")
    return response
