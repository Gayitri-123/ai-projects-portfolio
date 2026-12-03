from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator

ALLOWED_ACTIONS = {
    "open",
    "click",
    "fill",
    "select",
    "check",
    "uncheck",
    "press",
    "wait",
    "verify_text",
    "verify_url",
    "verify_element",
    "screenshot",
}


class StepSchema(BaseModel):
    action: str
    target: str = ""
    value: str | None = None

    @field_validator("action")
    @classmethod
    def validate_action(cls, value: str) -> str:
        action = value.strip().lower()
        if action not in ALLOWED_ACTIONS:
            raise ValueError(f"Unsupported action: {value}")
        return action


class ScanRequest(BaseModel):
    url: HttpUrl


class PlanRequest(BaseModel):
    instruction: str = Field(min_length=3, max_length=2000)
    url: HttpUrl | None = None


class RunRequest(BaseModel):
    url: HttpUrl
    instruction: str = Field(default="", max_length=2000)
    steps: list[StepSchema] | None = None
    credentials: dict[str, str] = Field(default_factory=dict)
    stop_on_failure: bool = True


class PlanResponse(BaseModel):
    steps: list[StepSchema]
    source: Literal["ai", "rules"]


class ScanResponse(BaseModel):
    run_id: str
    url: str
    page_title: str | None
    http_status: int | None
    page_load_time: float | None
    link_count: int
    button_count: int
    form_count: int
    input_count: int
    screenshot_path: str | None
    broken_links: list[dict[str, Any]]
    console_errors: list[dict[str, Any]]
    failed_requests: list[dict[str, Any]]
    performance: dict[str, Any]
    accessibility_warnings: list[dict[str, Any]]


class TestStepResultOut(BaseModel):
    step_number: int
    action: str
    target: str
    status: str
    duration_seconds: float | None
    error_message: str | None
    screenshot_path: str | None


class TestRunOut(BaseModel):
    id: str
    url: str
    instruction: str
    status: str
    started_at: datetime | None
    completed_at: datetime | None
    duration_seconds: float | None
    page_title: str | None
    http_status: int | None
    page_load_time: float | None
    total_steps: int
    passed_steps: int
    failed_steps: int
    screenshot_path: str | None
    report_path: str | None


class HealthResponse(BaseModel):
    status: str
    app_name: str


class ProgressEvent(BaseModel):
    event: str
    run_id: str
    message: str
    payload: dict[str, Any] = Field(default_factory=dict)
