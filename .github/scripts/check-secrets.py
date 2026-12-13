#!/usr/bin/env python3
# ============================================================================
# MedOrbits - Repository Secret Scanner and Safe Remediator
# File: .github/scripts/check-secrets.py
# Version: 3.2.0
#
# PURPOSE
#   - Scan eligible repository source/configuration files for likely secrets.
#   - Never pattern-scan environment files or designated secret-store files.
#   - Detect tracked environment files through Git paths.
#   - Optionally remove tracked environment files from the Git index.
#   - Preserve local environment-file copies.
#   - Update .gitignore with managed secret-file exclusions.
#   - Generate a value-free .env.example template.
#   - Generate JSON and Markdown reports without secret values.
#   - Optionally commit and push explicitly permitted remediation changes.
#
# SECURITY BOUNDARIES
#   - Embedded source-code credentials are reported, not rewritten.
#   - Environment-file values are never included in findings or reports.
#   - .env.example and .env.template are treated as safe templates.
#   - Commit/push requires explicit opt-in and an initially clean working tree.
#   - No force-push, history rewrite, amend, or automatic merge is performed.
#   - Removing a file from the current Git index does not erase Git history.
#   - Revoke and rotate credentials that have been committed or exposed.
#
# REQUIREMENTS
#   - Python 3.10+
#   - Git
#
# EXIT CODES
#   0   Scan completed with no unresolved findings.
#   1   Findings or remediation errors.
#   2   Execution/configuration error.
#   3   Commit/push safely blocked or failed.
#   130 Interrupted.
# ============================================================================

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Sequence


# ============================================================================
# Configuration
# ============================================================================

VERSION = "3.2.0"

MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_TOTAL_BYTES = 100 * 1024 * 1024
COMMAND_TIMEOUT = 60

REPORT_DIR = Path(".github") / "security-reports"

SAFE_ENV_TEMPLATES = {
    ".env.example",
    ".env.template",
}

EXCLUDED_EXACT_NAMES = {
    ".env",
    ".env.local",
    ".env.development",
    ".env.production",
    ".env.test",
    ".env.staging",
    ".env.example.local",
    ".npmrc",
    ".pypirc",
    ".netrc",
    ".git-credentials",
    "credentials",
    "credentials.json",
    "secrets.json",
    "service-account.json",
    "service-account-key.json",
    "id_rsa",
    "id_dsa",
    "id_ecdsa",
    "id_ed25519",
}

EXCLUDED_NAME_PREFIXES = (
    ".env.",
)

EXCLUDED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "vendor",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".output",
    ".venv",
    "venv",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".idea",
    ".vscode",
    "security-backups",
}

EXCLUDED_SUFFIXES = {
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".jks",
    ".keystore",
    ".sqlite",
    ".db",
    ".dump",
    ".bak",
    ".zip",
    ".gz",
    ".7z",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".pdf",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".mp4",
    ".mov",
    ".mp3",
}

SCANNABLE_SUFFIXES = {
    ".py",
    ".pyi",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".ts",
    ".tsx",
    ".json",
    ".jsonc",
    ".yaml",
    ".yml",
    ".toml",
    ".ini",
    ".cfg",
    ".conf",
    ".xml",
    ".html",
    ".htm",
    ".css",
    ".scss",
    ".less",
    ".sh",
    ".bash",
    ".zsh",
    ".ps1",
    ".bat",
    ".cmd",
    ".go",
    ".java",
    ".kt",
    ".rs",
    ".php",
    ".rb",
    ".swift",
    ".c",
    ".h",
    ".cpp",
    ".hpp",
    ".cs",
    ".sql",
    ".md",
    ".mdx",
    ".txt",
    ".properties",
    ".gradle",
    ".tf",
    ".hcl",
}

SCANNABLE_NAMES = {
    "Dockerfile",
    "Makefile",
    "Jenkinsfile",
    "Procfile",
    ".gitignore",
    ".dockerignore",
    ".gitattributes",
    "package.json",
    "composer.json",
    "Gemfile",
    "Cargo.toml",
}

IGNORE_BLOCK_START = "# >>> check-secrets managed rules >>>"
IGNORE_BLOCK_END = "# <<< check-secrets managed rules <<<"

MANAGED_IGNORE_RULES = [
    ".env",
    ".env.*",
    "!.env.example",
    "!.env.template",
    "*.pem",
    "*.key",
    "*.p12",
    "*.pfx",
    ".npmrc",
    ".pypirc",
    ".netrc",
]


# ============================================================================
# Secret detection patterns
# ============================================================================
# Matched values are used internally for fingerprinting only.
# Secret values are never printed or written into reports.

PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "private-key",
        re.compile(
            r"-----BEGIN (?:RSA |DSA |EC |OPENSSH )?PRIVATE KEY-----"
        ),
    ),
    (
        "aws-access-key",
        re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    ),
    (
        "github-token",
        re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"),
    ),
    (
        "github-fine-grained-token",
        re.compile(r"\bgithub_pat_[A-Za-z0-9_]{30,}\b"),
    ),
    (
        "slack-token",
        re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"),
    ),
    (
        "google-api-key",
        re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b"),
    ),
    (
        "stripe-secret-key",
        re.compile(r"\bsk_(?:live|test)_[0-9A-Za-z]{16,}\b"),
    ),
    (
        "stripe-restricted-key",
        re.compile(r"\brk_(?:live|test)_[0-9A-Za-z]{16,}\b"),
    ),
    (
        "stripe-webhook-secret",
        re.compile(r"\bwhsec_[0-9A-Za-z]{16,}\b"),
    ),
    (
        "sendgrid-api-key",
        re.compile(
            r"\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b"
        ),
    ),
    (
        "twilio-api-key",
        re.compile(r"\bSK[0-9a-fA-F]{32}\b"),
    ),
    (
        "credential-assignment",
        re.compile(
            r"(?ix)"
            r"\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|"
            r"refresh[_-]?token|password|passwd|secret|auth[_-]?token|"
            r"webhook[_-]?secret)\b"
            r"\s*[:=]\s*"
            r"(?:"
            r"""["']([^"'\\\r\n]{8,})["']"""
            r"|"
            r"([A-Za-z0-9_./+=:@-]{12,})"
            r")"
        ),
    ),
    (
        "database-url",
        re.compile(
            r"(?i)\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://"
            r"[^/\s:@]+:[^@\s/]{6,}@"
        ),
    ),
    (
        "bearer-token",
        re.compile(
            r"(?i)\bBearer\s+[A-Za-z0-9._~+/=-]{20,}\b"
        ),
    ),
    (
        "jwt-like-token",
        re.compile(
            r"\beyJ[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{8,}\b"
        ),
    ),
]

PLACEHOLDER_VALUES = {
    "changeme",
    "change-me",
    "your-secret",
    "your_secret",
    "your-api-key",
    "your_api_key",
    "example",
    "placeholder",
    "replace-me",
    "replace_me",
    "dummy",
    "null",
    "none",
    "undefined",
    "redacted",
    "sample",
}

SAFE_REFERENCE = re.compile(
    r"^(?:"
    r"\$\{[^}]+\}"
    r"|\$[A-Za-z_][A-Za-z0-9_]*"
    r"|process\.env\.[A-Za-z_][A-Za-z0-9_]*"
    r"|os\.environ(?:\.get)?\s*\(.*\)"
    r"|getenv\s*\(.*\)"
    r"|<[^>]+>"
    r"|YOUR_[A-Z0-9_]+"
    r"|CHANGEME"
    r")$",
    re.IGNORECASE,
)


# ============================================================================
# Data models
# ============================================================================

@dataclass
class Finding:
    path: str
    line: int
    rule: str
    severity: str = "high"
    fingerprint: str = ""

    def public_dict(self) -> dict[str, Any]:
        return {
            "path": self.path,
            "line": self.line,
            "rule": self.rule,
            "severity": self.severity,
            "fingerprint": self.fingerprint,
        }


@dataclass
class ScanResult:
    root: str
    started_at: str

    finished_at: str = ""

    scanned_files: int = 0
    skipped_files: int = 0
    skipped_bytes: int = 0
    scanned_bytes: int = 0

    findings: list[Finding] = field(default_factory=list)
    excluded_tracked_env_files: list[str] = field(default_factory=list)
    remediated_files: list[str] = field(default_factory=list)

    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    report_json: str = ""
    report_markdown: str = ""

    @property
    def clean(self) -> bool:
        return not self.findings and not self.errors


# ============================================================================
# Secret scanner
# ============================================================================

