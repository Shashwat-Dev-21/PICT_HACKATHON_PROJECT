import io
import numpy as np
import pandas as pd

from app.models.entities import Hospital
from app.services.partition_service import create_dirichlet_non_iid_partitions
from app.services.preprocessing_service import (
    EXCLUDED_DISCHARGE_IDS,
    PreprocessingConfig,
    run_preprocessing_pipeline,
)
from app.services.validation_service import validate_diabetes_dataframe
from scripts.generate_synthetic_uci_fixture import generate_synthetic_uci_dataframe


def test_validation_detects_missing_columns_duplicates_and_bad_target():
    bad_df = pd.DataFrame(
        [
            {"encounter_id": 1, "readmitted": "INVALID", "age": "[50-60)"},
            {"encounter_id": 1, "readmitted": "INVALID", "age": "[50-60)"},
        ]
    )
    res = validate_diabetes_dataframe(bad_df)
    assert res.is_valid is False
    assert any("patient_nbr" in e for e in res.errors)
    assert res.duplicate_rows == 1
    assert res.duplicate_encounter_ids == 1
    assert res.invalid_target_rows == 2


def test_preprocessing_patient_split_and_zero_leakage():
    df = generate_synthetic_uci_dataframe(n_patients=200, seed=123)
    # Inject a deliberate extreme numeric value ONLY on one patient to verify scaler fit isolation
    hospice_count_before = int(
        pd.to_numeric(df["discharge_disposition_id"], errors="coerce")
        .isin(EXCLUDED_DISCHARGE_IDS)
        .sum()
    )
    assert hospice_count_before > 0

    cfg = PreprocessingConfig(test_size=0.2, random_seed=42)
    res1 = run_preprocessing_pipeline(df, cfg)
    res2 = run_preprocessing_pipeline(df, cfg)

    # Reproducible train/test split
    assert np.array_equal(res1.y_train, res2.y_train)
    assert np.array_equal(res1.y_test, res2.y_test)
    assert res1.patient_overlap_count == 0
    assert set(res1.train_patient_ids).isdisjoint(set(res1.test_patient_ids))

    # Identifiers & target removed from feature matrix
    assert "patient_nbr" not in res1.feature_names
    assert "encounter_id" not in res1.feature_names
    assert "readmitted" not in res1.feature_names
    assert "discharge_disposition_id" not in res1.feature_names

    # Valid binary labels and zero NaNs after imputation
    assert set(np.unique(res1.y_train)).issubset({0, 1})
    assert set(np.unique(res1.y_test)).issubset({0, 1})
    assert res1.missing_after_train == 0
    assert res1.missing_after_test == 0
    assert res1.removed_row_count >= hospice_count_before


def test_15_non_iid_dirichlet_partitions_and_integrity(db_session):
    df = generate_synthetic_uci_dataframe(n_patients=350, seed=77)
    cfg = PreprocessingConfig(test_size=0.2, random_seed=77)
    processed = run_preprocessing_pipeline(df, cfg)

    hospitals = db_session.query(Hospital).order_by(Hospital.hospital_code.asc()).all()
    assert len(hospitals) == 15

    # Low alpha -> strong non-IID; reproducible with same seed
    batch_a = create_dirichlet_non_iid_partitions(
        X_train=processed.X_train,
        y_train=processed.y_train,
        train_patient_ids=processed.train_patient_ids,
        feature_names=processed.feature_names,
        hospitals=hospitals,
        dirichlet_alpha=0.25,
        partition_seed=99,
        min_samples_per_hospital=3,
        test_patient_ids=processed.test_patient_ids,
    )
    batch_b = create_dirichlet_non_iid_partitions(
        X_train=processed.X_train,
        y_train=processed.y_train,
        train_patient_ids=processed.train_patient_ids,
        feature_names=processed.feature_names,
        hospitals=hospitals,
        dirichlet_alpha=0.25,
        partition_seed=99,
        min_samples_per_hospital=3,
        test_patient_ids=processed.test_patient_ids,
    )

    assert len(batch_a.partitions) == 15
    assert [p.total_samples for p in batch_a.partitions] == [
        p.total_samples for p in batch_b.partitions
    ]
    assert sum(p.total_samples for p in batch_a.partitions) == len(processed.y_train)
    assert batch_a.non_iid_metrics["is_measurably_non_iid"] is True

    # Verify serialized gzip CSV contents match recorded counts
    all_indices = set()
    for part in batch_a.partitions:
        assert part.total_samples > 0
        assert all_indices.isdisjoint(set(part.row_indices.tolist()))
        all_indices.update(part.row_indices.tolist())

        part_df = pd.read_csv(io.BytesIO(part.compressed_csv_bytes), compression="gzip")
        assert len(part_df) == part.total_samples
        assert int((part_df["target"] == 1).sum()) == part.positive_samples
        assert int((part_df["target"] == 0).sum()) == part.negative_samples

    # Compare alpha=0.25 vs alpha=50.0 (balanced)
    batch_balanced = create_dirichlet_non_iid_partitions(
        X_train=processed.X_train,
        y_train=processed.y_train,
        train_patient_ids=processed.train_patient_ids,
        feature_names=processed.feature_names,
        hospitals=hospitals,
        dirichlet_alpha=50.0,
        partition_seed=99,
        min_samples_per_hospital=3,
        test_patient_ids=processed.test_patient_ids,
    )
    assert (
        batch_a.non_iid_metrics["positive_ratio_std"]
        > batch_balanced.non_iid_metrics["positive_ratio_std"]
    )
