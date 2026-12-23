#!/usr/bin/env python3
# =============================================================================
# MEDORBITS GLOBAL
# REPOSITORY SECRET SCANNER AND SAFE REMEDIATION ENGINE
# =============================================================================
# File        : .github/scripts/check-secrets.py
# Version     : 4.0.0
# Policy      : MO-SECURITY-SECRET-SCAN-004
# Project     : MedOrbits Global
# Runtime     : Python 3.10+
# Dependency  : Python standard library and Git
#
# PURPOSE
#   - Scan eligible tracked and untracked repository files for likely secrets.
#   - Never pattern-scan environment files or designated secret-store files.
#   - Detect tracked environment files through Git index paths.
#   - Optionally remove tracked environment files from the Git index.
#   - Preserve local environment-file copies.
#   - Update .gitignore using a managed exclusion block.
#   - Generate a value-free .env.example template.
#   - Detect provider-specific tokens, private keys, credential assignments,
#     database connection strings, bearer tokens and JWT-like values.
#   - Apply conservative high-entropy credential detection.
#   - Generate JSON, Markdown and SARIF reports without secret values.
#   - Optionally commit and push explicitly permitted remediation changes.
#
# SECURITY BOUNDARIES
#   - Embedded source-code credentials are reported, never rewritten.
#   - Environment-file contents are never pattern-scanned.
#   - Environment-file values are never included in findings or reports.
#   - .env.example and .env.template are treated as safe templates.
#   - Existing .env.example content is preserved only as variable names.
#   - Commit/push requires explicit opt-in and an initially clean working tree.
#   - Only explicitly permitted remediation paths may be staged.
#   - No force-push, history rewrite, amend or automatic merge is performed.
#   - Removing a file from the current Git index does not erase Git history.
#   - Git history scanning is outside this script's scope.
#   - Revoke and rotate credentials that have been committed or exposed.
#
# SCAN LIMITATIONS
#   - Pattern matching cannot guarantee detection of every secret.
#   - High-entropy detection is heuristic and may produce false positives.
#   - Binary, oversized, excluded and unreadable files are not fully scanned.
#   - Only eligible working-tree file contents are scanned.
#   - Git submodules and external repositories are not recursively scanned.
#   - Provider-specific detection does not verify whether a credential is live.
#
# REQUIREMENTS
#   - Python 3.10+
#   - Git
#
# REPORTS
#   - .github/security-reports/check-secrets.json
#   - .github/security-reports/check-secrets.md
#   - .github/security-reports/check-secrets.sarif
#
# EXIT CODES
#   0   Scan completed with no unresolved findings or errors.
#   1   Findings or remediation errors.
#   2   Execution/configuration error.
#   3   Commit/push safely blocked or failed.
#   130 Interrupted.
# =============================================================================

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import math
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Sequence


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = "4.0.0"
POLICY_ID = "MO-SECURITY-SECRET-SCAN-004"

MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_TOTAL_BYTES = 100 * 1024 * 1024
MAX_REPORT_BYTES = 10 * 1024 * 1024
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
    "test",
    "testing",
    "secret",
    "password",
    "your-token",
    "your_token",
    "your-password",
    "your_password",
    "insert-secret-here",
    "insert_api_key_here",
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
    r"|REDACTED"
    r")$",
    re.IGNORECASE,
)

# =============================================================================
# SECRET DETECTION RULES
# =============================================================================
#
# Matched values are used internally for fingerprinting only.
# Raw values are never written into findings or reports.
#
# These expressions are heuristic indicators, not proof that a credential
# is valid, active or exploitable.
# =============================================================================

PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "private-key",
        re.compile(
            r"-----BEGIN (?:RSA |DSA |EC |OPENSSH )?PRIVATE KEY-----"
        ),
    ),
    (
        "aws-access-key",
        re.compile(
            r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"
        ),
    ),
    (
        "github-token",
        re.compile(
            r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"
        ),
    ),
    (
        "github-fine-grained-token",
        re.compile(
            r"\bgithub_pat_[A-Za-z0-9_]{30,}\b"
        ),
    ),
    (
        "slack-token",
        re.compile(
            r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"
        ),
    ),
    (
        "google-api-key",
        re.compile(
            r"\bAIza[0-9A-Za-z_-]{30,}\b"
        ),
    ),
    (
        "stripe-secret-key",
        re.compile(
            r"\bsk_(?:live|test)_[0-9A-Za-z]{16,}\b"
        ),
    ),
    (
        "stripe-restricted-key",
        re.compile(
            r"\brk_(?:live|test)_[0-9A-Za-z]{16,}\b"
        ),
    ),
    (
        "stripe-webhook-secret",
        re.compile(
            r"\bwhsec_[0-9A-Za-z]{16,}\b"
        ),
    ),
    (
        "sendgrid-api-key",
        re.compile(
            r"\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b"
        ),
    ),
    (
        "twilio-api-key",
        re.compile(
            r"\bSK[0-9a-fA-F]{32}\b"
        ),
    ),
    (
        "npm-access-token",
        re.compile(
            r"\bnpm_[A-Za-z0-9]{30,}\b"
        ),
    ),
    (
        "pypi-api-token",
        re.compile(
            r"\bpypi-[A-Za-z0-9_-]{50,}\b"
        ),
    ),
    (
        "private-key-material",
        re.compile(
            r"-----BEGIN (?:ENCRYPTED |OPENSSH )?PRIVATE KEY-----"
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
    (
        "credential-assignment",
        re.compile(
            r"(?ix)"
            r"\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|"
            r"refresh[_-]?token|password|passwd|secret|auth[_-]?token|"
            r"webhook[_-]?secret|private[_-]?key)\b"
            r"\s*[:=]\s*"
            r"(?:"
            r"""["']([^"'\\\r\n]{8,})["']"""
            r"|"
            r"([A-Za-z0-9_./+=:@-]{12,})"
            r")"
        ),
    ),
]

# Generic assignments are evaluated separately for conservative entropy
# detection. They do not cause every long configuration value to be reported.

GENERIC_ASSIGNMENT = re.compile(
    r"""(?ix)
    \b([A-Za-z_][A-Za-z0-9_.-]{1,80})
    \s*[:=]\s*
    (?:
        "([^"\\\r\n]{16,})"
        |
        '([^'\\\r\n]{16,})'
        |
        ([A-Za-z0-9_./+=:@-]{20,})
    )
    """
)

SECRET_NAME_HINT = re.compile(
    r"(?i)(?:"
    r"secret|password|passwd|token|api[_-]?key|"
    r"private[_-]?key|credential|auth|webhook"
    r")"
)

# =============================================================================
# DATA MODELS
# =============================================================================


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

    excluded_tracked_env_files: list[str] = field(
        default_factory=list
    )

    remediated_files: list[str] = field(
        default_factory=list
    )

    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    report_json: str = ""
    report_markdown: str = ""
    report_sarif: str = ""

    @property
    def clean(self) -> bool:
        return not self.findings and not self.errors

    @property
    def incomplete(self) -> bool:
        return self.skipped_files > 0 or bool(self.warnings)


# =============================================================================
# SECRET SCANNER
# =============================================================================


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

    # -------------------------------------------------------------------------
    # Logging and command execution
    # -------------------------------------------------------------------------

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

    # -------------------------------------------------------------------------
    # Git helpers
    # -------------------------------------------------------------------------

    def git_available(self) -> bool:
        if not self.git:
            return False

        git_metadata = self.root / ".git"

        return git_metadata.exists()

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
                "git ls-files failed."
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

    # -------------------------------------------------------------------------
    # Path classification and safety
    # -------------------------------------------------------------------------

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
        """
        Resolve a repository-relative path without accepting symlinks.

        This is a best-effort filesystem safety check. The scanner also
        uses O_NOFOLLOW where supported to reduce symlink race exposure.
        """
        relative_path = Path(relative)

        if relative_path.is_absolute():
            return None

        if ".." in relative_path.parts:
            return None

        candidate = self.root / relative_path

        try:
            current = self.root

            for part in relative_path.parts:
                current = current / part

                if current.is_symlink():
                    return None

            resolved = candidate.resolve(strict=True)
            resolved.relative_to(self.root)

            if not resolved.is_file():
                return None

            return resolved

        except (OSError, ValueError):
            return None

    # -------------------------------------------------------------------------
    # Repository discovery
    # -------------------------------------------------------------------------

    def discover(self) -> tuple[list[str], list[str]]:
        if not self.git_available():
            self.result.warnings.append(
                "Git metadata was not found."
            )

            raise RuntimeError(
                "A Git working tree is required."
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
                    f"Skipped unsafe, missing or symlinked path: {item}"
                )
                continue

            scan_paths.append(item)

        return scan_paths, tracked_env

    # -------------------------------------------------------------------------
    # Detection helpers
    # -------------------------------------------------------------------------

    @staticmethod
    def normalize_candidate(value: str) -> str:
        return value.strip().strip("\"'`;,")

    @classmethod
    def is_placeholder(cls, value: str) -> bool:
        normalized = cls.normalize_candidate(value).lower()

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

    @staticmethod
    def shannon_entropy(value: str) -> float:
        if not value:
            return 0.0

        length = len(value)
        frequencies: dict[str, int] = {}

        for character in value:
            frequencies[character] = (
                frequencies.get(character, 0) + 1
            )

        entropy = 0.0

        for count in frequencies.values():
            probability = count / length
            entropy -= probability * math.log2(probability)

        return entropy

    def add_finding(
        self,
        relative: str,
        line_number: int,
        rule: str,
        matched_value: str,
        severity: str = "high",
    ) -> None:
        candidate = self.normalize_candidate(matched_value)

        if self.is_placeholder(candidate):
            return

        fingerprint = self.fingerprint(
            rule,
            candidate,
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
                severity=severity,
                fingerprint=fingerprint,
            )
        )

    # -------------------------------------------------------------------------
    # High-entropy assignment detection
    # -------------------------------------------------------------------------

    def inspect_entropy(
        self,
        relative: str,
        line_number: int,
        line: str,
    ) -> None:
        for match in GENERIC_ASSIGNMENT.finditer(line):
            variable_name = match.group(1)

            value = next(
                (
                    item
                    for item in match.groups()[1:]
                    if item is not None
                ),
                "",
            )

            if not value or self.is_placeholder(value):
                continue

            if not SECRET_NAME_HINT.search(variable_name):
                continue

            if len(value) < 20:
                continue

            entropy = self.shannon_entropy(value)

            if entropy >= 3.5:
                self.add_finding(
                    relative,
                    line_number,
                    "high-entropy-credential-assignment",
                    value,
                    severity="medium",
                )

    # -------------------------------------------------------------------------
    # File scanning
    # -------------------------------------------------------------------------

    def scan_file(self, relative: str) -> None:
        path = self.safe_repo_path(relative)

        if path is None:
            self.result.skipped_files += 1
            return

        try:
            file_stat = path.lstat()

            if not stat.S_ISREG(file_stat.st_mode):
                self.result.skipped_files += 1
                return

            if file_stat.st_size > MAX_FILE_BYTES:
                self.result.skipped_files += 1
                self.result.skipped_bytes += file_stat.st_size

                self.result.warnings.append(
                    f"Skipped oversized file: {relative}"
                )
                return

            if self._total_read + file_stat.st_size > MAX_TOTAL_BYTES:
                self.result.skipped_files += 1
                self.result.skipped_bytes += file_stat.st_size

                self.result.warnings.append(
                    "Repository scan byte limit reached."
                )
                return

            flags = os.O_RDONLY

            if hasattr(os, "O_NOFOLLOW"):
                flags |= os.O_NOFOLLOW

            if hasattr(os, "O_BINARY"):
                flags |= os.O_BINARY

            descriptor = os.open(path, flags)

            with os.fdopen(descriptor, "rb") as handle:
                opened_stat = os.fstat(handle.fileno())

                if not stat.S_ISREG(opened_stat.st_mode):
                    self.result.skipped_files += 1
                    return

                if opened_stat.st_size > MAX_FILE_BYTES:
                    self.result.skipped_files += 1
                    self.result.skipped_bytes += opened_stat.st_size
                    return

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

        if b"\0" in data[:8192]:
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

            self.inspect_entropy(
                relative,
                line_number,
                line,
            )

    # -------------------------------------------------------------------------
    # Atomic file writing
    # -------------------------------------------------------------------------

    def atomic_write(
        self,
        path: Path,
        data: bytes,
        *,
        mode: int = 0o600,
        max_bytes: int = MAX_REPORT_BYTES,
    ) -> None:
        if len(data) > max_bytes:
            raise RuntimeError(
                f"Generated output exceeds permitted size: {path.name}"
            )

        if path.is_symlink():
            raise RuntimeError(
                f"Refusing to write through symlink: {path.name}"
            )

        path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        if path.parent.is_symlink():
            raise RuntimeError(
                f"Refusing to write through symlinked directory: "
                f"{path.parent.name}"
            )

        descriptor, temporary_name = tempfile.mkstemp(
            prefix=f".{path.name}.",
            suffix=".tmp",
            dir=path.parent,
        )

        temporary_path = Path(temporary_name)

        try:
            if hasattr(os, "fchmod"):
                os.fchmod(descriptor, mode)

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

    # -------------------------------------------------------------------------
    # Managed .gitignore remediation
    # -------------------------------------------------------------------------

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

    # -------------------------------------------------------------------------
    # Environment variable name extraction
    # -------------------------------------------------------------------------

    def parse_env_keys_without_values(
        self,
        relative: str,
    ) -> list[str]:
        """
        Extract variable names only.

        The function does not return, log, retain or report values.
        """
        keys: list[str] = []

        relative_path = Path(relative)
        path = self.root / relative_path

        if not self.is_env_file(relative_path):
            return keys

        try:
            if (
                path.is_symlink()
                or not path.is_file()
                or path.stat().st_size > MAX_FILE_BYTES
            ):
                return keys

            flags = os.O_RDONLY

            if hasattr(os, "O_NOFOLLOW"):
                flags |= os.O_NOFOLLOW

            descriptor = os.open(path, flags)

            with os.fdopen(
                descriptor,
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

    # -------------------------------------------------------------------------
    # Safe .env.example generation
    # -------------------------------------------------------------------------

    def create_env_example(
        self,
        env_paths: list[str],
    ) -> None:
        if self.args.dry_run:
            self.log(
                "Dry-run: .env.example generation skipped."
            )
            return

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
            mode=0o600,
        )

        self.result.remediated_files.append(".env.example")

        self.log(
            "Generated a value-free .env.example from variable names only."
        )

    # -------------------------------------------------------------------------
    # Git index remediation
    # -------------------------------------------------------------------------

    def remove_env_files_from_index(
        self,
        env_paths: list[str],
    ) -> None:
        if not env_paths or self.args.no_remediate:
            return

        if self.args.dry_run:
            for relative in env_paths:
                self.log(
                    "Dry-run: would remove tracked environment file "
                    f"from Git index: {relative}"
                )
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

        if self.args.dry_run:
            self.log(
                "Dry-run: environment-file remediation is not being applied."
            )
            return

        self.ensure_managed_gitignore()
        self.create_env_example(env_paths)
        self.remove_env_files_from_index(env_paths)

    # -------------------------------------------------------------------------
    # SARIF generation
    # -------------------------------------------------------------------------

    def build_sarif(self) -> dict[str, Any]:
        rule_ids = sorted(
            {
                finding.rule
                for finding in self.result.findings
            }
        )

        rules = [
            {
                "id": rule_id,
                "name": rule_id,
                "shortDescription": {
                    "text": (
                        f"Potential secret detected: {rule_id}"
                    )
                },
                "properties": {
                    "security-severity": (
                        "7.0"
                        if any(
                            item.rule == rule_id
                            and item.severity == "high"
                            for item in self.result.findings
                        )
                        else "4.0"
                    ),
                    "tags": [
                        "security",
                        "secret-scanning",
                    ],
                },
            }
            for rule_id in rule_ids
        ]

        results: list[dict[str, Any]] = []

        for finding in self.result.findings:
            results.append(
                {
                    "ruleId": finding.rule,
                    "level": (
                        "error"
                        if finding.severity == "high"
                        else "warning"
                    ),
                    "message": {
                        "text": (
                            "Potential secret detected. "
                            "Inspect the referenced source location "
                            "without exposing the credential."
                        )
                    },
                    "locations": [
                        {
                            "physicalLocation": {
                                "artifactLocation": {
                                    "uri": finding.path.replace(
                                        os.sep,
                                        "/",
                                    ),
                                },
                                "region": {
                                    "startLine": finding.line,
                                },
                            }
                        }
                    ],
                    "partialFingerprints": {
                        "primaryLocationLineHash": (
                            finding.fingerprint
                        )
                    },
                    "properties": {
                        "severity": finding.severity,
                    },
                }
            )

        return {
            "$schema": (
                "https://json.schemastore.org/sarif-2.1.0.json"
            ),
            "version": "2.1.0",
            "runs": [
                {
                    "tool": {
                        "driver": {
                            "name": "MedOrbits Repository Secret Scanner",
                            "version": VERSION,
                            "informationUri": (
                                "https://medorbits.in"
                            ),
                            "rules": rules,
                        }
                    },
                    "results": results,
                    "properties": {
                        "policy": POLICY_ID,
                        "scannedFiles": self.result.scanned_files,
                        "skippedFiles": self.result.skipped_files,
                    },
                }
            ],
        }

    # -------------------------------------------------------------------------
    # JSON, Markdown and SARIF reporting
    # -------------------------------------------------------------------------

    def write_reports(self) -> None:
        self.result.finished_at = dt.datetime.now(
            dt.timezone.utc
        ).isoformat()

        report_directory = self.root / REPORT_DIR

        if report_directory.is_symlink():
            raise RuntimeError(
                "Refusing to write reports through a symlinked directory."
            )

        json_path = report_directory / "check-secrets.json"
        markdown_path = report_directory / "check-secrets.md"
        sarif_path = report_directory / "check-secrets.sarif"

        if self.result.findings:
            status = "findings"
        elif self.result.errors:
            status = "errors"
        elif self.result.incomplete:
            status = "incomplete"
        else:
            status = "clean"

        payload = {
            "version": VERSION,
            "policy": POLICY_ID,
            "status": status,
            "generated_at": self.result.finished_at,
            "root": str(self.root),
            "scan_scope": {
                "working_tree": True,
                "tracked_files": True,
                "untracked_non_ignored_files": True,
                "git_history": False,
                "environment_file_contents": False,
                "binary_files": False,
            },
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
                "from Git history. This scan does not inspect Git history."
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
            f"- **Version:** {VERSION}",
            f"- **Policy:** `{POLICY_ID}`",
            f"- **Status:** {status.upper()}",
            f"- **Generated:** {self.result.finished_at}",
            f"- **Files scanned:** {self.result.scanned_files}",
            f"- **Files skipped:** {self.result.skipped_files}",
            f"- **Bytes scanned:** {self.result.scanned_bytes}",
            f"- **Findings:** {len(self.result.findings)}",
            (
                "- **Tracked environment files excluded from "
                "content scanning:** "
                f"{len(self.result.excluded_tracked_env_files)}"
            ),
            "",
            "## Scan Scope",
            "",
            "- Tracked and eligible untracked working-tree files.",
            "- Environment-file contents are not pattern-scanned.",
            "- Git history is not scanned.",
            "- Binary and excluded files are not fully scanned.",
            "",
            "## Findings",
            "",
        ]

        if self.result.findings:
            lines.extend(
                [
                    "| File | Line | Rule | Severity | Fingerprint |",
                    "|---|---:|---|---|---|",
                ]
            )

            for finding in self.result.findings:
                safe_path = finding.path.replace("|", "\\|")

                lines.append(
                    f"| `{safe_path}` | {finding.line} | "
                    f"`{finding.rule}` | {finding.severity} | "
                    f"`{finding.fingerprint}` |"
                )

        else:
            lines.append(
                "No configured secret patterns were detected "
                "in successfully scanned files."
            )

        lines.extend(
            [
                "",
                "## Excluded Tracked Environment Files",
                "",
            ]
        )

        lines.extend(
            [
                f"- `{path}` (contents not scanned)"
                for path in self.result.excluded_tracked_env_files
            ]
            or ["None."]
        )

        lines.extend(
            [
                "",
                "## Remediation Actions",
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
                "## Required Security Actions",
                "",
                "- Investigate all reported findings.",
                "- Revoke and rotate exposed credentials.",
                "- Review provider audit logs where applicable.",
                "- Review repository history if credentials were committed.",
                "- Use an approved history-cleanup procedure when required.",
                "- Validate the scanner's scope and skipped-file warnings.",
                "",
                "> This scanner is heuristic and does not guarantee "
                "complete secret detection. Index removal does not "
                "purge Git history.",
                "",
            ]
        )

        self.atomic_write(
            markdown_path,
            "\n".join(lines).encode("utf-8"),
        )

        sarif_payload = self.build_sarif()

        self.atomic_write(
            sarif_path,
            (
                json.dumps(
                    sarif_payload,
                    indent=2,
                ) + "\n"
            ).encode("utf-8"),
        )

        self.result.report_json = str(
            json_path.relative_to(self.root)
        )

        self.result.report_markdown = str(
            markdown_path.relative_to(self.root)
        )

        self.result.report_sarif = str(
            sarif_path.relative_to(self.root)
        )

        self.log(
            f"JSON report: {self.result.report_json}"
        )

        self.log(
            f"Markdown report: {self.result.report_markdown}"
        )

        self.log(
            f"SARIF report: {self.result.report_sarif}"
        )

    # -------------------------------------------------------------------------
    # Commit and push safeguards
    # -------------------------------------------------------------------------

    def commit_and_push(self) -> int:
        if not self.args.commit:
            return 0

        if self.args.dry_run:
            self.result.errors.append(
                "Commit blocked: --dry-run cannot be combined with --commit."
            )
            return 3

        if not self.git_available():
            self.result.errors.append(
                "Commit requested but this is not a Git repository."
            )
            return 3

        if self.result.findings:
            self.result.errors.append(
                "Commit blocked: unresolved secret findings remain. "
                "Rotate exposed credentials and remediate source files first."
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
                "before this script ran. Review existing changes separately."
            )
            return 3

        safe_stage = [
            relative
            for relative in (
                ".gitignore",
                ".env.example",
            )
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
                "Git commit failed. Inspect Git output locally."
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
                    "Git push failed. Inspect remote permissions "
                    "and Git output locally."
                )
                return 3

            self.log(
                "Remediation commit pushed to origin/main."
            )

        return 0

    # -------------------------------------------------------------------------
    # Main scanner execution
    # -------------------------------------------------------------------------

    def run(self) -> int:
        self.log(
            f"Starting repository secret scan v{VERSION}"
        )

        try:
            if not self.git_available():
                raise RuntimeError(
                    "Run this script from inside a Git working tree."
                )

            if self.args.dry_run and self.args.commit:
                raise RuntimeError(
                    "--dry-run and --commit cannot be used together."
                )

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
                    "No configured secret patterns detected "
                    "in successfully scanned files."
                )

            if tracked_env:
                self.log(
                    "Tracked environment files were excluded from "
                    "pattern scanning. Their local copies were preserved."
                )

            if self.result.skipped_files:
                self.log(
                    f"Skipped {self.result.skipped_files} file(s). "
                    "Review the report for scan limitations."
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


# =============================================================================
# COMMAND-LINE INTERFACE
# =============================================================================


def parse_args(
    argv: Sequence[str] | None = None,
) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Scan repository files for likely secrets, protect tracked "
            "environment files, generate value-free reports and optionally "
            "commit/push explicitly permitted remediation."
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
            ".gitignore, generate .env.example or modify the Git index."
        ),
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help=(
            "Preview environment-file remediation without changing "
            ".gitignore, .env.example or the Git index."
        ),
    )

    parser.add_argument(
        "--commit",
        action="store_true",
        help=(
            "Commit only explicitly permitted .gitignore/.env.example "
            "changes and tracked environment-file index removals."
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

    if args.dry_run and args.commit:
        parser.error("--dry-run cannot be combined with --commit.")

    return args


# =============================================================================
# REPOSITORY ROOT DISCOVERY
# =============================================================================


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


# =============================================================================
# APPLICATION ENTRY POINT
# =============================================================================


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
