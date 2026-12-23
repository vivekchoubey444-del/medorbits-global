#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# SOURCE DIRECTORY AND RUNTIME CONFIGURATION
# File: shell/config/src.config.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-SRC-CONFIG-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   - Resolve and validate the repository root.
#   - Centralize source, shell, data and configuration paths.
#   - Define database, test and script locations.
#   - Provide runtime environment defaults.
#   - Provide explicit runtime-directory initialization.
#
# SAFETY
#   - Sourcing this file does not create directories.
#   - Runtime directories are created only when the initializer is called.
#   - Environment files are never sourced automatically.
#   - Database connections and migrations are never executed here.
# =============================================================================

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] src.config.sh requires Bash >= 4.0.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# 01. Duplicate initialization guard
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_SRC_CONFIG_LOADED:-false}" == "true" ]]; then
  return 0
fi

# -----------------------------------------------------------------------------
# 02. Configuration identity
# -----------------------------------------------------------------------------

MEDORBITS_SRC_CONFIG_VERSION="2.0.0"
MEDORBITS_SRC_CONFIG_POLICY="MO-SHELL-SRC-CONFIG-002"
MEDORBITS_SRC_CONFIG_FILE="${BASH_SOURCE[0]}"

# -----------------------------------------------------------------------------
# 03. Repository root discovery
# -----------------------------------------------------------------------------

medorbits_find_repository_root() {
  local source_file="${BASH_SOURCE[0]}"
  local current_dir

  current_dir="$(
    CDPATH= cd -- "$(dirname -- "$source_file")/../.." &&
    pwd -P
  )" || return 1

  while :; do
    if [[ -d "$current_dir/.git" || -f "$current_dir/.git" ]]; then
      printf '%s\n' "$current_dir"
      return 0
    fi

    if [[ -f "$current_dir/package.json" &&
          -d "$current_dir/shell" ]]; then
      printf '%s\n' "$current_dir"
      return 0
    fi

    [[ "$current_dir" == "/" ]] && break

    current_dir="$(dirname -- "$current_dir")" || return 1
  done

  return 1
}

# Respect an established project root first.
if [[ -n "${MEDORBITS_PROJECT_ROOT:-}" ]]; then
  _medorbits_src_requested_root="$MEDORBITS_PROJECT_ROOT"
elif [[ -n "${MEDORBITS_ROOT:-}" ]]; then
  _medorbits_src_requested_root="$MEDORBITS_ROOT"
elif [[ -n "${PROJECT_ROOT:-}" ]]; then
  _medorbits_src_requested_root="$PROJECT_ROOT"
else
  _medorbits_src_requested_root="$(
    medorbits_find_repository_root
  )" || {
    printf '[ERROR] Unable to locate the MedOrbits repository root.\n' >&2
    return 1
  }
fi

if [[ ! -d "$_medorbits_src_requested_root" ]]; then
  printf '[ERROR] Project root is not an existing directory: %s\n' \
    "$_medorbits_src_requested_root" >&2
  return 1
fi

MEDORBITS_ROOT="$(
  CDPATH= cd -- "$_medorbits_src_requested_root" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to canonicalize the project root.\n' >&2
  return 1
}

MEDORBITS_PROJECT_ROOT="$MEDORBITS_ROOT"

# Ensure the source configuration belongs to the selected repository.
_medorbits_src_config_dir="$(
  CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve source configuration directory.\n' >&2
  return 1
}

_medorbits_src_expected_shell_root="$(
  CDPATH= cd -- "$_medorbits_src_config_dir/.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve shell directory.\n' >&2
  return 1
}

_medorbits_src_expected_root="$(
  CDPATH= cd -- "$_medorbits_src_expected_shell_root/.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve repository directory.\n' >&2
  return 1
}

if [[ "$MEDORBITS_ROOT" != "$_medorbits_src_expected_root" ]]; then
  printf '[ERROR] Configured root does not match this configuration file.\n' >&2
  printf '  Configured: %s\n' "$MEDORBITS_ROOT" >&2
  printf '  Expected:   %s\n' "$_medorbits_src_expected_root" >&2
  return 1
fi

# -----------------------------------------------------------------------------
# 04. Project metadata
# -----------------------------------------------------------------------------

