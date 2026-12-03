"""Multi-agent research and decision system built on the Claude API."""

from .config import Settings
from .orchestrator import Orchestrator, RunResult

__all__ = ["Orchestrator", "RunResult", "Settings"]
