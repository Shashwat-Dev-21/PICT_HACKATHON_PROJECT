from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import require_permissions, verify_hospital_scope
from app.core.permissions import Permission
from app.database.session import get_db
from app.models.entities import User
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.module1_repo import PartitionRepository
from app.schemas.preprocessing import PartitionResponse

router = APIRouter(prefix="/partitions", tags=["partitions"])


@router.get("/{partition_id}", response_model=PartitionResponse)
def get_partition(
    partition_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permissions(Permission.PARTITIONS_READ.value)),
) -> PartitionResponse:
    partition = PartitionRepository(db).get_by_id(partition_id)
    if partition is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Partition not found")

    verify_hospital_scope(current_user, partition.hospital_id)
    hospital = HospitalRepository(db).get_by_id(partition.hospital_id)

    res = PartitionResponse.model_validate(partition)
    res.hospital_code = hospital.hospital_code if hospital else None
    res.hospital_name = hospital.hospital_name if hospital else None
    return res
