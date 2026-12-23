#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# DATABASE COMMANDS
#
# File: shell/commands/database.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-DATABASE-COMMANDS-002
#
# Database: PostgreSQL
# Runtime: POSIX sh
# Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
# npm: >=10.9.0
#
# Usage:
#   sh shell/commands/database.sh <command> [options]
#
# Commands:
#   status
#   check
#   migrate
#   seed
#   help
#
# Options:
#   --yes
#   --dry-run
#   --help
#
# Safety:
#   - Never prints database credentials.
#   - Requires explicit approval for migrations and seeding.
#   - Dry-run never executes the configured npm script.
#   - Does not implement database reset or destructive SQL.
# =============================================================================

set -eu


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME="medorbits-database"
APP_VERSION="2.0.0"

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

DATABASE_LOADER="$PROJECT_ROOT/shell/environment/load-env.sh"

cd "$PROJECT_ROOT"


# =============================================================================
# 02. OUTPUT HELPERS
# =============================================================================

info() {
  printf '[%s] %s\n' "$APP_NAME" "$*"
}

warn() {
  printf '[%s] WARNING: %s\n' "$APP_NAME" "$*" >&2
}

error() {
  printf '[%s] ERROR: %s\n' "$APP_NAME" "$*" >&2
}

success() {
  printf '[%s] SUCCESS: %s\n' "$APP_NAME" "$*"
}


# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Global Database Commands

Usage:
  sh shell/commands/database.sh <command> [options]

Commands:
  status          Display database configuration status
  check           Run configured PostgreSQL connectivity check
  migrate         Execute configured database migrations
  seed            Execute configured database seeding
  help            Display this help message

Options:
  --yes           Explicitly approve migration or seed execution
  --dry-run       Validate and preview without executing the npm script
  --help, -h      Display help

Examples:
  sh shell/commands/database.sh status
  sh shell/commands/database.sh check
  sh shell/commands/database.sh check --dry-run
  sh shell/commands/database.sh migrate --dry-run
  sh shell/commands/database.sh migrate --yes
  sh shell/commands/database.sh seed --yes

Environment:
  DATABASE_URL
      PostgreSQL connection URL.

  MEDORBITS_ENV_FILE
      Optional environment file path.

  MEDORBITS_ENV_OPTIONAL
      Set to true to permit a missing environment file.

  MEDORBITS_DATABASE_REQUIRE_URL
      Whether DATABASE_URL is mandatory.

Supported npm scripts:
  Connectivity:
      db:check
      database:check

  Migrations:
      db:migrate
      migrate

  Seeding:
      db:seed
      seed

Safety:
  - Database credentials are never printed.
  - Environment files are loaded through the central environment loader.
  - Migrations and seeding require --yes.
  - --dry-run does not execute database npm scripts.
  - npm lifecycle scripts may execute during approved operations.
  - No automatic reset, rollback, database drop or destructive SQL.
  - Actual database operations must be implemented by project scripts.

EOF
}


# =============================================================================
# 04. PROJECT VALIDATION
# =============================================================================

check_project() {
  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json not found."
    return 1
  fi

  if [ ! -r "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json is not readable."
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

      if (
        !pkg.scripts ||
        typeof pkg.scripts !== "object" ||
        Array.isArray(pkg.scripts)
      ) {
        process.exit(1);
      }
    } catch {
      process.exit(1);
    }
  ' "$PROJECT_ROOT/package.json"; then
    error "Root package.json is invalid or has no scripts object."
    return 1
  fi

  return 0
}


# =============================================================================
# 05. NODE.JS VALIDATION
# =============================================================================

