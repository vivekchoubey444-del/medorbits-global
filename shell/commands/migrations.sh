#!/usr/bin/env sh
# =============================================================================
# MEDORBITS DATABASE MIGRATION MANAGER
# File: shell/commands/migrations.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Database: PostgreSQL
# Runtime: POSIX sh | Node.js >=22.13.0 | npm >=10.8.0
# =============================================================================

set -eu

APP_NAME="medorbits-migrations"
CLI_VERSION="1.0.0"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd -P)"

CONFIRM="false"
COMMAND="${1:-help}"

if [ "$#" -gt 0 ]; then
  shift
fi

# Output helpers.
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

usage() {
  cat <<'EOF'
MedOrbits Database Migration Manager

Usage:
  sh shell/commands/migrations.sh <command> [options]

Commands:
  check          Check migration prerequisites
  list           List discovered migration files
  status         Run configured migration status command
  migrate        Execute pending migrations
  rollback       Delegate rollback to the configured migration system
  version        Display CLI version
  help           Display this help message

Options:
  --yes          Confirm migration or rollback execution

Environment:
  DATABASE_URL
      Database connection string, supplied securely by the runtime.

  NODE_ENV
      Set to production for production safety checks.

  MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS
      Must equal true to authorize production migration operations.

Required root package.json scripts:
  database:migrate:status
  database:migrate
  database:migrate:rollback

Examples:
  sh shell/commands/migrations.sh check
  sh shell/commands/migrations.sh list
  sh shell/commands/migrations.sh status
  sh shell/commands/migrations.sh migrate --yes
  sh shell/commands/migrations.sh rollback --yes

Safety:
  - Migration commands require explicit confirmation.
  - Production migrations require an additional environment approval.
  - No direct SQL execution or automatic database reset.
  - Rollback behavior is controlled by the configured migration framework.

EOF
}

# Validate project and runtime.
check_project() {
  [ -f "$PROJECT_ROOT/package.json" ] || {
    error "Root package.json is missing."
    exit 1
  }
}

check_runtime() {
  command -v node >/dev/null 2>&1 || {
    error "Node.js is required."
    exit 127
  }

  command -v npm >/dev/null 2>&1 || {
    error "npm is required."
    exit 127
  }

  if ! node -e '
    const [major, minor] = process.versions.node.split(".").map(Number);
    process.exit(major > 22 || (major === 22 && minor >= 13) ? 0 : 1);
  '; then
    error "Node.js >=22.13.0 is required."
    exit 1
  fi

  NPM_VERSION="$(npm --version)"

  if ! printf '%s\n' "$NPM_VERSION" | node -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const [major, minor] = input.trim().split(".").map(Number);
      process.exit(major > 10 || (major === 10 && minor >= 8) ? 0 : 1);
    });
  '; then
    error "npm >=10.8.0 is required. Found: $NPM_VERSION"
    exit 1
  fi
}

# Inspect package scripts without displaying configuration secrets.
has_script() {
  SCRIPT_NAME="$1"

  node -e '
    const fs = require("node:fs");
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    process.exit(
      Object.hasOwn(pkg.scripts ?? {}, process.argv[1]) ? 0 : 1
    );
  ' "$SCRIPT_NAME"
}

# Validate database configuration.
check_database_config() {
  if [ -z "${DATABASE_URL:-}" ]; then
    error "DATABASE_URL is not available in the process environment."
    error "Load database configuration through the approved runtime."
    return 1
  fi

  pass "DATABASE_URL is available; its value will not be displayed."
}

# Require explicit operator confirmation.
require_confirmation() {
  if [ "$CONFIRM" != "true" ]; then
    error "This operation requires --yes."
    return 1
  fi
}

# Protect production database operations.
check_production_approval() {
  if [ "${NODE_ENV:-}" = "production" ]; then
    if [ "${MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS:-}" != "true" ]; then
      error "Production migration approval is missing."
      error "Set MEDORBITS_ALLOW_PRODUCTION_MIGRATIONS=true only after review."
      return 1
    fi

    warn "Production migration approval detected."
  fi
}

# Discover supported migration directories.
list_migrations() {
  FOUND=false

  for RELATIVE_DIR in \
    database/migrations \
    db/migrations \
    migrations
  do
    DIRECTORY="$PROJECT_ROOT/$RELATIVE_DIR"

    if [ -d "$DIRECTORY" ]; then
      FOUND=true
      info "Migration directory: $RELATIVE_DIR"

      find "$DIRECTORY" \
        -type d \( -name .git -o -name node_modules \) -prune -o \
        -type f -print |
        LC_ALL=C sort
    fi
  done

  if [ "$FOUND" = "false" ]; then
    warn "No conventional migration directory was discovered."
    warn "Configure the migration directory used by your migration framework."
  fi
}

# Check configured migration operations.
check_migration_scripts() {
  check_project
  check_runtime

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
}

# Delegate to an explicitly configured root npm script.
run_migration_script() {
  SCRIPT_NAME="$1"
  OPERATION="$2"

  check_project
  check_runtime

  if ! has_script "$SCRIPT_NAME"; then
    error "Migration script is not configured: $SCRIPT_NAME"
    return 2
  fi

  check_database_config || return 1

  info "Starting migration operation: $OPERATION"
  info "Delegating to npm script: $SCRIPT_NAME"

  exec npm run "$SCRIPT_NAME"
}

# Read-only prerequisite check.
run_check() {
  check_project
  check_runtime

  check_database_config || return 1

  if [ -d "$PROJECT_ROOT/database/migrations" ] ||
    [ -d "$PROJECT_ROOT/db/migrations" ] ||
    [ -d "$PROJECT_ROOT/migrations" ]; then
    pass "A conventional migration directory exists."
  else
    warn "No conventional migration directory found."
  fi

  check_migration_scripts
}

# Parse options.
while [ "$#" -gt 0 ]; do
  case "$1" in
    --yes)
      CONFIRM="true"
      ;;
    --help|-h)
      COMMAND="help"
      ;;
    *)
      error "Unsupported option: $1"
      usage >&2
      exit 2
      ;;
  esac
  shift
done

cd "$PROJECT_ROOT"

# Command dispatch.
case "$COMMAND" in
  check)
    run_check
    ;;
  list)
    check_project
    list_migrations
    ;;
  status)
    run_migration_script \
      "database:migrate:status" \
      "migration status"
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
