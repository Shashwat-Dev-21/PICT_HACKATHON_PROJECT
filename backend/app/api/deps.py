from datetime import datetime, timezone
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.permissions import Role, role_has_permission
from app.core.security import decode_token
from app.database.session import SessionLocal, get_db
from app.models.entities import User
from app.repositories.session_repo import SessionRepository
from app.repositories.user_repo import UserRepository
from app.services.storage_service import StorageService

UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def get_storage_service() -> StorageService:
    return StorageService()


def get_session_factory():
    return SessionLocal


def get_client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    settings = get_settings()
    auth_header = request.headers.get("authorization")
    token: str | None = None
    used_cookie = False

    if auth_header and auth_header.lower().startswith("bearer "):
        token = auth_header.split(" ", 1)[1].strip()
    elif settings.ACCESS_COOKIE_NAME in request.cookies:
        token = request.cookies.get(settings.ACCESS_COOKIE_NAME)
        used_cookie = True

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    if used_cookie and request.method.upper() in UNSAFE_METHODS:
        csrf_cookie = request.cookies.get(settings.CSRF_COOKIE_NAME)
        csrf_header = request.headers.get("x-csrf-token")
        if not csrf_cookie or not csrf_header or csrf_cookie != csrf_header:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid or missing CSRF token",
            )

    try:
        payload = decode_token(token)
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        )

    if payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )

    session_jti = payload.get("jti")
    user_sub = payload.get("sub")
    if not session_jti or not user_sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token",
        )

    session_repo = SessionRepository(db)
    session = session_repo.get_by_identifier(session_jti)
    now = datetime.now(timezone.utc)
    if session is None or session.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been revoked",
        )
    expires_at = session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired",
        )

    try:
        user_uuid = UUID(user_sub)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid subject")

    user = UserRepository(db).get_by_id(user_uuid)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive or pending approval",
        )

    request.state.session_jti = session_jti
    return user


def require_permissions(*required_permissions: str):
    def dependency(current_user: User = Depends(get_current_user)) -> User:
        for perm in required_permissions:
            if not role_has_permission(current_user.role, perm):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Missing required permission: {perm}",
                )
        return current_user

    return dependency


def verify_hospital_scope(current_user: User, target_hospital_id: UUID) -> None:
    if current_user.role == Role.HOSPITAL.value:
        if current_user.hospital_id is None or current_user.hospital_id != target_hospital_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access restricted to your assigned hospital",
            )
