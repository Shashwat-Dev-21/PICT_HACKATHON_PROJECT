from typing import Any

from app.models.module1 import DatasetVersion, HospitalDatasetPartition
from app.services.partition_service import PartitionBatchResult
from app.services.preprocessing_service import ProcessedDatasetResult


def build_global_statistics_payload(
    *,
    raw_row_count: int,
    processed: ProcessedDatasetResult,
    partition_batch: PartitionBatchResult,
    version_status: str,
) -> dict[str, Any]:
    total_processed = int(len(processed.y_train) + len(processed.y_test))
    pos_count = int((processed.y_train == 1).sum() + (processed.y_test == 1).sum())
    neg_count = total_processed - pos_count
    pos_pct = round((pos_count / total_processed) * 100.0, 2) if total_processed else 0.0
    neg_pct = round((neg_count / total_processed) * 100.0, 2) if total_processed else 0.0

    return {
        "total_raw_records": raw_row_count,
        "total_processed_records": total_processed,
        "training_records": int(len(processed.y_train)),
        "test_records": int(len(processed.y_test)),
        "unique_patients": processed.unique_train_patients + processed.unique_test_patients,
        "unique_train_patients": processed.unique_train_patients,
        "unique_test_patients": processed.unique_test_patients,
        "patient_overlap_count": processed.patient_overlap_count,
        "num_output_features": len(processed.feature_names),
        "num_categorical_features": len(processed.categorical_columns),
        "num_numerical_features": len(processed.numeric_columns),
        "positive_target_count": pos_count,
        "negative_target_count": neg_count,
        "positive_target_percentage": pos_pct,
        "negative_target_percentage": neg_pct,
        "missing_values_before": processed.missing_before,
        "missing_values_after_preprocessing": processed.missing_after_train + processed.missing_after_test,
        "records_removed_during_cleaning": processed.removed_row_count,
        "removal_reasons": processed.removal_reasons,
        "preprocessing_status": version_status,
        "non_iid_summary": partition_batch.non_iid_metrics,
    }


def build_hospital_statistics_payload(
    *,
    hospital_code: str,
    hospital_name: str,
    partition: HospitalDatasetPartition,
    global_positive_rate: float,
    num_features: int,
) -> dict[str, Any]:
    pos_pct = round(partition.positive_ratio * 100.0, 2)
    neg_pct = round(partition.negative_ratio * 100.0, 2)
    global_pct = round(global_positive_rate * 100.0, 2)
    return {
        "hospital_code": hospital_code,
        "hospital_name": hospital_name,
        "total_assigned_samples": partition.total_samples,
        "positive_samples": partition.positive_samples,
        "negative_samples": partition.negative_samples,
        "positive_percentage": pos_pct,
        "negative_percentage": neg_pct,
        "global_positive_percentage": global_pct,
        "positive_rate_diff_from_global_pct": round(pos_pct - global_pct, 2),
        "num_features": num_features,
        "partition_status": "ready",
        "distribution_strategy": partition.distribution_strategy,
        "dirichlet_alpha": partition.dirichlet_alpha,
        "distribution_summary": partition.feature_summary,
    }


def build_distribution_response(
    *,
    version: DatasetVersion,
    partitions: list[HospitalDatasetPartition],
    hospitals_by_id: dict,
    global_stats: dict[str, Any],
) -> dict[str, Any]:
    global_pos_rate = float(
        global_stats.get("non_iid_summary", {}).get("global_train_positive_rate", 0.0)
    )
    global_pct = round(global_pos_rate * 100.0, 2)
    items = []
    for p in partitions:
        hosp = hospitals_by_id.get(p.hospital_id)
        pos_pct = round(p.positive_ratio * 100.0, 2)
        items.append(
            {
                "partition_id": str(p.id),
                "hospital_id": str(p.hospital_id),
                "hospital_code": hosp.hospital_code if hosp else "UNKNOWN",
                "hospital_name": hosp.hospital_name if hosp else "Unknown",
                "location": hosp.location if hosp else "",
                "total_samples": p.total_samples,
                "positive_samples": p.positive_samples,
                "negative_samples": p.negative_samples,
                "positive_percentage": pos_pct,
                "negative_percentage": round(p.negative_ratio * 100.0, 2),
                "diff_from_global_pct": round(pos_pct - global_pct, 2),
                "dirichlet_alpha": p.dirichlet_alpha,
            }
        )
    items.sort(key=lambda x: x["hospital_code"])
    return {
        "dataset_version_id": str(version.id),
        "version_label": version.version_label,
        "global_train_positive_percentage": global_pct,
        "non_iid_metrics": global_stats.get("non_iid_summary", {}),
        "hospitals": items,
    }
