import logging
from typing import Optional

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.core.config import Settings, get_settings
from app.db.database import SessionLocal
from app.services.alert_service import evaluate_and_dispatch_alerts
from app.services.weather_service import collect_forecast_weather

logger = logging.getLogger("floodsense.scheduler")

_scheduler: Optional[AsyncIOScheduler] = None


async def run_monitoring_cycle(settings: Optional[Settings] = None) -> dict:
    """
    Execute one background monitoring cycle:
      1. Collect live Open-Meteo forecasts for all 36 Maharashtra stations.
      2. Evaluate active alert subscriptions against GRU predictions & dispatch WhatsApp alerts.
    """
    cfg = settings or get_settings()
    logger.info("Starting FloodSense background monitoring cycle")

    try:
        weather_summary = await collect_forecast_weather(forecast_days=7, settings=cfg)
        weather_info = {
            "stations_succeeded": weather_summary.stations_succeeded,
            "records_fetched": weather_summary.records_fetched,
        }
    except Exception as exc:
        logger.exception("Weather collection failed during monitoring cycle: %s", exc)
        weather_info = {"error": str(exc)}

    db = SessionLocal()
    try:
        alert_summary = evaluate_and_dispatch_alerts(db=db, settings=cfg)
    finally:
        db.close()

    logger.info(
        "Monitoring cycle complete: weather=%s alerts=%s",
        weather_info,
        alert_summary,
    )
    return {"weather": weather_info, "alerts": alert_summary}


def start_scheduler(settings: Optional[Settings] = None) -> None:
    """Start the APScheduler background monitoring job if enabled."""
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
        id="floodsense_monitoring_cycle",
        replace_existing=True,
    )
    _scheduler.start()
    logger.info(
        "APScheduler started (interval=%d minutes)",
        cfg.SCHEDULER_INTERVAL_MINUTES,
    )


def stop_scheduler() -> None:
    """Shut down the APScheduler instance cleanly."""
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        _scheduler.shutdown(wait=False)
        logger.info("APScheduler stopped")
    _scheduler = None
