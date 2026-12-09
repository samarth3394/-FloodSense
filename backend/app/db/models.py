from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class AlertSubscription(Base):
    """WhatsApp alert subscription for a Maharashtra station or river basin."""

    __tablename__ = "alert_subscriptions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    subscriber_name: Mapped[str] = mapped_column(String(100), nullable=False)
    whatsapp_number: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    station_id: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    basin: Mapped[str | None] = mapped_column(String(30), nullable=True, index=True)
    risk_threshold: Mapped[float] = mapped_column(Float, default=0.75, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class AlertHistory(Base):
    """Audit log of dispatched, sandbox-logged, or failed WhatsApp alerts."""

    __tablename__ = "alert_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    subscription_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("alert_subscriptions.id"), nullable=False, index=True
    )
    station_id: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    horizon: Mapped[str] = mapped_column(String(10), nullable=False)
    risk_level: Mapped[str] = mapped_column(String(20), nullable=False)
    probability: Mapped[float] = mapped_column(Float, nullable=False)
    message_body: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, index=True
    )  # sent | failed | sandbox_logged
    twilio_sid: Mapped[str | None] = mapped_column(String(64), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )


class DistrictRiskRecord(Base):
    """Latest persisted district/station flood-proxy risk record and previous level."""

    __tablename__ = "district_risk_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    station_id: Mapped[str] = mapped_column(String(20), unique=True, nullable=False, index=True)
    station_name: Mapped[str] = mapped_column(String(100), nullable=False)
    basin: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    as_of_date: Mapped[str] = mapped_column(String(20), nullable=False)
    prob_24h: Mapped[float] = mapped_column(Float, nullable=False)
    prob_48h: Mapped[float] = mapped_column(Float, nullable=False)
    prob_72h: Mapped[float] = mapped_column(Float, nullable=False)
    risk_24h: Mapped[str] = mapped_column(String(20), nullable=False)
    risk_48h: Mapped[str] = mapped_column(String(20), nullable=False)
    risk_72h: Mapped[str] = mapped_column(String(20), nullable=False)
    overall_risk: Mapped[str] = mapped_column(String(20), nullable=False)
    previous_overall_risk: Mapped[str | None] = mapped_column(String(20), nullable=True)
    risk_escalated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class ScheduledJobRun(Base):
    """Execution audit log for APScheduler background monitoring jobs."""

    __tablename__ = "scheduled_job_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    job_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, index=True
    )  # running | success | failed | skipped_concurrent
    attempts: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    weather_records_fetched: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    validated_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    predictions_generated: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    risk_escalations: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    alerts_dispatched: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class User(Base):
    """Registered citizen user or disaster-management admin account."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(160), unique=True, nullable=False, index=True)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="user", nullable=False, index=True)
    preferred_station_id: Mapped[str | None] = mapped_column(String(20), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class FloodReport(Base):
    """Citizen waterlogging / flood SOS report reviewed by admin officers."""

    __tablename__ = "flood_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=True, index=True
    )
    reporter_name: Mapped[str] = mapped_column(String(120), nullable=False)
    reporter_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    station_id: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    location_text: Mapped[str] = mapped_column(String(200), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), default="moderate", nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )
