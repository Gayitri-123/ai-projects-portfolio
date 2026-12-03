"""The evidence ledger: the single source of truth every conclusion must cite."""

from __future__ import annotations

import json
import threading
from pathlib import Path

from .llm import normalize_text, normalize_url
from .schemas import Evidence


class EvidenceLedger:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._items: dict[str, Evidence] = {}
        # evidence id -> reason it was disputed by verification
        self.disputed: dict[str, str] = {}

    def add(self, **fields) -> tuple[Evidence, bool]:
        """Add evidence. Returns (item, created); duplicates return the existing item."""
        with self._lock:
            key = (normalize_url(fields["source_url"]), normalize_text(fields["claim"]))
            for item in self._items.values():
                if (normalize_url(item.source_url), normalize_text(item.claim)) == key:
                    return item, False
            item = Evidence(id=f"E{len(self._items) + 1}", **fields)
            self._items[item.id] = item
            return item, True

    def get(self, evidence_id: str) -> Evidence | None:
        return self._items.get(evidence_id)

    def all(self) -> list[Evidence]:
        with self._lock:
            return list(self._items.values())

    def by_task(self, task_id: str) -> list[Evidence]:
        return [e for e in self.all() if e.task_id == task_id]

    def dispute(self, evidence_id: str, reason: str) -> None:
        if evidence_id in self._items:
            self.disputed[evidence_id] = reason

    def render(self, items: list[Evidence] | None = None, include_disputed: bool = True) -> str:
        items = self.all() if items is None else items
        lines = []
        for e in items:
            if e.id in self.disputed and not include_disputed:
                continue
            flag = f" DISPUTED: {self.disputed[e.id]}" if e.id in self.disputed else ""
            date = f", {e.published}" if e.published else ""
            lines.append(
                f"[{e.id}] ({e.task_id}, {e.source_type}, conf={e.confidence}{date}){flag}\n"
                f"  claim: {e.claim}\n  quote: \"{e.quote}\"\n  source: {e.source_title} <{e.source_url}>"
            )
        return "\n".join(lines) if lines else "(no evidence)"

    def save(self, path: Path) -> None:
        path.write_text(json.dumps(
            {"evidence": [e.model_dump() for e in self.all()], "disputed": self.disputed}, indent=2
        ))
