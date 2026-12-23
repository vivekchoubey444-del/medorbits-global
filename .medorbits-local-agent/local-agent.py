#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Component : Local Agent
# File      : .medorbits-local-agent/local-agent.py
# Version   : 4.4.0
# Project   : 4.3.0
# Runtime   : Python >= 3.12
#
# PURPOSE
#   - Provide a secure localhost HTTP interface for agent operations.
#   - Inspect project files and directories.
#   - Read project files within configured boundaries.
#   - Perform controlled, atomic file creation and replacement.
#   - Execute explicitly approved local commands when enabled.
#   - Report health, readiness, runtime and state information.
#   - Support agent state and workflow directory inspection.
#   - Provide CLI diagnostics and configuration validation.
#
# SECURITY
#   - Loopback-only binding.
#   - Optional bearer-token authentication.
#   - No embedded credentials.
#   - No arbitrary shell execution.
#   - Exact command allowlisting.
#   - Project-root path containment.
#   - Symlink-resistant filesystem access where supported.
#   - Bounded HTTP requests, concurrency and execution.
#   - Atomic file operations.
#   - Restrictive file permissions where supported.
#   - Structured logs with sensitive-value redaction.
#   - No automatic removal of unknown PID or lock files.
#
# CONFIGURATION
#   Optional JSON configuration:
#       .medorbits-local-agent/config/agent.config.json
#
# =============================================================================

from __future__ import annotations

import argparse
import contextlib
import errno
import hashlib
import hmac
import ipaddress
import json
import logging
import os
import platform
import re
import secrets
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time
import uuid

from collections import deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit


# =============================================================================
# VERSION AND CONSTANTS
# =============================================================================

VERSION = "4.4.0"
PROJECT_VERSION = "4.3.0"
MINIMUM_PYTHON = (3, 12)

AGENT_NAME = "MedOrbits Local Agent"
LOGGER_NAME = "medorbits.local_agent"

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent.resolve()

CONFIG_DIR = SCRIPT_DIR / "config"
CONFIG_FILE = CONFIG_DIR / "agent.config.json"

RUNTIME_DIR = SCRIPT_DIR / "runtime"
LOG_DIR = RUNTIME_DIR / "logs"
STATE_DIR = SCRIPT_DIR / "state"

PID_FILE = RUNTIME_DIR / "python-agent.pid"
LOCK_FILE = RUNTIME_DIR / "python-agent.lock"

LOG_FILE = LOG_DIR / "python-agent.jsonl"
ERROR_LOG_FILE = LOG_DIR / "python-agent-error.log"

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 4318

MAX_REQUEST_BYTES = 1_048_576
MAX_RESPONSE_BYTES = 2_097_152
MAX_FILE_READ_BYTES = 1_048_576
MAX_FILE_WRITE_BYTES = 1_048_576
MAX_DIRECTORY_ENTRIES = 500
MAX_COMMAND_OUTPUT_BYTES = 20_000
MAX_COMMAND_TIMEOUT = 300

DEFAULT_SHUTDOWN_TIMEOUT = 10
DEFAULT_REQUEST_TIMEOUT = 15
DEFAULT_MAX_CONCURRENT_REQUESTS = 50
DEFAULT_RATE_LIMIT = 120
DEFAULT_RATE_WINDOW = 60

SAFE_COMMAND_NAME = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
SAFE_REQUEST_ID = re.compile(r"^[a-zA-Z0-9._-]{1,100}$")

SENSITIVE_KEY_PATTERN = re.compile(
    r"(token|password|secret|authorization|credential|api[_-]?key)",
    re.IGNORECASE,
)

ALLOWED_HTTP_METHODS = {"GET", "POST"}

server: ThreadingHTTPServer | None = None
configuration: dict[str, Any] = {}

shutdown_event = threading.Event()
startup_time = time.monotonic()

logger = logging.getLogger(LOGGER_NAME)

request_semaphore: threading.BoundedSemaphore | None = None
process_lock_fd: int | None = None

runtime_state_lock = threading.RLock()

runtime_state: dict[str, Any] = {
    "started": False,
    "active_requests": 0,
    "total_requests": 0,
    "failed_requests": 0,
    "last_error": None,
    "instance_id": None,
}

rate_limiter: RateLimiter | None = None


# =============================================================================
# GENERAL UTILITIES
# =============================================================================

def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def json_bytes(payload: Any) -> bytes:
    return json.dumps(
        payload,
        ensure_ascii=False,
        separators=(",", ":"),
        default=str,
        allow_nan=False,
    ).encode("utf-8")


def parse_boolean(value: Any, default: bool = False) -> bool:
    if isinstance(value, bool):
        return value

    if value is None:
        return default

    normalized = str(value).strip().lower()

    if normalized in {"1", "true", "yes", "on", "enabled"}:
        return True

    if normalized in {"0", "false", "no", "off", "disabled"}:
        return False

    raise ValueError("Invalid boolean configuration value")


def environment_value(
    name: str,
    default: Any,
    converter: Any = str,
) -> Any:
    value = os.environ.get(name)

    if value is None:
        return default

    return converter(value)


def positive_integer(
    value: Any,
    default: int,
    maximum: int | None = None,
) -> int:
    if isinstance(value, bool):
        result = default
    else:
        try:
            result = int(value)
        except (TypeError, ValueError):
            result = default

    if result < 1:
        result = default

    if maximum is not None:
        result = min(result, maximum)

    return result


