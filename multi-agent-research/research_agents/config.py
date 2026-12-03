from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class Settings:
    """Runtime configuration. Every agent role can be tuned independently."""

    model: str = "claude-opus-5-5"
    # Effort per role. Opus 5.5 defaults to "medium", so each role sets it explicitly.
    effort: dict[str, str] = field(
        default_factory=lambda: {
            "planner": "high",
            "researcher": "medium",
            "verifier": "high",
            "analyst": "high",
            "decider": "xhigh",
            "curator": "low",
        }
    )
    max_tokens: int = 64000
    max_parallel_researchers: int = 4
    max_agent_turns: int = 25          # model round-trips per agent loop
    max_web_searches_per_task: int = 8
    max_plan_revisions: int = 3
    max_decision_repairs: int = 2
    use_server_fallbacks: bool = True  # Claude API only; disable on Bedrock/Vertex/Foundry
    memory_path: Path = Path("memory.db")
    runs_dir: Path = Path("runs")
