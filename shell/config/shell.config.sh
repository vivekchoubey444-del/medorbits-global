#!/usr/bin/env sh
# =============================================================================
# MEDORBITS SHELL RUNTIME CONFIGURATION
# File: shell/config/shell.config.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
# =============================================================================

# Prevent duplicate initialization.
if [ "${MEDORBITS_SHELL_CONFIG_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi

# =============================================================================
# PROJECT ROOT
# =============================================================================

if [ -z "${MEDORBITS_PROJECT_ROOT:-}" ] ||
  [ ! -d "$MEDORBITS_PROJECT_ROOT" ]; then
  printf '[ERROR] MEDORBITS_PROJECT_ROOT must be initialized before shell.config.sh.\n' >&2
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_PROJECT_ROOT="$(
  CDPATH= cd -- "$MEDORBITS_PROJECT_ROOT" && pwd -P
)"
MEDORBITS_ROOT="$MEDORBITS_PROJECT_ROOT"

# =============================================================================
# RUNTIME REQUIREMENTS
# =============================================================================

MEDORBITS_SHELL_RUNTIME="posix"
MEDORBITS_SHELL_MIN_NODE_MAJOR=22
MEDORBITS_SHELL_MIN_NODE_MINOR=13
MEDORBITS_SHELL_MIN_NPM_MAJOR=10
MEDORBITS_SHELL_MIN_NPM_MINOR=8
MEDORBITS_SHELL_MIN_PYTHON_MAJOR=3
MEDORBITS_SHELL_MIN_PYTHON_MINOR=12

MEDORBITS_SHELL_REQUIRED_NODE="22.13.0"
MEDORBITS_SHELL_REQUIRED_NPM="10.8.0"
MEDORBITS_SHELL_REQUIRED_PYTHON="3.12"

# =============================================================================
# APPLICATION IDENTITY
# =============================================================================

MEDORBITS_SHELL_NAME="MedOrbits Shell"
MEDORBITS_SHELL_VERSION="1.0.0"
MEDORBITS_SHELL_PROJECT_VERSION="3.0.8"
MEDORBITS_SHELL_VENDOR="MedOrbits"
MEDORBITS_SHELL_LICENSE="UNLICENSED"

# =============================================================================
# EXECUTION ENVIRONMENT
# =============================================================================

MEDORBITS_SHELL_ENVIRONMENT="${NODE_ENV:-development}"
MEDORBITS_SHELL_MODE="${MEDORBITS_SHELL_MODE:-standard}"
MEDORBITS_SHELL_VERBOSE="${MEDORBITS_SHELL_VERBOSE:-false}"
MEDORBITS_SHELL_DEBUG="${MEDORBITS_SHELL_DEBUG:-false}"
MEDORBITS_SHELL_TRACE="${MEDORBITS_SHELL_TRACE:-false}"
MEDORBITS_SHELL_QUIET="${MEDORBITS_SHELL_QUIET:-false}"
MEDORBITS_SHELL_COLOR="${MEDORBITS_SHELL_COLOR:-auto}"

# =============================================================================
# EXECUTION POLICIES
# =============================================================================

MEDORBITS_SHELL_ALLOW_INTERACTIVE="${MEDORBITS_SHELL_ALLOW_INTERACTIVE:-true}"
MEDORBITS_SHELL_ALLOW_NETWORK="${MEDORBITS_SHELL_ALLOW_NETWORK:-true}"
MEDORBITS_SHELL_ALLOW_SUDO="${MEDORBITS_SHELL_ALLOW_SUDO:-false}"
MEDORBITS_SHELL_ALLOW_ROOT="${MEDORBITS_SHELL_ALLOW_ROOT:-true}"

MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS="${MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS:-false}"
MEDORBITS_SHELL_ALLOW_DATABASE_RESET="${MEDORBITS_SHELL_ALLOW_DATABASE_RESET:-false}"
MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK="${MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK:-false}"
MEDORBITS_SHELL_ALLOW_DEPLOYMENT="${MEDORBITS_SHELL_ALLOW_DEPLOYMENT:-false}"
MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP="${MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP:-false}"

# =============================================================================
# OPERATION CONFIRMATION
# =============================================================================

MEDORBITS_SHELL_REQUIRE_CONFIRMATION="${MEDORBITS_SHELL_REQUIRE_CONFIRMATION:-true}"
MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL="${MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL:-true}"
MEDORBITS_SHELL_REQUIRE_DATABASE_APPROVAL="${MEDORBITS_SHELL_REQUIRE_DATABASE_APPROVAL:-true}"
MEDORBITS_SHELL_REQUIRE_CLEANUP_APPROVAL="${MEDORBITS_SHELL_REQUIRE_CLEANUP_APPROVAL:-true}"

