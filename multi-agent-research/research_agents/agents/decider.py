"""Decider: produces the final recommendation, and the validator that keeps it evidence-backed."""

from __future__ import annotations

from ..config import Settings
from ..ledger import EvidenceLedger
from ..llm import LLM
from ..schemas import Analysis, Decision, Insight, Plan, VerificationReport
from ._render import render_insights, render_verification

SYSTEM = """You are the decision lead. Make a clear recommendation on the decision, grounded entirely in \
the evidence ledger and analysis provided.

Every rationale point, pro, con, and risk must cite at least one evidence id, and must never cite \
evidence marked DISPUTED. Consider the realistic alternatives, including doing nothing or waiting for \
more information, and give the strongest case against your recommendation. Match overall confidence to \
the evidence: unresolved conflicts and single-source claims on decisive points should lower it. If the \
evidence cannot support a recommendation, say so and recommend what to find out first."""


def validate_decision(decision: Decision, ledger: EvidenceLedger) -> list[str]:
    """Hard check that every reason is backed by real, undisputed evidence."""
    errors: list[str] = []

    def check(section: str, items: list[Insight]) -> None:
        for item in items:
            label = f"{section}: \"{item.statement[:80]}\""
            if not item.evidence_ids:
                errors.append(f"{label} cites no evidence.")
            for eid in item.evidence_ids:
                if ledger.get(eid) is None:
                    errors.append(f"{label} cites {eid}, which does not exist.")
                elif eid in ledger.disputed:
                    errors.append(f"{label} cites {eid}, which was disputed: {ledger.disputed[eid]}")

    if not decision.rationale:
        errors.append("The recommendation has no rationale.")
    check("rationale", decision.rationale)
    check("risks", decision.risks)
    for opt in decision.options_considered:
        check(f"option '{opt.name}' pros", opt.pros)
        check(f"option '{opt.name}' cons", opt.cons)
    return errors


class Decider:
    def __init__(self, llm: LLM, settings: Settings, ledger: EvidenceLedger):
        self.llm, self.settings, self.ledger = llm, settings, ledger

    def decide(
        self, plan: Plan, analysis: Analysis, verification: VerificationReport, feedback: list[str]
    ) -> tuple[Decision, list[str]]:
        """Returns the decision and any validation errors that survived the repair attempts."""
        prompt = (
            f"<decision>\n{plan.decision_to_make}\nSuccess criteria: {'; '.join(plan.success_criteria)}\n</decision>\n\n"
            f"<analysis>\n{analysis.summary}\n\nInsights:\n{render_insights(analysis.insights)}\n\n"
            f"Quantitative results:\n" + "\n".join(f"- {q}" for q in analysis.quantitative_results)
            + "\n\nGaps:\n" + "\n".join(f"- {g}" for g in analysis.gaps) + "\n</analysis>\n\n"
            f"<verification>\n{render_verification(verification)}\n</verification>\n\n"
            f"<evidence_ledger>\n{self.ledger.render()}\n</evidence_ledger>"
        )
        if feedback:
            prompt += "\n\n<reviewer_feedback>\n" + "\n".join(f"- {f}" for f in feedback) + "\n</reviewer_feedback>"

        errors: list[str] = []
        for attempt in range(self.settings.max_decision_repairs + 1):
            decision, _ = self.llm.run(
                agent="decider", role="decider", system=SYSTEM, prompt=prompt, output_model=Decision
            )
            errors = validate_decision(decision, self.ledger)
            if not errors:
                return decision, []
            self.llm.event("decider", f"citation check failed ({len(errors)} issues), attempt {attempt + 1}")
            prompt += (
                "\n\n<citation_check_failed>\nYour previous decision failed the evidence check:\n"
                + "\n".join(f"- {e}" for e in errors)
                + "\nRevise it so every point cites valid, undisputed evidence, or drop points that "
                "cannot be supported.\n</citation_check_failed>"
            )
        return decision, errors
