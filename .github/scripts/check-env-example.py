
#!/usr/bin/env python3
“””
MedOrbits Environment Example Validator
=======================================

File:
    .github/scripts/check-env-example.py

Purpose:
    Validate .env.example files against config/env.schema.json.

Checks:
    - Environment example file discovery.
    - Required variable presence.
    - Duplicate variable detection.
    - Variable-name validation.
    - Empty and malformed assignments.
    - Unsafe credential values.
    - Placeholder value requirements.
    - Schema property consistency.
    - Symbolic-link rejection.
    - UTF-8 and file-size validation.
    - CI-compatible exit codes.

Important:
    This script validates environment examples only.
    It does not load or modify real environment files.
    It never prints environment values.

Python:
    >= 3.10

Usage:
    python .github/scripts/check-env-example.py

    python .github/scripts/check-env-example.py \
        —schema config/env.schema.json

    python .github/scripts/check-env-example.py \
        —root . \
        —schema config/env.schema.json \
        —strict
“””

from __future__ import annotations

import argparse
import json
import re
import sys

from dataclasses import dataclass
from pathlib import Path
from typing import Any


VERSION = “1.0.0”

DEFAULT_SCHEMA = “config/env.schema.json”

MAX_FILE_SIZE = 1_048_576

MAX_SCHEMA_SIZE = 1_048_576

ENV_FILENAME = “.env.example”

ENV_FILENAMES = {
    “.env.example”,
    “.env.sample”,
    “.env.template”,
}

EXCLUDED_DIRECTORIES = {
    “.git”,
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

VARIABLE_NAME_RE = re.compile(
    r”^[A-Za-z_][A-Za-z0-9_]*$”
)

ASSIGNMENT_RE = re.compile(
    r”^\s*(?:export\s+)?”
    r”(?P<name>[A-Za-z_][A-Za-z0-9_]*)”
    r”\s*=\s*(?P<value>.*)$”
)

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

SECRET_PATTERNS = {
    “AWS_ACCESS_KEY”: re.compile(
        r”\bAKIA[0-9A-Z]{16}\b”
    ),
    “GITHUB_TOKEN”: re.compile(
        r”\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|”
        r”github_pat_[A-Za-z0-9_]{20,})\b”
    ),
    “GITLAB_TOKEN”: re.compile(
        r”\bglpat-[A-Za-z0-9_-]{20,}\b”
    ),
    “SLACK_TOKEN”: re.compile(
        r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”
    ),
    “STRIPE_SECRET”: re.compile(
        r”\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b”
    ),
    “GOOGLE_API_KEY”: re.compile(
        r”\bAIza[0-9A-Za-z_-]{30,}\b”
    ),
    “PRIVATE_KEY”: re.compile(
        r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
    ),
    “JWT”: re.compile(
        r”\beyJ[A-Za-z0-9_-]{10,}\.”
        r”[A-Za-z0-9_-]{10,}\.”
        r”[A-Za-z0-9_-]{10,}\b”
    ),
}


@dataclass(frozen=True)
class Issue:
    path: str
    line: int
    code: str
    message: str


@dataclass
class EnvFile:
    path: Path
    variables: dict[str, int]


def info(message: str) -> None:
    print(f”[INFO] {message}”)


def warning(message: str) -> None:
    print(f”[WARN] {message}”)


def error(message: str) -> None:
    print(f”[ERROR] {message}”, file=sys.stderr)


def is_placeholder(value: str) -> bool:
    normalized = value.strip().strip(“\”’”).lower()

    if normalized in PLACEHOLDER_VALUES:
        return True

    if normalized.startswith(PLACEHOLDER_PREFIXES):
        return True

    if re.fullmatch(r”[xX*._-]{4,}”, normalized):
        return True

    return False


def is_sensitive_name(name: str) -> bool:
    normalized = name.lower()

    indicators = (
        “password”,
        “passwd”,
        “secret”,
        “token”,
        “private_key”,
        “private-key”,
        “api_key”,
        “api-key”,
        “access_key”,
        “access-key”,
        “credential”,
        “jwt”,
        “database_url”,
        “db_url”,
        “session_key”,
    )

    return any(item in normalized for item in indicators)


def strip_inline_comment(value: str) -> str:
    “””
    Remove comments outside quoted values.

    Supports:
        VALUE=abc # comment
        VALUE=“abc # not a comment”
    “””

    quote = None
    escaped = False

    for index, character in enumerate(value):
        if escaped:
            escaped = False
            continue

        if character == “\\”:
            escaped = True
            continue

        if quote:
            if character == quote:
                quote = None
            continue

        if character in (“’”, ‘”’):
            quote = character
            continue

        if character == “#” and (
            index == 0 or value[index - 1].isspace()
        ):
            return value[:index].rstrip()

    return value.strip()


