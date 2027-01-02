from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_storage_service, require_permissions
from app.core.permissions import Permission, Role
from app.database.session import get_db
from app.models.entities import User
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.module1_repo import (
    DatasetRepository,
    DatasetVersionRepository,
    PartitionRepository,
    StatisticsRepository,
)
from app.schemas.common import ApiMessage, PaginatedResponse
from app.schemas.dataset import (
    DatasetPreviewResponse,
    DatasetResponse,
    DatasetVersionResponse,
)
from app.schemas.preprocessing import PartitionResponse
from app.services.audit_service import AuditService
from app.services.dataset_job_service import DatasetModuleService
from app.services.statistics_service import build_distribution_response
from app.services.storage_service import StorageService

router = APIRouter(prefix="/datasets", tags=["datasets"])


@router.post(
    "/upload",
    response_model=DatasetResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_dataset(
    request: Request,
    file: UploadFile = File(...),
    dataset_name: str = Form(...),
    source: str = Form(default="UCI Diabetes 130-US Hospitals"),
    dataset_version: str = Form(default="v1"),
    is_simulated: bool = Form(default=False),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
    current_user: User = Depends(require_permissions(Permission.DATASETS_UPLOAD.value)),
) -> DatasetResponse:
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Filename is required")

    raw_bytes = await file.read()
    service = DatasetModuleService(db=db, storage=storage)
    try:
        created = service.upload_dataset(
            raw_bytes=raw_bytes,
            original_filename=file.filename,
            dataset_name=dataset_name,
            source=source,
            dataset_version=dataset_version,
            is_simulated=is_simulated,
            uploaded_by=current_user.id,
            ip_address=get_client_ip(request),
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))
    return DatasetResponse.model_validate(created)


@router.get("", response_model=PaginatedResponse[DatasetResponse])
def list_datasets(
    search: str | None = Query(default=None),
    upload_status: str | None = Query(default=None),
    include_archived: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.DATASETS_READ.value)),
) -> PaginatedResponse[DatasetResponse]:
    items, total = DatasetRepository(db).list_datasets(
        search=search,
        upload_status=upload_status,
        include_archived=include_archived,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=[DatasetResponse.model_validate(d) for d in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{dataset_id}", response_model=DatasetResponse)
def get_dataset(
    dataset_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.DATASETS_READ.value)),
) -> DatasetResponse:
    ds = DatasetRepository(db).get_by_id(dataset_id)
    if ds is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")
    return DatasetResponse.model_validate(ds)


@router.get("/{dataset_id}/preview", response_model=DatasetPreviewResponse)
def preview_dataset(
    dataset_id: UUID,
    limit: int = Query(default=10, ge=1, le=25),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
    _: User = Depends(require_permissions(Permission.DATASETS_READ.value)),
) -> DatasetPreviewResponse:
    ds = DatasetRepository(db).get_by_id(dataset_id)
    if ds is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")
    service = DatasetModuleService(db=db, storage=storage)
    preview = service.get_scrubbed_preview(ds, limit=limit)
    return DatasetPreviewResponse(**preview)


@router.get("/{dataset_id}/versions", response_model=list[DatasetVersionResponse])
def list_dataset_versions(
    dataset_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.DATASETS_READ.value)),
) -> list[DatasetVersionResponse]:
    ds = DatasetRepository(db).get_by_id(dataset_id)
    if ds is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")
    versions = DatasetVersionRepository(db).list_for_dataset(dataset_id)
    return [DatasetVersionResponse.model_validate(v) for v in versions]


