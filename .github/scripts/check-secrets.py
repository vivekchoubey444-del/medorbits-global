#!/usr/bin/env python3
“””
MedOrbits Repository Secret Scanner
File: .github/scripts/check-secrets.py

Purpose:
    Detect potentially exposed credentials and private keys in
    Git-tracked repository files.

Requirements:
    Python 3.10+
    Git

Exit codes:
    0 = No findings
    1 = Potential secrets detected
    2 = Scanner execution/configuration failure
“””

from __future__ import annotations

import re
import subprocess
import sys

from pathlib import Path
from dataclasses import dataclass


ROOT = Path(__file__).resolve().parents[2]

MAX_FILE_SIZE = 2 * 1024 * 1024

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
    “.js”,
    “.jsx”,
    “.ts”,
    “.tsx”,
    “.json”,
    “.yaml”,
    “.yml”,
    “.toml”,
    “.ini”,
    “.env”,
    “.sh”,
    “.bash”,
    “.md”,
    “.html”,
    “.css”,
    “.scss”,
    “.xml”,
    “.sql”,
    “.conf”,
    “.config”,
    “.properties”,
    “.txt”,
    “.gradle”,
    “.properties”,
}

SPECIAL_TEXT_FILES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “.env.development”,
    “Dockerfile”,
    “Containerfile”,
    “Makefile”,
}


@dataclass(frozen=True)
class Finding:
    file: str
    line: int
    rule: str
    severity: str


# Patterns identify common credential formats and unsafe assignments.
SECRET_PATTERNS = [
    (
        “PRIVATE KEY”,
        re.compile(
            r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
        ),
        “CRITICAL”,
    ),
    (
        “AWS ACCESS KEY”,
        re.compile(r”\bAKIA[0-9A-Z]{16}\b”),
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
                auth_token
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
]


SAFE_LINE_PATTERNS = [
    re.compile(r”(?i)example\.com”),
    re.compile(r”(?i)your[_ -]”),
    re.compile(r”(?i)replace[_ -]”),
    re.compile(r”(?i)placeholder”),
    re.compile(r”(?i)dummy[_ -]”),
    re.compile(r”(?i)process\.env”),
    re.compile(r”(?i)os\.environ”),
    re.compile(r”(?i)env\.[A-Z_]+”),
    re.compile(r”(?i)\$\{[A-Z_][A-Z0-9_]*\}”),
]


def run_git(arguments: list[str]) -> list[str]:
    “””Execute Git safely and return output lines.”””

    result = subprocess.run(
        [“git”, *arguments],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )

    if result.returncode != 0:
        message = result.stderr.strip() or “Git command failed.”
        raise RuntimeError(message)

    return result.stdout.splitlines()


def is_scannable(path: str) -> bool:
    “””Determine whether a tracked file should be inspected.”””

    file_path = Path(path)

    if any(part in EXCLUDED_DIRS for part in file_path.parts):
        return False

    if file_path.name in EXCLUDED_FILES:
        return False

    if file_path.suffix.lower() in {
        “.png”, “.jpg”, “.jpeg”, “.gif”, “.webp”,
        “.ico”, “.pdf”, “.zip”, “.gz”, “.tar”,
        “.woff”, “.woff2”, “.ttf”, “.otf”,
        “.mp3”, “.mp4”, “.mov”, “.sqlite”,
        “.db”, “.exe”, “.dll”, “.so”, “.bin”,
    }:
        return False

    return (
        file_path.suffix.lower() in TEXT_EXTENSIONS
        or file_path.name in SPECIAL_TEXT_FILES
        or file_path.name.startswith(“.env”)
    )


def is_safe_line(line: str) -> bool:
    “””Ignore common environment-variable references and placeholders.”””

    return any(pattern.search(line) for pattern in SAFE_LINE_PATTERNS)


def scan_file(relative_path: str) -> list[Finding]:
    “””Scan one tracked file.”””

    path = ROOT / relative_path

    if not path.is_file():
        return []

    try:
        if path.stat().st_size > MAX_FILE_SIZE:
            return []

        content = path.read_text(
            encoding=“utf-8”,
            errors=“replace”,
        )

    except (OSError, UnicodeError) as error:
        print(
            f”WARNING: Could not read {relative_path}: {error}”,
            file=sys.stderr,
        )
        return []

    findings: list[Finding] = []

    for line_number, line in enumerate(content.splitlines(), start=1):
        if is_safe_line(line):
            continue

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

    return findings


def main() -> int:
    print(“=“ * 68)
    print(“MEDORBITS | REPOSITORY SECURITY SCAN”)
    print(“=“ * 68)

    try:
        tracked_files = run_git(
            [“ls-files”, “—cached”, “—others”, “—exclude-standard”]
        )

    except RuntimeError as error:
        print(f”ERROR: Unable to enumerate repository files: {error}”)
        return 2

    files_to_scan = [
        filename
        for filename in tracked_files
        if is_scannable(filename)
    ]

    print(f”Repository: {ROOT}”)
    print(f”Files selected: {len(files_to_scan)}”)
    print(“Scanning for exposed credentials and private keys...”)
    print(“-“ * 68)

    findings: list[Finding] = []

    for filename in files_to_scan:
        findings.extend(scan_file(filename))

    if findings:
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
        return 1

    print(“No matching secret patterns detected.”)
    print(f”Scanned files: {len(files_to_scan)}”)
    print(“\nRepository security check PASSED.”)
    print(“=“ * 68)

    return 0


if __name__ == “__main__”:
    sys.exit(main())
