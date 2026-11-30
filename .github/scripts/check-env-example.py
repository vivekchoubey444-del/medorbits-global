
#!/usr/bin/env python3
“””
===============================================================================
MEDORBITS — ENVIRONMENT EXAMPLE VALIDATOR
File: .github/scripts/check-env-example.py
Version: 3.0.0

Purpose:
    Validate environment example files and ensure that required configuration
    variables are documented without exposing real credentials.

Features:
    - Detect missing .env.example files
    - Validate environment variable names
    - Detect duplicate declarations
    - Detect malformed declarations
    - Detect empty values
    - Detect suspicious credential-like values
    - Identify sensitive environment variable names
    - Support safe placeholders and variable interpolation
    - Support quoted and unquoted values
    - Support export KEY=value declarations
    - Validate UTF-8 encoding
    - Detect UTF-8 BOM
    - Configurable required variables
    - Configurable maximum file size
    - Repository path and symlink protection
    - CI-compatible reporting

Requirements:
    Python 3.10 or later.

Usage:
    python .github/scripts/check-env-example.py
    python .github/scripts/check-env-example.py —strict
    python .github/scripts/check-env-example.py —file .env.example
    python .github/scripts/check-env-example.py —require AI_API_KEY
    python .github/scripts/check-env-example.py —max-file-size 1048576
    python .github/scripts/check-env-example.py —version
    python .github/scripts/check-env-example.py —help

Exit codes:
    0 = Validation passed
    1 = Validation errors detected
    2 = Execution or configuration error

Security:
    - Never prints environment variable values.
    - Never modifies environment files.
    - Does not execute shell commands or variable interpolation.
    - Pattern-based checks cannot guarantee detection of every secret.
===============================================================================
“””

from __future__ import annotations

import argparse
import re
import sys

from dataclasses import dataclass, field
from pathlib import Path


# =============================================================================
# CONFIGURATION
# =============================================================================

VERSION = “3.0.0”

ROOT = Path(__file__).resolve().parents[2]

DEFAULT_ENV_FILE = ROOT / “.env.example”

MAX_FILE_SIZE = 1024 * 1024

ENV_NAME_PATTERN = re.compile(
    r”^[A-Za-z_][A-Za-z0-9_]*$”
)

# These variables are expected to exist in the example file.
# Adjust this set to match the actual MedOrbits application.
REQUIRED_VARIABLES = {
    “NODE_ENV”,
    “PORT”,
    “SESSION_SECRET”,
    “DATABASE_URL”,
}

# Variables whose values must not contain real credentials.
SENSITIVE_NAME_PATTERN = re.compile(
    r”(“
    r”SECRET|”
    r”PASSWORD|”
    r”PASSWD|”
    r”API[_-]?KEY|”
    r”ACCESS[_-]?KEY|”
    r”PRIVATE[_-]?KEY|”
    r”CLIENT[_-]?SECRET|”
    r”AUTH[_-]?TOKEN|”
    r”ACCESS[_-]?TOKEN|”
    r”REFRESH[_-]?TOKEN|”
    r”BEARER|”
    r”JWT|”
    r”DATABASE[_-]?URL|”
    r”CONNECTION[_-]?STRING”
    r”)”,
    re.IGNORECASE,
)

PLACEHOLDERS = {
    “”,
    “your_value”,
    “your_value_here”,
    “your_api_key”,
    “your_api_key_here”,
    “your_secret”,
    “your_secret_here”,
    “your_password”,
    “your_password_here”,
    “your_token”,
    “your_token_here”,
    “change_me”,
    “change_this”,
    “changeme”,
    “replace_me”,
    “replace_this”,
    “example”,
    “placeholder”,
    “redacted”,
    “none”,
    “null”,
    “undefined”,
    “xxxxxxxx”,
    “password”,
    “secret”,
    “token”,
    “your_database_url”,
    “your_connection_string”,
}

PLACEHOLDER_PREFIXES = (
    “your_”,
    “replace_”,
    “example_”,
    “placeholder_”,
    “insert_”,
    “change_”,
)

# Recognize documented interpolation without evaluating it.
INTERPOLATION_PATTERN = re.compile(
    r”^\$\{[A-Za-z_][A-Za-z0-9_]*(?::-[^}]*)?\}$”
)

# Detect a value consisting entirely of obvious masking characters.
MASKED_VALUE_PATTERN = re.compile(
    r”^[xX*._-]+$”
)

