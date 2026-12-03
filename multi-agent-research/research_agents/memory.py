"""Long-term memory that persists across runs (SQLite + FTS5 full-text search).

Four kinds of memory are kept:
  fact      - claims that survived verification, with their source URLs
  decision  - past decisions and whether a human approved them
  lesson    - reusable know-how: source reliability, pitfalls, reviewer preferences
  run       - one row per run for auditing
"""

from __future__ import annotations

import json
import re
import sqlite3
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY, objective TEXT NOT NULL, status TEXT NOT NULL,
    created TEXT NOT NULL, updated TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('fact', 'decision', 'lesson')),
    run_id TEXT, text TEXT NOT NULL, meta TEXT NOT NULL DEFAULT '{}',
    created TEXT NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(text, content='memories', content_rowid='id');
CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
    INSERT INTO memories_fts(rowid, text) VALUES (new.id, new.text);
END;
CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
    INSERT INTO memories_fts(memories_fts, rowid, text) VALUES ('delete', old.id, old.text);
END;
"""

_STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "to", "in", "for", "on", "is", "are", "be", "we", "our",
    "should", "what", "which", "how", "with", "by", "it", "this", "that", "do", "does", "vs",
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@dataclass
class MemoryHit:
    id: int
    kind: str
    text: str
    meta: dict[str, Any]
    run_id: str | None
    created: str

    def render(self) -> str:
        src = ", ".join(self.meta.get("sources", [])[:3])
        extra = f" (sources: {src})" if src else ""
        status = f" [{self.meta['status']}]" if "status" in self.meta else ""
        return f"- [{self.kind}#{self.id} {self.created[:10]}]{status} {self.text}{extra}"


class LongTermMemory:
    def __init__(self, path: Path | str):
        self._lock = threading.Lock()
        self._db = sqlite3.connect(str(path), check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        with self._lock:
            self._db.executescript(SCHEMA)

    def close(self) -> None:
        self._db.close()

    # ---------------------------------------------------------------- writes

    def start_run(self, run_id: str, objective: str) -> None:
        with self._lock, self._db:
            self._db.execute(
                "INSERT OR REPLACE INTO runs VALUES (?, ?, 'running', ?, ?)", (run_id, objective, _now(), _now())
            )

    def finish_run(self, run_id: str, status: str) -> None:
        with self._lock, self._db:
            self._db.execute("UPDATE runs SET status = ?, updated = ? WHERE id = ?", (status, _now(), run_id))

    def remember(self, kind: str, text: str, run_id: str | None = None, **meta: Any) -> int:
        with self._lock, self._db:
            cur = self._db.execute(
                "INSERT INTO memories (kind, run_id, text, meta, created) VALUES (?, ?, ?, ?, ?)",
                (kind, run_id, text, json.dumps(meta), _now()),
            )
            return int(cur.lastrowid)

    def forget(self, memory_id: int) -> bool:
        with self._lock, self._db:
            return self._db.execute("DELETE FROM memories WHERE id = ?", (memory_id,)).rowcount > 0

    # ---------------------------------------------------------------- reads

    def search(self, query: str, kinds: list[str] | None = None, limit: int = 8) -> list[MemoryHit]:
        terms = [t for t in re.findall(r"[A-Za-z0-9]+", query.lower()) if t not in _STOPWORDS and len(t) > 1]
        if not terms:
            return []
        match = " OR ".join(f'"{t}"' for t in terms)
        sql = (
            "SELECT m.* FROM memories_fts f JOIN memories m ON m.id = f.rowid "
            "WHERE memories_fts MATCH ?"
        )
        params: list[Any] = [match]
        if kinds:
            sql += f" AND m.kind IN ({','.join('?' * len(kinds))})"
            params += kinds
        sql += " ORDER BY bm25(memories_fts) LIMIT ?"
        params.append(limit)
        with self._lock:
            rows = self._db.execute(sql, params).fetchall()
        return [self._hit(r) for r in rows]

    def recent(self, kind: str, limit: int = 20) -> list[MemoryHit]:
        with self._lock:
            rows = self._db.execute(
                "SELECT * FROM memories WHERE kind = ? ORDER BY id DESC LIMIT ?", (kind, limit)
            ).fetchall()
        return [self._hit(r) for r in rows]

    def runs(self, limit: int = 20) -> list[sqlite3.Row]:
        with self._lock:
            return self._db.execute("SELECT * FROM runs ORDER BY created DESC LIMIT ?", (limit,)).fetchall()

    def briefing(self, objective: str, limit: int = 12) -> str:
        """A compact digest of everything relevant that past runs learned."""
        hits = self.search(objective, limit=limit)
        lessons = {h.id: h for h in self.recent("lesson", limit=8)}
        lessons.update({h.id: h for h in hits if h.kind == "lesson"})
        relevant = [h for h in hits if h.kind != "lesson"]
        if not relevant and not lessons:
            return "No relevant long-term memory."
        parts = []
        if relevant:
            parts.append("Relevant facts and decisions from past runs (re-verify anything time-sensitive):")
            parts += [h.render() for h in relevant]
        if lessons:
            parts.append("Lessons learned:")
            parts += [h.render() for h in lessons.values()]
        return "\n".join(parts)

    @staticmethod
    def _hit(r: sqlite3.Row) -> MemoryHit:
        return MemoryHit(r["id"], r["kind"], r["text"], json.loads(r["meta"]), r["run_id"], r["created"])
