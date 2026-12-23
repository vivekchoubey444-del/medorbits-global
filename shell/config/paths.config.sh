#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# PATH CONFIGURATION
# File: shell/config/paths.config.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-PATH-CONFIG-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   - Resolve the MedOrbits project root.
#   - Define canonical project and shell paths.
#   - Centralize application, database, security and CI paths.
#   - Provide reusable path validation functions.
#
# SAFETY
#   - Does not create, delete, or modify directories or files.
#   - Does not execute application commands.
#   - Does not load environment files.
#   - Does not expose environment variable values.
# =============================================================================

# -----------------------------------------------------------------------------
# Runtime requirement
# -----------------------------------------------------------------------------

if [ -z "${BASH_VERSION:-}" ]; then
  printf '[ERROR] paths.config.sh requires Bash >= 4.0.\n' >&2
  return 1 2>/dev/null || exit 1
fi

if [ "${BASH_VERSINFO[0]:-0}" -lt 4 ]; then
  printf '[ERROR] Bash >= 4.0 is required.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# Duplicate initialization guard
# -----------------------------------------------------------------------------

if [ "${MEDORBITS_PATHS_CONFIG_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi

# -----------------------------------------------------------------------------
# Internal path resolution
# -----------------------------------------------------------------------------

_medorbits_paths_config_source="${BASH_SOURCE[0]}"

_medorbits_paths_config_dir="$(
  CDPATH= cd -- "$(dirname -- "$_medorbits_paths_config_source")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve paths.config.sh directory.\n' >&2
  return 1 2>/dev/null || exit 1
}

_medorbits_paths_shell_root="$(
  CDPATH= cd -- "$_medorbits_paths_config_dir/.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve MedOrbits shell root.\n' >&2
  return 1 2>/dev/null || exit 1
}

_medorbits_paths_detected_root="$(
  CDPATH= cd -- "$_medorbits_paths_shell_root/.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve MedOrbits project root.\n' >&2
  return 1 2>/dev/null || exit 1
}

# -----------------------------------------------------------------------------
# Project root resolution
# -----------------------------------------------------------------------------

if [ -n "${MEDORBITS_PROJECT_ROOT:-}" ]; then
  _medorbits_paths_requested_root="$MEDORBITS_PROJECT_ROOT"
elif [ -n "${PROJECT_ROOT:-}" ]; then
  _medorbits_paths_requested_root="$PROJECT_ROOT"
else
  _medorbits_paths_requested_root="$_medorbits_paths_detected_root"
fi

if [ ! -d "$_medorbits_paths_requested_root" ]; then
  printf '[ERROR] Project root does not exist or is not a directory: %s\n' \
    "$_medorbits_paths_requested_root" >&2
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_PROJECT_ROOT="$(
  CDPATH= cd -- "$_medorbits_paths_requested_root" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to canonicalize project root.\n' >&2
  return 1 2>/dev/null || exit 1
}

MEDORBITS_ROOT="$MEDORBITS_PROJECT_ROOT"
MEDORBITS_SHELL_ROOT="$MEDORBITS_ROOT/shell"

# Ensure the selected root matches the location of this configuration file.
if [ "$MEDORBITS_SHELL_ROOT" != "$_medorbits_paths_shell_root" ]; then
  printf '[ERROR] Project root does not match the configuration file location.\n' >&2
  printf '  Selected root: %s\n' "$MEDORBITS_ROOT" >&2
  printf '  Config root:   %s\n' "$_medorbits_paths_shell_root" >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# Project metadata
# -----------------------------------------------------------------------------

MEDORBITS_PROJECT_NAME="MedOrbits Global"
MEDORBITS_PROJECT_VERSION="4.1.0"
MEDORBITS_SHELL_PACKAGE_NAME="@medorbits/shell"
MEDORBITS_SHELL_PACKAGE_VERSION="4.1.0"
MEDORBITS_LICENSE="UNLICENSED"
MEDORBITS_SHELL_RUNTIME="bash"
MEDORBITS_SHELL_MIN_VERSION="4.0"

