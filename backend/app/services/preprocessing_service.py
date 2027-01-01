import io
import json
from dataclasses import dataclass
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import StratifiedShuffleSplit, ShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

EXCLUDED_DISCHARGE_IDS = {11, 13, 14, 19, 20, 21}
DEFAULT_LEAKAGE_AND_ID_COLUMNS = {
    "encounter_id",
    "patient_nbr",
    "readmitted",
    "weight",
    "examide",
    "citoglipton",
}


@dataclass
class PreprocessingConfig:
    test_size: float = 0.2
    random_seed: int = 42
    numeric_impute_strategy: str = "median"
    categorical_impute_strategy: str = "constant"  # "constant" ("Unknown") or "most_frequent"
    scale_numeric: bool = True
    exclude_discharge_disposition: bool = True
    extra_excluded_columns: list[str] | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "test_size": self.test_size,
            "random_seed": self.random_seed,
            "numeric_impute_strategy": self.numeric_impute_strategy,
            "categorical_impute_strategy": self.categorical_impute_strategy,
            "scale_numeric": self.scale_numeric,
            "exclude_discharge_disposition": self.exclude_discharge_disposition,
            "extra_excluded_columns": self.extra_excluded_columns or [],
            "excluded_discharge_disposition_ids": sorted(EXCLUDED_DISCHARGE_IDS),
            "target_definition": "readmitted == '<30' -> 1 else 0",
        }


@dataclass
class ProcessedDatasetResult:
    X_train: np.ndarray
    y_train: np.ndarray
    X_test: np.ndarray
    y_test: np.ndarray
    train_patient_ids: np.ndarray
    test_patient_ids: np.ndarray
    feature_names: list[str]
    numeric_columns: list[str]
    categorical_columns: list[str]
    preprocessor_bytes: bytes
    train_npz_bytes: bytes
    test_npz_bytes: bytes
    removed_row_count: int
    removal_reasons: dict[str, int]
    missing_before: dict[str, int]
    missing_after_train: int
    missing_after_test: int
    unique_train_patients: int
    unique_test_patients: int
    patient_overlap_count: int
    split_config: dict[str, Any]


def _serialize_npz(
    X: np.ndarray,
    y: np.ndarray,
    feature_names: list[str],
    patient_ids: np.ndarray | None = None,
) -> bytes:
    buf = io.BytesIO()
    payload: dict[str, Any] = {
        "X": X.astype(np.float32),
        "y": y.astype(np.int64),
        "feature_names": np.array(feature_names, dtype=object),
    }
    if patient_ids is not None:
        payload["patient_ids"] = patient_ids.astype(str)
    np.savez_compressed(buf, **payload)
    return buf.getvalue()


