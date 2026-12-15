#!/usr/bin/env sh
# =============================================================================
# MEDORBITS SHELL COMMAND CONFIGURATION
# File: shell/config/commands.config.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
# =============================================================================

# Prevent duplicate initialization.
if [ "${MEDORBITS_COMMANDS_CONFIG_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi

MEDORBITS_COMMANDS_CONFIG_LOADED="true"

# =============================================================================
# PROJECT IDENTITY
# =============================================================================

MEDORBITS_CLI_NAME="medorbits"
MEDORBITS_CLI_VERSION="1.0.0"
MEDORBITS_PROJECT_NAME="MedOrbits"
MEDORBITS_PROJECT_VERSION="3.0.8"

# Resolve configuration directory.
MEDORBITS_COMMANDS_CONFIG_DIR="$(
  CDPATH= cd -- "$(dirname -- "$0")" && pwd -P
)"

# Resolve shell directory.
MEDORBITS_SHELL_ROOT="$(
  CDPATH= cd -- "$MEDORBITS_COMMANDS_CONFIG_DIR/.." && pwd -P
)"

# Resolve project root.
MEDORBITS_PROJECT_ROOT="$(
  CDPATH= cd -- "$MEDORBITS_SHELL_ROOT/.." && pwd -P
)"

# =============================================================================
# RUNTIME REQUIREMENTS
# =============================================================================

MEDORBITS_MIN_NODE_MAJOR=22
MEDORBITS_MIN_NODE_MINOR=13

MEDORBITS_MIN_NPM_MAJOR=10
MEDORBITS_MIN_NPM_MINOR=8

MEDORBITS_MIN_PYTHON_MAJOR=3
MEDORBITS_MIN_PYTHON_MINOR=12

MEDORBITS_REQUIRED_SHELL="sh"

# =============================================================================
# DIRECTORY CONFIGURATION
# =============================================================================

MEDORBITS_BIN_DIR="$MEDORBITS_SHELL_ROOT/bin"
MEDORBITS_COMMANDS_DIR="$MEDORBITS_SHELL_ROOT/commands"
MEDORBITS_CONFIG_DIR="$MEDORBITS_SHELL_ROOT/config"
MEDORBITS_TESTS_DIR="$MEDORBITS_SHELL_ROOT/tests"
MEDORBITS_LIB_DIR="$MEDORBITS_SHELL_ROOT/lib"

MEDORBITS_LOG_DIR="$MEDORBITS_PROJECT_ROOT/logs"
MEDORBITS_REPORT_DIR="$MEDORBITS_PROJECT_ROOT/.reports"
MEDORBITS_TEMP_DIR="${TMPDIR:-/tmp}"

# =============================================================================
# PROJECT FILES
# =============================================================================

MEDORBITS_PACKAGE_FILE="$MEDORBITS_PROJECT_ROOT/package.json"
MEDORBITS_LOCK_FILE="$MEDORBITS_PROJECT_ROOT/package-lock.json"
MEDORBITS_MANIFEST_FILE="$MEDORBITS_PROJECT_ROOT/project.manifest.json"
MEDORBITS_SERVER_FILE="$MEDORBITS_PROJECT_ROOT/server.js"

MEDORBITS_ENV_FILE="$MEDORBITS_PROJECT_ROOT/.env"
MEDORBITS_ENV_EXAMPLE="$MEDORBITS_PROJECT_ROOT/.env.example"
MEDORBITS_TEST_ENV_FILE="$MEDORBITS_PROJECT_ROOT/.env.test"
MEDORBITS_TEST_ENV_EXAMPLE="$MEDORBITS_PROJECT_ROOT/.env.test.example"

# =============================================================================
# CLI ENTRY POINTS
# =============================================================================

