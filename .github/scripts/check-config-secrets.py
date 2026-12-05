#!/usr/bin/env python3
"""
MedOrbits JSON Configuration Secret Validator
Version: 1.2.1

Detects likely hardcoded credentials in JSON configuration and JSON Schema
files. Secret values are never printed.

Exit codes:
    0 = No findings
    1 = Potential embedded secrets detected
    2 = Invalid input or scanner error
"""

from __future__ import annotations

import argparse
import json
import os
import re
import stat
import sys
from pathlib import Path
from typing import Any

VERSION = "1.2.1"
DEFAULT_MAX_BYTES = 5 * 1024 * 1024

SENSITIVE_NAME = re.compile(
    r"(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|APIKEY|"
    r"PRIVATE_KEY|PRIVATEKEY|CLIENT_SECRET|ACCESS_KEY|"
    r"AUTHORIZATION|CREDENTIAL|WEBHOOK_SECRET)",
    re.IGNORECASE,
)

TOKEN_PATTERNS = [
    ("AWS access key", re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b")),
    (
        "GitHub token",
        re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b"),
    ),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b")),
    ("Stripe secret key", re.compile(r"\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b")),
    ("Slack token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b")),
    (
        "PEM private key",
        re.compile(r"----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY----"),
    ),
    (
        "Database URL with credentials",
        re.compile(
            r"\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://"
            r"[^/\s:@]+:[^@\s/]+@",
            re.IGNORECASE,
        ),
    ),
    (
        "JWT token",
        re.compile(
            r"\beyJ[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\b"
        ),
    ),
]

PLACEHOLDERS = {
    "",
    "null",
    "none",
    "undefined",
    "changeme",
    "change_me",
    "change-this",
    "placeholder",
    "example",
    "dummy",
    "replace_me",
    "replace-with-your-secret",
    "your_secret_here",
    "your_api_key_here",
    "your_password_here",
    "your_token_here",
    "not_set",
    "not-configured",
    "not_configured",
}

SCHEMA_CONTAINER_KEYS = {
    "properties",
    "patternProperties",
    "definitions",
    "$defs",
}
SCHEMA_VALUE_KEYS = {"default", "const", "examples"}


class ValidationError(Exception):
    """Raised when a JSON file cannot be safely validated."""


def is_placeholder(value: str) -> bool:
    """Return True for recognizable placeholders and environment references."""
    normalized = value.strip().strip("\"'").strip()
    lowered = normalized.lower()

    if lowered in PLACEHOLDERS:
        return True
    if lowered.startswith("${") and lowered.endswith("}"):
        return True
    if lowered.startswith("$env:"):
        return True
    if lowered.startswith("<") and lowered.endswith(">"):
        return True
    if lowered.startswith(("your_", "your-")):
        return True
    if lowered.startswith(("replace_", "replace-")):
        return True
    if lowered.startswith(("example_", "example-")):
        return True
    if lowered.startswith(("insert_", "insert-")):
        return True
    return False


def is_sensitive_name(name: str) -> bool:
    return bool(SENSITIVE_NAME.search(name))


def inspect_string(value: str, location: str, findings: list[str]) -> None:
    """Inspect a string for known credential formats."""
    for description, pattern in TOKEN_PATTERNS:
        if pattern.search(value):
            findings.append(f"{location}: {description}")


def inspect_json(
    node: Any,
    location: str,
    findings: list[str],
    sensitive_context: bool = False,
    schema_mode: bool = False,
    depth: int = 0,
) -> None:
    """Recursively inspect JSON data while preserving schema property context."""
    if depth > 200:
        raise RecursionError("JSON nesting exceeds the supported depth.")

    if isinstance(node, dict):
        for key, value in node.items():
            current = f"{location}.{key}"
            child_sensitive = sensitive_context or is_sensitive_name(str(key))

            if schema_mode and key in SCHEMA_CONTAINER_KEYS:
                if isinstance(value, dict):
                    for property_name, property_schema in value.items():
                        inspect_json(
                            property_schema,
                            f"{current}.{property_name}",
                            findings,
                            sensitive_context=is_sensitive_name(str(property_name)),
                            schema_mode=True,
                            depth=depth + 1,
                        )
                elif isinstance(value, list):
                    inspect_json(
                        value, current, findings, schema_mode=True, depth=depth + 1
                    )
                continue

            if schema_mode and key in SCHEMA_VALUE_KEYS:
                values = value if isinstance(value, list) else [value]
                for index, item in enumerate(values):
                    item_location = f"{current}[{index}]"
                    if isinstance(item, str):
                        inspect_string(item, item_location, findings)
                        if child_sensitive and item.strip() and not is_placeholder(item):
                            findings.append(
                                f"{item_location}: populated sensitive schema value"
                            )
                    elif isinstance(item, (dict, list)):
                        inspect_json(
                            item,
                            item_location,
                            findings,
                            sensitive_context=child_sensitive,
                            schema_mode=True,
                            depth=depth + 1,
                        )
                continue

            if isinstance(value, (dict, list)):
                inspect_json(
                    value,
                    current,
                    findings,
                    sensitive_context=child_sensitive,
                    schema_mode=schema_mode,
                    depth=depth + 1,
                )
            elif isinstance(value, str):
                inspect_string(value, current, findings)
                if (
                    not schema_mode
                    and child_sensitive
                    and value.strip()
                    and not is_placeholder(value)
                ):
                    findings.append(
                        f"{current}: populated sensitive configuration value"
                    )

    elif isinstance(node, list):
        for index, value in enumerate(node):
            inspect_json(
                value,
                f"{location}[{index}]",
                findings,
                sensitive_context=sensitive_context,
                schema_mode=schema_mode,
                depth=depth + 1,
            )
    elif isinstance(node, str):
        inspect_string(node, location, findings)
        if (
            sensitive_context
            and not schema_mode
            and node.strip()
            and not is_placeholder(node)
        ):
            findings.append(f"{location}: populated sensitive configuration value")


