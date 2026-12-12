#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS — AUTOMATED COMMIT & PUSH ENGINE
===============================================================================

File:
    .github/scripts/commit-push.py

Policy ID:
    MO-CI-COMMIT-PUSH-001

Version:
    4.0.0

Purpose:
    Automatically stage, commit and push eligible repository changes.

Features:
    1. Repository discovery.
    2. Git working-tree inspection.
    3. Generated and published file staging.
    4. Modified and deleted file handling.
    5. Secret-sensitive path exclusions.
    6. Automated commit creation.
    7. Configurable target branch.
    8. Remote synchronization.
    9. Non-force push with retry handling.
    10. GitHub Actions integration.
    11. JSON execution reporting.
    12. GitHub Actions job summary.
    13. Structured logging.
    14. Exit-code based failure reporting.

Requirements:
    Python >= 3.10
    Git >= 2.30

Environment:
    GITHUB_WORKSPACE
    GITHUB_ACTIONS
    GITHUB_STEP_SUMMARY
    GITHUB_OUTPUT
    GIT_AUTHOR_NAME
    GIT_AUTHOR_EMAIL
    COMMIT_PUSH_BRANCH
    COMMIT_PUSH_MESSAGE
    COMMIT_PUSH_RETRIES
    COMMIT_PUSH_RETRY_DELAY
    COMMIT_PUSH_INCLUDE_ALL
    COMMIT_PUSH_REPORT

Usage:
    python .github/scripts/commit-push.py

    python .github/scripts/commit-push.py \
        —branch main \
        —message “chore: synchronize repository”

    python .github/scripts/commit-push.py \
        —dry-run

    python .github/scripts/commit-push.py \
        —report reports/commit-push.json

Security:
    - Never force-push.
    - Never intentionally stage common secret files.
    - Never disable repository protection.
    - Never use shell=True.
    - Never expose credential values in logs.
    - Respect GitHub repository permissions.

Copyright:
    Copyright © 2026 MedOrbits.
    All rights reserved.
===============================================================================
“””

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


# =============================================================================
# APPLICATION CONSTANTS
# =============================================================================

APPLICATION_NAME = “MedOrbits Commit & Push Engine”

APPLICATION_VERSION = “4.0.0”

POLICY_ID = “MO-CI-COMMIT-PUSH-001”

DEFAULT_COMMIT_MESSAGE = (
    “chore: synchronize generated and published repository items”
)

DEFAULT_BRANCH = “main”

DEFAULT_RETRIES = 3

DEFAULT_RETRY_DELAY = 3

COMMAND_TIMEOUT = 120

MAX_RETRY_DELAY = 60

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_CONFIGURATION_ERROR = 2
EXIT_GIT_ERROR = 3
EXIT_PUSH_ERROR = 4


# =============================================================================
# LOGGING
# =============================================================================

LOGGER = logging.getLogger(“medorbits.commit_push”)


def configure_logging(verbose: bool = False) -> None:
    “””Configure application logging.”””

    level = logging.DEBUG if verbose else logging.INFO

    logging.basicConfig(
        level=level,
        format=“%(asctime)s | %(levelname)-8s | %(message)s”,
        datefmt=“%Y-%m-%d %H:%M:%S”,
    )


# =============================================================================
# DATA MODELS
# =============================================================================

@dataclass
class GitCommandResult:
    “””Represents a Git command execution.”””

    command: list[str]
    returncode: int
    stdout: str = “”
    stderr: str = “”
    duration_seconds: float = 0.0

    @property
    def success(self) -> bool:
        return self.returncode == 0


@dataclass
class ExecutionReport:
    “””Structured commit-and-push execution report.”””

    application: str = APPLICATION_NAME
    version: str = APPLICATION_VERSION
    policy_id: str = POLICY_ID

    started_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    completed_at: str | None = None

    repository: str | None = None
    branch: str | None = None

    dry_run: bool = False

    status: str = “running”

    changed: bool = False
    committed: bool = False
    pushed: bool = False
    verified: bool = False

    commit_sha: str | None = None

    staged_files: list[str] = field(default_factory=list)

    excluded_files: list[str] = field(default_factory=list)

    retry_attempts: int = 0

    errors: list[str] = field(default_factory=list)

    warnings: list[str] = field(default_factory=list)

    duration_seconds: float = 0.0


