from fastapi import APIRouter

from app.api.v1.routes import (
    alerts,
    auth,
    health,
    historical,
    model_info,
    monitoring,
    predictions,
    reports,
    risk,
    simulation,
    weather,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(reports.router)
api_router.include_router(weather.router)
api_router.include_router(risk.router)
api_router.include_router(predictions.router)
api_router.include_router(historical.router)
api_router.include_router(simulation.router)
api_router.include_router(model_info.router)
api_router.include_router(alerts.router)
api_router.include_router(monitoring.router)
api_router.include_router(health.router)
