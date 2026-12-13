import re
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DASHBOARD_URL = re.compile(r"https?://(?:app\.)?supabase\.com/dashboard/project/([a-z0-9]+)")
REPO_ROOT = Path(__file__).resolve().parents[3]


def normalise_supabase_url(value: str) -> str:
    """Accept a pasted dashboard link and turn it into the project API URL."""
    value = value.strip().strip('"').rstrip("/")
    m = _DASHBOARD_URL.match(value)
    return f"https://{m.group(1)}.supabase.co" if m else value


class Settings(BaseSettings):
    """All configuration comes from environment variables / backend/.env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    version: str = "0.2.0"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    database_url: str = ""

    app_jwt_secret: str = ""
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    token_days: int = 30

    # Voice + agent (CLAUDE.md §6.6, §6.7)
    sarvam_api_key: str = ""
    sarvam_chat_model: str = "sarvam-105b-conversations"
    sarvam_fallback_model: str = "glm5.3-flash"
    stt_model: str = "saaras:v4"
    tts_model: str = "bulbul:v4-flash"
    # Proactive agent jobs (APScheduler). Off in tests.
    jobs_enabled: bool = True
    llm_provider: str = "sarvam"  # sarvam | anthropic
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-opus-5-5"
    cache_dir: Path = REPO_ROOT / "backend" / ".cache"

    # Demo / simulation switches (listed in README "Simulations")
    demo_otp: bool = True
    demo_mode: bool = True  # enables /dev/* endpoints (demo reset)
    seed_path: Path = REPO_ROOT / "supabase" / "seed.sql"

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
