#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/config/commands.config.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Package: @medorbits/shell
# Policy: MO-SHELL-COMMAND-CONFIG-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   - Centralize shell command configuration.
#   - Resolve repository and shell package paths.
#   - Define runtime requirements.
#   - Configure CLI entrypoints and operational commands.
#   - Define PostgreSQL database integration.
#   - Establish shell security and maintenance policies.
#   - Provide reusable configuration validation helpers.
#
# USAGE
#   source shell/config/commands.config.sh
#
# IMPORTANT
#   This file is intended to be sourced by Bash scripts.
#   Loading configuration does not execute migrations, deployments,
#   database connections, destructive operations or directory creation.
# =============================================================================

# =============================================================================
# 01. DUPLICATE INITIALIZATION PROTECTION
# =============================================================================

if [[ "${MEDORBITS_COMMANDS_CONFIG_LOADED:-false}" == "true" ]]; then
  return 0
fi

MEDORBITS_COMMANDS_CONFIG_LOADED="true"

# =============================================================================
# 02. PROJECT IDENTITY
# =============================================================================

MEDORBITS_CLI_NAME="medorbits"
MEDORBITS_CLI_VERSION="4.1.0"

MEDORBITS_PROJECT_NAME="MedOrbits Global"
MEDORBITS_PROJECT_VERSION="4.1.0"

MEDORBITS_PACKAGE_NAME="@medorbits/shell"
MEDORBITS_PACKAGE_VERSION="4.1.0"

MEDORBITS_PACKAGE_LICENSE="UNLICENSED"
MEDORBITS_PACKAGE_PRIVATE="true"

MEDORBITS_REPOSITORY_URL="https://github.com/vivekchoubey366-dot/MedOrbits-global"
MEDORBITS_WEBSITE_URL="https://medorbits.in"

MEDORBITS_POLICY_ID="MO-SHELL-COMMAND-CONFIG-002"

# =============================================================================
# 03. PATH RESOLUTION
# =============================================================================

# Resolve the physical location of this configuration file.
# BASH_SOURCE is required because this file is sourced by another script.

MEDORBITS_COMMANDS_CONFIG_SOURCE="${BASH_SOURCE[0]}"

MEDORBITS_COMMANDS_CONFIG_DIR="$(
  cd -- "$(dirname -- "${MEDORBITS_COMMANDS_CONFIG_SOURCE}")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve shell configuration directory.\n' >&2
  return 1
}

# Resolve shell package root.
MEDORBITS_SHELL_ROOT="$(
  cd -- "${MEDORBITS_COMMANDS_CONFIG_DIR}/.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve shell package root.\n' >&2
  return 1
}

# Resolve repository root.
MEDORBITS_PROJECT_ROOT="$(
  cd -- "${MEDORBITS_SHELL_ROOT}/.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve project root.\n' >&2
  return 1
}

# Canonical project root alias.
MEDORBITS_ROOT="${MEDORBITS_PROJECT_ROOT}"

# =============================================================================
# 04. RUNTIME REQUIREMENTS
# =============================================================================

MEDORBITS_REQUIRED_SHELL="bash"
MEDORBITS_MIN_BASH_MAJOR=4
MEDORBITS_MIN_BASH_MINOR=0

MEDORBITS_MIN_NODE_VERSION="22.19.0"
MEDORBITS_NODE_SUPPORTED_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"

MEDORBITS_MIN_NPM_VERSION="10.9.0"
MEDORBITS_NPM_PACKAGE_MANAGER_VERSION="10.9.0"

MEDORBITS_MIN_PYTHON_VERSION="3.12"

MEDORBITS_NODE_REQUIRED="true"
MEDORBITS_NPM_REQUIRED="true"
MEDORBITS_PYTHON_REQUIRED="false"

# =============================================================================
# 05. SHELL DIRECTORY CONFIGURATION
# =============================================================================

