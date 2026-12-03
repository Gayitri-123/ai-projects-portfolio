from startup_builder_agent.models.schemas import StartupInput
from startup_builder_agent.workflows.orchestrator import run_startup_builder


def test_run_startup_builder_returns_all_sections() -> None:
    payload = StartupInput(
        startup_idea="AI cofounder that helps users validate, build, and launch a startup",
        target_market="Early-stage founders",
        budget_usd=12000,
        timeline_months=6,
    )

    result = run_startup_builder(payload)

    assert result.plan.idea_validation.title == "Idea Validation"
    assert result.plan.market_research.title == "Market Research"
    assert result.plan.mvp_roadmap.title == "MVP Roadmap"
    assert result.plan.gtm_plan.title == "Go-To-Market Plan"
    assert result.plan.funding_strategy.title == "Funding Strategy"
    assert len(result.plan.idea_validation.actions) >= 3
