#!/usr/bin/env sh
# =============================================================================
# MEDORBITS -- GIT HOOK ERROR HANDLER
# File: .husky/scripts/lib/error-handler.sh
# Version: 2.0.0 | POSIX Shell | Node.js >= 22
#
# Purpose:
#   Centralized error handling for MedOrbits Git hooks.
#
# Features:
#   - Structured error and warning reporting.
#   - Exit-code validation and management.
#   - Optional Node.js runtime diagnostics.
#   - Safe cleanup registration.
#   - Hook lifecycle reporting.
#   - Integration with common.sh and logging.sh.
#   - POSIX-compatible signal handling.
#
# Dependencies:
#   common.sh
#   logging.sh (optional)
#
# Source only; never execute directly.
# =============================================================================

# 01. Prevent duplicate loading
if [ "${MEDORBITS_ERROR_HANDLER_LOADED:-0}" = "1" ]; then
    return 0
fi
MEDORBITS_ERROR_HANDLER_LOADED=1

# 02. Runtime configuration
MEDORBITS_ERROR_MODE="${MEDORBITS_ERROR_MODE:-strict}"
MEDORBITS_ERROR_VERBOSE="${MEDORBITS_HOOK_VERBOSE:-0}"
MEDORBITS_ERROR_EXIT_CODE=0
MEDORBITS_ERROR_COUNT=0
MEDORBITS_WARNING_COUNT=0

MEDORBITS_CLEANUP_REGISTERED=0
MEDORBITS_ERROR_HANDLER_INITIALIZED=0

# 03. Validate runtime configuration
medorbits_error_init() {
    case "$MEDORBITS_ERROR_MODE" in
        strict|continue)
            ;;
        *)
            MEDORBITS_ERROR_MODE="strict"
            medorbits_warning "Invalid error mode; using strict."
            ;;
    esac

    case "$MEDORBITS_ERROR_VERBOSE" in
        0|1)
            ;;
        *)
            MEDORBITS_ERROR_VERBOSE=0
            ;;
    esac

    MEDORBITS_ERROR_HANDLER_INITIALIZED=1
}

# =============================================================================
# 04. ERROR REPORTING
# =============================================================================

medorbits_report_error() {
    MEDORBITS_ERROR_COUNT=$((MEDORBITS_ERROR_COUNT + 1))
    MEDORBITS_ERROR_EXIT_CODE="${2:-1}"

    case "$MEDORBITS_ERROR_EXIT_CODE" in
        ''|*[!0-9]*|0)
            MEDORBITS_ERROR_EXIT_CODE=1
            ;;
    esac

    if command -v medorbits_log_error >/dev/null 2>&1; then
        medorbits_log_error "$1"
    else
        printf '[MedOrbits] ERROR: %s\n' "$1" >&2
    fi

    return 0
}

medorbits_report_warning() {
    MEDORBITS_WARNING_COUNT=$((MEDORBITS_WARNING_COUNT + 1))

    if command -v medorbits_log_warning >/dev/null 2>&1; then
        medorbits_log_warning "$1"
    else
        printf '[MedOrbits] WARNING: %s\n' "$1" >&2
    fi

    return 0
}

medorbits_report_info() {
    if command -v medorbits_log_info >/dev/null 2>&1; then
        medorbits_log_info "$1"
    else
        printf '[MedOrbits] INFO: %s\n' "$1"
    fi
}

# =============================================================================
# 05. COMMAND FAILURE HANDLING
# =============================================================================

medorbits_handle_failure() {
    FAILURE_MESSAGE="${1:-Command failed}"
    FAILURE_STATUS="${2:-1}"

    case "$FAILURE_STATUS" in
        ''|*[!0-9]*)
            FAILURE_STATUS=1
            ;;
    esac

    [ "$FAILURE_STATUS" -ne 0 ] || FAILURE_STATUS=1

    medorbits_report_error "$FAILURE_MESSAGE" "$FAILURE_STATUS"

    return "$FAILURE_STATUS"
}

medorbits_require_success() {
    COMMAND_STATUS="${1:-0}"
    COMMAND_NAME="${2:-Command}"

    case "$COMMAND_STATUS" in
        ''|*[!0-9]*)
            COMMAND_STATUS=1
            ;;
    esac

    if [ "$COMMAND_STATUS" -ne 0 ]; then
        medorbits_handle_failure \
            "$COMMAND_NAME failed with exit status $COMMAND_STATUS." \
            "$COMMAND_STATUS"
        return "$COMMAND_STATUS"
    fi

    return 0
}

# =============================================================================
# 06. NODE.JS RUNTIME VALIDATION
# =============================================================================

medorbits_validate_node() {
    if ! command -v node >/dev/null 2>&1; then
        medorbits_report_error "Node.js is not installed or unavailable."
        return 1
    fi

    NODE_VERSION=$(node --version 2>/dev/null) || {
        medorbits_report_error "Unable to determine Node.js version."
        return 1
    }

    NODE_VERSION_NUMBER=${NODE_VERSION#v}
    NODE_MAJOR=${NODE_VERSION_NUMBER%%.*}

    case "$NODE_MAJOR" in
        ''|*[!0-9]*)
            medorbits_report_error "Invalid Node.js version: $NODE_VERSION"
            return 1
            ;;
    esac

    if [ "$NODE_MAJOR" -lt 22 ]; then
        medorbits_report_error \
            "Node.js >=22 required; detected $NODE_VERSION."
        return 1
    fi

    medorbits_report_info "Node.js runtime verified: $NODE_VERSION"
    return 0
}

