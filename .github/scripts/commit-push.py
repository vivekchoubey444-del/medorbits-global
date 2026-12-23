#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# AUTOMATED COMMIT & PUSH ENGINE
# =============================================================================
#
# File:
#   .github/scripts/commit-push.py
#
# Policy:
#   MO-CI-COMMIT-PUSH-001
#
# Version:
#   8.0.0
#
# PURPOSE:
#   Inspect, selectively stage, commit and safely push approved repository
#   changes.
#
# REQUIREMENTS:
#   Python >= 3.10
#   Git >= 2.30
#
# DEFAULT PUSH POLICY:
#   Normal non-force push.
#
# SECURITY:
#   - No shell=True.
#   - No repository source-code execution.
#   - No implicit branch switching.
#   - No implicit force push.
#   - No automatic conflict resolution.
#   - No broad git add -A staging.
#   - Sensitive paths are excluded before staging.
#   - Force-with-lease requires an existing remote branch and exact SHA.
#   - Dry-run does not modify the Git index or repository.
#
# =============================================================================

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APPLICATION_NAME = "MedOrbits Automated Commit & Push Engine"
APPLICATION_VERSION = "8.0.0"
POLICY_ID = "MO-CI-COMMIT-PUSH-001"

DEFAULT_COMMIT_MESSAGE = "chore: synchronize repository"
DEFAULT_BRANCH = "main"
DEFAULT_REMOTE = "origin"

DEFAULT_RETRIES = 3
DEFAULT_RETRY_DELAY = 3

COMMAND_TIMEOUT = 120
MAX_RETRY_DELAY = 60
MAX_COMMIT_MESSAGE_LENGTH = 500

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_CONFIGURATION_ERROR = 2
EXIT_GIT_ERROR = 3
EXIT_PUSH_ERROR = 4

LOGGER = logging.getLogger("medorbits.commit_push")


# =============================================================================
# 02. LOGGING
# =============================================================================

def configure_logging(verbose: bool = False) -> None:
    """Configure application logging."""

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)-8s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


# =============================================================================
# 03. DATA MODELS
# =============================================================================

@dataclass
class GitCommandResult:
    """Represent a Git command execution."""

    command: list[str]
    returncode: int
    stdout: str = ""
    stderr: str = ""
    duration_seconds: float = 0.0

    @property
    def success(self) -> bool:
        return self.returncode == 0


@dataclass
class ExecutionReport:
    """Structured execution report."""

    application: str = APPLICATION_NAME
    version: str = APPLICATION_VERSION
    policy_id: str = POLICY_ID

    started_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    completed_at: str | None = None

    repository: str | None = None
    branch: str | None = None
    remote: str | None = None

    dry_run: bool = False
    push_mode: str = "normal"

    status: str = "running"

    changed: bool = False
    committed: bool = False
    pushed: bool = False
    verified: bool = False

    commit_sha: str | None = None
    remote_sha: str | None = None

    staged_files: list[str] = field(default_factory=list)
    excluded_files: list[str] = field(default_factory=list)

    retry_attempts: int = 0

    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    duration_seconds: float = 0.0


# =============================================================================
# 04. EXCEPTIONS
# =============================================================================

class CommitPushError(Exception):
    """Base application exception."""


class ConfigurationError(CommitPushError):
    """Configuration validation error."""


class GitExecutionError(CommitPushError):
    """Git command execution error."""


class PushError(CommitPushError):
    """Remote push error."""


class RemoteConflictError(PushError):
    """Remote branch conflict or lease failure."""


# =============================================================================
# 05. CONFIGURATION
# =============================================================================

