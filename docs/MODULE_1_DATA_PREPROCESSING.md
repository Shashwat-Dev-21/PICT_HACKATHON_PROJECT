# Module 1 — Data Preprocessing & Non-IID Partitioning Policy

## 1. Validation & Cleaning
- Accepts `.csv` files up to `MAX_DATASET_UPLOAD_MB` (default `100 MB`), checks non-empty rows, detects `"?"` / `"NA"` missing markers, duplicate rows, duplicate `encounter_id`, and validates `readmitted` ∈ `{"<30", ">30", "NO"}`.
- **Target definition:** `readmitted == "<30"` → `1`, all other valid categories → `0`. Target column is excluded from `X`.
- **Unsuitable encounter exclusion:** Rows with `discharge_disposition_id` ∈ `{11, 13, 14, 19, 20, 21}` (expired/hospice) are removed and counted in `removal_reasons`.

## 2. Leakage & Identifier Exclusion Policy
- `encounter_id` and `patient_nbr` are strictly excluded from model features (`patient_nbr` is retained temporarily solely as the patient-level grouping key).
- `weight`, `examide`, and `citoglipton` are excluded by default.
- `discharge_disposition_id` is excluded by default after Step 3 hospice/death filtering (`exclude_discharge_disposition=true`) because discharge disposition is determined at the end of the encounter.

## 3. Patient-Level Train/Test Split (No Leakage)
- Unique `patient_nbr` values are split 80% train / 20% test using `StratifiedShuffleSplit` on each patient's max target label.
- Pipeline asserts `len(train_patients ∩ test_patients) == 0` (`patient_overlap_count == 0`).
- `ColumnTransformer` (`SimpleImputer` + `StandardScaler` for numeric; `SimpleImputer` + `OneHotEncoder(handle_unknown="ignore")` for categorical) is **fit exclusively on `X_train`**, never on `X_test`.

## 4. 15 Simulated Non-IID Hospital Partitions
- Uses **only** training data, grouped by `patient_nbr` so no patient spans multiple hospitals.
- Draws per-class Dirichlet proportions `Dirichlet(alpha * 1_15)` with configurable `dirichlet_alpha` and `partition_seed`, plus minimum-sample safeguards.
- Verifies all 7 integrity invariants before publishing partitions (`15` partitions, zero duplicate rows, zero test overlap, `sum == train_rows`, valid `{0,1}` labels, readback checksum/row match, measurable non-IID variation).
