"""Browser-based human checkpoints.

`WebGate` is a `HumanGate` (it blocks the pipeline until a reviewer decides) and a
`RunObserver` (it streams live agent activity to the page). Standard library only.

    gate = WebGate(port=8765)
    print(gate.url)                     # open this; it carries the session token
    Orchestrator(settings, gate, observers=[gate]).run(objective)

Security: binds to 127.0.0.1 by default, every API call must carry the random
session token, and the page is served with a nonce-based Content-Security-Policy.
All content scraped from the web is rendered as text, never as HTML.
"""

from __future__ import annotations

import hmac
import json
import secrets
import threading
import time
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.resources import files
from typing import TYPE_CHECKING, Any
from urllib.parse import parse_qs, urlparse

from .checkpoints import GateDecision

if TYPE_CHECKING:
    from .orchestrator import RunResult

MAX_BODY = 64 * 1024
MAX_EVENTS = 2000
ACTIONS = ("approve", "revise", "reject")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class WebGate:
    def __init__(self, host: str = "127.0.0.1", port: int = 8765, token: str | None = None):
        self.token = token or secrets.token_urlsafe(18)
        self._cond = threading.Condition()
        self._run: dict[str, Any] = {"id": None, "objective": None, "status": "idle"}
        self._pending: dict[str, Any] | None = None
        self._answer: GateDecision | None = None
        self._history: list[dict[str, Any]] = []
        self._events: list[dict[str, Any]] = []
        self._seq = 0
        self._next_checkpoint = 1
        self._page = files("research_agents").joinpath("web_ui.html").read_text()

        self._server = ThreadingHTTPServer((host, port), _make_handler(self))
        self._server.daemon_threads = True
        self._thread = threading.Thread(target=self._server.serve_forever, name="webgate", daemon=True)
        self._thread.start()

    @property
    def url(self) -> str:
        host, port = self._server.server_address[:2]
        shown = "127.0.0.1" if host in ("0.0.0.0", "") else host
        return f"http://{shown}:{port}/?token={self.token}"

    def close(self) -> None:
        self._server.shutdown()
        self._server.server_close()

    # ------------------------------------------------------------ HumanGate

    def review(self, stage: str, summary: str, details: dict[str, Any] | None = None) -> GateDecision:
        with self._cond:
            checkpoint_id = self._next_checkpoint
            self._next_checkpoint += 1
            self._pending = {
                "id": checkpoint_id, "stage": stage, "summary": summary,
                "details": details or {}, "opened_at": _now(),
            }
            self._answer = None
            self._run["status"] = "awaiting_review"
            self._cond.notify_all()
            # Short waits keep Ctrl-C responsive in the main thread.
            while self._answer is None:
                self._cond.wait(timeout=0.5)
            decision = self._answer
            self._history.append({
                "id": checkpoint_id, "stage": stage, "action": decision.action,
                "feedback": decision.feedback, "reviewer": decision.reviewer, "at": _now(),
            })
            self._pending, self._answer = None, None
            self._run["status"] = "running"
        return decision

    # ------------------------------------------------------------ RunObserver

    def run_started(self, run_id: str, objective: str) -> None:
        with self._cond:
            self._run = {"id": run_id, "objective": objective, "status": "running", "started": _now()}
            self._history.clear()

    def event(self, agent: str, message: str) -> None:
        with self._cond:
            self._seq += 1
            self._events.append({"seq": self._seq, "at": _now(), "agent": agent, "message": message})
            del self._events[:-MAX_EVENTS]

    def run_finished(self, result: RunResult, report_markdown: str | None) -> None:
        with self._cond:
            self._run.update(
                status=result.status, finished=_now(), report=report_markdown,
                recommendation=result.decision.recommendation if result.decision else None,
                run_dir=str(result.run_dir), usage=result.usage,
            )

    # ------------------------------------------------------------ API

    def state(self, since: int) -> dict[str, Any]:
        with self._cond:
            return {
                "run": dict(self._run),
                "pending": self._pending,
                "history": list(self._history),
                "events": [e for e in self._events if e["seq"] > since],
                "last_seq": self._seq,
            }

    def submit(self, body: dict[str, Any]) -> tuple[HTTPStatus, dict[str, Any]]:
        action = body.get("action")
        feedback = str(body.get("feedback") or "").strip()[:4000]
        reviewer = str(body.get("reviewer") or "").strip()[:80] or "web reviewer"
        if action not in ACTIONS:
            return HTTPStatus.BAD_REQUEST, {"error": f"action must be one of {', '.join(ACTIONS)}"}
        if action == "revise" and not feedback:
            return HTTPStatus.BAD_REQUEST, {"error": "A revision needs feedback for the agents."}
        with self._cond:
            if self._pending is None or self._pending["id"] != body.get("checkpoint_id"):
                return HTTPStatus.CONFLICT, {"error": "That checkpoint is no longer open. Refresh to see the current state."}
            if self._answer is not None:
                return HTTPStatus.CONFLICT, {"error": "A decision was already submitted for this checkpoint."}
            self._answer = GateDecision(action, feedback, reviewer)
            self._cond.notify_all()
        return HTTPStatus.OK, {"ok": True}

    def wait_for_pending(self, timeout: float = 10.0) -> dict[str, Any] | None:
        """Block until a checkpoint is open (for scripted clients and tests)."""
        deadline = time.monotonic() + timeout
        with self._cond:
            while self._pending is None or self._answer is not None:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    return None
                self._cond.wait(timeout=remaining)
            return dict(self._pending)


def _make_handler(gate: WebGate) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        server_version = "research-agents"

        def log_message(self, format: str, *args: Any) -> None:  # keep the terminal for agent logs
            pass

        def _authorized(self) -> bool:
            supplied = self.headers.get("X-Gate-Token", "")
            return hmac.compare_digest(supplied.encode(), gate.token.encode())

        def _json(self, status: HTTPStatus, payload: dict[str, Any]) -> None:
            data = json.dumps(payload, default=str).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            if parsed.path == "/":
                nonce = secrets.token_urlsafe(16)
                data = gate._page.replace("__NONCE__", nonce).encode()
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Referrer-Policy", "no-referrer")  # the URL carries the token
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header(
                    "Content-Security-Policy",
                    f"default-src 'none'; script-src 'nonce-{nonce}'; style-src 'unsafe-inline'; "
                    "connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; "
                    "frame-ancestors 'none'",
                )
                self.end_headers()
                self.wfile.write(data)
            elif parsed.path == "/api/state":
                if not self._authorized():
                    return self._json(HTTPStatus.FORBIDDEN, {"error": "missing or invalid token"})
                try:
                    since = int(parse_qs(parsed.query).get("since", ["0"])[0])
                except ValueError:
                    since = 0
                self._json(HTTPStatus.OK, gate.state(since))
            else:
                self._json(HTTPStatus.NOT_FOUND, {"error": "not found"})

        def do_POST(self) -> None:
            if urlparse(self.path).path != "/api/decision":
                return self._json(HTTPStatus.NOT_FOUND, {"error": "not found"})
            if not self._authorized():
                return self._json(HTTPStatus.FORBIDDEN, {"error": "missing or invalid token"})
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_BODY:
                return self._json(HTTPStatus.BAD_REQUEST, {"error": "invalid body size"})
            try:
                body = json.loads(self.rfile.read(length))
                assert isinstance(body, dict)
            except (ValueError, AssertionError):
                return self._json(HTTPStatus.BAD_REQUEST, {"error": "body must be a JSON object"})
            status, payload = gate.submit(body)
            self._json(status, payload)

    return Handler