check_node() {
  if ! command -v node >/dev/null 2>&1; then
    error "Node.js is required."
    return 127
  fi

  NODE_VERSION=$(node -p 'process.versions.node') || {
    error "Unable to determine Node.js version."
    return 1
  }

  if ! node -e '
    const version = process.versions.node;
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);

    if (!match) process.exit(1);

    const major = Number(match[1]);
    const minor = Number(match[2]);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    process.exit(supported ? 0 : 1);
  '; then
    error "Unsupported Node.js version: $NODE_VERSION"
    error "Required: ^22.19.0 || ^24.0.0 || >=26.0.0"
    return 1
  fi

  info "Node.js runtime: $NODE_VERSION"
  return 0
}


# =============================================================================
# 06. NPM VALIDATION
# =============================================================================

check_npm() {
  if ! command -v npm >/dev/null 2>&1; then
    error "npm is required."
    return 127
  fi

  NPM_VERSION=$(npm --version) || {
    error "Unable to determine npm version."
    return 1
  }

  if ! node -e '
    const version = process.argv[1];
    const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version);

    if (!match) process.exit(1);

    const actual = match.slice(1, 4).map(Number);
    const required = [10, 9, 0];

    for (let i = 0; i < 3; i++) {
      if (actual[i] > required[i]) process.exit(0);
      if (actual[i] < required[i]) process.exit(1);
    }

    if (version.includes("-")) process.exit(1);

    process.exit(0);
  ' "$NPM_VERSION"; then
    error "Unsupported npm version: $NPM_VERSION"
    error "Required: >=10.9.0"
    return 1
  fi

  info "npm version: $NPM_VERSION"
  return 0
}


# =============================================================================
# 07. ENVIRONMENT FILE SELECTION
# =============================================================================

select_environment_file() {
  if [ -n "${MEDORBITS_ENV_FILE:-}" ]; then
    export MEDORBITS_ENV_FILE
    return 0
  fi

  if [ -e "$PROJECT_ROOT/.env" ] ||
    [ -L "$PROJECT_ROOT/.env" ]; then
    MEDORBITS_ENV_FILE="$PROJECT_ROOT/.env"
  else
    MEDORBITS_ENV_FILE="$PROJECT_ROOT/shell/environment/.env"
  fi

  export MEDORBITS_ENV_FILE
  return 0
}


# =============================================================================
# 08. LOAD DATABASE ENVIRONMENT
# =============================================================================

load_database_environment() {
  if [ ! -f "$DATABASE_LOADER" ] || [ ! -r "$DATABASE_LOADER" ]; then
    error "Central environment loader is missing or unreadable."
    return 1
  fi

  select_environment_file || return 1

  # Permit status inspection without a local environment file.
  # Database operations still require a valid DATABASE_URL.
  MEDORBITS_PROJECT_ROOT="$PROJECT_ROOT"
  MEDORBITS_ENV_OPTIONAL=true
  MEDORBITS_ENV_LOADER_LOADED=false

  export MEDORBITS_PROJECT_ROOT
  export MEDORBITS_ENV_OPTIONAL
  export MEDORBITS_ENV_LOADER_LOADED

  if . "$DATABASE_LOADER"; then
    return 0
  else
    error "Central environment loader failed."
    return 1
  fi
}


# =============================================================================
# 09. DATABASE URL VALIDATION
# =============================================================================

validate_database_url() {
  if [ -z "${DATABASE_URL:-}" ]; then
    return 1
  fi

  DATABASE_URL="$DATABASE_URL" node -e '
    try {
      const raw = process.env.DATABASE_URL;

      if (!raw) process.exit(1);

      const url = new URL(raw);

      if (
        url.protocol !== "postgres:" &&
        url.protocol !== "postgresql:"
      ) {
        process.exit(1);
      }

      if (!url.hostname || url.pathname.length < 2) {
        process.exit(1);
      }

      if (url.pathname === "/") {
        process.exit(1);
      }

      if (url.port) {
        const port = Number(url.port);

        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          process.exit(1);
        }
      }

      process.exit(0);
    } catch {
      process.exit(1);
    }
  '
}


# =============================================================================
# 10. DATABASE CONFIGURATION CHECK
# =============================================================================

