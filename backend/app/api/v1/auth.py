from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user
from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_csrf_token,
    generate_jti,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.database.session import get_db
from app.middleware.rate_limit import rate_limit_auth
from app.models.entities import AccessRequest, AuthenticationSession, PasswordResetToken, User
from app.repositories.access_request_repo import AccessRequestRepository
from app.repositories.session_repo import SessionRepository
from app.repositories.user_repo import UserRepository
from app.schemas.auth import (
    AccessRequestCreate,
    AccessRequestResponse,
    AuthUserResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    LoginResponse,
    ResetPasswordRequest,
)
from app.schemas.common import ApiMessage
from app.services.audit_service import AuditService
from app.services.serializers import serialize_auth_user

router = APIRouter(prefix="/auth", tags=["authentication"])


def _set_auth_cookies(
    response: Response,
    *,
    access_token: str,
    refresh_token: str,
    csrf_token: str,
    remember_me: bool,
) -> None:
    settings = get_settings()
    access_max_age = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    refresh_max_age = (settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400) if remember_me else None

    response.set_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=access_max_age,
        path="/",
    )
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=refresh_max_age,
        path="/",
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=access_max_age,
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    settings = get_settings()
    for name in (settings.ACCESS_COOKIE_NAME, settings.REFRESH_COOKIE_NAME, settings.CSRF_COOKIE_NAME):
        response.delete_cookie(key=name, path="/")