# Detect common accidental credential formats.
CREDENTIAL_VALUE_PATTERNS = [
    (
        “AWS access key”,
        re.compile(r”\b(?:AKIA|ASIA)[A-Z0-9]{16}\b”),
    ),
    (
        “GitHub access token”,
        re.compile(r”\bgh[pousr]_[A-Za-z0-9_]{20,}\b”),
    ),
    (
        “GitHub classic token”,
        re.compile(r”\bghp_[A-Za-z0-9]{30,}\b”),
    ),
    (
        “Slack token”,
        re.compile(r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”),
    ),
    (
        “Stripe secret key”,
        re.compile(r”\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b”),
    ),
    (
        “Google API key”,
        re.compile(r”\bAIza[0-9A-Za-z_-]{30,}\b”),
    ),
    (
        “PEM private key”,
        re.compile(r”——BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY——“),
    ),
]


# =============================================================================
# DATA MODEL
# =============================================================================

@dataclass
class ValidationResult:
    “””Collect environment validation results.”””

    errors: list[str] = field(default_factory=list)

    warnings: list[str] = field(default_factory=list)

    valid_variables: list[str] = field(default_factory=list)

    @property
    def passed(self) -> bool:
        return not self.errors

    def error(self, message: str) -> None:
        self.errors.append(message)

    def warning(self, message: str) -> None:
        self.warnings.append(message)


@dataclass
class ParsedVariable:
    “””Represent a parsed environment variable.”””

    name: str
    value: str
    line_number: int


# =============================================================================
# PATH SAFETY
# =============================================================================

def validate_repository_path(path: Path) -> Path:
    “””Resolve a path and ensure it remains inside the repository.”””

    root = ROOT.resolve()
    resolved = path.resolve()

    try:
        resolved.relative_to(root)

    except ValueError as exc:
        raise ValueError(
            “Environment file must be inside the repository.”
        ) from exc

    return resolved


# =============================================================================
# PLACEHOLDER VALIDATION
# =============================================================================

def is_placeholder(value: str) -> bool:
    “””Determine whether a value is an obvious safe placeholder.”””

    normalized = value.strip()

    if not normalized:
        return True

    lowered = normalized.lower()

    if lowered in PLACEHOLDERS:
        return True

    if lowered.startswith(PLACEHOLDER_PREFIXES):
        return True

    if MASKED_VALUE_PATTERN.fullmatch(normalized):
        return True

    if INTERPOLATION_PATTERN.fullmatch(normalized):
        return True

    # Common explicit documentation placeholders.
    if (
        normalized.startswith(“<“)
        and normalized.endswith(“>”)
    ):
        return True

    return False


def contains_known_credential(value: str) -> str | None:
    “””
    Detect selected well-known credential formats.

    Returns a category name, never the matched credential.
    “””

    for category, pattern in CREDENTIAL_VALUE_PATTERNS:

        if pattern.search(value):
            return category

    return None


def is_sensitive_variable(name: str) -> bool:
    “””Determine whether a variable name indicates sensitive data.”””

    return bool(
        SENSITIVE_NAME_PATTERN.search(name)
    )


# =============================================================================
# ENVIRONMENT LINE PARSING
# =============================================================================

def strip_inline_comment(value: str) -> str:
    “””
    Remove comments from unquoted values.

    A hash inside a quoted value is preserved.
    A hash preceded by whitespace begins an inline comment.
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

        if character in {“’”, ‘”’}:

            quote = character
            continue

        if (
            character == “#”
            and index > 0
            and value[index - 1].isspace()
        ):
            return value[:index].rstrip()

    return value.rstrip()


