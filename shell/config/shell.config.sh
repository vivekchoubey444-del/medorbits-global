#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# SHELL RUNTIME CONFIGURATION
# File: shell/config/shell.config.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-RUNTIME-CONFIG-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   - Define shell runtime requirements and project identity.
#   - Centralize execution and operational policies.
#   - Configure logging, temporary files and command limits.
#   - Define PostgreSQL database policies.
#   - Configure validation, security and cleanup behavior.
#   - Provide configuration validation and summary functions.
#
# SAFETY
#   - No commands are executed during sourcing.
#   - No environment files are loaded.
#   - No database connections or migrations are performed.
#   - Destructive operations remain disabled by default.
#   - Secrets are never printed by this configuration.
# =============================================================================

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] shell.config.sh requires Bash >= 4.0.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# 01. Duplicate initialization guard
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_SHELL_CONFIG_LOADED:-false}" == "true" ]]; then
  return 0
fi

# -----------------------------------------------------------------------------
# 02. Project root resolution
# -----------------------------------------------------------------------------

_medorbits_shell_config_source="${BASH_SOURCE[0]}"

_medorbits_shell_config_dir="$(
  CDPATH= cd -- "$(dirname -- "$_medorbits_shell_config_source")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve shell configuration directory.\n' >&2
  return 1
}

_medorbits_shell_config_shell_root="$(
  CDPATH= cd -- "$_medorbits_shell_config_dir/.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve shell root.\n' >&2
  return 1
}

_medorbits_shell_config_detected_root="$(
  CDPATH= cd -- "$_medorbits_shell_config_shell_root/.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve project root.\n' >&2
  return 1
}

if [[ -n "${MEDORBITS_PROJECT_ROOT:-}" ]]; then
  _medorbits_shell_config_requested_root="$MEDORBITS_PROJECT_ROOT"
elif [[ -n "${MEDORBITS_ROOT:-}" ]]; then
  _medorbits_shell_config_requested_root="$MEDORBITS_ROOT"
elif [[ -n "${PROJECT_ROOT:-}" ]]; then
  _medorbits_shell_config_requested_root="$PROJECT_ROOT"
else
  _medorbits_shell_config_requested_root="$_medorbits_shell_config_detected_root"
fi

if [[ ! -d "$_medorbits_shell_config_requested_root" ]]; then
  printf '[ERROR] Project root is not a directory: %s\n' \
    "$_medorbits_shell_config_requested_root" >&2
  return 1
fi

MEDORBITS_PROJECT_ROOT="$(
  CDPATH= cd -- "$_medorbits_shell_config_requested_root" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to canonicalize project root.\n' >&2
  return 1
}

MEDORBITS_ROOT="$MEDORBITS_PROJECT_ROOT"

if [[ "$MEDORBITS_ROOT" != "$_medorbits_shell_config_detected_root" ]]; then
  printf '[ERROR] Configured project root does not match this file location.\n' >&2
  printf '  Configured: %s\n' "$MEDORBITS_ROOT" >&2
  printf '  Expected:   %s\n' "$_medorbits_shell_config_detected_root" >&2
  return 1
fi

MEDORBITS_SHELL_ROOT="$_medorbits_shell_config_shell_root"

# -----------------------------------------------------------------------------
# 03. Configuration identity
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_NAME="MedOrbits Shell"
MEDORBITS_SHELL_PACKAGE_NAME="@medorbits/shell"
MEDORBITS_SHELL_VERSION="4.1.0"
MEDORBITS_SHELL_PROJECT_VERSION="4.1.0"
MEDORBITS_SHELL_VENDOR="MedOrbits Global"
MEDORBITS_SHELL_LICENSE="UNLICENSED"

MEDORBITS_SHELL_CONFIG_VERSION="2.0.0"
MEDORBITS_SHELL_CONFIG_POLICY="MO-SHELL-RUNTIME-CONFIG-002"
MEDORBITS_SHELL_CONFIG_FILE="${BASH_SOURCE[0]}"

