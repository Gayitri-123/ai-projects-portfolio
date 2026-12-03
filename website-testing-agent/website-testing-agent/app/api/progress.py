import asyncio
import json
from collections import defaultdict
from collections.abc import AsyncIterator
from dataclasses import dataclass

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

router = APIRouter(prefix="/api", tags=["progress"])


@dataclass
class ProgressEventMessage:
    event: str
    run_id: str
    payload: dict


class ProgressBroker:
    def __init__(self) -> None:
        self._queues: dict[str, list[asyncio.Queue[ProgressEventMessage]]] = defaultdict(list)

    def emit(self, event: str, run_id: str, payload: dict | None = None) -> None:
        message = ProgressEventMessage(event=event, run_id=run_id, payload=payload or {})
        for queue in list(self._queues[run_id]):
            queue.put_nowait(message)

    async def stream(self, run_id: str) -> AsyncIterator[str]:
        queue: asyncio.Queue[ProgressEventMessage] = asyncio.Queue()
        self._queues[run_id].append(queue)
        try:
            while True:
                message = await queue.get()
                yield f"data: {json.dumps({'event': message.event, 'run_id': message.run_id, 'payload': message.payload})}\n\n"
                if message.event == "run_completed":
                    break
        finally:
            self._queues[run_id].remove(queue)


broker = ProgressBroker()


@router.get("/progress/{run_id}")
async def progress_stream(run_id: str) -> StreamingResponse:
    return StreamingResponse(broker.stream(run_id), media_type="text/event-stream")
