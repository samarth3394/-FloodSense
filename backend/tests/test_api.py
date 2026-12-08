from pathlib import Path
import sys
import tempfile
import unittest

import pandas as pd
from pydantic import ValidationError

# Ensure backend/ and repo root are on sys.path
_BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = Path(__file__).resolve().parents[2]
for p in (str(_BACKEND_DIR), str(_REPO_ROOT)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.api.v1.routes import (  # noqa: E402
    alerts,
    health,
    historical,
    model_info,
    predictions,
    risk,
    simulation,
    weather,
)
from app.core.config import Settings  # noqa: E402
from app.core.exceptions import ModelInferenceError  # noqa: E402
from app.db.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.schemas.alerts import AlertSubscriptionCreate  # noqa: E402
from app.schemas.simulation import ScenarioSimulationRequest  # noqa: E402
from app.services.model_service import get_model_service, reset_model_service  # noqa: E402
from ml.preprocessing.features import engineer_weather_features  # noqa: E402
from ml.preprocessing.label_events import assign_proxy_flood_labels  # noqa: E402
from ml.training.train_gru import train_and_evaluate_gru  # noqa: E402


def _make_sample_weather_csv(csv_path: Path, num_days: int = 45) -> pd.DataFrame:
    dates = pd.date_range("2024-06-01", periods=num_days, freq="D")
    rows = []
    for station_id, name, basin, lat, lon in [
        ("MH-GOD-01", "Nashik", "Godavari", 19.9975, 73.7898),
        ("MH-KRI-01", "Mahabaleshwar", "Krishna", 17.9307, 73.6477),
    ]:
        for i, dt in enumerate(dates):
            rain = 120.0 if (i % 8 in (0, 1)) else 8.0
            rows.append(
                {
                    "station_id": station_id,
                    "station_name": name,
                    "basin": basin,
                    "latitude": lat,
                    "longitude": lon,
                    "date": dt.strftime("%Y-%m-%d"),
                    "data_type": "historical",
                    "temperature_max_c": 29.0,
                    "temperature_min_c": 21.0,
                    "temperature_mean_c": 25.0,
                    "precipitation_mm": rain,
                    "rain_mm": rain,
                    "weather_code": 63,
                    "weather_condition": "Moderate rain",
                    "has_missing_data": "false",
                    "missing_fields": "",
                    "fetched_at": "2026-12-08T06:00:00+00:00",
                }
            )
    df = pd.DataFrame(rows)
    df.to_csv(csv_path, index=False)
    return df


class TestFloodSenseAPI(unittest.TestCase):
    def setUp(self) -> None:
        Base.metadata.create_all(bind=engine)
        reset_model_service()
        self.db = SessionLocal()

    def tearDown(self) -> None:
        self.db.close()
        reset_model_service()

    def test_openapi_routes_registered(self) -> None:
        paths = {route.path for route in app.routes}
        expected_paths = {
            "/api/v1/health",
            "/api/v1/weather/stations",
            "/api/v1/weather/data",
            "/api/v1/risk/districts",
            "/api/v1/predictions/24h",
            "/api/v1/predictions/48h",
            "/api/v1/predictions/72h",
            "/api/v1/historical/weather",
            "/api/v1/simulation/run",
            "/api/v1/model/info",
            "/api/v1/model/metrics",
            "/api/v1/alerts/subscribe",
            "/api/v1/alerts/subscriptions",
        }
        for p in expected_paths:
            self.assertIn(p, paths)

    def test_health_stations_and_no_dummy_predictions(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            test_settings = Settings(
                GRU_MODEL_PATH=str(tmp / "missing_model.pt"),
                GRU_SCALER_PATH=str(tmp / "missing_scaler.pkl"),
                GRU_CONFIG_PATH=str(tmp / "missing_config.json"),
                GRU_METRICS_PATH=str(tmp / "missing_metrics.json"),
                DATASETS_RAW_DIR=str(tmp),
            )
            reset_model_service()
            get_model_service(test_settings)

            h_res = health.health_check(db=self.db, settings=test_settings)
            self.assertEqual(h_res.status, "ok")
            self.assertEqual(h_res.database, "connected")
            self.assertFalse(h_res.ml_model_loaded)

            stations = weather.list_stations(basin=None)
            self.assertEqual(len(stations), 36)

            info = model_info.get_model_info(settings=test_settings)
            self.assertFalse(info.is_loaded)

            with self.assertRaises(ModelInferenceError):
                predictions.predict_24h_station("MH-GOD-01", settings=test_settings)

    def test_predictions_risk_simulation_and_alerts_with_trained_model(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            raw_csv = tmp / "weather_historical.csv"
            raw_df = _make_sample_weather_csv(raw_csv, num_days=90)

            featured = engineer_weather_features(raw_df)
            labeled = assign_proxy_flood_labels(featured)
            model_dir = tmp / "model_artifacts"
            train_and_evaluate_gru(
                labeled_data=labeled,
                artifacts_dir=model_dir,
                sequence_length=7,
                hidden_size=16,
                num_layers=1,
                max_epochs=3,
                patience=2,
                batch_size=8,
                seed=42,
            )

            test_settings = Settings(
                GRU_MODEL_PATH=str(model_dir / "best_gru_model.pt"),
                GRU_SCALER_PATH=str(model_dir / "scaler.pkl"),
                GRU_CONFIG_PATH=str(model_dir / "preprocessing_config.json"),
                GRU_METRICS_PATH=str(model_dir / "evaluation_metrics.json"),
                DATASETS_RAW_DIR=str(tmp),
            )
            reset_model_service()
            get_model_service(test_settings)

            # Health & Model Info & Metrics
            h_res = health.health_check(db=self.db, settings=test_settings)
            self.assertTrue(h_res.ml_model_loaded)
            metrics = model_info.get_model_metrics(settings=test_settings)
            self.assertIn("per_horizon", metrics)

            # District-wise risk
            risk_res = risk.get_districts_risk(basin=None, settings=test_settings)
            self.assertEqual(risk_res.count, 2)

            # 24h, 48h, 72h predictions
            p24 = predictions.predict_24h_station("MH-KRI-01", settings=test_settings)
            p48 = predictions.predict_48h_station("MH-KRI-01", settings=test_settings)
            p72 = predictions.predict_72h_station("MH-KRI-01", settings=test_settings)
            for p, h in ((p24, "24h"), (p48, "48h"), (p72, "72h")):
                self.assertEqual(p.horizon, h)
                self.assertGreaterEqual(p.probability, 0.0)
                self.assertLessEqual(p.probability, 1.0)

            # Historical summary
            hist_sum = historical.get_historical_summary(basin=None, settings=test_settings)
            self.assertEqual(hist_sum["total_records"], 180)

            # Scenario simulation
            sim_req = ScenarioSimulationRequest(
                station_id="MH-KRI-01", rainfall_multiplier=2.5
            )
            sim_res = simulation.run_scenario_simulation(sim_req, settings=test_settings)
            self.assertTrue(sim_res.is_simulation)

            # Alert subscription validation + CRUD
            with self.assertRaises(ValidationError):
                AlertSubscriptionCreate(
                    subscriber_name="Test User",
                    whatsapp_number="invalid-phone",
                    station_id="MH-GOD-01",
                )

            sub_payload = AlertSubscriptionCreate(
                subscriber_name="Flood Officer",
                whatsapp_number="+919876543210",
                station_id="MH-GOD-01",
                risk_threshold=0.7,
            )
            created = alerts.subscribe_to_alerts(sub_payload, db=self.db)
            self.assertEqual(created.station_id, "MH-GOD-01")

            subs = alerts.list_subscriptions(active_only=True, db=self.db)
            self.assertTrue(any(s.id == created.id for s in subs))

            deleted = alerts.delete_subscription(created.id, db=self.db)
            self.assertFalse(deleted["is_active"])


if __name__ == "__main__":
    unittest.main()