# -----------------------------------------------------------------------------
# 04. Runtime requirements
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_RUNTIME="bash"
MEDORBITS_SHELL_MIN_BASH_MAJOR=4

MEDORBITS_SHELL_REQUIRED_NODE_MIN="22.19.0"
MEDORBITS_SHELL_REQUIRED_NODE_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"

MEDORBITS_SHELL_REQUIRED_NPM="10.9.0"
MEDORBITS_SHELL_REQUIRED_NPM_RANGE=">=10.9.0"
MEDORBITS_SHELL_PACKAGE_MANAGER="npm@10.9.0"

MEDORBITS_SHELL_REQUIRED_PYTHON="3.12"
MEDORBITS_SHELL_PYTHON_REQUIRED="false"

# -----------------------------------------------------------------------------
# 05. Execution environment
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_ENVIRONMENT="${MEDORBITS_SHELL_ENVIRONMENT:-${MEDORBITS_ENV:-${NODE_ENV:-development}}}"
MEDORBITS_SHELL_MODE="${MEDORBITS_SHELL_MODE:-standard}"

MEDORBITS_SHELL_VERBOSE="${MEDORBITS_SHELL_VERBOSE:-false}"
MEDORBITS_SHELL_DEBUG="${MEDORBITS_SHELL_DEBUG:-false}"
MEDORBITS_SHELL_TRACE="${MEDORBITS_SHELL_TRACE:-false}"
MEDORBITS_SHELL_QUIET="${MEDORBITS_SHELL_QUIET:-false}"
MEDORBITS_SHELL_COLOR="${MEDORBITS_SHELL_COLOR:-auto}"

# -----------------------------------------------------------------------------
# 06. Execution policies
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_ALLOW_INTERACTIVE="${MEDORBITS_SHELL_ALLOW_INTERACTIVE:-true}"
MEDORBITS_SHELL_ALLOW_NETWORK="${MEDORBITS_SHELL_ALLOW_NETWORK:-true}"
MEDORBITS_SHELL_ALLOW_SUDO="${MEDORBITS_SHELL_ALLOW_SUDO:-false}"
MEDORBITS_SHELL_ALLOW_ROOT="${MEDORBITS_SHELL_ALLOW_ROOT:-true}"

MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS="${MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS:-false}"
MEDORBITS_SHELL_ALLOW_DATABASE_RESET="${MEDORBITS_SHELL_ALLOW_DATABASE_RESET:-false}"
MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK="${MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK:-false}"
MEDORBITS_SHELL_ALLOW_DEPLOYMENT="${MEDORBITS_SHELL_ALLOW_DEPLOYMENT:-false}"
MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP="${MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP:-false}"

# -----------------------------------------------------------------------------
# 07. Operation confirmation
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_REQUIRE_CONFIRMATION="${MEDORBITS_SHELL_REQUIRE_CONFIRMATION:-true}"
MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL="${MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL:-true}"
MEDORBITS_SHELL_REQUIRE_DATABASE_APPROVAL="${MEDORBITS_SHELL_REQUIRE_DATABASE_APPROVAL:-true}"
MEDORBITS_SHELL_REQUIRE_CLEANUP_APPROVAL="${MEDORBITS_SHELL_REQUIRE_CLEANUP_APPROVAL:-true}"

MEDORBITS_SHELL_CONFIRMATION_FLAG="--yes"
MEDORBITS_SHELL_PRODUCTION_APPROVAL_ENV="MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS"

# -----------------------------------------------------------------------------
# 08. Logging configuration
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_LOG_LEVEL="${MEDORBITS_SHELL_LOG_LEVEL:-INFO}"
MEDORBITS_SHELL_LOG_FORMAT="${MEDORBITS_SHELL_LOG_FORMAT:-text}"
MEDORBITS_SHELL_LOG_TIMESTAMP="${MEDORBITS_SHELL_LOG_TIMESTAMP:-true}"
MEDORBITS_SHELL_LOG_TO_FILE="${MEDORBITS_SHELL_LOG_TO_FILE:-false}"
MEDORBITS_SHELL_LOG_TO_STDERR="${MEDORBITS_SHELL_LOG_TO_STDERR:-false}"

