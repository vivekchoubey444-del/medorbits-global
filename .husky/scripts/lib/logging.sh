#!/usr/bin/env sh
# =============================================================================
# MEDORBITS -- GIT HOOK LOGGING ENGINE
# File: .husky/scripts/lib/logging.sh
# Version: 2.0.0 | POSIX Shell | Husky 9.x
#
# Purpose:
#   Centralized logging for MedOrbits Git hooks.
#
# Features:
#   - Severity-based logging.
#   - UTC timestamps.
#   - Console and file output.
#   - Restrictive log permissions.
#   - Optional log rotation.
#   - Shared counters and diagnostics.
#   - No credential or environment-variable logging.
#
# Dependency: common.sh
# Source only; never execute directly.
# =============================================================================

# 01. Prevent duplicate loading
if [ "${MEDORBITS_LOGGING_SH_LOADED:-0}" = "1" ]; then
    return 0
fi
MEDORBITS_LOGGING_SH_LOADED=1

# 02. Configuration
MEDORBITS_LOG_LEVEL="${MEDORBITS_LOG_LEVEL:-INFO}"
MEDORBITS_LOG_MAX_BYTES="${MEDORBITS_LOG_MAX_BYTES:-1048576}"
MEDORBITS_LOG_BACKUPS="${MEDORBITS_LOG_BACKUPS:-3}"
MEDORBITS_LOG_CONSOLE="${MEDORBITS_LOG_CONSOLE:-1}"

MEDORBITS_LOG_LEVEL_VALUE=20
MEDORBITS_LOG_INITIALIZED=0

# 03. Validate logging configuration
medorbits_log_init() {
    case "$MEDORBITS_LOG_LEVEL" in
        DEBUG) MEDORBITS_LOG_LEVEL_VALUE=10 ;;
        INFO)  MEDORBITS_LOG_LEVEL_VALUE=20 ;;
        WARN|WARNING) MEDORBITS_LOG_LEVEL_VALUE=30 ;;
        ERROR) MEDORBITS_LOG_LEVEL_VALUE=40 ;;
        OFF)   MEDORBITS_LOG_LEVEL_VALUE=100 ;;
        *)
            medorbits_warning "Invalid log level; using INFO."
            MEDORBITS_LOG_LEVEL=INFO
            MEDORBITS_LOG_LEVEL_VALUE=20
            ;;
    esac

    case "$MEDORBITS_LOG_CONSOLE" in
        0|1) ;;
        *)
            MEDORBITS_LOG_CONSOLE=1
            medorbits_warning "Invalid console logging setting."
            ;;
    esac

    case "$MEDORBITS_LOG_MAX_BYTES" in
        ''|*[!0-9]*)
            MEDORBITS_LOG_MAX_BYTES=1048576
            medorbits_warning "Invalid log size; using default."
            ;;
    esac

    case "$MEDORBITS_LOG_BACKUPS" in
        ''|*[!0-9]*)
            MEDORBITS_LOG_BACKUPS=3
            medorbits_warning "Invalid backup count; using default."
            ;;
    esac

    MEDORBITS_LOG_INITIALIZED=1
}

# 04. Severity filtering
medorbits_log_enabled() {
    [ "$MEDORBITS_LOG_INITIALIZED" = "1" ] || medorbits_log_init

    case "$1" in
        DEBUG) LEVEL=10 ;;
        INFO) LEVEL=20 ;;
        WARN|WARNING) LEVEL=30 ;;
        ERROR) LEVEL=40 ;;
        *) return 1 ;;
    esac

    [ "$LEVEL" -ge "$MEDORBITS_LOG_LEVEL_VALUE" ]
}

# 05. Console output
medorbits_log_console() {
    [ "$MEDORBITS_LOG_CONSOLE" = "1" ] || return 0

    case "$1" in
        ERROR|WARN|WARNING)
            printf '[MedOrbits] %s: %s\n' "$1" "$2" >&2
            ;;
        *)
            printf '[MedOrbits] %s: %s\n' "$1" "$2"
            ;;
    esac
}

# 06. Safe log rotation
medorbits_log_rotate() {
    [ -n "${MEDORBITS_LOG_FILE:-}" ] || return 0
    [ -f "$MEDORBITS_LOG_FILE" ] || return 0
    [ "$MEDORBITS_LOG_MAX_BYTES" -gt 0 ] || return 0

    SIZE=$(wc -c < "$MEDORBITS_LOG_FILE" | tr -d '[:space:]') || return 0

    [ "$SIZE" -ge "$MEDORBITS_LOG_MAX_BYTES" ] || return 0

    (
        umask 077

        INDEX=$MEDORBITS_LOG_BACKUPS

        while [ "$INDEX" -gt 1 ]; do
            PREVIOUS=$((INDEX - 1))

            if [ -f "$MEDORBITS_LOG_FILE.$PREVIOUS" ]; then
                mv -f "$MEDORBITS_LOG_FILE.$PREVIOUS" \
                    "$MEDORBITS_LOG_FILE.$INDEX" || exit 1
            fi

            INDEX=$PREVIOUS
        done

        if [ "$MEDORBITS_LOG_BACKUPS" -gt 0 ]; then
            mv -f "$MEDORBITS_LOG_FILE" \
                "$MEDORBITS_LOG_FILE.1" || exit 1
        else
            : > "$MEDORBITS_LOG_FILE" || exit 1
        fi
    ) 2>/dev/null || {
        medorbits_warning "Log rotation failed."
        return 1
    }

    return 0
}