def is_loopback_host(host: str) -> bool:
    if host.lower() == "localhost":
        return True

    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def ensure_directory(path: Path, mode: int = 0o700) -> None:
    path.mkdir(parents=True, exist_ok=True)

    if path.is_symlink() or not path.is_dir():
        raise RuntimeError(f"Unsafe directory: {path}")

    if os.name == "posix":
        path.chmod(mode)


def safe_json_load(path: Path) -> dict[str, Any]:
    if path.is_symlink():
        raise RuntimeError("Configuration symlink is not permitted")

    if not path.exists():
        return {}

    file_stat = path.stat(follow_symlinks=False)

    if not stat.S_ISREG(file_stat.st_mode):
        raise RuntimeError("Configuration must be a regular file")

    if file_stat.st_size > MAX_REQUEST_BYTES:
        raise RuntimeError("Configuration exceeds size limit")

    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)

    if not isinstance(data, dict):
        raise ValueError("Configuration root must be an object")

    return data


def sanitize_value(value: Any, key: str = "") -> Any:
    if SENSITIVE_KEY_PATTERN.search(key):
        return "[REDACTED]"

    if isinstance(value, dict):
        return {
            str(item_key): sanitize_value(item_value, str(item_key))
            for item_key, item_value in list(value.items())[:100]
        }

    if isinstance(value, (list, tuple)):
        return [
            sanitize_value(item)
            for item in value[:100]
        ]

    if isinstance(value, str):
        return value[:2_000]

    if isinstance(value, (int, float, bool)) or value is None:
        return value

    return str(value)[:2_000]


def success_response(**values: Any) -> dict[str, Any]:
    return {"success": True, **values}


def error_response(message: str, **values: Any) -> dict[str, Any]:
    return {
        "success": False,
        "error": message,
        **values,
    }


def file_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# =============================================================================
# CONFIGURATION
# =============================================================================

def load_configuration() -> dict[str, Any]:
    file_config = safe_json_load(CONFIG_FILE)

    config = {
        "host": environment_value(
            "MEDORBITS_AGENT_HOST",
            file_config.get("host", DEFAULT_HOST),
        ),
        "port": environment_value(
            "MEDORBITS_AGENT_PORT",
            file_config.get("port", DEFAULT_PORT),
            int,
        ),
        "authentication_enabled": environment_value(
            "MEDORBITS_AGENT_ENABLE_AUTHENTICATION",
            file_config.get("authentication_enabled", False),
            parse_boolean,
        ),
        "authentication_token": environment_value(
            "MEDORBITS_AGENT_AUTH_TOKEN",
            "",
        ),
        "allow_file_overwrite": environment_value(
            "MEDORBITS_AGENT_ALLOW_FILE_OVERWRITE",
            file_config.get("allow_file_overwrite", False),
            parse_boolean,
        ),
        "allow_file_write": environment_value(
            "MEDORBITS_AGENT_ALLOW_FILE_WRITE",
            file_config.get("allow_file_write", False),
            parse_boolean,
        ),
        "allow_command_execution": environment_value(
            "MEDORBITS_AGENT_ALLOW_COMMAND_EXECUTION",
            file_config.get("allow_command_execution", False),
            parse_boolean,
        ),
        "max_request_bytes": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_MAX_REQUEST_BYTES",
                MAX_REQUEST_BYTES,
            ),
            MAX_REQUEST_BYTES,
            MAX_REQUEST_BYTES,
        ),
        "max_file_read_bytes": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_MAX_FILE_READ_BYTES",
                MAX_FILE_READ_BYTES,
            ),
            MAX_FILE_READ_BYTES,
            MAX_FILE_READ_BYTES,
        ),
        "max_file_write_bytes": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_MAX_FILE_WRITE_BYTES",
                MAX_FILE_WRITE_BYTES,
            ),
            MAX_FILE_WRITE_BYTES,
            MAX_FILE_WRITE_BYTES,
        ),
        "max_concurrent_requests": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_MAX_CONCURRENT_REQUESTS",
                DEFAULT_MAX_CONCURRENT_REQUESTS,
            ),
            DEFAULT_MAX_CONCURRENT_REQUESTS,
            500,
        ),
        "rate_limit": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_RATE_LIMIT",
                DEFAULT_RATE_LIMIT,
            ),
            DEFAULT_RATE_LIMIT,
            10_000,
        ),
        "rate_window": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_RATE_WINDOW",
                DEFAULT_RATE_WINDOW,
            ),
            DEFAULT_RATE_WINDOW,
            3_600,
        ),
        "request_timeout": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_REQUEST_TIMEOUT",
                DEFAULT_REQUEST_TIMEOUT,
            ),
            DEFAULT_REQUEST_TIMEOUT,
            120,
        ),
        "command_timeout": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_COMMAND_TIMEOUT",
                60,
            ),
            60,
            MAX_COMMAND_TIMEOUT,
        ),
        "shutdown_timeout": positive_integer(
            environment_value(
                "MEDORBITS_AGENT_SHUTDOWN_TIMEOUT",
                DEFAULT_SHUTDOWN_TIMEOUT,
            ),
            DEFAULT_SHUTDOWN_TIMEOUT,
            120,
        ),
        "commands": file_config.get("commands", {}),
    }

    if not isinstance(config["host"], str):
        raise ValueError("Agent host must be a string")

    config["host"] = config["host"].strip()

    if not is_loopback_host(config["host"]):
        raise ValueError("Only loopback binding is permitted")

    if not 1 <= config["port"] <= 65535:
        raise ValueError("Invalid agent port")

    if config["authentication_enabled"]:
        token = config["authentication_token"]

        if not isinstance(token, str) or len(token) < 32:
            raise ValueError(
                "Authentication requires a bearer token "
                "of at least 32 characters"
            )

    if not isinstance(config["commands"], dict):
        raise ValueError("Command allowlist must be an object")

    validate_command_allowlist(config["commands"])

    return config


