import io
from dataclasses import dataclass
from typing import Any
from uuid import UUID

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedShuffleSplit, ShuffleSplit
from sqlalchemy.orm import Session

from app.repositories.module1_repo import (
    DatasetRepository,
    DatasetVersionRepository,
    PartitionRepository,
)
from app.services.storage_service import StorageService


@dataclass
class LoadedSplitBundle:
    X: np.ndarray
    y: np.ndarray
    feature_names: list[str]
    patient_ids: np.ndarray | None
    dataset_version_id: str
    version_label: str


@dataclass
class FeatureSchemaInfo:
    dataset_version_id: str
    version_label: str
    feature_names: list[str]
    raw_feature_cols: list[str]
    numeric_columns: list[str]
    categorical_columns: list[str]
    target_definition: str


class MLDataLoader:
    """
    Loads model-ready arrays, preprocessor artifacts, and hospital partitions
    exclusively from Module 1 outputs without reprocessing raw CSVs.
    """

    def __init__(self, db: Session, storage: StorageService | None = None):
        self.db = db
        self.storage = storage or StorageService()

    def _get_ready_version(self, dataset_version_id: UUID):
        version = DatasetVersionRepository(self.db).get_by_id(dataset_version_id)
        if version is None:
            raise ValueError(f"DatasetVersion {dataset_version_id} not found.")
        if version.status != "ready":
            raise ValueError(
                f"DatasetVersion {version.version_label} is not ready (status={version.status})."
            )
        dataset = DatasetRepository(self.db).get_by_id(
            version.dataset_id, include_archived=True
        )
        backend_hint = dataset.storage_backend if dataset else None
        return version, backend_hint

    def validate_feature_compatibility(
        self, expected_features: list[str], actual_features: list[str]
    ) -> None:
        if list(expected_features) != list(actual_features):
            raise ValueError(
                f"Feature schema mismatch: expected {len(expected_features)} features, "
                f"got {len(actual_features)} features."
            )

    def load_training_data(self, dataset_version_id: UUID) -> LoadedSplitBundle:
        version, backend_hint = self._get_ready_version(dataset_version_id)
        if not version.train_storage_key:
            raise ValueError("Missing training storage reference on DatasetVersion.")

        raw = self.storage.read_bytes(
            version.train_storage_key, backend_hint=backend_hint
        )
        npz = np.load(io.BytesIO(raw), allow_pickle=True)
        feature_names = [str(f) for f in npz["feature_names"].tolist()]
        self.validate_feature_compatibility(version.feature_names, feature_names)
        patient_ids = (
            npz["patient_ids"].astype(str) if "patient_ids" in npz.files else None
        )
        return LoadedSplitBundle(
            X=npz["X"].astype(np.float32),
            y=npz["y"].astype(np.int64),
            feature_names=feature_names,
            patient_ids=patient_ids,
            dataset_version_id=str(version.id),
            version_label=version.version_label,
        )

    def load_test_data(self, dataset_version_id: UUID) -> LoadedSplitBundle:
        version, backend_hint = self._get_ready_version(dataset_version_id)
        if not version.test_storage_key:
            raise ValueError("Missing test storage reference on DatasetVersion.")

        raw = self.storage.read_bytes(
            version.test_storage_key, backend_hint=backend_hint
        )
        npz = np.load(io.BytesIO(raw), allow_pickle=True)
        feature_names = [str(f) for f in npz["feature_names"].tolist()]
        self.validate_feature_compatibility(version.feature_names, feature_names)
        return LoadedSplitBundle(
            X=npz["X"].astype(np.float32),
            y=npz["y"].astype(np.int64),
            feature_names=feature_names,
            patient_ids=None,
            dataset_version_id=str(version.id),
            version_label=version.version_label,
        )

    def load_hospital_partition(
        self, hospital_id: UUID, dataset_version_id: UUID
    ) -> LoadedSplitBundle:
        version, backend_hint = self._get_ready_version(dataset_version_id)
        partitions = PartitionRepository(self.db).list_for_version(
            dataset_version_id, hospital_id=hospital_id
        )
        if not partitions:
            raise ValueError(
                f"No partition found for hospital {hospital_id} and version {dataset_version_id}."
            )
        partition = partitions[0]
        raw = self.storage.read_bytes(
            partition.storage_key,
            expected_checksum=partition.checksum,
            backend_hint=backend_hint,
        )
        df = pd.read_csv(io.BytesIO(raw), compression="gzip")
        if "target" not in df.columns:
            raise ValueError("Hospital partition CSV is missing 'target' column.")

        feature_names = [str(c) for c in df.columns if c != "target"]
        self.validate_feature_compatibility(version.feature_names, feature_names)
        X = df[feature_names].to_numpy(dtype=np.float32)
        y = df["target"].to_numpy(dtype=np.int64)
        return LoadedSplitBundle(
            X=X,
            y=y,
            feature_names=feature_names,
            patient_ids=None,
            dataset_version_id=str(version.id),
            version_label=version.version_label,
        )

    def load_preprocessor_bundle(self, dataset_version_id: UUID) -> dict[str, Any]:
        version, backend_hint = self._get_ready_version(dataset_version_id)
        if not version.preprocessor_storage_key:
            raise ValueError("Missing preprocessor artifact on DatasetVersion.")
        raw = self.storage.read_bytes(
            version.preprocessor_storage_key, backend_hint=backend_hint
        )
        return joblib.load(io.BytesIO(raw))

    def get_feature_schema(self, dataset_version_id: UUID) -> FeatureSchemaInfo:
        version, _ = self._get_ready_version(dataset_version_id)
        bundle = self.load_preprocessor_bundle(dataset_version_id)
        return FeatureSchemaInfo(
            dataset_version_id=str(version.id),
            version_label=version.version_label,
            feature_names=list(version.feature_names),
            raw_feature_cols=list(bundle["feature_cols"]),
            numeric_columns=list(bundle["numeric_columns"]),
            categorical_columns=list(bundle["categorical_columns"]),
            target_definition=str(
                version.preprocessing_config.get(
                    "target_definition", "readmitted == '<30' -> 1 else 0"
                )
            ),
        )


