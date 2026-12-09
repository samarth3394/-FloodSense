from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.auth import require_admin
from app.core.exceptions import ResourceNotFoundError
from app.db.database import get_db
from app.db.models import AlertHistory, AlertSubscription, User
from app.schemas.alerts import (
    AlertHistoryOut,
    AlertSubscriptionCreate,
    AlertSubscriptionOut,
    UnsubscribeRequest,
)
from pydantic import BaseModel, Field
from app.services.alert_service import (
    dispatch_whatsapp_alert,
    evaluate_and_dispatch_alerts,
)
from app.services.station_registry import get_station_by_id

router = APIRouter(prefix="/alerts", tags=["Alert Subscription"])


@router.post(
    "/subscribe",
    response_model=AlertSubscriptionOut,
    status_code=status.HTTP_201_CREATED,
    summary="Subscribe to WhatsApp Flood Alerts",
    description="Register a WhatsApp number for flood-risk alerts on a station or river basin.",
)
def subscribe_to_alerts(
    payload: AlertSubscriptionCreate,
    db: Session = Depends(get_db),
) -> AlertSubscriptionOut:
    normalized_station = None
    if payload.station_id:
        station = get_station_by_id(payload.station_id)
        if not station:
            raise ResourceNotFoundError(
                message=f"Weather station '{payload.station_id}' not found.",
                details={"station_id": payload.station_id},
            )
        normalized_station = station.station_id

    sub = AlertSubscription(
        subscriber_name=payload.subscriber_name.strip(),
        whatsapp_number=payload.whatsapp_number,
        station_id=normalized_station,
        basin=payload.basin,
        risk_threshold=payload.risk_threshold,
        is_active=True,
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return AlertSubscriptionOut.model_validate(sub)


@router.get(
    "/subscriptions",
    response_model=List[AlertSubscriptionOut],
    summary="List Alert Subscriptions",
    description="Retrieve all active WhatsApp alert subscriptions.",
)
def list_subscriptions(
    active_only: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> List[AlertSubscriptionOut]:
    query = db.query(AlertSubscription)
    if active_only:
        query = query.filter(AlertSubscription.is_active.is_(True))
    subs = query.order_by(AlertSubscription.created_at.desc()).all()
    return [AlertSubscriptionOut.model_validate(s) for s in subs]


@router.delete(
    "/subscriptions/{subscription_id}",
    status_code=status.HTTP_200_OK,
    summary="Unsubscribe by Subscription ID",
    description="Deactivate an existing WhatsApp alert subscription by ID.",
)
def delete_subscription(
    subscription_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    sub = db.query(AlertSubscription).filter(AlertSubscription.id == subscription_id).first()
    if not sub:
        raise ResourceNotFoundError(
            message=f"Alert subscription {subscription_id} not found.",
            details={"subscription_id": subscription_id},
        )
    sub.is_active = False
    db.commit()
    return {"success": True, "subscription_id": subscription_id, "is_active": False}


@router.post(
    "/unsubscribe",
    status_code=status.HTTP_200_OK,
    summary="Unsubscribe by WhatsApp Number",
    description="Deactivate WhatsApp alert subscriptions matching a mobile number (and optional station).",
)
def unsubscribe_by_number(
    payload: UnsubscribeRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cleaned = payload.whatsapp_number.strip().replace("whatsapp:", "").replace(" ", "")
    normalized = cleaned if cleaned.startswith("+") else f"+{cleaned}"

    query = db.query(AlertSubscription).filter(
        AlertSubscription.whatsapp_number == normalized,
        AlertSubscription.is_active.is_(True),
    )
    if payload.station_id:
        query = query.filter(AlertSubscription.station_id == payload.station_id.strip().upper())

    matches = query.all()
    if not matches:
        raise ResourceNotFoundError(
            message="No active alert subscriptions found for the given number.",
            details={"whatsapp_number": normalized},
        )

    for sub in matches:
        sub.is_active = False
    db.commit()
    return {"success": True, "deactivated_count": len(matches)}


@router.get(
    "/history",
    response_model=List[AlertHistoryOut],
    summary="Get Alert History",
    description="Retrieve dispatched, sandbox-logged, or failed WhatsApp alert history.",
)
def get_alert_history(
    station_id: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
) -> List[AlertHistoryOut]:
    query = db.query(AlertHistory)
    if station_id:
        query = query.filter(AlertHistory.station_id == station_id.strip().upper())
    rows = query.order_by(AlertHistory.created_at.desc()).limit(limit).all()
    return [AlertHistoryOut.model_validate(r) for r in rows]


@router.post(
    "/monitor/run",
    summary="Run Alert Evaluation Cycle",
    description="Manually trigger an alert check across all active subscriptions against live GRU predictions.",
)
def trigger_alert_evaluation(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return evaluate_and_dispatch_alerts(db=db, settings=settings)


class TestWhatsAppRequest(BaseModel):
    whatsapp_number: str = Field(..., min_length=8, max_length=32)
    station_id: str = Field(default="MH-GOD-01", max_length=20)


@router.post(
    "/test",
    summary="Send Test WhatsApp Alert (Admin)",
    description="Dispatch a test FloodSense WhatsApp alert to verify Twilio Sandbox connectivity.",
)
def send_test_whatsapp_alert(
    payload: TestWhatsAppRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    _: User = Depends(require_admin),
) -> Dict[str, Any]:
    cleaned = payload.whatsapp_number.strip().replace("whatsapp:", "").replace(" ", "")
    normalized = cleaned if cleaned.startswith("+") else f"+{cleaned}"
    st_id = payload.station_id.strip().upper()
    station = get_station_by_id(st_id)
    station_name = station.name if station else st_id
    basin = station.basin if station else "Godavari"

    temp_sub = AlertSubscription(
        id=0,
        subscriber_name="FloodSense Test",
        whatsapp_number=normalized,
        station_id=st_id,
        basin=basin,
        risk_threshold=0.5,
        is_active=True,
    )
    record = dispatch_whatsapp_alert(
        db=db,
        subscription=temp_sub,
        station_id=st_id,
        station_name=station_name,
        basin=basin,
        horizon="24h",
        probability=0.82,
        risk_level="High",
        settings=settings,
    )
    return {
        "status": record.status,
        "to": normalized,
        "twilio_sid": record.twilio_sid,
        "error_message": record.error_message,
        "message_body": record.message_body,
    }