def parse_env_file(
    path: Path,
    root: Path,
) -> tuple[EnvFile | None, list[Issue]]:

    issues: list[Issue] = []

    relative = path.relative_to(root).as_posix()

    if path.is_symlink():
        issues.append(
            Issue(
                relative,
                0,
                “SYMLINK”,
                “Environment example must not be a symbolic link.”,
            )
        )
        return None, issues

    try:
        if path.stat().st_size > MAX_FILE_SIZE:
            issues.append(
                Issue(
                    relative,
                    0,
                    “FILE_TOO_LARGE”,
                    “Environment example exceeds the permitted size.”,
                )
            )
            return None, issues

        raw = path.read_bytes()

        if b”\x00” in raw:
            issues.append(
                Issue(
                    relative,
                    0,
                    “BINARY_FILE”,
                    “Environment example contains binary data.”,
                )
            )
            return None, issues

        content = raw.decode(“utf-8”)

        if content.startswith(“\ufeff”):
            issues.append(
                Issue(
                    relative,
                    1,
                    “UTF8_BOM”,
                    “Remove the UTF-8 byte-order mark.”,
                )
            )

            content = content.lstrip(“\ufeff”)

    except UnicodeDecodeError:
        issues.append(
            Issue(
                relative,
                0,
                “INVALID_ENCODING”,
                “Environment example must use UTF-8 encoding.”,
            )
        )
        return None, issues

    except OSError:
        issues.append(
            Issue(
                relative,
                0,
                “READ_ERROR”,
                “Environment example could not be read.”,
            )
        )
        return None, issues

    variables: dict[str, int] = {}

    for line_number, original_line in enumerate(
        content.splitlines(),
        start=1,
    ):
        stripped = original_line.strip()

        if not stripped or stripped.startswith(“#”):
            continue

        if stripped.startswith(“export “):
            stripped = stripped[len(“export “):]

        match = ASSIGNMENT_RE.match(stripped)

        if not match:
            issues.append(
                Issue(
                    relative,
                    line_number,
                    “INVALID_ASSIGNMENT”,
                    “Expected a valid KEY=value assignment.”,
                )
            )
            continue

        name = match.group(“name”)
        value = strip_inline_comment(
            match.group(“value”)
        )

        if not VARIABLE_NAME_RE.fullmatch(name):
            issues.append(
                Issue(
                    relative,
                    line_number,
                    “INVALID_VARIABLE_NAME”,
                    “Environment variable name is invalid.”,
                )
            )
            continue

        if name in variables:
            issues.append(
                Issue(
                    relative,
                    line_number,
                    “DUPLICATE_VARIABLE”,
                    f”Variable {name} is defined more than once.”,
                )
            )
            continue

        variables[name] = line_number

        # Example files must not contain actual credential values.
        if is_sensitive_name(name):
            if value and not is_placeholder(value):
                issues.append(
                    Issue(
                        relative,
                        line_number,
                        “NON_PLACEHOLDER_SECRET”,
                        f”Sensitive variable {name} must use a placeholder.”,
                    )
                )

        for rule, pattern in SECRET_PATTERNS.items():
            if pattern.search(value):
                issues.append(
                    Issue(
                        relative,
                        line_number,
                        rule,
                        “A credential-like value was detected.”,
                    )
                )

    return EnvFile(path, variables), issues


def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:

    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON property: {key}”
            )

        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    raise ValueError(
        f”Invalid JSON constant: {value}”
    )


def load_schema(
    schema_path: Path,
) -> tuple[dict[str, Any] | None, list[str]]:

    issues = []

    if not schema_path.exists():
        return None, [
            f”Schema file not found: {schema_path}”
        ]

    if schema_path.is_symlink():
        return None, [
            “Schema file must not be a symbolic link.”
        ]

    try:
        if schema_path.stat().st_size > MAX_SCHEMA_SIZE:
            return None, [
                “Schema file exceeds the permitted size.”
            ]

        raw = schema_path.read_text(
            encoding=“utf-8”
        )

        if raw.startswith(“\ufeff”):
            return None, [
                “Schema file contains a UTF-8 BOM.”
            ]

        schema = json.loads(
            raw,
            object_pairs_hook=reject_duplicate_json_keys,
            parse_constant=reject_json_constant,
        )

        if not isinstance(schema, dict):
            return None, [
                “Schema root must be a JSON object.”
            ]

        properties = schema.get(“properties”)

        if not isinstance(properties, dict):
            return None, [
                “Schema must define a properties object.”
            ]

        required = schema.get(“required”, [])

        if not isinstance(required, list):
            return None, [
                “Schema required must be an array.”
            ]

        if not all(
            isinstance(name, str)
            for name in required
        ):
            return None, [
                “Schema required entries must be strings.”
            ]

        if len(required) != len(set(required)):
            return None, [
                “Schema required contains duplicate entries.”
            ]

        undefined = set(required) - set(properties)

        if undefined:
            return None, [
                “Required properties are missing from properties: “
                + “, “.join(sorted(undefined))
            ]

        return schema, issues

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        ValueError,
    ) as exc:
        return None, [
            f”Invalid schema: {exc}”
        ]


