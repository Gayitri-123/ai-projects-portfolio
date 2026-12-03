import csv
import io
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import require_api_key
from app.db.session import get_db
from app.db import crud
from app.db.schemas import RunCreate, RunOut, RunBatchCreate
from app.llm.client import generate
from app.llm.pricing import estimate_cost
from app.llm.guardrails import basic_input_guard

router = APIRouter(prefix="/runs", tags=["runs"])

@router.post("", response_model=RunOut, dependencies=[Depends(require_api_key)])
def create_run(payload: RunCreate, db: Session = Depends(get_db)):
    basic_input_guard(payload.user_prompt)

    system_prompt = ""
    model = payload.model or settings.DEFAULT_MODEL

    if payload.experiment_id:
        exp = crud.get_experiment(db, payload.experiment_id)
        if not exp:
            raise HTTPException(status_code=404, detail="Experiment not found")
        system_prompt = exp.system_prompt
        if not payload.model:
            model = exp.default_model

    result = generate(
        system_prompt=system_prompt,
        user_prompt=payload.user_prompt,
        model=model,
        temperature=payload.temperature,
        top_p=payload.top_p,
        max_tokens=payload.max_tokens,
    )

    cost = estimate_cost(model, result["total_tokens"])

    return crud.create_run(
        db,
        experiment_id=payload.experiment_id,
        user_prompt=payload.user_prompt,
        model=model,
        temperature=payload.temperature,
        top_p=payload.top_p,
        max_tokens=payload.max_tokens,
        response_text=result["text"],
        finish_reason=result["finish_reason"],
        prompt_tokens=result["prompt_tokens"],
        completion_tokens=result["completion_tokens"],
        total_tokens=result["total_tokens"],
        latency_ms=result["latency_ms"],
        estimated_cost_usd=cost,
    )

@router.post("/batch", response_model=list[RunOut], dependencies=[Depends(require_api_key)])
def create_runs_batch(payload: RunBatchCreate, db: Session = Depends(get_db)):
    system_prompt = ""
    model = payload.model or settings.DEFAULT_MODEL

    if payload.experiment_id:
        exp = crud.get_experiment(db, payload.experiment_id)
        if not exp:
            raise HTTPException(status_code=404, detail="Experiment not found")
        system_prompt = exp.system_prompt
        if not payload.model:
            model = exp.default_model

    results = []
    for p in payload.prompts:
        basic_input_guard(p)

        r = generate(
            system_prompt=system_prompt,
            user_prompt=p,
            model=model,
            temperature=payload.temperature,
            top_p=payload.top_p,
            max_tokens=payload.max_tokens,
        )
        cost = estimate_cost(model, r["total_tokens"])

        saved = crud.create_run(
            db,
            experiment_id=payload.experiment_id,
            user_prompt=p,
            model=model,
            temperature=payload.temperature,
            top_p=payload.top_p,
            max_tokens=payload.max_tokens,
            response_text=r["text"],
            finish_reason=r["finish_reason"],
            prompt_tokens=r["prompt_tokens"],
            completion_tokens=r["completion_tokens"],
            total_tokens=r["total_tokens"],
            latency_ms=r["latency_ms"],
            estimated_cost_usd=cost,
        )
        results.append(saved)

    return results

@router.get("/{run_id}", response_model=RunOut, dependencies=[Depends(require_api_key)])
def get_run(run_id: int, db: Session = Depends(get_db)):
    run = crud.get_run(db, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return run

@router.get("/export/experiment/{exp_id}", dependencies=[Depends(require_api_key)])
def export_experiment_runs(exp_id: int, format: str = "csv", limit: int = 500, db: Session = Depends(get_db)):
    runs = crud.list_runs_for_experiment(db, exp_id, limit=limit)
    if format.lower() != "csv":
        raise HTTPException(status_code=400, detail="Only csv supported in MVP")

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "run_id","experiment_id","model","temperature","top_p","max_tokens",
        "user_prompt","response_text","finish_reason",
        "prompt_tokens","completion_tokens","total_tokens","latency_ms","estimated_cost_usd","created_at"
    ])

    for r in runs:
        writer.writerow([
            r.id, r.experiment_id, r.model, r.temperature, r.top_p, r.max_tokens,
            r.user_prompt, r.response_text, r.finish_reason,
            r.prompt_tokens, r.completion_tokens, r.total_tokens, r.latency_ms, r.estimated_cost_usd, r.created_at
        ])

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=experiment_{exp_id}_runs.csv"}
    )