MEDORBITS_BIN_DIR="${MEDORBITS_SHELL_ROOT}/bin"
MEDORBITS_COMMANDS_DIR="${MEDORBITS_SHELL_ROOT}/commands"
MEDORBITS_CONFIG_DIR="${MEDORBITS_SHELL_ROOT}/config"
MEDORBITS_ENVIRONMENT_DIR="${MEDORBITS_SHELL_ROOT}/environment"
MEDORBITS_FUNCTIONS_DIR="${MEDORBITS_SHELL_ROOT}/functions"
MEDORBITS_LIB_DIR="${MEDORBITS_SHELL_ROOT}/lib"
MEDORBITS_SCRIPTS_DIR="${MEDORBITS_SHELL_ROOT}/scripts"
MEDORBITS_TESTS_DIR="${MEDORBITS_SHELL_ROOT}/tests"

MEDORBITS_DATABASE_DIR="${MEDORBITS_SHELL_ROOT}/database"
MEDORBITS_DATABASE_MIGRATIONS_DIR="${MEDORBITS_DATABASE_DIR}/migrations"
MEDORBITS_DATABASE_SCHEMA_DIR="${MEDORBITS_DATABASE_DIR}/schema"
MEDORBITS_DATABASE_SEEDS_DIR="${MEDORBITS_DATABASE_DIR}/seeds"

# =============================================================================
# 06. APPLICATION DIRECTORY CONFIGURATION
# =============================================================================

MEDORBITS_SRC_DIR="${MEDORBITS_PROJECT_ROOT}/src"
MEDORBITS_APP_CONFIG_DIR="${MEDORBITS_SRC_DIR}/config"
MEDORBITS_DATABASE_CONFIG_DIR="${MEDORBITS_APP_CONFIG_DIR}/database"
MEDORBITS_APPLICATION_DATABASE_DIR="${MEDORBITS_SRC_DIR}/database"

MEDORBITS_DATA_DIR="${MEDORBITS_PROJECT_ROOT}/data"

MEDORBITS_LOG_DIR="${MEDORBITS_PROJECT_ROOT}/logs"
MEDORBITS_REPORT_DIR="${MEDORBITS_PROJECT_ROOT}/reports"
MEDORBITS_TEST_REPORT_DIR="${MEDORBITS_REPORT_DIR}/tests"

MEDORBITS_HIDDEN_REPORT_DIR="${MEDORBITS_PROJECT_ROOT}/.reports"

MEDORBITS_TEMP_DIR="${TMPDIR:-/tmp}"

# =============================================================================
# 07. PROJECT FILE CONFIGURATION
# =============================================================================

MEDORBITS_PACKAGE_FILE="${MEDORBITS_PROJECT_ROOT}/package.json"
MEDORBITS_LOCK_FILE="${MEDORBITS_PROJECT_ROOT}/package-lock.json"
MEDORBITS_PROJECT_MANIFEST_FILE="${MEDORBITS_PROJECT_ROOT}/project.manifest.json"

MEDORBITS_SHELL_PACKAGE_FILE="${MEDORBITS_SHELL_ROOT}/package.json"
MEDORBITS_SHELL_LOCK_FILE="${MEDORBITS_SHELL_ROOT}/package-lock.json"
MEDORBITS_SHELL_MANIFEST_FILE="${MEDORBITS_SHELL_ROOT}/manifest.json"

MEDORBITS_SERVER_FILE="${MEDORBITS_PROJECT_ROOT}/server.js"

MEDORBITS_ENV_FILE="${MEDORBITS_PROJECT_ROOT}/.env"
MEDORBITS_ENV_EXAMPLE="${MEDORBITS_PROJECT_ROOT}/.env.example"

MEDORBITS_TEST_ENV_FILE="${MEDORBITS_PROJECT_ROOT}/.env.test"
MEDORBITS_TEST_ENV_EXAMPLE="${MEDORBITS_PROJECT_ROOT}/.env.test.example"

MEDORBITS_SHELL_ENV_FILE="${MEDORBITS_SHELL_ROOT}/.env"
MEDORBITS_SHELL_ENV_EXAMPLE="${MEDORBITS_SHELL_ROOT}/.env.example"

# =============================================================================
# 08. CLI ENTRYPOINTS
# =============================================================================

