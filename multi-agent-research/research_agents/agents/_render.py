from __future__ import annotations

from ..schemas import Insight, VerificationReport


def render_verification(report: VerificationReport) -> str:
    lines = ["Claims:"]
    for c in report.claims:
        lines.append(
            f"- [{c.status}] {c.claim} (supports: {', '.join(c.supporting_evidence) or '-'}; "
            f"contradicts: {', '.join(c.contradicting_evidence) or '-'})"
        )
    if report.verdicts:
        lines.append("Adjudicated conflicts:")
        for v in report.verdicts:
            lines.append(
                f"- [{v.verdict}, conf={v.confidence}] {v.resolved_statement} "
                f"(evidence: {', '.join(v.evidence_ids) or '-'})\n  reasoning: {v.reasoning}"
            )
    return "\n".join(lines)


def render_insights(items: list[Insight]) -> str:
    return "\n".join(f"- {i.statement} [{', '.join(i.evidence_ids)}] (conf={i.confidence})" for i in items)
