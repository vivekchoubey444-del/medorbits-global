#!/usr/bin/env python3
“””
MedOrbits Repository Secret Scanner
File: .github/scripts/check-secrets.py
Version: 1.1.0

Purpose:
    Detect potentially exposed credentials and private keys in
    Git-tracked and non-ignored untracked repository files.

Requirements:
    Python 3.10+
    Git

Exit codes:
    0 = No findings
    1 = Potential secrets detected
    2 = Scanner execution/configuration failure

Security notes:
    - Secret values are never printed.
    - Symlinks are not followed.
    - Ignored files are excluded by Git.
    - Large files are skipped with a warning.
    - Unreadable files cause scanner failure.
    - This is a pattern-based scanner, not a guarantee that
      every possible secret will be detected.
“””

from __future__ import annotations

import re
import subprocess
import sys

from dataclasses import dataclass
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]

MAX_FILE_SIZE = 2 * 1024 * 1024
GIT_TIMEOUT = 60

EXCLUDED_DIRS = {
    “.git”,
    “node_modules”,
    “.next”,
    “.expo”,
    “dist”,
    “build”,
    “coverage”,
    “__pycache__”,
    “.venv”,
    “venv”,
    “vendor”,
}

EXCLUDED_FILES = {
    “package-lock.json”,
    “yarn.lock”,
    “pnpm-lock.yaml”,
    “bun.lockb”,
}

TEXT_EXTENSIONS = {
    “.py”,
    “.pyi”,
    “.js”,
    “.jsx”,
    “.mjs”,
    “.cjs”,
    “.ts”,
    “.tsx”,
    “.json”,
    “.jsonc”,
    “.yaml”,
    “.yml”,
    “.toml”,
    “.ini”,
    “.env”,
    “.sh”,
    “.bash”,
    “.zsh”,
    “.md”,
    “.html”,
    “.htm”,
    “.css”,
    “.scss”,
    “.sass”,
    “.xml”,
    “.sql”,
    “.conf”,
    “.config”,
    “.properties”,
    “.txt”,
    “.gradle”,
    “.tf”,
    “.hcl”,
    “.dockerfile”,
    “.ps1”,
    “.bat”,
    “.cmd”,
}

SPECIAL_TEXT_FILES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “.env.development”,
    “.env.test”,
    “.env.example”,
    “Dockerfile”,
    “Containerfile”,
    “Makefile”,
    “Procfile”,
    “Jenkinsfile”,
}


@dataclass(frozen=True)
class Finding:
    file: str
    line: int
    rule: str
    severity: str


@dataclass(frozen=True)
class ScanResult:
    findings: tuple[Finding, ...]
    skipped_large: int = 0


