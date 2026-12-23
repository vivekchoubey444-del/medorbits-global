#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# VALIDATION UTILITIES
# File: shell/functions/validation.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-VALIDATION-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   Centralized validation functions for repository scripts and automation.
#
# FEATURES
#   - Required value and environment validation
#   - File and directory validation
#   - Read/write permission checks
#   - JSON syntax validation
#   - Email, URL and identifier format checks
#   - Command and runtime validation
#   - Git repository validation
#   - Project structure validation
#   - Batch validation and reporting
#   - Optional logging integration
#
# USAGE
#   source shell/functions/validation.sh
#   mo_validate file package.json
#   mo_validate json package.json
#   mo_validate command node
#   mo_validate all
#
# SAFETY
#   - Does not modify project files.
#   - Does not execute package scripts.
#   - Does not connect to databases.
#   - Does not print environment variable values.
#   - Does not load .env files.
# =============================================================================

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] validation.sh requires Bash >= 4.0.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# 01. Load guard
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_VALIDATION_LOADED:-false}" == "true" ]]; then
  return 0
fi

# -----------------------------------------------------------------------------
# 02. Repository root discovery
# -----------------------------------------------------------------------------

_mo_validation_source="${BASH_SOURCE[0]}"

_mo_validation_function_dir="$(
  CDPATH= cd -- "$(dirname -- "$_mo_validation_source")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve validation module directory.\n' >&2
  return 1
}

_mo_validation_detected_root="$(
  CDPATH= cd -- "$_mo_validation_function_dir/../.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve MedOrbits repository root.\n' >&2
  return 1
}

if [[ -n "${MEDORBITS_PROJECT_ROOT:-}" ]]; then
  _mo_validation_requested_root="$MEDORBITS_PROJECT_ROOT"
elif [[ -n "${MEDORBITS_ROOT:-}" ]]; then
  _mo_validation_requested_root="$MEDORBITS_ROOT"
elif [[ -n "${PROJECT_ROOT:-}" ]]; then
  _mo_validation_requested_root="$PROJECT_ROOT"
else
  _mo_validation_requested_root="$_mo_validation_detected_root"
fi

if [[ ! -d "$_mo_validation_requested_root" ]]; then
  printf '[ERROR] Project root is not a directory.\n' >&2
  return 1
fi

MEDORBITS_ROOT="$(
  CDPATH= cd -- "$_mo_validation_requested_root" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to canonicalize project root.\n' >&2
  return 1
}

if [[ "$MEDORBITS_ROOT" != "$_mo_validation_detected_root" ]]; then
  printf '[ERROR] Configured project root does not match validation module location.\n' >&2
  return 1
fi

MEDORBITS_PROJECT_ROOT="$MEDORBITS_ROOT"
export MEDORBITS_ROOT MEDORBITS_PROJECT_ROOT

# -----------------------------------------------------------------------------
# 03. Module identity and counters
# -----------------------------------------------------------------------------

MO_VALIDATION_NAME="MedOrbits Validation"
MO_VALIDATION_VERSION="2.0.0"
MO_VALIDATION_POLICY="MO-SHELL-VALIDATION-002"

MO_VALIDATION_ERRORS=0
MO_VALIDATION_WARNINGS=0
MO_VALIDATION_CHECKS=0

# -----------------------------------------------------------------------------
# 04. Optional logging integration
# -----------------------------------------------------------------------------

# Avoid recursively sourcing this module if logging.sh itself loads validation.
if [[ "${MEDORBITS_VALIDATION_LOAD_LOGGING:-true}" == "true" &&
      "${MEDORBITS_LOGGING_LOADED:-false}" != "true" ]]; then
  _mo_validation_logging_file="$MEDORBITS_ROOT/shell/functions/logging.sh"

  if [[ -f "$_mo_validation_logging_file" ]]; then
    source "$_mo_validation_logging_file" || {
      printf '[WARNING] Optional logging module could not be loaded.\n' >&2
    }
  fi
fi

unset _mo_validation_logging_file

