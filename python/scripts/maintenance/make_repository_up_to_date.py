#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
Component      : Repository Maintenance and Synchronization
Directory      : /python/scripts/maintenance/
Filename       : make_repository_up_to_date.py
Version        : 3.0.0
Policy         : Verified Git synchronization; explicit write and publish consent
Classification : Internal Repository Automation Utility
Encoding       : UTF-8
Line Endings   : LF
===============================================================================

1. PURPOSE
   Keep the current Git repository synchronized with its configured remote.
   Support daily automated checks through a user-level cron schedule.

2. AUTOMATED OPERATIONS
   - Detect repository root, branch and configured remote.
   - Inspect working-tree cleanliness.
   - Fetch remote references.
   - Compare local and remote commits.
   - Fast-forward local branch when authorized.
   - Optionally push local commits when explicitly authorized.
   - Verify repository state after synchronization.
   - Write structured JSON execution reports.
   - Maintain an execution log.
   - Install or remove a daily user-level cron entry.

3. SECURITY AND PERMISSION POLICY
   - Check-only mode is the default.
   - --apply authorizes remote fetch and fast-forward synchronization.
   - --push separately authorizes publishing local commits.
   - No force push, hard reset, automatic merge or rebase.
   - Dirty working trees are rejected.
   - Detached HEAD states are rejected.
   - No administrator privileges or permission escalation.
   - No recursive permission changes or chmod 777.
   - No automatic ownership changes.
   - Git credentials are delegated to the existing Git configuration.
   - No credentials are stored by this script.
   - No automatic commit of arbitrary repository changes.
   - .medorbits-local-agent is not inspected or modified by this utility.

4. DAILY SCHEDULING
   A user-level cron entry can run the check every day.
   Daily write and push operations require separate explicit installation flags.

5. IMPLEMENTATION RESPONSIBILITY
   This utility synchronizes Git-tracked repository history.
   It does not invent new application updates, repair source code, install
   dependencies, or publish files outside the configured Git remote.

6. CHANGE HISTORY
   3.0.0 - Added daily scheduling, Git remote synchronization, optional push,
           repository integrity checks, execution logging and JSON reporting.

===============================================================================
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


APPLICATION_NAME = "MedOrbits Repository Updater"
APPLICATION_VERSION = "3.0.0"

DEFAULT_DAILY_HOUR = 2
DEFAULT_DAILY_MINUTE = 30

CRON_MARKER = "# MEDORBITS_REPOSITORY_UPDATER"
LOCK_FILENAME = "medorbits-repository-updater.lock"

GIT_TIMEOUT_SECONDS = 300
LOCK_WAIT_SECONDS = 0


class RepositoryUpdateError(Exception):
    """Base exception for repository update failures."""


class GitCommandError(RepositoryUpdateError):
    """Raised when a Git command fails."""


class ValidationError(RepositoryUpdateError):
    """Raised when repository or configuration validation fails."""


@dataclass
class CommandResult:
    command: list[str]
    returncode: int
    stdout: str
    stderr: str


@dataclass
class UpdateReport:
    application: str = APPLICATION_NAME
    version: str = APPLICATION_VERSION
    timestamp_utc: str = ""
    repository: str = ""
    branch: str = ""
    remote: str = ""
    remote_branch: str = ""
    mode: str = "check"
    status: str = "unknown"
    initial_commit: str = ""
    remote_commit: str = ""
    final_commit: str = ""
    ahead: int = 0
    behind: int = 0
    fetched: bool = False
    fast_forwarded: bool = False
    pushed: bool = False
    working_tree_clean: bool = False
    messages: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


