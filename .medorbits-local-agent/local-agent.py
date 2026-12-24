#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# Component : Local Agent
# File      : .medorbits-local-agent/local-agent.py
# Version   : 5.0.0
# Project   : 4.3.0
# Runtime   : Python >= 3.12
#
# PURPOSE
#   - Manage the complete MedOrbits repository.
#   - Inspect, search, read, create, update, move and delete files.
#   - Create and remove directories.
#   - Manage Git branches, commits, pulls, pushes and synchronization.
#   - Automate repository update workflows.
#   - Provide HTTP API and CLI access.
#   - Report health, runtime and operation status.
#
# SECURITY MODEL
#   - Localhost HTTP binding.
#   - Optional bearer-token authentication.
#   - Project-root path containment.
#   - Shell execution disabled.
#   - Git commands executed using argument arrays.
#   - Operational logging.
#
# =============================================================================

from __future__ import annotations

import argparse
import contextlib
import hashlib
import hmac
import ipaddress
import json
import logging
import os
import platform
import shutil
import signal
import stat
import subprocess
import sys
import threading
import time
import uuid

from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit


# =============================================================================
# VERSION AND PATHS
# =============================================================================

VERSION = "5.0.0"
PROJECT_VERSION = "4.3.0"
MINIMUM_PYTHON = (3, 12)

AGENT_NAME = "MedOrbits Local Agent"

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent.resolve()

CONFIG_DIR = PROJECT_ROOT / "config" / "local_agent"
CONFIG_FILE = CONFIG_DIR / "agent.config.json"

LEGACY_CONFIG_FILE = SCRIPT_DIR / "config" / "agent.config.json"

RUNTIME_DIR = SCRIPT_DIR / "runtime"
LOG_DIR = SCRIPT_DIR / "logs"
STATE_DIR = SCRIPT_DIR / "state"

PID_FILE = RUNTIME_DIR / "python-agent.pid"
LOCK_FILE = RUNTIME_DIR / "python-agent.lock"

LOG_FILE = LOG_DIR / "python-agent.jsonl"
ERROR_LOG_FILE = LOG_DIR / "python-agent-error.log"

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 4318

MAX_REQUEST_BYTES = 5 * 1024 * 1024
MAX_FILE_READ_BYTES = 10 * 1024 * 1024
MAX_FILE_WRITE_BYTES = 10 * 1024 * 1024
MAX_DIRECTORY_ENTRIES = 2_000
MAX_SEARCH_RESULTS = 500
MAX_COMMAND_TIMEOUT = 600

server: ThreadingHTTPServer | None = None
configuration: dict[str, Any] = {}

shutdown_event = threading.Event()
startup_time = time.monotonic()

logger = logging.getLogger("medorbits.local_agent")

process_lock_fd: int | None = None
request_semaphore: threading.BoundedSemaphore | None = None

runtime_state_lock = threading.RLock()

runtime_state: dict[str, Any] = {
    "started": False,
    "instance_id": None,
    "total_requests": 0,
    "failed_requests": 0,
    "active_requests": 0,
    "last_operation": None,
    "last_error": None,
}

ALLOWED_GIT_ACTIONS = {
    "status",
    "branches",
    "log",
    "diff",
    "fetch",
    "pull",
    "pull_rebase",
    "push",
    "add_all",
    "commit",
    "commit_push",
    "sync",
    "checkout",
    "create_branch",
    "current_branch",
    "remotes",
}


# =============================================================================
# UTILITIES
# =============================================================================

def utc_timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def json_bytes(value: Any) -> bytes:
    return json.dumps(
        value,
        ensure_ascii=False,
        separators=(",", ":"),
        default=str,
        allow_nan=False,
    ).encode("utf-8")


def success_response(**values: Any) -> dict[str, Any]:
    return {"success": True, **values}


def error_response(message: str, **values: Any) -> dict[str, Any]:
    return {"success": False, "error": message, **values}


def positive_integer(
    value: Any,
    default: int,
    maximum: int | None = None,
) -> int:
    try:
        result = int(value)
    except (TypeError, ValueError):
        result = default

    if result < 1:
        result = default

    if maximum is not None:
        result = min(result, maximum)

    return result


