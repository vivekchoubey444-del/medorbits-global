#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# CENTRALIZED LOGGING UTILITIES
# File: shell/functions/logging.sh
# Version: 4.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-LOGGING-004
# Runtime: Bash >= 4.0
#
# PURPOSE
#   Centralized logging, diagnostics and operational event reporting.
#
# FEATURES
#   - Timestamped console logging
#   - Severity-based log filtering
#   - Plain-text application logs
#   - JSON Lines structured logs
#   - Dedicated warning and error logs
#   - Configurable log rotation
#   - Console color support
#   - Session and component identification
#   - Logging counters and diagnostics
#   - Optional file and console output
#
# USAGE
#   source shell/functions/logging.sh
#
#   mo_log INFO "Application started"
#   mo_log WARN "Configuration warning"
#   mo_log ERROR "Database connection failed"
#
#   mo_log_info "Information message"
#   mo_log_warning "Warning message"
#   mo_log_error "Error message"
#
# SAFETY
#   - No log files or directories are created on source.
#   - Log messages are not evaluated as shell code.
#   - JSON values are escaped before serialization.
#   - Rotation is size-bounded.
#   - Log files should never contain credentials or personal secrets.
# =============================================================================

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] logging.sh requires Bash >= 4.0.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# 01. Load guard
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_LOGGING_LOADED:-false}" == "true" ]]; then
  return 0
fi

# -----------------------------------------------------------------------------
# 02. Project root resolution
# -----------------------------------------------------------------------------

_mo_log_source="${BASH_SOURCE[0]}"

_mo_log_function_dir="$(
  CDPATH= cd -- "$(dirname -- "$_mo_log_source")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve logging module directory.\n' >&2
  return 1
}

_mo_log_detected_root="$(
  CDPATH= cd -- "$_mo_log_function_dir/../.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve MedOrbits project root.\n' >&2
  return 1
}

if [[ -n "${MEDORBITS_PROJECT_ROOT:-}" ]]; then
  _mo_log_requested_root="$MEDORBITS_PROJECT_ROOT"
elif [[ -n "${MEDORBITS_ROOT:-}" ]]; then
  _mo_log_requested_root="$MEDORBITS_ROOT"
elif [[ -n "${PROJECT_ROOT:-}" ]]; then
  _mo_log_requested_root="$PROJECT_ROOT"
else
  _mo_log_requested_root="$_mo_log_detected_root"
fi

if [[ ! -d "$_mo_log_requested_root" ]]; then
  printf '[ERROR] Configured project root is not a directory.\n' >&2
  return 1
fi

MEDORBITS_ROOT="$(
  CDPATH= cd -- "$_mo_log_requested_root" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to canonicalize project root.\n' >&2
  return 1
}

if [[ "$MEDORBITS_ROOT" != "$_mo_log_detected_root" ]]; then
  printf '[ERROR] Configured root does not match logging module location.\n' >&2
  return 1
fi

MEDORBITS_PROJECT_ROOT="$MEDORBITS_ROOT"
export MEDORBITS_ROOT MEDORBITS_PROJECT_ROOT

# -----------------------------------------------------------------------------
# 03. Module metadata
# -----------------------------------------------------------------------------

MO_LOG_NAME="MedOrbits Logging Utilities"
MO_LOG_VERSION="4.0.0"
MO_LOG_POLICY="MO-SHELL-LOGGING-004"

# -----------------------------------------------------------------------------
# 04. Configuration
# -----------------------------------------------------------------------------

MO_LOG_DIR="${MEDORBITS_LOG_DIR:-${MEDORBITS_ROOT}/.medorbits-local-agent/logs}"

MO_LOG_FILE="${MO_LOG_FILE:-${MO_LOG_DIR}/application.log}"
MO_LOG_JSONL="${MO_LOG_JSONL:-${MO_LOG_DIR}/application.log.jsonl}"
MO_LOG_ERROR_FILE="${MO_LOG_ERROR_FILE:-${MO_LOG_DIR}/error.log}"
MO_LOG_WARNING_FILE="${MO_LOG_WARNING_FILE:-${MO_LOG_DIR}/warning.log}"

MO_LOG_LEVEL="${MEDORBITS_LOG_LEVEL:-INFO}"