# =============================================================================
# CUSTOM EXCEPTIONS
# =============================================================================

class CommitPushError(Exception):
    “””Base exception for commit-and-push failures.”””


class ConfigurationError(CommitPushError):
    “””Invalid configuration.”””


class GitExecutionError(CommitPushError):
    “””Git command execution failure.”””


class PushError(CommitPushError):
    “””Remote push failure.”””


# =============================================================================
# CONFIGURATION
# =============================================================================

@dataclass
class Configuration:
    “””Application configuration.”””

    repository: Path

    branch: str = DEFAULT_BRANCH

    commit_message: str = DEFAULT_COMMIT_MESSAGE

    retries: int = DEFAULT_RETRIES

    retry_delay: int = DEFAULT_RETRY_DELAY

    include_all: bool = True

    dry_run: bool = False

    verbose: bool = False

    report_path: Path | None = None

    @classmethod
    def from_environment(
        cls,
        repository: Path,
        branch: str | None = None,
        message: str | None = None,
        retries: int | None = None,
        retry_delay: int | None = None,
        include_all: bool | None = None,
        dry_run: bool = False,
        verbose: bool = False,
        report_path: Path | None = None,
    ) -> “Configuration”:

        workspace = Path(
            os.environ.get(
                “GITHUB_WORKSPACE”,
                str(repository),
            )
        ).resolve()

        selected_branch = (
            branch
            or os.environ.get(“COMMIT_PUSH_BRANCH”)
            or os.environ.get(“GITHUB_REF_NAME”)
            or DEFAULT_BRANCH
        )

        selected_message = (
            message
            or os.environ.get(“COMMIT_PUSH_MESSAGE”)
            or DEFAULT_COMMIT_MESSAGE
        )

        selected_retries = (
            retries
            if retries is not None
            else int(os.environ.get(
                “COMMIT_PUSH_RETRIES”,
                DEFAULT_RETRIES,
            ))
        )

        selected_delay = (
            retry_delay
            if retry_delay is not None
            else int(os.environ.get(
                “COMMIT_PUSH_RETRY_DELAY”,
                DEFAULT_RETRY_DELAY,
            ))
        )

        if include_all is None:
            include_all = (
                os.environ.get(
                    “COMMIT_PUSH_INCLUDE_ALL”,
                    “true”,
                ).lower() == “true”
            )

        if report_path is None:
            configured_report = os.environ.get(
                “COMMIT_PUSH_REPORT”
            )

            if configured_report:
                report_path = Path(configured_report)

        return cls(
            repository=workspace,
            branch=selected_branch,
            commit_message=selected_message,
            retries=selected_retries,
            retry_delay=selected_delay,
            include_all=include_all,
            dry_run=dry_run,
            verbose=verbose,
            report_path=report_path,
        )

    def validate(self) -> None:
        “””Validate configuration values.”””

        if not self.repository.exists():
            raise ConfigurationError(
                f”Repository does not exist: {self.repository}”
            )

        if not self.repository.is_dir():
            raise ConfigurationError(
                “Repository path must be a directory.”
            )

        if not self.branch.strip():
            raise ConfigurationError(
                “Target branch cannot be empty.”
            )

        if “\n” in self.branch or “\r” in self.branch:
            raise ConfigurationError(
                “Target branch contains invalid characters.”
            )

        if not self.commit_message.strip():
            raise ConfigurationError(
                “Commit message cannot be empty.”
            )

        if “\n” in self.commit_message or “\r” in self.commit_message:
            raise ConfigurationError(
                “Commit message must be a single line.”
            )

        if self.retries < 1 or self.retries > 10:
            raise ConfigurationError(
                “Retries must be between 1 and 10.”
            )

        if self.retry_delay < 0 or self.retry_delay > MAX_RETRY_DELAY:
            raise ConfigurationError(
                f”Retry delay must be between 0 and {MAX_RETRY_DELAY}.”
            )


