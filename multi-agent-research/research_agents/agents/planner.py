"""Planner: decomposes an objective into a dependency-ordered set of research tasks."""

from __future__ import annotations

from ..llm import LLM, AgentError
from ..schemas import Plan

SYSTEM = """You are the planning lead of a research team that produces evidence-backed decisions.

Decompose the objective into research tasks that, once answered, are sufficient to make the decision. \
Each task is handled by an independent researcher with web search, so each question must be \
self-contained and answerable from public sources. Prefer 3-7 tasks. Use depends_on only when a task \
genuinely needs another task's findings; independent tasks run in parallel.

Cover the evidence a careful skeptic would demand: base rates and hard numbers, the strongest case \
against the likely answer, and recent developments that could change it. Use the long-term memory \
briefing to avoid re-researching settled facts, but re-check anything time-sensitive."""


def validate_plan(plan: Plan) -> list[str]:
    errors: list[str] = []
    ids = [t.id for t in plan.tasks]
    if not ids:
        errors.append("The plan has no tasks.")
    if len(ids) != len(set(ids)):
        errors.append("Task ids must be unique.")
    for t in plan.tasks:
        missing = [d for d in t.depends_on if d not in ids]
        if missing:
            errors.append(f"{t.id} depends on unknown task(s) {missing}.")
        if t.id in t.depends_on:
            errors.append(f"{t.id} depends on itself.")
    if not errors:
        try:
            execution_waves(plan)
        except ValueError as e:
            errors.append(str(e))
    return errors


def execution_waves(plan: Plan) -> list[list[str]]:
    """Topologically group tasks into waves that can run in parallel."""
    remaining = {t.id: set(t.depends_on) for t in plan.tasks}
    done: set[str] = set()
    waves: list[list[str]] = []
    while remaining:
        ready = sorted(tid for tid, deps in remaining.items() if deps <= done)
        if not ready:
            raise ValueError(f"Dependency cycle among tasks {sorted(remaining)}.")
        waves.append(ready)
        done.update(ready)
        for tid in ready:
            del remaining[tid]
    return waves


class Planner:
    def __init__(self, llm: LLM):
        self.llm = llm

    def plan(self, objective: str, memory_briefing: str, feedback: list[str]) -> Plan:
        prompt = f"<objective>\n{objective}\n</objective>\n\n<long_term_memory>\n{memory_briefing}\n</long_term_memory>"
        if feedback:
            notes = "\n".join(f"- {f}" for f in feedback)
            prompt += f"\n\n<reviewer_feedback>\nA human reviewer asked for these changes:\n{notes}\n</reviewer_feedback>"
        for _ in range(2):
            plan, _ = self.llm.run(agent="planner", role="planner", system=SYSTEM, prompt=prompt, output_model=Plan)
            errors = validate_plan(plan)
            if not errors:
                return plan
            prompt += "\n\nYour previous plan was invalid:\n" + "\n".join(f"- {e}" for e in errors) + "\nFix it."
        raise AgentError(f"Planner could not produce a valid plan: {errors}")
