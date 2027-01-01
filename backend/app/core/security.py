import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.core.config import get_settings

_ph = PasswordHasher()


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return _ph.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_token(
    *,
    subject: str,
    token_type: str,
    role: str,
    hospital_id: str | None,
    session_jti: str,
    expires_delta: timedelta,
) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "iss": "mednexus-ai",
        "sub": subject,
        "type": token_type,
        "role": role,
        "hospital_id": hospital_id,
        "jti": session_jti,
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_access_token(
    *,
    user_id: str,
    role: str,
    hospital_id: str | None,
    session_jti: str,
) -> str:
    settings = get_settings()
    return create_token(
        subject=user_id,
        token_type="access",
        role=role,
        hospital_id=hospital_id,
        session_jti=session_jti,
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    )


def create_refresh_token(
    *,
    user_id: str,
    role: str,
    hospital_id: str | None,
    session_jti: str,
) -> str:
    settings = get_settings()
    return create_token(
        subject=user_id,
        token_type="refresh",
        role=role,
        hospital_id=hospital_id,
        session_jti=session_jti,
        expires_delta=timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )


def decode_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    return jwt.decode(
        token,
        settings.SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
        issuer="mednexus-ai",
    )


def generate_jti() -> str:
    return str(uuid4())


def generate_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def generate_reset_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(32)
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return raw, digest


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
