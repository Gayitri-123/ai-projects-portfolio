from startup_builder_agent.models.schemas import PlanSection, StartupInput, StartupPlan


def build_startup_plan(
    payload: StartupInput,
    research_summary: str,
    competitor_summary: str,
    persona_summary: str,
    pricing_summary: str,
) -> StartupPlan:
    validation_actions = [
        "Run 15 problem interviews with target users in the next 2 weeks.",
        "Create a landing page and test two value propositions.",
        "Collect at least 30 waitlist signups before coding core features.",
    ]
    market_actions = [
        "Map top 5 competitors by ICP, pricing, and onboarding speed.",
        "Estimate TAM/SAM/SOM with one bottom-up and one top-down model.",
        "Define positioning statement and category narrative.",
    ]
    mvp_actions = [
        "Define a single core workflow for V1 and remove non-critical features.",
        "Ship clickable prototype in week 2 and pilot MVP by week 6.",
        f"Plan releases in 2-week sprints across {payload.timeline_months} months.",
    ]
    gtm_actions = [
        "Start with outbound founder-led sales to 50 design partners.",
        "Publish weekly case-study content tied to customer pain points.",
        "Track activation, retention, and conversion as north-star metrics.",
    ]
    funding_actions = [
        "Bootstrap first with pre-sales and paid pilots where possible.",
        "Prepare a concise investor memo with traction milestones.",
        "Target angel checks after hitting first 10 paying customers.",
    ]

    return StartupPlan(
        idea_validation=PlanSection(
            title="Idea Validation",
            summary=f"{research_summary} Persona insight: {persona_summary}",
            actions=validation_actions,
        ),
        market_research=PlanSection(
            title="Market Research",
            summary=competitor_summary,
            actions=market_actions,
        ),
        mvp_roadmap=PlanSection(
            title="MVP Roadmap",
            summary=(
                f"Build a narrow MVP around '{payload.startup_idea}' for {payload.target_market}."
            ),
            actions=mvp_actions,
        ),
        gtm_plan=PlanSection(
            title="Go-To-Market Plan",
            summary="Initial traction should come from tightly scoped early adopters.",
            actions=gtm_actions,
        ),
        funding_strategy=PlanSection(
            title="Funding Strategy",
            summary=pricing_summary,
            actions=funding_actions,
        ),
    )
