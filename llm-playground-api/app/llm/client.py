import time
from openai import OpenAI
from app.core.config import settings

client = OpenAI(api_key=settings.OPENAI_API_KEY)

def generate(system_prompt: str, user_prompt: str, model: str, temperature: float, top_p: float, max_tokens: int):
    start = time.perf_counter()

    resp = client.chat.completions.create(
        model=model,
        temperature=temperature,
        top_p=top_p,
        max_tokens=max_tokens,
        messages=[
            {"role": "system", "content": system_prompt or ""},
            {"role": "user", "content": user_prompt},
        ],
    )

    latency_ms = int((time.perf_counter() - start) * 1000)

    choice = resp.choices[0]
    text = choice.message.content or ""
    finish_reason = choice.finish_reason or ""

    usage = getattr(resp, "usage", None)
    prompt_tokens = getattr(usage, "prompt_tokens", 0) if usage else 0
    completion_tokens = getattr(usage, "completion_tokens", 0) if usage else 0
    total_tokens = getattr(usage, "total_tokens", prompt_tokens + completion_tokens) if usage else (prompt_tokens + completion_tokens)

    return {
        "text": text,
        "finish_reason": finish_reason,
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": total_tokens,
        "latency_ms": latency_ms,
    }