MEDORBITS_SHELL_CONFIRMATION_FLAG="--yes"
MEDORBITS_SHELL_PRODUCTION_APPROVAL_ENV="MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS"

# =============================================================================
# LOGGING CONFIGURATION
# =============================================================================

MEDORBITS_SHELL_LOG_LEVEL="${MEDORBITS_SHELL_LOG_LEVEL:-INFO}"
MEDORBITS_SHELL_LOG_FORMAT="${MEDORBITS_SHELL_LOG_FORMAT:-text}"
MEDORBITS_SHELL_LOG_TIMESTAMP="${MEDORBITS_SHELL_LOG_TIMESTAMP:-true}"
MEDORBITS_SHELL_LOG_TO_FILE="${MEDORBITS_SHELL_LOG_TO_FILE:-false}"
MEDORBITS_SHELL_LOG_TO_STDERR="${MEDORBITS_SHELL_LOG_TO_STDERR:-false}"

MEDORBITS_SHELL_LOG_DIR="${MEDORBITS_SHELL_LOG_DIR:-$MEDORBITS_ROOT/logs}"
MEDORBITS_SHELL_LOG_FILE="${MEDORBITS_SHELL_LOG_FILE:-$MEDORBITS_SHELL_LOG_DIR/shell.log}"

# =============================================================================
# TEMPORARY FILE POLICY
# =============================================================================

MEDORBITS_SHELL_TEMP_ROOT="${TMPDIR:-/tmp}"
MEDORBITS_SHELL_TEMP_PREFIX="medorbits-shell"
MEDORBITS_SHELL_TEMP_PRIVATE="true"
MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT="true"

# =============================================================================
# COMMAND EXECUTION LIMITS
# =============================================================================

MEDORBITS_SHELL_COMMAND_TIMEOUT="${MEDORBITS_SHELL_COMMAND_TIMEOUT:-300}"
MEDORBITS_SHELL_NETWORK_TIMEOUT="${MEDORBITS_SHELL_NETWORK_TIMEOUT:-15}"
MEDORBITS_SHELL_CONNECT_TIMEOUT="${MEDORBITS_SHELL_CONNECT_TIMEOUT:-5}"

MEDORBITS_SHELL_MAX_RETRIES="${MEDORBITS_SHELL_MAX_RETRIES:-2}"
MEDORBITS_SHELL_RETRY_DELAY="${MEDORBITS_SHELL_RETRY_DELAY:-2}"

# =============================================================================
# DATABASE POLICY
# =============================================================================

MEDORBITS_SHELL_DATABASE_ENGINE="postgresql"
MEDORBITS_SHELL_DATABASE_DRIVER="pg"
MEDORBITS_SHELL_DATABASE_URL_ENV="DATABASE_URL"

MEDORBITS_SHELL_DATABASE_REQUIRE_URL="true"
MEDORBITS_SHELL_DATABASE_REQUIRE_CONFIRMATION="true"
MEDORBITS_SHELL_DATABASE_ALLOW_RESET="false"
MEDORBITS_SHELL_DATABASE_ALLOW_ROLLBACK="false"

# =============================================================================
# VALIDATION POLICY
# =============================================================================

MEDORBITS_SHELL_VALIDATE_PROJECT="${MEDORBITS_SHELL_VALIDATE_PROJECT:-true}"
MEDORBITS_SHELL_VALIDATE_JSON="${MEDORBITS_SHELL_VALIDATE_JSON:-true}"
MEDORBITS_SHELL_VALIDATE_SHELL="${MEDORBITS_SHELL_VALIDATE_SHELL:-true}"
MEDORBITS_SHELL_VALIDATE_ENVIRONMENT="${MEDORBITS_SHELL_VALIDATE_ENVIRONMENT:-true}"
MEDORBITS_SHELL_VALIDATE_DEPENDENCIES="${MEDORBITS_SHELL_VALIDATE_DEPENDENCIES:-true}"

MEDORBITS_SHELL_STRICT_MODE="${MEDORBITS_SHELL_STRICT_MODE:-false}"
MEDORBITS_SHELL_FAIL_ON_WARNING="${MEDORBITS_SHELL_FAIL_ON_WARNING:-false}"

# =============================================================================
# SECURITY POLICY
# =============================================================================

MEDORBITS_SHELL_SECURITY_SCAN="${MEDORBITS_SHELL_SECURITY_SCAN:-true}"
MEDORBITS_SHELL_SECRET_SCAN="${MEDORBITS_SHELL_SECRET_SCAN:-true}"
MEDORBITS_SHELL_PERMISSION_SCAN="${MEDORBITS_SHELL_PERMISSION_SCAN:-true}"
MEDORBITS_SHELL_GIT_EXPOSURE_SCAN="${MEDORBITS_SHELL_GIT_EXPOSURE_SCAN:-true}"

