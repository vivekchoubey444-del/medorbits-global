
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- COMMON GIT HOOK LIBRARY
# ==============================================================================
#
# File:
#   .husky/scripts/lib/common.sh
#
# Purpose:
#   Shared utility library for MedOrbits Git hooks.
#
# Compatibility:
#   - POSIX sh
#   - Husky 9
#   - Git 2.30+
#   - Node.js 22+
#
# Design:
#   - Safe repository-relative path handling
#   - Portable shell utilities
#   - Consistent logging and error handling
#   - Configuration file discovery
#   - Optional dependency detection
#   - No modification of Husky-generated files
#
# IMPORTANT:
#   Source this file from another hook script:
#
#     . "$(git rev-parse --show-toplevel)/.husky/scripts/lib/common.sh"
#
#   Do not execute this file directly.
#
# ==============================================================================

# Prevent duplicate initialization.
if [ "${MEDORBITS_COMMON_SH_LOADED:-0}" = "1" ]; then
    return 0
fi

MEDORBITS_COMMON_SH_LOADED=1

# ------------------------------------------------------------------------------
# Shell safety
# ------------------------------------------------------------------------------

umask 077

# ------------------------------------------------------------------------------
# Constants
# ------------------------------------------------------------------------------

MEDORBITS_PROJECT_NAME="MedOrbits"
MEDORBITS_PROJECT_VERSION="3.0"

MEDORBITS_HOOKS_DIRECTORY=".husky"
MEDORBITS_CONFIG_DIRECTORY=".husky/config"
MEDORBITS_SCRIPTS_DIRECTORY=".husky/scripts"
MEDORBITS_LOG_DIRECTORY=".husky/logs"

MEDORBITS_HOOKS_CONFIG=".husky/config/hooks.json"
MEDORBITS_BRANCH_CONFIG=".husky/config/branch-rules.json"
MEDORBITS_COMMIT_CONFIG=".husky/config/commit-rules.json"
MEDORBITS_SECURITY_CONFIG=".husky/config/security-rules.json"
MEDORBITS_VALIDATION_CONFIG=".husky/config/validation-rules.json"

MEDORBITS_DEFAULT_LOG_LEVEL="info"
MEDORBITS_MAX_MESSAGE_LENGTH=10000

# ------------------------------------------------------------------------------
# Environment defaults
# ------------------------------------------------------------------------------

MEDORBITS_HOOK_VERBOSE="${MEDORBITS_HOOK_VERBOSE:-0}"
MEDORBITS_HOOK_LOGGING="${MEDORBITS_HOOK_LOGGING:-0}"
MEDORBITS_HOOK_RUN_NPM="${MEDORBITS_HOOK_RUN_NPM:-0}"

# ------------------------------------------------------------------------------
# Internal state
# ------------------------------------------------------------------------------

MEDORBITS_ERRORS=0
MEDORBITS_WARNINGS=0
MEDORBITS_CHECKS=0

MEDORBITS_CURRENT_HOOK="${MEDORBITS_CURRENT_HOOK:-unknown}"
MEDORBITS_LOG_FILE="${MEDORBITS_LOG_FILE:-}"

MEDORBITS_INITIALIZED=0

# ------------------------------------------------------------------------------
# Utility: command availability
# ------------------------------------------------------------------------------

medorbits_command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# ------------------------------------------------------------------------------
# Utility: output
# ------------------------------------------------------------------------------

medorbits_timestamp() {
    date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null || printf '%s\n' "unknown-time"
}

medorbits_print() {
    printf '%s\n' "$*"
}

medorbits_info() {
    printf '[MedOrbits] INFO: %s\n' "$*"
}

medorbits_success() {
    printf '[MedOrbits] OK: %s\n' "$*"
}

medorbits_warning() {
    MEDORBITS_WARNINGS=$((MEDORBITS_WARNINGS + 1))
    printf '[MedOrbits] WARNING: %s\n' "$*" >&2
}

medorbits_error() {
    MEDORBITS_ERRORS=$((MEDORBITS_ERRORS + 1))
    printf '[MedOrbits] ERROR: %s\n' "$*" >&2
}

medorbits_debug() {
    if [ "$MEDORBITS_HOOK_VERBOSE" = "1" ]; then
        printf '[MedOrbits] DEBUG: %s\n' "$*" >&2
    fi
}