# -----------------------------------------------------------------------------
# Core shell directories
# -----------------------------------------------------------------------------

MEDORBITS_SHELL_BIN="$MEDORBITS_SHELL_ROOT/bin"
MEDORBITS_SHELL_COMMANDS="$MEDORBITS_SHELL_ROOT/commands"
MEDORBITS_SHELL_CONFIG="$MEDORBITS_SHELL_ROOT/config"
MEDORBITS_SHELL_TESTS="$MEDORBITS_SHELL_ROOT/tests"
MEDORBITS_SHELL_LIB="$MEDORBITS_SHELL_ROOT/lib"

# -----------------------------------------------------------------------------
# CLI executables
# -----------------------------------------------------------------------------

MEDORBITS_CLI="$MEDORBITS_SHELL_BIN/medorbits"
MEDORBITS_ADMIN_CLI="$MEDORBITS_SHELL_BIN/medorbits-admin"
MEDORBITS_DEV_CLI="$MEDORBITS_SHELL_BIN/medorbits-dev"

# -----------------------------------------------------------------------------
# Shell command files
# -----------------------------------------------------------------------------

MEDORBITS_DATABASE_COMMAND="$MEDORBITS_SHELL_COMMANDS/database.sh"
MEDORBITS_DIAGNOSTICS_COMMAND="$MEDORBITS_SHELL_COMMANDS/diagnostics.sh"
MEDORBITS_HEALTH_CHECK_COMMAND="$MEDORBITS_SHELL_COMMANDS/health-check.sh"
MEDORBITS_MAINTENANCE_COMMAND="$MEDORBITS_SHELL_COMMANDS/maintenance.sh"
MEDORBITS_MIGRATIONS_COMMAND="$MEDORBITS_SHELL_COMMANDS/migrations.sh"
MEDORBITS_SECURITY_CHECK_COMMAND="$MEDORBITS_SHELL_COMMANDS/security-check.sh"

# -----------------------------------------------------------------------------
# Shell configuration files
# -----------------------------------------------------------------------------

MEDORBITS_COMMANDS_CONFIG="$MEDORBITS_SHELL_CONFIG/commands.config.sh"
MEDORBITS_PATHS_CONFIG="$MEDORBITS_SHELL_CONFIG/paths.config.sh"

# -----------------------------------------------------------------------------
# Shell test files
# -----------------------------------------------------------------------------

MEDORBITS_COMMANDS_TEST="$MEDORBITS_SHELL_TESTS/commands.test.sh"
MEDORBITS_ENVIRONMENT_TEST="$MEDORBITS_SHELL_TESTS/environment.test.sh"
MEDORBITS_FUNCTIONS_TEST="$MEDORBITS_SHELL_TESTS/functions.test.sh"
MEDORBITS_SCRIPTS_TEST="$MEDORBITS_SHELL_TESTS/scripts.test.sh"
MEDORBITS_DATABASE_TEST="$MEDORBITS_SHELL_TESTS/database.test.sh"

# -----------------------------------------------------------------------------
# Root configuration files
# -----------------------------------------------------------------------------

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

# -----------------------------------------------------------------------------
# Application entry points
# -----------------------------------------------------------------------------

MEDORBITS_SERVER="$MEDORBITS_ROOT/server.js"
MEDORBITS_APP_ENTRY="$MEDORBITS_ROOT/src/app.js"
MEDORBITS_INDEX="$MEDORBITS_ROOT/index.html"

# -----------------------------------------------------------------------------
# Application configuration and source
# -----------------------------------------------------------------------------

MEDORBITS_SRC_DIR="$MEDORBITS_ROOT/src"
MEDORBITS_CONFIG_DIR="$MEDORBITS_SRC_DIR/config"
MEDORBITS_DATABASE_CONFIG_DIR="$MEDORBITS_CONFIG_DIR/database"
MEDORBITS_DATABASE_MODULE_DIR="$MEDORBITS_SRC_DIR/database"

MEDORBITS_DATABASE_MODULE="$MEDORBITS_DATABASE_MODULE_DIR/database.js"

