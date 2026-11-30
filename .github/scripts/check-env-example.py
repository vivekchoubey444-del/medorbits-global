
#!/usr/bin/env python3
“””
MedOrbits Configuration Secret Validator
Version: 1.0.0

Validates JSON configuration files without treating JSON Schema
property names or security-policy declarations as secret values.

For JSON Schema files, checks values in:
- default
- const
- examples
- enum

For ordinary JSON configuration files, checks values assigned
to secret-like keys and scans string values for known credentials.

Exit codes:
  0 = No findings
  1 = Potential embedded secrets detected
  2 = Invalid input or validation error
“””

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any


VERSION = “1.0.0”

DEFAULT_FILE = Path(“config/env.schema.json”)

SECRET_KEY_PATTERN = re.compile(
    r”(?:^|[_\-.])”
    r”(?:”
    r”SECRET|PASSWORD|PASSWD|TOKEN|API[_-]?KEY|”
    r”PRIVATE[_-]?KEY|CLIENT[_-]?SECRET|”
    r”ACCESS[_-]?KEY|AUTH[_-]?KEY”
    r”)”
    r”(?:$|[_\-.])”,
    re.IGNORECASE,
)

PLACEHOLDER_PATTERN = re.compile(
    r”^(?:”
    r”\$\{[^}]+\}”
    r”|<[^<>]+>”
    r”|your[_-].*”
    r”|replace[_-].*”
    r”|change[_-]?me”
    r”|example(?:[_-].*)?”
    r”|dummy(?:[_-].*)?”
    r”|placeholder(?:[_-].*)?”
    r”|not[_-]?set”
    r”|none”
    r”|null”
    r”)$”,
    re.IGNORECASE,
)

KNOWN_SECRET_PATTERNS = [
    (
        “PEM private key”,
        re.compile(
            r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
        ),
    ),
    (
        “AWS access key”,
        re.compile(r”\b(?:AKIA|ASIA)[A-Z0-9]{16}\b”),
    ),
    (
        “GitHub token”,
        re.compile(
            r”\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b”
        ),
    ),
    (
        “Google API key”,
        re.compile(r”\bAIza[0-9A-Za-z_-]{30,}\b”),
    ),
    (
        “Stripe secret key”,
        re.compile(r”\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b”),
    ),
    (
        “Slack token”,
        re.compile(r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”),
    ),
    (
        “Database connection containing credentials”,
        re.compile(
            r”\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://“
            r”[^/\s:@]+:[^@\s/]+@“,
            re.IGNORECASE,
        ),
    ),
    (
        “JWT-like token”,
        re.compile(
            r”\beyJ[A-Za-z0-9_-]{10,}\.”
            r”[A-Za-z0-9_-]{10,}\.”
            r”[A-Za-z0-9_-]{10,}\b”
        ),
    ),
]

MAX_FILE_SIZE = 2 * 1024 * 1024


def is_placeholder(value: str) -> bool:
    “””Return True for common non-secret placeholder values.”””
    cleaned = value.strip()

    if not cleaned:
        return True

    return bool(PLACEHOLDER_PATTERN.fullmatch(cleaned))


def inspect_string(value: str) -> list[str]:
    “””Return known credential patterns found in a string.”””
    findings = []

    if is_placeholder(value):
        return findings

    for description, pattern in KNOWN_SECRET_PATTERNS:
        if pattern.search(value):
            findings.append(description)

    return findings


def inspect_schema(
    node: Any,
    location: str,
    findings: list[tuple[str, str]],
) -> None:
    “””
    Inspect JSON Schema values without treating property names
    or policy metadata names as populated credentials.
    “””
    if isinstance(node, dict):
        for keyword in (“default”, “const”, “examples”, “enum”):
            if keyword in node:
                inspect_schema_value(
                    node[keyword],
                    f”{location}.{keyword}”,
                    findings,
                )

        for keyword in (“properties”, “patternProperties”, “definitions”, “$defs”):
            definitions = node.get(keyword)

            if isinstance(definitions, dict):
                for name, definition in definitions.items():
                    inspect_schema(
                        definition,
                        f”{location}.{keyword}.{name}”,
                        findings,
                    )

        for keyword in (“items”, “additionalProperties”, “not”, “if”, “then”, “else”):
            child = node.get(keyword)

            if isinstance(child, (dict, list)):
                inspect_schema(
                    child,
                    f”{location}.{keyword}”,
                    findings,
                )

        # Check string-valued schema annotations for recognizable
        # credential patterns, but do not treat policy names as secrets.
        for keyword in (“description”, “title”, “examples”):
            value = node.get(keyword)

            if isinstance(value, str):
                for reason in inspect_string(value):
                    findings.append((f”{location}.{keyword}”, reason))

    elif isinstance(node, list):
        for index, item in enumerate(node):
            inspect_schema(
                item,
                f”{location}[{index}]”,
                findings,
            )


