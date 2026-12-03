from typing import Any

from playwright.async_api import Page


async def run_basic_accessibility_checks(page: Page) -> list[dict[str, Any]]:
    checks = await page.evaluate(
        """
        () => {
            const warnings = [];

            if (!document.documentElement.getAttribute('lang')) {
              warnings.push({ code: 'missing_lang', message: 'Page language is missing' });
            }

            if (!document.title || !document.title.trim()) {
              warnings.push({ code: 'missing_title', message: 'Page title is missing' });
            }

            document.querySelectorAll('img').forEach((img, i) => {
              const alt = img.getAttribute('alt');
              if (alt === null || alt.trim() === '') {
                warnings.push({ code: 'img_missing_alt', message: `Image ${i + 1} missing alt text` });
              }
            });

            document.querySelectorAll('input,textarea,select').forEach((el, i) => {
              const id = el.getAttribute('id');
              const aria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
              let hasLabel = false;
              if (id) {
                hasLabel = !!document.querySelector(`label[for="${id}"]`);
              }
              if (!aria && !hasLabel) {
                warnings.push({ code: 'input_missing_label', message: `Input ${i + 1} missing accessible label` });
              }
            });

            document.querySelectorAll('button').forEach((button, i) => {
              const name = button.innerText || button.getAttribute('aria-label') || '';
              if (!name.trim()) {
                warnings.push({ code: 'button_missing_name', message: `Button ${i + 1} missing accessible name` });
              }
            });

            document.querySelectorAll('a').forEach((link, i) => {
              const text = (link.innerText || '').trim();
              const aria = (link.getAttribute('aria-label') || '').trim();
              if (!text && !aria) {
                warnings.push({ code: 'empty_link', message: `Link ${i + 1} has no accessible text` });
              }
            });

            const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => Number(h.tagName.substring(1)));
            for (let i = 1; i < headings.length; i++) {
              if (headings[i] - headings[i - 1] > 1) {
                warnings.push({ code: 'heading_order', message: 'Heading levels skip unexpectedly' });
                break;
              }
            }

            return warnings;
        }
        """
    )
    return checks
