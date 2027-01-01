# MEDNEXUS AI — Module 2 API Reference

All endpoints require Bearer JWT authentication and enforce backend RBAC permissions defined in `backend/app/core/permissions.py`.

## Model Management (`/api/v1/models`)

- `GET /api/v1/models` (`models.read`) — List registered models (hospital-scoped for `hospital` role).
- `GET /api/v1/models/{model_id}` (`models.read`) — Get registered model details.
- `GET /api/v1/models/{model_id}/metrics` (`models.read`) — Get evaluation cohorts (`validation`, `test`) and metrics.
- `GET /api/v1/models/{model_id}/history` (`models.read`) — Get epoch-by-epoch training history (`mlp`).
- `GET /api/v1/models/{model_id}/feature-importance` (`models.read`) — Get global model feature importance.
- `GET /api/v1/models/compare` (`models.compare`) — Compare baseline models across cohorts/metrics.
- `PATCH /api/v1/models/{model_id}/activate` (`models.activate`) — Activate one model version for clinical inference.

## Training Jobs & Analytics (`/api/v1/models`)

- `POST /api/v1/models/train` (`models.train`) — Launch background `centralized` or `local` training for `logistic_regression` or `mlp`.
- `GET /api/v1/models/training-jobs` (`models.read`) — List persisted training jobs.
- `GET /api/v1/models/training-jobs/{job_id}` (`models.read`) — Poll job status, progress percentage, current step, and error summary.
- `POST /api/v1/models/training-jobs/{job_id}/cancel` (`models.train`) — Request cancellation for pending/running jobs.
- `GET /api/v1/models/analytics/overview` (`models.read`) — Active model summary, counts, and latest metrics.
- `GET /api/v1/models/analytics/comparison` (`models.compare`) — Structured comparison chart payload.
- `GET /api/v1/models/analytics/calibration` (`models.read`) — Calibration curve & Brier/ECE report.

## Clinical Prediction (`/api/v1/clinical`)

- `POST /api/v1/clinical/predict` (`clinical.predict`) — Run real inference using active or specified registered model + Module 1 preprocessor.
- `GET /api/v1/clinical/predictions/{prediction_id}` (`clinical.predictions.read`) — Retrieve de-identified prediction record (hospital-scoped).
- `POST /api/v1/clinical/predictions/{prediction_id}/explanation` (`clinical.explanations.read`) — Retrieve persisted explanation breakdown.

## Local Setup & Execution Commands

```bash
cd backend
DATABASE_URL="sqlite:////tmp/mednexus.db" .venv/bin/alembic upgrade head
.venv/bin/pytest -v
.venv/bin/uvicorn app.main:app --reload
```
