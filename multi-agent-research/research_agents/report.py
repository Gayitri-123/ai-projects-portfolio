"""Human-readable renderings for checkpoints and the final report."""

from __future__ import annotations

from .agents._render import render_verification
from .ledger import EvidenceLedger
from .schemas import Analysis, Decision, Insight, Plan, VerificationReport


def plan_summary(plan: Plan) -> str:
    lines = [
        f"Objective: {plan.objective_restated}",
        f"Decision:  {plan.decision_to_make}",
        "Success criteria:", *(f"  - {c}" for c in plan.success_criteria),
        "Research tasks:",
    ]
    for t in plan.tasks:
        deps = f" (after {', '.join(t.depends_on)})" if t.depends_on else ""
        lines.append(f"  {t.id}{deps}: {t.question}")
    lines.append(f"Analysis approach: {plan.analysis_approach}")
    return "\n".join(lines)


def evidence_summary(ledger: EvidenceLedger, report: VerificationReport) -> str:
    items = ledger.all()
    by_type: dict[str, int] = {}
    for e in items:
        by_type[e.source_type] = by_type.get(e.source_type, 0) + 1
    mix = ", ".join(f"{k}={v}" for k, v in sorted(by_type.items()))
    return (
        f"{len(items)} evidence items ({mix}); {len(ledger.disputed)} disputed after adjudication.\n\n"
        + render_verification(report)
    )


def _cite(item: Insight) -> str:
    refs = " ".join(f"[{i}](#{i.lower()})" for i in item.evidence_ids)
    return f"{item.statement} {refs} *(confidence: {item.confidence})*"


def decision_summary(decision: Decision, citation_errors: list[str]) -> str:
    lines = [
        f"Question: {decision.decision_question}",
        f"RECOMMENDATION: {decision.recommendation}",
        f"Confidence: {decision.overall_confidence}",
        "Rationale:", *(f"  - {i.statement} [{', '.join(i.evidence_ids)}]" for i in decision.rationale),
        "Risks:", *(f"  - {i.statement} [{', '.join(i.evidence_ids)}]" for i in decision.risks),
        "Options considered: " + ", ".join(o.name for o in decision.options_considered),
    ]
    if citation_errors:
        lines += ["", "WARNING - unresolved citation problems:", *(f"  ! {e}" for e in citation_errors)]
    return "\n".join(lines)


def final_report(
    objective: str,
    run_id: str,
    plan: Plan,
    ledger: EvidenceLedger,
    verification: VerificationReport,
    analysis: Analysis,
    decision: Decision,
    status: str,
    citation_errors: list[str],
    audit: list[str],
) -> str:
    out = [f"# Decision report: {plan.decision_to_make}", "",
           f"*Run `{run_id}` - status: **{status}***", "", f"**Objective:** {objective}", ""]
    out += ["## Recommendation", "", f"**{decision.recommendation}**", "",
            f"Overall confidence: **{decision.overall_confidence}**", ""]
    if citation_errors:
        out += ["> **Warning:** some points failed the evidence check:", *(f"> - {e}" for e in citation_errors), ""]
    out += ["### Why", *(f"- {_cite(i)}" for i in decision.rationale), ""]
    out += ["### Risks", *(f"- {_cite(i)}" for i in decision.risks), ""]
    out += ["## Options considered", ""]
    for o in decision.options_considered:
        out += [f"### {o.name}", o.description, "", "**Pros**", *(f"- {_cite(i)}" for i in o.pros),
                "", "**Cons**", *(f"- {_cite(i)}" for i in o.cons), ""]
    out += ["## Assumptions", *(f"- {a}" for a in decision.assumptions), "",
            "## Open questions", *(f"- {q}" for q in decision.open_questions), ""]
    out += ["## Analysis", "", analysis.summary, "", "### Quantitative results",
            *(f"- {q}" for q in analysis.quantitative_results), "", "### Gaps", *(f"- {g}" for g in analysis.gaps), ""]
    out += ["## Verification", ""]
    for c in verification.claims:
        out.append(f"- **{c.status}** - {c.claim} (supports: {', '.join(c.supporting_evidence) or '-'}; "
                   f"contradicts: {', '.join(c.contradicting_evidence) or '-'})")
    if verification.verdicts:
        out += ["", "### Adjudicated conflicts"]
        for v in verification.verdicts:
            out += [f"- **{v.verdict}** ({v.confidence}): {v.resolved_statement} [{', '.join(v.evidence_ids)}]",
                    f"  - {v.reasoning}"]
    out += ["", "## Research plan", "", *(f"- **{t.id}**: {t.question}" for t in plan.tasks), ""]
    out += ["## Evidence", ""]
    for e in ledger.all():
        flag = f" - **disputed:** {ledger.disputed[e.id]}" if e.id in ledger.disputed else ""
        date = f", {e.published}" if e.published else ""
        out += [f"<a id=\"{e.id.lower()}\"></a>**{e.id}** ({e.source_type}{date}, {e.confidence}){flag}  ",
                f"{e.claim}  ", f"> {e.quote}", "", f"Source: [{e.source_title}]({e.source_url})", ""]
    out += ["## Human checkpoints", *(f"- {a}" for a in audit), ""]
    return "\n".join(out)
