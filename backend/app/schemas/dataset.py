from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class DatasetResponse(BaseModel):
    id: UUID
    dataset_name: str
    filename: str
    storage_key: str
    storage_backend: str
    checksum: str
    file_size: int
    row_count: int
    column_count: int
    source: str
    dataset_version: str
    upload_status: str
    validation_report: dict[str, Any] = Field(default_factory=dict)
    uploaded_by: UUID | None = None
    uploaded_at: datetime
    is_simulated: bool
    is_archived: bool

    model_config = ConfigDict(from_attributes=True)


class DatasetPreviewResponse(BaseModel):
    dataset_id: UUID
    columns: list[str]
    scrubbed_identifiers: list[str]
    rows: list[dict[str, Any]]
    total_rows: int


class DatasetVersionResponse(BaseModel):
    id: UUID
    dataset_id: UUID
    version_number: int
    version_label: str
    status: str
    preprocessing_config: dict[str, Any]
    split_config: dict[str, Any]
    partition_config: dict[str, Any]
    feature_names: list[str]
    preprocessor_storage_key: str | None = None
    train_storage_key: str | None = None
    test_storage_key: str | None = None
    train_row_count: int | None = None
    test_row_count: int | None = None
    unique_train_patients: int | None = None
    unique_test_patients: int | None = None
    patient_overlap_count: int | None = None
    removed_row_count: int | None = None
    removal_reasons: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
