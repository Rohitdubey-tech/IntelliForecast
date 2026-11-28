"""Application settings loaded from environment variables."""

from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    APP_NAME: str = "IntelliForecast"
    APP_ENV: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str = "intelliforecast-dev-secret-key-change-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    DATABASE_URL: str = f"sqlite:///{ROOT_DIR / 'intelliforecast.db'}"
    MLFLOW_TRACKING_URI: str = f"sqlite:///{ROOT_DIR / 'mlflow.db'}"
    MLFLOW_EXPERIMENT_NAME: str = "intelliforecast-demand"
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"

    SAMPLE_DATA_PATH: str = str(ROOT_DIR / "data" / "sample_retail_sales.csv")
    ACTIVE_DATA_PATH: str = str(ROOT_DIR / "data" / "processed" / "active_dataset.csv")
    MODELS_DIR: str = str(ROOT_DIR / "data" / "models")

    model_config = SettingsConfigDict(env_file=str(ROOT_DIR / ".env"), extra="ignore")


settings = Settings()

