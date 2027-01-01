from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import (
    get_client_ip,
    get_session_factory,
    get_storage_service,
    require_permissions,
)
from app.core.permissions import Permission, Role
from app.database.session import get_db
from app.models.entities import User
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.module2_repo import (
    MLModelRepository,
    ModelEvaluationRepository,
    ModelHistoryRepository,
    ModelTrainingJobRepository,
)
from app.schemas.common import PaginatedResponse
from app.schemas.module2 import (
    LocalBaselinesBatchRequest,
    MLModelResponse,
    ModelEvaluationResponse,
    ModelTrainingHistoryResponse,
    ModelTrainingJobResponse,
    ModelTrainRequest,
)
from app.services.audit_service import AuditService
from app.services.model_service import (
    ModelRegistryAndTrainingService,
    run_model_training_in_background,
)
from app.services.storage_service import StorageService

router = APIRouter(prefix="/models", tags=["models"])


def _enrich_model(model, hospitals_by_id: dict) -> MLModelResponse:
    item = MLModelResponse.model_validate(model)
    if model.hospital_id and model.hospital_id in hospitals_by_id:
        item.hospital_code = hospitals_by_id[model.hospital_id].hospital_code
    return item


@router.get("", response_model=PaginatedResponse[MLModelResponse])
def list_models(
    model_type: str | None = Query(default=None),
    training_type: str | None = Query(default=None),
    hospital_id: UUID | None = Query(default=None),
    dataset_version_id: UUID | None = Query(default=None),
    training_status: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.MODELS_READ.value)),
) -> PaginatedResponse[MLModelResponse]:
    items, total = MLModelRepository(db).list_models(
        model_type=model_type,
        training_type=training_type,
        hospital_id=hospital_id,
        dataset_version_id=dataset_version_id,
        training_status=training_status,
        page=page,
        page_size=page_size,
    )
    if current_user.role == Role.HOSPITAL.value:
        items = [
            m
            for m in items
            if m.training_type == "centralized" or m.hospital_id == current_user.hospital_id
        ]
        total = len(items)

    hospitals_by_id = {h.id: h for h in HospitalRepository(db).list_all_ordered()}
    return PaginatedResponse(
        items=[_enrich_model(m, hospitals_by_id) for m in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/compare")
def compare_models(
    dataset_version_id: UUID | None = Query(default=None),
    model_ids: list[UUID] | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.MODELS_COMPARE.value)),
) -> dict:
    items, _ = MLModelRepository(db).list_models(
        dataset_version_id=dataset_version_id,
        page_size=100,
    )
    if model_ids:
        id_set = set(model_ids)
        items = [m for m in items if m.id in id_set]
    if current_user.role == Role.HOSPITAL.value:
        items = [
            m
            for m in items
            if m.training_type == "centralized" or m.hospital_id == current_user.hospital_id
        ]

    hospitals_by_id = {h.id: h for h in HospitalRepository(db).list_all_ordered()}
    rows = []
    for m in items:
        hosp = hospitals_by_id.get(m.hospital_id) if m.hospital_id else None
        rows.append(
            {
                "model_id": str(m.id),
                "model_name": m.model_name,
                "model_type": m.model_type,
                "model_version": m.model_version,
                "training_type": m.training_type,
                "hospital_code": hosp.hospital_code if hosp else None,
                "dataset_version_id": str(m.dataset_version_id),
                "evaluation_cohort": "global_held_out_test",
                "training_status": m.training_status,
                "status_reason": m.status_reason,
                "sample_count": m.sample_count,
                "training_duration_sec": m.training_duration_sec,
                "roc_auc": m.metrics.get("roc_auc"),
                "pr_auc": m.metrics.get("pr_auc"),
                "accuracy": m.metrics.get("accuracy"),
                "precision": m.metrics.get("precision"),
                "recall": m.metrics.get("recall"),
                "f1_score": m.metrics.get("f1_score"),
                "brier_score": m.metrics.get("brier_score"),
                "is_active": m.is_active,
            }
        )
    return {"count": len(rows), "models": rows}


