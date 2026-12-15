#!/usr/bin/env sh
# =============================================================================
# MEDORBITS ENVIRONMENT VALIDATOR
# File: shell/environment/validate-env.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
#
# Usage:
#   sh shell/environment/validate-env.sh
#
# Optional:
#   MEDORBITS_ENV_FILE=shell/environment/.env
#   MEDORBITS_ENV_OPTIONAL=true
#   MEDORBITS_ENV_VALIDATION_STRICT=true
# =============================================================================

# =============================================================================
# INITIALIZATION
# =============================================================================

MEDORBITS_ENV_VALIDATOR_VERSION="1.0.0"

if [ "${MEDORBITS_ENV_VALIDATOR_RUNNING:-false}" = "true" ]; then
  printf '[ERROR] Environment validator is already running.\n' >&2
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_ENV_VALIDATOR_RUNNING=true

# =============================================================================
# PROJECT ROOT
# =============================================================================

if [ -z "${MEDORBITS_PROJECT_ROOT:-}" ] ||
  [ ! -d "$MEDORBITS_PROJECT_ROOT" ]; then
  VALIDATOR_SCRIPT_DIR=$(
    CDPATH= cd -- "$(dirname -- "$0")" && pwd -P
  ) || {
    printf '[ERROR] Cannot determine validator directory.\n' >&2
    return 1 2>/dev/null || exit 1
  }

  MEDORBITS_PROJECT_ROOT=$(
    CDPATH= cd -- "$VALIDATOR_SCRIPT_DIR/../.." && pwd -P
  ) || {
    printf '[ERROR] Cannot determine project root.\n' >&2
    return 1 2>/dev/null || exit 1
  }
fi

MEDORBITS_ROOT="$MEDORBITS_PROJECT_ROOT"

# =============================================================================
# VALIDATION SETTINGS
# =============================================================================

MEDORBITS_ENV_OPTIONAL="${MEDORBITS_ENV_OPTIONAL:-false}"
MEDORBITS_ENV_VALIDATION_STRICT="${MEDORBITS_ENV_VALIDATION_STRICT:-false}"
MEDORBITS_ENV_VALIDATION_CHECK_FILES="${MEDORBITS_ENV_VALIDATION_CHECK_FILES:-true}"
MEDORBITS_ENV_VALIDATION_CHECK_DATABASE="${MEDORBITS_ENV_VALIDATION_CHECK_DATABASE:-true}"

VALIDATOR_ERRORS=0
VALIDATOR_WARNINGS=0
VALIDATOR_CHECKS=0

# =============================================================================
# OUTPUT HELPERS
# =============================================================================

validator_error() {
  printf '[ERROR] %s\n' "$*" >&2
  VALIDATOR_ERRORS=$((VALIDATOR_ERRORS + 1))
}

validator_warning() {
  printf '[WARN] %s\n' "$*" >&2
  VALIDATOR_WARNINGS=$((VALIDATOR_WARNINGS + 1))
}

validator_info() {
  printf '[INFO] %s\n' "$*"
}

validator_pass() {
  printf '[PASS] %s\n' "$*"
}

# =============================================================================
# VALUE VALIDATION
# =============================================================================

validator_is_boolean() {
  case "$2" in
    true|false) return 0 ;;
    *) return 1 ;;
  esac
}

validator_is_positive_integer() {
  case "$2" in
    ''|*[!0-9]*|0) return 1 ;;
    *) return 0 ;;
  esac
}

validator_is_non_negative_integer() {
  case "$2" in
    ''|*[!0-9]*) return 1 ;;
    *) return 0 ;;
  esac
}

validator_is_one_of() {
  VALIDATOR_VALUE="$1"
  shift

  for VALIDATOR_OPTION do
    if [ "$VALIDATOR_VALUE" = "$VALIDATOR_OPTION" ]; then
      return 0
    fi
  done

  return 1
}

validator_check_boolean() {
  VALIDATOR_NAME="$1"
  eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME-}"
  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

  if validator_is_boolean "$VALIDATOR_NAME" "$VALIDATOR_VALUE"; then
    validator_pass "$VALIDATOR_NAME"
  else
    validator_error "$VALIDATOR_NAME must be true or false."
  fi
}

validator_check_positive_integer() {
  VALIDATOR_NAME="$1"
  eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME-}"
  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

  if validator_is_positive_integer "$VALIDATOR_NAME" "$VALIDATOR_VALUE"; then
    validator_pass "$VALIDATOR_NAME"
  else
    validator_error "$VALIDATOR_NAME must be a positive integer."
  fi
}

validator_check_non_negative_integer() {
  VALIDATOR_NAME="$1"
  eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME-}"
  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

  if validator_is_non_negative_integer "$VALIDATOR_NAME" "$VALIDATOR_VALUE"; then
    validator_pass "$VALIDATOR_NAME"
  else
    validator_error "$VALIDATOR_NAME must be a non-negative integer."
  fi
}