MEDORBITS_MAIN_CLI="$MEDORBITS_BIN_DIR/medorbits"
MEDORBITS_ADMIN_CLI="$MEDORBITS_BIN_DIR/medorbits-admin"
MEDORBITS_DEV_CLI="$MEDORBITS_BIN_DIR/medorbits-dev"

# =============================================================================
# COMMAND FILES
# =============================================================================

MEDORBITS_DATABASE_COMMAND="$MEDORBITS_COMMANDS_DIR/database.sh"
MEDORBITS_DIAGNOSTICS_COMMAND="$MEDORBITS_COMMANDS_DIR/diagnostics.sh"
MEDORBITS_HEALTH_COMMAND="$MEDORBITS_COMMANDS_DIR/health-check.sh"
MEDORBITS_MAINTENANCE_COMMAND="$MEDORBITS_COMMANDS_DIR/maintenance.sh"
MEDORBITS_MIGRATIONS_COMMAND="$MEDORBITS_COMMANDS_DIR/migrations.sh"
MEDORBITS_SECURITY_COMMAND="$MEDORBITS_COMMANDS_DIR/security-check.sh"

# =============================================================================
# SUPPORTED COMMANDS
# =============================================================================

MEDORBITS_COMMANDS="
start
dev
build
test
validate
status
doctor
health
diagnostics
database
migrations
maintenance
security
logs
version
help
"

# =============================================================================
# DATABASE POLICY
# =============================================================================

MEDORBITS_DATABASE_ENGINE="postgresql"
MEDORBITS_DATABASE_DRIVER="pg"

MEDORBITS_DATABASE_ENV_VAR="DATABASE_URL"

MEDORBITS_DATABASE_MIGRATION_CONFIRMATION_REQUIRED="true"
MEDORBITS_DATABASE_ROLLBACK_CONFIRMATION_REQUIRED="true"
MEDORBITS_DATABASE_SEED_CONFIRMATION_REQUIRED="true"

MEDORBITS_ALLOW_DATABASE_RESET="false"
MEDORBITS_ALLOW_UNREVIEWED_MIGRATIONS="false"

# =============================================================================
# SECURITY POLICY
# =============================================================================

MEDORBITS_REQUIRE_SECURE_ENV_PERMISSIONS="true"
MEDORBITS_ENV_PRIVATE_MODE="600"

MEDORBITS_ALLOW_AUTOMATIC_SECRET_ROTATION="false"
MEDORBITS_ALLOW_AUTOMATIC_DEPENDENCY_UPDATES="false"
MEDORBITS_ALLOW_AUTOMATIC_DEPLOYMENT="false"
MEDORBITS_ALLOW_FORCE_PUSH="false"

MEDORBITS_REQUIRE_MIGRATION_APPROVAL="true"
MEDORBITS_REQUIRE_PRODUCTION_APPROVAL="true"

MEDORBITS_PRODUCTION_APPROVAL_ENV="MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS"

# =============================================================================
# MAINTENANCE POLICY
# =============================================================================

MEDORBITS_CLEANUP_ALLOWED="false"

MEDORBITS_CLEANUP_DIRECTORIES="
.cache
.pytest_cache
.ruff_cache
"

MEDORBITS_CLEANUP_REQUIRES_CONFIRMATION="true"

MEDORBITS_PROTECTED_DIRECTORIES="
.git
.github
node_modules
storage
uploads
logs
database
migrations
"

# =============================================================================
# NETWORK POLICY
# =============================================================================

MEDORBITS_HTTP_CONNECT_TIMEOUT=5
MEDORBITS_HTTP_MAX_TIMEOUT=15

MEDORBITS_HEALTH_URL="${MEDORBITS_HEALTH_URL:-}"

MEDORBITS_ALLOWED_HTTP_SCHEMES="https http"

# =============================================================================
# DIAGNOSTIC POLICY
# =============================================================================

MEDORBITS_DIAGNOSTICS_STRICT_DEFAULT="false"
MEDORBITS_DIAGNOSTICS_JSON_DEFAULT="false"