@dataclass
class Configuration:
    """Application configuration."""

    repository: Path

    branch: str = DEFAULT_BRANCH
    remote: str = DEFAULT_REMOTE

    commit_message: str = DEFAULT_COMMIT_MESSAGE

    retries: int = DEFAULT_RETRIES
    retry_delay: int = DEFAULT_RETRY_DELAY

    include_all: bool = True
    dry_run: bool = False
    verbose: bool = False

    force_with_lease: bool = False
    direct_force: bool = False

    allow_empty: bool = False

    report_path: Path | None = None

    paths: list[str] = field(default_factory=list)

    @classmethod
    def from_environment(
        cls,
        repository: Path,
        branch: str | None = None,
        remote: str | None = None,
        message: str | None = None,
        retries: int | None = None,
        retry_delay: int | None = None,
        include_all: bool | None = None,
        dry_run: bool = False,
        verbose: bool = False,
        force_with_lease: bool = False,
        direct_force: bool = False,
        allow_empty: bool | None = None,
        report_path: Path | None = None,
        paths: list[str] | None = None,
    ) -> Configuration:

        workspace_value = os.environ.get(
            "GITHUB_WORKSPACE",
            str(repository),
        )

        workspace = Path(workspace_value).expanduser().resolve()

        selected_branch = (
            branch
            or os.environ.get("COMMIT_PUSH_BRANCH")
            or os.environ.get("GITHUB_REF_NAME")
            or DEFAULT_BRANCH
        )

        selected_remote = (
            remote
            or os.environ.get("COMMIT_PUSH_REMOTE")
            or DEFAULT_REMOTE
        )

        selected_message = (
            message
            or os.environ.get("COMMIT_PUSH_MESSAGE")
            or DEFAULT_COMMIT_MESSAGE
        )

        selected_retries = (
            retries
            if retries is not None
            else int(
                os.environ.get(
                    "COMMIT_PUSH_RETRIES",
                    str(DEFAULT_RETRIES),
                )
            )
        )

        selected_delay = (
            retry_delay
            if retry_delay is not None
            else int(
                os.environ.get(
                    "COMMIT_PUSH_RETRY_DELAY",
                    str(DEFAULT_RETRY_DELAY),
                )
            )
        )

        if include_all is None:
            include_all = (
                os.environ.get(
                    "COMMIT_PUSH_INCLUDE_ALL",
                    "true",
                ).lower() == "true"
            )

        if allow_empty is None:
            allow_empty = (
                os.environ.get(
                    "COMMIT_PUSH_ALLOW_EMPTY",
                    "false",
                ).lower() == "true"
            )

        env_lease = (
            os.environ.get(
                "COMMIT_PUSH_FORCE_WITH_LEASE",
                "false",
            ).lower() == "true"
        )

        env_force = (
            os.environ.get(
                "COMMIT_PUSH_FORCE",
                "false",
            ).lower() == "true"
        )

        if report_path is None:
            configured_report = os.environ.get(
                "COMMIT_PUSH_REPORT"
            )

            if configured_report:
                report_path = Path(configured_report)

        return cls(
            repository=workspace,
            branch=selected_branch,
            remote=selected_remote,
            commit_message=selected_message,
            retries=selected_retries,
            retry_delay=selected_delay,
            include_all=include_all,
            dry_run=dry_run,
            verbose=verbose,
            force_with_lease=force_with_lease or env_lease,
            direct_force=direct_force or env_force,
            allow_empty=allow_empty,
            report_path=report_path,
            paths=paths or [],
        )

    def validate(self) -> None:
        """Validate application configuration."""

        if not self.repository.exists():
            raise ConfigurationError(
                f"Repository does not exist: {self.repository}"
            )

        if not self.repository.is_dir():
            raise ConfigurationError(
                "Repository path must be a directory."
            )

        if self.repository.is_symlink():
            raise ConfigurationError(
                "Repository path cannot be a symbolic link."
            )

        if not self.branch.strip():
            raise ConfigurationError(
                "Target branch cannot be empty."
            )

        if not self.remote.strip():
            raise ConfigurationError(
                "Git remote cannot be empty."
            )

        for value, label in (
            (self.branch, "branch"),
            (self.remote, "remote"),
        ):
            if any(character in value for character in ("\n", "\r", "\x00")):
                raise ConfigurationError(
                    f"Invalid {label} characters."
                )

        if not self.commit_message.strip():
            raise ConfigurationError(
                "Commit message cannot be empty."
            )

        if len(self.commit_message) > MAX_COMMIT_MESSAGE_LENGTH:
            raise ConfigurationError(
                "Commit message exceeds the maximum length."
            )

        if any(
            character in self.commit_message
            for character in ("\n", "\r", "\x00")
        ):
            raise ConfigurationError(
                "Commit message must be a single line."
            )

        if not 1 <= self.retries <= 10:
            raise ConfigurationError(
                "Retries must be between 1 and 10."
            )

        if not 0 <= self.retry_delay <= MAX_RETRY_DELAY:
            raise ConfigurationError(
                f"Retry delay must be between 0 and {MAX_RETRY_DELAY}."
            )

        if self.direct_force and self.force_with_lease:
            raise ConfigurationError(
                "Direct force and force-with-lease cannot both be enabled."
            )

        for path in self.paths:
            validate_relative_path(path)


# =============================================================================
# 06. PATH VALIDATION AND SENSITIVE-FILE EXCLUSIONS
# =============================================================================

EXCLUDED_EXACT_NAMES = {
    ".env",
    "credentials.json",
    "service-account.json",
    "secrets.json",
    "secrets.yaml",
    "secrets.yml",
    "id_rsa",
    "id_ed25519",
    "known_hosts",
    "private.key",
    "private.pem",
}

EXCLUDED_SUFFIXES = {
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".keystore",
    ".jks",
}

EXCLUDED_DIRECTORY_NAMES = {
    ".git",
    ".ssh",
    ".aws",
    ".azure",
    ".gcloud",
}

SENSITIVE_DIRECTORY_NAMES = {
    "private",
    "credentials",
    "secrets",
}

