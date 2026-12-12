import secrets

import bcrypt
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from backend.database.connection import SessionLocal
from backend.models.user import User
from backend.services.crypto_service import decrypt, encrypt


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _one(**filters):
    with SessionLocal() as db:
        return db.scalar(select(User).filter_by(**filters))


def get_user_by_email(email: str):
    return _one(email=email.strip().lower())


def get_user_by_github_id(github_id: str):
    return _one(github_id=github_id)


def get_user_by_google_id(google_id: str):
    return _one(google_id=google_id)


def get_user_by_id(user_id: int):
    return _one(id=user_id)


def get_github_token(user: User) -> str | None:
    return decrypt(user.github_access_token)


def create_user(
    name: str,
    email: str,
    password: str,
    github_id: str | None = None,
    github_username: str | None = None,
    github_avatar_url: str | None = None,
    github_access_token: str | None = None,
    google_id: str | None = None,
    google_avatar_url: str | None = None,
    email_verified: bool = False,
):
    with SessionLocal() as db:
        user = User(
            name=name.strip(),
            email=email.strip().lower(),
            password_hash=hash_password(password),
            github_id=github_id,
            github_username=github_username,
            github_avatar_url=github_avatar_url,
            github_access_token=encrypt(github_access_token),
            google_id=google_id,
            google_avatar_url=google_avatar_url,
            email_verified=email_verified,
        )
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise ValueError("An account with this email already exists.")
        db.refresh(user)
        return user


def _claim_if_unverified(user: User) -> None:
    """The provider has verified this e-mail. If the account was never verified, someone may have
    pre-registered it with a password they control -> kill that password and mark verified."""
    if not user.email_verified:
        user.email_verified = True
        user.password_hash = hash_password(secrets.token_urlsafe(32))


def update_github_data(user_id: int, github_id: str, github_username: str,
                       github_avatar_url: str | None, github_access_token: str, claim: bool = False):
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is None:
            return None
        user.github_id = github_id
        user.github_username = github_username
        user.github_avatar_url = github_avatar_url
        user.github_access_token = encrypt(github_access_token)
        if claim:
            _claim_if_unverified(user)
        db.commit()
        db.refresh(user)
        return user


def clear_github_data(user_id: int):
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user:
            user.github_id = None
            user.github_username = None
            user.github_avatar_url = None
            user.github_access_token = None
            db.commit()


def update_google_data(user_id: int, google_id: str, google_avatar_url: str | None, claim: bool = False):
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is None:
            return None
        user.google_id = google_id
        user.google_avatar_url = google_avatar_url
        if claim:
            _claim_if_unverified(user)
        db.commit()
        db.refresh(user)
        return user


def update_user_name(user_id: int, name: str):
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is None:
            return None
        user.name = name.strip()
        db.commit()
        db.refresh(user)
        return user


def delete_user_by_id(user_id: int):
    with SessionLocal() as db:
        db.execute(delete(User).where(User.id == user_id))
        db.commit()
