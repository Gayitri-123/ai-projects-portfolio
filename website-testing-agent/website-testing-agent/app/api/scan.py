from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.agents.analyzer_agent import analyze_website
from app.api.progress import broker
from app.database import get_db
from app.exceptions import InvalidURLException, UnsafeURLException
from app.models.database_models import TestRun
from app.models.schemas import ScanRequest, ScanResponse
from app.services.url_security import validate_and_secure_url

router = APIRouter(prefix="/api", tags=["scan"])


@router.post("/scan", response_model=ScanResponse)
async def scan_website(request: ScanRequest, db: Session = Depends(get_db)) -> ScanResponse:
    try:
        safe_url = validate_and_secure_url(str(request.url))
    except (InvalidURLException, UnsafeURLException) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    run = TestRun(url=safe_url, instruction="", status="scan_started", started_at=datetime.now(timezone.utc))
    db.add(run)
    db.commit()
    db.refresh(run)

    broker.emit("run_started", run.id, {"mode": "scan"})

    result = await analyze_website(db, run, broker.emit)
    return ScanResponse(**result)
