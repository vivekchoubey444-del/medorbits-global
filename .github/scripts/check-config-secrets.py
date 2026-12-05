
#!/usr/bin/env python3
“””
MedOrbits JSON Configuration Secret Validator
Version: 1.2.0

Purpose:
    Detect potential hardcoded credentials and secrets in JSON
    configuration files and JSON Schema definitions.

Checks:
    - AWS access keys
    - GitHub personal access tokens
    - Google API keys
    - Stripe secret keys
    - Slack tokens
    - PEM private keys
    - Database URLs containing credentials
    - JWT tokens
    - Populated sensitive configuration values
    - JSON Schema default, const and example values
    - Sensitive values in nested configuration objects

Security:
    - Never prints detected secret values.
    - Rejects symbolic-link input files.
    - Enforces a configurable file-size limit.
    - Rejects UTF-8 BOM and invalid UTF-8.
    - Handles malformed JSON and excessive recursion.
    - Supports multiple input files.
    - Supports recursive directory scanning.

Exit codes:
    0 = No findings
    1 = Potential embedded secrets detected
    2 = Invalid input or scanner error
“””

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any


VERSION = “1.2.0”
DEFAULT_MAX_BYTES = 5 * 1024 * 1024

SENSITIVE_NAME = re.compile(
    r”(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|APIKEY|”
    r”PRIVATE_KEY|PRIVATEKEY|CLIENT_SECRET|ACCESS_KEY|”
    r”AUTHORIZATION|CREDENTIAL|WEBHOOK_SECRET)”,
    re.IGNORECASE,
)

TOKEN_PATTERNS = [
    (
        “AWS access key”,
        re.compile(r”\b(?:AKIA|ASIA)[A-Z0-9]{16}\b”),
    ),
    (
        “GitHub token”,
        re.compile(
            r”\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|”
            r”github_pat_[A-Za-z0-9_]{20,})\b”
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
        “PEM private key”,
        re.compile(
            r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
        ),
    ),
    (
        “Database URL with credentials”,
        re.compile(
            r”\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://“
            r”[^/\s:@]+:[^@\s/]+@“,
            re.IGNORECASE,
        ),
    ),
    (
        “JWT token”,
        re.compile(
            r”\beyJ[A-Za-z0-9_-]{10,}\.”
            r”[A-Za-z0-9_-]{10,}\.”
            r”[A-Za-z0-9_-]{10,}\b”
        ),
    ),
]

PLACEHOLDERS = {
    “”,
    “null”,
    “none”,
    “undefined”,
    “changeme”,
    “change_me”,
    “change-this”,
    “placeholder”,
    “example”,
    “dummy”,
    “replace_me”,
    “replace-with-your-secret”,
    “your_secret_here”,
    “your_api_key_here”,
    “your_password_here”,
    “your_token_here”,
    “not_set”,
    “not-configured”,
    “not_configured”,
}

SCHEMA_CONTAINER_KEYS = {
    “properties”,
    “patternProperties”,
    “definitions”,
    “$defs”,
}

SCHEMA_VALUE_KEYS = {
    “default”,
    “const”,
    “examples”,
}


class ValidationError(Exception):
    “””Raised when a JSON file cannot be safely validated.”””


def is_placeholder(value: str) -> bool:
    “””Identify recognizable non-secret placeholder values.”””

    normalized = value.strip().strip(“\”’”).strip()
    lowered = normalized.lower()

    if lowered in PLACEHOLDERS:
        return True

    if lowered.startswith(“${“) and lowered.endswith(“}”):
        return True

    if lowered.startswith(“$env:”):
        return True

    if lowered.startswith(“<“) and lowered.endswith(“>”):
        return True

    if lowered.startswith((“your_”, “your-“)):
        return True

    if lowered.startswith((“replace_”, “replace-“)):
        return True

    if lowered.startswith((“example_”, “example-“)):
        return True

    if lowered.startswith((“insert_”, “insert-“)):
        return True

    return False


def is_sensitive_name(name: str) -> bool:
    “””Check whether a property name indicates sensitive information.”””

    return bool(SENSITIVE_NAME.search(name))


def inspect_string(
    value: str,
    location: str,
    findings: list[str],
) -> None:
    “””Inspect a string for recognizable credential patterns.”””

    for description, pattern in TOKEN_PATTERNS:
        if pattern.search(value):
            findings.append(f”{location}: {description}”)


