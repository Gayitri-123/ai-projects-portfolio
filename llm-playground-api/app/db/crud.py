from sqlalchemy.orm import Session
from app.db import models

def create_experiment(db: Session, name: str, system_prompt: str, default_model: str):
    exp = models.Experiment(name=name, system_prompt=system_prompt or "", default_model=default_model)
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return exp

def list_experiments(db: Session):
    return db.query(models.Experiment).order_by(models.Experiment.id.desc()).all()

def get_experiment(db: Session, exp_id: int):
    return db.query(models.Experiment).filter(models.Experiment.id == exp_id).first()

def create_run(db: Session, **kwargs):
    run = models.Run(**kwargs)
    db.add(run)
    db.commit()
    db.refresh(run)
    return run

def get_run(db: Session, run_id: int):
    return db.query(models.Run).filter(models.Run.id == run_id).first()

def list_runs_for_experiment(db: Session, exp_id: int, limit: int = 100):
    return (
        db.query(models.Run)
        .filter(models.Run.experiment_id == exp_id)
        .order_by(models.Run.id.desc())
        .limit(limit)
        .all()
    )