MEDORBITS_SHELL_LOG_DIR="${MEDORBITS_SHELL_LOG_DIR:-$MEDORBITS_ROOT/logs}"
MEDORBITS_SHELL_LOG_FILE="${MEDORBITS_SHELL_LOG_FILE:-$MEDORBITS_SHELL_LOG_DIR/shell.log}"

# -----------------------------------------------------------------------------
# 09. Temporary file policy
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_TEMP_ROOT="${MEDORBITS_SHELL_TEMP_ROOT:-${TMPDIR:-/tmp}}"
MEDORBITS_SHELL_TEMP_PREFIX="medorbits-shell"
MEDORBITS_SHELL_TEMP_PRIVATE="${MEDORBITS_SHELL_TEMP_PRIVATE:-true}"
MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT="${MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT:-true}"

# -----------------------------------------------------------------------------
# 10. Command execution limits
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_COMMAND_TIMEOUT="${MEDORBITS_SHELL_COMMAND_TIMEOUT:-300}"
MEDORBITS_SHELL_NETWORK_TIMEOUT="${MEDORBITS_SHELL_NETWORK_TIMEOUT:-15}"
MEDORBITS_SHELL_CONNECT_TIMEOUT="${MEDORBITS_SHELL_CONNECT_TIMEOUT:-5}"

MEDORBITS_SHELL_MAX_RETRIES="${MEDORBITS_SHELL_MAX_RETRIES:-2}"
MEDORBITS_SHELL_RETRY_DELAY="${MEDORBITS_SHELL_RETRY_DELAY:-2}"

# -----------------------------------------------------------------------------
# 11. Database policy
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_DATABASE_ENGINE="postgresql"
MEDORBITS_SHELL_DATABASE_CLIENT="postgres"
MEDORBITS_SHELL_DATABASE_DRIVER="pg"
MEDORBITS_SHELL_DATABASE_URL_ENV="DATABASE_URL"

MEDORBITS_SHELL_DATABASE_REQUIRE_URL="${MEDORBITS_SHELL_DATABASE_REQUIRE_URL:-true}"
MEDORBITS_SHELL_DATABASE_REQUIRE_CONFIRMATION="${MEDORBITS_SHELL_DATABASE_REQUIRE_CONFIRMATION:-true}"
MEDORBITS_SHELL_DATABASE_ALLOW_RESET="${MEDORBITS_SHELL_DATABASE_ALLOW_RESET:-false}"
MEDORBITS_SHELL_DATABASE_ALLOW_ROLLBACK="${MEDORBITS_SHELL_DATABASE_ALLOW_ROLLBACK:-false}"

# -----------------------------------------------------------------------------
# 12. Validation policy
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_VALIDATE_PROJECT="${MEDORBITS_SHELL_VALIDATE_PROJECT:-true}"
MEDORBITS_SHELL_VALIDATE_JSON="${MEDORBITS_SHELL_VALIDATE_JSON:-true}"
MEDORBITS_SHELL_VALIDATE_SHELL="${MEDORBITS_SHELL_VALIDATE_SHELL:-true}"
MEDORBITS_SHELL_VALIDATE_ENVIRONMENT="${MEDORBITS_SHELL_VALIDATE_ENVIRONMENT:-true}"
MEDORBITS_SHELL_VALIDATE_DEPENDENCIES="${MEDORBITS_SHELL_VALIDATE_DEPENDENCIES:-true}"

MEDORBITS_SHELL_STRICT_MODE="${MEDORBITS_SHELL_STRICT_MODE:-false}"
MEDORBITS_SHELL_FAIL_ON_WARNING="${MEDORBITS_SHELL_FAIL_ON_WARNING:-false}"