MEDORBITS_PROJECT_NAME="MedOrbits Global"
MEDORBITS_PROJECT_VERSION="4.1.0"
MEDORBITS_SHELL_PACKAGE_NAME="@medorbits/shell"
MEDORBITS_SHELL_PACKAGE_VERSION="4.1.0"
MEDORBITS_LICENSE="UNLICENSED"

# -----------------------------------------------------------------------------
# 05. Core directory paths
# -----------------------------------------------------------------------------

MEDORBITS_SRC_DIR="${MEDORBITS_SRC_DIR:-$MEDORBITS_ROOT/src}"
MEDORBITS_SHELL_DIR="${MEDORBITS_SHELL_DIR:-$MEDORBITS_ROOT/shell}"

# Canonical application configuration directory.
MEDORBITS_CONFIG_DIR="${MEDORBITS_CONFIG_DIR:-$MEDORBITS_SRC_DIR/config}"

MEDORBITS_DATA_DIR="${MEDORBITS_DATA_DIR:-$MEDORBITS_ROOT/data}"
MEDORBITS_TEST_DIR="${MEDORBITS_TEST_DIR:-$MEDORBITS_ROOT/tests}"
MEDORBITS_DOCS_DIR="${MEDORBITS_DOCS_DIR:-$MEDORBITS_ROOT/docs}"
MEDORBITS_ASSETS_DIR="${MEDORBITS_ASSETS_DIR:-$MEDORBITS_ROOT/assets}"
MEDORBITS_SCRIPTS_DIR="${MEDORBITS_SCRIPTS_DIR:-$MEDORBITS_ROOT/scripts}"
MEDORBITS_LOGS_DIR="${MEDORBITS_LOGS_DIR:-$MEDORBITS_ROOT/logs}"
MEDORBITS_TEMP_DIR="${MEDORBITS_TEMP_DIR:-$MEDORBITS_ROOT/tmp}"

# Shell-specific aliases.
MEDORBITS_SHELL_ROOT="$MEDORBITS_SHELL_DIR"
MEDORBITS_SHELL_CONFIG_DIR="$MEDORBITS_SHELL_DIR/config"
MEDORBITS_SHELL_TEST_DIR="$MEDORBITS_SHELL_DIR/tests"
MEDORBITS_SHELL_SCRIPTS_DIR="$MEDORBITS_SHELL_DIR/scripts"
MEDORBITS_SHELL_LIB_DIR="$MEDORBITS_SHELL_DIR/lib"
MEDORBITS_SHELL_UTILS_DIR="$MEDORBITS_SHELL_DIR/utils"

# -----------------------------------------------------------------------------
# 06. Source subdirectories
# -----------------------------------------------------------------------------

MEDORBITS_SRC_CONFIG_DIR="$MEDORBITS_CONFIG_DIR"
MEDORBITS_SRC_CONTROLLERS_DIR="$MEDORBITS_SRC_DIR/controllers"
MEDORBITS_SRC_MIDDLEWARE_DIR="$MEDORBITS_SRC_DIR/middleware"
MEDORBITS_SRC_MODELS_DIR="$MEDORBITS_SRC_DIR/models"
MEDORBITS_SRC_REPOSITORIES_DIR="$MEDORBITS_SRC_DIR/repositories"
MEDORBITS_SRC_ROUTES_DIR="$MEDORBITS_SRC_DIR/routes"
MEDORBITS_SRC_SERVICES_DIR="$MEDORBITS_SRC_DIR/services"
MEDORBITS_SRC_UTILS_DIR="$MEDORBITS_SRC_DIR/utils"
MEDORBITS_SRC_VALIDATORS_DIR="$MEDORBITS_SRC_DIR/validators"
MEDORBITS_SRC_WORKERS_DIR="$MEDORBITS_SRC_DIR/workers"
MEDORBITS_SRC_EVENTS_DIR="$MEDORBITS_SRC_DIR/events"
MEDORBITS_SRC_JOBS_DIR="$MEDORBITS_SRC_DIR/jobs"

# -----------------------------------------------------------------------------
# 07. Application entry points
# -----------------------------------------------------------------------------

MEDORBITS_SERVER="$MEDORBITS_ROOT/server.js"
MEDORBITS_APP_ENTRY="$MEDORBITS_SRC_DIR/app.js"
MEDORBITS_INDEX="$MEDORBITS_ROOT/index.html"

