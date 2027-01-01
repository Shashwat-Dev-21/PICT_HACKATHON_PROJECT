# Module 1 — Database Schema

Alembic Migration: `backend/migrations/versions/0002_module1_datasets_partitions.py` (revises `0001_phase0`).

## Extended & New Tables
1. **`hospitals`** *(extended)*: `id`, `hospital_code` (unique), `hospital_name`, `location`, `hospital_type`, `contact_email`, `group_code` (`G-01`..`G-05`), `status` (`online|offline|inactive`), `is_simulated` (`true`), `created_at`, `updated_at`.
2. **`datasets`**: `id`, `dataset_name`, `filename`, `storage_key` (unique), `storage_backend` (`supabase|local`), `checksum` (SHA-256), `file_size`, `row_count`, `column_count`, `source`, `dataset_version`, `upload_status`, `validation_report` (JSON), `uploaded_by` (FK -> `users.id`), `uploaded_at`, `is_simulated`, `is_archived`.
3. **`dataset_versions`**: `id`, `dataset_id` (FK -> `datasets.id`), `version_number`, `version_label`, `status` (`pending|ready|failed`), `preprocessing_config`, `split_config`, `partition_config`, `feature_names`, `preprocessor_storage_key`, `train_storage_key`, `test_storage_key`, `train_row_count`, `test_row_count`, `unique_train_patients`, `unique_test_patients`, `patient_overlap_count`, `removed_row_count`, `removal_reasons`, `created_by`, `created_at`.
4. **`preprocessing_jobs`**: `id`, `dataset_id`, `dataset_version_id`, `status` (`pending|validating|preprocessing|partitioning|completed|failed|cancelled`), `progress`, `current_step`, `config_hash`, `validation_result`, `result_summary`, `started_at`, `completed_at`, `error_summary`, `created_by`, `created_at`.
5. **`hospital_dataset_partitions`**: `id`, `hospital_id` (FK -> `hospitals.id`), `dataset_version_id` (FK -> `dataset_versions.id`), `total_samples`, `positive_samples`, `negative_samples`, `positive_ratio`, `negative_ratio`, `feature_summary`, `storage_key`, `checksum`, `partition_seed`, `distribution_strategy`, `dirichlet_alpha`, `created_at`.
6. **`dataset_statistics`**: `id`, `dataset_version_id`, `hospital_id` (nullable for global scope), `scope` (`global|hospital`), `stats_payload` (JSON), `created_at`.