# 07. File output
medorbits_log_write() {
    [ "${MEDORBITS_HOOK_LOGGING:-0}" = "1" ] || return 0
    [ -n "${MEDORBITS_LOG_FILE:-}" ] || return 0

    LOG_DIRECTORY=$(dirname "$MEDORBITS_LOG_FILE") || return 0
    [ -d "$LOG_DIRECTORY" ] || return 0

    medorbits_log_rotate || return 0

    (
        umask 077

        printf '%s [%s] [%s] [%s] %s\n' \
            "$(medorbits_timestamp)" \
            "${MEDORBITS_PROJECT_NAME:-MedOrbits}" \
            "${MEDORBITS_CURRENT_HOOK:-unknown}" \
            "$1" \
            "$2" >> "$MEDORBITS_LOG_FILE" || exit 1

        chmod 600 "$MEDORBITS_LOG_FILE" 2>/dev/null || :
    ) 2>/dev/null || return 1

    return 0
}

# 08. Unified logging interface
medorbits_log_message() {
    SEVERITY="$1"
    shift

    MESSAGE="$*"

    medorbits_log_enabled "$SEVERITY" || return 0

    medorbits_log_console "$SEVERITY" "$MESSAGE"

    if ! medorbits_log_write "$SEVERITY" "$MESSAGE"; then
        [ "$SEVERITY" = "ERROR" ] &&
            printf '[MedOrbits] WARNING: Log write failed.\n' >&2
    fi

    case "$SEVERITY" in
        WARN|WARNING)
            MEDORBITS_WARNINGS=$((${MEDORBITS_WARNINGS:-0} + 1))
            ;;
        ERROR)
            MEDORBITS_ERRORS=$((${MEDORBITS_ERRORS:-0} + 1))
            ;;
    esac

    return 0
}

# 09. Public logging functions
medorbits_log_debug() {
    medorbits_log_message DEBUG "$@"
}

medorbits_log_info() {
    medorbits_log_message INFO "$@"
}

medorbits_log_success() {
    medorbits_log_message INFO "SUCCESS: $*"
}

medorbits_log_warning() {
    medorbits_log_message WARN "$@"
}

medorbits_log_error() {
    medorbits_log_message ERROR "$@"
}

# 10. Validation event logging
medorbits_log_check() {
    MEDORBITS_CHECKS=$((${MEDORBITS_CHECKS:-0} + 1))
    medorbits_log_debug "Validation check: $*"
}

medorbits_log_validation_failure() {
    medorbits_log_error "Validation failed: $*"
}

medorbits_log_validation_success() {
    medorbits_log_success "Validation passed: $*"
}

# 11. Hook lifecycle logging
medorbits_log_hook_start() {
    medorbits_log_info "Hook started: ${MEDORBITS_CURRENT_HOOK:-unknown}"
}

medorbits_log_hook_finish() {
    STATUS="${1:-0}"

    if [ "$STATUS" -eq 0 ]; then
        medorbits_log_success \
            "Hook completed: ${MEDORBITS_CURRENT_HOOK:-unknown}"
    else
        medorbits_log_error \
            "Hook failed: ${MEDORBITS_CURRENT_HOOK:-unknown}; status=$STATUS"
    fi
}

# 12. Log destination initialization
medorbits_log_configure() {
    medorbits_initialize || return 1

    if [ "${MEDORBITS_HOOK_LOGGING:-0}" != "1" ]; then
        MEDORBITS_LOG_FILE=""
        return 0
    fi

    mkdir -p "$MEDORBITS_LOG_ROOT" 2>/dev/null || {
        medorbits_warning "Unable to initialize log directory."
        return 1
    }

    MEDORBITS_LOG_FILE="${MEDORBITS_LOG_FILE:-$MEDORBITS_LOG_ROOT/${MEDORBITS_CURRENT_HOOK:-unknown}.log}"

    return 0
}

# 13. Initialize logging
medorbits_log_init

return 0

# =============================================================================
# END OF MEDORBITS GIT HOOK LOGGING ENGINE
# =============================================================================