# -----------------------------------------------------------------------------
# 05. Logging adapter
# -----------------------------------------------------------------------------

mo_validation_log() {
  local level="${1:-INFO}"
  shift || true

  if declare -F mo_log >/dev/null 2>&1; then
    mo_log "$level" "[VALIDATION] $*"
    return $?
  fi

  case "$level" in
    ERROR|WARN|WARNING)
      printf '[%s] [VALIDATION] %s\n' "$level" "$*" >&2
      ;;
    *)
      printf '[%s] [VALIDATION] %s\n' "$level" "$*"
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 06. Counter functions
# -----------------------------------------------------------------------------

mo_validation_check_started() {
  MO_VALIDATION_CHECKS=$((MO_VALIDATION_CHECKS + 1))
}

mo_validation_error() {
  MO_VALIDATION_ERRORS=$((MO_VALIDATION_ERRORS + 1))
  mo_validation_log ERROR "$*"
  return 1
}

mo_validation_warning() {
  MO_VALIDATION_WARNINGS=$((MO_VALIDATION_WARNINGS + 1))
  mo_validation_log WARN "$*"
  return 0
}

mo_validation_success() {
  mo_validation_log INFO "$*"
  return 0
}

# -----------------------------------------------------------------------------
# 07. Required value validation
# -----------------------------------------------------------------------------

mo_validate_required() {
  mo_validation_check_started

  local name="${1:-value}"
  local value="${2-}"

  if [[ -z "$value" ]]; then
    mo_validation_error "$name is required."
    return 1
  fi

  mo_validation_success "$name is present."
}

mo_validate_nonempty() {
  mo_validate_required "$@"
}

# -----------------------------------------------------------------------------
# 08. Boolean validation
# -----------------------------------------------------------------------------

mo_validate_boolean() {
  mo_validation_check_started

  local name="${1:-value}"
  local value="${2:-}"

  case "${value,,}" in
    1|0|true|false|yes|no|on|off)
      mo_validation_success "$name is a valid boolean."
      ;;
    *)
      mo_validation_error "$name must be a boolean."
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 09. Integer validation
# -----------------------------------------------------------------------------

