from typing import Any

from playwright.async_api import Page


async def collect_performance_metrics(page: Page) -> dict[str, Any]:
    perf = await page.evaluate(
        """
        () => {
            const nav = performance.getEntriesByType('navigation')[0];
            const resources = performance.getEntriesByType('resource');
            const failedResources = resources.filter(r => !r.responseEnd);
            const sortedResources = [...resources]
              .sort((a, b) => (b.transferSize || 0) - (a.transferSize || 0))
              .slice(0, 5)
              .map(r => ({ name: r.name, transferSize: r.transferSize || 0, duration: r.duration }));

            if (!nav) {
              return { available: false };
            }

            return {
              available: true,
              dns_lookup_time: nav.domainLookupEnd - nav.domainLookupStart,
              connection_time: nav.connectEnd - nav.connectStart,
              request_time: nav.responseEnd - nav.requestStart,
              dom_content_loaded_time: nav.domContentLoadedEventEnd - nav.startTime,
              full_load_time: nav.loadEventEnd - nav.startTime,
              resource_count: resources.length,
              total_transfer_size: resources.reduce((sum, r) => sum + (r.transferSize || 0), 0),
              largest_resources: sortedResources,
              failed_resources: failedResources.map(r => r.name),
            };
        }
        """
    )
    return perf