def inspect_sensitive_value(
    value: Any,
    location: str,
    findings: list[str],
) -> None:
    “””
    Inspect an actual sensitive value.

    Environment references and recognizable placeholders are not
    treated as populated credentials.
    “””

    if isinstance(value, str):
        inspect_string(value, location, findings)

        if value.strip() and not is_placeholder(value):
            findings.append(
                f”{location}: populated sensitive configuration value”
            )

    elif isinstance(value, (dict, list)):
        inspect_json(
            value,
            location,
            findings,
            sensitive_context=True,
            schema_mode=False,
        )


def inspect_json(
    node: Any,
    location: str,
    findings: list[str],
    sensitive_context: bool = False,
    schema_mode: bool = False,
) -> None:
    “””
    Recursively inspect JSON values.

    Normal configuration:
        Populated values beneath sensitive property names are reported.

    JSON Schema:
        Schema metadata is not treated as a credential.
        Sensitive defaults, constants and examples are inspected.
        Token patterns are checked throughout all string values.
    “””

    if isinstance(node, dict):

        for key, value in node.items():

            current = f”{location}.{key}”

            child_sensitive = (
                sensitive_context or is_sensitive_name(key)
            )

            # Inspect JSON Schema property definitions.
            if key in SCHEMA_CONTAINER_KEYS:

                if isinstance(value, dict):
                    for property_name, property_schema in value.items():

                        property_location = (
                            f”{current}.{property_name}”
                        )

                        inspect_json(
                            property_schema,
                            property_location,
                            findings,
                            sensitive_context=is_sensitive_name(
                                property_name
                            ),
                            schema_mode=True,
                        )

                elif isinstance(value, list):
                    inspect_json(
                        value,
                        current,
                        findings,
                        schema_mode=True,
                    )

                continue

            # Inspect schema defaults, constants and examples.
            if schema_mode and key in SCHEMA_VALUE_KEYS:

                values = (
                    value if isinstance(value, list) else [value]
                )

                for index, item in enumerate(values):

                    item_location = f”{current}[{index}]”

                    if isinstance(item, str):

                        inspect_string(
                            item,
                            item_location,
                            findings,
                        )

                        if child_sensitive and not is_placeholder(item):
                            findings.append(
                                f”{item_location}: populated sensitive “
                                “schema value”
                            )

                    elif isinstance(item, (dict, list)):

                        inspect_json(
                            item,
                            item_location,
                            findings,
                            sensitive_context=child_sensitive,
                            schema_mode=True,
                        )

                continue

            # Schema metadata must not be treated as a secret.
            if schema_mode:

                if isinstance(value, (dict, list)):
                    inspect_json(
                        value,
                        current,
                        findings,
                        sensitive_context=child_sensitive,
                        schema_mode=True,
                    )

                elif isinstance(value, str):
                    inspect_string(
                        value,
                        current,
                        findings,
                    )

                continue

            # Normal JSON configuration values.
            if isinstance(value, (dict, list)):

                inspect_json(
                    value,
                    current,
                    findings,
                    sensitive_context=child_sensitive,
                    schema_mode=False,
                )

            elif isinstance(value, str):

                inspect_string(
                    value,
                    current,
                    findings,
                )

                if child_sensitive and not is_placeholder(value):
                    findings.append(
                        f”{current}: populated sensitive configuration value”
                    )

    elif isinstance(node, list):

        for index, value in enumerate(node):

            inspect_json(
                value,
                f”{location}[{index}]”,
                findings,
                sensitive_context=sensitive_context,
                schema_mode=schema_mode,
            )

    elif isinstance(node, str):

        inspect_string(
            node,
            location,
            findings,
        )

        if (
            sensitive_context
            and not schema_mode
            and not is_placeholder(node)
        ):
            findings.append(
                f”{location}: populated sensitive configuration value”
            )