MO_LOG_CONSOLE="${MEDORBITS_LOG_CONSOLE:-1}"
MO_LOG_FILE_ENABLED="${MEDORBITS_LOG_FILE_ENABLED:-1}"
MO_LOG_JSON_ENABLED="${MEDORBITS_LOG_JSON_ENABLED:-1}"

MO_LOG_COLOR="${MEDORBITS_LOG_COLOR:-auto}"

MO_LOG_MAX_SIZE="${MEDORBITS_LOG_MAX_SIZE:-10485760}"
MO_LOG_ROTATIONS="${MEDORBITS_LOG_ROTATIONS:-5}"

MO_LOG_COMPONENT="${MEDORBITS_LOG_COMPONENT:-MEDORBITS}"
MO_LOG_SESSION="${MEDORBITS_LOG_SESSION:-$$}"

MO_LOG_ERRORS=0
MO_LOG_WARNINGS=0
MO_LOG_INFO_COUNT=0
MO_LOG_DEBUG_COUNT=0
MO_LOG_TRACE_COUNT=0
MO_LOG_TOTAL=0
MO_LOG_WRITE_ERRORS=0

MO_LOG_LAST_LEVEL=""
MO_LOG_LAST_MESSAGE=""
MO_LOG_LAST_TIMESTAMP=""

MO_LOG_JSON_AVAILABLE=0
MO_LOG_COLOR_ENABLED=0

# -----------------------------------------------------------------------------
# 05. Level definitions
# -----------------------------------------------------------------------------

MO_LOG_LEVEL_TRACE=5
MO_LOG_LEVEL_DEBUG=10
MO_LOG_LEVEL_INFO=20
MO_LOG_LEVEL_SUCCESS=25
MO_LOG_LEVEL_WARN=30
MO_LOG_LEVEL_WARNING=30
MO_LOG_LEVEL_ERROR=40
MO_LOG_LEVEL_FATAL=50
MO_LOG_LEVEL_OFF=100

# -----------------------------------------------------------------------------
# 06. Configuration validation helpers
# -----------------------------------------------------------------------------

mo_log_is_boolean() {
  case "${1,,}" in
    1|0|true|false|yes|no|on|off)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

mo_log_is_positive_integer() {
  [[ "$1" =~ ^[0-9]+$ ]] || return 1
  (( ${#1} <= 9 )) || return 1
  (( 10#$1 > 0 ))
}

mo_log_is_nonnegative_integer() {
  [[ "$1" =~ ^[0-9]+$ ]] || return 1
  (( ${#1} <= 9 ))
}

mo_log_level_value() {
  case "${1^^}" in
    TRACE) printf '%s\n' "$MO_LOG_LEVEL_TRACE" ;;
    DEBUG) printf '%s\n' "$MO_LOG_LEVEL_DEBUG" ;;
    INFO) printf '%s\n' "$MO_LOG_LEVEL_INFO" ;;
    SUCCESS) printf '%s\n' "$MO_LOG_LEVEL_SUCCESS" ;;
    WARN|WARNING) printf '%s\n' "$MO_LOG_LEVEL_WARN" ;;
    ERROR) printf '%s\n' "$MO_LOG_LEVEL_ERROR" ;;
    FATAL) printf '%s\n' "$MO_LOG_LEVEL_FATAL" ;;
    OFF) printf '%s\n' "$MO_LOG_LEVEL_OFF" ;;
    *) return 1 ;;
  esac
}

