“””Logging configuration for MedOrbits Python tools.

Features:
    - Structured JSON and human-readable text logging.
    - Consistent timestamps and log fields.
    - Secret redaction for common credentials and sensitive values.
    - Idempotent logger setup to avoid duplicate handlers.
    - Optional file logging with explicit destinations.
    - Safe exception formatting without raw traceback disclosure.
    - Bounded log messages and structured extra fields.
    - No logging configuration changes merely from importing this module.

Compatible with Python 3.10+.
“””

from __future__ import annotations

import json
import logging
import os
import re
import sys
import threading

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Mapping, TextIO


__all__ = [
    “MedOrbitsRedactionFilter”,
    “MedOrbitsTextFormatter”,
    “MedOrbitsJsonFormatter”,
    “configure_logging”,
    “configure_from_environment”,
    “get_logger”,
    “reset_logging”,
    “redact_text”,
]


# —————————————————————————
# Configuration constants
# —————————————————————————

DEFAULT_LOGGER_NAME = “medorbits”
DEFAULT_LOG_FORMAT = “text”
DEFAULT_LOG_LEVEL = “INFO”

MAX_MESSAGE_LENGTH = 16_384
MAX_EXCEPTION_LENGTH = 12_000
MAX_EXTRA_FIELDS = 50
MAX_EXTRA_VALUE_LENGTH = 1024

_REDACTED = “[REDACTED]”

_LOCK = threading.RLock()
_CONFIGURED_LOGGERS: set[str] = set()


# —————————————————————————
# Sensitive-data detection
# —————————————————————————

_SECRET_NAME_PATTERN = re.compile(
    r”(?i)”
    r”(?:”
    r”password|passwd|secret|token|api[_-]?key|”
    r”access[_-]?key|private[_-]?key|client[_-]?secret|”
    r”authorization|cookie|credential|database[_-]?url”
    r”)”
)

_SECRET_ASSIGNMENT_PATTERN = re.compile(
    r”””(?ix)
    (
        [“’]?
        (?:password|passwd|secret|token|api[_-]?key|
           access[_-]?key|private[_-]?key|client[_-]?secret|
           authorization|cookie|credential|database[_-]?url)
        [“’]?
        \s*[:=]\s*
    )
    (
        “(?:\\.|[^”\\])*”
        |
        ‘(?:\\.|[^’\\])*’
        |
        [^\s,;&]+
    )
    “””
)

_BEARER_PATTERN = re.compile(
    r”(?i)\bBearer\s+[A-Za-z0-9._~+/=-]+”
)

_BASIC_AUTH_PATTERN = re.compile(
    r”(?i)\bBasic\s+[A-Za-z0-9+/=]+”
)

