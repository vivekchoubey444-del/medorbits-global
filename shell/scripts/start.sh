#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | APPLICATION STARTUP ENGINE
# File: shell/scripts/start.sh
# Version: 1.0.0
# Policy: MO-SHELL-START-001
#
# PURPOSE
#   - Start the MedOrbits application.
#   - Support production and development modes.
#   - Validate Node.js and npm runtime requirements.
#   - Validate the root application manifest.
#   - Verify the configured startup command.
#   - Prevent accidental dependency installation.
#   - Preserve process signals and exit codes.
#
# RUNTIME
#   - POSIX sh
#   - Node.js >=22.19.0 (22.x), 24.x or >=26.0.0
#   - npm >=10.9.0
#
# DATABASE
#   - PostgreSQL
#   - Database initialization is handled by the application.
#   - No automatic migrations or database resets.
#
# USAGE
#   sh shell/scripts/start.sh
#   sh shell/scripts/start.sh --dev
#   sh shell/scripts/start.sh --check
#   sh shell/scripts/start.sh --help
#
# =============================================================================

set -eu

# =============================================================================
# 1. APPLICATION CONSTANTS
# =============================================================================

APP_NAME="MedOrbits"
SCRIPT_NAME="start.sh"
SCRIPT_VERSION="1.0.0"

MIN_NODE_VERSION="22.19.0"
MIN_NPM_VERSION="10.9.0"

DEFAULT_MODE="production"
START_MODE="$DEFAULT_MODE"

NPM_SCRIPT="start"
PROJECT_ROOT=""
SCRIPT_DIR=""

# =============================================================================
# 2. OUTPUT UTILITIES
# =============================================================================

info() {
  printf '[INFO] %s\n' "$*"
}

success() {
  printf '[SUCCESS] %s\n' "$*"
}

warning() {
  printf '[WARNING] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

section() {
  printf '\n============================================================\n'
  printf ' %s\n' "$*"
  printf '============================================================\n'
}

# =============================================================================
# 3. USAGE
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Application Startup Engine

Usage:
  sh shell/scripts/start.sh [options] [-- application-arguments]

Options:
  --dev          Start the development application.
  --production   Start the production application.
  --check        Validate runtime and application configuration.
  --help, -h     Display help.
  --version      Display startup engine version.

Examples:
  sh shell/scripts/start.sh
  sh shell/scripts/start.sh --production
  sh shell/scripts/start.sh --dev
  sh shell/scripts/start.sh --check
  sh shell/scripts/start.sh -- --trace-warnings

Production:
  npm run start

Development:
  npm run dev

Requirements:
  Node.js >=22.19.0 (22.x), 24.x or >=26.0.0
  npm >=10.9.0

Safety:
  - Does not install dependencies.
  - Does not modify environment files.
  - Does not execute database migrations.
  - Does not reset or delete database records.
  - Does not deploy or modify Git history.
  - Does not expose environment secrets.

EOF
}

# =============================================================================
# 4. RESOLVE PROJECT ROOT
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    CDPATH= cd -- "$(dirname -- "$0")" &&
    pwd -P
  )" || {
    error "Unable to resolve startup script directory."
    exit 1
  }

  PROJECT_ROOT="$(
    CDPATH= cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || {
    error "Unable to resolve project root."
    exit 1
  }

  if [ ! -d "$PROJECT_ROOT" ]; then
    error "Project root does not exist."
    exit 1
  fi

  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json not found."
    exit 1
  fi

  cd "$PROJECT_ROOT"

  success "Project root: $PROJECT_ROOT"
}

# =============================================================================
# 5. COMMAND VALIDATION
# =============================================================================

require_command() {
  COMMAND_NAME="$1"

  if ! command -v "$COMMAND_NAME" >/dev/null 2>&1; then
    error "Required executable not found: $COMMAND_NAME"
    exit 127
  fi
}

# =============================================================================
# 6. NODE.JS VALIDATION
# =============================================================================

check_node() {
  section "Node.js Runtime"

  require_command node

  NODE_VERSION="$(node -p 'process.versions.node')"

  if ! node -e '
    const [major, minor] = process.versions.node
      .split(".")
      .map(Number);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    if (!supported) {
      console.error(
        "Unsupported Node.js version: " + process.versions.node
      );
      process.exit(1);
    }
  '; then
    error "Node.js >=22.19.0 (22.x), 24.x or >=26.0.0 required."
    error "Detected version: $NODE_VERSION"
    exit 1
  fi

  success "Node.js version: $NODE_VERSION"
}

# =============================================================================
# 7. NPM VALIDATION
# =============================================================================

check_npm() {
  section "NPM Runtime"

  require_command npm

  NPM_VERSION="$(npm --version)"

  if ! node -e '
    const [major, minor] = process.argv[1]
      .split(".")
      .map(Number);

    if (
      major < 10 ||
      (major === 10 && minor < 9)
    ) {
      process.exit(1);
    }
  ' "$NPM_VERSION"; then
    error "npm >=10.9.0 required."
    error "Detected version: $NPM_VERSION"
    exit 1
  fi

  success "npm version: $NPM_VERSION"
}