class SecretScanner:
    def __init__(
        self,
        root: Path,
        args: argparse.Namespace,
    ) -> None:
        self.root = root.resolve()
        self.args = args

        self.result = ScanResult(
            root=str(self.root),
            started_at=dt.datetime.now(
                dt.timezone.utc
            ).isoformat(),
        )

        self.git = shutil.which("git")
        self.initial_status = ""

        self._seen_findings: set[
            tuple[str, int, str, str]
        ] = set()

        self._total_read = 0

    # ------------------------------------------------------------------------
    # Logging and command execution
    # ------------------------------------------------------------------------

    def log(self, message: str) -> None:
        print(
            f"[check-secrets] {message}",
            flush=True,
        )

    def run_command(
        self,
        command: Sequence[str],
        *,
        cwd: Path | None = None,
        timeout: int = COMMAND_TIMEOUT,
    ) -> subprocess.CompletedProcess[str]:
        try:
            return subprocess.run(
                list(command),
                cwd=str(cwd or self.root),
                text=True,
                encoding="utf-8",
                errors="replace",
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=timeout,
                check=False,
            )

        except subprocess.TimeoutExpired as exc:
            raise RuntimeError(
                f"Command timed out: {Path(command[0]).name}"
            ) from exc

        except OSError as exc:
            raise RuntimeError(
                f"Could not execute {Path(command[0]).name}: "
                f"{exc.__class__.__name__}"
            ) from exc

    # ------------------------------------------------------------------------
    # Git helpers
    # ------------------------------------------------------------------------

    def git_available(self) -> bool:
        return bool(
            self.git
            and (self.root / ".git").exists()
        )

    def git_paths(self, *args: str) -> list[str]:
        if not self.git_available():
            return []

        proc = self.run_command(
            [
                self.git or "git",
                "ls-files",
                "-z",
                *args,
            ]
        )

        if proc.returncode != 0:
            raise RuntimeError(
                f"git ls-files failed: {proc.stderr.strip()[:500]}"
            )

        return [
            item
            for item in proc.stdout.split("\0")
            if item
        ]

    def git_status(self) -> str:
        if not self.git_available():
            return ""

        proc = self.run_command(
            [
                self.git or "git",
                "status",
                "--porcelain=v1",
                "-z",
                "--untracked-files=all",
            ]
        )

        if proc.returncode != 0:
            raise RuntimeError(
                "Unable to read Git working-tree status."
            )

        return proc.stdout

    def staged_paths(self) -> list[str]:
        proc = self.run_command(
            [
                self.git or "git",
                "diff",
                "--cached",
                "--name-only",
                "-z",
            ]
        )

        if proc.returncode != 0:
            raise RuntimeError(
                "Unable to inspect staged Git paths."
            )

        return [
            path
            for path in proc.stdout.split("\0")
            if path
        ]

    # ------------------------------------------------------------------------
    # Path classification and safety
    # ------------------------------------------------------------------------

    @staticmethod
    def is_env_file(path: Path) -> bool:
        name = path.name.lower()

        if name in SAFE_ENV_TEMPLATES:
            return False

        return (
            name in EXCLUDED_EXACT_NAMES
            or name.startswith(EXCLUDED_NAME_PREFIXES)
        )

    @staticmethod
    def is_excluded_path(relative: Path) -> bool:
        if any(
            part in EXCLUDED_DIRS
            for part in relative.parts
        ):
            return True

        report_parts = REPORT_DIR.parts

        if relative.parts[:len(report_parts)] == report_parts:
            return True

        if SecretScanner.is_env_file(relative):
            return True

        if relative.suffix.lower() in EXCLUDED_SUFFIXES:
            return True

        return False

    @staticmethod
    def is_scannable(path: Path) -> bool:
        return (
            path.name in SCANNABLE_NAMES
            or path.suffix.lower() in SCANNABLE_SUFFIXES
        )

    def safe_repo_path(
        self,
        relative: str,
    ) -> Path | None:
        candidate = self.root / relative

        try:
            parent = candidate.parent.resolve(strict=True)
            parent.relative_to(self.root)

            if candidate.is_symlink():
                return None

            if not candidate.is_file():
                return None

            resolved = parent / candidate.name
            resolved.relative_to(self.root)

            return resolved

        except (OSError, ValueError):
            return None

    # ------------------------------------------------------------------------
    # Repository discovery
    # ------------------------------------------------------------------------

    def discover(self) -> tuple[list[str], list[str]]:
        if not self.git_available():
            self.result.warnings.append(
                "Git metadata was not found. A Git working tree is required."
            )

            raise RuntimeError(
                "A Git repository is required."
            )

        tracked = self.git_paths("--cached")

        untracked_proc = self.run_command(
            [
                self.git or "git",
                "ls-files",
                "--others",
                "--exclude-standard",
                "-z",
            ]
        )

        if untracked_proc.returncode != 0:
            raise RuntimeError(
                "Unable to discover untracked repository files."
            )

        untracked = [
            item
            for item in untracked_proc.stdout.split("\0")
            if item
        ]

        tracked_env = sorted(
            {
                item
                for item in tracked
                if self.is_env_file(Path(item))
            }
        )

        self.result.excluded_tracked_env_files = tracked_env

        candidates = sorted(
            set(tracked + untracked)
        )

        scan_paths: list[str] = []

        for item in candidates:
            relative = Path(item)

            if self.is_excluded_path(relative):
                self.result.skipped_files += 1
                continue

            if not self.is_scannable(relative):
                self.result.skipped_files += 1
                continue

            if self.safe_repo_path(item) is None:
                self.result.skipped_files += 1

                self.result.warnings.append(
                    f"Skipped unsafe, missing, or symlinked path: {item}"
                )
                continue

            scan_paths.append(item)

        return scan_paths, tracked_env

    # ------------------------------------------------------------------------
    # Detection helpers
    # ------------------------------------------------------------------------

    @staticmethod
    def looks_binary(data: bytes) -> bool:
        return b"\0" in data[:8192]

    @staticmethod
    def is_placeholder(value: str) -> bool:
        normalized = value.strip().strip("\"'`;," ).lower()

        if not normalized:
            return True

        if normalized in PLACEHOLDER_VALUES:
            return True

        if SAFE_REFERENCE.fullmatch(normalized):
            return True

        if re.fullmatch(
            r"[0-9a-f]{7,40}",
            normalized,
            re.IGNORECASE,
        ):
            return True

        if re.fullmatch(
            r"[0-9]{1,6}",
            normalized,
        ):
            return True

        return False

    @staticmethod
    def fingerprint(
        rule: str,
        value: str,
    ) -> str:
        digest = hashlib.sha256(
            (rule + "\0" + value).encode("utf-8")
        ).hexdigest()

        return digest[:16]

    def add_finding(
        self,
        relative: str,
        line_number: int,
        rule: str,
        matched_value: str,
    ) -> None:
        if self.is_placeholder(matched_value):
            return

        fingerprint = self.fingerprint(
            rule,
            matched_value,
        )

        identity = (
            relative,
            line_number,
            rule,
            fingerprint,
        )

        if identity in self._seen_findings:
            return

        self._seen_findings.add(identity)

        self.result.findings.append(
            Finding(
                path=relative,
                line=line_number,
                rule=rule,
                fingerprint=fingerprint,
            )
        )

    # ------------------------------------------------------------------------
    # File scanning
    # ------------------------------------------------------------------------

    def scan_file(self, relative: str) -> None:
        path = self.safe_repo_path(relative)

        if path is None:
            self.result.skipped_files += 1
            return

        try:
            stat = path.stat()

            if stat.st_size > MAX_FILE_BYTES:
                self.result.skipped_files += 1
                self.result.skipped_bytes += stat.st_size

                self.result.warnings.append(
                    f"Skipped oversized file: {relative}"
                )
                return

            if self._total_read + stat.st_size > MAX_TOTAL_BYTES:
                self.result.skipped_files += 1
                self.result.skipped_bytes += stat.st_size

                self.result.warnings.append(
                    "Repository scan byte limit reached."
                )
                return

            flags = os.O_RDONLY

            if hasattr(os, "O_NOFOLLOW"):
                flags |= os.O_NOFOLLOW

            descriptor = os.open(path, flags)

            with os.fdopen(descriptor, "rb") as handle:
                data = handle.read(MAX_FILE_BYTES + 1)

        except OSError as exc:
            self.result.skipped_files += 1

            self.result.warnings.append(
                f"Could not read {relative}: "
                f"{exc.__class__.__name__}"
            )
            return

        if len(data) > MAX_FILE_BYTES:
            self.result.skipped_files += 1
            self.result.skipped_bytes += len(data)
            return

        if self.looks_binary(data):
            self.result.skipped_files += 1
            return

        self._total_read += len(data)
        self.result.scanned_bytes += len(data)
        self.result.scanned_files += 1

        source = data.decode(
            "utf-8",
            errors="replace",
        )

        for line_number, line in enumerate(
            source.splitlines(),
            start=1,
        ):
            for rule, pattern in PATTERNS:
                for match in pattern.finditer(line):
                    if match.lastindex:
                        matched_value = next(
                            (
                                group
                                for group in match.groups()
                                if group is not None
                            ),
                            match.group(0),
                        )
                    else:
                        matched_value = match.group(0)

                    self.add_finding(
                        relative,
                        line_number,
                        rule,
                        matched_value,
                    )

    # ------------------------------------------------------------------------
    # Atomic file writing
    # ------------------------------------------------------------------------

    def atomic_write(
        self,
        path: Path,
        data: bytes,
    ) -> None:
        path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{path.name}.",
            suffix=".tmp",
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        try:
            with os.fdopen(descriptor, "wb") as handle:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())

            os.replace(
                temporary_path,
                path,
            )

        finally:
            temporary_path.unlink(missing_ok=True)

    # ------------------------------------------------------------------------
    # Managed .gitignore remediation
    # ------------------------------------------------------------------------

    def ensure_managed_gitignore(self) -> bool:
        gitignore = self.root / ".gitignore"

        if gitignore.is_symlink():
            self.result.errors.append(
                "Refusing to edit symlinked .gitignore."
            )
            return False

        try:
            existing = (
                gitignore.read_text(encoding="utf-8")
                if gitignore.exists()
                else ""
            )

        except (OSError, UnicodeError):
            self.result.errors.append(
                "Unable to read .gitignore."
            )
            return False

        if IGNORE_BLOCK_START in existing:
            if IGNORE_BLOCK_END not in existing:
                self.result.errors.append(
                    "Managed .gitignore block is incomplete; "
                    "manual repair required."
                )
                return False

            before, remainder = existing.split(
                IGNORE_BLOCK_START,
                1,
            )

            _, after = remainder.split(
                IGNORE_BLOCK_END,
                1,
            )

            updated = before.rstrip() + "\n\n"
            updated += IGNORE_BLOCK_START + "\n"
            updated += "\n".join(MANAGED_IGNORE_RULES)
            updated += "\n" + IGNORE_BLOCK_END + after

        else:
            updated = existing

            if updated and not updated.endswith("\n"):
                updated += "\n"

            if updated and not updated.endswith("\n\n"):
                updated += "\n"

            updated += IGNORE_BLOCK_START + "\n"
            updated += "\n".join(MANAGED_IGNORE_RULES)
            updated += "\n" + IGNORE_BLOCK_END + "\n"

        if updated == existing:
            return False

        self.atomic_write(
            gitignore,
            updated.encode("utf-8"),
        )

        self.result.remediated_files.append(".gitignore")

        self.log(
            "Updated .gitignore with managed secret-file exclusions."
        )

        return True

    # ------------------------------------------------------------------------
    # Environment variable name extraction
    # ------------------------------------------------------------------------

    def parse_env_keys_without_values(
        self,
        relative: str,
    ) -> list[str]:
        # Extract assignment names only.
        # Values are not stored, logged, returned, or reported.

        path = self.root / relative
        keys: list[str] = []

        try:
            if (
                path.is_symlink()
                or not path.is_file()
                or path.stat().st_size > MAX_FILE_BYTES
            ):
                return keys

            with path.open(
                "r",
                encoding="utf-8",
                errors="replace",
            ) as handle:
                for line in handle:
                    match = re.match(
                        r"^\s*(?:export\s+)?"
                        r"([A-Za-z_][A-Za-z0-9_]*)\s*=",
                        line,
                    )

                    if match:
                        key = match.group(1)

                        if key not in keys:
                            keys.append(key)

        except OSError:
            self.result.warnings.append(
                f"Could not extract variable names from {relative}."
            )

        return keys

    # ------------------------------------------------------------------------
    # Safe .env.example generation
    # ------------------------------------------------------------------------

    def create_env_example(
        self,
        env_paths: list[str],
    ) -> None:
        keys: set[str] = set()

        for relative in env_paths:
            keys.update(
                self.parse_env_keys_without_values(relative)
            )

        target = self.root / ".env.example"

        if target.is_symlink():
            self.result.errors.append(
                "Refusing to overwrite symlinked .env.example."
            )
            return

        if target.exists():
            try:
                existing = target.read_text(
                    encoding="utf-8"
                )

            except (OSError, UnicodeError):
                self.result.warnings.append(
                    "Existing .env.example could not be read; "
                    "it was not overwritten."
                )
                return

            existing_keys = {
                match.group(1)
                for match in re.finditer(
                    r"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=",
                    existing,
                    re.MULTILINE,
                )
            }

            keys.update(existing_keys)

        if not keys:
            self.result.warnings.append(
                "No environment variable names were recoverable; "
                ".env.example was not generated."
            )
            return

        lines = [
            "# Safe template generated by check-secrets.py.",
            "# Add values locally; never commit real credentials.",
            "",
        ]

        lines.extend(
            f"{key}="
            for key in sorted(keys)
        )

        self.atomic_write(
            target,
            ("\n".join(lines) + "\n").encode("utf-8"),
        )

        self.result.remediated_files.append(".env.example")

        self.log(
            "Generated a value-free .env.example from variable names only."
        )

    # ------------------------------------------------------------------------
    # Git index remediation
    # ------------------------------------------------------------------------

    def remove_env_files_from_index(
        self,
        env_paths: list[str],
    ) -> None:
        if not env_paths or self.args.no_remediate:
            return

        for relative in env_paths:
            proc = self.run_command(
                [
                    self.git or "git",
                    "rm",
                    "--cached",
                    "--ignore-unmatch",
                    "--",
                    relative,
                ]
            )

            if proc.returncode != 0:
                self.result.errors.append(
                    "Could not remove tracked environment file "
                    f"from index: {relative}"
                )
                continue

            self.result.remediated_files.append(
                f"{relative} "
                "(removed from Git index; local copy preserved)"
            )

            self.log(
                "Removed tracked environment file from Git index; "
                f"local copy preserved: {relative}"
            )

    def remediate_excluded_env_files(
        self,
        env_paths: list[str],
    ) -> None:
        if not env_paths or self.args.no_remediate:
            return

        self.log(
            f"Found {len(env_paths)} tracked environment file(s). "
            "Their contents will not be pattern-scanned."
        )

        self.ensure_managed_gitignore()
        self.create_env_example(env_paths)
        self.remove_env_files_from_index(env_paths)

    # ------------------------------------------------------------------------
    # JSON and Markdown reporting
    # ------------------------------------------------------------------------

    def write_reports(self) -> None:
        self.result.finished_at = dt.datetime.now(
            dt.timezone.utc
        ).isoformat()

        report_directory = self.root / REPORT_DIR

        report_directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        json_path = report_directory / "check-secrets.json"
        markdown_path = report_directory / "check-secrets.md"

        payload = {
            "version": VERSION,
            "status": (
                "clean"
                if self.result.clean
                else "findings"
            ),
            "generated_at": self.result.finished_at,
            "root": str(self.root),
            "summary": {
                "scanned_files": self.result.scanned_files,
                "skipped_files": self.result.skipped_files,
                "scanned_bytes": self.result.scanned_bytes,
                "skipped_bytes": self.result.skipped_bytes,
                "findings": len(self.result.findings),
                "tracked_env_files_excluded": len(
                    self.result.excluded_tracked_env_files
                ),
                "remediated_items": len(
                    self.result.remediated_files
                ),
            },
            "findings": [
                finding.public_dict()
                for finding in self.result.findings
            ],
            "excluded_tracked_env_files": (
                self.result.excluded_tracked_env_files
            ),
            "remediated_files": self.result.remediated_files,
            "warnings": self.result.warnings,
            "errors": self.result.errors,
            "security_note": (
                "Secret values are never included. Revoke and rotate "
                "credentials that were committed or exposed. Removing "
                "a file from the current Git index does not erase it "
                "from Git history."
            ),
        }

        self.atomic_write(
            json_path,
            (
                json.dumps(payload, indent=2) + "\n"
            ).encode("utf-8"),
        )

        lines = [
            "# Repository Secret Scan",
            "",
            (
                f"- **Status:** "
                f"{'CLEAN' if self.result.clean else 'FINDINGS / ACTION REQUIRED'}"
            ),
            f"- **Generated:** {self.result.finished_at}",
            f"- **Files scanned:** {self.result.scanned_files}",
            f"- **Files skipped:** {self.result.skipped_files}",
            f"- **Findings:** {len(self.result.findings)}",
            (
                "- **Tracked environment files excluded from "
                "content scanning:** "
                f"{len(self.result.excluded_tracked_env_files)}"
            ),
            "",
            "## Findings",
            "",
        ]

        if self.result.findings:
            lines.extend(
                [
                    "| File | Line | Rule | Severity |",
                    "|---|---:|---|---|",
                ]
            )

            for finding in self.result.findings:
                safe_path = finding.path.replace("|", "\\|")

                lines.append(
                    f"| `{safe_path}` | {finding.line} | "
                    f"`{finding.rule}` | {finding.severity} |"
                )

        else:
            lines.append(
                "No secret patterns were detected in scanned files."
            )

        lines.extend(
            [
                "",
                "## Excluded tracked environment files",
                "",
            ]
        )

        lines.extend(
            [
                f"- `{path}` (not pattern-scanned)"
                for path in self.result.excluded_tracked_env_files
            ]
            or ["None."]
        )

        lines.extend(
            [
                "",
                "## Remediation actions",
                "",
            ]
        )

        lines.extend(
            [
                f"- {path}"
                for path in self.result.remediated_files
            ]
            or ["None."]
        )

        lines.extend(
            [
                "",
                "## Warnings",
                "",
            ]
        )

        lines.extend(
            [
                f"- {warning}"
                for warning in self.result.warnings
            ]
            or ["None."]
        )

        lines.extend(
            [
                "",
                "## Errors",
                "",
            ]
        )

        lines.extend(
            [
                f"- {error}"
                for error in self.result.errors
            ]
            or ["None."]
        )

        lines.extend(
            [
                "",
                "> **Important:** This scanner does not print secret "
                "values or rewrite embedded credentials. Rotate any "
                "credential that was committed or exposed. Index "
                "removal does not purge Git history.",
                "",
            ]
        )

        self.atomic_write(
            markdown_path,
            "\n".join(lines).encode("utf-8"),
        )

        self.result.report_json = str(
            json_path.relative_to(self.root)
        )

        self.result.report_markdown = str(
            markdown_path.relative_to(self.root)
        )

        self.log(
            f"JSON report: {self.result.report_json}"
        )

        self.log(
            f"Markdown report: {self.result.report_markdown}"
        )

    # ------------------------------------------------------------------------
    # Commit and push safeguards
    # ------------------------------------------------------------------------

    def commit_and_push(self) -> int:
        if not self.args.commit:
            return 0

        if not self.git_available():
            self.result.errors.append(
                "Commit requested but this is not a Git repository."
            )
            return 3

        if self.result.findings:
            self.result.errors.append(
                "Commit blocked: unresolved secret findings remain. "
                "Rotate credentials and remediate source files first."
            )
            return 3

        if self.result.errors:
            self.result.errors.append(
                "Commit blocked because remediation errors remain."
            )
            return 3

        branch_proc = self.run_command(
            [
                self.git or "git",
                "branch",
                "--show-current",
            ]
        )

        if branch_proc.returncode != 0:
            self.result.errors.append(
                "Unable to determine the current Git branch."
            )
            return 3

        branch = branch_proc.stdout.strip()

        if branch != "main":
            self.result.errors.append(
                "Commit blocked: current branch is not main."
            )
            return 3

        if self.initial_status:
            self.result.errors.append(
                "Commit blocked: the working tree was not clean "
                "before this script ran. Review and commit existing "
                "changes separately."
            )
            return 3

        # Only explicitly permitted remediation files are staged.
        safe_stage = [
            relative
            for relative in (".gitignore", ".env.example")
            if (self.root / relative).is_file()
            and not (self.root / relative).is_symlink()
        ]

        if safe_stage:
            add = self.run_command(
                [
                    self.git or "git",
                    "add",
                    "--",
                    *safe_stage,
                ]
            )

            if add.returncode != 0:
                self.result.errors.append(
                    "Git staging failed for generated remediation files."
                )
                return 3

        staged_paths = self.staged_paths()

        allowed_paths = {
            ".gitignore",
            ".env.example",
            *self.result.excluded_tracked_env_files,
        }

        unexpected = sorted(
            set(staged_paths) - allowed_paths
        )

        if unexpected:
            self.result.errors.append(
                "Commit blocked: unexpected staged paths exist: "
                + ", ".join(unexpected[:20])
            )
            return 3

        diff_check = self.run_command(
            [
                self.git or "git",
                "diff",
                "--cached",
                "--check",
            ]
        )

        if diff_check.returncode != 0:
            self.result.errors.append(
                "Staged Git whitespace check failed."
            )
            return 3

        # Verify that the generated template contains no non-empty
        # environment-variable assignments.
        diff = self.run_command(
            [
                self.git or "git",
                "diff",
                "--cached",
                "--",
                ".env.example",
            ]
        )

        if diff.returncode != 0:
            self.result.errors.append(
                "Unable to inspect staged environment template."
            )
            return 3

        for line in diff.stdout.splitlines():
            if line.startswith("+") and not line.startswith("+++"):
                added = line[1:].strip()

                if re.match(
                    r"^[A-Za-z_][A-Za-z0-9_]*\s*=\s*.+$",
                    added,
                ):
                    self.result.errors.append(
                        "Commit blocked: .env.example contains "
                        "a non-empty assignment."
                    )
                    return 3

        if not staged_paths:
            self.log(
                "No remediation changes need committing."
            )
            return 0

        commit_message = (
            self.args.commit_message.strip()
            or "chore(security): protect repository secrets"
        )

        commit = self.run_command(
            [
                self.git or "git",
                "commit",
                "-m",
                commit_message,
            ]
        )

        if commit.returncode != 0:
            self.result.errors.append(
                f"Git commit failed: {commit.stderr.strip()[:500]}"
            )
            return 3

        self.log(
            "Safe secret-protection remediation committed."
        )

        if self.args.push:
            push = self.run_command(
                [
                    self.git or "git",
                    "push",
                    "origin",
                    "main",
                ],
                timeout=120,
            )

            if push.returncode != 0:
                self.result.errors.append(
                    f"Git push failed: {push.stderr.strip()[:500]}"
                )
                return 3

            self.log(
                "Remediation commit pushed to origin/main."
            )

        return 0

    # ------------------------------------------------------------------------
    # Main scanner execution
    # ------------------------------------------------------------------------

    def run(self) -> int:
        self.log(
            f"Starting repository secret scan v{VERSION}"
        )

        try:
            if not self.git_available():
                raise RuntimeError(
                    "Run this script from inside a Git working tree."
                )

            # Capture original Git state before remediation.
            self.initial_status = self.git_status()

            scan_paths, tracked_env = self.discover()

            self.remediate_excluded_env_files(tracked_env)

            for relative in scan_paths:
                self.scan_file(relative)

            if self.result.findings:
                self.log(
                    f"Detected {len(self.result.findings)} "
                    "potential secret finding(s)."
                )

                for finding in self.result.findings:
                    self.log(
                        f"FINDING {finding.severity.upper()}: "
                        f"{finding.path}:{finding.line} "
                        f"[{finding.rule}] "
                        f"fingerprint={finding.fingerprint}"
                    )

            else:
                self.log(
                    "No secret patterns detected in scanned files."
                )

            if tracked_env:
                self.log(
                    "Tracked environment files were excluded from "
                    "pattern scanning. Their local copies were preserved."
                )

            self.write_reports()

            action_status = self.commit_and_push()

            if action_status:
                self.write_reports()
                return action_status

            if self.result.findings or self.result.errors:
                return 1

            return 0

        except KeyboardInterrupt:
            self.result.errors.append(
                "Interrupted by user."
            )

            try:
                self.write_reports()
            except Exception:
                pass

            return 130

        except Exception as exc:
            self.result.errors.append(
                f"{exc.__class__.__name__}: {exc}"
            )

            self.log(
                f"ERROR: {exc.__class__.__name__}: {exc}"
            )

            try:
                self.write_reports()
            except Exception:
                pass

            return 2


