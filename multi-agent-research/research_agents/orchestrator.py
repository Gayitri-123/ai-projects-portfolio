"""Orchestrator: runs the full pipeline with human checkpoints and persists every stage.

    recall memory -> PLAN -> [gate: plan] -> RESEARCH (parallel waves) -> VERIFY
    -> [gate: evidence] -> ANALYZE -> DECIDE (+ citation check) -> [gate: decision]
    -> CURATE memory -> report
"""

from __future__ import annotations

import json
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Protocol

import anthropic

from . import report
from .agents import Analyst, Curator, Decider, Planner, Researcher, Verifier, execution_waves
from .checkpoints import AutoApproveGate, GateDecision, HumanGate
from .config import Settings
from .ledger import EvidenceLedger
from .llm import LLM, AgentError
from .memory import LongTermMemory
from .schemas import Decision, Plan, ResearchTask


@dataclass
class RunResult:
    run_id: str
    status: str
    run_dir: Path
    plan: Plan | None = None
    decision: Decision | None = None
    citation_errors: list[str] = field(default_factory=list)
    report_path: Path | None = None
    usage: dict[str, int] = field(default_factory=dict)


class RunObserver(Protocol):
    """Receives run lifecycle and progress events (e.g. to drive a live UI)."""

    def run_started(self, run_id: str, objective: str) -> None: ...
    def event(self, agent: str, message: str) -> None: ...
    def run_finished(self, result: RunResult, report_markdown: str | None) -> None: ...


class RunStopped(Exception):
    def __init__(self, status: str):
        super().__init__(status)
        self.status = status


