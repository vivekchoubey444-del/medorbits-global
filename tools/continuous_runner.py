#!/usr/bin/env python3
# MedOrbits Continuous Repository Runner
# ======================================
#
# File:
#     tools/continuous_runner.py
#
# Version:
#     2.1.0
#
# Python:
#     >= 3.10
#
# Purpose:
#     Safely coordinate approved repository checks with resumable state,
#     bounded scans, execution controls and JSON reports.
#
# Safety:
#     - Default mode is PLAN ONLY.
#     - No execution without —execute.
#     - No dependency installation.
#     - No Git reset, clean, commit, push or deployment.
#     - No automatic page generation unless —apply-pages is supplied.
#     - Repository-manager commands run only when the manager script is
#       explicitly present in repair-config.json’s approved_python_scripts.
#     - Symbolic-link traversal is rejected during repository scans.
#     - Checkpoint and log paths are restricted to the repository.
#     - Existing checkpoint files are validated before being loaded.
#     - Commands are executed without a shell.
#     - Subprocess output is captured to a temporary file and bounded
#       when read back into memory.
#
# Important:
#     This runner does not override the repository’s execution policy.
#     If it is invoked through a policy-controlled runner, this file itself
#     must be explicitly authorized by that policy.

from __future__ import annotations

import argparse
from collections.abc import Callable
import datetime as dt
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
import tempfile
import time
from typing import Any


VERSION = “2.1.0”

RETRIES = 2
RETRY_DELAY_SECONDS = 3
COMMAND_TIMEOUT_SECONDS = 900

MAX_SCAN_FILES = 20_000
MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_OUTPUT_CHARS = 20_000
MAX_CHECKPOINT_BYTES = 5 * 1024 * 1024
MAX_POLICY_BYTES = 1024 * 1024
MAX_LOG_BYTES = 50 * 1024 * 1024
MAX_REPORT_BYTES = 20 * 1024 * 1024
MAX_JSON_FILES = 20_000

EXCLUDED_DIRS = {
    “.git”,
    “.next”,
    “.nuxt”,
    “.expo”,
    “.venv”,
    “venv”,
    “node_modules”,
    “vendor”,
    “__pycache__”,
    “.pytest_cache”,
    “.ruff_cache”,
    “.mypy_cache”,
    “.cache”,
    “.turbo”,
    “dist”,
    “build”,
    “coverage”,
    “.medorbits-runner”,
    “.repair-backups”,
}

PYTHON_SCAN_DIRS = (
    “tools”,
    “python”,
    “scripts”,
    “tests”,
)

JSON_EXCLUDED_NAMES = {
    “package-lock.json”,
    “npm-shrinkwrap.json”,
}

MANAGER_TASKS = (
    “inspect”,
    “validate”,
    “pages”,
    “audit-pages”,
)


class RunnerError(RuntimeError):
    “””Raised when the runner cannot safely continue.”””


def now() -> str:
    “””Return an offset-aware UTC timestamp.”””
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec=“seconds”)


def is_inside(path: Path, root: Path) -> bool:
    “””Return True only when path is lexically inside root.”””
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def reject_symlink_components(path: Path, root: Path) -> None:
    “””
    Reject symlink components between root and path.

    This is a best-effort filesystem safety check. It cannot eliminate
    every race involving another process changing directories concurrently.
    “””
    path = Path(os.path.abspath(path))
    root = Path(os.path.abspath(root))

    if not is_inside(path, root):
        raise RunnerError(f”Path is outside the repository: {path}”)

    try:
        root_info = root.lstat()
    except OSError as exc:
        raise RunnerError(f”Cannot inspect repository root: {exc}”) from exc

    if stat.S_ISLNK(root_info.st_mode) or not stat.S_ISDIR(root_info.st_mode):
        raise RunnerError(“Repository root must be a real directory.”)

    current = root

    for index, part in enumerate(path.relative_to(root).parts):
        current = current / part

        try:
            info = current.lstat()
        except FileNotFoundError:
            continue
        except OSError as exc:
            raise RunnerError(f”Cannot inspect path component {current}: {exc}”) from exc

        if stat.S_ISLNK(info.st_mode):
            raise RunnerError(f”Symbolic links are not allowed here: {current}”)

        remaining = path.relative_to(root).parts[index + 1:]
        if remaining and not stat.S_ISDIR(info.st_mode):
            raise RunnerError(f”Expected a directory in path: {current}”)