_URL_CREDENTIAL_PATTERN = re.compile(
    r”(?i)(https?://)([^/\s:@]+):([^@\s/]+)@“
)

_PRIVATE_KEY_PATTERN = re.compile(
    r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
    r”.*?”
    r”——END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“,
    re.DOTALL,
)


# —————————————————————————
# Internal utilities
# —————————————————————————

def _truncate(value: str, limit: int) -> str:
    “””Return a bounded string.”””
    if len(value) <= limit:
        return value

    suffix = “...[TRUNCATED]”
    return value[: max(0, limit - len(suffix))] + suffix


def redact_text(value: str) -> str:
    “””Redact common credentials embedded in text.

    This is a best-effort defensive measure. Applications should avoid
    placing sensitive values in log messages in the first place.
    “””
    text = _truncate(str(value), MAX_MESSAGE_LENGTH)

    text = _PRIVATE_KEY_PATTERN.sub(_REDACTED, text)

    text = _BEARER_PATTERN.sub(
        f”Bearer {_REDACTED}”,
        text,
    )

    text = _BASIC_AUTH_PATTERN.sub(
        f”Basic {_REDACTED}”,
        text,
    )

    text = _URL_CREDENTIAL_PATTERN.sub(
        lambda match: (
            f”{match.group(1)}{_REDACTED}:{_REDACTED}@“
        ),
        text,
    )

    text = _SECRET_ASSIGNMENT_PATTERN.sub(
        lambda match: match.group(1) + _REDACTED,
        text,
    )

    return text


def _safe_extra_fields(
    fields: Mapping[str, Any],
) -> dict[str, Any]:
    “””Convert extra fields into bounded, redacted values.”””
    safe_fields: dict[str, Any] = {}

    for index, (key, value) in enumerate(fields.items()):
        if index >= MAX_EXTRA_FIELDS:
            safe_fields[“additional_fields”] = “[TRUNCATED]”
            break

        safe_key = _truncate(str(key), 128)

        if _SECRET_NAME_PATTERN.search(safe_key):
            safe_fields[safe_key] = _REDACTED
            continue

        if value is None or isinstance(value, (bool, int, float)):
            safe_fields[safe_key] = value

        elif isinstance(value, str):
            safe_fields[safe_key] = redact_text(
                _truncate(value, MAX_EXTRA_VALUE_LENGTH)
            )

        elif isinstance(value, (list, tuple)):
            safe_fields[safe_key] = redact_text(
                _truncate(
                    repr(value),
                    MAX_EXTRA_VALUE_LENGTH,
                )
            )

        elif isinstance(value, dict):
            safe_fields[safe_key] = “[OBJECT OMITTED]”

        else:
            safe_fields[safe_key] = (
                f”<{type(value).__name__}>”
            )

    return safe_fields


def _capture_safe_exception(
    record: logging.LogRecord,
) -> None:
    “””Capture safe exception metadata and discard raw traceback data.”””
    if not record.exc_info:
        return

    exception_type, exception_value, _ = record.exc_info

    record.safe_exception_type = (
        exception_type.__name__
        if exception_type is not None
        else “Exception”
    )

    record.safe_exception_message = _truncate(
        redact_text(str(exception_value)),
        MAX_EXCEPTION_LENGTH,
    )

    # Prevent standard logging formatters from appending the original
    # traceback, which may contain sensitive values.
    record.exc_info = None
    record.exc_text = None


# —————————————————————————
# Redaction filter
# —————————————————————————

class MedOrbitsRedactionFilter(logging.Filter):
    “””Redact sensitive-looking content before formatting.”””

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            message = record.getMessage()
        except Exception:
            message = “[LOG MESSAGE FORMATTING FAILED]”

        record.msg = redact_text(message)
        record.args = ()

        _capture_safe_exception(record)

        return True


# —————————————————————————
# Text formatter
# —————————————————————————

class MedOrbitsTextFormatter(logging.Formatter):
    “””Format log records as readable text.”””

    def __init__(self) -> None:
        super().__init__(
            fmt=(
                “%(asctime)s %(levelname)s “
                “%(name)s %(message)s”
            ),
            datefmt=“%Y-%m-%dT%H:%M:%S%z”,
        )

    def format(self, record: logging.LogRecord) -> str:
        original_message = record.msg
        original_args = record.args

        try:
            record.msg = redact_text(record.getMessage())
            record.args = ()

            output = super().format(record)

            if getattr(record, “safe_exception_type”, None):
                exception_type = record.safe_exception_type

                exception_message = getattr(
                    record,
                    “safe_exception_message”,
                    “[exception details redacted]”,
                )

                output += (
                    f” | exception={exception_type}: “
                    f”{exception_message}”
                )

            return _truncate(output, MAX_MESSAGE_LENGTH)

        finally:
            record.msg = original_message
            record.args = original_args


# —————————————————————————
# JSON formatter
# —————————————————————————

class MedOrbitsJsonFormatter(logging.Formatter):
    “””Format log records as bounded JSON Lines.”””

    STANDARD_FIELDS = frozenset(
        logging.makeLogRecord({}).__dict__.keys()
    )

    def format(self, record: logging.LogRecord) -> str:
        try:
            message = redact_text(record.getMessage())
        except Exception:
            message = “[LOG MESSAGE FORMATTING FAILED]”

        timestamp = datetime.fromtimestamp(
            record.created,
            tz=timezone.utc,
        ).isoformat()

        payload: dict[str, Any] = {
            “timestamp”: timestamp,
            “level”: record.levelname,
            “logger”: record.name,
            “message”: message,
            “process_id”: record.process,
            “thread_name”: record.threadName,
        }

        if getattr(record, “safe_exception_type”, None):
            payload[“exception”] = {
                “type”: record.safe_exception_type,
                “message”: getattr(
                    record,
                    “safe_exception_message”,
                    “[exception details redacted]”,
                ),
            }

        extras = {
            key: value
            for key, value in record.__dict__.items()
            if key not in self.STANDARD_FIELDS
            and key not in {
                “message”,
                “asctime”,
                “safe_exception_type”,
                “safe_exception_message”,
            }
            and not key.startswith(“_”)
        }

        if extras:
            payload[“extra”] = _safe_extra_fields(extras)

        serialized = json.dumps(
            payload,
            ensure_ascii=False,
            separators=(“,”, “:”),
            default=lambda _: “[UNSUPPORTED VALUE]”,
        )

        # Preserve valid JSON rather than truncating the serialized
        # JSON string in the middle of an object.
        if len(serialized) > MAX_MESSAGE_LENGTH:
            payload.pop(“extra”, None)
            payload[“message”] = _truncate(
                message,
                MAX_MESSAGE_LENGTH // 2,
            )

            serialized = json.dumps(
                payload,
                ensure_ascii=False,
                separators=(“,”, “:”),
            )

        return serialized


# —————————————————————————
# Logging configuration
# —————————————————————————

def _resolve_level(level: str | int) -> int:
    “””Resolve and validate a logging level.”””
    if isinstance(level, bool):
        raise TypeError(“Logging level must not be a boolean.”)

    if isinstance(level, int):
        if level < 0:
            raise ValueError(“Logging level must not be negative.”)

        return level

    if not isinstance(level, str) or not level.strip():
        raise ValueError(“Logging level must be a valid name or integer.”)

    resolved = logging.getLevelName(level.strip().upper())

    if not isinstance(resolved, int):
        raise ValueError(“Unsupported logging level.”)

    return resolved


def _resolve_stream(stream: TextIO | None) -> TextIO:
    “””Choose the output stream.”””
    return sys.stderr if stream is None else stream


def _remove_managed_handlers(
    logger: logging.Logger,
) -> None:
    “””Remove handlers owned by this module.”””
    for handler in list(logger.handlers):
        if getattr(handler, “_medorbits_managed”, False):
            logger.removeHandler(handler)

            try:
                handler.flush()
            except Exception:
                pass

            try:
                handler.close()
            except Exception:
                pass


def configure_logging(
    *,
    level: str | int = DEFAULT_LOG_LEVEL,
    log_format: str = DEFAULT_LOG_FORMAT,
    logger_name: str = DEFAULT_LOGGER_NAME,
    stream: TextIO | None = None,
    log_file: str | os.PathLike[str] | None = None,
    force: bool = False,
) -> logging.Logger:
    “””Configure a MedOrbits logger without duplicate handlers.

    Args:
        level:
            Logging level, such as INFO or DEBUG.

        log_format:
            Either “text” or “json”.

        logger_name:
            Logger to configure.

        stream:
            Optional output stream. Defaults to stderr.

        log_file:
            Optional explicit log-file destination.

        force:
            Rebuild handlers managed by this module.

    Returns:
        Configured logging.Logger.

    Security:
        Importing this module does not configure logging or create files.
        File creation occurs only when an explicit destination is supplied.
        File permissions depend on the host operating system and umask.
    “””
    if not isinstance(logger_name, str) or not logger_name.strip():
        raise ValueError(“Logger name must not be empty.”)

    if not isinstance(log_format, str):
        raise TypeError(“Log format must be a string.”)

    normalized_format = log_format.strip().lower()

    if normalized_format not in {“text”, “json”}:
        raise ValueError(“Log format must be ‘text’ or ‘json’.”)

    resolved_level = _resolve_level(level)

    logger = logging.getLogger(logger_name)

    with _LOCK:
        logger.setLevel(resolved_level)
        logger.propagate = False

        already_configured = (
            logger_name in _CONFIGURED_LOGGERS
        )

        if force or not already_configured:
            _remove_managed_handlers(logger)

            formatter: logging.Formatter

            if normalized_format == “json”:
                formatter = MedOrbitsJsonFormatter()
            else:
                formatter = MedOrbitsTextFormatter()

            stream_handler = logging.StreamHandler(
                _resolve_stream(stream)
            )

            stream_handler.setLevel(resolved_level)
            stream_handler.setFormatter(formatter)
            stream_handler.addFilter(
                MedOrbitsRedactionFilter()
            )

            stream_handler._medorbits_managed = True  # type: ignore[attr-defined]

            logger.addHandler(stream_handler)

            if log_file is not None:
                file_path = Path(log_file).expanduser().resolve()
                file_path.parent.mkdir(
                    parents=True,
                    exist_ok=True,
                )

                file_handler = logging.FileHandler(
                    file_path,
                    encoding=“utf-8”,
                    delay=True,
                )

                file_handler.setLevel(resolved_level)
                file_handler.setFormatter(formatter)
                file_handler.addFilter(
                    MedOrbitsRedactionFilter()
                )

                file_handler._medorbits_managed = True  # type: ignore[attr-defined]

                logger.addHandler(file_handler)

            _CONFIGURED_LOGGERS.add(logger_name)

        else:
            # Keep existing handlers but synchronize their log level.
            for handler in logger.handlers:
                if getattr(handler, “_medorbits_managed”, False):
                    handler.setLevel(resolved_level)

        return logger


# —————————————————————————
# Logger access
# —————————————————————————

def get_logger(
    name: str | None = None,
) -> logging.Logger:
    “””Return a logger under the MedOrbits namespace.”””
    if name is None or not name.strip():
        return logging.getLogger(DEFAULT_LOGGER_NAME)

    normalized = name.strip()

    if normalized == DEFAULT_LOGGER_NAME:
        return logging.getLogger(DEFAULT_LOGGER_NAME)

    if normalized.startswith(DEFAULT_LOGGER_NAME + “.”):
        return logging.getLogger(normalized)

    return logging.getLogger(
        f”{DEFAULT_LOGGER_NAME}.{normalized}”
    )


# —————————————————————————
# Logging cleanup
# —————————————————————————

def reset_logging(
    *,
    logger_name: str = DEFAULT_LOGGER_NAME,
) -> None:
    “””Remove and close handlers installed by this module.

    Intended primarily for tests and controlled application shutdown.
    Handlers owned by other libraries are left untouched.
    “””
    logger = logging.getLogger(logger_name)

    with _LOCK:
        _remove_managed_handlers(logger)
        _CONFIGURED_LOGGERS.discard(logger_name)


# —————————————————————————
# Environment configuration
# —————————————————————————

def configure_from_environment() -> logging.Logger:
    “””Configure logging from environment variables.

    Recognized variables:
        LOG_LEVEL
        LOG_FORMAT

    Invalid values raise ValueError without exposing environment contents.
    “””
    level = os.environ.get(
        “LOG_LEVEL”,
        DEFAULT_LOG_LEVEL,
    )

    log_format = os.environ.get(
        “LOG_FORMAT”,
        DEFAULT_LOG_FORMAT,
    )

    return configure_logging(
        level=level,
        log_format=log_format,
    )