# ============================================================================
# Command-line interface
# ============================================================================

def parse_args(
    argv: Sequence[str] | None = None,
) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Scan repository files for likely secrets, protect tracked "
            "environment files, and optionally commit/push safe remediation."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=None,
        help=(
            "Repository root "
            "(default: inferred from this script or current directory)."
        ),
    )

    parser.add_argument(
        "--no-remediate",
        action="store_true",
        help=(
            "Report tracked environment files but do not change "
            ".gitignore, generate .env.example, or modify the Git index."
        ),
    )

    parser.add_argument(
        "--commit",
        action="store_true",
        help=(
            "Commit only generated .gitignore/.env.example changes "
            "and tracked environment-file index removals."
        ),
    )

    parser.add_argument(
        "--push",
        action="store_true",
        help=(
            "Push the remediation commit to origin/main; "
            "requires --commit."
        ),
    )

    parser.add_argument(
        "--commit-message",
        default="chore(security): protect repository secrets",
        help="Commit message for safe remediation.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"check-secrets.py {VERSION}",
    )

    args = parser.parse_args(argv)

    if args.push and not args.commit:
        parser.error("--push requires --commit.")

    return args


# ============================================================================
# Repository root discovery
# ============================================================================

def discover_root(
    explicit_root: Path | None,
) -> Path:
    if explicit_root is not None:
        return explicit_root.resolve()

    script_path = Path(__file__).resolve()

    # .github/scripts/check-secrets.py -> repository root
    if len(script_path.parents) >= 3:
        inferred_root = script_path.parents[2]

        if (inferred_root / ".git").exists():
            return inferred_root

    current = Path.cwd().resolve()

    for candidate in (current, *current.parents):
        if (candidate / ".git").exists():
            return candidate

    return current


# ============================================================================
# Application entry point
# ============================================================================

def main(
    argv: Sequence[str] | None = None,
) -> int:
    args = parse_args(argv)
    root = discover_root(args.root)

    if not root.exists() or not root.is_dir():
        print(
            "[check-secrets] ERROR: repository root does not exist.",
            file=sys.stderr,
        )
        return 2

    scanner = SecretScanner(
        root,
        args,
    )

    return scanner.run()


if __name__ == "__main__":
    raise SystemExit(main())
