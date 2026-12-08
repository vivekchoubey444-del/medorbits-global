
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- CENTRAL ERROR HANDLER
# ==============================================================================
#
# File:
#   .husky/scripts/lib/error-handler.sh
#
# Purpose:
#   Centralized error reporting, exit-code management, signal handling,
#   cleanup registration and execution summaries for MedOrbits scripts.
#
# Compatibility:
#   - POSIX sh
#   - Husky 9
#   - Git 2.30+
#   - Node.js 22+
#
# Security:
#   - Never prints environment variable values.
#   - Never prints credentials or secret contents.
#   - Does not execute arbitrary error-handler commands.
#   - Does not automatically install traps when sourced.
#
# Usage:
#
#   . "$(git rev-parse --show-toplevel)/.husky/scripts/lib/error-handler.sh"
#
#   medorbits_error_init "pre-commit"
#   medorbits_error "Validation failed."
#   medorbits_die "Unable to continue." 1
#
# ==============================================================================

# ------------------------------------------------------------------------------
# Prevent duplicate initialization
# ------------------------------------------------------------------------------

if [ "${MEDORBITS_ERROR_HANDLER_LOADED:-0}" = "1" ]; then
    return 0
fi

MEDORBITS_ERROR_HANDLER_LOADED=1

# ------------------------------------------------------------------------------
# Exit codes
# ------------------------------------------------------------------------------

MEDORBITS_EXIT_SUCCESS=0
MEDORBITS_EXIT_VALIDATION=1
MEDORBITS_EXIT_CONFIGURATION=2
MEDORBITS_EXIT_DEPENDENCY=3
MEDORBITS_EXIT_SECURITY=4
MEDORBITS_EXIT_TIMEOUT=5
MEDORBITS_EXIT_INTERNAL=6

# ------------------------------------------------------------------------------
# Runtime state
# ------------------------------------------------------------------------------

MEDORBITS_ERROR_HOOK="${MEDORBITS_ERROR_HOOK:-unknown}"
MEDORBITS_ERROR_COUNT=0
MEDORBITS_WARNING_COUNT=0
MEDORBITS_ERROR_INITIALIZED=0
MEDORBITS_ERROR_START_TIME=""
MEDORBITS_ERROR_LAST_CODE=0
MEDORBITS_ERROR_LAST_MESSAGE=""
MEDORBITS_ERROR_CLEANUP_ENABLED=1
MEDORBITS_ERROR_TRAPS_INSTALLED=0

# Cleanup paths are held as positional arguments in a newline-delimited
# internal list. Paths containing newline characters are not supported.
MEDORBITS_ERROR_CLEANUP_PATHS=""

# ------------------------------------------------------------------------------
# Output helpers
# ------------------------------------------------------------------------------

medorbits_error_timestamp() {
    date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null ||
        printf '%s\n' "unknown-time"
}

medorbits_error_info() {
    printf '[MedOrbits] INFO: %s\n' "$*"
}

medorbits_error_success() {
    printf '[MedOrbits] OK: %s\n' "$*"
}

medorbits_error_warning() {
    MEDORBITS_ERROR_WARNING_COUNT=$((MEDORBITS_ERROR_WARNING_COUNT + 1))
    printf '[MedOrbits] WARNING: %s\n' "$*" >&2
}

medorbits_error() {
    MEDORBITS_ERROR_COUNT=$((MEDORBITS_ERROR_COUNT + 1))
    MEDORBITS_ERROR_LAST_MESSAGE="$*"

    printf '[MedOrbits] ERROR: %s\n' "$*" >&2
}

medorbits_error_debug() {
    if [ "${MEDORBITS_HOOK_VERBOSE:-0}" = "1" ]; then
        printf '[MedOrbits] DEBUG: %s\n' "$*" >&2
    fi
}

# ------------------------------------------------------------------------------
# Initialization
# ------------------------------------------------------------------------------

