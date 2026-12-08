
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- CENTRAL LOGGING LIBRARY
# ==============================================================================
#
# File:
#   .husky/scripts/lib/logging.sh
#
# Purpose:
#   Centralized logging for Git hooks and repository maintenance scripts.
#
# Compatibility:
#   - POSIX sh
#   - Husky 9
#   - Git 2.30+
#   - Node.js 22+
#
# Features:
#   - DEBUG, INFO, SUCCESS, WARNING, ERROR and FATAL levels
#   - UTC timestamps
#   - Console and optional file logging
#   - Configurable minimum log level
#   - Private log-file permissions
#   - Log-size limits and rotation
#   - Basic credential and token redaction
#   - No automatic trap installation
#   - No external logging dependencies
#
# Security:
#   - Never intentionally logs environment variable values.
#   - Avoid passing secrets as log-message arguments.
#   - Log files are created with restrictive permissions.
#   - Remote URLs and authentication headers must not be logged.
#
# Usage:
#   . "$REPOSITORY_ROOT/.husky/scripts/lib/logging.sh"
#   medorbits_log_init "pre-commit"
#   medorbits_log_info "Validation started."
#
# ==============================================================================

# ------------------------------------------------------------------------------
# Prevent duplicate loading
# ------------------------------------------------------------------------------

if [ "${MEDORBITS_LOGGING_LOADED:-0}" = "1" ]; then
    return 0
fi

MEDORBITS_LOGGING_LOADED=1

# ------------------------------------------------------------------------------
# Configuration defaults
# ------------------------------------------------------------------------------

MEDORBITS_LOG_HOOK="${MEDORBITS_LOG_HOOK:-unknown}"
MEDORBITS_LOG_LEVEL="${MEDORBITS_LOG_LEVEL:-INFO}"
MEDORBITS_LOG_TO_FILE="${MEDORBITS_LOG_TO_FILE:-0}"
MEDORBITS_LOG_CONSOLE="${MEDORBITS_LOG_CONSOLE:-1}"
MEDORBITS_LOG_MAX_BYTES="${MEDORBITS_LOG_MAX_BYTES:-1048576}"
MEDORBITS_LOG_ROTATIONS="${MEDORBITS_LOG_ROTATIONS:-3}"
MEDORBITS_LOG_FILE="${MEDORBITS_LOG_FILE:-}"
MEDORBITS_LOG_INITIALIZED=0
MEDORBITS_LOG_WRITE_FAILED=0

# ------------------------------------------------------------------------------
# Logging levels
# ------------------------------------------------------------------------------

medorbits_log_level_number() {
    case "$1" in
        DEBUG)   printf '%s\n' 10 ;;
        INFO)    printf '%s\n' 20 ;;
        SUCCESS) printf '%s\n' 25 ;;
        WARNING) printf '%s\n' 30 ;;
        ERROR)   printf '%s\n' 40 ;;
        FATAL)   printf '%s\n' 50 ;;
        *)       return 1 ;;
    esac
}

medorbits_log_valid_level() {
    medorbits_log_level_number "$1" >/dev/null 2>&1
}

# ------------------------------------------------------------------------------
# Timestamp
# ------------------------------------------------------------------------------

medorbits_log_timestamp() {
    date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null ||
        printf '%s\n' "unknown-time"
}

# ------------------------------------------------------------------------------
# Validate numeric configuration
# ------------------------------------------------------------------------------

medorbits_log_is_integer() {
    case "${1:-}" in
        ""|*[!0-9]*)
            return 1
            ;;
        *)
            return 0
            ;;
    esac
}

# ------------------------------------------------------------------------------
# Initialize logging
# ------------------------------------------------------------------------------

