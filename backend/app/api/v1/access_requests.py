from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, require_permissions
from app.api.v1.auth import request_access as submit_access_request
from app.core.permissions import Permission
from app.database.session import get_db
from app.models.entities import User
from app.repositories.access_request_repo import AccessRequestRepository
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.user_repo import UserRepository
from app.schemas.auth import AccessRequestCreate, AccessRequestResponse, AccessRequestReview
from app.schemas.common import PaginatedResponse
from app.services.audit_service import AuditService

router = APIRouter(prefix="/access-requests", tags=["access-requests"])


@router.get("", response_model=PaginatedResponse[AccessRequestResponse])
def list_access_requests(
    req_status: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.USERS_APPROVE.value)),
) -> PaginatedResponse[AccessRequestResponse]:
    items, total = AccessRequestRepository(db).list_requests(
        status=req_status, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=[AccessRequestResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=AccessRequestResponse, status_code=status.HTTP_201_CREATED)
def create_access_request(
    payload: AccessRequestCreate,
    request: Request,
    db: Session = Depends(get_db),
) -> AccessRequestResponse:
    return submit_access_request(payload=payload, request=request, db=db)


@router.patch("/{request_id}/review", response_model=AccessRequestResponse)
def review_access_request(
    request_id: UUID,
    payload: AccessRequestReview,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.USERS_APPROVE.value)),
) -> AccessRequestResponse:
    req_repo = AccessRequestRepository(db)
    user_repo = UserRepository(db)
    hospital_repo = HospitalRepository(db)

    access_req = req_repo.get_by_id(request_id)
    if access_req is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Access request not found")
    if access_req.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Access request has already been reviewed",
        )

    assigned_role = payload.assigned_role.value if payload.assigned_role else access_req.requested_role

    if payload.decision == "approved":
        if user_repo.get_by_email(access_req.email):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="User with this email already exists",
            )
        if payload.hospital_id is not None and hospital_repo.get_by_id(payload.hospital_id) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found")

        user_repo.create(
            User(
                full_name=access_req.full_name,
                email=access_req.email,
                password_hash=access_req.password_hash,
                role=assigned_role,
                hospital_id=payload.hospital_id,
                status="active",
                notification_preferences={"email_alerts": True, "security_alerts": True},
            )
        )

    access_req.status = payload.decision
    access_req.reviewed_by = current_user.id
    access_req.reviewed_at = datetime.now(timezone.utc)

    AuditService(db).record(
        action=f"access_request.{payload.decision}",
        resource_type="access_request",
        resource_id=str(access_req.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
        metadata={"email": access_req.email, "assigned_role": assigned_role},
    )
    db.commit()
    db.refresh(access_req)
    return AccessRequestResponse.model_validate(access_req)
