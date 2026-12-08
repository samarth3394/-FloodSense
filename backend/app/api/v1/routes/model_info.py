from typing import Any, Dict
from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.model_info import ModelInfoResponse
from app.services.model_service import get_model_service

router = APIRouter(prefix="/model", tags=["Model Information"])


@router.get(
    "/info",
    response_model=ModelInfoResponse,
    summary="Get GRU Model Information",
    description="Return architecture metadata, feature list, sequence length, and load status of the PyTorch GRU model.",
)
def get_model_info(
    settings: Settings = Depends(get_settings),
) -> ModelInfoResponse:
    info = get_model_service(settings).get_model_info()
    return ModelInfoResponse(**info)


@router.get(
    "/metrics",
    summary="Get GRU Evaluation Metrics",
    description="Return Precision, Recall, F1-score, and Brier score from the latest GRU evaluation.",
)
def get_model_metrics(
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    return get_model_service(settings).get_model_metrics()
