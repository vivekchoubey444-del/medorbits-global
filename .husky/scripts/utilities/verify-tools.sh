
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- DEVELOPMENT TOOLCHAIN VERIFICATION
# ==============================================================================
#
# File:
#   .husky/scripts/utilities/verify-tools.sh
#
# Purpose:
#   Verify required and optional development tools before executing
#   repository validation, quality, security and maintenance scripts.
#
# Requirements:
#   - POSIX sh
#   - Git
#   - Python 3.9+
#
# Project baseline:
#   - Node.js >= 22.0.0
#   - npm >= 10.8.0
#   - Python >= 3.9
#   - Git >= 2.30.0
#
# Usage:
#   sh .husky/scripts/utilities/verify-tools.sh [MODE] [OPTIONS]
#
# Modes:
#   standard       Verify mandatory tools; report optional tools.
#   strict         Require all configured tools.
#   ci             Verify tools and repository dependency installation.
#
# Options:
#   --standard     Standard mode.
#   --strict       Strict mode.
#   --ci           CI mode.
#   --quiet        Suppress successful checks.
#   --verbose      Show detailed diagnostic information.
#   --help         Display usage.
#
# Environment:
#   MEDORBITS_VERIFY_MODE
#   MEDORBITS_VERIFY_QUIET
#   MEDORBITS_VERIFY_VERBOSE
#   MEDORBITS_VERIFY_REQUIRE_NODE
#   MEDORBITS_VERIFY_REQUIRE_NPM
#   MEDORBITS_VERIFY_REQUIRE_PYTHON
#   MEDORBITS_VERIFY_REQUIRE_GIT
#   MEDORBITS_VERIFY_REQUIRE_ESLINT
#   MEDORBITS_VERIFY_REQUIRE_PRETTIER
#   MEDORBITS_VERIFY_REQUIRE_RUFF
#   MEDORBITS_VERIFY_REQUIRE_SHELLCHECK
#   MEDORBITS_VERIFY_REQUIRE_YAMLLINT
#   MEDORBITS_VERIFY_REQUIRE_MYPY
#   MEDORBITS_VERIFY_REQUIRE_TSC
#
# Exit codes:
#   0  All required checks passed.
#   1  One or more required checks failed.
#   2  Invalid arguments or configuration.
#   3  Repository discovery failed.
#
# Security:
#   - Does not install packages.
#   - Does not update dependencies.
#   - Does not execute project scripts.
#   - Does not print environment variable values.
#   - Does not expose credentials or remote URLs.
#
# ==============================================================================

set -eu

PROGRAM="MedOrbits Tool Verification"

MODE="${MEDORBITS_VERIFY_MODE:-standard}"
QUIET="${MEDORBITS_VERIFY_QUIET:-0}"
VERBOSE="${MEDORBITS_VERIFY_VERBOSE:-0}"

# ------------------------------------------------------------------------------
# Help
# ------------------------------------------------------------------------------

usage() {
    cat <<'EOF'
MedOrbits Development Toolchain Verification

Usage:
  verify-tools.sh [MODE] [OPTIONS]

Modes:
  --standard     Verify mandatory tools.
  --strict       Require all configured tools.
  --ci           Verify CI requirements and repository dependencies.

Options:
  --quiet        Suppress successful check messages.
  --verbose      Print detailed diagnostics.
  --help         Display this help.

Examples:
  sh .husky/scripts/utilities/verify-tools.sh
  sh .husky/scripts/utilities/verify-tools.sh --strict
  sh .husky/scripts/utilities/verify-tools.sh --ci
  sh .husky/scripts/utilities/verify-tools.sh --standard --verbose
EOF
}

# ------------------------------------------------------------------------------
# Arguments
# ------------------------------------------------------------------------------

while [ "$#" -gt 0 ]; do
    case "$1" in
        --standard)
            MODE="standard"
            ;;
        --strict)
            MODE="strict"
            ;;
        --ci)
            MODE="ci"
            ;;
        --quiet)
            QUIET=1
            ;;
        --verbose)
            VERBOSE=1
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            printf '%s\n' \
                "[MedOrbits] ERROR: Unknown argument: $1" >&2
            usage >&2
            exit 2
            ;;
    esac
    shift
done

case "$MODE" in
    standard|strict|ci) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid verification mode." >&2
        exit 2
        ;;
esac

case "$QUIET" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid quiet setting." >&2
        exit 2
        ;;
esac

case "$VERBOSE" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid verbose setting." >&2
        exit 2
        ;;
esac

# ------------------------------------------------------------------------------
# Dependencies
# ------------------------------------------------------------------------------

if ! command -v git >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Git is required for repository discovery." >&2
    exit 3
fi

if ! command -v python3 >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Python 3 is required." >&2
    exit 1
fi

# ------------------------------------------------------------------------------
# Repository discovery
# ------------------------------------------------------------------------------

ROOT_INPUT="${MEDORBITS_VERIFY_ROOT:-.}"

if ! REPOSITORY_ROOT="$(
    git -C "$ROOT_INPUT" rev-parse --show-toplevel 2>/dev/null
)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 3
fi

