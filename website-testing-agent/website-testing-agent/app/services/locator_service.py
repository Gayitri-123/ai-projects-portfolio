from typing import Literal

from playwright.async_api import Error as PlaywrightError
from playwright.async_api import Frame, Locator, Page

from app.exceptions import ElementNotFoundException

LocatorKind = Literal["clickable", "input", "select"]


async def _first_visible_enabled(locator: Locator) -> Locator | None:
    count = await locator.count()
    for idx in range(min(count, 5)):
        candidate = locator.nth(idx)
        try:
            if await candidate.is_visible() and await candidate.is_enabled():
                return candidate
        except PlaywrightError:
            continue
    return None


def _target_variants(target: str) -> list[str]:
    t = target.strip()
    return [t, t.lower(), t.title()]


async def _search_in_frame(frame: Frame, target: str, kind: LocatorKind) -> Locator | None:
    variants = [v for v in _target_variants(target) if v]

    for text in variants:
        if kind == "clickable":
            candidates = [
                frame.get_by_role("button", name=text, exact=False),
                frame.get_by_role("link", name=text, exact=False),
                frame.get_by_label(text, exact=False),
                frame.get_by_text(text, exact=False),
                frame.locator(f"[data-testid*='{text}']"),
                frame.locator(f"[name*='{text}']"),
                frame.locator(f"#{text}"),
                frame.locator(text),
                frame.locator(f"xpath=//*[contains(normalize-space(.), '{text}')]"),
            ]
        elif kind == "input":
            candidates = [
                frame.get_by_label(text, exact=False),
                frame.get_by_placeholder(text, exact=False),
                frame.locator(f"input[name*='{text}'], textarea[name*='{text}']"),
                frame.locator(f"input[id*='{text}'], textarea[id*='{text}']"),
                frame.locator(f"[data-testid*='{text}'] input, [data-testid*='{text}'] textarea"),
                frame.locator(f"xpath=//input[contains(@name, '{text}') or contains(@id, '{text}')]"),
            ]
        else:
            candidates = [
                frame.get_by_label(text, exact=False),
                frame.locator(f"select[name*='{text}']"),
                frame.locator(f"select[id*='{text}']"),
                frame.locator(f"[data-testid*='{text}'] select"),
                frame.locator(f"xpath=//select[contains(@name, '{text}') or contains(@id, '{text}')]"),
            ]

        for candidate in candidates:
            matched = await _first_visible_enabled(candidate)
            if matched is not None:
                return matched
    return None


async def find_clickable_element(page: Page, target: str) -> Locator:
    for frame in page.frames:
        located = await _search_in_frame(frame, target, "clickable")
        if located:
            return located
    raise ElementNotFoundException(f"Clickable element not found for target: {target}")


async def find_input_element(page: Page, target: str) -> Locator:
    for frame in page.frames:
        located = await _search_in_frame(frame, target, "input")
        if located:
            return located
    raise ElementNotFoundException(f"Input element not found for target: {target}")


async def find_select_element(page: Page, target: str) -> Locator:
    for frame in page.frames:
        located = await _search_in_frame(frame, target, "select")
        if located:
            return located
    raise ElementNotFoundException(f"Select element not found for target: {target}")


async def verify_element_exists(page: Page, target: str) -> bool:
    try:
        _ = await find_clickable_element(page, target)
        return True
    except ElementNotFoundException:
        try:
            _ = await find_input_element(page, target)
            return True
        except ElementNotFoundException:
            return False


async def verify_text_exists(page: Page, target: str) -> bool:
    try:
        locator = page.get_by_text(target, exact=False)
        return await locator.first.is_visible()
    except PlaywrightError:
        return False
