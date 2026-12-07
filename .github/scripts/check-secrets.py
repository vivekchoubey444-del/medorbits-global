
#!/usr/bin/env python3
“””
MedOrbits — Repository Secret Scanner
File: .github/scripts/check-secrets.py
Version: 1.0.0

Purpose:
    Detect accidentally committed credentials and sensitive values.

Features:
    - Git-tracked and non-ignored untracked file scanning
    - Common API key and token pattern detection
    - Private key detection
    - Sensitive environment-variable assignment detection
    - Placeholder and example-value recognition
    - Symlink rejection
    - File-size and binary-file protection
    - Repository-relative path validation
    - Text-only findings; secret values are never printed
    - Optional strict mode

Requirements:
    Python >= 3.10
    Git recommended

Usage:
    python .github/scripts/check-secrets.py
    python .github/scripts/check-secrets.py —strict
    python .github/scripts/check-secrets.py —root .
    python .github/scripts/check-secrets.py —max-file-size 2097152

Exit codes:
    0 = No findings
    1 = Secret findings or strict-mode warnings
    2 = Scanner configuration or execution error

Limitations:
    This scans current working-tree files, not Git history.
    Use a dedicated history scanner for previously committed secrets.
“””

from __future__ import annotations

import argparse
import math
import os
import re
import subprocess
import sys

from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


VERSION = “1.0.0”

DEFAULT_MAX_FILE_SIZE = 2 * 1024 * 1024
DEFAULT_MAX_FILES = 50_000

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.next”,
    “.nuxt”,
    “dist”,
    “build”,
    “coverage”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.cache”,
}

EXCLUDED_SUFFIXES = {
    “.png”,
    “.jpg”,
    “.jpeg”,
    “.gif”,
    “.webp”,
    “.ico”,
    “.pdf”,
    “.zip”,
    “.gz”,
    “.tar”,
    “.7z”,
    “.woff”,
    “.woff2”,
    “.ttf”,
    “.eot”,
    “.mp4”,
    “.mp3”,
    “.sqlite”,
    “.db”,
}

PLACEHOLDER_VALUES = {
    “”,
    “null”,
    “none”,
    “undefined”,
    “changeme”,
    “change-me”,
    “replace-me”,
    “your-secret”,
    “your-secret-here”,
    “your-api-key”,
    “your-token”,
    “example”,
    “sample”,
    “placeholder”,
    “dummy”,
    “test”,
    “redacted”,
    “xxxx”,
    “****”,
}

SENSITIVE_NAME_RE = re.compile(
    r”””
    (?ix)
    \b(
        password|
        passwd|
        secret|
        client_secret|
        api_key|
        access_token|
        refresh_token|
        auth_token|
        private_key|
        signing_key|
        encryption_key|
        database_url|
        db_password|
        webhook_secret|
        stripe_secret|
        aws_secret_access_key|
        github_token|
        npm_token
    )\b
    “””
)

