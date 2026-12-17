"""Sign-up with verify-first semantics.

signup  -> stores a PendingSignup (name, e-mail, bcrypt hash, hashed 6-digit code) and e-mails the code.
verify  -> only when the code is correct is the real User row created (already email_verified) and the pending row deleted.
An unverified sign-up therefore never becomes an account. Accounts created by older versions that are still
unverified keep working through the same endpoints (legacy path)."""
import hashlib
import os
import secrets
from datetime import timedelta

from sqlalchemy import delete, select

from backend.database.connection import SessionLocal
from backend.models.pending_signup import PendingSignup
from backend.models.user import User
from backend.repositories.user_repository import create_user, get_user_by_email, hash_password
from backend.services import email_service
from backend.services.timeutil import utcnow

CODE_MINUTES = 10
MAX_ATTEMPTS = 5
RESEND_COOLDOWN = 45          # seconds
MAX_SENDS_PER_HOUR = 5
PENDING_TTL_HOURS = 24


class SignupError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def _code() -> str:
    return str(secrets.randbelow(900000) + 100000)


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def _deliver(email: str, code: str) -> None:
    if os.getenv("DEV_PRINT_CODES") == "1":  # local testing without SMTP
        print(f"[DEV] verification code for {email}: {code}", flush=True)
        return
    email_service.send_verification_code(email, code)


def start_signup(name: str, email: str, password: str) -> None:
    email = email.strip().lower()
    if len(password) < 8:
        raise SignupError("Password must be at least 8 characters.", 422)
    if get_user_by_email(email) is not None:
        raise SignupError("An account with this email already exists. Try logging in.", 409)
    code, now = _code(), utcnow()
    with SessionLocal() as db:
        db.execute(delete(PendingSignup).where(PendingSignup.created_at < now - timedelta(hours=PENDING_TTL_HOURS)))
        row = db.scalar(select(PendingSignup).where(PendingSignup.email == email))
        if row is not None:  # same e-mail signing up again: refresh the details, respect the send limits
            if (now - row.last_sent_at).total_seconds() < RESEND_COOLDOWN:
                raise SignupError("A code was just sent. Please wait a moment before trying again.", 429)
            if now - row.window_start > timedelta(hours=1):
                row.window_start, row.sends_in_window = now, 0
            if row.sends_in_window >= MAX_SENDS_PER_HOUR:
                raise SignupError("Too many attempts for this email. Try again in an hour.", 429)
            row.sends_in_window += 1
        else:
            row = PendingSignup(email=email, sends_in_window=1, window_start=now, created_at=now)
            db.add(row)
        row.name, row.password_hash = name.strip()[:120], hash_password(password)
        row.code_hash, row.code_expires_at, row.attempts, row.last_sent_at = _hash(code), now + timedelta(minutes=CODE_MINUTES), 0, now
        db.commit()
    try:
        _deliver(email, code)
    except Exception as error:  # nothing was delivered, so nothing should be saved
        with SessionLocal() as db:
            db.execute(delete(PendingSignup).where(PendingSignup.email == email))
            db.commit()
        raise SignupError(f"Could not send the verification email ({error}). Check SMTP_EMAIL / SMTP_PASSWORD in backend/.env", 502)


def resend(email: str) -> None:
    email = email.strip().lower()
    now = utcnow()
    with SessionLocal() as db:
        row = db.scalar(select(PendingSignup).where(PendingSignup.email == email))
        if row is not None:
            if (now - row.last_sent_at).total_seconds() < RESEND_COOLDOWN:
                raise SignupError("Please wait a little before requesting another code.", 429)
            if now - row.window_start > timedelta(hours=1):
                row.window_start, row.sends_in_window = now, 0
            if row.sends_in_window >= MAX_SENDS_PER_HOUR:
                raise SignupError("Too many codes requested. Try again in an hour.", 429)
            code = _code()
            row.code_hash, row.code_expires_at, row.attempts, row.last_sent_at = _hash(code), now + timedelta(minutes=CODE_MINUTES), 0, now
            row.sends_in_window += 1
            db.commit()
        else:
            row = None
    if row is not None:
        try:
            _deliver(email, code)
        except Exception as error:
            raise SignupError(f"Could not send the email ({error}).", 502)
        return
    # legacy: an older unverified account
    user = get_user_by_email(email)
    if user is None or user.email_verified:
        raise SignupError("No pending sign-up for this email. Please sign up again.", 404)
    from backend.services.verification_service import VerificationError, create_email_verification
    try:
        _, code = create_email_verification(user.id, email)
    except VerificationError as error:
        raise SignupError(str(error), error.status)
    try:
        _deliver(email, code)
    except Exception as error:
        raise SignupError(f"Could not send the email ({error}).", 502)


def verify(email: str, entered: str) -> tuple[bool, str, int | None]:
    """Returns (success, message, user_id). On success the account exists and is verified."""
    email, entered, now = email.strip().lower(), entered.strip(), utcnow()
    with SessionLocal() as db:
        row = db.scalar(select(PendingSignup).where(PendingSignup.email == email))
        if row is not None:
            if row.attempts >= MAX_ATTEMPTS:
                return False, "Too many wrong attempts. Request a new code.", None
            if now > row.code_expires_at:
                return False, "This code has expired. Request a new one.", None
            if not secrets.compare_digest(_hash(entered), row.code_hash):
                row.attempts += 1
                db.commit()
                return False, "Invalid verification code.", None
            name, pw_hash = row.name, row.password_hash
            db.delete(row)
            db.commit()
        else:
            row = None
    if row is not None:
        if get_user_by_email(email) is not None:  # created meanwhile (e.g. via Google); just continue
            return False, "An account with this email already exists. Please log in.", None
        user = create_user(name=name, email=email, password="x", email_verified=True)
        with SessionLocal() as db:
            u = db.get(User, user.id)
            u.password_hash = pw_hash  # keep the hash the user chose at sign-up
            db.commit()
        return True, "Email verified. Your account is ready.", user.id
    # legacy path
    user = get_user_by_email(email)
    if user is None:
        return False, "No pending sign-up for this email. Please sign up again.", None
    if user.email_verified:
        return False, "Email is already verified. Please log in.", None
    from backend.services.verification_service import verify_email_code
    ok, msg = verify_email_code(user.id, entered)
    return ok, msg, user.id if ok else None
