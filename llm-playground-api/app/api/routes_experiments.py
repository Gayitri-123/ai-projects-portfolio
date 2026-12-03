from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.security import require_api_key
from app.db.session import get_db
from app.db.schemas import ExperimentCreate, ExperimentOut, RunOut
from app.db import crud

router = APIRouter(prefix="/experiments", tags=["experiments"])

@router.post("", response_model=ExperimentOut, dependencies=[Depends(require_api_key)])
def create_experiment(payload: ExperimentCreate, db: Session = Depends(get_db)):
    return crud.create_experiment(db, payload.name, payload.system_prompt, payload.default_model)

@router.get("", response_model=list[ExperimentOut], dependencies=[Depends(require_api_key)])
def list_experiments(db: Session = Depends(get_db)):
    return crud.list_experiments(db)

@router.get("/{exp_id}", response_model=ExperimentOut, dependencies=[Depends(require_api_key)])
def get_experiment(exp_id: int, db: Session = Depends(get_db)):
    return crud.get_experiment(db, exp_id)

@router.get("/{exp_id}/runs", response_model=list[RunOut], dependencies=[Depends(require_api_key)])
def list_runs(exp_id: int, limit: int = 100, db: Session = Depends(get_db)):
    return crud.list_runs_for_experiment(db, exp_id, limit=limit)
