# MEDNEXUS AI — Module 2 Clinical Prediction & Explainability

## Clinical Prediction Workflow (`backend/app/services/clinical_service.py`)

1. Validates structured clinical input fields mapped directly to the UCI Diabetes 130-US Hospitals raw schema (`race`, `gender`, `age`, `admission_type_id`, `discharge_disposition_id`, `admission_source_id`, `time_in_hospital`, `num_lab_procedures`, `num_procedures`, `num_medications`, `number_outpatient`, `number_emergency`, `number_inpatient`, `number_diagnoses`, `diag_1`..`diag_3`, `max_glu_serum`, `A1Cresult`, `insulin`, `change`, `diabetesMed`, `medical_specialty`, and medication indicators).
2. Loads the selected or active registered model and verifies its SHA-256 artifact checksum via `StorageService`.
3. Loads Module 1's exact fitted `preprocessor.joblib` (`ColumnTransformer`) for that model's `dataset_version_id` and transforms the raw clinical row into the exact trained feature matrix order.
4. Computes positive-class probability (`readmitted == "<30"`), binary prediction at the configured threshold (default `0.5`), prototype risk category (`<0.30` -> `low`, `0.30-<0.60` -> `medium`, `>=0.60` -> `high`), and model-derived explanations.
5. Persists only de-identified prediction metadata (`clinical_predictions`: `model_id`, `dataset_version_id`, `probability`, `predicted_class`, `risk_category`, `threshold`, `explanation_summary`, `hospital_id`, `created_by`, `created_at`) — never direct patient identifiers.

## Explainability (`backend/app/ml/explainability.py`)

- **Logistic Regression (`explain_lr_prediction`)**: Computes exact per-feature contribution (`coefficient * transformed_feature_value`), maps back to raw UCI input fields, and returns top positive/negative risk associations.
- **PyTorch MLP (`explain_mlp_prediction`)**: Computes `Input x Gradient` attributions on the PyTorch model output logit and maps them back to feature names. (SHAP is skipped when not installed in the Python environment.)
- All responses clarify that feature contributions represent **statistical model associations**, not causal or diagnostic medical advice.
