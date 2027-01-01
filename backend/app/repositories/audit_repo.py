from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.entities import AuditLog, User


class AuditRepository:
    def __init__(self, db: Session):
        self.db = db

    def create(self, log: AuditLog) -> AuditLog:
        self.db.add(log)
        self.db.flush()
        return log

    def list_logs(
        self,
        *,
        search: str | None = None,
        resource_type: str | None = None,
        actor_user_id: UUID | None = None,
        page: int = 1,
        page_size: int = 25,
    ) -> tuple[list[tuple[AuditLog, User | None]], int]:
        stmt = select(AuditLog, User).outerjoin(User, AuditLog.actor_user_id == User.id)
        count_stmt = select(func.count()).select_from(AuditLog).outerjoin(User, AuditLog.actor_user_id == User.id)

        filters = []
        if resource_type:
            filters.append(AuditLog.resource_type == resource_type)
        if actor_user_id is not None:
            filters.append(AuditLog.actor_user_id == actor_user_id)
        if search:
            pattern = f"%{search.strip()}%"
            filters.append(
                or_(
                    AuditLog.action.ilike(pattern),
                    AuditLog.resource_type.ilike(pattern),
                    User.email.ilike(pattern),
                    User.full_name.ilike(pattern),
                )
            )

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = int(self.db.scalar(count_stmt) or 0)
        rows = list(
            self.db.execute(
                stmt.order_by(AuditLog.timestamp.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return [(row[0], row[1]) for row in rows], total
