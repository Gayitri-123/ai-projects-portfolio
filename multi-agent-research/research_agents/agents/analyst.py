"""Analyst: turns verified evidence into quantified, cited insights."""

from __future__ import annotations

from ..ledger import EvidenceLedger
from ..llm import LLM, code_execution_tool
from ..schemas import Analysis, Plan, VerificationReport
from ._render import render_verification

SYSTEM = """You are a senior analyst. Turn verified research into the analysis a decision-maker needs.

Every insight must cite the evidence ids it rests on. Do not cite evidence marked DISPUTED unless you are \
explicitly explaining why it was rejected. Use code execution for any arithmetic, unit conversion, \
growth rate, comparison, or sensitivity analysis rather than doing it in your head, and state how each \
figure was derived. Be explicit about the gaps that limit confidence."""


class Analyst:
    def __init__(self, llm: LLM, ledger: EvidenceLedger):
        self.llm, self.ledger = llm, ledger

    def analyze(self, plan: Plan, findings: dict[str, str], verification: VerificationReport) -> Analysis:
        summaries = "\n\n".join(f"<task id=\"{tid}\">\n{s}\n</task>" for tid, s in findings.items())
        prompt = (
            f"<decision>\n{plan.decision_to_make}\nSuccess criteria: {'; '.join(plan.success_criteria)}\n"
            f"Planned approach: {plan.analysis_approach}\n</decision>\n\n"
            f"<research_summaries>\n{summaries}\n</research_summaries>\n\n"
            f"<verification>\n{render_verification(verification)}\n</verification>\n\n"
            f"<evidence_ledger>\n{self.ledger.render()}\n</evidence_ledger>"
        )
        analysis, _ = self.llm.run(
            agent="analyst", role="analyst", system=SYSTEM, prompt=prompt,
            output_model=Analysis, server_tools=[code_execution_tool()],
        )
        return analysis
