import pytest
from pydantic import ValidationError

from startup_builder_agent.models.schemas import StartupInput


def test_startup_input_validates() -> None:
    payload = StartupInput(
        startup_idea="AI assistant for solo founders to validate and launch startups",
        target_market="Solo founders",
        budget_usd=20000,
        timeline_months=9,
    )

    assert payload.timeline_months == 9


def test_startup_input_rejects_short_idea() -> None:
    with pytest.raises(ValidationError):
        StartupInput(
            startup_idea="Too short",
            target_market="B2B",
            budget_usd=3000,
            timeline_months=4,
        )