def validate_root(root_input: Path) -> Path:
    “””Validate and return the canonical repository directory.”””
    supplied = root_input.expanduser().absolute()

    try:
        info = supplied.lstat()
    except OSError as exc:
        raise RunnerError(f”Cannot inspect repository root: {exc}”) from exc

    if stat.S_ISLNK(info.st_mode):
        raise RunnerError(“Repository root must not be a symbolic link.”)

    if not stat.S_ISDIR(info.st_mode):
        raise RunnerError(f”Repository root is not a directory: {supplied}”)

    return supplied.resolve(strict=True)


def ensure_directory(path: Path, root: Path) -> None:
    “””Create missing directories one component at a time.”””
    path = Path(os.path.abspath(path))
    root = Path(os.path.abspath(root))

    if not is_inside(path, root):
        raise RunnerError(f”Directory is outside the repository: {path}”)

    reject_symlink_components(root, root)

    current = root

    for part in path.relative_to(root).parts:
        current = current / part

        try:
            info = current.lstat()
        except FileNotFoundError:
            try:
                current.mkdir(mode=0o700)
            except FileExistsError:
                pass
            except OSError as exc:
                raise RunnerError(
                    f”Could not create directory {current}: {exc}”
                ) from exc

            try:
                info = current.lstat()
            except OSError as exc:
                raise RunnerError(
                    f”Could not verify directory {current}: {exc}”
                ) from exc

        if stat.S_ISLNK(info.st_mode) or not stat.S_ISDIR(info.st_mode):
            raise RunnerError(f”Unsafe directory path: {current}”)


def ensure_regular_file(
    path: Path,
    root: Path,
    *,
    allow_missing: bool,
) -> bool:
    “””Validate a repository file path; return False when it is missing.”””
    path = Path(os.path.abspath(path))
    reject_symlink_components(path, root)

    try:
        info = path.lstat()
    except FileNotFoundError:
        if allow_missing:
            return False
        raise RunnerError(f”Required file does not exist: {path}”)
    except OSError as exc:
        raise RunnerError(f”Cannot inspect file {path}: {exc}”) from exc

    if stat.S_ISLNK(info.st_mode) or not stat.S_ISREG(info.st_mode):
        raise RunnerError(f”Expected a regular, non-symlink file: {path}”)

    return True