class RepositoryLock:
    """Exclusive lock using atomic file creation."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.acquired = False

    def acquire(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)

        flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY

        try:
            descriptor = os.open(self.path, flags, 0o600)
        except FileExistsError as exc:
            raise ValidationError(
                f"Another updater may be running. Lock exists: {self.path}"
            ) from exc

        try:
            payload = (
                f"pid={os.getpid()}\n"
                f"started={datetime.now(timezone.utc).isoformat()}\n"
            )
            os.write(descriptor, payload.encode("utf-8"))
            os.fsync(descriptor)
        finally:
            os.close(descriptor)

        self.acquired = True

    def release(self) -> None:
        if self.acquired:
            try:
                self.path.unlink(missing_ok=True)
            finally:
                self.acquired = False

    def __enter__(self) -> "RepositoryLock":
        self.acquire()
        return self

    def __exit__(self, exc_type: Any, exc: Any, traceback: Any) -> None:
        self.release()


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def find_git() -> str:
    executable = shutil.which("git")

    if not executable:
        raise ValidationError(
            "Git executable was not found. Install Git and add it to PATH."
        )

    return executable


def run_git(
    git: str,
    repository: Path,
    arguments: list[str],
    check: bool = True,
    timeout: int = GIT_TIMEOUT_SECONDS,
) -> CommandResult:
    command = [git, "-C", str(repository), *arguments]

    try:
        completed = subprocess.run(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
            shell=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise GitCommandError(
            f"Git command timed out after {timeout} seconds: "
            f"{' '.join(arguments)}"
        ) from exc
    except OSError as exc:
        raise GitCommandError(
            f"Could not execute Git: {exc}"
        ) from exc

    result = CommandResult(
        command=command,
        returncode=completed.returncode,
        stdout=completed.stdout.strip(),
        stderr=completed.stderr.strip(),
    )

    if check and result.returncode != 0:
        message = result.stderr or result.stdout or "Unknown Git error"
        raise GitCommandError(
            f"Git command failed ({result.returncode}): "
            f"{' '.join(arguments)}\n{message}"
        )

    return result


def discover_repository_root(
    git: str,
    supplied_root: Path,
) -> Path:
    supplied_root = Path(os.path.abspath(supplied_root))

    if not supplied_root.exists() or not supplied_root.is_dir():
        raise ValidationError(
            f"Repository path does not exist or is not a directory: "
            f"{supplied_root}"
        )

    result = subprocess.run(
        [
            git,
            "-C",
            str(supplied_root),
            "rev-parse",
            "--show-toplevel",
        ],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            "The supplied path is not inside a Git repository."
        )

    root = Path(result.stdout.strip()).resolve(strict=True)

    if not root.is_dir():
        raise ValidationError("Resolved Git root is not a directory.")

    return root


def get_current_branch(
    git: str,
    root: Path,
) -> str:
    result = run_git(
        git,
        root,
        ["symbolic-ref", "--quiet", "--short", "HEAD"],
        check=False,
    )

    if result.returncode != 0 or not result.stdout:
        raise ValidationError(
            "Detached HEAD detected. Checkout a named branch first."
        )

    return result.stdout


def get_remote_url(
    git: str,
    root: Path,
    remote: str,
) -> str:
    result = run_git(
        git,
        root,
        ["remote", "get-url", remote],
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            f"Configured Git remote does not exist: {remote}"
        )

    return result.stdout


def get_commit(
    git: str,
    root: Path,
    revision: str,
) -> str:
    result = run_git(
        git,
        root,
        ["rev-parse", "--verify", revision],
    )

    return result.stdout


def check_clean_working_tree(
    git: str,
    root: Path,
) -> bool:
    result = run_git(
        git,
        root,
        ["status", "--porcelain=v1", "--untracked-files=normal"],
    )

    return not bool(result.stdout)


def get_upstream(
    git: str,
    root: Path,
    branch: str,
) -> tuple[str, str]:
    result = run_git(
        git,
        root,
        [
            "for-each-ref",
            "--format=%(upstream:short)",
            f"refs/heads/{branch}",
        ],
    )

    upstream = result.stdout.strip()

    if not upstream or "/" not in upstream:
        raise ValidationError(
            f"Branch '{branch}' has no configured upstream. "
            "Configure its upstream before running the updater."
        )

    remote, remote_branch = upstream.split("/", 1)

    if not remote or not remote_branch:
        raise ValidationError("Invalid Git upstream configuration.")

    return remote, remote_branch


def compare_commits(
    git: str,
    root: Path,
    local_ref: str,
    remote_ref: str,
) -> tuple[int, int]:
    result = run_git(
        git,
        root,
        [
            "rev-list",
            "--left-right",
            "--count",
            f"{local_ref}...{remote_ref}",
        ],
    )

    parts = result.stdout.split()

    if len(parts) != 2:
        raise GitCommandError(
            f"Unexpected Git comparison output: {result.stdout}"
        )

    ahead, behind = int(parts[0]), int(parts[1])

    return ahead, behind


def verify_fast_forward_possible(
    git: str,
    root: Path,
    branch: str,
    remote_branch: str,
) -> None:
    result = run_git(
        git,
        root,
        [
            "merge-base",
            "--is-ancestor",
            branch,
            remote_branch,
        ],
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            "Local and remote histories cannot be synchronized using "
            "a fast-forward-only update. Manual reconciliation is required."
        )


def update_report_file(
    report: UpdateReport,
    destination: Path,
) -> None:
    destination = Path(os.path.abspath(destination))

    if destination.exists() and destination.is_dir():
        raise ValidationError("Report destination is a directory.")

    destination.parent.mkdir(parents=True, exist_ok=True)

    payload = (
        json.dumps(
            asdict(report),
            indent=2,
            ensure_ascii=False,
            sort_keys=True,
        )
        + "\n"
    ).encode("utf-8")

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.",
        suffix=".tmp",
        dir=str(destination.parent),
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        os.replace(temporary, destination)

    finally:
        temporary.unlink(missing_ok=True)


def append_log(
    log_path: Path,
    report: UpdateReport,
) -> None:
    log_path = Path(os.path.abspath(log_path))
    log_path.parent.mkdir(parents=True, exist_ok=True)

    record = (
        json.dumps(
            asdict(report),
            ensure_ascii=False,
            sort_keys=True,
        )
        + "\n"
    )

    descriptor = os.open(
        log_path,
        os.O_CREAT | os.O_APPEND | os.O_WRONLY,
        0o600,
    )

    try:
        os.write(descriptor, record.encode("utf-8"))
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def synchronize_repository(
    git: str,
    root: Path,
    remote: str,
    branch: str,
    apply: bool,
    push: bool,
    report: UpdateReport,
) -> None:
    report.repository = str(root)
    report.branch = branch
    report.remote = remote
    report.remote_branch = branch
    report.mode = (
        "apply-and-push" if apply and push
        else "apply" if apply
        else "check"
    )
    report.timestamp_utc = timestamp()

    remote_url = get_remote_url(git, root, remote)

    if not remote_url:
        raise ValidationError("Git remote URL is empty.")

    current_branch = get_current_branch(git, root)

    if current_branch != branch:
        raise ValidationError(
            f"Current branch changed unexpectedly: {current_branch}"
        )

    upstream_remote, upstream_branch = get_upstream(
        git,
        root,
        branch,
    )

    if upstream_remote != remote:
        raise ValidationError(
            f"Branch upstream uses '{upstream_remote}', "
            f"but requested remote is '{remote}'."
        )

    remote_ref = f"refs/remotes/{remote}/{upstream_branch}"

    report.remote_branch = upstream_branch
    report.initial_commit = get_commit(git, root, "HEAD")
    report.working_tree_clean = check_clean_working_tree(git, root)

    if not report.working_tree_clean:
        raise ValidationError(
            "Working tree is not clean. Commit, stash or otherwise "
            "resolve local changes before synchronization."
        )

    if not apply:
        report.messages.append(
            "Check-only mode: no remote fetch or repository modification."
        )
        report.status = "checked"
        return

    run_git(
        git,
        root,
        [
            "fetch",
            "--prune",
            remote,
            f"+refs/heads/{upstream_branch}:{remote_ref}",
        ],
    )

    report.fetched = True
    report.remote_commit = get_commit(git, root, remote_ref)

    ahead, behind = compare_commits(
        git,
        root,
        "HEAD",
        remote_ref,
    )

    report.ahead = ahead
    report.behind = behind

    if ahead and behind:
        raise ValidationError(
            "Local and remote branches have diverged. "
            "Automatic merge or rebase is disabled."
        )

    if behind:
        verify_fast_forward_possible(
            git,
            root,
            "HEAD",
            remote_ref,
        )

        run_git(
            git,
            root,
            ["merge", "--ff-only", remote_ref],
        )

        report.fast_forwarded = True
        report.messages.append(
            f"Fast-forwarded local branch by {behind} commit(s)."
        )

    elif ahead:
        report.messages.append(
            f"Local branch is ahead by {ahead} commit(s)."
        )

    else:
        report.messages.append(
            "Local branch is already synchronized with remote."
        )

    if push:
        if not check_clean_working_tree(git, root):
            raise ValidationError(
                "Working tree became dirty before push."
            )

        run_git(
            git,
            root,
            [
                "push",
                "--porcelain",
                remote,
                f"HEAD:refs/heads/{upstream_branch}",
            ],
        )

        report.pushed = True
        report.messages.append(
            "Push completed using normal non-force Git push."
        )

    report.final_commit = get_commit(git, root, "HEAD")

    final_ahead, final_behind = compare_commits(
        git,
        root,
        "HEAD",
        remote_ref,
    )

    report.ahead = final_ahead
    report.behind = final_behind

    if final_behind:
        raise ValidationError(
            "Repository remains behind its remote after synchronization."
        )

    if push and final_ahead:
        raise ValidationError(
            "Push completed but local branch remains ahead of remote."
        )

    report.working_tree_clean = check_clean_working_tree(git, root)
    report.status = "up-to-date"


def validate_schedule_time(hour: int, minute: int) -> None:
    if not 0 <= hour <= 23:
        raise ValidationError("Schedule hour must be between 0 and 23.")

    if not 0 <= minute <= 59:
        raise ValidationError("Schedule minute must be between 0 and 59.")


def read_crontab() -> str:
    executable = shutil.which("crontab")

    if not executable:
        raise ValidationError(
            "crontab is unavailable. Daily scheduling requires a "
            "supported Unix-like environment with cron installed."
        )

    result = subprocess.run(
        [executable, "-l"],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        if "no crontab" in result.stderr.lower():
            return ""

        raise ValidationError(
            f"Could not read user crontab: {result.stderr.strip()}"
        )

    return result.stdout


def install_daily_schedule(
    script_path: Path,
    root: Path,
    hour: int,
    minute: int,
    apply: bool,
    push: bool,
    log_path: Path,
) -> None:
    validate_schedule_time(hour, minute)

    if push and not apply:
        raise ValidationError(
            "Daily push requires daily apply authorization."
        )

    executable = shutil.which("crontab")

    if not executable:
        raise ValidationError("crontab command was not found.")

    script_path = script_path.resolve(strict=True)
    root = root.resolve(strict=True)
    log_path = log_path.resolve(strict=False)

    python_executable = Path(sys.executable).resolve(strict=True)

    command = [
        str(python_executable),
        str(script_path),
        "--root",
        str(root),
        "--remote",
        "origin",
        "--log",
        str(log_path),
    ]

    if apply:
        command.append("--apply")

    if push:
        command.append("--push")

    shell_command = " ".join(
        "'" + item.replace("'", "'\\''") + "'"
        for item in command
    )

    entry = (
        f"{minute} {hour} * * * "
        f"{shell_command} "
        f">> '{str(log_path)}.cron.log' 2>&1 "
        f"{CRON_MARKER}"
    )

    existing = read_crontab()

    if CRON_MARKER in existing:
        raise ValidationError(
            "A MedOrbits daily updater entry already exists. "
            "Remove it before installing another."
        )

    updated = existing.rstrip("\n")

    if updated:
        updated += "\n"

    updated += entry + "\n"

    result = subprocess.run(
        [executable, "-"],
        input=updated,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            f"Could not install daily schedule: {result.stderr.strip()}"
        )


def remove_daily_schedule() -> None:
    executable = shutil.which("crontab")

    if not executable:
        raise ValidationError("crontab command was not found.")

    existing = read_crontab()

    lines = [
        line
        for line in existing.splitlines()
        if CRON_MARKER not in line
    ]

    updated = "\n".join(lines)

    if updated:
        updated += "\n"

    result = subprocess.run(
        [executable, "-"],
        input=updated,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=False,
        check=False,
    )

    if result.returncode != 0:
        raise ValidationError(
            f"Could not remove daily schedule: {result.stderr.strip()}"
        )


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Check, synchronize and optionally publish a Git repository."
        )
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository directory. Defaults to current directory.",
    )

    parser.add_argument(
        "--remote",
        default="origin",
        help="Configured Git remote. Defaults to origin.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Fetch and fast-forward the local branch.",
    )

    parser.add_argument(
        "--push",
        action="store_true",
        help="Explicitly authorize publishing local commits.",
    )

    parser.add_argument(
        "--report",
        help="Optional JSON report destination.",
    )

    parser.add_argument(
        "--log",
        help="JSON-lines execution log destination.",
    )

    parser.add_argument(
        "--install-daily",
        action="store_true",
        help="Install a daily user-level cron schedule.",
    )

    parser.add_argument(
        "--daily-apply",
        action="store_true",
        help="Authorize daily fetch and fast-forward operations.",
    )

    parser.add_argument(
        "--daily-push",
        action="store_true",
        help="Authorize daily push operations. Requires --daily-apply.",
    )

    parser.add_argument(
        "--hour",
        type=int,
        default=DEFAULT_DAILY_HOUR,
        help="Daily schedule hour, local machine time (default 2).",
    )

    parser.add_argument(
        "--minute",
        type=int,
        default=DEFAULT_DAILY_MINUTE,
        help="Daily schedule minute (default 30).",
    )

    parser.add_argument(
        "--remove-daily",
        action="store_true",
        help="Remove the MedOrbits daily cron schedule.",
    )

    return parser.parse_args()


def main() -> int:
    arguments = parse_arguments()

    report = UpdateReport(timestamp_utc=timestamp())

    try:
        if arguments.push and not arguments.apply:
            raise ValidationError(
                "--push requires --apply."
            )

        if arguments.install_daily:
            script_path = Path(__file__)

            install_daily_schedule(
                script_path=script_path,
                root=Path(arguments.root),
                hour=arguments.hour,
                minute=arguments.minute,
                apply=arguments.daily_apply,
                push=arguments.daily_push,
                log_path=(
                    Path(arguments.log)
                    if arguments.log
                    else Path.home()
                    / ".medorbits"
                    / "repository-updater.jsonl"
                ),
            )

            print(
                f"Daily schedule installed at "
                f"{arguments.hour:02d}:{arguments.minute:02d}."
            )
            print(
                f"Daily apply: {arguments.daily_apply}; "
                f"daily push: {arguments.daily_push}."
            )
            return 0

        if arguments.remove_daily:
            remove_daily_schedule()
            print("MedOrbits daily schedule removed.")
            return 0

        git = find_git()
        root = discover_repository_root(
            git,
            Path(arguments.root),
        )

        branch = get_current_branch(git, root)

        git_directory_result = run_git(
            git,
            root,
            ["rev-parse", "--git-path", "hooks"],
        )

        git_directory = Path(git_directory_result.stdout)

        if not git_directory.is_absolute():
            git_directory = root / git_directory

        lock_path = git_directory.parent / LOCK_FILENAME

        report.repository = str(root)
        report.branch = branch
        report.remote = arguments.remote

        with RepositoryLock(lock_path):
            synchronize_repository(
                git=git,
                root=root,
                remote=arguments.remote,
                branch=branch,
                apply=arguments.apply,
                push=arguments.push,
                report=report,
            )

        print(f"{APPLICATION_NAME} v{APPLICATION_VERSION}")
        print(f"Repository : {report.repository}")
        print(f"Branch     : {report.branch}")
        print(f"Remote     : {report.remote}")
        print(f"Mode       : {report.mode}")
        print(f"Status     : {report.status}")
        print(f"Ahead      : {report.ahead}")
        print(f"Behind     : {report.behind}")
        print(f"Fetched    : {report.fetched}")
        print(f"Fast-forwarded: {report.fast_forwarded}")
        print(f"Pushed     : {report.pushed}")

        for message in report.messages:
            print(f"[INFO] {message}")

        if arguments.report:
            update_report_file(
                report,
                Path(arguments.report),
            )

        if arguments.log:
            append_log(
                Path(arguments.log),
                report,
            )

        return 0

    except Exception as exc:
        report.status = "failed"
        report.errors.append(
            f"{type(exc).__name__}: {exc}"
        )

        print(
            f"[ERROR] {type(exc).__name__}: {exc}",
            file=sys.stderr,
        )

        if arguments.report:
            try:
                update_report_file(
                    report,
                    Path(arguments.report),
                )
            except Exception as report_error:
                print(
                    f"[REPORT ERROR] {report_error}",
                    file=sys.stderr,
                )

        if arguments.log:
            try:
                append_log(
                    Path(arguments.log),
                    report,
                )
            except Exception as log_error:
                print(
                    f"[LOG ERROR] {log_error}",
                    file=sys.stderr,
                )

        return 2


if __name__ == "__main__":
    raise SystemExit(main())


# END OF FILE
# MedOrbits Global | Repository Maintenance | Version 3.0.0