# -----------------------------------------------------------------------------
# 08. Database paths
# -----------------------------------------------------------------------------

MEDORBITS_DATABASE_CONFIG_DIR="$MEDORBITS_CONFIG_DIR/database"
MEDORBITS_DATABASE_DIR="$MEDORBITS_ROOT/database"
MEDORBITS_DATABASE_MIGRATIONS_DIR="$MEDORBITS_DATABASE_DIR/migrations"
MEDORBITS_DATABASE_SEEDS_DIR="$MEDORBITS_DATABASE_DIR/seeds"
MEDORBITS_DATABASE_SCHEMA_DIR="$MEDORBITS_DATABASE_DIR/schema"
MEDORBITS_DATABASE_BACKUPS_DIR="$MEDORBITS_DATABASE_DIR/backups"

MEDORBITS_DATABASE_MODULE_DIR="$MEDORBITS_SRC_DIR/database"
MEDORBITS_DATABASE_MODULE="$MEDORBITS_DATABASE_MODULE_DIR/database.js"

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

# -----------------------------------------------------------------------------
# 09. Root configuration files
# -----------------------------------------------------------------------------

MEDORBITS_ROOT_PACKAGE_JSON="$MEDORBITS_ROOT/package.json"
MEDORBITS_ROOT_PACKAGE_LOCK="$MEDORBITS_ROOT/package-lock.json"
MEDORBITS_PROJECT_MANIFEST="$MEDORBITS_ROOT/project.manifest.json"

MEDORBITS_ROOT_ENV_FILE="$MEDORBITS_ROOT/.env"
MEDORBITS_ROOT_ENV_EXAMPLE="$MEDORBITS_ROOT/.env.example"
MEDORBITS_ROOT_TEST_ENV_FILE="$MEDORBITS_ROOT/.env.test"
MEDORBITS_ROOT_TEST_ENV_EXAMPLE="$MEDORBITS_ROOT/.env.test.example"

MEDORBITS_APP_CONFIG_FILE="$MEDORBITS_CONFIG_DIR/app.config.json"
MEDORBITS_ENV_CONFIG_FILE="$MEDORBITS_CONFIG_DIR/environment.config.json"

MEDORBITS_GITIGNORE="$MEDORBITS_ROOT/.gitignore"
MEDORBITS_GIT_ATTRIBUTES="$MEDORBITS_ROOT/.gitattributes"
MEDORBITS_NVMRC="$MEDORBITS_ROOT/.nvmrc"

# -----------------------------------------------------------------------------
# 10. Data registry paths
# -----------------------------------------------------------------------------

MEDORBITS_DATA_MANIFEST="$MEDORBITS_DATA_DIR/manifest.json"
MEDORBITS_DATA_SCHEMAS="$MEDORBITS_DATA_DIR/schemas"
MEDORBITS_DATA_REFERENCE="$MEDORBITS_DATA_DIR/reference"
MEDORBITS_DATA_SOURCES="$MEDORBITS_DATA_DIR/sources"
MEDORBITS_DATA_ARCHIVE="$MEDORBITS_DATA_DIR/archive"

MEDORBITS_DATA_STAGING_DIR="$MEDORBITS_DATA_DIR/staging"
MEDORBITS_DATA_CACHE_DIR="$MEDORBITS_DATA_DIR/cache"
MEDORBITS_DATA_EXPORTS_DIR="$MEDORBITS_DATA_DIR/exports"
MEDORBITS_DATA_IMPORTS_DIR="$MEDORBITS_DATA_DIR/imports"

# -----------------------------------------------------------------------------
# 11. Application asset paths
# -----------------------------------------------------------------------------

MEDORBITS_PUBLIC_DIR="$MEDORBITS_ROOT/public"
MEDORBITS_ICONS_DIR="$MEDORBITS_ASSETS_DIR/icons"
MEDORBITS_IMAGES_DIR="$MEDORBITS_ASSETS_DIR/images"
MEDORBITS_FONTS_DIR="$MEDORBITS_ASSETS_DIR/fonts"
MEDORBITS_DOCUMENTS_DIR="$MEDORBITS_ASSETS_DIR/documents"

