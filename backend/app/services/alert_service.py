from datetime import datetime, timedelta, timezone
import logging
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session
from twilio.base.exceptions import TwilioRestException
from twilio.rest import Client

from app.core.config import Settings, get_settings
from app.core.exceptions import ModelInferenceError
from app.db.models import AlertHistory, AlertSubscription
from app.services.model_service import ModelService, get_model_service
from app.services.station_registry import get_all_stations, get_stations_by_basin

logger = logging.getLogger("floodsense.alerts")

_RISK_RANK = {"Low": 0, "Medium": 1, "High": 2, "Severe": 3}


def classify_4tier_risk(prob: float) -> str:
    if prob >= 0.80:
        return "Severe"
    if prob >= 0.60:
        return "High"
    if prob >= 0.35:
        return "Medium"
    return "Low"


def _has_meta_whatsapp_credentials(settings: Settings) -> bool:
    phone_id = (settings.META_WA_PHONE_NUMBER_ID or "").strip()
    token = (settings.META_WA_ACCESS_TOKEN or "").strip()
    return bool(phone_id and token and not token.startswith("your_"))


def _format_meta_number(number: str) -> str:
    return (
        number.strip()
        .replace("whatsapp:", "")
        .replace("+", "")
        .replace(" ", "")
        .replace("-", "")
    )


def _has_real_twilio_credentials(settings: Settings) -> bool:
    sid = (settings.TWILIO_ACCOUNT_SID or "").strip()
    token = (settings.TWILIO_AUTH_TOKEN or "").strip()
    if not sid or not token:
        return False
    if sid.startswith("your_") or token.startswith("your_"):
        return False
    return True


def _format_whatsapp_number(number: str) -> str:
    cleaned = number.strip()
    return cleaned if cleaned.startswith("whatsapp:") else f"whatsapp:{cleaned}"


def build_alert_message(
    station_name: str,
    station_id: str,
    basin: str,
    horizon: str,
    probability: float,
    risk_level: str,
    sandbox_mode: bool,
) -> str:
    prefix = "[FloodSense DEV/SANDBOX]" if sandbox_mode else "[FloodSense ALERT]"
    return (
        f"{prefix} Flood-Proxy Risk Update\n"
        f"Station: {station_name} ({station_id}) - {basin} Basin\n"
        f"Horizon: {horizon} | Risk: {risk_level} ({probability * 100:.1f}%)\n"
        f"Note: Based on PyTorch GRU rainfall-proxy model. Follow official SDMA/IMD advisories."
    )


def _select_peak_horizon(pred: Dict[str, Any]) -> Tuple[str, float, str]:
    candidates = [
        ("24h", float(pred["prob_24h"])),
        ("48h", float(pred["prob_48h"])),
        ("72h", float(pred["prob_72h"])),
    ]
    horizon, peak_prob = max(candidates, key=lambda item: item[1])
    return horizon, peak_prob, classify_4tier_risk(peak_prob)


def should_send_alert(
    db: Session,
    subscription: AlertSubscription,
    station_id: str,
    risk_level: str,
    probability: float,
    cooldown_hours: int,
) -> Tuple[bool, str]:
    """
    Determine whether an alert should be sent, preventing duplicate alerts
    unless risk has escalated or the cooldown window has elapsed.
    """
    if probability < subscription.risk_threshold:
        return False, "below_threshold"

    last_alert: Optional[AlertHistory] = (
        db.query(AlertHistory)
        .filter(
            AlertHistory.subscription_id == subscription.id,
            AlertHistory.station_id == station_id,
            AlertHistory.status.in_(["sent", "sandbox_logged"]),
        )
        .order_by(AlertHistory.created_at.desc())
        .first()
    )

    if last_alert is None:
        return True, "first_alert"

    if _RISK_RANK.get(risk_level, 0) > _RISK_RANK.get(last_alert.risk_level, 0):
        return True, "risk_escalated"

    last_ts = last_alert.created_at
    if last_ts.tzinfo is None:
        last_ts = last_ts.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) - last_ts >= timedelta(hours=cooldown_hours):
        return True, "cooldown_elapsed"

    return False, "duplicate_suppressed"