# -----------------------------------------------------------------------------
# Canonical database paths
# -----------------------------------------------------------------------------

MEDORBITS_DATABASE_CLIENT="postgres"
MEDORBITS_DATABASE_DRIVER="pg"

MEDORBITS_DATABASE_URL_ENV="DATABASE_URL"
MEDORBITS_DATABASE_CLIENT_ENV="DATABASE_CLIENT"

MEDORBITS_DATABASE_HEALTH_CONFIG="$MEDORBITS_DATABASE_CONFIG_DIR/health-check.config.json"
MEDORBITS_DATABASE_MIGRATIONS_CONFIG="$MEDORBITS_DATABASE_CONFIG_DIR/migrations.config.json"
MEDORBITS_DATABASE_POOL_CONFIG="$MEDORBITS_DATABASE_CONFIG_DIR/pool.config.json"
MEDORBITS_DATABASE_RETENTION_CONFIG="$MEDORBITS_DATABASE_CONFIG_DIR/retention.config.json"
MEDORBITS_DATABASE_SEEDS_CONFIG="$MEDORBITS_DATABASE_CONFIG_DIR/seeds.config.json"
MEDORBITS_DATABASE_SSL_CONFIG="$MEDORBITS_DATABASE_CONFIG_DIR/ssl.config.json"
MEDORBITS_DATABASE_TRANSACTIONS_CONFIG="$MEDORBITS_DATABASE_CONFIG_DIR/transactions.config.json"

# Database migration and seed locations are optional until implemented.
MEDORBITS_DATABASE_ROOT="$MEDORBITS_ROOT/database"
MEDORBITS_DATABASE_MIGRATIONS="$MEDORBITS_DATABASE_ROOT/migrations"
MEDORBITS_DATABASE_SEEDS="$MEDORBITS_DATABASE_ROOT/seeds"
MEDORBITS_DATABASE_SCHEMA="$MEDORBITS_DATABASE_ROOT/schema"

MEDORBITS_DB_LEGACY_ROOT="$MEDORBITS_ROOT/db"
MEDORBITS_DB_LEGACY_MIGRATIONS="$MEDORBITS_DB_LEGACY_ROOT/migrations"
MEDORBITS_DB_LEGACY_SEEDS="$MEDORBITS_DB_LEGACY_ROOT/seeds"

# -----------------------------------------------------------------------------
# Application assets
# -----------------------------------------------------------------------------

MEDORBITS_PUBLIC_DIR="$MEDORBITS_ROOT/public"
MEDORBITS_ASSETS_DIR="$MEDORBITS_ROOT/assets"
MEDORBITS_ICONS_DIR="$MEDORBITS_ASSETS_DIR/icons"
MEDORBITS_IMAGES_DIR="$MEDORBITS_ASSETS_DIR/images"
MEDORBITS_FONTS_DIR="$MEDORBITS_ASSETS_DIR/fonts"
MEDORBITS_DOCUMENTS_DIR="$MEDORBITS_ASSETS_DIR/documents"

# -----------------------------------------------------------------------------
# PWA files
# -----------------------------------------------------------------------------

MEDORBITS_PWA_MANIFEST="$MEDORBITS_ROOT/manifest.json"
MEDORBITS_SERVICE_WORKER="$MEDORBITS_ROOT/service-worker.js"
MEDORBITS_PWA_REGISTER="$MEDORBITS_ROOT/pwa-register.js"
MEDORBITS_OFFLINE_PAGE="$MEDORBITS_ROOT/offline.html"

# -----------------------------------------------------------------------------
# Data registry
# -----------------------------------------------------------------------------

MEDORBITS_DATA_DIR="$MEDORBITS_ROOT/data"
MEDORBITS_DATA_MANIFEST="$MEDORBITS_DATA_DIR/manifest.json"
MEDORBITS_DATA_SCHEMAS="$MEDORBITS_DATA_DIR/schemas"
MEDORBITS_DATA_REFERENCE="$MEDORBITS_DATA_DIR/reference"
MEDORBITS_DATA_SOURCES="$MEDORBITS_DATA_DIR/sources"
MEDORBITS_DATA_ARCHIVE="$MEDORBITS_DATA_DIR/archive"