# Patterns identify common credential formats and unsafe assignments.
# They intentionally do not capture or print the credential value.
SECRET_PATTERNS: tuple[
    tuple[str, re.Pattern[str], str],
    ...
] = (
    (
        “PRIVATE KEY”,
        re.compile(
            r”——BEGIN “
            r”(?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
        ),
        “CRITICAL”,
    ),
    (
        “AWS ACCESS KEY”,
        re.compile(r”\bAKIA[0-9A-Z]{16}\b”),
        “CRITICAL”,
    ),
    (
        “AWS SECRET ACCESS KEY ASSIGNMENT”,
        re.compile(
            r”””(?ix)
            \baws_secret_access_key\b
            \s*[:=]\s*
            [“’]?
            [A-Za-z0-9/+=]{35,}
            “””
        ),
        “CRITICAL”,
    ),
    (
        “GITHUB PERSONAL ACCESS TOKEN”,
        re.compile(r”\bgh[pousr]_[A-Za-z0-9]{30,}\b”),
        “CRITICAL”,
    ),
    (
        “GITHUB FINE-GRAINED TOKEN”,
        re.compile(r”\bgithub_pat_[A-Za-z0-9_]{30,}\b”),
        “CRITICAL”,
    ),
    (
        “SLACK TOKEN”,
        re.compile(r”\bxox[baprs]-[A-Za-z0-9-]{20,}\b”),
        “HIGH”,
    ),
    (
        “GOOGLE API KEY”,
        re.compile(r”\bAIza[0-9A-Za-z_-]{35}\b”),
        “HIGH”,
    ),
    (
        “STRIPE SECRET KEY”,
        re.compile(r”\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b”),
        “CRITICAL”,
    ),
    (
        “STRIPE RESTRICTED KEY”,
        re.compile(r”\brk_(?:live|test)_[A-Za-z0-9]{16,}\b”),
        “CRITICAL”,
    ),
    (
        “DATABASE CONNECTION WITH PASSWORD”,
        re.compile(
            r”\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://“
            r”[^/\s:@]+:[^/\s@]{4,}@“,
            re.IGNORECASE,
        ),
        “CRITICAL”,
    ),
    (
        “HARDCODED CREDENTIAL ASSIGNMENT”,
        re.compile(
            r”””(?ix)
            \b(
                password|
                passwd|
                client_secret|
                api_secret|
                private_key|
                access_token|
                refresh_token|
                auth_token|
                secret_key|
                signing_key
            )\b
            \s*[:=]\s*
            [“’]
            (?!\s*
                (?:
                    $|
                    your[_ -]|
                    replace[_ -]|
                    change[_ -]|
                    example|
                    placeholder|
                    dummy|
                    test[_ -]|
                    process\.env|
                    os\.environ|
                    env\.
                )
            )
            [^”’\r\n]{8,}
            [“’]
            “””
        ),
        “HIGH”,
    ),
    (
        “GENERIC BEARER TOKEN”,
        re.compile(
            r”\bBearer\s+[A-Za-z0-9._~+/=-]{24,}”,
            re.IGNORECASE,
        ),
        “HIGH”,
    ),
)


BINARY_EXTENSIONS = {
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
    “.rar”,
    “.woff”,
    “.woff2”,
    “.ttf”,
    “.otf”,
    “.mp3”,
    “.mp4”,
    “.mov”,
    “.avi”,
    “.sqlite”,
    “.db”,
    “.exe”,
    “.dll”,
    “.so”,
    “.dylib”,
    “.bin”,
    “.class”,
    “.jar”,
    “.pyc”,
    “.pyo”,
}


class ScannerError(Exception):
    “””Raised when the security scanner cannot operate safely.”””


def log(message: str) -> None:
    print(f”[MedOrbits] {message}”, flush=True)


def run_git(arguments: list[str]) -> list[str]:
    “””Execute Git and return NUL-delimited path entries.”””

    try:
        result = subprocess.run(
            [“git”, *arguments],
            cwd=ROOT,
            capture_output=True,
            text=False,
            check=False,
            timeout=GIT_TIMEOUT,
        )
    except subprocess.TimeoutExpired as error:
        raise ScannerError(
            f”Git command timed out: git {‘ ‘.join(arguments)}”
        ) from error
    except OSError as error:
        raise ScannerError(
            f”Unable to execute Git: {error}”
        ) from error

    if result.returncode != 0:
        message = result.stderr.decode(
            “utf-8”,
            errors=“replace”,
        ).strip()

        raise ScannerError(
            message or f”Git command failed: {‘ ‘.join(arguments)}”
        )

    try:
        output = result.stdout.decode(“utf-8”, errors=“strict”)
    except UnicodeDecodeError as error:
        raise ScannerError(
            “Git returned a filename that is not valid UTF-8.”
        ) from error

    return [
        item
        for item in output.split(“\0”)
        if item
    ]


def get_repository_files() -> list[str]:
    “””
    Return tracked and non-ignored untracked files.

    Git’s NUL-delimited output safely handles filenames containing
    spaces, tabs, and newline characters.
    “””

    return run_git([
        “ls-files”,
        “-z”,
        “—cached”,
        “—others”,
        “—exclude-standard”,
    ])


def is_scannable(relative_path: str) -> bool:
    “””Determine whether a repository file should be inspected.”””

    file_path = Path(relative_path)

    if file_path.is_absolute():
        return False

    if “..” in file_path.parts:
        return False

    if any(part in EXCLUDED_DIRS for part in file_path.parts):
        return False

    if file_path.name in EXCLUDED_FILES:
        return False

    suffix = file_path.suffix.lower()

    if suffix in BINARY_EXTENSIONS:
        return False

    if suffix in TEXT_EXTENSIONS:
        return True

    if file_path.name in SPECIAL_TEXT_FILES:
        return True

    if file_path.name.startswith(“.env”):
        return True

    # Include extensionless configuration and source files when
    # their names commonly indicate text-based configuration.
    if file_path.name in {
        “.gitignore”,
        “.dockerignore”,
        “.npmrc”,
        “.nvmrc”,
        “.python-version”,
        “.editorconfig”,
        “.gitattributes”,
        “.prettierrc”,
        “.eslintrc”,
        “LICENSE”,
        “README”,
    }:
        return True

    return False


def resolve_safe_file(relative_path: str) -> Path:
    “””Resolve a repository file without allowing path escape.”””

    candidate = ROOT / relative_path

    try:
        resolved = candidate.resolve(strict=True)
        resolved.relative_to(ROOT)
    except (OSError, ValueError) as error:
        raise ScannerError(
            f”Unsafe or unresolved repository path: {relative_path}”
        ) from error

    if candidate.is_symlink():
        raise ScannerError(
            f”Refusing to scan symbolic link: {relative_path}”
        )

    if not resolved.is_file():
        raise ScannerError(
            f”Expected a regular file: {relative_path}”
        )

    return resolved


def scan_file(relative_path: str) -> ScanResult:
    “””Scan one repository file and return findings.”””

    path = resolve_safe_file(relative_path)

    try:
        file_size = path.stat().st_size

        if file_size > MAX_FILE_SIZE:
            log(
                f”WARNING: Skipped large file: {relative_path} “
                f”({file_size} bytes)”
            )
            return ScanResult((), skipped_large=1)

        content = path.read_bytes()

    except OSError as error:
        raise ScannerError(
            f”Could not read {relative_path}: {error}”
        ) from error

    # Reject binary-looking content instead of silently decoding it.
    if b”\0” in content:
        log(f”WARNING: Skipped binary content: {relative_path}”)
        return ScanResult(())

    try:
        text = content.decode(“utf-8-sig”, errors=“strict”)
    except UnicodeDecodeError as error:
        raise ScannerError(
            f”File is not valid UTF-8: {relative_path}: {error}”
        ) from error

    findings: list[Finding] = []

    for line_number, line in enumerate(text.splitlines(), start=1):
        for rule_name, pattern, severity in SECRET_PATTERNS:
            if pattern.search(line):
                findings.append(
                    Finding(
                        file=relative_path,
                        line=line_number,
                        rule=rule_name,
                        severity=severity,
                    )
                )

    return ScanResult(tuple(findings))


def print_findings(findings: list[Finding]) -> None:
    “””Print finding metadata without exposing secret values.”””

    print(“\nSECURITY FINDINGS DETECTED\n”)

    for finding in findings:
        print(
            f”[{finding.severity}] “
            f”{finding.file}:{finding.line} “
            f”-> {finding.rule}”
        )

    critical_count = sum(
        finding.severity == “CRITICAL”
        for finding in findings
    )

    high_count = sum(
        finding.severity == “HIGH”
        for finding in findings
    )

    print(“\n” + “-“ * 68)
    print(f”Total findings: {len(findings)}”)
    print(f”Critical: {critical_count}”)
    print(f”High: {high_count}”)
    print(“\nRepository security check FAILED.”)
    print(“Remove exposed credentials and rotate compromised secrets.”)
    print(“-“ * 68)


def main() -> int:
    print(“=“ * 68)
    print(“MEDORBITS | REPOSITORY SECURITY SCAN”)
    print(“=“ * 68)

    if not ROOT.is_dir():
        log(f”ERROR: Repository root does not exist: {ROOT}”)
        return 2

    try:
        git_root = subprocess.run(
            [“git”, “rev-parse”, “—show-toplevel”],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=GIT_TIMEOUT,
        )

        if git_root.returncode != 0:
            message = git_root.stderr.strip() or “Not a Git repository.”
            raise ScannerError(message)

        actual_root = Path(git_root.stdout.strip()).resolve()

        if actual_root != ROOT:
            raise ScannerError(
                f”Resolved repository root mismatch: {actual_root}”
            )

        repository_files = get_repository_files()

        files_to_scan = [
            filename
            for filename in repository_files
            if is_scannable(filename)
        ]

        log(f”Repository: {ROOT}”)
        log(f”Files discovered by Git: {len(repository_files)}”)
        log(f”Files selected: {len(files_to_scan)}”)
        log(“Scanning for exposed credentials and private keys...”)
        print(“-“ * 68)

        findings: list[Finding] = []
        skipped_large = 0

        for filename in files_to_scan:
            result = scan_file(filename)
            findings.extend(result.findings)
            skipped_large += result.skipped_large

        if findings:
            print_findings(findings)
            log(f”Files scanned: {len(files_to_scan)}”)
            log(f”Large files skipped: {skipped_large}”)
            return 1

        print(“No matching secret patterns detected.”)
        print(f”Scanned files: {len(files_to_scan)}”)
        print(f”Large files skipped: {skipped_large}”)
        print(“\nRepository security check PASSED.”)
        print(“=“ * 68)

        return 0

    except ScannerError as error:
        log(f”SCANNER ERROR: {error}”)
        return 2

    except KeyboardInterrupt:
        log(“Scanner interrupted.”)
        return 2

    except Exception as error:
        log(
            f”UNEXPECTED SCANNER FAILURE: “
            f”{type(error).__name__}: {error}”
        )
        return 2


if __name__ == “__main__”:
    sys.exit(main())