MEDORBITS_MAIN_CLI="${MEDORBITS_BIN_DIR}/medorbits"
MEDORBITS_ADMIN_CLI="${MEDORBITS_BIN_DIR}/medorbits-admin"
MEDORBITS_DEV_CLI="${MEDORBITS_BIN_DIR}/medorbits-dev"

# =============================================================================
# 09. OPERATIONAL SCRIPT PATHS
# =============================================================================

MEDORBITS_AUDIT_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/audit.sh"
MEDORBITS_BUILD_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/build.sh"
MEDORBITS_CLEAN_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/clean.sh"
MEDORBITS_DEPLOY_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/deploy.sh"
MEDORBITS_DEV_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/dev.sh"
MEDORBITS_INSTALL_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/install.sh"
MEDORBITS_LINT_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/lint.sh"
MEDORBITS_RESTORE_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/restore.sh"
MEDORBITS_SETUP_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/setup.sh"
MEDORBITS_TEST_SCRIPT="${MEDORBITS_SCRIPTS_DIR}/test.sh"

# =============================================================================
# 10. COMMAND FILES
# =============================================================================

MEDORBITS_DATABASE_COMMAND="${MEDORBITS_COMMANDS_DIR}/database.sh"
MEDORBITS_DIAGNOSTICS_COMMAND="${MEDORBITS_COMMANDS_DIR}/diagnostics.sh"
MEDORBITS_HEALTH_COMMAND="${MEDORBITS_COMMANDS_DIR}/health-check.sh"
MEDORBITS_MAINTENANCE_COMMAND="${MEDORBITS_COMMANDS_DIR}/maintenance.sh"
MEDORBITS_MIGRATIONS_COMMAND="${MEDORBITS_COMMANDS_DIR}/migrations.sh"
MEDORBITS_SECURITY_COMMAND="${MEDORBITS_COMMANDS_DIR}/security-check.sh"

# =============================================================================
# 11. SHARED FUNCTION FILES
# =============================================================================

MEDORBITS_COLORS_FUNCTIONS="${MEDORBITS_FUNCTIONS_DIR}/colors.sh"
MEDORBITS_FILESYSTEM_FUNCTIONS="${MEDORBITS_FUNCTIONS_DIR}/filesystem.sh"
MEDORBITS_GIT_FUNCTIONS="${MEDORBITS_FUNCTIONS_DIR}/git.sh"
MEDORBITS_LOGGING_FUNCTIONS="${MEDORBITS_FUNCTIONS_DIR}/logging.sh"
MEDORBITS_NETWORK_FUNCTIONS="${MEDORBITS_FUNCTIONS_DIR}/network.sh"
MEDORBITS_VALIDATION_FUNCTIONS="${MEDORBITS_FUNCTIONS_DIR}/validation.sh"

# =============================================================================
# 12. TEST FILES
# =============================================================================

MEDORBITS_COMMANDS_TEST="${MEDORBITS_TESTS_DIR}/commands.test.sh"
MEDORBITS_ENVIRONMENT_TEST="${MEDORBITS_TESTS_DIR}/environment.test.sh"
MEDORBITS_FUNCTIONS_TEST="${MEDORBITS_TESTS_DIR}/functions.test.sh"
MEDORBITS_SCRIPTS_TEST="${MEDORBITS_TESTS_DIR}/scripts.test.sh"
MEDORBITS_DATABASE_TEST="${MEDORBITS_TESTS_DIR}/database.test.sh"

# =============================================================================
# 13. SUPPORTED CLI COMMANDS
# =============================================================================

MEDORBITS_COMMANDS="
start
admin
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
# 14. DATABASE CONFIGURATION
# =============================================================================

MEDORBITS_DATABASE_ENGINE="postgresql"
MEDORBITS_DATABASE_CLIENT="postgres"
MEDORBITS_DATABASE_DRIVER="pg"

MEDORBITS_DATABASE_ENV_VAR="DATABASE_URL"
MEDORBITS_DATABASE_CLIENT_ENV_VAR="DATABASE_CLIENT"

MEDORBITS_DATABASE_REQUIRED_DEFAULT="false"
MEDORBITS_DATABASE_CONNECTIVITY_SKIP_DEFAULT="false"

