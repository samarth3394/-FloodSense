"""
Baseline Machine Learning Models for FloodSense.

Implements 8 baseline models across two clearly separated task framings:
  1. Same-day classification: predict flood_label(t) from features at day t.
  2. Future-horizon forecasting (24h, 48h, 72h): predict flood_label(t + h) from
     features at day t (shifted strictly within each station).

Models:
  1. Rainfall Threshold Rule
  2. Persistence Model
  3. Logistic Regression
  4. Random Forest
  5. KNN
  6. SVM
  7. Decision Tree
  8. Stacking Classifier (KNN + SVM + Random Forest + Decision Tree -> Logistic Regression)

Note: Current labels are provisional heavy-rainfall proxy labels, not verified flood events.
"""

import json
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple, Union

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, StackingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, f1_score, precision_score, recall_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

from ml.preprocessing.features import FEATURE_COLUMNS
from ml.preprocessing.label_events import (
    RAINFALL_24H_THRESHOLD_MM,
    RAINFALL_3D_THRESHOLD_MM,
)
from ml.preprocessing.sequence import chronological_split, fit_and_apply_scaler

TaskHorizon = Literal["same_day", "24h", "48h", "72h"]
HORIZON_STEPS: Dict[str, int] = {"same_day": 0, "24h": 1, "48h": 2, "72h": 3}


def prepare_tabular_horizon_df(
    df: pd.DataFrame,
    horizon: TaskHorizon = "24h",
    label_col: str = "flood_label",
) -> pd.DataFrame:
    """
    Prepare a tabular DataFrame for either same-day classification (step=0)
    or future-horizon forecasting (step=1, 2, 3) without cross-station leakage.
    """
    if horizon not in HORIZON_STEPS:
        raise ValueError(f"Unsupported horizon '{horizon}'. Choose from {list(HORIZON_STEPS)}.")

    step = HORIZON_STEPS[horizon]
    out = df.sort_values(["station_id", "date"]).copy()

    # Previous day's label for persistence in same-day mode
    out["_prev_day_label"] = (
        out.groupby("station_id", group_keys=False)[label_col].shift(1).fillna(0).astype(int)
    )

    if step == 0:
        out["_target"] = out[label_col].astype(int)
    else:
        out["_target"] = out.groupby("station_id", group_keys=False)[label_col].shift(-step)
        out = out.dropna(subset=["_target"]).copy()
        out["_target"] = out["_target"].astype(int)

    return out.reset_index(drop=True)


def rainfall_threshold_predict(
    raw_df: pd.DataFrame,
    threshold_24h_mm: float = RAINFALL_24H_THRESHOLD_MM,
    threshold_3d_mm: float = RAINFALL_3D_THRESHOLD_MM,
) -> np.ndarray:
    """Rule-based baseline: 1 if 24h >= 115mm or 3d >= 150mm, else 0."""
    cond_24h = raw_df["rainfall_24h_mm"].fillna(0.0) >= threshold_24h_mm
    cond_3d = raw_df["rainfall_3d_sum_mm"].fillna(0.0) >= threshold_3d_mm
    return np.where(cond_24h | cond_3d, 1, 0).astype(int)


def persistence_predict(df: pd.DataFrame, horizon: TaskHorizon) -> np.ndarray:
    """
    Persistence baseline:
      - same_day: predicts yesterday's label (`_prev_day_label`)
      - future horizons (24h/48h/72h): predicts today's label (`flood_label`)
    """
    if horizon == "same_day":
        return df["_prev_day_label"].to_numpy(dtype=int)
    return df["flood_label"].to_numpy(dtype=int)