check_database_config() {
  if [ -z "${DATABASE_URL:-}" ]; then
    warn "DATABASE_URL is not configured."
    return 1
  fi

  if ! validate_database_url; then
    error "DATABASE_URL is not a valid PostgreSQL connection URL."
    return 1
  fi

  info "PostgreSQL connection URL is configured and syntactically valid."
  return 0
}


# =============================================================================
# 11. NPM SCRIPT DISCOVERY
# =============================================================================

has_script() {
  SCRIPT_NAME=$1

  node -e '
    const fs = require("node:fs");

    try {
      const pkg = JSON.parse(
        fs.readFileSync("package.json", "utf8")
      );

      const scripts = pkg.scripts;

      if (!scripts || typeof scripts !== "object") {
        process.exit(1);
      }

      const name = process.argv[1];

      process.exit(
        Object.hasOwn(scripts, name) &&
        typeof scripts[name] === "string" &&
        scripts[name].trim().length > 0
          ? 0
          : 1
      );
    } catch {
      process.exit(2);
    }
  ' "$SCRIPT_NAME"
}


resolve_script() {
  for CANDIDATE in "$@"; do
    if has_script "$CANDIDATE"; then
      printf '%s\n' "$CANDIDATE"
      return 0
    fi
  done

  return 1
}


# =============================================================================
# 12. DATABASE STATUS
# =============================================================================

show_status() {
  check_project || return 1
  check_node || return 1

  printf '\n'
  printf '%s\n' 'MedOrbits Global Database Status'
  printf '%s\n' '================================'
  printf 'Application: %s\n' "$APP_NAME"
  printf 'Command version: %s\n' "$APP_VERSION"
  printf 'Project version: %s\n' "${MEDORBITS_PROJECT_VERSION:-unknown}"
  printf 'Project root: %s\n' "$PROJECT_ROOT"
  printf 'Database engine: PostgreSQL\n'
  printf 'Database driver: pg\n'

  printf '\nEnvironment configuration\n'
  printf '%s\n' '-------------------------'

  if [ -n "${DATABASE_URL:-}" ]; then
    if validate_database_url; then
      printf 'DATABASE_URL: configured and syntactically valid\n'
    else
      printf 'DATABASE_URL: configured but invalid\n'
    fi
  else
    printf 'DATABASE_URL: not configured\n'
  fi

  if [ -f "$MEDORBITS_ENV_FILE" ] &&
    [ -r "$MEDORBITS_ENV_FILE" ] &&
    [ ! -L "$MEDORBITS_ENV_FILE" ]; then
    printf 'Environment file: available\n'
  else
    printf 'Environment file: not available\n'
  fi

  printf '\nProject files\n'
  printf '%s\n' '-------------'

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    printf 'Dependency lockfile: available\n'
  else
    printf 'Dependency lockfile: missing\n'
  fi

  if [ -f "$PROJECT_ROOT/src/database/database.js" ]; then
    printf 'Database module: available\n'
  else
    printf 'Database module: not found\n'
  fi

  if [ -d "$PROJECT_ROOT/src/config/database" ]; then
    printf 'Database configuration directory: available\n'
  else
    printf 'Database configuration directory: not found\n'
  fi

  printf '\nConfigured npm scripts\n'
  printf '%s\n' '----------------------'

  if resolve_script db:check database:check >/dev/null 2>&1; then
    printf 'Connectivity: configured\n'
  else
    printf 'Connectivity: not configured\n'
  fi

  if resolve_script db:migrate migrate >/dev/null 2>&1; then
    printf 'Migrations: configured\n'
  else
    printf 'Migrations: not configured\n'
  fi

  if resolve_script db:seed seed >/dev/null 2>&1; then
    printf 'Seeding: configured\n'
  else
    printf 'Seeding: not configured\n'
  fi

  printf '\n'
  info "Status inspection completed."
  return 0
}


# =============================================================================
# 13. EXPLICIT OPERATION APPROVAL
# =============================================================================

