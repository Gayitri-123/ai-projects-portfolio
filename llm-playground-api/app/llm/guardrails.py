import re

BANNED_PATTERNS = [
    r"(?i)\bpassword\b",
    r"(?i)\bapi[_-]?key\b",
    r"(?i)\bsecret\b",
]

def basic_input_guard(user_prompt: str) -> None:
    """
    Simple MVP guardrails: blocks obvious sensitive prompts.
    Extend later with policy rules.
    """
    text = (user_prompt or "").strip()
    if not text:
        raise ValueError("Prompt cannot be empty")

    for pat in BANNED_PATTERNS:
        if re.search(pat, text):
            raise ValueError("Prompt contains sensitive terms. Please rephrase.")
