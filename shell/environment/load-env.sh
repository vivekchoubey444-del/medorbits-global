#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# ENVIRONMENT LOADER
#
# File: shell/environment/load-env.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-ENV-LOADER-002
# Runtime: POSIX sh
#
# Usage:
#   MEDORBITS_PROJECT_ROOT="/path/to/MedOrbits-global"
#   export MEDORBITS_PROJECT_ROOT
#   . "$MEDORBITS_PROJECT_ROOT/shell/environment/load-env.sh"
#
# Optional:
#   MEDORBITS_ENV_FILE=/path/to/.env
#   MEDORBITS_ENV_OPTIONAL=true
#
# Environment files are trusted shell input.
# Never source an untrusted environment file.
# =============================================================================


# =============================================================================
# 01. INITIALIZATION GUARD
# =============================================================================

if [ "${MEDORBITS_ENV_LOADER_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi


# =============================================================================
# 02. ERROR HANDLING
# =============================================================================

medorbits_env_error() {
  printf '[ERROR] %s\n' "$1" >&2
}

medorbits_env_info() {
  if [ "${MEDORBITS_SHELL_QUIET:-false}" != "true" ]; then
    printf '[INFO] %s\n' "$1" >&2
  fi
}

medorbits_env_fail() {
  MEDORBITS_ENV_FAILURE_CODE="${1:-1}"

  case "$MEDORBITS_ENV_FAILURE_CODE" in
    ''|*[!0-9]*|0)
      MEDORBITS_ENV_FAILURE_CODE=1
      ;;
  esac

  return "$MEDORBITS_ENV_FAILURE_CODE" 2>/dev/null ||
    exit "$MEDORBITS_ENV_FAILURE_CODE"
}


# =============================================================================
# 03. PROJECT ROOT
# =============================================================================

if [ -z "${MEDORBITS_PROJECT_ROOT:-}" ]; then
  medorbits_env_error \
    "MEDORBITS_PROJECT_ROOT must be set before loading the environment."
  return 1 2>/dev/null || exit 1
fi

if [ ! -d "$MEDORBITS_PROJECT_ROOT" ]; then
  medorbits_env_error \
    "MEDORBITS_PROJECT_ROOT must reference an existing directory."
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_PROJECT_ROOT="$(
  CDPATH= cd -P "$MEDORBITS_PROJECT_ROOT" 2>/dev/null &&
    pwd -P
)" || {
  medorbits_env_error "Unable to resolve project root."
  return 1 2>/dev/null || exit 1
}

if [ -z "$MEDORBITS_PROJECT_ROOT" ]; then
  medorbits_env_error "Resolved project root is empty."
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_ROOT="$MEDORBITS_PROJECT_ROOT"


# =============================================================================
# 04. ENVIRONMENT FILE RESOLUTION
# =============================================================================

: "${MEDORBITS_ENV_OPTIONAL:=false}"

case "$MEDORBITS_ENV_OPTIONAL" in
  true|false)
    ;;
  *)
    medorbits_env_error \
      "MEDORBITS_ENV_OPTIONAL must be true or false."
    return 1 2>/dev/null || exit 1
    ;;
esac

if [ -n "${MEDORBITS_ENV_FILE:-}" ]; then
  MEDORBITS_ENV_SOURCE="$MEDORBITS_ENV_FILE"
else
  MEDORBITS_ENV_SOURCE="$MEDORBITS_ROOT/shell/environment/.env"
fi

if [ -z "$MEDORBITS_ENV_SOURCE" ]; then
  medorbits_env_error "Environment file path cannot be empty."
  return 1 2>/dev/null || exit 1
fi