# =============================================================================
# SECRET AND LOCAL-FILE EXCLUSIONS
# =============================================================================

EXCLUDED_EXACT_NAMES = {
    “.env”,
    “credentials.json”,
    “service-account.json”,
    “secrets.json”,
    “id_rsa”,
    “id_ed25519”,
}

EXCLUDED_SUFFIXES = {
    “.pem”,
    “.key”,
    “.p12”,
    “.pfx”,
}

EXCLUDED_DIRECTORY_NAMES = {
    “.git”,
}


def is_sensitive_path(path: str) -> bool:
    “””
    Identify common sensitive paths.

    This is a path-based exclusion, not a secret scanner.
    It does not establish that all remaining files are safe.
    “””

    normalized = path.replace(“\\”, “/“)

    parts = normalized.split(“/“)

    filename = parts[-1] if parts else “”

    if any(part in EXCLUDED_DIRECTORY_NAMES for part in parts):
        return True

    if filename in EXCLUDED_EXACT_NAMES:
        return True

    if filename.endswith(“.key”):
        return True

    if filename.endswith(“.pem”):
        return True

    if filename.endswith(“.p12”):
        return True

    if filename.endswith(“.pfx”):
        return True

    if filename == “.env” or filename.startswith(“.env.”):
        if filename not in {“.env.example”, “.env.sample”}:
            return True

    return False


# =============================================================================
# GIT CLIENT
# =============================================================================

