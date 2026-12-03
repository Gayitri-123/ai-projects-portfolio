from app.agents.planner_agent import generate_plan
from app.models.schemas import StepSchema


async def test_rule_based_login_plan() -> None:
    steps, source = await generate_plan("Open login page, enter email and password, click login")
    assert source in {"rules", "ai"}
    assert any(step.action == "fill" and step.target == "email" for step in steps)
    assert any(step.action == "fill" and step.target == "password" for step in steps)


def test_step_schema_validation() -> None:
    step = StepSchema(action="click", target="Submit")
    assert step.action == "click"
