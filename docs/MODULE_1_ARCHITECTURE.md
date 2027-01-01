# Module 1 — Dataset & Hospital Management Architecture

## Data Flow
```text
React Frontend (HospitalsPage, DatasetsPage, DatasetDetailPage)
   │  (Axios + HttpOnly Cookie Auth + CSRF + TanStack Query)
   ▼
FastAPI Routers (/api/v1/hospitals, /datasets, /preprocessing-jobs, /partitions)
   │  (RBAC Permission Dependencies + Hospital Ownership Scope)
   ▼
Service Layer
   ├── StorageService (Supabase Storage REST API or LOCAL_STORAGE_DIR fallback)
   ├── validation_service.py (CSV schema, types, duplicates, missingness, target checks)
   ├── preprocessing_service.py (Cleaning, leakage guards, patient split, ColumnTransformer)
   ├── partition_service.py (Dirichlet non-IID 15-hospital partitioning + 7 integrity checks)
   ├── statistics_service.py (Global + per-hospital + non-IID distribution metrics)
   └── dataset_job_service.py (Persisted job lifecycle + Module 2–4 reusable loader interface)
   ▼
PostgreSQL (Metadata, Versions, Jobs, Partitions, Statistics, Audit Logs)
+ Object Storage (Raw CSVs, preprocessor.joblib, train/test .npz, 15 .csv.gz partitions)
```

## Reusable Contract for Modules 2, 3, and 4
`DatasetModuleService` exposes:
- `load_version_training_bundle(version_id)` → `{ X_train, y_train, X_test, y_test, feature_names, preprocessor }`
- `load_partition_dataframe(partition_id)` → hospital-specific processed `DataFrame` verified by SHA-256 checksum.
