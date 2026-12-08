from typing import Any, Dict, Optional
from pydantic import BaseModel, Field

from app.schemas.weather import BasinType


class ScenarioSimulationRequest(BaseModel):
    station_id: str = Field(..., description="Target station ID (e.g. MH-KRI-01)")
    rainfall_multiplier: float = Field(
        default=1.0,
        ge=0.0,
        le=10.0,
        description="Multiplier applied to the station's recent rainfall sequence (0.0 to 10.0).",
    )
    override_latest_rainfall_mm: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=1500.0,
        description="Optional hypothetical rainfall (mm) for the latest day.",
    )
    override_latest_temp_mean_c: Optional[float] = Field(
        default=None,
        ge=-10.0,
        le=60.0,
        description="Optional hypothetical mean temperature (C) for the latest day.",
    )


class ScenarioSimulationResponse(BaseModel):
    is_simulation: bool = True
    station_id: str
    station_name: str
    basin: BasinType
    scenario_params: Dict[str, Any]
    baseline_prediction: Dict[str, Any]
    simulated_prediction: Dict[str, Any]
