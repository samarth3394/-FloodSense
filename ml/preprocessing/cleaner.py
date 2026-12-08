from pathlib import Path
from typing import Iterable, Optional, Tuple, Union

import numpy as np
import pandas as pd

# Physical bounds for Maharashtra meteorological observations
MIN_RAINFALL_MM = 0.0
MAX_RAINFALL_MM = 1500.0
MIN_TEMP_C = -10.0
MAX_TEMP_C = 60.0

REQUIRED_RAW_COLUMNS = {
    "station_id",
    "date",
    "temperature_max_c",
    "temperature_min_c",
    "temperature_mean_c",
    "precipitation_mm",
    "rain_mm",
}


def load_weather_csv(csv_paths: Union[Path, str, Iterable[Union[Path, str]]]) -> pd.DataFrame:
    """Load one or more raw weather CSV files into a single DataFrame."""
    if isinstance(csv_paths, (Path, str)):
        paths = [Path(csv_paths)]
    else:
        paths = [Path(p) for p in csv_paths]

    frames = []
    for path in paths:
        if not path.exists():
            raise FileNotFoundError(f"Weather dataset not found: {path}")
        df = pd.read_csv(path)
        frames.append(df)

    if not frames:
        raise ValueError("No CSV paths provided.")

    combined = pd.concat(frames, ignore_index=True)
    missing_cols = REQUIRED_RAW_COLUMNS - set(combined.columns)
    if missing_cols:
        raise ValueError(f"Dataset is missing required columns: {sorted(missing_cols)}")

    combined["date"] = pd.to_datetime(combined["date"], errors="coerce")
    combined = combined.dropna(subset=["station_id", "date"]).copy()
    return combined


def remove_duplicates(df: pd.DataFrame) -> Tuple[pd.DataFrame, int]:
    """Remove duplicate (station_id, date) rows, keeping the latest fetched record."""
    before = len(df)
    sort_cols = ["station_id", "date"]
    if "fetched_at" in df.columns:
        sort_cols.append("fetched_at")

    deduped = (
        df.sort_values(sort_cols)
        .drop_duplicates(subset=["station_id", "date"], keep="last")
        .sort_values(["station_id", "date"])
        .reset_index(drop=True)
    )
    removed = before - len(deduped)
    return deduped, removed


def validate_and_clean_weather(df: pd.DataFrame) -> pd.DataFrame:
    """Replace physically invalid rainfall and temperature values with NaN."""
    cleaned = df.copy()

    numeric_cols = [
        "temperature_max_c",
        "temperature_min_c",
        "temperature_mean_c",
        "precipitation_mm",
        "rain_mm",
    ]
    for col in numeric_cols:
        if col in cleaned.columns:
            cleaned[col] = pd.to_numeric(cleaned[col], errors="coerce")

    # Rainfall must be in [0, MAX_RAINFALL_MM]
    for rain_col in ("precipitation_mm", "rain_mm"):
        if rain_col in cleaned.columns:
            invalid_rain = (cleaned[rain_col] < MIN_RAINFALL_MM) | (
                cleaned[rain_col] > MAX_RAINFALL_MM
            )
            cleaned.loc[invalid_rain, rain_col] = np.nan

    # Temperature must be in [MIN_TEMP_C, MAX_TEMP_C]
    for temp_col in ("temperature_max_c", "temperature_min_c", "temperature_mean_c"):
        if temp_col in cleaned.columns:
            invalid_temp = (cleaned[temp_col] < MIN_TEMP_C) | (
                cleaned[temp_col] > MAX_TEMP_C
            )
            cleaned.loc[invalid_temp, temp_col] = np.nan

    # Ensure min <= max; if inverted, nullify both so imputation/handling resolves cleanly
    inverted_mask = (
        cleaned["temperature_min_c"].notna()
        & cleaned["temperature_max_c"].notna()
        & (cleaned["temperature_min_c"] > cleaned["temperature_max_c"])
    )
    cleaned.loc[inverted_mask, ["temperature_min_c", "temperature_max_c"]] = np.nan

    return cleaned


def handle_missing_values(df: pd.DataFrame) -> pd.DataFrame:
    """
    Handle missing weather values chronologically within each station.

    - Uses rain_mm to backfill precipitation_mm (and vice versa) when one is present.
    - Derives temperature_mean_c from (max + min) / 2 when mean is missing.
    - Forward-fills then backward-fills short gaps per station (never across stations).
    - Leaves no NaN in core meteorological columns; drops rows only if a station has
      entirely missing data for a required column.
    """
    filled = df.sort_values(["station_id", "date"]).copy()

    # Cross-column deterministic fallbacks
    filled["precipitation_mm"] = filled["precipitation_mm"].fillna(filled["rain_mm"])
    filled["rain_mm"] = filled["rain_mm"].fillna(filled["precipitation_mm"])

    mean_fallback = (filled["temperature_max_c"] + filled["temperature_min_c"]) / 2.0
    filled["temperature_mean_c"] = filled["temperature_mean_c"].fillna(mean_fallback)

    core_cols = [
        "temperature_max_c",
        "temperature_min_c",
        "temperature_mean_c",
        "precipitation_mm",
        "rain_mm",
    ]

    # Chronological per-station imputation (no cross-station leakage)
    for col in core_cols:
        filled[col] = filled.groupby("station_id", group_keys=False)[col].apply(
            lambda s: s.ffill().bfill()
        )

    # If a station has 100% missing values for any core column, drop those unrecoverable rows
    filled = filled.dropna(subset=core_cols).reset_index(drop=True)
    return filled
