from datetime import date
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Query

from app.core.config import Settings, get_settings
from app.schemas.weather import BasinType, WeatherDataQueryResponse
from app.services.weather_service import query_stored_weather

router = APIRouter(prefix="/historical", tags=["Historical Data"])


@router.get(
    "/weather",
    response_model=WeatherDataQueryResponse,
    summary="Query Historical Weather Archive",
    description="Retrieve stored historical Open-Meteo weather observations for Maharashtra stations.",
)
def get_historical_weather(
    station_id: Optional[str] = Query(default=None),
    basin: Optional[BasinType] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=5000),
    settings: Settings = Depends(get_settings),
) -> WeatherDataQueryResponse:
    total, records = query_stored_weather(
        data_type="historical",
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
    "/summary",
    summary="Historical Rainfall Summary",
    description="Return summary statistics for stored historical weather records.",
)
def get_historical_summary(
    basin: Optional[BasinType] = Query(default=None),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    total, records = query_stored_weather(
        data_type="historical",
        basin=basin,
        limit=5000,
        settings=settings,
    )
    rain_vals = [r.precipitation_mm for r in records if r.precipitation_mm is not None]
    return {
        "total_records": total,
        "records_with_rainfall": len(rain_vals),
        "max_daily_rainfall_mm": max(rain_vals) if rain_vals else None,
        "avg_daily_rainfall_mm": round(sum(rain_vals) / len(rain_vals), 2) if rain_vals else None,
        "stations_covered": len({r.station_id for r in records}),
    }
