
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS — REPOSITORY SECRET SCANNER
File: .github/scripts/check-secrets.py
Version: 3.0.0

Purpose:
    Detect potentially exposed credentials, private keys, tokens and
    sensitive configuration in the MedOrbits repository.

Features:
    - Git-tracked file scanning by default
    - Optional complete working-tree scanning
    - AWS credential detection
    - Google API key detection
    - GitHub token detection
    - Slack token detection
    - Stripe secret key detection
    - JWT detection
    - Database connection string detection
    - PEM private key detection
    - Generic credential assignment detection
    - Committed environment-file detection
    - Placeholder recognition
    - Binary file detection
    - Configurable file-size limit
    - Symlink and repository path protection
    - Safe reporting without exposing credential values
    - Strict mode for incomplete scans
    - CI-friendly exit codes

Requirements:
    Python 3.10 or later.
    Git is required unless —all-files is specified.

Usage:
    python .github/scripts/check-secrets.py
    python .github/scripts/check-secrets.py —all-files
    python .github/scripts/check-secrets.py —strict
    python .github/scripts/check-secrets.py —root /path/to/repository
    python .github/scripts/check-secrets.py —version
    python .github/scripts/check-secrets.py —help

Exit codes:
    0 = No potential secrets detected
    1 = Potential secrets detected
    2 = Execution error or incomplete strict scan

Security:
    This is a pattern-based scanner, not a complete secrets detection system.
    A clean scan does not guarantee that the repository contains no secrets.

Safety:
    - Does not print secret values.
    - Does not modify repository files.
    - Does not install dependencies.
    - Does not upload repository contents.
    - Does not modify Git history.
===============================================================================
“””

from __future__ import annotations

import argparse
import fnmatch
import os
import re
import subprocess
import sys

from pathlib import Path
from typing import NamedTuple


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.0.0”

DEFAULT_ROOT = Path(__file__).resolve().parents[2]

MAX_FILE_SIZE = 2 * 1024 * 1024

GIT_TIMEOUT = 15

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “vendor”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.next”,
    “.nuxt”,
    “dist”,
    “build”,
    “coverage”,
    “.cache”,
    “.turbo”,
    “.pytest_cache”,
    “.mypy_cache”,
}

EXCLUDED_FILES = {
    “.DS_Store”,
    “Thumbs.db”,
}

EXCLUDED_SUFFIXES = {
    “.png”,
    “.jpg”,
    “.jpeg”,
    “.gif”,
    “.webp”,
    “.avif”,
    “.ico”,
    “.pdf”,
    “.zip”,
    “.gz”,
    “.7z”,
    “.rar”,
    “.woff”,
    “.woff2”,
    “.ttf”,
    “.otf”,
    “.eot”,
    “.mp4”,
    “.mp3”,
    “.mov”,
    “.avi”,
    “.sqlite”,
    “.db”,
}

SAFE_ENV_FILES = {
    “.env.example”,
    “.env.sample”,
    “.env.template”,
    “.env.defaults”,
}

PLACEHOLDER_VALUES = {
    “”,
    “your_api_key”,
    “your_api_key_here”,
    “your_secret”,
    “your_secret_here”,
    “your_token”,
    “your_token_here”,
    “your_password”,
    “your_password_here”,
    “change_me”,
    “changeme”,
    “replace_me”,
    “replace_this”,
    “example”,
    “placeholder”,
    “redacted”,
    “none”,
    “null”,
    “undefined”,
    “dummy”,
    “test_value”,
    “your_value”,
}

PLACEHOLDER_PREFIXES = (
    “your_”,
    “replace_”,
    “example_”,
    “placeholder_”,
)

ENV_FILE_PATTERN = re.compile(
    r”^\.env(?:\..+)?$”,
    re.IGNORECASE,
)


# =============================================================================
# DETECTION PATTERNS
# =============================================================================