MEDORBITS_DATABASE_TEST_COMMAND="npm run test:database"
MEDORBITS_DATABASE_STRICT_TEST_COMMAND="npm run test:database:strict"
MEDORBITS_DATABASE_HELP_COMMAND="npm run test:database:help"

MEDORBITS_DATABASE_MODULE="${MEDORBITS_APPLICATION_DATABASE_DIR}/database.js"

# =============================================================================
# 15. DATABASE CONFIGURATION FILES
# =============================================================================

MEDORBITS_DATABASE_HEALTH_CONFIG="${MEDORBITS_DATABASE_CONFIG_DIR}/health-check.config.json"
MEDORBITS_DATABASE_MIGRATIONS_CONFIG="${MEDORBITS_DATABASE_CONFIG_DIR}/migrations.config.json"
MEDORBITS_DATABASE_POOL_CONFIG="${MEDORBITS_DATABASE_CONFIG_DIR}/pool.config.json"
MEDORBITS_DATABASE_RETENTION_CONFIG="${MEDORBITS_DATABASE_CONFIG_DIR}/retention.config.json"
MEDORBITS_DATABASE_SEEDS_CONFIG="${MEDORBITS_DATABASE_CONFIG_DIR}/seeds.config.json"
MEDORBITS_DATABASE_SSL_CONFIG="${MEDORBITS_DATABASE_CONFIG_DIR}/ssl.config.json"
MEDORBITS_DATABASE_TRANSACTIONS_CONFIG="${MEDORBITS_DATABASE_CONFIG_DIR}/transactions.config.json"

MEDORBITS_DATABASE_CONFIG_FILES=(
  "${MEDORBITS_DATABASE_HEALTH_CONFIG}"
  "${MEDORBITS_DATABASE_MIGRATIONS_CONFIG}"
  "${MEDORBITS_DATABASE_POOL_CONFIG}"
  "${MEDORBITS_DATABASE_RETENTION_CONFIG}"
  "${MEDORBITS_DATABASE_SEEDS_CONFIG}"
  "${MEDORBITS_DATABASE_SSL_CONFIG}"
  "${MEDORBITS_DATABASE_TRANSACTIONS_CONFIG}"
)

# =============================================================================
# 16. DATABASE OPERATIONAL POLICY
# =============================================================================

MEDORBITS_DATABASE_MIGRATION_CONFIRMATION_REQUIRED="true"
MEDORBITS_DATABASE_ROLLBACK_CONFIRMATION_REQUIRED="true"
MEDORBITS_DATABASE_SEED_CONFIRMATION_REQUIRED="true"

MEDORBITS_ALLOW_DATABASE_RESET="false"
MEDORBITS_ALLOW_DATABASE_ROLLBACK="false"
MEDORBITS_ALLOW_UNREVIEWED_MIGRATIONS="false"

MEDORBITS_REQUIRE_MIGRATION_APPROVAL="true"
MEDORBITS_REQUIRE_PRODUCTION_APPROVAL="true"

MEDORBITS_PRODUCTION_APPROVAL_ENV="MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS"

MEDORBITS_DATABASE_BACKUP_BEFORE_RESTORE="true"
MEDORBITS_DATABASE_AUTO_CREATE="false"
MEDORBITS_DATABASE_AUTO_MIGRATE="false"

# =============================================================================
# 17. DATABASE CLIENT TOOLS
# =============================================================================

MEDORBITS_POSTGRES_READY_COMMAND="pg_isready"
MEDORBITS_POSTGRES_DUMP_COMMAND="pg_dump"
MEDORBITS_POSTGRES_RESTORE_COMMAND="pg_restore"
MEDORBITS_POSTGRES_PSQL_COMMAND="psql"

# =============================================================================
# 18. SECURITY POLICY
# =============================================================================

MEDORBITS_REQUIRE_SECURE_ENV_PERMISSIONS="true"
MEDORBITS_ENV_PRIVATE_MODE="600"

