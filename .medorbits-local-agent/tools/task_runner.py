#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
File: local-agent/scripts/task-runner.py
Version: 1.4.0

PURPOSE
    Run a fixed set of repository utilities without executing arbitrary
    commands or user-supplied shell text.

RUNTIME
    Python 3.10+
    Standard library only.

SUPPORTED TASKS
    - validate: Repository structure and configuration validation.
    - catalog: Repository file catalog generation.
    - security: Heuristic secret-pattern audit.
    - syntax: Python syntax and JSON validation.

AUTOMATION
    - Sequential task orchestration.
    - Optional stop-on-failure execution.
    - Timestamped JSON execution reports.
    - Per-task execution summaries.
    - Configurable execution and output limits.

SECURITY
    - Fixed script allowlist.
    - No shell execution.
    - Repository-root confinement.
    - Symbolic-link rejection for task scripts and report paths.
    - Bounded execution time.
    - Bounded captured output.
    - Restricted subprocess environment.
    - No source-file deletion or modification by this runner.

LIMITATIONS
    - A timeout terminates the direct child process.
    - Filesystem checks cannot eliminate all concurrent filesystem races.
    - Allowlisted scripts retain their own filesystem permissions.
===============================================================================
"""

from __future__ import annotations

import argparse
import json
import os
import stat
import subprocess
import sys
import tempfile
import threading

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


# =============================================================================
# VERSION AND DEFAULTS
# =============================================================================

VERSION = "1.4.0"

DEFAULT_TIMEOUT = 120
MAX_TIMEOUT = 1800

DEFAULT_OUTPUT_LIMIT = 12_000
MAX_OUTPUT_LIMIT = 100_000

DEFAULT_TASKS = [
    "validate",
    "syntax",
    "security",
]

DEFAULT_REPORT_DIR = ".local-agent/reports"

READ_CHUNK_SIZE = 8192


# =============================================================================
# FIXED TASK ALLOWLIST
# =============================================================================

# These paths correspond to the repository files discussed in this project.
# Do not accept script paths from command-line arguments.

ALLOWED_TASKS = {
    "validate": "local-agent/scripts/validate-repository.py",
    "catalog": "local-agent/tools/file_catalog.py",
    "security": "local-agent/scripts/security-audit.py",
    "syntax": "local-agent/scripts/validate-syntax-json.py",
}


# =============================================================================
# SUBPROCESS ENVIRONMENT
# =============================================================================

ALLOWED_ENVIRONMENT_KEYS = {
    "PATH",
    "SYSTEMROOT",
    "WINDIR",
    "TEMP",
    "TMP",
    "TMPDIR",
    "LANG",
    "LC_ALL",
}


# =============================================================================
# EXCEPTIONS
# =============================================================================

class TaskRunnerError(RuntimeError):
    """Raised when a task cannot be safely started or completed."""


# =============================================================================
# INPUT VALIDATION
# =============================================================================

def validate_integer(
    name: str,
    value: int,
    minimum: int,
    maximum: int,
) -> None:
    """Validate numeric runner configuration."""

    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(
            f"{name} must be an integer"
        )

    if not minimum <= value <= maximum:
        raise ValueError(
            f"{name} must be between {minimum} and {maximum}"
        )


def validate_boolean(
    name: str,
    value: bool,
) -> None:
    """Validate boolean runner configuration."""

    if not isinstance(value, bool):
        raise TypeError(
            f"{name} must be a boolean"
        )


# =============================================================================
# REPOSITORY ROOT
# =============================================================================

def resolve_project_root(
    value: str | Path,
) -> Path:
    """
    Resolve the MedOrbits project root.

    Accepts either:
    - The parent repository containing local-agent/.
    - The local-agent directory itself.

    Always returns the parent repository root.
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

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise TaskRunnerError(
            f"Cannot resolve supplied repository path: {value}"
        ) from exc

    if not supplied.is_dir():
        raise TaskRunnerError(
            "Repository path is not a directory."
        )

    if (
        supplied.name == "local-agent"
        and (supplied / "tools").is_dir()
    ):
        project_root = supplied.parent
    else:
        project_root = supplied

    if not (
        project_root / "local-agent" / "scripts"
    ).is_dir():
        raise TaskRunnerError(
            "Cannot find local-agent/scripts beneath the supplied "
            "repository root."
        )

    return project_root


