#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/functions/validation.sh
# Version: 1.0.0
#
# PURPOSE
#   Centralized validation functions for repository scripts and automation.
#
# FEATURES
#   - Required value and environment validation
#   - File and directory validation
#   - Read/write permission checks
#   - JSON syntax validation
#   - Email, URL and identifier validation
#   - Command and runtime validation
#   - Git repository validation
#   - Project structure validation
#   - Batch validation
#   - Logging integration
#
# USAGE
#   source shell/functions/validation.sh
#   mo_validate file package.json
#   mo_validate json package.json
#   mo_validate command node
#   mo_validate all
# =============================================================================

# ---------------------------------------------------------------------------
# ROOT INITIALIZATION
# ---------------------------------------------------------------------------

if [[ -z "${MEDORBITS_ROOT:-}" ]]; then
    MEDORBITS_ROOT="$(
        git rev-parse --show-toplevel 2>/dev/null ||
        pwd
    )"
fi

export MEDORBITS_ROOT

# ---------------------------------------------------------------------------
# LOAD GUARD
# ---------------------------------------------------------------------------

if [[ "${MEDORBITS_VALIDATION_LOADED:-0}" == "1" ]]; then
    return 0
fi

MEDORBITS_VALIDATION_LOADED=1

MO_VALIDATION_VERSION="1.0.0"

MO_VALIDATION_ERRORS=0
MO_VALIDATION_WARNINGS=0
MO_VALIDATION_CHECKS=0

# ---------------------------------------------------------------------------
# LOGGING INTEGRATION
# ---------------------------------------------------------------------------

if [[ -f "$MEDORBITS_ROOT/shell/functions/logging.sh" ]]; then
    source "$MEDORBITS_ROOT/shell/functions/logging.sh"
fi

mo_validation_log() {
    local level="${1:-INFO}"
    shift || true

    if declare -F mo_log >/dev/null 2>&1; then
        mo_log "$level" "[VALIDATION] $*"
    else
        printf '[%s] [VALIDATION] %s\n' "$level" "$*" >&2
    fi
}

mo_validation_error() {
    (( MO_VALIDATION_ERRORS += 1 ))
    mo_validation_log ERROR "$*"
    return 1
}

mo_validation_warning() {
    (( MO_VALIDATION_WARNINGS += 1 ))
    mo_validation_log WARN "$*"
}

mo_validation_success() {
    mo_validation_log SUCCESS "$*"
}

mo_validation_check_started() {
    (( MO_VALIDATION_CHECKS += 1 ))
}

# ---------------------------------------------------------------------------
# VALUE VALIDATION
# ---------------------------------------------------------------------------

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

    if [[ -n "$minimum" ]] && (( value < minimum )); then
        mo_validation_error "$name must be at least $minimum."
        return 1
    fi

    if [[ -n "$maximum" ]] && (( value > maximum )); then
        mo_validation_error "$name must not exceed $maximum."
        return 1
    fi

    mo_validation_success "$name is a valid integer."
}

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

mo_validate_choice() {
    mo_validation_check_started

    local name="${1:-value}"
    local value="${2:-}"
    shift 2 || true

    local option

    for option in "$@"; do
        if [[ "$value" == "$option" ]]; then
            mo_validation_success "$name is an allowed value."
            return 0
        fi
    done

    mo_validation_error "$name has an unsupported value: $value"
}

# ---------------------------------------------------------------------------
# ENVIRONMENT VALIDATION
# ---------------------------------------------------------------------------

mo_validate_env() {
    mo_validation_check_started

    local variable="${1:-}"

    if [[ -z "$variable" ]]; then
        mo_validation_error "Environment variable name is required."
        return 1
    fi

    if [[ -z "${!variable:-}" ]]; then
        mo_validation_error "Required environment variable is missing: $variable"
        return 1
    fi

    mo_validation_success "Environment variable is configured: $variable"
}

mo_validate_env_file() {
    mo_validation_check_started

    local file="${1:-${MEDORBITS_ROOT}/.env}"

    if [[ ! -f "$file" ]]; then
        mo_validation_error "Environment file not found: $file"
        return 1
    fi

    if [[ ! -r "$file" ]]; then
        mo_validation_error "Environment file is not readable: $file"
        return 1
    fi

    mo_validation_success "Environment file is readable: $file"
}

