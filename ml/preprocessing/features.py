from typing import Dict, List

import pandas as pd

# Provisional upstream station mapping within Maharashtra basins.
# Note: These links are estimated geographic upstream relationships,
# not yet based on official CWC catchment mapping.
UPSTREAM_STATION_MAP: Dict[str, str] = {
    # Godavari Basin (west-to-east / upper-to-lower flow)
    "MH-GOD-01": "MH-GOD-02",  # Nashik <- Trimbakeshwar
    "MH-GOD-05": "MH-GOD-01",  # Chhatrapati Sambhajinagar <- Nashik
    "MH-GOD-06": "MH-GOD-05",  # Paithan <- Chhatrapati Sambhajinagar
    "MH-GOD-09": "MH-GOD-06",  # Parbhani <- Paithan
    "MH-GOD-10": "MH-GOD-09",  # Nanded <- Parbhani
    # Krishna Basin (Ghats to plains)
    "MH-KRI-02": "MH-KRI-01",  # Satara <- Mahabaleshwar
    "MH-KRI-03": "MH-KRI-02",  # Karad <- Satara
    "MH-KRI-04": "MH-KRI-03",  # Sangli <- Karad
    "MH-KRI-05": "MH-KRI-04",  # Miraj <- Sangli
    "MH-KRI-07": "MH-KRI-06",  # Ichalkaranji <- Kolhapur
    "MH-KRI-09": "MH-KRI-08",  # Baramati <- Pune
    "MH-KRI-11": "MH-KRI-09",  # Pandharpur <- Baramati
    # Konkan Basin (Sahyadri foothills to coast)
    "MH-KON-06": "MH-KON-07",  # Alibaug <- Mahad
    "MH-KON-09": "MH-KON-08",  # Ratnagiri <- Chiplun
    "MH-KON-02": "MH-KON-03",  # Thane <- Kalyan
}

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
    "upstream_rainfall_24h_mm",
    "upstream_rainfall_lag_1d",
    "temp_max_c",
    "temp_min_c",
    "temp_mean_c",
    "temp_range_c",
    "temp_3d_avg_c",
]


def engineer_weather_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Create rolling, lagged, trend, upstream-lag, and temperature features per station
    in chronological order.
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

    # Estimated upstream station rainfall features (fallback to local rainfall if unmapped/missing)
    featured["_upstream_id"] = featured["station_id"].map(UPSTREAM_STATION_MAP)
    lookup = featured[["station_id", "date", "rainfall_24h_mm", "rainfall_lag_1d"]].rename(
        columns={
            "station_id": "_upstream_id",
            "rainfall_24h_mm": "_up_rain_24h",
            "rainfall_lag_1d": "_up_rain_lag1",
        }
    )
    featured = featured.merge(lookup, on=["_upstream_id", "date"], how="left")
    featured["upstream_rainfall_24h_mm"] = featured["_up_rain_24h"].fillna(
        featured["rainfall_24h_mm"]
    )
    featured["upstream_rainfall_lag_1d"] = featured["_up_rain_lag1"].fillna(
        featured["rainfall_lag_1d"]
    )
    featured = featured.drop(columns=["_upstream_id", "_up_rain_24h", "_up_rain_lag1"])

    # Rolling 3-day temperature average
    featured["temp_3d_avg_c"] = grouped_temp.transform(
        lambda s: s.rolling(window=3, min_periods=1).mean()
    )

    return featured.reset_index(drop=True)
