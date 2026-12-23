#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# DATABASE MIGRATION MANAGER
#
# File: shell/commands/migrations.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-DATABASE-MIGRATIONS-002
#
# Database: PostgreSQL
# Runtime: POSIX sh
# Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
# npm: >=10.9.0
#
# Commands:
#   check
#   list
#   status
#   migrate
#   rollback
#   version
#   help
#
# Options:
#   --yes
#   --dry-run
# =============================================================================

set -eu


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME="medorbits-migrations"
CLI_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"

SCRIPT_DIR=$(
  CDPATH= cd -P "$(dirname "$0")" 2>/dev/null &&
    pwd -P
) || {
  printf '[ERROR] Cannot determine script directory.\n' >&2
  exit 1
}

PROJECT_ROOT=$(
  CDPATH= cd -P "$SCRIPT_DIR/../.." 2>/dev/null &&
    pwd -P
) || {
  printf '[ERROR] Cannot determine project root.\n' >&2
  exit 1
}

CONFIRM=false
DRY_RUN=false

COMMAND=${1:-help}

if [ "$#" -gt 0 ]; then
  shift
fi


# =============================================================================
# 02. OUTPUT HELPERS
# =============================================================================

info() {
  printf '[INFO] %s\n' "$*"
}

pass() {
  printf '[PASS] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}


# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Global Database Migration Manager

Usage:
  sh shell/commands/migrations.sh <command> [options]

Commands:
  check          Check migration prerequisites
  list           Discover migration files
  status         Run configured migration status command
  migrate        Execute configured pending migrations
  rollback       Delegate rollback to the migration framework
  version        Display CLI version
  help           Display this help

Options:
  --yes          Confirm migration or rollback execution
  --dry-run      Validate and preview without executing migration scripts

Environment:
  DATABASE_CLIENT
      Must be postgres when specified.

  DATABASE_URL
      PostgreSQL connection string, supplied securely by the runtime.

  NODE_ENV
      Set to production for production safety checks.

  MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS
      Must equal true for production migration operations.

Required root package.json scripts:
  database:migrate:status
  database:migrate
  database:migrate:rollback

Examples:
  sh shell/commands/migrations.sh check
  sh shell/commands/migrations.sh list
  sh shell/commands/migrations.sh status
  sh shell/commands/migrations.sh migrate --dry-run
  sh shell/commands/migrations.sh migrate --yes
  sh shell/commands/migrations.sh rollback --yes

Safety:
  - Migration and rollback require explicit confirmation.
  - Production operations require additional approval.
  - Dry-run does not execute migration scripts.
  - No direct SQL execution or automatic database reset.
  - Rollback behavior is controlled by the configured framework.
  - Environment files are not sourced by this script.

EOF
}


# =============================================================================
# 04. PROJECT VALIDATION
# =============================================================================

check_project() {
  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json is missing."
    return 1
  fi

  if [ -L "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json must not be a symbolic link."
    return 1
  fi

  if ! node -e '
    const fs = require("node:fs");

    try {
      const pkg = JSON.parse(
        fs.readFileSync(process.argv[1], "utf8")
      );

      if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
        process.exit(1);
      }
    } catch {
      process.exit(1);
    }
  ' "$PROJECT_ROOT/package.json"; then
    error "Root package.json is invalid."
    return 1
  fi

  return 0
}


# =============================================================================
# 05. RUNTIME VALIDATION
# =============================================================================

check_runtime() {
  if ! command -v node >/dev/null 2>&1; then
    error "Node.js is required."
    return 127
  fi

  if ! command -v npm >/dev/null 2>&1; then
    error "npm is required."
    return 127
  fi

  if ! node -e '
    const [major, minor] = process.versions.node
      .split(".")
      .map(Number);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    process.exit(supported ? 0 : 1);
  '; then
    error "Unsupported Node.js version."
    error "Required: ^22.19.0 || ^24.0.0 || >=26.0.0."
    return 1
  fi

  NPM_VERSION=$(npm --version) || {
    error "Unable to determine npm version."
    return 1
  }

  if ! printf '%s\n' "$NPM_VERSION" | node -e '
    let input = "";

    process.stdin.on("data", chunk => {
      input += chunk;
    });

    process.stdin.on("end", () => {
      const match = input.trim().match(/^(\d+)\.(\d+)\.(\d+)/);

      if (!match) {
        process.exit(1);
      }

      const major = Number(match[1]);
      const minor = Number(match[2]);

      process.exit(
        major > 10 || (major === 10 && minor >= 9)
          ? 0
          : 1
      );
    });
  '; then
    error "npm >=10.9.0 is required. Found: $NPM_VERSION"
    return 1
  fi

  pass "Node.js and npm versions are supported."
  return 0
}


