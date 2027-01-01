import io
from dataclasses import dataclass
from typing import Any
from uuid import UUID

import numpy as np
import pandas as pd

from app.models.entities import Hospital


@dataclass
class GeneratedPartitionArtifact:
    hospital_id: UUID
    hospital_code: str
    hospital_name: str
    total_samples: int
    positive_samples: int
    negative_samples: int
    positive_ratio: float
    negative_ratio: float
    feature_summary: dict[str, Any]
    compressed_csv_bytes: bytes
    row_indices: np.ndarray


@dataclass
class PartitionBatchResult:
    partitions: list[GeneratedPartitionArtifact]
    non_iid_metrics: dict[str, Any]


def _allocate_counts_with_min_guard(
    n_items: int,
    proportions: np.ndarray,
    n_buckets: int,
    min_per_bucket: int,
) -> np.ndarray:
    counts = np.zeros(n_buckets, dtype=int)
    if n_items == 0:
        return counts

    effective_min = min_per_bucket if n_items >= n_buckets * min_per_bucket else 0
    if effective_min > 0:
        counts += effective_min
        remaining = n_items - effective_min * n_buckets
    else:
        remaining = n_items

    if remaining > 0:
        raw = proportions * remaining
        floored = np.floor(raw).astype(int)
        counts += floored
        leftover = remaining - int(floored.sum())
        if leftover > 0:
            order = np.argsort(-(raw - floored))
            for idx in order[:leftover]:
                counts[idx] += 1
    return counts


