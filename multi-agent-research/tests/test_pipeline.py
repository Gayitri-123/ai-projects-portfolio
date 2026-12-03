from __future__ import annotations

import json
from pathlib import Path

import pytest

from research_agents import Orchestrator, Settings
from research_agents.checkpoints import GateDecision, ScriptedGate
from research_agents.llm import LLM, AgentRefusal

from .fake_client import (
    FakeClient, last_user_text, message, text, tool_results, tool_use, web_fetch, web_search,
)

PAGE_A = "Release notes. PostgreSQL 17 is 20% faster on OLTP benchmarks than version 15. More text."

PLAN = {
    "objective_restated": "Decide whether to upgrade our database from PostgreSQL 15 to 17.",
    "decision_to_make": "Upgrade to PostgreSQL 17 this quarter, or stay on 15?",
    "success_criteria": ["Quantified performance difference", "Upgrade cost estimate"],
    "tasks": [
        {"id": "T1", "question": "How much faster is PG17 than PG15 for OLTP?", "rationale": "Benefit",
         "depends_on": [], "suggested_queries": ["postgres 17 benchmark"]},
        {"id": "T2", "question": "What does an upgrade cost given the speedup?", "rationale": "Cost",
         "depends_on": ["T1"], "suggested_queries": ["pg_upgrade downtime"]},
    ],
    "analysis_approach": "Compare benefit against cost.",
}


def evidence(claim, quote, url, source_type="primary", confidence="high"):
    return {"claim": claim, "quote": quote, "source_url": url, "source_title": url,
            "source_type": source_type, "published": "2026", "confidence": confidence}


def planner(kwargs, turn):
    return message([text(PLAN)])


def researcher(kwargs, turn):
    prompt = last_user_text(kwargs)
    if '<your_task id="T1">' in prompt:
        if turn == 0:
            return message([
                *web_search("s1", "postgres 17 benchmark", ["https://a.example/notes", "https://b.example/blog"]),
                *web_fetch("f1", "https://a.example/notes", PAGE_A),
                tool_use("t1", "record_evidence", evidence(
                    "PG17 is 20% faster than PG15 on OLTP", "PostgreSQL 17 is 20% faster on OLTP benchmarks",
                    "https://a.example/notes")),
            ], "tool_use")
        if turn == 1:
            return message([
                tool_use("t2", "record_evidence", evidence(
                    "PG17 is 50% faster", "50% faster", "https://never-searched.example/x")),
                tool_use("t3", "record_evidence", evidence(
                    "PG17 is 30% faster", "PostgreSQL 17 is 30% faster", "https://a.example/notes")),
                tool_use("t4", "record_evidence", evidence(
                    "PG17 is only 5% faster than PG15 on OLTP", "only 5% faster in our tests",
                    "https://b.example/blog/", "blog", "low")),
            ], "tool_use")
        return message([text("PG17 is faster on OLTP [E1], though one blog reports only 5% [E2].")])

    assert '<finding task="T1">' in prompt, "T2 must receive T1's findings"
    if turn == 0:
        return message([
            *web_search("s2", "pg_upgrade downtime", ["https://c.example/upgrade"]),
            tool_use("t5", "record_evidence", evidence(
                "pg_upgrade --link needs under 10 minutes of downtime", "under 10 minutes",
                "https://c.example/upgrade", "industry_report", "medium")),
        ], "tool_use")
    return message([text("Upgrade downtime is small [E3].")])


def claim_mapper(kwargs, turn):
    return message([text({"claims": [
        {"claim": "PG17 OLTP speedup over PG15", "supporting_evidence": ["E1"],
         "contradicting_evidence": ["E2", "E99"], "status": "conflicted", "notes": "20% vs 5%"},
        {"claim": "pg_upgrade downtime under 10 minutes", "supporting_evidence": ["E3"],
         "contradicting_evidence": [], "status": "single_source", "notes": ""},
    ]})])