def validate_command_allowlist(commands: dict[str, Any]) -> None:
    for name, definition in commands.items():
        if not isinstance(name, str) or not SAFE_COMMAND_NAME.fullmatch(name):
            raise ValueError("Invalid command allowlist name")

        if not isinstance(definition, dict):
            raise ValueError(f"Invalid command definition: {name}")

        executable = definition.get("executable")
        arguments = definition.get("arguments", [])

        if not isinstance(executable, str) or not executable:
            raise ValueError(f"Invalid executable: {name}")

        executable_path = Path(executable)

        if not executable_path.is_absolute():
            raise ValueError(
                f"Executable must be an absolute path: {name}"
            )

        if not isinstance(arguments, list):
            raise ValueError(f"Invalid arguments: {name}")

        if not all(
            isinstance(argument, str) and "\x00" not in argument
            for argument in arguments
        ):
            raise ValueError(f"Invalid command arguments: {name}")


# =============================================================================
# LOGGING
# =============================================================================

class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": utc_timestamp(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage()[:2_000],
        }

        event_data = getattr(record, "event_data", None)

        if isinstance(event_data, dict):
            payload["metadata"] = sanitize_value(event_data)

        if record.exc_info:
            payload["exception"] = "Exception details recorded"

        return json.dumps(
            payload,
            ensure_ascii=False,
            default=str,
        )


def initialize_logging() -> None:
    ensure_directory(LOG_DIR)

    logger.setLevel(logging.INFO)
    logger.handlers.clear()
    logger.propagate = False

    formatter = JsonFormatter()

    file_handler = logging.FileHandler(
        LOG_FILE,
        encoding="utf-8",
    )
    file_handler.setFormatter(formatter)

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)

    error_handler = logging.FileHandler(
        ERROR_LOG_FILE,
        encoding="utf-8",
    )
    error_handler.setLevel(logging.ERROR)
    error_handler.setFormatter(formatter)

    logger.addHandler(file_handler)
    logger.addHandler(console_handler)
    logger.addHandler(error_handler)

    if os.name == "posix":
        for path in (LOG_FILE, ERROR_LOG_FILE):
            path.chmod(0o600)


def log_event(
    event: str,
    level: int = logging.INFO,
    **metadata: Any,
) -> None:
    logger.log(
        level,
        event,
        extra={"event_data": sanitize_value(metadata)},
    )


# =============================================================================
# FILESYSTEM SECURITY
# =============================================================================

def resolve_project_path(
    relative_path: str,
    allow_project_root: bool = False,
) -> Path:
    if not isinstance(relative_path, str):
        raise ValueError("Path must be a string")

    if not relative_path or "\x00" in relative_path:
        raise ValueError("Invalid path")

    candidate = Path(relative_path)

    if candidate.is_absolute():
        raise ValueError("Absolute paths are not permitted")

    if ".." in candidate.parts:
        raise ValueError("Parent traversal is not permitted")

    if any(part in {"", "."} for part in candidate.parts[1:]):
        raise ValueError("Invalid path component")

    current = PROJECT_ROOT

    for part in candidate.parts:
        current = current / part

        if current.is_symlink():
            raise ValueError("Symlink access is not permitted")

    resolved = current.resolve(strict=False)

    try:
        resolved.relative_to(PROJECT_ROOT)
    except ValueError as exc:
        raise ValueError("Path outside project root") from exc

    if resolved == PROJECT_ROOT and not allow_project_root:
        raise ValueError("A file or directory path is required")

    return resolved


def inspect_path(relative_path: str = ".") -> dict[str, Any]:
    try:
        target = resolve_project_path(
            relative_path,
            allow_project_root=True,
        )

        if not target.exists():
            return error_response("Path not found")

        if target.is_symlink():
            return error_response("Symlink access is not permitted")

        if target.is_file():
            file_stat = target.stat()

            return success_response(
                type="file",
                path=str(target.relative_to(PROJECT_ROOT)),
                size=file_stat.st_size,
                modified_at=datetime.fromtimestamp(
                    file_stat.st_mtime,
                    timezone.utc,
                ).isoformat(),
            )

        if not target.is_dir():
            return error_response("Unsupported filesystem object")

        entries = []

        with os.scandir(target) as iterator:
            items = sorted(
                iterator,
                key=lambda item: item.name.lower(),
            )

            for item in items[:MAX_DIRECTORY_ENTRIES]:
                try:
                    if item.is_symlink():
                        entries.append({
                            "name": item.name,
                            "type": "symlink",
                            "accessible": False,
                        })
                        continue

                    item_stat = item.stat(follow_symlinks=False)

                    entries.append({
                        "name": item.name,
                        "type": (
                            "directory"
                            if stat.S_ISDIR(item_stat.st_mode)
                            else "file"
                        ),
                        "size": (
                            item_stat.st_size
                            if stat.S_ISREG(item_stat.st_mode)
                            else None
                        ),
                    })

                except OSError:
                    entries.append({
                        "name": item.name,
                        "type": "unknown",
                        "accessible": False,
                    })

        return success_response(
            type="directory",
            path=str(target.relative_to(PROJECT_ROOT)) or ".",
            entries=entries,
            truncated=len(items) > MAX_DIRECTORY_ENTRIES,
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))


