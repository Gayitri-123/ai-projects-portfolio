from startup_builder_agent.models.schemas import StartupInput


def web_research(payload: StartupInput) -> str:
    return (
        f"High-level trend analysis for {payload.target_market}: demand is growing, "
        "buyers prefer quick onboarding and measurable ROI."
    )


def competitor_scan(payload: StartupInput) -> str:
    return (
        f"Top competitors in {payload.target_market} focus on enterprise buyers; "
        "there is room for a faster and cheaper SMB-first solution."
    )


def user_persona_generator(payload: StartupInput) -> str:
    return (
        "Primary persona: Operations lead at a 20-200 employee company; "
        "needs automation, low setup effort, and clear impact reporting."
    )


def pricing_simulator(payload: StartupInput) -> str:
    monthly_price = max(19, min(199, payload.budget_usd // 2000))
    return (
        f"Suggested entry price: ${monthly_price}/month with a 14-day trial and "
        "usage-based growth tier for expansion."
    )
