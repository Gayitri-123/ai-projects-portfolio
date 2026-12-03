from __future__ import annotations

import pytest

from research_agents.agents import execution_waves, validate_decision, validate_plan
from research_agents.ledger import EvidenceLedger
from research_agents.memory import LongTermMemory
from research_agents.schemas import Decision, Insight, Plan, ResearchTask


def task(tid: str, *deps: str) -> ResearchTask:
    return ResearchTask(id=tid, question="q", rationale="r", depends_on=list(deps), suggested_queries=[])


def plan(*tasks: ResearchTask) -> Plan:
    return Plan(objective_restated="o", decision_to_make="d", success_criteria=[], tasks=list(tasks),
                analysis_approach="a")


def test_execution_waves_group_independent_tasks():
    p = plan(task("T1"), task("T2"), task("T3", "T1", "T2"), task("T4", "T3"))
    assert execution_waves(p) == [["T1", "T2"], ["T3"], ["T4"]]


@pytest.mark.parametrize("tasks, fragment", [
    ([task("T1", "T2"), task("T2", "T1")], "cycle"),
    ([task("T1", "T9")], "unknown"),
    ([task("T1"), task("T1")], "unique"),
    ([], "no tasks"),
])
def test_validate_plan_rejects_bad_graphs(tasks, fragment):
    assert any(fragment in e for e in validate_plan(plan(*tasks)))


def _ev(ledger: EvidenceLedger, claim: str, url: str):
    return ledger.add(task_id="T1", recorded_by="t", claim=claim, quote="q", source_url=url,
                      source_title="t", source_type="news", published=None, confidence="medium")


def test_ledger_deduplicates_on_normalised_url_and_claim():
    ledger = EvidenceLedger()
    a, created_a = _ev(ledger, "X is 5", "https://www.site.com/page/")
    b, created_b = _ev(ledger, "x  is 5", "http://site.com/page#frag")
    assert created_a and not created_b and a.id == b.id == "E1"


def test_validate_decision_requires_real_undisputed_citations():
    ledger = EvidenceLedger()
    _ev(ledger, "a", "https://a.com")
    _ev(ledger, "b", "https://b.com")
    ledger.dispute("E2", "refuted")
    d = Decision(
        decision_question="q", recommendation="r",
        rationale=[Insight(statement="ok", evidence_ids=["E1"], confidence="high"),
                   Insight(statement="none", evidence_ids=[], confidence="low"),
                   Insight(statement="ghost", evidence_ids=["E7"], confidence="low"),
                   Insight(statement="bad", evidence_ids=["E2"], confidence="low")],
        options_considered=[], risks=[], assumptions=[], open_questions=[], overall_confidence="low",
    )
    errors = validate_decision(d, ledger)
    assert len(errors) == 3
    assert any("cites no evidence" in e for e in errors)
    assert any("E7, which does not exist" in e for e in errors)
    assert any("E2, which was disputed" in e for e in errors)


def test_memory_search_ranks_and_filters(tmp_path):
    mem = LongTermMemory(tmp_path / "m.db")
    mem.remember("fact", "PostgreSQL 17 is 20% faster on OLTP", "r1", sources=["https://pg.org"])
    mem.remember("fact", "Redis 8 adds vector sets", "r1")
    mem.remember("lesson", "postgres: prefer release notes over blogs", "r1")
    hits = mem.search("How fast is PostgreSQL 17?")
    assert hits[0].text.startswith("PostgreSQL 17")
    assert all(h.kind == "lesson" for h in mem.search("postgres", kinds=["lesson"]))
    assert mem.search("the and of") == []  # stopwords only; no FTS syntax error
    assert mem.search('quote " (paren') == []
    briefing = mem.briefing("postgres 17 upgrade")
    assert "pg.org" in briefing and "Lessons learned" in briefing
    assert mem.forget(hits[0].id) and not mem.search("OLTP")