def read_project_file(relative_path: str) -> dict[str, Any]:
    try:
        target = resolve_project_path(relative_path)

        if target.is_symlink() or not target.is_file():
            return error_response("File not found")

        flags = os.O_RDONLY

        if hasattr(os, "O_NOFOLLOW"):
            flags |= os.O_NOFOLLOW

        descriptor = os.open(target, flags)

        try:
            file_stat = os.fstat(descriptor)

            if not stat.S_ISREG(file_stat.st_mode):
                return error_response("Target is not a regular file")

            if file_stat.st_size > configuration["max_file_read_bytes"]:
                return error_response("File exceeds read limit")

            with os.fdopen(descriptor, "rb", closefd=False) as handle:
                content_bytes = handle.read(
                    configuration["max_file_read_bytes"] + 1
                )

        finally:
            os.close(descriptor)

        if len(content_bytes) > configuration["max_file_read_bytes"]:
            return error_response("File exceeds read limit")

        return success_response(
            path=str(target.relative_to(PROJECT_ROOT)),
            content=content_bytes.decode("utf-8", errors="replace"),
            bytes_read=len(content_bytes),
            sha256=file_sha256(content_bytes),
            encoding="utf-8",
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))


def write_project_file(
    relative_path: str,
    content: str,
) -> dict[str, Any]:
    if not configuration["allow_file_write"]:
        return error_response("File writing is disabled")

    if not isinstance(content, str):
        return error_response("Content must be a string")

    encoded = content.encode("utf-8")

    if len(encoded) > configuration["max_file_write_bytes"]:
        return error_response("Content exceeds write limit")

    temporary_path: Path | None = None

    try:
        target = resolve_project_path(relative_path)

        parent = target.parent

        if parent.exists() and (
            parent.is_symlink() or not parent.is_dir()
        ):
            return error_response("Invalid parent directory")

        parent.mkdir(parents=True, exist_ok=True)

        parent = parent.resolve(strict=True)

        try:
            parent.relative_to(PROJECT_ROOT)
        except ValueError:
            return error_response("Target directory outside project root")

        target = parent / target.name

        if target.is_symlink():
            return error_response("Symlink target is not permitted")

        if target.exists() and not target.is_file():
            return error_response("Target is not a regular file")

        if target.exists() and not configuration["allow_file_overwrite"]:
            return error_response("File overwrite is disabled")

        file_descriptor, temporary_name = tempfile.mkstemp(
            prefix=".medorbits-agent-",
            suffix=".tmp",
            dir=parent,
        )

        temporary_path = Path(temporary_name)

        if os.name == "posix":
            os.fchmod(file_descriptor, 0o600)

        with os.fdopen(file_descriptor, "wb") as handle:
            handle.write(encoded)
            handle.flush()
            os.fsync(handle.fileno())

        if target.exists():
            if not configuration["allow_file_overwrite"]:
                return error_response("File overwrite is disabled")

            # Re-check the target immediately before replacement.
            if target.is_symlink() or not target.is_file():
                return error_response("Target changed during write")

            os.replace(temporary_path, target)
            temporary_path = None

        else:
            # Hard-link creation is atomic and does not overwrite
            # an existing destination.
            try:
                os.link(temporary_path, target)
            except FileExistsError:
                return error_response("File already exists")

            temporary_path.unlink()
            temporary_path = None

        if os.name == "posix":
            with contextlib.suppress(OSError):
                directory_fd = os.open(parent, os.O_RDONLY)

                try:
                    os.fsync(directory_fd)
                finally:
                    os.close(directory_fd)

        log_event(
            "project_file_written",
            path=str(target.relative_to(PROJECT_ROOT)),
            bytes_written=len(encoded),
            sha256=file_sha256(encoded),
        )

        return success_response(
            path=str(target.relative_to(PROJECT_ROOT)),
            bytes_written=len(encoded),
            sha256=file_sha256(encoded),
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))

    finally:
        if temporary_path is not None:
            with contextlib.suppress(OSError):
                temporary_path.unlink()


# =============================================================================
# COMMAND EXECUTION
# =============================================================================