if ! cd "$REPOSITORY_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 3
fi

export MEDORBITS_VERIFY_MODE="$MODE"
export MEDORBITS_VERIFY_QUIET="$QUIET"
export MEDORBITS_VERIFY_VERBOSE="$VERBOSE"
export MEDORBITS_VERIFY_ROOT="$REPOSITORY_ROOT"

# ------------------------------------------------------------------------------
# Tool verification engine
# ------------------------------------------------------------------------------

exec python3 - <<'PY'
from __future__ import annotations

import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from typing import Optional


ROOT = pathlib.Path(os.environ["MEDORBITS_VERIFY_ROOT"]).resolve()

MODE = os.environ["MEDORBITS_VERIFY_MODE"]
QUIET = os.environ["MEDORBITS_VERIFY_QUIET"] == "1"
VERBOSE = os.environ["MEDORBITS_VERIFY_VERBOSE"] == "1"

FAILURES = 0
WARNINGS = 0
SUCCESSES = 0


@dataclass(frozen=True)
class Tool:
    name: str
    executable: str
    minimum: tuple[int, ...]
    version_args: tuple[str, ...] = ("--version",)
    version_pattern: str = r"(\d+(?:\.\d+)+)"
    required_standard: bool = True
    required_strict: bool = False
    required_ci: bool = False


# ==============================================================================
# Logging
# ==============================================================================

def log(message: str) -> None:
    print("[MedOrbits] " + message)


def debug(message: str) -> None:
    if VERBOSE:
        log("DEBUG: " + message)


def success(message: str) -> None:
    global SUCCESSES

    SUCCESSES += 1

    if not QUIET:
        log("PASS: " + message)


def warning(message: str) -> None:
    global WARNINGS

    WARNINGS += 1
    log("WARNING: " + message)


def failure(message: str) -> None:
    global FAILURES

    FAILURES += 1
    log("FAIL: " + message)


# ==============================================================================
# Version handling
# ==============================================================================

def parse_version(value: str) -> Optional[tuple[int, ...]]:
    match = re.search(r"(?<!\d)(\d+(?:\.\d+)+)", value)

    if not match:
        return None

    try:
        return tuple(int(part) for part in match.group(1).split("."))
    except ValueError:
        return None


def version_at_least(
    actual: tuple[int, ...],
    minimum: tuple[int, ...],
) -> bool:
    width = max(len(actual), len(minimum))

    actual_padded = actual + (0,) * (width - len(actual))
    minimum_padded = minimum + (0,) * (width - len(minimum))

    return actual_padded >= minimum_padded


def version_string(value: tuple[int, ...]) -> str:
    return ".".join(str(part) for part in value)


# ==============================================================================
# Command execution
# ==============================================================================

