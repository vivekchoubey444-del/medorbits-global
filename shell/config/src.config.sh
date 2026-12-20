#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: /shell/config/src.config.sh
# Purpose: Centralized source directory and runtime configuration
#
# Runtime:
#   Bash >= 4
#
# Usage:
#   source shell/config/src.config.sh
#
# Configuration:
#   - Repository root discovery
#   - Source directory discovery
#   - Application directory paths
#   - Database and configuration paths
#   - Test and script paths
#   - Runtime environment defaults
#   - Directory availability checks
# =============================================================================

# Prevent repeated initialization.
if [[ "${MEDORBITS_SRC_CONFIG_LOADED:-false}" == "true" ]]; then
  return 0
fi

# =============================================================================
# 01. CONFIGURATION IDENTITY
# =============================================================================

readonly MEDORBITS_SRC_CONFIG_VERSION="1.0.0"
readonly MEDORBITS_SRC_CONFIG_FILE="${BASH_SOURCE[0]}"

# =============================================================================
# 02. REPOSITORY ROOT DISCOVERY
# =============================================================================

medorbits_find_repository_root() {
  local current_dir

  current_dir="$(
    cd "$(dirname "${BASH_SOURCE[0]}")/../.." &&
    pwd -P
  )" || return 1

  while [[ "$current_dir" != "/" ]]; do
    if [[ -d "$current_dir/.git" || -f "$current_dir/.git" ]]; then
      printf '%s\n' "$current_dir"
      return 0
    fi

    if [[ -f "$current_dir/package.json" ]] ||
       [[ -d "$current_dir/src" ]] ||
       [[ -d "$current_dir/shell" ]]; then
      printf '%s\n' "$current_dir"
      return 0
    fi

    current_dir="$(dirname "$current_dir")"
  done

  return 1
}

if [[ -z "${MEDORBITS_ROOT:-}" ]]; then
  MEDORBITS_ROOT="$(
    medorbits_find_repository_root
  )" || {
    printf '[ERROR] Unable to locate MedOrbits repository root.\n' >&2
    return 1
  }
fi

MEDORBITS_ROOT="$(cd "$MEDORBITS_ROOT" && pwd -P)"

export MEDORBITS_ROOT

# =============================================================================
# 03. CORE DIRECTORY PATHS
# =============================================================================

MEDORBITS_SRC_DIR="${MEDORBITS_SRC_DIR:-${MEDORBITS_ROOT}/src}"
MEDORBITS_SHELL_DIR="${MEDORBITS_SHELL_DIR:-${MEDORBITS_ROOT}/shell}"
MEDORBITS_CONFIG_DIR="${MEDORBITS_CONFIG_DIR:-${MEDORBITS_ROOT}/config}"
MEDORBITS_DATA_DIR="${MEDORBITS_DATA_DIR:-${MEDORBITS_ROOT}/data}"
MEDORBITS_TEST_DIR="${MEDORBITS_TEST_DIR:-${MEDORBITS_ROOT}/tests}"
MEDORBITS_DOCS_DIR="${MEDORBITS_DOCS_DIR:-${MEDORBITS_ROOT}/docs}"
MEDORBITS_ASSETS_DIR="${MEDORBITS_ASSETS_DIR:-${MEDORBITS_ROOT}/assets}"
MEDORBITS_SCRIPTS_DIR="${MEDORBITS_SCRIPTS_DIR:-${MEDORBITS_ROOT}/scripts}"
MEDORBITS_LOGS_DIR="${MEDORBITS_LOGS_DIR:-${MEDORBITS_ROOT}/logs}"
MEDORBITS_TEMP_DIR="${MEDORBITS_TEMP_DIR:-${MEDORBITS_ROOT}/tmp}"

export MEDORBITS_SRC_DIR
export MEDORBITS_SHELL_DIR
export MEDORBITS_CONFIG_DIR
export MEDORBITS_DATA_DIR
export MEDORBITS_TEST_DIR
export MEDORBITS_DOCS_DIR
export MEDORBITS_ASSETS_DIR
export MEDORBITS_SCRIPTS_DIR
export MEDORBITS_LOGS_DIR
export MEDORBITS_TEMP_DIR

# =============================================================================
# 04. SOURCE SUBDIRECTORIES
# =============================================================================

MEDORBITS_SRC_CONFIG_DIR="${MEDORBITS_SRC_DIR}/config"
MEDORBITS_SRC_CONTROLLERS_DIR="${MEDORBITS_SRC_DIR}/controllers"
MEDORBITS_SRC_MIDDLEWARE_DIR="${MEDORBITS_SRC_DIR}/middleware"
MEDORBITS_SRC_MODELS_DIR="${MEDORBITS_SRC_DIR}/models"
MEDORBITS_SRC_REPOSITORIES_DIR="${MEDORBITS_SRC_DIR}/repositories"
MEDORBITS_SRC_ROUTES_DIR="${MEDORBITS_SRC_DIR}/routes"
MEDORBITS_SRC_SERVICES_DIR="${MEDORBITS_SRC_DIR}/services"
MEDORBITS_SRC_UTILS_DIR="${MEDORBITS_SRC_DIR}/utils"
MEDORBITS_SRC_VALIDATORS_DIR="${MEDORBITS_SRC_DIR}/validators"
MEDORBITS_SRC_WORKERS_DIR="${MEDORBITS_SRC_DIR}/workers"
MEDORBITS_SRC_EVENTS_DIR="${MEDORBITS_SRC_DIR}/events"
MEDORBITS_SRC_JOBS_DIR="${MEDORBITS_SRC_DIR}/jobs"