def parse_boolean(value: Any, default: bool = False) -> bool:
    if isinstance(value, bool):
        return value

    if value is None:
        return default

    value = str(value).strip().lower()

    if value in {"true", "1", "yes", "on", "enabled"}:
        return True

    if value in {"false", "0", "no", "off", "disabled"}:
        return False

    raise ValueError("Invalid boolean value")


def ensure_directory(path: Path, mode: int = 0o700) -> None:
    path.mkdir(parents=True, exist_ok=True)

    if path.is_symlink() or not path.is_dir():
        raise RuntimeError(f"Invalid directory: {path}")

    if os.name == "posix":
        path.chmod(mode)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def log_event(
    event: str,
    level: int = logging.INFO,
    **metadata: Any,
) -> None:
    safe_metadata = {}

    for key, value in metadata.items():
        if any(
            item in key.lower()
            for item in ("token", "password", "secret", "credential")
        ):
            safe_metadata[key] = "[REDACTED]"
        else:
            safe_metadata[key] = str(value)[:2_000]

    logger.log(
        level,
        event,
        extra={"event_data": safe_metadata},
    )

    with runtime_state_lock:
        runtime_state["last_operation"] = {
            "event": event,
            "timestamp": utc_timestamp(),
        }


# =============================================================================
# CONFIGURATION
# =============================================================================

def load_configuration() -> dict[str, Any]:
    config_path = CONFIG_FILE

    if not config_path.exists() and LEGACY_CONFIG_FILE.exists():
        config_path = LEGACY_CONFIG_FILE

    file_config: dict[str, Any] = {}

    if config_path.exists():
        if config_path.is_symlink():
            raise RuntimeError("Configuration file cannot be a symlink")

        with config_path.open("r", encoding="utf-8") as handle:
            file_config = json.load(handle)

        if not isinstance(file_config, dict):
            raise ValueError("Configuration must be a JSON object")

    config = {
        "host": os.getenv(
            "MEDORBITS_AGENT_HOST",
            file_config.get("host", DEFAULT_HOST),
        ),
        "port": int(os.getenv(
            "MEDORBITS_AGENT_PORT",
            file_config.get("port", DEFAULT_PORT),
        )),
        "authentication_enabled": parse_boolean(
            os.getenv(
                "MEDORBITS_AGENT_ENABLE_AUTHENTICATION",
                file_config.get("authentication_enabled", False),
            )
        ),
        "authentication_token": os.getenv(
            "MEDORBITS_AGENT_AUTH_TOKEN",
            file_config.get("authentication_token", ""),
        ),
        "allow_file_write": parse_boolean(
            os.getenv(
                "MEDORBITS_AGENT_ALLOW_FILE_WRITE",
                file_config.get("allow_file_write", True),
            )
        ),
        "allow_file_delete": parse_boolean(
            os.getenv(
                "MEDORBITS_AGENT_ALLOW_FILE_DELETE",
                file_config.get("allow_file_delete", True),
            )
        ),
        "allow_git_operations": parse_boolean(
            os.getenv(
                "MEDORBITS_AGENT_ALLOW_GIT",
                file_config.get("allow_git_operations", True),
            )
        ),
        "allow_git_push": parse_boolean(
            os.getenv(
                "MEDORBITS_AGENT_ALLOW_GIT_PUSH",
                file_config.get("allow_git_push", True),
            )
        ),
        "max_concurrent_requests": positive_integer(
            file_config.get("max_concurrent_requests", 50),
            50,
            500,
        ),
        "request_timeout": positive_integer(
            file_config.get("request_timeout", 30),
            30,
            300,
        ),
        "git_timeout": positive_integer(
            file_config.get("git_timeout", 300),
            300,
            MAX_COMMAND_TIMEOUT,
        ),
    }

    host = str(config["host"]).strip()

    try:
        if not ipaddress.ip_address(host).is_loopback:
            raise ValueError("Agent must bind to a loopback address")
    except ValueError as exc:
        raise ValueError("Only loopback IP addresses are supported") from exc

    if not 1 <= config["port"] <= 65535:
        raise ValueError("Invalid HTTP port")

    if (
        config["authentication_enabled"]
        and len(str(config["authentication_token"])) < 24
    ):
        raise ValueError("Authentication token must be at least 24 characters")

    config["host"] = host

    return config