def split_train_validation(
    X: np.ndarray,
    y: np.ndarray,
    *,
    patient_ids: np.ndarray | None = None,
    val_fraction: float = 0.15,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Creates an internal validation split strictly from training data (never touches test set).
    Uses patient-level grouping when patient_ids are provided.
    """
    if len(X) < 10:
        raise ValueError("Insufficient training samples to create a validation split.")

    if patient_ids is not None and len(np.unique(patient_ids)) >= 5:
        series = pd.Series(patient_ids.astype(str))
        patient_labels = pd.Series(y).groupby(series).max()
        uniq_p = patient_labels.index.to_numpy()
        uniq_y = patient_labels.to_numpy()
        counts = np.bincount(uniq_y)
        can_strat = len(counts) >= 2 and np.all(counts >= 2)
        splitter = (
            StratifiedShuffleSplit(n_splits=1, test_size=val_fraction, random_state=seed)
            if can_strat
            else ShuffleSplit(n_splits=1, test_size=val_fraction, random_state=seed)
        )
        tr_p_idx, val_p_idx = next(splitter.split(uniq_p, uniq_y))
        tr_set = set(uniq_p[tr_p_idx])
        val_set = set(uniq_p[val_p_idx])
        assert tr_set.isdisjoint(val_set)
        tr_mask = series.isin(tr_set).to_numpy()
        val_mask = series.isin(val_set).to_numpy()
        return X[tr_mask], y[tr_mask], X[val_mask], y[val_mask]

    counts = np.bincount(y.astype(int))
    can_strat = len(counts) >= 2 and np.all(counts >= 2)
    splitter = (
        StratifiedShuffleSplit(n_splits=1, test_size=val_fraction, random_state=seed)
        if can_strat
        else ShuffleSplit(n_splits=1, test_size=val_fraction, random_state=seed)
    )
    tr_idx, val_idx = next(splitter.split(X, y))
    return X[tr_idx], y[tr_idx], X[val_idx], y[val_idx]
