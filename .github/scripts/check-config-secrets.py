
#!/usr/bin/env python3
“””
MedOrbits Configuration Secret Scanner
======================================

File:
    .github/scripts/check-config-secrets.py

Purpose:
    Detect accidentally committed credentials, API keys, private keys,
    passwords, tokens and other sensitive configuration values.

Features:
    - Git-tracked and non-ignored untracked file discovery.
    - Optional environment JSON Schema validation.
    - Secret-pattern detection.
    - High-entropy credential detection for sensitive assignments.
    - Placeholder and example-value filtering.
    - Symlink rejection.
    - Binary-file and oversized-file protection.
    - No secret values printed in terminal output.
    - CI-compatible exit codes.

Exit codes:
    0 - No findings.
    1 - Secret findings or validation errors.
    2 - Invalid command-line arguments.

Python:
    >= 3.10
“””

from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys

from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


VERSION = “1.0.0”

MAX_FILE_SIZE = 1_048_576
MAX_SCHEMA_SIZE = 1_048_576

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “dist”,
    “build”,
    “coverage”,
    “.next”,
    “.nuxt”,
}

EXCLUDED_FILE_NAMES = {
    “package-lock.json”,
    “npm-shrinkwrap.json”,
}

PLACEHOLDER_VALUES = {
    “”,
    “none”,
    “null”,
    “undefined”,
    “changeme”,
    “change-me”,
    “replace-me”,
    “your-secret”,
    “your-secret-here”,
    “your-api-key”,
    “your_api_key”,
    “example”,
    “example-value”,
    “example_secret”,
    “placeholder”,
    “redacted”,
    “xxxxxxxx”,
    “********”,
    “test”,
    “testing”,
    “dummy”,
    “fake”,
}

