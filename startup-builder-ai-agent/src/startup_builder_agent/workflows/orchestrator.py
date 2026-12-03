from typing import TypedDict

from langgraph.graph import END, StateGraph

from startup_builder_agent.agents.startup_planner import build_startup_plan
from startup_builder_agent.models.schemas import PlanResponse, StartupInput
from startup_builder_agent.tools.research import (
    competitor_scan,
    pricing_simulator,
    user_persona_generator,
    web_research,
)


class PlannerState(TypedDict):
    payload: StartupInput
    research_summary: str
    competitor_summary: str
    persona_summary: str
    pricing_summary: str
    response: PlanResponse


def run_startup_builder(payload: StartupInput) -> PlanResponse:
    workflow = StateGraph(PlannerState)

    def research_node(state: PlannerState) -> PlannerState:
        state["research_summary"] = web_research(state["payload"])
        return state

    def competitor_node(state: PlannerState) -> PlannerState:
        state["competitor_summary"] = competitor_scan(state["payload"])
        return state

    def persona_node(state: PlannerState) -> PlannerState:
        state["persona_summary"] = user_persona_generator(state["payload"])
        return state

    def pricing_node(state: PlannerState) -> PlannerState:
        state["pricing_summary"] = pricing_simulator(state["payload"])
        return state

    def plan_node(state: PlannerState) -> PlannerState:
        plan = build_startup_plan(
            payload=state["payload"],
            research_summary=state["research_summary"],
            competitor_summary=state["competitor_summary"],
            persona_summary=state["persona_summary"],
            pricing_summary=state["pricing_summary"],
        )
        state["response"] = PlanResponse(input=state["payload"], plan=plan)
        return state

    workflow.add_node("research", research_node)
    workflow.add_node("competitor", competitor_node)
    workflow.add_node("persona", persona_node)
    workflow.add_node("pricing", pricing_node)
    workflow.add_node("plan", plan_node)

    workflow.set_entry_point("research")
    workflow.add_edge("research", "competitor")
    workflow.add_edge("competitor", "persona")
    workflow.add_edge("persona", "pricing")
    workflow.add_edge("pricing", "plan")
    workflow.add_edge("plan", END)

    graph = workflow.compile()
    final_state = graph.invoke(
        {
            "payload": payload,
            "research_summary": "",
            "competitor_summary": "",
            "persona_summary": "",
            "pricing_summary": "",
        }
    )
    return final_state["response"]
