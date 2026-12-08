
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- GIT BRANCH POLICY VALIDATOR
# ==============================================================================
#
# File:
#   .husky/scripts/validation/validate-branch.sh
#
# Purpose:
#   Enforce branch naming conventions and branch policy defined in:
#     .husky/config/branch-rules.json
#
# Requirements:
#   - POSIX sh
#   - Python 3.9+
#   - Git 2.30+
#
# Default branch types:
#   feature/
#   bugfix/
#   hotfix/
#   release/
#   chore/
#   security/
#   docs/
#   test/
#
# Default protected branches:
#   main
#   develop
#   staging
#
# Usage:
#   sh .husky/scripts/validation/validate-branch.sh
#   sh .husky/scripts/validation/validate-branch.sh --branch feature/login
#   sh .husky/scripts/validation/validate-branch.sh --config path/to/rules.json
#
# Options:
#   --branch NAME       Validate a specified branch name.
#   --config PATH       Specify branch-rules.json.
#   --help              Display help.
#
# Environment:
#   MEDORBITS_BRANCH_CONFIG
#   MEDORBITS_BRANCH_ALLOW_UNKNOWN
#   MEDORBITS_BRANCH_VERBOSE
#
# Exit codes:
#   0  Branch policy passed.
#   1  Branch policy violation.
#   2  Invalid arguments or configuration.
#   3  Git or repository error.
#
# Security:
#   - Read-only.
#   - Does not rename or switch branches.
#   - Does not modify Git configuration.
#   - Does not execute repository code.
#   - Does not print remote URLs or credentials.
#
# ==============================================================================

set -eu

MODE_BRANCH=""
CONFIG_PATH="${MEDORBITS_BRANCH_CONFIG:-.husky/config/branch-rules.json}"
VERBOSE="${MEDORBITS_BRANCH_VERBOSE:-0}"

usage() {
    cat <<'EOF'
MedOrbits Branch Policy Validator

Usage:
  validate-branch.sh [OPTIONS]

Options:
  --branch NAME     Validate a specified branch.
  --config PATH     Specify the branch rules JSON file.
  --help            Display help.

Examples:
  sh .husky/scripts/validation/validate-branch.sh
  sh .husky/scripts/validation/validate-branch.sh --branch feature/login
EOF
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --branch)
            if [ "$#" -lt 2 ]; then
                printf '%s\n' "[MedOrbits] ERROR: Missing branch name." >&2
                exit 2
            fi
            MODE_BRANCH="$2"
            shift
            ;;
        --config)
            if [ "$#" -lt 2 ]; then
                printf '%s\n' "[MedOrbits] ERROR: Missing configuration path." >&2
                exit 2
            fi
            CONFIG_PATH="$2"
            shift
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            printf '%s\n' "[MedOrbits] ERROR: Unknown argument: $1" >&2
            usage >&2
            exit 2
            ;;
    esac
    shift
done

case "$VERBOSE" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: MEDORBITS_BRANCH_VERBOSE must be 0 or 1." >&2
        exit 2
        ;;
esac

if ! command -v git >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Git is required." >&2
    exit 3
fi

if ! command -v python3 >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Python 3 is required." >&2
    exit 3
fi

if ! REPOSITORY_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 3
fi

if ! cd "$REPOSITORY_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 3
fi

export MEDORBITS_BRANCH_ROOT="$REPOSITORY_ROOT"
export MEDORBITS_BRANCH_CONFIG_PATH="$CONFIG_PATH"
export MEDORBITS_BRANCH_REQUESTED="$MODE_BRANCH"
export MEDORBITS_BRANCH_VERBOSE="$VERBOSE"

exec python3 - <<'PY'
from __future__ import annotations

import json
import os
import pathlib
import re
import subprocess
import sys
from typing import Any


ROOT = pathlib.Path(os.environ["MEDORBITS_BRANCH_ROOT"]).resolve()
CONFIG_INPUT = pathlib.Path(os.environ["MEDORBITS_BRANCH_CONFIG_PATH"])
REQUESTED_BRANCH = os.environ["MEDORBITS_BRANCH_REQUESTED"]
VERBOSE = os.environ["MEDORBITS_BRANCH_VERBOSE"] == "1"

DEFAULT_PROTECTED = {"main", "develop", "staging"}

DEFAULT_TYPES = {
    "feature",
    "bugfix",
    "hotfix",
    "release",
    "chore",
    "security",
    "docs",
    "test",
}

DEFAULT_PATTERN = (
    r"^(feature|bugfix|hotfix|release|chore|security|docs|test)"
    r"/[a-z0-9]+(?:-[a-z0-9]+)*$"
)

ERRORS = 0
WARNINGS = 0


def log(message: str) -> None:
    print("[MedOrbits] " + message)