# -----------------------------------------------------------------------------
# 13. Security policy
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_SECURITY_SCAN="${MEDORBITS_SHELL_SECURITY_SCAN:-true}"
MEDORBITS_SHELL_SECRET_SCAN="${MEDORBITS_SHELL_SECRET_SCAN:-true}"
MEDORBITS_SHELL_PERMISSION_SCAN="${MEDORBITS_SHELL_PERMISSION_SCAN:-true}"
MEDORBITS_SHELL_GIT_EXPOSURE_SCAN="${MEDORBITS_SHELL_GIT_EXPOSURE_SCAN:-true}"

MEDORBITS_SHELL_PRINT_SECRETS="false"
MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT="false"
MEDORBITS_SHELL_ALLOW_INSECURE_TLS="false"

# -----------------------------------------------------------------------------
# 14. Cleanup policy
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_CLEANUP_ALLOWED="${MEDORBITS_SHELL_CLEANUP_ALLOWED:-false}"
MEDORBITS_SHELL_CLEANUP_REQUIRE_CONFIRMATION="${MEDORBITS_SHELL_CLEANUP_REQUIRE_CONFIRMATION:-true}"

MEDORBITS_SHELL_CLEANUP_CACHE_DIRS=".cache .pytest_cache .ruff_cache .mypy_cache"
MEDORBITS_SHELL_CLEANUP_PROTECTED_DIRS="storage uploads database .git node_modules"

# -----------------------------------------------------------------------------
# 15. Output configuration
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_OUTPUT_FORMAT="${MEDORBITS_SHELL_OUTPUT_FORMAT:-text}"
MEDORBITS_SHELL_JSON_INDENT=2

MEDORBITS_SHELL_SHOW_BANNER="${MEDORBITS_SHELL_SHOW_BANNER:-true}"
MEDORBITS_SHELL_SHOW_VERSION="${MEDORBITS_SHELL_SHOW_VERSION:-true}"
MEDORBITS_SHELL_SHOW_TIMING="${MEDORBITS_SHELL_SHOW_TIMING:-false}"

# -----------------------------------------------------------------------------
# 16. Exit codes
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_EXIT_SUCCESS=0
MEDORBITS_SHELL_EXIT_GENERAL=1
MEDORBITS_SHELL_EXIT_USAGE=2
MEDORBITS_SHELL_EXIT_MISSING_DEPENDENCY=3
MEDORBITS_SHELL_EXIT_VALIDATION=4
MEDORBITS_SHELL_EXIT_SECURITY=5
MEDORBITS_SHELL_EXIT_PERMISSION=6
MEDORBITS_SHELL_EXIT_CONFIGURATION=7
MEDORBITS_SHELL_EXIT_DATABASE=8

# -----------------------------------------------------------------------------
# 17. Boolean validation
# -----------------------------------------------------------------------------

medorbits_shell_config_is_boolean() {
  [[ "$#" -eq 2 ]] || return 2

  case "$2" in
    true|false)
      return 0
      ;;
    *)
      printf '[ERROR] Invalid boolean value for %s.\n' "$1" >&2
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 18. Positive integer validation
# -----------------------------------------------------------------------------

medorbits_shell_config_is_positive_integer() {
  [[ "$#" -eq 2 ]] || return 2

  case "$2" in
    ''|*[!0-9]*|0)
      printf '[ERROR] Invalid positive integer for %s.\n' "$1" >&2
      return 1
      ;;
    *)
      return 0
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 19. Non-negative integer validation
# -----------------------------------------------------------------------------

medorbits_shell_config_is_nonnegative_integer() {
  [[ "$#" -eq 2 ]] || return 2

  case "$2" in
    ''|*[!0-9]*)
      printf '[ERROR] Invalid non-negative integer for %s.\n' "$1" >&2
      return 1
      ;;
    *)
      return 0
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 20. Configuration validation
# -----------------------------------------------------------------------------