def resolver(kwargs, turn):
    if turn == 0:
        return message([
            *web_search("s3", "postgres 17 official performance", ["https://primary.example/release"]),
            tool_use("t6", "record_evidence", evidence(
                "Official release notes report ~20% OLTP throughput gain", "about 20% higher throughput",
                "https://primary.example/release")),
        ], "tool_use")
    if turn == 1:  # forgets to submit; the harness should nudge once
        return message([text("The official source settles it.")])
    return message([tool_use("v1", "submit_result", {
        "claim": "PG17 OLTP speedup over PG15", "verdict": "supported",
        "resolved_statement": "PG17 delivers roughly 20% higher OLTP throughput than PG15.",
        "reasoning": "Official release notes and a reproducible benchmark agree; the blog used a toy workload.",
        "evidence_ids": ["E1", "E4"], "confidence": "high"})], "tool_use")


def analyst(kwargs, turn):
    assert kwargs["tools"][0]["type"] == "code_execution_20260521"
    assert "format" not in kwargs["output_config"]  # tools present -> result comes via submit_result
    return message([tool_use("a1", "submit_result", {
        "summary": "A ~20% throughput gain for <10 minutes of downtime.",
        "insights": [{"statement": "~20% OLTP gain", "evidence_ids": ["E1", "E4"], "confidence": "high"}],
        "quantitative_results": ["20% of 4,000 TPS = 800 TPS headroom (computed)"],
        "gaps": ["No test on our own workload"]})], "tool_use")


def decider(kwargs, turn):
    repaired = "<citation_check_failed>" in last_user_text(kwargs)
    good = {"statement": "~20% OLTP throughput gain", "evidence_ids": ["E1", "E4"], "confidence": "high"}
    bad = {"statement": "Only 5% faster", "evidence_ids": ["E2", "E99"], "confidence": "low"}
    return message([text({
        "decision_question": "Upgrade to PG17 this quarter?",
        "recommendation": "Upgrade to PostgreSQL 17 this quarter after a staging benchmark.",
        "rationale": [good] if repaired else [good, bad],
        "options_considered": [{"name": "Upgrade", "description": "Move to 17", "pros": [good], "cons": [
            {"statement": "Brief downtime", "evidence_ids": ["E3"], "confidence": "medium"}]}],
        "risks": [{"statement": "Downtime estimate is single-source", "evidence_ids": ["E3"], "confidence": "medium"}],
        "assumptions": ["Workload resembles OLTP benchmarks"],
        "open_questions": ["Extension compatibility"],
        "overall_confidence": "medium"})])


def curator(kwargs, turn):
    return message([text({"lessons": [
        {"topic": "postgres performance", "lesson": "Prefer official release notes over blog benchmarks."}]})])


ROUTES = {
    "You are the planning lead": planner,
    "You are a meticulous research analyst": researcher,
    "You are a fact-checking lead": claim_mapper,
    "You are an independent fact-checker": resolver,
    "You are a senior analyst": analyst,
    "You are the decision lead": decider,
    "You maintain the long-term memory": curator,
}


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(memory_path=tmp_path / "memory.db", runs_dir=tmp_path / "runs")


