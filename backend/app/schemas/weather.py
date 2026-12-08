from datetime import date, datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, model_validator

BasinType = Literal["Godavari", "Krishna", "Konkan"]
WeatherDataType = Literal["historical", "forecast"]


class StationOut(BaseModel):
    station_id: str
    name: str
    latitude: float
    longitude: float
    basin: BasinType


class WeatherRecord(BaseModel):
    station_id: str
    station_name: str
    basin: BasinType
    latitude: float
    longitude: float
    date: date
    data_type: WeatherDataType
    temperature_max_c: Optional[float] = None
    temperature_min_c: Optional[float] = None
    temperature_mean_c: Optional[float] = None
    precipitation_mm: Optional[float] = None
    rain_mm: Optional[float] = None
    weather_code: Optional[int] = None
    weather_condition: Optional[str] = None
    has_missing_data: bool = False
    missing_fields: List[str] = Field(default_factory=list)
    fetched_at: datetime


class ForecastCollectRequest(BaseModel):
    station_id: Optional[str] = Field(
        default=None,
        description="Optional station ID (e.g. MH-GOD-01). If omitted, collects for all 36 stations.",
    )
    basin: Optional[BasinType] = Field(
        default=None,
        description="Optional basin filter when collecting multiple stations.",
    )
    forecast_days: int = Field(
        default=7,
        ge=1,
        le=16,
        description="Number of forecast days to fetch from Open-Meteo (1-16).",
    )


class HistoricalCollectRequest(BaseModel):
    station_id: Optional[str] = Field(
        default=None,
        description="Optional station ID (e.g. MH-KRI-01). If omitted, collects for all 36 stations.",
    )
    basin: Optional[BasinType] = Field(
        default=None,
        description="Optional basin filter when collecting multiple stations.",
    )
    start_date: date = Field(..., description="Start date (YYYY-MM-DD) for historical data.")
    end_date: date = Field(..., description="End date (YYYY-MM-DD) for historical data.")

    @model_validator(mode="after")
    def validate_date_range(self) -> "HistoricalCollectRequest":
        if self.start_date > self.end_date:
            raise ValueError("start_date must be on or before end_date.")
        return self


class StationFailure(BaseModel):
    station_id: str
    station_name: str
    reason: str


class CollectionSummaryResponse(BaseModel):
    data_type: WeatherDataType
    stations_requested: int
    stations_succeeded: int
    stations_failed: int
    records_fetched: int
    records_saved_total: int
    csv_path: str
    failures: List[StationFailure] = Field(default_factory=list)
    sample_records: List[WeatherRecord] = Field(default_factory=list)


class WeatherDataQueryResponse(BaseModel):
    total_matching: int
    returned: int
    records: List[WeatherRecord]