def run_command(
    executable: str,
    arguments: tuple[str, ...],
) -> tuple[Optional[str], Optional[str]]:
    path = shutil.which(executable)

    if not path:
        return None, "executable not found"

    try:
        result = subprocess.run(
            [path, *arguments],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=30,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return None, "version check timed out"
    except OSError:
        return None, "unable to execute tool"

    output = (result.stdout + "\n" + result.stderr).strip()

    if result.returncode != 0:
        return None, "version command returned a non-zero exit status"

    return output, None


def check_tool(tool: Tool, required: bool) -> bool:
    output, error = run_command(
        tool.executable,
        tool.version_args,
    )

    if error:
        if required:
            failure(tool.name + ": " + error)
        else:
            warning(tool.name + ": " + error + " (optional)")
        return False

    assert output is not None

    match = re.search(tool.version_pattern, output)

    if not match:
        if required:
            failure(tool.name + ": version could not be determined")
        else:
            warning(tool.name + ": version could not be determined")
        return False

    actual = parse_version(match.group(1))

    if actual is None:
        if required:
            failure(tool.name + ": invalid version output")
        else:
            warning(tool.name + ": invalid version output")
        return False

    if not version_at_least(actual, tool.minimum):
        message = (
            tool.name
            + " "
            + version_string(actual)
            + " is below required "
            + version_string(tool.minimum)
        )

        if required:
            failure(message)
        else:
            warning(message + " (optional)")

        return False

    success(
        tool.name
        + " "
        + version_string(actual)
        + " >= "
        + version_string(tool.minimum)
    )

    debug(tool.name + " executable: " + shutil.which(tool.executable))
    return True


# ==============================================================================
# Tool policy
# ==============================================================================

TOOLS = [
    Tool(
        name="Git",
        executable="git",
        minimum=(2, 30, 0),
        required_standard=True,
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="Python",
        executable="python3",
        minimum=(3, 9, 0),
        version_args=("--version",),
        required_standard=True,
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="Node.js",
        executable="node",
        minimum=(22, 0, 0),
        required_standard=True,
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="npm",
        executable="npm",
        minimum=(10, 8, 0),
        required_standard=True,
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="ESLint",
        executable="eslint",
        minimum=(9, 0, 0),
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="Prettier",
        executable="prettier",
        minimum=(3, 0, 0),
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="Ruff",
        executable="ruff",
        minimum=(0, 5, 0),
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="ShellCheck",
        executable="shellcheck",
        minimum=(0, 9, 0),
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="yamllint",
        executable="yamllint",
        minimum=(1, 26, 0),
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="mypy",
        executable="mypy",
        minimum=(1, 5, 0),
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="TypeScript",
        executable="tsc",
        minimum=(5, 0, 0),
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="pytest",
        executable="pytest",
        minimum=(7, 0, 0),
        required_strict=True,
        required_ci=True,
    ),
    Tool(
        name="pip-audit",
        executable="pip-audit",
        minimum=(2, 6, 0),
        required_strict=True,
        required_ci=True,
    ),
]


# ==============================================================================
# Environment overrides
# ==============================================================================

def env_bool(name: str, default: bool) -> bool:
    value = os.environ.get(name)

    if value is None:
        return default

    if value in {"1", "true", "TRUE", "yes", "YES"}:
        return True

    if value in {"0", "false", "FALSE", "no", "NO"}:
        return False

    failure("Invalid boolean configuration: " + name)
    return default


def is_required(tool: Tool) -> bool:
    if MODE == "standard":
        default = tool.required_standard
    elif MODE == "strict":
        default = tool.required_strict or tool.required_standard
    else:
        default = tool.required_ci or tool.required_standard

    override = {
        "Git": "GIT",
        "Python": "PYTHON",
        "Node.js": "NODE",
        "npm": "NPM",
        "ESLint": "ESLINT",
        "Prettier": "PRETTIER",
        "Ruff": "RUFF",
        "ShellCheck": "SHELLCHECK",
        "yamllint": "YAMLLINT",
        "mypy": "MYPY",
        "TypeScript": "TSC",
    }.get(tool.name)

    if override:
        return env_bool(
            "MEDORBITS_VERIFY_REQUIRE_" + override,
            default,
        )

    return default


# ==============================================================================
# Repository metadata validation
# ==============================================================================

def check_json_file(path: pathlib.Path) -> Optional[dict]:
    if not path.is_file():
        failure("Required repository file is missing: " + path.name)
        return None

    try:
        with path.open("r", encoding="utf-8") as handle:
            value = json.load(handle)
    except (OSError, UnicodeError, json.JSONDecodeError):
        failure("Invalid JSON repository file: " + path.name)
        return None

    if not isinstance(value, dict):
        failure("Expected JSON object in " + path.name)
        return None

    return value


def check_package_metadata() -> None:
    package = check_json_file(ROOT / "package.json")

    if package is None:
        return

    engines = package.get("engines", {})

    if not isinstance(engines, dict):
        failure("package.json engines must be a JSON object")
        return

    expected_node = engines.get("node")

    if expected_node != ">=22.0.0":
        warning(
            "package.json Node engine differs from the MedOrbits baseline."
        )

    expected_npm = engines.get("npm")

    if expected_npm != ">=10.8.0":
        warning(
            "package.json npm engine differs from the MedOrbits baseline."
        )

    scripts = package.get("scripts", {})

    if not isinstance(scripts, dict):
        failure("package.json scripts must be a JSON object")
        return

    if not scripts.get("prepare"):
        warning("package.json has no prepare script for Husky setup.")
    elif scripts.get("prepare") != "husky":
        warning(
            "package.json prepare script is not the expected Husky 9 command."
        )

    success("package.json structure inspected")


def check_lockfile() -> None:
    package_json = ROOT / "package.json"

    if not package_json.is_file():
        return

    lockfiles = [
        "package-lock.json",
        "npm-shrinkwrap.json",
        "pnpm-lock.yaml",
        "yarn.lock",
        "bun.lock",
        "bun.lockb",
    ]

    present = [name for name in lockfiles if (ROOT / name).is_file()]

    if not present:
        failure("No supported JavaScript package lockfile found.")
        return

    if len(present) > 1:
        failure(
            "Multiple JavaScript package lockfiles found: "
            + ", ".join(present)
        )
        return

    success("JavaScript lockfile found: " + present[0])


def check_node_dependencies() -> None:
    package_json = ROOT / "package.json"

    if not package_json.is_file():
        return

    node_modules = ROOT / "node_modules"

    if MODE == "ci":
        if not node_modules.is_dir():
            failure("node_modules is missing in CI mode.")
            return

        success("node_modules directory exists")


def check_python_project() -> None:
    pyproject = ROOT / "pyproject.toml"
    requirements = ROOT / "requirements.txt"

    if not pyproject.exists() and not requirements.exists():
        warning("No pyproject.toml or root requirements.txt found.")
        return

    success("Python project metadata found")


# ==============================================================================
# Main
# ==============================================================================

def main() -> int:
    log("Development toolchain verification started.")
    log("Mode: " + MODE)

    for tool in TOOLS:
        check_tool(tool, is_required(tool))

    check_package_metadata()
    check_lockfile()
    check_python_project()
    check_node_dependencies()

    print()
    log("Verification summary:")
    log("Passed: " + str(SUCCESSES))
    log("Warnings: " + str(WARNINGS))
    log("Failures: " + str(FAILURES))

    if FAILURES:
        log("Toolchain verification failed.")
        return 1

    log("Toolchain verification passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
