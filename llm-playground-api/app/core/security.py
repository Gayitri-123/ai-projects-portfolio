from fastapi import Header, HTTPException
from app.core.config import settings

def require_api_key(x_api_key: str = Header(default="")):
    """
    Simple API Key auth for MVP.
    Set PLAYGROUND_API_KEY in .env to enable.
    If empty, auth is disabled (dev mode).
    """
    api_key = getattr(settings, "PLAYGROUND_API_KEY", "") or ""
    if not api_key:
        return True  # dev mode

    if x_api_key != api_key:
        raise HTTPException(status_code=401, detail="Invalid API key")
    return True
