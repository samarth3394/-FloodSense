from datetime import datetime
import re
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.weather import BasinType

_PHONE_PATTERN = re.compile(r"^\+?[1-9]\d{7,14}$")


class AlertSubscriptionCreate(BaseModel):
    subscriber_name: str = Field(..., min_length=2, max_length=100)
    whatsapp_number: str = Field(
        ...,
        description="WhatsApp phone number in E.164 format (e.g. +919876543210).",
    )
    station_id: Optional[str] = Field(
        default=None, description="Optional station ID (e.g. MH-GOD-01)."
    )
    basin: Optional[BasinType] = Field(
        default=None, description="Optional river basin (Godavari, Krishna, Konkan)."
    )
    risk_threshold: float = Field(
        default=0.75,
        ge=0.1,
        le=1.0,
        description="Alert probability threshold between 0.1 and 1.0.",
    )

    @field_validator("whatsapp_number")
    @classmethod
    def validate_whatsapp_number(cls, v: str) -> str:
        cleaned = v.strip().replace("whatsapp:", "").replace(" ", "")
        if not _PHONE_PATTERN.match(cleaned):
            raise ValueError(
                "whatsapp_number must be a valid E.164 phone number (e.g. +919876543210)."
            )
        return cleaned if cleaned.startswith("+") else f"+{cleaned}"

    @model_validator(mode="after")
    def validate_target_scope(self) -> "AlertSubscriptionCreate":
        if not self.station_id and not self.basin:
            raise ValueError("Specify at least one of 'station_id' or 'basin'.")
        return self


class AlertSubscriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subscriber_name: str
    whatsapp_number: str
    station_id: Optional[str] = None
    basin: Optional[str] = None
    risk_threshold: float
    is_active: bool
    created_at: datetime


class UnsubscribeRequest(BaseModel):
    whatsapp_number: str = Field(..., description="Registered WhatsApp phone number.")
    station_id: Optional[str] = Field(
        default=None,
        description="Optional station ID to unsubscribe from; if omitted, unsubscribes all for this number.",
    )


class AlertHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subscription_id: int
    station_id: str
    horizon: str
    risk_level: str
    probability: float
    message_body: str
    status: str
    twilio_sid: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime
