from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, require_permissions
from app.core.permissions import Permission
from app.core.security import hash_password, verify_password
from app.database.session import get_db
from app.models.entities import User
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.session_repo import SessionRepository
from app.repositories.user_repo import UserRepository
from app.schemas.common import PaginatedResponse
from app.schemas.user import UserCreate, UserResponse, UserStatusUpdate, UserUpdateMe
from app.services.audit_service import AuditService

router = APIRouter(prefix="/users", tags=["users"])


def _to_user_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        hospital_id=user.hospital_id,
        hospital_code=user.hospital.hospital_code if user.hospital else None,
        hospital_name=user.hospital.hospital_name if user.hospital else None,
        status=user.status,
        notification_preferences=user.notification_preferences or {},
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


@router.get("", response_model=PaginatedResponse[UserResponse])
def list_users(
    search: str | None = Query(default=None),
    role: str | None = Query(default=None),
    user_status: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.USERS_MANAGE.value)),
) -> PaginatedResponse[UserResponse]:
    items, total = UserRepository(db).list_users(
        search=search, role=role, status=user_status, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=[_to_user_response(u) for u in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/me", response_model=UserResponse)
def get_my_profile(current_user: User = Depends(get_current_user)) -> UserResponse:
    return _to_user_response(current_user)


@router.patch("/me", response_model=UserResponse)
def update_my_profile(
    payload: UserUpdateMe,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UserResponse:
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()

    if payload.notification_preferences is not None:
        current_user.notification_preferences = payload.notification_preferences

    if payload.new_password is not None:
        if not payload.current_password or not verify_password(
            payload.current_password, current_user.password_hash
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Current password is incorrect",
            )
        current_user.password_hash = hash_password(payload.new_password)

    AuditService(db).record(
        action="user.profile_updated",
        resource_type="user",
        resource_id=str(current_user.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(current_user)
    return _to_user_response(current_user)


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.USERS_MANAGE.value)),
) -> UserResponse:
    repo = UserRepository(db)
    if repo.get_by_email(payload.email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists",
        )

    if payload.hospital_id is not None:
        hospital = HospitalRepository(db).get_by_id(payload.hospital_id)
        if hospital is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found")

    created = repo.create(
        User(
            full_name=payload.full_name.strip(),
            email=payload.email.strip().lower(),
            password_hash=hash_password(payload.password),
            role=payload.role.value,
            hospital_id=payload.hospital_id,
            status=payload.status,
            notification_preferences={"email_alerts": True, "security_alerts": True},
        )
    )
    AuditService(db).record(
        action="user.created",
        resource_type="user",
        resource_id=str(created.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
        metadata={"role": created.role, "status": created.status},
    )
    db.commit()
    created = repo.get_by_id(created.id)
    return _to_user_response(created)


@router.patch("/{user_id}/status", response_model=UserResponse)
def update_user_status(
    user_id: UUID,
    payload: UserStatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.USERS_MANAGE.value)),
) -> UserResponse:
    repo = UserRepository(db)
    target = repo.get_by_id(user_id)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if target.id == current_user.id and payload.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own active session",
        )

    target.status = payload.status
    if payload.status != "active":
        SessionRepository(db).revoke_all_for_user(target.id)

    AuditService(db).record(
        action="user.status_updated",
        resource_type="user",
        resource_id=str(target.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
        metadata={"new_status": payload.status},
    )
    db.commit()
    db.refresh(target)
    return _to_user_response(target)
