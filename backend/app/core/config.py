from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    APP_NAME: str = "FloodSense"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    AUTH_SECRET_KEY: str = "floodsense-secret-key-change-in-production"
    DEFAULT_ADMIN_EMAIL: str = "admin@floodsense.in"
    DEFAULT_ADMIN_PASSWORD: str = "Admin@123"

    # CORS
    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "https://localhost,capacitor://localhost,http://localhost"
    )

    # Database
    DATABASE_URL: str = "sqlite:///./floodsense.db"

    # Open-Meteo
    OPEN_METEO_BASE_URL: str = "https://api.open-meteo.com/v1/forecast"
    OPEN_METEO_ARCHIVE_URL: str = "https://archive-api.open-meteo.com/v1/archive"
    OPEN_METEO_TIMEOUT_SECONDS: float = 15.0

    # Datasets
    DATASETS_RAW_DIR: str = "../datasets/raw"

    # Meta WhatsApp Cloud API (Production Recommended)
    META_WA_PHONE_NUMBER_ID: str = ""
    META_WA_ACCESS_TOKEN: str = ""
    META_WA_TEMPLATE_NAME: str = "hello_world"
    META_WA_TEMPLATE_LANG: str = "en_US"
    META_WA_GRAPH_VERSION: str = "v21.0"

    # Twilio WhatsApp (Optional Fallback)
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_WHATSAPP_FROM: str = "whatsapp:+14155238886"
    TWILIO_WHATSAPP_TO: str = ""
    TWILIO_CONTENT_SID: str = ""
    TWILIO_SANDBOX_MODE: bool = True
    ALERT_COOLDOWN_HOURS: int = 6

    # Scheduler
    SCHEDULER_ENABLED: bool = True
    SCHEDULER_INTERVAL_MINUTES: int = 30
    SCHEDULER_RUN_ON_STARTUP: bool = False
    SCHEDULER_MAX_RETRIES: int = 3
    SCHEDULER_RETRY_DELAY_SECONDS: float = 5.0

    # ML Model & Artifacts
    GRU_MODEL_PATH: str = "../ml/models/best_gru_model.pt"
    GRU_SCALER_PATH: str = "../ml/models/scaler.pkl"
    GRU_CONFIG_PATH: str = "../ml/models/preprocessing_config.json"
    GRU_METRICS_PATH: str = "../ml/models/evaluation_metrics.json"

    # Brexal / Nexvora Error Monitoring SDK
    NEXVORA_ENABLED: bool = True
    NEXVORA_INGEST_URL: str = "http://localhost:5000/api/ingest/error"
    NEXVORA_API_KEY: str = "nv_dev_f87ae91d21254bb694e26bdc"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