medorbits_shell_config_validate() {
  local config_errors=0
  local config_item
  local config_value

  local boolean_variables=(
    MEDORBITS_SHELL_VERBOSE
    MEDORBITS_SHELL_DEBUG
    MEDORBITS_SHELL_TRACE
    MEDORBITS_SHELL_QUIET
    MEDORBITS_SHELL_ALLOW_INTERACTIVE
    MEDORBITS_SHELL_ALLOW_NETWORK
    MEDORBITS_SHELL_ALLOW_SUDO
    MEDORBITS_SHELL_ALLOW_ROOT
    MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS
    MEDORBITS_SHELL_ALLOW_DATABASE_RESET
    MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK
    MEDORBITS_SHELL_ALLOW_DEPLOYMENT
    MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP
    MEDORBITS_SHELL_REQUIRE_CONFIRMATION
    MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL
    MEDORBITS_SHELL_REQUIRE_DATABASE_APPROVAL
    MEDORBITS_SHELL_REQUIRE_CLEANUP_APPROVAL
    MEDORBITS_SHELL_LOG_TIMESTAMP
    MEDORBITS_SHELL_LOG_TO_FILE
    MEDORBITS_SHELL_LOG_TO_STDERR
    MEDORBITS_SHELL_TEMP_PRIVATE
    MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT
    MEDORBITS_SHELL_DATABASE_REQUIRE_URL
    MEDORBITS_SHELL_DATABASE_REQUIRE_CONFIRMATION
    MEDORBITS_SHELL_DATABASE_ALLOW_RESET
    MEDORBITS_SHELL_DATABASE_ALLOW_ROLLBACK
    MEDORBITS_SHELL_VALIDATE_PROJECT
    MEDORBITS_SHELL_VALIDATE_JSON
    MEDORBITS_SHELL_VALIDATE_SHELL
    MEDORBITS_SHELL_VALIDATE_ENVIRONMENT
    MEDORBITS_SHELL_VALIDATE_DEPENDENCIES
    MEDORBITS_SHELL_STRICT_MODE
    MEDORBITS_SHELL_FAIL_ON_WARNING
    MEDORBITS_SHELL_SECURITY_SCAN
    MEDORBITS_SHELL_SECRET_SCAN
    MEDORBITS_SHELL_PERMISSION_SCAN
    MEDORBITS_SHELL_GIT_EXPOSURE_SCAN
    MEDORBITS_SHELL_PRINT_SECRETS
    MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT
    MEDORBITS_SHELL_ALLOW_INSECURE_TLS
    MEDORBITS_SHELL_CLEANUP_ALLOWED
    MEDORBITS_SHELL_CLEANUP_REQUIRE_CONFIRMATION
    MEDORBITS_SHELL_SHOW_BANNER
    MEDORBITS_SHELL_SHOW_VERSION
    MEDORBITS_SHELL_SHOW_TIMING
  )

  local positive_integer_variables=(
    MEDORBITS_SHELL_COMMAND_TIMEOUT
    MEDORBITS_SHELL_NETWORK_TIMEOUT
    MEDORBITS_SHELL_CONNECT_TIMEOUT
  )

  local nonnegative_integer_variables=(
    MEDORBITS_SHELL_MAX_RETRIES
    MEDORBITS_SHELL_RETRY_DELAY
  )

  for config_item in "${boolean_variables[@]}"; do
    config_value="${!config_item}"

    if ! medorbits_shell_config_is_boolean "$config_item" "$config_value"; then
      config_errors=$((config_errors + 1))
    fi
  done

  for config_item in "${positive_integer_variables[@]}"; do
    config_value="${!config_item}"

    if ! medorbits_shell_config_is_positive_integer "$config_item" "$config_value"; then
      config_errors=$((config_errors + 1))
    fi
  done

  for config_item in "${nonnegative_integer_variables[@]}"; do
    config_value="${!config_item}"

    if ! medorbits_shell_config_is_nonnegative_integer "$config_item" "$config_value"; then
      config_errors=$((config_errors + 1))
    fi
  done

  case "$MEDORBITS_SHELL_LOG_LEVEL" in
    DEBUG|INFO|WARN|ERROR)
      ;;
    *)
      printf '[ERROR] Invalid log level. Allowed: DEBUG, INFO, WARN, ERROR.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_LOG_FORMAT" in
    text|json)
      ;;
    *)
      printf '[ERROR] Invalid logging format. Allowed: text, json.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_OUTPUT_FORMAT" in
    text|json)
      ;;
    *)
      printf '[ERROR] Invalid output format. Allowed: text, json.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_COLOR" in
    auto|always|never)
      ;;
    *)
      printf '[ERROR] Invalid color mode. Allowed: auto, always, never.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_ENVIRONMENT" in
    development|test|production)
      ;;
    *)
      printf '[ERROR] Invalid environment. Allowed: development, test, production.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_MODE" in
    standard|strict|diagnostic)
      ;;
    *)
      printf '[ERROR] Invalid shell mode. Allowed: standard, strict, diagnostic.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_DATABASE_ENGINE" in
    postgresql)
      ;;
    *)
      printf '[ERROR] Unsupported database engine.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_DATABASE_CLIENT" in
    postgres)
      ;;
    *)
      printf '[ERROR] Unsupported database client.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_DATABASE_DRIVER" in
    pg)
      ;;
    *)
      printf '[ERROR] Unsupported database driver.\n' >&2
      config_errors=$((config_errors + 1))
      ;;
  esac

  if [[ "$MEDORBITS_SHELL_PRINT_SECRETS" == "true" ||
        "$MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT" == "true" ]]; then
    printf '[ERROR] Secret output is prohibited by shell policy.\n' >&2
    config_errors=$((config_errors + 1))
  fi

  if [[ "$MEDORBITS_SHELL_ALLOW_INSECURE_TLS" == "true" ]]; then
    printf '[ERROR] Insecure TLS is prohibited by shell policy.\n' >&2
    config_errors=$((config_errors + 1))
  fi

  if [[ "$MEDORBITS_SHELL_DATABASE_ALLOW_RESET" == "true" &&
        "$MEDORBITS_SHELL_ALLOW_DATABASE_RESET" != "true" ]]; then
    printf '[ERROR] Database reset policy settings conflict.\n' >&2
    config_errors=$((config_errors + 1))
  fi

  if [[ "$MEDORBITS_SHELL_DATABASE_ALLOW_ROLLBACK" == "true" &&
        "$MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK" != "true" ]]; then
    printf '[ERROR] Database rollback policy settings conflict.\n' >&2
    config_errors=$((config_errors + 1))
  fi

  if [[ "$MEDORBITS_SHELL_ENVIRONMENT" == "production" &&
        "$MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS" != "true" &&
        "$MEDORBITS_SHELL_ALLOW_DEPLOYMENT" == "true" ]]; then
    printf '[ERROR] Production deployment is disabled by policy.\n' >&2
    config_errors=$((config_errors + 1))
  fi

  if (( config_errors > 0 )); then
    printf '[ERROR] Shell configuration validation failed: %d error(s).\n' \
      "$config_errors" >&2
    return 1
  fi

  printf '[OK] Shell configuration validation passed.\n'
  return 0
}

