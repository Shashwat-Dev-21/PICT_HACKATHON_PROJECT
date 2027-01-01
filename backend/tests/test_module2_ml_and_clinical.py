from uuid import UUID

import numpy as np
import pytest

from app.ml.data_loader import MLDataLoader
from app.ml.evaluation import evaluate_predictions
from app.ml.networks import (
    create_model,
    extract_model_parameters,
    load_model_parameters,
    validate_architecture_compatibility,
)
from app.models.entities import Hospital
from app.models.module1 import HospitalDatasetPartition
from app.services.model_service import ModelRegistryAndTrainingService
from scripts.generate_synthetic_uci_fixture import generate_synthetic_uci_dataframe
from tests.conftest import login_as


def _upload_and_prepare_dataset(client, csrf: str, n_patients: int = 240, seed: int = 42):
    df = generate_synthetic_uci_dataframe(n_patients=n_patients, seed=seed)
    csv_bytes = df.to_csv(index=False).encode("utf-8")
    up = client.post(
        "/api/v1/datasets/upload",
        data={
            "dataset_name": "Module2 Synthetic Diabetes",
            "source": "Synthetic Dev Fixture",
            "is_simulated": "true",
        },
        files={"file": ("mod2_synth.csv", csv_bytes, "text/csv")},
        headers={"X-CSRF-Token": csrf},
    )
    assert up.status_code == 201, up.text
    dataset_id = up.json()["id"]

    prep = client.post(
        f"/api/v1/datasets/{dataset_id}/preprocess",
        json={"dirichlet_alpha": 0.6, "partition_seed": seed, "min_samples_per_hospital": 5},
        headers={"X-CSRF-Token": csrf},
    )
    assert prep.status_code == 202, prep.text
    job = client.get(f"/api/v1/preprocessing-jobs/{prep.json()['id']}").json()
    assert job["status"] == "completed", job
    return dataset_id, job["dataset_version_id"]


def test_module1_loader_and_module3_weight_contract(client, db_session, test_storage):
    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")
    _, version_id_str = _upload_and_prepare_dataset(client, csrf, n_patients=160, seed=10)
    version_id = UUID(version_id_str)

    loader = MLDataLoader(db=db_session, storage=test_storage)
    train_b = loader.load_training_data(version_id)
    test_b = loader.load_test_data(version_id)
    schema = loader.get_feature_schema(version_id)

    assert train_b.feature_names == test_b.feature_names == schema.feature_names
    assert "patient_nbr" not in schema.feature_names
    assert "encounter_id" not in schema.feature_names
    assert train_b.patient_ids is not None

    with pytest.raises(ValueError):
        loader.validate_feature_compatibility(schema.feature_names, ["wrong_col"])

    # Verify Module 3 reusable factory & weight utilities
    mlp_a = create_model("mlp", input_dim=len(schema.feature_names))
    mlp_b = create_model("mlp", input_dim=len(schema.feature_names))
    params = extract_model_parameters(mlp_a)
    assert validate_architecture_compatibility(mlp_b, params) is True
    load_model_parameters(mlp_b, params)
    for p1, p2 in zip(extract_model_parameters(mlp_a), extract_model_parameters(mlp_b)):
        assert np.allclose(p1, p2)