def inspect_schema_value(
    value: Any,
    location: str,
    findings: list[tuple[str, str]],
) -> None:
    “””Inspect actual schema example/default/constant values.”””
    if isinstance(value, str):
        for reason in inspect_string(value):
            findings.append((location, reason))

    elif isinstance(value, list):
        for index, item in enumerate(value):
            inspect_schema_value(
                item,
                f”{location}[{index}]”,
                findings,
            )

    elif isinstance(value, dict):
        for key, item in value.items():
            inspect_schema_value(
                item,
                f”{location}.{key}”,
                findings,
            )


def inspect_configuration(
    node: Any,
    location: str,
    findings: list[tuple[str, str]],
) -> None:
    “””Inspect ordinary JSON configuration values.”””
    if isinstance(node, dict):
        for key, value in node.items():
            current = f”{location}.{key}”

            if isinstance(value, str):
                reasons = inspect_string(value)

                if SECRET_KEY_PATTERN.search(key) and not is_placeholder(value):
                    reasons.append(“Populated sensitive configuration field”)

                for reason in set(reasons):
                    findings.append((current, reason))

            else:
                inspect_configuration(
                    value,
                    current,
                    findings,
                )

    elif isinstance(node, list):
        for index, item in enumerate(node):
            inspect_configuration(
                item,
                f”{location}[{index}]”,
                findings,
            )

    elif isinstance(node, str):
        for reason in inspect_string(node):
            findings.append((location, reason))


def is_json_schema(data: Any) -> bool:
    “””Identify a JSON Schema document.”””
    if not isinstance(data, dict):
        return False

    return (
        “$schema” in data
        or (
            “properties” in data
            and data.get(“type”) == “object”
        )
    )


def validate_file(
    file_path: Path,
    root: Path,
) -> tuple[list[tuple[str, str]], str | None]:
    “””Load and inspect one JSON file safely.”””
    try:
        resolved = file_path.resolve(strict=True)
        resolved.relative_to(root.resolve(strict=True))

        if file_path.is_symlink():
            return [], “Symbolic links are not permitted.”

        if not resolved.is_file():
            return [], “Path is not a regular file.”

        if resolved.stat().st_size > MAX_FILE_SIZE:
            return [], “File exceeds the 2 MiB size limit.”

        raw = resolved.read_bytes()

        if raw.startswith(b”\xef\xbb\xbf”):
            return [], “UTF-8 BOM is not permitted.”

        data = json.loads(raw.decode(“utf-8”))

        findings: list[tuple[str, str]] = []

        if is_json_schema(data):
            inspect_schema(data, “$”, findings)
        else:
            inspect_configuration(data, “$”, findings)

        return findings, None

    except FileNotFoundError:
        return [], “File does not exist.”
    except UnicodeDecodeError:
        return [], “File is not valid UTF-8.”
    except json.JSONDecodeError as error:
        return [], f”Invalid JSON at line {error.lineno}, column {error.colno}.”
    except (OSError, ValueError) as error:
        return [], str(error)


def main() -> int:
    parser = argparse.ArgumentParser(
        description=“Detect embedded secrets in MedOrbits JSON configuration.”
    )

    parser.add_argument(
        “files”,
        nargs=“*”,
        type=Path,
        help=“JSON files to inspect. Defaults to config/env.schema.json.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    root = Path.cwd().resolve()
    files = args.files or [DEFAULT_FILE]

    failed = False

    for file_path in files:
        findings, error = validate_file(file_path, root)

        if error:
            print(f”ERROR: {file_path}: {error}”)
            failed = True
            continue

        if findings:
            failed = True

            for location, reason in findings:
                print(f”FAIL: {file_path}: {location}: {reason}”)

        else:
            print(f”PASS: {file_path}: no embedded secrets detected”)

    if failed:
        print(
            “\nConfiguration validation failed. “
            “Inspect the reported locations without publishing secret values.”
        )
        return 1

    print(“\nMedOrbits configuration secret validation passed.”)
    return 0


if __name__ == “__main__”:
    sys.exit(main())
