import time
from typing import Dict, Optional, Tuple
from fastapi import APIRouter, Depends, Query

from app.core.config import Settings, get_settings
from app.schemas.predictions import (
    DistrictRiskItem,
    DistrictRiskListResponse,
    RiskLevel,
)
from app.schemas.weather import BasinType
from app.services.model_service import get_model_service

router = APIRouter(prefix="/risk", tags=["District-wise Flood Risk"])

_RISK_ORDER = {"Low": 0, "Moderate": 1, "High": 2}
_RISK_CACHE: Dict[str, Tuple[float, DistrictRiskListResponse]] = {}
_RISK_CACHE_TTL_SECONDS = 300


def _highest_risk(*levels: RiskLevel) -> RiskLevel:
    return max(levels, key=lambda lvl: _RISK_ORDER[lvl])


@router.get(
    "/districts",
    response_model=DistrictRiskListResponse,
    summary="Get District-wise Flood Risk",
    description="Return multi-horizon (24h, 48h, 72h) flood-proxy risk assessments across Maharashtra stations.",
)
def get_districts_risk(
    basin: Optional[BasinType] = Query(default=None, description="Filter by river basin"),
    settings: Settings = Depends(get_settings),
) -> DistrictRiskListResponse:
    cache_key = basin or "ALL"
    now = time.monotonic()
    cached = _RISK_CACHE.get(cache_key)
    if cached and (now - cached[0]) < _RISK_CACHE_TTL_SECONDS:
        return cached[1]

    service = get_model_service(settings)
    result = service.predict_all_stations(basin=basin)

    items = [
        DistrictRiskItem(
            **p,
            overall_risk=_highest_risk(p["risk_24h"], p["risk_48h"], p["risk_72h"]),
        )
        for p in result["predictions"]
    ]
    response = DistrictRiskListResponse(
        count=len(items),
        districts=items,
        unavailable_stations=result["unavailable_stations"],
    )
    _RISK_CACHE[cache_key] = (now, response)
    return response


@router.get(
    "/districts/{station_id}",
    response_model=DistrictRiskItem,
    summary="Get Single District Risk",
    description="Return multi-horizon flood-proxy risk assessment for a single Maharashtra station.",
)
def get_single_district_risk(
    station_id: str,
    settings: Settings = Depends(get_settings),
) -> DistrictRiskItem:
    service = get_model_service(settings)
    p = service.predict_station(station_id)
    return DistrictRiskItem(
        **p,
        overall_risk=_highest_risk(p["risk_24h"], p["risk_48h"], p["risk_72h"]),
    )