def read_regular_file_no_symlink(path: Path, max_bytes: int) -> bytes:
    """Read a regular file, rejecting a final-component symlink where supported."""
    flags = os.O_RDONLY
    if hasattr(os, "O_BINARY"):
        flags |= os.O_BINARY
    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    try:
        fd = os.open(path, flags)
    except OSError as exc:
        raise ValidationError(f"Unable to safely open input file: {exc}") from exc

    try:
        file_stat = os.fstat(fd)
        if not stat.S_ISREG(file_stat.st_mode):
            raise ValidationError("Input path is not a regular file.")
        if file_stat.st_size > max_bytes:
            raise ValidationError("File exceeds configured size limit.")

        chunks: list[bytes] = []
        total = 0
        while True:
            chunk = os.read(fd, min(1024 * 1024, max_bytes + 1 - total))
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise ValidationError("File exceeds configured size limit.")
            chunks.append(chunk)
        return b"".join(chunks)
    finally:
        os.close(fd)


def validate_file(path: Path, max_bytes: int) -> list[str]:
    """Validate one JSON file and return sanitized findings."""
    try:
        if path.is_symlink():
            raise ValidationError("Symbolic-link input files are not accepted.")

        raw = read_regular_file_no_symlink(path, max_bytes)

        if raw.startswith(b"\xef\xbb\xbf"):
            raise ValidationError("UTF-8 BOM is not allowed.")

        try:
            content = raw.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValidationError("Invalid UTF-8 encoding.") from exc

        try:
            parsed = json.loads(content)
        except json.JSONDecodeError as exc:
            raise ValidationError(
                f"Invalid JSON at line {exc.lineno}, column {exc.colno}."
            ) from exc

        is_schema = (
            isinstance(parsed, dict)
            and (
                "$schema" in parsed
                or "$defs" in parsed
                or "definitions" in parsed
                or (
                    "properties" in parsed
                    and isinstance(parsed.get("properties"), dict)
                )
            )
        )

        findings: list[str] = []
        inspect_json(parsed, "$", findings, schema_mode=is_schema)
        return sorted(set(findings))

    except RecursionError as exc:
        raise ValidationError(
            "JSON nesting exceeds the supported recursion depth."
        ) from exc


def collect_json_files(paths: list[Path], recursive: bool) -> list[Path]:
    """Collect explicit JSON files and JSON files inside directories."""
    collected: list[Path] = []

    for path in paths:
        if path.is_symlink():
            raise ValidationError(f"Symbolic-link input is not accepted: {path}")
        if not path.exists():
            raise ValidationError(f"Input does not exist: {path}")

        if path.is_file():
            if path.suffix.lower() != ".json":
                raise ValidationError(f"Input is not a JSON file: {path}")
            collected.append(path)
        elif path.is_dir():
            iterator = path.rglob("*.json") if recursive else path.glob("*.json")
            for candidate in iterator:
                if candidate.is_symlink():
                    continue
                if candidate.is_file():
                    collected.append(candidate)
        else:
            raise ValidationError(f"Unsupported input type: {path}")

    unique = {str(path.absolute()): path for path in collected}
    return sorted(unique.values(), key=lambda item: str(item))


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Scan JSON configuration files for embedded secrets."
    )
    parser.add_argument(
        "paths",
        nargs="*",
        type=Path,
        help="JSON files or directories. Defaults to config/env.schema.json.",
    )
    parser.add_argument(
        "--recursive",
        action="store_true",
        help="Recursively inspect JSON files inside directories.",
    )
    parser.add_argument(
        "--max-file-size",
        type=int,
        default=DEFAULT_MAX_BYTES,
        help="Maximum permitted file size in bytes.",
    )
    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    if args.max_file_size <= 0:
        print("ERROR: Maximum file size must be positive.", file=sys.stderr)
        return 2

    input_paths = args.paths or [Path("config/env.schema.json")]

    try:
        files = collect_json_files(input_paths, args.recursive)
    except (OSError, ValidationError) as error:
        print(f"ERROR: Input collection failed: {error}", file=sys.stderr)
        return 2

    if not files:
        print("ERROR: No JSON files were found.", file=sys.stderr)
        return 2

    findings_count = 0
    errors_count = 0
    scanned_count = 0

    print("MedOrbits JSON Configuration Secret Validator")
    print(f"Version: {VERSION}")
    print("-" * 60)

    for path in files:
        try:
            findings = validate_file(path, args.max_file_size)
            scanned_count += 1

            if findings:
                findings_count += len(findings)
                for finding in findings:
                    print(f"FAIL: {path}: {finding}")
            else:
                print(f"PASS: {path}")

        except (OSError, ValidationError) as error:
            errors_count += 1
            print(f"ERROR: {path}: {error}", file=sys.stderr)

    print("-" * 60)
    print(f"Files scanned: {scanned_count}")
    print(f"Potential findings: {findings_count}")
    print(f"File errors: {errors_count}")

    if errors_count:
        print("ERROR: Configuration validation incomplete.")
        return 2
    if findings_count:
        print("FAIL: Potential embedded secrets detected.")
        print("Review affected files and rotate genuine exposed credentials.")
        return 1

    print("PASS: No potential embedded secrets detected.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
