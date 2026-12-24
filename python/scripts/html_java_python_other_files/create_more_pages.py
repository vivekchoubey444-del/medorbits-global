#!/usr/bin/env python3
"""
MedOrbits Create More Pages Controller
=======================================

File:
    python/scripts/html_java_python_other_files/create_more_pages.py

Purpose:
    1. Act as a separate controller for html_creation_ref_index.py.
    2. Reuse its repository discovery and AI generation engine.
    3. Support scan, plan, apply and automation-branch publishing.
    4. Support daily and every-two-day scheduling.
    5. Record controller execution reports.
    6. Prevent concurrent controller executions.
    7. Preserve the existing generator as the single generation engine.

Python:
    3.12+

Required companion:
    html_creation_ref_index.py

Environment:
    OPENAI_API_KEY
    OPENAI_MODEL
    OPENAI_BASE_URL (optional)

Safety:
    - Planning is the default.
    - No direct source generation is implemented here.
    - All generation is delegated to html_creation_ref_index.py.
    - Publishing requires --push.
    - The companion script controls Git branch restrictions.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import subprocess
import sys
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# VERSION AND CONFIGURATION
# ============================================================

SCRIPT_NAME = "create_more_pages"
SCRIPT_VERSION = "1.0.0"
MINIMUM_PYTHON = (3, 12)

COMPANION_SCRIPT_NAME = "html_creation_ref_index.py"

AUTOMATION_DIRECTORY = Path(
    ".automation/html-page-creation-controller"
)

REPORT_DIRECTORY = AUTOMATION_DIRECTORY / "reports"
STATE_FILE = AUTOMATION_DIRECTORY / "state.json"
LOCK_FILE = AUTOMATION_DIRECTORY / "controller.lock"

DEFAULT_SCHEDULE = "daily"

SUPPORTED_SCHEDULES = {
    "daily",
    "every-2-days",
}

DEFAULT_TIMEOUT_SECONDS = 3600
MAX_REPORT_HISTORY = 100

LOG = logging.getLogger(SCRIPT_NAME)


# ============================================================
# DATA STRUCTURES
# ============================================================

@dataclass
class ControllerResult:
    status: str
    mode: str
    started_at: str
    completed_at: str | None = None

    repository: str | None = None
    companion_script: str | None = None

    exit_code: int | None = None
    duration_seconds: float = 0.0

    command: list[str] = field(default_factory=list)

    stdout: str = ""
    stderr: str = ""

    report_path: str | None = None

    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


# ============================================================
# GENERAL UTILITIES
# ============================================================

def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat()


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as file_handle:
        for chunk in iter(
            lambda: file_handle.read(1024 * 1024),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = path.with_suffix(
        path.suffix + ".tmp"
    )

    temporary.write_text(
        json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
            default=str,
        ),
        encoding="utf-8",
        newline="\n",
    )

    os.replace(temporary, path)


def read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default

    try:
        return json.loads(
            path.read_text(encoding="utf-8")
        )
    except (OSError, json.JSONDecodeError) as exc:
        raise RuntimeError(
            f"Could not read JSON file {path}: {exc}"
        ) from exc


def relative_to_root(path: Path, root: Path) -> str:
    return path.resolve().relative_to(
        root.resolve()
    ).as_posix()


# ============================================================
# REPOSITORY DISCOVERY
# ============================================================

def find_repository_root(
    start: Path | None = None,
) -> Path:
    current = (
        start or Path.cwd()
    ).resolve()

    if current.is_file():
        current = current.parent

    for candidate in (current, *current.parents):
        if (candidate / ".git").exists():
            return candidate

    raise RuntimeError(
        "Git repository root was not found. "
        "Run the controller inside the repository."
    )


def validate_repository_root(root: Path) -> Path:
    root = root.resolve()

    if not root.exists():
        raise RuntimeError(
            f"Repository directory does not exist: {root}"
        )

    if not root.is_dir():
        raise RuntimeError(
            f"Repository root is not a directory: {root}"
        )

    if not (root / ".git").exists():
        raise RuntimeError(
            "Selected directory is not a Git repository."
        )

    return root


# ============================================================
# COMPANION SCRIPT DISCOVERY
# ============================================================

def locate_companion_script(
    root: Path,
    explicit_path: Path | None = None,
) -> Path:
    """
    Locate the existing HTML creation reference index script.

    The default location is relative to the repository root.
    """

    if explicit_path:
        candidate = explicit_path

        if not candidate.is_absolute():
            candidate = root / candidate

        candidate = candidate.resolve()

    else:
        candidate = (
            root
            / "python"
            / "scripts"
            / "html_java_python_other_files"
            / COMPANION_SCRIPT_NAME
        ).resolve()

    try:
        candidate.relative_to(root.resolve())
    except ValueError as exc:
        raise RuntimeError(
            "Companion script must be inside the repository."
        ) from exc

    if not candidate.exists():
        raise RuntimeError(
            "Required companion script was not found: "
            f"{candidate}"
        )

    if not candidate.is_file():
        raise RuntimeError(
            f"Companion path is not a file: {candidate}"
        )

    if candidate.is_symlink():
        raise RuntimeError(
            "Companion script must not be a symbolic link."
        )

    if candidate.name != COMPANION_SCRIPT_NAME:
        raise RuntimeError(
            "Unexpected companion script filename."
        )

    return candidate


# ============================================================
# ENVIRONMENT CHECKS
# ============================================================

def validate_python_version() -> None:
    if sys.version_info < MINIMUM_PYTHON:
        raise RuntimeError(
            "Python 3.12 or newer is required."
        )


def validate_ai_environment(
    require_api: bool,
) -> list[str]:
    warnings: list[str] = []

    if not require_api:
        return warnings

    if not os.getenv("OPENAI_API_KEY", "").strip():
        raise RuntimeError(
            "OPENAI_API_KEY environment variable is missing."
        )

    if not os.getenv("OPENAI_MODEL", "").strip():
        raise RuntimeError(
            "OPENAI_MODEL environment variable is missing."
        )

    return warnings


# ============================================================
# CONTROLLER LOCK
# ============================================================

class ControllerLock:
    """
    Exclusive lock to prevent multiple controller instances.

    A stale lock is not automatically removed. Inspect the recorded
    process ID before manually removing a stale lock file.
    """

    def __init__(self, root: Path) -> None:
        self.root = root
        self.path = root / LOCK_FILE
        self.acquired = False

    def acquire(self) -> None:
        self.path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        payload = {
            "controller": SCRIPT_NAME,
            "version": SCRIPT_VERSION,
            "pid": os.getpid(),
            "started_at": iso_now(),
        }

        try:
            descriptor = os.open(
                self.path,
                os.O_CREAT | os.O_EXCL | os.O_WRONLY,
                0o600,
            )

        except FileExistsError as exc:
            existing = read_json(
                self.path,
                default={},
            )

            raise RuntimeError(
                "Another controller instance may already be running. "
                f"Existing lock information: {existing}. "
                "Check the process before removing the lock."
            ) from exc

        try:
            with os.fdopen(
                descriptor,
                "w",
                encoding="utf-8",
            ) as file_handle:
                json.dump(
                    payload,
                    file_handle,
                    indent=2,
                )
                file_handle.write("\n")

            self.acquired = True

        except Exception:
            self.path.unlink(missing_ok=True)
            raise

    def release(self) -> None:
        if not self.acquired:
            return

        try:
            current = read_json(
                self.path,
                default={},
            )

            if current.get("pid") == os.getpid():
                self.path.unlink(missing_ok=True)

        finally:
            self.acquired = False


# ============================================================
# COMPANION COMMAND CONSTRUCTION
# ============================================================

def build_companion_command(
    companion: Path,
    root: Path,
    mode: str,
    schedule: str,
    force: bool,
    push: bool,
    verbose: bool,
) -> list[str]:
    """
    Construct commands supported by html_creation_ref_index.py.

    Supported companion arguments:
        --root
        --scan
        --plan
        --apply
        --push
        --schedule
        --force
        --verbose
    """

    command = [
        sys.executable,
        str(companion),
        "--root",
        str(root),
    ]

    if mode == "scan":
        command.append("--scan")

    elif mode == "plan":
        command.extend([
            "--plan",
            "--schedule",
            schedule,
        ])

    elif mode == "apply":
        command.extend([
            "--apply",
            "--schedule",
            schedule,
        ])

    else:
        raise ValueError(
            f"Unsupported controller mode: {mode}"
        )

    if force:
        command.append("--force")

    if push:
        if mode != "apply":
            raise ValueError(
                "Publishing is only allowed in apply mode."
            )

        command.append("--push")

    if verbose:
        command.append("--verbose")

    return command


# ============================================================
# COMPANION EXECUTION
# ============================================================

def execute_companion(
    command: list[str],
    root: Path,
    timeout: int,
) -> subprocess.CompletedProcess[str]:
    """
    Execute the existing reference-index generator.

    shell=False prevents shell command interpretation.
    """

    LOG.info(
        "Executing companion generator."
    )

    LOG.debug(
        "Command: %s",
        command,
    )

    return subprocess.run(
        command,
        cwd=root,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
        shell=False,
        env=os.environ.copy(),
    )


# ============================================================
# REPORT AND STATE MANAGEMENT
# ============================================================

def load_state(root: Path) -> dict[str, Any]:
    state = read_json(
        root / STATE_FILE,
        default=None,
    )

    if state is None:
        return {
            "schema_version": "1.0.0",
            "controller": SCRIPT_NAME,
            "version": SCRIPT_VERSION,
            "last_execution": None,
            "successful_executions": 0,
            "failed_executions": 0,
            "runs": [],
        }

    if not isinstance(state, dict):
        raise RuntimeError(
            "Controller state must be a JSON object."
        )

    state.setdefault("runs", [])
    state.setdefault("successful_executions", 0)
    state.setdefault("failed_executions", 0)

    return state


def save_state(
    root: Path,
    state: dict[str, Any],
) -> None:
    write_json(
        root / STATE_FILE,
        state,
    )


def write_execution_report(
    root: Path,
    result: ControllerResult,
) -> str:
    report_directory = root / REPORT_DIRECTORY

    report_directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    timestamp = utc_now().strftime(
        "%Y%m%d-%H%M%S"
    )

    report_path = (
        report_directory
        / f"execution-{timestamp}.json"
    )

    payload = {
        "schema_version": "1.0.0",
        "controller": SCRIPT_NAME,
        "controller_version": SCRIPT_VERSION,
        "execution": asdict(result),
        "metadata": {
            "generation_engine": COMPANION_SCRIPT_NAME,
            "generation_engine_sha256": (
                sha256_file(Path(result.companion_script))
                if result.companion_script
                and Path(result.companion_script).is_file()
                else None
            ),
            "source_generation_delegated": True,
            "controller_modifies_source_files": False,
        },
    }

    write_json(
        report_path,
        payload,
    )

    return relative_to_root(
        report_path,
        root,
    )


def update_controller_state(
    root: Path,
    result: ControllerResult,
) -> None:
    state = load_state(root)

    state["last_execution"] = result.completed_at

    if result.exit_code == 0:
        state["successful_executions"] += 1
    else:
        state["failed_executions"] += 1

    state["runs"].append({
        "started_at": result.started_at,
        "completed_at": result.completed_at,
        "mode": result.mode,
        "status": result.status,
        "exit_code": result.exit_code,
        "duration_seconds": result.duration_seconds,
        "report_path": result.report_path,
    })

    state["runs"] = state["runs"][-MAX_REPORT_HISTORY:]

    save_state(root, state)


# ============================================================
# MAIN CONTROLLER WORKFLOW
# ============================================================

def run_controller(
    root: Path,
    companion: Path,
    mode: str,
    schedule: str,
    force: bool,
    push: bool,
    verbose: bool,
    timeout: int,
) -> ControllerResult:
    started = utc_now()

    result = ControllerResult(
        status="starting",
        mode=mode,
        started_at=started.isoformat(),
        repository=str(root),
        companion_script=str(companion),
    )

    lock = ControllerLock(root)

    try:
        lock.acquire()

        validate_ai_environment(
            require_api=mode in {"plan", "apply"},
        )

        command = build_companion_command(
            companion=companion,
            root=root,
            mode=mode,
            schedule=schedule,
            force=force,
            push=push,
            verbose=verbose,
        )

        result.command = command

        execution_start = time.monotonic()

        process = execute_companion(
            command=command,
            root=root,
            timeout=timeout,
        )

        result.duration_seconds = round(
            time.monotonic() - execution_start,
            3,
        )

        result.exit_code = process.returncode
        result.stdout = process.stdout
        result.stderr = process.stderr

        if process.stdout:
            print(process.stdout, end="")

        if process.stderr:
            print(
                process.stderr,
                file=sys.stderr,
                end="",
            )

        if process.returncode == 0:
            result.status = "completed"
        else:
            result.status = "failed"
            result.errors.append(
                "Companion generator returned exit code "
                f"{process.returncode}."
            )

    except subprocess.TimeoutExpired as exc:
        result.status = "timeout"
        result.errors.append(
            f"Companion generator exceeded timeout of {timeout} seconds."
        )

        if isinstance(exc.stdout, bytes):
            result.stdout = exc.stdout.decode(
                "utf-8",
                errors="replace",
            )
        else:
            result.stdout = exc.stdout or ""

        if isinstance(exc.stderr, bytes):
            result.stderr = exc.stderr.decode(
                "utf-8",
                errors="replace",
            )
        else:
            result.stderr = exc.stderr or ""

    except Exception as exc:
        result.status = "failed"
        result.errors.append(str(exc))
        LOG.exception(
            "Controller execution failed."
        )

    finally:
        result.completed_at = iso_now()
        lock.release()

    result.report_path = write_execution_report(
        root,
        result,
    )

    update_controller_state(
        root,
        result,
    )

    return result


# ============================================================
# COMMAND-LINE INTERFACE
# ============================================================

def build_argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits standalone page-generation controller "
            "using html_creation_ref_index.py."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=None,
        help="Repository root. Defaults to Git-root discovery.",
    )

    parser.add_argument(
        "--engine",
        type=Path,
        default=None,
        help="Optional explicit path to html_creation_ref_index.py.",
    )

    mode = parser.add_mutually_exclusive_group()

    mode.add_argument(
        "--scan",
        action="store_true",
        help="Discover HTML index pages without calling the AI API.",
    )

    mode.add_argument(
        "--plan",
        action="store_true",
        help="Generate and validate a plan without applying source changes.",
    )

    mode.add_argument(
        "--apply",
        action="store_true",
        help="Apply validated generated files through the companion script.",
    )

    parser.add_argument(
        "--schedule",
        choices=sorted(SUPPORTED_SCHEDULES),
        default=DEFAULT_SCHEDULE,
        help="Scheduling interval.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Run even when the configured schedule is not due.",
    )

    parser.add_argument(
        "--push",
        action="store_true",
        help="Publish through the companion script's automation-branch workflow.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT_SECONDS,
        help="Maximum companion execution time in seconds.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable detailed logging.",
    )

    return parser


def print_summary(result: ControllerResult) -> None:
    print()
    print("=" * 64)
    print("MEDORBITS CREATE MORE PAGES CONTROLLER")
    print("=" * 64)

    print(f"Status:             {result.status}")
    print(f"Mode:               {result.mode}")
    print(f"Exit code:          {result.exit_code}")
    print(f"Duration:           {result.duration_seconds}s")
    print(f"Repository:         {result.repository}")
    print(f"Generation engine:  {result.companion_script}")
    print(f"Report:             {result.report_path}")

    print("=" * 64)

    for warning in result.warnings:
        print(f"WARNING: {warning}")

    for error in result.errors:
        print(f"ERROR: {error}")


def main() -> int:
    validate_python_version()

    parser = build_argument_parser()
    args = parser.parse_args()

    configure_logging(args.verbose)

    if args.timeout <= 0:
        parser.error("--timeout must be greater than zero.")

    if args.push and not args.apply:
        parser.error("--push requires --apply.")

    try:
        root = (
            args.root.resolve()
            if args.root
            else find_repository_root()
        )

        root = validate_repository_root(root)

        companion = locate_companion_script(
            root=root,
            explicit_path=args.engine,
        )

        if args.scan:
            mode = "scan"
        elif args.apply:
            mode = "apply"
        else:
            # Planning is the safe default.
            mode = "plan"

        result = run_controller(
            root=root,
            companion=companion,
            mode=mode,
            schedule=args.schedule,
            force=args.force,
            push=args.push,
            verbose=args.verbose,
            timeout=args.timeout,
        )

        print_summary(result)

        return (
            0
            if result.exit_code == 0
            else 1
        )

    except KeyboardInterrupt:
        LOG.warning(
            "Controller interrupted by user."
        )
        return 130

    except Exception as exc:
        LOG.exception(
            "Controller startup failed: %s",
            exc,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
