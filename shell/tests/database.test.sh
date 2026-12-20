#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/tests/database.test.sh
# Version: 2.0.0
# Policy: MO-DATABASE-TEST-002
#
# PURPOSE
#   - Validate database configuration and runtime requirements.
#   - Validate PostgreSQL configuration files.
#   - Validate the centralized database module.
#   - Validate database driver availability.
#   - Check optional PostgreSQL connectivity.
#   - Discover database schemas and migrations.
#   - Execute optional repository database test commands.
#   - Generate CI-compatible test summaries.
#
# RUNTIME
#   Bash >= 4
#   Node.js >= 22.19.0
#   npm >= 10.9.0
#
# USAGE
#   bash shell/tests/database.test.sh
#   bash shell/tests/database.test.sh --strict
#   bash shell/tests/database.test.sh --help
#
# ENVIRONMENT
#   DATABASE_URL       PostgreSQL connection URL.
#   DATABASE_CLIENT    postgres (primary supported provider).
#   DATABASE_TEST_CMD  Optional repository database test command.
#   DATABASE_REQUIRED  true or false.
#   DATABASE_TEST_SKIP_CONNECTIVITY  true or false.
#
# CONFIGURATION
#   src/config/database/
#
# DATABASE MODULE
#   src/database/database.js
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

readonly SCRIPT_NAME="database.test.sh"
readonly SCRIPT_VERSION="2.0.0"

readonly ROOT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." &&
  pwd -P
)"

readonly DATABASE_CONFIG_DIR="${ROOT_DIR}/src/config/database"
readonly DATABASE_MODULE="${ROOT_DIR}/src/database/database.js"
readonly PACKAGE_FILE="${ROOT_DIR}/package.json"

readonly MIN_NODE_VERSION="22.19.0"
readonly MIN_NPM_VERSION="10.9.0"

readonly LOG_DIR="${ROOT_DIR}/reports/tests"
readonly LOG_FILE="${LOG_DIR}/database-test.log"

STRICT_MODE=false
DATABASE_REQUIRED="${DATABASE_REQUIRED:-false}"
SKIP_CONNECTIVITY="${DATABASE_TEST_SKIP_CONNECTIVITY:-false}"

TOTAL=0
PASSED=0
FAILED=0
SKIPPED=0
WARNINGS=0

declare -a FAILURES=()
declare -a SKIPS=()

START_TIME="$(date +%s)"
CURRENT_STEP="initialization"

mkdir -p -- "${LOG_DIR}"

# =============================================================================
# 01. LOGGING
# =============================================================================

timestamp() {
  date -u '+%Y-%m-%dT%H:%M:%SZ'
}

log() {
  local level="$1"
  shift

  local message="[$(timestamp)] [${level}] $*"

  printf '%s\n' "${message}" | tee -a "${LOG_FILE}"
}

info() {
  log "INFO" "$@"
}

success() {
  log "PASS" "$@"
}

warning() {
  WARNINGS=$((WARNINGS + 1))
  log "WARN" "$@" >&2
}

error() {
  log "FAIL" "$@" >&2
}

# =============================================================================
# 02. TEST RESULT MANAGEMENT
# =============================================================================

record_pass() {
  TOTAL=$((TOTAL + 1))
  PASSED=$((PASSED + 1))
  success "$1"
}

record_fail() {
  TOTAL=$((TOTAL + 1))
  FAILED=$((FAILED + 1))
  FAILURES+=("$1")
  error "$1"
}

record_skip() {
  TOTAL=$((TOTAL + 1))
  SKIPPED=$((SKIPPED + 1))
  SKIPS+=("$1")
  warning "SKIPPED: $1"
}

run_check() {
  local description="$1"
  shift

  if "$@"; then
    record_pass "${description}"
  else
    record_fail "${description}"
  fi
}

# =============================================================================
# 03. CI SUMMARY
# =============================================================================

