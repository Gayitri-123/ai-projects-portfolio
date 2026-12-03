import logging
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from app.api.planner import router as planner_router
from app.api.progress import router as progress_router
from app.api.reports import router as reports_router
from app.api.runs import router as runs_router
from app.api.scan import router as scan_router
from app.config import get_settings
from app.context import ContextFilter
from app.database import Base, engine
from app.exceptions import (
    BrowserLaunchException,
    InvalidURLException,
    NavigationException,
    PlannerValidationException,
    StepExecutionException,
    TestRunTimeoutException,
    UnsafeURLException,
)
from app.logging_config import configure_logging
from app.models.schemas import HealthResponse

settings = get_settings()

for directory in [settings.data_dir, settings.reports_dir, settings.screenshots_dir]:
    Path(directory).mkdir(parents=True, exist_ok=True)

configure_logging()
for handler in __import__("logging").getLogger().handlers:
    handler.addFilter(ContextFilter())

Base.metadata.create_all(bind=engine)

app = FastAPI(title=settings.app_name)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.allowed_origins.split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory="app/static"), name="static")

templates = Jinja2Templates(directory="app/templates")

app.include_router(scan_router)
app.include_router(planner_router)
app.include_router(runs_router)
app.include_router(reports_router)
app.include_router(progress_router)

logger = logging.getLogger(__name__)


@app.exception_handler(UnsafeURLException)
@app.exception_handler(InvalidURLException)
@app.exception_handler(PlannerValidationException)
@app.exception_handler(StepExecutionException)
@app.exception_handler(BrowserLaunchException)
@app.exception_handler(NavigationException)
@app.exception_handler(TestRunTimeoutException)
async def custom_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.error("Handled exception: %s", str(exc))
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    logger.warning("Validation error: %s", str(exc))
    return JSONResponse(status_code=422, content={"detail": exc.errors()})


@app.get("/", response_class=HTMLResponse)
async def index(request: Request) -> HTMLResponse:
    return templates.TemplateResponse(
        "index.html",
        {
            "request": request,
            "app_name": settings.app_name,
            "warning": "Test only websites you own or have explicit permission to assess.",
        },
    )


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(status="ok", app_name=settings.app_name)