medorbits_error_init() {
    MEDORBITS_ERROR_HOOK="${1:-unknown}"
    MEDORBITS_ERROR_COUNT=0
    MEDORBITS_ERROR_WARNING_COUNT=0
    MEDORBITS_ERROR_LAST_CODE=0
    MEDORBITS_ERROR_LAST_MESSAGE=""
    MEDORBITS_ERROR_START_TIME="$(date +%s 2>/dev/null || printf '0')"
    MEDORBITS_ERROR_INITIALIZED=1

    medorbits_error_debug "Error handler initialized for $MEDORBITS_ERROR_HOOK."

    return 0
}

# ------------------------------------------------------------------------------
# Error code validation
# ------------------------------------------------------------------------------

medorbits_error_valid_exit_code() {
    case "$1" in
        0|1|2|3|4|5|6)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

medorbits_error_code_description() {
    case "$1" in
        0) printf '%s\n' "Success" ;;
        1) printf '%s\n' "Validation failure" ;;
        2) printf '%s\n' "Configuration error" ;;
        3) printf '%s\n' "Missing dependency" ;;
        4) printf '%s\n' "Security violation" ;;
        5) printf '%s\n' "Execution timeout" ;;
        6) printf '%s\n' "Internal error" ;;
        *) printf '%s\n' "Unknown error" ;;
    esac
}

# ------------------------------------------------------------------------------
# Error reporting
# ------------------------------------------------------------------------------

medorbits_error_report() {
    MEDORBITS_REPORT_CODE="${1:-1}"
    MEDORBITS_REPORT_MESSAGE="${2:-Unspecified error}"

    if ! medorbits_error_valid_exit_code "$MEDORBITS_REPORT_CODE"; then
        MEDORBITS_REPORT_CODE="$MEDORBITS_EXIT_INTERNAL"
    fi

    MEDORBITS_ERROR_LAST_CODE="$MEDORBITS_REPORT_CODE"
    MEDORBITS_ERROR_LAST_MESSAGE="$MEDORBITS_REPORT_MESSAGE"

    medorbits_error \
        "[$(medorbits_error_code_description "$MEDORBITS_REPORT_CODE")] $MEDORBITS_REPORT_MESSAGE"

    return 0
}

# ------------------------------------------------------------------------------
# Fatal error handling
# ------------------------------------------------------------------------------

medorbits_die() {
    MEDORBITS_DIE_MESSAGE="${1:-Fatal error}"
    MEDORBITS_DIE_CODE="${2:-$MEDORBITS_EXIT_INTERNAL}"

    if ! medorbits_error_valid_exit_code "$MEDORBITS_DIE_CODE" ||
        [ "$MEDORBITS_DIE_CODE" -eq 0 ]; then
        MEDORBITS_DIE_CODE="$MEDORBITS_EXIT_INTERNAL"
    fi

    medorbits_error_report \
        "$MEDORBITS_DIE_CODE" \
        "$MEDORBITS_DIE_MESSAGE"

    medorbits_error_summary "$MEDORBITS_DIE_CODE" >&2

    exit "$MEDORBITS_DIE_CODE"
}

# ------------------------------------------------------------------------------
# Warning handling
# ------------------------------------------------------------------------------

medorbits_error_warn() {
    medorbits_error_warning "$*"
    return 0
}

# ------------------------------------------------------------------------------
# Dependency failures
# ------------------------------------------------------------------------------

medorbits_error_missing_dependency() {
    medorbits_die \
        "Required dependency is unavailable: $1" \
        "$MEDORBITS_EXIT_DEPENDENCY"
}

# ------------------------------------------------------------------------------
# Configuration failures
# ------------------------------------------------------------------------------

medorbits_error_invalid_configuration() {
    medorbits_die \
        "Configuration validation failed: $1" \
        "$MEDORBITS_EXIT_CONFIGURATION"
}

# ------------------------------------------------------------------------------
# Security failures
# ------------------------------------------------------------------------------

medorbits_error_security_violation() {
    # Do not pass secret values as arguments to this function.
    medorbits_die \
        "Security policy violation: $1" \
        "$MEDORBITS_EXIT_SECURITY"
}

# ------------------------------------------------------------------------------
# Validation failures
# ------------------------------------------------------------------------------

medorbits_error_validation_failure() {
    medorbits_die \
        "Validation failed: $1" \
        "$MEDORBITS_EXIT_VALIDATION"
}

