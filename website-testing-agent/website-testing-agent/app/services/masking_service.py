import re
from collections.abc import Mapping

SENSITIVE_KEYS = {"password", "pass", "token", "api_key", "authorization", "cookie", "secret"}


def mask_sensitive_value(value: str, keep: int = 2) -> str:
    if not value:
        return value
    if len(value) <= keep:
        return "*" * len(value)
    return f"{'*' * (len(value) - keep)}{value[-keep:]}"


def mask_sensitive_dict(data: Mapping[str, str]) -> dict[str, str]:
    masked: dict[str, str] = {}
    for key, value in data.items():
        if any(token in key.lower() for token in SENSITIVE_KEYS):
            masked[key] = mask_sensitive_value(value)
        else:
            masked[key] = value
    return masked


def mask_sensitive_text(text: str) -> str:
    patterns = [
        r"(?i)(password\s*[:=]\s*)([^\s]+)",
        r"(?i)(api[_-]?key\s*[:=]\s*)([^\s]+)",
        r"(?i)(token\s*[:=]\s*)([^\s]+)",
        r"(?i)(authorization\s*[:=]\s*)([^\s]+)",
    ]
    masked = text
    for pattern in patterns:
        masked = re.sub(pattern, lambda m: f"{m.group(1)}***", masked)
    return masked
