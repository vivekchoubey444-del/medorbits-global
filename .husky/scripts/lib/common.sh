#!/usr/bin/env sh
# =============================================================================
# MEDORBITS -- COMMON GIT HOOK LIBRARY
# File: .husky/scripts/lib/common.sh
# Version: 4.0.0 | POSIX Shell | Husky 9.x
# Compatibility: Git >= 2.30 | Node.js >= 22 | npm >= 10.8
#
# Shared utilities for MedOrbits Git hooks.
# Source only; never execute directly.
# =============================================================================

# 01. Prevent duplicate initialization
if [ "${MEDORBITS_COMMON_SH_LOADED:-0}" = "1" ]; then
    return 0
fi
MEDORBITS_COMMON_SH_LOADED=1

umask 077

# 02. Project configuration
MEDORBITS_PROJECT_NAME="MedOrbits"
MEDORBITS_PROJECT_VERSION="4.0.0"

MEDORBITS_HOOKS_DIRECTORY=".husky"
MEDORBITS_CONFIG_DIRECTORY=".husky/config"
MEDORBITS_SCRIPTS_DIRECTORY=".husky/scripts"
MEDORBITS_LOG_DIRECTORY=".husky/logs"

MEDORBITS_HOOKS_CONFIG=".husky/config/hooks.json"
MEDORBITS_BRANCH_CONFIG=".husky/config/branch-rules.json"
MEDORBITS_COMMIT_CONFIG=".husky/config/commit-rules.json"
MEDORBITS_SECURITY_CONFIG=".husky/config/security-rules.json"
MEDORBITS_VALIDATION_CONFIG=".husky/config/validation-rules.json"

MEDORBITS_MAX_MESSAGE_LENGTH=10000

# 03. Environment defaults
MEDORBITS_HOOK_VERBOSE="${MEDORBITS_HOOK_VERBOSE:-0}"
MEDORBITS_HOOK_LOGGING="${MEDORBITS_HOOK_LOGGING:-0}"
MEDORBITS_HOOK_RUN_NPM="${MEDORBITS_HOOK_RUN_NPM:-0}"

# 04. Runtime state
MEDORBITS_ERRORS=0
MEDORBITS_WARNINGS=0
MEDORBITS_CHECKS=0
MEDORBITS_INITIALIZED=0

MEDORBITS_CURRENT_HOOK="${MEDORBITS_CURRENT_HOOK:-unknown}"
MEDORBITS_LOG_FILE="${MEDORBITS_LOG_FILE:-}"

MEDORBITS_ROOT=""
MEDORBITS_GIT_DIR=""
MEDORBITS_HOOKS_ROOT=""
MEDORBITS_CONFIG_ROOT=""
MEDORBITS_SCRIPTS_ROOT=""
MEDORBITS_LOG_ROOT=""

# =============================================================================
# 05. COMMAND AND OUTPUT UTILITIES
# =============================================================================

medorbits_command_exists() {
    command -v "$1" >/dev/null 2>&1
}

medorbits_timestamp() {
    date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null ||
        printf '%s\n' "unknown-time"
}

medorbits_print() {
    printf '%s\n' "$*"
}

medorbits_info() {
    printf '[%s] INFO: %s\n' "$MEDORBITS_PROJECT_NAME" "$*"
}

medorbits_success() {
    printf '[%s] OK: %s\n' "$MEDORBITS_PROJECT_NAME" "$*"
}

medorbits_warning() {
    MEDORBITS_WARNINGS=$((MEDORBITS_WARNINGS + 1))
    printf '[%s] WARNING: %s\n' "$MEDORBITS_PROJECT_NAME" "$*" >&2
}

medorbits_error() {
    MEDORBITS_ERRORS=$((MEDORBITS_ERRORS + 1))
    printf '[%s] ERROR: %s\n' "$MEDORBITS_PROJECT_NAME" "$*" >&2
}

medorbits_debug() {
    [ "$MEDORBITS_HOOK_VERBOSE" = "1" ] || return 0
    printf '[%s] DEBUG: %s\n' "$MEDORBITS_PROJECT_NAME" "$*" >&2
}

# =============================================================================
# 06. LOCAL LOGGING
# =============================================================================

