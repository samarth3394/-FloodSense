from typing import Literal, Optional
from fastapi import APIRouter, Depends, Query

from app.core.config import Settings, get_settings
from app.schemas.predictions import (
    HorizonPredictionItem,
    HorizonPredictionListResponse,
)
from app.schemas.weather import BasinType
from app.services.model_service import get_model_service

router = APIRouter(prefix="/predictions", tags=["Multi-Horizon Predictions"])


def _extract_horizon(
    pred: dict, horizon: Literal["24h", "48h", "72h"]
) -> HorizonPredictionItem:
    return HorizonPredictionItem(
        station_id=pred["station_id"],
        station_name=pred["station_name"],
        basin=pred["basin"],
        latitude=pred["latitude"],
        longitude=pred["longitude"],
        horizon=horizon,
        as_of_date=pred["as_of_date"],
        probability=pred[f"prob_{horizon}"],
        risk_level=pred[f"risk_{horizon}"],
        disclaimer=pred["disclaimer"],
    )


@router.get(
    "/24h",
    response_model=HorizonPredictionListResponse,
    summary="24-Hour Flood Risk Predictions",
    description="Return 24-hour horizon PyTorch GRU predictions across Maharashtra stations.",
)
def predict_24h_all(
    basin: Optional[BasinType] = Query(default=None),
    settings: Settings = Depends(get_settings),
) -> HorizonPredictionListResponse:
    res = get_model_service(settings).predict_all_stations(basin=basin)
    items = [_extract_horizon(p, "24h") for p in res["predictions"]]
    return HorizonPredictionListResponse(
        horizon="24h",
        count=len(items),
        predictions=items,
        unavailable_stations=res["unavailable_stations"],
    )


@router.get(
    "/24h/{station_id}",
    response_model=HorizonPredictionItem,
    summary="24-Hour Prediction for Station",
)
def predict_24h_station(
    station_id: str,
    settings: Settings = Depends(get_settings),
) -> HorizonPredictionItem:
    pred = get_model_service(settings).predict_station(station_id)
    return _extract_horizon(pred, "24h")


@router.get(
    "/48h",
    response_model=HorizonPredictionListResponse,
    summary="48-Hour Flood Risk Predictions",
    description="Return 48-hour horizon PyTorch GRU predictions across Maharashtra stations.",
)
def predict_48h_all(
    basin: Optional[BasinType] = Query(default=None),
    settings: Settings = Depends(get_settings),
) -> HorizonPredictionListResponse:
    res = get_model_service(settings).predict_all_stations(basin=basin)
    items = [_extract_horizon(p, "48h") for p in res["predictions"]]
    return HorizonPredictionListResponse(
        horizon="48h",
        count=len(items),
        predictions=items,
        unavailable_stations=res["unavailable_stations"],
    )


@router.get(
    "/48h/{station_id}",
    response_model=HorizonPredictionItem,
    summary="48-Hour Prediction for Station",
)
def predict_48h_station(
    station_id: str,
    settings: Settings = Depends(get_settings),
) -> HorizonPredictionItem:
    pred = get_model_service(settings).predict_station(station_id)
    return _extract_horizon(pred, "48h")


@router.get(
    "/72h",
    response_model=HorizonPredictionListResponse,
    summary="72-Hour Flood Risk Predictions",
    description="Return 72-hour horizon PyTorch GRU predictions across Maharashtra stations.",
)
def predict_72h_all(
    basin: Optional[BasinType] = Query(default=None),
    settings: Settings = Depends(get_settings),
) -> HorizonPredictionListResponse:
    res = get_model_service(settings).predict_all_stations(basin=basin)
    items = [_extract_horizon(p, "72h") for p in res["predictions"]]
    return HorizonPredictionListResponse(
        horizon="72h",
        count=len(items),
        predictions=items,
        unavailable_stations=res["unavailable_stations"],
    )


@router.get(
    "/72h/{station_id}",
    response_model=HorizonPredictionItem,
    summary="72-Hour Prediction for Station",
)
def predict_72h_station(
    station_id: str,
    settings: Settings = Depends(get_settings),
) -> HorizonPredictionItem:
    pred = get_model_service(settings).predict_station(station_id)
    return _extract_horizon(pred, "72h")
