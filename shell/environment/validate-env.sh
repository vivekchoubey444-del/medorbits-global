#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# ENVIRONMENT VALIDATOR
#
# File: shell/environment/validate-env.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-ENV-VALIDATOR-002
# Runtime: POSIX sh
#
# Usage:
#   sh shell/environment/validate-env.sh
#
# Optional:
#   MEDORBITS_PROJECT_ROOT=/path/to/project
#   MEDORBITS_ENV_FILE=/path/to/.env
#   MEDORBITS_ENV_OPTIONAL=true
#   MEDORBITS_ENV_VALIDATION_STRICT=true
#   MEDORBITS_ENV_VALIDATION_CHECK_FILES=true
#   MEDORBITS_ENV_VALIDATION_CHECK_DATABASE=true
#
# IMPORTANT:
#   - Environment files are trusted shell input.
#   - This validator never prints environment values or secrets.
#   - This validator does not connect to or modify the database.
# =============================================================================


# =============================================================================
# 01. INITIALIZATION
# =============================================================================

MEDORBITS_ENV_VALIDATOR_VERSION=2.0.0

if [ "${MEDORBITS_ENV_VALIDATOR_RUNNING_INTERNAL:-false}" = "true" ]; then
  printf '[ERROR] Environment validator is already running.\n' >&2
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_ENV_VALIDATOR_RUNNING_INTERNAL=true


# =============================================================================
# 02. OUTPUT AND RESULT HELPERS
# =============================================================================

VALIDATOR_ERRORS=0
VALIDATOR_WARNINGS=0
VALIDATOR_CHECKS=0
VALIDATOR_FATAL=false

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

validator_check_started() {
  VALIDATOR_CHECKS=$((VALIDATOR_CHECKS + 1))
}


# =============================================================================
# 03. BASIC VALUE VALIDATION
# =============================================================================

validator_is_boolean() {
  case "$1" in
    true|false)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

validator_is_positive_integer() {
  case "$1" in
    ''|*[!0-9]*)
      return 1
      ;;
    *[1-9]*)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

validator_is_nonnegative_integer() {
  case "$1" in
    ''|*[!0-9]*)
      return 1
      ;;
    *)
      return 0
      ;;
  esac
}

validator_is_one_of() {
  VALIDATOR_COMPARE_VALUE=$1
  shift

  for VALIDATOR_ALLOWED_VALUE do
    if [ "$VALIDATOR_COMPARE_VALUE" = "$VALIDATOR_ALLOWED_VALUE" ]; then
      return 0
    fi
  done

  return 1
}

validator_check_boolean() {
  VALIDATOR_NAME=$1
  VALIDATOR_VALUE=$2

  validator_check_started

  if validator_is_boolean "$VALIDATOR_VALUE"; then
    validator_pass "$VALIDATOR_NAME"
  else
    validator_error "$VALIDATOR_NAME must be true or false."
  fi
}

validator_check_positive_integer() {
  VALIDATOR_NAME=$1
  VALIDATOR_VALUE=$2

  validator_check_started

  if validator_is_positive_integer "$VALIDATOR_VALUE"; then
    validator_pass "$VALIDATOR_NAME"
  else
    validator_error "$VALIDATOR_NAME must be a positive integer."
  fi
}

validator_check_nonnegative_integer() {
  VALIDATOR_NAME=$1
  VALIDATOR_VALUE=$2

  validator_check_started

  if validator_is_nonnegative_integer "$VALIDATOR_VALUE"; then
    validator_pass "$VALIDATOR_NAME"
  else
    validator_error "$VALIDATOR_NAME must be a non-negative integer."
  fi
}

validator_check_required() {
  VALIDATOR_NAME=$1
  VALIDATOR_VALUE=$2

  validator_check_started

  if [ -n "$VALIDATOR_VALUE" ]; then
    validator_pass "$VALIDATOR_NAME is configured."
  else
    validator_error "$VALIDATOR_NAME is required."
  fi
}