export MEDORBITS_SRC_CONFIG_DIR
export MEDORBITS_SRC_CONTROLLERS_DIR
export MEDORBITS_SRC_MIDDLEWARE_DIR
export MEDORBITS_SRC_MODELS_DIR
export MEDORBITS_SRC_REPOSITORIES_DIR
export MEDORBITS_SRC_ROUTES_DIR
export MEDORBITS_SRC_SERVICES_DIR
export MEDORBITS_SRC_UTILS_DIR
export MEDORBITS_SRC_VALIDATORS_DIR
export MEDORBITS_SRC_WORKERS_DIR
export MEDORBITS_SRC_EVENTS_DIR
export MEDORBITS_SRC_JOBS_DIR

# =============================================================================
# 05. SHELL SUBDIRECTORIES
# =============================================================================

MEDORBITS_SHELL_CONFIG_DIR="${MEDORBITS_SHELL_DIR}/config"
MEDORBITS_SHELL_TEST_DIR="${MEDORBITS_SHELL_DIR}/tests"
MEDORBITS_SHELL_SCRIPTS_DIR="${MEDORBITS_SHELL_DIR}/scripts"
MEDORBITS_SHELL_LIB_DIR="${MEDORBITS_SHELL_DIR}/lib"
MEDORBITS_SHELL_UTILS_DIR="${MEDORBITS_SHELL_DIR}/utils"

export MEDORBITS_SHELL_CONFIG_DIR
export MEDORBITS_SHELL_TEST_DIR
export MEDORBITS_SHELL_SCRIPTS_DIR
export MEDORBITS_SHELL_LIB_DIR
export MEDORBITS_SHELL_UTILS_DIR

# =============================================================================
# 06. DATABASE PATHS
# =============================================================================

MEDORBITS_DATABASE_CONFIG_DIR="${MEDORBITS_CONFIG_DIR}/database"
MEDORBITS_DATABASE_DIR="${MEDORBITS_ROOT}/database"
MEDORBITS_DATABASE_MIGRATIONS_DIR="${MEDORBITS_DATABASE_DIR}/migrations"
MEDORBITS_DATABASE_SEEDS_DIR="${MEDORBITS_DATABASE_DIR}/seeds"
MEDORBITS_DATABASE_SCHEMA_DIR="${MEDORBITS_DATABASE_DIR}/schema"
MEDORBITS_DATABASE_BACKUPS_DIR="${MEDORBITS_DATABASE_DIR}/backups"

export MEDORBITS_DATABASE_CONFIG_DIR
export MEDORBITS_DATABASE_DIR
export MEDORBITS_DATABASE_MIGRATIONS_DIR
export MEDORBITS_DATABASE_SEEDS_DIR
export MEDORBITS_DATABASE_SCHEMA_DIR
export MEDORBITS_DATABASE_BACKUPS_DIR

# =============================================================================
# 07. CONFIGURATION FILE PATHS
# =============================================================================

MEDORBITS_ROOT_PACKAGE_JSON="${MEDORBITS_ROOT}/package.json"
MEDORBITS_ROOT_PACKAGE_LOCK="${MEDORBITS_ROOT}/package-lock.json"
MEDORBITS_ROOT_ENV_FILE="${MEDORBITS_ROOT}/.env"
MEDORBITS_ROOT_ENV_EXAMPLE="${MEDORBITS_ROOT}/.env.example"

MEDORBITS_APP_CONFIG_FILE="${MEDORBITS_CONFIG_DIR}/app.config.json"
MEDORBITS_ENV_CONFIG_FILE="${MEDORBITS_CONFIG_DIR}/environment.config.json"
MEDORBITS_DATABASE_CONFIG_FILE="${MEDORBITS_DATABASE_CONFIG_DIR}/database.config.json"

export MEDORBITS_ROOT_PACKAGE_JSON
export MEDORBITS_ROOT_PACKAGE_LOCK
export MEDORBITS_ROOT_ENV_FILE
export MEDORBITS_ROOT_ENV_EXAMPLE
export MEDORBITS_APP_CONFIG_FILE
export MEDORBITS_ENV_CONFIG_FILE
export MEDORBITS_DATABASE_CONFIG_FILE

# =============================================================================
# 08. DATA DIRECTORY PATHS
# =============================================================================

