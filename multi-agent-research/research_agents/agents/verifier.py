"""Verifier: maps evidence to claims, finds conflicts, and adjudicates them with fresh research."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from ..config import Settings
from ..ledger import EvidenceLedger
from ..llm import LLM, AgentContext, AgentError, web_fetch_tool, web_search_tool
from ..schemas import ClaimAssessment, ClaimMap, ConflictVerdict, Plan, VerificationReport
from ..tools import record_evidence_tool

MAP_SYSTEM = """You are a fact-checking lead. Group the evidence ledger into the distinct claims it makes \
that matter for the decision. For each claim, list the evidence ids that support it and those that \
contradict it (including partial contradictions such as different figures, dates, or scope), then set \
its status:
- corroborated: two or more independent, credible sources agree and nothing credible contradicts
- single_source: only one source, nothing contradicts
- conflicted: credible sources disagree
- refuted: the claim is clearly contradicted by stronger evidence

Sources that merely repeat one another (e.g. news citing the same press release) are not independent. \
Only use evidence ids that exist in the ledger."""

RESOLVE_SYSTEM = """You are an independent fact-checker resolving one disputed claim.

Work out why the sources disagree - different dates, definitions, methodologies, scopes, or one is simply \
wrong - and find the most authoritative source available, ideally the primary one. Record any new \
evidence you rely on with record_evidence. Judge credibility on provenance, recency, methodology, and \
conflicts of interest, not on how many outlets repeat a figure. If the evidence genuinely cannot settle \
it, say unresolved; do not force a verdict."""


class Verifier:
    def __init__(self, llm: LLM, settings: Settings, ledger: EvidenceLedger):
        self.llm, self.settings, self.ledger = llm, settings, ledger

    def verify(self, plan: Plan) -> VerificationReport:
        claim_map = self._map_claims(plan)
        disputed = [c for c in claim_map.claims if c.status in ("conflicted", "refuted")]
        self.llm.event("verifier", f"{len(claim_map.claims)} claims, {len(disputed)} need adjudication")

        verdicts: list[ConflictVerdict] = []
        with ThreadPoolExecutor(max_workers=self.settings.max_parallel_researchers) as pool:
            for i, verdict in enumerate(pool.map(lambda ic: self._resolve(plan, *ic), enumerate(disputed))):
                verdicts.append(verdict)
                self._apply(disputed[i], verdict)
        return VerificationReport(claims=claim_map.claims, verdicts=verdicts)

    def _map_claims(self, plan: Plan) -> ClaimMap:
        prompt = (
            f"<decision>\n{plan.decision_to_make}\n</decision>\n\n"
            f"<evidence_ledger>\n{self.ledger.render()}\n</evidence_ledger>"
        )
        claim_map, _ = self.llm.run(
            agent="verifier", role="verifier", system=MAP_SYSTEM, prompt=prompt, output_model=ClaimMap
        )
        known = {e.id for e in self.ledger.all()}
        for c in claim_map.claims:  # drop hallucinated ids rather than trusting them
            c.supporting_evidence = [i for i in c.supporting_evidence if i in known]
            c.contradicting_evidence = [i for i in c.contradicting_evidence if i in known]
        return claim_map

    def _resolve(self, plan: Plan, index: int, claim: ClaimAssessment) -> ConflictVerdict:
        ids = claim.supporting_evidence + claim.contradicting_evidence
        items = [e for e in (self.ledger.get(i) for i in ids) if e is not None]
        prompt = (
            f"<decision_context>\n{plan.decision_to_make}\n</decision_context>\n\n"
            f"<claim>\n{claim.claim}\n</claim>\n\n"
            f"<supporting>{', '.join(claim.supporting_evidence) or 'none'}</supporting>\n"
            f"<contradicting>{', '.join(claim.contradicting_evidence) or 'none'}</contradicting>\n"
            f"<notes>{claim.notes}</notes>\n\n"
            f"<evidence>\n{self.ledger.render(items)}\n</evidence>"
        )
        agent = f"verifier[C{index + 1}]"
        try:
            verdict, _ = self.llm.run(
                agent=agent,
                role="verifier",
                system=RESOLVE_SYSTEM,
                prompt=prompt,
                output_model=ConflictVerdict,
                server_tools=[web_search_tool(4), web_fetch_tool(4)],
                client_tools=[record_evidence_tool(self.ledger)],
                context=AgentContext(agent=agent, task_id=f"V{index + 1}"),
            )
        except AgentError as e:
            self.llm.event(agent, f"could not adjudicate: {e}")
            return ConflictVerdict(
                claim=claim.claim, verdict="unresolved", resolved_statement=claim.claim,
                reasoning=f"Adjudication failed: {e}", evidence_ids=ids, confidence="low",
            )
        known = {e.id for e in self.ledger.all()}
        verdict.evidence_ids = [i for i in verdict.evidence_ids if i in known]
        return verdict

    def _apply(self, claim: ClaimAssessment, verdict: ConflictVerdict) -> None:
        """Mark the losing side of an adjudicated conflict as disputed in the ledger."""
        if verdict.verdict == "refuted":
            losers = claim.supporting_evidence
        elif verdict.verdict == "supported":
            losers = claim.contradicting_evidence
        else:
            return
        for eid in losers:
            if eid not in verdict.evidence_ids:
                self.ledger.dispute(eid, f"{verdict.verdict} on adjudication: {verdict.resolved_statement}")
