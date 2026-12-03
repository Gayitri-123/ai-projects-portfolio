from typing import Any

from sqlalchemy.orm import Session

from app.models.database_models import BrokenLink, TestRun
from app.services.browser_service import run_website_scan


async def analyze_website(db: Session, run: TestRun, emit_progress=None) -> dict[str, Any]:
    """Run full website scan and persist broken links."""
    result = await run_website_scan(db, run, emit_progress)
    for item in result["broken_links"]:
        db.add(
            BrokenLink(
                test_run_id=run.id,
                url=str(item.get("url")),
                status_code=item.get("status_code"),
                error_message=item.get("error_message"),
            )
        )
    db.commit()
    return result
