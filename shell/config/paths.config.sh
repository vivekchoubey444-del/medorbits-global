#!/usr/bin/env sh
# =============================================================================
# MEDORBITS PATH CONFIGURATION
# File: shell/config/paths.config.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
# =============================================================================

# Prevent duplicate initialization.
if [ "${MEDORBITS_PATHS_CONFIG_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi

# =============================================================================
# PROJECT ROOT RESOLUTION
# =============================================================================

# Preferred: caller provides an established project root.
if [ -n "${MEDORBITS_PROJECT_ROOT:-}" ] &&
  [ -d "${MEDORBITS_PROJECT_ROOT}" ]; then
  MEDORBITS_PROJECT_ROOT="$(
    CDPATH= cd -- "$MEDORBITS_PROJECT_ROOT" && pwd -P
  )"

elif [ -n "${PROJECT_ROOT:-}" ] &&
  [ -d "${PROJECT_ROOT}" ]; then
  MEDORBITS_PROJECT_ROOT="$(
    CDPATH= cd -- "$PROJECT_ROOT" && pwd -P
  )"

else
  printf '[ERROR] MEDORBITS_PROJECT_ROOT must be set before sourcing paths.config.sh.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# =============================================================================
# CORE PROJECT DIRECTORIES
# =============================================================================

MEDORBITS_ROOT="$MEDORBITS_PROJECT_ROOT"
MEDORBITS_SHELL_ROOT="$MEDORBITS_ROOT/shell"

MEDORBITS_SHELL_BIN="$MEDORBITS_SHELL_ROOT/bin"
MEDORBITS_SHELL_COMMANDS="$MEDORBITS_SHELL_ROOT/commands"
MEDORBITS_SHELL_CONFIG="$MEDORBITS_SHELL_ROOT/config"
MEDORBITS_SHELL_TESTS="$MEDORBITS_SHELL_ROOT/tests"
MEDORBITS_SHELL_LIB="$MEDORBITS_SHELL_ROOT/lib"

# =============================================================================
# CLI EXECUTABLES
# =============================================================================

MEDORBITS_CLI="$MEDORBITS_SHELL_BIN/medorbits"
MEDORBITS_ADMIN_CLI="$MEDORBITS_SHELL_BIN/medorbits-admin"
MEDORBITS_DEV_CLI="$MEDORBITS_SHELL_BIN/medorbits-dev"

# =============================================================================
# SHELL COMMAND FILES
# =============================================================================

MEDORBITS_DATABASE_COMMAND="$MEDORBITS_SHELL_COMMANDS/database.sh"
MEDORBITS_DIAGNOSTICS_COMMAND="$MEDORBITS_SHELL_COMMANDS/diagnostics.sh"
MEDORBITS_HEALTH_CHECK_COMMAND="$MEDORBITS_SHELL_COMMANDS/health-check.sh"
MEDORBITS_MAINTENANCE_COMMAND="$MEDORBITS_SHELL_COMMANDS/maintenance.sh"
MEDORBITS_MIGRATIONS_COMMAND="$MEDORBITS_SHELL_COMMANDS/migrations.sh"
MEDORBITS_SECURITY_CHECK_COMMAND="$MEDORBITS_SHELL_COMMANDS/security-check.sh"

# =============================================================================
# SHELL CONFIGURATION FILES
# =============================================================================

MEDORBITS_COMMANDS_CONFIG="$MEDORBITS_SHELL_CONFIG/commands.config.sh"
MEDORBITS_PATHS_CONFIG="$MEDORBITS_SHELL_CONFIG/paths.config.sh"

# =============================================================================
# SHELL TEST FILES
# =============================================================================

MEDORBITS_COMMANDS_TEST="$MEDORBITS_SHELL_TESTS/commands.test.sh"
MEDORBITS_ENVIRONMENT_TEST="$MEDORBITS_SHELL_TESTS/environment.test.sh"
MEDORBITS_FUNCTIONS_TEST="$MEDORBITS_SHELL_TESTS/functions.test.sh"
MEDORBITS_SCRIPTS_TEST="$MEDORBITS_SHELL_TESTS/scripts.test.sh"

# =============================================================================
# ROOT CONFIGURATION FILES
# =============================================================================

MEDORBITS_PACKAGE_JSON="$MEDORBITS_ROOT/package.json"
MEDORBITS_PACKAGE_LOCK="$MEDORBITS_ROOT/package-lock.json"
MEDORBITS_PROJECT_MANIFEST="$MEDORBITS_ROOT/project.manifest.json"

