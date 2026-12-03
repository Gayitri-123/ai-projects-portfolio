from datetime import datetime, timezone

from app.database import SessionLocal
from app.models.database_models import TestRun as DBTestRun
from app.services.masking_service import mask_sensitive_dict, mask_sensitive_value
from app.services.report_service import generate_html_report


def test_masking_sensitive_values() -> None:
    assert mask_sensitive_value("secret123") != "secret123"
    masked = mask_sensitive_dict({"password": "abc123", "username": "john"})
    assert masked["password"] != "abc123"
    assert masked["username"] == "john"


def test_report_generation() -> None:
    db = SessionLocal()
    run = DBTestRun(
        url="https://example.com",
        instruction="login test",
        status="completed",
        started_at=datetime.now(timezone.utc),
        completed_at=datetime.now(timezone.utc),
        total_steps=1,
        passed_steps=1,
        failed_steps=0,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    path = generate_html_report(db, run)
    assert path.exists()

    db.delete(run)
    db.commit()
    db.close()