class Orchestrator:
    def __init__(
        self,
        settings: Settings | None = None,
        gate: HumanGate | None = None,
        client: anthropic.Anthropic | None = None,
        verbose: bool = True,
        observers: list[RunObserver] | None = None,
    ):
        self.settings = settings or Settings()
        self.observers = list(observers or [])
        self.gate = gate or AutoApproveGate()
        self.client = client
        self.verbose = verbose
        self.memory = LongTermMemory(self.settings.memory_path)
        self._print_lock = threading.Lock()

    # ------------------------------------------------------------------ public

    def run(self, objective: str) -> RunResult:
        run_id = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]
        run_dir = self.settings.runs_dir / run_id
        run_dir.mkdir(parents=True, exist_ok=True)
        self._events = (run_dir / "events.jsonl").open("a")
        self._run_dir, self._run_id, self._objective = run_dir, run_id, objective
        self.audit: list[str] = []

        llm = LLM(self.settings, self.client, on_event=self._event)
        ledger = EvidenceLedger()
        result = RunResult(run_id=run_id, status="running", run_dir=run_dir)
        self.memory.start_run(run_id, objective)
        (run_dir / "objective.txt").write_text(objective)
        for obs in self.observers:
            obs.run_started(run_id, objective)

        try:
            self._pipeline(objective, run_id, llm, ledger, result)
        except RunStopped as stop:
            result.status = stop.status
        except (AgentError, anthropic.APIError) as e:
            result.status = "failed"
            self._event("orchestrator", f"run failed: {type(e).__name__}: {e}")
            raise
        finally:
            ledger.save(run_dir / "evidence.json")
            result.usage = dict(llm.usage)
            self._save("usage.json", result.usage)
            self.memory.finish_run(run_id, result.status)
            self._event("orchestrator", f"finished with status {result.status}; usage {result.usage}")
            self._events.close()
            report_md = result.report_path.read_text() if result.report_path else None
            for obs in self.observers:
                obs.run_finished(result, report_md)
        return result

    # ------------------------------------------------------------------ pipeline

    def _pipeline(self, objective: str, run_id: str, llm: LLM, ledger: EvidenceLedger, result: RunResult) -> None:
        s = self.settings
        planner, researcher = Planner(llm), Researcher(llm, s, ledger, self.memory)
        verifier, analyst = Verifier(llm, s, ledger), Analyst(llm, ledger)
        decider, curator = Decider(llm, s, ledger), Curator(llm, self.memory, ledger)

        # 1. Recall + plan, gated.
        briefing = self.memory.briefing(objective)
        self._event("memory", briefing.splitlines()[0])
        plan_feedback: list[str] = []
        for attempt in range(s.max_plan_revisions + 1):
            plan = planner.plan(objective, briefing, plan_feedback)
            self._save("plan.json", plan.model_dump())
            gate = self._checkpoint("plan", report.plan_summary(plan), {
                "plan": plan.model_dump(), "round": attempt + 1, "max_rounds": s.max_plan_revisions + 1,
            })
            if gate.action == "approve":
                break
            plan_feedback.append(gate.feedback)
        else:
            raise RunStopped("revision_limit_at_plan")
        result.plan = plan

        # 2. Research in dependency waves.
        findings = self._research(researcher, plan, plan.tasks)

        # 3. Verify, gated. A revision becomes a follow-up research task.
        for attempt in range(s.max_plan_revisions + 1):
            verification = verifier.verify(plan)
            self._save("verification.json", verification.model_dump())
            gate = self._checkpoint("evidence", report.evidence_summary(ledger, verification), {
                **self._ledger_details(ledger), "verification": verification.model_dump(),
                "round": attempt + 1, "max_rounds": s.max_plan_revisions + 1,
            })
            if gate.action == "approve":
                break
            follow_up = ResearchTask(
                id=f"F{attempt + 1}", question=gate.feedback, depends_on=[],
                rationale="Requested by the human reviewer at the evidence checkpoint.",
                suggested_queries=[],
            )
            plan.tasks.append(follow_up)
            findings.update(self._research(researcher, plan, [follow_up], findings))
        else:
            raise RunStopped("revision_limit_at_evidence")

        # 4. Analyze, decide, gated.
        analysis = analyst.analyze(plan, findings, verification)
        self._save("analysis.json", analysis.model_dump())
        decision_feedback: list[str] = []
        for attempt in range(s.max_plan_revisions + 1):
            decision, citation_errors = decider.decide(plan, analysis, verification, decision_feedback)
            self._save("decision.json", {"decision": decision.model_dump(), "citation_errors": citation_errors})
            gate = self._checkpoint("decision", report.decision_summary(decision, citation_errors), {
                **self._ledger_details(ledger), "decision": decision.model_dump(),
                "citation_errors": citation_errors, "analysis": analysis.model_dump(),
                "round": attempt + 1, "max_rounds": s.max_plan_revisions + 1,
            }, allow_reject=True)
            if gate.action in ("approve", "reject"):
                status = "approved" if gate.action == "approve" else "rejected"
                break
            decision_feedback.append(gate.feedback)
        else:
            status = "revision_limit_at_decision"
        result.decision, result.citation_errors, result.status = decision, citation_errors, status

        # 5. Commit to long-term memory and write the report.
        counts = curator.commit(run_id, objective, verification, decision, status, self.audit)
        self._event("memory", f"stored {counts}")
        text = report.final_report(objective, run_id, plan, ledger, verification, analysis, decision,
                                   status, citation_errors, self.audit)
        result.report_path = self._run_dir / "report.md"
        result.report_path.write_text(text)

    def _research(
        self, researcher: Researcher, plan: Plan, tasks: list[ResearchTask], prior: dict[str, str] | None = None
    ) -> dict[str, str]:
        findings: dict[str, str] = dict(prior or {})
        subplan = plan.model_copy(update={"tasks": tasks})
        by_id = {t.id: t for t in tasks}

        def work(task: ResearchTask) -> tuple[str, str]:
            deps = {d: findings[d] for d in task.depends_on if d in findings}
            try:
                return task.id, researcher.research(task, plan, deps)
            except (AgentError, anthropic.APIError) as e:
                self._event(f"researcher[{task.id}]", f"failed: {e}")
                return task.id, f"RESEARCH FAILED: {e}"

        with ThreadPoolExecutor(max_workers=self.settings.max_parallel_researchers) as pool:
            for wave in execution_waves(subplan):
                self._event("orchestrator", f"research wave: {', '.join(wave)}")
                for tid, summary in pool.map(work, [by_id[t] for t in wave]):
                    findings[tid] = summary
        self._save("findings.json", findings)
        return {k: v for k, v in findings.items() if k in by_id}

    # ------------------------------------------------------------------ plumbing

    @staticmethod
    def _ledger_details(ledger: EvidenceLedger) -> dict[str, Any]:
        return {"evidence": [e.model_dump() for e in ledger.all()], "disputed": dict(ledger.disputed)}

    def _checkpoint(
        self, stage: str, summary: str, details: dict[str, Any], allow_reject: bool = False
    ) -> GateDecision:
        gate = self.gate.review(stage, summary, details)
        entry = f"{stage}: {gate.action} by {gate.reviewer}" + (f" - \"{gate.feedback}\"" if gate.feedback else "")
        self.audit.append(entry)
        with (self._run_dir / "checkpoints.jsonl").open("a") as f:
            f.write(json.dumps({"at": _now(), "stage": stage, **gate.__dict__}) + "\n")
        self._event("checkpoint", entry)
        if gate.action == "reject" and gate.feedback:
            # Remember why work was rejected so future runs avoid repeating it.
            self.memory.remember("lesson", f"Reviewer rejected the {stage} for \"{self._objective}\": "
                                 f"{gate.feedback}", self._run_id)
        if gate.action == "reject" and not allow_reject:
            raise RunStopped(f"rejected_at_{stage}")
        return gate

    def _event(self, agent: str, message: str) -> None:
        with self._print_lock:
            if self.verbose:
                print(f"[{datetime.now().strftime('%H:%M:%S')}] {agent:<16} {message}", flush=True)
            if getattr(self, "_events", None) and not self._events.closed:
                self._events.write(json.dumps({"at": _now(), "agent": agent, "message": message}) + "\n")
                self._events.flush()
        for obs in self.observers:
            obs.event(agent, message)

    def _save(self, name: str, data) -> None:
        (self._run_dir / name).write_text(json.dumps(data, indent=2, default=str))


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")