PATTERNS: dict[str, re.Pattern[str]] = {

    “PEM private key”: re.compile(
        r”——BEGIN “
        r”(?:RSA |DSA |EC |OPENSSH |PGP )?”
        r”PRIVATE KEY——“,
        re.IGNORECASE,
    ),

    “AWS access key”: re.compile(
        r”\b(?:AKIA|ASIA)[0-9A-Z]{16}\b”
    ),

    “Google API key”: re.compile(
        r”\bAIza[0-9A-Za-z_-]{35}\b”
    ),

    “GitHub token”: re.compile(
        r”\bgh[pousr]_[A-Za-z0-9_]{20,}\b”
    ),

    “GitHub fine-grained token”: re.compile(
        r”\bgithub_pat_[A-Za-z0-9_]{20,}\b”
    ),

    “Slack token”: re.compile(
        r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”
    ),

    “Stripe secret key”: re.compile(
        r”\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b”
    ),

    “Stripe restricted key”: re.compile(
        r”\brk_(?:live|test)_[A-Za-z0-9]{16,}\b”
    ),

    “JWT token”: re.compile(
        r”\beyJ[A-Za-z0-9_-]{10,}\.”
        r”[A-Za-z0-9_-]{10,}\.”
        r”[A-Za-z0-9_-]{10,}\b”
    ),

    “Database connection string”: re.compile(
        r”\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)”
        r”://[^/\s:@]+:(?P<secret>[^/\s@]+)@“,
        re.IGNORECASE,
    ),

    “Generic credential assignment”: re.compile(
        r”””(?ix)
        \b
        (?:
            api[_-]?key
            | secret[_-]?key
            | client[_-]?secret
            | access[_-]?token
            | auth[_-]?token
            | refresh[_-]?token
            | password
            | passwd
            | db[_-]?password
            | database[_-]?password
            | aws[_-]?secret[_-]?access[_-]?key
            | private[_-]?key
            | access[_-]?key
        )
        \b
        \s*[:=]\s*
        (?P<secret>
            “[^”\r\n]{8,}”
            | ‘[^’\r\n]{8,}’
            | [^\s,;#]{8,}
        )
        “””
    ),

}


# =============================================================================
# RESULT MODELS
# =============================================================================

class Finding(NamedTuple):
    “””A potential secret finding without its actual value.”””

    file: str
    line: int
    category: str


class ScanResult:
    “””Collect scan results and incomplete-scan warnings.”””

    def __init__(self) -> None:

        self.findings: list[Finding] = []

        self.warnings: list[str] = []

        self.files_scanned = 0

        self.files_skipped = 0

    @property
    def has_findings(self) -> bool:

        return bool(self.findings)

    @property
    def incomplete(self) -> bool:

        return bool(self.warnings)


# =============================================================================
# PLACEHOLDER DETECTION
# =============================================================================

def is_placeholder(value: str) -> bool:
    “””Determine whether a detected value is an obvious placeholder.”””

    normalized = value.strip()

    normalized = normalized.strip(“\”’”)

    normalized = normalized.strip().lower()

    if normalized in PLACEHOLDER_VALUES:
        return True

    if normalized.startswith(PLACEHOLDER_PREFIXES):
        return True

    if re.fullmatch(r”[x*._-]+”, normalized):
        return True

    if normalized in {
        “${secret}”,
        “${api_key}”,
        “${token}”,
        “${password}”,
        “${env}”,
    }:
        return True

    if normalized.startswith(“${“) and normalized.endswith(“}”):
        return True

    if normalized.startswith(“process.env.”):
        return True

    if normalized.startswith(“os.environ”):
        return True

    return False


# =============================================================================
# PATH SAFETY
# =============================================================================

def is_safe_repository_path(
    root: Path,
    path: Path,
) -> bool:
    “””Prevent scanning files outside the repository root.”””

    try:

        resolved = path.resolve()

        resolved.relative_to(root.resolve())

        return True

    except (OSError, ValueError):

        return False


def is_excluded(relative_path: Path) -> bool:
    “””Determine whether a file or directory should be excluded.”””

    if any(
        part in EXCLUDED_DIRECTORIES
        for part in relative_path.parts
    ):

        return True

    if relative_path.name in EXCLUDED_FILES:
        return True

    if relative_path.suffix.lower() in EXCLUDED_SUFFIXES:
        return True

    return False


def is_safe_environment_example(path: Path) -> bool:
    “””Identify example environment files that should still be scanned.”””

    return path.name in SAFE_ENV_FILES


def is_real_environment_file(path: Path) -> bool:
    “””Identify environment files that should not normally be committed.”””

    if is_safe_environment_example(path):
        return False

    return bool(
        ENV_FILE_PATTERN.fullmatch(path.name)
    )


# =============================================================================
# GIT FILE DISCOVERY
# =============================================================================

def verify_git_repository(root: Path) -> None:
    “””Verify that the supplied root is a Git repository root.”””

    try:

        result = subprocess.run(
            [
                “git”,
                “-C”,
                str(root),
                “rev-parse”,
                “—show-toplevel”,
            ],
            check=True,
            capture_output=True,
            text=True,
            timeout=GIT_TIMEOUT,
        )

        git_root = Path(
            result.stdout.strip()
        ).resolve()

        if git_root != root.resolve():

            raise RuntimeError(
                “The supplied directory is not the Git repository root.”
            )

    except FileNotFoundError as exc:

        raise RuntimeError(
            “Git executable was not found. “
            “Use —all-files to scan without Git.”
        ) from exc

    except subprocess.TimeoutExpired as exc:

        raise RuntimeError(
            “Git repository verification timed out.”
        ) from exc

    except subprocess.CalledProcessError as exc:

        raise RuntimeError(
            “Unable to verify Git repository metadata.”
        ) from exc