MEDORBITS_ALLOW_AUTOMATIC_SECRET_ROTATION="false"
MEDORBITS_ALLOW_AUTOMATIC_DEPENDENCY_UPDATES="false"
MEDORBITS_ALLOW_AUTOMATIC_DEPLOYMENT="false"
MEDORBITS_ALLOW_FORCE_PUSH="false"

MEDORBITS_ALLOW_PRODUCTION_OPERATIONS="false"
MEDORBITS_ALLOW_DATABASE_RESET="false"
MEDORBITS_ALLOW_DATABASE_ROLLBACK="false"
MEDORBITS_ALLOW_DESTRUCTIVE_CLEANUP="false"

MEDORBITS_REQUIRE_MIGRATION_APPROVAL="true"
MEDORBITS_REQUIRE_PRODUCTION_APPROVAL="true"

MEDORBITS_SECRET_OUTPUT_ALLOWED="false"
MEDORBITS_INSECURE_TLS_ALLOWED="false"

# =============================================================================
# 19. MAINTENANCE POLICY
# =============================================================================

MEDORBITS_CLEANUP_ALLOWED="false"
MEDORBITS_CLEANUP_REQUIRES_CONFIRMATION="true"

MEDORBITS_CLEANUP_DIRECTORIES="
.cache
.pytest_cache
.ruff_cache
.mypy_cache
.vite
.turbo
coverage
"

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
# 20. NETWORK POLICY
# =============================================================================

MEDORBITS_HTTP_CONNECT_TIMEOUT=5
MEDORBITS_HTTP_MAX_TIMEOUT=15

MEDORBITS_HEALTH_URL="${MEDORBITS_HEALTH_URL:-}"

MEDORBITS_ALLOWED_HTTP_SCHEMES="https http"
MEDORBITS_INSECURE_TLS_ALLOWED="false"

# =============================================================================
# 21. DIAGNOSTIC POLICY
# =============================================================================

MEDORBITS_DIAGNOSTICS_STRICT_DEFAULT="false"
MEDORBITS_DIAGNOSTICS_JSON_DEFAULT="false"

MEDORBITS_SECURITY_SCAN_ENABLED="true"
MEDORBITS_SECRET_SCAN_ENABLED="true"
MEDORBITS_DEPENDENCY_AUDIT_ENABLED="false"
MEDORBITS_PERMISSION_SCAN_ENABLED="true"
MEDORBITS_GIT_EXPOSURE_SCAN_ENABLED="true"

# =============================================================================
# 22. LOGGING POLICY
# =============================================================================

MEDORBITS_LOG_LEVEL="${MEDORBITS_LOG_LEVEL:-INFO}"
MEDORBITS_LOG_FORMAT="${MEDORBITS_LOG_FORMAT:-text}"

MEDORBITS_LOG_FILE="${MEDORBITS_LOG_DIR}/shell.log"
MEDORBITS_DATABASE_TEST_LOG="${MEDORBITS_TEST_REPORT_DIR}/database-test.log"

MEDORBITS_LOG_SECRETS_ALLOWED="false"

# =============================================================================
# 23. CONFIGURATION UTILITIES
# =============================================================================

medorbits_config_info() {
  printf '%s CLI %s\n' \
    "${MEDORBITS_PROJECT_NAME}" \
    "${MEDORBITS_CLI_VERSION}"
}

medorbits_config_require_file() {
  local config_file="${1:-}"

  if [[ -z "${config_file}" ]]; then
    printf '[ERROR] File path argument is required.\n' >&2
    return 2
  fi

  if [[ ! -f "${config_file}" ]]; then
    printf '[ERROR] Required file missing: %s\n' "${config_file}" >&2
    return 1
  fi

  return 0
}

medorbits_config_require_directory() {
  local config_directory="${1:-}"

  if [[ -z "${config_directory}" ]]; then
    printf '[ERROR] Directory path argument is required.\n' >&2
    return 2
  fi

  if [[ ! -d "${config_directory}" ]]; then
    printf '[ERROR] Required directory missing: %s\n' \
      "${config_directory}" >&2
    return 1
  fi

  return 0
}