mo_log_validate_config() {
  local variable

  for variable in \
    MO_LOG_CONSOLE \
    MO_LOG_FILE_ENABLED \
    MO_LOG_JSON_ENABLED
  do
    if ! mo_log_is_boolean "${!variable}"; then
      printf '[ERROR] Invalid logging boolean: %s\n' "$variable" >&2
      return 1
    fi
  done

  if ! mo_log_level_value "$MO_LOG_LEVEL" >/dev/null; then
    printf '[ERROR] Invalid logging level: %s\n' "$MO_LOG_LEVEL" >&2
    return 1
  fi

  if ! mo_log_is_positive_integer "$MO_LOG_MAX_SIZE"; then
    printf '[ERROR] MO_LOG_MAX_SIZE must be a positive integer.\n' >&2
    return 1
  fi

  if ! mo_log_is_nonnegative_integer "$MO_LOG_ROTATIONS"; then
    printf '[ERROR] MO_LOG_ROTATIONS must be a non-negative integer.\n' >&2
    return 1
  fi

  if [[ -z "$MO_LOG_COMPONENT" ||
        "$MO_LOG_COMPONENT" == *$'\n'* ||
        "$MO_LOG_COMPONENT" == *$'\r'* ]]; then
    printf '[ERROR] Invalid logging component.\n' >&2
    return 1
  fi

  if [[ -z "$MO_LOG_SESSION" ||
        "$MO_LOG_SESSION" == *$'\n'* ||
        "$MO_LOG_SESSION" == *$'\r'* ]]; then
    printf '[ERROR] Invalid logging session identifier.\n' >&2
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 07. Boolean normalization
# -----------------------------------------------------------------------------

mo_log_enabled() {
  case "${1,,}" in
    1|true|yes|on)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 08. Timestamp generation
# -----------------------------------------------------------------------------

mo_log_timestamp() {
  if [[ "${MEDORBITS_LOG_TIMESTAMP_FORMAT:-iso8601}" == "epoch" ]]; then
    date -u '+%s'
  else
    date -u '+%Y-%m-%dT%H:%M:%SZ'
  fi
}

# -----------------------------------------------------------------------------
# 09. Console color initialization
# -----------------------------------------------------------------------------

mo_log_initialize_color() {
  MO_LOG_COLOR_ENABLED=0

  if ! mo_log_enabled "$MO_LOG_COLOR"; then
    case "${MO_LOG_COLOR,,}" in
      0|false|no|off)
        return 0
        ;;
    esac
  fi

  if [[ "${NO_COLOR+x}" == "x" ]]; then
    return 0
  fi

  if [[ "${TERM:-}" == "dumb" ]]; then
    return 0
  fi

  if [[ "$MO_LOG_COLOR" == "always" ]]; then
    MO_LOG_COLOR_ENABLED=1
    return 0
  fi

  if [[ "$MO_LOG_COLOR" == "auto" && -t 1 ]]; then
    MO_LOG_COLOR_ENABLED=1
  fi

  return 0
}

mo_log_color_code() {
  local level="${1^^}"

  [[ "$MO_LOG_COLOR_ENABLED" == "1" ]] || return 0

  case "$level" in
    TRACE) printf '\033[90m' ;;
    DEBUG) printf '\033[36m' ;;
    INFO) printf '\033[34m' ;;
    SUCCESS) printf '\033[32m' ;;
    WARN|WARNING) printf '\033[33m' ;;
    ERROR|FATAL) printf '\033[31m' ;;
    *) printf '\033[0m' ;;
  esac
}

mo_log_color_reset() {
  [[ "$MO_LOG_COLOR_ENABLED" == "1" ]] &&
    printf '\033[0m'
}

# -----------------------------------------------------------------------------
# 10. JSON serialization support
# -----------------------------------------------------------------------------

mo_log_initialize_json() {
  MO_LOG_JSON_AVAILABLE=0

  if command -v node >/dev/null 2>&1; then
    MO_LOG_JSON_AVAILABLE=1
    return 0
  fi

  if command -v python3 >/dev/null 2>&1; then
    MO_LOG_JSON_AVAILABLE=1
    return 0
  fi

  if command -v jq >/dev/null 2>&1; then
    MO_LOG_JSON_AVAILABLE=1
    return 0
  fi

  return 1
}

mo_log_json_escape() {
  local value="${1-}"

  if command -v node >/dev/null 2>&1; then
    node -e '
const input = process.argv[1] ?? "";
process.stdout.write(JSON.stringify(input));
' "$value" 2>/dev/null
    return $?
  fi

  if command -v python3 >/dev/null 2>&1; then
    python3 -c '
import json
import sys
print(json.dumps(sys.argv[1], ensure_ascii=False))
' "$value" 2>/dev/null
    return $?
  fi

  if command -v jq >/dev/null 2>&1; then
    jq -Rn --arg value "$value" '$value' 2>/dev/null
    return $?
  fi

  return 1
}

mo_log_json_record() {
  local timestamp="$1"
  local level="$2"
  local component="$3"
  local session="$4"
  local message="$5"

  local json_timestamp
  local json_level
  local json_component
  local json_session
  local json_message

  json_timestamp="$(mo_log_json_escape "$timestamp")" || return 1
  json_level="$(mo_log_json_escape "$level")" || return 1
  json_component="$(mo_log_json_escape "$component")" || return 1
  json_session="$(mo_log_json_escape "$session")" || return 1
  json_message="$(mo_log_json_escape "$message")" || return 1

  printf '{"timestamp":%s,"level":%s,"component":%s,"session":%s,"message":%s,"project":"MedOrbits Global","version":"4.1.0"}\n' \
    "$json_timestamp" \
    "$json_level" \
    "$json_component" \
    "$json_session" \
    "$json_message"
}