# -----------------------------------------------------------------------------
# Logging and reporting
# -----------------------------------------------------------------------------

MEDORBITS_LOG_DIR="$MEDORBITS_ROOT/logs"
MEDORBITS_REPORT_DIR="$MEDORBITS_ROOT/.reports"
MEDORBITS_AUDIT_REPORT_DIR="$MEDORBITS_REPORT_DIR/security"
MEDORBITS_DIAGNOSTIC_REPORT_DIR="$MEDORBITS_REPORT_DIR/diagnostics"
MEDORBITS_MAINTENANCE_REPORT_DIR="$MEDORBITS_REPORT_DIR/maintenance"
MEDORBITS_TEST_REPORT_DIR="$MEDORBITS_REPORT_DIR/tests"

MEDORBITS_TEMP_ROOT="${TMPDIR:-/tmp}"

# -----------------------------------------------------------------------------
# Build and cache directories
# -----------------------------------------------------------------------------

MEDORBITS_BUILD_DIR="$MEDORBITS_ROOT/build"
MEDORBITS_DIST_DIR="$MEDORBITS_ROOT/dist"
MEDORBITS_COVERAGE_DIR="$MEDORBITS_ROOT/coverage"

MEDORBITS_NODE_MODULES="$MEDORBITS_ROOT/node_modules"
MEDORBITS_NODE_CACHE="$MEDORBITS_NODE_MODULES/.cache"
MEDORBITS_PYTHON_CACHE="$MEDORBITS_ROOT/.pytest_cache"
MEDORBITS_RUFF_CACHE="$MEDORBITS_ROOT/.ruff_cache"
MEDORBITS_MYPY_CACHE="$MEDORBITS_ROOT/.mypy_cache"

# -----------------------------------------------------------------------------
# Security-sensitive directories
# -----------------------------------------------------------------------------

MEDORBITS_STORAGE_DIR="$MEDORBITS_ROOT/storage"
MEDORBITS_UPLOADS_DIR="$MEDORBITS_ROOT/uploads"
MEDORBITS_PRIVATE_DOCUMENTS_DIR="$MEDORBITS_STORAGE_DIR/private"

# -----------------------------------------------------------------------------
# CI/CD configuration
# -----------------------------------------------------------------------------

MEDORBITS_GITHUB_DIR="$MEDORBITS_ROOT/.github"
MEDORBITS_WORKFLOWS_DIR="$MEDORBITS_GITHUB_DIR/workflows"
MEDORBITS_ISSUE_TEMPLATE_DIR="$MEDORBITS_GITHUB_DIR/ISSUE_TEMPLATE"
MEDORBITS_DEPENDABOT_CONFIG="$MEDORBITS_GITHUB_DIR/dependabot.yml"
MEDORBITS_CODEOWNERS_FILE="$MEDORBITS_GITHUB_DIR/CODEOWNERS"

# -----------------------------------------------------------------------------
# Path validation functions
# -----------------------------------------------------------------------------

medorbits_path_exists() {
  [ "$#" -eq 1 ] || {
    printf '[ERROR] Usage: medorbits_path_exists PATH\n' >&2
    return 2
  }

  [ -e "$1" ] || [ -L "$1" ]
}

medorbits_path_is_file() {
  [ "$#" -eq 1 ] || return 2
  [ -f "$1" ] && [ ! -L "$1" ]
}

medorbits_path_is_directory() {
  [ "$#" -eq 1 ] || return 2
  [ -d "$1" ] && [ ! -L "$1" ]
}

medorbits_path_require_file() {
  [ "$#" -eq 1 ] || {
    printf '[ERROR] Usage: medorbits_path_require_file PATH\n' >&2
    return 2
  }

  if ! medorbits_path_is_file "$1"; then
    printf '[ERROR] Required regular file missing or invalid: %s\n' "$1" >&2
    return 1
  fi
}