MEDORBITS_ENV_FILE="$MEDORBITS_ROOT/.env"
MEDORBITS_ENV_EXAMPLE="$MEDORBITS_ROOT/.env.example"
MEDORBITS_TEST_ENV_FILE="$MEDORBITS_ROOT/.env.test"
MEDORBITS_TEST_ENV_EXAMPLE="$MEDORBITS_ROOT/.env.test.example"

MEDORBITS_GITIGNORE="$MEDORBITS_ROOT/.gitignore"
MEDORBITS_GIT_ATTRIBUTES="$MEDORBITS_ROOT/.gitattributes"
MEDORBITS_NVMRC="$MEDORBITS_ROOT/.nvmrc"

# =============================================================================
# APPLICATION ENTRY POINTS
# =============================================================================

MEDORBITS_SERVER="$MEDORBITS_ROOT/server.js"
MEDORBITS_APP_ENTRY="$MEDORBITS_ROOT/src/app.js"
MEDORBITS_INDEX="$MEDORBITS_ROOT/index.html"

# =============================================================================
# DATABASE DIRECTORIES
# =============================================================================

MEDORBITS_DATABASE_ROOT="$MEDORBITS_ROOT/database"
MEDORBITS_DATABASE_MIGRATIONS="$MEDORBITS_DATABASE_ROOT/migrations"
MEDORBITS_DATABASE_SEEDS="$MEDORBITS_DATABASE_ROOT/seeds"
MEDORBITS_DATABASE_SCHEMA="$MEDORBITS_DATABASE_ROOT/schema"

MEDORBITS_DB_LEGACY_MIGRATIONS="$MEDORBITS_ROOT/db/migrations"
MEDORBITS_DB_LEGACY_SEEDS="$MEDORBITS_ROOT/db/seeds"

# =============================================================================
# APPLICATION ASSETS
# =============================================================================

MEDORBITS_PUBLIC_DIR="$MEDORBITS_ROOT/public"
MEDORBITS_ASSETS_DIR="$MEDORBITS_ROOT/assets"
MEDORBITS_ICONS_DIR="$MEDORBITS_ASSETS_DIR/icons"
MEDORBITS_IMAGES_DIR="$MEDORBITS_ASSETS_DIR/images"
MEDORBITS_FONTS_DIR="$MEDORBITS_ASSETS_DIR/fonts"
MEDORBITS_DOCUMENTS_DIR="$MEDORBITS_ASSETS_DIR/documents"

# =============================================================================
# PWA FILES
# =============================================================================

MEDORBITS_PWA_MANIFEST="$MEDORBITS_ROOT/manifest.json"
MEDORBITS_SERVICE_WORKER="$MEDORBITS_ROOT/service-worker.js"
MEDORBITS_PWA_REGISTER="$MEDORBITS_ROOT/pwa-register.js"
MEDORBITS_OFFLINE_PAGE="$MEDORBITS_ROOT/offline.html"

# =============================================================================
# LOGGING AND REPORTING
# =============================================================================

MEDORBITS_LOG_DIR="$MEDORBITS_ROOT/logs"
MEDORBITS_REPORT_DIR="$MEDORBITS_ROOT/.reports"
MEDORBITS_AUDIT_REPORT_DIR="$MEDORBITS_REPORT_DIR/security"
MEDORBITS_DIAGNOSTIC_REPORT_DIR="$MEDORBITS_REPORT_DIR/diagnostics"
MEDORBITS_MAINTENANCE_REPORT_DIR="$MEDORBITS_REPORT_DIR/maintenance"

MEDORBITS_TEMP_ROOT="${TMPDIR:-/tmp}"

# =============================================================================
# BUILD AND CACHE DIRECTORIES
# =============================================================================

MEDORBITS_BUILD_DIR="$MEDORBITS_ROOT/build"
MEDORBITS_DIST_DIR="$MEDORBITS_ROOT/dist"
MEDORBITS_COVERAGE_DIR="$MEDORBITS_ROOT/coverage"

MEDORBITS_NODE_CACHE="$MEDORBITS_ROOT/node_modules/.cache"
MEDORBITS_PYTHON_CACHE="$MEDORBITS_ROOT/.pytest_cache"
MEDORBITS_RUFF_CACHE="$MEDORBITS_ROOT/.ruff_cache"
MEDORBITS_MYPY_CACHE="$MEDORBITS_ROOT/.mypy_cache"

# =============================================================================
# SECURITY-SENSITIVE DIRECTORIES
# =============================================================================

MEDORBITS_STORAGE_DIR="$MEDORBITS_ROOT/storage"
MEDORBITS_UPLOADS_DIR="$MEDORBITS_ROOT/uploads"
MEDORBITS_PRIVATE_DOCUMENTS_DIR="$MEDORBITS_STORAGE_DIR/private"

