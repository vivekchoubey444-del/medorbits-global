
#!/usr/bin/env python3
"""
MedOrbits Environment Example & JSON Configuration Secret Validator
Version: 1.1.0

Purpose:
    Detect accidentally committed credentials in JSON configuration
    files and environment example files.

Supported formats:
    - JSON
    - .env
    - .env.example
    - .env.sample
    - .env.template

JSON Schema:
    Checks default, const, examples and enum values.
    Does not treat schema property names or policy declarations
    as actual credentials.

Exit codes:
    0 = Validation passed
    1 = Potential embedded secrets detected
    2 = Invalid input or validation error
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any


VERSION = "1.1.0"

DEFAULT_FILE = Path("config/env.schema.json")

MAX_FILE_SIZE = 2 * 1024 * 1024

SECRET_KEY_PATTERN = re.compile(
    r"(?:^|[_\-.])"
    r"(?:SECRET|PASSWORD|PASSWD|TOKEN|API[_-]?KEY|"
    r"PRIVATE[_-]?KEY|CLIENT[_-]?SECRET|"
    r"ACCESS[_-]?KEY|AUTH[_-]?KEY|CREDENTIAL)"
    r"(?:$|[_\-.])",
    re.IGNORECASE,
)

PLACEHOLDER_PATTERN = re.compile(
    r"^(?:"
    r"\$\{[^}]+\}"
    r"|<[^<>]+>"
    r"|your[_-].*"
    r"|replace[_-].*"
    r"|change[_-]?me"
    r"|example(?:[_-].*)?"
    r"|dummy(?:[_-].*)?"
    r"|placeholder(?:[_-].*)?"
    r"|not[_-]?set"
    r"|none"
    r"|null"
    r"|undefined"
    r"|n/?a"
    r")$",
    re.IGNORECASE,
)

KNOWN_SECRET_PATTERNS = [
    (
        "PEM private key",
        re.compile(
            r"----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY----"
        ),
    ),
    (
        "AWS access key",
        re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    ),
    (
        "GitHub token",
        re.compile(
            r"\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|"
            r"github_pat_[A-Za-z0-9_]{20,})\b"
        ),
    ),
    (
        "Google API key",
        re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b"),
    ),
    (
        "Stripe secret key",
        re.compile(r"\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b"),
    ),
    (
        "Slack token",
        re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"),
    ),
    (
        "Database connection containing credentials",
        re.compile(
            r"\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://"
            r"[^/\s:@]+:[^@\s/]+@",
            re.IGNORECASE,
        ),
    ),
    (
        "JWT-like token",
        re.compile(
            r"\beyJ[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\b"
        ),
    ),
]


ENV_ASSIGNMENT_PATTERN = re.compile(
    r"^\s*(?:export\s+)?"
    r"([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*?)\s*$"
)


SCHEMA_VALUE_KEYWORDS = {
    "default",
    "const",
    "examples",
    "enum",
}

SCHEMA_CHILD_KEYWORDS = {
    "properties",
    "patternProperties",
    "definitions",
    "$defs",
    "items",
    "additionalProperties",
    "not",
    "if",
    "then",
    "else",
    "allOf",
    "anyOf",
    "oneOf",
    "contains",
    "propertyNames",
    "dependentSchemas",
}


def is_placeholder(value: str) -> bool:
    """Identify common environment variable placeholders."""

    cleaned = value.strip().strip("\"'").strip()

    if not cleaned:
        return True

    return bool(PLACEHOLDER_PATTERN.fullmatch(cleaned))


def inspect_string(value: str) -> list[str]:
    """Detect known credential formats."""

    if is_placeholder(value):
        return []

    findings = []

    for description, pattern in KNOWN_SECRET_PATTERNS:
        if pattern.search(value):
            findings.append(description)

    return findings


def inspect_schema_value(
    value: Any,
    location: str,
    findings: list[tuple[str, str]],
) -> None:
    """Inspect actual JSON Schema default and example values."""

    if isinstance(value, str):

        for reason in inspect_string(value):
            findings.append((location, reason))

    elif isinstance(value, list):

        for index, item in enumerate(value):
            inspect_schema_value(
                item,
                f"{location}[{index}]",
                findings,
            )

    elif isinstance(value, dict):

        for key, item in value.items():
            inspect_schema_value(
                item,
                f"{location}.{key}",
                findings,
            )


def inspect_schema(
    node: Any,
    location: str,
    findings: list[tuple[str, str]],
) -> None:
    """Inspect JSON Schema without treating property names as secrets."""

    if isinstance(node, dict):

        for keyword in SCHEMA_VALUE_KEYWORDS:

            if keyword in node:

                inspect_schema_value(
                    node[keyword],
                    f"{location}.{keyword}",
                    findings,
                )

        for keyword, value in node.items():

            if keyword in SCHEMA_VALUE_KEYWORDS:
                continue

            if keyword in SCHEMA_CHILD_KEYWORDS:

                if isinstance(value, (dict, list)):

                    inspect_schema(
                        value,
                        f"{location}.{keyword}",
                        findings,
                    )

            elif isinstance(value, str):

                # Schema annotations are scanned only for recognizable
                # credential formats, not for sensitive field names.
                for reason in inspect_string(value):

                    findings.append(
                        (f"{location}.{keyword}", reason)
                    )

    elif isinstance(node, list):

        for index, item in enumerate(node):

            inspect_schema(
                item,
                f"{location}[{index}]",
                findings,
            )


def inspect_configuration(
    node: Any,
    location: str,
    findings: list[tuple[str, str]],
    sensitive_context: bool = False,
) -> None:
    """Inspect ordinary JSON configuration values."""

    if isinstance(node, dict):

        for key, value in node.items():

            current = f"{location}.{key}"

            sensitive = (
                sensitive_context
                or bool(SECRET_KEY_PATTERN.search(key))
            )

            if isinstance(value, str):

                reasons = inspect_string(value)

                if sensitive and not is_placeholder(value):

                    reasons.append(
                        "Populated sensitive configuration field"
                    )

                for reason in sorted(set(reasons)):

                    findings.append((current, reason))

            else:

                inspect_configuration(
                    value,
                    current,
                    findings,
                    sensitive,
                )

    elif isinstance(node, list):

        for index, item in enumerate(node):

            inspect_configuration(
                item,
                f"{location}[{index}]",
                findings,
                sensitive_context,
            )

    elif isinstance(node, str):

        for reason in inspect_string(node):

            findings.append((location, reason))


def is_json_schema(data: Any) -> bool:
    """Determine whether a document represents JSON Schema."""

    if not isinstance(data, dict):
        return False

    return (
        "$schema" in data
        or (
            data.get("type") == "object"
            and isinstance(data.get("properties"), dict)
        )
    )


def clean_env_value(value: str) -> str:
    """Remove comments and surrounding quotes from env values."""

    value = value.strip()

    if not value:
        return ""

    if value.startswith(("\"", "'")):

        quote = value[0]

        if value.endswith(quote) and len(value) >= 2:
            return value[1:-1].strip()

        return value

    if " #" in value:
        value = value.split(" #", 1)[0]

    return value.strip()


def inspect_env_file(
    content: str,
    findings: list[tuple[str, str]],
) -> None:
    """Inspect .env files without printing credential contents."""

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):

        stripped = line.strip()

        if not stripped or stripped.startswith("#"):
            continue

        match = ENV_ASSIGNMENT_PATTERN.match(line)

        if not match:
            continue

        key, raw_value = match.groups()

        value = clean_env_value(raw_value)

        if not value or is_placeholder(value):
            continue

        reasons = inspect_string(value)

        if SECRET_KEY_PATTERN.search(key):

            reasons.append(
                "Populated sensitive environment variable"
            )

        for reason in sorted(set(reasons)):

            findings.append(
                (f"line {line_number} ({key})", reason)
            )


def validate_file(
    file_path: Path,
    root: Path,
) -> tuple[list[tuple[str, str]], str | None]:

    """Safely validate a JSON or environment example file."""

    try:

        if file_path.is_symlink():
            return [], "Symbolic links are not permitted."

        resolved = file_path.resolve(strict=True)

        resolved.relative_to(root.resolve(strict=True))

        if not resolved.is_file():
            return [], "Path is not a regular file."

        if resolved.stat().st_size > MAX_FILE_SIZE:
            return [], "File exceeds the 2 MiB size limit."

        raw = resolved.read_bytes()

        if raw.startswith(b"\xef\xbb\xbf"):
            return [], "UTF-8 BOM is not permitted."

        content = raw.decode("utf-8")

        findings: list[tuple[str, str]] = []

        suffix = file_path.suffix.lower()
        filename = file_path.name.lower()

        is_env_file = (
            filename.startswith(".env")
            or suffix == ".env"
        )

        if is_env_file:

            inspect_env_file(
                content,
                findings,
            )

        elif suffix == ".json":

            data = json.loads(content)

            if is_json_schema(data):

                inspect_schema(
                    data,
                    "$",
                    findings,
                )

            else:

                inspect_configuration(
                    data,
                    "$",
                    findings,
                )

        else:

            return [], (
                "Unsupported file type. "
                "Supported formats: JSON and .env files."
            )

        return sorted(set(findings)), None

    except FileNotFoundError:

        return [], "File does not exist."

    except UnicodeDecodeError:

        return [], "File is not valid UTF-8."

    except json.JSONDecodeError as error:

        return [], (
            f"Invalid JSON at line {error.lineno}, "
            f"column {error.colno}."
        )

    except (OSError, ValueError) as error:

        return [], str(error)


def main() -> int:
    global MAX_FILE_SIZE

    parser = argparse.ArgumentParser(
        description=(
            "MedOrbits environment example and "
            "JSON configuration secret validator."
        )
    )

    parser.add_argument(
        "files",
        nargs="*",
        type=Path,
        help="Files to inspect.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    parser.add_argument(
        "--max-file-size",
        type=int,
        default=MAX_FILE_SIZE,
        help="Maximum allowed file size in bytes.",
    )

    args = parser.parse_args()

    if args.max_file_size <= 0:

        print(
            "ERROR: Maximum file size must be positive.",
            file=sys.stderr,
        )

        return 2

    MAX_FILE_SIZE = args.max_file_size

    root = Path.cwd().resolve()

    files = args.files or [DEFAULT_FILE]

    failures = 0
    errors = 0

    print("=" * 65)
    print("MEDORBITS ENVIRONMENT EXAMPLE VALIDATOR")
    print(f"Version: {VERSION}")
    print("=" * 65)

    for file_path in files:

        findings, error = validate_file(
            file_path,
            root,
        )

        if error:

            errors += 1

            print(
                f"ERROR: {file_path}: {error}"
            )

            continue

        if findings:

            failures += len(findings)

            for location, reason in findings:

                print(
                    f"FAIL: {file_path}: "
                    f"{location}: {reason}"
                )

        else:

            print(
                f"PASS: {file_path}: "
                "no embedded secrets detected"
            )

    print("=" * 65)
    print(f"Potential findings: {failures}")
    print(f"File errors: {errors}")

    if errors:
        print("ERROR: Validation incomplete.")
        return 2

    if failures:
        print("FAIL: Potential embedded secrets detected.")
        return 1

    print("SUCCESS: MedOrbits validation passed.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