def execute_command(
    command: list[str],
    timeout: int = 60,
) -> dict[str, Any]:

    if not configuration.get("allow_command_execution", False):
        return error_response("Command execution is disabled")

    if not isinstance(command, list) or not command:
        return error_response("Invalid command")

    if not all(
        isinstance(item, str) and "\x00" not in item
        for item in command
    ):
        return error_response("Invalid command arguments")

    command_name = command[0]
    definition = configuration["commands"].get(command_name)

    if not isinstance(definition, dict):
        return error_response("Command is not allowlisted")

    executable = definition["executable"]
    approved_arguments = definition.get("arguments", [])

    if command[1:] != approved_arguments:
        return error_response(
            "Arguments do not match approved command definition"
        )

    executable_path = Path(executable)

    try:
        executable_stat = executable_path.stat()

        if not stat.S_ISREG(executable_stat.st_mode):
            return error_response("Executable is not a regular file")

        if executable_path.is_symlink():
            return error_response("Executable symlink is not permitted")

        if os.name == "posix" and not os.access(
            executable_path,
            os.X_OK,
        ):
            return error_response("Executable is not executable")

    except OSError:
        return error_response("Approved executable does not exist")

    safe_timeout = min(
        positive_integer(
            timeout,
            configuration["command_timeout"],
            MAX_COMMAND_TIMEOUT,
        ),
        configuration["command_timeout"],
    )

    try:
        result = subprocess.run(
            [str(executable_path), *approved_arguments],
            cwd=PROJECT_ROOT,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=safe_timeout,
            check=False,
            shell=False,
            stdin=subprocess.DEVNULL,
            close_fds=True,
            env={
                "PATH": os.environ.get("PATH", ""),
                "HOME": os.environ.get("HOME", ""),
                "LANG": os.environ.get("LANG", "C.UTF-8"),
                "LC_ALL": os.environ.get("LC_ALL", "C.UTF-8"),
            },
        )

        stdout = result.stdout[-MAX_COMMAND_OUTPUT_BYTES:]
        stderr = result.stderr[-MAX_COMMAND_OUTPUT_BYTES:]

        log_event(
            "approved_command_executed",
            command_name=command_name,
            return_code=result.returncode,
        )

        return {
            "success": result.returncode == 0,
            "return_code": result.returncode,
            "stdout": stdout,
            "stderr": stderr,
            "output_truncated": (
                len(result.stdout) > MAX_COMMAND_OUTPUT_BYTES
                or len(result.stderr) > MAX_COMMAND_OUTPUT_BYTES
            ),
        }

    except subprocess.TimeoutExpired:
        log_event(
            "approved_command_timeout",
            command_name=command_name,
            level=logging.WARNING,
        )
        return error_response("Command timed out")

    except OSError:
        log_event(
            "approved_command_failed",
            command_name=command_name,
            level=logging.ERROR,
        )
        return error_response("Command execution failed")


# =============================================================================
# STATE MANAGEMENT
# =============================================================================

STATE_DIRECTORIES = (
    "agent",
    "sessions",
    "checkpoints",
    "tasks",
    "workflows",
    "integrations",
    "synchronization",
    "recovery",
    "quarantine",
)


def get_state_status() -> dict[str, Any]:
    directories = {}

    for name in STATE_DIRECTORIES:
        path = STATE_DIR / name

        directories[name] = {
            "exists": path.is_dir() and not path.is_symlink(),
            "path": str(path.relative_to(SCRIPT_DIR)),
        }

    return {
        "root": str(STATE_DIR),
        "exists": STATE_DIR.is_dir() and not STATE_DIR.is_symlink(),
        "directories": directories,
    }


# =============================================================================
# PROCESS IDENTITY AND HEALTH
# =============================================================================

def process_identity() -> dict[str, Any]:
    return {
        "pid": os.getpid(),
        "ppid": os.getppid(),
        "hostname": platform.node(),
        "platform": platform.platform(),
        "system": platform.system(),
        "architecture": platform.machine(),
        "python_version": platform.python_version(),
        "working_directory": str(PROJECT_ROOT),
        "instance_id": runtime_state.get("instance_id"),
    }


def health_status() -> dict[str, Any]:
    with runtime_state_lock:
        state_snapshot = dict(runtime_state)

    return {
        "status": (
            "stopping" if shutdown_event.is_set() else "healthy"
        ),
        "name": AGENT_NAME,
        "version": VERSION,
        "project_version": PROJECT_VERSION,
        "timestamp": utc_timestamp(),
        "uptime_seconds": round(
            time.monotonic() - startup_time,
            2,
        ),
        "identity": process_identity(),
        "project_root": str(PROJECT_ROOT),
        "state": get_state_status(),
        "runtime": state_snapshot,
    }


def readiness_status() -> dict[str, Any]:
    with runtime_state_lock:
        ready = (
            not shutdown_event.is_set()
            and runtime_state["started"]
            and server is not None
        )

    return {
        "ready": ready,
        "status": "ready" if ready else "not_ready",
        "timestamp": utc_timestamp(),
    }


def runtime_status() -> dict[str, Any]:
    with runtime_state_lock:
        snapshot = dict(runtime_state)

    return {
        "status": (
            "running" if not shutdown_event.is_set() else "stopping"
        ),
        "version": VERSION,
        "project_version": PROJECT_VERSION,
        "identity": process_identity(),
        "uptime_seconds": round(
            time.monotonic() - startup_time,
            2,
        ),
        "runtime": snapshot,
    }


# =============================================================================
# PROCESS LOCKING
# =============================================================================

def acquire_process_lock() -> None:
    global process_lock_fd

    ensure_directory(RUNTIME_DIR)

    if LOCK_FILE.is_symlink() or PID_FILE.is_symlink():
        raise RuntimeError("Unsafe agent PID or lock file")

    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(
        LOCK_FILE,
        flags,
        0o600,
    )

    process_lock_fd = descriptor

    instance_id = str(uuid.uuid4())

    lock_payload = {
        "pid": os.getpid(),
        "instance_id": instance_id,
        "started_at": utc_timestamp(),
        "version": VERSION,
        "hostname": platform.node(),
    }

    try:
        os.write(descriptor, json_bytes(lock_payload))
        os.fsync(descriptor)

        pid_fd = os.open(
            PID_FILE,
            flags,
            0o600,
        )

        try:
            os.write(pid_fd, f"{os.getpid()}\n".encode("ascii"))
            os.fsync(pid_fd)
        finally:
            os.close(pid_fd)

        with runtime_state_lock:
            runtime_state["instance_id"] = instance_id

    except Exception:
        os.close(descriptor)
        process_lock_fd = None

        # Remove only the lock created by this process.
        with contextlib.suppress(OSError):
            if LOCK_FILE.is_file() and not LOCK_FILE.is_symlink():
                LOCK_FILE.unlink()

        raise


