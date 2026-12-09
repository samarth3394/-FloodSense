from fastapi import APIRouter, Depends

from app.core.auth import require_admin
from app.core.config import Settings, get_settings
from app.db.models import User
from app.schemas.simulation import (
    ScenarioSimulationRequest,
    ScenarioSimulationResponse,
)
from app.services.model_service import get_model_service

router = APIRouter(prefix="/simulation", tags=["Scenario Simulation"])


@router.post(
    "/run",
    response_model=ScenarioSimulationResponse,
    summary="Run What-If Scenario Simulation",
    description="Simulate hypothetical rainfall or temperature changes on a station's latest 7-day sequence using the PyTorch GRU model.",
)
def run_scenario_simulation(
    payload: ScenarioSimulationRequest,
    settings: Settings = Depends(get_settings),
    _: User = Depends(require_admin),
) -> ScenarioSimulationResponse:
    result = get_model_service(settings).simulate_scenario(
        station_id=payload.station_id,
        rainfall_multiplier=payload.rainfall_multiplier,
        override_latest_rainfall_mm=payload.override_latest_rainfall_mm,
        override_latest_temp_mean_c=payload.override_latest_temp_mean_c,
    )
    return ScenarioSimulationResponse(**result)