def test_full_pipeline(settings: Settings):
    client = FakeClient(ROUTES)
    gate = ScriptedGate([
        GateDecision("revise", "Also estimate the upgrade cost."),
        GateDecision("approve"), GateDecision("approve"), GateDecision("approve"),
    ])
    result = Orchestrator(settings, gate, client=client, verbose=False).run("Should we upgrade Postgres?")

    assert result.status == "approved"
    assert [stage for stage, _ in gate.seen] == ["plan", "plan", "evidence", "decision"]

    # Reviewer feedback reached the re-plan.
    planner_prompts = [last_user_text(c) for c in client.calls if c["system"][0]["text"].startswith("You are the planning")]
    assert "Also estimate the upgrade cost." in planner_prompts[1]

    # Evidence guardrails: unseen URL and fabricated quote rejected; duplicate URL normalised.
    ledger = json.loads((result.run_dir / "evidence.json").read_text())
    urls = [e["source_url"] for e in ledger["evidence"]]
    assert "https://never-searched.example/x" not in urls
    assert [e["id"] for e in ledger["evidence"]] == ["E1", "E2", "E3", "E4"]
    messages = [r["content"] for c in client.calls for r in tool_results(c)]
    assert any("was not returned by any web_search" in m for m in messages)
    assert any("does not appear verbatim" in m for m in messages)

    # Verification disputed the losing side; the decision was repaired to avoid it.
    assert "E2" in ledger["disputed"]
    assert result.citation_errors == []
    assert all("E2" not in i.evidence_ids for i in result.decision.rationale)

    report = result.report_path.read_text()
    assert "Upgrade to PostgreSQL 17" in report and "](#e1)" in report and "disputed" in report

    # Request shape: adaptive thinking, per-role effort, structured outputs, refusal fallbacks.
    call = client.calls[0]
    assert call["thinking"] == {"type": "adaptive"}
    assert call["output_config"]["effort"] == "high" and "format" in call["output_config"]
    assert call["fallbacks"] == "default" and call["betas"] == ["server-side-fallback-2026-07-01"]


def test_memory_carries_over_between_runs(settings: Settings):
    Orchestrator(settings, ScriptedGate([]), client=FakeClient(ROUTES), verbose=False).run("Upgrade Postgres 17?")

    client = FakeClient(ROUTES)
    Orchestrator(settings, ScriptedGate([]), client=client, verbose=False).run("Postgres 17 OLTP upgrade again?")
    first_prompt = last_user_text(client.calls[0])
    assert "PG17 delivers roughly 20% higher OLTP throughput" in first_prompt
    assert "Prefer official release notes" in first_prompt


def test_rejection_at_plan_stops_run_and_is_remembered(settings: Settings):
    gate = ScriptedGate([GateDecision("reject", "Out of scope this quarter.")])
    orch = Orchestrator(settings, gate, client=FakeClient(ROUTES), verbose=False)
    result = orch.run("Should we upgrade Postgres?")
    assert result.status == "rejected_at_plan"
    assert result.decision is None
    assert any("Out of scope" in h.text for h in orch.memory.recent("lesson"))


def test_researcher_failure_does_not_abort_run(settings: Settings):
    def flaky(kwargs, turn):
        if '<your_task id="T1">' in last_user_text(kwargs):
            return {"content": [], "stop_reason": "refusal",
                    "stop_details": {"type": "refusal", "category": "cyber", "explanation": "declined"}}
        return researcher(kwargs, turn)

    routes = {**ROUTES, "You are a meticulous research analyst": flaky}
    result = Orchestrator(settings, ScriptedGate([]), client=FakeClient(routes), verbose=False).run("Upgrade?")
    findings = json.loads((result.run_dir / "findings.json").read_text())
    assert findings["T1"].startswith("RESEARCH FAILED")
    assert result.status == "approved"


def test_pause_turn_is_resumed_and_refusal_raises(settings: Settings):
    def paused(kwargs, turn):
        if turn == 0:
            return message(web_search("s", "q", ["https://x.example"]), "pause_turn")
        return message([text("done")])

    llm = LLM(settings, FakeClient({"S": paused}))
    out, ctx = llm.run(agent="a", role="researcher", system="S", prompt="go")
    assert out == "done" and ctx.saw("http://www.x.example/")

    def refuse(kwargs, turn):
        return {"content": [], "stop_reason": "refusal",
                "stop_details": {"type": "refusal", "category": "bio", "explanation": "no"}}

    with pytest.raises(AgentRefusal):
        LLM(settings, FakeClient({"S": refuse})).run(agent="a", role="x", system="S", prompt="go")
