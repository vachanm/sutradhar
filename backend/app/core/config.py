import re
from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DASHBOARD_URL = re.compile(r"https?://(?:app\.)?supabase\.com/dashboard/project/([a-z0-9]+)")


def normalise_supabase_url(value: str) -> str:
    """Accept a pasted dashboard link and turn it into the project API URL."""
    value = value.strip().strip('"').rstrip("/")
    m = _DASHBOARD_URL.match(value)
    return f"https://{m.group(1)}.supabase.co" if m else value


class Settings(BaseSettings):
    """All configuration comes from environment variables / backend/.env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    version: str = "0.1.0"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""

    # Demo / simulation switches (listed in README "Simulations")
    demo_otp: bool = True

    @field_validator("supabase_url")
    @classmethod
    def _normalise_url(cls, v: str) -> str:
        return normalise_supabase_url(v)

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_role_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
