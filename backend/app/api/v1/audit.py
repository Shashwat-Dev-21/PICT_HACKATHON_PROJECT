from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import require_permissions
from app.core.permissions import Permission
from app.database.session import get_db
from app.models.entities import User
from app.repositories.audit_repo import AuditRepository
from app.schemas.audit import AuditLogResponse
from app.schemas.common import PaginatedResponse

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("", response_model=PaginatedResponse[AuditLogResponse])
def list_audit_logs(
    search: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.AUDIT_READ.value)),
) -> PaginatedResponse[AuditLogResponse]:
    rows, total = AuditRepository(db).list_logs(
        search=search,
        resource_type=resource_type,
        page=page,
        page_size=page_size,
    )
    items = [
        AuditLogResponse(
            id=log.id,
            actor_user_id=log.actor_user_id,
            actor_email=actor.email if actor else None,
            actor_name=actor.full_name if actor else "System",
            action=log.action,
            resource_type=log.resource_type,
            resource_id=log.resource_id,
            timestamp=log.timestamp,
            ip_address=log.ip_address,
            metadata=log.metadata_json or {},
        )
        for log, actor in rows
    ]
    return PaginatedResponse(items=items, total=total, page=page, page_size=page_size)