MEDORBITS_SECURITY_SCAN_ENABLED="true"
MEDORBITS_SECRET_SCAN_ENABLED="true"
MEDORBITS_DEPENDENCY_AUDIT_ENABLED="false"

# =============================================================================
# COMMAND UTILITIES
# =============================================================================

medorbits_config_info() {
  printf '%s CLI %s\n' \
    "$MEDORBITS_PROJECT_NAME" \
    "$MEDORBITS_CLI_VERSION"
}

medorbits_config_require_file() {
  CONFIG_FILE="$1"

  if [ ! -f "$CONFIG_FILE" ]; then
    printf '[ERROR] Required file missing: %s\n' "$CONFIG_FILE" >&2
    return 1
  fi

  return 0
}

medorbits_config_require_command() {
  CONFIG_COMMAND="$1"

  if ! command -v "$CONFIG_COMMAND" >/dev/null 2>&1; then
    printf '[ERROR] Required command unavailable: %s\n' "$CONFIG_COMMAND" >&2
    return 1
  fi

  return 0
}

medorbits_config_require_confirmation() {
  CONFIG_CONFIRMATION="${1:-false}"

  if [ "$CONFIG_CONFIRMATION" != "true" ]; then
    printf '[ERROR] Explicit confirmation is required.\n' >&2
    return 1
  fi

  return 0
}

medorbits_config_is_production() {
  [ "${NODE_ENV:-}" = "production" ]
}

medorbits_config_require_production_approval() {
  if medorbits_config_is_production; then
    if [ "${MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS:-}" != "true" ]; then
      printf '[ERROR] Production migration approval is missing.\n' >&2
      return 1
    fi
  fi

  return 0
}

# =============================================================================
# CONFIGURATION SUMMARY
# =============================================================================

medorbits_config_summary() {
  printf 'Project: %s\n' "$MEDORBITS_PROJECT_NAME"
  printf 'Version: %s\n' "$MEDORBITS_PROJECT_VERSION"
  printf 'CLI version: %s\n' "$MEDORBITS_CLI_VERSION"
  printf 'Shell root: %s\n' "$MEDORBITS_SHELL_ROOT"
  printf 'Project root: %s\n' "$MEDORBITS_PROJECT_ROOT"
  printf 'Database engine: %s\n' "$MEDORBITS_DATABASE_ENGINE"
  printf 'Database driver: %s\n' "$MEDORBITS_DATABASE_DRIVER"
}

# =============================================================================
# CONFIGURATION VALIDATION
# =============================================================================

medorbits_config_validate() {
  CONFIG_ERRORS=0

  for CONFIG_PATH in \
    "$MEDORBITS_PACKAGE_FILE" \
    "$MEDORBITS_LOCK_FILE" \
    "$MEDORBITS_BIN_DIR" \
    "$MEDORBITS_COMMANDS_DIR"
  do
    if [ -e "$CONFIG_PATH" ]; then
      :
    else
      printf '[ERROR] Missing configuration path: %s\n' "$CONFIG_PATH" >&2
      CONFIG_ERRORS=$((CONFIG_ERRORS + 1))
    fi
  done

  if [ "$CONFIG_ERRORS" -gt 0 ]; then
    return 1
  fi

  return 0
}

# =============================================================================
# CONFIGURATION EXPORT
# =============================================================================

export MEDORBITS_CLI_NAME
export MEDORBITS_CLI_VERSION
export MEDORBITS_PROJECT_NAME
export MEDORBITS_PROJECT_VERSION
export MEDORBITS_PROJECT_ROOT
export MEDORBITS_SHELL_ROOT
export MEDORBITS_DATABASE_ENGINE
export MEDORBITS_DATABASE_DRIVER
export MEDORBITS_DATABASE_ENV_VAR

# =============================================================================
# INITIALIZATION COMPLETE
# =============================================================================