# ------------------------------------------------------------------------------
# Logging
# ------------------------------------------------------------------------------

medorbits_log() {
    [ "$MEDORBITS_HOOK_LOGGING" = "1" ] || return 0

    [ -n "$MEDORBITS_LOG_FILE" ] || return 0

    # Never log environment variables, credentials or arbitrary file contents.
    # Callers should provide only sanitized diagnostic messages.

    if [ -d "$(dirname "$MEDORBITS_LOG_FILE")" ]; then
        printf '%s [%s] [%s] %s\n' \
            "$(medorbits_timestamp)" \
            "$MEDORBITS_PROJECT_NAME" \
            "$MEDORBITS_CURRENT_HOOK" \
            "$*" >> "$MEDORBITS_LOG_FILE" 2>/dev/null || {
                medorbits_warning "Unable to write local hook log."
                return 0
            }

        chmod 600 "$MEDORBITS_LOG_FILE" 2>/dev/null || true
    fi

    return 0
}

medorbits_log_info() {
    medorbits_log "INFO: $*"
}

medorbits_log_warning() {
    medorbits_log "WARNING: $*"
}

medorbits_log_error() {
    medorbits_log "ERROR: $*"
}

# ------------------------------------------------------------------------------
# Repository discovery
# ------------------------------------------------------------------------------

medorbits_find_repository_root() {
    if ! medorbits_command_exists git; then
        return 1
    fi

    git rev-parse --show-toplevel 2>/dev/null
}

medorbits_find_git_directory() {
    if ! medorbits_command_exists git; then
        return 1
    fi

    git rev-parse --absolute-git-dir 2>/dev/null
}

medorbits_is_git_repository() {
    medorbits_command_exists git || return 1
    git rev-parse --is-inside-work-tree >/dev/null 2>&1
}