class GitClient:
    “””Safe subprocess wrapper for Git commands.”””

    def __init__(self, repository: Path):
        self.repository = repository.resolve()

        self.git_executable = shutil.which(“git”)

        if not self.git_executable:
            raise ConfigurationError(
                “Git executable was not found in PATH.”
            )

    def run(
        self,
        arguments: Sequence[str],
        check: bool = True,
        timeout: int = COMMAND_TIMEOUT,
        input_text: str | None = None,
    ) -> GitCommandResult:

        command = [
            self.git_executable,
            “-C”,
            str(self.repository),
            *arguments,
        ]

        LOGGER.debug(
            “Executing Git command: %s”,
            “ “.join(command[:3] + list(arguments)),
        )

        started = time.monotonic()

        try:
            result = subprocess.run(
                command,
                capture_output=True,
                text=True,
                encoding=“utf-8”,
                errors=“replace”,
                timeout=timeout,
                input=input_text,
                check=False,
                shell=False,
            )

        except subprocess.TimeoutExpired as exc:
            raise GitExecutionError(
                f”Git command timed out: {arguments[0]}”
            ) from exc

        except OSError as exc:
            raise GitExecutionError(
                f”Unable to execute Git: {exc}”
            ) from exc

        duration = time.monotonic() - started

        command_result = GitCommandResult(
            command=list(arguments),
            returncode=result.returncode,
            stdout=result.stdout.strip(),
            stderr=result.stderr.strip(),
            duration_seconds=duration,
        )

        if check and not command_result.success:

            # Avoid logging command output that may contain remote URLs
            # or other potentially sensitive information.
            raise GitExecutionError(
                f”Git command failed: {arguments[0]} “
                f”(exit code {result.returncode}).”
            )

        return command_result

    def verify_repository(self) -> None:
        “””Verify that the selected directory is a Git repository.”””

        self.run([
            “rev-parse”,
            “—show-toplevel”,
        ])

        root = self.run([
            “rev-parse”,
            “—show-toplevel”,
        ]).stdout

        if Path(root).resolve() != self.repository:
            raise ConfigurationError(
                “Selected path is not the Git repository root.”
            )

    def remote_exists(self) -> bool:
        result = self.run(
            [“remote”, “get-url”, “origin”],
            check=False,
        )

        return result.success

    def current_branch(self) -> str:
        result = self.run([
            “branch”,
            “—show-current”,
        ])

        return result.stdout

    def fetch(self, branch: str) -> None:
        self.run([
            “fetch”,
            “origin”,
            branch,
        ])

    def remote_branch_exists(self, branch: str) -> bool:
        result = self.run(
            [
                “show-ref”,
                “—verify”,
                “—quiet”,
                f”refs/remotes/origin/{branch}”,
            ],
            check=False,
        )

        return result.success

    def stage_all(self) -> None:
        self.run([“add”, “-A”])

    def unstage_sensitive_files(self) -> list[str]:
        “””
        Remove common sensitive paths from the index.

        Existing tracked sensitive files are not automatically removed
        from the repository history or working tree.
        “””

        staged = self.staged_files()

        excluded = [
            path
            for path in staged
            if is_sensitive_path(path)
        ]

        if excluded:
            self.run([
                “reset”,
                “-q”,
                “—“,
                *excluded,
            ])

        return excluded

    def staged_files(self) -> list[str]:
        result = self.run([
            “diff”,
            “—cached”,
            “—name-only”,
            “-z”,
        ])

        return [
            item
            for item in result.stdout.split(“\0”)
            if item
        ]

    def has_staged_changes(self) -> bool:
        result = self.run(
            [“diff”, “—cached”, “—quiet”],
            check=False,
        )

        return result.returncode == 1

    def commit(self, message: str) -> str:
        self.run([
            “commit”,
            “-m”,
            message,
        ])

        return self.run([
            “rev-parse”,
            “HEAD”,
        ]).stdout

    def head_sha(self) -> str:
        return self.run([
            “rev-parse”,
            “HEAD”,
        ]).stdout

    def remote_sha(self, branch: str) -> str:
        return self.run([
            “rev-parse”,
            f”refs/remotes/origin/{branch}”,
        ]).stdout

    def is_ancestor(self, ancestor: str, descendant: str) -> bool:
        result = self.run(
            [
                “merge-base”,
                “—is-ancestor”,
                ancestor,
                descendant,
            ],
            check=False,
        )

        return result.success

    def rebase_onto_remote(self, branch: str) -> None:
        self.run([
            “rebase”,
            f”origin/{branch}”,
        ])

    def abort_rebase(self) -> None:
        self.run(
            [“rebase”, “—abort”],
            check=False,
        )

    def push(self, branch: str) -> None:
        self.run([
            “push”,
            “origin”,
            f”HEAD:refs/heads/{branch}”,
        ])

    def status(self) -> str:
        return self.run([
            “status”,
            “—short”,
        ]).stdout


# =============================================================================
# GITHUB ACTIONS INTEGRATION
# =============================================================================

class GitHubActions:
    “””Utilities for GitHub Actions outputs and summaries.”””

    @staticmethod
    def is_running() -> bool:
        return os.environ.get(“GITHUB_ACTIONS”, “”).lower() == “true”

    @staticmethod
    def write_output(name: str, value: str) -> None:
        output_file = os.environ.get(“GITHUB_OUTPUT”)

        if not output_file:
            return

        with open(
            output_file,
            “a”,
            encoding=“utf-8”,
        ) as file:
            delimiter = f”MEDORBITS_{name.upper()}_END”

            file.write(
                f”{name}<<{delimiter}\n”
                f”{value}\n”
                f”{delimiter}\n”
            )

    @staticmethod
    def write_summary(markdown: str) -> None:
        summary_file = os.environ.get(“GITHUB_STEP_SUMMARY”)

        if not summary_file:
            return

        with open(
            summary_file,
            “a”,
            encoding=“utf-8”,
        ) as file:
            file.write(markdown)
            file.write(“\n”)

    @staticmethod
    def annotate_error(message: str) -> None:
        safe_message = message.replace(“\n”, “ “)

        print(
            f”::error::{safe_message}”,
            file=sys.stderr,
        )

    @staticmethod
    def annotate_warning(message: str) -> None:
        safe_message = message.replace(“\n”, “ “)

        print(
            f”::warning::{safe_message}”
        )


