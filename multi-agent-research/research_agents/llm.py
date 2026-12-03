"""Thin agent runtime over the Claude Messages API.

Every agent in the system runs through `LLM.run`, which owns the tool loop:
  * streams each request (long agentic turns would otherwise hit HTTP timeouts)
  * resumes `pause_turn` from server tools (web search / fetch / code execution)
  * executes client tools, validating their inputs against Pydantic models
  * records every URL that a server tool actually returned, so downstream
    guards can reject evidence citing pages the agent never saw
  * keeps history append-only (required for preserved thinking on Opus 5.5)

Structured results: tool-free agents use `output_config.format`. Agents that also use tools
return their result through a strict `submit_result` tool instead, because web search answers
carry citations, which cannot be combined with a JSON output format.
"""

from __future__ import annotations

import json
import re
import threading
from dataclasses import dataclass, field
from typing import Any, Callable, Generic, TypeVar

import anthropic
from anthropic import transform_schema
from pydantic import BaseModel, ValidationError

from .config import Settings

T = TypeVar("T", bound=BaseModel)
EventSink = Callable[[str, str], None]


SUBMIT_TOOL = "submit_result"


class AgentError(RuntimeError):
    pass


class AgentRefusal(AgentError):
    def __init__(self, agent: str, category: str | None, explanation: str | None):
        super().__init__(f"{agent} was declined (category={category}): {explanation}")
        self.category = category


def normalize_url(url: str) -> str:
    url = url.strip().split("#", 1)[0]
    url = re.sub(r"^https?://(www\.)?", "", url, flags=re.I)
    return url.rstrip("/").lower()


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


@dataclass
class AgentContext:
    """Per-agent-run state visible to client tool handlers."""

    agent: str
    task_id: str
    seen_urls: set[str] = field(default_factory=set)
    fetched_text: dict[str, str] = field(default_factory=dict)  # normalized url -> page text

    def saw(self, url: str) -> bool:
        return normalize_url(url) in self.seen_urls


@dataclass
class ClientTool(Generic[T]):
    """A tool executed in this process. Inputs are validated before the handler runs."""

    name: str
    description: str
    input_model: type[T]
    handler: Callable[[T, AgentContext], str]

    def definition(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "description": self.description,
            "input_schema": transform_schema(self.input_model),
            "strict": True,
            # Stream large inputs as generated; we validate them ourselves below.
            "eager_input_streaming": True,
        }


def web_search_tool(max_uses: int) -> dict[str, Any]:
    return {"type": "web_search_20260209", "name": "web_search", "max_uses": max_uses}


def web_fetch_tool(max_uses: int) -> dict[str, Any]:
    return {"type": "web_fetch_20260209", "name": "web_fetch", "max_uses": max_uses}


def code_execution_tool() -> dict[str, Any]:
    return {"type": "code_execution_20260521", "name": "code_execution"}


