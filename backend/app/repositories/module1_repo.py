from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.module1 import (
    Dataset,
    DatasetStatistic,
    DatasetVersion,
    HospitalDatasetPartition,
    PreprocessingJob,
)


class DatasetRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, dataset_id: UUID, include_archived: bool = False) -> Dataset | None:
        ds = self.db.get(Dataset, dataset_id)
        if ds is None:
            return None
        if not include_archived and ds.is_archived:
            return None
        return ds

    def list_datasets(
        self,
        *,
        search: str | None = None,
        upload_status: str | None = None,
        include_archived: bool = False,
        page: int = 1,
        page_size: int = 25,
    ) -> tuple[list[Dataset], int]:
        stmt = select(Dataset)
        count_stmt = select(func.count()).select_from(Dataset)
        filters = []
        if not include_archived:
            filters.append(Dataset.is_archived.is_(False))
        if upload_status:
            filters.append(Dataset.upload_status == upload_status)
        if search:
            pattern = f"%{search.strip()}%"
            filters.append(
                or_(
                    Dataset.dataset_name.ilike(pattern),
                    Dataset.filename.ilike(pattern),
                    Dataset.source.ilike(pattern),
                )
            )
        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = int(self.db.scalar(count_stmt) or 0)
        items = list(
            self.db.scalars(
                stmt.order_by(Dataset.uploaded_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return items, total

    def create(self, dataset: Dataset) -> Dataset:
        self.db.add(dataset)
        self.db.flush()
        return dataset


class DatasetVersionRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, version_id: UUID) -> DatasetVersion | None:
        return self.db.get(DatasetVersion, version_id)

    def list_for_dataset(self, dataset_id: UUID) -> list[DatasetVersion]:
        stmt = (
            select(DatasetVersion)
            .where(DatasetVersion.dataset_id == dataset_id)
            .order_by(DatasetVersion.version_number.desc())
        )
        return list(self.db.scalars(stmt).all())

    def get_latest_ready_for_dataset(self, dataset_id: UUID) -> DatasetVersion | None:
        stmt = (
            select(DatasetVersion)
            .where(
                DatasetVersion.dataset_id == dataset_id,
                DatasetVersion.status == "ready",
            )
            .order_by(DatasetVersion.version_number.desc())
            .limit(1)
        )
        return self.db.scalar(stmt)

    def next_version_number(self, dataset_id: UUID) -> int:
        stmt = select(func.max(DatasetVersion.version_number)).where(
            DatasetVersion.dataset_id == dataset_id
        )
        current_max = self.db.scalar(stmt)
        return int(current_max or 0) + 1

    def create(self, version: DatasetVersion) -> DatasetVersion:
        self.db.add(version)
        self.db.flush()
        return version


class PreprocessingJobRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, job_id: UUID) -> PreprocessingJob | None:
        return self.db.get(PreprocessingJob, job_id)

    def find_active_or_matching(
        self, dataset_id: UUID, config_hash: str
    ) -> PreprocessingJob | None:
        stmt = (
            select(PreprocessingJob)
            .where(
                PreprocessingJob.dataset_id == dataset_id,
                PreprocessingJob.config_hash == config_hash,
                PreprocessingJob.status.in_(
                    ["pending", "validating", "preprocessing", "partitioning", "completed"]
                ),
            )
            .order_by(PreprocessingJob.created_at.desc())
            .limit(1)
        )
        return self.db.scalar(stmt)

    def list_jobs(
        self,
        *,
        dataset_id: UUID | None = None,
        status: str | None = None,
        page: int = 1,
        page_size: int = 25,
    ) -> tuple[list[PreprocessingJob], int]:
        stmt = select(PreprocessingJob)
        count_stmt = select(func.count()).select_from(PreprocessingJob)
        filters = []
        if dataset_id is not None:
            filters.append(PreprocessingJob.dataset_id == dataset_id)
        if status:
            filters.append(PreprocessingJob.status == status)
        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = int(self.db.scalar(count_stmt) or 0)
        items = list(
            self.db.scalars(
                stmt.order_by(PreprocessingJob.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return items, total

    def create(self, job: PreprocessingJob) -> PreprocessingJob:
        self.db.add(job)
        self.db.flush()
        return job


class PartitionRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, partition_id: UUID) -> HospitalDatasetPartition | None:
        return self.db.get(HospitalDatasetPartition, partition_id)

    def list_for_version(
        self, dataset_version_id: UUID, hospital_id: UUID | None = None
    ) -> list[HospitalDatasetPartition]:
        stmt = select(HospitalDatasetPartition).where(
            HospitalDatasetPartition.dataset_version_id == dataset_version_id
        )
        if hospital_id is not None:
            stmt = stmt.where(HospitalDatasetPartition.hospital_id == hospital_id)
        return list(self.db.scalars(stmt).all())

    def list_for_hospital(self, hospital_id: UUID) -> list[HospitalDatasetPartition]:
        stmt = (
            select(HospitalDatasetPartition)
            .where(HospitalDatasetPartition.hospital_id == hospital_id)
            .order_by(HospitalDatasetPartition.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def create(self, partition: HospitalDatasetPartition) -> HospitalDatasetPartition:
        self.db.add(partition)
        self.db.flush()
        return partition


class StatisticsRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_global_for_version(self, dataset_version_id: UUID) -> DatasetStatistic | None:
        stmt = select(DatasetStatistic).where(
            DatasetStatistic.dataset_version_id == dataset_version_id,
            DatasetStatistic.scope == "global",
        )
        return self.db.scalar(stmt)

    def get_for_hospital(
        self, hospital_id: UUID, dataset_version_id: UUID | None = None
    ) -> DatasetStatistic | None:
        stmt = select(DatasetStatistic).where(
            DatasetStatistic.hospital_id == hospital_id,
            DatasetStatistic.scope == "hospital",
        )
        if dataset_version_id is not None:
            stmt = stmt.where(DatasetStatistic.dataset_version_id == dataset_version_id)
        stmt = stmt.order_by(DatasetStatistic.created_at.desc()).limit(1)
        return self.db.scalar(stmt)

    def create(self, stat: DatasetStatistic) -> DatasetStatistic:
        self.db.add(stat)
        self.db.flush()
        return stat
