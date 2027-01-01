import numpy as np
import torch
import torch.nn as nn
from sklearn.linear_model import LogisticRegression


class DiabetesMLP(nn.Module):
    """
    Opacus-compatible MLP architecture (uses LayerNorm, no BatchNorm):
    Input(d) -> Linear(d, 64) -> LayerNorm(64) -> ReLU -> Dropout
             -> Linear(64, 32) -> LayerNorm(32) -> ReLU -> Linear(32, 1)
    """

    def __init__(self, input_dim: int, dropout_rate: float = 0.2):
        super().__init__()
        self.input_dim = input_dim
        self.dropout_rate = dropout_rate
        self.net = nn.Sequential(
            nn.Linear(input_dim, 64),
            nn.LayerNorm(64),
            nn.ReLU(),
            nn.Dropout(p=dropout_rate),
            nn.Linear(64, 32),
            nn.LayerNorm(32),
            nn.ReLU(),
            nn.Linear(32, 1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x).squeeze(-1)


def select_device() -> torch.device:
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def create_model(
    model_type: str,
    input_dim: int,
    **hyperparameters,
) -> nn.Module | LogisticRegression:
    if model_type == "mlp":
        dropout = float(hyperparameters.get("dropout", 0.2))
        return DiabetesMLP(input_dim=input_dim, dropout_rate=dropout)
    if model_type == "logistic_regression":
        c_val = float(hyperparameters.get("C", 1.0))
        max_iter = int(hyperparameters.get("max_iter", 1000))
        class_weight = hyperparameters.get("class_weight", "balanced")
        seed = int(hyperparameters.get("random_seed", 42))
        return LogisticRegression(
            C=c_val,
            max_iter=max_iter,
            class_weight=class_weight,
            solver="lbfgs",
            random_state=seed,
        )
    raise ValueError(f"Unsupported model_type: {model_type}")


# ---- Reusable Module 3 Weight Utilities ----

def extract_model_parameters(model: nn.Module) -> list[np.ndarray]:
    return [val.detach().cpu().numpy().copy() for _, val in model.state_dict().items()]


def validate_architecture_compatibility(
    model: nn.Module, parameters: list[np.ndarray]
) -> bool:
    keys = list(model.state_dict().keys())
    if len(keys) != len(parameters):
        return False
    for key, arr in zip(keys, parameters):
        if tuple(model.state_dict()[key].shape) != tuple(arr.shape):
            return False
    return True


def load_model_parameters(
    model: nn.Module, parameters: list[np.ndarray]
) -> nn.Module:
    if not validate_architecture_compatibility(model, parameters):
        raise ValueError("Parameter shapes do not match target model architecture.")
    state_dict = {}
    for (key, orig_tensor), arr in zip(model.state_dict().items(), parameters):
        state_dict[key] = torch.tensor(arr, dtype=orig_tensor.dtype)
    model.load_state_dict(state_dict, strict=True)
    return model


def export_model_state(model: nn.Module) -> dict[str, torch.Tensor]:
    return {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