def read_regular_file(
    path: Path,
    root: Path,
    *,
    max_bytes: int,
) -> bytes:
    “””Read a bounded regular file without following its final symlink.”””
    path = Path(os.path.abspath(path))
    ensure_regular_file(path, root, allow_missing=False)

    flags = os.O_RDONLY
    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(path, flags)

    try:
        info = os.fstat(descriptor)

        if not stat.S_ISREG(info.st_mode):
            raise RunnerError(f”Not a regular file: {path}”)

        if info.st_size > max_bytes:
            raise RunnerError(
                f”File exceeds the {max_bytes:,}-byte limit: {path}”
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = max_bytes + 1 - total

            if remaining <= 0:
                raise RunnerError(
                    f”File exceeded the read limit while reading: {path}”
                )

            chunk = os.read(
                descriptor,
                min(1024 * 1024, remaining),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise RunnerError(
                    f”File exceeded the read limit while reading: {path}”
                )

            chunks.append(chunk)

        return b””.join(chunks)

    finally:
        os.close(descriptor)


def write_all(descriptor: int, data: bytes) -> None:
    “””Write all bytes, handling partial operating-system writes.”””
    view = memoryview(data)

    while view:
        written = os.write(descriptor, view)

        if written <= 0:
            raise OSError(“Could not complete file write.”)

        view = view[written:]


def duplicate_key_object(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””JSON object hook that rejects duplicate keys.”””
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f”Duplicate JSON object key: {key}”)

        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    “””Reject NaN and Infinity, which are not valid strict JSON values.”””
    raise ValueError(f”Invalid JSON numeric constant: {value}”)


def load_json_object(
    raw: bytes,
    *,
    label: str,
) -> dict[str, Any]:
    “””Decode strict UTF-8 JSON and require a JSON object at the root.”””
    try:
        value = json.loads(
            raw.decode(“utf-8”),
            object_pairs_hook=duplicate_key_object,
            parse_constant=reject_json_constant,
        )
    except (UnicodeError, json.JSONDecodeError, ValueError) as exc:
        raise RunnerError(f”{label} is not valid strict JSON: {exc}”) from exc

    if not isinstance(value, dict):
        raise RunnerError(f”{label} must contain a JSON object.”)

    return value


def atomic_json(
    path: Path,
    value: dict[str, Any],
    root: Path,
) -> None:
    “””Atomically write JSON inside the repository.”””
    path = Path(os.path.abspath(path))
    ensure_directory(path.parent, root)

    if path.exists() or path.is_symlink():
        ensure_regular_file(path, root, allow_missing=False)

    payload = (
        json.dumps(
            value,
            indent=2,
            ensure_ascii=False,
            sort_keys=True,
            allow_nan=False,
        )
        + “\n”
    ).encode(“utf-8”)

    if len(payload) > MAX_REPORT_BYTES:
        raise RunnerError(
            f”JSON output exceeds the {MAX_REPORT_BYTES:,}-byte limit: {path}”
        )

    temporary_path: Path | None = None
    descriptor: int | None = None

    try:
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            dir=path.parent,
        )
        temporary_path = Path(temporary_name)

        os.fchmod(descriptor, 0o600)

        with os.fdopen(descriptor, “wb”) as stream:
            descriptor = None
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        reject_symlink_components(path.parent, root)

        if path.exists() or path.is_symlink():
            ensure_regular_file(path, root, allow_missing=False)

        os.replace(temporary_path, path)
        temporary_path = None

        try:
            directory_fd = os.open(path.parent, os.O_RDONLY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            pass

    finally:
        if descriptor is not None:
            try:
                os.close(descriptor)
            except OSError:
                pass

        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def append_log(
    path: Path,
    root: Path,
    message: str,
) -> None:
    “””Append one bounded log line to a private regular file.”””
    path = Path(os.path.abspath(path))
    ensure_directory(path.parent, root)

    if path.exists() or path.is_symlink():
        ensure_regular_file(path, root, allow_missing=False)

    line = f”[{now()}] {message}\n”
    encoded = line.encode(“utf-8”, errors=“replace”)

    flags = os.O_WRONLY | os.O_APPEND | os.O_CREAT

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    descriptor = os.open(path, flags, 0o600)

    try:
        info = os.fstat(descriptor)

        if not stat.S_ISREG(info.st_mode):
            raise RunnerError(f”Unsafe log file: {path}”)

        if info.st_size + len(encoded) > MAX_LOG_BYTES:
            raise RunnerError(
                “Runner log would exceed the 50 MB safety limit.”
            )

        write_all(descriptor, encoded)

    finally:
        os.close(descriptor)


def discover_files(
    root: Path,
    directories: tuple[str, ...] | None,
    *,
    suffixes: set[str],
    max_files: int = MAX_SCAN_FILES,
) -> list[Path]:
    “””
    Discover repository files deterministically.

    Symlink directories and files are skipped. The scan fails rather than
    silently returning a partial result when the file limit is exceeded.
    “””
    found: list[Path] = []
    seen: set[Path] = set()

    if directories is None:
        scan_roots = [root]
    else:
        scan_roots = []

        for name in directories:
            candidate = root / name

            if candidate.is_symlink():
                raise RunnerError(
                    f”Scan directory is a symlink: {candidate}”
                )

            if candidate.is_dir():
                scan_roots.append(candidate)

    for scan_root in scan_roots:
        reject_symlink_components(scan_root, root)

        for current_text, dirs, filenames in os.walk(
            scan_root,
            topdown=True,
            followlinks=False,
        ):
            current = Path(current_text)

            safe_dirs: list[str] = []

            for name in sorted(dirs):
                child = current / name

                if name in EXCLUDED_DIRS:
                    continue

                try:
                    info = child.lstat()
                except OSError:
                    continue

                if (
                    stat.S_ISDIR(info.st_mode)
                    and not stat.S_ISLNK(info.st_mode)
                ):
                    safe_dirs.append(name)

            dirs[:] = safe_dirs

            for filename in sorted(filenames):
                path = current / filename

                if path.suffix.lower() not in suffixes:
                    continue

                try:
                    info = path.lstat()
                except OSError:
                    continue

                if (
                    stat.S_ISLNK(info.st_mode)
                    or not stat.S_ISREG(info.st_mode)
                ):
                    continue

                try:
                    relative = path.relative_to(root)
                except ValueError:
                    continue

                if any(part in EXCLUDED_DIRS for part in relative.parts):
                    continue

                resolved = path.resolve(strict=True)

                if not is_inside(resolved, root):
                    continue

                if resolved in seen:
                    continue

                seen.add(resolved)
                found.append(resolved)

                if len(found) > max_files:
                    raise RunnerError(
                        f”Scan limit exceeded: more than {max_files:,} files.”
                    )

    return sorted(
        found,
        key=lambda item: item.relative_to(root).as_posix(),
    )


class Runner:
    “””Coordinate repository checks and persist resumable execution state.”””

    def __init__(
        self,
        root: Path,
        args: argparse.Namespace,
    ) -> None:
        self.root = root
        self.args = args

        self.manager = root / “tools” / “repository_manager.py”
        self.policy_file = root / “repair-config.json”

        self.state_dir = root / “.medorbits-runner”
        self.state_file = self.state_dir / “state.json”
        self.log_file = self.state_dir / “runner.log”

        self.report_dir = root / “reports” / “continuous-runner”

        self.run_id = dt.datetime.now(
            dt.timezone.utc
        ).strftime(“%Y%m%d-%H%M%S-%f”)

        self.state: dict[str, Any] = {
            “schema_version”: 2,
            “runner_version”: VERSION,
            “jobs”: {},
        }

        self.manager_help: dict[str, str] = {}
        self.results: list[dict[str, Any]] = []

    def log(self, message: str) -> None:
        line = f”[{now()}] {message}”
        print(line, flush=True)

        if self.args.execute:
            append_log(self.log_file, self.root, message)

    def save_state(self) -> None:
        self.state[“updated_at”] = now()
        atomic_json(self.state_file, self.state, self.root)

    def load_state(self) -> None:
        if not self.args.resume:
            return

        if not self.state_file.exists():
            self.log(“No checkpoint found; starting a new run.”)
            return

        raw = read_regular_file(
            self.state_file,
            self.root,
            max_bytes=MAX_CHECKPOINT_BYTES,
        )

        old = load_json_object(raw, label=“Checkpoint”)

        if old.get(“schema_version”) not in {1, 2}:
            raise RunnerError(“Unsupported checkpoint schema version.”)

        jobs = old.get(“jobs”)

        if not isinstance(jobs, dict):
            raise RunnerError(“Checkpoint jobs field is invalid.”)

        validated_jobs: dict[str, dict[str, Any]] = {}

        for key, value in jobs.items():
            if not isinstance(key, str) or not isinstance(value, dict):
                raise RunnerError(“Checkpoint contains an invalid job record.”)

            status = value.get(“status”)

            if status not in {
                “running”,
                “success”,
                “failed”,
                “skipped”,
            }:
                raise RunnerError(
                    f”Checkpoint contains an invalid status for job {key!r}.”
                )

            validated_jobs[key] = value

        self.state = {
            “schema_version”: 2,
            “runner_version”: VERSION,
            “jobs”: validated_jobs,
            “last_summary”: old.get(“last_summary”),
        }

        self.log(“Loaded previous checkpoint.”)

    def policy_approved_scripts(self) -> set[str]:
        “””
        Read approved_python_scripts from repair-config.json.

        Missing policy means no repository-manager script is authorized.
        “””
        if not self.policy_file.exists():
            self.log(
                “Execution policy not found; repository scripts are blocked.”
            )
            return set()

        raw = read_regular_file(
            self.policy_file,
            self.root,
            max_bytes=MAX_POLICY_BYTES,
        )

        config = load_json_object(
            raw,
            label=“repair-config.json”,
        )

        policy = config.get(
            “execution_policy”,
            “explicit_allowlist”,
        )

        if policy != “explicit_allowlist”:
            self.log(
                f”Unsupported execution policy {policy!r}; “
                “repository scripts blocked.”
            )
            return set()

        approved = config.get(“approved_python_scripts”, [])

        if not isinstance(approved, list):
            raise RunnerError(
                “repair-config.json approved_python_scripts must be a list.”
            )

        result: set[str] = set()

        for item in approved:
            if not isinstance(item, str) or not item.strip():
                continue

            normalized = item.strip().replace(“\\”, “/“)
            candidate = PurePosixPath(normalized)

            if (
                candidate.is_absolute()
                or not candidate.parts
                or any(part in {“”, “.”, “..”} for part in candidate.parts)
            ):
                continue

            result.add(candidate.as_posix())

        return result

    def manager_is_approved(self) -> bool:
        if not self.manager.exists():
            self.log(
                “Repository manager not found; manager tasks are unavailable.”
            )
            return False

        ensure_regular_file(
            self.manager,
            self.root,
            allow_missing=False,
        )

        approved = self.policy_approved_scripts()
        manager_relative = self.manager.relative_to(self.root).as_posix()

        if manager_relative not in approved:
            self.log(
                “Repository manager blocked by execution policy. “
                f”Add {manager_relative!r} to approved_python_scripts “
                “only if you explicitly authorize it.”
            )
            return False

        return True

    def command(
        self,
        label: str,
        command: list[str],
        timeout: int = COMMAND_TIMEOUT_SECONDS,
    ) -> tuple[int, str]:
        “””Run one approved command without a shell.”””
        if not self.args.execute:
            return 0, “PLAN ONLY: command was not executed.”

        if not command or not all(isinstance(part, str) for part in command):
            return 2, “Invalid command argument list.”

        self.log(f”START {label}: {command!r}”)

        env = os.environ.copy()
        env[“PYTHONDONTWRITEBYTECODE”] = “1”
        env[“PYTHONUNBUFFERED”] = “1”

        output = “”

        try:
            # Redirect process output to a temporary file so a noisy child
            # process cannot consume unbounded Python memory.
            with tempfile.TemporaryFile(mode=“w+b”) as output_file:
                try:
                    result = subprocess.run(
                        command,
                        cwd=self.root,
                        env=env,
                        stdin=subprocess.DEVNULL,
                        stdout=output_file,
                        stderr=subprocess.STDOUT,
                        timeout=timeout,
                        check=False,
                        shell=False,
                    )
                    exit_code = result.returncode

                except subprocess.TimeoutExpired:
                    exit_code = 124
                    output_file.flush()
                    output_file.seek(0, os.SEEK_END)
                    file_size = output_file.tell()
                    output_file.seek(
                        max(0, file_size - MAX_OUTPUT_CHARS * 4)
                    )
                    raw = output_file.read(MAX_OUTPUT_CHARS * 4)
                    output = raw.decode(“utf-8”, errors=“replace”)
                    output = “[Process timed out; output tail follows]\n” + output

                if not output:
                    output_file.flush()
                    output_file.seek(0, os.SEEK_END)
                    file_size = output_file.tell()
                    output_file.seek(
                        max(0, file_size - MAX_OUTPUT_CHARS * 4)
                    )
                    raw = output_file.read(MAX_OUTPUT_CHARS * 4)
                    output = raw.decode(“utf-8”, errors=“replace”)

            if len(output) > MAX_OUTPUT_CHARS:
                output = output[-MAX_OUTPUT_CHARS:]
                output = “[Earlier output truncated]\n” + output

            if output:
                print(
                    output,
                    end=“” if output.endswith(“\n”) else “\n”,
                )

            self.log(f”END {label}: exit={exit_code}”)
            return exit_code, output

        except OSError as exc:
            self.log(f”ERROR {label}: {exc}”)
            return 127, str(exc)

    def record_result(
        self,
        key: str,
        title: str,
        status: str,
        *,
        exit_code: int | None = None,
        details: str = “”,
    ) -> None:
        self.results.append(
            {
                “job”: key,
                “title”: title,
                “status”: status,
                “exit_code”: exit_code,
                “details”: details[-MAX_OUTPUT_CHARS:],
            }
        )

    def run_job(
        self,
        key: str,
        title: str,
        action: Callable[[], tuple[int, str]],
        *,
        optional: bool = True,
    ) -> bool:
        jobs = self.state.setdefault(“jobs”, {})
        old = jobs.get(key, {})

        if self.args.resume and old.get(“status”) == “success”:
            if not self.args.retry_all:
                self.log(
                    f”SKIP {title}: already successful in checkpoint.”
                )
                self.record_result(
                    key,
                    title,
                    “checkpoint_skipped”,
                    exit_code=0,
                )
                return True

        if (
            self.args.resume
            and old.get(“status”) == “failed”
            and not (self.args.retry_failed or self.args.retry_all)
        ):
            self.log(
                f”SKIP {title}: previously failed; use —retry-failed.”
            )
            self.record_result(
                key,
                title,
                “previously_failed”,
                exit_code=old.get(“exit_code”),
                details=old.get(“output_tail”, “”),
            )
            return False

        record: dict[str, Any] = {
            “title”: title,
            “status”: “running”,
            “started_at”: now(),
            “attempts”: 0,
        }

        jobs[key] = record
        self.save_state()

        for attempt in range(1, RETRIES + 2):
            record[“attempts”] = attempt
            self.save_state()

            code, output = action()

            record[“exit_code”] = code
            record[“output_tail”] = output[-4000:]

            if code == 0:
                record[“status”] = “success”
                record[“finished_at”] = now()
                self.save_state()

                self.record_result(
                    key,
                    title,
                    “success”,
                    exit_code=0,
                    details=output,
                )
                return True

            if attempt <= RETRIES:
                self.log(
                    f”Retrying {title} after {RETRY_DELAY_SECONDS} seconds “
                    f”({attempt}/{RETRIES}).”
                )
                time.sleep(RETRY_DELAY_SECONDS)

        record[“status”] = “failed”
        record[“finished_at”] = now()
        self.save_state()

        self.log(
            f”{‘OPTIONAL ‘ if optional else ‘’}”
            f”JOB FAILED: {title}; continuing.”
        )

        self.record_result(
            key,
            title,
            “failed”,
            exit_code=record.get(“exit_code”),
            details=record.get(“output_tail”, “”),
        )

        return False

    def python_syntax_check(self) -> tuple[int, str]:
        paths = discover_files(
            self.root,
            PYTHON_SCAN_DIRS,
            suffixes={“.py”},
        )

        errors: list[str] = []
        checked = 0

        for path in paths:
            try:
                content = read_regular_file(
                    path,
                    self.root,
                    max_bytes=MAX_FILE_BYTES,
                )
                source = content.decode(“utf-8”)
                compile(
                    source,
                    str(path),
                    “exec”,
                    dont_inherit=True,
                )
                checked += 1

            except (
                OSError,
                UnicodeError,
                SyntaxError,
                RunnerError,
            ) as exc:
                errors.append(
                    f”{path.relative_to(self.root)}: {exc}”
                )

        output = [f”Python files syntax-checked: {checked}”]

        if errors:
            output.append(“Errors:”)
            output.extend(errors)
            return 1, “\n”.join(output)

        return 0, “\n”.join(output)

    def json_syntax_check(self) -> tuple[int, str]:
        paths = discover_files(
            self.root,
            None,
            suffixes={“.json”},
            max_files=MAX_JSON_FILES,
        )

        errors: list[str] = []
        checked = 0

        for path in paths:
            if path.name in JSON_EXCLUDED_NAMES:
                continue

            try:
                content = read_regular_file(
                    path,
                    self.root,
                    max_bytes=MAX_FILE_BYTES,
                )

                json.loads(
                    content.decode(“utf-8”),
                    object_pairs_hook=duplicate_key_object,
                    parse_constant=reject_json_constant,
                )
                checked += 1

            except (
                OSError,
                UnicodeError,
                json.JSONDecodeError,
                ValueError,
                RunnerError,
            ) as exc:
                errors.append(
                    f”{path.relative_to(self.root)}: {exc}”
                )

        output = [f”JSON files checked: {checked}”]

        if errors:
            output.append(“Errors:”)
            output.extend(errors)
            return 1, “\n”.join(output)

        return 0, “\n”.join(output)

    def inspect_manager(self) -> bool:
        “””Inspect manager help only after explicit policy approval.”””
        if not self.manager_is_approved():
            return False

        code, _ = self.command(
            “repository-manager-help”,
            [
                sys.executable,
                str(self.manager),
                “—help”,
            ],
            timeout=60,
        )

        if code != 0:
            self.log(“Could not inspect repository-manager help.”)
            return False

        for subcommand in MANAGER_TASKS:
            subcode, subhelp = self.command(
                f”repository-manager-{subcommand}-help”,
                [
                    sys.executable,
                    str(self.manager),
                    subcommand,
                    “—help”,
                ],
                timeout=60,
            )

            if subcode == 0:
                self.manager_help[subcommand] = subhelp

        return True

    def manager_job(
        self,
        subcommand: str,
        key: str,
        arguments: list[str],
        title: str,
    ) -> bool:
        help_output = self.manager_help.get(subcommand)

        if help_output is None:
            self.log(f”SKIP {title}: command help unavailable.”)
            self.record_result(key, title, “unavailable”)
            return True

        for option in arguments:
            if option.startswith(“—“) and option not in help_output:
                self.log(
                    f”SKIP {title}: {option} is not advertised by help.”
                )
                self.record_result(
                    key,
                    title,
                    “unsupported_option”,
                )
                return True

        command = [
            sys.executable,
            str(self.manager),
            subcommand,
            *arguments,
        ]

        return self.run_job(
            key,
            title,
            lambda: self.command(title, command),
        )

    def list_jobs(self) -> int:
        print(f”MedOrbits Continuous Runner {VERSION}”)
        print()
        print(“Default mode: PLAN ONLY”)
        print()
        print(“Available checks:”)
        print(“- Python syntax validation in known source directories”)
        print(“- JSON syntax validation, including duplicate-key detection”)
        print(“- Repository-manager inspection, only if policy-approved”)
        print(“- Repository-manager validation, only if policy-approved”)
        print(“- Page discovery, only if policy-approved”)
        print(“- Page audit, only if policy-approved”)
        print()
        print(“Optional page generation:”)
        print(“- Requires both —execute and —apply-pages.”)
        print(“- Requires repository_manager.py to be explicitly allowlisted.”)
        print()
        print(“No dependency installation, Git mutation, deployment or push.”)
        return 0

    def plan(self) -> int:
        print(f”MedOrbits Continuous Runner {VERSION}”)
        print(f”Repository: {self.root}”)
        print(“Mode: PLAN ONLY”)
        print()
        print(“Planned local checks:”)
        print(“- Python syntax check”)
        print(“- JSON syntax and duplicate-key check”)
        print()
        print(“Repository-manager tasks will be skipped unless the manager is”)
        print(“explicitly listed in repair-config.json approved_python_scripts.”)
        print()
        print(“No files will be written and no repository scripts will be run.”)
        print(“To request execution, use —execute after reviewing the policy.”)
        return 0

    def run(self) -> int:
        if self.args.list:
            return self.list_jobs()

        if not self.args.execute:
            return self.plan()

        ensure_directory(self.state_dir, self.root)
        ensure_directory(self.report_dir, self.root)

        self.load_state()

        self.log(f”MedOrbits runner {VERSION} starting.”)
        self.log(f”Repository: {self.root}”)
        self.log(
            “Execution mode: explicit. No installation, Git mutation, “
            “deployment or remote push.”
        )

        if self.inspect_manager():
            self.run_job(
                “manager-inspect”,
                “Repository inspection”,
                lambda: self.command(
                    “repository-manager-inspect”,
                    [
                        sys.executable,
                        str(self.manager),
                        “inspect”,
                    ],
                    timeout=COMMAND_TIMEOUT_SECONDS,
                ),
            )

            validate_args: list[str] = []

            if “—json-report” in self.manager_help.get(“validate”, “”):
                report = (
                    self.report_dir
                    / f”repository-report-{self.run_id}.json”
                )
                validate_args = [
                    “—json-report”,
                    report.relative_to(self.root).as_posix(),
                ]

            self.manager_job(
                “validate”,
                “manager-validate”,
                validate_args,
                “Repository validation”,
            )

            self.manager_job(
                “pages”,
                “manager-pages-discover”,
                [“—discover”],
                “Page discovery”,
            )

            self.manager_job(
                “audit-pages”,
                “manager-audit-pages”,
                [],
                “Page audit”,
            )

            if self.args.apply_pages:
                if “—apply” in self.manager_help.get(“pages”, “”):
                    self.manager_job(
                        “pages”,
                        “manager-pages-apply”,
                        [“—apply”],
                        “Explicit page generation”,
                    )
                else:
                    self.log(
                        “SKIP page generation: manager help does not “
                        “advertise —apply.”
                    )
                    self.record_result(
                        “pages-apply”,
                        “Explicit page generation”,
                        “unsupported_option”,
                    )

        else:
            self.log(“Repository-manager tasks skipped.”)

        self.run_job(
            “python-syntax”,
            “Python syntax check (no bytecode writes)”,
            self.python_syntax_check,
        )

        self.run_job(
            “json-validation”,
            “JSON validation”,
            self.json_syntax_check,
        )

        success_count = sum(
            item[“status”] in {“success”, “checkpoint_skipped”}
            for item in self.results
        )

        failed_count = sum(
            item[“status”] in {“failed”, “previously_failed”}
            for item in self.results
        )

        summary = {
            “schema_version”: 1,
            “runner_version”: VERSION,
            “run_id”: self.run_id,
            “generated_at”: now(),
            “repository”: str(self.root),
            “success_count”: success_count,
            “failure_count”: failed_count,
            “results”: self.results,
            “modifies_source_files”: False,
            “installs_dependencies”: False,
            “performs_git_mutations”: False,
            “deploys”: False,
        }

        summary_path = (
            self.report_dir / f”summary-{self.run_id}.json”
        )

        atomic_json(summary_path, summary, self.root)

        self.state[“last_summary”] = summary
        self.save_state()

        self.log(
            f”Finished: {success_count} successful; “
            f”{failed_count} failed.”
        )
        self.log(
            “Summary: “
            f”{summary_path.relative_to(self.root).as_posix()}”
        )

        return 1 if failed_count else 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Safe, resumable MedOrbits repository task runner.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path(__file__).resolve().parent.parent,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—execute”,
        action=“store_true”,
        help=“Explicitly execute approved checks. Default is plan-only.”,
    )

    parser.add_argument(
        “—resume”,
        action=“store_true”,
        help=“Load the previous checkpoint.”,
    )

    parser.add_argument(
        “—retry-failed”,
        action=“store_true”,
        help=“Retry failed jobs when resuming.”,
    )

    parser.add_argument(
        “—retry-all”,
        action=“store_true”,
        help=“Run all jobs again, including previously successful jobs.”,
    )

    parser.add_argument(
        “—list”,
        action=“store_true”,
        help=“List available jobs without scanning or writing files.”,
    )

    parser.add_argument(
        “—apply-pages”,
        action=“store_true”,
        help=“Request pages —apply if the manager supports it and is allowlisted.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.resume and not args.execute:
        parser.error(“—resume requires —execute.”)

    if args.retry_failed and not args.resume:
        parser.error(“—retry-failed requires —resume.”)

    if args.retry_all and not args.resume:
        parser.error(“—retry-all requires —resume.”)

    if args.retry_failed and args.retry_all:
        parser.error(“—retry-failed and —retry-all cannot be combined.”)

    if args.apply_pages and not args.execute:
        parser.error(“—apply-pages requires —execute.”)

    try:
        root = validate_root(args.root)
        runner = Runner(root, args)
        return runner.run()

    except KeyboardInterrupt:
        print(
            “Interrupted. If execution had started, review the checkpoint “
            “before resuming.”,
            file=sys.stderr,
        )
        return 130

    except (RunnerError, OSError, ValueError) as exc:
        print(
            f”MedOrbits Continuous Runner: {exc}”,
            file=sys.stderr,
        )
        return 2

    except Exception as exc:
        print(
            f”Unexpected runner failure: {type(exc).__name__}: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())