write_ci_summary() {
  local result="$1"
  local duration="$2"

  [[ -n "${GITHUB_STEP_SUMMARY:-}" ]] || return 0

  {
    echo "## MedOrbits Database Test Report"
    echo
    echo "- Version: ${SCRIPT_VERSION}"
    echo "- Result: **${result}**"
    echo "- Duration: ${duration}s"
    echo "- Total: ${TOTAL}"
    echo "- Passed: ${PASSED}"
    echo "- Failed: ${FAILED}"
    echo "- Skipped: ${SKIPPED}"
    echo "- Warnings: ${WARNINGS}"
    echo
    echo "### Database configuration"
    echo "- Configuration: \`src/config/database/\`"
    echo "- Database module: \`src/database/database.js\`"
    echo "- Provider: PostgreSQL"
    echo
    echo "### Failures"

    if (( ${#FAILURES[@]} == 0 )); then
      echo "None."
    else
      for item in "${FAILURES[@]}"; do
        echo "- ${item}"
      done
    fi

    echo
    echo "### Skipped checks"

    if (( ${#SKIPS[@]} == 0 )); then
      echo "None."
    else
      for item in "${SKIPS[@]}"; do
        echo "- ${item}"
      done
    fi

    echo
    echo "Log: \`${LOG_FILE#${ROOT_DIR}/}\`"
  } >> "${GITHUB_STEP_SUMMARY}"
}

# =============================================================================
# 04. EXIT HANDLING
# =============================================================================

finish() {
  local exit_code=$?
  local end_time
  local duration
  local result

  end_time="$(date +%s)"
  duration=$((end_time - START_TIME))

  if (( exit_code == 0 && FAILED == 0 )); then
    result="PASSED"
  else
    result="FAILED"
  fi

  log "SUMMARY" "Result: ${result}"
  log "SUMMARY" "Total: ${TOTAL}"
  log "SUMMARY" "Passed: ${PASSED}"
  log "SUMMARY" "Failed: ${FAILED}"
  log "SUMMARY" "Skipped: ${SKIPPED}"
  log "SUMMARY" "Warnings: ${WARNINGS}"
  log "SUMMARY" "Duration: ${duration}s"

  write_ci_summary "${result}" "${duration}"

  if (( exit_code != 0 )); then
    log "ERROR" "Stopped during: ${CURRENT_STEP}"
  fi

  exit "${exit_code}"
}

on_error() {
  local exit_code="$1"
  local line="$2"
  local command="$3"

  log "ERROR" "Unexpected execution failure."
  log "ERROR" "Exit code: ${exit_code}"
  log "ERROR" "Line: ${line}"
  log "ERROR" "Command: ${command}"

  exit "${exit_code}"
}

trap finish EXIT
trap 'on_error "$?" "$LINENO" "$BASH_COMMAND"' ERR

# =============================================================================
# 05. COMMAND-LINE ARGUMENTS
# =============================================================================

show_help() {
  cat <<'EOF'
MedOrbits Database Test Suite

Usage:
  bash shell/tests/database.test.sh [options]

Options:
  --strict    Require database connection configuration.
  --help      Display help.

Environment:
  DATABASE_URL
  DATABASE_CLIENT
  DATABASE_TEST_CMD
  DATABASE_REQUIRED
  DATABASE_TEST_SKIP_CONNECTIVITY

Database configuration:
  src/config/database/

Database module:
  src/database/database.js
EOF
}

for argument in "$@"; do
  case "${argument}" in
    --strict)
      STRICT_MODE=true
      DATABASE_REQUIRED=true
      ;;
    --help|-h)
      show_help
      exit 0
      ;;
    *)
      printf '[ERROR] Unknown argument: %s\n' "${argument}" >&2
      show_help
      exit 2
      ;;
  esac
done

case "${DATABASE_REQUIRED,,}" in
  true|false) ;;
  *)
    printf '[ERROR] DATABASE_REQUIRED must be true or false.\n' >&2
    exit 2
    ;;
esac

case "${SKIP_CONNECTIVITY,,}" in
  true|false) ;;
  *)
    printf '[ERROR] DATABASE_TEST_SKIP_CONNECTIVITY must be true or false.\n' >&2
    exit 2
    ;;
esac

# =============================================================================
# 06. VERSION VALIDATION
# =============================================================================

version_at_least() {
  local actual="$1"
  local required="$2"

  node - "${actual}" "${required}" <<'NODE'
const actual = process.argv[2].split('.').map(Number);
const required = process.argv[3].split('.').map(Number);

for (let i = 0; i < 3; i += 1) {
  const a = actual[i] || 0;
  const b = required[i] || 0;

  if (a > b) process.exit(0);
  if (a < b) process.exit(1);
}

process.exit(0);
NODE
}

