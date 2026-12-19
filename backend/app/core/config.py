from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "BriefReady AI API"
    app_version: str = "2.0.0"
    app_env: str = "development"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_timeout_seconds: int = 45
    gemini_max_retries: int = 2

    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    max_request_chars: int = 25000
    min_request_chars: int = 5
    rate_limit_per_minute: int = 30

    # Authentication & Admin Access Account (salted PBKDF2-SHA256 hash; never plaintext password)
    auth_db_path: str = "data/auth.db"
    auth_session_secret: str = ""
    auth_session_ttl_hours: int = 8
    admin_demo_email: str = "admin@briefready.ai"
    admin_demo_name: str = "Admin Account"
    admin_demo_role: str = "admin"
    admin_demo_password_salt: str = "d7cf9904d2b88f8cf59bd91178965a25"
    admin_demo_password_hash: str = (
        "dd189d0cb3216e870119793f99d05c8ab36a8075fd3bb8c5335d639e63f070ea"
    )
    admin_demo_password: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> List[str]:
        origins = [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]
        return origins or ["http://localhost:5173"]

    @property
    def llm_configured(self) -> bool:
        key = self.gemini_api_key.strip()
        return bool(key) and key != "your_google_gemini_api_key_here"


@lru_cache
def get_settings() -> Settings:
    return Settings()
