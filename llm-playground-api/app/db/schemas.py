from pydantic import BaseModel
from typing import Optional

class ExperimentCreate(BaseModel):
    name: str
    system_prompt: str = ""
    default_model: str

class ExperimentOut(BaseModel):
    id: int
    name: str
    system_prompt: str
    default_model: str
    class Config:
        from_attributes = True

class RunCreate(BaseModel):
    experiment_id: Optional[int] = None
    user_prompt: str
    model: Optional[str] = None
    temperature: float = 0.7
    top_p: float = 1.0
    max_tokens: int = 512

class RunOut(BaseModel):
    id: int
    experiment_id: Optional[int]
    user_prompt: str
    model: str
    temperature: float
    top_p: float
    max_tokens: int
    response_text: str
    finish_reason: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    latency_ms: int
    estimated_cost_usd: float
    class Config:
        from_attributes = True
