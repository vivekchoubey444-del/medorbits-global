#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS - AUTOMATED FORCE COMMIT & PUSH ENGINE
===============================================================================

File:
    .github/scripts/commit-push.py

Policy ID:
    MO-CI-COMMIT-PUSH-001

Version:
    5.0.0

Purpose:
    Automatically stage, commit and force-push repository changes.

Features:
    1. Repository discovery.
    2. Git working-tree inspection.
    3. Repository-wide staging.
    4. Modified and deleted file handling.
    5. Common sensitive-file exclusions.
    6. Automated commit creation.
    7. Configurable target branch.
    8. Direct force push.
    9. Push retry handling.
    10. Remote verification.
    11. GitHub Actions integration.
    12. JSON execution reporting.
    13. GitHub Actions job summary.
    14. Structured logging.
    15. Exit-code based failure reporting.

Requirements:
    Python >= 3.10
    Git >= 2.30

Environment:
    GITHUB_WORKSPACE
    GITHUB_ACTIONS
    GITHUB_STEP_SUMMARY
    GITHUB_OUTPUT
    COMMIT_PUSH_BRANCH
    COMMIT_PUSH_MESSAGE
    COMMIT_PUSH_RETRIES
    COMMIT_PUSH_RETRY_DELAY
    COMMIT_PUSH_INCLUDE_ALL
    COMMIT_PUSH_REPORT

Usage:
    python .github/scripts/commit-push.py

    python .github/scripts/commit-push.py —branch main

    python .github/scripts/commit-push.py \
        —branch main \
        —message “chore: synchronize repository”

    python .github/scripts/commit-push.py —dry-run

    python .github/scripts/commit-push.py \
        —report reports/commit-push.json

IMPORTANT:
    This program uses git push —force.

    A force push can overwrite remote branch history and remove
    commits that are not present in the local branch.

    It does not bypass GitHub permissions or branch protection.

===============================================================================
“””

from __future__ import annotations

import argparse
import json
import logging
import os
import shutil
import subprocess
import sys
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence


# =============================================================================
# APPLICATION CONSTANTS
# =============================================================================

APPLICATION_NAME = “MedOrbits Force Commit & Push Engine”
APPLICATION_VERSION = “5.0.0”
POLICY_ID = “MO-CI-COMMIT-PUSH-001”

