from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict


class ScheduledJobRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    job_id: str
    status: str
    attempts: int
    weather_records_fetched: int
    validated_rows: int
    predictions_generated: int
    risk_escalations: int
    alerts_dispatched: int
    error_message: Optional[str] = None
    started_at: datetime
    finished_at: Optional[datetime] = None


class DistrictRiskRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    station_id: str
    station_name: str
    basin: str
    as_of_date: str
    prob_24h: float
    prob_48h: float
    prob_72h: float
    risk_24h: str
    risk_48h: str
    risk_72h: str
    overall_risk: str
    previous_overall_risk: Optional[str] = None
    risk_escalated: bool
    updated_at: datetime


class MonitoringStatusResponse(BaseModel):
    scheduler_enabled: bool
    scheduler_running: bool
    interval_minutes: int
    max_retries: int
    is_job_executing: bool
    next_run_time: Optional[datetime] = None
    tracked_districts: int
    escalated_districts: int
    recent_runs: List[ScheduledJobRunOut]
