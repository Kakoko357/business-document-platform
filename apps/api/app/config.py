
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str = "sqlite:///./platform.db"
    storage_root: Path = Path("./storage")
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