validator_check_required() {
  VALIDATOR_NAME="$1"
  eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME-}"
  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

  if [ -n "$VALIDATOR_VALUE" ]; then
    validator_pass "$VALIDATOR_NAME is configured."
  else
    validator_error "$VALIDATOR_NAME is required."
  fi
}

validator_check_optional() {
  VALIDATOR_NAME="$1"
  eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME-}"
  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

  if [ -n "$VALIDATOR_VALUE" ]; then
    validator_pass "$VALIDATOR_NAME is configured."
  else
    validator_warning "$VALIDATOR_NAME is not configured."
  fi
}

# =============================================================================
# ENVIRONMENT FILE RESOLUTION
# =============================================================================

if [ -n "${MEDORBITS_ENV_FILE:-}" ]; then
  VALIDATOR_ENV_FILE="$MEDORBITS_ENV_FILE"
else
  VALIDATOR_ENV_FILE="$MEDORBITS_ROOT/shell/environment/.env"
fi

case "$VALIDATOR_ENV_FILE" in
  /*) ;;
  *) VALIDATOR_ENV_FILE="$MEDORBITS_ROOT/$VALIDATOR_ENV_FILE" ;;
esac

# =============================================================================
# LOAD ENVIRONMENT
# =============================================================================

if [ -f "$VALIDATOR_ENV_FILE" ] && [ -r "$VALIDATOR_ENV_FILE" ]; then
  if [ -L "$VALIDATOR_ENV_FILE" ]; then
    validator_error "Environment file must not be a symbolic link."
  else
    VALIDATOR_PREVIOUS_ALLEXPORT=false

    case "$-" in
      *a*) VALIDATOR_PREVIOUS_ALLEXPORT=true ;;
    esac

    set -a

    if . "$VALIDATOR_ENV_FILE"; then
      VALIDATOR_LOAD_STATUS=0
    else
      VALIDATOR_LOAD_STATUS=$?
    fi

    if [ "$VALIDATOR_PREVIOUS_ALLEXPORT" = "true" ]; then
      set -a
    else
      set +a
    fi

    if [ "$VALIDATOR_LOAD_STATUS" -ne 0 ]; then
      validator_error "Unable to load environment file."
    else
      validator_pass "Environment file loaded."
    fi
  fi
elif [ "$MEDORBITS_ENV_OPTIONAL" = "true" ]; then
  validator_warning "Optional environment file is missing or unreadable."
else
  validator_error "Environment file is missing or unreadable."
fi

# =============================================================================
# ENVIRONMENT IDENTITY
# =============================================================================

validator_check_required MEDORBITS_ENVIRONMENT
validator_check_required MEDORBITS_PROJECT_VERSION
validator_check_required MEDORBITS_SHELL_VERSION

VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))
if validator_is_one_of "${MEDORBITS_ENVIRONMENT:-}" development test staging production; then
  validator_pass "Environment name."
else
  validator_error "MEDORBITS_ENVIRONMENT must be development, test, staging, or production."
fi

# =============================================================================
# BOOLEAN VARIABLES
# =============================================================================

for VALIDATOR_NAME in \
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
  validator_check_boolean "$VALIDATOR_NAME"
done

# =============================================================================
# NUMERIC VARIABLES
# =============================================================================

for VALIDATOR_NAME in \
  MEDORBITS_SHELL_COMMAND_TIMEOUT \
  MEDORBITS_SHELL_NETWORK_TIMEOUT \
  MEDORBITS_SHELL_CONNECT_TIMEOUT \
  MEDORBITS_SHELL_RETRY_DELAY \
  MEDORBITS_DATABASE_CONNECTION_TIMEOUT \
  MEDORBITS_HEALTH_CHECK_TIMEOUT
do
  validator_check_positive_integer "$VALIDATOR_NAME"
done

validator_check_non_negative_integer MEDORBITS_SHELL_MAX_RETRIES

# =============================================================================
# ENUMERATED SETTINGS
# =============================================================================

VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))
if validator_is_one_of "${MEDORBITS_SHELL_COLOR:-}" auto always never; then
  validator_pass "Shell color setting."
else
  validator_error "MEDORBITS_SHELL_COLOR must be auto, always, or never."
fi

VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))
if validator_is_one_of "${MEDORBITS_SHELL_OUTPUT_FORMAT:-}" text json; then
  validator_pass "Shell output format."
else
  validator_error "MEDORBITS_SHELL_OUTPUT_FORMAT must be text or json."
fi

VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))
if validator_is_one_of "${MEDORBITS_SHELL_LOG_LEVEL:-}" DEBUG INFO WARN ERROR; then
  validator_pass "Shell log level."
else
  validator_error "MEDORBITS_SHELL_LOG_LEVEL must be DEBUG, INFO, WARN, or ERROR."
fi

VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))
if validator_is_one_of "${MEDORBITS_SHELL_LOG_FORMAT:-}" text json; then
  validator_pass "Shell log format."
else
  validator_error "MEDORBITS_SHELL_LOG_FORMAT must be text or json."
fi

# =============================================================================
# DATABASE CONFIGURATION
# =============================================================================

if [ "${MEDORBITS_ENV_VALIDATION_CHECK_DATABASE}" = "true" ]; then
  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

  if [ "${MEDORBITS_DATABASE_ENGINE:-}" = "postgresql" ]; then
    validator_pass "Database engine."
  else
    validator_error "MEDORBITS_DATABASE_ENGINE must be postgresql."
  fi

  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

  if [ "${MEDORBITS_DATABASE_DRIVER:-}" = "pg" ]; then
    validator_pass "Database driver configuration."
  else
    validator_error "MEDORBITS_DATABASE_DRIVER must be pg."
  fi

  if [ "${MEDORBITS_DATABASE_REQUIRE_URL:-true}" = "true" ]; then
    validator_check_required DATABASE_URL
  fi
fi

# =============================================================================
# PRODUCTION SAFETY POLICY
# =============================================================================

if [ "${MEDORBITS_ENVIRONMENT:-development}" = "production" ]; then
  for VALIDATOR_NAME in \
    MEDORBITS_SHELL_ALLOW_PRODUCTION_OPERATIONS \
    MEDORBITS_SHELL_ALLOW_DATABASE_RESET \
    MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK \
    MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP \
    MEDORBITS_SHELL_ALLOW_INSECURE_TLS \
    MEDORBITS_CI_ALLOW_DEPLOYMENT
  do
    eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME:-false}"
    VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

    if [ "$VALIDATOR_VALUE" = "false" ]; then
      validator_pass "$VALIDATOR_NAME is disabled in production."
    else
      validator_error "$VALIDATOR_NAME must remain false in production."
    fi
  done

  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))
  if [ "${MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL:-true}" = "true" ]; then
    validator_pass "Production approval requirement is enabled."
  else
    validator_error "Production approval requirement must be enabled."
  fi
fi

# =============================================================================
# SECURITY POLICY
# =============================================================================

if [ "${MEDORBITS_SHELL_PRINT_SECRETS:-false}" = "true" ] ||
  [ "${MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT:-false}" = "true" ]; then
  validator_error "Secret output is prohibited."
fi

if [ "${MEDORBITS_SHELL_ALLOW_INSECURE_TLS:-false}" = "true" ] &&
  [ "${MEDORBITS_ENVIRONMENT:-development}" = "production" ]; then
  validator_error "Insecure TLS must not be enabled in production."
fi

# =============================================================================
# FILESYSTEM CHECKS
# =============================================================================

if [ "$MEDORBITS_ENV_VALIDATION_CHECK_FILES" = "true" ]; then
  for VALIDATOR_DIRECTORY in \
    "$MEDORBITS_ROOT" \
    "$MEDORBITS_ROOT/shell" \
    "$MEDORBITS_ROOT/shell/environment"
  do
    VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

    if [ -d "$VALIDATOR_DIRECTORY" ]; then
      validator_pass "Directory exists: $VALIDATOR_DIRECTORY"
    else
      validator_error "Required directory missing: $VALIDATOR_DIRECTORY"
    fi
  done

  for VALIDATOR_FILE in \
    "$MEDORBITS_ROOT/package.json" \
    "$MEDORBITS_ROOT/project.manifest.json"
  do
    VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))

    if [ -f "$VALIDATOR_FILE" ]; then
      validator_pass "File exists: $VALIDATOR_FILE"
    else
      validator_warning "Optional project file missing: $VALIDATOR_FILE"
    fi
  done
fi

# =============================================================================
# VALIDATION SUMMARY
# =============================================================================

printf '\n'
printf '%s\n' '=============================================='
printf '%s\n' 'MEDORBITS ENVIRONMENT VALIDATION SUMMARY'
printf '%s\n' '=============================================='
printf 'Environment: %s\n' "${MEDORBITS_ENVIRONMENT:-unknown}"
printf 'Checks: %s\n' "$VALIDATOR_CHECKS"
printf 'Errors: %s\n' "$VALIDATOR_ERRORS"
printf 'Warnings: %s\n' "$VALIDATOR_WARNINGS"
printf '%s\n' '=============================================='

if [ "$MEDORBITS_ENV_VALIDATION_STRICT" = "true" ] &&
  [ "$VALIDATOR_WARNINGS" -gt 0 ]; then
  VALIDATOR_ERRORS=$((VALIDATOR_ERRORS + VALIDATOR_WARNINGS))
fi

# =============================================================================
# EXIT STATUS
# =============================================================================

MEDORBITS_ENV_VALIDATOR_RUNNING=false

if [ "$VALIDATOR_ERRORS" -gt 0 ]; then
  printf '[FAIL] Environment validation failed.\n' >&2
  return 1 2>/dev/null || exit 1
fi

printf '[PASS] Environment validation completed successfully.\n'
return 0 2>/dev/null || exit 0

# =============================================================================
# END
# =============================================================================