# -----------------------------------------------------------------------------
# 11. Log directory validation
# -----------------------------------------------------------------------------

mo_log_prepare_directory() {
  if [[ -L "$MO_LOG_DIR" ]]; then
    printf '[ERROR] Logging directory cannot be a symbolic link.\n' >&2
    return 1
  fi

  if [[ -e "$MO_LOG_DIR" && ! -d "$MO_LOG_DIR" ]]; then
    printf '[ERROR] Logging path is not a directory.\n' >&2
    return 1
  fi

  if [[ ! -d "$MO_LOG_DIR" ]]; then
    mkdir -p -- "$MO_LOG_DIR" || {
      printf '[ERROR] Unable to create logging directory.\n' >&2
      return 1
    }
  fi

  if [[ ! -w "$MO_LOG_DIR" || ! -x "$MO_LOG_DIR" ]]; then
    printf '[ERROR] Logging directory is not writable.\n' >&2
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 12. Log file validation
# -----------------------------------------------------------------------------

mo_log_validate_file() {
  local file="${1:-}"

  if [[ -z "$file" ]]; then
    return 1
  fi

  if [[ -L "$file" ]]; then
    printf '[ERROR] Refusing symbolic-link log file: %s\n' "$file" >&2
    return 1
  fi

  if [[ -e "$file" && ! -f "$file" ]]; then
    printf '[ERROR] Log destination is not a regular file: %s\n' "$file" >&2
    return 1
  fi

  if [[ -e "$file" && ! -w "$file" ]]; then
    printf '[ERROR] Log file is not writable: %s\n' "$file" >&2
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 13. Log rotation
# -----------------------------------------------------------------------------

mo_log_rotate() {
  local file="${1:-}"

  [[ -n "$file" ]] || return 1
  mo_log_validate_file "$file" || return 1

  [[ -f "$file" ]] || return 0

  local size

  size="$(wc -c < "$file" 2>/dev/null)" || return 1
  size="${size//[[:space:]]/}"

  [[ "$size" =~ ^[0-9]+$ ]] || return 1

  if (( size < MO_LOG_MAX_SIZE )); then
    return 0
  fi

  if (( MO_LOG_ROTATIONS == 0 )); then
    : > "$file" || return 1
    chmod 600 "$file" 2>/dev/null || return 1
    return 0
  fi

  local index

  for (( index=MO_LOG_ROTATIONS; index>=1; index-- )); do
    local current="${file}.${index}"
    local next="${file}.$((index + 1))"

    if (( index == MO_LOG_ROTATIONS )); then
      rm -f -- "$current" || return 1
    fi

    if [[ -e "$current" ]]; then
      if [[ -L "$current" || ! -f "$current" ]]; then
        printf '[ERROR] Invalid rotated log file: %s\n' "$current" >&2
        return 1
      fi

      mv -- "$current" "$next" || return 1
    fi
  done

  if [[ -e "${file}.1" ]]; then
    printf '[ERROR] Log rotation destination unexpectedly exists.\n' >&2
    return 1
  fi

  mv -- "$file" "${file}.1" || return 1

  (
    umask 077
    set -C
    : > "$file"
  ) 2>/dev/null || {
    printf '[ERROR] Unable to recreate rotated log file.\n' >&2
    return 1
  }

  chmod 600 "$file" 2>/dev/null || return 1

  return 0
}

# -----------------------------------------------------------------------------
# 14. Append to log file
# -----------------------------------------------------------------------------

mo_log_append() {
  local file="${1:-}"
  local line="${2-}"

  mo_log_validate_file "$file" || return 1
  mo_log_prepare_directory || return 1
  mo_log_rotate "$file" || return 1

  if [[ ! -e "$file" ]]; then
    (
      umask 077
      set -C
      : > "$file"
    ) 2>/dev/null || {
      printf '[ERROR] Unable to create log file.\n' >&2
      return 1
    }
  fi

  printf '%s\n' "$line" >> "$file" || {
    printf '[ERROR] Unable to append log entry.\n' >&2
    return 1
  }

  chmod 600 "$file" 2>/dev/null || {
    printf '[ERROR] Unable to secure log file permissions.\n' >&2
    return 1
  }

  return 0
}

# -----------------------------------------------------------------------------
# 15. Log level filtering
# -----------------------------------------------------------------------------

mo_log_should_write() {
  local requested="${1:-INFO}"

  local requested_value
  local configured_value

  requested_value="$(mo_log_level_value "$requested")" || return 1
  configured_value="$(mo_log_level_value "$MO_LOG_LEVEL")" || return 1

  (( requested_value >= configured_value ))
}

# -----------------------------------------------------------------------------
# 16. Console formatting
# -----------------------------------------------------------------------------

mo_log_console_write() {
  local timestamp="$1"
  local level="$2"
  local component="$3"
  local message="$4"

  local color

  color="$(mo_log_color_code "$level")"

  if [[ "$MO_LOG_COLOR_ENABLED" == "1" ]]; then
    printf '%s[%s] [%-7s] [%s] %s%s\n' \
      "$color" \
      "$timestamp" \
      "$level" \
      "$component" \
      "$message" \
      "$(mo_log_color_reset)"
  else
    printf '[%s] [%-7s] [%s] %s\n' \
      "$timestamp" \
      "$level" \
      "$component" \
      "$message"
  fi
}

# -----------------------------------------------------------------------------
# 17. Main logging function
# -----------------------------------------------------------------------------

mo_log() {
  if (( $# < 2 )); then
    printf '[ERROR] Usage: mo_log LEVEL MESSAGE [MESSAGE...]\n' >&2
    return 2
  fi

  local level="${1^^}"
  shift

  case "$level" in
    WARNING)
      level="WARN"
      ;;
  esac

  if ! mo_log_level_value "$level" >/dev/null; then
    printf '[ERROR] Unsupported logging level: %s\n' "$level" >&2
    return 2
  fi

  if ! mo_log_should_write "$level"; then
    return 0
  fi

  local message="$*"
  local timestamp

  timestamp="$(mo_log_timestamp)" || {
    printf '[ERROR] Unable to generate log timestamp.\n' >&2
    return 1
  }

  MO_LOG_LAST_LEVEL="$level"
  MO_LOG_LAST_MESSAGE="$message"
  MO_LOG_LAST_TIMESTAMP="$timestamp"

  MO_LOG_TOTAL=$((MO_LOG_TOTAL + 1))

  case "$level" in
    TRACE)
      MO_LOG_TRACE_COUNT=$((MO_LOG_TRACE_COUNT + 1))
      ;;
    DEBUG)
      MO_LOG_DEBUG_COUNT=$((MO_LOG_DEBUG_COUNT + 1))
      ;;
    INFO)
      MO_LOG_INFO_COUNT=$((MO_LOG_INFO_COUNT + 1))
      ;;
    WARN)
      MO_LOG_WARNINGS=$((MO_LOG_WARNINGS + 1))
      ;;
    ERROR|FATAL)
      MO_LOG_ERRORS=$((MO_LOG_ERRORS + 1))
      ;;
  esac

  local plain_line
  plain_line="[$timestamp] [$level] [$MO_LOG_COMPONENT] $message"

  local write_failed=0

  # Console output.
  if mo_log_enabled "$MO_LOG_CONSOLE"; then
    mo_log_console_write \
      "$timestamp" "$level" "$MO_LOG_COMPONENT" "$message" || {
      write_failed=1
    }
  fi

  # Plain-text application log.
  if mo_log_enabled "$MO_LOG_FILE_ENABLED"; then
    mo_log_append "$MO_LOG_FILE" "$plain_line" || {
      write_failed=1
    }
  fi

  # JSON Lines application log.
  if mo_log_enabled "$MO_LOG_JSON_ENABLED"; then
    if (( MO_LOG_JSON_AVAILABLE == 1 )); then
      local json_line

      json_line="$(
        mo_log_json_record \
          "$timestamp" \
          "$level" \
          "$MO_LOG_COMPONENT" \
          "$MO_LOG_SESSION" \
          "$message"
      )" || {
        write_failed=1
        json_line=""
      }

      if [[ -n "$json_line" ]]; then
        mo_log_append "$MO_LOG_JSONL" "$json_line" || {
          write_failed=1
        }
      fi
    else
      write_failed=1
    fi
  fi

  # Dedicated warning log.
  if [[ "$level" == "WARN" ]] &&
    mo_log_enabled "$MO_LOG_FILE_ENABLED"; then
    mo_log_append "$MO_LOG_WARNING_FILE" "$plain_line" || {
      write_failed=1
    }
  fi

  # Dedicated error log.
  if [[ "$level" == "ERROR" || "$level" == "FATAL" ]] &&
    mo_log_enabled "$MO_LOG_FILE_ENABLED"; then
    mo_log_append "$MO_LOG_ERROR_FILE" "$plain_line" || {
      write_failed=1
    }
  fi

  if (( write_failed != 0 )); then
    MO_LOG_WRITE_ERRORS=$((MO_LOG_WRITE_ERRORS + 1))
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 18. Severity convenience functions
# -----------------------------------------------------------------------------