SAFE_ENV_FILES = {
    ".env.example",
    ".env.sample",
    ".env.template",
}


def validate_relative_path(path: str) -> str:
    """Validate a repository-relative Git path."""

    normalized = path.strip().replace("\\", "/")

    if not normalized:
        raise ConfigurationError(
            "Repository path cannot be empty."
        )

    if normalized.startswith("/"):
        raise ConfigurationError(
            f"Absolute path rejected: {path}"
        )

    if "\x00" in normalized:
        raise ConfigurationError(
            "Null byte in repository path."
        )

    parts = normalized.split("/")

    if any(part in ("", ".", "..") for part in parts):
        raise ConfigurationError(
            f"Unsafe path component: {path}"
        )

    if ".git" in parts:
        raise ConfigurationError(
            f"Git metadata path rejected: {path}"
        )

    return normalized


def is_sensitive_path(path: str) -> bool:
    """Identify common sensitive repository paths."""

    normalized = path.replace("\\", "/")
    parts = normalized.split("/")

    lowered_parts = [part.casefold() for part in parts]
    filename = lowered_parts[-1] if lowered_parts else ""

    if any(
        part in EXCLUDED_DIRECTORY_NAMES
        for part in lowered_parts
    ):
        return True

    if any(
        part in SENSITIVE_DIRECTORY_NAMES
        for part in lowered_parts[:-1]
    ):
        return True

    if filename in SAFE_ENV_FILES:
        return False

    if filename in EXCLUDED_EXACT_NAMES:
        return True

    if filename.endswith(tuple(EXCLUDED_SUFFIXES)):
        return True

    if filename == ".env" or filename.startswith(".env."):
        return True

    if filename.endswith(".secret"):
        return True

    return False


# =============================================================================
# 07. GIT CLIENT
# =============================================================================

