
#!/usr/bin/env bash

# =============================================================================
# MedOrbits -- Configuration Validation
# File: /Validate_Configuration.sh
# Project version: 3.0.0
# Configuration revision: 3.2.0
#
# Purpose:
#   1. Validate YAML syntax.
#   2. Detect duplicate YAML mapping keys.
#   3. Validate repository configuration files.
#   4. Report exact file, line and column of failures.
#   5. Produce a machine-readable validation summary.
#
# Requirements:
#   Bash >= 4
#   Python >= 3.12
#   PyYAML >= 6.0
#
# Security:
#   - Read-only operation.
#   - No dependency installation.
#   - No network access.
#   - No file modification.
#   - No database operations.
#   - No Git operations.
#   - No execution of repository scripts.
# =============================================================================

set -Eeuo pipefail

IFS=$'\n\t'
umask 077

# -----------------------------------------------------------------------------
# 01. CONSTANTS
# -----------------------------------------------------------------------------

readonly SCRIPT_VERSION="3.2.0"

readonly ROOT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

readonly EXCLUDED_DIRS=(
    ".git"
    "node_modules"
    ".venv"
    "venv"
    "__pycache__"
    "dist"
    "build"
    ".next"
    ".pytest_cache"
    ".mypy_cache"
    ".ruff_cache"
    "coverage"
)

readonly REQUIRED_PYTHON_MAJOR=3
readonly REQUIRED_PYTHON_MINOR=12

# -----------------------------------------------------------------------------
# 02. TERMINAL COLORS
# -----------------------------------------------------------------------------

if [[ -t 1 ]]; then
    GREEN=$'\033[0;32m'
    RED=$'\033[0;31m'
    YELLOW=$'\033[1;33m'
    BLUE=$'\033[0;34m'
    CYAN=$'\033[0;36m'
    RESET=$'\033[0m'
else
    GREEN=""
    RED=""
    YELLOW=""
    BLUE=""
    CYAN=""
    RESET=""
fi

# -----------------------------------------------------------------------------
# 03. COUNTERS
# -----------------------------------------------------------------------------

PASS_COUNT=0
FAIL_COUNT=0
CHECKED_COUNT=0
WARNING_COUNT=0

# -----------------------------------------------------------------------------
# 04. LOGGING
# -----------------------------------------------------------------------------

info() {
    printf '%s[INFO]%s %s\n' "$CYAN" "$RESET" "$*"
}

success() {
    printf '%s[PASS]%s %s\n' "$GREEN" "$RESET" "$*"
}

warning() {
    printf '%s[WARNING]%s %s\n' "$YELLOW" "$RESET" "$*" >&2
}

error() {
    printf '%s[ERROR]%s %s\n' "$RED" "$RESET" "$*" >&2
}

# -----------------------------------------------------------------------------
# 05. HEADER
# -----------------------------------------------------------------------------

printf '\n%s\n' "=================================================="
printf '%s\n' "       MEDORBITS CONFIGURATION VALIDATION"
printf '%s\n' "=================================================="

printf 'Repository: %s\n' "$ROOT_DIR"
printf 'Validator: %s\n' "$SCRIPT_VERSION"
printf 'Mode: READ-ONLY\n'
printf 'Network access: DISABLED\n'
printf 'Dependency installation: DISABLED\n'

printf '\n'

cd -- "$ROOT_DIR" ||
    {
        error "Unable to enter repository root."
        exit 1
    }

# -----------------------------------------------------------------------------
# 06. PYTHON REQUIREMENT
# -----------------------------------------------------------------------------

if ! command -v python3 >/dev/null 2>&1; then
    error "Python 3 is not installed."
    exit 1
fi

PYTHON_VERSION="$(
    python3 -c 'import sys; print(".".join(map(str, sys.version_info[:3])))'
)" || {
    error "Unable to determine Python version."
    exit 1
}

info "Python version: $PYTHON_VERSION"

python3 - "$REQUIRED_PYTHON_MAJOR" "$REQUIRED_PYTHON_MINOR" <<'PY'
import sys

required_major = int(sys.argv[1])
required_minor = int(sys.argv[2])

actual = sys.version_info

if (
    actual.major < required_major
    or (
        actual.major == required_major
        and actual.minor < required_minor
    )
):
    print(
        f"Python {required_major}.{required_minor}+ is required.",
        file=sys.stderr,
    )
    sys.exit(1)
PY

PYTHON_CHECK=$?

if [[ "$PYTHON_CHECK" -ne 0 ]]; then
    error "Unsupported Python version."
    exit 1
fi

# -----------------------------------------------------------------------------
# 07. PYYAML AVAILABILITY
# -----------------------------------------------------------------------------

if ! python3 -c 'import yaml' >/dev/null 2>&1; then
    error "PyYAML is not installed."
    printf '\n'
    printf '%s\n' "Install it manually in your virtual environment:"
    printf '%s\n' "  python -m pip install -r requirements.txt"
    printf '\n'
    printf '%s\n' "This validator will not install dependencies automatically."
    exit 1
fi

