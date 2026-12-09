from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, get_optional_user, require_admin
from app.db.database import get_db
from app.db.models import FloodReport, User

router = APIRouter(prefix="/reports", tags=["Citizen Flood Reports"])


class CreateReportRequest(BaseModel):
    reporter_name: str = Field(..., min_length=2, max_length=120)
    reporter_phone: Optional[str] = Field(default=None, max_length=32)
    station_id: Optional[str] = Field(default=None, max_length=20)
    location_text: str = Field(..., min_length=2, max_length=200)
    severity: Literal["low", "moderate", "severe"] = "moderate"
    description: str = Field(..., min_length=4, max_length=1000)


class UpdateReportStatusRequest(BaseModel):
    status: Literal["pending", "acknowledged", "resolved"]


def _serialize_report(r: FloodReport) -> dict:
    return {
        "id": r.id,
        "user_id": r.user_id,
        "reporter_name": r.reporter_name,
        "reporter_phone": r.reporter_phone,
        "station_id": r.station_id,
        "location_text": r.location_text,
        "severity": r.severity,
        "description": r.description,
        "status": r.status,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def submit_flood_report(
    payload: CreateReportRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
) -> dict:
    """Allow citizens to submit a waterlogging or flood SOS report."""
    report = FloodReport(
        user_id=current_user.id if current_user else None,
        reporter_name=payload.reporter_name.strip(),
        reporter_phone=payload.reporter_phone.strip() if payload.reporter_phone else None,
        station_id=payload.station_id,
        location_text=payload.location_text.strip(),
        severity=payload.severity,
        description=payload.description.strip(),
        status="pending",
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return {"report": _serialize_report(report)}


@router.get("/my")
def list_my_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """List flood reports submitted by the currently logged-in citizen."""
    rows = (
        db.query(FloodReport)
        .filter(FloodReport.user_id == current_user.id)
        .order_by(FloodReport.created_at.desc())
        .limit(50)
        .all()
    )
    return {"count": len(rows), "reports": [_serialize_report(r) for r in rows]}


@router.get("")
def list_all_reports(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    """Admin-only: List all citizen flood reports across Maharashtra."""
    rows = (
        db.query(FloodReport)
        .order_by(FloodReport.created_at.desc())
        .limit(100)
        .all()
    )
    return {"count": len(rows), "reports": [_serialize_report(r) for r in rows]}


@router.patch("/{report_id}")
def update_report_status(
    report_id: int,
    payload: UpdateReportStatusRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    """Admin-only: Acknowledge or resolve a citizen flood report."""
    report = db.query(FloodReport).filter(FloodReport.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Flood report not found.",
        )
    report.status = payload.status
    db.commit()
    db.refresh(report)
    return {"report": _serialize_report(report)}