# =============================================================================
# LOGGING
# =============================================================================

class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": utc_timestamp(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage()[:4_000],
        }

        metadata = getattr(record, "event_data", None)

        if isinstance(metadata, dict):
            payload["metadata"] = metadata

        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)

        return json.dumps(payload, ensure_ascii=False, default=str)


def initialize_logging() -> None:
    ensure_directory(LOG_DIR)

    logger.setLevel(logging.INFO)
    logger.handlers.clear()
    logger.propagate = False

    formatter = JsonFormatter()

    for path, level in (
        (LOG_FILE, logging.INFO),
        (ERROR_LOG_FILE, logging.ERROR),
    ):
        handler = logging.FileHandler(path, encoding="utf-8")
        handler.setLevel(level)
        handler.setFormatter(formatter)
        logger.addHandler(handler)

        if os.name == "posix":
            path.chmod(0o600)

    console = logging.StreamHandler()
    console.setFormatter(formatter)
    logger.addHandler(console)


# =============================================================================
# PROJECT FILESYSTEM
# =============================================================================

def resolve_project_path(
    relative_path: str,
    allow_root: bool = False,
) -> Path:
    if not isinstance(relative_path, str):
        raise ValueError("Path must be a string")

    if not relative_path or "\x00" in relative_path:
        raise ValueError("Invalid path")

    candidate = Path(relative_path)

    if candidate.is_absolute():
        raise ValueError("Use repository-relative paths")

    if ".." in candidate.parts:
        raise ValueError("Parent traversal is not permitted")

    current = PROJECT_ROOT

    for part in candidate.parts:
        if part in {"", "."}:
            continue

        current = current / part

        if current.is_symlink():
            raise ValueError("Symlink access is not permitted")

    resolved = current.resolve(strict=False)

    try:
        resolved.relative_to(PROJECT_ROOT)
    except ValueError as exc:
        raise ValueError("Path outside repository") from exc

    if resolved == PROJECT_ROOT and not allow_root:
        raise ValueError("A specific path is required")

    return resolved


def inspect_path(relative_path: str = ".") -> dict[str, Any]:
    try:
        target = resolve_project_path(relative_path, allow_root=True)

        if not target.exists():
            return error_response("Path not found")

        if target.is_file():
            info = target.stat()

            return success_response(
                type="file",
                path=str(target.relative_to(PROJECT_ROOT)),
                size=info.st_size,
                modified_at=datetime.fromtimestamp(
                    info.st_mtime,
                    timezone.utc,
                ).isoformat(),
            )

        if not target.is_dir():
            return error_response("Unsupported filesystem object")

        entries = []

        with os.scandir(target) as iterator:
            items = sorted(iterator, key=lambda item: item.name.lower())

            for item in items[:MAX_DIRECTORY_ENTRIES]:
                if item.is_symlink():
                    entries.append({
                        "name": item.name,
                        "type": "symlink",
                    })
                    continue

                info = item.stat(follow_symlinks=False)

                entries.append({
                    "name": item.name,
                    "type": (
                        "directory"
                        if stat.S_ISDIR(info.st_mode)
                        else "file"
                    ),
                    "size": info.st_size if stat.S_ISREG(info.st_mode) else None,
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

        if not target.is_file() or target.is_symlink():
            return error_response("File not found")

        if target.stat().st_size > MAX_FILE_READ_BYTES:
            return error_response("File exceeds read limit")

        data = target.read_bytes()

        return success_response(
            path=str(target.relative_to(PROJECT_ROOT)),
            content=data.decode("utf-8", errors="replace"),
            bytes_read=len(data),
            sha256=sha256(data),
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))


def write_project_file(
    relative_path: str,
    content: str,
    overwrite: bool = True,
) -> dict[str, Any]:
    if not configuration["allow_file_write"]:
        return error_response("File writing is disabled")

    if not isinstance(content, str):
        return error_response("Content must be a string")

    data = content.encode("utf-8")

    if len(data) > MAX_FILE_WRITE_BYTES:
        return error_response("File exceeds write limit")

    temporary: Path | None = None

    try:
        target = resolve_project_path(relative_path)
        target.parent.mkdir(parents=True, exist_ok=True)

        parent = target.parent.resolve(strict=True)

        try:
            parent.relative_to(PROJECT_ROOT)
        except ValueError:
            return error_response("Parent outside repository")

        target = parent / target.name

        if target.is_symlink():
            return error_response("Symlink target is not permitted")

        if target.exists() and not overwrite:
            return error_response("File already exists")

        if target.exists() and not target.is_file():
            return error_response("Target is not a regular file")

        import tempfile

        fd, temporary_name = tempfile.mkstemp(
            prefix=".medorbits-agent-",
            suffix=".tmp",
            dir=parent,
        )

        temporary = Path(temporary_name)

        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())

        os.replace(temporary, target)
        temporary = None

        log_event(
            "file_written",
            path=str(target.relative_to(PROJECT_ROOT)),
            size=len(data),
            sha256=sha256(data),
        )

        return success_response(
            path=str(target.relative_to(PROJECT_ROOT)),
            bytes_written=len(data),
            sha256=sha256(data),
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))

    finally:
        if temporary is not None:
            with contextlib.suppress(OSError):
                temporary.unlink()


