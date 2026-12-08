import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
import pandas as pd
import torch

from ml.inference.prediction import FloodPredictor
from ml.models.gru_model import FloodSenseGRU
from ml.preprocessing.features import FEATURE_COLUMNS, engineer_weather_features
from ml.preprocessing.label_events import assign_proxy_flood_labels
from ml.training.train_gru import (
    create_multihorizon_sequences,
    set_seed,
    train_and_evaluate_gru,
)


def _make_labeled_dataset(num_days: int = 90) -> pd.DataFrame:
    dates = pd.date_range("2024-06-01", periods=num_days, freq="D")
    rows = []
    for station_id in ("MH-GOD-01", "MH-KRI-01"):
        for i, dt in enumerate(dates):
            # Periodic monsoon-like heavy rain bursts so both class 0 and 1 appear
            rain = 130.0 if (i % 9 in (0, 1)) else 12.0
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
    raw_df = pd.DataFrame(rows)
    featured = engineer_weather_features(raw_df)
    return assign_proxy_flood_labels(featured)


class TestFloodSenseGRU(unittest.TestCase):
    def test_model_forward_and_probabilities(self) -> None:
        set_seed(42)
        model = FloodSenseGRU(input_size=len(FEATURE_COLUMNS), hidden_size=32, num_layers=2)
        x = torch.randn(4, 7, len(FEATURE_COLUMNS))
        logits = model(x)
        probs = model.predict_proba(x)

        self.assertEqual(logits.shape, (4, 3))
        self.assertEqual(probs.shape, (4, 3))
        self.assertTrue(torch.all(probs >= 0.0) and torch.all(probs <= 1.0))

    def test_multihorizon_sequence_builder(self) -> None:
        df = _make_labeled_dataset(num_days=20)
        X, y, meta = create_multihorizon_sequences(df, FEATURE_COLUMNS, sequence_length=7)

        # Each of 2 stations has 20 rows -> 20 - 7 - 3 + 1 = 11 sequences per station -> 22 total
        self.assertEqual(X.shape, (22, 7, len(FEATURE_COLUMNS)))
        self.assertEqual(y.shape, (22, 3))
        self.assertEqual(len(meta), 22)

    def test_end_to_end_training_evaluation_and_prediction(self) -> None:
        labeled_df = _make_labeled_dataset(num_days=90)
        with tempfile.TemporaryDirectory() as tmpdir:
            out_dir = Path(tmpdir)
            result = train_and_evaluate_gru(
                labeled_data=labeled_df,
                artifacts_dir=out_dir,
                sequence_length=7,
                hidden_size=32,
                num_layers=2,
                max_epochs=6,
                patience=3,
                batch_size=16,
                seed=42,
            )

            # Check saved artifacts
            self.assertTrue((out_dir / "best_gru_model.pt").exists())
            self.assertTrue((out_dir / "scaler.pkl").exists())
            self.assertTrue((out_dir / "preprocessing_config.json").exists())
            self.assertTrue((out_dir / "evaluation_metrics.json").exists())
            self.assertTrue((out_dir / "training_curves.png").exists())
            self.assertTrue((out_dir / "evaluation_metrics.png").exists())

            with (out_dir / "evaluation_metrics.json").open("r", encoding="utf-8") as f:
                metrics = json.load(f)
            for horizon in ("24h", "48h", "72h"):
                for m in ("precision", "recall", "f1_score", "brier_score"):
                    self.assertIn(m, metrics["per_horizon"][horizon])

            # Test inference with FloodPredictor
            predictor = FloodPredictor(
                checkpoint_path=out_dir / "best_gru_model.pt",
                scaler_path=out_dir / "scaler.pkl",
                config_path=out_dir / "preprocessing_config.json",
            )
            pred = predictor.predict_from_station_df(labeled_df, "MH-KRI-01")
            for key in ("prob_24h", "prob_48h", "prob_72h"):
                self.assertGreaterEqual(pred[key], 0.0)
                self.assertLessEqual(pred[key], 1.0)
            self.assertIn("proxy labels", pred["disclaimer"])


if __name__ == "__main__":
    unittest.main()
