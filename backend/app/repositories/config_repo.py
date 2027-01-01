from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import SystemConfiguration


class ConfigRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_key(self, key: str) -> SystemConfiguration | None:
        stmt = select(SystemConfiguration).where(SystemConfiguration.config_key == key)
        return self.db.scalar(stmt)

    def upsert(self, key: str, value: dict, updated_by=None) -> SystemConfiguration:
        existing = self.get_by_key(key)
        if existing:
            existing.config_value = value
            existing.updated_by = updated_by
            self.db.flush()
            return existing
        item = SystemConfiguration(config_key=key, config_value=value, updated_by=updated_by)
        self.db.add(item)
        self.db.flush()
        return item
