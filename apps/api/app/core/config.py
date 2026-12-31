"""Application settings loaded from environment variables."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed environment settings for Mocklith API."""

    model_config = SettingsConfigDict(
        env_file=("../../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    mocklith_env: Literal["development", "test", "production"] = "development"
    log_level: str = "INFO"

    api_host: str = "0.0.0.0"
    api_port: int = 8100
    api_cors_origins: str = "http://localhost:3100,http://127.0.0.1:3100"

    database_url: str = "sqlite:///./mocklith_ops.db"
    code_runner_url: str = "http://localhost:8200"
    code_runner_internal_token: str = "dev-code-runner-token-change-me"

    max_upload_size_mb: int = Field(default=5, ge=1, le=25)
    rate_limit_requests_per_minute: int = Field(default=60, ge=5, le=1000)
    mocklith_inference_slots: int = Field(default=3, ge=1, le=128)
    mocklith_live_slots: int = Field(default=5, ge=1, le=64)
    cloudflare_account_id: str = Field(default="", repr=False, exclude=True)
    cloudflare_api_token: SecretStr = Field(default=SecretStr(""), repr=False, exclude=True)
    cloudflare_ai_model: str = ""
    mocklith_live_replicas: str = ""
    mocklith_grading_url: str = ""
    mocklith_local_first: bool = False
    mocklith_local_probes_only: bool = False
    mocklith_topic_ranker: bool = False
    # Retrieve supported topics per duty before forming an interview plan.
    mocklith_topic_search: bool = True
    mocklith_compact_inference: bool = False
    # Independent pilot switch. No changes to user-supplied providers.
    mocklith_batch_reports: bool = False
    # Opt in to isolated scoring of completed text answers during an interview.
    mocklith_incremental_grading: bool = False
    # Independently trial shorter structured responses on the local lesson grader.
    mocklith_compact_lesson_scores: bool = False
    # Queue plus assessment budget. Keep the per-call model timeout separate.
    mocklith_assessment_seconds: int = Field(default=140, ge=5, le=600)
    mocklith_prewarm_live: bool = False
    mocklith_interview_model: str = "qwen3.5:4b-q4_K_M"
    mocklith_live_model: str = "llama3.2:1b"
    mocklith_live_timeout: float = Field(default=10, ge=1, le=30)
    mocklith_ollama_url: str = "http://127.0.0.1:11434/v1"
    mocklith_coach_local_model: str = ""
    allowed_private_ai_hosts: str = ""
    rate_limit_requests_per_minute_per_address: int = Field(default=3000, ge=5)
    telemetry_retention_days: int = Field(default=90, ge=1, le=3650)
    telemetry_max_rows: int = Field(default=200_000, ge=1000)
    max_provider_response_mb: int = Field(default=16, ge=1, le=256)

    admin_username: str = "admin"
    admin_password: str = "change-me-admin-password"
    admin_session_secret: str = "change-me-long-random-session-secret-32chars"
    admin_token_ttl_minutes: int = Field(default=480, ge=15, le=10080)

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.api_cors_origins.split(",") if origin.strip()]

    @property
    def max_upload_bytes(self) -> int:
        """Maximum allowed uploaded file size in bytes."""
        return self.max_upload_size_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