def test_single_class_evaluation_and_insufficient_local_partition(client, db_session, test_storage):
    # Single-class evaluation skips AUROC/AUPRC cleanly
    eval_res = evaluate_predictions(np.array([0, 0, 0, 0]), np.array([0.1, 0.2, 0.3, 0.4]))
    assert eval_res["roc_auc"] is None
    assert eval_res["pr_auc"] is None
    assert "roc_auc" in eval_res["unavailable_reasons"]

    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")
    # Small dataset where some partitions may be small or we force a single-class test
    _, version_id_str = _upload_and_prepare_dataset(client, csrf, n_patients=80, seed=7)
    version_id = UUID(version_id_str)

    # Override H-015 partition in test DB with single-class / tiny CSV to verify guard
    h15 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-015").first()
    part = (
        db_session.query(HospitalDatasetPartition)
        .filter(
            HospitalDatasetPartition.hospital_id == h15.id,
            HospitalDatasetPartition.dataset_version_id == version_id,
        )
        .first()
    )
    import io
    import pandas as pd

    loader = MLDataLoader(db=db_session, storage=test_storage)
    schema = loader.get_feature_schema(version_id)
    tiny_df = pd.DataFrame(np.zeros((5, len(schema.feature_names))), columns=schema.feature_names)
    tiny_df["target"] = 0
    buf = io.BytesIO()
    tiny_df.to_csv(buf, index=False, compression="gzip")
    stored = test_storage.save_bytes(part.storage_key, buf.getvalue(), "application/gzip")
    part.checksum = stored.checksum
    db_session.commit()

    train_res = client.post(
        "/api/v1/models/train",
        json={
            "model_type": "logistic_regression",
            "training_type": "local",
            "dataset_version_id": version_id_str,
            "hospital_id": str(h15.id),
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert train_res.status_code == 202
    job = client.get(f"/api/v1/models/training-jobs/{train_res.json()['id']}").json()
    assert job["status"] == "completed"
    skipped_model = client.get(f"/api/v1/models/{job['result_model_id']}").json()
    assert skipped_model["training_status"] == "single_class"
    assert skipped_model["metrics"].get("roc_auc") is None
    assert skipped_model["status_reason"]


def test_end_to_end_centralized_lr_mlp_local_compare_predict_and_rbac(
    client, db_session, test_storage
):
    csrf = login_as(client, "admin@mednexus.ai", "Admin@123")
    _, version_id_str = _upload_and_prepare_dataset(client, csrf, n_patients=260, seed=42)

    # 1. Train Centralized Logistic Regression
    lr_job_res = client.post(
        "/api/v1/models/train",
        json={
            "model_type": "logistic_regression",
            "training_type": "centralized",
            "dataset_version_id": version_id_str,
            "hyperparameters": {"C": 1.0, "max_iter": 500},
            "random_seed": 42,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert lr_job_res.status_code == 202, lr_job_res.text
    lr_job = client.get(f"/api/v1/models/training-jobs/{lr_job_res.json()['id']}").json()
    assert lr_job["status"] == "completed", lr_job
    lr_model_id = lr_job["result_model_id"]

    lr_model = client.get(f"/api/v1/models/{lr_model_id}").json()
    assert lr_model["training_status"] == "trained"
    assert lr_model["metrics"]["roc_auc"] is not None
    assert lr_model["metrics"]["brier_score"] is not None
    assert lr_model["calibration_data"]["available"] is True
    assert lr_model["is_active"] is True

    # 2. Train Centralized PyTorch MLP
    mlp_job_res = client.post(
        "/api/v1/models/train",
        json={
            "model_type": "mlp",
            "training_type": "centralized",
            "dataset_version_id": version_id_str,
            "hyperparameters": {"epochs": 6, "batch_size": 32, "learning_rate": 0.002, "patience": 3},
            "random_seed": 42,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert mlp_job_res.status_code == 202
    mlp_job = client.get(f"/api/v1/models/training-jobs/{mlp_job_res.json()['id']}").json()
    assert mlp_job["status"] == "completed", mlp_job
    mlp_model_id = mlp_job["result_model_id"]

    mlp_history = client.get(f"/api/v1/models/{mlp_model_id}/history").json()
    assert len(mlp_history) >= 1
    assert any(row["is_best_epoch"] for row in mlp_history)

    # 3. Train Local Hospital Baseline for H-001
    h1 = db_session.query(Hospital).filter(Hospital.hospital_code == "H-001").first()
    local_res = client.post(
        "/api/v1/models/train",
        json={
            "model_type": "logistic_regression",
            "training_type": "local",
            "dataset_version_id": version_id_str,
            "hospital_id": str(h1.id),
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert local_res.status_code == 202
    local_job = client.get(f"/api/v1/models/training-jobs/{local_res.json()['id']}").json()
    assert local_job["status"] == "completed"

    # 4. Activate MLP and verify comparison + analytics endpoints
    act = client.patch(
        f"/api/v1/models/{mlp_model_id}/activate",
        headers={"X-CSRF-Token": csrf},
    )
    assert act.status_code == 200
    assert act.json()["is_active"] is True

    cmp_res = client.get(f"/api/v1/models/compare?dataset_version_id={version_id_str}")
    assert cmp_res.status_code == 200
    assert cmp_res.json()["count"] == 3

    cal_res = client.get(f"/api/v1/models/analytics/calibration?model_id={mlp_model_id}")
    assert cal_res.status_code == 200
    assert cal_res.json()["calibration"]["available"] is True

    # 5. Doctor clinical prediction (uses active MLP + InputxGradient + MC Dropout)
    doc_csrf = login_as(client, "doctor@mednexus.ai", "Doctor@123")
    # Doctor must be blocked from training or activating
    assert (
        client.post(
            "/api/v1/models/train",
            json={
                "model_type": "logistic_regression",
                "training_type": "centralized",
                "dataset_version_id": version_id_str,
            },
            headers={"X-CSRF-Token": doc_csrf},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/models/{lr_model_id}/activate",
            headers={"X-CSRF-Token": doc_csrf},
        ).status_code
        == 403
    )

    pred_res = client.post(
        "/api/v1/clinical/predict",
        json={
            "age": "[70-80)",
            "gender": "Female",
            "race": "Caucasian",
            "admission_type_id": 1,
            "time_in_hospital": 7,
            "num_lab_procedures": 55,
            "num_procedures": 2,
            "num_medications": 18,
            "number_outpatient": 1,
            "number_emergency": 2,
            "number_inpatient": 3,
            "number_diagnoses": 8,
            "max_glu_serum": ">200",
            "A1Cresult": ">8",
            "insulin": "Up",
            "change": "Ch",
            "diabetesMed": "Yes",
        },
        headers={"X-CSRF-Token": doc_csrf},
    )
    assert pred_res.status_code == 200, pred_res.text
    pred_body = pred_res.json()
    assert 0.0 <= pred_body["probability"] <= 1.0
    assert pred_body["risk_category"] in ("low", "medium", "high")
    assert pred_body["explanation"]["method"] == "input_x_gradient"
    assert len(pred_body["explanation"]["top_features"]) == 5
    assert all(np.isfinite(f["contribution"]) for f in pred_body["explanation"]["top_features"])
    assert pred_body["uncertainty"]["available"] is True
    assert pred_body["uncertainty"]["method"] == "monte_carlo_dropout"
    assert pred_body["uncertainty"]["sample_count"] == 20

    # Also test explicit LR prediction + coefficient explanation
    lr_pred = client.post(
        "/api/v1/clinical/predict",
        json={"model_id": lr_model_id, "number_inpatient": 3, "A1Cresult": ">8"},
        headers={"X-CSRF-Token": doc_csrf},
    )
    assert lr_pred.status_code == 200
    assert lr_pred.json()["explanation"]["method"] == "logistic_regression_coefficients"

    # Privacy Officer cannot predict (403), can compare models (200)
    priv_csrf = login_as(client, "privacy@mednexus.ai", "Privacy@123")
    assert (
        client.post(
            "/api/v1/clinical/predict",
            json={"number_inpatient": 1},
            headers={"X-CSRF-Token": priv_csrf},
        ).status_code
        == 403
    )
    assert client.get("/api/v1/models/compare").status_code == 200