medorbits_path_require_directory() {
  [ "$#" -eq 1 ] || {
    printf '[ERROR] Usage: medorbits_path_require_directory PATH\n' >&2
    return 2
  }

  if ! medorbits_path_is_directory "$1"; then
    printf '[ERROR] Required directory missing or invalid: %s\n' "$1" >&2
    return 1
  fi
}

medorbits_path_require_within_project() {
  [ "$#" -eq 1 ] || {
    printf '[ERROR] Usage: medorbits_path_require_within_project PATH\n' >&2
    return 2
  }

  local target_path="$1"
  local canonical_parent
  local target_parent
  local target_name

  case "$target_path" in
    "$MEDORBITS_ROOT"|"$MEDORBITS_ROOT"/*)
      ;;
    *)
      printf '[ERROR] Path is outside the MedOrbits project root: %s\n' \
        "$target_path" >&2
      return 1
      ;;
  esac

  # Reject traversal components even when the target does not yet exist.
  case "/$target_path/" in
    */../*)
      printf '[ERROR] Parent traversal is not allowed: %s\n' "$target_path" >&2
      return 1
      ;;
  esac

  if [ -e "$target_path" ] || [ -L "$target_path" ]; then
    local canonical_target

    canonical_target="$(
      CDPATH= cd -- "$(dirname -- "$target_path")" 2>/dev/null &&
      printf '%s/%s\n' "$(pwd -P)" "$(basename -- "$target_path")"
    )" || {
      printf '[ERROR] Unable to resolve target path: %s\n' "$target_path" >&2
      return 1
    }

    case "$canonical_target" in
      "$MEDORBITS_ROOT"/*)
        return 0
        ;;
      *)
        printf '[ERROR] Resolved path escapes the project root: %s\n' \
          "$target_path" >&2
        return 1
        ;;
    esac
  fi

  target_parent="$(dirname -- "$target_path")"
  target_name="$(basename -- "$target_path")"

  canonical_parent="$(
    CDPATH= cd -- "$target_parent" 2>/dev/null && pwd -P
  )" || {
    printf '[ERROR] Parent directory does not exist: %s\n' "$target_parent" >&2
    return 1
  }

  case "$canonical_parent/$target_name" in
    "$MEDORBITS_ROOT"/*)
      return 0
      ;;
    *)
      printf '[ERROR] Resolved path escapes the project root: %s\n' \
        "$target_path" >&2
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# Standard path validation
# -----------------------------------------------------------------------------

medorbits_paths_validate_core() {
  local path_errors=0
  local required_path

  for required_path in \
    "$MEDORBITS_ROOT" \
    "$MEDORBITS_SHELL_ROOT" \
    "$MEDORBITS_SHELL_BIN" \
    "$MEDORBITS_SHELL_COMMANDS" \
    "$MEDORBITS_SHELL_CONFIG" \
    "$MEDORBITS_SHELL_TESTS"
  do
    if [ -d "$required_path" ]; then
      :
    else
      printf '[ERROR] Required directory missing: %s\n' \
        "$required_path" >&2
      path_errors=$((path_errors + 1))
    fi
  done

  for required_path in \
    "$MEDORBITS_PACKAGE_JSON" \
    "$MEDORBITS_PACKAGE_LOCK"
  do
    if [ -f "$required_path" ]; then
      :
    else
      printf '[ERROR] Required file missing: %s\n' \
        "$required_path" >&2
      path_errors=$((path_errors + 1))
    fi
  done

  [ "$path_errors" -eq 0 ]
}

# -----------------------------------------------------------------------------
# Optional application path validation
# -----------------------------------------------------------------------------

medorbits_paths_validate_database() {
  local path_errors=0
  local required_path

  for required_path in \
    "$MEDORBITS_DATABASE_CONFIG_DIR" \
    "$MEDORBITS_DATABASE_MODULE_DIR"
  do
    if [ -d "$required_path" ]; then
      :
    else
      printf '[ERROR] Database path missing: %s\n' "$required_path" >&2
      path_errors=$((path_errors + 1))
    fi
  done

  [ "$path_errors" -eq 0 ]
}

medorbits_paths_validate_cli() {
  local path_errors=0
  local required_cli

  for required_cli in \
    "$MEDORBITS_CLI" \
    "$MEDORBITS_ADMIN_CLI" \
    "$MEDORBITS_DEV_CLI"
  do
    if [ -f "$required_cli" ] && [ -x "$required_cli" ]; then
      :
    else
      printf '[ERROR] CLI missing or not executable: %s\n' \
        "$required_cli" >&2
      path_errors=$((path_errors + 1))
    fi
  done

  [ "$path_errors" -eq 0 ]
}

# -----------------------------------------------------------------------------
# Path summary
# -----------------------------------------------------------------------------

medorbits_paths_summary() {
  printf 'Project: %s\n' "$MEDORBITS_PROJECT_NAME"
  printf 'Version: %s\n' "$MEDORBITS_PROJECT_VERSION"
  printf 'Project root: %s\n' "$MEDORBITS_ROOT"
  printf 'Shell root: %s\n' "$MEDORBITS_SHELL_ROOT"
  printf 'CLI directory: %s\n' "$MEDORBITS_SHELL_BIN"
  printf 'Commands directory: %s\n' "$MEDORBITS_SHELL_COMMANDS"
  printf 'Configuration directory: %s\n' "$MEDORBITS_SHELL_CONFIG"
  printf 'Tests directory: %s\n' "$MEDORBITS_SHELL_TESTS"
  printf 'Database configuration: %s\n' "$MEDORBITS_DATABASE_CONFIG_DIR"
  printf 'Database module: %s\n' "$MEDORBITS_DATABASE_MODULE"
  printf 'Data registry: %s\n' "$MEDORBITS_DATA_DIR"
  printf 'Reports directory: %s\n' "$MEDORBITS_REPORT_DIR"
  printf 'Logs directory: %s\n' "$MEDORBITS_LOG_DIR"
}

# -----------------------------------------------------------------------------
# Export public path variables
# -----------------------------------------------------------------------------

export MEDORBITS_PROJECT_ROOT
export MEDORBITS_ROOT
export MEDORBITS_PROJECT_NAME
export MEDORBITS_PROJECT_VERSION
export MEDORBITS_LICENSE

export MEDORBITS_SHELL_ROOT
export MEDORBITS_SHELL_BIN
export MEDORBITS_SHELL_COMMANDS
export MEDORBITS_SHELL_CONFIG
export MEDORBITS_SHELL_TESTS
export MEDORBITS_SHELL_LIB

export MEDORBITS_CLI
export MEDORBITS_ADMIN_CLI
export MEDORBITS_DEV_CLI

export MEDORBITS_SERVER
export MEDORBITS_PACKAGE_JSON
export MEDORBITS_PACKAGE_LOCK
export MEDORBITS_PROJECT_MANIFEST

export MEDORBITS_SRC_DIR
export MEDORBITS_CONFIG_DIR
export MEDORBITS_DATABASE_CONFIG_DIR
export MEDORBITS_DATABASE_MODULE_DIR
export MEDORBITS_DATABASE_MODULE
export MEDORBITS_DATABASE_CLIENT
export MEDORBITS_DATABASE_DRIVER

export MEDORBITS_DATA_DIR
export MEDORBITS_DATA_MANIFEST
export MEDORBITS_DATA_SCHEMAS
export MEDORBITS_DATA_REFERENCE
export MEDORBITS_DATA_SOURCES
export MEDORBITS_DATA_ARCHIVE

export MEDORBITS_LOG_DIR
export MEDORBITS_REPORT_DIR
export MEDORBITS_TEST_REPORT_DIR
export MEDORBITS_TEMP_ROOT

# -----------------------------------------------------------------------------
# Initialization complete
# -----------------------------------------------------------------------------

unset _medorbits_paths_config_source
unset _medorbits_paths_config_dir
unset _medorbits_paths_shell_root
unset _medorbits_paths_detected_root
unset _medorbits_paths_requested_root

MEDORBITS_PATHS_CONFIG_LOADED="true"
export MEDORBITS_PATHS_CONFIG_LOADED