def create_dirichlet_non_iid_partitions(
    *,
    X_train: np.ndarray,
    y_train: np.ndarray,
    train_patient_ids: np.ndarray,
    feature_names: list[str],
    hospitals: list[Hospital],
    dirichlet_alpha: float = 0.5,
    partition_seed: int = 42,
    min_samples_per_hospital: int = 5,
    test_patient_ids: np.ndarray | None = None,
) -> PartitionBatchResult:
    """
    Splits training data across 15 simulated hospitals at the patient level using
    a Dirichlet distribution over binary readmission labels to achieve measurable non-IID heterogeneity.
    """
    if len(hospitals) != 15:
        raise ValueError(f"Expected exactly 15 hospitals for partitioning, got {len(hospitals)}.")
    if dirichlet_alpha <= 0:
        raise ValueError("dirichlet_alpha must be strictly positive.")
    if len(X_train) != len(y_train) or len(y_train) != len(train_patient_ids):
        raise ValueError("Mismatched training arrays passed to partitioner.")

    rng = np.random.default_rng(partition_seed)
    n_hospitals = len(hospitals)

    # Group row indices strictly by patient_nbr so a patient never spans multiple hospitals
    patient_to_indices: dict[str, list[int]] = {}
    for row_idx, pid in enumerate(train_patient_ids):
        patient_to_indices.setdefault(str(pid), []).append(row_idx)

    pos_patients: list[str] = []
    neg_patients: list[str] = []
    for pid, idxs in patient_to_indices.items():
        if int(y_train[idxs].max()) == 1:
            pos_patients.append(pid)
        else:
            neg_patients.append(pid)

    rng.shuffle(pos_patients)
    rng.shuffle(neg_patients)

    # Sample separate Dirichlet distributions per label class to induce label-skew non-IID
    pos_props = rng.dirichlet(np.full(n_hospitals, dirichlet_alpha))
    neg_props = rng.dirichlet(np.full(n_hospitals, dirichlet_alpha))

    # Safeguard: ensure >=1 positive & >=1 negative patient per hospital when count allows
    pos_alloc = _allocate_counts_with_min_guard(
        len(pos_patients), pos_props, n_hospitals, min_per_bucket=1
    )
    neg_alloc = _allocate_counts_with_min_guard(
        len(neg_patients), neg_props, n_hospitals, min_per_bucket=max(1, min_samples_per_hospital - 1)
    )

    hospital_row_indices: list[list[int]] = [[] for _ in range(n_hospitals)]
    p_cursor = 0
    n_cursor = 0
    for h_idx in range(n_hospitals):
        for pid in pos_patients[p_cursor : p_cursor + pos_alloc[h_idx]]:
            hospital_row_indices[h_idx].extend(patient_to_indices[pid])
        p_cursor += pos_alloc[h_idx]

        for pid in neg_patients[n_cursor : n_cursor + neg_alloc[h_idx]]:
            hospital_row_indices[h_idx].extend(patient_to_indices[pid])
        n_cursor += neg_alloc[h_idx]

    # Verify partition integrity before persisting
    seen_indices: set[int] = set()
    test_patient_set = set(str(p) for p in (test_patient_ids if test_patient_ids is not None else []))
    artifacts: list[GeneratedPartitionArtifact] = []

    for h_idx, hospital in enumerate(hospitals):
        idxs = np.array(sorted(hospital_row_indices[h_idx]), dtype=int)
        if len(idxs) == 0:
            raise RuntimeError(
                f"Hospital {hospital.hospital_code} received 0 training samples; adjust dataset size or alpha."
            )
        overlap = seen_indices & set(idxs.tolist())
        if overlap:
            raise RuntimeError(f"Duplicate training indices assigned across partitions: {len(overlap)}")
        seen_indices.update(idxs.tolist())

        part_patients = set(str(train_patient_ids[i]) for i in idxs)
        if test_patient_set and (part_patients & test_patient_set):
            raise RuntimeError("Test patient leakage detected inside training partition.")

        X_part = X_train[idxs]
        y_part = y_train[idxs]
        unique_targets = set(np.unique(y_part).tolist())
        if not unique_targets.issubset({0, 1}):
            raise RuntimeError(f"Invalid target values in partition {hospital.hospital_code}: {unique_targets}")

        total = int(len(y_part))
        pos = int((y_part == 1).sum())
        neg = int((y_part == 0).sum())
        pos_ratio = float(pos / total)
        neg_ratio = float(neg / total)

        feature_means = X_part[:, : min(5, X_part.shape[1])].mean(axis=0)
        feature_summary = {
            "num_features": int(X_part.shape[1]),
            "unique_patients": len(part_patients),
            "sample_feature_means": {
                feature_names[i]: round(float(feature_means[i]), 4)
                for i in range(len(feature_means))
            },
        }

        part_df = pd.DataFrame(X_part, columns=feature_names)
        part_df["target"] = y_part
        csv_buf = io.BytesIO()
        part_df.to_csv(csv_buf, index=False, compression="gzip")

        artifacts.append(
            GeneratedPartitionArtifact(
                hospital_id=hospital.id,
                hospital_code=hospital.hospital_code,
                hospital_name=hospital.hospital_name,
                total_samples=total,
                positive_samples=pos,
                negative_samples=neg,
                positive_ratio=round(pos_ratio, 6),
                negative_ratio=round(neg_ratio, 6),
                feature_summary=feature_summary,
                compressed_csv_bytes=csv_buf.getvalue(),
                row_indices=idxs,
            )
        )

    if len(seen_indices) != len(y_train):
        raise RuntimeError(
            f"Partition row sum mismatch: assigned {len(seen_indices)} vs train rows {len(y_train)}"
        )

    global_pos_rate = float((y_train == 1).mean())
    ratios = np.array([a.positive_ratio for a in artifacts], dtype=float)
    sizes = np.array([a.total_samples for a in artifacts], dtype=int)

    non_iid_metrics = {
        "global_train_positive_rate": round(global_pos_rate, 6),
        "positive_ratio_min": round(float(ratios.min()), 6),
        "positive_ratio_max": round(float(ratios.max()), 6),
        "positive_ratio_std": round(float(ratios.std()), 6),
        "max_abs_rate_diff_from_global": round(float(np.abs(ratios - global_pos_rate).max()), 6),
        "sample_count_min": int(sizes.min()),
        "sample_count_max": int(sizes.max()),
        "dirichlet_alpha": dirichlet_alpha,
        "partition_seed": partition_seed,
        "is_measurably_non_iid": bool(ratios.std() > 0.005 or (sizes.max() - sizes.min()) > 0),
    }

    return PartitionBatchResult(partitions=artifacts, non_iid_metrics=non_iid_metrics)
