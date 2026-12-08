from pathlib import Path
import tempfile
import unittest

import pandas as pd

from ml.preprocessing.features import engineer_weather_features
from ml.preprocessing.label_events import assign_proxy_flood_labels
from ml.training.baselines import (
    prepare_tabular_horizon_df,
    run_baseline_benchmark,
)


def _make_baseline_dataset(num_days: int = 90) -> pd.DataFrame:
    dates = pd.date_range("2024-06-01", periods=num_days, freq="D")
    rows = []
    for station_id in ("MH-GOD-01", "MH-KRI-01"):
        for i, dt in enumerate(dates):
            rain = 125.0 if (i % 7 in (0, 1)) else 10.0
            rows.append(
                {
                    "station_id": station_id,
                    "station_name": "Nashik" if station_id == "MH-GOD-01" else "Mahabaleshwar",
                    "basin": "Godavari" if station_id == "MH-GOD-01" else "Krishna",
                    "latitude": 19.99 if station_id == "MH-GOD-01" else 17.93,
                    "longitude": 73.78 if station_id == "MH-GOD-01" else 73.64,
                    "date": dt,
                    "temperature_max_c": 29.0 - (rain / 50.0),
                    "temperature_min_c": 21.0,
                    "temperature_mean_c": 25.0 - (rain / 100.0),
                    "precipitation_mm": rain,
                    "rain_mm": rain,
                }
            )
    featured = engineer_weather_features(pd.DataFrame(rows))
    return assign_proxy_flood_labels(featured)


class TestBaselineModels(unittest.TestCase):
    def test_prepare_tabular_horizon_no_cross_station_shift(self) -> None:
        df = _make_baseline_dataset(15)
        same_day = prepare_tabular_horizon_df(df, horizon="same_day")
        h24 = prepare_tabular_horizon_df(df, horizon="24h")
        self.assertEqual(len(same_day), len(df))
        # Each of 2 stations loses 1 trailing row when shifting -1
        self.assertEqual(len(h24), len(df) - 2)

    def test_run_all_8_baselines_and_generate_artifacts(self) -> None:
        df = _make_baseline_dataset(90)
        with tempfile.TemporaryDirectory() as tmpdir:
            out_dir = Path(tmpdir)
            summary = run_baseline_benchmark(
                labeled_data=df,
                output_dir=out_dir,
                horizons=["same_day", "24h", "48h", "72h"],
                seed=42,
            )

            # 8 models * 4 horizons = 32 evaluation rows
            self.assertEqual(len(summary["results"]), 32)
            self.assertTrue((out_dir / "baseline_results.csv").exists())
            self.assertTrue((out_dir / "baseline_results.json").exists())
            self.assertTrue((out_dir / "baseline_evaluation_report.md").exists())

            for h in ("same_day", "24h", "48h", "72h"):
                self.assertTrue((out_dir / f"baseline_comparison_{h}.png").exists())

            report_text = (out_dir / "baseline_evaluation_report.md").read_text(encoding="utf-8")
            self.assertIn("Same-Day Classification", report_text)
            self.assertIn("Future-Horizon Forecasting", report_text)
            self.assertIn("Stacking Classifier", report_text)
            self.assertIn("provisional heavy-rainfall proxy labels", report_text)


if __name__ == "__main__":
    unittest.main()