# -----------------------------------------------------------------------------
# 12. PWA paths
# -----------------------------------------------------------------------------

MEDORBITS_PWA_MANIFEST="$MEDORBITS_ROOT/manifest.json"
MEDORBITS_SERVICE_WORKER="$MEDORBITS_ROOT/service-worker.js"
MEDORBITS_PWA_REGISTER="$MEDORBITS_ROOT/pwa-register.js"
MEDORBITS_OFFLINE_PAGE="$MEDORBITS_ROOT/offline.html"

# -----------------------------------------------------------------------------
# 13. Build, cache and reporting paths
# -----------------------------------------------------------------------------

MEDORBITS_BUILD_DIR="$MEDORBITS_ROOT/build"
MEDORBITS_DIST_DIR="$MEDORBITS_ROOT/dist"
MEDORBITS_COVERAGE_DIR="$MEDORBITS_ROOT/coverage"

MEDORBITS_NODE_MODULES="$MEDORBITS_ROOT/node_modules"
MEDORBITS_NODE_CACHE="$MEDORBITS_NODE_MODULES/.cache"
MEDORBITS_PYTHON_CACHE="$MEDORBITS_ROOT/.pytest_cache"
MEDORBITS_RUFF_CACHE="$MEDORBITS_ROOT/.ruff_cache"
MEDORBITS_MYPY_CACHE="$MEDORBITS_ROOT/.mypy_cache"

MEDORBITS_REPORT_DIR="$MEDORBITS_ROOT/.reports"
MEDORBITS_AUDIT_REPORT_DIR="$MEDORBITS_REPORT_DIR/security"
MEDORBITS_DIAGNOSTIC_REPORT_DIR="$MEDORBITS_REPORT_DIR/diagnostics"
MEDORBITS_MAINTENANCE_REPORT_DIR="$MEDORBITS_REPORT_DIR/maintenance"
MEDORBITS_TEST_REPORT_DIR="$MEDORBITS_REPORT_DIR/tests"

# -----------------------------------------------------------------------------
# 14. Security-sensitive paths
# -----------------------------------------------------------------------------

MEDORBITS_STORAGE_DIR="$MEDORBITS_ROOT/storage"
MEDORBITS_UPLOADS_DIR="$MEDORBITS_ROOT/uploads"
MEDORBITS_PRIVATE_DOCUMENTS_DIR="$MEDORBITS_STORAGE_DIR/private"

# -----------------------------------------------------------------------------
# 15. CI/CD paths
# -----------------------------------------------------------------------------

MEDORBITS_GITHUB_DIR="$MEDORBITS_ROOT/.github"
MEDORBITS_WORKFLOWS_DIR="$MEDORBITS_GITHUB_DIR/workflows"
MEDORBITS_ISSUE_TEMPLATE_DIR="$MEDORBITS_GITHUB_DIR/ISSUE_TEMPLATE"
MEDORBITS_DEPENDABOT_CONFIG="$MEDORBITS_GITHUB_DIR/dependabot.yml"
MEDORBITS_CODEOWNERS_FILE="$MEDORBITS_GITHUB_DIR/CODEOWNERS"

# -----------------------------------------------------------------------------
# 16. Test and script paths
# -----------------------------------------------------------------------------

MEDORBITS_DATABASE_TEST_FILE="$MEDORBITS_SHELL_TEST_DIR/database.test.sh"
MEDORBITS_COMMANDS_TEST_FILE="$MEDORBITS_SHELL_TEST_DIR/commands.test.sh"
MEDORBITS_ENVIRONMENT_TEST_FILE="$MEDORBITS_SHELL_TEST_DIR/environment.test.sh"
MEDORBITS_FUNCTIONS_TEST_FILE="$MEDORBITS_SHELL_TEST_DIR/functions.test.sh"
MEDORBITS_SCRIPTS_TEST_FILE="$MEDORBITS_SHELL_TEST_DIR/scripts.test.sh"

MEDORBITS_SHELL_TEST_RUNNER="$MEDORBITS_SHELL_TEST_DIR/run-tests.sh"
MEDORBITS_SHELL_ENTRYPOINT="$MEDORBITS_SHELL_DIR/main.sh"

# -----------------------------------------------------------------------------
# 17. Runtime defaults
# -----------------------------------------------------------------------------

