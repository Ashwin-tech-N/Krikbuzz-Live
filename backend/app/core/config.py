from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# Look for .env in backend/ first, then project root
_BACKEND_DIR = Path(__file__).resolve().parents[2]
_ROOT_DIR = _BACKEND_DIR.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_DIR / ".env"), str(_BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = Field(
        default="postgresql+psycopg://postgres:postgres@localhost:5432/krikbuzz",
        description="SQLAlchemy database connection URL.",
    )
    JWT_SECRET_KEY: str = Field(
        ...,
        min_length=16,
        description="HMAC/signing secret for JWT access tokens. Must be set via environment.",
    )
    JWT_ALGORITHM: str = Field(default="HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=60, ge=1, le=10080)
    FRONTEND_URL: str = Field(default="http://localhost:3000")
    REDIS_URL: str | None = Field(default=None, description="Optional Redis URL for multi-instance Pub/Sub.")

    # Web Push (VAPID) configuration — private key must remain backend-only
    VAPID_PUBLIC_KEY: str | None = Field(default=None)
    VAPID_PRIVATE_KEY: str | None = Field(default=None)
    VAPID_CLAIMS_SUB: str = Field(default="mailto:admin@krikbuzz.live")


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