# =============================================================================
# REPORTING
# =============================================================================

class ReportManager:
    “””Manage JSON reports and GitHub Actions summaries.”””

    def __init__(self, report: ExecutionReport):
        self.report = report

    def save_json(self, destination: Path) -> None:
        destination = destination.resolve()

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        with destination.open(
            “w”,
            encoding=“utf-8”,
        ) as file:
            json.dump(
                asdict(self.report),
                file,
                indent=2,
                ensure_ascii=False,
            )

            file.write(“\n”)

        LOGGER.info(
            “Execution report saved: %s”,
            destination,
        )

    def create_markdown(self) -> str:
        report = self.report

        files = (
            “\n”.join(
                f”- `{path}`”
                for path in report.staged_files
            )
            if report.staged_files
            else “- No files staged.”
        )

        errors = (
            “\n”.join(
                f”- {error}”
                for error in report.errors
            )
            if report.errors
            else “- None”
        )

        warnings = (
            “\n”.join(
                f”- {warning}”
                for warning in report.warnings
            )
            if report.warnings
            else “- None”
        )

        return f”””
# MedOrbits — Commit & Push Report

| Attribute | Result |
|—|—|
| Application | {report.application} |
| Version | {report.version} |
| Policy | {report.policy_id} |
| Repository | {report.repository} |
| Branch | {report.branch} |
| Status | **{report.status.upper()}** |
| Changes detected | {report.changed} |
| Commit created | {report.committed} |
| Push successful | {report.pushed} |
| Remote verified | {report.verified} |
| Commit SHA | `{report.commit_sha or “N/A”}` |
| Retry attempts | {report.retry_attempts} |
| Duration | {report.duration_seconds:.2f} seconds |

## Staged files

{files}

## Excluded files

{chr(10).join(f”- `{path}`” for path in report.excluded_files) or “- None”}

## Errors

{errors}

## Warnings

{warnings}

—
Copyright © 2026 MedOrbits.
“””.strip()


# =============================================================================
# COMMIT AND PUSH ENGINE
# =============================================================================

