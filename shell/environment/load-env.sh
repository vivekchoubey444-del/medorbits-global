#!/usr/bin/env sh
# =============================================================================
# MEDORBITS ENVIRONMENT LOADER
# File: shell/environment/load-env.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
#
# Usage:
#   . "$MEDORBITS_PROJECT_ROOT/shell/environment/load-env.sh"
#
# Optional:
#   MEDORBITS_ENV_FILE=/path/to/.env
#   MEDORBITS_ENV_OPTIONAL=true
# =============================================================================

# =============================================================================
# INITIALIZATION GUARD
# =============================================================================

if [ "${MEDORBITS_ENV_LOADER_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi

# =============================================================================
# PROJECT ROOT
# =============================================================================

if [ -z "${MEDORBITS_PROJECT_ROOT:-}" ] ||
  [ ! -d "$MEDORBITS_PROJECT_ROOT" ]; then
  printf '[ERROR] MEDORBITS_PROJECT_ROOT must be set before loading the environment.\n' >&2
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_PROJECT_ROOT="$(
  CDPATH= cd -- "$MEDORBITS_PROJECT_ROOT" && pwd -P
)"
MEDORBITS_ROOT="$MEDORBITS_PROJECT_ROOT"

# =============================================================================
# ENVIRONMENT FILE RESOLUTION
# =============================================================================

MEDORBITS_ENV_OPTIONAL="${MEDORBITS_ENV_OPTIONAL:-false}"

if [ -n "${MEDORBITS_ENV_FILE:-}" ]; then
  MEDORBITS_ENV_SOURCE="$MEDORBITS_ENV_FILE"
else
  MEDORBITS_ENV_SOURCE="$MEDORBITS_ROOT/shell/environment/.env"
fi