MEDORBITS_SHELL_PRINT_SECRETS="false"
MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT="false"
MEDORBITS_SHELL_ALLOW_INSECURE_TLS="false"

# =============================================================================
# CLEANUP POLICY
# =============================================================================

MEDORBITS_SHELL_CLEANUP_ALLOWED="false"
MEDORBITS_SHELL_CLEANUP_REQUIRE_CONFIRMATION="true"

MEDORBITS_SHELL_CLEANUP_CACHE_DIRS=".cache .pytest_cache .ruff_cache .mypy_cache"
MEDORBITS_SHELL_CLEANUP_PROTECTED_DIRS="storage uploads database .git node_modules"

# =============================================================================
# OUTPUT CONFIGURATION
# =============================================================================

MEDORBITS_SHELL_OUTPUT_FORMAT="${MEDORBITS_SHELL_OUTPUT_FORMAT:-text}"
MEDORBITS_SHELL_JSON_INDENT=2
MEDORBITS_SHELL_SHOW_BANNER="${MEDORBITS_SHELL_SHOW_BANNER:-true}"
MEDORBITS_SHELL_SHOW_VERSION="${MEDORBITS_SHELL_SHOW_VERSION:-true}"
MEDORBITS_SHELL_SHOW_TIMING="${MEDORBITS_SHELL_SHOW_TIMING:-false}"

# =============================================================================
# EXIT CODES
# =============================================================================

MEDORBITS_SHELL_EXIT_SUCCESS=0
MEDORBITS_SHELL_EXIT_GENERAL=1
MEDORBITS_SHELL_EXIT_USAGE=2
MEDORBITS_SHELL_EXIT_MISSING_DEPENDENCY=3
MEDORBITS_SHELL_EXIT_VALIDATION=4
MEDORBITS_SHELL_EXIT_SECURITY=5
MEDORBITS_SHELL_EXIT_PERMISSION=6
MEDORBITS_SHELL_EXIT_CONFIGURATION=7
MEDORBITS_SHELL_EXIT_DATABASE=8

# =============================================================================
# CONFIGURATION VALIDATION
# =============================================================================

medorbits_shell_config_is_boolean() {
  case "$2" in
    true|false) return 0 ;;
    *)
      printf '[ERROR] Invalid boolean value for %s: %s\n' "$1" "$2" >&2
      return 1
      ;;
  esac
}

medorbits_shell_config_is_positive_integer() {
  case "$2" in
    ''|*[!0-9]*|0)
      printf '[ERROR] Invalid positive integer for %s: %s\n' "$1" "$2" >&2
      return 1
      ;;
    *) return 0 ;;
  esac
}