def validate_file(
    path: Path,
    max_bytes: int,
) -> list[str]:
    “””Validate one JSON file without following a final symlink.”””

    try:
        if path.is_symlink():
            raise ValidationError(
                “Symbolic-link input files are not accepted.”
            )

        resolved = path.resolve(strict=True)

        if not resolved.is_file():
            raise ValidationError(
                “Input path is not a regular file.”
            )

        if resolved.stat().st_size > max_bytes:
            raise ValidationError(
                “File exceeds configured size limit.”
            )

        raw = resolved.read_bytes()

        if raw.startswith(b”\xef\xbb\xbf”):
            raise ValidationError(
                “UTF-8 BOM is not allowed.”
            )

        try:
            content = raw.decode(“utf-8”)
        except UnicodeDecodeError as exc:
            raise ValidationError(
                “Invalid UTF-8 encoding.”
            ) from exc

        try:
            parsed = json.loads(content)
        except json.JSONDecodeError as exc:
            raise ValidationError(
                f”Invalid JSON at line {exc.lineno}, “
                f”column {exc.colno}.”
            ) from exc

        findings: list[str] = []

        # A JSON Schema is recognized by its standard schema markers.
        is_schema = (
            isinstance(parsed, dict)
            and (
                “$schema” in parsed
                or “$defs” in parsed
                or “definitions” in parsed
                or (
                    “properties” in parsed
                    and isinstance(parsed.get(“properties”), dict)
                )
            )
        )

        inspect_json(
            parsed,
            “$”,
            findings,
            schema_mode=is_schema,
        )

        return sorted(set(findings))

    except RecursionError as exc:
        raise ValidationError(
            “JSON nesting exceeds the supported recursion depth.”
        ) from exc


def collect_json_files(
    paths: list[Path],
    recursive: bool,
) -> list[Path]:
    “””Collect JSON files from explicit files and directories.”””

    collected: list[Path] = []

    for path in paths:

        if path.is_symlink():
            raise ValidationError(
                f”Symbolic-link input is not accepted: {path}”
            )

        if not path.exists():
            raise ValidationError(
                f”Input does not exist: {path}”
            )

        if path.is_file():
            if path.suffix.lower() != “.json”:
                raise ValidationError(
                    f”Input is not a JSON file: {path}”
                )

            collected.append(path)
            continue

        if path.is_dir():

            iterator = (
                path.rglob(“*.json”)
                if recursive
                else path.glob(“*.json”)
            )

            for candidate in iterator:

                if candidate.is_symlink():
                    continue

                collected.append(candidate)

            continue

        raise ValidationError(
            f”Unsupported input type: {path}”
        )

    unique = {
        str(path.absolute()): path
        for path in collected
    }

    return sorted(unique.values(), key=lambda item: str(item))


def parse_arguments() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “Scan JSON configuration files for embedded secrets.”
        )
    )

    parser.add_argument(
        “paths”,
        nargs=“*”,
        type=Path,
        help=(
            “JSON files or directories to inspect. “
            “Defaults to config/env.schema.json.”
        ),
    )

    parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Recursively inspect JSON files inside directories.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_BYTES,
        help=“Maximum permitted file size in bytes.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:

    args = parse_arguments()

    if args.max_file_size <= 0:
        print(
            “ERROR: Maximum file size must be positive.”,
            file=sys.stderr,
        )
        return 2

    input_paths = args.paths or [
        Path(“config/env.schema.json”)
    ]

    try:
        files = collect_json_files(
            input_paths,
            args.recursive,
        )

    except (OSError, ValidationError) as error:
        print(
            f”ERROR: Input collection failed: {error}”,
            file=sys.stderr,
        )
        return 2

    if not files:
        print(
            “ERROR: No JSON files were found.”,
            file=sys.stderr,
        )
        return 2

    findings_count = 0
    errors_count = 0
    scanned_count = 0

    print(“MedOrbits JSON Configuration Secret Validator”)
    print(f”Version: {VERSION}”)
    print(“-“ * 60)

    for path in files:

        try:
            findings = validate_file(
                path,
                args.max_file_size,
            )

            scanned_count += 1

            if findings:

                findings_count += len(findings)

                for finding in findings:
                    print(f”FAIL: {path}: {finding}”)

            else:
                print(f”PASS: {path}”)

        except (
            OSError,
            ValidationError,
        ) as error:

            errors_count += 1

            print(
                f”ERROR: {path}: {error}”,
                file=sys.stderr,
            )

    print(“-“ * 60)
    print(f”Files scanned: {scanned_count}”)
    print(f”Potential findings: {findings_count}”)
    print(f”File errors: {errors_count}”)

    if errors_count:
        print(
            “ERROR: Configuration validation incomplete.”
        )
        return 2

    if findings_count:
        print(
            “FAIL: Potential embedded secrets detected.”
        )
        print(
            “Review affected files and rotate genuine exposed credentials.”
        )
        return 1

    print(
        “PASS: No potential embedded secrets detected.”
    )

    return 0


if __name__ == “__main__”:
    sys.exit(main())