# =============================================================================
# PATH SECURITY
# =============================================================================

def ensure_inside_root(
    target: Path,
    root: Path,
) -> None:
    """Reject paths outside the repository root."""

    try:
        target.relative_to(root)

    except ValueError as exc:
        raise TaskRunnerError(
            "Path is outside the repository root."
        ) from exc


def reject_symlink_components(
    target: Path,
    root: Path,
) -> None:
    """Reject existing symbolic-link components below the repository root."""

    ensure_inside_root(target, root)

    current = root

    for component in target.relative_to(root).parts:
        current = current / component

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            continue

        except OSError as exc:
            raise TaskRunnerError(
                f"Cannot inspect filesystem path: {exc}"
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise TaskRunnerError(
                f"Symbolic-link paths are not permitted: {current}"
            )


# =============================================================================
# TASK VALIDATION
# =============================================================================

def validate_task_name(
    task: str,
) -> str:
    """Validate a task against the fixed allowlist."""

    if not isinstance(task, str):
        raise TaskRunnerError(
            "Task name must be a string."
        )

    if task not in ALLOWED_TASKS:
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

    if relative.is_absolute():
        raise TaskRunnerError(
            "Absolute task script paths are prohibited."
        )

    if any(
        part in {".", ".."}
        for part in relative.parts
    ):
        raise TaskRunnerError(
            "Invalid internal task script configuration."
        )

    script = root / relative

    reject_symlink_components(
        script,
        root,
    )

    try:
        metadata = script.lstat()

    except FileNotFoundError as exc:
        raise TaskRunnerError(
            f"Required task script not found: {relative.as_posix()}"
        ) from exc

    except OSError as exc:
        raise TaskRunnerError(
            f"Cannot inspect task script: {exc}"
        ) from exc

    if not stat.S_ISREG(metadata.st_mode):
        raise TaskRunnerError(
            f"Task script is not a regular file: {script}"
        )

    try:
        resolved = script.resolve(strict=True)
        resolved.relative_to(root)

    except (ValueError, OSError, RuntimeError) as exc:
        raise TaskRunnerError(
            "Task script resolves outside the repository root."
        ) from exc

    return resolved


# =============================================================================
# SUBPROCESS ENVIRONMENT
# =============================================================================

def build_subprocess_environment() -> dict[str, str]:
    """
    Create a restricted environment for child Python processes.

    Application API keys, cloud credentials, and unrelated environment
    variables are not intentionally forwarded.
    """

    environment: dict[str, str] = {}

    for key in ALLOWED_ENVIRONMENT_KEYS:
        value = os.environ.get(key)

        if value:
            environment[key] = value

    environment["PYTHONDONTWRITEBYTECODE"] = "1"
    environment["PYTHONIOENCODING"] = "utf-8"
    environment["PYTHONUTF8"] = "1"

    return environment


# =============================================================================
# BOUNDED OUTPUT CAPTURE
# =============================================================================

class BoundedOutput:
    """Thread-safe bounded tail buffer for subprocess output."""

    def __init__(
        self,
        max_bytes: int,
    ) -> None:
        validate_integer(
            "max_bytes",
            max_bytes,
            1,
            MAX_OUTPUT_LIMIT,
        )

        self.max_bytes = max_bytes
        self.buffer = bytearray()
        self.truncated = False
        self.error: OSError | None = None
        self.lock = threading.Lock()

    def append(
        self,
        chunk: bytes,
    ) -> None:
        """Retain only the most recent configured number of bytes."""

        if not chunk:
            return

        with self.lock:
            self.buffer.extend(chunk)

            if len(self.buffer) > self.max_bytes:
                excess = len(self.buffer) - self.max_bytes
                del self.buffer[:excess]
                self.truncated = True

    def read_from(
        self,
        stream: Any,
    ) -> None:
        """Drain a subprocess stream without retaining unlimited output."""

        try:
            while True:
                chunk = stream.read(READ_CHUNK_SIZE)

                if not chunk:
                    break

                self.append(chunk)

        except OSError as exc:
            self.error = exc

        finally:
            try:
                stream.close()
            except OSError:
                pass

    def get_text(self) -> str:
        """Return retained output as UTF-8 with replacement decoding."""

        with self.lock:
            return bytes(self.buffer).decode(
                "utf-8",
                errors="replace",
            )

    def is_truncated(self) -> bool:
        """Return whether earlier output was discarded."""

        with self.lock:
            return self.truncated


# =============================================================================
# TASK EXECUTION
# =============================================================================

def run_task(
    root: Path,
    task: str,
    *,
    timeout: int = DEFAULT_TIMEOUT,
    output_limit: int = DEFAULT_OUTPUT_LIMIT,
) -> dict[str, Any]:
    """
    Execute one allowlisted repository utility.

    The task name selects a fixed script.
    No shell is used.
    Standard output and standard error are drained concurrently.
    Retained output is limited independently for each stream.
    """

    validate_integer(
        "timeout",
        timeout,
        1,
        MAX_TIMEOUT,
    )

    validate_integer(
        "output_limit",
        output_limit,
        1,
        MAX_OUTPUT_LIMIT,
    )

    task = validate_task_name(task)
    root = resolve_project_root(root)

    script = resolve_task_script(
        root,
        task,
    )

    command = [
        sys.executable,
        str(script),
        str(root),
    ]

    environment = build_subprocess_environment()

    stdout_capture = BoundedOutput(output_limit)
    stderr_capture = BoundedOutput(output_limit)

    process: subprocess.Popen[bytes] | None = None
    stdout_thread: threading.Thread | None = None
    stderr_thread: threading.Thread | None = None

    timed_out = False
    returncode = 2

    try:
        process = subprocess.Popen(
            command,
            cwd=str(root),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            shell=False,
            close_fds=True,
            env=environment,
        )

        if process.stdout is None or process.stderr is None:
            raise TaskRunnerError(
                "Could not initialize subprocess output streams."
            )

        stdout_thread = threading.Thread(
            target=stdout_capture.read_from,
            args=(process.stdout,),
            name=f"task-{task}-stdout",
            daemon=True,
        )

        stderr_thread = threading.Thread(
            target=stderr_capture.read_from,
            args=(process.stderr,),
            name=f"task-{task}-stderr",
            daemon=True,
        )

        stdout_thread.start()
        stderr_thread.start()

        try:
            returncode = process.wait(
                timeout=timeout,
            )

        except subprocess.TimeoutExpired:
            timed_out = True

            process.kill()

            try:
                returncode = process.wait(timeout=5)

            except subprocess.TimeoutExpired:
                returncode = 124

        stdout_thread.join(timeout=5)
        stderr_thread.join(timeout=5)

        if stdout_thread.is_alive() or stderr_thread.is_alive():
            timed_out = True

    except TaskRunnerError:
        if process is not None and process.poll() is None:
            process.kill()
            process.wait()

        raise

    except OSError as exc:
        if process is not None and process.poll() is None:
            process.kill()
            process.wait()

        raise TaskRunnerError(
            f"Could not start task {task}: {exc}"
        ) from exc

    finally:
        if process is not None:
            for stream in (process.stdout, process.stderr):
                if stream is not None:
                    try:
                        stream.close()
                    except OSError:
                        pass

    stdout = stdout_capture.get_text()
    stderr = stderr_capture.get_text()

    if timed_out:
        timeout_message = (
            f"Task exceeded its {timeout}-second execution timeout."
        )

        stderr = (
            f"{stderr}\n{timeout_message}"
        ).strip()

        returncode = 124

    capture_errors = []

    if stdout_capture.error is not None:
        capture_errors.append(
            f"stdout capture error: {stdout_capture.error}"
        )

    if stderr_capture.error is not None:
        capture_errors.append(
            f"stderr capture error: {stderr_capture.error}"
        )

    if capture_errors:
        stderr = (
            f"{stderr}\n" + "; ".join(capture_errors)
        ).strip()

        if returncode == 0:
            returncode = 2

    return {
        "task": task,
        "script": ALLOWED_TASKS[task],
        "returncode": returncode,
        "success": returncode == 0 and not timed_out,
        "timed_out": timed_out,
        "stdout": stdout,
        "stderr": stderr,
        "output_truncated": {
            "stdout": stdout_capture.is_truncated(),
            "stderr": stderr_capture.is_truncated(),
        },
        "timeout_seconds": timeout,
        "output_limit_bytes_per_stream": output_limit,
    }


# =============================================================================
# SEQUENTIAL TASK ORCHESTRATION
# =============================================================================

def run_tasks(
    root: Path,
    tasks: Sequence[str],
    *,
    timeout: int = DEFAULT_TIMEOUT,
    output_limit: int = DEFAULT_OUTPUT_LIMIT,
    stop_on_failure: bool = False,
) -> list[dict[str, Any]]:
    """Run multiple allowlisted tasks sequentially."""

    if isinstance(tasks, (str, bytes)):
        raise TypeError(
            "tasks must be a sequence of task names, not a string."
        )

    if not tasks:
        raise ValueError(
            "At least one task must be selected."
        )

    validate_boolean(
        "stop_on_failure",
        stop_on_failure,
    )

    for task in tasks:
        validate_task_name(task)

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
                "script": ALLOWED_TASKS[task],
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
                "output_limit_bytes_per_stream": output_limit,
            }

        results.append(result)

        if stop_on_failure and not result["success"]:
            break

    return results