def release_process_lock() -> None:
    global process_lock_fd

    if process_lock_fd is None:
        return

    try:
        if LOCK_FILE.is_file() and not LOCK_FILE.is_symlink():
            data = safe_json_load(LOCK_FILE)

            if (
                data.get("pid") == os.getpid()
                and data.get("instance_id") == runtime_state.get("instance_id")
            ):
                LOCK_FILE.unlink()

        if PID_FILE.is_file() and not PID_FILE.is_symlink():
            content = PID_FILE.read_text(encoding="ascii").strip()

            if content == str(os.getpid()):
                PID_FILE.unlink()

    except (OSError, ValueError, json.JSONDecodeError):
        logger.exception("Could not safely release agent lock")

    finally:
        os.close(process_lock_fd)
        process_lock_fd = None


# =============================================================================
# RATE LIMITING
# =============================================================================

class RateLimiter:
    def __init__(self, limit: int, window: int) -> None:
        self.limit = limit
        self.window = window
        self.lock = threading.Lock()
        self.clients: dict[str, deque[float]] = {}

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window

        with self.lock:
            requests = self.clients.setdefault(key, deque())

            while requests and requests[0] < cutoff:
                requests.popleft()

            if len(requests) >= self.limit:
                return False

            requests.append(now)

            if len(self.clients) > 2_000:
                for client in list(self.clients):
                    history = self.clients[client]

                    while history and history[0] < cutoff:
                        history.popleft()

                    if not history:
                        self.clients.pop(client, None)

            return True


# =============================================================================
# HTTP API
# =============================================================================

class AgentHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = False
    daemon_threads = True
    request_queue_size = 64