require_confirmation() {
  if [ "$CONFIRM" != "true" ]; then
    error "This operation requires explicit --yes approval."
    return 2
  fi

  return 0
}


# =============================================================================
# 14. DATABASE SCRIPT EXECUTION
# =============================================================================

run_database_script() {
  OPERATION=$1
  shift

  check_project || return 1
  check_node || return 1
  check_npm || return 1

  SCRIPT_NAME=$(resolve_script "$@") || {
    error "No npm script is configured for operation: $OPERATION"
    return 2
  }

  check_database_config || {
    error "Database configuration is not verified."
    return 2
  }

  info "Database operation: $OPERATION"
  info "Configured npm script: $SCRIPT_NAME"

  if [ "$DRY_RUN" = "true" ]; then
    success "Dry-run completed. No npm script was executed."
    info "Preview command: npm run $SCRIPT_NAME"
    return 0
  fi

  if [ "$OPERATION" = "migration" ] ||
    [ "$OPERATION" = "database seeding" ]; then
    require_confirmation || return $?
  fi

  warn "The configured npm script and its lifecycle hooks may execute database operations."

  info "Starting database operation."

  npm run "$SCRIPT_NAME"
  OPERATION_STATUS=$?

  if [ "$OPERATION_STATUS" -ne 0 ]; then
    error "Database operation failed with exit code $OPERATION_STATUS."
    return "$OPERATION_STATUS"
  fi

  success "Database operation completed."
  return 0
}


# =============================================================================
# 15. ARGUMENT PARSING
# =============================================================================

COMMAND=${1:-help}

if [ "$#" -gt 0 ]; then
  shift
fi

CONFIRM=false
DRY_RUN=false

while [ "$#" -gt 0 ]; do
  case "$1" in
    --yes)
      if [ "$CONFIRM" = "true" ]; then
        error "Duplicate --yes option."
        exit 2
      fi

      CONFIRM=true
      ;;

    --dry-run)
      if [ "$DRY_RUN" = "true" ]; then
        error "Duplicate --dry-run option."
        exit 2
      fi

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
# 16. OPTION COMPATIBILITY
# =============================================================================

case "$COMMAND" in
  status|help)
    if [ "$CONFIRM" = "true" ] || [ "$DRY_RUN" = "true" ]; then
      error "Options --yes and --dry-run are not valid for this command."
      exit 2
    fi
    ;;

  check)
    if [ "$CONFIRM" = "true" ]; then
      error "--yes is not applicable to the connectivity check."
      exit 2
    fi
    ;;

  migrate|seed)
    ;;
    
  *)
    error "Unknown command: $COMMAND"
    usage >&2
    exit 2
    ;;
esac


# =============================================================================
# 17. COMMAND DISPATCH
# =============================================================================

case "$COMMAND" in

  help)
    usage
    ;;

  status)
    check_node || exit $?

    check_project || exit 1

    load_database_environment || exit 1

    show_status || exit $?
    ;;

  check)
    check_project || exit 1
    check_node || exit $?
    check_npm || exit $?

    load_database_environment || exit 1

    run_database_script \
      "connectivity check" \
      db:check database:check || exit $?
    ;;

  migrate)
    if [ "$DRY_RUN" != "true" ]; then
      require_confirmation || exit $?
    fi

    check_project || exit 1
    check_node || exit $?
    check_npm || exit $?

    load_database_environment || exit 1

    run_database_script \
      "migration" \
      db:migrate migrate || exit $?
    ;;

  seed)
    if [ "$DRY_RUN" != "true" ]; then
      require_confirmation || exit $?
    fi

    check_project || exit 1
    check_node || exit $?
    check_npm || exit $?

    load_database_environment || exit 1

    run_database_script \
      "database seeding" \
      db:seed seed || exit $?
    ;;

  *)
    error "Unknown command: $COMMAND"
    usage >&2
    exit 2
    ;;
esac

exit 0

# =============================================================================
# END OF FILE
# =============================================================================