@router.get("/{dataset_id}/statistics")
def get_dataset_statistics(
    dataset_id: UUID,
    version_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_permissions(Permission.DATASETS_STATISTICS_READ.value)),
) -> dict:
    ds = DatasetRepository(db).get_by_id(dataset_id)
    if ds is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    ver_repo = DatasetVersionRepository(db)
    version = (
        ver_repo.get_by_id(version_id)
        if version_id
        else ver_repo.get_latest_ready_for_dataset(dataset_id)
    )
    if version is None or version.dataset_id != dataset_id:
        return {
            "dataset_id": str(ds.id),
            "has_statistics": False,
            "statistics": None,
            "message": "Dataset has not been preprocessed into a ready version yet.",
        }

    stat = StatisticsRepository(db).get_global_for_version(version.id)
    if stat is None:
        return {
            "dataset_id": str(ds.id),
            "dataset_version_id": str(version.id),
            "has_statistics": False,
            "statistics": None,
        }
    return {
        "dataset_id": str(ds.id),
        "dataset_version_id": str(version.id),
        "version_label": version.version_label,
        "has_statistics": True,
        "statistics": stat.stats_payload,
    }


@router.get("/{dataset_id}/distribution")
def get_dataset_distribution(
    dataset_id: UUID,
    version_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.DATASETS_STATISTICS_READ.value)),
) -> dict:
    ds = DatasetRepository(db).get_by_id(dataset_id)
    if ds is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    ver_repo = DatasetVersionRepository(db)
    version = (
        ver_repo.get_by_id(version_id)
        if version_id
        else ver_repo.get_latest_ready_for_dataset(dataset_id)
    )
    if version is None or version.dataset_id != dataset_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No ready preprocessed version found for this dataset.",
        )

    scoped_hospital = (
        current_user.hospital_id if current_user.role == Role.HOSPITAL.value else None
    )
    partitions = PartitionRepository(db).list_for_version(
        version.id, hospital_id=scoped_hospital
    )
    hospitals_by_id = {h.id: h for h in HospitalRepository(db).list_all_ordered()}
    global_stat = StatisticsRepository(db).get_global_for_version(version.id)
    return build_distribution_response(
        version=version,
        partitions=partitions,
        hospitals_by_id=hospitals_by_id,
        global_stats=global_stat.stats_payload if global_stat else {},
    )


@router.get("/{dataset_id}/partitions", response_model=list[PartitionResponse])
def list_dataset_partitions(
    dataset_id: UUID,
    version_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.PARTITIONS_READ.value)),
) -> list[PartitionResponse]:
    ds = DatasetRepository(db).get_by_id(dataset_id)
    if ds is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    ver_repo = DatasetVersionRepository(db)
    version = (
        ver_repo.get_by_id(version_id)
        if version_id
        else ver_repo.get_latest_ready_for_dataset(dataset_id)
    )
    if version is None or version.dataset_id != dataset_id:
        return []

    scoped_hospital = (
        current_user.hospital_id if current_user.role == Role.HOSPITAL.value else None
    )
    partitions = PartitionRepository(db).list_for_version(
        version.id, hospital_id=scoped_hospital
    )
    hospitals_by_id = {h.id: h for h in HospitalRepository(db).list_all_ordered()}

    results: list[PartitionResponse] = []
    for p in partitions:
        hosp = hospitals_by_id.get(p.hospital_id)
        item = PartitionResponse.model_validate(p)
        item.hospital_code = hosp.hospital_code if hosp else None
        item.hospital_name = hosp.hospital_name if hosp else None
        results.append(item)
    results.sort(key=lambda r: r.hospital_code or "")
    return results


@router.delete("/{dataset_id}", response_model=ApiMessage)
def archive_dataset(
    dataset_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.DATASETS_DELETE.value)),
) -> ApiMessage:
    ds = DatasetRepository(db).get_by_id(dataset_id)
    if ds is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found")

    # Safe archival preserves lineage for existing versions/jobs
    ds.is_archived = True
    ds.upload_status = "archived"
    AuditService(db).record(
        action="dataset.archived",
        resource_type="dataset",
        resource_id=str(ds.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
        metadata={"dataset_name": ds.dataset_name},
    )
    db.commit()
    return ApiMessage(message=f"Dataset '{ds.dataset_name}' archived safely.")
