from typing import Any
from uuid import UUID

import numpy as np
import pandas as pd
import torch
from sqlalchemy.orm import Session

from app.ml.data_loader import MLDataLoader
from app.ml.evaluation import apply_platt_calibrator
from app.ml.explainability import (
    estimate_mlp_mc_dropout_uncertainty,
    explain_lr_prediction,
    explain_mlp_prediction,
)
from app.models.module2 import ClinicalPrediction, MLModel
from app.repositories.module2_repo import ClinicalPredictionRepository, MLModelRepository
from app.services.audit_service import AuditService
from app.services.model_service import ModelRegistryAndTrainingService
from app.services.storage_service import StorageService


def categorize_risk(probability: float) -> str:
    if probability < 0.30:
        return "low"
    if probability < 0.60:
        return "medium"
    return "high"


class ClinicalPredictionService:
    def __init__(self, db: Session, storage: StorageService | None = None):
        self.db = db
        self.storage = storage or StorageService()
        self.loader = MLDataLoader(db=db, storage=self.storage)
        self.model_service = ModelRegistryAndTrainingService(db=db, storage=self.storage)

    def _map_clinical_inputs_to_raw_row(
        self,
        clinical_inputs: dict[str, Any],
        raw_feature_cols: list[str],
        numeric_columns: list[str],
    ) -> pd.DataFrame:
        """
        Maps validated clinical API inputs strictly onto Module 1 raw_feature_cols
        without silently substituting fake defaults where a column exists in the schema.
        Missing optional schema columns are passed as np.nan so the fitted Module 1
        SimpleImputer applies the exact training-time imputation strategy.
        """
        row: dict[str, Any] = {}
        numeric_set = set(numeric_columns)

        for col in raw_feature_cols:
            if col in clinical_inputs and clinical_inputs[col] is not None:
                row[col] = clinical_inputs[col]
            else:
                row[col] = np.nan

        df = pd.DataFrame([row], columns=raw_feature_cols)
        for col in raw_feature_cols:
            if col in numeric_set:
                df[col] = pd.to_numeric(df[col], errors="coerce")
            else:
                df[col] = df[col].where(df[col].notna(), np.nan)
        return df

    def predict(
        self,
        *,
        clinical_inputs: dict[str, Any],
        model_id: UUID | None,
        threshold: float,
        created_by: UUID,
        hospital_id: UUID | None,
        ip_address: str | None = None,
    ) -> tuple[ClinicalPrediction, MLModel]:
        model_repo = MLModelRepository(self.db)
        model = (
            model_repo.get_by_id(model_id)
            if model_id is not None
            else model_repo.get_active()
        )
        if model is None:
            raise ValueError("No active trained model found. Train and activate a model first.")
        if model.training_status != "trained":
            raise ValueError(f"Selected model is not ready for inference (status={model.training_status}).")

        bundle = self.model_service.load_registered_model_artifact(model)
        prep_bundle = self.loader.load_preprocessor_bundle(model.dataset_version_id)
        preprocessor = prep_bundle["preprocessor"]
        raw_feature_cols = list(prep_bundle["feature_cols"])
        numeric_columns = list(prep_bundle["numeric_columns"])
        feature_names = list(prep_bundle["feature_names"])

        raw_df = self._map_clinical_inputs_to_raw_row(
            clinical_inputs, raw_feature_cols, numeric_columns
        )
        X_proc = preprocessor.transform(raw_df)
        if X_proc.shape[1] != len(feature_names):
            raise ValueError("Preprocessed feature vector dimension mismatch.")

        calibrator = bundle.get("calibrator")
        if model.model_type == "logistic_regression":
            lr_model = bundle["model"]
            raw_prob = float(lr_model.predict_proba(X_proc)[:, 1][0])
            cal_prob = (
                float(apply_platt_calibrator(calibrator, np.array([raw_prob]))[0])
                if calibrator is not None
                else None
            )
            explanation = explain_lr_prediction(
                lr_model, X_proc, clinical_inputs, feature_names, top_k=5
            )
            uncertainty = {
                "available": False,
                "method": "none",
                "reason": "Logistic Regression outputs a deterministic point probability without Monte Carlo variance.",
            }
        else:
            mlp_model = bundle["model"]
            mlp_model.eval()
            device = next(mlp_model.parameters()).device
            with torch.no_grad():
                x_t = torch.tensor(X_proc, dtype=torch.float32, device=device)
                raw_prob = float(torch.sigmoid(mlp_model(x_t)).item())
            cal_prob = (
                float(apply_platt_calibrator(calibrator, np.array([raw_prob]))[0])
                if calibrator is not None
                else None
            )
            explanation = explain_mlp_prediction(
                mlp_model, X_proc, clinical_inputs, feature_names, top_k=5
            )
            uncertainty = estimate_mlp_mc_dropout_uncertainty(mlp_model, X_proc, n_samples=20)

        effective_prob = cal_prob if cal_prob is not None else raw_prob
        predicted_class = 1 if effective_prob >= threshold else 0
        risk_category = categorize_risk(effective_prob)

        # Persist ONLY prediction summary (no patient identifiers, names, or raw personal fields)
        record = ClinicalPredictionRepository(self.db).create(
            ClinicalPrediction(
                model_id=model.id,
                dataset_version_id=model.dataset_version_id,
                hospital_id=hospital_id,
                probability=round(raw_prob, 6),
                calibrated_probability=round(cal_prob, 6) if cal_prob is not None else None,
                predicted_class=predicted_class,
                risk_category=risk_category,
                threshold=threshold,
                uncertainty_summary=uncertainty,
                explanation_summary=explanation,
                created_by=created_by,
            )
        )
        AuditService(self.db).record(
            action="clinical.prediction_generated",
            resource_type="clinical_prediction",
            resource_id=str(record.id),
            actor_user_id=created_by,
            ip_address=ip_address,
            metadata={
                "model_id": str(model.id),
                "risk_category": risk_category,
                "predicted_class": predicted_class,
            },
        )
        self.db.commit()
        self.db.refresh(record)
        return record, model