# ------------------------------------------------------------------------------
# Cleanup registration
# ------------------------------------------------------------------------------

# Register a temporary file for removal during explicit cleanup.
#
# Only files inside the repository's configured temporary directory
# should be registered by callers.
#
# This function does not accept shell commands.

medorbits_error_register_cleanup() {
    MEDORBITS_CLEANUP_PATH="${1:-}"

    if [ -z "$MEDORBITS_CLEANUP_PATH" ]; then
        medorbits_error_warning "Empty cleanup path ignored."
        return 1
    fi

    case "$MEDORBITS_CLEANUP_PATH" in
        *'
'*)
            medorbits_error_warning "Cleanup paths cannot contain newline characters."
            return 1
            ;;
    esac

    case "$MEDORBITS_CLEANUP_PATH" in
        /*)
            ;;
        *)
            medorbits_error_warning "Cleanup path must be absolute."
            return 1
            ;;
    esac

    case "$MEDORBITS_CLEANUP_PATH" in
        *"/../"*|*/..|*/./*|*/.)
            medorbits_error_warning "Unsafe cleanup path rejected."
            return 1
            ;;
    esac

    MEDORBITS_ERROR_CLEANUP_PATHS="${MEDORBITS_ERROR_CLEANUP_PATHS}${MEDORBITS_CLEANUP_PATH}
"

    return 0
}

# ------------------------------------------------------------------------------
# Cleanup execution
# ------------------------------------------------------------------------------

medorbits_error_cleanup() {
    [ "$MEDORBITS_ERROR_CLEANUP_ENABLED" = "1" ] || return 0

    MEDORBITS_CLEANUP_OLD_IFS=$IFS
    IFS='
'

    for MEDORBITS_CLEANUP_ITEM in $MEDORBITS_ERROR_CLEANUP_PATHS; do
        [ -n "$MEDORBITS_CLEANUP_ITEM" ] || continue

        if [ -f "$MEDORBITS_CLEANUP_ITEM" ] ||
            [ -L "$MEDORBITS_CLEANUP_ITEM" ]; then

            if rm -f "$MEDORBITS_CLEANUP_ITEM" 2>/dev/null; then
                medorbits_error_debug "Temporary file cleanup completed."
            else
                medorbits_error_warning "Unable to remove a registered temporary file."
            fi
        fi
    done

    IFS=$MEDORBITS_CLEANUP_OLD_IFS
    MEDORBITS_ERROR_CLEANUP_PATHS=""

    return 0
}

# ------------------------------------------------------------------------------
# Execution duration
# ------------------------------------------------------------------------------

medorbits_error_duration() {
    MEDORBITS_END_TIME="$(date +%s 2>/dev/null || printf '0')"

    case "$MEDORBITS_ERROR_START_TIME:$MEDORBITS_END_TIME" in
        *[!0-9:]*|:*)
            printf '%s\n' "unknown"
            return 0
            ;;
    esac

    MEDORBITS_DURATION=$((MEDORBITS_END_TIME - MEDORBITS_ERROR_START_TIME))

    if [ "$MEDORBITS_DURATION" -lt 0 ]; then
        MEDORBITS_DURATION=0
    fi

    printf '%s\n' "$MEDORBITS_DURATION"
}

# ------------------------------------------------------------------------------
# Execution summary
# ------------------------------------------------------------------------------

medorbits_error_summary() {
    MEDORBITS_SUMMARY_CODE="${1:-0}"

    printf '\n' >&2
    printf '%s\n' "========================================" >&2
    printf '%s\n' "MedOrbits Hook Execution Summary" >&2
    printf '%s\n' "========================================" >&2

    printf 'Hook:      %s\n' "$MEDORBITS_ERROR_HOOK" >&2
    printf 'Status:    %s\n' \
        "$(medorbits_error_code_description "$MEDORBITS_SUMMARY_CODE")" >&2
    printf 'Exit code: %s\n' "$MEDORBITS_SUMMARY_CODE" >&2
    printf 'Errors:    %s\n' "$MEDORBITS_ERROR_COUNT" >&2
    printf 'Warnings:  %s\n' "$MEDORBITS_ERROR_WARNING_COUNT" >&2
    printf 'Duration:  %s seconds\n' \
        "$(medorbits_error_duration)" >&2

    printf '%s\n' "========================================" >&2

    return 0
}