# =============================================================================
# 06. PACKAGE SCRIPT INSPECTION
# =============================================================================

has_script() {
  SCRIPT_NAME=$1

  node -e '
    const fs = require("node:fs");

    try {
      const pkg = JSON.parse(
        fs.readFileSync(process.argv[1], "utf8")
      );

      const scripts = pkg.scripts || {};

      process.exit(
        typeof scripts[process.argv[2]] === "string" &&
        scripts[process.argv[2]].trim().length > 0
          ? 0
          : 1
      );
    } catch {
      process.exit(1);
    }
  ' "$PROJECT_ROOT/package.json" "$SCRIPT_NAME"
}


# =============================================================================
# 07. DATABASE CONFIGURATION VALIDATION
# =============================================================================

check_database_config() {
  if [ "${DATABASE_CLIENT:-postgres}" != "postgres" ]; then
    error "Unsupported DATABASE_CLIENT."
    error "MedOrbits database migration manager requires PostgreSQL."
    return 1
  fi

  if [ -z "${DATABASE_URL:-}" ]; then
    error "DATABASE_URL is not available in the process environment."
    error "Supply it through the approved runtime environment."
    return 1
  fi

  if ! node -e '
    const value = process.env.DATABASE_URL;

    try {
      if (!value || value.length > 8192) {
        process.exit(1);
      }

      const parsed = new URL(value);

      if (
        parsed.protocol !== "postgres:" &&
        parsed.protocol !== "postgresql:"
      ) {
        process.exit(1);
      }

      if (!parsed.hostname || !parsed.pathname ||
          parsed.pathname === "/") {
        process.exit(1);
      }

      if (parsed.port &&
          (!/^\d+$/.test(parsed.port) ||
           Number(parsed.port) < 1 ||
           Number(parsed.port) > 65535)) {
        process.exit(1);
      }

      process.exit(0);
    } catch {
      process.exit(1);
    }
  '; then
    error "DATABASE_URL is not a valid PostgreSQL connection URL."
    return 1
  fi

  pass "PostgreSQL connection configuration is present and syntactically valid."
  return 0
}


# =============================================================================
# 08. PRODUCTION SAFETY
# =============================================================================

check_production_approval() {
  if [ "${NODE_ENV:-}" = "production" ]; then
    if [ "${MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS:-}" != "true" ]; then
      error "Production migration approval is missing."
      error "Set MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS=true only after review."
      return 1
    fi

    warn "Production migration approval is present."
    warn "Verify backup, migration plan and rollback strategy before proceeding."
  fi

  return 0
}


# =============================================================================
# 09. OPERATOR CONFIRMATION
# =============================================================================

require_confirmation() {
  if [ "$CONFIRM" != "true" ]; then
    error "This operation requires explicit --yes confirmation."
    return 1
  fi

  return 0
}


# =============================================================================
# 10. MIGRATION DIRECTORY DISCOVERY
# =============================================================================

list_migrations() {
  FOUND=false
  DIRECTORY_COUNT=0
  FILE_COUNT=0

  if ! command -v find >/dev/null 2>&1; then
    error "find command is required."
    return 1
  fi

  for RELATIVE_DIR in \
    database/migrations \
    db/migrations \
    migrations \
    src/database/migrations
  do
    DIRECTORY="$PROJECT_ROOT/$RELATIVE_DIR"

    if [ -d "$DIRECTORY" ]; then
      if [ -L "$DIRECTORY" ]; then
        warn "Skipping symbolic-link migration directory: $RELATIVE_DIR"
        continue
      fi

      FOUND=true
      DIRECTORY_COUNT=$((DIRECTORY_COUNT + 1))

      info "Migration directory: $RELATIVE_DIR"

      FILE_LIST="$PROJECT_ROOT/.medorbits-migration-list-$$"

      if ! (
        umask 077
        : >"$FILE_LIST"
      ); then
        error "Cannot create temporary migration listing."
        return 1
      fi

      if ! find "$DIRECTORY" \
        -type d \( -name .git -o -name node_modules \) -prune -o \
        -type f -print >"$FILE_LIST"; then
        rm -f "$FILE_LIST"
        error "Unable to enumerate migration directory."
        return 1
      fi

      if [ -s "$FILE_LIST" ]; then
        while IFS= read -r MIGRATION_FILE; do
          [ -n "$MIGRATION_FILE" ] || continue

          FILE_COUNT=$((FILE_COUNT + 1))

          if [ "$MIGRATION_FILE" != "$DIRECTORY" ]; then
            printf '%s\n' "${MIGRATION_FILE#"$PROJECT_ROOT"/}"
          fi
        done <"$FILE_LIST"
      fi

      rm -f "$FILE_LIST"
    fi
  done

  if [ "$FOUND" = "false" ]; then
    warn "No conventional migration directory was discovered."
    warn "The configured migration framework may use another directory."
    return 0
  fi

  info "Migration directories discovered: $DIRECTORY_COUNT"
  info "Migration files discovered: $FILE_COUNT"

  return 0
}


