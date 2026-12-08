from typing import List, Literal, Optional
from pydantic import BaseModel

from app.schemas.weather import BasinType

RiskLevel = Literal["Low", "Moderate", "High"]


class UnavailableStationOut(BaseModel):
    station_id: str
    station_name: str
    reason: str


class DistrictRiskItem(BaseModel):
    station_id: str
    station_name: str
    basin: BasinType
    latitude: float
    longitude: float
    as_of_date: str
    prob_24h: float
    prob_48h: float
    prob_72h: float
    risk_24h: RiskLevel
    risk_48h: RiskLevel
    risk_72h: RiskLevel
    overall_risk: RiskLevel
    disclaimer: str


class DistrictRiskListResponse(BaseModel):
    count: int
    districts: List[DistrictRiskItem]
    unavailable_stations: List[UnavailableStationOut] = []


class HorizonPredictionItem(BaseModel):
    station_id: str
    station_name: str
    basin: BasinType
    latitude: float
    longitude: float
    horizon: Literal["24h", "48h", "72h"]
    as_of_date: str
    probability: float
    risk_level: RiskLevel
    disclaimer: str


class HorizonPredictionListResponse(BaseModel):
    horizon: Literal["24h", "48h", "72h"]
    count: int
    predictions: List[HorizonPredictionItem]
    unavailable_stations: List[UnavailableStationOut] = []