@router.get("/analytics/overview")
def get_models_analytics_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.ANALYTICS_READ.value)),
) -> dict:
    items, _ = MLModelRepository(db).list_models(page_size=100)
    if current_user.role == Role.HOSPITAL.value:
        items = [
            m
            for m in items
            if m.training_type == "centralized" or m.hospital_id == current_user.hospital_id
        ]
    trained = [m for m in items if m.training_status == "trained"]
    active = next((m for m in items if m.is_active), None)
    centralized = [m for m in trained if m.training_type == "centralized"]
    local = [m for m in trained if m.training_type == "local"]
    return {
        "total_models": len(items),
        "trained_models": len(trained),
        "centralized_count": len(centralized),
        "local_count": len(local),
        "insufficient_or_skipped_count": len(items) - len(trained),
        "active_model": (
            {
                "id": str(active.id),
                "model_name": active.model_name,
                "model_type": active.model_type,
                "model_version": active.model_version,
                "roc_auc": active.metrics.get("roc_auc"),
            }
            if active
            else None
        ),
    }


@router.get("/analytics/comparison")
def get_models_analytics_comparison(
    dataset_version_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.ANALYTICS_READ.value)),
) -> dict:
    return compare_models(
        dataset_version_id=dataset_version_id,
        model_ids=None,
        db=db,
        current_user=current_user,
    )


@router.get("/analytics/calibration")
def get_models_calibration_analytics(
    model_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.ANALYTICS_READ.value)),
) -> dict:
    repo = MLModelRepository(db)
    target = repo.get_by_id(model_id) if model_id else repo.get_active()
    if target is None:
        return {"available": False, "reason": "No trained/active model available."}
    return {
        "model_id": str(target.id),
        "model_name": target.model_name,
        "model_version": target.model_version,
        "calibration": target.calibration_data,
    }