ASSIGNMENT_RE = re.compile(
    r”””
    (?ix)
    [“’]?
    (?P<name>
        [A-Z0-9_]*(?:
            PASSWORD|
            PASSWD|
            SECRET|
            API_KEY|
            ACCESS_TOKEN|
            REFRESH_TOKEN|
            AUTH_TOKEN|
            PRIVATE_KEY|
            SIGNING_KEY|
            ENCRYPTION_KEY|
            DATABASE_URL|
            DB_PASSWORD|
            WEBHOOK_SECRET|
            CLIENT_SECRET|
            NPM_TOKEN
        )[A-Z0-9_]*
    )
    [“’]?
    \s*[:=]\s*
    (?P<value>
        “(?:[^”\\]|\\.)*”|
        ‘(?:[^’\\]|\\.)*’|
        [^\s,;#}]+
    )
    “””
)

SECRET_PATTERNS = [
    (
        “AWS_ACCESS_KEY”,
        re.compile(r”\bAKIA[0-9A-Z]{16}\b”),
    ),
    (
        “GITHUB_TOKEN”,
        re.compile(
            r”\bgh[pousr]_[A-Za-z0-9_]{30,255}\b”
        ),
    ),
    (
        “GITHUB_FINE_GRAINED_TOKEN”,
        re.compile(
            r”\bgithub_pat_[A-Za-z0-9_]{30,255}\b”
        ),
    ),
    (
        “GITLAB_TOKEN”,
        re.compile(
            r”\bglpat-[A-Za-z0-9_-]{20,}\b”
        ),
    ),
    (
        “SLACK_TOKEN”,
        re.compile(
            r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”
        ),
    ),
    (
        “STRIPE_SECRET_KEY”,
        re.compile(
            r”\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b”
        ),
    ),
    (
        “GOOGLE_API_KEY”,
        re.compile(
            r”\bAIza[0-9A-Za-z_-]{35}\b”
        ),
    ),
    (
        “PRIVATE_KEY_HEADER”,
        re.compile(
            r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
        ),
    ),
    (
        “JWT_LIKE_TOKEN”,
        re.compile(
            r”\beyJ[A-Za-z0-9_-]{10,}\.”
            r”[A-Za-z0-9_-]{10,}\.”
            r”[A-Za-z0-9_-]{10,}\b”
        ),
    ),
    (
        “BEARER_CREDENTIAL”,
        re.compile(
            r”\bBearer\s+[A-Za-z0-9._~+/-]{20,}={0,2}”,
            re.IGNORECASE,
        ),
    ),
]

ENVIRONMENT_FILE_NAMES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “.env.development”,
    “.env.staging”,
}


@dataclass(frozen=True)
class Finding:
    path: str
    line: int
    rule: str
    severity: str
    message: str


@dataclass
class ScanResult:
    findings: list[Finding]
    scanned: int
    skipped: int
    errors: int


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Scan MedOrbits repository files for exposed secrets.”
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory (default: current directory).”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat security warnings as failures.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help=“Maximum file size in bytes.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum number of files to inspect.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Secret Scanner {VERSION}”,
    )

    return parser.parse_args()


def is_inside_root(root: Path, candidate: Path) -> bool:
    try:
        candidate.resolve(strict=False).relative_to(
            root.resolve(strict=True)
        )
        return True
    except (ValueError, OSError, RuntimeError):
        return False


def git_file_list(root: Path) -> list[Path] | None:
    command = [
        “git”,
        “-C”,
        str(root),
        “ls-files”,
        “—cached”,
        “—others”,
        “—exclude-standard”,
        “-z”,
    ]

    try:
        result = subprocess.run(
            command,
            capture_output=True,
            check=False,
            timeout=30,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None

    if result.returncode != 0:
        return None

    paths = []

    for item in result.stdout.split(b”\0”):
        if not item:
            continue

        try:
            relative = Path(os.fsdecode(item))
        except (UnicodeDecodeError, ValueError):
            continue

        if relative.is_absolute():
            continue

        candidate = root / relative

        if is_inside_root(root, candidate):
            paths.append(candidate)

    return paths


def filesystem_file_list(root: Path) -> list[Path]:
    paths: list[Path] = []

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            name
            for name in directories
            if name not in EXCLUDED_DIRECTORIES
            and not (current_path / name).is_symlink()
        ]

        for filename in filenames:
            candidate = current_path / filename

            if candidate.is_symlink():
                paths.append(candidate)
                continue

            if candidate.suffix.lower() in EXCLUDED_SUFFIXES:
                continue

            paths.append(candidate)

    return paths


def discover_files(root: Path, max_files: int) -> list[Path]:
    files = git_file_list(root)

    if files is None:
        files = filesystem_file_list(root)

    unique: dict[str, Path] = {}

    for file_path in files:
        try:
            relative = file_path.relative_to(root)
        except ValueError:
            continue

        if any(
            part in EXCLUDED_DIRECTORIES
            for part in relative.parts
        ):
            continue

        if file_path.suffix.lower() in EXCLUDED_SUFFIXES:
            continue

        unique[str(relative)] = file_path

        if len(unique) > max_files:
            raise RuntimeError(
                f”File limit exceeded ({max_files}). “
                “Increase —max-files if appropriate.”
            )

    return list(unique.values())


