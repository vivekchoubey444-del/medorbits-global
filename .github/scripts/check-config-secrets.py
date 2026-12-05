
#!/usr/bin/env python3
“””
MedOrbits JSON Configuration Secret Validator
Version: 1.1.0

Purpose:
    Detect potential hardcoded credentials and secrets in JSON
    configuration files, including JSON Schema defaults.

Checks:
    - AWS access keys
    - GitHub personal access tokens
    - Google API keys
    - Stripe secret keys
    - Slack tokens
    - PEM private keys
    - Database URLs containing credentials
    - JWT tokens
    - Populated sensitive defaults and constants
    - Sensitive example values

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


VERSION = “1.1.0”
DEFAULT_MAX_BYTES = 5 * 1024 * 1024

SENSITIVE_NAME = re.compile(
    r”(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|PRIVATE_KEY|”
    r”CLIENT_SECRET|ACCESS_KEY|AUTHORIZATION|CREDENTIAL)”,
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
    “placeholder”,
    “example”,
    “dummy”,
    “replace_me”,
    “your_secret_here”,
    “your_api_key_here”,
    “your_password_here”,
    “your_token_here”,
    “not_set”,
    “not-configured”,
}


def is_placeholder(value: str) -> bool:
    “””Return True for recognizable non-secret placeholder values.”””

    normalized = value.strip().strip(“\”’”).strip()
    lowered = normalized.lower()

    if lowered in PLACEHOLDERS:
        return True

    if lowered.startswith(“${“) and lowered.endswith(“}”):
        return True

    if lowered.startswith(“<“) and lowered.endswith(“>”):
        return True

    if lowered.startswith((“your_”, “your-“)):
        return True

    if lowered.startswith((“replace_”, “replace-“)):
        return True

    if lowered.startswith((“example_”, “example-“)):
        return True

    return False


def inspect_string(
    value: str,
    location: str,
    findings: list[str],
) -> None:
    “””Inspect string values for recognizable credential patterns.”””

    for description, pattern in TOKEN_PATTERNS:
        if pattern.search(value):
            findings.append(f”{location}: {description}”)


def inspect_json(
    node: Any,
    location: str,
    findings: list[str],
    sensitive_context: bool = False,
) -> None:
    “””Recursively inspect JSON values and nested schema definitions.”””

    if isinstance(node, dict):

        for key, value in node.items():

            current = f”{location}.{key}”

            child_sensitive = (
                sensitive_context
                or bool(SENSITIVE_NAME.search(key))
            )

            # JSON Schema values that may contain actual credentials.
            if key in {“default”, “const”, “examples”}:

                values = value if isinstance(value, list) else [value]

                for index, item in enumerate(values):

                    item_location = f”{current}[{index}]”

                    if isinstance(item, str):

                        inspect_string(
                            item,
                            item_location,
                            findings,
                        )

                        if (
                            child_sensitive
                            and not is_placeholder(item)
                        ):
                            findings.append(
                                f”{item_location}: populated sensitive “
                                “schema value”
                            )

                    elif isinstance(item, (dict, list)):

                        inspect_json(
                            item,
                            item_location,
                            findings,
                            child_sensitive,
                        )

                continue

            if isinstance(value, (dict, list)):

                inspect_json(
                    value,
                    current,
                    findings,
                    child_sensitive,
                )

            elif isinstance(value, str):

                inspect_string(
                    value,
                    current,
                    findings,
                )

                if (
                    child_sensitive
                    and not is_placeholder(value)
                ):
                    # Avoid treating environment-variable references
                    # as actual hardcoded credentials.
                    findings.append(
                        f”{current}: populated sensitive value”
                    )

            # Numeric and boolean policy values are not credentials.

    elif isinstance(node, list):

        for index, value in enumerate(node):

            inspect_json(
                value,
                f”{location}[{index}]”,
                findings,
                sensitive_context,
            )


def validate_file(
    path: Path,
    max_bytes: int,
) -> list[str]:
    “””Validate one JSON file and return potential secret findings.”””

    if path.is_symlink():
        raise ValueError(“Symbolic links are not accepted”)

    resolved = path.resolve(strict=True)

    if not resolved.is_file():
        raise ValueError(“Path is not a regular file”)

    if resolved.stat().st_size > max_bytes:
        raise ValueError(“File exceeds configured size limit”)

    raw = resolved.read_bytes()

    if raw.startswith(b”\xef\xbb\xbf”):
        raise ValueError(“UTF-8 BOM is not allowed”)

    content = raw.decode(“utf-8”)

    parsed = json.loads(content)

    findings: list[str] = []

    inspect_json(
        parsed,
        “$”,
        findings,
    )

    return sorted(set(findings))


def parse_arguments() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “Scan JSON configuration files for embedded secrets.”
        )
    )

    parser.add_argument(
        “files”,
        nargs=“*”,
        type=Path,
        help=“JSON files to inspect.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_BYTES,
        help=“Maximum file size in bytes.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=VERSION,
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

    files = args.files or [
        Path(“config/env.schema.json”)
    ]

    failures = 0
    errors = 0

    print(“MedOrbits Configuration Secret Validation”)
    print(f”Version: {VERSION}”)
    print(“-“ * 60)

    for path in files:

        try:

            findings = validate_file(
                path,
                args.max_file_size,
            )

            if findings:

                failures += len(findings)

                for finding in findings:

                    print(
                        f”FAIL: {path}: {finding}”
                    )

            else:

                print(f”PASS: {path}”)

        except (
            OSError,
            UnicodeError,
            json.JSONDecodeError,
            ValueError,
            RecursionError,
        ) as error:

            errors += 1

            print(
                f”ERROR: {path}: {error}”,
                file=sys.stderr,
            )

    print(“-“ * 60)
    print(f”Potential findings: {failures}”)
    print(f”File errors: {errors}”)

    if errors:
        print(“ERROR: Configuration validation incomplete.”)
        return 2

    if failures:
        print(“FAIL: Potential embedded secrets detected.”)
        return 1

    print(“PASS: No embedded secrets detected.”)

    return 0


if __name__ == “__main__”:
    sys.exit(main())
