import asyncio
from datetime import datetime, timedelta, timezone
import logging
from pathlib import Path
import sys
import threading
from typing import Any, Dict, List, Optional

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.database import SessionLocal
from app.db.models import DistrictRiskRecord, ScheduledJobRun
from app.services.alert_service import (
    classify_4tier_risk,
    evaluate_and_dispatch_alerts,
)
from app.services.model_service import ModelService, get_model_service
from app.services.weather_service import collect_forecast_weather

_REPO_ROOT = Path(__file__).resolve().parents[3]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from ml.preprocessing.cleaner import handle_missing_values, validate_and_clean_weather  # noqa: E402
from ml.preprocessing.features import engineer_weather_features  # noqa: E402

logger = logging.getLogger("floodsense.scheduler")

_scheduler: Optional[AsyncIOScheduler] = None
_MONITOR_LOCK = threading.Lock()
_JOB_ID = "floodsense_monitoring_cycle"
_RISK_RANK = {"Low": 0, "Medium": 1, "High": 2, "Severe": 3}


def _highest_4tier_risk(pred: Dict[str, Any]) -> str:
    peak_prob = max(
        float(pred["prob_24h"]),
        float(pred["prob_48h"]),
        float(pred["prob_72h"]),
    )
    return classify_4tier_risk(peak_prob)


def _update_district_risk_records(
    db: Session,
    predictions: List[Dict[str, Any]],
) -> int:
    """Persist latest district risk records and detect escalations vs previous risk."""
    escalations = 0
    now = datetime.now(timezone.utc)

    for p in predictions:
        r24 = classify_4tier_risk(float(p["prob_24h"]))
        r48 = classify_4tier_risk(float(p["prob_48h"]))
        r72 = classify_4tier_risk(float(p["prob_72h"]))
        overall = _highest_4tier_risk(p)

        existing: Optional[DistrictRiskRecord] = (
            db.query(DistrictRiskRecord)
            .filter(DistrictRiskRecord.station_id == p["station_id"])
            .first()
        )

        if existing is None:
            record = DistrictRiskRecord(
                station_id=p["station_id"],
                station_name=p["station_name"],
                basin=p["basin"],
                as_of_date=p["as_of_date"],
                prob_24h=float(p["prob_24h"]),
                prob_48h=float(p["prob_48h"]),
                prob_72h=float(p["prob_72h"]),
                risk_24h=r24,
                risk_48h=r48,
                risk_72h=r72,
                overall_risk=overall,
                previous_overall_risk=None,
                risk_escalated=False,
                updated_at=now,
            )
            db.add(record)
        else:
            prev_risk = existing.overall_risk
            escalated = _RISK_RANK.get(overall, 0) > _RISK_RANK.get(prev_risk, 0)
            if escalated:
                escalations += 1
                logger.warning(
                    "Risk escalated for %s (%s): %s -> %s",
                    p["station_name"],
                    p["station_id"],
                    prev_risk,
                    overall,
                )

            existing.station_name = p["station_name"]
            existing.basin = p["basin"]
            existing.as_of_date = p["as_of_date"]
            existing.prob_24h = float(p["prob_24h"])
            existing.prob_48h = float(p["prob_48h"])
            existing.prob_72h = float(p["prob_72h"])
            existing.risk_24h = r24
            existing.risk_48h = r48
            existing.risk_72h = r72
            existing.previous_overall_risk = prev_risk
            existing.overall_risk = overall
            existing.risk_escalated = escalated
            existing.updated_at = now

    db.commit()
    return escalations


async def _execute_pipeline_once(
    db: Session,
    cfg: Settings,
    model_svc: ModelService,
    skip_weather_fetch: bool = False,
) -> Dict[str, Any]:
    """Execute one full monitoring pass: fetch -> validate -> preprocess -> predict -> risk DB -> alerts."""
    records_fetched = 0
    if not skip_weather_fetch:
        weather_summary = await collect_forecast_weather(forecast_days=7, settings=cfg)
        records_fetched = weather_summary.records_fetched

    # Validate & run preprocessing pipeline on combined weather data
    combined_df = model_svc._load_combined_weather_df()
    cleaned_df = handle_missing_values(validate_and_clean_weather(combined_df))
    featured_df = engineer_weather_features(cleaned_df)
    validated_rows = len(featured_df)

    # Generate GRU predictions if model is loaded
    predictions_generated = 0
    risk_escalations = 0
    if model_svc.is_loaded():
        pred_result = model_svc.predict_all_stations()
        preds = pred_result["predictions"]
        predictions_generated = len(preds)
        risk_escalations = _update_district_risk_records(db, preds)

    # Trigger WhatsApp alert evaluation
    alert_summary = evaluate_and_dispatch_alerts(
        db=db, settings=cfg, model_service=model_svc
    )
    alerts_dispatched = (
        alert_summary.get("alerts_sent", 0)
        + alert_summary.get("alerts_sandbox_logged", 0)
    )

    return {
        "weather_records_fetched": records_fetched,
        "validated_rows": validated_rows,
        "predictions_generated": predictions_generated,
        "risk_escalations": risk_escalations,
        "alerts_dispatched": alerts_dispatched,
        "alert_summary": alert_summary,
    }