validator_check_optional() {
  VALIDATOR_NAME=$1
  VALIDATOR_VALUE=$2

  validator_check_started

  if [ -n "$VALIDATOR_VALUE" ]; then
    validator_pass "$VALIDATOR_NAME is configured."
  else
    validator_warning "$VALIDATOR_NAME is not configured."
  fi
}

validator_check_enum() {
  VALIDATOR_NAME=$1
  VALIDATOR_VALUE=$2
  shift 2

  validator_check_started

  if validator_is_one_of "$VALIDATOR_VALUE" "$@"; then
    validator_pass "$VALIDATOR_NAME"
  else
    validator_error "$VALIDATOR_NAME has an unsupported value."
  fi
}


# =============================================================================
# 04. PROJECT ROOT RESOLUTION
# =============================================================================

if [ -z "${MEDORBITS_PROJECT_ROOT:-}" ] ||
  [ ! -d "$MEDORBITS_PROJECT_ROOT" ]; then

  VALIDATOR_SCRIPT_DIR=$(
    CDPATH= cd -P "$(dirname "$0")" 2>/dev/null &&
      pwd -P
  ) || {
    validator_error "Cannot determine validator directory."
    VALIDATOR_FATAL=true
  }

  if [ "$VALIDATOR_FATAL" != "true" ]; then
    MEDORBITS_PROJECT_ROOT=$(
      CDPATH= cd -P "$VALIDATOR_SCRIPT_DIR/../.." 2>/dev/null &&
        pwd -P
    ) || {
      validator_error "Cannot determine project root."
      VALIDATOR_FATAL=true
    }
  fi
else
  MEDORBITS_PROJECT_ROOT=$(
    CDPATH= cd -P "$MEDORBITS_PROJECT_ROOT" 2>/dev/null &&
      pwd -P
  ) || {
    validator_error "Cannot resolve configured project root."
    VALIDATOR_FATAL=true
  }
fi

if [ "$VALIDATOR_FATAL" = "true" ]; then
  printf '[FAIL] Environment validation could not initialize.\n' >&2
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_ROOT=$MEDORBITS_PROJECT_ROOT

export MEDORBITS_PROJECT_ROOT
export MEDORBITS_ROOT


# =============================================================================
# 05. VALIDATOR CONFIGURATION
# =============================================================================

: "${MEDORBITS_ENV_OPTIONAL:=false}"
: "${MEDORBITS_ENV_VALIDATION_STRICT:=false}"
: "${MEDORBITS_ENV_VALIDATION_CHECK_FILES:=true}"
: "${MEDORBITS_ENV_VALIDATION_CHECK_DATABASE:=true}"

validator_check_boolean \
  MEDORBITS_ENV_OPTIONAL \
  "$MEDORBITS_ENV_OPTIONAL"

validator_check_boolean \
  MEDORBITS_ENV_VALIDATION_STRICT \
  "$MEDORBITS_ENV_VALIDATION_STRICT"

validator_check_boolean \
  MEDORBITS_ENV_VALIDATION_CHECK_FILES \
  "$MEDORBITS_ENV_VALIDATION_CHECK_FILES"

validator_check_boolean \
  MEDORBITS_ENV_VALIDATION_CHECK_DATABASE \
  "$MEDORBITS_ENV_VALIDATION_CHECK_DATABASE"

if ! validator_is_boolean "$MEDORBITS_ENV_OPTIONAL" ||
  ! validator_is_boolean "$MEDORBITS_ENV_VALIDATION_STRICT" ||
  ! validator_is_boolean "$MEDORBITS_ENV_VALIDATION_CHECK_FILES" ||
  ! validator_is_boolean "$MEDORBITS_ENV_VALIDATION_CHECK_DATABASE"; then

  printf '[FAIL] Invalid validator configuration.\n' >&2
  return 1 2>/dev/null || exit 1
fi


# =============================================================================
# 06. ENVIRONMENT FILE RESOLUTION
# =============================================================================

if [ -n "${MEDORBITS_ENV_FILE:-}" ]; then
  VALIDATOR_ENV_FILE=$MEDORBITS_ENV_FILE
