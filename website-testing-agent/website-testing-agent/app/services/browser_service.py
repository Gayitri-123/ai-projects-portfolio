import asyncio
import time
from collections.abc import Callable
from datetime import datetime, timezone
from typing import Any

from playwright.async_api import Page, async_playwright
from sqlalchemy.orm import Session

from app.config import get_settings
from app.exceptions import BrowserLaunchException, NavigationException, TestRunTimeoutException
from app.models.database_models import ConsoleError, NetworkFailure, TestRun
from app.services.accessibility_service import run_basic_accessibility_checks
from app.services.link_checker import check_broken_links, normalize_links
from app.services.performance_service import collect_performance_metrics
from app.services.screenshot_service import safe_screenshot_path

settings = get_settings()


async def run_website_scan(
    db: Session,
    run: TestRun,
    emit_progress: Callable[[str, str, dict[str, Any] | None], None] | None = None,
) -> dict[str, Any]:
    started = time.perf_counter()
    console_errors: list[dict[str, Any]] = []
    failed_requests: list[dict[str, Any]] = []

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=settings.headless)
            context = await browser.new_context(ignore_https_errors=False)
            page = await context.new_page()
            page.set_default_timeout(settings.browser_timeout_ms)

            page.on(
                "console",
                lambda msg: console_errors.append({"message": msg.text, "source": msg.type})
                if msg.type == "error"
                else None,
            )
            page.on(
                "requestfailed",
                lambda req: failed_requests.append(
                    {
                        "url": req.url,
                        "method": req.method,
                        "failure_text": str(req.failure) if req.failure else "Unknown",
                    }
                ),
            )

            if emit_progress:
                emit_progress("browser_started", run.id, {"message": "Browser launched"})

            nav_response = await page.goto(run.url, wait_until="domcontentloaded")
            if nav_response is None:
                raise NavigationException("Navigation returned no response")

            if emit_progress:
                emit_progress("page_opened", run.id, {"message": "Page opened"})

            title = await page.title()
            links = await page.eval_on_selector_all("a[href]", "els => els.map(e => e.getAttribute('href'))")
            button_count = await page.locator("button").count()
            form_count = await page.locator("form").count()
            input_count = await page.locator("input, textarea, select").count()

            normalized = normalize_links(run.url, links)
            broken = await check_broken_links(normalized, settings.max_links_to_check)

            performance = await collect_performance_metrics(page)
            accessibility = await run_basic_accessibility_checks(page)

            screenshot_path = safe_screenshot_path(settings.screenshots_dir, run.id, "scan_full")
            await page.screenshot(path=str(screenshot_path), full_page=True)

            for err in console_errors:
                db.add(ConsoleError(test_run_id=run.id, message=err["message"], source=err.get("source")))

            for req in failed_requests:
                db.add(
                    NetworkFailure(
                        test_run_id=run.id,
                        url=req["url"],
                        method=req.get("method"),
                        failure_text=req.get("failure_text", "Unknown"),
                    )
                )

            run.page_title = title
            run.http_status = nav_response.status
            run.page_load_time = round(time.perf_counter() - started, 3)
            run.screenshot_path = str(screenshot_path)
            run.completed_at = datetime.now(timezone.utc)
            run.duration_seconds = run.page_load_time
            run.status = "scan_completed"
            db.commit()

            result = {
                "run_id": run.id,
                "url": run.url,
                "page_title": title,
                "http_status": nav_response.status,
                "page_load_time": run.page_load_time,
                "link_count": len(normalized),
                "button_count": button_count,
                "form_count": form_count,
                "input_count": input_count,
                "screenshot_path": str(screenshot_path.name),
                "broken_links": broken,
                "console_errors": console_errors,
                "failed_requests": failed_requests,
                "performance": performance,
                "accessibility_warnings": accessibility,
            }
            await context.close()
            await browser.close()
            if emit_progress:
                emit_progress("scan_completed", run.id, {"link_count": len(normalized)})
            return result
    except asyncio.TimeoutError as exc:
        raise TestRunTimeoutException("Website scan timed out") from exc
    except Exception as exc:  # noqa: BLE001
        raise BrowserLaunchException(str(exc)) from exc
