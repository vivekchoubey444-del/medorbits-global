#!/usr/bin/env python3

# =============================================================================
# MEDORBITS GLOBAL
# File: /local-agent/scripts/task-runner.py
# Version: 1.0.0
#
# Purpose:
#     Run a fixed set of repository utilities without executing arbitrary
#     commands or user-supplied shell text.
#
# Runtime:
#     Python 3.10+
#     Standard library only
#
# SUPPORTED TASKS
#     - validate: Repository structure and configuration validation.
#     - catalog: Repository file catalog generation.
#     - security: Heuristic secret-pattern audit.
#     - syntax: Repository syntax checks.
#
# AUTOMATION
#     - Sequential task orchestration.
#     - Optional stop-on-failure execution.
#     - Timestamped JSON execution reports.
#     - Per-task execution summaries.
#     - Configurable execution and output limits.
#
# SECURITY
#     - Fixed script allowlist.
#     - No shell execution.
#     - Repository-root confinement.
#     - Bounded execution time.
#     - Bounded captured output returned to the caller.
#     - Restricted subprocess environment.
#     - No source-file deletion or modification by this runner.
# =============================================================================

from __future__ import annotations

import argparse
import json
import os
import stat
import subprocess
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


VERSION = "1.3.0"

DEFAULT_TIMEOUT = 120
MAX_TIMEOUT = 1800

DEFAULT_OUTPUT_LIMIT = 12_000
MAX_OUTPUT_LIMIT = 100_000

DEFAULT_TASKS = ["validate", "syntax", "security"]

DEFAULT_REPORT_DIR = ".local-agent/reports"

ALLOWED_TASKS = {
    "validate": "local-agent/tools/validate_repository.py",
    "catalog": "local-agent/tools/file_catalog.py",
    "security": "local-agent/tools/security_audit.py",
    "syntax": "local-agent/tools/syntax_check.py",
}

ALLOWED_ENVIRONMENT_KEYS = {
    "PATH",
    "SYSTEMROOT",
    "WINDIR",
    "TEMP",
    "TMP",
    "TMPDIR",
    "LANG",
    "LC_ALL",
    "PYTHONIOENCODING",
}


class TaskRunnerError(RuntimeError):
    """Raised when a task cannot be safely started."""


# Support both:
#   python tools/task_runner.py
#   python -m tools.task_runner
try:
    from .repository_manager import (
        RepositoryError,
        resolve_root,
        write_report,
    )
except ImportError:
    try:
        from repository_manager import (
            RepositoryError,
            resolve_root,
            write_report,
        )
    except ImportError as exc:
        raise ImportError(
            "Cannot import repository_manager.py. "
            "Ensure it exists in the tools directory."
        ) from exc


