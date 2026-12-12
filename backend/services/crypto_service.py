"""Encrypts OAuth tokens before they are stored. Key = TOKEN_ENCRYPTION_KEY or JWT_SECRET_KEY."""
import base64
import hashlib
import os

from cryptography.fernet import Fernet, InvalidToken

PREFIX = "enc:"


def _fernet() -> Fernet:
    secret = os.getenv("TOKEN_ENCRYPTION_KEY") or os.getenv("JWT_SECRET_KEY") or ""
    key = base64.urlsafe_b64encode(hashlib.sha256(secret.encode()).digest())
    return Fernet(key)


def encrypt(value: str | None) -> str | None:
    if not value or value.startswith(PREFIX):
        return value
    return PREFIX + _fernet().encrypt(value.encode()).decode()


def decrypt(value: str | None) -> str | None:
    """Plain (legacy) values are returned as-is so old rows keep working."""
    if not value or not value.startswith(PREFIX):
        return value
    try:
        return _fernet().decrypt(value[len(PREFIX):].encode()).decode()
    except InvalidToken:
        return None