@router.post("/login", response_model=LoginResponse, dependencies=[Depends(rate_limit_auth)])
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> LoginResponse:
    settings = get_settings()
    user_repo = UserRepository(db)
    audit = AuditService(db)
    ip = get_client_ip(request)

    user = user_repo.get_by_email(payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        audit.record(
            action="auth.login_failed",
            resource_type="authentication",
            resource_id=payload.email.lower(),
            ip_address=ip,
            metadata={"reason": "invalid_credentials"},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if user.status != "active":
        audit.record(
            action="auth.login_blocked",
            resource_type="user",
            resource_id=str(user.id),
            actor_user_id=user.id,
            ip_address=ip,
            metadata={"status": user.status},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is currently {user.status}. Contact your administrator.",
        )

    session_jti = generate_jti()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    SessionRepository(db).create(
        AuthenticationSession(
            user_id=user.id,
            token_identifier=session_jti,
            expires_at=expires_at,
        )
    )

    hospital_id_str = str(user.hospital_id) if user.hospital_id else None
    access_token = create_access_token(
        user_id=str(user.id),
        role=user.role,
        hospital_id=hospital_id_str,
        session_jti=session_jti,
    )
    refresh_token = create_refresh_token(
        user_id=str(user.id),
        role=user.role,
        hospital_id=hospital_id_str,
        session_jti=session_jti,
    )
    csrf_token = generate_csrf_token()

    _set_auth_cookies(
        response,
        access_token=access_token,
        refresh_token=refresh_token,
        csrf_token=csrf_token,
        remember_me=payload.remember_me,
    )

    audit.record(
        action="auth.login",
        resource_type="authentication",
        resource_id=str(user.id),
        actor_user_id=user.id,
        ip_address=ip,
        metadata={"role": user.role},
    )
    db.commit()

    return LoginResponse(user=serialize_auth_user(user), csrf_token=csrf_token)


@router.post("/refresh", response_model=LoginResponse)
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> LoginResponse:
    settings = get_settings()
    refresh_token = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    if not refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token missing")

    try:
        payload = decode_token(refresh_token)
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    if payload.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    session_jti = payload.get("jti")
    session = SessionRepository(db).get_by_identifier(session_jti) if session_jti else None
    now = datetime.now(timezone.utc)
    if session is None or session.revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session revoked")
    expires = session.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires < now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired")

    user = UserRepository(db).get_by_id(session.user_id)
    if user is None or user.status != "active":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User unavailable")

    hospital_id_str = str(user.hospital_id) if user.hospital_id else None
    new_access = create_access_token(
        user_id=str(user.id),
        role=user.role,
        hospital_id=hospital_id_str,
        session_jti=session.token_identifier,
    )
    csrf_token = generate_csrf_token()
    _set_auth_cookies(
        response,
        access_token=new_access,
        refresh_token=refresh_token,
        csrf_token=csrf_token,
        remember_me=True,
    )
    return LoginResponse(user=serialize_auth_user(user), csrf_token=csrf_token, message="Refreshed")


@router.post("/logout", response_model=ApiMessage)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ApiMessage:
    session_jti = getattr(request.state, "session_jti", None)
    if session_jti:
        SessionRepository(db).revoke_by_identifier(session_jti)
    AuditService(db).record(
        action="auth.logout",
        resource_type="authentication",
        resource_id=str(current_user.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    _clear_auth_cookies(response)
    return ApiMessage(message="Logged out successfully")


@router.get("/me", response_model=AuthUserResponse)
def get_me(current_user: User = Depends(get_current_user)) -> AuthUserResponse:
    return serialize_auth_user(current_user)


@router.post(
    "/request-access",
    response_model=AccessRequestResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_auth)],
)
def request_access(
    payload: AccessRequestCreate,
    request: Request,
    db: Session = Depends(get_db),
) -> AccessRequestResponse:
    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match",
        )

    user_repo = UserRepository(db)
    req_repo = AccessRequestRepository(db)

    if user_repo.get_by_email(payload.email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    if req_repo.get_pending_by_email(payload.email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A pending access request already exists for this email",
        )

    created = req_repo.create(
        AccessRequest(
            full_name=payload.full_name.strip(),
            email=payload.email.strip().lower(),
            password_hash=hash_password(payload.password),
            organization=payload.organization.strip(),
            requested_role=payload.requested_role.value,
            reason=payload.reason.strip(),
            status="pending",
        )
    )
    AuditService(db).record(
        action="access_request.submitted",
        resource_type="access_request",
        resource_id=str(created.id),
        ip_address=get_client_ip(request),
        metadata={"requested_role": created.requested_role, "organization": created.organization},
    )
    db.commit()
    db.refresh(created)
    return AccessRequestResponse.model_validate(created)


@router.post(
    "/forgot-password",
    response_model=ForgotPasswordResponse,
    dependencies=[Depends(rate_limit_auth)],
)
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ForgotPasswordResponse:
    settings = get_settings()
    user = UserRepository(db).get_by_email(payload.email)
    dev_token: str | None = None

    if user and user.status == "active":
        raw_token, token_digest = generate_reset_token()
        expires_at = datetime.now(timezone.utc) + timedelta(
            minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES
        )
        SessionRepository(db).create_reset_token(
            PasswordResetToken(
                user_id=user.id,
                token_hash=token_digest,
                expires_at=expires_at,
            )
        )
        AuditService(db).record(
            action="auth.password_reset_requested",
            resource_type="user",
            resource_id=str(user.id),
            actor_user_id=user.id,
            ip_address=get_client_ip(request),
        )
        db.commit()
        if settings.APP_ENV == "development":
            dev_token = raw_token

    return ForgotPasswordResponse(
        message="If an active account matches that email, password reset instructions have been issued.",
        dev_reset_token=dev_token,
    )


@router.post(
    "/reset-password",
    response_model=ApiMessage,
    dependencies=[Depends(rate_limit_auth)],
)
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ApiMessage:
    if payload.new_password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match",
        )

    session_repo = SessionRepository(db)
    token_record = session_repo.get_valid_reset_token(hash_reset_token(payload.token))
    if token_record is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token",
        )

    user = UserRepository(db).get_by_id(token_record.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    user.password_hash = hash_password(payload.new_password)
    token_record.used_at = datetime.now(timezone.utc)
    session_repo.revoke_all_for_user(user.id)

    AuditService(db).record(
        action="auth.password_reset_completed",
        resource_type="user",
        resource_id=str(user.id),
        actor_user_id=user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    return ApiMessage(message="Password has been reset successfully. Please sign in.")