def run_preprocessing_pipeline(
    raw_df: pd.DataFrame,
    config: PreprocessingConfig,
) -> ProcessedDatasetResult:
    df = raw_df.copy()
    df.columns = [str(c).strip() for c in df.columns]

    # Step 2: Binary target readmitted == "<30" -> 1 else 0
    df["__target__"] = (
        df["readmitted"].astype(str).str.strip() == "<30"
    ).astype(int)

    # Step 3: Remove unsuitable encounters (deceased / hospice)
    disp_numeric = pd.to_numeric(df["discharge_disposition_id"], errors="coerce")
    hospice_death_mask = disp_numeric.isin(EXCLUDED_DISCHARGE_IDS)
    removed_hospice_death = int(hospice_death_mask.sum())
    df = df.loc[~hospice_death_mask].copy()

    # Drop exact duplicate rows after recording
    before_dedup = len(df)
    df = df.drop_duplicates().reset_index(drop=True)
    removed_duplicates = before_dedup - len(df)

    if len(df) < 10:
        raise ValueError(
            f"Too few valid encounters remaining after cleaning ({len(df)} rows)."
        )

    removal_reasons = {
        "deceased_or_hospice_discharge": removed_hospice_death,
        "exact_duplicate_rows": removed_duplicates,
    }
    total_removed = removed_hospice_death + removed_duplicates

    # Step 4: Determine feature columns (remove identifiers and leakage-prone fields)
    excluded = set(DEFAULT_LEAKAGE_AND_ID_COLUMNS) | {"__target__"}
    if config.exclude_discharge_disposition:
        excluded.add("discharge_disposition_id")
    if config.extra_excluded_columns:
        excluded.update(config.extra_excluded_columns)

    feature_cols = [c for c in df.columns if c not in excluded]
    if not feature_cols:
        raise ValueError("No feature columns remain after applying exclusion policy.")

    missing_before = {
        col: int(df[col].isna().sum())
        for col in feature_cols
        if int(df[col].isna().sum()) > 0
    }

    # Step 7 (must happen BEFORE fitting encoders/scalers/imputers!): Patient-level split
    patient_series = df["patient_nbr"].astype(str)
    patient_labels = df.groupby(patient_series)["__target__"].max()
    unique_patients = patient_labels.index.to_numpy()
    unique_labels = patient_labels.to_numpy()

    if len(unique_patients) < 5:
        raise ValueError("At least 5 unique patients are required for patient-level split.")

    class_counts = np.bincount(unique_labels)
    can_stratify = len(class_counts) >= 2 and np.all(class_counts >= 2)
    splitter = (
        StratifiedShuffleSplit(
            n_splits=1, test_size=config.test_size, random_state=config.random_seed
        )
        if can_stratify
        else ShuffleSplit(
            n_splits=1, test_size=config.test_size, random_state=config.random_seed
        )
    )
    train_p_idx, test_p_idx = next(splitter.split(unique_patients, unique_labels))
    train_patients_set = set(unique_patients[train_p_idx])
    test_patients_set = set(unique_patients[test_p_idx])

    overlap = train_patients_set & test_patients_set
    if overlap:
        raise RuntimeError(f"Patient leakage detected across split: {len(overlap)} shared patients")

    is_train_row = patient_series.isin(train_patients_set).to_numpy()
    is_test_row = patient_series.isin(test_patients_set).to_numpy()

    train_df = df.loc[is_train_row].reset_index(drop=True)
    test_df = df.loc[is_test_row].reset_index(drop=True)

    X_train_raw = train_df[feature_cols].copy()
    X_test_raw = test_df[feature_cols].copy()
    y_train = train_df["__target__"].to_numpy(dtype=np.int64)
    y_test = test_df["__target__"].to_numpy(dtype=np.int64)
    train_patient_ids = train_df["patient_nbr"].astype(str).to_numpy()
    test_patient_ids = test_df["patient_nbr"].astype(str).to_numpy()

    # Infer numeric vs categorical from training columns ONLY
    numeric_columns: list[str] = []
    categorical_columns: list[str] = []
    for col in feature_cols:
        if pd.api.types.is_numeric_dtype(X_train_raw[col]):
            numeric_columns.append(col)
        else:
            categorical_columns.append(col)

    transformers = []
    if numeric_columns:
        num_steps: list[tuple[str, Any]] = [
            ("imputer", SimpleImputer(strategy=config.numeric_impute_strategy))
        ]
        if config.scale_numeric:
            num_steps.append(("scaler", StandardScaler()))
        transformers.append(("num", Pipeline(steps=num_steps), numeric_columns))

    if categorical_columns:
        for col in categorical_columns:
            X_train_raw[col] = X_train_raw[col].where(
                X_train_raw[col].notna(), np.nan
            )
            X_test_raw[col] = X_test_raw[col].where(
                X_test_raw[col].notna(), np.nan
            )
        cat_imputer = (
            SimpleImputer(strategy="constant", fill_value="Unknown")
            if config.categorical_impute_strategy == "constant"
            else SimpleImputer(strategy="most_frequent")
        )
        cat_pipe = Pipeline(
            steps=[
                ("imputer", cat_imputer),
                (
                    "encoder",
                    OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                ),
            ]
        )
        transformers.append(("cat", cat_pipe, categorical_columns))

    preprocessor = ColumnTransformer(
        transformers=transformers,
        remainder="drop",
        verbose_feature_names_out=False,
    )

    # Fit ONLY on training data! Never fit on test data.
    X_train_proc = preprocessor.fit_transform(X_train_raw)
    X_test_proc = preprocessor.transform(X_test_raw)

    feature_names = [str(f) for f in preprocessor.get_feature_names_out()]

    missing_after_train = int(np.isnan(X_train_proc).sum())
    missing_after_test = int(np.isnan(X_test_proc).sum())
    if missing_after_train > 0 or missing_after_test > 0:
        raise ValueError("NaN values remained after preprocessing pipeline.")

    prep_buf = io.BytesIO()
    joblib.dump(
        {
            "preprocessor": preprocessor,
            "feature_cols": feature_cols,
            "feature_names": feature_names,
            "numeric_columns": numeric_columns,
            "categorical_columns": categorical_columns,
            "config": config.to_dict(),
        },
        prep_buf,
    )

    split_config = {
        "strategy": "patient_level_stratified_split" if can_stratify else "patient_level_shuffle_split",
        "test_size": config.test_size,
        "random_seed": config.random_seed,
        "patient_overlap_verified_zero": True,
    }

    return ProcessedDatasetResult(
        X_train=X_train_proc,
        y_train=y_train,
        X_test=X_test_proc,
        y_test=y_test,
        train_patient_ids=train_patient_ids,
        test_patient_ids=test_patient_ids,
        feature_names=feature_names,
        numeric_columns=numeric_columns,
        categorical_columns=categorical_columns,
        preprocessor_bytes=prep_buf.getvalue(),
        train_npz_bytes=_serialize_npz(
            X_train_proc, y_train, feature_names, patient_ids=train_patient_ids
        ),
        test_npz_bytes=_serialize_npz(X_test_proc, y_test, feature_names),
        removed_row_count=total_removed,
        removal_reasons=removal_reasons,
        missing_before=missing_before,
        missing_after_train=missing_after_train,
        missing_after_test=missing_after_test,
        unique_train_patients=len(train_patients_set),
        unique_test_patients=len(test_patients_set),
        patient_overlap_count=len(overlap),
        split_config=split_config,
    )