# -----------------------------------------------------------------------------
# 21. Configuration summary
# -----------------------------------------------------------------------------

medorbits_shell_config_summary() {
  printf '%s\n' "============================================================"
  printf '%s\n' "MEDORBITS SHELL CONFIGURATION"
  printf '%s\n' "============================================================"

  printf 'Shell name: %s\n' "$MEDORBITS_SHELL_NAME"
  printf 'Shell version: %s\n' "$MEDORBITS_SHELL_VERSION"
  printf 'Configuration version: %s\n' "$MEDORBITS_SHELL_CONFIG_VERSION"
  printf 'Project version: %s\n' "$MEDORBITS_SHELL_PROJECT_VERSION"
  printf 'Project root: %s\n' "$MEDORBITS_ROOT"
  printf 'Environment: %s\n' "$MEDORBITS_SHELL_ENVIRONMENT"
  printf 'Runtime: %s\n' "$MEDORBITS_SHELL_RUNTIME"
  printf 'Required Bash: >=%s\n' "$MEDORBITS_SHELL_MIN_BASH_MAJOR"
  printf 'Required Node.js: %s\n' "$MEDORBITS_SHELL_REQUIRED_NODE_RANGE"
  printf 'Required npm: %s\n' "$MEDORBITS_SHELL_REQUIRED_NPM_RANGE"
  printf 'Required Python: >=%s\n' "$MEDORBITS_SHELL_REQUIRED_PYTHON"
  printf 'Log level: %s\n' "$MEDORBITS_SHELL_LOG_LEVEL"
  printf 'Output format: %s\n' "$MEDORBITS_SHELL_OUTPUT_FORMAT"
  printf 'Production operations: %s\n' "$MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS"
  printf 'Database reset: %s\n' "$MEDORBITS_SHELL_ALLOW_DATABASE_RESET"
  printf 'Database rollback: %s\n' "$MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK"
  printf 'Deployment: %s\n' "$MEDORBITS_SHELL_ALLOW_DEPLOYMENT"
  printf 'Destructive cleanup: %s\n' "$MEDORBITS_SHELL_CLEANUP_ALLOWED"

  printf '%s\n' "============================================================"
}