def get_tracked_files(root: Path) -> list[Path]:
    “””Return eligible Git-tracked files.”””

    verify_git_repository(root)

    try:

        result = subprocess.run(
            [
                “git”,
                “-C”,
                str(root),
                “ls-files”,
                “-z”,
            ],
            check=True,
            capture_output=True,
            text=False,
            timeout=GIT_TIMEOUT,
        )

    except subprocess.TimeoutExpired as exc:

        raise RuntimeError(
            “Git file discovery timed out.”
        ) from exc

    except subprocess.CalledProcessError as exc:

        raise RuntimeError(
            “Unable to retrieve Git-tracked files.”
        ) from exc

    files: list[Path] = []

    for item in result.stdout.split(b”\0”):

        if not item:
            continue

        relative_path = Path(
            os.fsdecode(item)
        )

        if is_excluded(relative_path):
            continue

        absolute_path = root / relative_path

        if absolute_path.is_symlink():
            continue

        if not is_safe_repository_path(root, absolute_path):
            continue

        if absolute_path.is_file():

            files.append(absolute_path)

    return files


# =============================================================================
# WORKING TREE DISCOVERY
# =============================================================================

def get_all_files(root: Path) -> list[Path]:
    “””Return eligible working-tree files without following symlinks.”””

    files: list[Path] = []

    for current_root, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):

        current_path = Path(current_root)

        directories[:] = [
            directory
            for directory in directories
            if (
                directory not in EXCLUDED_DIRECTORIES
                and not (
                    current_path / directory
                ).is_symlink()
            )
        ]

        for filename in filenames:

            path = current_path / filename

            if path.is_symlink():
                continue

            try:

                relative_path = path.relative_to(root)

            except ValueError:
                continue

            if is_excluded(relative_path):
                continue

            if not is_safe_repository_path(root, path):
                continue

            if path.is_file():
                files.append(path)

    return sorted(files)


# =============================================================================
# SECRET DETECTION
# =============================================================================

def scan_line(
    relative_path: str,
    line_number: int,
    line: str,
) -> list[Finding]:
    “””Scan one line without exposing any detected secret values.”””

    findings: set[Finding] = set()

    for category, pattern in PATTERNS.items():

        for match in pattern.finditer(line):

            detected_value = match.groupdict().get(
                “secret”
            )

            if detected_value is None:
                detected_value = match.group(0)

            if is_placeholder(detected_value):
                continue

            findings.add(
                Finding(
                    file=relative_path,
                    line=line_number,
                    category=category,
                )
            )

    return sorted(
        findings,
        key=lambda finding: (
            finding.file,
            finding.line,
            finding.category,
        ),
    )


# =============================================================================
# FILE SCANNING
# =============================================================================

def scan_file(
    root: Path,
    path: Path,
    result: ScanResult,
) -> None:
    “””Scan a single file and collect findings.”””

    relative_path = str(
        path.relative_to(root)
    )

    try:

        if path.is_symlink():

            result.warnings.append(
                f”Symlink skipped: {relative_path}”
            )

            result.files_skipped += 1

            return

        if not is_safe_repository_path(root, path):

            result.warnings.append(
                f”Path outside repository skipped: {relative_path}”
            )

            result.files_skipped += 1

            return

        file_size = path.stat().st_size

        if file_size > MAX_FILE_SIZE:

            result.warnings.append(
                f”File exceeds scan size limit: {relative_path}”
            )

            result.files_skipped += 1

            return

        if is_real_environment_file(path):

            result.findings.append(
                Finding(
                    file=relative_path,
                    line=1,
                    category=“Potentially committed environment file”,
                )
            )

        with path.open(
            “rb”
        ) as file:

            content = file.read(
                MAX_FILE_SIZE + 1
            )

        if len(content) > MAX_FILE_SIZE:

            result.warnings.append(
                f”File exceeded scan limit while reading: {relative_path}”
            )

            result.files_skipped += 1

            return

        # Avoid interpreting binary files as text.
        if b”\0” in content:

            result.files_skipped += 1

            return

        try:

            text = content.decode(“utf-8”)

        except UnicodeDecodeError:

            result.warnings.append(
                f”Non-UTF-8 file skipped: {relative_path}”
            )

            result.files_skipped += 1

            return

        for line_number, line in enumerate(
            text.splitlines(),
            start=1,
        ):

            result.findings.extend(
                scan_line(
                    relative_path,
                    line_number,
                    line,
                )
            )

        result.files_scanned += 1

    except OSError:

        result.warnings.append(
            f”Unable to read file: {relative_path}”
        )

        result.files_skipped += 1


