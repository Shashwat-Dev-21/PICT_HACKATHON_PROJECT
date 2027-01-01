from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, require_permissions, verify_hospital_scope
from app.core.permissions import Permission, Role
from app.database.session import get_db
from app.models.entities import Hospital, User
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.module1_repo import (
    DatasetRepository,
    DatasetVersionRepository,
    PartitionRepository,
    StatisticsRepository,
)
from app.schemas.common import PaginatedResponse
from app.schemas.hospital import (
    HospitalCreate,
    HospitalResponse,
    HospitalStatusUpdate,
    HospitalUpdate,
)
from app.services.audit_service import AuditService

router = APIRouter(prefix="/hospitals", tags=["hospitals"])


@router.get("", response_model=PaginatedResponse[HospitalResponse])
def list_hospitals(
    search: str | None = Query(default=None),
    hospital_status: str | None = Query(default=None, alias="status"),
    region: str | None = Query(default=None),
    group_code: str | None = Query(default=None),
    sort_by: str = Query(default="hospital_code"),
    sort_dir: str = Query(default="asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.HOSPITALS_READ.value)),
) -> PaginatedResponse[HospitalResponse]:
    scoped_hospital_id = (
        current_user.hospital_id if current_user.role == Role.HOSPITAL.value else None
    )
    if current_user.role == Role.HOSPITAL.value and scoped_hospital_id is None:
        return PaginatedResponse(items=[], total=0, page=page, page_size=page_size)

    items, total = HospitalRepository(db).list_hospitals(
        search=search,
        status=hospital_status,
        region=region,
        group_code=group_code,
        sort_by=sort_by,
        sort_dir=sort_dir,
        hospital_id=scoped_hospital_id,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=[HospitalResponse.model_validate(h) for h in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{hospital_id}", response_model=HospitalResponse)
def get_hospital(
    hospital_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.HOSPITALS_READ.value)),
) -> HospitalResponse:
    verify_hospital_scope(current_user, hospital_id)
    hospital = HospitalRepository(db).get_by_id(hospital_id)
    if hospital is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found")
    return HospitalResponse.model_validate(hospital)


@router.post("", response_model=HospitalResponse, status_code=status.HTTP_201_CREATED)
def create_hospital(
    payload: HospitalCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.USERS_MANAGE.value)),
) -> HospitalResponse:
    repo = HospitalRepository(db)
    code = payload.hospital_code.strip().upper()
    if repo.get_by_code(code):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Hospital code already exists",
        )

    created = repo.create(
        Hospital(
            hospital_code=code,
            hospital_name=payload.hospital_name.strip(),
            location=payload.location.strip(),
            hospital_type=payload.hospital_type.strip(),
            contact_email=payload.contact_email,
            group_code=payload.group_code,
            status=payload.status,
            is_simulated=payload.is_simulated,
        )
    )
    AuditService(db).record(
        action="hospital.created",
        resource_type="hospital",
        resource_id=str(created.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
        metadata={"hospital_code": created.hospital_code, "is_simulated": created.is_simulated},
    )
    db.commit()
    db.refresh(created)
    return HospitalResponse.model_validate(created)


@router.patch("/{hospital_id}", response_model=HospitalResponse)
def update_hospital(
    hospital_id: UUID,
    payload: HospitalUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.HOSPITALS_MANAGE.value)),
) -> HospitalResponse:
    verify_hospital_scope(current_user, hospital_id)
    hospital = HospitalRepository(db).get_by_id(hospital_id)
    if hospital is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found")

    if payload.hospital_name is not None:
        hospital.hospital_name = payload.hospital_name.strip()
    if payload.location is not None:
        hospital.location = payload.location.strip()
    if payload.hospital_type is not None:
        hospital.hospital_type = payload.hospital_type.strip()
    if payload.contact_email is not None:
        hospital.contact_email = payload.contact_email
    if payload.group_code is not None:
        hospital.group_code = payload.group_code
    if payload.status is not None:
        hospital.status = payload.status

    AuditService(db).record(
        action="hospital.updated",
        resource_type="hospital",
        resource_id=str(hospital.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
        metadata={"status": hospital.status},
    )
    db.commit()
    db.refresh(hospital)
    return HospitalResponse.model_validate(hospital)


@router.patch("/{hospital_id}/status", response_model=HospitalResponse)
def update_hospital_status(
    hospital_id: UUID,
    payload: HospitalStatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.HOSPITALS_MANAGE.value)),
) -> HospitalResponse:
    verify_hospital_scope(current_user, hospital_id)
    hospital = HospitalRepository(db).get_by_id(hospital_id)
    if hospital is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found")

    hospital.status = payload.status
    AuditService(db).record(
        action="hospital.status_updated",
        resource_type="hospital",
        resource_id=str(hospital.id),
        actor_user_id=current_user.id,
        ip_address=get_client_ip(request),
        metadata={"hospital_code": hospital.hospital_code, "status": payload.status},
    )
    db.commit()
    db.refresh(hospital)
    return HospitalResponse.model_validate(hospital)


@router.get("/{hospital_id}/datasets")
def get_hospital_datasets(
    hospital_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.DATASETS_READ.value)),
) -> dict:
    verify_hospital_scope(current_user, hospital_id)
    hospital = HospitalRepository(db).get_by_id(hospital_id)
    if hospital is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found")

    partitions = PartitionRepository(db).list_for_hospital(hospital.id)
    ver_repo = DatasetVersionRepository(db)
    ds_repo = DatasetRepository(db)

    items = []
    for part in partitions:
        ver = ver_repo.get_by_id(part.dataset_version_id)
        ds = ds_repo.get_by_id(ver.dataset_id, include_archived=True) if ver else None
        items.append(
            {
                "partition_id": str(part.id),
                "dataset_id": str(ds.id) if ds else None,
                "dataset_name": ds.dataset_name if ds else "Unknown",
                "dataset_version_id": str(part.dataset_version_id),
                "version_label": ver.version_label if ver else None,
                "total_samples": part.total_samples,
                "positive_samples": part.positive_samples,
                "negative_samples": part.negative_samples,
                "positive_ratio": part.positive_ratio,
                "distribution_strategy": part.distribution_strategy,
                "dirichlet_alpha": part.dirichlet_alpha,
                "created_at": part.created_at.isoformat(),
            }
        )

    return {
        "hospital_id": str(hospital.id),
        "hospital_code": hospital.hospital_code,
        "hospital_name": hospital.hospital_name,
        "is_simulated": hospital.is_simulated,
        "partitions": items,
    }


@router.get("/{hospital_id}/statistics")
def get_hospital_statistics(
    hospital_id: UUID,
    dataset_version_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.DATASETS_STATISTICS_READ.value)),
) -> dict:
    verify_hospital_scope(current_user, hospital_id)
    hospital = HospitalRepository(db).get_by_id(hospital_id)
    if hospital is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found")

    stat = StatisticsRepository(db).get_for_hospital(
        hospital.id, dataset_version_id=dataset_version_id
    )
    if stat is None:
        return {
            "hospital_id": str(hospital.id),
            "hospital_code": hospital.hospital_code,
            "hospital_name": hospital.hospital_name,
            "has_statistics": False,
            "statistics": None,
            "message": "No processed dataset partition available yet for this hospital.",
        }

    return {
        "hospital_id": str(hospital.id),
        "hospital_code": hospital.hospital_code,
        "hospital_name": hospital.hospital_name,
        "dataset_version_id": str(stat.dataset_version_id),
        "has_statistics": True,
        "statistics": stat.stats_payload,
    }