# -----------------------------------------------------------------------------
# 22. Export public configuration
# -----------------------------------------------------------------------------

export MEDORBITS_PROJECT_ROOT
export MEDORBITS_ROOT
export MEDORBITS_SHELL_ROOT

export MEDORBITS_SHELL_NAME
export MEDORBITS_SHELL_PACKAGE_NAME
export MEDORBITS_SHELL_VERSION
export MEDORBITS_SHELL_PROJECT_VERSION
export MEDORBITS_SHELL_VENDOR
export MEDORBITS_SHELL_LICENSE

export MEDORBITS_SHELL_CONFIG_VERSION
export MEDORBITS_SHELL_CONFIG_POLICY
export MEDORBITS_SHELL_CONFIG_FILE

export MEDORBITS_SHELL_RUNTIME
export MEDORBITS_SHELL_MIN_BASH_MAJOR
export MEDORBITS_SHELL_REQUIRED_NODE_MIN
export MEDORBITS_SHELL_REQUIRED_NODE_RANGE
export MEDORBITS_SHELL_REQUIRED_NPM
export MEDORBITS_SHELL_REQUIRED_NPM_RANGE
export MEDORBITS_SHELL_PACKAGE_MANAGER
export MEDORBITS_SHELL_REQUIRED_PYTHON
export MEDORBITS_SHELL_PYTHON_REQUIRED

export MEDORBITS_SHELL_ENVIRONMENT
export MEDORBITS_SHELL_MODE
export MEDORBITS_SHELL_VERBOSE
export MEDORBITS_SHELL_DEBUG
export MEDORBITS_SHELL_TRACE
export MEDORBITS_SHELL_QUIET
export MEDORBITS_SHELL_COLOR

export MEDORBITS_SHELL_ALLOW_INTERACTIVE
export MEDORBITS_SHELL_ALLOW_NETWORK
export MEDORBITS_SHELL_ALLOW_SUDO
export MEDORBITS_SHELL_ALLOW_ROOT
export MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS
export MEDORBITS_SHELL_ALLOW_DATABASE_RESET
export MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK
export MEDORBITS_SHELL_ALLOW_DEPLOYMENT
export MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP

export MEDORBITS_SHELL_REQUIRE_CONFIRMATION
export MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL
export MEDORBITS_SHELL_REQUIRE_DATABASE_APPROVAL
export MEDORBITS_SHELL_REQUIRE_CLEANUP_APPROVAL
export MEDORBITS_SHELL_CONFIRMATION_FLAG
export MEDORBITS_SHELL_PRODUCTION_APPROVAL_ENV

export MEDORBITS_SHELL_LOG_LEVEL
export MEDORBITS_SHELL_LOG_FORMAT
export MEDORBITS_SHELL_LOG_TIMESTAMP
export MEDORBITS_SHELL_LOG_TO_FILE
export MEDORBITS_SHELL_LOG_TO_STDERR
export MEDORBITS_SHELL_LOG_DIR
export MEDORBITS_SHELL_LOG_FILE

