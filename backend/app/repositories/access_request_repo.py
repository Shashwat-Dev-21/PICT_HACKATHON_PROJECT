from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.entities import AccessRequest


class AccessRequestRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, request_id: UUID) -> AccessRequest | None:
        return self.db.get(AccessRequest, request_id)

    def get_pending_by_email(self, email: str) -> AccessRequest | None:
        stmt = select(AccessRequest).where(
            func.lower(AccessRequest.email) == email.strip().lower(),
            AccessRequest.status == "pending",
        )
        return self.db.scalar(stmt)

    def list_requests(
        self, *, status: str | None = None, page: int = 1, page_size: int = 25
    ) -> tuple[list[AccessRequest], int]:
        stmt = select(AccessRequest)
        count_stmt = select(func.count()).select_from(AccessRequest)
        if status:
            stmt = stmt.where(AccessRequest.status == status)
            count_stmt = count_stmt.where(AccessRequest.status == status)

        total = int(self.db.scalar(count_stmt) or 0)
        items = list(
            self.db.scalars(
                stmt.order_by(AccessRequest.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return items, total

    def count_pending(self) -> int:
        stmt = select(func.count()).select_from(AccessRequest).where(AccessRequest.status == "pending")
        return int(self.db.scalar(stmt) or 0)

    def create(self, req: AccessRequest) -> AccessRequest:
        self.db.add(req)
        self.db.flush()
        return req
