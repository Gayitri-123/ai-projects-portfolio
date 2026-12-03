import pytest

from app.agents.executor_agent import _execute_step
from app.exceptions import StepExecutionException
from app.models.schemas import StepSchema


class FakePage:
    url = "https://example.com/login"


@pytest.mark.asyncio
async def test_failed_step_handling_verify_url() -> None:
    step = StepSchema(action="verify_url", target="/dashboard")
    with pytest.raises(StepExecutionException):
        await _execute_step(FakePage(), step, {})
