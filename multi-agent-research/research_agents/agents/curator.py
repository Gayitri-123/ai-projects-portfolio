"""Curator: decides what this run should teach future runs, and writes it to long-term memory."""

from __future__ import annotations

from ..ledger import EvidenceLedger
from ..llm import LLM
from ..memory import LongTermMemory
from ..schemas import CuratedMemory, Decision, VerificationReport
from ._render import render_verification

SYSTEM = """You maintain the long-term memory of a research team. From this run's record, extract a few \
durable, reusable lessons that would make future research faster or more reliable: which sources proved \
authoritative or unreliable for which topics, conflicts that recur and how they resolve, methodology \
pitfalls, and preferences the human reviewer expressed. Skip anything specific to this one run that \
would not generalize. Return an empty list if nothing qualifies."""


class Curator:
    def __init__(self, llm: LLM, memory: LongTermMemory, ledger: EvidenceLedger):
        self.llm, self.memory, self.ledger = llm, memory, ledger

    def commit(
        self,
        run_id: str,
        objective: str,
        verification: VerificationReport,
        decision: Decision | None,
        decision_status: str,
        audit: list[str],
    ) -> dict[str, int]:
        counts = {"fact": 0, "decision": 0, "lesson": 0}

        def sources(ids: list[str]) -> list[str]:
            return [e.source_url for e in (self.ledger.get(i) for i in ids) if e is not None]

        # Facts: only claims that survived verification.
        for c in verification.claims:
            if c.status == "corroborated":
                self.memory.remember("fact", c.claim, run_id, status="corroborated",
                                     sources=sources(c.supporting_evidence))
                counts["fact"] += 1
        for v in verification.verdicts:
            if v.verdict in ("supported", "partially_supported"):
                self.memory.remember("fact", v.resolved_statement, run_id, status=f"adjudicated:{v.verdict}",
                                     confidence=v.confidence, sources=sources(v.evidence_ids))
                counts["fact"] += 1

        if decision is not None:
            self.memory.remember(
                "decision", f"{decision.decision_question} -> {decision.recommendation}", run_id,
                status=decision_status, confidence=decision.overall_confidence, objective=objective,
            )
            counts["decision"] += 1

        prompt = (
            f"<objective>\n{objective}\n</objective>\n\n"
            f"<verification>\n{render_verification(verification)}\n</verification>\n\n"
            f"<decision status=\"{decision_status}\">\n"
            f"{decision.model_dump_json(indent=1) if decision else 'none'}\n</decision>\n\n"
            f"<audit_log>\n" + "\n".join(audit) + "\n</audit_log>"
        )
        curated, _ = self.llm.run(
            agent="curator", role="curator", system=SYSTEM, prompt=prompt, output_model=CuratedMemory
        )
        for lesson in curated.lessons:
            self.memory.remember("lesson", f"{lesson.topic}: {lesson.lesson}", run_id)
            counts["lesson"] += 1
        return counts
