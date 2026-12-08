import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
import pandas as pd

from ml.preprocessing import (
    FEATURE_COLUMNS,
    chronological_split,
    create_gru_sequences,
    engineer_weather_features,
    fit_and_apply_scaler,
    handle_missing_values,
    remove_duplicates,
    run_preprocessing_pipeline,
    validate_and_clean_weather,
)


def _make_sample_df(num_days: int = 30) -> pd.DataFrame:
    dates = pd.date_range("2024-07-01", periods=num_days, freq="D")
    rows = []
    for station_id, base_rain in [("MH-GOD-01", 10.0), ("MH-KRI-01", 25.0)]:
        for i, dt in enumerate(dates):
            rows.append(
                {
                    "station_id": station_id,
                    "station_name": "Nashik" if station_id == "MH-GOD-01" else "Mahabaleshwar",
                    "basin": "Godavari" if station_id == "MH-GOD-01" else "Krishna",
                    "latitude": 19.99 if station_id == "MH-GOD-01" else 17.93,
                    "longitude": 73.78 if station_id == "MH-GOD-01" else 73.64,
                    "date": dt,
                    "data_type": "historical",
                    "temperature_max_c": 28.0 + (i % 4),
                    "temperature_min_c": 20.0 + (i % 3),
                    "temperature_mean_c": 24.0 + (i % 3),
                    "precipitation_mm": base_rain + i * 2.0,
                    "rain_mm": base_rain + i * 2.0,
                    "weather_code": 63,
                    "fetched_at": "2026-12-08T06:00:00+00:00",
                }
            )
    return pd.DataFrame(rows)


class TestPreprocessingModule(unittest.TestCase):
    def test_remove_duplicates_keeps_latest(self) -> None:
        df = _make_sample_df(3)
        dup_row = df.iloc[0].copy()
        dup_row["precipitation_mm"] = 99.0
        dup_row["fetched_at"] = "2026-12-08T07:00:00+00:00"
        df_with_dup = pd.concat([df, pd.DataFrame([dup_row])], ignore_index=True)

        deduped, removed = remove_duplicates(df_with_dup)
        self.assertEqual(removed, 1)
        self.assertEqual(len(deduped), len(df))
        first = deduped[(deduped["station_id"] == "MH-GOD-01")].iloc[0]
        self.assertEqual(first["precipitation_mm"], 99.0)

    def test_invalid_values_and_missing_imputation(self) -> None:
        df = _make_sample_df(5)
        df.loc[1, "precipitation_mm"] = -15.0  # Invalid negative rainfall
        df.loc[1, "rain_mm"] = np.nan
        df.loc[2, "temperature_max_c"] = 85.0  # Invalid high temperature
        df.loc[3, "temperature_min_c"] = 35.0  # Inverted min > max (max=31)

        cleaned = validate_and_clean_weather(df)
        self.assertTrue(np.isnan(cleaned.loc[1, "precipitation_mm"]))
        self.assertTrue(np.isnan(cleaned.loc[2, "temperature_max_c"]))
        self.assertTrue(np.isnan(cleaned.loc[3, "temperature_min_c"]))

        filled = handle_missing_values(cleaned)
        self.assertFalse(filled[
            ["temperature_max_c", "temperature_min_c", "temperature_mean_c", "precipitation_mm", "rain_mm"]
        ].isna().any().any())

    def test_feature_engineering_no_cross_station_leakage(self) -> None:
        df = _make_sample_df(10)
        featured = engineer_weather_features(df)

        for col in FEATURE_COLUMNS:
            self.assertIn(col, featured.columns)

        # First day of second station must have lag_1d == 0.0 (not leaked from first station)
        kri_first = featured[featured["station_id"] == "MH-KRI-01"].iloc[0]
        self.assertEqual(kri_first["rainfall_lag_1d"], 0.0)
        self.assertEqual(kri_first["rainfall_24h_mm"], 25.0)
        self.assertEqual(kri_first["temp_range_c"], 8.0)

        # Third day of MH-GOD-01: rain = 10, 12, 14 -> 3d_sum = 36, 3d_avg = 12
        god_third = featured[featured["station_id"] == "MH-GOD-01"].iloc[2]
        self.assertAlmostEqual(god_third["rainfall_3d_sum_mm"], 36.0)
        self.assertAlmostEqual(god_third["rainfall_3d_avg_mm"], 12.0)
        self.assertAlmostEqual(god_third["rainfall_trend_3d"], 2.0)

    def test_chronological_split_and_no_scaler_leakage(self) -> None:
        df = engineer_weather_features(_make_sample_df(30))
        train_df, val_df, test_df = chronological_split(df, train_ratio=0.70, val_ratio=0.15)

        self.assertLess(train_df["date"].max(), val_df["date"].min())
        self.assertLess(val_df["date"].max(), test_df["date"].min())

        train_scaled, val_scaled, test_scaled, scaler = fit_and_apply_scaler(
            train_df, val_df, test_df, FEATURE_COLUMNS
        )
        # Scaler mean must match train_df mean, NOT full dataset mean
        expected_train_mean = train_df["rainfall_24h_mm"].mean()
        self.assertAlmostEqual(scaler.mean_[0], expected_train_mean, places=5)
        self.assertAlmostEqual(train_scaled["rainfall_24h_mm"].mean(), 0.0, places=5)

    def test_create_gru_sequences_shapes_and_boundaries(self) -> None:
        df = engineer_weather_features(_make_sample_df(20))
        X, y, meta = create_gru_sequences(df, FEATURE_COLUMNS, sequence_length=5, target_horizon=1)

        # Each of 2 stations has 20 rows -> 20 - 5 - 1 + 1 = 15 sequences per station -> 30 total
        self.assertEqual(X.shape, (30, 5, len(FEATURE_COLUMNS)))
        self.assertEqual(y.shape, (30,))
        self.assertEqual(len(meta), 30)

    def test_end_to_end_pipeline_saves_csv_and_numpy(self) -> None:
        raw_df = _make_sample_df(35)
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            raw_csv = tmp_path / "raw_weather.csv"
            out_dir = tmp_path / "processed"
            raw_df.to_csv(raw_csv, index=False)

            summary = run_preprocessing_pipeline(
                raw_csv_paths=raw_csv,
                output_dir=out_dir,
                sequence_length=4,
            )

            self.assertEqual(summary["duplicates_removed"], 0)
            self.assertTrue((out_dir / "processed_weather.csv").exists())
            self.assertTrue((out_dir / "X_train.npy").exists())
            self.assertTrue((out_dir / "X_val.npy").exists())
            self.assertTrue((out_dir / "X_test.npy").exists())
            self.assertTrue((out_dir / "scaler.pkl").exists())
            self.assertTrue((out_dir / "preprocessing_config.json").exists())

            with (out_dir / "preprocessing_config.json").open("r", encoding="utf-8") as f:
                cfg = json.load(f)
            self.assertEqual(cfg["num_features"], len(FEATURE_COLUMNS))
            self.assertEqual(cfg["sequence_length"], 4)


if __name__ == "__main__":
    unittest.main()