class LLM:
    def __init__(
        self,
        settings: Settings,
        client: anthropic.Anthropic | None = None,
        on_event: EventSink | None = None,
    ):
        self.settings = settings
        self.client = client or anthropic.Anthropic(max_retries=4)
        self._on_event = on_event or (lambda agent, msg: None)
        self._usage_lock = threading.Lock()
        self.usage = {"input_tokens": 0, "output_tokens": 0, "cache_read_input_tokens": 0, "requests": 0}

    def event(self, agent: str, message: str) -> None:
        self._on_event(agent, message)

    # ------------------------------------------------------------------ request

    def _request(
        self,
        *,
        system: str,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]],
        effort: str,
        output_model: type[BaseModel] | None,
    ):
        output_config: dict[str, Any] = {"effort": effort}
        if output_model is not None:
            output_config["format"] = {"type": "json_schema", "schema": transform_schema(output_model)}

        kwargs: dict[str, Any] = dict(
            model=self.settings.model,
            max_tokens=self.settings.max_tokens,
            # Stable per-role prompt first, cached; conversation tail auto-cached.
            system=[{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
            messages=messages,
            thinking={"type": "adaptive"},
            output_config=output_config,
            cache_control={"type": "ephemeral"},
        )
        if tools:
            kwargs["tools"] = tools
        betas: list[str] = []
        if self.settings.use_server_fallbacks:
            # Re-run a safety-declined request on Anthropic's recommended fallback model.
            betas.append("server-side-fallback-2026-07-01")
            kwargs["fallbacks"] = "default"
        if betas:
            kwargs["betas"] = betas

        with self.client.beta.messages.stream(**kwargs) as stream:
            response = stream.get_final_message()

        with self._usage_lock:
            u = response.usage
            self.usage["requests"] += 1
            self.usage["input_tokens"] += u.input_tokens or 0
            self.usage["output_tokens"] += u.output_tokens or 0
            self.usage["cache_read_input_tokens"] += getattr(u, "cache_read_input_tokens", 0) or 0
        return response

    # ------------------------------------------------------------------ loop

    def run(
        self,
        *,
        agent: str,
        role: str,
        system: str,
        prompt: str,
        output_model: type[T] | None = None,
        client_tools: list[ClientTool] | None = None,
        server_tools: list[dict[str, Any]] | None = None,
        context: AgentContext | None = None,
    ) -> tuple[T | str, AgentContext]:
        """Run one agent to completion. Returns the parsed output (or final text) and its context."""
        client_tools = list(client_tools or [])
        ctx = context or AgentContext(agent=agent, task_id="")
        submitted: list[BaseModel] = []
        submit_mode = output_model is not None and bool(client_tools or server_tools)
        if submit_mode:
            def submit(result: BaseModel, _ctx: AgentContext) -> str:
                submitted.append(result)
                return "Submitted."
            client_tools.append(ClientTool(
                name=SUBMIT_TOOL,
                description="Submit your final result. Call this exactly once, when your work is complete.",
                input_model=output_model, handler=submit,
            ))
            prompt += f"\n\nWhen your work is complete, call {SUBMIT_TOOL} with your final result."
        handlers = {t.name: t for t in client_tools}
        tools = [*(server_tools or []), *(t.definition() for t in client_tools)]
        effort = self.settings.effort.get(role, "high")
        response_format = None if submit_mode else output_model
        messages: list[dict[str, Any]] = [{"role": "user", "content": prompt}]
        nudged = False

        for turn in range(self.settings.max_agent_turns + 1):
            if turn == self.settings.max_agent_turns:
                # Out of turns: ask for the final answer with what has been gathered.
                final = (f"call {SUBMIT_TOOL} now with" if submit_mode else "give") + " your final answer"
                messages.append({
                    "role": "user",
                    "content": f"You have reached your tool-call budget. Do not research further; "
                               f"{final} based on what you have.",
                })
            response = self._request(
                system=system, messages=messages, tools=tools, effort=effort, output_model=response_format
            )
            messages.append({"role": "assistant", "content": response.content})
            self._observe(agent, ctx, response.content)

            if response.stop_reason == "refusal":
                d = response.stop_details
                raise AgentRefusal(agent, getattr(d, "category", None), getattr(d, "explanation", None))
            if response.stop_reason == "max_tokens":
                raise AgentError(f"{agent} hit max_tokens ({self.settings.max_tokens})")
            if response.stop_reason == "pause_turn":
                continue  # server tool paused mid-turn; re-send to resume

            tool_uses = [b for b in response.content if b.type == "tool_use"]
            if turn >= self.settings.max_agent_turns:  # out of budget: only a submit is honoured
                tool_uses = [b for b in tool_uses if b.name == SUBMIT_TOOL]
            if tool_uses:
                messages.append({
                    "role": "user",
                    "content": [self._execute(agent, handlers, block, ctx) for block in tool_uses],
                })
                if submitted:
                    return submitted[-1], ctx  # type: ignore[return-value]
                if turn < self.settings.max_agent_turns:
                    continue

            if submit_mode:
                if nudged or turn >= self.settings.max_agent_turns:
                    raise AgentError(f"{agent} finished without calling {SUBMIT_TOOL}")
                nudged = True
                messages.append({"role": "user", "content": f"Call {SUBMIT_TOOL} with your final result."})
                continue

            text = "".join(b.text for b in response.content if b.type == "text").strip()
            if output_model is None:
                return text, ctx
            try:
                return output_model.model_validate_json(text), ctx
            except ValidationError as e:
                raise AgentError(f"{agent} returned output that failed schema validation: {e}") from e

        raise AgentError(f"{agent} did not finish within {self.settings.max_agent_turns} turns")

    def _execute(self, agent: str, handlers: dict[str, ClientTool], block, ctx: AgentContext) -> dict[str, Any]:
        tool = handlers.get(block.name)
        if tool is None:
            return _tool_error(block.id, f"Unknown tool {block.name!r}")
        raw = block.input
        if isinstance(raw, str):  # eager streaming may hand back unparsed JSON
            try:
                raw = json.loads(raw)
            except json.JSONDecodeError:
                return _tool_error(block.id, "INVALID_JSON: tool input was not valid JSON; resend the call.")
        try:
            args = tool.input_model.model_validate(raw)
        except ValidationError as e:
            return _tool_error(block.id, f"Invalid input for {block.name}: {e}")
        try:
            result = tool.handler(args, ctx)
        except Exception as e:  # tool failures go back to the model, not up the stack
            self.event(agent, f"tool {block.name} failed: {e}")
            return _tool_error(block.id, f"{type(e).__name__}: {e}")
        return {"type": "tool_result", "tool_use_id": block.id, "content": result}

    def _observe(self, agent: str, ctx: AgentContext, content) -> None:
        """Log progress and remember which URLs server tools actually surfaced."""
        for b in content:
            if b.type == "server_tool_use":
                inp = b.input if isinstance(b.input, dict) else {}
                detail = inp.get("query") or inp.get("url") or ""
                self.event(agent, f"{b.name}: {str(detail)[:120]}")
            elif b.type == "tool_use":
                self.event(agent, f"{b.name}")
            elif b.type == "web_search_tool_result" and isinstance(b.content, list):
                for r in b.content:
                    if getattr(r, "url", None):
                        ctx.seen_urls.add(normalize_url(r.url))
            elif b.type == "web_fetch_tool_result" and getattr(b.content, "type", "") == "web_fetch_result":
                url = normalize_url(b.content.url)
                ctx.seen_urls.add(url)
                source = getattr(getattr(b.content, "content", None), "source", None)
                if getattr(source, "type", "") == "text":
                    ctx.fetched_text[url] = normalize_text(source.data)
            elif b.type == "fallback":
                self.event(agent, f"request continued on fallback model {b.to.model}")


def _tool_error(tool_use_id: str, message: str) -> dict[str, Any]:
    return {"type": "tool_result", "tool_use_id": tool_use_id, "content": message, "is_error": True}