async def run_monitoring_cycle(
    settings: Optional[Settings] = None,
    model_service: Optional[ModelService] = None,
    skip_weather_fetch: bool = False,
) -> Dict[str, Any]:
    """
    Run the scheduled monitoring cycle with concurrency lock, retries, and DB audit logging.
    """
    cfg = settings or get_settings()

    # Prevent duplicate concurrent executions
    if not _MONITOR_LOCK.acquire(blocking=False):
        logger.warning("Monitoring cycle skipped because a previous run is still active.")
        db = SessionLocal()
        try:
            now = datetime.now(timezone.utc)
            skipped = ScheduledJobRun(
                job_id=_JOB_ID,
                status="skipped_concurrent",
                attempts=0,
                started_at=now,
                finished_at=now,
                error_message="Skipped due to concurrent execution lock.",
            )
            db.add(skipped)
            db.commit()
        finally:
            db.close()
        return {"status": "skipped_concurrent"}

    svc = model_service or get_model_service(cfg)
    db = SessionLocal()
    try:
        job_run = ScheduledJobRun(
            job_id=_JOB_ID,
            status="running",
            attempts=0,
            started_at=datetime.now(timezone.utc),
        )
        db.add(job_run)
        db.commit()
        db.refresh(job_run)

        max_attempts = max(1, cfg.SCHEDULER_MAX_RETRIES)
        last_error: Optional[str] = None

        for attempt in range(1, max_attempts + 1):
            job_run.attempts = attempt
            db.commit()
            try:
                result = await _execute_pipeline_once(
                    db=db,
                    cfg=cfg,
                    model_svc=svc,
                    skip_weather_fetch=skip_weather_fetch,
                )
                job_run.status = "success"
                job_run.weather_records_fetched = result["weather_records_fetched"]
                job_run.validated_rows = result["validated_rows"]
                job_run.predictions_generated = result["predictions_generated"]
                job_run.risk_escalations = result["risk_escalations"]
                job_run.alerts_dispatched = result["alerts_dispatched"]
                job_run.finished_at = datetime.now(timezone.utc)
                db.commit()

                logger.info(
                    "Monitoring job succeeded on attempt %d: fetched=%d preds=%d escalations=%d alerts=%d",
                    attempt,
                    job_run.weather_records_fetched,
                    job_run.predictions_generated,
                    job_run.risk_escalations,
                    job_run.alerts_dispatched,
                )
                return {"status": "success", "attempts": attempt, **result}
            except Exception as exc:
                last_error = str(exc)
                logger.warning(
                    "Monitoring job attempt %d/%d failed: %s",
                    attempt,
                    max_attempts,
                    last_error,
                )
                if attempt < max_attempts:
                    await asyncio.sleep(cfg.SCHEDULER_RETRY_DELAY_SECONDS)

        job_run.status = "failed"
        job_run.error_message = last_error
        job_run.finished_at = datetime.now(timezone.utc)
        db.commit()
        logger.error("Monitoring job failed after %d attempts: %s", max_attempts, last_error)
        return {"status": "failed", "attempts": max_attempts, "error": last_error}
    finally:
        db.close()
        _MONITOR_LOCK.release()


def get_scheduler_runtime_info(settings: Optional[Settings] = None) -> Dict[str, Any]:
    """Return live APScheduler state and next scheduled run timestamp."""
    cfg = settings or get_settings()
    running = bool(_scheduler is not None and _scheduler.running)
    next_run: Optional[datetime] = None
    if running and _scheduler is not None:
        job = _scheduler.get_job(_JOB_ID)
        if job is not None:
            next_run = job.next_run_time

    return {
        "scheduler_enabled": cfg.SCHEDULER_ENABLED,
        "scheduler_running": running,
        "interval_minutes": cfg.SCHEDULER_INTERVAL_MINUTES,
        "max_retries": cfg.SCHEDULER_MAX_RETRIES,
        "is_job_executing": _MONITOR_LOCK.locked(),
        "next_run_time": next_run,
    }


def start_scheduler(settings: Optional[Settings] = None) -> None:
    """Start APScheduler without blocking FastAPI application startup."""
    global _scheduler
    cfg = settings or get_settings()
    if not cfg.SCHEDULER_ENABLED:
        logger.info("APScheduler is disabled via SCHEDULER_ENABLED=false")
        return

    if _scheduler is not None and _scheduler.running:
        return

    _scheduler = AsyncIOScheduler()
    _scheduler.add_job(
        run_monitoring_cycle,
        trigger="interval",
        minutes=cfg.SCHEDULER_INTERVAL_MINUTES,
        id=_JOB_ID,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=60,
        replace_existing=True,
    )

    if cfg.SCHEDULER_RUN_ON_STARTUP:
        _scheduler.add_job(
            run_monitoring_cycle,
            trigger="date",
            run_date=datetime.now(timezone.utc) + timedelta(seconds=2),
            id=f"{_JOB_ID}_startup",
            max_instances=1,
            replace_existing=True,
        )

    _scheduler.start()
    logger.info(
        "APScheduler started (interval=%d min, run_on_startup=%s)",
        cfg.SCHEDULER_INTERVAL_MINUTES,
        cfg.SCHEDULER_RUN_ON_STARTUP,
    )


def stop_scheduler() -> None:
    """Shut down the APScheduler instance cleanly."""
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        _scheduler.shutdown(wait=False)
        logger.info("APScheduler stopped")
    _scheduler = None
