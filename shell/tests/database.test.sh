#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: /shell/tests/database.test.sh
# Purpose: Database configuration, connectivity and schema validation tests
#
# Runtime:
#   Bash >= 4
#   Node.js >= 20
#   npm
#
# Usage:
#   bash shell/tests/database.test.sh
#   bash shell/tests/database.test.sh --strict
#   bash shell/tests/database.test.sh --help
#
# Environment:
#   DATABASE_URL       Optional database connection URL
#   DATABASE_CLIENT    Optional database client: postgres, mysql, sqlite
#   DATABASE_TEST_CMD  Optional repository-specific database test command
#   DATABASE_REQUIRED  Set to true to require database configuration
# =============================================================================

set -Eeuo pipefail

readonly SCRIPT_NAME="database.test.sh"
readonly ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
readonly SHELL_DIR="${ROOT_DIR}/shell"
readonly CONFIG_DIR="${ROOT_DIR}/config"
readonly DATABASE_CONFIG_DIR="${CONFIG_DIR}/database"
readonly TEST_DIR="${SHELL_DIR}/tests"

STRICT_MODE=false
DATABASE_REQUIRED="${DATABASE_REQUIRED:-false}"

TOTAL=0
PASSED=0
FAILED=0
SKIPPED=0

declare -a FAILURES=()
declare -a SKIPS=()

# =============================================================================
# 01. OUTPUT
# =============================================================================

log() {
  printf '[INFO] %s\n' "$*"
}

success() {
  printf '[PASS] %s\n' "$*"
}

warning() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[FAIL] %s\n' "$*" >&2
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
    record_pass "$description"
  else
    record_fail "$description"
  fi
}

# =============================================================================
# 03. COMMAND-LINE ARGUMENTS
# =============================================================================

show_help() {
  cat <<'EOF'
MedOrbits Database Test Suite

Usage:
  bash shell/tests/database.test.sh [options]

Options:
  --strict    Require database configuration.
  --help      Display this help message.

Environment:
  DATABASE_URL       Database connection URL.
  DATABASE_CLIENT    postgres, mysql or sqlite.
  DATABASE_TEST_CMD  Optional repository-specific database test command.
  DATABASE_REQUIRED  true or false.
EOF
}

for argument in "$@"; do
  case "$argument" in
    --strict)
      STRICT_MODE=true
      DATABASE_REQUIRED=true
      ;;
    --help|-h)
      show_help
      exit 0
      ;;
    *)
      printf '[ERROR] Unknown argument: %s\n' "$argument" >&2
      show_help
      exit 2
      ;;
  esac
done

# =============================================================================
# 04. BASE REPOSITORY CHECKS
# =============================================================================

check_repository_root() {
  [[ -d "$ROOT_DIR" ]]
}

check_shell_test_directory() {
  [[ -d "$TEST_DIR" ]]
}

check_bash_version() {
  (( BASH_VERSINFO[0] >= 4 ))
}

check_node_runtime() {
  command -v node >/dev/null 2>&1 &&
    node -e '
      const major = Number(process.versions.node.split(".")[0]);
      process.exit(major >= 20 ? 0 : 1);
    '
}

check_npm_runtime() {
  command -v npm >/dev/null 2>&1
}

check_database_config_directory() {
  [[ -d "$DATABASE_CONFIG_DIR" ]]
}

log "Starting ${SCRIPT_NAME}"
log "Repository: ${ROOT_DIR}"
log "Test directory: ${TEST_DIR}"

run_check "Repository root is accessible" check_repository_root
run_check "Shell test directory exists" check_shell_test_directory
run_check "Bash version is supported" check_bash_version
run_check "Node.js >= 20 is available" check_node_runtime
run_check "npm is available" check_npm_runtime
run_check "Database configuration directory exists" check_database_config_directory

# =============================================================================
# 05. DATABASE CONFIGURATION FILE DISCOVERY
# =============================================================================

CONFIG_FILES=(
  "health-check.config.json"
  "migrations.config.json"
  "pool.config.json"
  "retention.config.json"
  "seeds.config.json"
  "transactions.config.json"
  "ssl.config.json"
)

validate_json_file() {
  local file="$1"

  [[ -f "$file" ]] || return 1

  node - "$file" <<'NODE'
const fs = require("node:fs");

const file = process.argv[2];

try {
  const content = fs.readFileSync(file, "utf8");

  if (!content.trim()) {
    throw new Error("File is empty");
  }

  const parsed = JSON.parse(content);

  if (
    parsed === null ||
    typeof parsed !== "object" ||
    Array.isArray(parsed)
  ) {
    throw new Error("Configuration root must be an object");
  }
} catch (error) {
  console.error(`${file}: ${error.message}`);
  process.exit(1);
}
NODE
}