else
  VALIDATOR_ENV_FILE="$MEDORBITS_ROOT/shell/environment/.env"
fi

case "$VALIDATOR_ENV_FILE" in
  /*)
    ;;
  *)
    VALIDATOR_ENV_FILE="$MEDORBITS_ROOT/$VALIDATOR_ENV_FILE"
    ;;
esac


# =============================================================================
# 07. ENVIRONMENT FILE PRECHECK
# =============================================================================

validator_check_started

if [ -L "$VALIDATOR_ENV_FILE" ]; then
  validator_error "Environment file must not be a symbolic link."
  VALIDATOR_FATAL=true

elif [ -f "$VALIDATOR_ENV_FILE" ] && [ -r "$VALIDATOR_ENV_FILE" ]; then
  validator_pass "Environment file exists and is readable."

elif [ "$MEDORBITS_ENV_OPTIONAL" = "true" ]; then
  validator_warning "Optional environment file is missing or unreadable."

else
  validator_error "Required environment file is missing or unreadable."
  VALIDATOR_FATAL=true
fi

if [ "$VALIDATOR_FATAL" = "true" ]; then
  printf '[FAIL] Environment file precheck failed.\n' >&2
  return 1 2>/dev/null || exit 1
fi


# =============================================================================
# 08. LOAD CENTRAL ENVIRONMENT CONFIGURATION
# =============================================================================

VALIDATOR_LOADER="$MEDORBITS_ROOT/shell/environment/load-env.sh"

validator_check_started

if [ ! -f "$VALIDATOR_LOADER" ] || [ ! -r "$VALIDATOR_LOADER" ]; then
  validator_error "Central environment loader is missing or unreadable."
  VALIDATOR_FATAL=true
else
  validator_pass "Central environment loader is available."
fi

if [ "$VALIDATOR_FATAL" = "true" ]; then
  printf '[FAIL] Environment loader precheck failed.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# Use the same file selected by MEDORBITS_ENV_FILE.
# The loader supplies canonical defaults and validates its own settings.

MEDORBITS_ENV_LOADER_LOADED=false
export MEDORBITS_ENV_LOADER_LOADED

if . "$VALIDATOR_LOADER"; then
  validator_check_started
  validator_pass "Central environment configuration loaded."
else
  VALIDATOR_LOAD_STATUS=$?
  validator_error "Central environment loader failed."
  VALIDATOR_FATAL=true
fi

if [ "$VALIDATOR_FATAL" = "true" ]; then
  printf '[FAIL] Central environment initialization failed.\n' >&2
  return 1 2>/dev/null || exit 1
fi


# =============================================================================
# 09. ENVIRONMENT IDENTITY
# =============================================================================

validator_check_required \
  MEDORBITS_ENVIRONMENT \
  "${MEDORBITS_ENVIRONMENT:-}"

validator_check_required \
  MEDORBITS_PROJECT_VERSION \
  "${MEDORBITS_PROJECT_VERSION:-}"

validator_check_required \
  MEDORBITS_SHELL_VERSION \
  "${MEDORBITS_SHELL_VERSION:-}"

validator_check_enum \
  MEDORBITS_ENVIRONMENT \
  "${MEDORBITS_ENVIRONMENT:-}" \
  development test staging production

validator_check_required \
  MEDORBITS_APP_NAME \
  "${MEDORBITS_APP_NAME:-}"

validator_check_required \
  MEDORBITS_SHELL_MODE \
  "${MEDORBITS_SHELL_MODE:-}"


# =============================================================================
# 10. BOOLEAN CONFIGURATION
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
  eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME-}"

  validator_check_boolean "$VALIDATOR_NAME" "$VALIDATOR_VALUE"
done


# =============================================================================
# 11. NUMERIC CONFIGURATION
# =============================================================================

for VALIDATOR_NAME in \
  MEDORBITS_SHELL_COMMAND_TIMEOUT \
  MEDORBITS_SHELL_NETWORK_TIMEOUT \
  MEDORBITS_SHELL_CONNECT_TIMEOUT \
  MEDORBITS_DATABASE_CONNECTION_TIMEOUT \
  MEDORBITS_HEALTH_CHECK_TIMEOUT
do
  eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME-}"

  validator_check_positive_integer "$VALIDATOR_NAME" "$VALIDATOR_VALUE"
done

for VALIDATOR_NAME in \
  MEDORBITS_SHELL_MAX_RETRIES \
  MEDORBITS_SHELL_RETRY_DELAY
do
  eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME-}"

  validator_check_nonnegative_integer "$VALIDATOR_NAME" "$VALIDATOR_VALUE"
done


# =============================================================================
# 12. ENUMERATED CONFIGURATION
# =============================================================================

validator_check_enum \
  MEDORBITS_SHELL_COLOR \
  "${MEDORBITS_SHELL_COLOR:-}" \
  auto always never

validator_check_enum \
  MEDORBITS_SHELL_OUTPUT_FORMAT \
  "${MEDORBITS_SHELL_OUTPUT_FORMAT:-}" \
  text json

validator_check_enum \
  MEDORBITS_SHELL_LOG_LEVEL \
  "${MEDORBITS_SHELL_LOG_LEVEL:-}" \
  DEBUG INFO WARN ERROR

validator_check_enum \
  MEDORBITS_SHELL_LOG_FORMAT \
  "${MEDORBITS_SHELL_LOG_FORMAT:-}" \
  text json

validator_check_enum \
  MEDORBITS_DATABASE_ENGINE \
  "${MEDORBITS_DATABASE_ENGINE:-}" \
  postgresql

validator_check_enum \
  MEDORBITS_DATABASE_DRIVER \
  "${MEDORBITS_DATABASE_DRIVER:-}" \
  pg

validator_check_enum \
  MEDORBITS_DATABASE_SSL_MODE \
  "${MEDORBITS_DATABASE_SSL_MODE:-}" \
  disable allow prefer require verify-ca verify-full

validator_check_enum \
  MEDORBITS_SECURITY_AUDIT_LEVEL \
  "${MEDORBITS_SECURITY_AUDIT_LEVEL:-}" \
  low moderate high critical


# =============================================================================
# 13. DATABASE CONFIGURATION
# =============================================================================

if [ "$MEDORBITS_ENV_VALIDATION_CHECK_DATABASE" = "true" ]; then

  validator_check_started

  if [ "${MEDORBITS_DATABASE_ENGINE:-}" = "postgresql" ] &&
    [ "${MEDORBITS_DATABASE_DRIVER:-}" = "pg" ]; then
    validator_pass "PostgreSQL engine and driver configuration."
  else
    validator_error "PostgreSQL engine and driver configuration is invalid."
  fi

  if [ "${MEDORBITS_DATABASE_REQUIRE_URL:-true}" = "true" ]; then
    validator_check_required \
      DATABASE_URL \
      "${DATABASE_URL:-}"
  else
    validator_check_optional \
      DATABASE_URL \
      "${DATABASE_URL:-}"
  fi

  validator_check_positive_integer \
    MEDORBITS_DATABASE_CONNECTION_TIMEOUT \
    "${MEDORBITS_DATABASE_CONNECTION_TIMEOUT:-}"

  validator_check_boolean \
    MEDORBITS_DATABASE_REQUIRE_URL \
    "${MEDORBITS_DATABASE_REQUIRE_URL:-}"

  validator_check_boolean \
    MEDORBITS_DATABASE_ALLOW_RESET \
    "${MEDORBITS_DATABASE_ALLOW_RESET:-}"

  validator_check_boolean \
    MEDORBITS_DATABASE_ALLOW_ROLLBACK \
    "${MEDORBITS_DATABASE_ALLOW_ROLLBACK:-}"
fi


# =============================================================================
# 14. SECURITY POLICY
# =============================================================================

validator_check_started

if [ "${MEDORBITS_SHELL_PRINT_SECRETS:-false}" = "true" ]; then
  validator_error "Secret printing is prohibited."
else
  validator_pass "Secret printing is disabled."
fi

validator_check_started

if [ "${MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT:-false}" = "true" ]; then
  validator_error "Secret output permission is prohibited."
else
  validator_pass "Secret output permission is disabled."
fi

if [ "${MEDORBITS_ENVIRONMENT:-development}" = "production" ]; then

  for VALIDATOR_NAME in \
    MEDORBITS_SHELL_ALLOW_DATABASE_RESET \
    MEDORBITS_SHELL_ALLOW_DATABASE_ROLLBACK \
    MEDORBITS_DATABASE_ALLOW_RESET \
    MEDORBITS_DATABASE_ALLOW_ROLLBACK \
    MEDORBITS_SHELL_ALLOW_DESTRUCTIVE_CLEANUP \
    MEDORBITS_SHELL_ALLOW_INSECURE_TLS
  do
    eval "VALIDATOR_VALUE=\${$VALIDATOR_NAME:-false}"

    validator_check_started

    if [ "$VALIDATOR_VALUE" = "false" ]; then
      validator_pass "$VALIDATOR_NAME is disabled in production."
    else
      validator_error "$VALIDATOR_NAME must be disabled in production."
    fi
  done

  validator_check_started

  if [ "${MEDORBITS_SHELL_REQUIRE_PRODUCTION_APPROVAL:-false}" = "true" ]; then
    validator_pass "Production approval is required."
  else
    validator_error "Production approval must be enabled."
  fi

  validator_check_started

  if [ "${MEDORBITS_DATABASE_SSL_MODE:-}" = "verify-full" ]; then
    validator_pass "PostgreSQL certificate verification is enabled."
  else
    validator_error "Production requires PostgreSQL SSL mode verify-full."
  fi
fi


# =============================================================================
# 15. DEPLOYMENT POLICY
# =============================================================================

validator_check_started

if [ "${MEDORBITS_CI:-false}" = "true" ] &&
  [ "${MEDORBITS_CI_STRICT:-false}" = "true" ] &&
  [ "${MEDORBITS_CI_ALLOW_DEPLOYMENT:-false}" = "false" ]; then

  if [ "${MEDORBITS_SHELL_ALLOW_DEPLOYMENT:-false}" = "true" ]; then
    validator_error \
      "Shell deployment permission conflicts with strict CI policy."
  else
    validator_pass "Strict CI deployment policy is consistent."
  fi
else
  validator_pass "Deployment configuration is internally consistent."
fi


# =============================================================================
# 16. CLEANUP CONFIGURATION
# =============================================================================

validator_check_required \
  MEDORBITS_SHELL_CLEANUP_CACHE_DIRS \
  "${MEDORBITS_SHELL_CLEANUP_CACHE_DIRS:-}"

validator_check_required \
  MEDORBITS_SHELL_CLEANUP_PROTECTED_DIRS \
  "${MEDORBITS_SHELL_CLEANUP_PROTECTED_DIRS:-}"

validator_check_required \
  MEDORBITS_SHELL_TEMP_PREFIX \
  "${MEDORBITS_SHELL_TEMP_PREFIX:-}"

validator_check_required \
  MEDORBITS_SHELL_CONFIRMATION_FLAG \
  "${MEDORBITS_SHELL_CONFIRMATION_FLAG:-}"


# =============================================================================
# 17. PYTHON TOOLING CONFIGURATION
# =============================================================================

validator_check_required \
  MEDORBITS_PYTHON_MIN_VERSION \
  "${MEDORBITS_PYTHON_MIN_VERSION:-}"

validator_check_required \
  MEDORBITS_PYTHON_TEST_COMMAND \
  "${MEDORBITS_PYTHON_TEST_COMMAND:-}"

validator_check_required \
  MEDORBITS_PYTHON_LINT_COMMAND \
  "${MEDORBITS_PYTHON_LINT_COMMAND:-}"

validator_check_required \
  MEDORBITS_PYTHON_TYPECHECK_COMMAND \
  "${MEDORBITS_PYTHON_TYPECHECK_COMMAND:-}"


# =============================================================================
# 18. FILESYSTEM VALIDATION
# =============================================================================

if [ "$MEDORBITS_ENV_VALIDATION_CHECK_FILES" = "true" ]; then

  for VALIDATOR_DIRECTORY in \
    "$MEDORBITS_ROOT" \
    "$MEDORBITS_ROOT/shell" \
    "$MEDORBITS_ROOT/shell/environment" \
    "$MEDORBITS_ROOT/shell/config" \
    "$MEDORBITS_ROOT/shell/functions" \
    "$MEDORBITS_ROOT/shell/scripts" \
    "$MEDORBITS_ROOT/shell/tests"
  do
    validator_check_started

    if [ -d "$VALIDATOR_DIRECTORY" ]; then
      validator_pass "Directory exists: $VALIDATOR_DIRECTORY"
    else
      validator_warning "Directory not found: $VALIDATOR_DIRECTORY"
    fi
  done

  for VALIDATOR_FILE in \
    "$MEDORBITS_ROOT/package.json" \
    "$MEDORBITS_ROOT/package-lock.json" \
    "$MEDORBITS_ROOT/server.js" \
    "$MEDORBITS_ROOT/shell/package.json" \
    "$MEDORBITS_ROOT/shell/manifest.json" \
    "$MEDORBITS_ROOT/shell/environment/environment.example"
  do
    validator_check_started

    if [ -f "$VALIDATOR_FILE" ]; then
      validator_pass "File exists: $VALIDATOR_FILE"
    else
      validator_warning "Optional file not found: $VALIDATOR_FILE"
    fi
  done

  validator_check_started

  if [ -f "$VALIDATOR_LOADER" ] && [ -r "$VALIDATOR_LOADER" ]; then
    validator_pass "Environment loader is readable."
  else
    validator_error "Environment loader is not readable."
  fi

  validator_check_started

  if [ -f "$MEDORBITS_ROOT/shell/environment/validate-env.sh" ]; then
    validator_pass "Environment validator is present."
  else
    validator_error "Environment validator file is missing."
  fi
fi


# =============================================================================
# 19. PROJECT ROOT CONSISTENCY
# =============================================================================

validator_check_started

if [ "$MEDORBITS_PROJECT_ROOT" = "$MEDORBITS_ROOT" ]; then
  validator_pass "Project root references are consistent."
else
  validator_error "Project root references are inconsistent."
fi


# =============================================================================
# 20. STRICT WARNING POLICY
# =============================================================================

if [ "$MEDORBITS_ENV_VALIDATION_STRICT" = "true" ] &&
  [ "$VALIDATOR_WARNINGS" -gt 0 ]; then

  validator_error \
    "Strict mode is enabled and warnings are treated as failures."
fi


# =============================================================================
# 21. VALIDATION SUMMARY
# =============================================================================

printf '\n'
printf '%s\n' '=================================================='
printf '%s\n' 'MEDORBITS GLOBAL ENVIRONMENT VALIDATION'
printf '%s\n' '=================================================='
printf 'Project version: %s\n' "${MEDORBITS_PROJECT_VERSION:-unknown}"
printf 'Validator version: %s\n' "$MEDORBITS_ENV_VALIDATOR_VERSION"
printf 'Environment: %s\n' "${MEDORBITS_ENVIRONMENT:-unknown}"
printf 'Checks executed: %s\n' "$VALIDATOR_CHECKS"
printf 'Errors: %s\n' "$VALIDATOR_ERRORS"
printf 'Warnings: %s\n' "$VALIDATOR_WARNINGS"
printf '%s\n' '=================================================='


# =============================================================================
# 22. FINAL EXIT STATUS
# =============================================================================

MEDORBITS_ENV_VALIDATOR_RUNNING_INTERNAL=false

if [ "$VALIDATOR_ERRORS" -gt 0 ]; then
  printf '[FAIL] Environment validation failed.\n' >&2
  return 1 2>/dev/null || exit 1
fi

printf '[PASS] Environment validation completed successfully.\n'

return 0 2>/dev/null || exit 0

# =============================================================================
# END OF FILE
# =============================================================================