medorbits_log() {
    [ "$MEDORBITS_HOOK_LOGGING" = "1" ] || return 0
    [ -n "$MEDORBITS_LOG_FILE" ] || return 0

    LOG_PARENT=$(dirname "$MEDORBITS_LOG_FILE") || return 0
    [ -d "$LOG_PARENT" ] || return 0

    (
        umask 077
        printf '%s [%s] [%s] %s\n' \
            "$(medorbits_timestamp)" \
            "$MEDORBITS_PROJECT_NAME" \
            "$MEDORBITS_CURRENT_HOOK" \
            "$*" >> "$MEDORBITS_LOG_FILE"

        chmod 600 "$MEDORBITS_LOG_FILE" 2>/dev/null || :
    ) 2>/dev/null || return 0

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

# =============================================================================
# 07. GIT REPOSITORY DISCOVERY
# =============================================================================

medorbits_find_repository_root() {
    medorbits_command_exists git || return 1
    git rev-parse --show-toplevel 2>/dev/null
}

medorbits_find_git_directory() {
    medorbits_command_exists git || return 1
    git rev-parse --absolute-git-dir 2>/dev/null
}

medorbits_is_git_repository() {
    medorbits_command_exists git &&
        git rev-parse --is-inside-work-tree >/dev/null 2>&1
}

medorbits_require_git_repository() {
    if ! medorbits_is_git_repository; then
        medorbits_error "A Git working tree is required."
        return 1
    fi
    return 0
}

# =============================================================================
# 08. REPOSITORY INITIALIZATION
# =============================================================================

medorbits_initialize() {
    [ "$MEDORBITS_INITIALIZED" = "1" ] && return 0

    medorbits_require_git_repository || return 1

    MEDORBITS_ROOT=$(medorbits_find_repository_root) || {
        medorbits_error "Unable to determine repository root."
        return 1
    }

    MEDORBITS_GIT_DIR=$(medorbits_find_git_directory) || {
        medorbits_error "Unable to determine Git metadata directory."
        return 1
    }

    [ -d "$MEDORBITS_ROOT" ] || {
        medorbits_error "Repository root is unavailable."
        return 1
    }

    MEDORBITS_HOOKS_ROOT="$MEDORBITS_ROOT/.husky"
    MEDORBITS_CONFIG_ROOT="$MEDORBITS_ROOT/.husky/config"
    MEDORBITS_SCRIPTS_ROOT="$MEDORBITS_ROOT/.husky/scripts"
    MEDORBITS_LOG_ROOT="$MEDORBITS_ROOT/.husky/logs"

    MEDORBITS_INITIALIZED=1
    medorbits_debug "Repository initialized: $MEDORBITS_ROOT"

    return 0
}

# =============================================================================
# 09. SAFE REPOSITORY PATH UTILITIES
# =============================================================================

medorbits_valid_relative_path() {
    case "$1" in
        ""|/*|..|../*|*/../*|*/..|./*|*/./*|*/.)
            return 1
            ;;
        *)
            return 0
            ;;
    esac
}

medorbits_root_path() {
    medorbits_initialize || return 1
    medorbits_valid_relative_path "$1" || {
        medorbits_error "Invalid repository-relative path."
        return 1
    }

    printf '%s/%s\n' "$MEDORBITS_ROOT" "$1"
}

medorbits_config_path() {
    medorbits_initialize || return 1
    medorbits_valid_relative_path "$1" || {
        medorbits_error "Invalid configuration path."
        return 1
    }

    printf '%s/%s\n' "$MEDORBITS_ROOT" "$1"
}

medorbits_file_exists() {
    [ -f "$1" ]
}

medorbits_directory_exists() {
    [ -d "$1" ]
}

medorbits_file_is_empty() {
    [ ! -s "$1" ]
}

medorbits_require_file() {
    [ -f "$1" ] || {
        medorbits_error "Required file is missing: $1"
        return 1
    }
}

medorbits_require_directory() {
    [ -d "$1" ] || {
        medorbits_error "Required directory is missing: $1"
        return 1
    }
}

medorbits_file_size() {
    [ -f "$1" ] || return 1
    wc -c < "$1" | tr -d '[:space:]'
}

# =============================================================================
# 10. CONFIGURATION VALIDATION
# =============================================================================

medorbits_require_config() {
    CONFIG_PATH=$(medorbits_config_path "$1") || return 1

    [ -s "$CONFIG_PATH" ] || {
        medorbits_error "Configuration missing or empty: $1"
        return 1
    }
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

def reject_duplicates(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON key")
        result[key] = value
    return result

try:
    with open(sys.argv[1], encoding="utf-8") as source:
        json.load(source, object_pairs_hook=reject_duplicates)
except (OSError, ValueError, UnicodeError):
    sys.exit(1)
' "$JSON_FILE" || {
            medorbits_error "Invalid JSON: $JSON_FILE"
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
            medorbits_error "Invalid JSON: $JSON_FILE"
            return 1
        }
        return 0
    fi

    medorbits_error "JSON validation requires Python 3 or Node.js."
    return 1
}

