"""Researcher: answers one task by searching, reading sources, and recording evidence."""

from __future__ import annotations

from ..config import Settings
from ..ledger import EvidenceLedger
from ..llm import LLM, AgentContext, web_fetch_tool, web_search_tool
from ..memory import LongTermMemory
from ..schemas import Plan, ResearchTask
from ..tools import record_evidence_tool, search_memory_tool

SYSTEM = """You are a meticulous research analyst on a team producing an evidence-backed decision.

Answer your assigned question using web_search and web_fetch. Record every material finding with \
record_evidence - one atomic claim per call, with a verbatim quote and the exact URL you retrieved. \
Only evidence in the ledger counts; anything you know but did not find in a source does not.

Prefer primary sources (official statistics, filings, papers, documentation) over commentary, and note \
publication dates - recent data beats old data for anything that changes. When sources disagree, record \
both sides rather than picking one; a separate verifier will adjudicate. Check long-term memory first \
if the question looks like something the team may have researched before.

Finish with a short summary of what you found, citing evidence ids like [E3], and what remains uncertain."""


class Researcher:
    def __init__(self, llm: LLM, settings: Settings, ledger: EvidenceLedger, memory: LongTermMemory):
        self.llm, self.settings, self.ledger, self.memory = llm, settings, ledger, memory

    def research(self, task: ResearchTask, plan: Plan, prior_findings: dict[str, str]) -> str:
        context_blocks = "\n\n".join(
            f"<finding task=\"{tid}\">\n{summary}\n</finding>" for tid, summary in prior_findings.items()
        )
        prompt = (
            f"<overall_objective>\n{plan.objective_restated}\nDecision to support: {plan.decision_to_make}\n"
            f"</overall_objective>\n\n"
            f"<your_task id=\"{task.id}\">\nQuestion: {task.question}\nWhy it matters: {task.rationale}\n"
            f"Suggested starting queries: {'; '.join(task.suggested_queries)}\n</your_task>"
        )
        if context_blocks:
            prompt += f"\n\n<findings_from_prerequisite_tasks>\n{context_blocks}\n</findings_from_prerequisite_tasks>"

        agent = f"researcher[{task.id}]"
        summary, _ = self.llm.run(
            agent=agent,
            role="researcher",
            system=SYSTEM,
            prompt=prompt,
            server_tools=[
                web_search_tool(self.settings.max_web_searches_per_task),
                web_fetch_tool(self.settings.max_web_searches_per_task),
            ],
            client_tools=[record_evidence_tool(self.ledger), search_memory_tool(self.memory)],
            context=AgentContext(agent=agent, task_id=task.id),
        )
        return summary
