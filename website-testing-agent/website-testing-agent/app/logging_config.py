import logging
from logging.handlers import RotatingFileHandler

from app.config import get_settings
from app.services.masking_service import mask_sensitive_text


class MaskingFilter(logging.Filter):
    """Filter that masks sensitive secrets in log messages."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.msg = mask_sensitive_text(str(record.msg))
        return True


def configure_logging() -> None:
    settings = get_settings()
    settings.log_file.parent.mkdir(parents=True, exist_ok=True)

    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(name)s | run=%(run_id)s | step=%(step)s | %(message)s"
    )

    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)
    root_logger.handlers.clear()

    stream_handler = logging.StreamHandler()
    stream_handler.setFormatter(formatter)
    stream_handler.addFilter(MaskingFilter())

    file_handler = RotatingFileHandler(settings.log_file, maxBytes=5_000_000, backupCount=3)
    file_handler.setFormatter(formatter)
    file_handler.addFilter(MaskingFilter())

    root_logger.addHandler(stream_handler)
    root_logger.addHandler(file_handler)