class AgentRequestHandler(BaseHTTPRequestHandler):
    server_version = f"MedOrbitsLocalAgent/{VERSION}"
    sys_version = ""
    protocol_version = "HTTP/1.1"

    def setup(self) -> None:
        super().setup()
        self.connection.settimeout(
            configuration.get(
                "request_timeout",
                DEFAULT_REQUEST_TIMEOUT,
            )
        )

    def log_message(self, format_string: str, *args: Any) -> None:
        log_event(
            "http_request",
            client=self.client_address[0],
            message=(format_string % args)[:1_000],
        )

    def send_json(
        self,
        status: int,
        payload: dict[str, Any],
    ) -> None:
        try:
            body = json_bytes(payload)
        except (TypeError, ValueError):
            status = 500
            body = json_bytes(
                error_response("Response serialization failed")
            )

        if len(body) > MAX_RESPONSE_BYTES:
            status = 500
            body = json_bytes(
                error_response("Response exceeds size limit")
            )

        try:
            self.send_response(status)
            self.send_header(
                "Content-Type",
                "application/json; charset=utf-8",
            )
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(body)
            self.wfile.flush()

        except (BrokenPipeError, ConnectionResetError, OSError):
            log_event(
                "http_response_connection_closed",
                level=logging.WARNING,
            )

        self.close_connection = True

    def authenticate(self) -> bool:
        if not configuration["authentication_enabled"]:
            return True

        authorization = self.headers.get("Authorization", "")
        scheme, separator, supplied_token = authorization.partition(" ")

        if (
            not separator
            or scheme.lower() != "bearer"
            or not supplied_token
        ):
            return False

        expected = configuration["authentication_token"]

        return hmac.compare_digest(
            supplied_token.encode("utf-8"),
            expected.encode("utf-8"),
        )

    def validate_origin(self) -> bool:
        origin = self.headers.get("Origin")

        if not origin:
            return True

        try:
            parsed = urlsplit(origin)

            if parsed.scheme not in {"http", "https"}:
                return False

            if not parsed.hostname:
                return False

            return (
                is_loopback_host(parsed.hostname)
                and parsed.path in {"", "/"}
                and not parsed.query
                and not parsed.fragment
                and parsed.username is None
                and parsed.password is None
            )

        except ValueError:
            return False

    def validate_request(self) -> bool:
        try:
            client_ip = ipaddress.ip_address(
                self.client_address[0]
            )

            if not client_ip.is_loopback:
                self.send_json(
                    403,
                    error_response("Loopback clients only"),
                )
                return False

        except ValueError:
            self.send_json(
                403,
                error_response("Invalid client address"),
            )
            return False

        if not self.validate_origin():
            self.send_json(
                403,
                error_response("Origin not permitted"),
            )
            return False

        if not self.authenticate():
            self.send_json(
                401,
                error_response("Authentication required"),
            )
            return False

        if rate_limiter is not None:
            if not rate_limiter.allow(self.client_address[0]):
                self.send_json(
                    429,
                    error_response("Rate limit exceeded"),
                )
                return False

        return True

    def read_json(self) -> dict[str, Any] | None:
        content_type = self.headers.get(
            "Content-Type",
            "",
        ).split(";")[0].strip().lower()

        if content_type != "application/json":
            return None

        if self.headers.get("Transfer-Encoding"):
            return None

        if self.headers.get("Expect"):
            return None

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None

        if length < 0 or length > configuration["max_request_bytes"]:
            return None

        if length == 0:
            return {}

        try:
            raw = self.rfile.read(length)

            if len(raw) != length:
                return None

            payload = json.loads(raw.decode("utf-8"))

        except (
            OSError,
            UnicodeDecodeError,
            json.JSONDecodeError,
        ):
            return None

        if not isinstance(payload, dict):
            return None

        return payload

    def get_request_path(self) -> str | None:
        try:
            parsed = urlsplit(self.path)
        except ValueError:
            return None

        if parsed.query or parsed.fragment:
            return None

        if parsed.scheme or parsed.netloc:
            return None

        if "%" in parsed.path or "\\" in parsed.path:
            return None

        return parsed.path

    def begin_request(self) -> bool:
        if request_semaphore is None:
            return True

        acquired = request_semaphore.acquire(blocking=False)

        if not acquired:
            self.send_json(
                503,
                error_response("Agent is at request capacity"),
            )
            return False

        with runtime_state_lock:
            runtime_state["active_requests"] += 1
            runtime_state["total_requests"] += 1

        self._request_semaphore_acquired = True
        return True

    def end_request(self) -> None:
        if getattr(self, "_request_semaphore_acquired", False):
            with runtime_state_lock:
                runtime_state["active_requests"] = max(
                    0,
                    runtime_state["active_requests"] - 1,
                )

            if request_semaphore is not None:
                request_semaphore.release()

            self._request_semaphore_acquired = False

    def handle_one_request(self) -> None:
        try:
            if not self.begin_request():
                return

            super().handle_one_request()

        finally:
            self.end_request()

    def do_GET(self) -> None:
        if not self.validate_request():
            return

        path = self.get_request_path()

        if path is None:
            self.send_json(
                400,
                error_response("Invalid request path"),
            )
            return

        routes = {
            "/health": lambda: (200, health_status()),
            "/ready": lambda: (200, readiness_status()),
            "/status": lambda: (200, runtime_status()),
            "/state": lambda: (200, get_state_status()),
        }

        route = routes.get(path)

        if route is None:
            self.send_json(
                404,
                error_response("Endpoint not found"),
            )
            return

        status, payload = route()
        self.send_json(status, payload)

    def do_POST(self) -> None:
        if not self.validate_request():
            return

        path = self.get_request_path()

        if path is None:
            self.send_json(
                400,
                error_response("Invalid request path"),
            )
            return

        payload = self.read_json()

        if payload is None:
            self.send_json(
                400,
                error_response("Invalid JSON request body"),
            )
            return

        routes = {
            "/inspect": self.handle_inspect,
            "/read": self.handle_read,
            "/write": self.handle_write,
            "/execute": self.handle_execute,
        }

        handler = routes.get(path)

        if handler is None:
            self.send_json(
                404,
                error_response("Endpoint not found"),
            )
            return

        try:
            status, result = handler(payload)
            self.send_json(status, result)

        except Exception:
            with runtime_state_lock:
                runtime_state["failed_requests"] += 1
                runtime_state["last_error"] = utc_timestamp()

            logger.exception("HTTP operation failed")

            self.send_json(
                500,
                error_response("Internal agent error"),
            )

    def do_PUT(self) -> None:
        self.send_json(405, error_response("Method not allowed"))

    def do_DELETE(self) -> None:
        self.send_json(405, error_response("Method not allowed"))

    def do_PATCH(self) -> None:
        self.send_json(405, error_response("Method not allowed"))

    def handle_inspect(
        self,
        payload: dict[str, Any],
    ) -> tuple[int, dict[str, Any]]:
        path = payload.get("path", ".")

        if not isinstance(path, str):
            return 400, error_response("Path must be a string")

        return 200, inspect_path(path)

    def handle_read(
        self,
        payload: dict[str, Any],
    ) -> tuple[int, dict[str, Any]]:
        path = payload.get("path")

        if not isinstance(path, str) or not path:
            return 400, error_response("A file path is required")

        result = read_project_file(path)

        return (200 if result["success"] else 400), result

    def handle_write(
        self,
        payload: dict[str, Any],
    ) -> tuple[int, dict[str, Any]]:
        path = payload.get("path")
        content = payload.get("content")

        if not isinstance(path, str) or not isinstance(content, str):
            return 400, error_response(
                "Path and content strings are required"
            )

        result = write_project_file(path, content)

        if not result["success"]:
            status = (
                403
                if "disabled" in result["error"].lower()
                else 400
            )
            return status, result

        return 200, result

    def handle_execute(
        self,
        payload: dict[str, Any],
    ) -> tuple[int, dict[str, Any]]:
        command = payload.get("command")
        timeout = payload.get("timeout", 60)

        if not isinstance(command, list):
            return 400, error_response(
                "Command must be an argument array"
            )

        if isinstance(timeout, bool) or not isinstance(timeout, int):
            return 400, error_response("Timeout must be an integer")

        result = execute_command(command, timeout)

        if not result["success"]:
            return 403, result

        return 200, result


# =============================================================================
# SERVER LIFECYCLE
# =============================================================================

def validate_runtime() -> None:
    if sys.version_info < MINIMUM_PYTHON:
        raise RuntimeError(
            "Python 3.12 or newer is required. "
            f"Detected: {platform.python_version()}"
        )

    if not PROJECT_ROOT.is_dir():
        raise RuntimeError("Project root is unavailable")

    if SCRIPT_DIR.is_symlink() or PROJECT_ROOT.is_symlink():
        raise RuntimeError("Agent directories must not be symlinks")

    if os.name == "posix" and hasattr(os, "getuid"):
        if os.getuid() == 0:
            raise RuntimeError("Running the agent as root is prohibited")


