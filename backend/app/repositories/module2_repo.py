from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.module2 import (
    ClinicalPrediction,
    MLModel,
    ModelEvaluation,
    ModelTrainingHistory,
    ModelTrainingJob,
)


class MLModelRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, model_id: UUID) -> MLModel | None:
        return self.db.get(MLModel, model_id)

    def get_active(self) -> MLModel | None:
        stmt = select(MLModel).where(MLModel.is_active.is_(True)).limit(1)
        return self.db.scalar(stmt)

    def next_version_label(self, model_name: str) -> str:
        count = int(
            self.db.scalar(
                select(func.count())
                .select_from(MLModel)
                .where(MLModel.model_name == model_name)
            )
            or 0
        )
        return f"1.{count}.0"

    def list_models(
        self,
        *,
        model_type: str | None = None,
        training_type: str | None = None,
        hospital_id: UUID | None = None,
        dataset_version_id: UUID | None = None,
        training_status: str | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[MLModel], int]:
        stmt = select(MLModel)
        count_stmt = select(func.count()).select_from(MLModel)
        filters = []
        if model_type:
            filters.append(MLModel.model_type == model_type)
        if training_type:
            filters.append(MLModel.training_type == training_type)
        if hospital_id is not None:
            filters.append(MLModel.hospital_id == hospital_id)
        if dataset_version_id is not None:
            filters.append(MLModel.dataset_version_id == dataset_version_id)
        if training_status:
            filters.append(MLModel.training_status == training_status)

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = int(self.db.scalar(count_stmt) or 0)
        items = list(
            self.db.scalars(
                stmt.order_by(MLModel.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return items, total

    def create(self, model: MLModel) -> MLModel:
        self.db.add(model)
        self.db.flush()
        return model


class ModelTrainingJobRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, job_id: UUID) -> ModelTrainingJob | None:
        return self.db.get(ModelTrainingJob, job_id)

    def find_matching_active_or_done(self, config_hash: str) -> ModelTrainingJob | None:
        stmt = (
            select(ModelTrainingJob)
            .where(
                ModelTrainingJob.config_hash == config_hash,
                ModelTrainingJob.status.in_(
                    [
                        "pending",
                        "loading_data",
                        "training",
                        "evaluating",
                        "saving_artifact",
                        "completed",
                    ]
                ),
            )
            .order_by(ModelTrainingJob.created_at.desc())
            .limit(1)
        )
        return self.db.scalar(stmt)

    def list_jobs(
        self,
        *,
        hospital_id: UUID | None = None,
        status: str | None = None,
        page: int = 1,
        page_size: int = 25,
    ) -> tuple[list[ModelTrainingJob], int]:
        stmt = select(ModelTrainingJob)
        count_stmt = select(func.count()).select_from(ModelTrainingJob)
        filters = []
        if hospital_id is not None:
            filters.append(ModelTrainingJob.hospital_id == hospital_id)
        if status:
            filters.append(ModelTrainingJob.status == status)
        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = int(self.db.scalar(count_stmt) or 0)
        items = list(
            self.db.scalars(
                stmt.order_by(ModelTrainingJob.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return items, total

    def create(self, job: ModelTrainingJob) -> ModelTrainingJob:
        self.db.add(job)
        self.db.flush()
        return job


class ModelEvaluationRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_for_model(self, model_id: UUID) -> list[ModelEvaluation]:
        stmt = (
            select(ModelEvaluation)
            .where(ModelEvaluation.model_id == model_id)
            .order_by(ModelEvaluation.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def create(self, evaluation: ModelEvaluation) -> ModelEvaluation:
        self.db.add(evaluation)
        self.db.flush()
        return evaluation


class ModelHistoryRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_for_model(self, model_id: UUID) -> list[ModelTrainingHistory]:
        stmt = (
            select(ModelTrainingHistory)
            .where(ModelTrainingHistory.model_id == model_id)
            .order_by(ModelTrainingHistory.epoch.asc())
        )
        return list(self.db.scalars(stmt).all())

    def create(self, item: ModelTrainingHistory) -> ModelTrainingHistory:
        self.db.add(item)
        self.db.flush()
        return item


class ClinicalPredictionRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, prediction_id: UUID) -> ClinicalPrediction | None:
        return self.db.get(ClinicalPrediction, prediction_id)

    def list_predictions(
        self,
        *,
        hospital_id: UUID | None = None,
        created_by: UUID | None = None,
        page: int = 1,
        page_size: int = 25,
    ) -> tuple[list[ClinicalPrediction], int]:
        stmt = select(ClinicalPrediction)
        count_stmt = select(func.count()).select_from(ClinicalPrediction)
        filters = []
        if hospital_id is not None:
            filters.append(ClinicalPrediction.hospital_id == hospital_id)
        if created_by is not None:
            filters.append(ClinicalPrediction.created_by == created_by)
        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = int(self.db.scalar(count_stmt) or 0)
        items = list(
            self.db.scalars(
                stmt.order_by(ClinicalPrediction.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return items, total

    def create(self, pred: ClinicalPrediction) -> ClinicalPrediction:
        self.db.add(pred)
        self.db.flush()
        return pred
