import hashlib
import io
import json
from datetime import datetime, timezone
from uuid import UUID, uuid4

import joblib
import numpy as np
import pandas as pd
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.models.module1 import (
    Dataset,
    DatasetStatistic,
    DatasetVersion,
    HospitalDatasetPartition,
    PreprocessingJob,
)
from app.repositories.hospital_repo import HospitalRepository
from app.repositories.module1_repo import (
    DatasetRepository,
    DatasetVersionRepository,
    PartitionRepository,
    PreprocessingJobRepository,
    StatisticsRepository,
)
from app.services.audit_service import AuditService
from app.services.partition_service import create_dirichlet_non_iid_partitions
from app.services.preprocessing_service import (
    PreprocessingConfig,
    run_preprocessing_pipeline,
)
from app.services.statistics_service import (
    build_global_statistics_payload,
    build_hospital_statistics_payload,
)
from app.services.storage_service import StorageService, sanitize_filename
from app.services.validation_service import parse_csv_bytes, validate_diabetes_dataframe

SCRUBBED_PREVIEW_COLUMNS = {"patient_nbr", "encounter_id"}


def compute_config_hash(config_dict: dict) -> str:
    encoded = json.dumps(config_dict, sort_keys=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


class DatasetModuleService:
    def __init__(
        self,
        db: Session,
        storage: StorageService | None = None,
    ):
        self.db = db
        self.storage = storage or StorageService()
        self.settings = get_settings()

    def upload_dataset(
        self,
        *,
        raw_bytes: bytes,
        original_filename: str,
        dataset_name: str,
        source: str,
        dataset_version: str,
        is_simulated: bool,
        uploaded_by: UUID,
        ip_address: str | None = None,
    ) -> Dataset:
        if not original_filename.lower().endswith(".csv"):
            raise ValueError("Only .csv files are accepted for dataset upload.")
        if len(raw_bytes) == 0:
            raise ValueError("Uploaded file is empty.")
        if len(raw_bytes) > self.settings.max_upload_bytes:
            raise ValueError(
                f"File exceeds maximum configured size ({self.settings.MAX_DATASET_UPLOAD_MB} MB)."
            )

        df = parse_csv_bytes(raw_bytes)
        validation = validate_diabetes_dataframe(df)

        safe_name = sanitize_filename(original_filename)
        dataset_id = uuid4()
        storage_key = f"raw/{dataset_id}/{safe_name}"
        stored = self.storage.save_bytes(
            storage_key, raw_bytes, content_type="text/csv"
        )

        upload_status = "validated" if validation.is_valid else "validation_failed"
        ds = Dataset(
            id=dataset_id,
            dataset_name=dataset_name.strip(),
            filename=safe_name,
            storage_key=stored.storage_key,
            storage_backend=stored.storage_backend,
            checksum=stored.checksum,
            file_size=stored.size_bytes,
            row_count=validation.row_count,
            column_count=validation.column_count,
            source=source.strip(),
            dataset_version=dataset_version.strip(),
            upload_status=upload_status,
            validation_report=validation.to_dict(),
            uploaded_by=uploaded_by,
            is_simulated=is_simulated,
            is_archived=False,
        )
        DatasetRepository(self.db).create(ds)
        AuditService(self.db).record(
            action="dataset.uploaded",
            resource_type="dataset",
            resource_id=str(ds.id),
            actor_user_id=uploaded_by,
            ip_address=ip_address,
            metadata={
                "filename": safe_name,
                "checksum": stored.checksum,
                "row_count": validation.row_count,
                "upload_status": upload_status,
                "storage_backend": stored.storage_backend,
            },
        )
        self.db.commit()
        self.db.refresh(ds)
        return ds

    def get_scrubbed_preview(self, dataset: Dataset, limit: int = 10) -> dict:
        raw_bytes = self.storage.read_bytes(
            dataset.storage_key,
            expected_checksum=dataset.checksum,
            backend_hint=dataset.storage_backend,
        )
        df = parse_csv_bytes(raw_bytes)
        safe_cols = [
            str(c) for c in df.columns if str(c).strip() not in SCRUBBED_PREVIEW_COLUMNS
        ]
        preview_df = df[safe_cols].head(limit).astype(object).fillna("NULL")
        return {
            "dataset_id": str(dataset.id),
            "columns": safe_cols,
            "scrubbed_identifiers": sorted(SCRUBBED_PREVIEW_COLUMNS),
            "rows": preview_df.to_dict(orient="records"),
            "total_rows": int(len(df)),
        }

    def create_preprocessing_job(
        self,
        *,
        dataset: Dataset,
        prep_config: PreprocessingConfig,
        dirichlet_alpha: float,
        partition_seed: int,
        min_samples_per_hospital: int,
        created_by: UUID,
        force: bool = False,
        ip_address: str | None = None,
    ) -> tuple[PreprocessingJob, bool]:
        if dataset.upload_status == "validation_failed":
            raise ValueError(
                "Dataset failed initial validation and cannot be preprocessed."
            )

        full_cfg = {
            "preprocessing": prep_config.to_dict(),
            "partitioning": {
                "strategy": "dirichlet_label",
                "dirichlet_alpha": dirichlet_alpha,
                "partition_seed": partition_seed,
                "min_samples_per_hospital": min_samples_per_hospital,
                "num_hospitals": 15,
            },
        }
        cfg_hash = compute_config_hash(full_cfg)

        job_repo = PreprocessingJobRepository(self.db)
        if not force:
            existing = job_repo.find_active_or_matching(dataset.id, cfg_hash)
            if existing is not None:
                return existing, True

        version_repo = DatasetVersionRepository(self.db)
        v_num = version_repo.next_version_number(dataset.id)
        version = version_repo.create(
            DatasetVersion(
                dataset_id=dataset.id,
                version_number=v_num,
                version_label=f"v{v_num}.0",
                status="pending",
                preprocessing_config=prep_config.to_dict(),
                split_config={
                    "test_size": prep_config.test_size,
                    "random_seed": prep_config.random_seed,
                },
                partition_config=full_cfg["partitioning"],
                created_by=created_by,
            )
        )

        job = job_repo.create(
            PreprocessingJob(
                dataset_id=dataset.id,
                dataset_version_id=version.id,
                status="pending",
                progress=0,
                current_step="queued",
                config_hash=cfg_hash,
                created_by=created_by,
            )
        )
        AuditService(self.db).record(
            action="dataset.preprocessing_queued",
            resource_type="preprocessing_job",
            resource_id=str(job.id),
            actor_user_id=created_by,
            ip_address=ip_address,
            metadata={"dataset_id": str(dataset.id), "version": version.version_label},
        )
        self.db.commit()
        self.db.refresh(job)
        return job, False

    def execute_job(self, job_id: UUID) -> PreprocessingJob:
        job_repo = PreprocessingJobRepository(self.db)
        version_repo = DatasetVersionRepository(self.db)
        part_repo = PartitionRepository(self.db)
        stat_repo = StatisticsRepository(self.db)
        hospital_repo = HospitalRepository(self.db)

        job = job_repo.get_by_id(job_id)
        if job is None:
            raise ValueError("Preprocessing job not found")
        if job.status == "cancelled":
            return job

        dataset = DatasetRepository(self.db).get_by_id(job.dataset_id, include_archived=True)
        version = version_repo.get_by_id(job.dataset_version_id)
        if dataset is None or version is None:
            raise ValueError("Dataset or version record missing for job")

        written_keys: list[str] = []
        try:
            job.status = "validating"
            job.progress = 15
            job.current_step = "validating_raw_csv"
            job.started_at = datetime.now(timezone.utc)
            self.db.commit()

            raw_bytes = self.storage.read_bytes(
                dataset.storage_key,
                expected_checksum=dataset.checksum,
                backend_hint=dataset.storage_backend,
            )
            df = parse_csv_bytes(raw_bytes)
            validation = validate_diabetes_dataframe(df)
            job.validation_result = validation.to_dict()
            if not validation.is_valid:
                raise ValueError("; ".join(validation.errors))

            # Check cancellation checkpoint
            self.db.refresh(job)
            if job.status == "cancelled":
                return job

            job.status = "preprocessing"
            job.progress = 45
            job.current_step = "cleaning_splitting_and_fitting_pipeline"
            self.db.commit()

            prep_dict = version.preprocessing_config
            prep_cfg = PreprocessingConfig(
                test_size=float(prep_dict.get("test_size", 0.2)),
                random_seed=int(prep_dict.get("random_seed", 42)),
                numeric_impute_strategy=str(prep_dict.get("numeric_impute_strategy", "median")),
                categorical_impute_strategy=str(prep_dict.get("categorical_impute_strategy", "constant")),
                scale_numeric=bool(prep_dict.get("scale_numeric", True)),
                exclude_discharge_disposition=bool(prep_dict.get("exclude_discharge_disposition", True)),
                extra_excluded_columns=list(prep_dict.get("extra_excluded_columns", [])),
            )
            processed = run_preprocessing_pipeline(df, prep_cfg)

            base_prefix = f"processed/{dataset.id}/{version.version_label}"
            prep_obj = self.storage.save_bytes(
                f"{base_prefix}/preprocessor.joblib",
                processed.preprocessor_bytes,
                content_type="application/octet-stream",
            )
            written_keys.append(prep_obj.storage_key)

            train_obj = self.storage.save_bytes(
                f"{base_prefix}/train_processed.npz",
                processed.train_npz_bytes,
                content_type="application/octet-stream",
            )
            written_keys.append(train_obj.storage_key)

            test_obj = self.storage.save_bytes(
                f"{base_prefix}/test_processed.npz",
                processed.test_npz_bytes,
                content_type="application/octet-stream",
            )
            written_keys.append(test_obj.storage_key)

            job.status = "partitioning"
            job.progress = 75
            job.current_step = "generating_15_non_iid_hospital_partitions"
            self.db.commit()

            hospitals = hospital_repo.list_all_ordered()[:15]
            part_cfg = version.partition_config
            alpha = float(part_cfg.get("dirichlet_alpha", 0.5))
            p_seed = int(part_cfg.get("partition_seed", 42))
            min_samples = int(part_cfg.get("min_samples_per_hospital", 5))

            batch = create_dirichlet_non_iid_partitions(
                X_train=processed.X_train,
                y_train=processed.y_train,
                train_patient_ids=processed.train_patient_ids,
                feature_names=processed.feature_names,
                hospitals=hospitals,
                dirichlet_alpha=alpha,
                partition_seed=p_seed,
                min_samples_per_hospital=min_samples,
                test_patient_ids=processed.test_patient_ids,
            )

            created_partitions: list[HospitalDatasetPartition] = []
            for artifact in batch.partitions:
                p_key = f"{base_prefix}/partitions/{artifact.hospital_code}.csv.gz"
                p_stored = self.storage.save_bytes(
                    p_key,
                    artifact.compressed_csv_bytes,
                    content_type="application/gzip",
                )
                written_keys.append(p_stored.storage_key)

                # Integrity readback check against stored CSV bytes
                verify_df = pd.read_csv(io.BytesIO(artifact.compressed_csv_bytes), compression="gzip")
                if len(verify_df) != artifact.total_samples:
                    raise RuntimeError(f"Partition verification row mismatch for {artifact.hospital_code}")

                part_row = part_repo.create(
                    HospitalDatasetPartition(
                        hospital_id=artifact.hospital_id,
                        dataset_version_id=version.id,
                        total_samples=artifact.total_samples,
                        positive_samples=artifact.positive_samples,
                        negative_samples=artifact.negative_samples,
                        positive_ratio=artifact.positive_ratio,
                        negative_ratio=artifact.negative_ratio,
                        feature_summary=artifact.feature_summary,
                        storage_key=p_stored.storage_key,
                        checksum=p_stored.checksum,
                        partition_seed=p_seed,
                        distribution_strategy="dirichlet_label",
                        dirichlet_alpha=alpha,
                    )
                )
                created_partitions.append(part_row)

            # Persist version metadata & statistics before marking completed
            version.status = "ready"
            version.split_config = processed.split_config
            version.feature_names = processed.feature_names
            version.preprocessor_storage_key = prep_obj.storage_key
            version.train_storage_key = train_obj.storage_key
            version.test_storage_key = test_obj.storage_key
            version.train_row_count = int(len(processed.y_train))
            version.test_row_count = int(len(processed.y_test))
            version.unique_train_patients = processed.unique_train_patients
            version.unique_test_patients = processed.unique_test_patients
            version.patient_overlap_count = processed.patient_overlap_count
            version.removed_row_count = processed.removed_row_count
            version.removal_reasons = processed.removal_reasons

            global_stats = build_global_statistics_payload(
                raw_row_count=validation.row_count,
                processed=processed,
                partition_batch=batch,
                version_status="ready",
            )
            stat_repo.create(
                DatasetStatistic(
                    dataset_version_id=version.id,
                    hospital_id=None,
                    scope="global",
                    stats_payload=global_stats,
                )
            )

            global_pos_rate = float(batch.non_iid_metrics["global_train_positive_rate"])
            hospitals_by_id = {h.id: h for h in hospitals}
            for part_row in created_partitions:
                hosp = hospitals_by_id[part_row.hospital_id]
                h_stats = build_hospital_statistics_payload(
                    hospital_code=hosp.hospital_code,
                    hospital_name=hosp.hospital_name,
                    partition=part_row,
                    global_positive_rate=global_pos_rate,
                    num_features=len(processed.feature_names),
                )
                stat_repo.create(
                    DatasetStatistic(
                        dataset_version_id=version.id,
                        hospital_id=hosp.id,
                        scope="hospital",
                        stats_payload=h_stats,
                    )
                )

            job.status = "completed"
            job.progress = 100
            job.current_step = "completed"
            job.completed_at = datetime.now(timezone.utc)
            job.result_summary = {
                "dataset_version_id": str(version.id),
                "version_label": version.version_label,
                "train_row_count": version.train_row_count,
                "test_row_count": version.test_row_count,
                "patient_overlap_count": version.patient_overlap_count,
                "num_features": len(processed.feature_names),
                "num_partitions": len(created_partitions),
                "non_iid_metrics": batch.non_iid_metrics,
            }
            AuditService(self.db).record(
                action="dataset.preprocessing_completed",
                resource_type="preprocessing_job",
                resource_id=str(job.id),
                actor_user_id=job.created_by,
                metadata=job.result_summary,
            )
            self.db.commit()
            self.db.refresh(job)
            return job
        except Exception as exc:
            self.db.rollback()
            for key in written_keys:
                try:
                    self.storage.delete_key(key, backend_hint=dataset.storage_backend)
                except Exception:
                    pass

            job = job_repo.get_by_id(job_id)
            version = version_repo.get_by_id(job.dataset_version_id) if job else None
            if version is not None:
                version.status = "failed"
            if job is not None:
                job.status = "failed"
                job.current_step = "failed"
                job.completed_at = datetime.now(timezone.utc)
                job.error_summary = str(exc)
                AuditService(self.db).record(
                    action="dataset.preprocessing_failed",
                    resource_type="preprocessing_job",
                    resource_id=str(job.id),
                    actor_user_id=job.created_by,
                    metadata={"error": str(exc)},
                )
            self.db.commit()
            if job is not None:
                self.db.refresh(job)
                return job
            raise

    # ---- Reusable Integration Contract for Future Modules (Modules 2, 3, 4) ----

    def load_version_training_bundle(self, version_id: UUID) -> dict:
        version = DatasetVersionRepository(self.db).get_by_id(version_id)
        if version is None or version.status != "ready":
            raise ValueError("Dataset version is missing or not ready.")

        dataset = DatasetRepository(self.db).get_by_id(version.dataset_id, include_archived=True)
        backend_hint = dataset.storage_backend if dataset else None

        train_bytes = self.storage.read_bytes(
            version.train_storage_key, backend_hint=backend_hint
        )
        test_bytes = self.storage.read_bytes(
            version.test_storage_key, backend_hint=backend_hint
        )
        prep_bytes = self.storage.read_bytes(
            version.preprocessor_storage_key, backend_hint=backend_hint
        )

        train_npz = np.load(io.BytesIO(train_bytes), allow_pickle=True)
        test_npz = np.load(io.BytesIO(test_bytes), allow_pickle=True)
        prep_bundle = joblib.load(io.BytesIO(prep_bytes))

        return {
            "dataset_version_id": str(version.id),
            "version_label": version.version_label,
            "X_train": train_npz["X"],
            "y_train": train_npz["y"],
            "X_test": test_npz["X"],
            "y_test": test_npz["y"],
            "feature_names": list(version.feature_names),
            "preprocessor": prep_bundle["preprocessor"],
        }

    def load_partition_dataframe(self, partition_id: UUID) -> pd.DataFrame:
        partition = PartitionRepository(self.db).get_by_id(partition_id)
        if partition is None:
            raise ValueError("Partition not found")
        version = DatasetVersionRepository(self.db).get_by_id(partition.dataset_version_id)
        dataset = (
            DatasetRepository(self.db).get_by_id(version.dataset_id, include_archived=True)
            if version
            else None
        )
        raw = self.storage.read_bytes(
            partition.storage_key,
            expected_checksum=partition.checksum,
            backend_hint=dataset.storage_backend if dataset else None,
        )
        return pd.read_csv(io.BytesIO(raw), compression="gzip")


def run_job_in_background(
    job_id: UUID,
    session_factory: sessionmaker,
    local_dir_override: str | None = None,
) -> None:
    with session_factory() as db:
        storage = StorageService(local_dir_override=local_dir_override)
        service = DatasetModuleService(db=db, storage=storage)
        service.execute_job(job_id)