medorbits_config_require_command() {
  local config_command="${1:-}"

  if [[ -z "${config_command}" ]]; then
    printf '[ERROR] Command name argument is required.\n' >&2
    return 2
  fi

  if ! command -v "${config_command}" >/dev/null 2>&1; then
    printf '[ERROR] Required command unavailable: %s\n' \
      "${config_command}" >&2
    return 3
  fi

  return 0
}

medorbits_config_require_confirmation() {
  local confirmation="${1:-false}"

  if [[ "${confirmation}" != "true" ]]; then
    printf '[ERROR] Explicit confirmation is required.\n' >&2
    return 5
  fi

  return 0
}

medorbits_config_is_production() {
  [[ "${NODE_ENV:-}" == "production" ]]
}

medorbits_config_require_production_approval() {
  if medorbits_config_is_production; then
    if [[ "${MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS:-false}" != "true" ]]; then
      printf '[ERROR] Production migration approval is missing.\n' >&2
      return 5
    fi
  fi

  return 0
}

medorbits_config_require_database_url() {
  if [[ -z "${DATABASE_URL:-}" ]]; then
    printf '[ERROR] DATABASE_URL is required for this operation.\n' >&2
    return 4
  fi

  return 0
}

medorbits_config_validate_database_client() {
  local client="${DATABASE_CLIENT:-postgres}"

  if [[ "${client}" != "postgres" ]]; then
    printf '[ERROR] Unsupported database client: %s\n' "${client}" >&2
    printf '[ERROR] Supported database client: postgres\n' >&2
    return 4
  fi

  return 0
}

medorbits_config_require_database_operation_approval() {
  local operation="${1:-}"

  if [[ -z "${operation}" ]]; then
    printf '[ERROR] Database operation name is required.\n' >&2
    return 2
  fi

  case "${operation}" in
    reset)
      if [[ "${MEDORBITS_ALLOW_DATABASE_RESET}" != "true" ]]; then
        printf '[ERROR] Database reset is disabled.\n' >&2
        return 5
      fi
      ;;
    rollback)
      if [[ "${MEDORBITS_ALLOW_DATABASE_ROLLBACK}" != "true" ]]; then
        printf '[ERROR] Database rollback is disabled.\n' >&2
        return 5
      fi
      ;;
    migration)
      medorbits_config_require_production_approval || return $?
      ;;
    *)
      printf '[ERROR] Unknown database operation: %s\n' "${operation}" >&2
      return 2
      ;;
  esac

  return 0
}

# =============================================================================
# 24. CONFIGURATION SUMMARY
# =============================================================================

medorbits_config_summary() {
  printf 'Project: %s\n' "${MEDORBITS_PROJECT_NAME}"
  printf 'Project version: %s\n' "${MEDORBITS_PROJECT_VERSION}"
  printf 'Package: %s\n' "${MEDORBITS_PACKAGE_NAME}"
  printf 'Package version: %s\n' "${MEDORBITS_PACKAGE_VERSION}"
  printf 'CLI version: %s\n' "${MEDORBITS_CLI_VERSION}"
  printf 'Shell runtime: %s\n' "${MEDORBITS_REQUIRED_SHELL}"
  printf 'Shell root: %s\n' "${MEDORBITS_SHELL_ROOT}"
  printf 'Project root: %s\n' "${MEDORBITS_PROJECT_ROOT}"
  printf 'Database engine: %s\n' "${MEDORBITS_DATABASE_ENGINE}"
  printf 'Database client: %s\n' "${MEDORBITS_DATABASE_CLIENT}"
  printf 'Database driver: %s\n' "${MEDORBITS_DATABASE_DRIVER}"
}

# =============================================================================
# 25. CONFIGURATION VALIDATION
# =============================================================================