# =============================================================================
# EXECUTION SUMMARY
# =============================================================================

def build_execution_summary(
    results: list[dict[str, Any]],
) -> dict[str, Any]:
    """Build an aggregate task execution summary."""

    success_count = sum(
        bool(result["success"])
        for result in results
    )

    failure_count = sum(
        not bool(result["success"])
        for result in results
    )

    timeout_count = sum(
        bool(result["timed_out"])
        for result in results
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


# =============================================================================
# REPORT PATH VALIDATION
# =============================================================================

def validate_report_directory(
    report_dir: str | Path,
) -> Path:
    """Validate a repository-relative report directory."""

    try:
        relative = Path(report_dir)

        if relative.is_absolute() or not relative.parts:
            raise TaskRunnerError(
                "Report directory must be a non-empty relative path."
            )

        if any(
            part in {".", ".."}
            for part in relative.parts
        ):
            raise TaskRunnerError(
                "Report directory cannot contain traversal components."
            )

        return relative

    except TaskRunnerError:
        raise

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise TaskRunnerError(
            f"Invalid report directory: {exc}"
        ) from exc


# =============================================================================
# ATOMIC REPORT WRITING
# =============================================================================

def write_execution_report(
    root: Path,
    relative_path: Path,
    report: dict[str, Any],
) -> Path:
    """Write a JSON report without overwriting an existing file."""

    root = resolve_project_root(root)

    if relative_path.is_absolute():
        raise TaskRunnerError(
            "Report path must be repository-relative."
        )

    if any(
        part in {".", ".."}
        for part in relative_path.parts
    ):
        raise TaskRunnerError(
            "Report path contains traversal components."
        )

    target = root / relative_path

    ensure_inside_root(
        target,
        root,
    )

    reject_symlink_components(
        target,
        root,
    )

    try:
        target.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

    except OSError as exc:
        raise TaskRunnerError(
            f"Cannot create report directory: {exc}"
        ) from exc

    reject_symlink_components(
        target,
        root,
    )

    try:
        resolved_parent = target.parent.resolve(strict=True)
        resolved_parent.relative_to(root)

    except (OSError, RuntimeError, ValueError) as exc:
        raise TaskRunnerError(
            "Report directory resolves outside repository root."
        ) from exc

    if not resolved_parent.is_dir():
        raise TaskRunnerError(
            "Report parent is not a directory."
        )

    if target.exists() or target.is_symlink():
        raise TaskRunnerError(
            "Report already exists; overwriting is prohibited."
        )

    try:
        content = json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
            allow_nan=False,
        ) + "\n"

        encoded = content.encode("utf-8")

    except (TypeError, ValueError, RecursionError) as exc:
        raise TaskRunnerError(
            f"Cannot serialize execution report: {exc}"
        ) from exc

    temporary_name: str | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=resolved_parent,
            prefix=".task-runner.",
            suffix=".tmp",
            delete=False,
        ) as stream:
            temporary_name = stream.name

            stream.write(encoded)
            stream.flush()
            os.fsync(stream.fileno())

        reject_symlink_components(
            target,
            root,
        )

        try:
            os.link(
                temporary_name,
                target,
            )

        except FileExistsError as exc:
            raise TaskRunnerError(
                "Execution report already exists; it was not overwritten."
            ) from exc

        except OSError as exc:
            raise TaskRunnerError(
                "Cannot publish report atomically. "
                "The filesystem may not support hard links: "
                f"{exc}"
            ) from exc

        try:
            os.unlink(temporary_name)
            temporary_name = None

        except OSError as exc:
            raise TaskRunnerError(
                f"Report was created, but temporary cleanup failed: {exc}"
            ) from exc

        return target

    except TaskRunnerError:
        raise

    except OSError as exc:
        raise TaskRunnerError(
            f"Cannot write execution report: {exc}"
        ) from exc

    finally:
        if temporary_name is not None:
            try:
                Path(temporary_name).unlink(missing_ok=True)
            except OSError:
                pass