def discover_env_examples(root: Path) -> list[Path]:
    found = []

    for path in root.rglob(“*”):
        try:
            relative = path.relative_to(root)

            if any(
                part in EXCLUDED_DIRECTORIES
                for part in relative.parts
            ):
                continue

            if path.name not in ENV_FILENAMES:
                continue

            if path.is_symlink():
                found.append(path)
                continue

            if path.is_file():
                found.append(path)

        except (OSError, ValueError):
            continue

    return sorted(found)


def validate_schema_variables(
    env_file: EnvFile,
    schema: dict[str, Any],
    strict: bool,
) -> list[Issue]:

    issues = []

    relative = env_file.path.as_posix()

    properties = schema.get(“properties”, {})
    required = schema.get(“required”, [])

    expected = set(properties)
    actual = set(env_file.variables)

    missing = set(required) - actual

    for name in sorted(missing):
        issues.append(
            Issue(
                relative,
                0,
                “MISSING_REQUIRED_VARIABLE”,
                f”Required variable {name} is missing.”,
            )
        )

    unknown = actual - expected

    for name in sorted(unknown):
        issues.append(
            Issue(
                relative,
                env_file.variables[name],
                “UNKNOWN_VARIABLE”,
                f”Variable {name} is not defined in the schema.”,
            )
        )

    if strict:
        for name in sorted(expected - actual):
            if name in required:
                continue

            issues.append(
                Issue(
                    relative,
                    0,
                    “MISSING_OPTIONAL_VARIABLE”,
                    f”Optional schema variable {name} is absent.”,
                )
            )

    return issues


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Validate MedOrbits .env.example files “
            “against the environment schema.”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—schema”,
        default=DEFAULT_SCHEMA,
        help=“Environment JSON Schema path.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=(
            “Require all schema properties to appear “
            “in each environment example.”
        ),
    )

    parser.add_argument(
        “—allow-no-examples”,
        action=“store_true”,
        help=“Do not fail if no environment examples are found.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Environment Validator {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    root = Path(args.root).resolve()

    if not root.is_dir():
        error(“Repository root is not a valid directory.”)
        return 1

    schema_path = Path(args.schema)

    if not schema_path.is_absolute():
        schema_path = root / schema_path

    schema, schema_errors = load_schema(schema_path)

    if schema_errors:
        for message in schema_errors:
            error(message)

        return 1

    info(
        f”Schema loaded: {schema_path.relative_to(root) if schema_path.is_relative_to(root) else schema_path}”
    )

    examples = discover_env_examples(root)

    if not examples:
        message = “No environment example files were found.”

        if args.allow_no_examples:
            warning(message)
            return 0

        error(message)
        return 1

    info(f”Environment examples found: {len(examples)}”)

    all_issues: list[Issue] = []

    for path in examples:
        parsed, issues = parse_env_file(
            path,
            root,
        )

        all_issues.extend(issues)

        if parsed is not None:
            all_issues.extend(
                validate_schema_variables(
                    parsed,
                    schema,
                    args.strict,
                )
            )

    all_issues.sort(
        key=lambda issue: (
            issue.path,
            issue.line,
            issue.code,
        )
    )

    print()

    if all_issues:
        print(“[FAIL] Environment example validation failed.”)

        for issue in all_issues:
            location = (
                f”{issue.path}:{issue.line}”
                if issue.line
                else issue.path
            )

            print(
                f”[FAIL] {location} “
                f”[{issue.code}] {issue.message}”
            )

        print()
        print(f”[SUMMARY] Issues: {len(all_issues)}”)
        print(
            “[SECURITY] Environment values were not printed.”
        )

        return 1

    print(
        “[PASS] All environment example files passed validation.”
    )

    print(
        f”[SUMMARY] Files checked: {len(examples)}”
    )

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