class GitClient:
    """Safe Git subprocess wrapper."""

    def __init__(
        self,
        repository: Path,
        remote: str = DEFAULT_REMOTE,
    ):
        self.repository = repository.resolve()
        self.remote = remote

        self.git_executable = shutil.which("git")

        if not self.git_executable:
            raise ConfigurationError(
                "Git executable was not found in PATH."
            )

    def run(
        self,
        arguments: Sequence[str],
        check: bool = True,
        timeout: int = COMMAND_TIMEOUT,
    ) -> GitCommandResult:

        command = [
            self.git_executable,
            "-C",
            str(self.repository),
            *arguments,
        ]

        LOGGER.debug(
            "Executing Git command: git %s",
            " ".join(arguments),
        )

        started = time.monotonic()

        environment = os.environ.copy()
        environment["GIT_TERMINAL_PROMPT"] = "0"

        try:
            result = subprocess.run(
                command,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout,
                check=False,
                shell=False,
                env=environment,
            )

        except subprocess.TimeoutExpired as exc:
            raise GitExecutionError(
                f"Git command timed out: {arguments[0]}"
            ) from exc

        except OSError as exc:
            raise GitExecutionError(
                f"Unable to execute Git: {exc}"
            ) from exc

        command_result = GitCommandResult(
            command=list(arguments),
            returncode=result.returncode,
            stdout=result.stdout,
            stderr=result.stderr.strip(),
            duration_seconds=time.monotonic() - started,
        )

        if check and not command_result.success:
            details = (
                command_result.stderr
                or command_result.stdout
                or "No diagnostic output."
            )

            raise GitExecutionError(
                f"Git command failed: {arguments[0]} "
                f"(exit code {result.returncode}). "
                f"{details[:1000]}"
            )

        return command_result

    def verify_repository(self) -> None:
        """Verify repository root."""

        result = self.run(["rev-parse", "--show-toplevel"])

        root = Path(result.stdout.strip()).resolve()

        if root != self.repository:
            raise ConfigurationError(
                "Selected path is not the Git repository root."
            )

    def verify_branch_name(self, branch: str) -> None:
        """Validate target branch syntax."""

        self.run([
            "check-ref-format",
            "--branch",
            branch,
        ])

    def current_branch(self) -> str:
        """Return the current local branch."""

        return self.run([
            "branch",
            "--show-current",
        ]).stdout.strip()

    def verify_current_branch(self, branch: str) -> None:
        """Prevent pushes from an unrelated local branch."""

        current = self.current_branch()

        if not current:
            raise ConfigurationError(
                "Detached HEAD is not permitted. "
                "Check out the target branch."
            )

        if current != branch:
            raise ConfigurationError(
                f"Current branch '{current}' does not match "
                f"target branch '{branch}'."
            )

    def remote_exists(self) -> bool:
        result = self.run(
            ["remote", "get-url", self.remote],
            check=False,
        )

        return result.success

    def working_tree_paths(self) -> list[str]:
        """
        Return changed repository paths using NUL-delimited porcelain output.

        Handles ordinary changes, deletions, untracked files and rename/copy
        records without relying on newline-delimited path parsing.
        """

        result = self.run([
            "status",
            "--porcelain=v1",
            "-z",
            "--untracked-files=all",
        ])

        tokens = result.stdout.split("\0")
        paths: list[str] = []

        index = 0

        while index < len(tokens):
            record = tokens[index]
            index += 1

            if not record:
                continue

            if len(record) < 4:
                raise GitExecutionError(
                    "Unexpected Git porcelain status record."
                )

            path = record[3:]
            paths.append(path)

            status_code = record[:2]

            if "R" in status_code or "C" in status_code:
                if index >= len(tokens):
                    raise GitExecutionError(
                        "Incomplete Git rename/copy status record."
                    )

                original_path = tokens[index]
                index += 1

                if original_path:
                    paths.append(original_path)

        return list(dict.fromkeys(paths))

    def stage_paths(self, paths: list[str]) -> None:
        """Stage only explicitly approved repository paths."""

        if not paths:
            return

        self.run([
            "add",
            "-A",
            "--",
            *paths,
        ])

    def staged_files(self) -> list[str]:
        """Return staged file paths."""

        result = self.run([
            "diff",
            "--cached",
            "--name-only",
            "-z",
        ])

        return [
            item
            for item in result.stdout.split("\0")
            if item
        ]

    def unstage_sensitive_files(self) -> list[str]:
        """Remove sensitive paths from the staging index."""

        excluded = [
            path
            for path in self.staged_files()
            if is_sensitive_path(path)
        ]

        if excluded:
            self.run([
                "reset",
                "-q",
                "--",
                *excluded,
            ])

        return excluded

    def has_staged_changes(self) -> bool:
        result = self.run(
            ["diff", "--cached", "--quiet"],
            check=False,
        )

        if result.returncode not in (0, 1):
            raise GitExecutionError(
                "Unable to inspect staged changes."
            )

        return result.returncode == 1

    def staged_diff_check(self) -> None:
        """Reject whitespace errors in staged changes."""

        result = self.run(
            ["diff", "--cached", "--check"],
            check=False,
        )

        if not result.success:
            details = result.stdout + result.stderr

            raise GitExecutionError(
                "Staged changes failed Git whitespace validation: "
                + details[:1500]
            )

    def commit(
        self,
        message: str,
        allow_empty: bool = False,
    ) -> str:
        """Create a commit."""

        arguments = [
            "commit",
            "-m",
            message,
        ]

        if allow_empty:
            arguments.append("--allow-empty")

        self.run(arguments)

        return self.head_sha()

    def head_sha(self) -> str:
        return self.run([
            "rev-parse",
            "HEAD",
        ]).stdout.strip()

    def remote_branch_sha(self, branch: str) -> str | None:
        """Query the remote branch without changing local refs."""

        result = self.run([
            "ls-remote",
            "--heads",
            self.remote,
            f"refs/heads/{branch}",
        ])

        for line in result.stdout.splitlines():
            fields = line.split()

            if len(fields) == 2:
                if fields[1] == f"refs/heads/{branch}":
                    return fields[0]

        return None

    def fetch_branch(self, branch: str) -> str | None:
        """Fetch an existing remote branch and return its SHA."""

        remote_sha = self.remote_branch_sha(branch)

        if remote_sha is None:
            return None

        self.run([
            "fetch",
            "--no-tags",
            self.remote,
            f"+refs/heads/{branch}:refs/remotes/{self.remote}/{branch}",
        ])

        fetched_sha = self.remote_tracking_sha(branch)

        if fetched_sha != remote_sha:
            raise GitExecutionError(
                "Remote branch changed during preflight fetch. "
                "Retry the operation after reviewing remote activity."
            )

        return fetched_sha

    def remote_tracking_sha(self, branch: str) -> str | None:
        result = self.run(
            [
                "rev-parse",
                "--verify",
                f"refs/remotes/{self.remote}/{branch}",
            ],
            check=False,
        )

        if not result.success:
            return None

        return result.stdout.strip()

    def push(
        self,
        branch: str,
        expected_remote_sha: str | None = None,
        force_with_lease: bool = False,
        direct_force: bool = False,
    ) -> None:
        """Push HEAD using the configured safety policy."""

        arguments = ["push"]

        if direct_force:
            arguments.append("--force")

        elif force_with_lease:
            if not expected_remote_sha:
                raise ConfigurationError(
                    "Force-with-lease requires an exact expected remote SHA."
                )

            arguments.append(
                f"--force-with-lease=refs/heads/{branch}:"
                f"{expected_remote_sha}"
            )

        arguments.extend([
            self.remote,
            f"HEAD:refs/heads/{branch}",
        ])

        self.run(arguments)

    def status(self) -> str:
        return self.run([
            "status",
            "--short",
        ]).stdout.strip()


