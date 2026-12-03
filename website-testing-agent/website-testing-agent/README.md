# AI Website Testing Agent

AI Website Testing Agent is a production-structured FastAPI and Playwright application for secure website scanning and AI-assisted functional test execution.

## Features

- URL validation and SSRF protection
- Basic website scan with:
  - HTTP status, title, load time
  - link/button/form/input counts
  - broken link detection
  - console and failed network capture
  - full-page screenshot
- Natural-language planner:
  - OpenAI-compatible planning (optional)
  - rule-based fallback planner when API key is missing
  - strict schema validation using Pydantic
- Step executor:
  - safe structured actions only
  - smart locator fallback engine
  - per-step status, timing, and failure screenshots
- HTML reporting with execution details and suggested fixes
- Test run history in SQLite
- Re-run and delete support
- Live progress updates using Server-Sent Events (SSE)
- Responsive dashboard (Jinja2, HTML, CSS, JS)

## Architecture

- Backend: FastAPI, SQLAlchemy, Pydantic, Playwright
- Frontend: Jinja2 templates + vanilla JavaScript
- Persistence: SQLite
- Evidence: screenshots and HTML reports

## Technology Stack

- Python 3.12
- FastAPI
- SQLAlchemy
- Pydantic / pydantic-settings
- Playwright for Python
- Jinja2
- httpx
- Uvicorn
- pytest / pytest-asyncio
- Docker + docker compose

## Folder Structure

```text
website-testing-agent/
├── app/
├── tests/
├── screenshots/
├── reports/
├── data/
├── .env.example
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
└── README.md
```

## Installation

### Linux/macOS

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
playwright install chromium
cp .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Windows (PowerShell)

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
playwright install chromium
copy .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## Environment Setup

Key variables in `.env`:

- APP_NAME
- APP_ENV
- DATABASE_URL
- HEADLESS
- BROWSER_TIMEOUT_MS
- MAX_TEST_STEPS
- MAX_LINKS_TO_CHECK
- MAX_RUN_DURATION_SECONDS
- SCREENSHOT_ON_EVERY_STEP
- OPENAI_API_KEY
- OPENAI_BASE_URL
- OPENAI_MODEL
- SECRET_KEY
- ALLOWED_ORIGINS

## Run Commands

```bash
uvicorn app.main:app --reload
```

## Test Commands

```bash
pytest
```

## Docker

```bash
docker compose up --build
```

Exposes application on port `8000` and persists:
- `data`
- `reports`
- `screenshots`

## API Endpoints

- `GET /`
- `POST /api/scan`
- `POST /api/plan`
- `POST /api/run`
- `GET /api/runs`
- `GET /api/runs/{run_id}`
- `POST /api/runs/{run_id}/rerun`
- `DELETE /api/runs/{run_id}`
- `GET /reports/{run_id}`
- `GET /reports/{run_id}/download`
- `GET /screenshots/{filename}`
- `GET /health`
- `GET /api/progress/{run_id}` (SSE)

## Example Requests

### Plan

```bash
curl -X POST http://localhost:8000/api/plan \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com","instruction":"Open login page, enter email and password, click login and verify dashboard"}'
```

### Scan

```bash
curl -X POST http://localhost:8000/api/scan \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com"}'
```

### Full Run

```bash
curl -X POST http://localhost:8000/api/run \
  -H "Content-Type: application/json" \
  -d '{
    "url":"https://example.com",
    "instruction":"Test login flow and dashboard verification",
    "credentials":{"email":"test@example.com","password":"secret"},
    "stop_on_failure":false
  }'
```

## Example Natural-Language Request

"Search for a laptop, open the first result, add it to the cart, and verify the cart contains the product."

## Expected Output

- Structured step plan JSON
- Run status with passed/failed step counts
- Screenshots saved in `screenshots/`
- HTML report saved in `reports/`

## Screenshots Placeholder

- Dashboard screenshot
- Progress timeline screenshot
- HTML report screenshot

## Security Notice

- Test only websites you own or have explicit permission to test.
- SSRF protections block localhost, private ranges, link-local addresses, metadata IP, internal hostnames, and non-http/https schemes.
- Credentials are in-memory only for the active run and masked in logs/reports.

## Limitations

- Basic accessibility checks are rule-based (not full WCAG engine).
- Performance metrics are browser timing signals, not load-testing metrics.
- OTP is modeled via manual wait step placeholder.

## Future Improvements

- Add WebSocket progress channel
- Add axe-core integration for accessibility
- Add authentication and role-based access
- Add queue-based distributed execution
- Add richer retry and anti-flake strategies

## Troubleshooting

- Playwright browser missing:
  - Run `playwright install chromium`
- DB permission issues:
  - Ensure write permission for `data/`
- Report not found:
  - Verify run completed and report path exists in DB
- URL rejected:
  - Confirm URL is public, reachable, and not private/internal
