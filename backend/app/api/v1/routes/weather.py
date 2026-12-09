from datetime import date
import time
from typing import Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, Query

from app.core.auth import require_admin
from app.core.config import Settings, get_settings
from app.db.models import User
from app.schemas.weather import (
    BasinType,
    CollectionSummaryResponse,
    ForecastCollectRequest,
    HistoricalCollectRequest,
    StationOut,
    WeatherDataQueryResponse,
    WeatherDataType,
    WeatherRecord,
)
from app.services.station_registry import get_all_stations, get_stations_by_basin
from app.services.weather_service import (
    collect_forecast_weather,
    collect_historical_weather,
    fetch_live_station_forecast,
    query_stored_weather,
)

router = APIRouter(prefix="/weather", tags=["Weather"])
_LIVE_CACHE: Dict[Tuple[str, int], Tuple[float, List[WeatherRecord]]] = {}
_LIVE_CACHE_TTL_SECONDS = 1800


@router.get(
    "/stations",
    response_model=List[StationOut],
    summary="List Weather Stations",
    description="Return the registry of 36 Maharashtra weather stations, optionally filtered by river basin.",
)
def list_stations(
    basin: Optional[BasinType] = Query(
        default=None, description="Filter by basin: Godavari, Krishna, or Konkan"
    ),
) -> List[StationOut]:
    stations = get_stations_by_basin(basin) if basin else get_all_stations()
    return [
        StationOut(
            station_id=s.station_id,
            name=s.name,
            latitude=s.latitude,
            longitude=s.longitude,
            basin=s.basin,
        )
        for s in stations
    ]


@router.post(
    "/collect/forecast",
    response_model=CollectionSummaryResponse,
    summary="Collect Weather Forecast",
    description="Fetch daily weather forecast from Open-Meteo Forecast API and store deduplicated records in CSV.",
)
async def trigger_forecast_collection(
    payload: ForecastCollectRequest = ForecastCollectRequest(),
    settings: Settings = Depends(get_settings),
    _: User = Depends(require_admin),
) -> CollectionSummaryResponse:
    return await collect_forecast_weather(
        station_id=payload.station_id,
        basin=payload.basin,
        forecast_days=payload.forecast_days,
        settings=settings,
    )


@router.post(
    "/collect/historical",
    response_model=CollectionSummaryResponse,
    summary="Collect Historical Weather",
    description="Fetch daily historical weather from Open-Meteo Archive API and store deduplicated records in CSV.",
)
async def trigger_historical_collection(
    payload: HistoricalCollectRequest,
    settings: Settings = Depends(get_settings),
    _: User = Depends(require_admin),
) -> CollectionSummaryResponse:
    return await collect_historical_weather(
        start_date=payload.start_date,
        end_date=payload.end_date,
        station_id=payload.station_id,
        basin=payload.basin,
        settings=settings,
    )


@router.get(
    "/data",
    response_model=WeatherDataQueryResponse,
    summary="Query Stored Weather Data",
    description="Retrieve stored historical or forecast weather records from CSV datasets.",
)
def get_weather_data(
    data_type: Optional[WeatherDataType] = Query(
        default=None, description="Filter by 'historical' or 'forecast'"
    ),
    station_id: Optional[str] = Query(
        default=None, description="Filter by station ID (e.g. MH-GOD-01)"
    ),
    basin: Optional[BasinType] = Query(
        default=None, description="Filter by river basin"
    ),
    start_date: Optional[date] = Query(default=None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[date] = Query(default=None, description="End date (YYYY-MM-DD)"),
    limit: int = Query(default=100, ge=1, le=2000),
    settings: Settings = Depends(get_settings),
) -> WeatherDataQueryResponse:
    total, records = query_stored_weather(
        data_type=data_type,
        station_id=station_id,
        basin=basin,
        start_date=start_date,
        end_date=end_date,
        limit=limit,
        settings=settings,
    )
    return WeatherDataQueryResponse(
        total_matching=total,
        returned=len(records),
        records=records,
    )


@router.get(
    "/live/{station_id}",
    response_model=List[WeatherRecord],
    summary="Live Station Forecast",
    description="Fetch live forecast directly from Open-Meteo for a single station without waiting for batch collection.",
)
async def get_live_station_forecast(
    station_id: str,
    forecast_days: int = Query(default=5, ge=1, le=16),
    settings: Settings = Depends(get_settings),
) -> List[WeatherRecord]:
    cache_key = (station_id.strip().upper(), forecast_days)
    cached = _LIVE_CACHE.get(cache_key)
    now = time.monotonic()
    if cached and (now - cached[0]) < _LIVE_CACHE_TTL_SECONDS:
        return cached[1]

    try:
        records = await fetch_live_station_forecast(
            station_id=station_id,
            forecast_days=forecast_days,
            settings=settings,
        )
        _LIVE_CACHE[cache_key] = (now, records)
        return records
    except Exception:
        _, stored = query_stored_weather(
            data_type=WeatherDataType.forecast,
            station_id=cache_key[0],
            limit=forecast_days,
            settings=settings,
        )
        if stored:
            _LIVE_CACHE[cache_key] = (now, stored)
            return stored
        raise
