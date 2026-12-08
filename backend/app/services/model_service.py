import json
import logging
from pathlib import Path
import sys
from typing import Any, Dict, List, Optional

import pandas as pd

from app.core.config import Settings, get_settings
from app.core.exceptions import ModelInferenceError, ResourceNotFoundError
from app.schemas.weather import BasinType
from app.services.station_registry import (
    WeatherStation,
    get_all_stations,
    get_station_by_id,
    get_stations_by_basin,
)

# Ensure repository root is on sys.path for `ml.*` imports
_REPO_ROOT = Path(__file__).resolve().parents[3]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from ml.inference.prediction import FloodPredictor  # noqa: E402

logger = logging.getLogger("floodsense.model_service")


def _resolve_backend_path(raw_path: str) -> Path:
    p = Path(raw_path)
    if p.is_absolute():
        return p
    backend_root = Path(__file__).resolve().parents[2]
    return (backend_root / p).resolve()


class ModelService:
    """Manages loading and inference for the trained PyTorch FloodSenseGRU model."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.checkpoint_path = _resolve_backend_path(settings.GRU_MODEL_PATH)
        self.scaler_path = _resolve_backend_path(settings.GRU_SCALER_PATH)
        self.config_path = _resolve_backend_path(settings.GRU_CONFIG_PATH)
        self.metrics_path = _resolve_backend_path(settings.GRU_METRICS_PATH)
        self.raw_dir = _resolve_backend_path(settings.DATASETS_RAW_DIR)

        self._predictor: Optional[FloodPredictor] = None
        self._load_error: Optional[str] = None
        self._try_load()

    def _try_load(self) -> None:
        if not self.checkpoint_path.exists() or not self.scaler_path.exists():
            self._load_error = (
                f"Trained GRU artifacts not found (expected checkpoint at "
                f"'{self.checkpoint_path}' and scaler at '{self.scaler_path}')."
            )
            logger.warning(self._load_error)
            return

        try:
            self._predictor = FloodPredictor(
                checkpoint_path=self.checkpoint_path,
                scaler_path=self.scaler_path,
                config_path=self.config_path if self.config_path.exists() else None,
            )
            self._load_error = None
            logger.info("Loaded FloodSenseGRU checkpoint from %s", self.checkpoint_path)
        except Exception as exc:
            self._predictor = None
            self._load_error = f"Failed to load FloodSenseGRU model: {exc}"
            logger.exception(self._load_error)

    def is_loaded(self) -> bool:
        return self._predictor is not None

    def _require_predictor(self) -> FloodPredictor:
        if self._predictor is None:
            self._try_load()
        if self._predictor is None:
            raise ModelInferenceError(
                message=self._load_error or "PyTorch GRU model is not loaded.",
                details={
                    "checkpoint_path": str(self.checkpoint_path),
                    "scaler_path": str(self.scaler_path),
                },
            )
        return self._predictor

    def _load_combined_weather_df(self) -> pd.DataFrame:
        frames: List[pd.DataFrame] = []
        for fname in ("weather_historical.csv", "weather_forecast.csv"):
            fpath = self.raw_dir / fname
            if fpath.exists():
                frames.append(pd.read_csv(fpath))

        if not frames:
            raise ModelInferenceError(
                message="No collected weather CSV datasets found for inference.",
                details={"raw_dir": str(self.raw_dir)},
            )

        df = pd.concat(frames, ignore_index=True)
        df["date"] = pd.to_datetime(df["date"], errors="coerce")
        df = df.dropna(subset=["station_id", "date"])
        # Prefer latest fetched record per (station_id, date)
        if "fetched_at" in df.columns:
            df = df.sort_values(["station_id", "date", "fetched_at"])
        else:
            df = df.sort_values(["station_id", "date"])
        return df.drop_duplicates(subset=["station_id", "date"], keep="last").reset_index(drop=True)

    def predict_station(self, station_id: str) -> Dict[str, Any]:
        predictor = self._require_predictor()
        station = get_station_by_id(station_id)
        if not station:
            raise ResourceNotFoundError(
                message=f"Weather station '{station_id}' not found.",
                details={"station_id": station_id},
            )

        df = self._load_combined_weather_df()
        try:
            pred = predictor.predict_from_station_df(df, station.station_id)
        except ValueError as exc:
            raise ModelInferenceError(
                message=str(exc),
                details={"station_id": station.station_id},
            )

        return {
            "station_id": station.station_id,
            "station_name": station.name,
            "basin": station.basin,
            "latitude": station.latitude,
            "longitude": station.longitude,
            **pred,
        }

    def predict_all_stations(
        self, basin: Optional[BasinType] = None
    ) -> Dict[str, Any]:
        predictor = self._require_predictor()
        stations: List[WeatherStation] = (
            get_stations_by_basin(basin) if basin else get_all_stations()
        )
        df = self._load_combined_weather_df()

        predictions: List[Dict[str, Any]] = []
        unavailable: List[Dict[str, str]] = []

        for st in stations:
            try:
                pred = predictor.predict_from_station_df(df, st.station_id)
                predictions.append(
                    {
                        "station_id": st.station_id,
                        "station_name": st.name,
                        "basin": st.basin,
                        "latitude": st.latitude,
                        "longitude": st.longitude,
                        **pred,
                    }
                )
            except ValueError as exc:
                unavailable.append(
                    {
                        "station_id": st.station_id,
                        "station_name": st.name,
                        "reason": str(exc),
                    }
                )

        if not predictions:
            raise ModelInferenceError(
                message="No stations have sufficient chronological weather data (>= 7 days) for GRU inference.",
                details={"unavailable_count": len(unavailable)},
            )

        return {
            "predictions": predictions,
            "unavailable_stations": unavailable,
        }

    def simulate_scenario(
        self,
        station_id: str,
        rainfall_multiplier: float = 1.0,
        override_latest_rainfall_mm: Optional[float] = None,
        override_latest_temp_mean_c: Optional[float] = None,
    ) -> Dict[str, Any]:
        predictor = self._require_predictor()
        station = get_station_by_id(station_id)
        if not station:
            raise ResourceNotFoundError(
                message=f"Weather station '{station_id}' not found.",
                details={"station_id": station_id},
            )

        df = self._load_combined_weather_df()
        try:
            baseline = predictor.predict_from_station_df(df, station.station_id)
        except ValueError as exc:
            raise ModelInferenceError(
                message=str(exc),
                details={"station_id": station.station_id},
            )

        sim_df = df[df["station_id"] == station.station_id].sort_values("date").copy()
        if rainfall_multiplier != 1.0:
            sim_df["precipitation_mm"] = sim_df["precipitation_mm"].fillna(0.0) * rainfall_multiplier
            sim_df["rain_mm"] = sim_df["rain_mm"].fillna(0.0) * rainfall_multiplier

        if override_latest_rainfall_mm is not None:
            last_idx = sim_df.index[-1]
            sim_df.loc[last_idx, "precipitation_mm"] = override_latest_rainfall_mm
            sim_df.loc[last_idx, "rain_mm"] = override_latest_rainfall_mm

        if override_latest_temp_mean_c is not None:
            last_idx = sim_df.index[-1]
            sim_df.loc[last_idx, "temperature_mean_c"] = override_latest_temp_mean_c

        simulated = predictor.predict_from_station_df(sim_df, station.station_id)
        return {
            "is_simulation": True,
            "station_id": station.station_id,
            "station_name": station.name,
            "basin": station.basin,
            "scenario_params": {
                "rainfall_multiplier": rainfall_multiplier,
                "override_latest_rainfall_mm": override_latest_rainfall_mm,
                "override_latest_temp_mean_c": override_latest_temp_mean_c,
            },
            "baseline_prediction": baseline,
            "simulated_prediction": simulated,
        }

    def get_model_info(self) -> Dict[str, Any]:
        cfg: Dict[str, Any] = {}
        if self.config_path.exists():
            with self.config_path.open("r", encoding="utf-8") as f:
                cfg = json.load(f)

        return {
            "model_name": "FloodSenseGRU",
            "framework": "PyTorch",
            "is_loaded": self.is_loaded(),
            "load_error": self._load_error,
            "checkpoint_path": str(self.checkpoint_path),
            "sequence_length": self._predictor.sequence_length if self._predictor else cfg.get("sequence_length", 7),
            "horizons": self._predictor.horizons if self._predictor else ["24h", "48h", "72h"],
            "feature_columns": self._predictor.feature_columns if self._predictor else cfg.get("feature_columns", []),
            "architecture": self._predictor.model.get_config() if self._predictor else None,
            "limitation_notice": (
                "Model is trained on heuristic heavy-rainfall proxy labels, "
                "not verified flood-event observations."
            ),
        }

    def get_model_metrics(self) -> Dict[str, Any]:
        if not self.metrics_path.exists():
            raise ResourceNotFoundError(
                message="Evaluation metrics file not found. Train the GRU model first.",
                details={"metrics_path": str(self.metrics_path)},
            )
        with self.metrics_path.open("r", encoding="utf-8") as f:
            return json.load(f)


_MODEL_SERVICE_INSTANCE: Optional[ModelService] = None


def get_model_service(settings: Optional[Settings] = None) -> ModelService:
    global _MODEL_SERVICE_INSTANCE
    if _MODEL_SERVICE_INSTANCE is None:
        _MODEL_SERVICE_INSTANCE = ModelService(settings or get_settings())
    return _MODEL_SERVICE_INSTANCE


def reset_model_service() -> None:
    """Reset singleton (useful in tests)."""
    global _MODEL_SERVICE_INSTANCE
    _MODEL_SERVICE_INSTANCE = None
