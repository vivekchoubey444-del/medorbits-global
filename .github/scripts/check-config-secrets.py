
#!/usr/bin/env python3
“””
MedOrbits JSON Configuration Secret Validator
Version: 1.0.0

Checks JSON configuration files for embedded credentials.

JSON Schema property declarations are not treated as secret values.
Sensitive defaults, constants, examples, and recognizable tokens
are checked.

Exit codes:
    0 = No findings
    1 = Potential embedded secrets found
    2 = Invalid input or scanner error
“””

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path


VERSION = “1.0.0”

SENSITIVE_NAME = re.compile(
    r”(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|PRIVATE_KEY|”
    r”CLIENT_SECRET|ACCESS_KEY|WEBHOOK_SECRET)”,
    re.IGNORECASE,
)

TOKEN_PATTERNS = [
    (“AWS access key”, re.compile(r”\b(?:AKIA|ASIA)[A-Z0-9]{16}\b”)),
    (
        “GitHub token”,
        re.compile(
            r”\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|”
            r”github_pat_[A-Za-z0-9_]{20,})\b”
        ),
    ),
    (“Google API key”, re.compile(r”\bAIza[0-9A-Za-z_-]{30,}\b”)),
    (
        “Stripe secret key”,
        re.compile(r”\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b”),
    ),
    (“Slack token”, re.compile(r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”)),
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
    value = value.strip().strip(“\”’”).strip()
    lowered = value.lower()

    if lowered in PLACEHOLDERS:
        return True

    if lowered.startswith(“${“) and lowered.endswith(“}”):
        return True

    if lowered.startswith(“<“) and lowered.endswith(“>”):
        return True

    if lowered.startswith(“your_”) or lowered.startswith(“your-“):
        return True

    if lowered.startswith(“replace_”) or lowered.startswith(“replace-“):
        return True

    if lowered.startswith(“example_”) or lowered.startswith(“example-“):
        return True

    return False


def inspect_string(
    value: str,
    location: str,
    findings: list[str],
) -> None:
    for description, pattern in TOKEN_PATTERNS:
        if pattern.search(value):
            findings.append(f”{location}: {description}”)


def inspect_json(
    node,
    location: str,
    findings: list[str],
    sensitive_context: bool = False,
) -> None:
    if isinstance(node, dict):
        for key, value in node.items():
            current = f”{location}.{key}”

            if key in {“default”, “const”, “examples”}:
                if sensitive_context:
                    values = value if isinstance(value, list) else [value]

                    for index, item in enumerate(values):
                        if isinstance(item, str) and not is_placeholder(item):
                            findings.append(
                                f”{current}[{index}]: populated sensitive “
                                “schema value”
                            )

                        if isinstance(item, str):
                            inspect_string(
                                item,
                                f”{current}[{index}]”,
                                findings,
                            )

                elif isinstance(value, str):
                    inspect_string(value, current, findings)

                elif isinstance(value, list):
                    for index, item in enumerate(value):
                        if isinstance(item, str):
                            inspect_string(
                                item,
                                f”{current}[{index}]”,
                                findings,
                            )

                continue

            child_sensitive = (
                sensitive_context
                or bool(SENSITIVE_NAME.search(key))
            )

            if isinstance(value, (dict, list)):
                inspect_json(
                    value,
                    current,
                    findings,
                    child_sensitive,
                )

            elif isinstance(value, str):
                inspect_string(value, current, findings)

            # Boolean and numeric policy settings are not credentials.

    elif isinstance(node, list):
        for index, value in enumerate(node):
            inspect_json(
                value,
                f”{location}[{index}]”,
                findings,
                sensitive_context,
            )


def validate_file(path: Path, max_bytes: int) -> list[str]:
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

    findings = []
    inspect_json(parsed, “$”, findings)

    return sorted(set(findings))


def main() -> int:
    parser = argparse.ArgumentParser(
        description=“Scan JSON configuration for embedded secrets.”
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
        default=5 * 1024 * 1024,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=VERSION,
    )

    args = parser.parse_args()

    if args.max_file_size <= 0:
        print(“ERROR: Maximum file size must be positive.”)
        return 2

    files = args.files or [Path(“config/env.schema.json”)]

    if not files:
        print(“ERROR: No input files supplied.”)
        return 2

    failures = 0
    errors = 0

    print(“MedOrbits Configuration Secret Validation”)
    print(f”Version: {VERSION}”)
    print(“-“ * 55)

    for path in files:
        try:
            findings = validate_file(path, args.max_file_size)

            if findings:
                failures += len(findings)

                for finding in findings:
                    print(f”FAIL: {path}: {finding}”)
            else:
                print(f”PASS: {path}”)

        except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as error:
            errors += 1
            print(f”ERROR: {path}: {error}”)

    print(“-“ * 55)
    print(f”Potential findings: {failures}”)
    print(f”File errors: {errors}”)

    if errors:
        return 2

    if failures:
        print(“FAIL: Potential embedded secrets detected.”)
        return 1

    print(“PASS: No embedded secrets detected.”)
    return 0


if __name__ == “__main__”:
    sys.exit(main())