export MEDORBITS_SHELL_TEMP_ROOT
export MEDORBITS_SHELL_TEMP_PREFIX
export MEDORBITS_SHELL_TEMP_PRIVATE
export MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT

export MEDORBITS_SHELL_COMMAND_TIMEOUT
export MEDORBITS_SHELL_NETWORK_TIMEOUT
export MEDORBITS_SHELL_CONNECT_TIMEOUT
export MEDORBITS_SHELL_MAX_RETRIES
export MEDORBITS_SHELL_RETRY_DELAY

export MEDORBITS_SHELL_DATABASE_ENGINE
export MEDORBITS_SHELL_DATABASE_CLIENT
export MEDORBITS_SHELL_DATABASE_DRIVER
export MEDORBITS_SHELL_DATABASE_URL_ENV
export MEDORBITS_SHELL_DATABASE_REQUIRE_URL
export MEDORBITS_SHELL_DATABASE_REQUIRE_CONFIRMATION
export MEDORBITS_SHELL_DATABASE_ALLOW_RESET
export MEDORBITS_SHELL_DATABASE_ALLOW_ROLLBACK

export MEDORBITS_SHELL_VALIDATE_PROJECT
export MEDORBITS_SHELL_VALIDATE_JSON
export MEDORBITS_SHELL_VALIDATE_SHELL
export MEDORBITS_SHELL_VALIDATE_ENVIRONMENT
export MEDORBITS_SHELL_VALIDATE_DEPENDENCIES
export MEDORBITS_SHELL_STRICT_MODE
export MEDORBITS_SHELL_FAIL_ON_WARNING

export MEDORBITS_SHELL_SECURITY_SCAN
export MEDORBITS_SHELL_SECRET_SCAN
export MEDORBITS_SHELL_PERMISSION_SCAN
export MEDORBITS_SHELL_GIT_EXPOSURE_SCAN
export MEDORBITS_SHELL_PRINT_SECRETS
export MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT
export MEDORBITS_SHELL_ALLOW_INSECURE_TLS

export MEDORBITS_SHELL_CLEANUP_ALLOWED
export MEDORBITS_SHELL_CLEANUP_REQUIRE_CONFIRMATION
export MEDORBITS_SHELL_CLEANUP_CACHE_DIRS
export MEDORBITS_SHELL_CLEANUP_PROTECTED_DIRS

export MEDORBITS_SHELL_OUTPUT_FORMAT
export MEDORBITS_SHELL_JSON_INDENT
export MEDORBITS_SHELL_SHOW_BANNER
export MEDORBITS_SHELL_SHOW_VERSION
export MEDORBITS_SHELL_SHOW_TIMING

export MEDORBITS_SHELL_EXIT_SUCCESS
export MEDORBITS_SHELL_EXIT_GENERAL
export MEDORBITS_SHELL_EXIT_USAGE
export MEDORBITS_SHELL_EXIT_MISSING_DEPENDENCY
export MEDORBITS_SHELL_EXIT_VALIDATION
export MEDORBITS_SHELL_EXIT_SECURITY
export MEDORBITS_SHELL_EXIT_PERMISSION
export MEDORBITS_SHELL_EXIT_CONFIGURATION
export MEDORBITS_SHELL_EXIT_DATABASE

# -----------------------------------------------------------------------------
# 23. Initialization complete
# -----------------------------------------------------------------------------

unset _medorbits_shell_config_source
unset _medorbits_shell_config_dir
unset _medorbits_shell_config_shell_root
unset _medorbits_shell_config_detected_root
unset _medorbits_shell_config_requested_root

MEDORBITS_SHELL_CONFIG_LOADED="true"
export MEDORBITS_SHELL_CONFIG_LOADED

# =============================================================================
# END OF MEDORBITS SHELL RUNTIME CONFIGURATION
# =============================================================================
