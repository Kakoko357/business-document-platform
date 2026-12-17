from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


PROJECT_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DATABASE_URL = f"sqlite:///{(PROJECT_ROOT / 'platform.db').as_posix()}"


class Settings(BaseSettings):
    database_url: str = DEFAULT_DATABASE_URL
    storage_root: Path = PROJECT_ROOT / "storage"
    jwt_secret: str = "change-this-development-secret"
    jwt_expire_minutes: int = 480
    max_file_size_mb: int = 50
    cors_origins: str = "http://localhost:3000"
    default_admin_email: str = "admin@example.com"
    default_admin_password: str = "change-me-now"
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.storage_root.mkdir(parents=True, exist_ok=True)
    return settings