case "$MEDORBITS_ENV_SOURCE" in
  /*)
    ;;
  *)
    MEDORBITS_ENV_SOURCE="$MEDORBITS_ROOT/$MEDORBITS_ENV_SOURCE"
    ;;
esac


# =============================================================================
# 05. ENVIRONMENT FILE VALIDATION
# =============================================================================

if [ ! -e "$MEDORBITS_ENV_SOURCE" ]; then
  if [ "$MEDORBITS_ENV_OPTIONAL" = "true" ]; then
    medorbits_env_info \
      "Optional environment file not present; using defaults."
  else
    medorbits_env_error \
      "Required environment file does not exist."
    return 1 2>/dev/null || exit 1
  fi
elif [ -L "$MEDORBITS_ENV_SOURCE" ]; then
  medorbits_env_error \
    "Symbolic-link environment files are not permitted."
  return 1 2>/dev/null || exit 1
elif [ ! -f "$MEDORBITS_ENV_SOURCE" ]; then
  medorbits_env_error \
    "Environment source must be a regular file."
  return 1 2>/dev/null || exit 1
elif [ ! -r "$MEDORBITS_ENV_SOURCE" ]; then
  medorbits_env_error \
    "Environment file is not readable."
  return 1 2>/dev/null || exit 1
else

  # ===========================================================================
  # 06. LOAD ENVIRONMENT FILE
  # ===========================================================================

  MEDORBITS_ENV_PREVIOUS_ALLEXPORT=false

  case "$-" in
    *a*)
      MEDORBITS_ENV_PREVIOUS_ALLEXPORT=true
      ;;
  esac

  set -a

  if . "$MEDORBITS_ENV_SOURCE"; then
    MEDORBITS_ENV_LOAD_STATUS=0
  else
    MEDORBITS_ENV_LOAD_STATUS=$?
  fi

  # Restore the original allexport setting immediately.
  if [ "$MEDORBITS_ENV_PREVIOUS_ALLEXPORT" = "true" ]; then
    set -a
  else
    set +a
  fi

  if [ "$MEDORBITS_ENV_LOAD_STATUS" -ne 0 ]; then
    medorbits_env_error \
      "Environment file execution failed."
    return "$MEDORBITS_ENV_LOAD_STATUS" 2>/dev/null ||
      exit "$MEDORBITS_ENV_LOAD_STATUS"
  fi
fi


# =============================================================================
# 07. CORE APPLICATION DEFAULTS
# =============================================================================

: "${MEDORBITS_ENVIRONMENT:=development}"
: "${MEDORBITS_PROJECT_VERSION:=4.1.0}"
: "${MEDORBITS_SHELL_VERSION:=2.0.0}"
: "${MEDORBITS_SHELL_MODE:=standard}"

: "${MEDORBITS_APP_NAME:=MedOrbits}"
: "${MEDORBITS_APP_URL:=https://medorbits.in}"
: "${MEDORBITS_TIMEZONE:=Asia/Kolkata}"
: "${MEDORBITS_DEFAULT_LOCALE:=en}"
: "${MEDORBITS_DEFAULT_CURRENCY:=INR}"


# =============================================================================
# 08. SHELL BEHAVIOUR
# =============================================================================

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


# =============================================================================
# 09. OPERATIONAL PERMISSIONS
# =============================================================================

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


# =============================================================================
# 10. LOGGING
# =============================================================================

: "${MEDORBITS_SHELL_LOG_LEVEL:=INFO}"
: "${MEDORBITS_SHELL_LOG_FORMAT:=text}"
: "${MEDORBITS_SHELL_LOG_TIMESTAMP:=true}"
: "${MEDORBITS_SHELL_LOG_TO_FILE:=false}"
: "${MEDORBITS_SHELL_LOG_TO_STDERR:=false}"
: "${MEDORBITS_SHELL_LOG_DIRECTORY:=logs}"
: "${MEDORBITS_SHELL_LOG_FILENAME:=shell.log}"


# =============================================================================
# 11. TEMPORARY FILES
# =============================================================================

: "${MEDORBITS_SHELL_TEMP_PREFIX:=medorbits-shell}"
: "${MEDORBITS_SHELL_TEMP_PRIVATE:=true}"
: "${MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT:=true}"


# =============================================================================
# 12. TIMEOUTS AND RETRIES
# =============================================================================

: "${MEDORBITS_SHELL_COMMAND_TIMEOUT:=300}"
: "${MEDORBITS_SHELL_NETWORK_TIMEOUT:=15}"
: "${MEDORBITS_SHELL_CONNECT_TIMEOUT:=5}"
: "${MEDORBITS_SHELL_MAX_RETRIES:=2}"
: "${MEDORBITS_SHELL_RETRY_DELAY:=2}"


# =============================================================================
# 13. POSTGRESQL DATABASE
# =============================================================================

: "${MEDORBITS_DATABASE_ENGINE:=postgresql}"
: "${MEDORBITS_DATABASE_DRIVER:=pg}"
: "${MEDORBITS_DATABASE_REQUIRE_URL:=true}"
: "${MEDORBITS_DATABASE_SSL_MODE:=verify-full}"
: "${MEDORBITS_DATABASE_CONNECTION_TIMEOUT:=10000}"

: "${MEDORBITS_DATABASE_ALLOW_RESET:=false}"
: "${MEDORBITS_DATABASE_ALLOW_ROLLBACK:=false}"


# =============================================================================
# 14. VALIDATION
# =============================================================================

: "${MEDORBITS_SHELL_VALIDATE_PROJECT:=true}"
: "${MEDORBITS_SHELL_VALIDATE_JSON:=true}"
: "${MEDORBITS_SHELL_VALIDATE_SHELL:=true}"
: "${MEDORBITS_SHELL_VALIDATE_ENVIRONMENT:=true}"
: "${MEDORBITS_SHELL_VALIDATE_DEPENDENCIES:=true}"

: "${MEDORBITS_SHELL_STRICT_MODE:=false}"
: "${MEDORBITS_SHELL_FAIL_ON_WARNING:=false}"


# =============================================================================
# 15. SECURITY
# =============================================================================

: "${MEDORBITS_SHELL_SECURITY_SCAN:=true}"
: "${MEDORBITS_SHELL_SECRET_SCAN:=true}"
: "${MEDORBITS_SHELL_PERMISSION_SCAN:=true}"
: "${MEDORBITS_SHELL_GIT_EXPOSURE_SCAN:=true}"

: "${MEDORBITS_SHELL_PRINT_SECRETS:=false}"
: "${MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT:=false}"
: "${MEDORBITS_SHELL_ALLOW_INSECURE_TLS:=false}"


# =============================================================================
# 16. CLEANUP POLICY
# =============================================================================

: "${MEDORBITS_SHELL_CLEANUP_ALLOWED:=false}"
: "${MEDORBITS_SHELL_CLEANUP_REQUIRE_CONFIRMATION:=true}"

: "${MEDORBITS_SHELL_CLEANUP_CACHE_DIRS:=.cache .pytest_cache .ruff_cache .mypy_cache}"

: "${MEDORBITS_SHELL_CLEANUP_PROTECTED_DIRS:=storage uploads database .git node_modules}"


# =============================================================================
# 17. DIAGNOSTICS AND HEALTH CHECKS
# =============================================================================

: "${MEDORBITS_DIAGNOSTICS_ENABLED:=true}"
: "${MEDORBITS_DIAGNOSTICS_STRICT:=false}"
: "${MEDORBITS_DIAGNOSTICS_JSON:=false}"

: "${MEDORBITS_HEALTH_CHECK_ENABLED:=true}"
: "${MEDORBITS_HEALTH_CHECK_TIMEOUT:=15}"


# =============================================================================
# 18. SECURITY AUDIT
# =============================================================================

: "${MEDORBITS_SECURITY_AUDIT_ENABLED:=false}"
: "${MEDORBITS_SECURITY_AUDIT_LEVEL:=high}"
: "${MEDORBITS_SECURITY_AUDIT_OMIT:=dev}"


# =============================================================================
# 19. CONTINUOUS INTEGRATION
# =============================================================================

: "${MEDORBITS_CI:=false}"
: "${MEDORBITS_CI_STRICT:=true}"
: "${MEDORBITS_CI_ALLOW_DEPLOYMENT:=false}"


# =============================================================================
# 20. PYTHON TOOLING
# =============================================================================

: "${MEDORBITS_PYTHON_MIN_VERSION:=3.12}"
: "${MEDORBITS_PYTHON_TEST_COMMAND:=pytest}"
: "${MEDORBITS_PYTHON_LINT_COMMAND:=ruff}"
: "${MEDORBITS_PYTHON_TYPECHECK_COMMAND:=mypy}"


# =============================================================================
# 21. VALIDATION HELPERS
# =============================================================================

medorbits_env_is_boolean() {
  case "$2" in
    true|false)
      return 0
      ;;
    *)
      printf '[ERROR] Invalid boolean configuration: %s\n' "$1" >&2
      return 1
      ;;
  esac
}

medorbits_env_is_positive_integer() {
  case "$2" in
    ''|*[!0-9]*)
      printf '[ERROR] Invalid positive integer configuration: %s\n' "$1" >&2
      return 1
      ;;
    *[1-9]*)
      return 0
      ;;
    *)
      printf '[ERROR] Configuration must be greater than zero: %s\n' "$1" >&2
      return 1
      ;;
  esac
}

medorbits_env_is_nonnegative_integer() {
  case "$2" in
    ''|*[!0-9]*)
      printf '[ERROR] Invalid nonnegative integer configuration: %s\n' "$1" >&2
      return 1
      ;;
    *)
      return 0
      ;;
  esac
}

medorbits_env_is_nonempty() {
  if [ -z "$2" ]; then
    printf '[ERROR] Required configuration is empty: %s\n' "$1" >&2
    return 1
  fi

  return 0
}


# =============================================================================
# 22. BOOLEAN VALIDATION
# =============================================================================

medorbits_env_validate_booleans() {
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

    if ! medorbits_env_is_boolean \
      "$MEDORBITS_ENV_NAME" "$MEDORBITS_ENV_VALUE"; then
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi
  done

  return "$MEDORBITS_ENV_ERRORS"
}


# =============================================================================
# 23. INTEGER VALIDATION
# =============================================================================

medorbits_env_validate_integers() {
  MEDORBITS_ENV_ERRORS=0

  for MEDORBITS_ENV_NAME in \
    MEDORBITS_SHELL_COMMAND_TIMEOUT \
    MEDORBITS_SHELL_NETWORK_TIMEOUT \
    MEDORBITS_SHELL_CONNECT_TIMEOUT \
    MEDORBITS_DATABASE_CONNECTION_TIMEOUT \
    MEDORBITS_HEALTH_CHECK_TIMEOUT
  do
    eval "MEDORBITS_ENV_VALUE=\${$MEDORBITS_ENV_NAME-}"

    if ! medorbits_env_is_positive_integer \
      "$MEDORBITS_ENV_NAME" "$MEDORBITS_ENV_VALUE"; then
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi
  done

  for MEDORBITS_ENV_NAME in \
    MEDORBITS_SHELL_MAX_RETRIES \
    MEDORBITS_SHELL_RETRY_DELAY
  do
    eval "MEDORBITS_ENV_VALUE=\${$MEDORBITS_ENV_NAME-}"

    if ! medorbits_env_is_nonnegative_integer \
      "$MEDORBITS_ENV_NAME" "$MEDORBITS_ENV_VALUE"; then
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi
  done

  return "$MEDORBITS_ENV_ERRORS"
}


# =============================================================================
# 24. ENUMERATION VALIDATION
# =============================================================================

medorbits_env_validate_enums() {
  MEDORBITS_ENV_ERRORS=0

  case "$MEDORBITS_ENVIRONMENT" in
    development|test|staging|production)
      ;;
    *)
      medorbits_env_error "Invalid MEDORBITS_ENVIRONMENT."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_COLOR" in
    auto|always|never)
      ;;
    *)
      medorbits_env_error "Invalid MEDORBITS_SHELL_COLOR."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_OUTPUT_FORMAT" in
    text|json)
      ;;
    *)
      medorbits_env_error "Invalid MEDORBITS_SHELL_OUTPUT_FORMAT."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_LOG_LEVEL" in
    DEBUG|INFO|WARN|ERROR)
      ;;
    *)
      medorbits_env_error "Invalid MEDORBITS_SHELL_LOG_LEVEL."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SHELL_LOG_FORMAT" in
    text|json)
      ;;
    *)
      medorbits_env_error "Invalid MEDORBITS_SHELL_LOG_FORMAT."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_DATABASE_ENGINE" in
    postgresql)
      ;;
    *)
      medorbits_env_error \
        "Only the postgresql database engine is supported."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_DATABASE_DRIVER" in
    pg)
      ;;
    *)
      medorbits_env_error \
        "The configured PostgreSQL driver must be pg."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_DATABASE_SSL_MODE" in
    disable|allow|prefer|require|verify-ca|verify-full)
      ;;
    *)
      medorbits_env_error "Invalid MEDORBITS_DATABASE_SSL_MODE."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  case "$MEDORBITS_SECURITY_AUDIT_LEVEL" in
    low|moderate|high|critical)
      ;;
    *)
      medorbits_env_error "Invalid MEDORBITS_SECURITY_AUDIT_LEVEL."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
      ;;
  esac

  return "$MEDORBITS_ENV_ERRORS"
}


# =============================================================================
# 25. SECURITY POLICY VALIDATION
# =============================================================================

medorbits_env_validate_security() {
  MEDORBITS_ENV_ERRORS=0

  if [ "$MEDORBITS_SHELL_PRINT_SECRETS" = "true" ] &&
    [ "$MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT" != "true" ]; then
    medorbits_env_error \
      "Secret printing requires explicit secret-output permission."
    MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
  fi

  if [ "$MEDORBITS_ENVIRONMENT" = "production" ]; then

    if [ "$MEDORBITS_SHELL_ALLOW_INSECURE_TLS" = "true" ]; then
      medorbits_env_error \
        "Insecure TLS is not permitted in production."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi

    if [ "$MEDORBITS_DATABASE_SSL_MODE" != "verify-full" ]; then
      medorbits_env_error \
        "Production requires PostgreSQL SSL mode verify-full."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi

    if [ "$MEDORBITS_SHELL_ALLOW_SECRET_OUTPUT" = "true" ]; then
      medorbits_env_error \
        "Secret output permission is not permitted in production."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi

    if [ "$MEDORBITS_SHELL_PRINT_SECRETS" = "true" ]; then
      medorbits_env_error \
        "Secret printing is not permitted in production."
      MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    fi
  fi

  if [ "$MEDORBITS_CI" = "true" ] &&
    [ "$MEDORBITS_CI_STRICT" = "true" ] &&
    [ "$MEDORBITS_CI_ALLOW_DEPLOYMENT" != "true" ] &&
    [ "$MEDORBITS_SHELL_ALLOW_DEPLOYMENT" = "true" ]; then
    medorbits_env_error \
      "CI deployment permission conflicts with the deployment policy."
    MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
  fi

  return "$MEDORBITS_ENV_ERRORS"
}


# =============================================================================
# 26. COMPLETE ENVIRONMENT VALIDATION
# =============================================================================

medorbits_env_validate() {
  MEDORBITS_ENV_TOTAL_ERRORS=0

  if ! medorbits_env_validate_booleans; then
    MEDORBITS_ENV_TOTAL_ERRORS=$(
      expr "$MEDORBITS_ENV_TOTAL_ERRORS" + "$MEDORBITS_ENV_ERRORS"
    )
  fi

  if ! medorbits_env_validate_integers; then
    MEDORBITS_ENV_TOTAL_ERRORS=$(
      expr "$MEDORBITS_ENV_TOTAL_ERRORS" + "$MEDORBITS_ENV_ERRORS"
    )
  fi

  if ! medorbits_env_validate_enums; then
    MEDORBITS_ENV_TOTAL_ERRORS=$(
      expr "$MEDORBITS_ENV_TOTAL_ERRORS" + "$MEDORBITS_ENV_ERRORS"
    )
  fi

  if ! medorbits_env_validate_security; then
    MEDORBITS_ENV_TOTAL_ERRORS=$(
      expr "$MEDORBITS_ENV_TOTAL_ERRORS" + "$MEDORBITS_ENV_ERRORS"
    )
  fi

  if [ "$MEDORBITS_ENV_TOTAL_ERRORS" -gt 0 ]; then
    printf '[ERROR] Environment validation failed: %s error(s).\n' \
      "$MEDORBITS_ENV_TOTAL_ERRORS" >&2
    return 1
  fi

  return 0
}


# =============================================================================
# 27. RUN VALIDATION
# =============================================================================

if ! medorbits_env_validate; then
  return 1 2>/dev/null || exit 1
fi


# =============================================================================
# 28. EXPORT CONFIGURATION
# =============================================================================

export MEDORBITS_PROJECT_ROOT
export MEDORBITS_ROOT
export MEDORBITS_ENVIRONMENT
export MEDORBITS_PROJECT_VERSION
export MEDORBITS_SHELL_VERSION
export MEDORBITS_SHELL_MODE

export MEDORBITS_APP_NAME
export MEDORBITS_APP_URL
export MEDORBITS_TIMEZONE
export MEDORBITS_DEFAULT_LOCALE
export MEDORBITS_DEFAULT_CURRENCY

export MEDORBITS_SHELL_VERBOSE
export MEDORBITS_SHELL_DEBUG
export MEDORBITS_SHELL_TRACE
export MEDORBITS_SHELL_QUIET
export MEDORBITS_SHELL_COLOR
export MEDORBITS_SHELL_OUTPUT_FORMAT
export MEDORBITS_SHELL_SHOW_BANNER
export MEDORBITS_SHELL_SHOW_VERSION
export MEDORBITS_SHELL_SHOW_TIMING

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

export MEDORBITS_SHELL_LOG_LEVEL
export MEDORBITS_SHELL_LOG_FORMAT
export MEDORBITS_SHELL_LOG_TIMESTAMP
export MEDORBITS_SHELL_LOG_TO_FILE
export MEDORBITS_SHELL_LOG_TO_STDERR
export MEDORBITS_SHELL_LOG_DIRECTORY
export MEDORBITS_SHELL_LOG_FILENAME

export MEDORBITS_SHELL_TEMP_PREFIX
export MEDORBITS_SHELL_TEMP_PRIVATE
export MEDORBITS_SHELL_TEMP_CLEANUP_ON_EXIT

export MEDORBITS_SHELL_COMMAND_TIMEOUT
export MEDORBITS_SHELL_NETWORK_TIMEOUT
export MEDORBITS_SHELL_CONNECT_TIMEOUT
export MEDORBITS_SHELL_MAX_RETRIES
export MEDORBITS_SHELL_RETRY_DELAY

export MEDORBITS_DATABASE_ENGINE
export MEDORBITS_DATABASE_DRIVER
export MEDORBITS_DATABASE_REQUIRE_URL
export MEDORBITS_DATABASE_SSL_MODE
export MEDORBITS_DATABASE_CONNECTION_TIMEOUT
export MEDORBITS_DATABASE_ALLOW_RESET
export MEDORBITS_DATABASE_ALLOW_ROLLBACK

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

export MEDORBITS_DIAGNOSTICS_ENABLED
export MEDORBITS_DIAGNOSTICS_STRICT
export MEDORBITS_DIAGNOSTICS_JSON
export MEDORBITS_HEALTH_CHECK_ENABLED
export MEDORBITS_HEALTH_CHECK_TIMEOUT

export MEDORBITS_SECURITY_AUDIT_ENABLED
export MEDORBITS_SECURITY_AUDIT_LEVEL
export MEDORBITS_SECURITY_AUDIT_OMIT

export MEDORBITS_CI
export MEDORBITS_CI_STRICT
export MEDORBITS_CI_ALLOW_DEPLOYMENT

export MEDORBITS_PYTHON_MIN_VERSION
export MEDORBITS_PYTHON_TEST_COMMAND
export MEDORBITS_PYTHON_LINT_COMMAND
export MEDORBITS_PYTHON_TYPECHECK_COMMAND


# =============================================================================
# 29. LOADER STATUS
# =============================================================================

MEDORBITS_ENV_LOADER_LOADED=true
MEDORBITS_ENV_LOADED_FILE="$MEDORBITS_ENV_SOURCE"

export MEDORBITS_ENV_LOADER_LOADED
export MEDORBITS_ENV_LOADED_FILE

medorbits_env_info \
  "MedOrbits Global 4.1.0 shell environment initialized."

# =============================================================================
# END OF FILE
# =============================================================================