def validate_integer(
    name: str,
    value: int,
    minimum: int,
    maximum: int,
) -> None:
    """Validate numeric runner configuration."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{name} must be an integer")

    if not minimum <= value <= maximum:
        raise ValueError(
            f"{name} must be between {minimum} and {maximum}"
        )


def resolve_project_root(value: str | Path) -> Path:
    """
    Resolve the MedOrbits project root.

    Accepts either:
    - The parent repository containing local-agent/tools/.
    - The local-agent directory itself.

    The returned path is always the parent repository root.
    """
    try:
        supplied_path = Path(value).expanduser()

        if supplied_path.is_symlink():
            raise TaskRunnerError(
                "Symbolic-link repository roots are not accepted."
            )

        supplied = supplied_path.resolve(strict=True)

    except TaskRunnerError:
        raise
    except (OSError, RuntimeError, ValueError) as exc:
        raise TaskRunnerError(
            f"Cannot resolve supplied repository path: {value}"
        ) from exc

    if not supplied.is_dir():
        raise TaskRunnerError(
            f"Repository path is not a directory: {supplied}"
        )

    if (
        supplied.name == "local-agent"
        and (supplied / "tools").is_dir()
    ):
        project_root = supplied.parent
    else:
        project_root = supplied

    if not (project_root / "local-agent" / "tools").is_dir():
        raise TaskRunnerError(
            "Cannot find local-agent/tools beneath the supplied "
            f"repository root: {project_root}"
        )

    return project_root


def validate_task_name(task: str) -> str:
    """Validate a task against the fixed allowlist."""
    if not isinstance(task, str) or task not in ALLOWED_TASKS:
        raise TaskRunnerError(
            f"Task is not allowlisted: {task}"
        )

    return task


def resolve_task_script(
    root: Path,
    task: str,
) -> Path:
    """Resolve an allowlisted script and reject symlink components."""
    task = validate_task_name(task)
    root = root.resolve(strict=True)

    relative = Path(ALLOWED_TASKS[task])

    if relative.is_absolute() or ".." in relative.parts:
        raise TaskRunnerError(
            "Invalid internal task script configuration."
        )

    script = root / relative
    current = root

    for component in relative.parts:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError as exc:
            raise TaskRunnerError(
                f"Required task script not found: {relative.as_posix()}"
            ) from exc
        except OSError as exc:
            raise TaskRunnerError(
                f"Cannot inspect task script: {exc}"
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise TaskRunnerError(
                f"Symbolic-link task paths are not permitted: {current}"
            )

    try:
        metadata = script.lstat()
    except OSError as exc:
        raise TaskRunnerError(
            f"Cannot inspect task script: {script}"
        ) from exc

    if not stat.S_ISREG(metadata.st_mode):
        raise TaskRunnerError(
            f"Task script is not a regular file: {script}"
        )

    try:
        script.resolve(strict=True).relative_to(root)
    except (ValueError, OSError, RuntimeError) as exc:
        raise TaskRunnerError(
            "Task script resolves outside the repository root."
        ) from exc

    return script


def build_subprocess_environment() -> dict[str, str]:
    """
    Create a minimal environment for child Python processes.

    No API tokens or unrelated application secrets are forwarded.
    """
    environment: dict[str, str] = {}

    for key in ALLOWED_ENVIRONMENT_KEYS:
        value = os.environ.get(key)

        if value:
            environment[key] = value

    environment["PYTHONDONTWRITEBYTECODE"] = "1"
    environment["PYTHONIOENCODING"] = "utf-8"

    return environment


def _read_tail(
    stream: Any,
    max_bytes: int,
) -> tuple[str, bool]:
    """Read only the final max_bytes from a temporary output stream."""
    stream.seek(0, os.SEEK_END)
    total_size = stream.tell()

    truncated = total_size > max_bytes
    stream.seek(max(0, total_size - max_bytes))

    data = stream.read(max_bytes)

    return data.decode("utf-8", errors="replace"), truncated


def run_task(
    root: Path,
    task: str,
    *,
    timeout: int = DEFAULT_TIMEOUT,
    output_limit: int = DEFAULT_OUTPUT_LIMIT,
) -> dict[str, Any]:
    """
    Execute one allowlisted repository utility.

    The task name is used only to select a fixed script.
    No task text is interpreted as a command or shell expression.
    """
    validate_integer("timeout", timeout, 1, MAX_TIMEOUT)

    validate_integer(
        "output_limit",
        output_limit,
        1,
        MAX_OUTPUT_LIMIT,
    )

    task = validate_task_name(task)
    root = resolve_project_root(root)
    script = resolve_task_script(root, task)

    command = [
        sys.executable,
        str(script),
        str(root),
    ]

    environment = build_subprocess_environment()
    timed_out = False

    with (
        tempfile.TemporaryFile(mode="w+b") as stdout_file,
        tempfile.TemporaryFile(mode="w+b") as stderr_file,
    ):
        try:
            completed = subprocess.run(
                command,
                cwd=str(root),
                stdin=subprocess.DEVNULL,
                stdout=stdout_file,
                stderr=stderr_file,
                timeout=timeout,
                check=False,
                shell=False,
                close_fds=True,
                env=environment,
            )

            returncode = completed.returncode

        except subprocess.TimeoutExpired:
            timed_out = True
            returncode = 124

            try:
                stderr_file.write(
                    b"\nERROR: Task exceeded its execution timeout.\n"
                )
            except OSError:
                pass

        except OSError as exc:
            raise TaskRunnerError(
                f"Could not start task {task}: {exc}"
            ) from exc

        stdout, stdout_truncated = _read_tail(
            stdout_file,
            output_limit,
        )

        stderr, stderr_truncated = _read_tail(
            stderr_file,
            output_limit,
        )

    return {
        "task": task,
        "returncode": returncode,
        "success": returncode == 0 and not timed_out,
        "timed_out": timed_out,
        "stdout": stdout,
        "stderr": stderr,
        "output_truncated": {
            "stdout": stdout_truncated,
            "stderr": stderr_truncated,
        },
        "timeout_seconds": timeout,
    }


def run_tasks(
    root: Path,
    tasks: Sequence[str],
    *,
    timeout: int = DEFAULT_TIMEOUT,
    output_limit: int = DEFAULT_OUTPUT_LIMIT,
    stop_on_failure: bool = False,
) -> list[dict[str, Any]]:
    """Run multiple allowlisted tasks sequentially."""
    if not tasks:
        raise ValueError(
            "At least one task must be selected"
        )

    results: list[dict[str, Any]] = []

    for task in tasks:
        try:
            result = run_task(
                root,
                task,
                timeout=timeout,
                output_limit=output_limit,
            )

        except (
            TaskRunnerError,
            OSError,
            ValueError,
            RuntimeError,
        ) as exc:
            result = {
                "task": task,
                "returncode": 2,
                "success": False,
                "timed_out": False,
                "stdout": "",
                "stderr": str(exc),
                "output_truncated": {
                    "stdout": False,
                    "stderr": False,
                },
                "timeout_seconds": timeout,
            }

        results.append(result)

        if stop_on_failure and not result["success"]:
            break

    return results


def build_execution_summary(
    results: list[dict[str, Any]],
) -> dict[str, Any]:
    """Build an aggregate task execution summary."""
    success_count = sum(
        result["success"] for result in results
    )

    failure_count = sum(
        not result["success"] for result in results
    )

    timeout_count = sum(
        result["timed_out"] for result in results
    )

    return {
        "task_count": len(results),
        "success_count": success_count,
        "failure_count": failure_count,
        "timeout_count": timeout_count,
        "all_successful": (
            len(results) > 0 and failure_count == 0
        ),
        "tasks": [
            {
                "task": result["task"],
                "success": result["success"],
                "returncode": result["returncode"],
                "timed_out": result["timed_out"],
            }
            for result in results
        ],
    }


def generate_execution_report(
    root: Path,
    results: list[dict[str, Any]],
    *,
    report_dir: str = DEFAULT_REPORT_DIR,
    stop_on_failure: bool = False,
) -> Path:
    """
    Create a timestamped JSON task execution report.

    Existing reports are never overwritten.
    """
    root = resolve_project_root(root)

    relative_dir = Path(report_dir)

    if (
        relative_dir.is_absolute()
        or ".." in relative_dir.parts
        or not relative_dir.parts
    ):
        raise TaskRunnerError(
            "Report directory must be a safe relative repository path."
        )

    summary = build_execution_summary(results)

    report = {
        "report_type": "task-runner-execution",
        "version": VERSION,
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "repository_root": str(root),
        "execution_policy": {
            "allowlisted_tasks_only": True,
            "shell_execution": False,
            "stop_on_failure": stop_on_failure,
            "source_files_modified_by_runner": False,
            "source_files_deleted_by_runner": False,
            "existing_reports_overwritten": False,
        },
        "summary": summary,
        "results": results,
    }

    timestamp = datetime.now(timezone.utc).strftime(
        "%Y%m%dT%H%M%SZ"
    )

    filename = (
        f"task-runner-{timestamp}-{os.getpid()}.json"
    )

    destination = relative_dir / filename

    try:
        return write_report(
            root,
            destination,
            report,
            overwrite=False,
        )
    except RepositoryError as exc:
        raise TaskRunnerError(
            f"Cannot generate execution report: {exc}"
        ) from exc


def format_results(
    results: list[dict[str, Any]],
) -> str:
    """Format task results for terminal output."""
    summary = build_execution_summary(results)

    lines = [
        f"MedOrbits Task Runner {VERSION}",
        f"Tasks executed: {summary[‘task_count’]}",
        f"Successful: {summary[‘success_count’]}",
        f"Failed: {summary[‘failure_count’]}",
        f"Timed out: {summary[‘timeout_count’]}",
    ]

    for result in results:
        lines.extend([
            "",
            (
                f"=== {result[‘task’]} "
                f"(exit {result[‘returncode’]}) ==="
            ),
            f"Success: {‘YES’ if result[‘success’] else ‘NO’}",
        ])

        if result["timed_out"]:
            lines.append("Status: TIMEOUT")

        if result["stdout"]:
            lines.extend([
                "STDOUT:",
                result["stdout"].rstrip(),
            ])

        if result["stderr"]:
            lines.extend([
                "STDERR:",
                result["stderr"].rstrip(),
            ])

        truncated = result["output_truncated"]

        if truncated["stdout"] or truncated["stderr"]:
            lines.append(
                "WARNING: Captured output was truncated."
            )

    return "\n".join(lines)


def build_parser() -> argparse.ArgumentParser:
    """Build the task runner command-line parser."""
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "root",
        nargs="?",
        default=".",
        help="MedOrbits repository root or local-agent directory.",
    )

    parser.add_argument(
        "--tasks",
        nargs="+",
        choices=sorted(ALLOWED_TASKS),
        default=None,
        help="Allowlisted tasks to execute.",
    )

    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help="Maximum execution time per task in seconds.",
    )

    parser.add_argument(
        "--output-limit",
        type=int,
        default=DEFAULT_OUTPUT_LIMIT,
        help="Maximum captured bytes returned per output stream.",
    )

    parser.add_argument(
        "--stop-on-failure",
        action="store_true",
        help="Stop executing subsequent tasks after the first failure.",
    )

    parser.add_argument(
        "--auto-report",
        action="store_true",
        help="Generate a timestamped JSON execution report.",
    )

    parser.add_argument(
        "--report-dir",
        default=DEFAULT_REPORT_DIR,
        help="Repository-relative directory for execution reports.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print machine-readable JSON results.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """Run the task runner."""
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        validate_integer(
            "timeout",
            args.timeout,
            1,
            MAX_TIMEOUT,
        )

        validate_integer(
            "output_limit",
            args.output_limit,
            1,
            MAX_OUTPUT_LIMIT,
        )

        root = resolve_project_root(args.root)

        tasks = args.tasks if args.tasks is not None else DEFAULT_TASKS

        results = run_tasks(
            root,
            tasks,
            timeout=args.timeout,
            output_limit=args.output_limit,
            stop_on_failure=args.stop_on_failure,
        )

        summary = build_execution_summary(results)

        report_path = None

        if args.auto_report:
            report_path = generate_execution_report(
                root,
                results,
                report_dir=args.report_dir,
                stop_on_failure=args.stop_on_failure,
            )

        if args.json:
            output = {
                "version": VERSION,
                "root": str(root),
                "summary": summary,
                "results": results,
                "report_path": (
                    report_path.relative_to(root).as_posix()
                    if report_path is not None
                    else None
                ),
            }

            print(
                json.dumps(
                    output,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )

        else:
            print(format_results(results))

            if report_path is not None:
                print(
                    "\nExecution report created: "
                    f"{report_path.relative_to(root).as_posix()}"
                )

        return 0 if summary["all_successful"] else 1

    except (
        TaskRunnerError,
        RepositoryError,
        OSError,
        ValueError,
    ) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


__all__ = [
    "VERSION",
    "DEFAULT_TASKS",
    "ALLOWED_TASKS",
    "TaskRunnerError",
    "validate_integer",
    "resolve_project_root",
    "validate_task_name",
    "resolve_task_script",
    "build_subprocess_environment",
    "run_task",
    "run_tasks",
    "build_execution_summary",
    "generate_execution_report",
    "format_results",
    "build_parser",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
