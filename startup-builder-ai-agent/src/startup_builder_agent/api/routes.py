from fastapi import APIRouter

from startup_builder_agent.models.schemas import PlanResponse, StartupInput
from startup_builder_agent.workflows.orchestrator import run_startup_builder

router = APIRouter(prefix="/api/v1", tags=["startup-builder"])


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@router.post("/plan", response_model=PlanResponse)
def create_startup_plan(payload: StartupInput) -> PlanResponse:
    return run_startup_builder(payload)
