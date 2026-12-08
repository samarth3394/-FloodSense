"""
Training, Validation, Early Stopping, Checkpointing, Evaluation, and Plotting
for the FloodSense Multi-Horizon GRU Model.

IMPORTANT:
Current training labels (`flood_label`) are provisional heavy-rainfall proxy
labels, NOT verified flood observations. Evaluation metrics measure skill at
predicting those proxy labels and must not be interpreted as real flood
prediction accuracy.
"""

import json
from pathlib import Path
import pickle
import random
from typing import Any, Dict, List, Optional, Tuple, Union

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import brier_score_loss, f1_score, precision_score, recall_score
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

from ml.models.gru_model import FloodSenseGRU
from ml.preprocessing.features import FEATURE_COLUMNS
from ml.preprocessing.sequence import chronological_split, fit_and_apply_scaler

HORIZON_NAMES: List[str] = ["24h", "48h", "72h"]
PROXY_LIMITATION_NOTICE = (
    "Metrics reflect performance on provisional heavy-rainfall proxy labels, "
    "NOT verified flood-event observations."
)


def set_seed(seed: int = 42) -> None:
    """Set reproducible random seeds across Python, NumPy, and PyTorch."""
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False


def create_multihorizon_sequences(
    df: pd.DataFrame,
    feature_cols: Optional[List[str]] = None,
    sequence_length: int = 7,
    label_col: str = "flood_label",
) -> Tuple[np.ndarray, np.ndarray, pd.DataFrame]:
    """
    Build chronological sliding-window sequences per station with 3 binary targets
    corresponding to 24h (t+1), 48h (t+2), and 72h (t+3) horizons.
    """
    cols = feature_cols or FEATURE_COLUMNS
    num_horizons = 3
    sequences: List[np.ndarray] = []
    targets: List[np.ndarray] = []
    meta_rows: List[Dict[str, Any]] = []

    for station_id, group in df.groupby("station_id", sort=True):
        st = group.sort_values("date").reset_index(drop=True)
        values = st[cols].to_numpy(dtype=np.float32)
        labels = st[label_col].to_numpy(dtype=np.float32)
        dates = st["date"].to_numpy()

        max_start = len(st) - sequence_length - num_horizons + 1
        for i in range(max_start):
            seq_end = i + sequence_length
            y_vec = labels[seq_end : seq_end + num_horizons]
            sequences.append(values[i:seq_end])
            targets.append(y_vec)
            meta_rows.append(
                {
                    "station_id": station_id,
                    "sequence_end_date": str(pd.Timestamp(dates[seq_end - 1]).date()),
                }
            )

    if not sequences:
        return (
            np.empty((0, sequence_length, len(cols)), dtype=np.float32),
            np.empty((0, num_horizons), dtype=np.float32),
            pd.DataFrame(columns=["station_id", "sequence_end_date"]),
        )

    return (
        np.stack(sequences).astype(np.float32),
        np.stack(targets).astype(np.float32),
        pd.DataFrame(meta_rows),
    )


def compute_pos_weights(y_train: np.ndarray, max_weight: float = 20.0) -> torch.Tensor:
    """Compute per-horizon positive class weights from training targets only."""
    weights: List[float] = []
    for h in range(y_train.shape[1]):
        pos = float((y_train[:, h] == 1).sum())
        neg = float((y_train[:, h] == 0).sum())
        if pos <= 0.0:
            weights.append(1.0)
        else:
            weights.append(min(max_weight, max(1.0, neg / pos)))
    return torch.tensor(weights, dtype=torch.float32)


def _run_epoch(
    model: FloodSenseGRU,
    loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
    optimizer: Optional[torch.optim.Optimizer] = None,
) -> float:
    is_train = optimizer is not None
    model.train() if is_train else model.eval()

    total_loss = 0.0
    total_samples = 0

    with torch.set_grad_enabled(is_train):
        for x_batch, y_batch in loader:
            x_batch = x_batch.to(device)
            y_batch = y_batch.to(device)

            if is_train:
                optimizer.zero_grad()

            logits = model(x_batch)
            loss = criterion(logits, y_batch)

            if is_train:
                loss.backward()
                torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
                optimizer.step()

            batch_size = x_batch.size(0)
            total_loss += float(loss.item()) * batch_size
            total_samples += batch_size

    return total_loss / max(1, total_samples)