@router.post(
    "/train",
    response_model=ModelTrainingJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def train_model(
    payload: ModelTrainRequest,
    background_tasks: BackgroundTasks,
    request: Request,
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
    session_factory=Depends(get_session_factory),
    current_user: User = Depends(require_permissions(Permission.MODELS_TRAIN.value)),
) -> ModelTrainingJobResponse:
    service = ModelRegistryAndTrainingService(db=db, storage=storage)
    try:
        job, reused = service.create_training_job(
            model_type=payload.model_type,
            training_type=payload.training_type,
            dataset_version_id=payload.dataset_version_id,
            hospital_id=payload.hospital_id,
            hyperparameters=payload.hyperparameters,
            random_seed=payload.random_seed,
            created_by=current_user.id,
            force=payload.force,
            ip_address=get_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if not reused:
        background_tasks.add_task(
            run_model_training_in_background,
            job.id,
            session_factory,
            str(storage.local_root),
        )
    return ModelTrainingJobResponse.model_validate(job)


@router.post(
    "/train-local-baselines",
    response_model=list[ModelTrainingJobResponse],
    status_code=status.HTTP_202_ACCEPTED,
)
def train_all_local_baselines(
    payload: LocalBaselinesBatchRequest,
    background_tasks: BackgroundTasks,
    request: Request,
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
    session_factory=Depends(get_session_factory),
    current_user: User = Depends(require_permissions(Permission.MODELS_TRAIN.value)),
) -> list[ModelTrainingJobResponse]:
    hospitals = HospitalRepository(db).list_all_ordered()[:15]
    service = ModelRegistryAndTrainingService(db=db, storage=storage)
    jobs: list[ModelTrainingJobResponse] = []
    for hosp in hospitals:
        try:
            job, reused = service.create_training_job(
                model_type=payload.model_type,
                training_type="local",
                dataset_version_id=payload.dataset_version_id,
                hospital_id=hosp.id,
                hyperparameters=payload.hyperparameters,
                random_seed=payload.random_seed,
                created_by=current_user.id,
                force=payload.force,
                ip_address=get_client_ip(request),
            )
            if not reused:
                background_tasks.add_task(
                    run_model_training_in_background,
                    job.id,
                    session_factory,
                    str(storage.local_root),
                )
            jobs.append(ModelTrainingJobResponse.model_validate(job))
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    return jobs


@router.get("/training-jobs", response_model=PaginatedResponse[ModelTrainingJobResponse])
def list_training_jobs(
    job_status: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.MODELS_READ.value)),
) -> PaginatedResponse[ModelTrainingJobResponse]:
    hosp_filter = (
        current_user.hospital_id if current_user.role == Role.HOSPITAL.value else None
    )
    items, total = ModelTrainingJobRepository(db).list_jobs(
        hospital_id=hosp_filter, status=job_status, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=[ModelTrainingJobResponse.model_validate(j) for j in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/training-jobs/{job_id}", response_model=ModelTrainingJobResponse)
def get_training_job(
    job_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.MODELS_READ.value)),
) -> ModelTrainingJobResponse:
    job = ModelTrainingJobRepository(db).get_by_id(job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Training job not found")
    return ModelTrainingJobResponse.model_validate(job)


@router.post("/training-jobs/{job_id}/cancel", response_model=ModelTrainingJobResponse)
def cancel_training_job(
    job_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.MODELS_TRAIN.value)),
) -> ModelTrainingJobResponse:
    job = ModelTrainingJobRepository(db).get_by_id(job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Training job not found")
    if job.status in ("completed", "failed", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel job in terminal state '{job.status}'",
        )
    job.status = "cancelled"
    job.current_step = "cancelled"
    job.completed_at = datetime.now(timezone.utc)
    AuditService(db).record(
        action="model.training_cancelled",
        resource_type="model_training_job",
        resource_id=str(job.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(job)
    return ModelTrainingJobResponse.model_validate(job)


@router.get("/{model_id}", response_model=MLModelResponse)
def get_model(
    model_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.MODELS_READ.value)),
) -> MLModelResponse:
    model = MLModelRepository(db).get_by_id(model_id)
    if model is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Model not found")
    if (
        current_user.role == Role.HOSPITAL.value
        and model.training_type == "local"
        and model.hospital_id != current_user.hospital_id
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access restricted")
    hospitals_by_id = {h.id: h for h in HospitalRepository(db).list_all_ordered()}
    return _enrich_model(model, hospitals_by_id)


@router.get("/{model_id}/metrics", response_model=list[ModelEvaluationResponse])
def get_model_metrics(
    model_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.MODELS_READ.value)),
) -> list[ModelEvaluationResponse]:
    model = MLModelRepository(db).get_by_id(model_id)
    if model is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Model not found")
    evals = ModelEvaluationRepository(db).list_for_model(model_id)
    return [ModelEvaluationResponse.model_validate(e) for e in evals]


@router.get("/{model_id}/history", response_model=list[ModelTrainingHistoryResponse])
def get_model_training_history(
    model_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.MODELS_READ.value)),
) -> list[ModelTrainingHistoryResponse]:
    model = MLModelRepository(db).get_by_id(model_id)
    if model is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Model not found")
    rows = ModelHistoryRepository(db).list_for_model(model_id)
    return [ModelTrainingHistoryResponse.model_validate(r) for r in rows]


@router.get("/{model_id}/feature-importance")
def get_model_feature_importance(
    model_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.MODELS_READ.value)),
) -> dict:
    model = MLModelRepository(db).get_by_id(model_id)
    if model is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Model not found")
    return {
        "model_id": str(model.id),
        "model_name": model.model_name,
        "model_type": model.model_type,
        "feature_importance": model.global_feature_importance,
    }


@router.patch("/{model_id}/activate", response_model=MLModelResponse)
def activate_model(
    model_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
    current_user: User = Depends(require_permissions(Permission.MODELS_ACTIVATE.value)),
) -> MLModelResponse:
    service = ModelRegistryAndTrainingService(db=db, storage=storage)
    try:
        updated = service.activate_model(
            model_id=model_id,
            actor_id=current_user.id,
            ip_address=get_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    hospitals_by_id = {h.id: h for h in HospitalRepository(db).list_all_ordered()}
    return _enrich_model(updated, hospitals_by_id)
