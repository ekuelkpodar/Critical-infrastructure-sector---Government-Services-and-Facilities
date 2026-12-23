"""Environment-based configuration shared by every Python service."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(REPO_ROOT / ".env"), env_prefix="ATLAS_", extra="ignore")

    # PostgreSQL is the primary database; SQLite is the zero-configuration local fallback.
    database_url: str = f"sqlite:///{REPO_ROOT / 'data' / 'atlas.db'}"
    seeds_dir: Path = REPO_ROOT / "data" / "seeds"
    synthetic_dir: Path = REPO_ROOT / "data" / "synthetic"
    raw_dir: Path = REPO_ROOT / "data" / "raw"  # transient downloads, never committed
    sector: str = "government-services-and-facilities"
    # Shows machine-validated records that no person has editorially approved, with a visible banner.
    # Unset: on in development, off in production.
    editorial_preview: bool | None = None

    environment: str = "development"
    session_secret: str = "dev-only-change-me"
    session_ttl_hours: int = 12
    cookie_secure: bool = False
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    rate_limit_per_minute: int = 1200   # all visitors arriving through the web server share one address unless trusted_proxies is set
    trusted_proxies: str = ""   # comma-separated addresses or ranges (CIDR) whose last X-Forwarded-For entry is believed
    auth_rate_limit_per_minute: int = 10
    rate_limit_multiplier: int = 1   # raises the stricter per-action limits; for automated tests from one address
    # First account registered with this e-mail becomes administrator (bootstrap only).
    bootstrap_admin_email: str = ""

    # Optional integrations. The platform is fully usable without any of them.
    anthropic_api_key: str = ""
    assistant_model: str = "claude-opus-5-5"
    openalex_api_key: str = ""
    http_user_agent: str = "GovernmentServicesAtlas/0.1 (educational research client)"

    # Disclosure control: minimum number of reporting units behind any published aggregate cell.
    min_cell_size: int = 3

    @model_validator(mode="after")
    def production_needs_its_own_secret(self) -> Settings:
        if self.environment == "production" and (self.session_secret == "dev-only-change-me" or len(self.session_secret) < 32):
            raise ValueError("ATLAS_SESSION_SECRET must be a private random value of at least 32 characters in production")
        return self

    @property
    def preview(self) -> bool:
        return self.environment != "production" if self.editorial_preview is None else self.editorial_preview

    @property
    def content_dir(self) -> Path:
        return self.seeds_dir / self.sector


@lru_cache
def get_settings() -> Settings:
    return Settings()