medorbits_log_init() {
    MEDORBITS_LOG_HOOK="${1:-unknown}"

    if ! medorbits_log_valid_level "$MEDORBITS_LOG_LEVEL"; then
        MEDORBITS_LOG_LEVEL="INFO"
    fi

    if ! medorbits_log_is_integer "$MEDORBITS_LOG_MAX_BYTES"; then
        MEDORBITS_LOG_MAX_BYTES=1048576
    fi

    if ! medorbits_log_is_integer "$MEDORBITS_LOG_ROTATIONS"; then
        MEDORBITS_LOG_ROTATIONS=3
    fi

    if [ "$MEDORBITS_LOG_MAX_BYTES" -lt 1024 ]; then
        MEDORBITS_LOG_MAX_BYTES=1024
    fi

    if [ "$MEDORBITS_LOG_ROTATIONS" -gt 10 ]; then
        MEDORBITS_LOG_ROTATIONS=10
    fi

    case "$MEDORBITS_LOG_TO_FILE" in
        0|1) ;;
        *) MEDORBITS_LOG_TO_FILE=0 ;;
    esac

    case "$MEDORBITS_LOG_CONSOLE" in
        0|1) ;;
        *) MEDORBITS_LOG_CONSOLE=1 ;;
    esac

    MEDORBITS_LOG_INITIALIZED=1

    if [ "$MEDORBITS_LOG_TO_FILE" = "1" ]; then
        if [ -z "$MEDORBITS_LOG_FILE" ]; then
            MEDORBITS_LOG_TO_FILE=0
            medorbits_log_warning "File logging disabled: no log-file path configured."
        elif ! medorbits_log_prepare_file; then
            MEDORBITS_LOG_TO_FILE=0
            medorbits_log_warning "File logging disabled: log file could not be prepared."
        fi
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Prepare log file
# ------------------------------------------------------------------------------

medorbits_log_prepare_file() {
    if [ -z "$MEDORBITS_LOG_FILE" ]; then
        return 1
    fi

    case "$MEDORBITS_LOG_FILE" in
        /*) ;;
        *)
            medorbits_log_warning "Log file path must be absolute."
            return 1
            ;;
    esac

    case "$MEDORBITS_LOG_FILE" in
        *'
'*)
            medorbits_log_warning "Log file paths cannot contain newline characters."
            return 1
            ;;
    esac

    MEDORBITS_LOG_DIRECTORY=$(dirname "$MEDORBITS_LOG_FILE") || return 1

    if [ ! -d "$MEDORBITS_LOG_DIRECTORY" ]; then
        if ! mkdir -p "$MEDORBITS_LOG_DIRECTORY" 2>/dev/null; then
            return 1
        fi
    fi

    if [ -L "$MEDORBITS_LOG_FILE" ]; then
        medorbits_log_warning "Symbolic-link log files are not permitted."
        return 1
    fi

    if [ ! -e "$MEDORBITS_LOG_FILE" ]; then
        (
            umask 077
            : > "$MEDORBITS_LOG_FILE"
        ) 2>/dev/null || return 1
    fi

    if [ ! -f "$MEDORBITS_LOG_FILE" ] || [ ! -w "$MEDORBITS_LOG_FILE" ]; then
        return 1
    fi

    chmod 600 "$MEDORBITS_LOG_FILE" 2>/dev/null || return 1

    return 0
}

# ------------------------------------------------------------------------------
# Redact common credential patterns
# ------------------------------------------------------------------------------

# This is a best-effort text redactor, not a substitute for secret scanning.
# It handles common inline key=value and URL user/password patterns.
# Callers must still avoid supplying secrets to logging functions.

medorbits_log_redact() {
    printf '%s\n' "$*" |
        sed \
            -e 's/\([Pp][Aa][Ss][Ss][Ww][Oo][Rr][Dd][=:][[:space:]]*\)[^[:space:]]*/\1[REDACTED]/g' \
            -e 's/\([Tt][Oo][Kk][Ee][Nn][=:][[:space:]]*\)[^[:space:]]*/\1[REDACTED]/g' \
            -e 's/\([Aa][Pp][Ii]_[Kk][Ee][Yy][=:][[:space:]]*\)[^[:space:]]*/\1[REDACTED]/g' \
            -e 's/\([Ss][Ee][Cc][Rr][Ee][Tt][=:][[:space:]]*\)[^[:space:]]*/\1[REDACTED]/g' \
            -e 's/\([Aa][Uu][Tt][Hh][Oo][Rr][Ii][Zz][Aa][Tt][Ii][Oo][Nn][=:][[:space:]]*\)[^[:space:]]*/\1[REDACTED]/g' \
            -e 's#://[^/@:[:space:]]*:[^/@[:space:]]*@#://[REDACTED]@#g'
}

# ------------------------------------------------------------------------------
# Console output
# ------------------------------------------------------------------------------