mo_log_trace() {
  mo_log TRACE "$@"
}

mo_log_debug() {
  mo_log DEBUG "$@"
}

mo_log_info() {
  mo_log INFO "$@"
}

mo_log_success() {
  mo_log SUCCESS "$@"
}

mo_log_warn() {
  mo_log WARN "$@"
}

mo_log_warning() {
  mo_log WARN "$@"
}

mo_log_error() {
  mo_log ERROR "$@"
}

mo_log_fatal() {
  mo_log FATAL "$@"
}

# -----------------------------------------------------------------------------
# 19. Component-specific logging
# -----------------------------------------------------------------------------

mo_log_component() {
  if (( $# < 2 )); then
    printf '[ERROR] Usage: mo_log_component COMPONENT LEVEL MESSAGE\n' >&2
    return 2
  fi

  local component="$1"
  shift

  if [[ -z "$component" ||
        "$component" == *$'\n'* ||
        "$component" == *$'\r'* ]]; then
    printf '[ERROR] Invalid log component.\n' >&2
    return 2
  fi

  local previous="$MO_LOG_COMPONENT"
  MO_LOG_COMPONENT="$component"

  mo_log "$@"
  local result=$?

  MO_LOG_COMPONENT="$previous"

  return "$result"
}

# -----------------------------------------------------------------------------
# 20. Log level management
# -----------------------------------------------------------------------------

mo_log_set_level() {
  local level="${1:-}"

  if ! mo_log_level_value "$level" >/dev/null; then
    printf '[ERROR] Invalid log level: %s\n' "$level" >&2
    return 1
  fi

  MO_LOG_LEVEL="${level^^}"

  [[ "$MO_LOG_LEVEL" == "WARNING" ]] && MO_LOG_LEVEL="WARN"

  mo_log_info "Logging level changed to $MO_LOG_LEVEL."
}

mo_log_get_level() {
  printf '%s\n' "$MO_LOG_LEVEL"
}

# -----------------------------------------------------------------------------
# 21. Console management
# -----------------------------------------------------------------------------

mo_log_enable_console() {
  MO_LOG_CONSOLE=1
}

mo_log_disable_console() {
  MO_LOG_CONSOLE=0
}

mo_log_enable_color() {
  MO_LOG_COLOR=always
  mo_log_initialize_color
}

mo_log_disable_color() {
  MO_LOG_COLOR=off
  MO_LOG_COLOR_ENABLED=0
}

# -----------------------------------------------------------------------------
# 22. File logging management
# -----------------------------------------------------------------------------

mo_log_enable_file() {
  MO_LOG_FILE_ENABLED=1
}

mo_log_disable_file() {
  MO_LOG_FILE_ENABLED=0
}

mo_log_enable_json() {
  mo_log_initialize_json || {
    printf '[ERROR] JSON logging requires Node.js, Python 3 or jq.\n' >&2
    return 1
  }

  MO_LOG_JSON_ENABLED=1
}

mo_log_disable_json() {
  MO_LOG_JSON_ENABLED=0
}

# -----------------------------------------------------------------------------
# 23. Session management
# -----------------------------------------------------------------------------

mo_log_set_session() {
  local session="${1:-}"

  if [[ -z "$session" ||
        "$session" == *$'\n'* ||
        "$session" == *$'\r'* ]]; then
    printf '[ERROR] Invalid logging session identifier.\n' >&2
    return 1
  fi

  MO_LOG_SESSION="$session"
}

# -----------------------------------------------------------------------------
# 24. Component management
# -----------------------------------------------------------------------------

mo_log_set_component() {
  local component="${1:-}"

  if [[ -z "$component" ||
        "$component" == *$'\n'* ||
        "$component" == *$'\r'* ]]; then
    printf '[ERROR] Invalid logging component.\n' >&2
    return 1
  fi

  MO_LOG_COMPONENT="$component"
}

# -----------------------------------------------------------------------------
# 25. Statistics
# -----------------------------------------------------------------------------

mo_log_stats() {
  printf '%s\n' '========================================'
  printf '%s\n' 'MEDORBITS LOGGING STATISTICS'
  printf '%s\n' '========================================'

  printf 'Version:       %s\n' "$MO_LOG_VERSION"
  printf 'Project:       MedOrbits Global 4.1.0\n'
  printf 'Component:     %s\n' "$MO_LOG_COMPONENT"
  printf 'Session:       %s\n' "$MO_LOG_SESSION"
  printf 'Log level:     %s\n' "$MO_LOG_LEVEL"

  printf '\n'
  printf 'Total:         %s\n' "$MO_LOG_TOTAL"
  printf 'Trace:         %s\n' "$MO_LOG_TRACE_COUNT"
  printf 'Debug:         %s\n' "$MO_LOG_DEBUG_COUNT"
  printf 'Info:          %s\n' "$MO_LOG_INFO_COUNT"
  printf 'Warnings:      %s\n' "$MO_LOG_WARNINGS"
  printf 'Errors:        %s\n' "$MO_LOG_ERRORS"
  printf 'Write errors:  %s\n' "$MO_LOG_WRITE_ERRORS"

  printf '%s\n' '========================================'
}

# -----------------------------------------------------------------------------
# 26. Diagnostics
# -----------------------------------------------------------------------------

mo_log_diagnostics() {
  printf '%s\n' '========================================'
  printf '%s\n' 'MEDORBITS LOGGING DIAGNOSTICS'
  printf '%s\n' '========================================'

  printf 'Module:         %s\n' "$MO_LOG_NAME"
  printf 'Version:        %s\n' "$MO_LOG_VERSION"
  printf 'Policy:         %s\n' "$MO_LOG_POLICY"
  printf 'Root:           %s\n' "$MEDORBITS_ROOT"
  printf 'Directory:      %s\n' "$MO_LOG_DIR"
  printf 'Log level:      %s\n' "$MO_LOG_LEVEL"
  printf 'Console:        %s\n' "$MO_LOG_CONSOLE"
  printf 'File logging:   %s\n' "$MO_LOG_FILE_ENABLED"
  printf 'JSON logging:   %s\n' "$MO_LOG_JSON_ENABLED"
  printf 'JSON support:   %s\n' "$MO_LOG_JSON_AVAILABLE"
  printf 'Color:          %s\n' "$MO_LOG_COLOR"
  printf 'Maximum size:   %s bytes\n' "$MO_LOG_MAX_SIZE"
  printf 'Rotations:      %s\n' "$MO_LOG_ROTATIONS"

  if [[ -d "$MO_LOG_DIR" ]]; then
    printf 'Directory:      AVAILABLE\n'
  else
    printf 'Directory:      NOT CREATED\n'
  fi

  printf '%s\n' '========================================'
}

# -----------------------------------------------------------------------------
# 27. Explicit log directory preparation
# -----------------------------------------------------------------------------

mo_log_initialize() {
  mo_log_validate_config || return 1

  if mo_log_enabled "$MO_LOG_JSON_ENABLED"; then
    mo_log_initialize_json || {
      printf '[ERROR] JSON logging requested but no JSON runtime is available.\n' >&2
      return 1
    }
  fi

  mo_log_initialize_color

  if mo_log_enabled "$MO_LOG_FILE_ENABLED"; then
    mo_log_prepare_directory || return 1

    local file

    for file in \
      "$MO_LOG_FILE" \
      "$MO_LOG_ERROR_FILE" \
      "$MO_LOG_WARNING_FILE"
    do
      mo_log_validate_file "$file" || return 1
    done

    if mo_log_enabled "$MO_LOG_JSON_ENABLED"; then
      mo_log_validate_file "$MO_LOG_JSONL" || return 1
    fi
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 28. Explicit flush
# -----------------------------------------------------------------------------

mo_log_flush() {
  # Shell writes are synchronous; this command is retained as an explicit
  # lifecycle hook for scripts and future logging backends.
  return 0
}

# -----------------------------------------------------------------------------
# 29. Configuration summary
# -----------------------------------------------------------------------------

mo_log_config() {
  printf 'Log directory:       %s\n' "$MO_LOG_DIR"
  printf 'Application log:     %s\n' "$MO_LOG_FILE"
  printf 'JSON Lines log:      %s\n' "$MO_LOG_JSONL"
  printf 'Warning log:         %s\n' "$MO_LOG_WARNING_FILE"
  printf 'Error log:           %s\n' "$MO_LOG_ERROR_FILE"
  printf 'Log level:           %s\n' "$MO_LOG_LEVEL"
  printf 'Console enabled:     %s\n' "$MO_LOG_CONSOLE"
  printf 'File enabled:        %s\n' "$MO_LOG_FILE_ENABLED"
  printf 'JSON enabled:        %s\n' "$MO_LOG_JSON_ENABLED"
  printf 'Rotation threshold:  %s bytes\n' "$MO_LOG_MAX_SIZE"
  printf 'Rotation count:      %s\n' "$MO_LOG_ROTATIONS"
}

# -----------------------------------------------------------------------------
# 30. Command router
# -----------------------------------------------------------------------------

mo_logging() {
  local command_name="${1:-help}"
  shift || true

  case "$command_name" in
    trace)
      mo_log_trace "$@"
      ;;
    debug)
      mo_log_debug "$@"
      ;;
    info)
      mo_log_info "$@"
      ;;
    success)
      mo_log_success "$@"
      ;;
    warn|warning)
      mo_log_warning "$@"
      ;;
    error)
      mo_log_error "$@"
      ;;
    fatal)
      mo_log_fatal "$@"
      ;;
    level)
      if (( $# == 0 )); then
        mo_log_get_level
      else
        mo_log_set_level "$@"
      fi
      ;;
    component)
      mo_log_component "$@"
      ;;
    session)
      mo_log_set_session "$@"
      ;;
    stats)
      mo_log_stats
      ;;
    diagnostics)
      mo_log_diagnostics
      ;;
    initialize)
      mo_log_initialize
      ;;
    config)
      mo_log_config
      ;;
    flush)
      mo_log_flush
      ;;
    help|--help|-h)
      cat <<'HELP'
