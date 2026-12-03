import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from jsonschema import validate, ValidationError

from app.core.security import require_api_key
from app.db.session import get_db
from app.db import crud
from app.db.schemas import CompareRequest, JsonValidateRequest

router = APIRouter(prefix="/eval", tags=["eval"])

@router.post("/compare", dependencies=[Depends(require_api_key)])
def compare_runs(payload: CompareRequest, db: Session = Depends(get_db)):
    a = crud.get_run(db, payload.run_id_a)
    b = crud.get_run(db, payload.run_id_b)
    if not a or not b:
        raise HTTPException(status_code=404, detail="One or both runs not found")

    # MVP comparison: simple metrics
    return {
        "run_a": {"id": a.id, "tokens": a.total_tokens, "latency_ms": a.latency_ms, "cost": a.estimated_cost_usd},
        "run_b": {"id": b.id, "tokens": b.total_tokens, "latency_ms": b.latency_ms, "cost": b.estimated_cost_usd},
        "diff": {
            "tokens": a.total_tokens - b.total_tokens,
            "latency_ms": a.latency_ms - b.latency_ms,
            "cost": round(a.estimated_cost_usd - b.estimated_cost_usd, 6),
        }
    }

@router.post("/json", dependencies=[Depends(require_api_key)])
def validate_json(payload: JsonValidateRequest):
    try:
        obj = json.loads(payload.text)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON text")

    try:
        validate(instance=obj, schema=payload.schema)
        return {"valid": True}
    except ValidationError as e:
        return {"valid": False, "error": str(e)}