MEDORBITS_ENV="${MEDORBITS_ENV:-development}"
MEDORBITS_LOG_LEVEL="${MEDORBITS_LOG_LEVEL:-info}"
MEDORBITS_TIMEZONE="${MEDORBITS_TIMEZONE:-UTC}"
MEDORBITS_ENCODING="${MEDORBITS_ENCODING:-UTF-8}"

MEDORBITS_TEMP_ROOT="${TMPDIR:-/tmp}"

# -----------------------------------------------------------------------------
# 18. Path validation helpers
# -----------------------------------------------------------------------------

medorbits_path_exists() {
  [[ "$#" -eq 1 ]] || return 2
  [[ -e "$1" || -L "$1" ]]
}

medorbits_directory_exists() {
  [[ "$#" -eq 1 ]] || return 2
  [[ -d "$1" && ! -L "$1" ]]
}

medorbits_file_exists() {
  [[ "$#" -eq 1 ]] || return 2
  [[ -f "$1" && ! -L "$1" ]]
}

medorbits_require_directory() {
  [[ "$#" -eq 1 ]] || {
    printf '[ERROR] Usage: medorbits_require_directory PATH\n' >&2
    return 2
  }

  if ! medorbits_directory_exists "$1"; then
    printf '[ERROR] Required directory missing or invalid: %s\n' \
      "$1" >&2
    return 1
  fi
}

medorbits_require_file() {
  [[ "$#" -eq 1 ]] || {
    printf '[ERROR] Usage: medorbits_require_file PATH\n' >&2
    return 2
  }

  if ! medorbits_file_exists "$1"; then
    printf '[ERROR] Required regular file missing or invalid: %s\n' \
      "$1" >&2
    return 1
  fi
}

medorbits_require_executable() {
  [[ "$#" -eq 1 ]] || {
    printf '[ERROR] Usage: medorbits_require_executable PATH\n' >&2
    return 2
  }

  if [[ ! -f "$1" || ! -x "$1" ]]; then
    printf '[ERROR] Required executable missing or not executable: %s\n' \
      "$1" >&2
    return 1
  fi
}

# -----------------------------------------------------------------------------
# 19. Project path containment
# -----------------------------------------------------------------------------

