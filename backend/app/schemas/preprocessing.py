from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PreprocessRequest(BaseModel):
    test_size: float = Field(default=0.2, ge=0.1, le=0.4)
    random_seed: int = Field(default=42, ge=0, le=999999)
    numeric_impute_strategy: str = Field(default="median", pattern="^(median|mean)$")
    categorical_impute_strategy: str = Field(
        default="constant", pattern="^(constant|most_frequent)$"
    )
    scale_numeric: bool = True
    exclude_discharge_disposition: bool = True
    extra_excluded_columns: list[str] = Field(default_factory=list)
    dirichlet_alpha: float = Field(default=0.5, gt=0.0, le=100.0)
    partition_seed: int = Field(default=42, ge=0, le=999999)
    min_samples_per_hospital: int = Field(default=5, ge=1, le=100)
    force: bool = False


class PreprocessingJobResponse(BaseModel):
    id: UUID
    dataset_id: UUID
    dataset_version_id: UUID
    status: str
    progress: int
    current_step: str
    config_hash: str | None = None
    validation_result: dict[str, Any] = Field(default_factory=dict)
    result_summary: dict[str, Any] = Field(default_factory=dict)
    started_at: datetime | None = None
    completed_at: datetime | None = None
    error_summary: str | None = None
    created_by: UUID | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PartitionResponse(BaseModel):
    id: UUID
    hospital_id: UUID
    hospital_code: str | None = None
    hospital_name: str | None = None
    dataset_version_id: UUID
    total_samples: int
    positive_samples: int
    negative_samples: int
    positive_ratio: float
    negative_ratio: float
    feature_summary: dict[str, Any] = Field(default_factory=dict)
    storage_key: str
    checksum: str
    partition_seed: int
    distribution_strategy: str
    dirichlet_alpha: float
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