@torch.no_grad()
def evaluate_multihorizon(
    model: FloodSenseGRU,
    loader: DataLoader,
    device: torch.device,
    threshold: float = 0.5,
) -> Dict[str, Any]:
    """Evaluate precision, recall, F1-score, and Brier score per horizon."""
    model.eval()
    all_probs: List[np.ndarray] = []
    all_targets: List[np.ndarray] = []

    for x_batch, y_batch in loader:
        probs = model.predict_proba(x_batch.to(device)).cpu().numpy()
        all_probs.append(probs)
        all_targets.append(y_batch.numpy())

    probs_arr = np.concatenate(all_probs, axis=0)
    targets_arr = np.concatenate(all_targets, axis=0).astype(int)
    preds_arr = (probs_arr >= threshold).astype(int)

    per_horizon: Dict[str, Dict[str, float]] = {}
    for idx, name in enumerate(HORIZON_NAMES):
        y_true = targets_arr[:, idx]
        y_pred = preds_arr[:, idx]
        y_prob = probs_arr[:, idx]
        per_horizon[name] = {
            "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
            "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
            "f1_score": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
            "brier_score": round(float(brier_score_loss(y_true, y_prob)), 4),
            "positive_support": int((y_true == 1).sum()),
            "total_samples": int(len(y_true)),
        }

    macro = {
        metric: round(
            float(np.mean([per_horizon[h][metric] for h in HORIZON_NAMES])), 4
        )
        for metric in ("precision", "recall", "f1_score", "brier_score")
    }

    return {
        "threshold": threshold,
        "per_horizon": per_horizon,
        "macro_average": macro,
        "limitation_notice": PROXY_LIMITATION_NOTICE,
    }


def plot_training_curves(
    history: Dict[str, List[float]],
    best_epoch: int,
    output_path: Union[Path, str],
) -> Path:
    """Save training vs validation BCE loss curve."""
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    epochs = range(1, len(history["train_loss"]) + 1)
    fig, ax = plt.subplots(figsize=(8, 4.5))
    ax.plot(epochs, history["train_loss"], label="Train Loss", color="#38bdf8", linewidth=2)
    ax.plot(epochs, history["val_loss"], label="Validation Loss", color="#f97316", linewidth=2)
    ax.axvline(best_epoch, color="#22c55e", linestyle="--", label=f"Best Epoch ({best_epoch})")
    ax.set_title("FloodSense GRU — Training & Validation Loss")
    ax.set_xlabel("Epoch")
    ax.set_ylabel("BCEWithLogits Loss")
    ax.legend()
    ax.grid(alpha=0.25)
    fig.tight_layout()
    fig.savefig(out, dpi=150)
    plt.close(fig)
    return out


def plot_evaluation_metrics(
    metrics: Dict[str, Any],
    output_path: Union[Path, str],
) -> Path:
    """Save grouped bar chart of Precision, Recall, F1-score, and Brier score by horizon."""
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    metric_keys = ["precision", "recall", "f1_score", "brier_score"]
    labels = ["Precision", "Recall", "F1-Score", "Brier Score"]
    x = np.arange(len(HORIZON_NAMES))
    width = 0.18

    fig, ax = plt.subplots(figsize=(9, 4.5))
    colors = ["#38bdf8", "#34d399", "#a78bfa", "#f59e0b"]
    for i, (key, label, color) in enumerate(zip(metric_keys, labels, colors)):
        vals = [metrics["per_horizon"][h][key] for h in HORIZON_NAMES]
        ax.bar(x + (i - 1.5) * width, vals, width, label=label, color=color)

    ax.set_xticks(x)
    ax.set_xticklabels([f"{h} Horizon" for h in HORIZON_NAMES])
    ax.set_ylim(0, 1.05)
    ax.set_ylabel("Score")
    ax.set_title("FloodSense GRU — Test Evaluation (Proxy Labels)")
    ax.legend()
    ax.grid(axis="y", alpha=0.25)
    fig.tight_layout()
    fig.savefig(out, dpi=150)
    plt.close(fig)
    return out