# =============================================================================
# 8. APPLICATION MANIFEST VALIDATION
# =============================================================================

check_manifest() {
  section "Application Manifest"

  if [ ! -r "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json is not readable."
    exit 1
  fi

  if ! node --input-type=module - "$PROJECT_ROOT/package.json" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!pkg.name) {
    throw new Error("Missing package name.");
  }

  if (!pkg.version) {
    throw new Error("Missing package version.");
  }

  if (pkg.type !== "module") {
    throw new Error("Expected ESM package configuration.");
  }

  if (!pkg.scripts || typeof pkg.scripts !== "object") {
    throw new Error("Package scripts are missing.");
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
  then
    error "Application manifest validation failed."
    exit 1
  fi

  success "Application manifest validated."
}

# =============================================================================
# 9. STARTUP SCRIPT VALIDATION
# =============================================================================

check_startup_script() {
  section "Startup Configuration"

  if ! node --input-type=module - "$PROJECT_ROOT/package.json" "$NPM_SCRIPT" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];
const scriptName = process.argv[3];

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!Object.hasOwn(pkg.scripts ?? {}, scriptName)) {
    throw new Error(`Missing npm script: ${scriptName}`);
  }

  console.log(`Configured command: npm run ${scriptName}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
  then
    error "Required startup script is not configured."
    exit 2
  fi

  if [ ! -f "$PROJECT_ROOT/server.js" ]; then
    error "Root server.js entry point not found."
    exit 1
  fi

  success "Application entry point validated."
}

# =============================================================================
# 10. DEPENDENCY VALIDATION
# =============================================================================

check_dependencies() {
  section "Dependency Availability"

  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    error "node_modules directory not found."
    error "Run npm ci from the project root before starting."
    exit 1
  fi

  if [ ! -f "$PROJECT_ROOT/package-lock.json" ]; then
    error "Root package-lock.json not found."
    exit 1
  fi

  if [ ! -d "$PROJECT_ROOT/node_modules/express" ]; then
    error "Express dependency is missing."
    error "Run npm ci to restore dependencies."
    exit 1
  fi

  success "Dependency directory and Express are available."
}

# =============================================================================
# 11. ENVIRONMENT VALIDATION
# =============================================================================

check_environment() {
  section "Environment Configuration"

  case "$START_MODE" in
    production)
      export NODE_ENV=production
      ;;
    development)
      export NODE_ENV=development
      ;;
    *)
      error "Unsupported startup mode: $START_MODE"
      exit 2
      ;;
  esac

  if [ -f "$PROJECT_ROOT/.env" ]; then
    warning "Root .env exists. Ensure it is excluded from Git."
  else
    info "No local .env file found."
    info "Deployment environment variables may be used instead."
  fi

  if [ -z "${DATABASE_URL:-}" ]; then
    warning "DATABASE_URL is not exported by the shell."
    info "The application may load it through dotenv or deployment configuration."
  else
    success "PostgreSQL connection configuration is present."
  fi

  success "Runtime mode: $NODE_ENV"
}

# =============================================================================
# 12. STARTUP CHECKS
# =============================================================================

run_checks() {
  section "MEDORBITS STARTUP VALIDATION"

  info "Application: $APP_NAME"
  info "Startup engine: $SCRIPT_VERSION"
  info "Mode: $START_MODE"

  resolve_project_root
  check_node
  check_npm
  check_manifest
  check_startup_script
  check_dependencies
  check_environment

  section "VALIDATION RESULT"

  success "All startup checks passed."
  success "Application is ready to start."
}

# =============================================================================
# 13. START APPLICATION
# =============================================================================

start_application() {
  run_checks

  section "STARTING MEDORBITS"

  info "Mode: $START_MODE"
  info "Command: npm run $NPM_SCRIPT"
  info "Working directory: $PROJECT_ROOT"

  printf '\n'

  # Replace the shell with the application process.
  # Signals and exit codes are passed directly to the application.
  exec npm run "$NPM_SCRIPT" -- "$@"
}

# =============================================================================
# 14. ARGUMENT PARSING
# =============================================================================

APP_ARGUMENTS=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dev)
      START_MODE="development"
      NPM_SCRIPT="dev"
      shift
      ;;

    --production)
      START_MODE="production"
      NPM_SCRIPT="start"
      shift
      ;;

    --check)
      CHECK_ONLY=true
      shift
      ;;

    --help|-h)
      usage
      exit 0
      ;;

    --version)
      printf '%s %s\n' "$SCRIPT_NAME" "$SCRIPT_VERSION"
      exit 0
      ;;

    --)
      shift
      break
      ;;

    *)
      error "Unknown startup option: $1"
      usage
      exit 2
      ;;
  esac
done

# =============================================================================
# 15. MAIN EXECUTION
# =============================================================================

CHECK_ONLY="${CHECK_ONLY:-false}"

resolve_project_root

if [ "$CHECK_ONLY" = "true" ]; then
  run_checks
  exit 0
fi

start_application "$@"

# =============================================================================
# END OF FILE
# =============================================================================
