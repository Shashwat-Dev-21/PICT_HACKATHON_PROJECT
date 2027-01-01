from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.entities import Hospital


class HospitalRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, hospital_id: UUID) -> Hospital | None:
        return self.db.get(Hospital, hospital_id)

    def get_by_code(self, hospital_code: str) -> Hospital | None:
        stmt = select(Hospital).where(func.lower(Hospital.hospital_code) == hospital_code.lower())
        return self.db.scalar(stmt)

    def list_all_ordered(self) -> list[Hospital]:
        return list(
            self.db.scalars(select(Hospital).order_by(Hospital.hospital_code.asc())).all()
        )

    def list_hospitals(
        self,
        *,
        search: str | None = None,
        status: str | None = None,
        region: str | None = None,
        group_code: str | None = None,
        sort_by: str = "hospital_code",
        sort_dir: str = "asc",
        hospital_id: UUID | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[Hospital], int]:
        stmt = select(Hospital)
        count_stmt = select(func.count()).select_from(Hospital)

        filters = []
        if hospital_id is not None:
            filters.append(Hospital.id == hospital_id)
        if status:
            filters.append(Hospital.status == status)
        if region:
            filters.append(func.lower(Hospital.location) == region.strip().lower())
        if group_code:
            filters.append(func.lower(Hospital.group_code) == group_code.strip().lower())
        if search:
            pattern = f"%{search.strip()}%"
            filters.append(
                or_(
                    Hospital.hospital_code.ilike(pattern),
                    Hospital.hospital_name.ilike(pattern),
                    Hospital.location.ilike(pattern),
                )
            )

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        sort_map = {
            "hospital_code": Hospital.hospital_code,
            "hospital_name": Hospital.hospital_name,
            "location": Hospital.location,
            "status": Hospital.status,
            "created_at": Hospital.created_at,
        }
        sort_col = sort_map.get(sort_by, Hospital.hospital_code)
        order_expr = sort_col.desc() if sort_dir.lower() == "desc" else sort_col.asc()

        total = int(self.db.scalar(count_stmt) or 0)
        items = list(
            self.db.scalars(
                stmt.order_by(order_expr).offset((page - 1) * page_size).limit(page_size)
            ).all()
        )
        return items, total

    def counts(self, hospital_id: UUID | None = None) -> dict[str, int]:
        base = select(Hospital)
        if hospital_id is not None:
            base = base.where(Hospital.id == hospital_id)
        rows = list(self.db.scalars(base).all())
        total = len(rows)
        online = sum(1 for h in rows if h.status == "online")
        offline = sum(1 for h in rows if h.status == "offline")
        simulated = sum(1 for h in rows if h.is_simulated)
        return {
            "total": total,
            "online": online,
            "offline": offline,
            "simulated": simulated,
        }

    def create(self, hospital: Hospital) -> Hospital:
        self.db.add(hospital)
        self.db.flush()
        return hospital
