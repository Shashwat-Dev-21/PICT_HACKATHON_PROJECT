from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    APP_NAME: str = "MEDNEXUS AI"
    APP_ENV: str = "development"
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = (
        "postgresql+psycopg://mednexus:mednexus_dev_password@localhost:5432/mednexus_db"
    )

    # Storage & Supabase configuration (service-role key must remain backend-only)
    STORAGE_BACKEND: str = "local"  # "supabase" or "local"
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_STORAGE_BUCKET: str = "mednexus-datasets"
    LOCAL_STORAGE_DIR: str = str(ROOT_DIR / "data")
    MAX_DATASET_UPLOAD_MB: int = 100

    SECRET_KEY: str = "dev-only-insecure-secret-key-change-in-production-64-bytes-min"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30

    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    ACCESS_COOKIE_NAME: str = "mednexus_access"
    REFRESH_COOKIE_NAME: str = "mednexus_refresh"
    CSRF_COOKIE_NAME: str = "mednexus_csrf"

    FRONTEND_URL: str = "http://localhost:5173"
    BACKEND_URL: str = "http://localhost:8000"

    AUTH_RATE_LIMIT_MAX_ATTEMPTS: int = 10
    AUTH_RATE_LIMIT_WINDOW_SECONDS: int = 60

    SEED_DEMO_DATA: bool = True

    model_config = SettingsConfigDict(
        env_file=[str(ROOT_DIR / ".env"), ".env"],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        origins = [self.FRONTEND_URL]
        if self.APP_ENV == "development":
            for local in ("http://localhost:5173", "http://127.0.0.1:5173"):
                if local not in origins:
                    origins.append(local)
        return origins

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_DATASET_UPLOAD_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