# =============================================================================
# 11. GIT STATE UTILITIES
# =============================================================================

medorbits_current_branch() {
    git symbolic-ref --quiet --short HEAD 2>/dev/null || :
}

medorbits_current_commit() {
    git rev-parse --verify HEAD 2>/dev/null || :
}

medorbits_is_detached_head() {
    ! git symbolic-ref --quiet HEAD >/dev/null 2>&1
}

medorbits_has_staged_changes() {
    git diff --cached --quiet --exit-code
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

# =============================================================================
# 12. DEPENDENCY VALIDATION
# =============================================================================

medorbits_require_command() {
    medorbits_command_exists "$1" || {
        medorbits_error "Required command unavailable: $1"
        return 1
    }
}

medorbits_optional_command() {
    medorbits_command_exists "$1" || {
        medorbits_warning "Optional command unavailable: $1"
        return 1
    }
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
    elif medorbits_command_exists python; then
        python --version 2>/dev/null
    else
        return 1
    fi
}

# =============================================================================
# 13. VALIDATION COUNTERS
# =============================================================================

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

medorbits_get_check_count() {
    printf '%s\n' "$MEDORBITS_CHECKS"
}

medorbits_validation_passed() {
    [ "$MEDORBITS_ERRORS" -eq 0 ]
}

medorbits_print_summary() {
    printf '\n----------------------------------------\n'
    printf '%s\n' "MedOrbits Hook Validation Summary"
    printf 'Checks: %s | Warnings: %s | Errors: %s\n' \
        "$MEDORBITS_CHECKS" \
        "$MEDORBITS_WARNINGS" \
        "$MEDORBITS_ERRORS"
    printf '%s\n' "----------------------------------------"

    medorbits_validation_passed
}

# =============================================================================
# 14. SAFE CLEANUP
# =============================================================================

medorbits_cleanup_file() {
    CLEANUP_FILE="$1"

    [ -n "$CLEANUP_FILE" ] || return 0
    medorbits_initialize || return 1

    case "$CLEANUP_FILE" in
        "$MEDORBITS_ROOT"/*)
            [ -f "$CLEANUP_FILE" ] || return 0
            rm -f "$CLEANUP_FILE"
            ;;
        *)
            medorbits_warning "Cleanup outside repository refused."
            return 1
            ;;
    esac
}

# =============================================================================
# 15. HOOK INITIALIZATION
# =============================================================================

medorbits_initialize_hook() {
    MEDORBITS_CURRENT_HOOK="${1:-unknown}"

    case "$MEDORBITS_CURRENT_HOOK" in
        pre-commit|prepare-commit-msg|commit-msg|applypatch-msg|\
        post-commit|pre-push|post-checkout|post-merge|post-rewrite)
            ;;
        *)
            medorbits_warning "Unrecognized hook: $MEDORBITS_CURRENT_HOOK"
            ;;
    esac

    medorbits_initialize || return 1

    if [ "$MEDORBITS_HOOK_LOGGING" = "1" ]; then
        mkdir -p "$MEDORBITS_LOG_ROOT" 2>/dev/null || {
            medorbits_warning "Unable to create log directory."
            return 0
        }

        MEDORBITS_LOG_FILE="$MEDORBITS_LOG_ROOT/$MEDORBITS_CURRENT_HOOK.log"
    fi

    medorbits_log_info "Hook started."
    medorbits_info "Executing $MEDORBITS_CURRENT_HOOK."

    return 0
}

# =============================================================================
# 16. HOOK COMPLETION
# =============================================================================

medorbits_finish_hook() {
    EXIT_STATUS="${1:-0}"

    case "$EXIT_STATUS" in
        0|[1-9]|[1-9][0-9]|[1-9][0-9][0-9])
            ;;
        *)
            medorbits_error "Invalid hook exit status."
            return 1
            ;;
    esac

    medorbits_log_info "Hook completed with status $EXIT_STATUS."

    if [ "$EXIT_STATUS" -eq 0 ]; then
        medorbits_success "$MEDORBITS_CURRENT_HOOK completed."
    else
        medorbits_error "$MEDORBITS_CURRENT_HOOK failed."
    fi

    return "$EXIT_STATUS"
}

# =============================================================================
# 17. AUTOMATIC REPOSITORY DISCOVERY
# =============================================================================

# Initialization remains optional. Call medorbits_initialize_hook
# explicitly from each hook entry point.

if medorbits_is_git_repository; then
    medorbits_initialize >/dev/null 2>&1 || :
fi

return 0

# =============================================================================
# END OF MEDORBITS COMMON GIT HOOK LIBRARY
# =============================================================================