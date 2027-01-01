import time
from dataclasses import dataclass
from typing import Any

import numpy as np
import torch
import torch.nn as nn
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from torch.utils.data import DataLoader, TensorDataset

from app.ml.evaluation import fit_platt_calibrator_on_val
from app.ml.networks import (
    create_model,
    export_model_state,
    load_model_parameters,
    select_device,
)


@dataclass
class TrainedLRResult:
    model: LogisticRegression
    calibrator: LogisticRegression | None
    duration_sec: float
    global_importance: list[dict[str, Any]]
    val_probs: np.ndarray


@dataclass
class TrainedMLPResult:
    model: nn.Module
    best_state_dict: dict[str, torch.Tensor]
    calibrator: LogisticRegression | None
    history: list[dict[str, Any]]
    best_epoch: int
    duration_sec: float
    global_importance: list[dict[str, Any]]
    val_probs: np.ndarray
    device: str


def train_logistic_regression(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    feature_names: list[str],
    hyperparameters: dict[str, Any],
    seed: int = 42,
) -> TrainedLRResult:
    if len(np.unique(y_train)) < 2:
        raise ValueError("single_class: Training data contains only one target class.")
    if len(y_train) < 10:
        raise ValueError("insufficient_data: At least 10 training samples are required.")

    start = time.perf_counter()
    model = create_model(
        "logistic_regression",
        input_dim=X_train.shape[1],
        random_seed=seed,
        **hyperparameters,
    )
    model.fit(X_train, y_train)
    duration = time.perf_counter() - start

    val_probs = model.predict_proba(X_val)[:, 1]
    calibrator = fit_platt_calibrator_on_val(y_val, val_probs)

    coefs = model.coef_[0]
    top_idx = np.argsort(-np.abs(coefs))[:15]
    global_importance = [
        {
            "feature": feature_names[i],
            "importance": round(float(abs(coefs[i])), 6),
            "coefficient": round(float(coefs[i]), 6),
            "direction": "increases_risk" if coefs[i] >= 0 else "decreases_risk",
        }
        for i in top_idx
    ]

    return TrainedLRResult(
        model=model,
        calibrator=calibrator,
        duration_sec=round(duration, 4),
        global_importance=global_importance,
        val_probs=val_probs,
    )


def train_pytorch_mlp(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    feature_names: list[str],
    hyperparameters: dict[str, Any],
    seed: int = 42,
    initial_weights: list[np.ndarray] | None = None,
) -> TrainedMLPResult:
    if len(np.unique(y_train)) < 2:
        raise ValueError("single_class: Training data contains only one target class.")
    if len(y_train) < 15:
        raise ValueError("insufficient_data: At least 15 training samples are required for MLP.")

    np.random.seed(seed)
    torch.manual_seed(seed)
    device = select_device()

    epochs = int(hyperparameters.get("epochs", 25))
    batch_size = int(hyperparameters.get("batch_size", 64))
    lr = float(hyperparameters.get("learning_rate", 1e-3))
    weight_decay = float(hyperparameters.get("weight_decay", 1e-4))
    patience = int(hyperparameters.get("patience", 5))
    dropout = float(hyperparameters.get("dropout", 0.2))

    model = create_model("mlp", input_dim=X_train.shape[1], dropout=dropout)
    if initial_weights is not None:
        load_model_parameters(model, initial_weights)
    model = model.to(device)

    pos_count = float((y_train == 1).sum())
    neg_count = float((y_train == 0).sum())
    pos_weight = torch.tensor([min(10.0, max(1.0, neg_count / max(1.0, pos_count)))], device=device)
    criterion = nn.BCEWithLogitsLoss(pos_weight=pos_weight)
    optimizer = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=weight_decay)

    train_ds = TensorDataset(
        torch.tensor(X_train, dtype=torch.float32),
        torch.tensor(y_train, dtype=torch.float32),
    )
    train_loader = DataLoader(train_ds, batch_size=min(batch_size, len(X_train)), shuffle=True)

    X_val_t = torch.tensor(X_val, dtype=torch.float32, device=device)
    y_val_t = torch.tensor(y_val, dtype=torch.float32, device=device)

    best_val_loss = float("inf")
    best_epoch = 1
    best_state = export_model_state(model)
    stale_epochs = 0
    history: list[dict[str, Any]] = []

    start = time.perf_counter()
    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        total_samples = 0
        for xb, yb in train_loader:
            xb, yb = xb.to(device), yb.to(device)
            optimizer.zero_grad()
            logits = model(xb)
            loss = criterion(logits, yb)
            loss.backward()
            optimizer.step()
            total_loss += float(loss.item()) * len(xb)
            total_samples += len(xb)

        train_loss = total_loss / max(1, total_samples)

        model.eval()
        with torch.no_grad():
            val_logits = model(X_val_t)
            val_loss = float(criterion(val_logits, y_val_t).item())
            val_probs_ep = torch.sigmoid(val_logits).cpu().numpy()

        val_auroc = (
            float(roc_auc_score(y_val, val_probs_ep))
            if len(np.unique(y_val)) >= 2
            else None
        )

        is_best = val_loss < best_val_loss - 1e-5
        if is_best:
            best_val_loss = val_loss
            best_epoch = epoch
            best_state = export_model_state(model)
            stale_epochs = 0
        else:
            stale_epochs += 1

        history.append(
            {
                "epoch": epoch,
                "train_loss": round(train_loss, 6),
                "val_loss": round(val_loss, 6),
                "val_auroc": round(val_auroc, 6) if val_auroc is not None else None,
                "is_best_epoch": is_best,
            }
        )

        if stale_epochs >= patience:
            break

    duration = time.perf_counter() - start
    model.load_state_dict(best_state)
    model.eval()

    with torch.no_grad():
        val_probs = torch.sigmoid(model(X_val_t)).cpu().numpy()
    calibrator = fit_platt_calibrator_on_val(y_val, val_probs)

    # Global feature attribution via Input * Gradient on validation sample
    sample_x = X_val_t[: min(128, len(X_val_t))].clone().detach().requires_grad_(True)
    logits_for_attr = model(sample_x).sum()
    model.zero_grad()
    logits_for_attr.backward()
    attr_scores = (sample_x * sample_x.grad).detach().cpu().numpy().mean(axis=0)
    abs_scores = np.abs(attr_scores)
    top_idx = np.argsort(-abs_scores)[:15]
    global_importance = [
        {
            "feature": feature_names[i],
            "importance": round(float(abs_scores[i]), 6),
            "signed_attribution": round(float(attr_scores[i]), 6),
            "direction": "increases_risk" if attr_scores[i] >= 0 else "decreases_risk",
        }
        for i in top_idx
    ]

    return TrainedMLPResult(
        model=model,
        best_state_dict=best_state,
        calibrator=calibrator,
        history=history,
        best_epoch=best_epoch,
        duration_sec=round(duration, 4),
        global_importance=global_importance,
        val_probs=val_probs,
        device=str(device),
    )
