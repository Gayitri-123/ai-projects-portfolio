from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import Base, engine, get_db
from app.db import models
from app.db.schemas import ExperimentCreate, ExperimentOut, RunCreate, RunOut
from app.llm.client import generate
from app.llm.pricing import estimate_cost

Base.metadata.create_all(bind=engine)

app = FastAPI(title="LLM Playground API")

@app.post("/experiments", response_model=ExperimentOut)
def create_experiment(payload: ExperimentCreate, db: Session = Depends(get_db)):
    exp = models.Experiment(
        name=payload.name,
        system_prompt=payload.system_prompt,
        default_model=payload.default_model,
    )
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return exp

@app.get("/experiments", response_model=list[ExperimentOut])
def list_experiments(db: Session = Depends(get_db)):
    return db.query(models.Experiment).order_by(models.Experiment.id.desc()).all()

@app.post("/runs", response_model=RunOut)
def create_run(payload: RunCreate, db: Session = Depends(get_db)):
    system_prompt = ""
    model = payload.model or settings.DEFAULT_MODEL

    if payload.experiment_id:
        exp = db.query(models.Experiment).filter(models.Experiment.id == payload.experiment_id).first()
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

    run = models.Run(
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
    db.add(run)
    db.commit()
    db.refresh(run)
    return run
