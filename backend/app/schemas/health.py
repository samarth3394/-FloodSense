from datetime import datetime
from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Schema for the health-check API response."""

    status: str
    app_name: str
    environment: str
    database: str
    ml_model_loaded: bool
    timestamp: datetime
