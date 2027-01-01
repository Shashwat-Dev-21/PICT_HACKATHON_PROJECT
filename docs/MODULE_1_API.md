# Module 1 — API Reference (`/api/v1`)

## Hospitals
- `GET /hospitals` (`hospitals.read`) — paginated, filterable (`search`, `status`, `region`, `group_code`, `sort_by`, `sort_dir`); hospital role scoped to assigned hospital.
- `GET /hospitals/{hospital_id}` (`hospitals.read` + `verify_hospital_scope`)
- `POST /hospitals` (`users.manage`)
- `PATCH /hospitals/{hospital_id}` (`hospitals.manage` + `verify_hospital_scope`)
- `PATCH /hospitals/{hospital_id}/status` (`hospitals.manage` + `verify_hospital_scope`) — `{ "status": "online" | "offline" | "inactive" }`
- `GET /hospitals/{hospital_id}/datasets` (`datasets.read` + `verify_hospital_scope`)
- `GET /hospitals/{hospital_id}/statistics` (`datasets.statistics.read` + `verify_hospital_scope`)

## Datasets
- `POST /datasets/upload` (`datasets.upload`) — `multipart/form-data`: `file` (`.csv`), `dataset_name`, `source`, `dataset_version`, `is_simulated`
- `GET /datasets` (`datasets.read`)
- `GET /datasets/{dataset_id}` (`datasets.read`)
- `GET /datasets/{dataset_id}/preview` (`datasets.read`) — scrubs `patient_nbr` and `encounter_id`
- `GET /datasets/{dataset_id}/versions` (`datasets.read`)
- `GET /datasets/{dataset_id}/statistics` (`datasets.statistics.read`)
- `GET /datasets/{dataset_id}/distribution` (`datasets.statistics.read`)
- `GET /datasets/{dataset_id}/partitions` (`partitions.read`, hospital role scoped)
- `DELETE /datasets/{dataset_id}` (`datasets.delete`) — safe archival (`is_archived=true`)

## Preprocessing Jobs & Partitions
- `POST /datasets/{dataset_id}/preprocess` (`datasets.prepare`) → `202 Accepted` returning `PreprocessingJobResponse`
- `GET /preprocessing-jobs` (`datasets.read`)
- `GET /preprocessing-jobs/{job_id}` (`datasets.read`)
- `POST /preprocessing-jobs/{job_id}/cancel` (`datasets.prepare`)
- `GET /partitions/{partition_id}` (`partitions.read` + `verify_hospital_scope`)