def parse_env_line(
    line: str,
    line_number: int,
) -> ParsedVariable | None:
    “””
    Parse a basic KEY=value environment declaration.

    Supported examples:

        NODE_ENV=production
        PORT=3000
        export SESSION_SECRET=your_secret_here
        DATABASE_URL=“postgresql://user:password@localhost/db”
        API_KEY=‘your_api_key_here’
    “””

    stripped = line.strip()

    if not stripped:
        return None

    if stripped.startswith(“#”):
        return None

    if stripped.startswith(“export “):
        stripped = stripped[len(“export “):].strip()

    if “=“ not in stripped:

        raise ValueError(
            f”Line {line_number}: missing ‘=‘ in declaration.”
        )

    name, raw_value = stripped.split(“=“, 1)

    name = name.strip()

    if not ENV_NAME_PATTERN.fullmatch(name):

        raise ValueError(
            f”Line {line_number}: invalid environment variable name.”
        )

    raw_value = raw_value.strip()

    # Handle quoted values.
    if raw_value.startswith((“’”, ‘”’)):

        quote = raw_value[0]

        closing_index = None
        escaped = False

        for index in range(1, len(raw_value)):

            character = raw_value[index]

            if escaped:
                escaped = False
                continue

            if character == “\\”:
                escaped = True
                continue

            if character == quote:
                closing_index = index
                break

        if closing_index is None:

            raise ValueError(
                f”Line {line_number}: unterminated quoted value.”
            )

        value = raw_value[1:closing_index]

        trailing = raw_value[closing_index + 1:].strip()

        if trailing and not trailing.startswith(“#”):

            raise ValueError(
                f”Line {line_number}: unexpected content after quoted value.”
            )

    else:

        value = strip_inline_comment(raw_value).strip()

    return ParsedVariable(
        name=name,
        value=value,
        line_number=line_number,
    )


# =============================================================================
# VALUE VALIDATION
# =============================================================================

def validate_variable_value(
    variable: ParsedVariable,
    result: ValidationResult,
    strict: bool,
) -> None:
    “””Validate one environment variable without exposing its value.”””

    name = variable.name
    value = variable.value
    line = variable.line_number

    if not value:

        result.warning(
            f”Line {line}: {name} has an empty example value.”
        )

        return

    credential_category = contains_known_credential(value)

    if credential_category:

        result.error(
            f”Line {line}: {name} contains a value matching “
            f”a known {credential_category} format. Replace it “
            “with a safe placeholder.”
        )

        return

    if is_sensitive_variable(name):

        if is_placeholder(value):
            return

        message = (
            f”Line {line}: sensitive variable {name} “
            “contains a non-placeholder value.”
        )

        if strict:
            result.error(message)

        else:
            result.warning(
                message + “ Review and replace it if necessary.”
            )

        return

    # Non-sensitive values such as PORT=3000 and NODE_ENV=production
    # are legitimate examples and are not treated as credentials.


# =============================================================================
# FILE VALIDATION
# =============================================================================

def validate_env_file(
    env_file: Path,
    strict: bool = False,
    max_file_size: int = MAX_FILE_SIZE,
    required_variables: set[str] | None = None,
) -> ValidationResult:
    “””Validate an environment example file.”””

    result = ValidationResult()

    required_variables = (
        REQUIRED_VARIABLES
        if required_variables is None
        else required_variables
    )

    # Check the original path before resolving it.
    if env_file.is_symlink():

        result.error(
            “Symbolic links are not supported for environment example files.”
        )

        return result

    try:

        env_file = validate_repository_path(env_file)

    except ValueError as exc:

        result.error(str(exc))
        return result

    if not env_file.exists():

        result.error(
            “Environment example file does not exist.”
        )

        return result

    if not env_file.is_file():

        result.error(
            “Environment path is not a regular file.”
        )

        return result

    try:

        with env_file.open(“rb”) as file:

            content_bytes = file.read(
                max_file_size + 1
            )

        if len(content_bytes) > max_file_size:

            result.error(
                f”Environment file exceeds the maximum “
                f”size of {max_file_size} bytes.”
            )

            return result

        if not content_bytes:

            result.error(
                “Environment example file is empty.”
            )

            return result

        if content_bytes.startswith(b”\xef\xbb\xbf”):

            result.error(
                “UTF-8 BOM detected. Save the file as UTF-8 without BOM.”
            )

            return result

        try:

            content = content_bytes.decode(“utf-8”)

        except UnicodeDecodeError as exc:

            result.error(
                f”Invalid UTF-8 encoding at byte position {exc.start}.”
            )

            return result

    except OSError:

        result.error(
            “Unable to read environment example file.”
        )

        return result

    variables: dict[str, int] = {}

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):

        if not line.strip() or line.lstrip().startswith(“#”):
            continue

        try:

            variable = parse_env_line(
                line,
                line_number,
            )

        except ValueError as exc:

            result.error(str(exc))
            continue

        if variable is None:
            continue

        name = variable.name

        # —————————————————————
        # DUPLICATE VARIABLE VALIDATION
        # —————————————————————

        if name in variables:

            result.error(
                f”Line {line_number}: duplicate variable {name}; “
                f”first declared on line {variables[name]}.”
            )

            continue

        variables[name] = line_number

        # —————————————————————
        # VARIABLE VALUE VALIDATION
        # —————————————————————

        validate_variable_value(
            variable=variable,
            result=result,
            strict=strict,
        )

        result.valid_variables.append(name)

    # -——————————————————————
    # REQUIRED VARIABLE VALIDATION
    # -——————————————————————

    missing = required_variables - set(variables)

    for name in sorted(missing):

        result.error(
            f”Required environment variable is missing: {name}”
        )

    return result


# =============================================================================
# REPORTING
# =============================================================================

def print_report(
    result: ValidationResult,
    env_file: Path,
) -> None:
    “””Display validation results without exposing environment values.”””

    print()
    print(“=“ * 76)
    print(“MEDORBITS ENVIRONMENT EXAMPLE VALIDATION”)
    print(“=“ * 76)

    try:
        display_path = env_file.relative_to(ROOT)

    except ValueError:
        display_path = env_file

    print(f”File: {display_path}”)
    print(f”Variables checked: {len(result.valid_variables)}”)

    if result.warnings:

        print()
        print(“WARNINGS:”)

        for warning in result.warnings:
            print(f”[WARNING] {warning}”)

    if result.errors:

        print()
        print(“ERRORS:”)

        for error in result.errors:
            print(f”[ERROR] {error}”)

    print()
    print(f”Warnings: {len(result.warnings)}”)
    print(f”Errors: {len(result.errors)}”)

    print(“=“ * 76)

    if result.passed:

        print(
            “[SUCCESS] Environment example validation passed.”
        )

    else:

        print(
            f”[FAILED] {len(result.errors)} validation error(s) found.”
        )


# =============================================================================
# ARGUMENT PARSING
# =============================================================================

def parse_args() -> argparse.Namespace:
    “””Parse command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “MedOrbits environment example validator.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—file”,
        type=Path,
        default=DEFAULT_ENV_FILE,
        help=“Environment example file to validate.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=(
            “Reject non-placeholder values in sensitive variables.”
        ),
    )

    parser.add_argument(
        “—require”,
        action=“append”,
        default=[],
        metavar=“VARIABLE”,
        help=(
            “Add a required variable. Can be specified multiple times.”
        ),
    )

    parser.add_argument(
        “—no-default-required”,
        action=“store_true”,
        help=(
            “Do not enforce the built-in required variable list.”
        ),
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=MAX_FILE_SIZE,
        help=“Maximum permitted file size in bytes.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”MedOrbits Env Validator {VERSION}”,
    )

    return parser.parse_args()


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    “””Run environment example validation.”””

    args = parse_args()

    if args.max_file_size <= 0:

        print(
            “[ERROR] Maximum file size must be greater than zero.”,
            file=sys.stderr,
        )

        return 2

    env_file = args.file.expanduser()

    if not env_file.is_absolute():
        env_file = ROOT / env_file

    # Validate the path before any file access.
    try:

        if env_file.is_symlink():
            raise ValueError(
                “Symbolic links are not supported.”
            )

        env_file = validate_repository_path(env_file)

    except (OSError, ValueError) as exc:

        print(
            f”[ERROR] Invalid environment file path: {exc}”,
            file=sys.stderr,
        )

        return 2

    required_variables = (
        set()
        if args.no_default_required
        else set(REQUIRED_VARIABLES)
    )

    for name in args.require:

        if not ENV_NAME_PATTERN.fullmatch(name):

            print(
                f”[ERROR] Invalid required variable name: {name}”,
                file=sys.stderr,
            )

            return 2

        required_variables.add(name)

    print(
        f”[INFO] MedOrbits Env Validator {VERSION}”
    )

    print(
        f”[INFO] Repository: {ROOT}”
    )

    print(
        f”[INFO] File: {env_file}”
    )

    print(
        f”[INFO] Strict mode: {args.strict}”
    )

    print(
        f”[INFO] Required variables: {len(required_variables)}”
    )

    result = validate_env_file(
        env_file=env_file,
        strict=args.strict,
        max_file_size=args.max_file_size,
        required_variables=required_variables,
    )

    print_report(
        result=result,
        env_file=env_file,
    )

    return 0 if result.passed else 1


if __name__ == “__main__”:

    try:

        raise SystemExit(main())

    except KeyboardInterrupt:

        print(
            “\n[ERROR] Validation interrupted.”,
            file=sys.stderr,
        )

        raise SystemExit(2)