def create_directory(relative_path: str) -> dict[str, Any]:
    try:
        target = resolve_project_path(relative_path)

        target.mkdir(parents=True, exist_ok=True)

        log_event(
            "directory_created",
            path=str(target.relative_to(PROJECT_ROOT)),
        )

        return success_response(
            path=str(target.relative_to(PROJECT_ROOT)),
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))


def delete_project_path(
    relative_path: str,
    recursive: bool = False,
) -> dict[str, Any]:
    if not configuration["allow_file_delete"]:
        return error_response("Deletion is disabled")

    try:
        target = resolve_project_path(relative_path)

        if not target.exists():
            return error_response("Path not found")

        if target.is_symlink():
            return error_response("Symlink deletion is not supported")

        if target.is_dir():
            if recursive:
                shutil.rmtree(target)
            else:
                target.rmdir()
        else:
            target.unlink()

        log_event(
            "path_deleted",
            path=str(target.relative_to(PROJECT_ROOT)),
            recursive=recursive,
        )

        return success_response(
            deleted=True,
            path=str(target.relative_to(PROJECT_ROOT)),
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))


def move_project_path(
    source_path: str,
    destination_path: str,
) -> dict[str, Any]:
    try:
        source = resolve_project_path(source_path)
        destination = resolve_project_path(destination_path)

        if not source.exists():
            return error_response("Source not found")

        if source.is_symlink() or destination.is_symlink():
            return error_response("Symlink movement is not supported")

        destination.parent.mkdir(parents=True, exist_ok=True)

        if destination.exists():
            return error_response("Destination already exists")

        shutil.move(str(source), str(destination))

        log_event(
            "path_moved",
            source=source_path,
            destination=destination_path,
        )

        return success_response(
            source=source_path,
            destination=destination_path,
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))


def search_project(
    query: str,
    directory: str = ".",
    extensions: list[str] | None = None,
    limit: int = 100,
) -> dict[str, Any]:
    if not isinstance(query, str) or not query:
        return error_response("Search query is required")

    try:
        root = resolve_project_path(directory, allow_root=True)
        results = []

        limit = min(positive_integer(limit, 100), MAX_SEARCH_RESULTS)

        for current_root, directories, files in os.walk(root):
            directories[:] = [
                name for name in directories
                if not (Path(current_root) / name).is_symlink()
                and name not in {
                    "node_modules",
                    ".git",
                    "__pycache__",
                }
            ]

            for filename in files:
                path = Path(current_root) / filename

                if path.is_symlink():
                    continue

                if extensions and path.suffix.lower() not in extensions:
                    continue

                try:
                    if path.stat().st_size > MAX_FILE_READ_BYTES:
                        continue

                    content = path.read_text(
                        encoding="utf-8",
                        errors="ignore",
                    )

                    for line_number, line in enumerate(content.splitlines(), 1):
                        if query.casefold() in line.casefold():
                            results.append({
                                "path": str(path.relative_to(PROJECT_ROOT)),
                                "line": line_number,
                                "text": line[:500],
                            })

                            if len(results) >= limit:
                                return success_response(
                                    results=results,
                                    truncated=True,
                                )

                except (OSError, UnicodeError):
                    continue

        return success_response(
            results=results,
            truncated=False,
            count=len(results),
        )

    except (OSError, ValueError) as exc:
        return error_response(str(exc))


