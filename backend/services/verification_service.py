import hashlib
import secrets
from datetime import datetime, timedelta

from backend.database.connection import SessionLocal
from backend.models.user import User
from backend.repositories.email_verification_repository import (
    count_since, create_verification, get_latest_verification, increment_attempts, mark_verified,
)

OTP_EXPIRATION_MINUTES = 10
MAX_ATTEMPTS = 5
RESEND_COOLDOWN_SECONDS = 45
MAX_CODES_PER_HOUR = 5


class VerificationError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def generate_verification_code() -> str:
    return str(secrets.randbelow(900000) + 100000)


def hash_code(code: str) -> str:
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


def create_email_verification(user_id: int, email: str):
    """Only for the e-mail the account was created with, only while unverified, and rate limited
    (this is what makes the 6-digit code impossible to brute force)."""
    with SessionLocal() as db:
        user = db.get(User, user_id)
    if user is None or user.email.lower() != email.strip().lower():
        raise VerificationError("Email does not match this account.", 400)
    if user.email_verified:
        raise VerificationError("Email is already verified.", 409)
    last = get_latest_verification(user_id)
    if last and datetime.now() - last.created_at < timedelta(seconds=RESEND_COOLDOWN_SECONDS):
        raise VerificationError("Please wait a little before requesting another code.", 429)
    if count_since(user_id, datetime.now() - timedelta(hours=1)) >= MAX_CODES_PER_HOUR:
        raise VerificationError("Too many codes requested. Try again in an hour.", 429)
    code = generate_verification_code()
    verification = create_verification(
        user_id=user_id, code_hash=hash_code(code),
        expires_at=datetime.now() + timedelta(minutes=OTP_EXPIRATION_MINUTES))
    return verification, code


def verify_email_code(user_id: int, entered_code: str):
    verification = get_latest_verification(user_id)
    if verification is None:
        return False, "No verification code found. Request a new one."
    if verification.verified_at is not None:
        return False, "Email is already verified."
    if verification.attempts >= MAX_ATTEMPTS:
        return False, "Too many wrong attempts. Request a new code."
    if datetime.now() > verification.expires_at:
        return False, "This code has expired. Request a new one."
    if hash_code(entered_code.strip()) != verification.code_hash:
        increment_attempts(verification.id)
        return False, "Invalid verification code."
    mark_verified(verification.id)
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is not None:
            user.email_verified = True
            db.commit()
    return True, "Email verified successfully."