# =============================================================================
# EXECUTION REPORT GENERATION
# =============================================================================

def generate_execution_report(
    root: Path,
    results: list[dict[str, Any]],
    *,
    report_dir: str = DEFAULT_REPORT_DIR,
    stop_on_failure: bool = False,
) -> Path:
    """Create a timestamped JSON task execution report."""

    root = resolve_project_root(root)

    relative_dir = validate_report_directory(
        report_dir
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
            "bounded_output_capture": True,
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

    return write_execution_report(
        root,
        relative_dir / filename,
        report,
    )


# =============================================================================
# TERMINAL OUTPUT
# =============================================================================

def format_results(
    results: list[dict[str, Any]],
) -> str:
    """Format task results for terminal output."""

    summary = build_execution_summary(results)

    lines = [
        f"MedOrbits Task Runner {VERSION}",
        f"Tasks executed: {summary['task_count']}",
        f"Successful: {summary['success_count']}",
        f"Failed: {summary['failure_count']}",
        f"Timed out: {summary['timeout_count']}",
    ]

    for result in results:
        lines.extend([
            "",
            (
                f"=== {result['task']} "
                f"(exit {result['returncode']}) ==="
            ),
            f"Script: {result['script']}",
            f"Success: {'YES' if result['success'] else 'NO'}",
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


# =============================================================================
# COMMAND-LINE ARGUMENTS
# =============================================================================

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
        help="Maximum captured bytes retained per output stream.",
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


# =============================================================================
# APPLICATION ENTRY POINT
# =============================================================================

def main(
    argv: Sequence[str] | None = None,
) -> int:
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

        root = resolve_project_root(
            args.root
        )

        tasks = (
            args.tasks
            if args.tasks is not None
            else DEFAULT_TASKS
        )

        results = run_tasks(
            root,
            tasks,
            timeout=args.timeout,
            output_limit=args.output_limit,
            stop_on_failure=args.stop_on_failure,
        )

        summary = build_execution_summary(results)

        report_path: Path | None = None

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
            print(
                format_results(results)
            )

            if report_path is not None:
                print(
                    "\nExecution report created: "
                    f"{report_path.relative_to(root).as_posix()}"
                )

        return 0 if summary["all_successful"] else 1

    except (
        TaskRunnerError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )

        return 2


# =============================================================================
# PUBLIC API
# =============================================================================

__all__ = [
    "VERSION",
    "DEFAULT_TASKS",
    "ALLOWED_TASKS",
    "TaskRunnerError",
    "BoundedOutput",
    "validate_integer",
    "validate_boolean",
    "resolve_project_root",
    "ensure_inside_root",
    "reject_symlink_components",
    "validate_task_name",
    "resolve_task_script",
    "build_subprocess_environment",
    "run_task",
    "run_tasks",
    "build_execution_summary",
    "validate_report_directory",
    "write_execution_report",
    "generate_execution_report",
    "format_results",
    "build_parser",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
