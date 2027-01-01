# MEDNEXUS AI — Module 2 Evaluation & Calibration

## Evaluation Service (`backend/app/ml/evaluation.py`)

`evaluate_predictions` computes metrics using Scikit-learn from actual model probabilities and binary predictions against target labels:

- **Probability & calibration metrics**: ROC-AUC (`roc_auc`), PR-AUC / Average Precision (`average_precision`), Brier score (`brier_score`), Log loss (`log_loss`), Expected Calibration Error (`ece`), and reliability diagram bins.
- **Threshold-dependent metrics** (configurable decision threshold, default `0.5`): Accuracy, Precision, Recall / Sensitivity, Specificity, F1-score, FPR, FNR, and Confusion Matrix counts (`tn`, `fp`, `fn`, `tp`).
- **Single-class safety**: When evaluation labels contain only one class, ranking metrics such as ROC-AUC return `null` along with an explicit `unavailable_reasons` explanation rather than fabricated values.

## Calibration & Leakage Prevention

- **Platt Scaling**: `fit_platt_calibrator_on_val` fits logistic calibration strictly on the patient-grouped validation split derived from training data—never on the held-out test set.
- `apply_platt_calibrator` transforms probabilities at evaluation/reporting time, and `compute_calibration_report` compares uncalibrated vs. calibrated Brier score and ECE alongside calibration curve points.

## Uncertainty Estimation

- No fixed fabricated uncertainty percentages (e.g., `±8%`) are returned.
- For PyTorch MLP models, `estimate_mlp_mc_dropout_uncertainty` enables dropout across repeated stochastic forward passes and reports `mean_probability`, `std_dev`, percentile intervals (`ci_lower`, `ci_upper`), `sample_count`, and method name (`mc_dropout`).
- For deterministic models without MC Dropout (Logistic Regression), uncertainty is explicitly reported as unavailable alongside the calibrated/raw probability.
