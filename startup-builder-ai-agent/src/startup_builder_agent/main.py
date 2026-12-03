from fastapi import FastAPI

from startup_builder_agent.api.routes import router
from startup_builder_agent.config import get_settings

settings = get_settings()
app = FastAPI(title=settings.app_name)
app.include_router(router)