# =============================================================================
# REPOSITORY SCANNING
# =============================================================================

def scan_repository(
    root: Path,
    all_files: bool = False,
) -> ScanResult:
    “””Scan tracked or all eligible working-tree files.”””

    result = ScanResult()

    if all_files:

        files = get_all_files(root)

        print(
            “[INFO] Scan mode: complete eligible working tree.”
        )

    else:

        files = get_tracked_files(root)

        print(
            “[INFO] Scan mode: Git-tracked files.”
        )

    print(
        f”[INFO] Files selected: {len(files)}”
    )

    for path in files:

        scan_file(
            root=root,
            path=path,
            result=result,
        )

    # Remove duplicate findings.
    result.findings = sorted(
        set(result.findings),
        key=lambda finding: (
            finding.file,
            finding.line,
            finding.category,
        ),
    )

    return result


# =============================================================================
# REPORTING
# =============================================================================

def print_report(
    result: ScanResult,
) -> None:
    “””Print a safe report without revealing credential contents.”””

    print()
    print(“=“ * 76)
    print(“MEDORBITS REPOSITORY SECRET SCAN”)
    print(“=“ * 76)

    if result.findings:

        print(
            “[FAIL] Potential security findings detected.”
        )

        print()

        for finding in result.findings:

            print(
                f”[SECRET] {finding.file}:”
                f”{finding.line} — {finding.category}”
            )

        print()

        print(
            f”[ACTION] Potential findings: {len(result.findings)}”
        )

        print(
            “[ACTION] Investigate findings securely.”
        )

        print(
            “[ACTION] Revoke or rotate exposed credentials.”
        )

        print(
            “[ACTION] Review repository history where appropriate.”
        )

    else:

        print(
            “[PASS] No matching secret patterns detected.”
        )

    if result.warnings:

        print()

        print(
            “[WARNING] Some files could not be fully inspected:”
        )

        for warning in result.warnings:

            print(
                f”[WARNING] {warning}”
            )

    print()
    print(“-“ * 76)

    print(
        f”Files scanned  : {result.files_scanned}”
    )

    print(
        f”Files skipped  : {result.files_skipped}”
    )

    print(
        f”Findings       : {len(result.findings)}”
    )

    print(
        f”Warnings       : {len(result.warnings)}”
    )

    print(“=“ * 76)


# =============================================================================
# ARGUMENT PARSING
# =============================================================================

def parse_args() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits repository secret scanner.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—all-files”,
        action=“store_true”,
        help=(
            “Scan all eligible working-tree files, “
            “including untracked and ignored files.”
        ),
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=(
            “Return exit code 2 if any files could not be inspected.”
        ),
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=DEFAULT_ROOT,
        help=(
            “Repository root directory.”
        ),
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=MAX_FILE_SIZE,
        help=(
            “Maximum file size in bytes.”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Secret Scanner {VERSION}”,
    )

    return parser.parse_args()


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    “””Execute the repository secret scanner.”””

    try:

        args = parse_args()

        root = args.root.expanduser().resolve()

        if not root.is_dir():

            print(
                “[ERROR] Repository root does not exist.”,
                file=sys.stderr,
            )

            return 2

        if args.max_file_size <= 0:

            print(
                “[ERROR] Maximum file size must be greater than zero.”,
                file=sys.stderr,
            )

            return 2

        global MAX_FILE_SIZE

        MAX_FILE_SIZE = args.max_file_size

        print(
            f”[INFO] MedOrbits Secret Scanner {VERSION}”
        )

        print(
            f”[INFO] Repository: {root}”
        )

        print(
            f”[INFO] Maximum file size: {MAX_FILE_SIZE} bytes”
        )

        if args.strict:

            print(
                “[INFO] Strict mode enabled.”
            )

        result = scan_repository(
            root=root,
            all_files=args.all_files,
        )

        print_report(result)

        if result.has_findings:
            return 1

        if args.strict and result.incomplete:
            return 2

        return 0

    except RuntimeError as exc:

        print(
            f”[ERROR] {exc}”,
            file=sys.stderr,
        )

        return 2

    except KeyboardInterrupt:

        print(
            “\n[ERROR] Secret scan interrupted.”,
            file=sys.stderr,
        )

        return 2

    except OSError as exc:

        print(
            f”[ERROR] Scanner execution failed: {exc}”,
            file=sys.stderr,
        )

        return 2


if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS SECRET SCANNER
# =============================================================================
