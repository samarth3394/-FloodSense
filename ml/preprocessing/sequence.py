import json
from pathlib import Path
import pickle
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

from ml.preprocessing.cleaner import (
    handle_missing_values,
    load_weather_csv,
    remove_duplicates,
    validate_and_clean_weather,
)
from ml.preprocessing.features import FEATURE_COLUMNS, engineer_weather_features


def chronological_split(
    df: pd.DataFrame,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """
    Split dataset chronologically by unique dates to prevent future data leakage.
    """
    if not (0.0 < train_ratio < 1.0) or not (0.0 <= val_ratio < 1.0):
        raise ValueError("train_ratio and val_ratio must be between 0 and 1.")
    if train_ratio + val_ratio >= 1.0:
        raise ValueError("train_ratio + val_ratio must be less than 1.0.")

    unique_dates = np.sort(df["date"].unique())
    n_dates = len(unique_dates)
    if n_dates < 3:
        raise ValueError(
            f"Need at least 3 unique dates to split into train/val/test, got {n_dates}."
        )

    train_end_idx = max(1, int(n_dates * train_ratio))
    val_end_idx = max(train_end_idx + 1, int(n_dates * (train_ratio + val_ratio)))
    if val_end_idx >= n_dates:
        val_end_idx = n_dates - 1

    train_dates = set(unique_dates[:train_end_idx])
    val_dates = set(unique_dates[train_end_idx:val_end_idx])
    test_dates = set(unique_dates[val_end_idx:])

    train_df = df[df["date"].isin(train_dates)].sort_values(["station_id", "date"]).reset_index(drop=True)
    val_df = df[df["date"].isin(val_dates)].sort_values(["station_id", "date"]).reset_index(drop=True)
    test_df = df[df["date"].isin(test_dates)].sort_values(["station_id", "date"]).reset_index(drop=True)

    return train_df, val_df, test_df


def fit_and_apply_scaler(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    test_df: pd.DataFrame,
    feature_cols: Optional[List[str]] = None,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, StandardScaler]:
    """
    Fit StandardScaler ONLY on training features, then transform train, val, and test.
    Prevents statistical leakage from validation/test sets into training.
    """
    cols = feature_cols or FEATURE_COLUMNS
    scaler = StandardScaler()
    scaler.fit(train_df[cols].to_numpy(dtype=np.float64))

    def _transform(split_df: pd.DataFrame) -> pd.DataFrame:
        out = split_df.copy()
        if len(out) > 0:
            out[cols] = scaler.transform(out[cols].to_numpy(dtype=np.float64))
        return out

    return _transform(train_df), _transform(val_df), _transform(test_df), scaler


def create_gru_sequences(
    df: pd.DataFrame,
    feature_cols: Optional[List[str]] = None,
    sequence_length: int = 7,
    target_col: str = "rainfall_24h_mm",
    target_horizon: int = 1,
) -> Tuple[np.ndarray, np.ndarray, pd.DataFrame]:
    """
    Build chronological sliding-window 3D sequences (samples, sequence_length, features)
    per station so sequences never cross station boundaries.
    """
    if sequence_length < 1:
        raise ValueError("sequence_length must be >= 1.")
    if target_horizon < 1:
        raise ValueError("target_horizon must be >= 1.")

    cols = feature_cols or FEATURE_COLUMNS
    sequences: List[np.ndarray] = []
    targets: List[float] = []
    meta_rows: List[Dict[str, Any]] = []

    for station_id, group in df.groupby("station_id", sort=True):
        station_sorted = group.sort_values("date").reset_index(drop=True)
        values = station_sorted[cols].to_numpy(dtype=np.float32)
        target_vals = station_sorted[target_col].to_numpy(dtype=np.float32)
        dates = station_sorted["date"].to_numpy()

        max_start = len(station_sorted) - sequence_length - target_horizon + 1
        for i in range(max_start):
            seq_end = i + sequence_length
            target_idx = seq_end + target_horizon - 1
            sequences.append(values[i:seq_end])
            targets.append(float(target_vals[target_idx]))
            meta_rows.append(
                {
                    "station_id": station_id,
                    "sequence_start_date": str(pd.Timestamp(dates[i]).date()),
                    "sequence_end_date": str(pd.Timestamp(dates[seq_end - 1]).date()),
                    "target_date": str(pd.Timestamp(dates[target_idx]).date()),
                }
            )

    if not sequences:
        empty_x = np.empty((0, sequence_length, len(cols)), dtype=np.float32)
        empty_y = np.empty((0,), dtype=np.float32)
        return empty_x, empty_y, pd.DataFrame(
            columns=["station_id", "sequence_start_date", "sequence_end_date", "target_date"]
        )

    return (
        np.stack(sequences).astype(np.float32),
        np.asarray(targets, dtype=np.float32),
        pd.DataFrame(meta_rows),
    )


def save_preprocessing_artifacts(
    output_dir: Union[Path, str],
    featured_df: pd.DataFrame,
    train_scaled: pd.DataFrame,
    val_scaled: pd.DataFrame,
    test_scaled: pd.DataFrame,
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
    scaler: StandardScaler,
    feature_cols: List[str],
    sequence_length: int,
    target_col: str,
    target_horizon: int,
    duplicates_removed: int,
) -> Dict[str, str]:
    """Save processed CSVs, NumPy arrays, fitted scaler, and JSON config."""
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    # Save CSV datasets
    featured_csv = out_dir / "processed_weather.csv"
    featured_df.to_csv(featured_csv, index=False)
    train_scaled.to_csv(out_dir / "train_scaled.csv", index=False)
    val_scaled.to_csv(out_dir / "val_scaled.csv", index=False)
    test_scaled.to_csv(out_dir / "test_scaled.csv", index=False)

    # Save NumPy arrays for PyTorch GRU
    np.save(out_dir / "X_train.npy", X_train)
    np.save(out_dir / "y_train.npy", y_train)
    np.save(out_dir / "X_val.npy", X_val)
    np.save(out_dir / "y_val.npy", y_val)
    np.save(out_dir / "X_test.npy", X_test)
    np.save(out_dir / "y_test.npy", y_test)

    # Save fitted StandardScaler
    scaler_path = out_dir / "scaler.pkl"
    with scaler_path.open("wb") as f:
        pickle.dump(scaler, f)

    # Save preprocessing configuration
    config: Dict[str, Any] = {
        "feature_columns": feature_cols,
        "num_features": len(feature_cols),
        "sequence_length": sequence_length,
        "target_column": target_col,
        "target_horizon_days": target_horizon,
        "scaler_type": "StandardScaler",
        "scaler_mean": [float(v) for v in scaler.mean_],
        "scaler_scale": [float(v) for v in scaler.scale_],
        "duplicates_removed": duplicates_removed,
        "splits": {
            "train_rows": int(len(train_scaled)),
            "val_rows": int(len(val_scaled)),
            "test_rows": int(len(test_scaled)),
            "X_train_shape": list(X_train.shape),
            "X_val_shape": list(X_val.shape),
            "X_test_shape": list(X_test.shape),
        },
        "notes": "River discharge and water-level features are not included (unavailable).",
    }
    config_path = out_dir / "preprocessing_config.json"
    with config_path.open("w", encoding="utf-8") as f:
        json.dump(config, f, indent=2)

    return {
        "processed_csv": str(featured_csv),
        "scaler": str(scaler_path),
        "config": str(config_path),
        "output_dir": str(out_dir),
    }


def run_preprocessing_pipeline(
    raw_csv_paths: Union[Path, str, List[Union[Path, str]]],
    output_dir: Union[Path, str],
    sequence_length: int = 7,
    target_col: str = "rainfall_24h_mm",
    target_horizon: int = 1,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
) -> Dict[str, Any]:
    """End-to-end preprocessing pipeline from raw Open-Meteo CSVs to GRU-ready arrays."""
    raw_df = load_weather_csv(raw_csv_paths)
    deduped_df, duplicates_removed = remove_duplicates(raw_df)
    cleaned_df = validate_and_clean_weather(deduped_df)
    filled_df = handle_missing_values(cleaned_df)
    featured_df = engineer_weather_features(filled_df)

    train_df, val_df, test_df = chronological_split(
        featured_df, train_ratio=train_ratio, val_ratio=val_ratio
    )
    train_scaled, val_scaled, test_scaled, scaler = fit_and_apply_scaler(
        train_df, val_df, test_df, FEATURE_COLUMNS
    )

    X_train, y_train, _ = create_gru_sequences(
        train_scaled, FEATURE_COLUMNS, sequence_length, target_col, target_horizon
    )
    X_val, y_val, _ = create_gru_sequences(
        val_scaled, FEATURE_COLUMNS, sequence_length, target_col, target_horizon
    )
    X_test, y_test, _ = create_gru_sequences(
        test_scaled, FEATURE_COLUMNS, sequence_length, target_col, target_horizon
    )

    paths = save_preprocessing_artifacts(
        output_dir=output_dir,
        featured_df=featured_df,
        train_scaled=train_scaled,
        val_scaled=val_scaled,
        test_scaled=test_scaled,
        X_train=X_train,
        y_train=y_train,
        X_val=X_val,
        y_val=y_val,
        X_test=X_test,
        y_test=y_test,
        scaler=scaler,
        feature_cols=FEATURE_COLUMNS,
        sequence_length=sequence_length,
        target_col=target_col,
        target_horizon=target_horizon,
        duplicates_removed=duplicates_removed,
    )

    return {
        "raw_rows": len(raw_df),
        "clean_rows": len(featured_df),
        "duplicates_removed": duplicates_removed,
        "X_train_shape": X_train.shape,
        "X_val_shape": X_val.shape,
        "X_test_shape": X_test.shape,
        "artifacts": paths,
    }