def debug(message: str) -> None:
    if VERBOSE:
        log("DEBUG: " + message)


def error(message: str) -> None:
    global ERRORS
    ERRORS += 1
    log("ERROR: " + message)


def warning(message: str) -> None:
    global WARNINGS
    WARNINGS += 1
    log("WARNING: " + message)


def fail(message: str, code: int = 2) -> None:
    log("ERROR: " + message)
    raise SystemExit(code)


def git(args: list[str]) -> subprocess.CompletedProcess[str]:
    try:
        result = subprocess.run(
            ["git", *args],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        fail("Git command could not be completed.", 3)

    return result


# ==============================================================================
# Configuration loading
# ==============================================================================

def resolve_config_path() -> pathlib.Path:
    if CONFIG_INPUT.is_absolute():
        candidate = CONFIG_INPUT
    else:
        candidate = ROOT / CONFIG_INPUT

    try:
        resolved = candidate.resolve(strict=True)
    except OSError:
        fail("Branch configuration file does not exist.", 2)

    try:
        resolved.relative_to(ROOT)
    except ValueError:
        fail("Branch configuration must be inside the repository.", 2)

    if candidate.is_symlink() or not resolved.is_file():
        fail("Branch configuration must be a regular, non-symlink file.", 2)

    return resolved


def load_config() -> dict[str, Any]:
    path = resolve_config_path()

    try:
        with path.open("r", encoding="utf-8") as handle:
            config = json.load(handle)
    except (OSError, UnicodeError, json.JSONDecodeError):
        fail("Branch configuration contains invalid JSON.", 2)

    if not isinstance(config, dict):
        fail("Branch configuration must contain a JSON object.", 2)

    debug("Loaded branch policy configuration.")
    return config


def nested_value(data: dict[str, Any], *keys: str) -> Any:
    current: Any = data

    for key in keys:
        if not isinstance(current, dict):
            return None
        current = current.get(key)

    return current


def first_config_value(
    config: dict[str, Any],
    paths: list[tuple[str, ...]],
) -> Any:
    for path in paths:
        value = nested_value(config, *path)
        if value is not None:
            return value
    return None


# ==============================================================================
# Policy extraction
# ==============================================================================

def extract_protected_branches(config: dict[str, Any]) -> set[str]:
    value = first_config_value(
        config,
        [
            ("protectedBranches",),
            ("branchPolicy", "protectedBranches"),
            ("policy", "protectedBranches"),
            ("branches", "protected"),
            ("protection", "branches"),
        ],
    )

    if value is None:
        return set(DEFAULT_PROTECTED)

    if isinstance(value, dict):
        # Supports {"main": {...}, "develop": {...}}.
        branches = set(value.keys())
    elif isinstance(value, list):
        branches = set()

        for item in value:
            if isinstance(item, str):
                branches.add(item)
            elif isinstance(item, dict) and isinstance(item.get("name"), str):
                branches.add(item["name"])
            else:
                fail("Invalid protected branch entry.", 2)
    else:
        fail("protectedBranches must be an array or object.", 2)

    if not all(isinstance(branch, str) and branch for branch in branches):
        fail("Protected branch names must be non-empty strings.", 2)

    return branches


def extract_branch_types(config: dict[str, Any]) -> set[str]:
    value = first_config_value(
        config,
        [
            ("branchTypes",),
            ("naming", "branchTypes"),
            ("branchPolicy", "branchTypes"),
            ("branches", "types"),
        ],
    )

    if value is None:
        return set(DEFAULT_TYPES)

    if isinstance(value, dict):
        types = set(value.keys())
    elif isinstance(value, list):
        types = set()

        for item in value:
            if isinstance(item, str):
                types.add(item)
            elif isinstance(item, dict):
                prefix = item.get("prefix") or item.get("name") or item.get("type")
                if isinstance(prefix, str):
                    types.add(prefix)
                else:
                    fail("Invalid branch type entry.", 2)
            else:
                fail("Invalid branch type entry.", 2)
    else:
        fail("branchTypes must be an array or object.", 2)

    for branch_type in types:
        if not isinstance(branch_type, str):
            fail("Branch types must be strings.", 2)

        if not re.fullmatch(r"[a-z][a-z0-9-]*", branch_type):
            fail("Invalid branch type in configuration: " + branch_type, 2)

    return types


def extract_pattern(
    config: dict[str, Any],
    branch_types: set[str],
) -> re.Pattern[str]:
    value = first_config_value(
        config,
        [
            ("naming", "pattern"),
            ("naming", "regex"),
            ("branchNaming", "pattern"),
            ("branchNaming", "regex"),
            ("branchPolicy", "namingPattern"),
            ("branchNamePattern",),
        ],
    )

    if value is not None and not isinstance(value, str):
        fail("Branch naming pattern must be a string.", 2)

    if value:
        pattern = value
    else:
        prefixes = "|".join(
            re.escape(item)
            for item in sorted(branch_types)
        )

        if not prefixes:
            fail("No branch types are configured.", 2)

        pattern = (
            r"^(?:"
            + prefixes
            + r")/[a-z0-9]+(?:-[a-z0-9]+)*$"
        )

    try:
        return re.compile(pattern)
    except re.error:
        fail("Branch naming regex is invalid.", 2)


def allow_unknown_branches(config: dict[str, Any]) -> bool:
    value = first_config_value(
        config,
        [
            ("allowUnknownBranches",),
            ("branchPolicy", "allowUnknownBranches"),
            ("naming", "allowUnknownBranches"),
        ],
    )

    if value is None:
        return False

    if not isinstance(value, bool):
        fail("allowUnknownBranches must be a boolean.", 2)

    return value


def extract_exceptions(config: dict[str, Any]) -> set[str]:
    value = first_config_value(
        config,
        [
            ("exceptions", "allowedBranches"),
            ("exceptions", "branches"),
            ("branchPolicy", "exceptions"),
            ("allowedBranches",),
        ],
    )

    if value is None:
        return set()

    if not isinstance(value, list):
        fail("Allowed branch exceptions must be an array.", 2)

    if not all(isinstance(item, str) and item for item in value):
        fail("Branch exceptions must be non-empty strings.", 2)

    return set(value)


# ==============================================================================
# Branch identification
# ==============================================================================

def get_current_branch() -> str:
    result = git(["symbolic-ref", "--quiet", "--short", "HEAD"])

    if result.returncode != 0:
        fail(
            "Detached HEAD detected. Supply an explicit branch with --branch.",
            3,
        )

    branch = result.stdout.strip()

    if not branch:
        fail("Unable to determine current branch.", 3)

    return branch


def validate_git_branch_name(branch: str) -> None:
    if not branch:
        error("Branch name cannot be empty.")
        return

    result = git(["check-ref-format", "--branch", branch])

    if result.returncode != 0:
        error("Branch name is not a valid Git branch reference.")
        return

    debug("Git reference format is valid.")


# ==============================================================================
# Naming policy
# ==============================================================================

def validate_branch(
    branch: str,
    protected: set[str],
    branch_types: set[str],
    pattern: re.Pattern[str],
    allow_unknown: bool,
    exceptions: set[str],
) -> None:
    log("Validating branch: " + repr(branch))

    validate_git_branch_name(branch)

    if ERRORS:
        return

    if branch in protected:
        log("Protected branch recognized: " + branch)
        log("Protected branch naming exemption applied.")
        return

    if branch in exceptions:
        log("Explicit branch naming exception recognized.")
        return

    if allow_unknown:
        if "/" not in branch:
            warning(
                "Unknown branch prefixes are permitted by configuration."
            )
            return

        prefix = branch.split("/", 1)[0]

        if prefix not in branch_types:
            warning("Unknown branch prefix permitted: " + prefix)
            return

    if not pattern.fullmatch(branch):
        error(
            "Branch name violates the configured naming convention."
        )

        log(
            "Expected format: <type>/<lowercase-hyphen-separated-description>"
        )

        log(
            "Allowed branch types: "
            + ", ".join(sorted(branch_types))
        )

        return

    prefix = branch.split("/", 1)[0]

    if prefix not in branch_types:
        error("Branch prefix is not registered: " + prefix)
        return

    description = branch.split("/", 1)[1]

    if len(description) < 3:
        error("Branch description must contain at least three characters.")
        return

    if len(branch) > 100:
        error("Branch name exceeds the 100-character limit.")
        return

    log("Branch naming convention passed.")


# ==============================================================================
# Main
# ==============================================================================

def main() -> int:
    log("MedOrbits branch validation started.")

    config = load_config()

    protected = extract_protected_branches(config)
    branch_types = extract_branch_types(config)
    pattern = extract_pattern(config, branch_types)
    allow_unknown = allow_unknown_branches(config)
    exceptions = extract_exceptions(config)

    branch = REQUESTED_BRANCH or get_current_branch()

    validate_branch(
        branch=branch,
        protected=protected,
        branch_types=branch_types,
        pattern=pattern,
        allow_unknown=allow_unknown,
        exceptions=exceptions,
    )

    print()
    log("Branch validation summary:")
    log("Branch: " + repr(branch))
    log("Protected branches configured: " + str(len(protected)))
    log("Branch types configured: " + str(len(branch_types)))
    log("Warnings: " + str(WARNINGS))
    log("Errors: " + str(ERRORS))

    if ERRORS:
        log("Branch validation failed.")
        return 1

    log("Branch validation passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
