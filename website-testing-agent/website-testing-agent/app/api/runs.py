from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.agents.executor_agent import execute_test_steps
from app.agents.planner_agent import generate_plan
from app.api.progress import broker
from app.database import get_db
from app.models.database_models import TestRun
from app.models.schemas import RunRequest, TestRunOut
from app.services.report_service import generate_html_report
from app.services.url_security import validate_and_secure_url

router = APIRouter(prefix="/api", tags=["runs"])


@router.post("/run")
async def run_test(request: RunRequest, db: Session = Depends(get_db)) -> dict:
    safe_url = validate_and_secure_url(str(request.url))
    run = TestRun(url=safe_url, instruction=request.instruction, status="run_started", started_at=datetime.now(timezone.utc))
    db.add(run)
    db.commit()
    db.refresh(run)

    broker.emit("run_started", run.id, {"mode": "full"})

    if request.steps:
        steps = request.steps
        source = "manual"
    else:
        steps, source = await generate_plan(request.instruction, safe_url)
        broker.emit("plan_generated", run.id, {"source": source, "step_count": len(steps)})

    result = await execute_test_steps(
        db,
        run,
        steps,
        request.credentials,
        request.stop_on_failure,
        broker.emit,
    )

    report_path = generate_html_report(db, run)
    broker.emit("report_generated", run.id, {"report": report_path.name})

    return {**result, "report_path": str(report_path.name)}


@router.get("/runs", response_model=list[TestRunOut])
def list_runs(db: Session = Depends(get_db)) -> list[TestRunOut]:
    runs = db.query(TestRun).order_by(desc(TestRun.created_at)).all()
    return [TestRunOut.model_validate(run, from_attributes=True) for run in runs]


@router.get("/runs/{run_id}", response_model=TestRunOut)
def get_run(run_id: str, db: Session = Depends(get_db)) -> TestRunOut:
    run = db.get(TestRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return TestRunOut.model_validate(run, from_attributes=True)


@router.post("/runs/{run_id}/rerun")
async def rerun_test(run_id: str, db: Session = Depends(get_db)) -> dict:
    previous = db.get(TestRun, run_id)
    if not previous:
        raise HTTPException(status_code=404, detail="Run not found")

    new_run = TestRun(
        url=previous.url,
        instruction=previous.instruction,
        status="run_started",
        started_at=datetime.now(timezone.utc),
    )
    db.add(new_run)
    db.commit()
    db.refresh(new_run)

    steps, source = await generate_plan(previous.instruction, previous.url)
    broker.emit("plan_generated", new_run.id, {"source": source, "step_count": len(steps)})

    result = await execute_test_steps(db, new_run, steps, {}, True, broker.emit)
    report_path = generate_html_report(db, new_run)
    broker.emit("report_generated", new_run.id, {"report": report_path.name})

    return {**result, "report_path": report_path.name}


@router.delete("/runs/{run_id}")
def delete_run(run_id: str, db: Session = Depends(get_db)) -> dict:
    run = db.get(TestRun, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    db.delete(run)
    db.commit()
    return {"message": "Deleted", "run_id": run_id}