medorbits_log_console_write() {
    MEDORBITS_CONSOLE_LEVEL="$1"
    MEDORBITS_CONSOLE_MESSAGE="$2"

    case "$MEDORBITS_CONSOLE_LEVEL" in
        WARNING|ERROR|FATAL)
            printf '%s\n' "$MEDORBITS_CONSOLE_MESSAGE" >&2
            ;;
        *)
            printf '%s\n' "$MEDORBITS_CONSOLE_MESSAGE"
            ;;
    esac
}

# ------------------------------------------------------------------------------
# File output
# ------------------------------------------------------------------------------

medorbits_log_file_write() {
    [ "$MEDORBITS_LOG_TO_FILE" = "1" ] || return 0

    if [ "$MEDORBITS_LOG_WRITE_FAILED" = "1" ]; then
        return 1
    fi

    if ! medorbits_log_rotate_if_needed; then
        MEDORBITS_LOG_WRITE_FAILED=1
        return 1
    fi

    if [ -L "$MEDORBITS_LOG_FILE" ] ||
        [ ! -f "$MEDORBITS_LOG_FILE" ] ||
        [ ! -w "$MEDORBITS_LOG_FILE" ]; then
        MEDORBITS_LOG_WRITE_FAILED=1
        return 1
    fi

    if ! (
        umask 077
        printf '%s\n' "$1" >> "$MEDORBITS_LOG_FILE"
    ) 2>/dev/null; then
        MEDORBITS_LOG_WRITE_FAILED=1
        return 1
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Log rotation
# ------------------------------------------------------------------------------

medorbits_log_rotate_if_needed() {
    [ "$MEDORBITS_LOG_TO_FILE" = "1" ] || return 0
    [ -f "$MEDORBITS_LOG_FILE" ] || return 0

    MEDORBITS_LOG_CURRENT_BYTES=$(wc -c < "$MEDORBITS_LOG_FILE" 2>/dev/null) ||
        return 1

    MEDORBITS_LOG_CURRENT_BYTES=$(printf '%s' "$MEDORBITS_LOG_CURRENT_BYTES" |
        tr -d '[:space:]')

    medorbits_log_is_integer "$MEDORBITS_LOG_CURRENT_BYTES" || return 1

    if [ "$MEDORBITS_LOG_CURRENT_BYTES" -lt "$MEDORBITS_LOG_MAX_BYTES" ]; then
        return 0
    fi

    MEDORBITS_ROTATION_INDEX=$MEDORBITS_LOG_ROTATIONS

    while [ "$MEDORBITS_ROTATION_INDEX" -ge 1 ]; do
        MEDORBITS_ROTATION_SOURCE="${MEDORBITS_LOG_FILE}.${MEDORBITS_ROTATION_INDEX}"
        MEDORBITS_ROTATION_TARGET="${MEDORBITS_LOG_FILE}.$((MEDORBITS_ROTATION_INDEX + 1))"

        if [ "$MEDORBITS_ROTATION_INDEX" -eq "$MEDORBITS_LOG_ROTATIONS" ]; then
            rm -f "$MEDORBITS_ROTATION_SOURCE" 2>/dev/null || return 1
        elif [ -f "$MEDORBITS_ROTATION_SOURCE" ] &&
            [ ! -L "$MEDORBITS_ROTATION_SOURCE" ]; then
            mv "$MEDORBITS_ROTATION_SOURCE" "$MEDORBITS_ROTATION_TARGET" ||
                return 1
        fi

        MEDORBITS_ROTATION_INDEX=$((MEDORBITS_ROTATION_INDEX - 1))
    done

    if [ "$MEDORBITS_LOG_ROTATIONS" -gt 0 ]; then
        mv "$MEDORBITS_LOG_FILE" "${MEDORBITS_LOG_FILE}.1" || return 1
    else
        : > "$MEDORBITS_LOG_FILE" || return 1
    fi

    (
        umask 077
        : >> "$MEDORBITS_LOG_FILE"
    ) 2>/dev/null || return 1

    chmod 600 "$MEDORBITS_LOG_FILE" 2>/dev/null || return 1

    return 0
}

# ------------------------------------------------------------------------------
# Core logging function
# ------------------------------------------------------------------------------

medorbits_log_write() {
    MEDORBITS_WRITE_LEVEL="${1:-INFO}"
    shift || true

    if ! medorbits_log_valid_level "$MEDORBITS_WRITE_LEVEL"; then
        MEDORBITS_WRITE_LEVEL="INFO"
    fi

    MEDORBITS_WRITE_LEVEL_NUMBER=$(medorbits_log_level_number "$MEDORBITS_WRITE_LEVEL") ||
        return 1

    MEDORBITS_MINIMUM_LEVEL_NUMBER=$(medorbits_log_level_number "$MEDORBITS_LOG_LEVEL") ||
        MEDORBITS_MINIMUM_LEVEL_NUMBER=20

    if [ "$MEDORBITS_WRITE_LEVEL_NUMBER" -lt "$MEDORBITS_MINIMUM_LEVEL_NUMBER" ]; then
        return 0
    fi

    MEDORBITS_WRITE_MESSAGE=$(medorbits_log_redact "$*")

    MEDORBITS_WRITE_LINE="[$(medorbits_log_timestamp)] [$MEDORBITS_WRITE_LEVEL] [$MEDORBITS_LOG_HOOK] $MEDORBITS_WRITE_MESSAGE"

    if [ "$MEDORBITS_LOG_CONSOLE" = "1" ]; then
        medorbits_log_console_write \
            "$MEDORBITS_WRITE_LEVEL" \
            "$MEDORBITS_WRITE_LINE"
    fi

    if [ "$MEDORBITS_LOG_TO_FILE" = "1" ]; then
        if ! medorbits_log_file_write "$MEDORBITS_WRITE_LINE"; then
            if [ "$MEDORBITS_LOG_CONSOLE" = "1" ]; then
                printf '%s\n' \
                    "[MedOrbits] WARNING: File logging failed." >&2
            fi
        fi
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Public severity functions
# ------------------------------------------------------------------------------

medorbits_log_debug() {
    medorbits_log_write DEBUG "$@"
}

medorbits_log_info() {
    medorbits_log_write INFO "$@"
}

medorbits_log_success() {
    medorbits_log_write SUCCESS "$@"
}

medorbits_log_warning() {
    medorbits_log_write WARNING "$@"
}

medorbits_log_error() {
    medorbits_log_write ERROR "$@"
}

medorbits_log_fatal() {
    medorbits_log_write FATAL "$@"
}

# ------------------------------------------------------------------------------
# Change logging level
# ------------------------------------------------------------------------------

medorbits_log_set_level() {
    if ! medorbits_log_valid_level "${1:-}"; then
        printf '%s\n' "[MedOrbits] Invalid logging level." >&2
        return 1
    fi

    MEDORBITS_LOG_LEVEL="$1"
    return 0
}

# ------------------------------------------------------------------------------
# Enable or disable file logging
# ------------------------------------------------------------------------------

medorbits_log_enable_file() {
    MEDORBITS_LOG_FILE="${1:-}"

    if [ -z "$MEDORBITS_LOG_FILE" ]; then
        printf '%s\n' "[MedOrbits] A log-file path is required." >&2
        return 1
    fi

    MEDORBITS_LOG_TO_FILE=1

    if ! medorbits_log_prepare_file; then
        MEDORBITS_LOG_TO_FILE=0
        return 1
    fi

    return 0
}

medorbits_log_disable_file() {
    MEDORBITS_LOG_TO_FILE=0
    return 0
}

# ------------------------------------------------------------------------------
# Execution markers
# ------------------------------------------------------------------------------

medorbits_log_start() {
    medorbits_log_info "Execution started."
}

medorbits_log_finish() {
    MEDORBITS_FINISH_STATUS="${1:-success}"

    case "$MEDORBITS_FINISH_STATUS" in
        success)
            medorbits_log_success "Execution completed successfully."
            ;;
        failure)
            medorbits_log_error "Execution completed with errors."
            ;;
        *)
            medorbits_log_warning "Execution completed with status: $MEDORBITS_FINISH_STATUS"
            ;;
    esac
}

# ------------------------------------------------------------------------------
# Runtime status
# ------------------------------------------------------------------------------

medorbits_log_is_enabled() {
    [ "$MEDORBITS_LOG_INITIALIZED" = "1" ]
}

medorbits_log_file_is_enabled() {
    [ "$MEDORBITS_LOG_TO_FILE" = "1" ]
}

medorbits_log_file_path() {
    printf '%s\n' "$MEDORBITS_LOG_FILE"
}

# ------------------------------------------------------------------------------
# Library completion
# ------------------------------------------------------------------------------

# No traps are installed.
# No log files are created.
# No output is emitted when this library is sourced.

return 0
