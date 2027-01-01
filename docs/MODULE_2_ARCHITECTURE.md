# MEDNEXUS AI — Module 2 Architecture

## Overview

Module 2 (**ML Models & Clinical Intelligence**) builds directly on Module 1's preprocessed training/test matrices (`train_processed.npz`, `test_processed.npz`), fitted `preprocessor.joblib`, and 15 non-IID hospital partitions (`partitions/{hospital_code}.csv.gz`).

## End-to-End Data Flow

```text
Module 1 Storage Artifacts (Supabase Storage / Local Fallback)
  ├─ train_processed.npz  (X, y, feature_names, patient_ids)
  ├─ test_processed.npz   (X, y, feature_names)
  ├─ preprocessor.joblib  (Scikit-learn ColumnTransformer)
  └─ partitions/H-001.csv.gz ... H-015.csv.gz
          │
          ▼
MLDataLoader (`backend/app/ml/data_loader.py`)
  ├─ Loads versioned matrices & validates feature order/count
  └─ Patient-grouped validation split (`split_train_validation`, never uses test data)
          │
          ▼
Training & Evaluation (`backend/app/ml/trainers.py`, `networks.py`, `evaluation.py`)
  ├─ Logistic Regression (Scikit-learn)
  ├─ PyTorch MLP (`DiabetesMLP`: Linear(d,64)->LayerNorm->ReLU->Dropout->Linear(64,32)->LayerNorm->ReLU->Linear(32,1))
  ├─ Evaluation metrics + Platt scaling fit on validation split only
  └─ Explainability (`backend/app/ml/explainability.py`: LR coefficients / MLP Input x Gradient + MC Dropout)
          │
          ▼
Persistence & API Layer
  ├─ Artifacts saved via `StorageService` with SHA-256 checksums (`ml-artifacts/...`)
  ├─ Metadata persisted in PostgreSQL (`ml_models`, `model_training_jobs`, `model_evaluations`, `model_training_history`, `clinical_predictions`)
  └─ Exposed via `/api/v1/models/*` and `/api/v1/clinical/*`
```

## Module Structure

- `backend/app/ml/`: Pure ML data loader, PyTorch network factory & weight utilities, trainers, evaluation & calibration, and explainability.
- `backend/app/models/module2.py`: SQLAlchemy models for registry, training jobs, evaluations, epoch history, and de-identified prediction history.
- `backend/app/repositories/module2_repo.py`: Database CRUD and job/registry persistence.
- `backend/app/services/model_service.py`: Training orchestration, artifact upload/checksum verification, model loading, comparison, and activation.
- `backend/app/services/clinical_service.py`: Clinical feature mapping to UCI schema, Module 1 preprocessor execution, prediction, and explainability.
- `backend/app/api/v1/models.py` & `backend/app/api/v1/clinical.py`: RBAC-enforced FastAPI endpoints.
- `frontend/src/services/module2.service.ts`, `ModelsPage.tsx`, `ModelDetailPage.tsx`, `ClinicalPage.tsx`: Live API integration with empty/loading/error handling and demo-session fallback.