def train_and_evaluate_gru(
    labeled_data: Union[pd.DataFrame, Path, str],
    artifacts_dir: Union[Path, str],
    sequence_length: int = 7,
    hidden_size: int = 64,
    num_layers: int = 2,
    dropout: float = 0.2,
    learning_rate: float = 1e-3,
    weight_decay: float = 1e-4,
    batch_size: int = 32,
    max_epochs: int = 40,
    patience: int = 7,
    seed: int = 42,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
) -> Dict[str, Any]:
    """
    Full leakage-free training and evaluation pipeline for FloodSenseGRU.
    """
    set_seed(seed)
    out_dir = Path(artifacts_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    if isinstance(labeled_data, (Path, str)):
        df = pd.read_csv(labeled_data)
    else:
        df = labeled_data.copy()

    df["date"] = pd.to_datetime(df["date"])

    # 1. Chronological split (train < val < test)
    train_df, val_df, test_df = chronological_split(
        df, train_ratio=train_ratio, val_ratio=val_ratio
    )

    # 2. Fit StandardScaler ONLY on training data
    train_scaled, val_scaled, test_scaled, scaler = fit_and_apply_scaler(
        train_df, val_df, test_df, FEATURE_COLUMNS
    )

    # 3. Build multi-horizon sequences independently per split & station
    X_train, y_train, _ = create_multihorizon_sequences(
        train_scaled, FEATURE_COLUMNS, sequence_length=sequence_length
    )
    X_val, y_val, _ = create_multihorizon_sequences(
        val_scaled, FEATURE_COLUMNS, sequence_length=sequence_length
    )
    X_test, y_test, _ = create_multihorizon_sequences(
        test_scaled, FEATURE_COLUMNS, sequence_length=sequence_length
    )

    if len(X_train) == 0 or len(X_val) == 0 or len(X_test) == 0:
        raise ValueError(
            f"Insufficient sequences for sequence_length={sequence_length}: "
            f"train={len(X_train)}, val={len(X_val)}, test={len(X_test)}"
        )

    train_loader = DataLoader(
        TensorDataset(torch.from_numpy(X_train), torch.from_numpy(y_train)),
        batch_size=batch_size,
        shuffle=True,
    )
    val_loader = DataLoader(
        TensorDataset(torch.from_numpy(X_val), torch.from_numpy(y_val)),
        batch_size=batch_size,
        shuffle=False,
    )
    test_loader = DataLoader(
        TensorDataset(torch.from_numpy(X_test), torch.from_numpy(y_test)),
        batch_size=batch_size,
        shuffle=False,
    )

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = FloodSenseGRU(
        input_size=len(FEATURE_COLUMNS),
        hidden_size=hidden_size,
        num_layers=num_layers,
        dropout=dropout,
        num_horizons=3,
    ).to(device)

    pos_weights = compute_pos_weights(y_train).to(device)
    criterion = nn.BCEWithLogitsLoss(pos_weight=pos_weights)
    optimizer = torch.optim.AdamW(
        model.parameters(), lr=learning_rate, weight_decay=weight_decay
    )

    best_val_loss = float("inf")
    best_epoch = 1
    epochs_no_improve = 0
    history: Dict[str, List[float]] = {"train_loss": [], "val_loss": []}
    checkpoint_path = out_dir / "best_gru_model.pt"

    for epoch in range(1, max_epochs + 1):
        train_loss = _run_epoch(model, train_loader, criterion, device, optimizer=optimizer)
        val_loss = _run_epoch(model, val_loader, criterion, device, optimizer=None)
        history["train_loss"].append(train_loss)
        history["val_loss"].append(val_loss)

        if val_loss < best_val_loss - 1e-5:
            best_val_loss = val_loss
            best_epoch = epoch
            epochs_no_improve = 0
            torch.save(
                {
                    "model_state_dict": model.state_dict(),
                    "model_config": model.get_config(),
                    "feature_columns": FEATURE_COLUMNS,
                    "sequence_length": sequence_length,
                    "horizons": HORIZON_NAMES,
                    "best_epoch": best_epoch,
                    "best_val_loss": best_val_loss,
                    "seed": seed,
                    "limitation_notice": PROXY_LIMITATION_NOTICE,
                },
                checkpoint_path,
            )
        else:
            epochs_no_improve += 1
            if epochs_no_improve >= patience:
                break

    # Load best checkpoint for test evaluation
    best_ckpt = torch.load(checkpoint_path, map_location=device, weights_only=True)
    model.load_state_dict(best_ckpt["model_state_dict"])
    test_metrics = evaluate_multihorizon(model, test_loader, device)

    # Save scaler & preprocessing config
    scaler_path = out_dir / "scaler.pkl"
    with scaler_path.open("wb") as f:
        pickle.dump(scaler, f)

    preproc_cfg = {
        "feature_columns": FEATURE_COLUMNS,
        "sequence_length": sequence_length,
        "horizons": HORIZON_NAMES,
        "scaler_type": "StandardScaler",
        "scaler_mean": [float(v) for v in scaler.mean_],
        "scaler_scale": [float(v) for v in scaler.scale_],
        "limitation_notice": PROXY_LIMITATION_NOTICE,
    }
    config_path = out_dir / "preprocessing_config.json"
    with config_path.open("w", encoding="utf-8") as f:
        json.dump(preproc_cfg, f, indent=2)

    metrics_path = out_dir / "evaluation_metrics.json"
    with metrics_path.open("w", encoding="utf-8") as f:
        json.dump(test_metrics, f, indent=2)

    train_plot = plot_training_curves(history, best_epoch, out_dir / "training_curves.png")
    eval_plot = plot_evaluation_metrics(test_metrics, out_dir / "evaluation_metrics.png")

    return {
        "best_epoch": best_epoch,
        "best_val_loss": round(best_val_loss, 5),
        "epochs_trained": len(history["train_loss"]),
        "sequences": {
            "train": int(len(X_train)),
            "val": int(len(X_val)),
            "test": int(len(X_test)),
        },
        "test_metrics": test_metrics,
        "artifacts": {
            "checkpoint": str(checkpoint_path),
            "scaler": str(scaler_path),
            "preprocessing_config": str(config_path),
            "evaluation_metrics": str(metrics_path),
            "training_curves_plot": str(train_plot),
            "evaluation_metrics_plot": str(eval_plot),
        },
    }
