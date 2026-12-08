from typing import Any, Dict, List, Optional
from pydantic import BaseModel


class ModelInfoResponse(BaseModel):
    model_name: str
    framework: str
    is_loaded: bool
    load_error: Optional[str] = None
    checkpoint_path: str
    sequence_length: int
    horizons: List[str]
    feature_columns: List[str]
    architecture: Optional[Dict[str, Any]] = None
    limitation_notice: str