check_bash_version() {
  (( BASH_VERSINFO[0] >= 4 ))
}

check_node_runtime() {
  command -v node >/dev/null 2>&1 || return 1

  local version
  version="$(node --version)"
  version="${version#v}"

  version_at_least "${version}" "${MIN_NODE_VERSION}"
}

check_npm_runtime() {
  command -v npm >/dev/null 2>&1 || return 1

  local version
  version="$(npm --version)"

  version_at_least "${version}" "${MIN_NPM_VERSION}"
}

# =============================================================================
# 07. REPOSITORY VALIDATION
# =============================================================================

CURRENT_STEP="repository validation"

info "Starting ${SCRIPT_NAME} version ${SCRIPT_VERSION}"
info "Repository: ${ROOT_DIR}"
info "Database configuration: src/config/database/"
info "Database module: src/database/database.js"

run_check "Repository root exists" test -d "${ROOT_DIR}"

run_check "Bash >= 4 is available" check_bash_version

run_check "Node.js >= ${MIN_NODE_VERSION} is available" check_node_runtime

run_check "npm >= ${MIN_NPM_VERSION} is available" check_npm_runtime

run_check "Root package.json exists" test -f "${PACKAGE_FILE}"

run_check "Database configuration directory exists" \
  test -d "${DATABASE_CONFIG_DIR}"

run_check "Database module exists" test -f "${DATABASE_MODULE}"

# =============================================================================
# 08. REQUIRED DATABASE CONFIGURATION FILES
# =============================================================================

CURRENT_STEP="database configuration validation"

readonly CONFIG_FILES=(
  "health-check.config.json"
  "migrations.config.json"
  "pool.config.json"
  "retention.config.json"
  "seeds.config.json"
  "ssl.config.json"
  "transactions.config.json"
)

