"""A scripted stand-in for `anthropic.Anthropic` so the pipeline runs offline and deterministically.

Each agent is recognised by its system prompt; the reply depends on how many assistant turns the
conversation already has, which keeps the fake stateless and safe under parallel researchers.
"""

from __future__ import annotations

import json
import threading
from typing import Any, Callable

from anthropic.types.beta import BetaMessage

Responder = Callable[[dict[str, Any], int], dict[str, Any]]


def message(content: list[dict[str, Any]], stop_reason: str = "end_turn") -> dict[str, Any]:
    return {"content": content, "stop_reason": stop_reason}


def text(data: Any) -> dict[str, Any]:
    return {"type": "text", "text": data if isinstance(data, str) else json.dumps(data)}


def tool_use(tid: str, name: str, inp: dict[str, Any]) -> dict[str, Any]:
    return {"type": "tool_use", "id": tid, "name": name, "input": inp}


def web_search(tid: str, query: str, urls: list[str]) -> list[dict[str, Any]]:
    return [
        {"type": "server_tool_use", "id": tid, "name": "web_search", "input": {"query": query}},
        {"type": "web_search_tool_result", "tool_use_id": tid, "content": [
            {"type": "web_search_result", "url": u, "title": u, "encrypted_content": "x", "page_age": None}
            for u in urls
        ]},
    ]


def web_fetch(tid: str, url: str, page_text: str) -> list[dict[str, Any]]:
    return [
        {"type": "server_tool_use", "id": tid, "name": "web_fetch", "input": {"url": url}},
        {"type": "web_fetch_tool_result", "tool_use_id": tid, "content": {
            "type": "web_fetch_result", "url": url, "retrieved_at": None,
            "content": {"type": "document", "title": url, "citations": None,
                        "source": {"type": "text", "media_type": "text/plain", "data": page_text}},
        }},
    ]


class _Stream:
    def __init__(self, msg: BetaMessage):
        self._msg = msg

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def get_final_message(self) -> BetaMessage:
        return self._msg


class FakeClient:
    def __init__(self, routes: dict[str, Responder]):
        self.routes = routes
        self.calls: list[dict[str, Any]] = []
        self._lock = threading.Lock()
        self.beta = self
        self.messages = self

    def stream(self, **kwargs: Any) -> _Stream:
        with self._lock:
            self.calls.append(kwargs)
        system = kwargs["system"][0]["text"]
        turn = sum(1 for m in kwargs["messages"] if m["role"] == "assistant")
        for prefix, responder in self.routes.items():
            if system.startswith(prefix):
                reply = responder(kwargs, turn)
                break
        else:
            raise AssertionError(f"No fake route for system prompt: {system[:60]!r}")
        msg = BetaMessage.model_validate({
            "id": f"msg_{len(self.calls)}", "type": "message", "role": "assistant",
            "model": kwargs["model"], "stop_sequence": None,
            "usage": {"input_tokens": 100, "output_tokens": 50},
            **reply,
        })
        return _Stream(msg)


def last_user_text(kwargs: dict[str, Any]) -> str:
    first = kwargs["messages"][0]["content"]
    return first if isinstance(first, str) else json.dumps(first)


def tool_results(kwargs: dict[str, Any]) -> list[dict[str, Any]]:
    """All tool_result blocks the harness has sent back so far."""
    out = []
    for m in kwargs["messages"]:
        if m["role"] == "user" and isinstance(m["content"], list):
            out += [b for b in m["content"] if isinstance(b, dict) and b.get("type") == "tool_result"]
    return out
