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
from app.core.permissions import Permission
from app.database.session import get_db
from app.models.entities import User
from app.repositories.module1_repo import DatasetRepository, PreprocessingJobRepository
from app.schemas.common import PaginatedResponse
from app.schemas.preprocessing import PreprocessRequest, PreprocessingJobResponse
from app.services.audit_service import AuditService
from app.services.dataset_job_service import DatasetModuleService, run_job_in_background
from app.services.preprocessing_service import PreprocessingConfig
from app.services.storage_service import StorageService

router = APIRouter(tags=["preprocessing"])


@router.post(
    "/datasets/{dataset_id}/preprocess",
    response_model=PreprocessingJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def start_dataset_preprocessing(
    dataset_id: UUID,
    payload: PreprocessRequest,
    background_tasks: BackgroundTasks,
    request: Request,
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
    session_factory=Depends(get_session_factory),
    current_user: User = Depends(require_permissions(Permission.DATASETS_PREPARE.value)),
) -> PreprocessingJobResponse:
    ds = DatasetRepository(db).get_by_id(dataset_id)
    if ds is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    prep_cfg = PreprocessingConfig(
        test_size=payload.test_size,
        random_seed=payload.random_seed,
        numeric_impute_strategy=payload.numeric_impute_strategy,
        categorical_impute_strategy=payload.categorical_impute_strategy,
        scale_numeric=payload.scale_numeric,
        exclude_discharge_disposition=payload.exclude_discharge_disposition,
        extra_excluded_columns=payload.extra_excluded_columns,
    )

    service = DatasetModuleService(db=db, storage=storage)
    try:
        job, reused = service.create_preprocessing_job(
            dataset=ds,
            prep_config=prep_cfg,
            dirichlet_alpha=payload.dirichlet_alpha,
            partition_seed=payload.partition_seed,
            min_samples_per_hospital=payload.min_samples_per_hospital,
            created_by=current_user.id,
            force=payload.force,
            ip_address=get_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if not reused:
        background_tasks.add_task(
            run_job_in_background,
            job.id,
            session_factory,
            str(storage.local_root),
        )

    return PreprocessingJobResponse.model_validate(job)


@router.get("/preprocessing-jobs", response_model=PaginatedResponse[PreprocessingJobResponse])
def list_preprocessing_jobs(
    dataset_id: UUID | None = Query(default=None),
    job_status: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.DATASETS_READ.value)),
) -> PaginatedResponse[PreprocessingJobResponse]:
    items, total = PreprocessingJobRepository(db).list_jobs(
        dataset_id=dataset_id, status=job_status, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=[PreprocessingJobResponse.model_validate(j) for j in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/preprocessing-jobs/{job_id}", response_model=PreprocessingJobResponse)
def get_preprocessing_job(
    job_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.DATASETS_READ.value)),
) -> PreprocessingJobResponse:
    job = PreprocessingJobRepository(db).get_by_id(job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Preprocessing job not found")
    return PreprocessingJobResponse.model_validate(job)


@router.post("/preprocessing-jobs/{job_id}/cancel", response_model=PreprocessingJobResponse)
def cancel_preprocessing_job(
    job_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.DATASETS_PREPARE.value)),
) -> PreprocessingJobResponse:
    job = PreprocessingJobRepository(db).get_by_id(job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Preprocessing job not found")
    if job.status in ("completed", "failed", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel job in terminal state '{job.status}'",
        )

    job.status = "cancelled"
    job.current_step = "cancelled"
    job.completed_at = datetime.now(timezone.utc)
    AuditService(db).record(
        action="dataset.preprocessing_cancelled",
        resource_type="preprocessing_job",
        resource_id=str(job.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(job)
    return PreprocessingJobResponse.model_validate(job)
