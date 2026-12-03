from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = Field(default="AI Website Testing Agent", alias="APP_NAME")
    app_env: str = Field(default="development", alias="APP_ENV")
    database_url: str = Field(default="sqlite:///./data/testing_agent.db", alias="DATABASE_URL")
    headless: bool = Field(default=True, alias="HEADLESS")
    browser_timeout_ms: int = Field(default=30000, alias="BROWSER_TIMEOUT_MS")
    max_test_steps: int = Field(default=25, alias="MAX_TEST_STEPS")
    max_links_to_check: int = Field(default=50, alias="MAX_LINKS_TO_CHECK")
    max_run_duration_seconds: int = Field(default=300, alias="MAX_RUN_DURATION_SECONDS")
    screenshot_on_every_step: bool = Field(default=False, alias="SCREENSHOT_ON_EVERY_STEP")
    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    openai_base_url: str = Field(default="", alias="OPENAI_BASE_URL")
    openai_model: str = Field(default="", alias="OPENAI_MODEL")
    secret_key: str = Field(default="", alias="SECRET_KEY")
    allowed_origins: str = Field(default="http://localhost:8000", alias="ALLOWED_ORIGINS")
    reports_dir: Path = Field(default=Path("reports"))
    screenshots_dir: Path = Field(default=Path("screenshots"))
    data_dir: Path = Field(default=Path("data"))
    log_file: Path = Field(default=Path("data/app.log"))

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