validate_json_file() {
  local file="$1"

  [[ -f "${file}" && -r "${file}" ]] || return 1

  node - "${file}" <<'NODE'
const fs = require('node:fs');

const file = process.argv[2];

try {
  const content = fs.readFileSync(file, 'utf8');

  if (!content.trim()) {
    throw new Error('File is empty.');
  }

  const parsed = JSON.parse(content);

  if (
    parsed === null ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed)
  ) {
    throw new Error('Configuration root must be an object.');
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
}

if [[ -d "${DATABASE_CONFIG_DIR}" ]]; then
  for filename in "${CONFIG_FILES[@]}"; do
    config_file="${DATABASE_CONFIG_DIR}/${filename}"

    if [[ -f "${config_file}" ]]; then
      run_check "Valid database JSON: ${filename}" \
        validate_json_file "${config_file}"
    else
      record_fail "Required database configuration missing: ${filename}"
    fi
  done
else
  record_skip "Database JSON validation requires src/config/database/"
fi

# =============================================================================
# 09. DATABASE MODULE VALIDATION
# =============================================================================

CURRENT_STEP="database module validation"

check_database_module_syntax() {
  node --check "${DATABASE_MODULE}"
}

check_database_module_exports() {
  node - "${DATABASE_MODULE}" "${ROOT_DIR}" <<'NODE'
const path = require('node:path');
const { createRequire } = require('node:module');

const modulePath = process.argv[2];
const rootDir = process.argv[3];

try {
  const requireFromRoot = createRequire(
    path.join(rootDir, 'package.json')
  );

  const pgPath = requireFromRoot.resolve('pg');

  if (!pgPath) {
    throw new Error('PostgreSQL driver unavailable.');
  }

  const database = require(modulePath);

  const requiredExports = [
    'database',
    'initializeDatabase',
    'closeDatabase',
    'query',
    'transaction',
    'healthCheck',
    'getDatabaseState',
    'getPoolStatistics',
  ];

  for (const name of requiredExports) {
    if (!(name in database)) {
      throw new Error(`Missing database export: ${name}`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
}

if [[ -f "${DATABASE_MODULE}" ]]; then
  run_check "Database module JavaScript syntax is valid" \
    check_database_module_syntax

  if [[ -f "${PACKAGE_FILE}" ]]; then
    run_check "Database module exports are available" \
      check_database_module_exports
  fi
else
  record_skip "Database module validation requires src/database/database.js"
fi

# =============================================================================
# 10. DATABASE ENVIRONMENT VALIDATION
# =============================================================================

CURRENT_STEP="database environment validation"

check_database_client() {
  [[ "${DATABASE_CLIENT:-}" == "postgres" ]]
}

check_database_url_format() {
  [[ -n "${DATABASE_URL:-}" ]] || return 1

  node - "${DATABASE_URL}" <<'NODE'
const value = process.argv[2];

try {
  const parsed = new URL(value);

  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('Only PostgreSQL URLs are supported.');
  }

  if (!parsed.hostname || !parsed.pathname || parsed.pathname === '/') {
    throw new Error('PostgreSQL URL is missing connection information.');
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
}

if [[ -n "${DATABASE_CLIENT:-}" ]]; then
  run_check "DATABASE_CLIENT is PostgreSQL" check_database_client
else
  record_skip "DATABASE_CLIENT is not configured"
fi

if [[ -n "${DATABASE_URL:-}" ]]; then
  run_check "DATABASE_URL has valid PostgreSQL format" \
    check_database_url_format
else
  record_skip "DATABASE_URL is not configured"
fi

# =============================================================================
# 11. POSTGRESQL DRIVER VALIDATION
# =============================================================================

CURRENT_STEP="PostgreSQL driver validation"

check_postgres_driver() {
  node - "${ROOT_DIR}" <<'NODE'
const path = require('node:path');
const { createRequire } = require('node:module');

try {
  const requireFromRoot = createRequire(
    path.join(process.argv[2], 'package.json')
  );

  requireFromRoot.resolve('pg');
} catch {
  process.exit(1);
}
NODE
}

if check_postgres_driver; then
  record_pass "PostgreSQL Node.js driver pg is installed"
else
  record_fail "PostgreSQL Node.js driver pg is missing"
fi

# =============================================================================
# 12. DATABASE CONNECTIVITY
# =============================================================================

CURRENT_STEP="PostgreSQL connectivity validation"

check_postgres_connection() {
  command -v pg_isready >/dev/null 2>&1 || return 2

  pg_isready -d "${DATABASE_URL}" >/dev/null 2>&1
}

if [[ "${SKIP_CONNECTIVITY,,}" == "true" ]]; then
  record_skip "Connectivity validation disabled by configuration"
elif [[ -n "${DATABASE_URL:-}" ]]; then
  if [[ "${DATABASE_CLIENT:-postgres}" == "postgres" ]]; then
    if check_postgres_connection; then
      record_pass "PostgreSQL server is reachable"
    else
      status=$?

      if (( status == 2 )); then
        record_skip "pg_isready is not installed"
      else
        if [[ "${DATABASE_REQUIRED,,}" == "true" ]]; then
          record_fail "PostgreSQL server is not reachable"
        else
          record_skip "PostgreSQL server is not reachable"
        fi
      fi
    fi
  else
    record_skip "PostgreSQL connectivity requires DATABASE_CLIENT=postgres"
  fi
else
  record_skip "Connectivity validation requires DATABASE_URL"
fi

# =============================================================================
# 13. DATABASE SCHEMA AND MIGRATION DISCOVERY
# =============================================================================

CURRENT_STEP="schema and migration discovery"

readonly SCHEMA_DIRS=(
  "${ROOT_DIR}/database"
  "${ROOT_DIR}/db"
  "${ROOT_DIR}/migrations"
  "${ROOT_DIR}/src/database"
  "${ROOT_DIR}/src/db"
  "${ROOT_DIR}/src/migrations"
  "${ROOT_DIR}/shell/database"
  "${ROOT_DIR}/shell/migrations"
)

SCHEMA_COUNT=0

for directory in "${SCHEMA_DIRS[@]}"; do
  [[ -d "${directory}" ]] || continue

  while IFS= read -r -d '' schema_file; do
    SCHEMA_COUNT=$((SCHEMA_COUNT + 1))

    relative_path="${schema_file#"${ROOT_DIR}/"}"

    if [[ -s "${schema_file}" ]]; then
      record_pass "Non-empty schema or migration: ${relative_path}"
    else
      record_fail "Empty schema or migration: ${relative_path}"
    fi
  done < <(
    find "${directory}" \
      -type d \
      \( -name node_modules -o -name .git \) -prune \
      -o \
      -type f \
      \( \
        -name '*.sql' \
        -o -name '*.prisma' \
        -o -name '*.migration.js' \
        -o -name '*.migration.cjs' \
        -o -name '*.migration.mjs' \
      \) \
      -print0
  )
done

if (( SCHEMA_COUNT == 0 )); then
  record_skip "No schema or migration files discovered"
fi

# =============================================================================
# 14. OPTIONAL DATABASE TEST COMMAND
# =============================================================================

CURRENT_STEP="optional database test command"

if [[ -n "${DATABASE_TEST_CMD:-}" ]]; then
  info "Executing configured DATABASE_TEST_CMD"

  if (
    cd "${ROOT_DIR}"
    bash -o pipefail -c "${DATABASE_TEST_CMD}"
  ); then
    record_pass "DATABASE_TEST_CMD completed successfully"
  else
    record_fail "DATABASE_TEST_CMD failed"
  fi
else
  record_skip "DATABASE_TEST_CMD is not configured"
fi

# =============================================================================
# 15. PACKAGE SCRIPT DISCOVERY
# =============================================================================

CURRENT_STEP="package script validation"

check_package_script() {
  local script_name="$1"

  node - "${PACKAGE_FILE}" "${script_name}" <<'NODE'
const fs = require('node:fs');

try {
  const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

  if (typeof pkg.scripts?.[process.argv[3]] !== 'string') {
    process.exit(1);
  }
} catch {
  process.exit(1);
}
NODE
}

if [[ -f "${PACKAGE_FILE}" ]]; then
  for script_name in \
    "db:migrate" \
    "db:seed" \
    "db:test" \
    "test:database"
  do
    if check_package_script "${script_name}"; then
      record_pass "npm script exists: ${script_name}"
    else
      record_skip "Optional npm script not defined: ${script_name}"
    fi
  done
fi

# =============================================================================
# 16. STRICT MODE
# =============================================================================

CURRENT_STEP="strict-mode validation"

if [[ "${DATABASE_REQUIRED,,}" == "true" ]]; then
  [[ -n "${DATABASE_URL:-}" ]] \
    || record_fail "Database is required but DATABASE_URL is missing"

  [[ "${DATABASE_CLIENT:-}" == "postgres" ]] \
    || record_fail "Database is required but DATABASE_CLIENT is not postgres"

  if [[ "${SKIP_CONNECTIVITY,,}" == "true" ]]; then
    record_fail "Strict mode cannot skip database connectivity validation"
  fi
fi

# =============================================================================
# 17. FINAL REPORT
# =============================================================================

CURRENT_STEP="final reporting"

printf '\n'
printf '%s\n' "============================================================"
printf '%s\n' "MEDORBITS DATABASE TEST REPORT"
printf '%s\n' "============================================================"

printf 'Version      : %s\n' "${SCRIPT_VERSION}"
printf 'Provider     : PostgreSQL\n'
printf 'Total checks : %s\n' "${TOTAL}"
printf 'Passed       : %s\n' "${PASSED}"
printf 'Failed       : %s\n' "${FAILED}"
printf 'Skipped      : %s\n' "${SKIPPED}"
printf 'Warnings     : %s\n' "${WARNINGS}"

printf '%s\n' "------------------------------------------------------------"

if (( ${#FAILURES[@]} > 0 )); then
  printf '%s\n' "FAILED CHECKS:"

  for item in "${FAILURES[@]}"; do
    printf ' - %s\n' "${item}"
  done

  printf '%s\n' "------------------------------------------------------------"
fi

if (( ${#SKIPS[@]} > 0 )); then
  printf '%s\n' "SKIPPED CHECKS:"

  for item in "${SKIPS[@]}"; do
    printf ' - %s\n' "${item}"
  done

  printf '%s\n' "------------------------------------------------------------"
fi

if (( FAILED > 0 )); then
  printf '%s\n' "RESULT: FAILED"
  exit 1
fi

printf '%s\n' "RESULT: PASSED"
exit 0

# =============================================================================
# END OF FILE
# =============================================================================
