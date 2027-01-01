from typing import Any

import numpy as np
from sklearn.calibration import calibration_curve
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)


def evaluate_predictions(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float = 0.5,
) -> dict[str, Any]:
    y_true_arr = np.asarray(y_true, dtype=int)
    y_prob_arr = np.clip(np.asarray(y_prob, dtype=float), 1e-7, 1.0 - 1e-7)
    y_pred = (y_prob_arr >= threshold).astype(int)

    unique_classes = set(np.unique(y_true_arr).tolist())
    single_class = len(unique_classes) < 2
    unavailable_reasons: dict[str, str] = {}

    acc = float(accuracy_score(y_true_arr, y_pred))
    prec = float(precision_score(y_true_arr, y_pred, zero_division=0))
    rec = float(recall_score(y_true_arr, y_pred, zero_division=0))
    f1 = float(f1_score(y_true_arr, y_pred, zero_division=0))
    brier = float(brier_score_loss(y_true_arr, y_prob_arr))

    tn, fp, fn, tp = confusion_matrix(y_true_arr, y_pred, labels=[0, 1]).ravel()
    tn, fp, fn, tp = int(tn), int(fp), int(fn), int(tp)

    specificity = float(tn / (tn + fp)) if (tn + fp) > 0 else None
    if specificity is None:
        unavailable_reasons["specificity"] = "No negative samples in evaluation cohort."

    fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else None
    fnr = float(fn / (fn + tp)) if (fn + tp) > 0 else None

    if single_class:
        roc_auc = None
        pr_auc = None
        ll = None
        msg = "Only a single target class is present in this evaluation cohort."
        unavailable_reasons["roc_auc"] = msg
        unavailable_reasons["pr_auc"] = msg
        unavailable_reasons["log_loss"] = msg
    else:
        roc_auc = float(roc_auc_score(y_true_arr, y_prob_arr))
        pr_auc = float(average_precision_score(y_true_arr, y_prob_arr))
        ll = float(log_loss(y_true_arr, y_prob_arr, labels=[0, 1]))

    return {
        "threshold": float(threshold),
        "sample_count": int(len(y_true_arr)),
        "positive_count": int((y_true_arr == 1).sum()),
        "negative_count": int((y_true_arr == 0).sum()),
        "accuracy": round(acc, 6),
        "precision": round(prec, 6),
        "recall": round(rec, 6),
        "sensitivity": round(rec, 6),
        "specificity": round(specificity, 6) if specificity is not None else None,
        "f1_score": round(f1, 6),
        "roc_auc": round(roc_auc, 6) if roc_auc is not None else None,
        "pr_auc": round(pr_auc, 6) if pr_auc is not None else None,
        "brier_score": round(brier, 6),
        "log_loss": round(ll, 6) if ll is not None else None,
        "false_positive_rate": round(fpr, 6) if fpr is not None else None,
        "false_negative_rate": round(fnr, 6) if fnr is not None else None,
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
        "unavailable_reasons": unavailable_reasons,
    }


def _compute_ece(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> float:
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true)
    if n == 0:
        return 0.0
    for i in range(n_bins):
        mask = (y_prob >= bins[i]) & (y_prob <= bins[i + 1] if i == n_bins - 1 else y_prob < bins[i + 1])
        if np.any(mask):
            acc_bin = float(y_true[mask].mean())
            conf_bin = float(y_prob[mask].mean())
            ece += (float(mask.sum()) / n) * abs(acc_bin - conf_bin)
    return float(ece)


def fit_platt_calibrator_on_val(
    y_val: np.ndarray,
    val_probs: np.ndarray,
) -> LogisticRegression | None:
    """Fits Platt scaling strictly on validation probabilities (never on test data)."""
    if len(np.unique(y_val)) < 2 or len(y_val) < 10:
        return None
    eps_probs = np.clip(val_probs, 1e-6, 1.0 - 1e-6)
    logits = np.log(eps_probs / (1.0 - eps_probs)).reshape(-1, 1)
    calibrator = LogisticRegression(C=1.0, solver="lbfgs")
    calibrator.fit(logits, y_val.astype(int))
    return calibrator


def apply_platt_calibrator(
    calibrator: LogisticRegression | None,
    probs: np.ndarray,
) -> np.ndarray:
    if calibrator is None:
        return probs
    eps_probs = np.clip(probs, 1e-6, 1.0 - 1e-6)
    logits = np.log(eps_probs / (1.0 - eps_probs)).reshape(-1, 1)
    return calibrator.predict_proba(logits)[:, 1]


def compute_calibration_report(
    y_eval: np.ndarray,
    raw_probs: np.ndarray,
    calibrator: LogisticRegression | None = None,
    n_bins: int = 8,
) -> dict[str, Any]:
    y_arr = np.asarray(y_eval, dtype=int)
    raw_arr = np.clip(np.asarray(raw_probs, dtype=float), 1e-6, 1.0 - 1e-6)
    if len(np.unique(y_arr)) < 2:
        return {
            "available": False,
            "reason": "Calibration requires at least two target classes in evaluation cohort.",
        }

    brier_uncal = float(brier_score_loss(y_arr, raw_arr))
    ece_uncal = _compute_ece(y_arr, raw_arr, n_bins=n_bins)
    frac_pos_raw, mean_pred_raw = calibration_curve(
        y_arr, raw_arr, n_bins=min(n_bins, max(2, len(y_arr) // 5)), strategy="uniform"
    )

    calibrated_arr = apply_platt_calibrator(calibrator, raw_arr)
    brier_cal = float(brier_score_loss(y_arr, calibrated_arr))
    ece_cal = _compute_ece(y_arr, calibrated_arr, n_bins=n_bins)
    frac_pos_cal, mean_pred_cal = calibration_curve(
        y_arr, calibrated_arr, n_bins=min(n_bins, max(2, len(y_arr) // 5)), strategy="uniform"
    )

    return {
        "available": True,
        "method": "platt_scaling_validation_fit" if calibrator is not None else "uncalibrated",
        "brier_uncalibrated": round(brier_uncal, 6),
        "brier_calibrated": round(brier_cal, 6),
        "ece_uncalibrated": round(ece_uncal, 6),
        "ece_calibrated": round(ece_cal, 6),
        "reliability_curve_uncalibrated": [
            {"mean_predicted": round(float(mp), 4), "fraction_positive": round(float(fp), 4)}
            for mp, fp in zip(mean_pred_raw, frac_pos_raw)
        ],
        "reliability_curve_calibrated": [
            {"mean_predicted": round(float(mp), 4), "fraction_positive": round(float(fp), 4)}
            for mp, fp in zip(mean_pred_cal, frac_pos_cal)
        ],
    }
