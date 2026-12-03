import logging
from contextvars import ContextVar

run_id_var: ContextVar[str] = ContextVar("run_id", default="-")
step_var: ContextVar[str] = ContextVar("step", default="-")


class ContextFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.run_id = run_id_var.get()
        record.step = step_var.get()
        return True