mo_validate_integer() {
  mo_validation_check_started

  local name="${1:-value}"
  local value="${2:-}"
  local minimum="${3:-}"
  local maximum="${4:-}"

  if [[ ! "$value" =~ ^-?[0-9]+$ ]]; then
    mo_validation_error "$name must be an integer."
    return 1
  fi

  if [[ -n "$minimum" && ! "$minimum" =~ ^-?[0-9]+$ ]]; then
    mo_validation_error "Invalid minimum integer constraint for $name."
    return 1
  fi

  if [[ -n "$maximum" && ! "$maximum" =~ ^-?[0-9]+$ ]]; then
    mo_validation_error "Invalid maximum integer constraint for $name."
    return 1
  fi

  # Use Python for range comparisons to avoid Bash integer overflow.
  if command -v python3 >/dev/null 2>&1; then
    python3 -c '
import sys

value = int(sys.argv[1])
minimum = sys.argv[2]
maximum = sys.argv[3]

if minimum and value < int(minimum):
    raise SystemExit(1)

if maximum and value > int(maximum):
    raise SystemExit(1)
' "$value" "$minimum" "$maximum" >/dev/null 2>&1 || {
      mo_validation_error "$name is outside the permitted integer range."
      return 1
    }
  else
    # Bash arithmetic is used only when Python is unavailable.
    if (( ${#value} > 9 || ${#minimum} > 9 || ${#maximum} > 9 )); then
      mo_validation_error "Integer range validation requires Python for large values."
      return 1
    fi

    if [[ -n "$minimum" ]] && (( value < minimum )); then
      mo_validation_error "$name must be at least $minimum."
      return 1
    fi

    if [[ -n "$maximum" ]] && (( value > maximum )); then
      mo_validation_error "$name must not exceed $maximum."
      return 1
    fi
  fi

  mo_validation_success "$name is a valid integer."
}

# -----------------------------------------------------------------------------
# 10. Numeric validation
# -----------------------------------------------------------------------------

mo_validate_number() {
  mo_validation_check_started

  local name="${1:-value}"
  local value="${2:-}"

  if [[ ! "$value" =~ ^-?[0-9]+([.][0-9]+)?$ ]]; then
    mo_validation_error "$name must be numeric."
    return 1
  fi

  mo_validation_success "$name is numeric."
}

# -----------------------------------------------------------------------------
# 11. Choice validation
# -----------------------------------------------------------------------------

mo_validate_choice() {
  mo_validation_check_started

  if (( $# < 3 )); then
    mo_validation_error "Usage: mo_validate_choice NAME VALUE OPTION..."
    return 2
  fi

  local name="$1"
  local value="$2"
  shift 2

  local option

  for option in "$@"; do
    if [[ "$value" == "$option" ]]; then
      mo_validation_success "$name is an allowed value."
      return 0
    fi
  done

  mo_validation_error "$name has an unsupported value."
  return 1
}

# -----------------------------------------------------------------------------
# 12. Environment variable validation
# -----------------------------------------------------------------------------

mo_validate_env() {
  mo_validation_check_started

  local variable="${1:-}"

  if [[ ! "$variable" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
    mo_validation_error "Invalid environment variable name."
    return 1
  fi

  if [[ ! -v "$variable" || -z "${!variable}" ]]; then
    mo_validation_error "Required environment variable is missing: $variable"
    return 1
  fi

  mo_validation_success "Environment variable is configured: $variable"
}

# -----------------------------------------------------------------------------
# 13. Environment file validation
# -----------------------------------------------------------------------------

mo_validate_env_file() {
  mo_validation_check_started

  local file="${1:-$MEDORBITS_ROOT/.env}"

  if [[ ! -f "$file" ]]; then
    mo_validation_error "Environment file not found: $file"
    return 1
  fi

  if [[ ! -r "$file" ]]; then
    mo_validation_error "Environment file is not readable: $file"
    return 1
  fi

  mo_validation_success "Environment file is readable."
}

mo_validate_env_template() {
  mo_validation_check_started

  local file="${1:-$MEDORBITS_ROOT/.env.example}"

  if [[ ! -f "$file" ]]; then
    mo_validation_error "Environment template not found: $file"
    return 1
  fi

  if [[ ! -r "$file" ]]; then
    mo_validation_error "Environment template is not readable: $file"
    return 1
  fi

  mo_validation_success "Environment template is available."
}

# -----------------------------------------------------------------------------
# 14. File validation
# -----------------------------------------------------------------------------

mo_validate_file() {
  mo_validation_check_started

  local file="${1:-}"

  if [[ -z "$file" ]]; then
    mo_validation_error "File path is required."
    return 1
  fi

  if [[ ! -f "$file" || -L "$file" ]]; then
    mo_validation_error "Regular file missing or invalid: $file"
    return 1
  fi

  if [[ ! -r "$file" ]]; then
    mo_validation_error "File is not readable: $file"
    return 1
  fi

  mo_validation_success "File is valid: $file"
}

mo_validate_nonempty_file() {
  mo_validate_file "$@" || return 1

  local file="$1"

  if [[ ! -s "$file" ]]; then
    mo_validation_error "File is empty: $file"
    return 1
  fi

  mo_validation_success "File is non-empty: $file"
}

# -----------------------------------------------------------------------------
# 15. Writable file destination validation
# -----------------------------------------------------------------------------

mo_validate_writable_file() {
  mo_validation_check_started

  local file="${1:-}"

  if [[ -z "$file" ]]; then
    mo_validation_error "File path is required."
    return 1
  fi

  if [[ -L "$file" ]]; then
    mo_validation_error "Symbolic-link file destinations are not accepted: $file"
    return 1
  fi

  if [[ -e "$file" ]]; then
    if [[ ! -f "$file" || ! -w "$file" ]]; then
      mo_validation_error "File is not writable: $file"
      return 1
    fi
  else
    local parent
    parent="$(dirname -- "$file")"

    if [[ ! -d "$parent" || ! -w "$parent" ]]; then
      mo_validation_error "Parent directory is not writable: $parent"
      return 1
    fi
  fi

  mo_validation_success "File destination is writable: $file"
}

# -----------------------------------------------------------------------------
# 16. Directory validation
# -----------------------------------------------------------------------------

mo_validate_directory() {
  mo_validation_check_started

  local directory="${1:-}"

  if [[ -z "$directory" ]]; then
    mo_validation_error "Directory path is required."
    return 1
  fi

  if [[ ! -d "$directory" || -L "$directory" ]]; then
    mo_validation_error "Directory missing or invalid: $directory"
    return 1
  fi

  if [[ ! -r "$directory" || ! -x "$directory" ]]; then
    mo_validation_error "Directory is not accessible: $directory"
    return 1
  fi

  mo_validation_success "Directory is valid: $directory"
}

mo_validate_writable_directory() {
  mo_validation_check_started

  local directory="${1:-}"

  if [[ -z "$directory" ]]; then
    mo_validation_error "Directory path is required."
    return 1
  fi

  if [[ ! -d "$directory" || -L "$directory" ]]; then
    mo_validation_error "Directory missing or invalid: $directory"
    return 1
  fi

  if [[ ! -w "$directory" || ! -x "$directory" ]]; then
    mo_validation_error "Directory is not writable: $directory"
    return 1
  fi

  mo_validation_success "Directory is writable: $directory"
}

# -----------------------------------------------------------------------------
# 17. JSON validation
# -----------------------------------------------------------------------------

mo_validate_json() {
  mo_validation_check_started

  local file="${1:-}"

  if [[ -z "$file" ]]; then
    mo_validation_error "JSON file path is required."
    return 1
  fi

  if [[ ! -f "$file" || -L "$file" ]]; then
    mo_validation_error "JSON file missing or invalid: $file"
    return 1
  fi

  if [[ ! -r "$file" ]]; then
    mo_validation_error "JSON file is not readable: $file"
    return 1
  fi

  if command -v node >/dev/null 2>&1; then
    node --input-type=commonjs -e '
const fs = require("node:fs");
JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
' "$file" >/dev/null 2>&1 || {
      mo_validation_error "Invalid JSON: $file"
      return 1
    }

  elif command -v python3 >/dev/null 2>&1; then
    python3 -c '
import json
import sys

with open(sys.argv[1], encoding="utf-8") as source:
    json.load(source)
' "$file" >/dev/null 2>&1 || {
      mo_validation_error "Invalid JSON: $file"
      return 1
    }

  elif command -v jq >/dev/null 2>&1; then
    jq empty "$file" >/dev/null 2>&1 || {
      mo_validation_error "Invalid JSON: $file"
      return 1
    }

  else
    mo_validation_error "JSON validation requires Node.js, Python 3 or jq."
    return 1
  fi

  mo_validation_success "JSON syntax is valid: $file"
}

# -----------------------------------------------------------------------------
# 18. Email format validation
# -----------------------------------------------------------------------------

mo_validate_email() {
  mo_validation_check_started

  local email="${1:-}"

  if [[ -z "$email" || "$email" == *[[:space:]]* ]]; then
    mo_validation_error "Invalid email address format."
    return 1
  fi

  if [[ ! "$email" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
    mo_validation_error "Invalid email address format."
    return 1
  fi

  mo_validation_success "Email format is valid."
}

# -----------------------------------------------------------------------------
# 19. URL format validation
# -----------------------------------------------------------------------------

mo_validate_url() {
  mo_validation_check_started

  local url="${1:-}"

  if [[ ! "$url" =~ ^https?://[^[:space:]]+$ ]]; then
    mo_validation_error "URL must use HTTP or HTTPS and contain no whitespace."
    return 1
  fi

  mo_validation_success "URL format is valid."
}

# -----------------------------------------------------------------------------
# 20. Identifier validation
# -----------------------------------------------------------------------------

mo_validate_identifier() {
  mo_validation_check_started

  local name="${1:-identifier}"
  local value="${2:-}"

  if [[ ! "$value" =~ ^[A-Za-z_][A-Za-z0-9_-]*$ ]]; then
    mo_validation_error "Invalid $name format."
    return 1
  fi

  mo_validation_success "$name is valid."
}

# -----------------------------------------------------------------------------
# 21. Command validation
# -----------------------------------------------------------------------------

mo_validate_command() {
  mo_validation_check_started

  local command_name="${1:-}"

  if [[ -z "$command_name" ]]; then
    mo_validation_error "Command name is required."
    return 1
  fi

  if ! command -v "$command_name" >/dev/null 2>&1; then
    mo_validation_error "Required command not found: $command_name"
    return 1
  fi

  mo_validation_success "Command is available: $command_name"
}

# -----------------------------------------------------------------------------
# 22. Semantic version comparison
# -----------------------------------------------------------------------------

mo_validation_version_at_least() {
  [[ "$#" -eq 2 ]] || return 2

  local actual="$1"
  local minimum="$2"

  python3 -c '
import re
import sys

def parse(value):
    match = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", value)
    if not match:
        raise ValueError("Invalid semantic version")
    return tuple(map(int, match.groups()))

try:
    actual = parse(sys.argv[1])
    minimum = parse(sys.argv[2])
except ValueError:
    raise SystemExit(2)

raise SystemExit(0 if actual >= minimum else 1)
' "$actual" "$minimum" >/dev/null 2>&1
}

# -----------------------------------------------------------------------------
# 23. Node.js version validation
# -----------------------------------------------------------------------------

mo_validate_node() {
  mo_validation_check_started

  mo_validate_command node || return 1

  local version
  version="$(node -p 'process.versions.node' 2>/dev/null)" || {
    mo_validation_error "Unable to determine Node.js version."
    return 1
  }

  local minimum="${1:-22.19.0}"

  # Enforce the project's declared supported release lines.
  local supported
  supported="$(node -e '
const [major, minor] = process.versions.node.split(".").map(Number);

const supported =
  (major === 22 && minor >= 19) ||
  major === 24 ||
  major >= 26;

process.exit(supported ? 0 : 1);
' 2>/dev/null)" || {
    mo_validation_error "Unsupported Node.js version: $version"
    return 1
  }

  if [[ "$minimum" != "22.19.0" ]]; then
    if ! command -v python3 >/dev/null 2>&1; then
      mo_validation_error "Custom Node.js minimum validation requires Python 3."
      return 1
    fi

    mo_validation_version_at_least "$version" "$minimum" || {
      mo_validation_error "Node.js $minimum or newer is required."
      return 1
    }
  fi

  mo_validation_success "Supported Node.js version: $version"
}

# -----------------------------------------------------------------------------
# 24. npm version validation
# -----------------------------------------------------------------------------

mo_validate_npm() {
  mo_validation_check_started

  mo_validate_command npm || return 1

  local version
  version="$(npm --version 2>/dev/null)" || {
    mo_validation_error "Unable to determine npm version."
    return 1
  }

  local minimum="${1:-10.9.0}"

  if ! command -v python3 >/dev/null 2>&1; then
    mo_validation_error "npm version validation requires Python 3."
    return 1
  fi

  mo_validation_version_at_least "$version" "$minimum" || {
    mo_validation_error "npm $minimum or newer is required."
    return 1
  }

  mo_validation_success "npm version meets minimum requirement: $version"
}

# -----------------------------------------------------------------------------
# 25. Python runtime validation
# -----------------------------------------------------------------------------

mo_validate_python() {
  mo_validation_check_started

  local python="${1:-python3}"
  local minimum="${2:-3.12}"

  mo_validate_command "$python" || return 1

  "$python" -c '
import sys

minimum = tuple(map(int, sys.argv[1].split(".")))

if sys.version_info[:2] < minimum:
    raise SystemExit(1)
' "$minimum" >/dev/null 2>&1 || {
    mo_validation_error "Python $minimum or newer is required."
    return 1
  }

  local version
  version="$("$python" --version 2>&1)" || {
    mo_validation_error "Unable to determine Python version."
    return 1
  }

  mo_validation_success "Python runtime is supported: $version"
}

# -----------------------------------------------------------------------------
# 26. Git repository validation
# -----------------------------------------------------------------------------

mo_validate_git() {
  mo_validation_check_started

  mo_validate_command git || return 1

  if ! git -C "$MEDORBITS_ROOT" rev-parse \
    --is-inside-work-tree >/dev/null 2>&1; then
    mo_validation_error "MedOrbits root is not inside a Git worktree."
    return 1
  fi

  mo_validation_success "Git worktree is available."
}

mo_validate_git_remote() {
  mo_validation_check_started

  local remote="${1:-origin}"

  mo_validate_git || return 1

  if ! git -C "$MEDORBITS_ROOT" remote get-url "$remote" \
    >/dev/null 2>&1; then
    mo_validation_error "Git remote is not configured: $remote"
    return 1
  fi

  mo_validation_success "Git remote is configured: $remote"
}

# -----------------------------------------------------------------------------
# 27. Project structure validation
# -----------------------------------------------------------------------------

mo_validate_project_structure() {
  local failed=0
  local path

  local -a required_directories=(
    "shell"
    "shell/config"
    "shell/functions"
    "shell/tests"
    "src"
    "data"
  )

  local -a required_files=(
    "package.json"
    "server.js"
  )

  for path in "${required_directories[@]}"; do
    mo_validation_check_started

    if [[ -d "$MEDORBITS_ROOT/$path" ]]; then
      mo_validation_success "Project directory exists: $path"
    else
      mo_validation_error "Required project directory missing: $path"
      failed=1
    fi
  done

  for path in "${required_files[@]}"; do
    mo_validation_check_started

    if [[ -f "$MEDORBITS_ROOT/$path" ]]; then
      mo_validation_success "Project file exists: $path"
    else
      mo_validation_error "Required project file missing: $path"
      failed=1
    fi
  done

  return "$failed"
}

# -----------------------------------------------------------------------------
# 28. Batch validation
# -----------------------------------------------------------------------------

mo_validate_all() {
  local failed=0

  mo_validation_log INFO "Starting MedOrbits validation."

  mo_validate_git || failed=1
  mo_validate_command bash || failed=1

  if [[ -f "$MEDORBITS_ROOT/package.json" ]]; then
    mo_validate_json "$MEDORBITS_ROOT/package.json" || failed=1
  else
    mo_validation_error "Root package.json is missing."
    failed=1
  fi

  if command -v node >/dev/null 2>&1; then
    mo_validate_node || failed=1
    mo_validate_npm || failed=1
  else
    mo_validation_error "Node.js is required but is not installed."
    failed=1
  fi

  if command -v python3 >/dev/null 2>&1; then
    mo_validate_python python3 3.12 || failed=1
  else
    mo_validation_warning "Python 3 is unavailable."
  fi

  mo_validate_project_structure || failed=1

  mo_validation_report

  return "$failed"
}

# -----------------------------------------------------------------------------
# 29. Validation report
# -----------------------------------------------------------------------------

mo_validation_report() {
  printf '\n'
  printf '%s\n' '========================================'
  printf '%s\n' 'MEDORBITS VALIDATION REPORT'
  printf '%s\n' '========================================'

  printf 'Module:   %s\n' "$MO_VALIDATION_NAME"
  printf 'Version:  %s\n' "$MO_VALIDATION_VERSION"
  printf 'Root:     %s\n' "$MEDORBITS_ROOT"
  printf 'Checks:   %s\n' "$MO_VALIDATION_CHECKS"
  printf 'Errors:   %s\n' "$MO_VALIDATION_ERRORS"
  printf 'Warnings: %s\n' "$MO_VALIDATION_WARNINGS"

  if (( MO_VALIDATION_ERRORS == 0 )); then
    printf 'Result:   PASSED\n'
  else
    printf 'Result:   FAILED\n'
  fi

  printf '%s\n' '========================================'
}

# -----------------------------------------------------------------------------
# 30. Counter reset
# -----------------------------------------------------------------------------

mo_validation_reset() {
  MO_VALIDATION_ERRORS=0
  MO_VALIDATION_WARNINGS=0
  MO_VALIDATION_CHECKS=0
}

# -----------------------------------------------------------------------------
# 31. Command router
# -----------------------------------------------------------------------------

mo_validate() {
  local command_name="${1:-help}"
  shift || true

  case "$command_name" in
    required)
      mo_validate_required "$@"
      ;;

    nonempty)
      mo_validate_nonempty "$@"
      ;;

    boolean)
      mo_validate_boolean "$@"
      ;;

    integer)
      mo_validate_integer "$@"
      ;;

    number)
      mo_validate_number "$@"
      ;;

    choice)
      mo_validate_choice "$@"
      ;;

    env)
      mo_validate_env "$@"
      ;;

    env-file)
      mo_validate_env_file "$@"
      ;;

    env-template)
      mo_validate_env_template "$@"
      ;;

    file)
      mo_validate_file "$@"
      ;;

    nonempty-file)
      mo_validate_nonempty_file "$@"
      ;;

    writable-file)
      mo_validate_writable_file "$@"
      ;;

    directory)
      mo_validate_directory "$@"
      ;;

    writable-directory)
      mo_validate_writable_directory "$@"
      ;;

    json)
      mo_validate_json "$@"
      ;;

    email)
      mo_validate_email "$@"
      ;;

    url)
      mo_validate_url "$@"
      ;;

    identifier)
      mo_validate_identifier "$@"
      ;;

    command)
      mo_validate_command "$@"
      ;;

    node)
      mo_validate_node "$@"
      ;;

    npm)
      mo_validate_npm "$@"
      ;;

    python)
      mo_validate_python "$@"
      ;;

    git)
      mo_validate_git
      ;;

    git-remote)
      mo_validate_git_remote "$@"
      ;;

    structure)
      mo_validate_project_structure
      ;;

    all)
      mo_validate_all
      ;;

    report)
      mo_validation_report
      ;;

    reset)
      mo_validation_reset
      ;;

    help|--help|-h)
      cat <<'HELP'