medorbits_require_git_repository() {
    if ! medorbits_is_git_repository; then
        medorbits_error "This command must run inside a Git working tree."
        return 1
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Repository initialization
# ------------------------------------------------------------------------------

medorbits_initialize() {
    [ "$MEDORBITS_INITIALIZED" = "1" ] && return 0

    if ! medorbits_require_git_repository; then
        return 1
    fi

    MEDORBITS_ROOT="$(medorbits_find_repository_root)" || {
        medorbits_error "Unable to determine repository root."
        return 1
    }

    MEDORBITS_GIT_DIR="$(medorbits_find_git_directory)" || {
        medorbits_error "Unable to determine Git metadata directory."
        return 1
    }

    if [ ! -d "$MEDORBITS_ROOT" ]; then
        medorbits_error "Repository root does not exist."
        return 1
    fi

    MEDORBITS_HOOKS_ROOT="$MEDORBITS_ROOT/$MEDORBITS_HOOKS_DIRECTORY"
    MEDORBITS_CONFIG_ROOT="$MEDORBITS_ROOT/$MEDORBITS_CONFIG_DIRECTORY"
    MEDORBITS_SCRIPTS_ROOT="$MEDORBITS_ROOT/$MEDORBITS_SCRIPTS_DIRECTORY"
    MEDORBITS_LOG_ROOT="$MEDORBITS_ROOT/$MEDORBITS_LOG_DIRECTORY"

    MEDORBITS_INITIALIZED=1

    medorbits_debug "Repository initialized."
    medorbits_debug "Hook: $MEDORBITS_CURRENT_HOOK"

    return 0
}

# ------------------------------------------------------------------------------
# Repository path utilities
# ------------------------------------------------------------------------------

medorbits_root_path() {
    [ "$MEDORBITS_INITIALIZED" = "1" ] || medorbits_initialize || return 1

    case "$1" in
        ""|/*)
            medorbits_error "Expected a non-empty repository-relative path."
            return 1
            ;;
        *..*)
            medorbits_error "Parent-directory references are not allowed."
            return 1
            ;;
    esac

    printf '%s/%s\n' "$MEDORBITS_ROOT" "$1"
}

medorbits_file_exists() {
    [ -f "$1" ]
}

medorbits_directory_exists() {
    [ -d "$1" ]
}

medorbits_require_file() {
    if [ ! -f "$1" ]; then
        medorbits_error "Required file is missing: $1"
        return 1
    fi

    return 0
}

medorbits_require_directory() {
    if [ ! -d "$1" ]; then
        medorbits_error "Required directory is missing: $1"
        return 1
    fi

    return 0
}

medorbits_file_is_empty() {
    [ ! -s "$1" ]
}

medorbits_file_size() {
    if [ ! -f "$1" ]; then
        return 1
    fi

    wc -c < "$1" | tr -d '[:space:]'
}

# ------------------------------------------------------------------------------
# Configuration utilities
# ------------------------------------------------------------------------------

medorbits_config_path() {
    [ "$MEDORBITS_INITIALIZED" = "1" ] || medorbits_initialize || return 1

    case "$1" in
        ""|/*|*..*)
            medorbits_error "Invalid configuration path."
            return 1
            ;;
    esac

    printf '%s/%s\n' "$MEDORBITS_ROOT" "$1"
}

medorbits_require_config() {
    CONFIG_PATH="$(medorbits_config_path "$1")" || return 1

    if [ ! -f "$CONFIG_PATH" ]; then
        medorbits_error "Required configuration is missing: $1"
        return 1
    fi

    if [ ! -s "$CONFIG_PATH" ]; then
        medorbits_error "Configuration file is empty: $1"
        return 1
    fi

    return 0
}

medorbits_validate_json() {
    JSON_FILE="$1"

    [ -f "$JSON_FILE" ] || {
        medorbits_error "JSON file does not exist."
        return 1
    }

    if medorbits_command_exists python3; then
        python3 -c '
import json
import sys

path = sys.argv[1]

try:
    def reject_duplicates(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("Duplicate JSON key")
            result[key] = value
        return result

    with open(path, "r", encoding="utf-8") as file:
        json.load(file, object_pairs_hook=reject_duplicates)

except Exception:
    sys.exit(1)
' "$JSON_FILE" || {
            medorbits_error "Invalid JSON configuration: $JSON_FILE"
            return 1
        }

        return 0
    fi

    if medorbits_command_exists node; then
        node -e '
const fs = require("node:fs");

try {
  JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
} catch {
  process.exit(1);
}
' "$JSON_FILE" || {
            medorbits_error "Invalid JSON configuration: $JSON_FILE"
            return 1
        }

        return 0
    fi

    medorbits_error "JSON validation requires Python 3 or Node.js."
    return 1
}

# ------------------------------------------------------------------------------
# Git utilities
# ------------------------------------------------------------------------------

medorbits_current_branch() {
    git symbolic-ref --quiet --short HEAD 2>/dev/null || true
}

medorbits_current_commit() {
    git rev-parse --verify HEAD 2>/dev/null || true
}

medorbits_is_detached_head() {
    ! git symbolic-ref --quiet HEAD >/dev/null 2>&1
}

medorbits_has_staged_changes() {
    git diff --cached --quiet --exit-code
    RESULT=$?

    [ "$RESULT" -ne 0 ]
}

medorbits_has_uncommitted_changes() {
    ! git diff --quiet --exit-code ||
        ! git diff --cached --quiet --exit-code
}

medorbits_check_staged_whitespace() {
    git diff --cached --check
}

medorbits_is_valid_commit() {
    git cat-file -e "$1^{commit}" 2>/dev/null
}

# ------------------------------------------------------------------------------
# Dependency validation
# ------------------------------------------------------------------------------

medorbits_require_command() {
    REQUIRED_COMMAND="$1"

    if ! medorbits_command_exists "$REQUIRED_COMMAND"; then
        medorbits_error "Required command is unavailable: $REQUIRED_COMMAND"
        return 1
    fi

    return 0
}

medorbits_optional_command() {
    OPTIONAL_COMMAND="$1"

    if ! medorbits_command_exists "$OPTIONAL_COMMAND"; then
        medorbits_warning "Optional command is unavailable: $OPTIONAL_COMMAND"
        return 1
    fi

    return 0
}

medorbits_node_version() {
    medorbits_command_exists node || return 1
    node --version 2>/dev/null
}

medorbits_npm_version() {
    medorbits_command_exists npm || return 1
    npm --version 2>/dev/null
}

medorbits_python_version() {
    if medorbits_command_exists python3; then
        python3 --version 2>/dev/null
    elif medorbots_command_exists python; then
        python --version 2>/dev/null
    else
        return 1
    fi
}

# ------------------------------------------------------------------------------
# Validation counters
# ------------------------------------------------------------------------------

medorbits_record_check() {
    MEDORBITS_CHECKS=$((MEDORBITS_CHECKS + 1))
}

medorbits_record_error() {
    MEDORBITS_ERRORS=$((MEDORBITS_ERRORS + 1))
}

medorbits_record_warning() {
    MEDORBITS_WARNINGS=$((MEDORBITS_WARNINGS + 1))
}

medorbits_get_error_count() {
    printf '%s\n' "$MEDORBITS_ERRORS"
}

medorbits_get_warning_count() {
    printf '%s\n' "$MEDORBITS_WARNINGS"
}

medorbots_get_check_count() {
    printf '%s\n' "$MEDORBITS_CHECKS"
}

medorbots_validation_passed() {
    [ "$MEDORBITS_ERRORS" -eq 0 ]
}

medorbots_print_summary() {
    printf '\n'
    printf '%s\n' "----------------------------------------"
    printf '%s\n' "MedOrbits Hook Validation Summary"
    printf '%s\n' "----------------------------------------"
    printf 'Checks:   %s\n' "$MEDORBITS_CHECKS"
    printf 'Warnings: %s\n' "$MEDORBITS_WARNINGS"
    printf 'Errors:   %s\n' "$MEDORBITS_ERRORS"
    printf '%s\n' "----------------------------------------"

    [ "$MEDORBITS_ERRORS" -eq 0 ]
}

# ------------------------------------------------------------------------------
# Safe cleanup
# ------------------------------------------------------------------------------

medorbots_cleanup_file() {
    CLEANUP_FILE="$1"

    [ -n "$CLEANUP_FILE" ] || return 0

    case "$CLEANUP_FILE" in
        "$MEDORBITS_ROOT"/*)
            [ -f "$CLEANUP_FILE" ] || return 0
            rm -f "$CLEANUP_FILE"
            ;;
        *)
            medorbots_warning "Refusing cleanup outside repository root."
            return 1
            ;;
    esac
}

# ------------------------------------------------------------------------------
# Hook initialization
# ------------------------------------------------------------------------------

medorbots_initialize_hook() {
    HOOK_NAME="${1:-unknown}"

    case "$HOOK_NAME" in
        pre-commit|prepare-commit-msg|commit-msg|applypatch-msg|post-commit|pre-push|post-checkout|post-merge|post-rewrite)
            MEDORBITs_CURRENT_HOOK="$HOOK_NAME"
            MEDORBITs_CURRENT_HOOK="$HOOK_NAME"
            MEDORBITS_CURRENT_HOOK="$HOOK_NAME"
            ;;
        *)
            medorbots_warning "Unknown hook name: $HOOK_NAME"
            MEDORBITS_CURRENT_HOOK="$HOOK_NAME"
            ;;
    esac

    medorbots_initialize || return 1

    if [ "$MEDORBITS_HOOK_LOGGING" = "1" ]; then
        if [ ! -d "$MEDORBITS_LOG_ROOT" ]; then
            mkdir -p "$MEDORBITS_LOG_ROOT" 2>/dev/null || {
                medorbots_warning "Unable to create hook log directory."
            }
        fi

        MEDORBITS_LOG_FILE="$MEDORBITS_LOG_ROOT/$HOOK_NAME.log"
    fi

    medorbots_log_info "Hook started."
    medorbots_info "Executing $HOOK_NAME."

    return 0
}

# ------------------------------------------------------------------------------
# Hook completion
# ------------------------------------------------------------------------------

medorbots_finish_hook() {
    EXIT_STATUS="${1:-0}"

    medorbots_log_info "Hook finished with exit status $EXIT_STATUS."

    if [ "$EXIT_STATUS" -eq 0 ]; then
        medorbots_success "$MEDORBITs_CURRENT_HOOK completed."
    else
        medorbots_error "$MEDORBITs_CURRENT_HOOK failed."
    fi

    return "$EXIT_STATUS"
}

# ------------------------------------------------------------------------------
# Initialization
# ------------------------------------------------------------------------------

# Discover repository automatically when sourced from an active Git hook.
# Explicit hook initialization can be performed by the caller.

if medorbots_is_git_repository; then
    medorbots_initialize >/dev/null 2>&1 || true
fi

return 0