mo_validate_env_template() {
    mo_validation_check_started

    local file="${1:-${MEDORBITS_ROOT}/.env.example}"

    if [[ ! -f "$file" ]]; then
        mo_validation_error "Environment template not found: $file"
        return 1
    fi

    mo_validation_success "Environment template exists: $file"
}

# ---------------------------------------------------------------------------
# FILE VALIDATION
# ---------------------------------------------------------------------------

mo_validate_file() {
    mo_validation_check_started

    local file="${1:-}"

    if [[ -z "$file" ]]; then
        mo_validation_error "File path is required."
        return 1
    fi

    if [[ ! -f "$file" ]]; then
        mo_validation_error "File does not exist: $file"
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

mo_validate_writable_file() {
    mo_validation_check_started

    local file="${1:-}"

    if [[ -z "$file" ]]; then
        mo_validation_error "File path is required."
        return 1
    fi

    if [[ -e "$file" ]]; then
        [[ -f "$file" && -w "$file" ]] || {
            mo_validation_error "File is not writable: $file"
            return 1
        }
    else
        local parent
        parent="$(dirname "$file")"

        [[ -d "$parent" && -w "$parent" ]] || {
            mo_validation_error "Parent directory is not writable: $parent"
            return 1
        }
    fi

    mo_validation_success "File destination is writable: $file"
}

# ---------------------------------------------------------------------------
# DIRECTORY VALIDATION
# ---------------------------------------------------------------------------

mo_validate_directory() {
    mo_validation_check_started

    local directory="${1:-}"

    if [[ -z "$directory" ]]; then
        mo_validation_error "Directory path is required."
        return 1
    fi

    if [[ ! -d "$directory" ]]; then
        mo_validation_error "Directory does not exist: $directory"
        return 1
    fi

    if [[ ! -r "$directory" ]]; then
        mo_validation_error "Directory is not readable: $directory"
        return 1
    fi

    mo_validation_success "Directory is valid: $directory"
}

mo_validate_writable_directory() {
    mo_validation_check_started

    local directory="${1:-}"

    if [[ ! -d "$directory" ]]; then
        mo_validation_error "Directory does not exist: $directory"
        return 1
    fi

    if [[ ! -w "$directory" ]]; then
        mo_validation_error "Directory is not writable: $directory"
        return 1
    fi

    mo_validation_success "Directory is writable: $directory"
}

# ---------------------------------------------------------------------------
# JSON VALIDATION
# ---------------------------------------------------------------------------

mo_validate_json() {
    mo_validation_check_started

    local file="${1:-}"

    if [[ -z "$file" ]]; then
        mo_validation_error "JSON file path is required."
        return 1
    fi

    if [[ ! -f "$file" ]]; then
        mo_validation_error "JSON file not found: $file"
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

with open(sys.argv[1], encoding="utf-8") as file:
    json.load(file)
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

    mo_validation_success "JSON is valid: $file"
}

# ---------------------------------------------------------------------------
# EMAIL VALIDATION
# ---------------------------------------------------------------------------

mo_validate_email() {
    mo_validation_check_started

    local email="${1:-}"

    if [[ ! "$email" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
        mo_validation_error "Invalid email address."
        return 1
    fi

    mo_validation_success "Email format is valid."
}

# ---------------------------------------------------------------------------
# URL VALIDATION
# ---------------------------------------------------------------------------

mo_validate_url() {
    mo_validation_check_started

    local url="${1:-}"

    if [[ ! "$url" =~ ^https?://[^[:space:]]+$ ]]; then
        mo_validation_error "Invalid HTTP or HTTPS URL."
        return 1
    fi

    mo_validation_success "URL format is valid."
}

# ---------------------------------------------------------------------------
# IDENTIFIER VALIDATION
# ---------------------------------------------------------------------------

mo_validate_identifier() {
    mo_validation_check_started

    local name="${1:-identifier}"
    local value="${2:-}"

    if [[ ! "$value" =~ ^[A-Za-z_][A-Za-z0-9_-]*$ ]]; then
        mo_validation_error "Invalid $name: $value"
        return 1
    fi

    mo_validation_success "$name is valid."
}

# ---------------------------------------------------------------------------
# COMMAND VALIDATION
# ---------------------------------------------------------------------------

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

    mo_validation_success "Command available: $command_name"
}

# ---------------------------------------------------------------------------
# RUNTIME VALIDATION
# ---------------------------------------------------------------------------

mo_validate_node() {
    mo_validation_check_started

    mo_validate_command node || return 1

    local version
    version="$(node -p 'process.versions.node' 2>/dev/null)" || return 1

    local major="${version%%.*}"
    local minimum="${1:-22}"

    if (( major < minimum )); then
        mo_validation_error "Node.js $minimum or newer is required. Found $version."
        return 1
    fi

    mo_validation_success "Node.js runtime: $version"
}

mo_validate_npm() {
    mo_validation_check_started

    mo_validate_command npm || return 1

    local version
    version="$(npm --version 2>/dev/null)" || return 1

    mo_validation_success "npm runtime: $version"
}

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
' "$minimum" || {
        mo_validation_error "Python $minimum or newer is required."
        return 1
    }

    mo_validation_success "Python runtime meets minimum version $minimum."
}

# ---------------------------------------------------------------------------
# GIT VALIDATION
# ---------------------------------------------------------------------------

mo_validate_git() {
    mo_validation_check_started

    mo_validate_command git || return 1

    if ! git -C "$MEDORBITS_ROOT" rev-parse \
        --is-inside-work-tree >/dev/null 2>&1; then
        mo_validation_error "MedOrbits root is not a Git repository."
        return 1
    fi

    mo_validation_success "Git repository is available."
}

mo_validate_git_remote() {
    mo_validation_check_started

    local remote="${1:-origin}"

    mo_validate_git || return 1

    if ! git -C "$MEDORBITS_ROOT" remote get-url "$remote" >/dev/null 2>&1; then
        mo_validation_error "Git remote is not configured: $remote"
        return 1
    fi

    mo_validation_success "Git remote is configured: $remote"
}

# ---------------------------------------------------------------------------
# PROJECT STRUCTURE VALIDATION
# ---------------------------------------------------------------------------

mo_validate_project_structure() {
    local failed=0
    local path

    local -a required_paths=(
        "package.json"
        "shell"
        "shell/functions"
        "scripts"
        "src"
        "data"
    )

    for path in "${required_paths[@]}"; do
        mo_validation_check_started

        if [[ ! -e "${MEDORBITS_ROOT}/${path}" ]]; then
            mo_validation_error "Required project path missing: $path"
            failed=1
        else
            mo_validation_success "Project path exists: $path"
        fi
    done

    return "$failed"
}

# ---------------------------------------------------------------------------
# BATCH VALIDATION
# ---------------------------------------------------------------------------

mo_validate_all() {
    local failed=0

    mo_validation_log INFO "Starting MedOrbits validation."

    mo_validate_git || failed=1

    mo_validate_command bash || failed=1
    mo_validate_command git || failed=1

    if [[ -f "${MEDORBITS_ROOT}/package.json" ]]; then
        mo_validate_json "${MEDORBITS_ROOT}/package.json" || failed=1
    else
        mo_validation_warning "package.json not found."
    fi

    if command -v node >/dev/null 2>&1; then
        mo_validate_node 22 || failed=1
        mo_validate_npm || failed=1
    else
        mo_validation_warning "Node.js is not installed."
    fi

    if command -v python3 >/dev/null 2>&1; then
        mo_validate_python python3 3.12 || failed=1
    else
        mo_validation_warning "Python 3 is not installed."
    fi

    mo_validate_project_structure || failed=1

    mo_validation_report

    return "$failed"
}

# ---------------------------------------------------------------------------
# VALIDATION REPORT
# ---------------------------------------------------------------------------

mo_validation_report() {
    printf '\n'
    printf '%s\n' '========================================'
    printf '%s\n' 'MEDORBITS VALIDATION REPORT'
    printf '%s\n' '========================================'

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

mo_validation_reset() {
    MO_VALIDATION_ERRORS=0
    MO_VALIDATION_WARNINGS=0
    MO_VALIDATION_CHECKS=0
}

# ---------------------------------------------------------------------------
# COMMAND ROUTER
# ---------------------------------------------------------------------------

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
            mo_validate_npm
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
MedOrbits Validation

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

Files and directories:
  file <path>
  nonempty-file <path>
  writable-file <path>
  directory <path>
  writable-directory <path>

Formats:
  json <file>
  email <address>
  url <url>
  identifier <name> <value>

Runtime:
  command <command>
  node [minimum-major-version]
  npm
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

# ---------------------------------------------------------------------------
# INITIALIZATION
# ---------------------------------------------------------------------------

if [[ "${MEDORBITS_VALIDATION_QUIET_INIT:-0}" != "1" ]]; then
    mo_validation_log DEBUG \
        "Validation module v${MO_VALIDATION_VERSION} initialized."
fi