MedOrbits Global Validation Utilities

Usage:
  mo_validate <command> [arguments]

Values:
  required <name> <value>
  nonempty <name> <value>
  boolean <name> <value>
  integer <name> <value> [minimum] [maximum]
  number <name> <value>
  choice <name> <value> <allowed...>

Environment:
  env <VARIABLE>
  env-file [path]
  env-template [path]

Files:
  file <path>
  nonempty-file <path>
  writable-file <path>

Directories:
  directory <path>
  writable-directory <path>

Formats:
  json <file>
  email <address>
  url <url>
  identifier <name> <value>

Runtime:
  command <command>
  node [minimum-version]
  npm [minimum-version]
  python [executable] [minimum-version]

Repository:
  git
  git-remote [remote]
  structure

Reports:
  all
  report
  reset
HELP
      ;;

    *)
      mo_validation_error "Unknown validation command: $command_name"
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 32. Public exports
# -----------------------------------------------------------------------------

export MO_VALIDATION_NAME
export MO_VALIDATION_VERSION
export MO_VALIDATION_POLICY

# -----------------------------------------------------------------------------
# 33. Initialization complete
# -----------------------------------------------------------------------------

unset _mo_validation_source
unset _mo_validation_function_dir
unset _mo_validation_detected_root
unset _mo_validation_requested_root

MEDORBITS_VALIDATION_LOADED="true"
export MEDORBITS_VALIDATION_LOADED

# =============================================================================
# END OF MEDORBITS VALIDATION UTILITIES
# =============================================================================