# ------------------------------------------------------------------------------
# Exit trap handler
# ------------------------------------------------------------------------------

# This function is intended for use by an explicitly installed exit trap.
# It preserves the original exit status.

medorbits_error_on_exit() {
    MEDORBITS_ORIGINAL_EXIT_CODE="${1:-0}"

    case "$MEDORBITS_ORIGINAL_EXIT_CODE" in
        ""|*[!0-9]*)
            MEDORBITS_ORIGINAL_EXIT_CODE="$MEDORBITS_EXIT_INTERNAL"
            ;;
    esac

    # Avoid recursive trap execution.
    trap - 0

    medorbits_error_cleanup

    if [ "$MEDORBITS_ORIGINAL_EXIT_CODE" -ne 0 ]; then
        medorbits_error_summary "$MEDORBITS_ORIGINAL_EXIT_CODE"
    else
        medorbits_error_debug "Hook completed successfully."
    fi

    return "$MEDORBITS_ORIGINAL_EXIT_CODE"
}

# ------------------------------------------------------------------------------
# Signal handlers
# ------------------------------------------------------------------------------

medorbits_error_on_signal() {
    MEDORBITS_SIGNAL_NAME="${1:-UNKNOWN}"
    MEDORBITS_SIGNAL_CODE="${2:-6}"

    case "$MEDORBITS_SIGNAL_CODE" in
        129|130|131|132|133|134|135|136|137|138|139|140|141|142|143)
            ;;
        *)
            MEDORBITS_SIGNAL_CODE="$MEDORBITS_EXIT_INTERNAL"
            ;;
    esac

    medorbits_error_report \
        "$MEDORBITS_SIGNAL_CODE" \
        "Execution interrupted by signal $MEDORBITS_SIGNAL_NAME."

    medorbits_error_cleanup

    exit "$MEDORBITS_SIGNAL_CODE"
}

# ------------------------------------------------------------------------------
# Optional trap installation
# ------------------------------------------------------------------------------

# Call explicitly from the main hook script.
# This function changes the caller's traps, so it is never called automatically.

medorbits_error_install_traps() {
    if [ "$MEDORBITS_ERROR_TRAPS_INSTALLED" = "1" ]; then
        return 0
    fi

    trap 'medorbits_error_on_exit "$?"' 0

    trap 'medorbits_error_on_signal HUP 129' HUP
    trap 'medorbits_error_on_signal INT 130' INT
    trap 'medorbits_error_on_signal TERM 143' TERM

    MEDORBITS_ERROR_TRAPS_INSTALLED=1

    return 0
}

# ------------------------------------------------------------------------------
# Explicit cleanup disable
# ------------------------------------------------------------------------------

medorbits_error_disable_cleanup() {
    MEDORBITS_ERROR_CLEANUP_ENABLED=0
    return 0
}

# ------------------------------------------------------------------------------
# Status helpers
# ------------------------------------------------------------------------------

medorbits_error_has_errors() {
    [ "$MEDORBITS_ERROR_COUNT" -gt 0 ]
}

medorbits_error_has_warnings() {
    [ "$MEDORBITS_ERROR_WARNING_COUNT" -gt 0 ]
}

medorbits_error_get_count() {
    printf '%s\n' "$MEDORBITS_ERROR_COUNT"
}

medorbits_error_get_warning_count() {
    printf '%s\n' "$MEDORBITS_ERROR_WARNING_COUNT"
}

medorbits_error_get_last_code() {
    printf '%s\n' "$MEDORBITS_ERROR_LAST_CODE"
}

medorbits_error_get_last_message() {
    printf '%s\n' "$MEDORBITS_ERROR_LAST_MESSAGE"
}

medorbits_error_is_success() {
    [ "$MEDORBITS_ERROR_COUNT" -eq 0 ]
}

# ------------------------------------------------------------------------------
# Library completion
# ------------------------------------------------------------------------------

# Do not install traps, execute cleanup or terminate the caller when sourced.
return 0