medorbits_validate_npm() {
    if ! command -v npm >/dev/null 2>&1; then
        medorbits_report_error "npm is unavailable."
        return 1
    fi

    NPM_VERSION=$(npm --version 2>/dev/null) || {
        medorbits_report_error "Unable to determine npm version."
        return 1
    }

    NPM_MAJOR=$(printf '%s\n' "$NPM_VERSION" | cut -d. -f1)

    case "$NPM_MAJOR" in
        ''|*[!0-9]*)
            medorbits_report_error "Invalid npm version: $NPM_VERSION"
            return 1
            ;;
    esac

    if [ "$NPM_MAJOR" -lt 10 ]; then
        medorbits_report_error \
            "npm >=10.8.0 required; detected $NPM_VERSION."
        return 1
    fi

    if [ "$NPM_MAJOR" -eq 10 ]; then
        NPM_MINOR=$(printf '%s\n' "$NPM_VERSION" | cut -d. -f2)

        case "$NPM_MINOR" in
            ''|*[!0-9]*)
                medorbits_report_error "Invalid npm version."
                return 1
                ;;
        esac

        if [ "$NPM_MINOR" -lt 8 ]; then
            medorbits_report_error \
                "npm >=10.8.0 required; detected $NPM_VERSION."
            return 1
        fi
    fi

    medorbits_report_info "npm runtime verified: $NPM_VERSION"
    return 0
}

# =============================================================================
# 07. NODE.JS SCRIPT EXECUTION
# =============================================================================

medorbits_run_node() {
    NODE_SCRIPT="$1"
    shift

    [ -f "$NODE_SCRIPT" ] || {
        medorbits_report_error "Node.js script not found: $NODE_SCRIPT"
        return 1
    }

    command -v node >/dev/null 2>&1 || {
        medorbits_report_error "Node.js is unavailable."
        return 1
    }

    node "$NODE_SCRIPT" "$@"
    NODE_STATUS=$?

    if [ "$NODE_STATUS" -ne 0 ]; then
        medorbits_handle_failure \
            "Node.js script failed: $NODE_SCRIPT" \
            "$NODE_STATUS"
        return "$NODE_STATUS"
    fi

    return 0
}

# =============================================================================
# 08. CLEANUP REGISTRATION
# =============================================================================

MEDORBITS_CLEANUP_FILES="${MEDORBITS_CLEANUP_FILES:-}"

medorbits_register_cleanup() {
    CLEANUP_TARGET="$1"

    [ -n "$CLEANUP_TARGET" ] || return 1

    case "$CLEANUP_TARGET" in
        *'
'*)
            medorbits_report_error "Invalid cleanup path."
            return 1
            ;;
    esac

    MEDORBITS_CLEANUP_FILES="${MEDORBITS_CLEANUP_FILES}${MEDORBITS_CLEANUP_FILES:+
}${CLEANUP_TARGET}"

    return 0
}

medorbits_cleanup_registered() {
    [ -n "$MEDORBITS_CLEANUP_FILES" ] || return 0

    printf '%s\n' "$MEDORBITS_CLEANUP_FILES" |
    while IFS= read -r CLEANUP_TARGET; do
        [ -n "$CLEANUP_TARGET" ] || continue

        if command -v medorbits_cleanup_file >/dev/null 2>&1; then
            medorbits_cleanup_file "$CLEANUP_TARGET" || :
        else
            medorbits_report_warning \
                "Cleanup utility unavailable."
        fi
    done

    return 0
}

# =============================================================================
# 09. SIGNAL HANDLING
# =============================================================================

medorbits_handle_signal() {
    SIGNAL_NAME="${1:-UNKNOWN}"
    SIGNAL_STATUS="${2:-1}"

    medorbits_report_error \
        "Hook interrupted by signal: $SIGNAL_NAME" \
        "$SIGNAL_STATUS"

    medorbits_cleanup_registered

    exit "$SIGNAL_STATUS"
}

medorbits_install_signal_handlers() {
    trap 'medorbits_handle_signal HUP 129' HUP
    trap 'medorbits_handle_signal INT 130' INT
    trap 'medorbits_handle_signal TERM 143' TERM
}

medorbits_remove_signal_handlers() {
    trap - HUP INT TERM
}

# =============================================================================
# 10. HOOK FAILURE SUMMARY
# =============================================================================

medorbits_error_summary() {
    printf '\n========================================\n'
    printf ' MedOrbits: Error Summary\n'
    printf '========================================\n'
    printf 'Errors   : %s\n' "$MEDORBITS_ERROR_COUNT"
    printf 'Warnings : %s\n' "$MEDORBITS_WARNING_COUNT"
    printf 'Exit code: %s\n' "$MEDORBITS_ERROR_EXIT_CODE"
    printf '========================================\n'
}

# =============================================================================
# 11. FINAL STATUS
# =============================================================================

medorbits_error_status() {
    printf '%s\n' "$MEDORBITS_ERROR_EXIT_CODE"
}

medorbits_has_errors() {
    [ "$MEDORBITS_ERROR_COUNT" -gt 0 ]
}

medorbits_error_exit() {
    EXIT_STATUS="${1:-$MEDORBITS_ERROR_EXIT_CODE}"

    case "$EXIT_STATUS" in
        ''|*[!0-9]*)
            EXIT_STATUS=1
            ;;
    esac

    medorbits_cleanup_registered
    medorbits_error_summary

    exit "$EXIT_STATUS"
}

# =============================================================================
# 12. INITIALIZATION
# =============================================================================

medorbits_error_init

return 0

# =============================================================================
# END OF MEDORBITS GIT HOOK ERROR HANDLER
# =============================================================================