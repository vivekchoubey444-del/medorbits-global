#!/usr/bin/env sh
# =============================================================================
# MEDORBITS DATABASE COMMANDS
# File: shell/commands/database.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Database: PostgreSQL
# Runtime: POSIX sh | Node.js >=22.13.0 | npm >=10.8.0
# =============================================================================

set -eu

APP_NAME="medorbits-database"
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd -P)"

cd "$PROJECT_ROOT"

# Output helpers.
info() {
  printf '[%s] %s\n' "$APP_NAME" "$*"
}

warn() {
  printf '[%s] WARNING: %s\n' "$APP_NAME" "$*" >&2
}

error() {
  printf '[%s] ERROR: %s\n' "$APP_NAME" "$*" >&2
}

usage() {
  cat <<'EOF'
MedOrbits Database Commands

Usage:
  sh shell/commands/database.sh <command> [options]

Commands:
  status          Display database configuration status
  check           Run configured database connectivity check
  migrate         Execute configured database migrations
  seed            Execute configured database seeding
  help            Display this help message

Options:
  --yes           Confirm migration or seed execution

Examples:
  sh shell/commands/database.sh status
  sh shell/commands/database.sh check
  sh shell/commands/database.sh migrate --yes
  sh shell/commands/database.sh seed --yes

Safety:
  - Database credentials are never printed.
  - Migrations and seeding require explicit confirmation.
  - No automatic database reset or destructive SQL is performed.
  - Actual database operations must be implemented by project scripts.

EOF
}

# Validate project files.
check_project() {
  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json not found."
    exit 1
  fi
}

# Validate Node.js.
check_node() {
  if ! command -v node >/dev/null 2>&1; then
    error "Node.js is required."
    exit 127
  fi

  NODE_VERSION="$(node -p 'process.versions.node')"

  if ! node -e '
    const [major, minor] = process.versions.node.split(".").map(Number);
    process.exit(
      major > 22 || (major === 22 && minor >= 13) ? 0 : 1
    );
  '; then
    error "Node.js >=22.13.0 required. Found: $NODE_VERSION"
    exit 1
  fi
}

# Validate npm.
check_npm() {
  if ! command -v npm >/dev/null 2>&1; then
    error "npm is required."
    exit 127
  fi

  NPM_VERSION="$(npm --version)"

  if ! printf '%s\n' "$NPM_VERSION" | node -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const [major, minor] = input.trim().split(".").map(Number);
      process.exit(
        major > 10 || (major === 10 && minor >= 8) ? 0 : 1
      );
    });
  '; then
    error "npm >=10.8.0 required. Found: $NPM_VERSION"
    exit 1
  fi
}

# Check for a declared npm script.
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

# Select the first available project script.
resolve_script() {
  for CANDIDATE in "$@"; do
    if has_script "$CANDIDATE"; then
      printf '%s\n' "$CANDIDATE"
      return 0
    fi
  done

  return 1
}

# Check database configuration without displaying its value.
check_database_config() {
  if [ -n "${DATABASE_URL:-}" ]; then
    info "DATABASE_URL is available in the process environment."
    return 0
  fi

  if [ -f "$PROJECT_ROOT/.env" ]; then
    warn "A .env file exists, but DATABASE_URL was not verified."
    warn "Load environment variables using the approved application configuration."
    return 1
  fi

  warn "DATABASE_URL is not available."
  return 1
}

# Display configuration status.
show_status() {
  check_project

  printf '\nMedOrbits Database Status\n'
  printf '%s\n' '-------------------------'
  printf 'Database engine: PostgreSQL (intended architecture)\n'
  printf 'Project root: %s\n' "$PROJECT_ROOT"

  if check_database_config; then
    printf 'Environment configuration: available\n'
  else
    printf 'Environment configuration: not verified\n'
  fi

  if [ -f "$PROJECT_ROOT/.env.example" ]; then
    printf 'Environment template: available\n'
  else
    printf 'Environment template: missing\n'
  fi

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    printf 'Dependency lockfile: available\n'
  else
    printf 'Dependency lockfile: missing\n'
  fi

  if has_script db:check; then
    printf 'Connectivity script: configured (db:check)\n'
  elif has_script database:check; then
    printf 'Connectivity script: configured (database:check)\n'
  else
    printf 'Connectivity script: not configured\n'
  fi

  if has_script db:migrate; then
    printf 'Migration script: configured (db:migrate)\n'
  elif has_script migrate; then
    printf 'Migration script: configured (migrate)\n'
  else
    printf 'Migration script: not configured\n'
  fi

  if has_script db:seed; then
    printf 'Seed script: configured (db:seed)\n'
  elif has_script seed; then
    printf 'Seed script: configured (seed)\n'
  else
    printf 'Seed script: not configured\n'
  fi
}

# Explicit confirmation for database changes.
require_confirmation() {
  if [ "$CONFIRM" != "true" ]; then
    error "This operation requires --yes."
    exit 2
  fi
}

# Execute an approved database script.
run_database_script() {
  OPERATION="$1"
  shift

  check_project
  check_node
  check_npm

  SCRIPT_NAME="$(resolve_script "$@")" || {
    error "No npm script is configured for operation: $OPERATION"
    exit 2
  }

  if ! check_database_config; then
    error "Database configuration is not verified."
    exit 2
  fi

  info "Executing database operation: $OPERATION"
  info "Using npm script: $SCRIPT_NAME"

  exec npm run "$SCRIPT_NAME"
}

# Parse arguments.
COMMAND="${1:-help}"
CONFIRM="false"

if [ "$#" -gt 0 ]; then
  shift
fi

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

# Command dispatch.
case "$COMMAND" in
  status)
    check_project
    show_status
    ;;
  check)
    check_project
    check_node
    check_npm
    run_database_script "connectivity check" db:check database:check
    ;;
  migrate)
    require_confirmation
    run_database_script "migration" db:migrate migrate
    ;;
  seed)
    require_confirmation
    run_database_script "database seeding" db:seed seed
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