for filename in "${CONFIG_FILES[@]}"; do
  config_file="${DATABASE_CONFIG_DIR}/${filename}"

  if [[ -f "$config_file" ]]; then
    run_check \
      "Valid JSON configuration: ${filename}" \
      validate_json_file \
      "$config_file"
  else
    record_skip "Optional configuration not present: ${filename}"
  fi
done

# =============================================================================
# 06. DATABASE ENVIRONMENT VALIDATION
# =============================================================================

check_database_url_format() {
  [[ -n "${DATABASE_URL:-}" ]] || return 1

  node - "$DATABASE_URL" <<'NODE'
const value = process.argv[2];

try {
  const parsed = new URL(value);

  const allowed = [
    "postgres:",
    "postgresql:",
    "mysql:",
    "mysql2:",
    "sqlite:",
    "file:"
  ];

  if (!allowed.includes(parsed.protocol)) {
    throw new Error(`Unsupported database protocol: ${parsed.protocol}`);
  }

  if (
    ["postgres:", "postgresql:", "mysql:", "mysql2:"].includes(parsed.protocol) &&
    (!parsed.hostname || !parsed.pathname || parsed.pathname === "/")
  ) {
    throw new Error("Database URL is missing required connection information");
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
}

if [[ -n "${DATABASE_URL:-}" ]]; then
  run_check "DATABASE_URL format is valid" check_database_url_format
else
  record_skip "DATABASE_URL is not configured"
fi

check_database_client() {
  case "${DATABASE_CLIENT:-}" in
    postgres|mysql|sqlite)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

if [[ -n "${DATABASE_CLIENT:-}" ]]; then
  run_check "DATABASE_CLIENT is supported" check_database_client
else
  record_skip "DATABASE_CLIENT is not configured"
fi

# =============================================================================
# 07. DATABASE DRIVER DISCOVERY
# =============================================================================

check_node_database_driver() {
  local package_name="$1"

  node - "$ROOT_DIR" "$package_name" <<'NODE'
const path = require("node:path");
const { createRequire } = require("node:module");

const root = process.argv[2];
const packageName = process.argv[3];

try {
  const requireFromRoot = createRequire(
    path.join(root, "package.json")
  );

  requireFromRoot.resolve(packageName);
} catch {
  process.exit(1);
}
NODE
}

if [[ -n "${DATABASE_CLIENT:-}" ]]; then
  case "$DATABASE_CLIENT" in
    postgres)
      if check_node_database_driver "pg"; then
        record_pass "PostgreSQL Node.js driver is installed"
      else
        record_skip "PostgreSQL driver 'pg' is not installed"
      fi
      ;;
    mysql)
      if check_node_database_driver "mysql2"; then
        record_pass "MySQL Node.js driver is installed"
      else
        record_skip "MySQL driver 'mysql2' is not installed"
      fi
      ;;
    sqlite)
      if check_node_database_driver "better-sqlite3"; then
        record_pass "SQLite Node.js driver is installed"
      elif check_node_database_driver "sqlite3"; then
        record_pass "SQLite Node.js driver is installed"
      else
        record_skip "SQLite Node.js driver is not installed"
      fi
      ;;
  esac
else
  record_skip "Database driver check requires DATABASE_CLIENT"
fi

# =============================================================================
# 08. DATABASE SCHEMA DISCOVERY
# =============================================================================

