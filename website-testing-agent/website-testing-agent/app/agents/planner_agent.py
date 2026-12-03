import json
import re
from typing import Any

import httpx
from pydantic import TypeAdapter, ValidationError

from app.config import get_settings
from app.exceptions import PlannerValidationException
from app.models.schemas import StepSchema

settings = get_settings()
step_list_adapter = TypeAdapter(list[StepSchema])


def _rule_based_plan(instruction: str, url: str | None = None) -> list[StepSchema]:
    text = instruction.lower()
    steps: list[dict[str, str | None]] = []

    if url:
        steps.append({"action": "open", "target": "website", "value": url})

    if "login" in text:
        steps.append({"action": "click", "target": "login"})
    if "email" in text:
        steps.append({"action": "fill", "target": "email", "value": "{{email}}"})
    if "username" in text:
        steps.append({"action": "fill", "target": "username", "value": "{{username}}"})
    if "password" in text:
        steps.append({"action": "fill", "target": "password", "value": "{{password}}"})
    if "otp" in text:
        steps.append({"action": "wait", "target": "otp_manual_pause", "value": "120000"})
    if "search" in text:
        steps.append({"action": "fill", "target": "search", "value": "laptop" if "laptop" in text else "{{query}}"})
        steps.append({"action": "click", "target": "search"})
    if "first result" in text:
        steps.append({"action": "click", "target": "first result"})
    if "add to cart" in text or "cart" in text:
        steps.append({"action": "click", "target": "add to cart"})
        steps.append({"action": "verify_text", "target": "cart"})
    if "contact" in text:
        steps.append({"action": "click", "target": "contact"})
        steps.append({"action": "fill", "target": "message", "value": "Automated test message"})
        steps.append({"action": "click", "target": "submit"})
    if "dashboard" in text:
        steps.append({"action": "verify_text", "target": "dashboard"})

    if not steps:
        clauses = re.split(r"[,.;]| and ", instruction)
        for clause in clauses:
            c = clause.strip().lower()
            if not c:
                continue
            if c.startswith("open"):
                steps.append({"action": "click", "target": c.replace("open", "").strip() or "menu"})
            elif c.startswith("click"):
                steps.append({"action": "click", "target": c.replace("click", "").strip()})
            elif c.startswith("enter") or c.startswith("fill"):
                steps.append({"action": "fill", "target": "field", "value": c})
            elif c.startswith("verify"):
                steps.append({"action": "verify_text", "target": c.replace("verify", "").strip()})

    if not steps:
        steps = [{"action": "screenshot", "target": "final"}]

    try:
        return step_list_adapter.validate_python(steps)
    except ValidationError as exc:
        raise PlannerValidationException(str(exc)) from exc


async def _ai_plan(instruction: str, url: str | None = None) -> list[StepSchema]:
    if not settings.openai_api_key:
        raise PlannerValidationException("OpenAI API key is not configured")

    prompt = (
        "Convert the test request into strict JSON array of steps with keys action,target,value. "
        "Allowed actions: open,click,fill,select,check,uncheck,press,wait,verify_text,verify_url,verify_element,screenshot. "
        "No code, no prose, only JSON. "
        f"URL: {url or ''}. Request: {instruction}"
    )

    base_url = settings.openai_base_url.rstrip("/") or "https://api.openai.com/v1"
    model = settings.openai_model or "gpt-4o-mini"

    headers = {"Authorization": f"Bearer {settings.openai_api_key}", "Content-Type": "application/json"}
    payload: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": "Return valid JSON only."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.1,
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(f"{base_url}/chat/completions", headers=headers, json=payload)
        response.raise_for_status()
        data = response.json()

    content = data["choices"][0]["message"]["content"].strip()
    try:
        raw_steps = json.loads(content)
    except json.JSONDecodeError as exc:
        raise PlannerValidationException("AI planner did not return valid JSON") from exc

    try:
        return step_list_adapter.validate_python(raw_steps)
    except ValidationError as exc:
        raise PlannerValidationException(str(exc)) from exc


async def generate_plan(instruction: str, url: str | None = None) -> tuple[list[StepSchema], str]:
    if settings.openai_api_key:
        try:
            steps = await _ai_plan(instruction, url)
            return steps, "ai"
        except Exception:
            pass

    return _rule_based_plan(instruction, url), "rules"
