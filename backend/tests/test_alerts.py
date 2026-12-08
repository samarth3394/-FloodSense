from pathlib import Path
import sys
import unittest
from unittest.mock import MagicMock

from twilio.base.exceptions import TwilioRestException

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.api.v1.routes import alerts as alerts_routes  # noqa: E402
from app.core.config import Settings  # noqa: E402
from app.db.database import Base, SessionLocal, engine  # noqa: E402
from app.db.models import AlertHistory, AlertSubscription  # noqa: E402
from app.schemas.alerts import AlertSubscriptionCreate, UnsubscribeRequest  # noqa: E402
from app.services.alert_service import (  # noqa: E402
    dispatch_whatsapp_alert,
    evaluate_and_dispatch_alerts,
    should_send_alert,
)


class TestWhatsAppAlertModule(unittest.TestCase):
    def setUp(self) -> None:
        Base.metadata.create_all(bind=engine)
        self.db = SessionLocal()
        self.db.query(AlertHistory).delete()
        self.db.query(AlertSubscription).delete()
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()

    def test_subscribe_and_unsubscribe_by_number(self) -> None:
        sub = alerts_routes.subscribe_to_alerts(
            AlertSubscriptionCreate(
                subscriber_name="District Officer",
                whatsapp_number="+919876543210",
                station_id="MH-KRI-01",
                risk_threshold=0.6,
            ),
            db=self.db,
        )
        self.assertTrue(sub.is_active)

        res = alerts_routes.unsubscribe_by_number(
            UnsubscribeRequest(whatsapp_number="+919876543210"),
            db=self.db,
        )
        self.assertEqual(res["deactivated_count"], 1)
        self.assertEqual(
            len(alerts_routes.list_subscriptions(active_only=True, db=self.db)), 0
        )

    def test_sandbox_logging_deduplication_and_escalation(self) -> None:
        sub_out = alerts_routes.subscribe_to_alerts(
            AlertSubscriptionCreate(
                subscriber_name="Tester",
                whatsapp_number="+919811112222",
                station_id="MH-GOD-01",
                risk_threshold=0.35,
            ),
            db=self.db,
        )
        sub = self.db.query(AlertSubscription).filter_by(id=sub_out.id).first()
        cfg = Settings(TWILIO_SANDBOX_MODE=True, ALERT_COOLDOWN_HOURS=6)

        # First alert at Medium (0.45) -> allowed
        ok1, reason1 = should_send_alert(self.db, sub, "MH-GOD-01", "Medium", 0.45, 6)
        self.assertTrue(ok1)
        self.assertEqual(reason1, "first_alert")

        rec1 = dispatch_whatsapp_alert(
            self.db, sub, "MH-GOD-01", "Nashik", "Godavari", "24h", 0.45, "Medium", cfg
        )
        self.assertEqual(rec1.status, "sandbox_logged")

        # Same risk level within cooldown -> suppressed
        ok2, reason2 = should_send_alert(self.db, sub, "MH-GOD-01", "Medium", 0.50, 6)
        self.assertFalse(ok2)
        self.assertEqual(reason2, "duplicate_suppressed")

        # Escalated risk level (Medium -> High) -> allowed!
        ok3, reason3 = should_send_alert(self.db, sub, "MH-GOD-01", "High", 0.72, 6)
        self.assertTrue(ok3)
        self.assertEqual(reason3, "risk_escalated")

    def test_twilio_delivery_success_and_failure_handling(self) -> None:
        sub_out = alerts_routes.subscribe_to_alerts(
            AlertSubscriptionCreate(
                subscriber_name="Twilio Test",
                whatsapp_number="+919822223333",
                station_id="MH-KON-01",
                risk_threshold=0.5,
            ),
            db=self.db,
        )
        sub = self.db.query(AlertSubscription).filter_by(id=sub_out.id).first()
        cfg = Settings(TWILIO_SANDBOX_MODE=True)

        # Mocked Twilio success
        mock_client = MagicMock()
        mock_client.messages.create.return_value = MagicMock(sid="SM_TEST_12345")
        rec_ok = dispatch_whatsapp_alert(
            self.db,
            sub,
            "MH-KON-01",
            "Mumbai Colaba",
            "Konkan",
            "24h",
            0.85,
            "Severe",
            cfg,
            twilio_client=mock_client,
        )
        self.assertEqual(rec_ok.status, "sent")
        self.assertEqual(rec_ok.twilio_sid, "SM_TEST_12345")

        # Mocked Twilio failure
        failing_client = MagicMock()
        failing_client.messages.create.side_effect = TwilioRestException(
            status=400, uri="/Messages", msg="Invalid WhatsApp recipient"
        )
        rec_fail = dispatch_whatsapp_alert(
            self.db,
            sub,
            "MH-KON-01",
            "Mumbai Colaba",
            "Konkan",
            "48h",
            0.88,
            "Severe",
            cfg,
            twilio_client=failing_client,
        )
        self.assertEqual(rec_fail.status, "failed")
        self.assertIn("Invalid WhatsApp recipient", rec_fail.error_message)

        # History endpoint returns both records
        hist = alerts_routes.get_alert_history(station_id="MH-KON-01", limit=50, db=self.db)
        self.assertEqual(len(hist), 2)

    def test_evaluate_and_dispatch_with_mock_model_service(self) -> None:
        alerts_routes.subscribe_to_alerts(
            AlertSubscriptionCreate(
                subscriber_name="Monitor Test",
                whatsapp_number="+919833334444",
                station_id="MH-KRI-01",
                risk_threshold=0.5,
            ),
            db=self.db,
        )
        mock_svc = MagicMock()
        mock_svc.is_loaded.return_value = True
        mock_svc.predict_station.return_value = {
            "station_id": "MH-KRI-01",
            "station_name": "Mahabaleshwar",
            "basin": "Krishna",
            "prob_24h": 0.82,
            "prob_48h": 0.65,
            "prob_72h": 0.40,
        }

        cfg = Settings(TWILIO_SANDBOX_MODE=True)
        summary = evaluate_and_dispatch_alerts(
            db=self.db, settings=cfg, model_service=mock_svc
        )
        self.assertEqual(summary["active_subscriptions"], 1)
        self.assertEqual(summary["alerts_sandbox_logged"], 1)


if __name__ == "__main__":
    unittest.main()
