import asyncio
from pathlib import Path
import sys

if hasattr(asyncio, "WindowsSelectorEventLoopPolicy"):
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
import tempfile
import unittest
from unittest.mock import MagicMock, patch

import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

_BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = Path(__file__).resolve().parents[2]
for p in (str(_BACKEND_DIR), str(_REPO_ROOT)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.api.v1.routes import alerts as alerts_routes  # noqa: E402
from app.api.v1.routes import monitoring as monitoring_routes  # noqa: E402
from app.core.config import Settings  # noqa: E402
from app.db.database import Base  # noqa: E402
from app.db.models import DistrictRiskRecord  # noqa: E402
from app.schemas.alerts import AlertSubscriptionCreate  # noqa: E402
from app.services import scheduler_service  # noqa: E402
from app.services.scheduler_service import (  # noqa: E402
    _MONITOR_LOCK,
    _update_district_risk_records,
    run_monitoring_cycle,
)


def _sample_weather_df() -> pd.DataFrame:
    dates = pd.date_range("2024-07-01", periods=10, freq="D")
    return pd.DataFrame(
        [
            {
                "station_id": "MH-GOD-01",
                "station_name": "Nashik",
                "basin": "Godavari",
                "latitude": 19.9975,
                "longitude": 73.7898,
                "date": dt.strftime("%Y-%m-%d"),
                "data_type": "forecast",
                "temperature_max_c": 30.0,
                "temperature_min_c": 22.0,
                "temperature_mean_c": 26.0,
                "precipitation_mm": 15.0 + i * 5.0,
                "rain_mm": 15.0 + i * 5.0,
                "weather_code": 61,
            }
            for i, dt in enumerate(dates)
        ]
    )


class TestAutomaticMonitoring(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        db_path = Path(self.tmpdir.name) / "test_monitoring.db"
        self.engine = create_engine(
            f"sqlite:///{db_path}", connect_args={"check_same_thread": False}
        )
        Base.metadata.create_all(bind=self.engine)
        self.TestSession = sessionmaker(
            autocommit=False, autoflush=False, bind=self.engine
        )
        self.db = self.TestSession()
        self._session_patch = patch.object(
            scheduler_service, "SessionLocal", self.TestSession
        )
        self._session_patch.start()

    def tearDown(self) -> None:
        self._session_patch.stop()
        self.db.close()
        self.engine.dispose()
        self.tmpdir.cleanup()

    def test_risk_record_comparison_and_escalation(self) -> None:
        initial = [
            {
                "station_id": "MH-GOD-01",
                "station_name": "Nashik",
                "basin": "Godavari",
                "as_of_date": "2026-12-08",
                "prob_24h": 0.20,
                "prob_48h": 0.15,
                "prob_72h": 0.10,
            }
        ]
        esc1 = _update_district_risk_records(self.db, initial)
        self.assertEqual(esc1, 0)

        escalated_pred = [
            {
                "station_id": "MH-GOD-01",
                "station_name": "Nashik",
                "basin": "Godavari",
                "as_of_date": "2026-12-08",
                "prob_24h": 0.85,
                "prob_48h": 0.65,
                "prob_72h": 0.40,
            }
        ]
        esc2 = _update_district_risk_records(self.db, escalated_pred)
        self.assertEqual(esc2, 1)

        rec = self.db.query(DistrictRiskRecord).filter_by(station_id="MH-GOD-01").first()
        self.assertEqual(rec.previous_overall_risk, "Low")
        self.assertEqual(rec.overall_risk, "Severe")
        self.assertTrue(rec.risk_escalated)

    def test_monitoring_cycle_logs_job_and_status_api(self) -> None:
        alerts_routes.subscribe_to_alerts(
            AlertSubscriptionCreate(
                subscriber_name="Monitor Officer",
                whatsapp_number="+919844445555",
                station_id="MH-GOD-01",
                risk_threshold=0.5,
            ),
            db=self.db,
        )

        mock_svc = MagicMock()
        mock_svc._load_combined_weather_df.return_value = _sample_weather_df()
        mock_svc.is_loaded.return_value = True
        mock_svc.predict_all_stations.return_value = {
            "predictions": [
                {
                    "station_id": "MH-GOD-01",
                    "station_name": "Nashik",
                    "basin": "Godavari",
                    "as_of_date": "2026-12-08",
                    "prob_24h": 0.78,
                    "prob_48h": 0.50,
                    "prob_72h": 0.30,
                }
            ],
            "unavailable_stations": [],
        }
        mock_svc.predict_station.return_value = mock_svc.predict_all_stations.return_value["predictions"][0]

        cfg = Settings(
            TWILIO_SANDBOX_MODE=True,
            SCHEDULER_MAX_RETRIES=2,
            SCHEDULER_RETRY_DELAY_SECONDS=0.01,
        )

        res = asyncio.run(
            run_monitoring_cycle(
                settings=cfg, model_service=mock_svc, skip_weather_fetch=True
            )
        )
        self.assertEqual(res["status"], "success")
        self.assertEqual(res["predictions_generated"], 1)
        self.assertEqual(res["alerts_dispatched"], 1)

        status_res = monitoring_routes.get_monitoring_status(
            limit=5, db=self.db, settings=cfg
        )
        self.assertEqual(status_res.tracked_districts, 1)
        self.assertEqual(status_res.recent_runs[0].status, "success")

        risk_rows = monitoring_routes.list_persisted_risk_records(db=self.db)
        self.assertEqual(len(risk_rows), 1)
        self.assertEqual(risk_rows[0].overall_risk, "High")

    def test_concurrent_execution_prevented(self) -> None:
        _MONITOR_LOCK.acquire()
        try:
            res = asyncio.run(run_monitoring_cycle(skip_weather_fetch=True))
            self.assertEqual(res["status"], "skipped_concurrent")
        finally:
            _MONITOR_LOCK.release()

    def test_retry_and_failure_logging(self) -> None:
        cfg = Settings(
            SCHEDULER_MAX_RETRIES=2,
            SCHEDULER_RETRY_DELAY_SECONDS=0.01,
        )
        with patch(
            "app.services.scheduler_service._execute_pipeline_once",
            side_effect=RuntimeError("Simulated Open-Meteo outage"),
        ) as mocked:
            res = asyncio.run(run_monitoring_cycle(settings=cfg, skip_weather_fetch=True))
            self.assertEqual(res["status"], "failed")
            self.assertEqual(res["attempts"], 2)
            self.assertEqual(mocked.call_count, 2)


if __name__ == "__main__":
    unittest.main()