PYYAML_VERSION="$(
    python3 -c 'import yaml; print(yaml.__version__)'
)" || {
    error "Unable to determine PyYAML version."
    exit 1
}

info "PyYAML version: $PYYAML_VERSION"

# -----------------------------------------------------------------------------
# 08. YAML VALIDATION
# -----------------------------------------------------------------------------

printf '\n'
printf '%s\n' "=================================================="
printf '%s\n' "                 YAML VALIDATION"
printf '%s\n' "=================================================="

VALIDATION_RESULT="$(
    python3 - "$ROOT_DIR" <<'PY'
import os
import sys
from pathlib import Path

import yaml

ROOT = Path(sys.argv[1]).resolve()

EXCLUDED_DIRS = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "coverage",
}

class UniqueKeyLoader(yaml.SafeLoader):
    """Safe YAML loader that rejects duplicate mapping keys."""

def construct_mapping(loader, node, deep=False):
    mapping = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)

        try:
            duplicate = key in mapping
        except TypeError as exc:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                "unhashable mapping key",
                key_node.start_mark,
            ) from exc

        if duplicate:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                f"duplicate key {key!r}",
                key_node.start_mark,
            )

        mapping[key] = loader.construct_object(
            value_node,
            deep=deep,
        )

    return mapping

UniqueKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_mapping,
)

def find_yaml_files():
    result = []

    for current_dir, dirs, files in os.walk(
        ROOT,
        topdown=True,
        followlinks=False,
    ):
        dirs[:] = sorted(
            directory
            for directory in dirs
            if directory not in EXCLUDED_DIRS
            and not (Path(current_dir) / directory).is_symlink()
        )

        for filename in sorted(files):
            path = Path(current_dir) / filename

            if filename.lower().endswith((".yaml", ".yml")):
                if path.is_symlink():
                    print(
                        f"SKIP {path.relative_to(ROOT)} "
                        "(symbolic link)",
                    )
                    continue

                result.append(path)

    return result

files = find_yaml_files()

passed = 0
failed = 0
warnings = 0

if not files:
    print("WARNING: No YAML files found.")
    warnings += 1

for path in files:
    relative = path.relative_to(ROOT).as_posix()

    try:
        with path.open(
            "r",
            encoding="utf-8",
            errors="strict",
        ) as stream:
            content = stream.read()

        documents = list(
            yaml.load_all(
                content,
                Loader=UniqueKeyLoader,
            )
        )

        print(f"PASS {relative}")
        passed += 1

    except yaml.YAMLError as exc:
        failed += 1

        print(f"FAIL {relative}")

        mark = getattr(exc, "problem_mark", None)

        if mark is not None:
            print(
                f"     Line {mark.line + 1}, "
                f"Column {mark.column + 1}"
            )

        problem = getattr(exc, "problem", None)

        if problem:
            print(f"     Problem: {problem}")
        else:
            print(f"     {exc}")

    except (OSError, UnicodeError) as exc:
        failed += 1
        print(f"FAIL {relative}")
        print(f"     {type(exc).__name__}: {exc}")

print()
print(f"YAML files checked: {len(files)}")
print(f"Passed: {passed}")
print(f"Failures: {failed}")
print(f"Warnings: {warnings}")

print(
    f"MEDORBITS_RESULT={passed} {failed} {len(files)} {warnings}"
)

sys.exit(1 if failed else 0)
PY
)" || YAML_EXIT_CODE=$?

YAML_EXIT_CODE="${YAML_EXIT_CODE:-0}"

printf '%s\n' "$VALIDATION_RESULT"

# -----------------------------------------------------------------------------
# 09. EXTRACT RESULTS
# -----------------------------------------------------------------------------

RESULT_LINE="$(
    printf '%s\n' "$VALIDATION_RESULT" |
    grep '^MEDORBITS_RESULT=' |
    tail -n 1 || true
)"

if [[ -n "$RESULT_LINE" ]]; then
    read -r PASS_COUNT FAIL_COUNT CHECKED_COUNT WARNING_COUNT <<< \
        "${RESULT_LINE#MEDORBITS_RESULT=}"
else
    error "Could not extract validation results."
    exit 1
fi

# -----------------------------------------------------------------------------
# 10. FINAL REPORT
# -----------------------------------------------------------------------------

printf '\n'
printf '%s\n' "=================================================="
printf '%s\n' "             VALIDATION SUMMARY"
printf '%s\n' "=================================================="

printf 'YAML files checked : %s\n' "$CHECKED_COUNT"
printf 'Passed             : %s\n' "$PASS_COUNT"
printf 'Failed             : %s\n' "$FAIL_COUNT"
printf 'Warnings           : %s\n' "$WARNING_COUNT"

printf '\n'

if [[ "$YAML_EXIT_CODE" -eq 0 && "$FAIL_COUNT" -eq 0 ]]; then
    success "CONFIGURATION VALIDATION PASSED"
else
    error "CONFIGURATION VALIDATION FAILED"
fi

printf '%s\n' "=================================================="

exit "$YAML_EXIT_CODE"