case "$MEDORBITS_ENV_SOURCE" in
  /*) ;;
  *)
    MEDORBITS_ENV_SOURCE="$MEDORBITS_ROOT/$MEDORBITS_ENV_SOURCE"
    ;;
esac

# =============================================================================
# ENVIRONMENT FILE VALIDATION
# =============================================================================

if [ ! -f "$MEDORBITS_ENV_SOURCE" ] || [ ! -r "$MEDORBITS_ENV_SOURCE" ]; then
  if [ "$MEDORBITS_ENV_OPTIONAL" = "true" ]; then
    printf '[INFO] Optional environment file not found or unreadable: %s\n' \
      "$MEDORBITS_ENV_SOURCE" >&2
  else
    printf '[ERROR] Environment file missing or unreadable: %s\n' \
      "$MEDORBITS_ENV_SOURCE" >&2
    return 1 2>/dev/null || exit 1
  fi
else
  # Environment files are trusted shell input, not inert data files.
  # Only load files controlled by the application owner.
  if [ -L "$MEDORBITS_ENV_SOURCE" ]; then
    printf '[ERROR] Symbolic-link environment files are not permitted: %s\n' \
      "$MEDORBITS_ENV_SOURCE" >&2
    return 1 2>/dev/null || exit 1
  fi

  # =============================================================================
  # LOAD ENVIRONMENT VARIABLES
  # =============================================================================

  # Save and temporarily enable automatic export.
  MEDORBITS_ENV_PREVIOUS_ALLEXPORT=false

  case "$-" in
    *a*) MEDORBITS_ENV_PREVIOUS_ALLEXPORT=true ;;
  esac

  set -a

  if . "$MEDORBITS_ENV_SOURCE"; then
    MEDORBITS_ENV_LOAD_STATUS=0
  else
    MEDORBITS_ENV_LOAD_STATUS=$?
  fi

  # Restore the caller's original allexport state.
  if [ "$MEDORBITS_ENV_PREVIOUS_ALLEXPORT" = "true" ]; then
    set -a
  else
    set +a
  fi

  if [ "$MEDORBITS_ENV_LOAD_STATUS" -ne 0 ]; then
    printf '[ERROR] Failed to load environment file: %s\n' \
      "$MEDORBITS_ENV_SOURCE" >&2
    return "$MEDORBITS_ENV_LOAD_STATUS" 2>/dev/null ||
      exit "$MEDORBITS_ENV_LOAD_STATUS"
  fi
fi

# =============================================================================
# DEFAULT VALUES
# =============================================================================

: "${MEDORBITS_ENVIRONMENT:=development}"
: "${MEDORBITS_PROJECT_VERSION:=3.0.8}"
: "${MEDORBITS_SHELL_VERSION:=1.0.0}"
: "${MEDORBITS_SHELL_MODE:=standard}"

: "${MEDORBITS_SHELL_VERBOSE:=false}"
: "${MEDORBITS_SHELL_DEBUG:=false}"
: "${MEDORBITS_SHELL_TRACE:=false}"
: "${MEDORBITS_SHELL_QUIET:=false}"
: "${MEDORBITS_SHELL_COLOR:=auto}"

: "${MEDORBITS_SHELL_OUTPUT_FORMAT:=text}"
: "${MEDORBITS_SHELL_SHOW_BANNER:=true}"
: "${MEDORBITS_SHELL_SHOW_VERSION:=true}"
: "${MEDORBITS_SHELL_SHOW_TIMING:=false}"

: "${MEDORBITS_SHELL_ALLOW_INTERACTIVE:=true}"
: "${MEDORBITS_SHELL_ALLOW_NETWORK:=true}"
: "${MEDORBITS_SHELL_ALLOW_SUDO:=false}"
: "${MEDORBITS_SHELL_ALLOW_ROOT:=true}"

: "${MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS:=false}"
: "${MEDORBITS_SHELL_ALLOW_DATABASE_RESET:=false}"
: "${MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK:=false}"
: "${MEDORBITS_SHELL_ALLOW_DEPLOYMENT:=false}"
: "${MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP:=false}"

: "${MEDORBITS_SHELL_REQUIRE_CONFIRMATION:=true}"
: "${MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL:=true}"
: "${MEDORBITS_SHELL_REQUIRE_DATABASE_APPROVAL:=true}"
: "${MEDORBITS_SHELL_REQUIRE_CLEANUP_APPROVAL:=true}"

: "${MEDORBITS_SHELL_CONFIRMATION_FLAG:=--yes}"

: "${MEDORBITS_SHELL_LOG_LEVEL:=INFO}"
: "${MEDORBITS_SHELL_LOG_FORMAT:=text}"
: "${MEDORBITS_SHELL_LOG_TIMESTAMP:=true}"
: "${MEDORBITS_SHELL_LOG_TO_FILE:=false}"
: "${MEDORBITS_SHELL_LOG_TO_STDERR:=false}"
: "${MEDORBITS_SHELL_LOG_DIRECTORY:=logs}"
: "${MEDORBITS_SHELL_LOG_FILENAME:=shell.log}"

: "${MEDORBITS_SHELL_TEMP_PREFIX:=medorbits-shell}"
: "${MEDORBITS_SHELL_TEMP_PRIVATE:=true}"
: "${MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT:=true}"

: "${MEDORBITS_SHELL_COMMAND_TIMEOUT:=300}"
: "${MEDORBITS_SHELL_NETWORK_TIMEOUT:=15}"
: "${MEDORBITS_SHELL_CONNECT_TIMEOUT:=5}"
: "${MEDORBITS_SHELL_MAX_RETRIES:=2}"
: "${MEDORBITS_SHELL_RETRY_DELAY:=2}"

: "${MEDORBITS_DATABASE_ENGINE:=postgresql}"
: "${MEDORBITS_DATABASE_DRIVER:=pg}"
: "${MEDORBITS_DATABASE_REQUIRE_URL:=true}"
: "${MEDORBITS_DATABASE_SSL_MODE:=verify-full}"
: "${MEDORBITS_DATABASE_CONNECTION_TIMEOUT:=10000}"
: "${MEDORBITS_DATABASE_ALLOW_RESET:=false}"
: "${MEDORBITS_DATABASE_ALLOW_ROLLBACK:=false}"

: "${MEDORBITS_SHELL_VALIDATE_PROJECT:=true}"
: "${MEDORBITS_SHELL_VALIDATE_JSON:=true}"
: "${MEDORBITS_SHELL_VALIDATE_SHELL:=true}"
: "${MEDORBITS_SHELL_VALIDATE_ENVIRONMENT:=true}"
: "${MEDORBITS_SHELL_VALIDATE_DEPENDENCIES:=true}"
: "${MEDORBITS_SHELL_STRICT_MODE:=false}"
: "${MEDORBITS_SHELL_FAIL_ON_WARNING:=false}"

: "${MEDORBITS_SHELL_SECURITY_SCAN:=true}"
: "${MEDORBITS_SHELL_SECRET_SCAN:=true}"
: "${MEDORBITS_SHELL_PERMISSION_SCAN:=true}"
: "${MEDORBITS_SHELL_GIT_EXPOSURE_SCAN:=true}"
: "${MEDORBITS_SHELL_PRINT_SECRETS:=false}"
: "${MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT:=false}"
: "${MEDORBITS_SHELL_ALLOW_INSECURE_TLS:=false}"

: "${MEDORBITS_SHELL_CLEANUP_ALLOWED:=false}"
: "${MEDORBITS_SHELL_CLEANUP_REQUIRE_CONFIRMATION:=true}"
: "${MEDORBITS_SHELL_CLEANUP_CACHE_DIRS:=.cache .pytest_cache .ruff_cache .mypy_cache}"
: "${MEDORBITS_SHELL_CLEANUP_PROTECTED_DIRS:=storage uploads database .git node_modules}"

: "${MEDORBITS_DIAGNOSTICS_ENABLED:=true}"
: "${MEDORBITS_DIAGNOSTICS_STRICT:=false}"
: "${MEDORBITS_DIAGNOSTICS_JSON:=false}"
: "${MEDORBITS_HEALTH_CHECK_ENABLED:=true}"
: "${MEDORBITS_HEALTH_CHECK_TIMEOUT:=15}"

: "${MEDORBITS_SECURITY_AUDIT_ENABLED:=false}"
: "${MEDORBITS_SECURITY_AUDIT_LEVEL:=high}"
: "${MEDORBITS_SECURITY_AUDIT_OMIT:=dev}"

: "${MEDORBITS_CI:=false}"
: "${MEDORBITS_CI_STRICT:=true}"
: "${MEDORBITS_CI_ALLOW_DEPLOYMENT:=false}"

: "${MEDORBITS_PYTHON_MIN_VERSION:=3.12}"
: "${MEDORBITS_PYTHON_TEST_COMMAND:=pytest}"
: "${MEDORBITS_PYTHON_LINT_COMMAND:=ruff}"
: "${MEDORBITS_PYTHON_TYPECHECK_COMMAND:=mypy}"

# =============================================================================
# VALIDATION HELPERS
# =============================================================================

medorbits_env_is_boolean() {
  case "$2" in
    true|false) return 0 ;;
    *)
      printf '[ERROR] Invalid boolean: %s=%s\n' "$1" "$2" >&2
      return 1
      ;;
  esac
}

medorbits_env_is_positive_integer() {
  case "$2" in
    ''|*[!0-9]*|0)
      printf '[ERROR] Invalid positive integer: %s=%s\n' "$1" "$2" >&2
      return 1
      ;;
    *) return 0 ;;
  esac
}

medorbits_env_validate() {
  MEDORBITS_ENV_ERRORS=0

  for MEDORBITS_ENV_NAME in \
    MEDORBITS_SHELL_VERBOSE \
    MEDORBITS_SHELL_DEBUG \
    MEDORBITS_SHELL_TRACE \
    MEDORBITS_SHELL_QUIET \
    MEDORBITS_SHELL_SHOW_BANNER \
    MEDORBITS_SHELL_SHOW_VERSION \
    MEDORBITS_SHELL_SHOW_TIMING \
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
    MEDORBITS_DATABASE_REQUIRE_URL \
    MEDORBITS_DATABASE_ALLOW_RESET \
    MEDORBITS_DATABASE_ALLOW_ROLLBACK \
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
    MEDORBITS_DIAGNOSTICS_ENABLED \
    MEDORBITS_DIAGNOSTICS_STRICT \
    MEDORBITS_DIAGNOSTICS_JSON \
    MEDORBITS_HEALTH_CHECK_ENABLED \
    MEDORBITS_SECURITY_AUDIT_ENABLED \
    MEDORBITS_CI \
    MEDORBITS_CI_STRICT \
    MEDORBITS_CI_ALLOW_DEPLOYMENT
  do
    eval "MEDORBITS_ENV_VALUE=\${$MEDORBITS_ENV_NAME-}"
    if ! medorbits_env_is_boolean "$MEDORBITS_ENV_NAME" "$MEDORBITS_ENV_VALUE"; then
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi
  done

  for MEDORBITS_ENV_NAME in \
    MEDORBITS_SHELL_COMMAND_TIMEOUT \
    MEDORBITS_SHELL_NETWORK_TIMEOUT \
    MEDORBITS_SHELL_CONNECT_TIMEOUT \
    MEDORBITS_SHELL_MAX_RETRIES \
    MEDORBITS_SHELL_RETRY_DELAY \
    MEDORBITS_DATABASE_CONNECTION_TIMEOUT \
    MEDORBITS_HEALTH_CHECK_TIMEOUT
  do
    eval "MEDORBITS_ENV_VALUE=\${$MEDORBITS_ENV_NAME-}"
    if ! medorbits_env_is_positive_integer "$MEDORBITS_ENV_NAME" "$MEDORBITS_ENV_VALUE"; then
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi
  done

  case "$MEDORBITS_ENVIRONMENT" in
    development|test|staging|production) ;;
    *)
      printf '[ERROR] Invalid environment: %s\n' "$MEDORBITS_ENVIRONMENT" >&2
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_COLOR" in
    auto|always|never) ;;
    *)
      printf '[ERROR] Invalid shell color mode: %s\n' "$MEDORBITS_SHELL_COLOR" >&2
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_OUTPUT_FORMAT" in
    text|json) ;;
    *)
      printf '[ERROR] Invalid output format: %s\n' "$MEDORBITS_SHELL_OUTPUT_FORMAT" >&2
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_LOG_LEVEL" in
    DEBUG|INFO|WARN|ERROR) ;;
    *)
      printf '[ERROR] Invalid log level: %s\n' "$MEDORBITS_SHELL_LOG_LEVEL" >&2
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  if [ "$MEDORBITS_ENV_ERRORS" -gt 0 ]; then
    printf '[ERROR] Environment validation failed with %s error(s).\n' \
      "$MEDORBITS_ENV_ERRORS" >&2
    return 1
  fi

  return 0
}

# =============================================================================
# VALIDATE AFTER LOADING
# =============================================================================

if ! medorbits_env_validate; then
  return 1 2>/dev/null || exit 1
fi

# =============================================================================
# LOADER STATUS
# =============================================================================

MEDORBITS_ENV_LOADER_LOADED="true"
MEDORBITS_ENV_LOADED_FILE="$MEDORBITS_ENV_SOURCE"

export MEDORBITS_ENV_LOADER_LOADED
export MEDORBITS_ENV_LOADED_FILE

printf '[INFO] MedOrbits shell environment initialized.\n' >&2

# =============================================================================
# END
# =============================================================================