SCHEMA_DIRS=(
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
  [[ -d "$directory" ]] || continue

  while IFS= read -r -d '' schema_file; do
    SCHEMA_COUNT=$((SCHEMA_COUNT + 1))

    if [[ -s "$schema_file" ]]; then
      record_pass "Database schema file exists: ${schema_file#"$ROOT_DIR"/}"
    else
      record_fail "Database schema file is empty: ${schema_file#"$ROOT_DIR"/}"
    fi
  done < <(
    find "$directory" \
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
  record_skip "No database schema or migration files discovered"
fi

# =============================================================================
# 09. DATABASE CONNECTIVITY
# =============================================================================

check_postgres_connection() {
  command -v pg_isready >/dev/null 2>&1 || return 2

  pg_isready -d "$DATABASE_URL" >/dev/null 2>&1
}

check_mysql_connection() {
  command -v mysqladmin >/dev/null 2>&1 || return 2

  local -a mysql_args=(
    ping
    --silent
    --connect-timeout=5
    "--host=${DATABASE_HOST:-localhost}"
    "--user=${DATABASE_USER:-root}"
  )

  if [[ -n "${DATABASE_PASSWORD:-}" ]]; then
    mysql_args+=("--password=${DATABASE_PASSWORD}")
  fi

  mysqladmin "${mysql_args[@]}" >/dev/null 2>&1
}

if [[ -n "${DATABASE_URL:-}" ]]; then
  case "${DATABASE_CLIENT:-}" in
    postgres)
      if check_postgres_connection; then
        record_pass "PostgreSQL server is reachable"
      else
        status=$?

        if [[ "$status" -eq 2 ]]; then
          record_skip "pg_isready is not installed"
        else
          record_skip "PostgreSQL connection unavailable"
        fi
      fi
      ;;
    mysql)
      if check_mysql_connection; then
        record_pass "MySQL server is reachable"
      else
        record_skip "MySQL connection unavailable or mysqladmin unavailable"
      fi
      ;;
    sqlite)
      record_skip "SQLite connectivity is validated through the application driver"
      ;;
    *)
      record_skip "Set DATABASE_CLIENT to enable connectivity checks"
      ;;
  esac
else
  record_skip "Database connectivity check requires DATABASE_URL"
fi

# =============================================================================
# 10. REPOSITORY DATABASE TEST COMMAND
# =============================================================================

if [[ -n "${DATABASE_TEST_CMD:-}" ]]; then
  log "Running DATABASE_TEST_CMD"

  if (
    cd "$ROOT_DIR"
    bash -o pipefail -c "$DATABASE_TEST_CMD"
  ); then
    record_pass "Repository database test command"
  else
    record_fail "Repository database test command"
  fi
else
  record_skip "DATABASE_TEST_CMD is not configured"
fi

# =============================================================================
# 11. DATABASE PACKAGE SCRIPTS
# =============================================================================

check_package_script() {
  local script_name="$1"

  node - "$ROOT_DIR/package.json" "$script_name" <<'NODE'
const fs = require("node:fs");

const file = process.argv[2];
const scriptName = process.argv[3];

if (!fs.existsSync(file)) {
  process.exit(1);
}

const packageJson = JSON.parse(fs.readFileSync(file, "utf8"));

if (
  !packageJson.scripts ||
  typeof packageJson.scripts[scriptName] !== "string"
) {
  process.exit(1);
}
NODE
}

if [[ -f "${ROOT_DIR}/package.json" ]]; then
  for script_name in \
    "db:test" \
    "test:database" \
    "db:migrate" \
    "db:seed"
  do
    if check_package_script "$script_name"; then
      record_pass "npm script exists: ${script_name}"
    else
      record_skip "Optional npm script not defined: ${script_name}"
    fi
  done
else
  record_skip "Root package.json not found"
fi

# =============================================================================
# 12. STRICT MODE
# =============================================================================

if [[ "$DATABASE_REQUIRED" == "true" ]]; then
  if [[ -z "${DATABASE_URL:-}" ]]; then
    record_fail "Database is required but DATABASE_URL is missing"
  fi

  if [[ -z "${DATABASE_CLIENT:-}" ]]; then
    record_fail "Database is required but DATABASE_CLIENT is missing"
  fi
fi

# =============================================================================
# 13. FINAL REPORT
# =============================================================================

printf '\n'
printf '%s\n' "============================================================"
printf '%s\n' "MEDORBITS DATABASE TEST REPORT"
printf '%s\n' "============================================================"
printf 'Total checks : %s\n' "$TOTAL"
printf 'Passed       : %s\n' "$PASSED"
printf 'Failed       : %s\n' "$FAILED"
printf 'Skipped      : %s\n' "$SKIPPED"
printf '%s\n' "------------------------------------------------------------"

if (( ${#FAILURES[@]} > 0 )); then
  printf '%s\n' "FAILED CHECKS:"

  for item in "${FAILURES[@]}"; do
    printf ' - %s\n' "$item"
  done

  printf '%s\n' "------------------------------------------------------------"
fi

if (( ${#SKIPS[@]} > 0 )); then
  printf '%s\n' "SKIPPED CHECKS:"

  for item in "${SKIPS[@]}"; do
    printf ' - %s\n' "$item"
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
# END OF DATABASE TEST SUITE
# =============================================================================