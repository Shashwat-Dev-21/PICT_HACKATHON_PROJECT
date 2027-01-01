from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ModelTrainRequest(BaseModel):
    model_type: str = Field(pattern="^(logistic_regression|mlp)$")
    training_type: str = Field(pattern="^(centralized|local)$")
    dataset_version_id: UUID
    hospital_id: UUID | None = None
    hyperparameters: dict[str, Any] = Field(default_factory=dict)
    random_seed: int = Field(default=42, ge=0, le=999999)
    force: bool = False


class LocalBaselinesBatchRequest(BaseModel):
    model_type: str = Field(pattern="^(logistic_regression|mlp)$")
    dataset_version_id: UUID
    hyperparameters: dict[str, Any] = Field(default_factory=dict)
    random_seed: int = Field(default=42, ge=0, le=999999)
    force: bool = False


class MLModelResponse(BaseModel):
    id: UUID
    model_name: str
    model_type: str
    model_version: str
    training_type: str
    hospital_id: UUID | None = None
    hospital_code: str | None = None
    dataset_version_id: UUID
    algorithm: str
    hyperparameters: dict[str, Any]
    feature_schema: dict[str, Any]
    metrics: dict[str, Any]
    calibration_data: dict[str, Any]
    global_feature_importance: dict[str, Any]
    artifact_storage_key: str | None = None
    artifact_checksum: str | None = None
    training_duration_sec: float | None = None
    sample_count: int
    positive_count: int
    negative_count: int
    training_status: str
    status_reason: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ModelTrainingJobResponse(BaseModel):
    id: UUID
    model_type: str
    training_type: str
    dataset_version_id: UUID
    hospital_id: UUID | None = None
    hyperparameters: dict[str, Any]
    random_seed: int
    status: str
    progress: int
    current_step: str
    result_model_id: UUID | None = None
    error_summary: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ModelEvaluationResponse(BaseModel):
    id: UUID
    model_id: UUID
    dataset_version_id: UUID
    evaluation_cohort: str
    threshold: float
    sample_count: int
    positive_count: int
    negative_count: int
    metrics: dict[str, Any]
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ModelTrainingHistoryResponse(BaseModel):
    epoch: int
    train_loss: float
    val_loss: float
    val_auroc: float | None = None
    is_best_epoch: bool

    model_config = ConfigDict(from_attributes=True)


class ClinicalPredictRequest(BaseModel):
    model_id: UUID | None = None
    threshold: float = Field(default=0.5, ge=0.05, le=0.95)
    age: str = Field(default="[60-70)", min_length=2, max_length=20)
    gender: str = Field(default="Female", pattern="^(Female|Male|Unknown/Invalid)$")
    race: str | None = Field(default="Caucasian", max_length=64)
    admission_type_id: int = Field(default=1, ge=1, le=8)
    time_in_hospital: int = Field(default=4, ge=1, le=30)
    num_lab_procedures: int = Field(default=40, ge=0, le=200)
    num_procedures: int = Field(default=1, ge=0, le=20)
    num_medications: int = Field(default=12, ge=0, le=100)
    number_outpatient: int = Field(default=0, ge=0, le=60)
    number_emergency: int = Field(default=0, ge=0, le=60)
    number_inpatient: int = Field(default=1, ge=0, le=60)
    number_diagnoses: int = Field(default=6, ge=1, le=20)
    max_glu_serum: str = Field(default="None", pattern="^(None|Norm|>200|>300)$")
    A1Cresult: str = Field(default="None", pattern="^(None|Norm|>7|>8)$")
    insulin: str = Field(default="Steady", pattern="^(No|Steady|Up|Down)$")
    change: str = Field(default="No", pattern="^(No|Ch)$")
    diabetesMed: str = Field(default="Yes", pattern="^(Yes|No)$")
    extra_features: dict[str, Any] = Field(default_factory=dict)


class ClinicalPredictionResponse(BaseModel):
    prediction_id: UUID
    model_id: UUID
    model_name: str
    model_version: str
    dataset_version_id: UUID
    probability: float
    calibrated_probability: float | None = None
    predicted_class: int
    risk_category: str
    threshold: float
    uncertainty: dict[str, Any]
    explanation: dict[str, Any]
    disclaimer: str = (
        "Research prototype risk signal only. Not a diagnosis or clinical recommendation."
    )
    created_at: datetime