# =============================================================================
# 11. MIGRATION SCRIPT VALIDATION
# =============================================================================

check_migration_scripts() {
  FAILED=0

  for SCRIPT_NAME in \
    database:migrate:status \
    database:migrate \
    database:migrate:rollback
  do
    if has_script "$SCRIPT_NAME"; then
      pass "Configured npm script: $SCRIPT_NAME"
    else
      warn "Missing npm script: $SCRIPT_NAME"
      FAILED=1
    fi
  done

  if [ "$FAILED" -ne 0 ]; then
    return 1
  fi

  return 0
}


# =============================================================================
# 12. READ-ONLY PREREQUISITE CHECK
# =============================================================================

run_check() {
  check_runtime || return $?
  check_project || return $?
  check_database_config || return $?

  if [ -d "$PROJECT_ROOT/database/migrations" ] ||
    [ -d "$PROJECT_ROOT/db/migrations" ] ||
    [ -d "$PROJECT_ROOT/migrations" ] ||
    [ -d "$PROJECT_ROOT/src/database/migrations" ]; then
    pass "A conventional migration directory exists."
  else
    warn "No conventional migration directory found."
  fi

  check_migration_scripts
}


# =============================================================================
# 13. MIGRATION COMMAND EXECUTION
# =============================================================================

run_migration_script() {
  SCRIPT_NAME=$1
  OPERATION=$2

  check_runtime || return $?
  check_project || return $?
  check_database_config || return $?

  if ! has_script "$SCRIPT_NAME"; then
    error "Migration script is not configured: $SCRIPT_NAME"
    return 2
  fi

  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    error "Dependencies are not installed."
    error "Run the approved dependency installation workflow first."
    return 1
  fi

  if [ "$DRY_RUN" = "true" ]; then
    info "Dry-run: migration script will not execute."
    info "Operation: $OPERATION"
    info "Configured npm script: $SCRIPT_NAME"
    pass "Migration command validation completed."
    return 0
  fi

  info "Starting operation: $OPERATION"
  info "Delegating to configured npm script: $SCRIPT_NAME"

  if npm --prefix "$PROJECT_ROOT" run "$SCRIPT_NAME"; then
    pass "Migration command completed: $OPERATION"
    return 0
  else
    OPERATION_STATUS=$?
    error "Migration command failed: $OPERATION"
    return "$OPERATION_STATUS"
  fi
}


# =============================================================================
# 14. ARGUMENT PARSING
# =============================================================================

while [ "$#" -gt 0 ]; do
  case "$1" in
    --yes)
      CONFIRM=true
      ;;

    --dry-run)
      DRY_RUN=true
      ;;

    --help|-h)
      COMMAND=help
      ;;

    *)
      error "Unsupported option: $1"
      usage >&2
      exit 2
      ;;
  esac

  shift
done


# =============================================================================
# 15. COMMAND DISPATCH
# =============================================================================

cd "$PROJECT_ROOT"

case "$COMMAND" in
  check)
    if [ "$CONFIRM" = "true" ] || [ "$DRY_RUN" = "true" ]; then
      warn "Options --yes and --dry-run are unnecessary for check."
    fi

    run_check
    ;;

  list)
    check_project
    list_migrations
    ;;

  status)
    if [ "$CONFIRM" = "true" ]; then
      warn "--yes is unnecessary for status."
    fi

    if [ "$DRY_RUN" = "true" ]; then
      info "Dry-run: configured status script will not execute."
      check_runtime
      check_project
      check_database_config
      has_script database:migrate:status ||
        {
          error "Migration status script is not configured."
          exit 2
        }
    else
      run_migration_script \
        "database:migrate:status" \
        "migration status"
    fi
    ;;

  migrate)
    require_confirmation
    check_production_approval

    run_migration_script \
      "database:migrate" \
      "migration execution"
    ;;

  rollback)
    require_confirmation
    check_production_approval

    run_migration_script \
      "database:migrate:rollback" \
      "migration rollback"
    ;;

  version|--version|-v)
    printf '%s %s\n' "$APP_NAME" "$CLI_VERSION"
    ;;

  help|-h|--help)
    usage
    ;;

  *)
    error "Unknown command: $COMMAND"
    usage >&2
    exit 2
    ;;
esac

# =============================================================================
# END OF FILE
# =============================================================================
