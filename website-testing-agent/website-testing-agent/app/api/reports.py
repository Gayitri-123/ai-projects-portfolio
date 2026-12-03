from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.database_models import TestRun

router = APIRouter(tags=["reports"])


@router.get("/reports/{run_id}", response_class=HTMLResponse)
def view_report(run_id: str, db: Session = Depends(get_db)) -> str:
    run = db.get(TestRun, run_id)
    if not run or not run.report_path:
        raise HTTPException(status_code=404, detail="Report not found")
    path = Path(run.report_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Report file missing")
    return path.read_text(encoding="utf-8")


@router.get("/reports/{run_id}/download")
def download_report(run_id: str, db: Session = Depends(get_db)) -> FileResponse:
    run = db.get(TestRun, run_id)
    if not run or not run.report_path:
        raise HTTPException(status_code=404, detail="Report not found")
    path = Path(run.report_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Report file missing")
    return FileResponse(path=path, filename=f"report_{run_id}.html", media_type="text/html")


@router.get("/screenshots/{filename}")
def serve_screenshot(filename: str) -> FileResponse:
    if "/" in filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    settings = get_settings()
    path = settings.screenshots_dir / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Screenshot not found")
    return FileResponse(path=path)