# =============================================================================
# CI/CD CONFIGURATION
# =============================================================================

MEDORBITS_GITHUB_DIR="$MEDORBITS_ROOT/.github"
MEDORBITS_WORKFLOWS_DIR="$MEDORBITS_GITHUB_DIR/workflows"
MEDORBITS_ISSUE_TEMPLATE_DIR="$MEDORBITS_GITHUB_DIR/ISSUE_TEMPLATE"
MEDORBITS_DEPENDABOT_CONFIG="$MEDORBITS_GITHUB_DIR/dependabot.yml"
MEDORBITS_CODEOWNERS_FILE="$MEDORBITS_GITHUB_DIR/CODEOWNERS"

# =============================================================================
# PATH VALIDATION FUNCTIONS
# =============================================================================

medorbits_path_exists() {
  [ -e "$1" ] || [ -L "$1" ]
}

medorbits_path_is_file() {
  [ -f "$1" ] && [ ! -L "$1" ]
}

medorbits_path_is_directory() {
  [ -d "$1" ] && [ ! -L "$1" ]
}

medorbits_path_require_file() {
  if ! medorbits_path_is_file "$1"; then
    printf '[ERROR] Required file missing or invalid: %s\n' "$1" >&2
    return 1
  fi
}

medorbits_path_require_directory() {
  if ! medorbits_path_is_directory "$1"; then
    printf '[ERROR] Required directory missing or invalid: %s\n' "$1" >&2
    return 1
  fi
}

medorbits_path_require_within_project() {
  TARGET_PATH="$1"

  case "$TARGET_PATH" in
    "$MEDORBITS_ROOT"/*)
      return 0
      ;;
    *)
      printf '[ERROR] Path is outside the MedOrbits project root: %s\n' "$TARGET_PATH" >&2
      return 1
      ;;
  esac
}

# =============================================================================
# STANDARD PATH VALIDATION
# =============================================================================

medorbits_paths_validate_core() {
  PATH_ERRORS=0

  for REQUIRED_PATH in \
    "$MEDORBITS_ROOT" \
    "$MEDORBITS_SHELL_ROOT" \
    "$MEDORBITS_SHELL_BIN" \
    "$MEDORBITS_SHELL_COMMANDS" \
    "$MEDORBITS_SHELL_CONFIG" \
    "$MEDORBITS_SHELL_TESTS"
  do
    if [ -d "$REQUIRED_PATH" ]; then
      :
    else
      printf '[ERROR] Required directory missing: %s\n' "$REQUIRED_PATH" >&2
      PATH_ERRORS=$((PATH_ERRORS + 1))
    fi
  done

  for REQUIRED_FILE in \
    "$MEDORBITS_PACKAGE_JSON" \
    "$MEDORBITS_PACKAGE_LOCK"
  do
    if [ -f "$REQUIRED_FILE" ]; then
      :
    else
      printf '[ERROR] Required file missing: %s\n' "$REQUIRED_FILE" >&2
      PATH_ERRORS=$((PATH_ERRORS + 1))
    fi
  done

  [ "$PATH_ERRORS" -eq 0 ]
}

# =============================================================================
# PATH SUMMARY
# =============================================================================

medorbits_paths_summary() {
  printf 'Project root: %s\n' "$MEDORBITS_ROOT"
  printf 'Shell root: %s\n' "$MEDORBITS_SHELL_ROOT"
  printf 'CLI directory: %s\n' "$MEDORBITS_SHELL_BIN"
  printf 'Commands directory: %s\n' "$MEDORBITS_SHELL_COMMANDS"
  printf 'Configuration directory: %s\n' "$MEDORBITS_SHELL_CONFIG"
  printf 'Tests directory: %s\n' "$MEDORBITS_SHELL_TESTS"
  printf 'Database directory: %s\n' "$MEDORBITS_DATABASE_ROOT"
  printf 'Reports directory: %s\n' "$MEDORBITS_REPORT_DIR"
  printf 'Logs directory: %s\n' "$MEDORBITS_LOG_DIR"
}

# =============================================================================
# EXPORT PUBLIC PATH VARIABLES
# =============================================================================

export MEDORBITS_ROOT
export MEDORBITS_PROJECT_ROOT
export MEDORBITS_SHELL_ROOT
export MEDORBITS_SHELL_BIN
export MEDORBITS_SHELL_COMMANDS
export MEDORBITS_SHELL_CONFIG
export MEDORBITS_SHELL_TESTS
export MEDORBITS_SHELL_LIB

# =============================================================================
# INITIALIZATION
# =============================================================================

MEDORBITS_PATHS_CONFIG_LOADED="true"
export MEDORBITS_PATHS_CONFIG_LOADED