PLACEHOLDER_PREFIXES = (
    “your_”,
    “your-“,
    “replace_”,
    “replace-“,
    “example_”,
    “example-“,
    “placeholder”,
    “<your”,
    “${“,
    “{{“,
)

SENSITIVE_NAME_RE = re.compile(
    r”””
    (?ix)
    \b
    (
        (?:api|access|auth|client|private|secret|signing|encryption)
        [_-]?
        (?:key|token|secret|password|credential)
        |
        password
        |
        passwd
        |
        pwd
        |
        client[_-]?secret
        |
        access[_-]?token
        |
        refresh[_-]?token
        |
        auth[_-]?token
        |
        private[_-]?key
        |
        secret[_-]?key
        |
        database[_-]?url
        |
        db[_-]?url
        |
        connection[_-]?string
        |
        aws[_-]?(?:access[_-]?key|secret[_-]?key)
        |
        stripe[_-]?secret[_-]?key
        |
        jwt[_-]?secret
        |
        session[_-]?secret
    )
    \b
    “””
)

ASSIGNMENT_RE = re.compile(
    r”””
    (?ix)
    [“’]?
    (?P<name>
        [A-Z0-9_]*?
        (?:
            SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|ACCESS_KEY|
            PRIVATE_KEY|CLIENT_SECRET|DATABASE_URL|DB_URL|
            JWT_SECRET|SESSION_SECRET|CREDENTIAL
        )
        [A-Z0-9_]*
    )
    [“’]?
    \s*[:=]\s*
    [“’]?
    (?P<value>[^\s”’`,;]+)
    “””
)

SECRET_PATTERNS = {
    “AWS_ACCESS_KEY”: re.compile(r”\bAKIA[0-9A-Z]{16}\b”),
    “GITHUB_TOKEN”: re.compile(
        r”\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b”
    ),
    “GITLAB_TOKEN”: re.compile(r”\bglpat-[A-Za-z0-9_-]{20,}\b”),
    “SLACK_TOKEN”: re.compile(
        r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”
    ),
    “STRIPE_SECRET”: re.compile(
        r”\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b”
    ),
    “GOOGLE_API_KEY”: re.compile(r”\bAIza[0-9A-Za-z_-]{30,}\b”),
    “PRIVATE_KEY”: re.compile(
        r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
    ),
    “JWT”: re.compile(
        r”\beyJ[A-Za-z0-9_-]{10,}\.”
        r”[A-Za-z0-9_-]{10,}\.”
        r”[A-Za-z0-9_-]{10,}\b”
    ),
    “GENERIC_BEARER”: re.compile(
        r”(?i)\bBearer\s+[A-Za-z0-9._~+/=-]{24,}”
    ),
}


@dataclass(frozen=True)
class Finding:
    path: str
    line: int
    rule: str


def report_error(message: str) -> None:
    print(f”[ERROR] {message}”, file=sys.stderr)


def report_info(message: str) -> None:
    print(f”[INFO] {message}”)


def is_placeholder(value: str) -> bool:
    normalized = value.strip().strip(“\”’”).lower()

    if normalized in PLACEHOLDER_VALUES:
        return True

    if normalized.startswith(PLACEHOLDER_PREFIXES):
        return True

    if re.fullmatch(r”[xX*._-]{4,}”, normalized):
        return True

    return False


def entropy(value: str) -> float:
    if not value:
        return 0.0

    counts = Counter(value)
    length = len(value)

    return -sum(
        (count / length) * math.log2(count / length)
        for count in counts.values()
    )


def looks_like_sensitive_assignment(line: str) -> bool:
    return bool(SENSITIVE_NAME_RE.search(line))


def is_probably_binary(data: bytes) -> bool:
    return b”\x00” in data


def validate_schema(schema_path: Path) -> bool:
    “””
    Validate the basic structure of the supplied JSON Schema.

    This checks schema integrity and environment-variable definitions.
    It does not perform full JSON Schema validation.
    “””

    if not schema_path.exists():
        report_error(f”Schema file does not exist: {schema_path}”)
        return False

    if schema_path.is_symlink():
        report_error(“Schema file must not be a symbolic link.”)
        return False

    try:
        if schema_path.stat().st_size > MAX_SCHEMA_SIZE:
            report_error(“Schema exceeds the maximum permitted size.”)
            return False

        raw = schema_path.read_text(encoding=“utf-8”)

        if raw.startswith(“\ufeff”):
            report_error(“Schema contains a UTF-8 BOM.”)
            return False

        def reject_duplicate_keys(pairs):
            result = {}

            for key, value in pairs:
                if key in result:
                    raise ValueError(
                        f”Duplicate JSON property: {key}”
                    )
                result[key] = value

            return result

        def reject_constant(value):
            raise ValueError(
                f”Invalid JSON constant: {value}”
            )

        schema = json.loads(
            raw,
            object_pairs_hook=reject_duplicate_keys,
            parse_constant=reject_constant,
        )

        if not isinstance(schema, dict):
            raise ValueError(“Schema root must be a JSON object.”)

        properties = schema.get(“properties”)

        if not isinstance(properties, dict):
            raise ValueError(
                “Schema must contain a properties object.”
            )

        required = schema.get(“required”, [])

        if not isinstance(required, list):
            raise ValueError(
                “Schema required must be an array.”
            )

        if not all(isinstance(item, str) for item in required):
            raise ValueError(
                “Schema required entries must be strings.”
            )

        if len(required) != len(set(required)):
            raise ValueError(
                “Schema required contains duplicate entries.”
            )

        undefined = set(required) - set(properties)

        if undefined:
            raise ValueError(
                “Required properties are not defined: “
                + “, “.join(sorted(undefined))
            )

        report_info(
            f”Schema validated: {schema_path}”
        )

        return True

    except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
        report_error(f”Invalid configuration schema: {exc}”)
        return False


def git_file_list(root: Path) -> list[Path] | None:
    “””
    Return tracked and non-ignored untracked files.

    Returns None when Git is unavailable or the directory is not
    a Git repository.
    “””

    try:
        result = subprocess.run(
            [
                “git”,
                “-C”,
                str(root),
                “ls-files”,
                “—cached”,
                “—others”,
                “—exclude-standard”,
                “-z”,
            ],
            check=True,
            capture_output=True,
        )

        paths = []

        for raw_path in result.stdout.split(b”\0”):
            if not raw_path:
                continue

            try:
                relative = raw_path.decode(“utf-8”)
            except UnicodeDecodeError:
                continue

            paths.append(root / relative)

        return paths

    except (OSError, subprocess.CalledProcessError):
        return None


def fallback_file_list(root: Path) -> Iterable[Path]:
    “””
    Filesystem discovery fallback when Git is unavailable.
    “””

    for path in root.rglob(“*”):
        try:
            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            relative = path.relative_to(root)

            if any(
                part in EXCLUDED_DIRECTORIES
                for part in relative.parts
            ):
                continue

            if path.name in EXCLUDED_FILE_NAMES:
                continue

            yield path

        except OSError:
            continue


def discover_files(root: Path) -> list[Path]:
    git_paths = git_file_list(root)

    if git_paths is None:
        report_info(
            “Git file discovery unavailable; using filesystem discovery.”
        )
        candidates = list(fallback_file_list(root))
    else:
        candidates = git_paths

    selected = []
    seen = set()

    for path in candidates:
        try:
            relative = path.relative_to(root)

            if not relative.parts:
                continue

            if any(
                part in EXCLUDED_DIRECTORIES
                for part in relative.parts
            ):
                continue

            if path.name in EXCLUDED_FILE_NAMES:
                continue

            if path.is_symlink():
                report_error(
                    f”Symbolic link rejected: {relative.as_posix()}”
                )
                continue

            if not path.is_file():
                continue

            resolved = path.resolve(strict=True)

            if not resolved.is_relative_to(root.resolve()):
                report_error(
                    f”Path escapes repository: {relative.as_posix()}”
                )
                continue

            key = relative.as_posix()

            if key in seen:
                continue

            seen.add(key)
            selected.append(path)

        except (OSError, ValueError):
            continue

    return sorted(selected)


def scan_line(
    relative_path: str,
    line_number: int,
    line: str,
) -> list[Finding]:

    findings = []

    # Avoid reporting obvious comments containing generic examples.
    stripped = line.strip()

    if stripped.startswith((“#”, “//“, “*”)):
        if any(
            marker in stripped.lower()
            for marker in (
                “example”,
                “placeholder”,
                “redacted”,
                “dummy”,
                “sample”,
            )
        ):
            return findings

    # Detect known credential formats.
    for rule, pattern in SECRET_PATTERNS.items():
        if pattern.search(line):
            findings.append(
                Finding(relative_path, line_number, rule)
            )

    # Detect secrets assigned to sensitive variable names.
    match = ASSIGNMENT_RE.search(line)

    if match:
        name = match.group(“name”)
        value = match.group(“value”)

        if not is_placeholder(value):
            if len(value) >= 12:
                findings.append(
                    Finding(
                        relative_path,
                        line_number,
                        “SENSITIVE_ASSIGNMENT”,
                    )
                )

            elif (
                len(value) >= 8
                and entropy(value) >= 3.5
            ):
                findings.append(
                    Finding(
                        relative_path,
                        line_number,
                        “HIGH_ENTROPY_SENSITIVE_VALUE”,
                    )
                )

    # Remove duplicate rules for the same location.
    unique = {
        (item.path, item.line, item.rule): item
        for item in findings
    }

    return list(unique.values())


def scan_file(path: Path, root: Path) -> list[Finding]:
    try:
        if path.is_symlink():
            report_error(
                f”Symbolic link rejected: {path.relative_to(root)}”
            )
            return []

        size = path.stat().st_size

        if size > MAX_FILE_SIZE:
            return []

        raw = path.read_bytes()

        if is_probably_binary(raw):
            return []

        content = raw.decode(“utf-8”)

        relative_path = path.relative_to(root).as_posix()

        findings = []

        for line_number, line in enumerate(
            content.splitlines(),
            start=1,
        ):
            findings.extend(
                scan_line(
                    relative_path,
                    line_number,
                    line,
                )
            )

        return findings

    except UnicodeDecodeError:
        # Non-UTF-8 files are not scanned as text.
        return []

    except OSError as exc:
        report_error(
            f”Could not scan {path}: {exc}”
        )
        return []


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
        “—schema”,
        default=None,
        help=“Optional environment JSON Schema path.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Secret Scanner {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    root = Path(args.root).resolve()

    if not root.exists() or not root.is_dir():
        report_error(“Repository root is not a valid directory.”)
        return 1

    if args.schema:
        schema_path = Path(args.schema)

        if not schema_path.is_absolute():
            schema_path = root / schema_path

        if not validate_schema(schema_path):
            return 1

    report_info(f”Scanning repository: {root}”)

    files = discover_files(root)

    report_info(f”Files selected for scanning: {len(files)}”)

    findings = []

    for path in files:
        findings.extend(
            scan_file(path, root)
        )

    # Stable output and no credential contents.
    findings.sort(
        key=lambda item: (
            item.path,
            item.line,
            item.rule,
        )
    )

    if findings:
        print()
        print(“[FAIL] Potential exposed secrets detected.”)

        for finding in findings:
            print(
                f”  {finding.path}:{finding.line} “
                f”[{finding.rule}]”
            )

        print()
        print(f”[SUMMARY] Findings: {len(findings)}”)
        print(
            “[SECURITY] Secret values were not printed.”
        )

        return 1

    print()
    print(“[PASS] No matching secret patterns detected.”)
    print(f”[SUMMARY] Files scanned: {len(files)}”)

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
