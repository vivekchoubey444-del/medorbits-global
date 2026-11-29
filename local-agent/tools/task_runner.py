
#!/usr/bin/env python3
“””
MedOrbits Local Agent — Allowlisted Task Runner

Run a fixed set of repository utilities without executing arbitrary
commands or user-supplied shell text.

Python 3.10+
Standard-library only.

Supported tasks:
- validate: repository structure and configuration validation.
- catalog: repository file catalog generation.
- security: heuristic secret-pattern audit.
- syntax: repository syntax checks.

Security:
- Fixed script allowlist.
- No shell execution.
- Repository-root confinement.
- Bounded execution time.
- Bounded captured output.
- Restricted subprocess environment.
“””

from __future__ import annotations

import argparse
import os
import stat
import subprocess
import sys
import tempfile

from pathlib import Path
from typing import Any, Sequence


VERSION = “1.2.0”

DEFAULT_TIMEOUT = 120
MAX_TIMEOUT = 1800

DEFAULT_OUTPUT_LIMIT = 12_000
MAX_OUTPUT_LIMIT = 100_000

DEFAULT_TASKS = [“validate”, “syntax”, “security”]

ALLOWED_TASKS = {
    “validate”: “local-agent/tools/validate_repository.py”,
    “catalog”: “local-agent/tools/file_catalog.py”,
    “security”: “local-agent/tools/security_audit.py”,
    “syntax”: “local-agent/tools/syntax_check.py”,
}

# Environment variables required by common Python installations.
ALLOWED_ENVIRONMENT_KEYS = {
    “PATH”,
    “SYSTEMROOT”,
    “WINDIR”,
    “TEMP”,
    “TMP”,
    “TMPDIR”,
    “LANG”,
    “LC_ALL”,
    “PYTHONIOENCODING”,
}


class TaskRunnerError(RuntimeError):
    “””Raised when a task cannot be safely started.”””


def validate_integer(
    name: str,
    value: int,
    minimum: int,
    maximum: int,
) -> None:
    “””Validate numeric runner configuration.”””
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f”{name} must be an integer”)

    if not minimum <= value <= maximum:
        raise ValueError(
            f”{name} must be between {minimum} and {maximum}”
        )


def resolve_project_root(value: str | Path) -> Path:
    “””
    Resolve the MedOrbits project root.

    Accepts either:
    - The parent repository containing local-agent/tools/.
    - The local-agent directory itself.

    The returned path is always the parent repository root.
    “””
    try:
        supplied = Path(value).expanduser().resolve(strict=True)
    except (OSError, RuntimeError, ValueError) as exc:
        raise TaskRunnerError(
            f”Cannot resolve supplied repository path: {value}”
        ) from exc

    if not supplied.is_dir():
        raise TaskRunnerError(
            f”Repository path is not a directory: {supplied}”
        )

    if (
        supplied.name == “local-agent”
        and (supplied / “tools”).is_dir()
    ):
        project_root = supplied.parent
    else:
        project_root = supplied

    if not (project_root / “local-agent” / “tools”).is_dir():
        raise TaskRunnerError(
            “Cannot find local-agent/tools beneath the supplied “
            f”repository root: {project_root}”
        )

    return project_root


def validate_task_name(task: str) -> str:
    “””Validate a task against the fixed allowlist.”””
    if not isinstance(task, str) or task not in ALLOWED_TASKS:
        raise TaskRunnerError(
            f”Task is not allowlisted: {task}”
        )

    return task