class CommitPushEngine:
    “””Main repository commit-and-push controller.”””

    def __init__(self, config: Configuration):
        self.config = config

        self.git = GitClient(
            config.repository
        )

        self.report = ExecutionReport(
            repository=str(config.repository),
            branch=config.branch,
            dry_run=config.dry_run,
        )

        self.report_manager = ReportManager(
            self.report
        )

    def prepare(self) -> None:
        “””Validate repository and remote configuration.”””

        self.config.validate()

        self.git.verify_repository()

        if not self.git.remote_exists():
            raise ConfigurationError(
                “Git remote ‘origin’ is not configured.”
            )

        if not self.config.dry_run:
            self.git.fetch(
                self.config.branch
            )

            if not self.git.remote_branch_exists(
                self.config.branch
            ):
                raise ConfigurationError(
                    f”Remote branch does not exist: {self.config.branch}”
                )

    def stage_changes(self) -> bool:
        “””Stage all eligible repository changes.”””

        if not self.config.include_all:
            LOGGER.info(
                “Repository-wide staging is disabled.”
            )

            return False

        LOGGER.info(
            “Staging repository changes.”
        )

        self.git.stage_all()

        excluded = self.git.unstage_sensitive_files()

        self.report.excluded_files.extend(
            excluded
        )

        files = self.git.staged_files()

        self.report.staged_files = files

        self.report.changed = bool(files)

        if excluded:
            LOGGER.warning(
                “Excluded %s sensitive path(s).”,
                len(excluded),
            )

        LOGGER.info(
            “Eligible staged files: %s”,
            len(files),
        )

        for path in files:
            LOGGER.debug(
                “Staged: %s”,
                path,
            )

        return self.report.changed

    def commit_changes(self) -> None:
        “””Create a commit when staged changes exist.”””

        if not self.git.has_staged_changes():
            LOGGER.info(
                “No staged changes. Commit skipped.”
            )

            return

        if self.config.dry_run:
            LOGGER.info(
                “Dry run: commit creation skipped.”
            )

            return

        LOGGER.info(
            “Creating commit.”
        )

        sha = self.git.commit(
            self.config.commit_message
        )

        self.report.commit_sha = sha

        self.report.committed = True

        LOGGER.info(
            “Commit created: %s”,
            sha,
        )

    def push_changes(self) -> None:
        “””Push commits without force-pushing.”””

        if not self.report.committed:
            LOGGER.info(
                “No new commit to push.”
            )

            return

        if self.config.dry_run:
            LOGGER.info(
                “Dry run: remote push skipped.”
            )

            return

        for attempt in range(
            1,
            self.config.retries + 1,
        ):

            self.report.retry_attempts = attempt

            LOGGER.info(
                “Push attempt %s/%s.”,
                attempt,
                self.config.retries,
            )

            try:
                self.git.fetch(
                    self.config.branch
                )

                if not self.git.remote_branch_exists(
                    self.config.branch
                ):
                    raise PushError(
                        “Remote target branch disappeared.”
                    )

                remote_sha = self.git.remote_sha(
                    self.config.branch
                )

                local_sha = self.git.head_sha()

                # If the remote already contains our commit,
                # do not attempt another push.
                if self.git.is_ancestor(
                    local_sha,
                    remote_sha,
                ):
                    self.report.pushed = True

                    LOGGER.info(
                        “Commit already exists on remote.”
                    )

                    return

                # Never rewrite remote history.
                # Rebase only when the local commit can be
                # safely placed on top of the current remote.
                if not self.git.is_ancestor(
                    remote_sha,
                    local_sha,
                ):
                    self.git.rebase_onto_remote(
                        self.config.branch
                    )

                self.git.push(
                    self.config.branch
                )

                self.report.commit_sha = self.git.head_sha()

                self.report.pushed = True

                LOGGER.info(
                    “Push successful.”
                )

                return

            except GitExecutionError as exc:

                self.git.abort_rebase()

                LOGGER.warning(
                    “Push attempt %s failed: %s”,
                    attempt,
                    exc,
                )

                if attempt >= self.config.retries:
                    raise PushError(
                        “Push failed after all configured attempts.”
                    ) from exc

                delay = min(
                    self.config.retry_delay * attempt,
                    MAX_RETRY_DELAY,
                )

                if delay:
                    time.sleep(delay)

        raise PushError(
            “Unable to push repository changes.”
        )

    def verify_remote(self) -> None:
        “””Verify that the pushed commit exists on the remote branch.”””

        if not self.report.pushed:
            return

        if self.config.dry_run:
            return

        self.git.fetch(
            self.config.branch
        )

        local_sha = self.git.head_sha()

        remote_sha = self.git.remote_sha(
            self.config.branch
        )

        if not self.git.is_ancestor(
            local_sha,
            remote_sha,
        ):
            raise PushError(
                “Published commit could not be verified on remote.”
            )

        self.report.verified = True

        LOGGER.info(
            “Remote commit verification successful.”
        )

    def execute(self) -> ExecutionReport:
        “””Execute the complete commit-and-push process.”””

        started = time.monotonic()

        LOGGER.info(
            “Starting %s v%s.”,
            APPLICATION_NAME,
            APPLICATION_VERSION,
        )

        try:

            self.prepare()

            changed = self.stage_changes()

            if not changed:

                self.report.status = “no_changes”

                LOGGER.info(
                    “No eligible changes detected.”
                )

                return self.report

            if self.config.dry_run:

                self.report.status = “dry_run”

                LOGGER.info(
                    “Dry run completed.”
                )

                return self.report

            self.commit_changes()

            self.push_changes()

            self.verify_remote()

            self.report.status = (
                “success”
                if self.report.pushed and self.report.verified
                else “partial”
            )

            if self.report.status != “success”:
                raise PushError(
                    “Commit and push did not complete verification.”
                )

            return self.report

        except CommitPushError as exc:

            self.report.status = “failed”

            self.report.errors.append(
                str(exc)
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
        “””Write execution outputs.”””

        if self.config.report_path:
            try:
                self.report_manager.save_json(
                    self.config.report_path
                )

            except OSError as exc:

                self.report.warnings.append(
                    f”Unable to save JSON report: {exc}”
                )

                LOGGER.warning(
                    “Unable to save JSON report.”
                )

        summary = self.report_manager.create_markdown()

        GitHubActions.write_summary(
            summary
        )

        GitHubActions.write_output(
            “commit_sha”,
            self.report.commit_sha or “”,
        )

        GitHubActions.write_output(
            “commit_status”,
            self.report.status,
        )

        GitHubActions.write_output(
            “push_success”,
            str(self.report.pushed).lower(),
        )

        LOGGER.info(
            “Execution status: %s”,
            self.report.status,
        )


# =============================================================================
# COMMAND-LINE ARGUMENTS
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits automated repository commit and push engine.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—repository”,
        type=Path,
        default=Path.cwd(),
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—branch”,
        type=str,
        default=None,
        help=“Target remote branch.”,
    )

    parser.add_argument(
        “—message”,
        type=str,
        default=None,
        help=“Git commit message.”,
    )

    parser.add_argument(
        “—retries”,
        type=int,
        default=None,
        help=“Maximum push attempts.”,
    )

    parser.add_argument(
        “—retry-delay”,
        type=int,
        default=None,
        help=“Retry delay in seconds.”,
    )

    parser.add_argument(
        “—no-include-all”,
        action=“store_true”,
        help=“Do not stage repository-wide changes.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Inspect and stage changes without committing or pushing.”,
    )

    parser.add_argument(
        “—report”,
        type=Path,
        default=None,
        help=“JSON execution report destination.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable verbose logging.”,
    )

    return parser.parse_args()


