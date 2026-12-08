from typing import List

import pandas as pd

# Engineered meteorological features for GRU input.
# Note: River discharge and water-level data are not available yet and are intentionally excluded.
FEATURE_COLUMNS: List[str] = [
    "rainfall_24h_mm",
    "rainfall_3d_sum_mm",
    "rainfall_7d_sum_mm",
    "rainfall_3d_avg_mm",
    "rainfall_7d_avg_mm",
    "rainfall_trend_3d",
    "rainfall_lag_1d",
    "rainfall_lag_2d",
    "rainfall_lag_3d",
    "temp_max_c",
    "temp_min_c",
    "temp_mean_c",
    "temp_range_c",
    "temp_3d_avg_c",
]


def engineer_weather_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Create rolling, lagged, trend, and temperature features per station in chronological order.
    """
    featured = df.sort_values(["station_id", "date"]).copy()

    # Base 24-hour rainfall and temperatures
    featured["rainfall_24h_mm"] = featured["precipitation_mm"]
    featured["temp_max_c"] = featured["temperature_max_c"]
    featured["temp_min_c"] = featured["temperature_min_c"]
    featured["temp_mean_c"] = featured["temperature_mean_c"]
    featured["temp_range_c"] = featured["temp_max_c"] - featured["temp_min_c"]

    grouped_rain = featured.groupby("station_id", group_keys=False)["rainfall_24h_mm"]
    grouped_temp = featured.groupby("station_id", group_keys=False)["temp_mean_c"]

    # Rolling rainfall sums and averages (min_periods=1 preserves early dates cleanly)
    featured["rainfall_3d_sum_mm"] = grouped_rain.transform(
        lambda s: s.rolling(window=3, min_periods=1).sum()
    )
    featured["rainfall_7d_sum_mm"] = grouped_rain.transform(
        lambda s: s.rolling(window=7, min_periods=1).sum()
    )
    featured["rainfall_3d_avg_mm"] = grouped_rain.transform(
        lambda s: s.rolling(window=3, min_periods=1).mean()
    )
    featured["rainfall_7d_avg_mm"] = grouped_rain.transform(
        lambda s: s.rolling(window=7, min_periods=1).mean()
    )

    # Rainfall trend: today's rainfall minus 3-day rolling average (positive = intensifying)
    featured["rainfall_trend_3d"] = (
        featured["rainfall_24h_mm"] - featured["rainfall_3d_avg_mm"]
    )

    # Lagged rainfall features (1, 2, 3 days prior within the same station)
    featured["rainfall_lag_1d"] = grouped_rain.shift(1).fillna(0.0)
    featured["rainfall_lag_2d"] = grouped_rain.shift(2).fillna(0.0)
    featured["rainfall_lag_3d"] = grouped_rain.shift(3).fillna(0.0)

    # Rolling 3-day temperature average
    featured["temp_3d_avg_c"] = grouped_temp.transform(
        lambda s: s.rolling(window=3, min_periods=1).mean()
    )

    return featured.reset_index(drop=True)