medorbits_path_is_within_project() {
  [[ "$#" -eq 1 ]] || return 2

  local target_path="$1"
  local canonical_target
  local canonical_parent
  local target_name

  case "$target_path" in
    "$MEDORBITS_ROOT"|"$MEDORBITS_ROOT"/*)
      ;;
    *)
      return 1
      ;;
  esac

  case "/$target_path/" in
    */../*)
      return 1
      ;;
  esac

  if [[ -e "$target_path" || -L "$target_path" ]]; then
    if [[ -d "$target_path" ]]; then
      canonical_target="$(
        CDPATH= cd -- "$target_path" 2>/dev/null && pwd -P
      )" || return 1
    else
      target_name="$(basename -- "$target_path")"
      canonical_parent="$(
        CDPATH= cd -- "$(dirname -- "$target_path")" 2>/dev/null &&
        pwd -P
      )" || return 1
      canonical_target="$canonical_parent/$target_name"
    fi
  else
    canonical_parent="$(
      CDPATH= cd -- "$(dirname -- "$target_path")" 2>/dev/null &&
      pwd -P
    )" || return 1
    target_name="$(basename -- "$target_path")"
    canonical_target="$canonical_parent/$target_name"
  fi

  case "$canonical_target" in
    "$MEDORBITS_ROOT"/*)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 20. Core directory validation
# -----------------------------------------------------------------------------

medorbits_validate_core_directories() {
  local errors=0
  local directory

  for directory in \
    "$MEDORBITS_ROOT" \
    "$MEDORBITS_SRC_DIR" \
    "$MEDORBITS_SHELL_DIR" \
    "$MEDORBITS_CONFIG_DIR" \
    "$MEDORBITS_DATA_DIR"
  do
    if [[ -d "$directory" ]]; then
      :
    else
      printf '[ERROR] Required directory missing: %s\n' \
        "$directory" >&2
      errors=$((errors + 1))
    fi
  done

  return "$((errors > 0))"
}

# -----------------------------------------------------------------------------
# 21. Optional runtime directory initialization
# -----------------------------------------------------------------------------

# This function creates only explicitly listed runtime directories.
# It does not create database, storage, upload, backup or private-document
# directories.
#
# Usage:
#   medorbits_initialize_runtime_directories
#
medorbits_initialize_runtime_directories() {
  local directory

  for directory in \
    "$MEDORBITS_LOGS_DIR" \
    "$MEDORBITS_TEMP_DIR" \
    "$MEDORBITS_DATA_CACHE_DIR" \
    "$MEDORBITS_DATA_STAGING_DIR"
  do
    if ! medorbits_path_is_within_project "$directory"; then
      printf '[ERROR] Runtime directory is outside the project root: %s\n' \
        "$directory" >&2
      return 1
    fi

    if [[ -L "$directory" ]]; then
      printf '[ERROR] Runtime directory must not be a symbolic link: %s\n' \
        "$directory" >&2
      return 1
    fi

    if ! mkdir -p -- "$directory"; then
      printf '[ERROR] Unable to initialize runtime directory: %s\n' \
        "$directory" >&2
      return 1
    fi

    if [[ ! -d "$directory" ]]; then
      printf '[ERROR] Runtime path is not a directory: %s\n' \
        "$directory" >&2
      return 1
    fi
  done
}

# -----------------------------------------------------------------------------
# 22. Configuration summary
# -----------------------------------------------------------------------------

medorbits_print_src_config() {
  printf '%s\n' "============================================================"
  printf '%s\n' "MEDORBITS SOURCE CONFIGURATION"
  printf '%s\n' "============================================================"

  printf 'Project       : %s\n' "$MEDORBITS_PROJECT_NAME"
  printf 'Version       : %s\n' "$MEDORBITS_PROJECT_VERSION"
  printf 'Config        : %s\n' "$MEDORBITS_SRC_CONFIG_VERSION"
  printf 'Environment   : %s\n' "$MEDORBITS_ENV"
  printf 'Repository    : %s\n' "$MEDORBITS_ROOT"
  printf 'Source        : %s\n' "$MEDORBITS_SRC_DIR"
  printf 'Shell         : %s\n' "$MEDORBITS_SHELL_DIR"
  printf 'Configuration : %s\n' "$MEDORBITS_CONFIG_DIR"
  printf 'Database      : %s\n' "$MEDORBITS_DATABASE_DIR"
  printf 'Data          : %s\n' "$MEDORBITS_DATA_DIR"
  printf 'Tests         : %s\n' "$MEDORBITS_SHELL_TEST_DIR"
  printf 'Logs          : %s\n' "$MEDORBITS_LOGS_DIR"
  printf 'Temporary     : %s\n' "$MEDORBITS_TEMP_DIR"

  printf '%s\n' "============================================================"
}

# -----------------------------------------------------------------------------
# 23. Export public configuration
# -----------------------------------------------------------------------------

export MEDORBITS_ROOT
export MEDORBITS_PROJECT_ROOT
export MEDORBITS_PROJECT_NAME
export MEDORBITS_PROJECT_VERSION
export MEDORBITS_LICENSE

export MEDORBITS_SRC_CONFIG_VERSION
export MEDORBITS_SRC_CONFIG_POLICY
export MEDORBITS_SRC_CONFIG_FILE

export MEDORBITS_SRC_DIR
export MEDORBITS_SHELL_DIR
export MEDORBITS_SHELL_ROOT
export MEDORBITS_CONFIG_DIR
export MEDORBITS_DATA_DIR
export MEDORBITS_TEST_DIR
export MEDORBITS_DOCS_DIR
export MEDORBITS_ASSETS_DIR
export MEDORBITS_SCRIPTS_DIR
export MEDORBITS_LOGS_DIR
export MEDORBITS_TEMP_DIR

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

export MEDORBITS_SHELL_CONFIG_DIR
export MEDORBITS_SHELL_TEST_DIR
export MEDORBITS_SHELL_SCRIPTS_DIR
export MEDORBITS_SHELL_LIB_DIR
export MEDORBITS_SHELL_UTILS_DIR

export MEDORBITS_SERVER
export MEDORBITS_APP_ENTRY
export MEDORBITS_INDEX

export MEDORBITS_DATABASE_CONFIG_DIR
export MEDORBITS_DATABASE_DIR
export MEDORBITS_DATABASE_MIGRATIONS_DIR
export MEDORBITS_DATABASE_SEEDS_DIR
export MEDORBITS_DATABASE_SCHEMA_DIR
export MEDORBITS_DATABASE_BACKUPS_DIR
export MEDORBITS_DATABASE_MODULE_DIR
export MEDORBITS_DATABASE_MODULE
export MEDORBITS_DATABASE_CLIENT
export MEDORBITS_DATABASE_DRIVER

export MEDORBITS_ROOT_PACKAGE_JSON
export MEDORBITS_ROOT_PACKAGE_LOCK
export MEDORBITS_PROJECT_MANIFEST
export MEDORBITS_ROOT_ENV_FILE
export MEDORBITS_ROOT_ENV_EXAMPLE
export MEDORBITS_ROOT_TEST_ENV_FILE
export MEDORBITS_ROOT_TEST_ENV_EXAMPLE
export MEDORBITS_APP_CONFIG_FILE
export MEDORBITS_ENV_CONFIG_FILE

export MEDORBITS_DATA_MANIFEST
export MEDORBITS_DATA_SCHEMAS
export MEDORBITS_DATA_REFERENCE
export MEDORBITS_DATA_SOURCES
export MEDORBITS_DATA_ARCHIVE
export MEDORBITS_DATA_STAGING_DIR
export MEDORBITS_DATA_CACHE_DIR
export MEDORBITS_DATA_EXPORTS_DIR
export MEDORBITS_DATA_IMPORTS_DIR

export MEDORBITS_PUBLIC_DIR
export MEDORBITS_ICONS_DIR
export MEDORBITS_IMAGES_DIR
export MEDORBITS_FONTS_DIR
export MEDORBITS_DOCUMENTS_DIR

export MEDORBITS_PWA_MANIFEST
export MEDORBITS_SERVICE_WORKER
export MEDORBITS_PWA_REGISTER
export MEDORBITS_OFFLINE_PAGE

export MEDORBITS_BUILD_DIR
export MEDORBITS_DIST_DIR
export MEDORBITS_COVERAGE_DIR
export MEDORBITS_NODE_MODULES
export MEDORBITS_NODE_CACHE
export MEDORBITS_PYTHON_CACHE
export MEDORBITS_RUFF_CACHE
export MEDORBITS_MYPY_CACHE

export MEDORBITS_REPORT_DIR
export MEDORBITS_AUDIT_REPORT_DIR
export MEDORBITS_DIAGNOSTIC_REPORT_DIR
export MEDORBITS_MAINTENANCE_REPORT_DIR
export MEDORBITS_TEST_REPORT_DIR

export MEDORBITS_STORAGE_DIR
export MEDORBITS_UPLOADS_DIR
export MEDORBITS_PRIVATE_DOCUMENTS_DIR

export MEDORBITS_GITHUB_DIR
export MEDORBITS_WORKFLOWS_DIR
export MEDORBITS_ISSUE_TEMPLATE_DIR
export MEDORBITS_DEPENDABOT_CONFIG
export MEDORBITS_CODEOWNERS_FILE

export MEDORBITS_DATABASE_TEST_FILE
export MEDORBITS_COMMANDS_TEST_FILE
export MEDORBITS_ENVIRONMENT_TEST_FILE
export MEDORBITS_FUNCTIONS_TEST_FILE
export MEDORBITS_SCRIPTS_TEST_FILE
export MEDORBITS_SHELL_TEST_RUNNER
export MEDORBITS_SHELL_ENTRYPOINT

export MEDORBITS_ENV
export MEDORBITS_LOG_LEVEL
export MEDORBITS_TIMEZONE
export MEDORBITS_ENCODING
export MEDORBITS_TEMP_ROOT

# -----------------------------------------------------------------------------
# 24. Initialization complete
# -----------------------------------------------------------------------------

unset _medorbits_src_requested_root
unset _medorbits_src_config_dir
unset _medorbits_src_expected_shell_root
unset _medorbits_src_expected_root

MEDORBITS_SRC_CONFIG_LOADED="true"
export MEDORBITS_SRC_CONFIG_LOADED

# =============================================================================
# END OF MEDORBITS SOURCE CONFIGURATION
# =============================================================================