# =============================================================================
# 08. GITHUB ACTIONS INTEGRATION
# =============================================================================

class GitHubActions:
    """GitHub Actions integration."""

    @staticmethod
    def is_running() -> bool:
        return (
            os.environ.get("GITHUB_ACTIONS", "").lower() == "true"
        )

    @staticmethod
    def write_output(name: str, value: str) -> None:
        """Write multiline-safe GitHub Actions output."""

        output_file = os.environ.get("GITHUB_OUTPUT")

        if not output_file:
            return

        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name):
            raise ValueError("Invalid GitHub output name.")

        delimiter = f"MEDORBITS_{uuid.uuid4().hex}"

        with open(
            output_file,
            "a",
            encoding="utf-8",
            newline="\n",
        ) as file:
            file.write(
                f"{name}<<{delimiter}\n"
                f"{value}\n"
                f"{delimiter}\n"
            )

    @staticmethod
    def write_summary(markdown: str) -> None:
        summary_file = os.environ.get("GITHUB_STEP_SUMMARY")

        if not summary_file:
            return

        with open(
            summary_file,
            "a",
            encoding="utf-8",
            newline="\n",
        ) as file:
            file.write(markdown)
            file.write("\n")

    @staticmethod
    def annotate_error(message: str) -> None:
        safe = message.replace("\n", " ").replace("\r", " ")

        print(
            f"::error::{safe}",
            file=sys.stderr,
        )

    @staticmethod
    def annotate_warning(message: str) -> None:
        safe = message.replace("\n", " ").replace("\r", " ")

        print(f"::warning::{safe}")


# =============================================================================
# 09. REPORTING
# =============================================================================

class ReportManager:
    """JSON and Markdown report generation."""

    def __init__(self, report: ExecutionReport):
        self.report = report

    def save_json(self, destination: Path) -> None:
        """Write JSON report atomically."""

        destination = destination.expanduser()

        if destination.is_symlink():
            raise OSError(
                "Report destination cannot be a symbolic link."
            )

        destination = destination.resolve()

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        payload = json.dumps(
            asdict(self.report),
            indent=2,
            ensure_ascii=False,
        ) + "\n"

        temporary_path: Path | None = None

        try:
            with tempfile.NamedTemporaryFile(
                mode="w",
                encoding="utf-8",
                newline="\n",
                dir=destination.parent,
                prefix=f".{destination.name}.",
                suffix=".tmp",
                delete=False,
            ) as file:
                temporary_path = Path(file.name)
                file.write(payload)
                file.flush()
                os.fsync(file.fileno())

            os.replace(
                temporary_path,
                destination,
            )

        finally:
            if temporary_path and temporary_path.exists():
                temporary_path.unlink(missing_ok=True)

        LOGGER.info(
            "Execution report saved: %s",
            destination,
        )

    def create_markdown(self) -> str:
        """Generate GitHub Actions Markdown summary."""

        report = self.report

        def render_list(items: list[str]) -> str:
            if not items:
                return "- None"

            return "\n".join(
                f"- `{item.replace('`', '')}`"
                for item in items
            )

        return f"""
# MedOrbits - Commit & Push Report

| Attribute | Result |
|:--|:--|
| Application | {report.application} |
| Version | {report.version} |
| Policy | {report.policy_id} |
| Repository | `{report.repository}` |
| Branch | `{report.branch}` |
| Remote | `{report.remote}` |
| Status | **{report.status.upper()}** |
| Dry run | {report.dry_run} |
| Push mode | `{report.push_mode}` |
| Changes detected | {report.changed} |
| Commit created | {report.committed} |
| Push successful | {report.pushed} |
| Remote verified | {report.verified} |
| Commit SHA | `{report.commit_sha or "N/A"}` |
| Remote SHA | `{report.remote_sha or "N/A"}` |
| Retry attempts | {report.retry_attempts} |
| Duration | {report.duration_seconds:.2f} seconds |

## Staged files

{render_list(report.staged_files)}

## Excluded files

{render_list(report.excluded_files)}

## Errors

{render_list(report.errors)}

## Warnings

{render_list(report.warnings)}

---
MedOrbits Global | Policy {report.policy_id}
""".strip()


# =============================================================================
# 10. COMMIT AND PUSH ENGINE
# =============================================================================