DEFAULT_COMMIT_MESSAGE = (
    “chore: force synchronize repository”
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

    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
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
    “””Structured execution report.”””

    application: str = APPLICATION_NAME
    version: str = APPLICATION_VERSION
    policy_id: str = POLICY_ID

    started_at: str = field(
        default_factory=lambda: datetime.now(
            timezone.utc
        ).isoformat()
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
# EXCEPTIONS
# =============================================================================

class CommitPushError(Exception):
    “””Base exception.”””


class ConfigurationError(CommitPushError):
    “””Configuration error.”””


class GitExecutionError(CommitPushError):
    “””Git execution error.”””


class PushError(CommitPushError):
    “””Push operation error.”””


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
            else int(
                os.environ.get(
                    “COMMIT_PUSH_RETRIES”,
                    str(DEFAULT_RETRIES),
                )
            )
        )

        selected_delay = (
            retry_delay
            if retry_delay is not None
            else int(
                os.environ.get(
                    “COMMIT_PUSH_RETRY_DELAY”,
                    str(DEFAULT_RETRY_DELAY),
                )
            )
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
        “””Validate configuration.”””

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

        if (
            self.retry_delay < 0
            or self.retry_delay > MAX_RETRY_DELAY
        ):
            raise ConfigurationError(
                f”Retry delay must be between 0 and {MAX_RETRY_DELAY}.”
            )


# =============================================================================
# COMMON SENSITIVE-FILE EXCLUSIONS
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

    This is not a complete secret scanner.
    “””

    normalized = path.replace(“\\”, “/“)
    parts = normalized.split(“/“)

    filename = parts[-1] if parts else “”

    if any(
        part in EXCLUDED_DIRECTORY_NAMES
        for part in parts
    ):
        return True

    if filename in EXCLUDED_EXACT_NAMES:
        return True

    if filename.endswith(tuple(EXCLUDED_SUFFIXES)):
        return True

    if filename == “.env” or filename.startswith(“.env.”):
        if filename not in {
            “.env.example”,
            “.env.sample”,
        }:
            return True

    return False


# =============================================================================
# GIT CLIENT
# =============================================================================

class GitClient:
    “””Git subprocess wrapper.”””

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
            stdout=result.stdout,
            stderr=result.stderr.strip(),
            duration_seconds=duration,
        )

        if check and not command_result.success:
            raise GitExecutionError(
                f”Git command failed: {arguments[0]} “
                f”(exit code {result.returncode}). “
                f”{command_result.stderr[:500]}”
            )

        return command_result

    def verify_repository(self) -> None:
        “””Verify repository root.”””

        result = self.run([
            “rev-parse”,
            “—show-toplevel”,
        ])

        root = Path(result.stdout.strip()).resolve()

        if root != self.repository:
            raise ConfigurationError(
                “Selected path is not the Git repository root.”
            )

    def verify_branch_name(self, branch: str) -> None:
        “””Validate target branch syntax.”””

        self.run([
            “check-ref-format”,
            “—branch”,
            branch,
        ])

    def remote_exists(self) -> bool:
        result = self.run(
            [“remote”, “get-url”, “origin”],
            check=False,
        )

        return result.success

    def stage_all(self) -> None:
        “””Stage tracked, untracked and deleted changes.”””

        self.run([
            “add”,
            “-A”,
        ])

    def staged_files(self) -> list[str]:
        “””Return staged file paths.”””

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

    def unstage_sensitive_files(self) -> list[str]:
        “””Remove common sensitive paths from the index.”””

        excluded = [
            path
            for path in self.staged_files()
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

    def has_staged_changes(self) -> bool:
        result = self.run(
            [“diff”, “—cached”, “—quiet”],
            check=False,
        )

        return result.returncode == 1

    def commit(self, message: str) -> str:
        “””Create commit.”””

        self.run([
            “commit”,
            “-m”,
            message,
        ])

        return self.head_sha()

    def head_sha(self) -> str:
        result = self.run([
            “rev-parse”,
            “HEAD”,
        ])

        return result.stdout.strip()

    def fetch(self, branch: str) -> None:
        “””Fetch the target branch after pushing.”””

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

    def remote_sha(self, branch: str) -> str:
        result = self.run([
            “rev-parse”,
            f”refs/remotes/origin/{branch}”,
        ])

        return result.stdout.strip()

    def is_ancestor(
        self,
        ancestor: str,
        descendant: str,
    ) -> bool:

        result = self.run(
            [
                “merge-base”,
                “—is-ancestor”,
                ancestor,
                descendant,
            ],
            check=False,
        )

        return result.returncode == 0

    def push_force(self, branch: str) -> None:
        “””
        Push local HEAD directly to the remote branch.

        This deliberately uses —force, not —force-with-lease.
        “””

        self.run([
            “push”,
            “—force”,
            “origin”,
            f”HEAD:refs/heads/{branch}”,
        ])

    def status(self) -> str:
        result = self.run([
            “status”,
            “—short”,
        ])

        return result.stdout.strip()


# =============================================================================
# GITHUB ACTIONS
# =============================================================================

class GitHubActions:
    “””GitHub Actions integration.”””

    @staticmethod
    def is_running() -> bool:
        return (
            os.environ.get(
                “GITHUB_ACTIONS”,
                “”,
            ).lower() == “true”
        )

    @staticmethod
    def write_output(name: str, value: str) -> None:
        output_file = os.environ.get(“GITHUB_OUTPUT”)

        if not output_file:
            return

        delimiter = f”MEDORBITS_{name.upper()}_END”

        with open(
            output_file,
            “a”,
            encoding=“utf-8”,
        ) as file:
            file.write(
                f”{name}<<{delimiter}\n”
                f”{value}\n”
                f”{delimiter}\n”
            )

    @staticmethod
    def write_summary(markdown: str) -> None:
        summary_file = os.environ.get(
            “GITHUB_STEP_SUMMARY”
        )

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
    “””JSON and Markdown report generation.”””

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

        excluded = (
            “\n”.join(
                f”- `{path}`”
                for path in report.excluded_files
            )
            if report.excluded_files
            else “- None”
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
# MedOrbits - Force Commit & Push Report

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
| Force push successful | {report.pushed} |
| Remote verified | {report.verified} |
| Commit SHA | `{report.commit_sha or “N/A”}` |
| Retry attempts | {report.retry_attempts} |
| Duration | {report.duration_seconds:.2f} seconds |

## Staged files

{files}

## Excluded files

{excluded}

## Errors

{errors}

## Warnings

{warnings}

—
Copyright 2026 MedOrbits.
“””.strip()


# =============================================================================
# COMMIT AND PUSH ENGINE
# =============================================================================

class CommitPushEngine:
    “””Main commit-and-force-push controller.”””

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

        self.git.verify_branch_name(
            self.config.branch
        )

        if not self.git.remote_exists():
            raise ConfigurationError(
                “Git remote ‘origin’ is not configured.”
            )

        LOGGER.info(
            “Repository and remote configuration verified.”
        )

    def stage_changes(self) -> bool:
        “””Stage repository changes.”””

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
                “Excluded %s common sensitive path(s).”,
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
        “””Create a commit.”””

        if not self.git.has_staged_changes():
            LOGGER.info(
                “No staged changes. Commit skipped.”
            )

            return

        if self.config.dry_run:
            LOGGER.info(
                “Dry run: commit skipped.”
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
        “””Force-push local HEAD to the configured remote branch.”””

        if not self.report.committed:
            LOGGER.info(
                “No new commit to push.”
            )

            return

        if self.config.dry_run:
            LOGGER.info(
                “Dry run: force push skipped.”
            )

            return

        for attempt in range(
            1,
            self.config.retries + 1,
        ):
            self.report.retry_attempts = attempt

            LOGGER.info(
                “Force-push attempt %s/%s.”,
                attempt,
                self.config.retries,
            )

            try:
                self.git.push_force(
                    self.config.branch
                )

                self.report.commit_sha = (
                    self.git.head_sha()
                )

                self.report.pushed = True

                LOGGER.info(
                    “Force push successful: %s”,
                    self.report.commit_sha,
                )

                return

            except GitExecutionError as exc:
                LOGGER.warning(
                    “Force-push attempt %s failed: %s”,
                    attempt,
                    exc,
                )

                if attempt >= self.config.retries:
                    raise PushError(
                        “Force push failed after all configured attempts.”
                    ) from exc

                delay = min(
                    self.config.retry_delay * attempt,
                    MAX_RETRY_DELAY,
                )

                if delay:
                    time.sleep(delay)

        raise PushError(
            “Unable to force-push repository changes.”
        )

    def verify_remote(self) -> None:
        “””Verify that the local commit is present on the remote branch.”””

        if not self.report.pushed:
            return

        if self.config.dry_run:
            return

        self.git.fetch(
            self.config.branch
        )

        if not self.git.remote_branch_exists(
            self.config.branch
        ):
            raise PushError(
                “Remote target branch was not found after pushing.”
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
            “Remote verification successful.”
        )

    def execute(self) -> ExecutionReport:
        “””Execute commit and force-push workflow.”””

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
                    “Dry run completed. No commit or push performed.”
                )

                return self.report

            self.commit_changes()

            self.push_changes()

            self.verify_remote()

            if self.report.pushed and self.report.verified:
                self.report.status = “success”
            else:
                self.report.status = “partial”

                raise PushError(
                    “Commit and force push did not complete verification.”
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
        “””Write reports and GitHub Actions outputs.”””

        if self.config.report_path:
            try:
                self.report_manager.save_json(
                    self.config.report_path
                )

            except OSError as exc:
                warning = (
                    f”Unable to save JSON report: {exc}”
                )

                self.report.warnings.append(warning)

                LOGGER.warning(
                    “%s”,
                    warning,
                )

        summary = self.report_manager.create_markdown()

        try:
            GitHubActions.write_summary(summary)
        except OSError:
            LOGGER.warning(
                “Unable to write GitHub Actions summary.”
            )

        try:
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

            GitHubActions.write_output(
                “remote_verified”,
                str(self.report.verified).lower(),
            )

        except OSError:
            LOGGER.warning(
                “Unable to write GitHub Actions outputs.”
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
            “MedOrbits automated force commit and push engine.”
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
        help=“Maximum force-push attempts.”,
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
        help=“Disable repository-wide staging.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Stage and inspect changes without committing or pushing.”,
    )

    parser.add_argument(
        “—report”,
        type=Path,
        default=None,
        help=“JSON report destination.”,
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

        engine = CommitPushEngine(config)

        report = engine.execute()

        if report.status == “failed”:
            return EXIT_FAILURE

        if report.status == “partial”:
            return EXIT_PUSH_ERROR

        LOGGER.info(
            “MedOrbits force commit-push execution completed.”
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
            “Force-push error: %s”,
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
# END OF MEDORBITS FORCE COMMIT & PUSH ENGINE
# =============================================================================
