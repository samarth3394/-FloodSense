from typing import Any, Dict, List
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.auth import require_admin
from app.core.config import Settings, get_settings
from app.db.database import get_db
from app.db.models import DistrictRiskRecord, ScheduledJobRun, User
from app.schemas.monitoring import (
    DistrictRiskRecordOut,
    MonitoringStatusResponse,
    ScheduledJobRunOut,
)
from app.services.scheduler_service import (
    get_scheduler_runtime_info,
    run_monitoring_cycle,
)

router = APIRouter(prefix="/monitoring", tags=["Automatic Monitoring"])


@router.get(
    "/status",
    response_model=MonitoringStatusResponse,
    summary="Get Monitoring & Scheduler Status",
    description="Return APScheduler runtime state, next run time, recent job execution logs, and escalation counts.",
)
def get_monitoring_status(
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MonitoringStatusResponse:
    runtime = get_scheduler_runtime_info(settings)
    recent_runs = (
        db.query(ScheduledJobRun)
        .order_by(ScheduledJobRun.started_at.desc())
        .limit(limit)
        .all()
    )
    tracked_districts = db.query(DistrictRiskRecord).count()
    escalated_districts = (
        db.query(DistrictRiskRecord)
        .filter(DistrictRiskRecord.risk_escalated.is_(True))
        .count()
    )

    return MonitoringStatusResponse(
        **runtime,
        tracked_districts=tracked_districts,
        escalated_districts=escalated_districts,
        recent_runs=[ScheduledJobRunOut.model_validate(r) for r in recent_runs],
    )


@router.get(
    "/risk-records",
    response_model=List[DistrictRiskRecordOut],
    summary="Get Persisted District Risk Records",
    description="Return latest stored district risk records including previous risk level and escalation flag.",
)
def list_persisted_risk_records(
    db: Session = Depends(get_db),
) -> List[DistrictRiskRecordOut]:
    rows = (
        db.query(DistrictRiskRecord)
        .order_by(DistrictRiskRecord.basin, DistrictRiskRecord.station_id)
        .all()
    )
    return [DistrictRiskRecordOut.model_validate(r) for r in rows]


@router.post(
    "/trigger",
    summary="Trigger Monitoring Cycle",
    description="Manually trigger a full monitoring cycle (weather fetch, validation, preprocessing, GRU prediction, risk update, and WhatsApp alerts).",
)
async def trigger_monitoring_cycle(
    settings: Settings = Depends(get_settings),
    _: User = Depends(require_admin),
) -> Dict[str, Any]:
    return await run_monitoring_cycle(settings=settings)
