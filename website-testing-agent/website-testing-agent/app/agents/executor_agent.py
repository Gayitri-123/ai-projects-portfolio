import time
from datetime import datetime, timezone
from typing import Any

from playwright.async_api import async_playwright
from sqlalchemy.orm import Session

from app.config import get_settings
from app.context import run_id_var, step_var
from app.exceptions import StepExecutionException, TestRunTimeoutException
from app.models.database_models import TestRun, TestStepResult
from app.models.schemas import StepSchema
from app.services.locator_service import (
    find_clickable_element,
    find_input_element,
    find_select_element,
    verify_element_exists,
    verify_text_exists,
)
from app.services.masking_service import mask_sensitive_dict, mask_sensitive_value
from app.services.screenshot_service import safe_screenshot_path

settings = get_settings()


async def _execute_step(page, step: StepSchema, credentials: dict[str, str]) -> None:
    action = step.action
    target = step.target
    value = step.value or ""

    for key, val in credentials.items():
        placeholder = f"{{{{{key}}}}}"
        if placeholder in value:
            value = value.replace(placeholder, val)

    if action == "open":
        await page.goto(value or target)
    elif action == "click":
        if "first result" in target.lower():
            await page.locator("a,button").first.click()
        else:
            element = await find_clickable_element(page, target)
            await element.click()
    elif action == "fill":
        element = await find_input_element(page, target)
        await element.fill(value)
    elif action == "select":
        element = await find_select_element(page, target)
        await element.select_option(value)
    elif action == "check":
        element = await find_clickable_element(page, target)
        await element.check()
    elif action == "uncheck":
        element = await find_clickable_element(page, target)
        await element.uncheck()
    elif action == "press":
        await page.keyboard.press(value or "Enter")
    elif action == "wait":
        timeout_ms = int(value or "1000")
        await page.wait_for_timeout(timeout_ms)
    elif action == "verify_text":
        if not await verify_text_exists(page, target):
            raise StepExecutionException(f"Text not found: {target}")
    elif action == "verify_url":
        if target not in page.url:
            raise StepExecutionException(f"URL verification failed: {target} not in {page.url}")
    elif action == "verify_element":
        if not await verify_element_exists(page, target):
            raise StepExecutionException(f"Element not found: {target}")
    elif action == "screenshot":
        return
    else:
        raise StepExecutionException(f"Unsupported action: {action}")


async def execute_test_steps(
    db: Session,
    run: TestRun,
    steps: list[StepSchema],
    credentials: dict[str, str],
    stop_on_failure: bool,
    emit_progress,
) -> dict[str, Any]:
    if len(steps) > settings.max_test_steps:
        raise StepExecutionException(f"Step count exceeds max of {settings.max_test_steps}")

    credentials = dict(credentials)
    masked_credentials = mask_sensitive_dict(credentials)
    start = time.perf_counter()
    run_token = run_id_var.set(run.id)
    run.started_at = datetime.now(timezone.utc)
    run.status = "running"
    run.total_steps = len(steps)
    db.commit()

    passed = 0
    failed = 0

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=settings.headless)
        context = await browser.new_context()
        page = await context.new_page()
        page.set_default_timeout(settings.browser_timeout_ms)

        emit_progress("browser_started", run.id, {"message": "Browser launched for test run"})

        try:
            for index, step in enumerate(steps, start=1):
                step_token = step_var.set(str(index))
                elapsed = time.perf_counter() - start
                if elapsed > settings.max_run_duration_seconds:
                    raise TestRunTimeoutException("Maximum execution duration exceeded")

                emit_progress("step_started", run.id, {"step_number": index, "action": step.action, "target": step.target})
                step_start = time.perf_counter()
                screenshot_path: str | None = None
                error_message: str | None = None
                status = "passed"

                try:
                    await _execute_step(page, step, credentials)
                    if settings.screenshot_on_every_step or step.action == "screenshot":
                        shot = safe_screenshot_path(settings.screenshots_dir, run.id, f"step_{index}")
                        await page.screenshot(path=str(shot), full_page=False)
                        screenshot_path = str(shot)
                        emit_progress("screenshot_saved", run.id, {"step_number": index, "screenshot": shot.name})
                    passed += 1
                    emit_progress("step_passed", run.id, {"step_number": index})
                except Exception as exc:  # noqa: BLE001
                    failed += 1
                    status = "failed"
                    error_message = str(exc)
                    shot = safe_screenshot_path(settings.screenshots_dir, run.id, f"failed_step_{index}")
                    await page.screenshot(path=str(shot), full_page=True)
                    screenshot_path = str(shot)
                    emit_progress("step_failed", run.id, {"step_number": index, "error": error_message})
                    emit_progress("screenshot_saved", run.id, {"step_number": index, "screenshot": shot.name})
                    if stop_on_failure:
                        run.status = "failed"

                db.add(
                    TestStepResult(
                        test_run_id=run.id,
                        step_number=index,
                        action=step.action,
                        target=step.target,
                        value_masked=mask_sensitive_value(step.value or "") if step.value else None,
                        status=status,
                        duration_seconds=round(time.perf_counter() - step_start, 3),
                        error_message=error_message,
                        screenshot_path=screenshot_path,
                    )
                )
                db.commit()

                if status == "failed" and stop_on_failure:
                    step_var.reset(step_token)
                    break
                step_var.reset(step_token)
        finally:
            for key in list(credentials.keys()):
                credentials[key] = ""
            await context.close()
            await browser.close()

    run.completed_at = datetime.now(timezone.utc)
    run.duration_seconds = round(time.perf_counter() - start, 3)
    run.passed_steps = passed
    run.failed_steps = failed
    if run.status != "failed":
        run.status = "completed" if failed == 0 else "completed_with_failures"
    db.commit()

    emit_progress(
        "run_completed",
        run.id,
        {"passed_steps": passed, "failed_steps": failed, "credentials": masked_credentials},
    )
    run_id_var.reset(run_token)

    return {
        "run_id": run.id,
        "status": run.status,
        "total_steps": len(steps),
        "passed_steps": passed,
        "failed_steps": failed,
    }