class CommitPushEngine:
    """Main commit-and-push controller."""

    TRANSIENT_PUSH_ERRORS = (
        "connection reset",
        "connection timed out",
        "connection refused",
        "could not resolve host",
        "remote end hung up",
        "the remote end hung up",
        "http 429",
        "http 500",
        "http 502",
        "http 503",
        "http 504",
        "service unavailable",
        "temporary failure",
        "network is unreachable",
        "operation timed out",
        "early eof",
    )

    CONFLICT_ERRORS = (
        "stale info",
        "non-fast-forward",
        "protected branch",
        "protected branch hook declined",
        "repository rule violations",
        "pre-receive hook declined",
        "fetch first",
        "rejected",
        "failed to push some refs",
        "cannot lock ref",
    )

    PERMISSION_ERRORS = (
        "permission denied",
        "authentication failed",
        "access denied",
        "not authorized",
        "write access not granted",
        "could not read username",
        "repository not found",
    )

    def __init__(self, config: Configuration):
        self.config = config

        self.git = GitClient(
            config.repository,
            config.remote,
        )

        push_mode = (
            "direct-force"
            if config.direct_force
            else "force-with-lease"
            if config.force_with_lease
            else "normal"
        )

        self.report = ExecutionReport(
            repository=str(config.repository),
            branch=config.branch,
            remote=config.remote,
            dry_run=config.dry_run,
            push_mode=push_mode,
        )

        self.report_manager = ReportManager(self.report)

    def prepare(self) -> None:
        """Validate repository, branch and remote."""

        self.config.validate()

        self.git.verify_repository()
        self.git.verify_branch_name(self.config.branch)
        self.git.verify_current_branch(self.config.branch)

        if not self.git.remote_exists():
            raise ConfigurationError(
                f"Git remote '{self.config.remote}' is not configured."
            )

        LOGGER.info(
            "Repository, branch and remote configuration verified."
        )

    def get_candidate_paths(self) -> list[str]:
        """Identify eligible changed paths without staging them."""

        if self.config.include_all:
            candidates = self.git.working_tree_paths()

        elif self.config.paths:
            candidates = list(self.config.paths)

        else:
            candidates = []

        eligible: list[str] = []

        for path in candidates:
            normalized = validate_relative_path(path)

            if is_sensitive_path(normalized):
                self.report.excluded_files.append(normalized)
                continue

            eligible.append(normalized)

        return list(dict.fromkeys(eligible))

    def stage_changes(self) -> bool:
        """Stage only eligible changes and preserve unrelated staged work."""

        candidates = self.get_candidate_paths()

        if self.config.dry_run:
            self.report.staged_files = candidates
            self.report.changed = bool(candidates)

            LOGGER.info(
                "Dry run: identified %s eligible path(s).",
                len(candidates),
            )

            return self.report.changed

        if candidates:
            LOGGER.info(
                "Staging %s eligible path(s).",
                len(candidates),
            )

            self.git.stage_paths(candidates)

        elif self.config.include_all:
            LOGGER.info("No eligible unstaged paths found.")

        # Remove any sensitive files that may already have been staged before
        # this program started. This is intentional index cleanup.
        excluded = self.git.unstage_sensitive_files()

        self.report.excluded_files.extend(excluded)

        self.report.excluded_files = list(
            dict.fromkeys(self.report.excluded_files)
        )

        files = self.git.staged_files()

        # Existing staged files are retained, except sensitive paths.
        self.report.staged_files = files
        self.report.changed = bool(files)

        if self.report.excluded_files:
            LOGGER.warning(
                "Excluded %s sensitive path(s).",
                len(self.report.excluded_files),
            )

        LOGGER.info(
            "Eligible staged files: %s",
            len(files),
        )

        return self.report.changed

    def commit_changes(self) -> None:
        """Create a commit when staged changes exist."""

        has_changes = self.git.has_staged_changes()

        if not has_changes and not self.config.allow_empty:
            LOGGER.info("No staged changes. Commit skipped.")
            return

        self.git.staged_diff_check()

        if self.config.dry_run:
            LOGGER.info("Dry run: commit skipped.")
            return

        LOGGER.info("Creating commit.")

        sha = self.git.commit(
            self.config.commit_message,
            allow_empty=self.config.allow_empty,
        )

        self.report.commit_sha = sha
        self.report.committed = True

        LOGGER.info("Commit created: %s", sha)

    def classify_push_error(self, error: Exception) -> str:
        """Classify errors to determine retry safety."""

        message = str(error).lower()

        if any(
            marker in message
            for marker in self.PERMISSION_ERRORS
        ):
            return "permission"

        if any(
            marker in message
            for marker in self.CONFLICT_ERRORS
        ):
            return "conflict"

        if any(
            marker in message
            for marker in self.TRANSIENT_PUSH_ERRORS
        ):
            return "transient"

        return "permanent"

    def push_changes(self) -> None:
        """Push the commit using the selected push policy."""

        if not self.report.committed:
            LOGGER.info("No new commit to push.")
            return

        if self.config.dry_run:
            LOGGER.info("Dry run: push skipped.")
            return

        expected_remote_sha = self.git.fetch_branch(
            self.config.branch
        )

        if self.config.force_with_lease and not expected_remote_sha:
            raise ConfigurationError(
                "Force-with-lease requires an existing remote branch."
            )

        LOGGER.info("Remote branch preflight completed.")

        if expected_remote_sha:
            LOGGER.info(
                "Remote preflight SHA: %s",
                expected_remote_sha,
            )
        else:
            LOGGER.info(
                "Remote branch does not exist; this may be a new branch."
            )

        for attempt in range(1, self.config.retries + 1):
            self.report.retry_attempts = attempt

            LOGGER.info(
                "Push attempt %s/%s.",
                attempt,
                self.config.retries,
            )

            try:
                self.git.push(
                    branch=self.config.branch,
                    expected_remote_sha=expected_remote_sha,
                    force_with_lease=self.config.force_with_lease,
                    direct_force=self.config.direct_force,
                )

                self.report.commit_sha = self.git.head_sha()
                self.report.pushed = True

                LOGGER.info("Push successful.")
                return

            except GitExecutionError as exc:
                classification = self.classify_push_error(exc)

                LOGGER.warning(
                    "Push attempt %s failed (%s): %s",
                    attempt,
                    classification,
                    exc,
                )

                if classification == "conflict":
                    raise RemoteConflictError(
                        "Remote branch conflict or protection rejection. "
                        "No automatic conflict resolution was attempted."
                    ) from exc

                if classification == "permission":
                    raise PushError(
                        "Push rejected because of an authentication or "
                        "authorization problem."
                    ) from exc

                if classification != "transient":
                    raise PushError(
                        "Push failed due to a non-retryable error."
                    ) from exc

                if attempt >= self.config.retries:
                    raise PushError(
                        "Push failed after all retry attempts."
                    ) from exc

                delay = min(
                    self.config.retry_delay * (2 ** (attempt - 1)),
                    MAX_RETRY_DELAY,
                )

                if delay:
                    LOGGER.info(
                        "Retrying after %s seconds.",
                        delay,
                    )
                    time.sleep(delay)

        raise PushError(
            "Unable to push repository changes."
        )

    def verify_remote(self) -> None:
        """Verify the remote branch contains the created commit."""

        if not self.report.pushed:
            return

        remote_sha = self.git.fetch_branch(
            self.config.branch
        )

        if not remote_sha:
            raise PushError(
                "Remote target branch was not found after pushing."
            )

        local_sha = self.git.head_sha()

        self.report.remote_sha = remote_sha

        if self.config.push_mode == "normal":
            result = self.git.run(
                [
                    "merge-base",
                    "--is-ancestor",
                    local_sha,
                    f"refs/remotes/{self.config.remote}/{self.config.branch}",
                ],
                check=False,
            )

            if result.returncode == 1:
                raise PushError(
                    "The pushed commit is not an ancestor of the "
                    "current remote branch tip."
                )

            if result.returncode != 0:
                raise GitExecutionError(
                    "Unable to verify the pushed commit ancestry."
                )

        elif local_sha != remote_sha:
            raise PushError(
                "Remote branch tip does not match the pushed commit. "
                "The remote may have changed after the push."
            )

        self.report.verified = True

        LOGGER.info(
            "Remote verification successful: %s",
            remote_sha,
        )

    def execute(self) -> ExecutionReport:
        """Execute the commit-and-push workflow."""

        started = time.monotonic()

        LOGGER.info(
            "Starting %s v%s.",
            APPLICATION_NAME,
            APPLICATION_VERSION,
        )

        try:
            self.prepare()

            changed = self.stage_changes()

            if not changed and not self.config.allow_empty:
                self.report.status = "no_changes"
                LOGGER.info("No eligible changes detected.")
                return self.report

            if self.config.dry_run:
                self.report.status = "dry_run"
                LOGGER.info(
                    "Dry run completed. No commit or push performed."
                )
                return self.report

            self.commit_changes()
            self.push_changes()
            self.verify_remote()

            if self.report.pushed and self.report.verified:
                self.report.status = "success"
                return self.report

            self.report.status = "partial"

            raise PushError(
                "Commit and push did not complete remote verification."
            )

        except CommitPushError as exc:
            self.report.status = "failed"
            self.report.errors.append(str(exc))
            raise

        except Exception as exc:
            self.report.status = "failed"

            self.report.errors.append(
                f"Unexpected {type(exc).__name__}: {exc}"
            )

            raise

        finally:
            self.report.completed_at = (
                datetime.now(timezone.utc).isoformat()
            )

            self.report.duration_seconds = (
                time.monotonic() - started
            )

            self._finalize()

    def _finalize(self) -> None:
        """Write reports and GitHub Actions outputs."""

        if self.config.report_path:
            try:
                self.report_manager.save_json(
                    self.config.report_path
                )

            except (OSError, ValueError) as exc:
                warning = f"Unable to save JSON report: {exc}"
                self.report.warnings.append(warning)
                LOGGER.warning("%s", warning)

        try:
            GitHubActions.write_summary(
                self.report_manager.create_markdown()
            )

        except OSError as exc:
            LOGGER.warning(
                "Unable to write GitHub Actions summary: %s",
                exc,
            )

        outputs = {
            "commit_sha": self.report.commit_sha or "",
            "commit_status": self.report.status,
            "push_success": str(self.report.pushed).lower(),
            "remote_verified": str(self.report.verified).lower(),
            "staged_file_count": str(len(self.report.staged_files)),
            "excluded_file_count": str(len(self.report.excluded_files)),
            "retry_attempts": str(self.report.retry_attempts),
        }

        for name, value in outputs.items():
            try:
                GitHubActions.write_output(name, value)

            except (OSError, ValueError) as exc:
                LOGGER.warning(
                    "Unable to write GitHub output %s: %s",
                    name,
                    exc,
                )


