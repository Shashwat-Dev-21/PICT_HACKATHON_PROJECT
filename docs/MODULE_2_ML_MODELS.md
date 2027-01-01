# MEDNEXUS AI — Module 2 ML Models & Training

## Research Scope Notice

This prototype predicts 30-day hospital readmission risk (`readmitted == "<30"` -> `1`, other valid categories -> `0`) on the UCI Diabetes 130-US Hospitals schema (or synthetic UCI fixture during local development). It is a hackathon research prototype and is **not** a clinically validated diagnostic system.

## 1. Logistic Regression (`logistic_regression`)

Implemented in `backend/app/ml/trainers.py` via `train_logistic_regression` using Scikit-learn `LogisticRegression`:
- `max_iter=1000`, `class_weight="balanced"`, `solver="lbfgs"`, configurable regularization `C` and random seed.
- Trained strictly on training split (centralized pooled or single hospital partition) and evaluated on a patient-grouped validation split before final evaluation on Module 1's held-out `test_processed.npz`.
- Serialized via `joblib` and verified by SHA-256 checksum on load.

## 2. PyTorch MLP (`mlp`)

Implemented in `backend/app/ml/networks.py` via `DiabetesMLP`:
- Architecture: `Linear(d, 64) -> LayerNorm -> ReLU -> Dropout(p) -> Linear(64, 32) -> LayerNorm -> ReLU -> Linear(32, 1)`.
- Uses `LayerNorm` instead of `BatchNorm` for compatibility with Opacus Differentially Private SGD in Module 4.
- Trained in `train_pytorch_mlp` using `BCEWithLogitsLoss` (with balanced `pos_weight`), `Adam` optimizer, configurable learning rate, batch size, epochs, and validation-AUROC early stopping.
- Device selection (`select_device()`) chooses CUDA when available and falls back safely to CPU.
- Serialized via PyTorch `state_dict` plus architecture config (`input_dim`, `dropout`).

## 3. Baseline Modes

- **Centralized Baseline (`centralized`)**: Trains on pooled global training data from Module 1 (`train_processed.npz`). Explicitly labeled as non-privacy-preserving benchmark.
- **Local Hospital Baseline (`local`)**: Trains on one simulated hospital partition (`H-001`..`H-015`). Enforces minimum-sample and two-class safeguards: partitions that are too small or single-class return explicit insufficient-data / single-class failure reasons without fabricating AUROC or metrics.
