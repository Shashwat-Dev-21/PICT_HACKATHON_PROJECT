from typing import Any

import numpy as np
import torch
import torch.nn as nn
from sklearn.linear_model import LogisticRegression


def _resolve_raw_value(feature_name: str, raw_input: dict[str, Any]) -> Any:
    if feature_name in raw_input:
        return raw_input[feature_name]
    for raw_key, raw_val in raw_input.items():
        prefix = f"{raw_key}_"
        if feature_name.startswith(prefix):
            return f"{raw_key}={raw_val}"
    return None


def explain_lr_prediction(
    model: LogisticRegression,
    x_processed: np.ndarray,
    raw_input: dict[str, Any],
    feature_names: list[str],
    top_k: int = 5,
) -> dict[str, Any]:
    x_vec = np.asarray(x_processed, dtype=float).reshape(-1)
    coefs = model.coef_[0]
    contributions = coefs * x_vec
    if not np.all(np.isfinite(contributions)):
        raise ValueError("Non-finite Logistic Regression feature contributions encountered.")

    order = np.argsort(-np.abs(contributions))[:top_k]
    items = []
    for idx in order:
        val = float(contributions[idx])
        fname = feature_names[idx]
        items.append(
            {
                "feature": fname,
                "original_value": _resolve_raw_value(fname, raw_input),
                "contribution": round(val, 6),
                "direction": "increases_risk" if val >= 0 else "decreases_risk",
            }
        )

    return {
        "method": "logistic_regression_coefficients",
        "note": "Coefficients reflect model associations, not proof of clinical causation.",
        "top_features": items,
    }


def explain_mlp_prediction(
    model: nn.Module,
    x_processed: np.ndarray,
    raw_input: dict[str, Any],
    feature_names: list[str],
    top_k: int = 5,
) -> dict[str, Any]:
    model.eval()
    device = next(model.parameters()).device
    x_tensor = torch.tensor(
        np.asarray(x_processed, dtype=np.float32).reshape(1, -1),
        device=device,
        requires_grad=True,
    )
    model.zero_grad()
    logit = model(x_tensor).sum()
    logit.backward()

    grad = x_tensor.grad.detach().cpu().numpy().reshape(-1)
    x_vals = x_tensor.detach().cpu().numpy().reshape(-1)
    attributions = x_vals * grad

    if not np.all(np.isfinite(attributions)):
        raise ValueError("Non-finite MLP Input x Gradient attributions encountered.")

    order = np.argsort(-np.abs(attributions))[:top_k]
    items = []
    for idx in order:
        val = float(attributions[idx])
        fname = feature_names[idx]
        items.append(
            {
                "feature": fname,
                "original_value": _resolve_raw_value(fname, raw_input),
                "contribution": round(val, 6),
                "direction": "increases_risk" if val >= 0 else "decreases_risk",
            }
        )

    return {
        "method": "input_x_gradient",
        "note": "Input x Gradient attributions reflect local model sensitivity, not causal proof.",
        "top_features": items,
    }


def estimate_mlp_mc_dropout_uncertainty(
    model: nn.Module,
    x_processed: np.ndarray,
    n_samples: int = 20,
) -> dict[str, Any]:
    has_dropout = any(isinstance(m, nn.Dropout) for m in model.modules())
    if not has_dropout:
        return {
            "available": False,
            "method": "none",
            "reason": "Model architecture has no dropout layers for Monte Carlo sampling.",
        }

    device = next(model.parameters()).device
    x_tensor = torch.tensor(
        np.asarray(x_processed, dtype=np.float32).reshape(1, -1),
        device=device,
    )

    model.eval()
    for mod in model.modules():
        if isinstance(mod, nn.Dropout):
            mod.train()

    samples: list[float] = []
    with torch.no_grad():
        for _ in range(n_samples):
            prob = float(torch.sigmoid(model(x_tensor)).item())
            samples.append(prob)

    model.eval()
    arr = np.asarray(samples, dtype=float)
    return {
        "available": True,
        "method": "monte_carlo_dropout",
        "sample_count": n_samples,
        "mean_probability": round(float(arr.mean()), 6),
        "std_dev": round(float(arr.std()), 6),
        "ci_95_low": round(float(np.percentile(arr, 2.5)), 6),
        "ci_95_high": round(float(np.percentile(arr, 97.5)), 6),
    }