# =============================================================================
# APPLICATION ENTRY POINT
# =============================================================================

def main() -> int:
    “””Application entry point.”””

    arguments = parse_arguments()

    configure_logging(
        verbose=arguments.verbose
    )

    try:

        config = Configuration.from_environment(
            repository=arguments.repository,
            branch=arguments.branch,
            message=arguments.message,
            retries=arguments.retries,
            retry_delay=arguments.retry_delay,
            include_all=(
                False
                if arguments.no_include_all
                else None
            ),
            dry_run=arguments.dry_run,
            verbose=arguments.verbose,
            report_path=arguments.report,
        )

        engine = CommitPushEngine(
            config
        )

        report = engine.execute()

        if report.status == “failed”:
            return EXIT_FAILURE

        if report.status == “partial”:
            return EXIT_PUSH_ERROR

        LOGGER.info(
            “MedOrbits commit-push execution completed.”
        )

        return EXIT_SUCCESS

    except ConfigurationError as exc:

        LOGGER.error(
            “Configuration error: %s”,
            exc,
        )

        GitHubActions.annotate_error(
            str(exc)
        )

        return EXIT_CONFIGURATION_ERROR

    except PushError as exc:

        LOGGER.error(
            “Push error: %s”,
            exc,
        )

        GitHubActions.annotate_error(
            str(exc)
        )

        return EXIT_PUSH_ERROR

    except GitExecutionError as exc:

        LOGGER.error(
            “Git execution error: %s”,
            exc,
        )

        GitHubActions.annotate_error(
            str(exc)
        )

        return EXIT_GIT_ERROR

    except KeyboardInterrupt:

        LOGGER.warning(
            “Execution interrupted.”
        )

        return EXIT_FAILURE

    except Exception as exc:

        LOGGER.exception(
            “Unexpected application failure.”
        )

        GitHubActions.annotate_error(
            f”Unexpected failure: {type(exc).__name__}”
        )

        return EXIT_FAILURE


# =============================================================================
# MAIN
# =============================================================================

if __name__ == “__main__”:
    sys.exit(main())

# =============================================================================
# END OF MEDORBITS COMMIT & PUSH ENGINE
# =============================================================================