def build_sklearn_baselines(seed: int = 42, n_train_samples: int = 100) -> Dict[str, Any]:
    """Instantiate the 6 scikit-learn baseline classifiers including StackingClassifier."""
    n_neighbors = min(5, max(1, n_train_samples))
    cv_folds = min(5, max(2, n_train_samples // 10))

    knn = KNeighborsClassifier(n_neighbors=n_neighbors)
    svm = SVC(kernel="rbf", probability=True, class_weight="balanced", random_state=seed)
    rf = RandomForestClassifier(
        n_estimators=100, class_weight="balanced", random_state=seed
    )
    dt = DecisionTreeClassifier(
        max_depth=6, class_weight="balanced", random_state=seed
    )
    lr = LogisticRegression(
        max_iter=1000, class_weight="balanced", random_state=seed
    )

    stacking = StackingClassifier(
        estimators=[
            ("knn", KNeighborsClassifier(n_neighbors=n_neighbors)),
            ("svm", SVC(kernel="rbf", probability=True, class_weight="balanced", random_state=seed)),
            ("rf", RandomForestClassifier(n_estimators=100, class_weight="balanced", random_state=seed)),
            ("dt", DecisionTreeClassifier(max_depth=6, class_weight="balanced", random_state=seed)),
        ],
        final_estimator=LogisticRegression(max_iter=1000, class_weight="balanced", random_state=seed),
        cv=cv_folds,
    )

    return {
        "Logistic Regression": lr,
        "Random Forest": rf,
        "KNN": knn,
        "SVM": svm,
        "Decision Tree": dt,
        "Stacking Classifier": stacking,
    }


def _compute_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_prob: Optional[np.ndarray] = None,
) -> Dict[str, Any]:
    brier: Optional[float] = None
    if y_prob is not None:
        brier = round(float(brier_score_loss(y_true, y_prob)), 4)

    return {
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "brier_score": brier,
        "is_probabilistic": y_prob is not None,
    }


def evaluate_baselines_for_horizon(
    train_raw: pd.DataFrame,
    test_raw: pd.DataFrame,
    train_scaled: pd.DataFrame,
    test_scaled: pd.DataFrame,
    horizon: TaskHorizon = "24h",
    feature_cols: Optional[List[str]] = None,
    seed: int = 42,
) -> List[Dict[str, Any]]:
    """Train and evaluate all 8 baseline models on a single horizon using consistent splits."""
    cols = feature_cols or FEATURE_COLUMNS

    tr_raw = prepare_tabular_horizon_df(train_raw, horizon=horizon)
    te_raw = prepare_tabular_horizon_df(test_raw, horizon=horizon)
    tr_sc = prepare_tabular_horizon_df(train_scaled, horizon=horizon)
    te_sc = prepare_tabular_horizon_df(test_scaled, horizon=horizon)

    X_train = tr_sc[cols].to_numpy(dtype=np.float64)
    y_train = tr_sc["_target"].to_numpy(dtype=int)
    X_test = te_sc[cols].to_numpy(dtype=np.float64)
    y_test = te_sc["_target"].to_numpy(dtype=int)

    if len(np.unique(y_train)) < 2:
        raise ValueError(
            f"Training split for horizon '{horizon}' must contain both classes (0 and 1)."
        )

    results: List[Dict[str, Any]] = []
    task_type = (
        "same_day_classification"
        if horizon == "same_day"
        else f"future_horizon_forecast_{horizon}"
    )

    # 1. Rainfall Threshold Rule (evaluated on unscaled raw rainfall)
    rule_preds = rainfall_threshold_predict(te_raw)
    rule_metrics = _compute_metrics(y_test, rule_preds, y_prob=None)
    results.append({"model": "Rainfall Threshold Rule", "horizon": horizon, "task_type": task_type, **rule_metrics})

    # 2. Persistence Model
    pers_preds = persistence_predict(te_raw, horizon=horizon)
    pers_metrics = _compute_metrics(y_test, pers_preds, y_prob=None)
    results.append({"model": "Persistence Model", "horizon": horizon, "task_type": task_type, **pers_metrics})

    # 3-8. Scikit-Learn Classifiers
    models = build_sklearn_baselines(seed=seed, n_train_samples=len(X_train))
    for name, clf in models.items():
        clf.fit(X_train, y_train)
        preds = clf.predict(X_test)
        probs = clf.predict_proba(X_test)[:, 1] if hasattr(clf, "predict_proba") else None
        metrics = _compute_metrics(y_test, preds, y_prob=probs)
        results.append({"model": name, "horizon": horizon, "task_type": task_type, **metrics})

    return results


def plot_baseline_comparison(
    results_df: pd.DataFrame,
    horizon: str,
    output_path: Union[Path, str],
) -> Path:
    """Generate grouped bar chart comparing Precision, Recall, and F1-score for a horizon."""
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    sub = results_df[results_df["horizon"] == horizon].copy()
    models = sub["model"].tolist()
    x = np.arange(len(models))
    width = 0.25

    fig, ax = plt.subplots(figsize=(12, 5))
    ax.bar(x - width, sub["precision"], width, label="Precision", color="#38bdf8")
    ax.bar(x, sub["recall"], width, label="Recall", color="#34d399")
    ax.bar(x + width, sub["f1_score"], width, label="F1-Score", color="#a78bfa")

    ax.set_xticks(x)
    ax.set_xticklabels(models, rotation=25, ha="right", fontsize=9)
    ax.set_ylim(0, 1.08)
    ax.set_ylabel("Score")
    title_label = "Same-Day Classification" if horizon == "same_day" else f"{horizon} Future-Horizon Forecast"
    ax.set_title(f"FloodSense Baseline Comparison — {title_label} (Proxy Labels)")
    ax.legend()
    ax.grid(axis="y", alpha=0.25)
    fig.tight_layout()
    fig.savefig(out, dpi=150)
    plt.close(fig)
    return out


def generate_baseline_report(
    results_df: pd.DataFrame,
    output_md_path: Union[Path, str],
    split_info: Dict[str, Any],
) -> Path:
    """Write a markdown evaluation report distinguishing same-day vs future-horizon tasks."""
    out = Path(output_md_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    lines: List[str] = [
        "# FloodSense — Baseline Models Evaluation Report",
        "",
        "> **Limitation Notice:** All models are evaluated on provisional heavy-rainfall proxy labels (`24h >= 115 mm` or `3d >= 150 mm`), **not** verified flood-event observations.",
        "",
        "## Data Split Summary (Chronological, Zero Leakage)",
        f"- **Train rows:** {split_info['train_rows']} (`{split_info['train_start']}` to `{split_info['train_end']}`)",
        f"- **Validation rows (held out):** {split_info['val_rows']} (`{split_info['val_start']}` to `{split_info['val_end']}`)",
        f"- **Test rows:** {split_info['test_rows']} (`{split_info['test_start']}` to `{split_info['test_end']}`)",
        "",
        "## Task Framing Distinction",
        "1. **Same-Day Classification (`same_day`):** Predicts `flood_label(t)` using features from day `t`. Note that the *Rainfall Threshold Rule* directly mirrors the proxy-label definition on day `t`.",
        "2. **Future-Horizon Forecasting (`24h`, `48h`, `72h`):** Predicts `flood_label(t + h)` using features from day `t`. This is the true early-warning forecasting task.",
        "",
    ]

    for horizon in results_df["horizon"].unique():
        sub = results_df[results_df["horizon"] == horizon]
        heading = (
            "Same-Day Classification (`same_day`)"
            if horizon == "same_day"
            else f"Future-Horizon Forecasting (`{horizon}`)"
        )
        lines.append(f"## {heading}")
        lines.append("")
        lines.append("| Model | Precision | Recall | F1-Score | Brier Score |")
        lines.append("| :--- | :---: | :---: | :---: | :---: |")
        for _, row in sub.iterrows():
            brier_str = f"{row['brier_score']:.4f}" if pd.notna(row["brier_score"]) else "N/A (rule)"
            lines.append(
                f"| {row['model']} | {row['precision']:.4f} | {row['recall']:.4f} | {row['f1_score']:.4f} | {brier_str} |"
            )
        lines.append("")

    out.write_text("\n".join(lines), encoding="utf-8")
    return out


def run_baseline_benchmark(
    labeled_data: Union[pd.DataFrame, Path, str],
    output_dir: Union[Path, str],
    horizons: Optional[List[TaskHorizon]] = None,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    seed: int = 42,
) -> Dict[str, Any]:
    """
    Run all 8 baseline models across same-day and future horizons on consistent
    chronological splits, save results, comparison charts, and evaluation report.
    """
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    target_horizons: List[TaskHorizon] = horizons or ["same_day", "24h", "48h", "72h"]

    if isinstance(labeled_data, (Path, str)):
        df = pd.read_csv(labeled_data)
    else:
        df = labeled_data.copy()

    df["date"] = pd.to_datetime(df["date"])

    train_raw, val_raw, test_raw = chronological_split(
        df, train_ratio=train_ratio, val_ratio=val_ratio
    )
    train_scaled, _, test_scaled, _ = fit_and_apply_scaler(
        train_raw, val_raw, test_raw, FEATURE_COLUMNS
    )

    all_rows: List[Dict[str, Any]] = []
    for h in target_horizons:
        all_rows.extend(
            evaluate_baselines_for_horizon(
                train_raw=train_raw,
                test_raw=test_raw,
                train_scaled=train_scaled,
                test_scaled=test_scaled,
                horizon=h,
                feature_cols=FEATURE_COLUMNS,
                seed=seed,
            )
        )

    results_df = pd.DataFrame(all_rows)
    csv_path = out_dir / "baseline_results.csv"
    json_path = out_dir / "baseline_results.json"
    results_df.to_csv(csv_path, index=False)
    with json_path.open("w", encoding="utf-8") as f:
        json.dump(all_rows, f, indent=2)

    charts: Dict[str, str] = {}
    for h in target_horizons:
        chart_path = plot_baseline_comparison(
            results_df, h, out_dir / f"baseline_comparison_{h}.png"
        )
        charts[h] = str(chart_path)

    split_info = {
        "train_rows": len(train_raw),
        "train_start": str(train_raw["date"].min().date()),
        "train_end": str(train_raw["date"].max().date()),
        "val_rows": len(val_raw),
        "val_start": str(val_raw["date"].min().date()),
        "val_end": str(val_raw["date"].max().date()),
        "test_rows": len(test_raw),
        "test_start": str(test_raw["date"].min().date()),
        "test_end": str(test_raw["date"].max().date()),
    }
    report_path = generate_baseline_report(
        results_df, out_dir / "baseline_evaluation_report.md", split_info
    )

    return {
        "results": all_rows,
        "artifacts": {
            "csv": str(csv_path),
            "json": str(json_path),
            "report": str(report_path),
            "charts": charts,
        },
    }
