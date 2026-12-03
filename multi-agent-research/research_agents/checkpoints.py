"""Human approval checkpoints.

The orchestrator pauses at three gates - plan, evidence, decision - and asks a
`HumanGate` to approve, request a revision (with feedback), or reject. Swap in
your own gate (Slack, ticketing) by implementing `review`; `research_agents.web`
provides a browser-based one.

`summary` is a plain-text rendering for terminals; `details` carries the same
checkpoint as structured data (plan, evidence ledger, verification, decision)
for richer reviewers.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal, Protocol

Action = Literal["approve", "revise", "reject"]


@dataclass
class GateDecision:
    action: Action
    feedback: str = ""
    reviewer: str = "human"


class HumanGate(Protocol):
    def review(self, stage: str, summary: str, details: dict[str, Any] | None = None) -> GateDecision: ...


class CLIGate:
    """Interactive terminal reviewer."""

    def review(self, stage: str, summary: str, details: dict[str, Any] | None = None) -> GateDecision:
        bar = "=" * 78
        print(f"\n{bar}\nCHECKPOINT: {stage.upper()}\n{bar}\n{summary}\n{bar}")
        while True:
            choice = input("[a]pprove  [r]evise with feedback  [x] reject > ").strip().lower()
            if choice in ("a", "approve"):
                return GateDecision("approve")
            if choice in ("r", "revise"):
                feedback = input("Feedback for the agents: ").strip()
                if feedback:
                    return GateDecision("revise", feedback)
                print("Feedback is required for a revision.")
            elif choice in ("x", "reject"):
                return GateDecision("reject", input("Reason (optional): ").strip())


class AutoApproveGate:
    """Approves everything. For unattended runs and CI - the audit log still records each gate."""

    def review(self, stage: str, summary: str, details: dict[str, Any] | None = None) -> GateDecision:
        return GateDecision("approve", reviewer="auto")


class ScriptedGate:
    """Replays a fixed list of decisions; used in tests."""

    def __init__(self, decisions: list[GateDecision]):
        self.decisions = list(decisions)
        self.seen: list[tuple[str, str]] = []
        self.details: list[dict[str, Any] | None] = []

    def review(self, stage: str, summary: str, details: dict[str, Any] | None = None) -> GateDecision:
        self.details.append(details)
        self.seen.append((stage, summary))
        return self.decisions.pop(0) if self.decisions else GateDecision("approve", reviewer="script")