def resolve_task_script(
    root: Path,
    task: str,
) -> Path:
    “””Resolve an allowlisted script and reject symlink components.”””
    task = validate_task_name(task)

    relative = Path(ALLOWED_TASKS[task])

    if relative.is_absolute() or “..” in relative.parts:
        raise TaskRunnerError(
            “Invalid internal task script configuration.”
        )

    script = root / relative
    current = root

    for component in relative.parts:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError as exc:
            raise TaskRunnerError(
                f”Required task script not found: {relative.as_posix()}”
            ) from exc
        except OSError as exc:
            raise TaskRunnerError(
                f”Cannot inspect task script: {exc}”
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise TaskRunnerError(
                f”Symbolic-link task paths are not permitted: {current}”
            )

    try:
        metadata = script.lstat()
    except OSError as exc:
        raise TaskRunnerError(
            f”Cannot inspect task script: {script}”
        ) from exc

    if not stat.S_ISREG(metadata.st_mode):
        raise TaskRunnerError(
            f”Task script is not a regular file: {script}”
        )

    try:
        script.resolve(strict=True).relative_to(root.resolve(strict=True))
    except (ValueError, OSError, RuntimeError) as exc:
        raise TaskRunnerError(
            “Task script resolves outside the repository root.”
        ) from exc

    return script


def build_subprocess_environment() -> dict[str, str]:
    “””
    Create a minimal environment for child Python processes.

    Python itself still requires the standard runtime environment.
    No API tokens or unrelated application secrets are forwarded.
    “””
    environment: dict[str, str] = {}

    for key in ALLOWED_ENVIRONMENT_KEYS:
        value = os.environ.get(key)

        if value:
            environment[key] = value

    environment[“PYTHONDONTWRITEBYTECODE”] = “1”
    environment[“PYTHONIOENCODING”] = “utf-8”

    return environment


def _read_tail(
    stream: Any,
    max_bytes: int,
) -> tuple[str, bool]:
    “””Read only the final max_bytes from a temporary output stream.”””
    stream.seek(0, os.SEEK_END)
    total_size = stream.tell()

    truncated = total_size > max_bytes
    stream.seek(max(0, total_size - max_bytes))

    data = stream.read(max_bytes)

    return data.decode(“utf-8”, errors=“replace”), truncated


def run_task(
    root: Path,
    task: str,
    *,
    timeout: int = DEFAULT_TIMEOUT,
    output_limit: int = DEFAULT_OUTPUT_LIMIT,
) -> dict[str, Any]:
    “””
    Execute one allowlisted repository utility.

    The task name is used only to select a fixed script.
    No task text is interpreted as a command or shell expression.
    “””
    validate_integer(“timeout”, timeout, 1, MAX_TIMEOUT)
    validate_integer(
        “output_limit”,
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
        tempfile.TemporaryFile(mode=“w+b”) as stdout_file,
        tempfile.TemporaryFile(mode=“w+b”) as stderr_file,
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
                    b”\nERROR: Task exceeded its execution timeout.\n”
                )
            except OSError:
                pass

        except OSError as exc:
            raise TaskRunnerError(
                f”Could not start task {task}: {exc}”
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
        “task”: task,
        “returncode”: returncode,
        “success”: returncode == 0 and not timed_out,
        “timed_out”: timed_out,
        “stdout”: stdout,
        “stderr”: stderr,
        “output_truncated”: {
            “stdout”: stdout_truncated,
            “stderr”: stderr_truncated,
        },
        “timeout_seconds”: timeout,
    }


def run_tasks(
    root: Path,
    tasks: Sequence[str],
    *,
    timeout: int = DEFAULT_TIMEOUT,
    output_limit: int = DEFAULT_OUTPUT_LIMIT,
) -> list[dict[str, Any]]:
    “””Run multiple allowlisted tasks sequentially.”””
    if not tasks:
        raise ValueError(“At least one task must be selected”)

    results: list[dict[str, Any]] = []

    for task in tasks:
        try:
            results.append(
                run_task(
                    root,
                    task,
                    timeout=timeout,
                    output_limit=output_limit,
                )
            )

        except (
            TaskRunnerError,
            OSError,
            ValueError,
            RuntimeError,
        ) as exc:
            results.append({
                “task”: task,
                “returncode”: 2,
                “success”: False,
                “timed_out”: False,
                “stdout”: “”,
                “stderr”: str(exc),
                “output_truncated”: {
                    “stdout”: False,
                    “stderr”: False,
                },
                “timeout_seconds”: timeout,
            })

    return results


def format_results(results: list[dict[str, Any]]) -> str:
    “””Format task results for terminal output.”””
    lines = [
        f”MedOrbits Task Runner {VERSION}”,
        f”Tasks executed: {len(results)}”,
    ]

    for result in results:
        lines.extend([
            “”,
            (
                f”=== {result[‘task’]} “
                f”(exit {result[‘returncode’]}) ===“
            ),
            f”Success: {‘YES’ if result[‘success’] else ‘NO’}”,
        ])

        if result[“timed_out”]:
            lines.append(“Status: TIMEOUT”)

        if result[“stdout”]:
            lines.extend([
                “STDOUT:”,
                result[“stdout”].rstrip(),
            ])

        if result[“stderr”]:
            lines.extend([
                “STDERR:”,
                result[“stderr”].rstrip(),
            ])

        truncated = result[“output_truncated”]

        if truncated[“stdout”] or truncated[“stderr”]:
            lines.append(
                “WARNING: Captured output was truncated.”
            )

    return “\n”.join(lines)


def build_parser() -> argparse.ArgumentParser:
    “””Build the task runner command-line parser.”””
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “root”,
        nargs=“?”,
        default=“.”,
        help=“MedOrbits repository root or local-agent directory.”,
    )

    parser.add_argument(
        “—tasks”,
        nargs=“+”,
        choices=sorted(ALLOWED_TASKS),
        default=DEFAULT_TASKS,
        help=“Allowlisted tasks to execute.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“Maximum execution time per task in seconds.”,
    )

    parser.add_argument(
        “—output-limit”,
        type=int,
        default=DEFAULT_OUTPUT_LIMIT,
        help=“Maximum captured bytes per output stream.”,
    )

    parser.add_argument(
        “—json”,
        action=“store_true”,
        help=“Print machine-readable JSON results.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    “””Run the task runner.”””
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        validate_integer(
            “timeout”,
            args.timeout,
            1,
            MAX_TIMEOUT,
        )

        validate_integer(
            “output_limit”,
            args.output_limit,
            1,
            MAX_OUTPUT_LIMIT,
        )

        root = resolve_project_root(args.root)

        results = run_tasks(
            root,
            args.tasks,
            timeout=args.timeout,
            output_limit=args.output_limit,
        )

        if args.json:
            print(
                __import__(“json”).dumps(
                    {
                        “version”: VERSION,
                        “root”: str(root),
                        “task_count”: len(results),
                        “success_count”: sum(
                            result[“success”] for result in results
                        ),
                        “failure_count”: sum(
                            not result[“success”] for result in results
                        ),
                        “results”: results,
                    },
                    indent=2,
                    ensure_ascii=False,
                )
            )
        else:
            print(format_results(results))

        return (
            0
            if all(result[“success”] for result in results)
            else 1
        )

    except (
        TaskRunnerError,
        RepositoryError,
        OSError,
        ValueError,
    ) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2


__all__ = [
    “VERSION”,
    “ALLOWED_TASKS”,
    “TaskRunnerError”,
    “validate_integer”,
    “resolve_project_root”,
    “validate_task_name”,
    “resolve_task_script”,
    “build_subprocess_environment”,
    “run_task”,
    “run_tasks”,
    “format_results”,
    “build_parser”,
    “main”,
]


if __name__ == “__main__”:
    raise SystemExit(main())
