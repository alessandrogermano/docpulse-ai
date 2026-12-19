from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_ROOT_DIR = _BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(_ROOT_DIR / ".env", _BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "DocPulse AI"
    APP_ENV: Literal["development", "staging", "production"] = "development"
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"
    MAX_UPLOAD_SIZE_MB: int = 10
    DAILY_UPLOAD_LIMIT: int = 30
    DEMO_ACCESS_KEY: str = ""
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    DATABASE_URL: str = (
        "postgresql+psycopg://docpulse:docpulse_secret@localhost:5432/docpulse_db"
    )

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.1-flash-lite"
    GEMINI_FALLBACK_MODELS: str = (
        "gemini-3.5-flash-lite,gemini-3-flash-preview,gemini-4-helium"
    )
    AI_MAX_CONCURRENCY: int = Field(default=2, ge=1, le=10)

    STORAGE_BACKEND: Literal["local", "s3"] = "local"
    LOCAL_UPLOAD_DIR: str = "./uploads"
    S3_ENDPOINT_URL: str | None = None
    S3_BUCKET_NAME: str = "docpulse-documents"
    S3_ACCESS_KEY_ID: str | None = None
    S3_SECRET_ACCESS_KEY: str | None = None
    S3_REGION: str = "auto"

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_postgres_scheme(cls, value: str) -> str:
        """Converte URLs postgres:// ou postgresql:// para o driver psycopg v3."""
        if not isinstance(value, str):
            return value
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def gemini_model_candidates(self) -> list[str]:
        candidates: list[str] = []
        seen: set[str] = set()
        for raw in [self.GEMINI_MODEL, *self.GEMINI_FALLBACK_MODELS.split(",")]:
            model = raw.strip()
            if model and model not in seen:
                seen.add(model)
                candidates.append(model)
        return candidates


@lru_cache
def get_settings() -> Settings:
    return Settings()