def is_placeholder(value: str) -> bool:
    normalized = value.strip().strip(“\”’`”).strip().lower()

    if normalized in PLACEHOLDER_VALUES:
        return True

    if normalized.startswith(“${{“) and normalized.endswith(“}}”):
        return True

    if normalized.startswith(“${“) and normalized.endswith(“}”):
        return True

    if normalized.startswith(“your_”):
        return True

    if normalized.startswith(“<“) and normalized.endswith(“>”):
        return True

    if re.fullmatch(r”x{4,}”, normalized):
        return True

    return False


def extract_assignment_value(value: str) -> str:
    value = value.strip()

    if (
        len(value) >= 2
        and value[0] == value[-1]
        and value[0] in {“’”, ‘”’}
    ):
        return value[1:-1].strip()

    return value


def calculate_entropy(value: str) -> float:
    if not value:
        return 0.0

    frequencies: dict[str, int] = {}

    for character in value:
        frequencies[character] = frequencies.get(character, 0) + 1

    length = len(value)

    return -sum(
        (count / length) * math.log2(count / length)
        for count in frequencies.values()
    )


def check_secret_patterns(
    line: str,
    relative_path: str,
    line_number: int,
) -> list[Finding]:
    findings: list[Finding] = []

    for rule, pattern in SECRET_PATTERNS:
        if pattern.search(line):
            findings.append(
                Finding(
                    path=relative_path,
                    line=line_number,
                    rule=rule,
                    severity=“ERROR”,
                    message=“Potential credential pattern detected.”,
                )
            )

    return findings


def check_sensitive_assignments(
    line: str,
    relative_path: str,
    line_number: int,
) -> list[Finding]:
    findings: list[Finding] = []

    for match in ASSIGNMENT_RE.finditer(line):
        variable = match.group(“name”)
        raw_value = match.group(“value”)
        value = extract_assignment_value(raw_value)

        if is_placeholder(value):
            continue

        if len(value) < 8:
            continue

        if value.lower() in {
            “true”,
            “false”,
            “enabled”,
            “disabled”,
        }:
            continue

        findings.append(
            Finding(
                path=relative_path,
                line=line_number,
                rule=“SENSITIVE_ASSIGNMENT”,
                severity=“ERROR”,
                message=(
                    f”Sensitive variable ‘{variable}’ “
                    “has a non-placeholder value.”
                ),
            )
        )

    return findings


def check_environment_file(
    relative_path: str,
    line_number: int,
) -> Finding | None:
    filename = Path(relative_path).name.lower()

    if filename not in ENVIRONMENT_FILE_NAMES:
        return None

    if filename == “.env.example”:
        return None

    return Finding(
        path=relative_path,
        line=line_number,
        rule=“ENVIRONMENT_FILE”,
        severity=“WARNING”,
        message=(
            “Environment file is included in the scan. “
            “Verify it does not contain production credentials.”
        ),
    )


def scan_file(
    root: Path,
    file_path: Path,
    max_file_size: int,
) -> tuple[list[Finding], bool, int]:
    findings: list[Finding] = []

    try:
        relative_path = file_path.relative_to(root).as_posix()

        if file_path.is_symlink():
            findings.append(
                Finding(
                    relative_path,
                    0,
                    “SYMLINK”,
                    “ERROR”,
                    “Symbolic links are not permitted in scanned files.”,
                )
            )
            return findings, True, 0

        resolved = file_path.resolve(strict=True)

        if not is_inside_root(root, resolved):
            findings.append(
                Finding(
                    relative_path,
                    0,
                    “PATH_ESCAPE”,
                    “ERROR”,
                    “File resolves outside the repository.”,
                )
            )
            return findings, True, 0

        stat = file_path.stat()

        if not file_path.is_file():
            return findings, True, 0

        if stat.st_size > max_file_size:
            return findings, True, 0

        with file_path.open(“rb”) as handle:
            sample = handle.read(8192)

        if b”\0” in sample:
            return findings, True, 0

        content = file_path.read_text(
            encoding=“utf-8”,
            errors=“strict”,
        )

        if content.startswith(“\ufeff”):
            findings.append(
                Finding(
                    relative_path,
                    1,
                    “UTF8_BOM”,
                    “WARNING”,
                    “UTF-8 BOM detected.”,
                )
            )

        for line_number, line in enumerate(
            content.splitlines(),
            start=1,
        ):
            findings.extend(
                check_secret_patterns(
                    line,
                    relative_path,
                    line_number,
                )
            )

            findings.extend(
                check_sensitive_assignments(
                    line,
                    relative_path,
                    line_number,
                )
            )

        env_finding = check_environment_file(
            relative_path,
            1,
        )

        if env_finding:
            findings.append(env_finding)

    except UnicodeDecodeError:
        return findings, True, 0

    except OSError as error:
        findings.append(
            Finding(
                file_path.as_posix(),
                0,
                “READ_ERROR”,
                “WARNING”,
                f”Could not read file: {error.__class__.__name__}.”,
            )
        )
        return findings, True, 1

    return findings, False, 0


def scan_repository(
    root: Path,
    max_file_size: int,
    max_files: int,
) -> ScanResult:
    files = discover_files(root, max_files)

    all_findings: list[Finding] = []
    scanned = 0
    skipped = 0
    errors = 0

    for file_path in files:
        findings, was_skipped, file_errors = scan_file(
            root,
            file_path,
            max_file_size,
        )

        all_findings.extend(findings)
        errors += file_errors

        if was_skipped:
            skipped += 1
        else:
            scanned += 1

    return ScanResult(
        findings=all_findings,
        scanned=scanned,
        skipped=skipped,
        errors=errors,
    )


def print_report(result: ScanResult) -> None:
    print()
    print(“=“ * 68)
    print(“MEDORBITS — REPOSITORY SECRET SCAN”)
    print(f”Scanner version: {VERSION}”)
    print(“=“ * 68)
    print(f”Files scanned:  {result.scanned}”)
    print(f”Files skipped:  {result.skipped}”)
    print(f”Read errors:    {result.errors}”)
    print(f”Findings:       {len(result.findings)}”)
    print()

    if not result.findings:
        print(“No findings detected.”)
        print()
        return

    for finding in sorted(
        result.findings,
        key=lambda item: (
            item.path,
            item.line,
            item.rule,
        ),
    ):
        location = finding.path

        if finding.line:
            location += f”:{finding.line}”

        print(
            f”[{finding.severity}] “
            f”{finding.rule} “
            f”{location}”
        )
        print(f”  {finding.message}”)

    print()


def main() -> int:
    args = parse_arguments()

    if args.max_file_size <= 0:
        print(
            “ERROR: —max-file-size must be greater than zero.”,
            file=sys.stderr,
        )
        return 2

    if args.max_files <= 0:
        print(
            “ERROR: —max-files must be greater than zero.”,
            file=sys.stderr,
        )
        return 2

    root = Path(args.root).expanduser().resolve()

    if not root.exists() or not root.is_dir():
        print(
            f”ERROR: Repository root is not a directory: {root}”,
            file=sys.stderr,
        )
        return 2

    try:
        result = scan_repository(
            root,
            args.max_file_size,
            args.max_files,
        )
    except (OSError, RuntimeError) as error:
        print(
            f”ERROR: Scanner could not complete: {error}”,
            file=sys.stderr,
        )
        return 2

    print_report(result)

    has_errors = any(
        finding.severity == “ERROR”
        for finding in result.findings
    )

    has_warnings = any(
        finding.severity == “WARNING”
        for finding in result.findings
    )

    if has_errors or result.errors:
        return 1

    if args.strict and has_warnings:
        return 1

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