MEDORBITS_DATA_STAGING_DIR="${MEDORBITS_DATA_DIR}/staging"
MEDORBITS_DATA_CACHE_DIR="${MEDORBITS_DATA_DIR}/cache"
MEDORBITS_DATA_EXPORTS_DIR="${MEDORBITS_DATA_DIR}/exports"
MEDORBITS_DATA_IMPORTS_DIR="${MEDORBITS_DATA_DIR}/imports"
MEDORBITS_DATA_ARCHIVE_DIR="${MEDORBITS_DATA_DIR}/archive"

export MEDORBITS_DATA_STAGING_DIR
export MEDORBITS_DATA_CACHE_DIR
export MEDORBITS_DATA_EXPORTS_DIR
export MEDORBITS_DATA_IMPORTS_DIR
export MEDORBITS_DATA_ARCHIVE_DIR

# =============================================================================
# 09. TEST AND SCRIPT PATHS
# =============================================================================

MEDORBITS_DATABASE_TEST_FILE="${MEDORBITS_SHELL_TEST_DIR}/database.test.sh"
MEDORBITS_SHELL_TEST_RUNNER="${MEDORBITS_SHELL_TEST_DIR}/run-tests.sh"
MEDORBITS_SHELL_ENTRYPOINT="${MEDORBITS_SHELL_DIR}/main.sh"

export MEDORBITS_DATABASE_TEST_FILE
export MEDORBITS_SHELL_TEST_RUNNER
export MEDORBITS_SHELL_ENTRYPOINT

# =============================================================================
# 10. RUNTIME DEFAULTS
# =============================================================================

MEDORBITS_ENV="${MEDORBITS_ENV:-development}"
MEDORBITS_LOG_LEVEL="${MEDORBITS_LOG_LEVEL:-info}"
MEDORBITS_TIMEZONE="${MEDORBITS_TIMEZONE:-UTC}"
MEDORBITS_ENCODING="${MEDORBITS_ENCODING:-UTF-8}"

export MEDORBITS_ENV
export MEDORBITS_LOG_LEVEL
export MEDORBITS_TIMEZONE
export MEDORBITS_ENCODING

# =============================================================================
# 11. PATH VALIDATION HELPERS
# =============================================================================

medorbits_path_exists() {
  [[ -e "$1" ]]
}

medorbits_directory_exists() {
  [[ -d "$1" ]]
}

medorbits_file_exists() {
  [[ -f "$1" ]]
}

medorbits_require_directory() {
  local directory="$1"

  if [[ ! -d "$directory" ]]; then
    printf '[ERROR] Required directory does not exist: %s\n' \
      "$directory" >&2
    return 1
  fi
}

medorbits_require_file() {
  local file="$1"

  if [[ ! -f "$file" ]]; then
    printf '[ERROR] Required file does not exist: %s\n' \
      "$file" >&2
    return 1
  fi
}

# =============================================================================
# 12. OPTIONAL DIRECTORY INITIALIZATION
# =============================================================================

medorbits_initialize_runtime_directories() {
  local directory

  for directory in \
    "$MEDORBITS_LOGS_DIR" \
    "$MEDORBITS_TEMP_DIR" \
    "$MEDORBITS_DATA_CACHE_DIR" \
    "$MEDORBITS_DATA_STAGING_DIR"
  do
    mkdir -p -- "$directory" || {
      printf '[ERROR] Cannot initialize directory: %s\n' \
        "$directory" >&2
      return 1
    }
  done
}

# =============================================================================
# 13. CONFIGURATION SUMMARY
# =============================================================================

medorbits_print_src_config() {
  printf '%s\n' "============================================================"
  printf '%s\n' "MEDORBITS SOURCE CONFIGURATION"
  printf '%s\n' "============================================================"

  printf 'Version       : %s\n' "$MEDORBITS_SRC_CONFIG_VERSION"
  printf 'Environment   : %s\n' "$MEDORBITS_ENV"
  printf 'Repository    : %s\n' "$MEDORBITS_ROOT"
  printf 'Source        : %s\n' "$MEDORBITS_SRC_DIR"
  printf 'Shell         : %s\n' "$MEDORBITS_SHELL_DIR"
  printf 'Configuration : %s\n' "$MEDORBITS_CONFIG_DIR"
  printf 'Database      : %s\n' "$MEDORBITS_DATABASE_DIR"
  printf 'Data          : %s\n' "$MEDORBITS_DATA_DIR"
  printf 'Tests         : %s\n' "$MEDORBITS_TEST_DIR"
  printf 'Logs          : %s\n' "$MEDORBITS_LOGS_DIR"
  printf 'Temporary     : %s\n' "$MEDORBITS_TEMP_DIR"

  printf '%s\n' "============================================================"
}

# =============================================================================
# 14. INITIALIZATION STATUS
# =============================================================================

readonly MEDORBITS_SRC_CONFIG_LOADED=true
export MEDORBITS_SRC_CONFIG_LOADED

# =============================================================================
# END OF MEDORBITS SOURCE CONFIGURATION
# =============================================================================