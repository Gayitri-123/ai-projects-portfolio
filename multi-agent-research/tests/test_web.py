from __future__ import annotations

import json
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

from research_agents import Orchestrator, Settings
from research_agents.web import WebGate

from .fake_client import FakeClient
from .test_pipeline import ROUTES


@pytest.fixture
def gate():
    g = WebGate(port=0)  # ephemeral port
    yield g
    g.close()


def base(g: WebGate) -> str:
    return g.url.split("/?")[0]


def call(g: WebGate, path: str, body: dict | None = None, token: str | None = "ok") -> tuple[int, dict]:
    headers = {"Content-Type": "application/json"}
    if token is not None:
        headers["X-Gate-Token"] = g.token if token == "ok" else token
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base(g) + path, data=data, headers=headers, method="POST" if data else "GET")
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def wait_for(g: WebGate, stage: str, timeout: float = 10) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        _, state = call(g, "/api/state")
        if state["pending"] and state["pending"]["stage"] == stage:
            return state["pending"]
        time.sleep(0.05)
    raise AssertionError(f"checkpoint {stage!r} never opened")


def test_api_requires_token(gate: WebGate):
    assert call(gate, "/api/state", token=None)[0] == 403
    assert call(gate, "/api/state", token="wrong")[0] == 403
    assert call(gate, "/api/decision", {"action": "approve", "checkpoint_id": 1}, token="wrong")[0] == 403


def test_page_served_with_nonce_csp(gate: WebGate):
    with urllib.request.urlopen(base(gate) + "/", timeout=5) as r:
        html = r.read().decode()
        csp = r.headers["Content-Security-Policy"]
    nonce = re.search(r"'nonce-([^']+)'", csp).group(1)
    assert f'<script nonce="{nonce}">' in html and "__NONCE__" not in html
    assert "default-src 'none'" in csp


def test_page_script_parses():
    node = shutil.which("node")
    if not node:
        pytest.skip("node not installed")
    html = (Path(__file__).parent.parent / "research_agents" / "web_ui.html").read_text()
    script = re.search(r"<script[^>]*>(.*)</script>", html, re.S).group(1)
    subprocess.run([node, "--check", "-"], input=script.encode(), check=True, capture_output=True)


def test_full_run_reviewed_over_http(gate: WebGate, tmp_path: Path):
    settings = Settings(memory_path=tmp_path / "m.db", runs_dir=tmp_path / "runs")
    orch = Orchestrator(settings, gate, client=FakeClient(ROUTES), verbose=False, observers=[gate])
    out: dict = {}
    worker = threading.Thread(target=lambda: out.setdefault("result", orch.run("Upgrade Postgres?")))
    worker.start()

    plan_cp = wait_for(gate, "plan")
    assert [t["id"] for t in plan_cp["details"]["plan"]["tasks"]] == ["T1", "T2"]
    assert plan_cp["details"]["round"] == 1

    # Validation: revise needs feedback; stale ids and bad actions are refused.
    assert call(gate, "/api/decision", {"checkpoint_id": plan_cp["id"], "action": "revise"})[0] == 400
    assert call(gate, "/api/decision", {"checkpoint_id": 999, "action": "approve"})[0] == 409
    assert call(gate, "/api/decision", {"checkpoint_id": plan_cp["id"], "action": "launch"})[0] == 400

    status, _ = call(gate, "/api/decision", {"checkpoint_id": plan_cp["id"], "action": "revise",
                                             "feedback": "Add cost.", "reviewer": "Sam"})
    assert status == 200
    replan = wait_for(gate, "plan")
    assert replan["id"] != plan_cp["id"] and replan["details"]["round"] == 2
    call(gate, "/api/decision", {"checkpoint_id": replan["id"], "action": "approve"})

    ev = wait_for(gate, "evidence")
    assert {e["id"] for e in ev["details"]["evidence"]} == {"E1", "E2", "E3", "E4"}
    assert "E2" in ev["details"]["disputed"]
    assert ev["details"]["verification"]["verdicts"][0]["verdict"] == "supported"
    call(gate, "/api/decision", {"checkpoint_id": ev["id"], "action": "approve"})

    dec = wait_for(gate, "decision")
    assert dec["details"]["decision"]["recommendation"].startswith("Upgrade")
    assert dec["details"]["citation_errors"] == []
    call(gate, "/api/decision", {"checkpoint_id": dec["id"], "action": "approve", "reviewer": "Sam"})

    worker.join(timeout=10)
    assert out["result"].status == "approved"

    _, state = call(gate, "/api/state")
    assert state["run"]["status"] == "approved" and state["pending"] is None
    assert "# Decision report" in state["run"]["report"]
    assert [(h["stage"], h["action"]) for h in state["history"]] == [
        ("plan", "revise"), ("plan", "approve"), ("evidence", "approve"), ("decision", "approve")]
    assert state["history"][0]["reviewer"] == "Sam" and state["history"][0]["feedback"] == "Add cost."
    assert any(e["agent"] == "checkpoint" for e in state["events"])
    # Incremental event polling only returns new events.
    assert call(gate, f"/api/state?since={state['last_seq']}")[1]["events"] == []
