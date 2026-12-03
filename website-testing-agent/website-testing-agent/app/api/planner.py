from fastapi import APIRouter, HTTPException

from app.agents.planner_agent import generate_plan
from app.models.schemas import PlanRequest, PlanResponse

router = APIRouter(prefix="/api", tags=["planner"])


@router.post("/plan", response_model=PlanResponse)
async def plan_test(request: PlanRequest) -> PlanResponse:
    try:
        steps, source = await generate_plan(request.instruction, str(request.url) if request.url else None)
        return PlanResponse(steps=steps, source=source)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc
