from collections.abc import Iterable
from urllib.parse import urljoin, urlparse

import httpx


def normalize_links(base_url: str, hrefs: Iterable[str], include_external: bool = False) -> list[str]:
    parsed_base = urlparse(base_url)
    results: list[str] = []
    seen: set[str] = set()

    for href in hrefs:
        if not href:
            continue
        h = href.strip()
        if h.startswith(("#", "mailto:", "tel:", "javascript:")):
            continue
        absolute = urljoin(base_url, h)
        parsed = urlparse(absolute)
        if parsed.scheme not in {"http", "https"}:
            continue
        if not include_external and parsed.netloc != parsed_base.netloc:
            continue
        if absolute not in seen:
            seen.add(absolute)
            results.append(absolute)
    return results


async def check_broken_links(
    links: list[str], max_links: int, timeout_seconds: float = 6.0, retries: int = 1
) -> list[dict[str, str | int | None]]:
    broken: list[dict[str, str | int | None]] = []
    subset = links[:max_links]

    async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=True) as client:
        for link in subset:
            status_code: int | None = None
            last_error: str | None = None
            for _ in range(retries + 1):
                try:
                    response = await client.head(link)
                    status_code = response.status_code
                    if status_code in {405, 501}:
                        response = await client.get(link)
                        status_code = response.status_code
                    if status_code >= 400:
                        broken.append(
                            {
                                "url": link,
                                "status_code": status_code,
                                "error_message": f"HTTP {status_code}",
                            }
                        )
                    break
                except Exception as exc:  # noqa: BLE001
                    last_error = str(exc)
            if status_code is None and last_error:
                broken.append({"url": link, "status_code": None, "error_message": last_error})

    return broken