def dispatch_whatsapp_alert(
    db: Session,
    subscription: AlertSubscription,
    station_id: str,
    station_name: str,
    basin: str,
    horizon: str,
    probability: float,
    risk_level: str,
    settings: Settings,
    twilio_client: Optional[Client] = None,
) -> AlertHistory:
    """Send a WhatsApp message via Twilio (or log in sandbox mode) and record AlertHistory."""
    body = build_alert_message(
        station_name=station_name,
        station_id=station_id,
        basin=basin,
        horizon=horizon,
        probability=probability,
        risk_level=risk_level,
        sandbox_mode=settings.TWILIO_SANDBOX_MODE,
    )

    status_val = "sandbox_logged"
    twilio_sid: Optional[str] = None
    error_msg: Optional[str] = None

    if _has_meta_whatsapp_credentials(settings):
        try:
            url = (
                f"https://graph.facebook.com/{settings.META_WA_GRAPH_VERSION}/"
                f"{settings.META_WA_PHONE_NUMBER_ID.strip()}/messages"
            )
            tpl_name = (settings.META_WA_TEMPLATE_NAME or "hello_world").strip()
            tpl_lang = (settings.META_WA_TEMPLATE_LANG or "en_US").strip()
            template_obj: Dict[str, Any] = {
                "name": tpl_name,
                "language": {"code": tpl_lang},
            }
            if tpl_name != "hello_world":
                template_obj["components"] = [
                    {
                        "type": "body",
                        "parameters": [
                            {"type": "text", "text": f"{station_name} ({station_id})"},
                            {"type": "text", "text": risk_level},
                            {"type": "text", "text": f"{probability * 100:.1f}%"},
                            {"type": "text", "text": horizon},
                        ],
                    }
                ]
            payload = {
                "messaging_product": "whatsapp",
                "to": _format_meta_number(subscription.whatsapp_number),
                "type": "template",
                "template": template_obj,
            }
            resp = httpx.post(
                url,
                headers={
                    "Authorization": f"Bearer {settings.META_WA_ACCESS_TOKEN.strip()}",
                    "Content-Type": "application/json",
                },
                json=payload,
                timeout=15.0,
            )
            resp_json = resp.json() if resp.content else {}
            if resp.is_success:
                status_val = "sent"
                twilio_sid = (resp_json.get("messages") or [{}])[0].get("id")
                logger.info(
                    "Sent Meta WhatsApp alert id=%s to=%s station=%s",
                    twilio_sid,
                    subscription.whatsapp_number,
                    station_id,
                )
            else:
                status_val = "failed"
                error_msg = (
                    resp_json.get("error", {}).get("message")
                    or f"Meta HTTP {resp.status_code}"
                )
                logger.error(
                    "Failed Meta WhatsApp delivery to=%s station=%s: %s",
                    subscription.whatsapp_number,
                    station_id,
                    error_msg,
                )
        except Exception as exc:
            status_val = "failed"
            error_msg = str(exc)
            logger.error(
                "Failed Meta WhatsApp delivery to=%s station=%s: %s",
                subscription.whatsapp_number,
                station_id,
                error_msg,
            )
    elif twilio_client is not None or _has_real_twilio_credentials(settings):
        try:
            client = twilio_client or Client(
                settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN
            )
            create_kwargs: Dict[str, Any] = {
                "from_": _format_whatsapp_number(settings.TWILIO_WHATSAPP_FROM),
                "to": _format_whatsapp_number(subscription.whatsapp_number),
            }
            if settings.TWILIO_CONTENT_SID:
                create_kwargs["content_sid"] = settings.TWILIO_CONTENT_SID.strip()
            else:
                create_kwargs["body"] = body
            msg = client.messages.create(**create_kwargs)
            status_val = "sent"
            twilio_sid = getattr(msg, "sid", None)
            logger.info(
                "Sent WhatsApp alert sid=%s to=%s station=%s",
                twilio_sid,
                subscription.whatsapp_number,
                station_id,
            )
        except (TwilioRestException, Exception) as exc:
            status_val = "failed"
            error_msg = str(exc)
            logger.error(
                "Failed WhatsApp delivery to=%s station=%s: %s",
                subscription.whatsapp_number,
                station_id,
                error_msg,
            )
    else:
        logger.info(
            "Sandbox mode (no live Twilio credentials): logged alert for %s (%s %s %.1f%%)",
            subscription.whatsapp_number,
            station_id,
            risk_level,
            probability * 100,
        )

    history = AlertHistory(
        subscription_id=subscription.id,
        station_id=station_id,
        horizon=horizon,
        risk_level=risk_level,
        probability=probability,
        message_body=body,
        status=status_val,
        twilio_sid=twilio_sid,
        error_message=error_msg,
    )
    db.add(history)
    db.commit()
    db.refresh(history)
    return history


def evaluate_and_dispatch_alerts(
    db: Session,
    settings: Optional[Settings] = None,
    model_service: Optional[ModelService] = None,
    twilio_client: Optional[Client] = None,
) -> Dict[str, Any]:
    """Check all active subscriptions against live GRU predictions and dispatch alerts."""
    cfg = settings or get_settings()
    svc = model_service or get_model_service(cfg)

    subs: List[AlertSubscription] = (
        db.query(AlertSubscription).filter(AlertSubscription.is_active.is_(True)).all()
    )

    summary = {
        "active_subscriptions": len(subs),
        "alerts_sent": 0,
        "alerts_sandbox_logged": 0,
        "alerts_failed": 0,
        "alerts_skipped": 0,
        "errors": [],
    }

    if not subs:
        return summary

    if not svc.is_loaded():
        summary["errors"].append("PyTorch GRU model is not loaded; skipping alert evaluation.")
        return summary

    prediction_cache: Dict[str, Dict[str, Any]] = {}

    for sub in subs:
        if sub.station_id:
            target_ids = [sub.station_id]
        elif sub.basin:
            target_ids = [s.station_id for s in get_stations_by_basin(sub.basin)]  # type: ignore[arg-type]
        else:
            target_ids = [s.station_id for s in get_all_stations()]

        for st_id in target_ids:
            if st_id not in prediction_cache:
                try:
                    prediction_cache[st_id] = svc.predict_station(st_id)
                except ModelInferenceError as exc:
                    summary["errors"].append(f"{st_id}: {exc.message}")
                    continue

            pred = prediction_cache[st_id]
            horizon, peak_prob, risk_level = _select_peak_horizon(pred)
            send_ok, _ = should_send_alert(
                db=db,
                subscription=sub,
                station_id=st_id,
                risk_level=risk_level,
                probability=peak_prob,
                cooldown_hours=cfg.ALERT_COOLDOWN_HOURS,
            )

            if not send_ok:
                summary["alerts_skipped"] += 1
                continue

            record = dispatch_whatsapp_alert(
                db=db,
                subscription=sub,
                station_id=st_id,
                station_name=pred["station_name"],
                basin=pred["basin"],
                horizon=horizon,
                probability=peak_prob,
                risk_level=risk_level,
                settings=cfg,
                twilio_client=twilio_client,
            )
            if record.status == "sent":
                summary["alerts_sent"] += 1
            elif record.status == "sandbox_logged":
                summary["alerts_sandbox_logged"] += 1
            else:
                summary["alerts_failed"] += 1

    return summary