# =============================================================================
# 11. COMMAND-LINE ARGUMENTS
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    """Parse command-line arguments."""

    parser = argparse.ArgumentParser(
        description="MedOrbits automated commit and push engine.",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "--repository",
        type=Path,
        default=Path.cwd(),
        help="Repository root directory.",
    )

    parser.add_argument(
        "--branch",
        type=str,
        default=None,
        help="Target local and remote branch.",
    )

    parser.add_argument(
        "--remote",
        type=str,
        default=None,
        help="Git remote name.",
    )

    parser.add_argument(
        "--message",
        type=str,
        default=None,
        help="Git commit message.",
    )

    parser.add_argument(
        "--retries",
        type=int,
        default=None,
        help="Maximum push attempts.",
    )

    parser.add_argument(
        "--retry-delay",
        type=int,
        default=None,
        help="Initial retry delay in seconds.",
    )

    parser.add_argument(
        "--path",
        action="append",
        default=None,
        help="Repository-relative path to stage. May be repeated.",
    )

    parser.add_argument(
        "--no-include-all",
        action="store_true",
        help="Disable repository-wide staging.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Inspect changes without modifying the index, committing or pushing.",
    )

    parser.add_argument(
        "--force-with-lease",
        action="store_true",
        help="Explicitly enable force-with-lease push.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Explicitly enable direct force push.",
    )

    parser.add_argument(
        "--allow-empty",
        action="store_true",
        help="Allow an empty commit.",
    )

    parser.add_argument(
        "--report",
        type=Path,
        default=None,
        help="JSON report destination.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable verbose logging.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {APPLICATION_VERSION}",
    )

    return parser.parse_args()