MedOrbits Logging Utilities

Usage:
  mo_logging <command> [arguments]

Log levels:
  trace <message>
  debug <message>
  info <message>
  success <message>
  warn <message>
  error <message>
  fatal <message>

Configuration:
  level [LEVEL]
  component <name>
  session <identifier>
  config

Management:
  initialize
  stats
  diagnostics
  flush

Supported levels:
  TRACE DEBUG INFO SUCCESS WARN ERROR FATAL OFF

Environment:
  MEDORBITS_LOG_LEVEL
  MEDORBITS_LOG_DIR
  MEDORBITS_LOG_CONSOLE
  MEDORBITS_LOG_FILE_ENABLED
  MEDORBITS_LOG_JSON_ENABLED
  MEDORBITS_LOG_COLOR
  MEDORBITS_LOG_MAX_SIZE
  MEDORBITS_LOG_ROTATIONS
  MEDORBITS_LOG_COMPONENT
  MEDORBITS_LOG_SESSION
HELP
      ;;
    *)
      printf '[ERROR] Unknown logging command: %s\n' "$command_name" >&2
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 31. Public metadata
# -----------------------------------------------------------------------------

export MO_LOG_NAME
export MO_LOG_VERSION
export MO_LOG_POLICY

# -----------------------------------------------------------------------------
# 32. Initialization complete
# -----------------------------------------------------------------------------

unset _mo_log_source
unset _mo_log_function_dir
unset _mo_log_detected_root
unset _mo_log_requested_root

mo_log_initialize_color

MEDORBITS_LOGGING_LOADED=true
export MEDORBITS_LOGGING_LOADED

if [[ "${MEDORBITS_LOGGING_QUIET_INIT:-0}" != "1" ]]; then
  if mo_log_enabled "$MO_LOG_CONSOLE"; then
    printf '[DEBUG] MedOrbits Logging Utilities v%s initialized.\n' \
      "$MO_LOG_VERSION"
  fi
fi

# =============================================================================
# END OF MEDORBITS LOGGING UTILITIES
# =============================================================================