medorbits_shell_config_validate() {
  CONFIG_ERRORS=0

  for CONFIG_ITEM in \
    MEDORBITS_SHELL_VERBOSE \
    MEDORBITS_SHELL_DEBUG \
    MEDORBITS_SHELL_TRACE \
    MEDORBITS_SHELL_QUIET \
    MEDORBITS_SHELL_ALLOW_INTERACTIVE \
    MEDORBITS_SHELL_ALLOW_NETWORK \
    MEDORBITS_SHELL_ALLOW_SUDO \
    MEDORBITS_SHELL_ALLOW_ROOT \
    MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS \
    MEDORBITS_SHELL_ALLOW_DATABASE_RESET \
    MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK \
    MEDORBITS_SHELL_ALLOW_DEPLOYMENT \
    MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP \
    MEDORBITS_SHELL_REQUIRE_CONFIRMATION \
    MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL \
    MEDORBITS_SHELL_REQUIRE_DATABASE_APPROVAL \
    MEDORBITS_SHELL_REQUIRE_CLEANUP_APPROVAL \
    MEDORBITS_SHELL_LOG_TIMESTAMP \
    MEDORBITS_SHELL_LOG_TO_FILE \
    MEDORBITS_SHELL_LOG_TO_STDERR \
    MEDORBITS_SHELL_TEMP_PRIVATE \
    MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT \
    MEDORBITS_SHELL_DATABASE_REQUIRE_URL \
    MEDORBITS_SHELL_DATABASE_REQUIRE_CONFIRMATION \
    MEDORBITS_SHELL_VALIDATE_PROJECT \
    MEDORBITS_SHELL_VALIDATE_JSON \
    MEDORBITS_SHELL_VALIDATE_SHELL \
    MEDORBITS_SHELL_VALIDATE_ENVIRONMENT \
    MEDORBITS_SHELL_VALIDATE_DEPENDENCIES \
    MEDORBITS_SHELL_STRICT_MODE \
    MEDORBITS_SHELL_FAIL_ON_WARNING \
    MEDORBITS_SHELL_SECURITY_SCAN \
    MEDORBITS_SHELL_SECRET_SCAN \
    MEDORBITS_SHELL_PERMISSION_SCAN \
    MEDORBITS_SHELL_GIT_EXPOSURE_SCAN \
    MEDORBITS_SHELL_PRINT_SECRETS \
    MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT \
    MEDORBITS_SHELL_ALLOW_INSECURE_TLS \
    MEDORBITS_SHELL_CLEANUP_ALLOWED \
    MEDORBITS_SHELL_CLEANUP_REQUIRE_CONFIRMATION \
    MEDORBITS_SHELL_SHOW_BANNER \
    MEDORBITS_SHELL_SHOW_VERSION \
    MEDORBITS_SHELL_SHOW_TIMING
  do
    eval "CONFIG_VALUE=\${$CONFIG_ITEM-}"
    if ! medorbits_shell_config_is_boolean "$CONFIG_ITEM" "$CONFIG_VALUE"; then
      CONFIG_ERRORS=$((CONFIG_ERRORS + 1))
    fi
  done

  for CONFIG_ITEM in \
    MEDORBITS_SHELL_COMMAND_TIMEOUT \
    MEDORBITS_SHELL_NETWORK_TIMEOUT \
    MEDORBITS_SHELL_CONNECT_TIMEOUT \
    MEDORBITS_SHELL_MAX_RETRIES \
    MEDORBITS_SHELL_RETRY_DELAY
  do
    eval "CONFIG_VALUE=\${$CONFIG_ITEM-}"
    if ! medorbits_shell_config_is_positive_integer "$CONFIG_ITEM" "$CONFIG_VALUE"; then
      CONFIG_ERRORS=$((CONFIG_ERRORS + 1))
    fi
  done

  case "$MEDORBITS_SHELL_LOG_LEVEL" in
    DEBUG|INFO|WARN|ERROR) ;;
    *)
      printf '[ERROR] Invalid log level: %s\n' "$MEDORBITS_SHELL_LOG_LEVEL" >&2
      CONFIG_ERRORS=$((CONFIG_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_OUTPUT_FORMAT" in
    text|json) ;;
    *)
      printf '[ERROR] Invalid output format: %s\n' "$MEDORBITS_SHELL_OUTPUT_FORMAT" >&2
      CONFIG_ERRORS=$((CONFIG_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_COLOR" in
    auto|always|never) ;;
    *)
      printf '[ERROR] Invalid color mode: %s\n' "$MEDORBITS_SHELL_COLOR" >&2
      CONFIG_ERRORS=$((CONFIG_ERRORS + 1))
      ;;
  esac

  [ "$CONFIG_ERRORS" -eq 0 ]
}

# =============================================================================
# CONFIGURATION SUMMARY
# =============================================================================

medorbits_shell_config_summary() {
  printf 'Shell configuration: %s\n' "$MEDORBITS_SHELL_NAME"
  printf 'Shell version: %s\n' "$MEDORBITS_SHELL_VERSION"
  printf 'Project version: %s\n' "$MEDORBITS_SHELL_PROJECT_VERSION"
  printf 'Project root: %s\n' "$MEDORBITS_ROOT"
  printf 'Environment: %s\n' "$MEDORBITS_SHELL_ENVIRONMENT"
  printf 'Runtime: %s\n' "$MEDORBITS_SHELL_RUNTIME"
  printf 'Required Node.js: >=%s\n' "$MEDORBITS_SHELL_REQUIRED_NODE"
  printf 'Required npm: >=%s\n' "$MEDORBITS_SHELL_REQUIRED_NPM"
  printf 'Required Python: >=%s\n' "$MEDORBITS_SHELL_REQUIRED_PYTHON"
  printf 'Log level: %s\n' "$MEDORBITS_SHELL_LOG_LEVEL"
  printf 'Output format: %s\n' "$MEDORBITS_SHELL_OUTPUT_FORMAT"
  printf 'Production operations: %s\n' "$MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS"
  printf 'Database reset: %s\n' "$MEDORBITS_SHELL_ALLOW_DATABASE_RESET"
  printf 'Destructive cleanup: %s\n' "$MEDORBITS_SHELL_CLEANUP_ALLOWED"
}

# =============================================================================
# INITIALIZATION
# =============================================================================

MEDORBITS_SHELL_CONFIG_LOADED="true"
export MEDORBITS_SHELL_CONFIG_LOADED

# =============================================================================
# END
# =============================================================================