# =============================================================================
# 12. APPLICATION ENTRY POINT
# =============================================================================

def main() -> int:
    """Application entry point."""

    arguments = parse_arguments()

    configure_logging(arguments.verbose)

    try:
        config = Configuration.from_environment(
            repository=arguments.repository,
            branch=arguments.branch,
            remote=arguments.remote,
            message=arguments.message,
            retries=arguments.retries,
            retry_delay=arguments.retry_delay,
            include_all=(
                False if arguments.no_include_all else None
            ),
            dry_run=arguments.dry_run,
            verbose=arguments.verbose,
            force_with_lease=arguments.force_with_lease,
            direct_force=arguments.force,
            allow_empty=(
                True if arguments.allow_empty else None
            ),
            report_path=arguments.report,
            paths=arguments.path,
        )

        engine = CommitPushEngine(config)
        report = engine.execute()

        if report.status == "failed":
            return EXIT_FAILURE

        if report.status == "partial":
            return EXIT_PUSH_ERROR

        LOGGER.info(
            "MedOrbits commit-push execution completed: %s",
            report.status,
        )

        return EXIT_SUCCESS

    except ConfigurationError as exc:
        LOGGER.error("Configuration error: %s", exc)
        GitHubActions.annotate_error(str(exc))
        return EXIT_CONFIGURATION_ERROR

    except RemoteConflictError as exc:
        LOGGER.error("Remote conflict: %s", exc)
        GitHubActions.annotate_error(str(exc))
        return EXIT_PUSH_ERROR

    except PushError as exc:
        LOGGER.error("Push error: %s", exc)
        GitHubActions.annotate_error(str(exc))
        return EXIT_PUSH_ERROR

    except GitExecutionError as exc:
        LOGGER.error("Git execution error: %s", exc)
        GitHubActions.annotate_error(str(exc))
        return EXIT_GIT_ERROR

    except KeyboardInterrupt:
        LOGGER.warning("Execution interrupted.")
        return EXIT_FAILURE

    except Exception as exc:
        LOGGER.exception("Unexpected application failure.")

        GitHubActions.annotate_error(
            f"Unexpected failure: {type(exc).__name__}"
        )

        return EXIT_FAILURE


# =============================================================================
# 13. MAIN
# =============================================================================

if __name__ == "__main__":
    sys.exit(main())


# =============================================================================
# END OF MEDORBITS AUTOMATED COMMIT & PUSH ENGINE
# =============================================================================
