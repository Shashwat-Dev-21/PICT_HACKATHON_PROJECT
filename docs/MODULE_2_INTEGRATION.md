# MEDNEXUS AI — Module 3 Integration Contract

Module 2 provides pure-Python ML interfaces under `backend/app/ml/` decoupled from FastAPI routes so Module 3 (Federated Learning), Module 4 (Differential Privacy), and Module 5 (Secure Aggregation) can reuse the exact model definitions, data loaders, and evaluation code.

## 1. Data Loader (`backend/app/ml/data_loader.py`)

`MLDataLoader(db, storage_service)`:
- `load_training_data(dataset_version_id)` -> `(X_train, y_train, feature_names, patient_ids)`
- `load_test_data(dataset_version_id)` -> `(X_test, y_test, feature_names)`
- `load_hospital_partition(hospital_id, dataset_version_id)` -> `(X_hosp, y_hosp, feature_names)`
- `get_feature_schema(dataset_version_id)` -> `list[str]`
- `validate_feature_compatibility(expected_features, actual_features)`

## 2. Model Factory & Weight Utilities (`backend/app/ml/networks.py`)

All participating hospitals must instantiate identical `DiabetesMLP(input_dim, dropout)` dimensions:
- `create_model(model_type, input_dim, **kwargs)` — Creates `DiabetesMLP` (`Linear(d,64)->LayerNorm->ReLU->Dropout->Linear(64,32)->LayerNorm->ReLU->Linear(32,1)`) or `LogisticRegression`.
- `extract_model_parameters(model)` -> Ordered dict of parameter `np.ndarray` tensors (`torch.nn.Module` or LR `coef_`/`intercept_`).
- `load_model_parameters(model, parameters)` — Validates shape equality and loads updated weights in-place.
- `export_model_state(model)` / `validate_architecture_compatibility(model, parameters)` — Safe parameter exchange for FedAvg / FedProx and Secure Aggregation.

## 3. Reusable Local Trainer & Global Evaluator

- `train_pytorch_mlp(...)` in `backend/app/ml/trainers.py` accepts `initial_parameters` so federated clients can initialize from round `t` global weights and run `E` local epochs.
- `evaluate_predictions(...)` in `backend/app/ml/evaluation.py` evaluates any global federated round against Module 1's held-out `test_processed.npz` using the same metric definitions as centralized and local baselines.