# =============================================================================
# GIT OPERATIONS
# =============================================================================

def git_command(
    arguments: list[str],
    timeout: int | None = None,
) -> dict[str, Any]:
    if not configuration.get("allow_git_operations", True):
        return error_response("Git operations are disabled")

    if not isinstance(arguments, list) or not arguments:
        return error_response("Git arguments are required")

    if not all(isinstance(arg, str) and "\x00" not in arg for arg in arguments):
        return error_response("Invalid Git arguments")

    try:
        result = subprocess.run(
            ["git", *arguments],
            cwd=PROJECT_ROOT,
            shell=False,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout or configuration["git_timeout"],
            check=False,
        )

        output = {
            "success": result.returncode == 0,
            "return_code": result.returncode,
            "stdout": result.stdout[-50_000:],
            "stderr": result.stderr[-20_000:],
            "command": ["git", *arguments],
        }

        log_event(
            "git_command",
            arguments=arguments,
            return_code=result.returncode,
        )

        return output

    except subprocess.TimeoutExpired:
        return error_response("Git command timed out")

    except OSError as exc:
        return error_response(f"Git execution failed: {exc}")


def git_operation(
    action: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if action not in ALLOWED_GIT_ACTIONS:
        return error_response("Unsupported Git action")

    if not configuration.get("allow_git_operations", True):
        return error_response("Git operations are disabled")

    if action in {"push", "commit_push"} and not configuration.get(
        "allow_git_push",
        True,
    ):
        return error_response("Git push is disabled")

    message = payload.get("message", "")
    branch = payload.get("branch", "")

    if action == "status":
        return git_command(["status", "--short", "--branch"])

    if action == "branches":
        return git_command(["branch", "--all", "--verbose"])

    if action == "current_branch":
        return git_command(["branch", "--show-current"])

    if action == "remotes":
        return git_command(["remote", "-v"])

    if action == "log":
        return git_command([
            "log",
            "-20",
            "--date=iso-strict",
            "--pretty=format:%h %ad %an %s",
        ])

    if action == "diff":
        return git_command(["diff", "--stat"])

    if action == "fetch":
        return git_command(["fetch", "--all", "--prune"])

    if action == "pull":
        return git_command(["pull", "--ff-only"])

    if action == "pull_rebase":
        return git_command(["pull", "--rebase"])

    if action == "push":
        return git_command(["push"])

    if action == "add_all":
        return git_command(["add", "--all"])

    if action == "commit":
        if not isinstance(message, str) or not message.strip():
            return error_response("Commit message is required")

        return git_command(["commit", "-m", message])

    if action == "commit_push":
        if not isinstance(message, str) or not message.strip():
            return error_response("Commit message is required")

        added = git_command(["add", "--all"])

        if not added["success"]:
            return added

        committed = git_command(["commit", "-m", message])

        if not committed["success"]:
            return committed

        pushed = git_command(["push"])

        return {
            "success": pushed["success"],
            "added": added,
            "commit": committed,
            "push": pushed,
        }

    if action == "sync":
        fetched = git_command(["fetch", "--all", "--prune"])

        if not fetched["success"]:
            return fetched

        pulled = git_command(["pull", "--ff-only"])

        return {
            "success": pulled["success"],
            "fetch": fetched,
            "pull": pulled,
        }

    if action == "checkout":
        if not isinstance(branch, str) or not branch.strip():
            return error_response("Branch name is required")

        return git_command(["checkout", branch])

    if action == "create_branch":
        if not isinstance(branch, str) or not branch.strip():
            return error_response("Branch name is required")

        return git_command(["checkout", "-b", branch])

    return error_response("Git action not implemented")


# =============================================================================
# AUTOMATED UPDATE WORKFLOW
# =============================================================================

def automated_update(payload: dict[str, Any]) -> dict[str, Any]:
    """
    Repository update workflow.

    Supported modes:
      pull       - Fetch and fast-forward pull.
      commit     - Stage all changes and commit.
      commit_push - Stage, commit and push.
      sync       - Fetch and fast-forward pull.
    """

    mode = payload.get("mode", "sync")

    if mode == "pull" or mode == "sync":
        return git_operation("sync", payload)

    if mode == "commit":
        return git_operation("commit_push", {
            "message": payload.get("message", "Automated repository update"),
        })

    if mode == "commit_push":
        return git_operation("commit_push", {
            "message": payload.get("message", "Automated repository update"),
        })

    return error_response("Unsupported automated update mode")


# =============================================================================
# HEALTH AND STATUS
# =============================================================================

def process_identity() -> dict[str, Any]:
    return {
        "pid": os.getpid(),
        "ppid": os.getppid(),
        "hostname": platform.node(),
        "platform": platform.platform(),
        "python_version": platform.python_version(),
        "project_root": str(PROJECT_ROOT),
        "instance_id": runtime_state.get("instance_id"),
    }


def health_status() -> dict[str, Any]:
    with runtime_state_lock:
        state = dict(runtime_state)

    return {
        "status": "stopping" if shutdown_event.is_set() else "healthy",
        "name": AGENT_NAME,
        "version": VERSION,
        "project_version": PROJECT_VERSION,
        "timestamp": utc_timestamp(),
        "uptime_seconds": round(time.monotonic() - startup_time, 2),
        "identity": process_identity(),
        "runtime": state,
    }


def readiness_status() -> dict[str, Any]:
    ready = (
        server is not None
        and runtime_state["started"]
        and not shutdown_event.is_set()
    )

    return {
        "ready": ready,
        "status": "ready" if ready else "not_ready",
        "timestamp": utc_timestamp(),
    }


# =============================================================================
# PROCESS LOCK
# =============================================================================

def acquire_process_lock() -> None:
    global process_lock_fd

    ensure_directory(RUNTIME_DIR)

    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(LOCK_FILE, flags, 0o600)
    process_lock_fd = descriptor

    instance_id = str(uuid.uuid4())

    payload = {
        "pid": os.getpid(),
        "instance_id": instance_id,
        "started_at": utc_timestamp(),
        "version": VERSION,
    }

    try:
        os.write(descriptor, json_bytes(payload))
        os.fsync(descriptor)

        PID_FILE.write_text(str(os.getpid()), encoding="ascii")

        with runtime_state_lock:
            runtime_state["instance_id"] = instance_id

    except Exception:
        os.close(descriptor)
        process_lock_fd = None

        with contextlib.suppress(OSError):
            LOCK_FILE.unlink()

        raise


def release_process_lock() -> None:
    global process_lock_fd

    if process_lock_fd is None:
        return

    try:
        if LOCK_FILE.is_file() and not LOCK_FILE.is_symlink():
            content = json.loads(LOCK_FILE.read_text(encoding="utf-8"))

            if (
                content.get("pid") == os.getpid()
                and content.get("instance_id") == runtime_state.get("instance_id")
            ):
                LOCK_FILE.unlink()

        if PID_FILE.is_file() and not PID_FILE.is_symlink():
            if PID_FILE.read_text(encoding="ascii").strip() == str(os.getpid()):
                PID_FILE.unlink()

    except (OSError, ValueError, json.JSONDecodeError):
        logger.exception("Process lock cleanup failed")

    finally:
        os.close(process_lock_fd)
        process_lock_fd = None


# =============================================================================
# HTTP API
# =============================================================================

class AgentHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 128


class AgentRequestHandler(BaseHTTPRequestHandler):
    server_version = f"MedOrbitsLocalAgent/{VERSION}"
    sys_version = ""
    protocol_version = "HTTP/1.1"

    def setup(self) -> None:
        super().setup()
        self.connection.settimeout(
            configuration.get("request_timeout", 30)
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
        body = json_bytes(payload)

        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()

        with contextlib.suppress(OSError):
            self.wfile.write(body)

        self.close_connection = True

    def authenticate(self) -> bool:
        if not configuration["authentication_enabled"]:
            return True

        header = self.headers.get("Authorization", "")
        scheme, separator, token = header.partition(" ")

        if not separator or scheme.lower() != "bearer":
            return False

        expected = str(configuration["authentication_token"])

        return hmac.compare_digest(token, expected)

    def validate_client(self) -> bool:
        try:
            address = ipaddress.ip_address(self.client_address[0])

            if not address.is_loopback:
                self.send_json(403, error_response("Localhost only"))
                return False

        except ValueError:
            self.send_json(403, error_response("Invalid client address"))
            return False

        if not self.authenticate():
            self.send_json(401, error_response("Authentication required"))
            return False

        return True

    def read_body(self) -> dict[str, Any] | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None

        if length < 0 or length > MAX_REQUEST_BYTES:
            return None

        if length == 0:
            return {}

        try:
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError):
            return None

        return payload if isinstance(payload, dict) else None

    def get_route(self) -> str | None:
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

        if not request_semaphore.acquire(blocking=False):
            self.send_json(503, error_response("Request capacity reached"))
            return False

        with runtime_state_lock:
            runtime_state["active_requests"] += 1
            runtime_state["total_requests"] += 1

        self._acquired = True
        return True

    def end_request(self) -> None:
        if getattr(self, "_acquired", False):
            with runtime_state_lock:
                runtime_state["active_requests"] = max(
                    0,
                    runtime_state["active_requests"] - 1,
                )

            request_semaphore.release()
            self._acquired = False

    def handle_one_request(self) -> None:
        try:
            if not self.begin_request():
                return

            super().handle_one_request()

        finally:
            self.end_request()

    def do_GET(self) -> None:
        if not self.validate_client():
            return

        route = self.get_route()

        routes = {
            "/health": health_status,
            "/ready": readiness_status,
            "/status": health_status,
            "/inspect": lambda: inspect_path("."),
        }

        handler = routes.get(route)

        if handler is None:
            self.send_json(404, error_response("Endpoint not found"))
            return

        self.send_json(200, handler())

    def do_POST(self) -> None:
        if not self.validate_client():
            return

        route = self.get_route()
        payload = self.read_body()

        if payload is None:
            self.send_json(400, error_response("Invalid JSON body"))
            return

        try:
            result = self.dispatch(route, payload)
            status = 200 if result.get("success", True) else 400

            with runtime_state_lock:
                if status >= 400:
                    runtime_state["failed_requests"] += 1
                    runtime_state["last_error"] = utc_timestamp()

            self.send_json(status, result)

        except Exception:
            logger.exception("API operation failed")

            with runtime_state_lock:
                runtime_state["failed_requests"] += 1
                runtime_state["last_error"] = utc_timestamp()

            self.send_json(500, error_response("Internal agent error"))

    def dispatch(
        self,
        route: str | None,
        payload: dict[str, Any],
    ) -> dict[str, Any]:

        if route == "/inspect":
            return inspect_path(payload.get("path", "."))

        if route == "/read":
            return read_project_file(payload.get("path", ""))

        if route == "/write":
            return write_project_file(
                payload.get("path", ""),
                payload.get("content", ""),
                payload.get("overwrite", True),
            )

        if route == "/create":
            return write_project_file(
                payload.get("path", ""),
                payload.get("content", ""),
                False,
            )

        if route == "/mkdir":
            return create_directory(payload.get("path", ""))

        if route == "/delete":
            return delete_project_path(
                payload.get("path", ""),
                payload.get("recursive", False),
            )

        if route == "/move":
            return move_project_path(
                payload.get("source", ""),
                payload.get("destination", ""),
            )

        if route == "/search":
            return search_project(
                payload.get("query", ""),
                payload.get("directory", "."),
                payload.get("extensions"),
                payload.get("limit", 100),
            )

        if route == "/git":
            return git_operation(
                payload.get("action", ""),
                payload,
            )

        if route == "/automation/update":
            return automated_update(payload)

        return error_response("Endpoint not found")

    def do_DELETE(self) -> None:
        if not self.validate_client():
            return

        payload = self.read_body()

        if payload is None:
            self.send_json(400, error_response("Invalid JSON body"))
            return

        result = delete_project_path(
            payload.get("path", ""),
            payload.get("recursive", False),
        )

        self.send_json(
            200 if result["success"] else 400,
            result,
        )

    def do_PUT(self) -> None:
        self.do_POST()

    def do_PATCH(self) -> None:
        self.do_POST()


# =============================================================================
# SERVER LIFECYCLE
# =============================================================================

def validate_runtime() -> None:
    if sys.version_info < MINIMUM_PYTHON:
        raise RuntimeError("Python 3.12 or newer is required")

    if not PROJECT_ROOT.is_dir():
        raise RuntimeError("Repository root is unavailable")

    if SCRIPT_DIR.is_symlink() or PROJECT_ROOT.is_symlink():
        raise RuntimeError("Agent directories cannot be symlinks")


def start_server() -> None:
    global server
    global request_semaphore

    validate_runtime()

    configuration.clear()
    configuration.update(load_configuration())

    request_semaphore = threading.BoundedSemaphore(
        configuration["max_concurrent_requests"]
    )

    server = AgentHTTPServer(
        (configuration["host"], configuration["port"]),
        AgentRequestHandler,
    )

    with runtime_state_lock:
        runtime_state["started"] = True

    log_event(
        "agent_started",
        host=configuration["host"],
        port=configuration["port"],
        version=VERSION,
    )

    print(
        f"{AGENT_NAME} v{VERSION} listening at "
        f"http://{configuration['host']}:{configuration['port']}",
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

    log_event("shutdown_requested", signal=signum)

    if server is not None:
        threading.Thread(
            target=server.shutdown,
            daemon=True,
        ).start()


# =============================================================================
# CLI
# =============================================================================

def build_parser() -> argparse.ArgumentParser:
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

    parser.add_argument("--json", action="store_true")

    return parser


def print_json(value: dict[str, Any]) -> None:
    print(json.dumps(value, indent=2, ensure_ascii=False, default=str))


def check_agent() -> dict[str, Any]:
    checks = {
        "python": sys.version_info >= MINIMUM_PYTHON,
        "repository": PROJECT_ROOT.is_dir(),
        "runtime": RUNTIME_DIR.is_dir(),
        "logs": LOG_DIR.is_dir(),
        "git": shutil.which("git") is not None,
    }

    try:
        config = load_configuration()

        checks["configuration"] = True

        details = {
            "host": config["host"],
            "port": config["port"],
            "file_write": config["allow_file_write"],
            "file_delete": config["allow_file_delete"],
            "git": config["allow_git_operations"],
            "git_push": config["allow_git_push"],
        }

    except Exception as exc:
        checks["configuration"] = False
        details = {"error": str(exc)}

    return {
        "success": all(checks.values()),
        "agent": AGENT_NAME,
        "version": VERSION,
        "project_version": PROJECT_VERSION,
        "timestamp": utc_timestamp(),
        "checks": checks,
        "configuration": details,
    }


def main() -> int:
    args = build_parser().parse_args()

    if args.command == "version":
        result = {
            "name": AGENT_NAME,
            "version": VERSION,
            "project_version": PROJECT_VERSION,
            "minimum_python": "3.12",
        }

        if args.json:
            print_json(result)
        else:
            print(f"{AGENT_NAME} {VERSION}")

        return 0

    ensure_directory(RUNTIME_DIR)
    ensure_directory(LOG_DIR)
    ensure_directory(STATE_DIR)

    initialize_logging()

    if args.command == "check":
        result = check_agent()
        print_json(result)
        return 0 if result["success"] else 1

    if args.command == "status":
        try:
            configuration.update(load_configuration())
            print_json(health_status())
            return 0
        except Exception as exc:
            print_json(error_response(str(exc)))
            return 1

    try:
        configuration.update(load_configuration())

        acquire_process_lock()

        signal.signal(signal.SIGTERM, shutdown_agent)
        signal.signal(signal.SIGINT, shutdown_agent)

        if hasattr(signal, "SIGHUP"):
            signal.signal(signal.SIGHUP, shutdown_agent)

        start_server()

    except KeyboardInterrupt:
        shutdown_agent(signal.SIGINT)

    except Exception:
        logger.exception("Agent startup or runtime failure")
        return 1

    finally:
        if server is not None:
            with contextlib.suppress(Exception):
                server.server_close()

        release_process_lock()

        log_event("agent_stopped")

    return 0


if __name__ == "__main__":
    sys.exit(main())