medorbits_config_validate() {
  local config_errors=0
  local config_path

  local required_paths=(
    "${MEDORBITS_PROJECT_ROOT}"
    "${MEDORBITS_SHELL_ROOT}"
    "${MEDORBITS_PACKAGE_FILE}"
    "${MEDORBITS_SHELL_PACKAGE_FILE}"
    "${MEDORBITS_SHELL_MANIFEST_FILE}"
    "${MEDORBITS_BIN_DIR}"
    "${MEDORBITS_COMMANDS_DIR}"
    "${MEDORBITS_CONFIG_DIR}"
    "${MEDORBITS_TESTS_DIR}"
    "${MEDORBITS_SCRIPTS_DIR}"
  )

  for config_path in "${required_paths[@]}"; do
    if [[ -e "${config_path}" ]]; then
      :
    else
      printf '[ERROR] Missing configuration path: %s\n' \
        "${config_path}" >&2

      config_errors=$((config_errors + 1))
    fi
  done

  if (( config_errors > 0 )); then
    printf '[ERROR] Configuration validation failed: %s issue(s).\n' \
      "${config_errors}" >&2

    return 4
  fi

  return 0
}

# =============================================================================
# 26. RUNTIME VALIDATION
# =============================================================================

medorbits_config_validate_bash() {
  if (( BASH_VERSINFO[0] < MEDORBITS_MIN_BASH_MAJOR )); then
    printf '[ERROR] Bash %s or later is required.\n' \
      "${MEDORBITS_MIN_BASH_MAJOR}" >&2
    return 4
  fi

  return 0
}

medorbits_config_validate_node() {
  local node_version

  command -v node >/dev/null 2>&1 || {
    printf '[ERROR] Node.js is not installed.\n' >&2
    return 3
  }

  node_version="$(node --version)" || return 4
  node_version="${node_version#v}"

  printf '%s\n' "${node_version}"
}

medorbits_config_validate_npm() {
  command -v npm >/dev/null 2>&1 || {
    printf '[ERROR] npm is not installed.\n' >&2
    return 3
  }

  npm --version
}

# =============================================================================
# 27. CONFIGURATION EXPORT
# =============================================================================

export MEDORBITS_CLI_NAME
export MEDORBITS_CLI_VERSION

export MEDORBITS_PROJECT_NAME
export MEDORBITS_PROJECT_VERSION
export MEDORBITS_PACKAGE_NAME
export MEDORBITS_PACKAGE_VERSION
export MEDORBITS_PACKAGE_LICENSE

export MEDORBITS_PROJECT_ROOT
export MEDORBITS_ROOT
export MEDORBITS_SHELL_ROOT

export MEDORBITS_BIN_DIR
export MEDORBITS_COMMANDS_DIR
export MEDORBITS_CONFIG_DIR
export MEDORBITS_ENVIRONMENT_DIR
export MEDORBITS_FUNCTIONS_DIR
export MEDORBITS_LIB_DIR
export MEDORBITS_SCRIPTS_DIR
export MEDORBITS_TESTS_DIR

export MEDORBITS_SRC_DIR
export MEDORBITS_APP_CONFIG_DIR
export MEDORBITS_DATABASE_CONFIG_DIR
export MEDORBITS_APPLICATION_DATABASE_DIR
export MEDORBITS_DATABASE_DIR
export MEDORBITS_DATA_DIR

export MEDORBITS_LOG_DIR
export MEDORBITS_REPORT_DIR
export MEDORBITS_TEST_REPORT_DIR

export MEDORBITS_PACKAGE_FILE
export MEDORBITS_SHELL_PACKAGE_FILE
export MEDORBITS_SHELL_MANIFEST_FILE

export MEDORBITS_DATABASE_ENGINE
export MEDORBITS_DATABASE_CLIENT
export MEDORBITS_DATABASE_DRIVER
export MEDORBITS_DATABASE_ENV_VAR
export MEDORBITS_DATABASE_MODULE

export MEDORBITS_MAIN_CLI
export MEDORBITS_ADMIN_CLI
export MEDORBITS_DEV_CLI

# =============================================================================
# 28. INITIALIZATION COMPLETE
# =============================================================================

MEDORBITS_COMMANDS_CONFIG_LOADED="true"

export MEDORBITS_COMMANDS_CONFIG_LOADED

# Configuration loading intentionally performs no database connections,
# filesystem cleanup, migrations, deployment, or secret output.
#
# The caller may explicitly invoke:
#
#   medorbits_config_validate
#   medorbits_config_validate_bash
#   medorbits_config_summary

# =============================================================================
# END OF FILE
# =============================================================================
