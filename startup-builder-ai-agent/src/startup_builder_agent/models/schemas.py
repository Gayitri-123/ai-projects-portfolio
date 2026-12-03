from pydantic import BaseModel, Field


class StartupInput(BaseModel):
    startup_idea: str = Field(..., min_length=10, description="Problem and product idea")
    target_market: str = Field(..., min_length=3)
    budget_usd: int = Field(default=10000, ge=1000)
    timeline_months: int = Field(default=6, ge=1, le=36)


class PlanSection(BaseModel):
    title: str
    summary: str
    actions: list[str]


class StartupPlan(BaseModel):
    idea_validation: PlanSection
    market_research: PlanSection
    mvp_roadmap: PlanSection
    gtm_plan: PlanSection
    funding_strategy: PlanSection


class PlanResponse(BaseModel):
    input: StartupInput
    plan: StartupPlan