def start_server() -> None:
    global server
    global request_semaphore
    global rate_limiter

    validate_runtime()

    configuration.clear()
    configuration.update(load_configuration())

    request_semaphore = threading.BoundedSemaphore(
        configuration["max_concurrent_requests"]
    )

    rate_limiter = RateLimiter(
        configuration["rate_limit"],
        configuration["rate_window"],
    )

    server = AgentHTTPServer(
        (configuration["host"], configuration["port"]),
        AgentRequestHandler,
    )

    server.timeout = 0.5

    with runtime_state_lock:
        runtime_state["started"] = True

    log_event(
        "server_started",
        host=configuration["host"],
        port=configuration["port"],
        pid=os.getpid(),
        version=VERSION,
    )

    print(
        f"{AGENT_NAME} v{VERSION} listening on "
        f"{configuration['host']}:{configuration['port']}",
        flush=True,
    )

    try:
        server.serve_forever(poll_interval=0.5)

    finally:
        server.server_close()
        server = None

        with runtime_state_lock:
            runtime_state["started"] = False


def shutdown_agent(
    signum: int | None = None,
    frame: Any = None,
) -> None:
    del frame

    if shutdown_event.is_set():
        return

    shutdown_event.set()

    log_event(
        "shutdown_requested",
        signal=signum,
    )

    active_server = server

    if active_server is not None:
        threading.Thread(
            target=active_server.shutdown,
            name="medorbits-agent-shutdown",
            daemon=True,
        ).start()


# =============================================================================
# CLI DIAGNOSTICS
# =============================================================================

def check_agent() -> dict[str, Any]:
    checks: dict[str, Any] = {}

    checks["python_version"] = {
        "success": sys.version_info >= MINIMUM_PYTHON,
        "detected": platform.python_version(),
        "required": "3.12+",
    }

    checks["project_root"] = {
        "success": PROJECT_ROOT.is_dir(),
        "path": str(PROJECT_ROOT),
    }

    checks["configuration_directory"] = {
        "success": CONFIG_DIR.is_dir() and not CONFIG_DIR.is_symlink(),
        "path": str(CONFIG_DIR),
    }

    checks["state_directory"] = {
        "success": STATE_DIR.is_dir() and not STATE_DIR.is_symlink(),
        "path": str(STATE_DIR),
    }

    try:
        loaded_config = load_configuration()

        checks["configuration"] = {
            "success": True,
            "host": loaded_config["host"],
            "port": loaded_config["port"],
            "authentication_enabled": loaded_config[
                "authentication_enabled"
            ],
            "file_write_enabled": loaded_config["allow_file_write"],
            "command_execution_enabled": loaded_config[
                "allow_command_execution"
            ],
            "command_allowlist_size": len(loaded_config["commands"]),
        }

    except Exception as exc:
        checks["configuration"] = {
            "success": False,
            "error": str(exc),
        }

    overall_success = all(
        item.get("success", False)
        for item in checks.values()
    )

    return {
        "success": overall_success,
        "agent": AGENT_NAME,
        "version": VERSION,
        "project_version": PROJECT_VERSION,
        "timestamp": utc_timestamp(),
        "checks": checks,
    }


def print_json(payload: dict[str, Any]) -> None:
    print(
        json.dumps(
            payload,
            indent=2,
            ensure_ascii=False,
            default=str,
        )
    )


# =============================================================================
# MAIN
# =============================================================================

def build_argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="local-agent.py",
        description=AGENT_NAME,
    )

    parser.add_argument(
        "command",
        nargs="?",
        choices=("start", "check", "status", "version"),
        default="start",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print machine-readable JSON output",
    )

    return parser


def main() -> int:
    global configuration

    args = build_argument_parser().parse_args()

    if args.command == "version":
        result = {
            "name": AGENT_NAME,
            "version": VERSION,
            "project_version": PROJECT_VERSION,
            "python_minimum": "3.12",
        }

        if args.json:
            print_json(result)
        else:
            print(f"{AGENT_NAME} {VERSION}")

        return 0

    ensure_directory(RUNTIME_DIR)
    ensure_directory(LOG_DIR)

    initialize_logging()

    if args.command == "check":
        result = check_agent()
        print_json(result)
        return 0 if result["success"] else 1

    if args.command == "status":
        try:
            configuration = load_configuration()
        except Exception as exc:
            print_json(error_response(str(exc)))
            return 1

        print_json({
            "success": True,
            **health_status(),
        })

        return 0

    try:
        configuration = load_configuration()

        acquire_process_lock()

        signal.signal(signal.SIGTERM, shutdown_agent)
        signal.signal(signal.SIGINT, shutdown_agent)

        if hasattr(signal, "SIGHUP"):
            signal.signal(signal.SIGHUP, shutdown_agent)

        start_server()

    except KeyboardInterrupt:
        shutdown_agent(signal.SIGINT)

    except OSError as exc:
        log_event(
            "server_os_error",
            error=str(exc),
            level=logging.ERROR,
        )
        logger.exception("Agent operating-system error")
        return 1

    except Exception:
        logger.exception("Fatal agent error")
        return 1

    finally:
        if server is not None:
            with contextlib.suppress(Exception):
                server.server_close()

        release_process_lock()

        log_event("server_stopped")

    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        logger.exception("Unrecoverable agent failure")
        sys.exit(1)
