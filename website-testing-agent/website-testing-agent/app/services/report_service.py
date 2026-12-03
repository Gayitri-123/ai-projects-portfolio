from datetime import datetime, timezone
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape
from sqlalchemy.orm import Session

from app.config import get_settings
from app.exceptions import ReportGenerationException
from app.models.database_models import TestRun
from app.services.masking_service import mask_sensitive_text


def _env() -> Environment:
    return Environment(
        loader=FileSystemLoader("app/templates"),
        autoescape=select_autoescape(["html", "xml"]),
    )


def generate_html_report(db: Session, run: TestRun) -> Path:
    settings = get_settings()
    try:
        settings.reports_dir.mkdir(parents=True, exist_ok=True)
        template = _env().get_template("report.html")
        pass_percentage = 0.0
        if run.total_steps:
            pass_percentage = round((run.passed_steps / run.total_steps) * 100, 2)

        html = template.render(
            run=run,
            generated_at=datetime.now(timezone.utc),
            pass_percentage=pass_percentage,
            console_errors=run.console_errors,
            network_failures=run.network_failures,
            broken_links=run.broken_links,
            step_results=run.step_results,
            mask_sensitive_text=mask_sensitive_text,
            suggestions=[
                "Use stable selectors (data-testid) for flaky steps.",
                "Increase wait conditions for dynamic page states.",
                "Review console/network errors for frontend/backend issues.",
            ],
        )
        report_path = settings.reports_dir / f"{run.id}.html"
        report_path.write_text(html, encoding="utf-8")
        run.report_path = str(report_path)
        db.commit()
        return report_path
    except Exception as exc:  # noqa: BLE001
        raise ReportGenerationException(str(exc)) from exc
