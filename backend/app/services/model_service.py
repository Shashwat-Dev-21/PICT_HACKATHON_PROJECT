import hashlib
import io
import json
from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

import joblib
import numpy as np
import torch
from sqlalchemy.orm import Session, sessionmaker

from app.ml.data_loader import MLDataLoader, split_train_validation
from app.ml.evaluation import (
    apply_platt_calibrator,
    compute_calibration_report,
    evaluate_predictions,
)
from app.ml.networks import create_model
from app.ml.trainers import train_logistic_regression, train_pytorch_mlp
from app.models.module2 import (
    MLModel,
    ModelEvaluation,
    ModelTrainingHistory,
    ModelTrainingJob,
)
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.module2_repo import (
    MLModelRepository,
    ModelEvaluationRepository,
    ModelHistoryRepository,
    ModelTrainingJobRepository,
)
from app.services.audit_service import AuditService
from app.services.storage_service import StorageService


def _compute_job_hash(payload: dict[str, Any]) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()


class ModelRegistryAndTrainingService:
    def __init__(self, db: Session, storage: StorageService | None = None):
        self.db = db
        self.storage = storage or StorageService()
        self.loader = MLDataLoader(db=db, storage=self.storage)

    def create_training_job(
        self,
        *,
        model_type: str,
        training_type: str,
        dataset_version_id: UUID,
        hospital_id: UUID | None,
        hyperparameters: dict[str, Any],
        random_seed: int,
        created_by: UUID,
        force: bool = False,
        ip_address: str | None = None,
    ) -> tuple[ModelTrainingJob, bool]:
        if model_type not in ("logistic_regression", "mlp"):
            raise ValueError("model_type must be 'logistic_regression' or 'mlp'.")
        if training_type not in ("centralized", "local"):
            raise ValueError("training_type must be 'centralized' or 'local'.")
        if training_type == "local" and hospital_id is None:
            raise ValueError("hospital_id is required for local hospital training.")
        if training_type == "centralized" and hospital_id is not None:
            raise ValueError("hospital_id must be omitted for centralized training.")

        # Validate dataset version exists & is ready
        self.loader.get_feature_schema(dataset_version_id)
        if hospital_id is not None:
            hosp = HospitalRepository(self.db).get_by_id(hospital_id)
            if hosp is None:
                raise ValueError("Specified hospital not found.")

        cfg_hash = _compute_job_hash(
            {
                "model_type": model_type,
                "training_type": training_type,
                "dataset_version_id": str(dataset_version_id),
                "hospital_id": str(hospital_id) if hospital_id else None,
                "hyperparameters": hyperparameters,
                "random_seed": random_seed,
            }
        )
        job_repo = ModelTrainingJobRepository(self.db)
        if not force:
            existing = job_repo.find_matching_active_or_done(cfg_hash)
            if existing is not None:
                return existing, True

        job = job_repo.create(
            ModelTrainingJob(
                model_type=model_type,
                training_type=training_type,
                dataset_version_id=dataset_version_id,
                hospital_id=hospital_id,
                hyperparameters=hyperparameters,
                random_seed=random_seed,
                status="pending",
                progress=0,
                current_step="queued",
                config_hash=cfg_hash,
                created_by=created_by,
            )
        )
        AuditService(self.db).record(
            action="model.training_queued",
            resource_type="model_training_job",
            resource_id=str(job.id),
            actor_user_id=created_by,
            ip_address=ip_address,
            metadata={
                "model_type": model_type,
                "training_type": training_type,
                "dataset_version_id": str(dataset_version_id),
                "hospital_id": str(hospital_id) if hospital_id else None,
            },
        )
        self.db.commit()
        self.db.refresh(job)
        return job, False

    def execute_training_job(self, job_id: UUID) -> ModelTrainingJob:
        job_repo = ModelTrainingJobRepository(self.db)
        model_repo = MLModelRepository(self.db)
        eval_repo = ModelEvaluationRepository(self.db)
        hist_repo = ModelHistoryRepository(self.db)

        job = job_repo.get_by_id(job_id)
        if job is None:
            raise ValueError("Model training job not found.")
        if job.status == "cancelled":
            return job

        try:
            job.status = "loading_data"
            job.progress = 15
            job.current_step = "loading_module1_processed_data"
            job.started_at = datetime.now(timezone.utc)
            self.db.commit()

            schema = self.loader.get_feature_schema(job.dataset_version_id)
            test_bundle = self.loader.load_test_data(job.dataset_version_id)

            hospital = (
                HospitalRepository(self.db).get_by_id(job.hospital_id)
                if job.hospital_id
                else None
            )
            if job.training_type == "centralized":
                train_bundle = self.loader.load_training_data(job.dataset_version_id)
                model_name = (
                    "Centralized Logistic Regression"
                    if job.model_type == "logistic_regression"
                    else "Centralized PyTorch MLP"
                )
            else:
                train_bundle = self.loader.load_hospital_partition(
                    job.hospital_id, job.dataset_version_id
                )
                code = hospital.hospital_code if hospital else str(job.hospital_id)
                model_name = (
                    f"Local {code} Logistic Regression"
                    if job.model_type == "logistic_regression"
                    else f"Local {code} PyTorch MLP"
                )

            self.loader.validate_feature_compatibility(
                schema.feature_names, train_bundle.feature_names
            )
            self.loader.validate_feature_compatibility(
                schema.feature_names, test_bundle.feature_names
            )

            sample_count = int(len(train_bundle.y))
            pos_count = int((train_bundle.y == 1).sum())
            neg_count = sample_count - pos_count
            version_label = model_repo.next_version_label(model_name)

            feature_schema_dict = {
                "feature_names": schema.feature_names,
                "raw_feature_cols": schema.raw_feature_cols,
                "numeric_columns": schema.numeric_columns,
                "categorical_columns": schema.categorical_columns,
                "target_definition": schema.target_definition,
                "input_dim": len(schema.feature_names),
            }

            # Guard insufficient data or single-class partitions cleanly (never invent AUROC)
            min_required = 15 if job.model_type == "mlp" else 10
            if len(np.unique(train_bundle.y)) < 2 or sample_count < min_required:
                reason = (
                    f"Single-class training data (pos={pos_count}, neg={neg_count})."
                    if len(np.unique(train_bundle.y)) < 2
                    else f"Insufficient samples ({sample_count} < {min_required} required)."
                )
                status_tag = (
                    "single_class"
                    if len(np.unique(train_bundle.y)) < 2
                    else "insufficient_data"
                )
                skipped_model = model_repo.create(
                    MLModel(
                        model_name=model_name,
                        model_type=job.model_type,
                        model_version=version_label,
                        training_type=job.training_type,
                        hospital_id=job.hospital_id,
                        dataset_version_id=job.dataset_version_id,
                        algorithm=job.model_type,
                        hyperparameters=job.hyperparameters,
                        feature_schema=feature_schema_dict,
                        metrics={"unavailable_reason": reason},
                        sample_count=sample_count,
                        positive_count=pos_count,
                        negative_count=neg_count,
                        training_status=status_tag,
                        status_reason=reason,
                        is_active=False,
                        created_by=job.created_by,
                    )
                )
                job.status = "completed"
                job.progress = 100
                job.current_step = f"skipped_{status_tag}"
                job.completed_at = datetime.now(timezone.utc)
                job.result_model_id = skipped_model.id
                self.db.commit()
                self.db.refresh(job)
                return job

            job.status = "training"
            job.progress = 45
            job.current_step = f"training_{job.model_type}"
            self.db.commit()

            X_tr, y_tr, X_val, y_val = split_train_validation(
                train_bundle.X,
                train_bundle.y,
                patient_ids=train_bundle.patient_ids,
                val_fraction=0.15,
                seed=job.random_seed,
            )
            if len(np.unique(y_tr)) < 2:
                raise ValueError("single_class: Internal training split lost minority class.")

            model_id = uuid4()
            threshold = float(job.hyperparameters.get("threshold", 0.5))
            artifact_key = f"artifacts/models/{model_id}/model.joblib"

            if job.model_type == "logistic_regression":
                trained = train_logistic_regression(
                    X_tr,
                    y_tr,
                    X_val,
                    y_val,
                    schema.feature_names,
                    job.hyperparameters,
                    seed=job.random_seed,
                )
                duration_sec = trained.duration_sec
                calibrator = trained.calibrator
                global_imp = {
                    "method": "logistic_regression_coefficients",
                    "features": trained.global_importance,
                }
                val_probs = trained.val_probs
                raw_test_probs = trained.model.predict_proba(test_bundle.X)[:, 1]

                buf = io.BytesIO()
                joblib.dump(
                    {
                        "model_type": "logistic_regression",
                        "model": trained.model,
                        "calibrator": calibrator,
                        "feature_names": schema.feature_names,
                        "hyperparameters": job.hyperparameters,
                    },
                    buf,
                )
                artifact_bytes = buf.getvalue()
                epoch_history: list[dict[str, Any]] = []
                algo_desc = "Scikit-learn LogisticRegression (lbfgs)"
            else:
                trained_mlp = train_pytorch_mlp(
                    X_tr,
                    y_tr,
                    X_val,
                    y_val,
                    schema.feature_names,
                    job.hyperparameters,
                    seed=job.random_seed,
                )
                duration_sec = trained_mlp.duration_sec
                calibrator = trained_mlp.calibrator
                global_imp = {
                    "method": "input_x_gradient",
                    "features": trained_mlp.global_importance,
                }
                val_probs = trained_mlp.val_probs

                trained_mlp.model.eval()
                device = next(trained_mlp.model.parameters()).device
                with torch.no_grad():
                    x_test_t = torch.tensor(
                        test_bundle.X, dtype=torch.float32, device=device
                    )
                    raw_test_probs = (
                        torch.sigmoid(trained_mlp.model(x_test_t)).cpu().numpy()
                    )

                artifact_key = f"artifacts/models/{model_id}/model.pt"
                buf = io.BytesIO()
                torch.save(
                    {
                        "model_type": "mlp",
                        "state_dict": trained_mlp.best_state_dict,
                        "input_dim": len(schema.feature_names),
                        "dropout": float(job.hyperparameters.get("dropout", 0.2)),
                        "calibrator": calibrator,
                        "feature_names": schema.feature_names,
                        "best_epoch": trained_mlp.best_epoch,
                        "hyperparameters": job.hyperparameters,
                    },
                    buf,
                )
                artifact_bytes = buf.getvalue()
                epoch_history = trained_mlp.history
                algo_desc = "PyTorch DiabetesMLP (LayerNorm + ReLU + Dropout)"

            job.status = "evaluating"
            job.progress = 75
            job.current_step = "evaluating_on_validation_and_held_out_test"
            self.db.commit()

            val_metrics = evaluate_predictions(y_val, val_probs, threshold=threshold)
            test_metrics = evaluate_predictions(
                test_bundle.y, raw_test_probs, threshold=threshold
            )
            calibration_report = compute_calibration_report(
                test_bundle.y, raw_test_probs, calibrator=calibrator
            )

            calibrated_test_probs = apply_platt_calibrator(calibrator, raw_test_probs)
            cal_test_metrics = evaluate_predictions(
                test_bundle.y, calibrated_test_probs, threshold=threshold
            )
            test_metrics["calibrated_brier_score"] = cal_test_metrics["brier_score"]

            job.status = "saving_artifact"
            job.progress = 90
            job.current_step = "persisting_model_artifact_and_registry"
            self.db.commit()

            stored = self.storage.save_bytes(
                artifact_key, artifact_bytes, content_type="application/octet-stream"
            )

            ml_model = model_repo.create(
                MLModel(
                    id=model_id,
                    model_name=model_name,
                    model_type=job.model_type,
                    model_version=version_label,
                    training_type=job.training_type,
                    hospital_id=job.hospital_id,
                    dataset_version_id=job.dataset_version_id,
                    algorithm=algo_desc,
                    hyperparameters=job.hyperparameters,
                    feature_schema=feature_schema_dict,
                    metrics=test_metrics,
                    calibration_data=calibration_report,
                    global_feature_importance=global_imp,
                    artifact_storage_key=stored.storage_key,
                    artifact_storage_backend=stored.storage_backend,
                    artifact_checksum=stored.checksum,
                    training_duration_sec=duration_sec,
                    sample_count=sample_count,
                    positive_count=pos_count,
                    negative_count=neg_count,
                    training_status="trained",
                    is_active=False,
                    created_by=job.created_by,
                )
            )

            eval_repo.create(
                ModelEvaluation(
                    model_id=ml_model.id,
                    dataset_version_id=job.dataset_version_id,
                    evaluation_cohort="validation",
                    threshold=threshold,
                    sample_count=val_metrics["sample_count"],
                    positive_count=val_metrics["positive_count"],
                    negative_count=val_metrics["negative_count"],
                    metrics=val_metrics,
                    status="evaluated",
                )
            )
            eval_repo.create(
                ModelEvaluation(
                    model_id=ml_model.id,
                    dataset_version_id=job.dataset_version_id,
                    evaluation_cohort="global_held_out_test",
                    threshold=threshold,
                    sample_count=test_metrics["sample_count"],
                    positive_count=test_metrics["positive_count"],
                    negative_count=test_metrics["negative_count"],
                    metrics=test_metrics,
                    status="evaluated",
                )
            )

            for row in epoch_history:
                hist_repo.create(
                    ModelTrainingHistory(
                        model_id=ml_model.id,
                        epoch=row["epoch"],
                        train_loss=row["train_loss"],
                        val_loss=row["val_loss"],
                        val_auroc=row["val_auroc"],
                        is_best_epoch=row["is_best_epoch"],
                    )
                )

            # Auto-activate first trained centralized model if no model is active yet
            if model_repo.get_active() is None and job.training_type == "centralized":
                ml_model.is_active = True

            job.status = "completed"
            job.progress = 100
            job.current_step = "completed"
            job.completed_at = datetime.now(timezone.utc)
            job.result_model_id = ml_model.id

            AuditService(self.db).record(
                action="model.trained",
                resource_type="ml_model",
                resource_id=str(ml_model.id),
                actor_user_id=job.created_by,
                metadata={
                    "model_name": ml_model.model_name,
                    "training_type": ml_model.training_type,
                    "roc_auc": test_metrics.get("roc_auc"),
                    "brier_score": test_metrics.get("brier_score"),
                    "checksum": stored.checksum,
                },
            )
            self.db.commit()
            self.db.refresh(job)
            return job
        except Exception as exc:
            self.db.rollback()
            job = job_repo.get_by_id(job_id)
            if job is not None:
                job.status = "failed"
                job.current_step = "failed"
                job.completed_at = datetime.now(timezone.utc)
                job.error_summary = str(exc)
                AuditService(self.db).record(
                    action="model.training_failed",
                    resource_type="model_training_job",
                    resource_id=str(job.id),
                    actor_user_id=job.created_by,
                    metadata={"error": str(exc)},
                )
                self.db.commit()
                self.db.refresh(job)
                return job
            raise

    def load_registered_model_artifact(self, model: MLModel) -> dict[str, Any]:
        if model.training_status != "trained" or not model.artifact_storage_key:
            raise ValueError(
                f"Model '{model.model_name}' does not have a trained artifact (status={model.training_status})."
            )
        raw = self.storage.read_bytes(
            model.artifact_storage_key,
            expected_checksum=model.artifact_checksum,
            backend_hint=model.artifact_storage_backend,
        )
        if model.model_type == "logistic_regression":
            bundle = joblib.load(io.BytesIO(raw))
        else:
            bundle = torch.load(io.BytesIO(raw), map_location="cpu", weights_only=False)
            net = create_model(
                "mlp",
                input_dim=int(bundle["input_dim"]),
                dropout=float(bundle.get("dropout", 0.2)),
            )
            net.load_state_dict(bundle["state_dict"])
            net.eval()
            bundle["model"] = net

        expected_features = model.feature_schema.get("feature_names", [])
        self.loader.validate_feature_compatibility(
            expected_features, bundle["feature_names"]
        )
        return bundle

    def activate_model(
        self, model_id: UUID, actor_id: UUID, ip_address: str | None = None
    ) -> MLModel:
        repo = MLModelRepository(self.db)
        target = repo.get_by_id(model_id)
        if target is None:
            raise ValueError("Model not found.")
        if target.training_status != "trained" or not target.artifact_storage_key:
            raise ValueError("Only successfully trained models with verified artifacts can be activated.")

        current_active = repo.get_active()
        if current_active and current_active.id != target.id:
            current_active.is_active = False

        target.is_active = True
        AuditService(self.db).record(
            action="model.activated",
            resource_type="ml_model",
            resource_id=str(target.id),
            actor_user_id=actor_id,
            ip_address=ip_address,
            metadata={"model_name": target.model_name, "version": target.model_version},
        )
        self.db.commit()
        self.db.refresh(target)
        return target


def run_model_training_in_background(
    job_id: UUID,
    session_factory: sessionmaker,
    local_dir_override: str | None = None,
) -> None:
    with session_factory() as db:
        storage = StorageService(local_dir_override=local_dir_override)
        service = ModelRegistryAndTrainingService(db=db, storage=storage)
        service.execute_training_job(job_id)
