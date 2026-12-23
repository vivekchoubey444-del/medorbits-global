#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | APPLICATION STARTUP ENGINE
# File: shell/scripts/start.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-START-002
#
# PURPOSE
#   - Start the MedOrbits Express backend.
#   - Support production and development modes.
#   - Validate Node.js and npm runtime requirements.
#   - Validate package.json and package-lock.json.
#   - Verify the configured startup command.
#   - Verify backend entry point and Express dependency.
#   - Prevent accidental dependency installation.
#   - Preserve process signals and exit codes.
#
# RUNTIME
#   - POSIX sh
#   - Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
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
#   sh shell/scripts/start.sh --production
#   sh shell/scripts/start.sh --check
#   sh shell/scripts/start.sh -- --trace-warnings
#
# SAFETY
#   - Does not install dependencies.
#   - Does not modify environment files.
#   - Does not execute database migrations.
#   - Does not reset or delete database records.
#   - Does not deploy or modify Git history.
#   - Does not expose environment secrets.
# =============================================================================

set -eu

# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME="MedOrbits"
SCRIPT_NAME="start.sh"
SCRIPT_VERSION="2.0.0"

PROJECT_VERSION="4.1.0"
POLICY="MO-SHELL-START-002"

NODE_SUPPORTED_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"
MIN_NPM_MAJOR=10
MIN_NPM_MINOR=9

DEFAULT_MODE="production"
START_MODE="$DEFAULT_MODE"

NPM_SCRIPT="start"

PROJECT_ROOT=""
SCRIPT_DIR=""

NODE_VERSION=""
NPM_VERSION=""

CHECK_ONLY=false

# =============================================================================
# 02. OUTPUT UTILITIES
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

die() {
  message="$1"
  exit_code="${2:-1}"

  error "$message"
  exit "$exit_code"
}

# =============================================================================
# 03. USAGE
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Global Application Startup Engine

Usage:
  sh shell/scripts/start.sh [options] [-- application-arguments]

Options:

  --dev
      Start the development application.
      Executes: npm run dev

  --production
      Start the production application.
      Executes: npm run start
      This is the default mode.

  --check
      Validate runtime, package configuration, dependencies
      and application entry point without starting the server.

  --help, -h
      Display help.

  --version
      Display startup engine version.

  --
      Forward remaining arguments to the selected npm script.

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

  Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
  npm >=10.9.0
  package.json
  package-lock.json
  server.js
  node_modules/
  Express dependency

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
# 04. RESOLVE PROJECT ROOT
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    CDPATH= cd -- "$(dirname -- "$0")" &&
    pwd -P
  )" || die "Unable to resolve startup script directory." 3

  PROJECT_ROOT="$(
    CDPATH= cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || die "Unable to resolve project root." 3

  [ -d "$PROJECT_ROOT" ] ||
    die "Project root does not exist." 3

  [ -f "$PROJECT_ROOT/package.json" ] ||
    die "Root package.json not found." 3

  [ ! -L "$PROJECT_ROOT/package.json" ] ||
    die "Root package.json must not be a symbolic link." 3

  [ -f "$PROJECT_ROOT/package-lock.json" ] ||
    die "Root package-lock.json not found." 3

  [ ! -L "$PROJECT_ROOT/package-lock.json" ] ||
    die "Root package-lock.json must not be a symbolic link." 3

  cd "$PROJECT_ROOT" ||
    die "Unable to enter project root." 3

  success "Project root: $PROJECT_ROOT"
}

# =============================================================================
# 05. COMMAND VALIDATION
# =============================================================================

require_command() {
  COMMAND_NAME="$1"

  if ! command -v "$COMMAND_NAME" >/dev/null 2>&1; then
    error "Required executable not found: $COMMAND_NAME"
    exit 127
  fi
}

# =============================================================================
# 06. NODE.JS VALIDATION
# =============================================================================

check_node() {
  section "Node.js Runtime"

  require_command node

  NODE_VERSION="$(node -p 'process.versions.node')" ||
    die "Unable to determine Node.js version."

  if ! node -e '
    const match = process.versions.node.match(
      /^(\d+)\.(\d+)\.(\d+)$/
    );

    if (!match) {
      console.error("Invalid Node.js version.");
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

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
    error "Required Node.js: $NODE_SUPPORTED_RANGE"
    error "Detected version: $NODE_VERSION"
    exit 1
  fi

  success "Node.js version: $NODE_VERSION"
}

# =============================================================================
# 07. NPM VALIDATION
# =============================================================================

check_npm() {
  section "npm Runtime"

  require_command npm

  NPM_VERSION="$(npm --version)" ||
    die "Unable to determine npm version."

  if ! node -e '
    const version = process.argv[1];
    const match = version.match(
      /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/
    );

    if (!match) {
      console.error("Invalid npm version.");
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

    if (major < 10 || (major === 10 && minor < 9)) {
      console.error("npm >=10.9.0 is required.");
      process.exit(1);
    }
  ' "$NPM_VERSION"; then
    error "Required npm version: >=10.9.0"
    error "Detected version: $NPM_VERSION"
    exit 1
  fi

  success "npm version: $NPM_VERSION"
}

# =============================================================================
# 08. APPLICATION MANIFEST VALIDATION
# =============================================================================

check_manifest() {
  section "Application Manifest"

  if [ ! -r "$PROJECT_ROOT/package.json" ]; then
    die "Root package.json is not readable."
  fi

  if ! node --input-type=module - "$PROJECT_ROOT/package.json" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

function fail(message) {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
}

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
    fail("Invalid package manifest structure.");
  }

  if (typeof pkg.name !== "string" || !pkg.name.trim()) {
    fail("Missing package name.");
  }

  if (typeof pkg.version !== "string" ||
      !/^\d+\.\d+\.\d+$/.test(pkg.version)) {
    fail("Invalid package version.");
  }

  if (pkg.type !== "module") {
    fail("Expected ESM package configuration.");
  }

  if (!pkg.engines ||
      typeof pkg.engines.node !== "string" ||
      typeof pkg.engines.npm !== "string") {
    fail("Node.js and npm engine requirements are missing.");
  }

  if (!pkg.scripts ||
      typeof pkg.scripts !== "object" ||
      Array.isArray(pkg.scripts)) {
    fail("Package scripts are missing.");
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);
  console.log(`Node engine: ${pkg.engines.node}`);
  console.log(`npm engine: ${pkg.engines.npm}`);

  if (pkg.version !== "4.1.0") {
    console.warn("Package version differs from project version 4.1.0.");
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    die "Application manifest validation failed."
  fi

  success "Application manifest validated."
}

# =============================================================================
# 09. LOCKFILE VALIDATION
# =============================================================================

check_lockfile() {
  section "Package Lockfile"

  if ! node --input-type=module - \
    "$PROJECT_ROOT/package.json" \
    "$PROJECT_ROOT/package-lock.json" <<'NODE'
import fs from "node:fs";

const packageFile = process.argv[2];
const lockFile = process.argv[3];

function fail(message) {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
}

try {
  const pkg = JSON.parse(fs.readFileSync(packageFile, "utf8"));
  const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));

  if (![2, 3].includes(lock.lockfileVersion)) {
    fail("Unsupported npm lockfile version.");
  }

  if (!lock.packages ||
      typeof lock.packages !== "object" ||
      Array.isArray(lock.packages)) {
    fail("Lockfile packages section is missing.");
  }

  const root = lock.packages[""];

  if (!root || typeof root !== "object") {
    fail("Lockfile root package entry is missing.");
  }

  if (root.name !== pkg.name) {
    fail("Package name differs between package.json and lockfile.");
  }

  if (root.version !== pkg.version) {
    fail("Package version differs between package.json and lockfile.");
  }

  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies"
  ]) {
    const declared = pkg[field] || {};
    const locked = root[field] || {};

    for (const [name, version] of Object.entries(declared)) {
      if (locked[name] !== version) {
        fail(`Lockfile mismatch: ${field}.${name}`);
      }
    }

    for (const name of Object.keys(locked)) {
      if (!(name in declared)) {
        fail(`Unexpected lockfile dependency: ${field}.${name}`);
      }
    }
  }

  console.log(`Lockfile version: ${lock.lockfileVersion}`);
  console.log(`Package entries: ${Object.keys(lock.packages).length}`);
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    die "Package lockfile validation failed."
  fi

  success "Package manifest and lockfile are consistent."
}

# =============================================================================
# 10. STARTUP SCRIPT VALIDATION
# =============================================================================

check_startup_script() {
  section "Startup Configuration"

  if ! node --input-type=module - \
    "$PROJECT_ROOT/package.json" \
    "$NPM_SCRIPT" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];
const scriptName = process.argv[3];

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  const command = pkg.scripts?.[scriptName];

  if (typeof command !== "string" || !command.trim()) {
    throw new Error(`Missing or empty npm script: ${scriptName}`);
  }

  console.log(`Configured command: npm run ${scriptName}`);
  console.log(`Command definition: ${command}`);
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    die "Required startup script is not configured." 2
  fi

  success "Startup command validated."
}

# =============================================================================
# 11. APPLICATION ENTRY POINT VALIDATION
# =============================================================================

check_application_entry() {
  section "Application Entry Point"

  if [ ! -f "$PROJECT_ROOT/server.js" ]; then
    die "Root server.js entry point not found." 3
  fi

  if [ -L "$PROJECT_ROOT/server.js" ]; then
    die "Root server.js must not be a symbolic link." 3
  fi

  if ! node --check "$PROJECT_ROOT/server.js"; then
    die "Root server.js syntax validation failed."
  fi

  success "Root server.js syntax validated."
}

# =============================================================================
# 12. DEPENDENCY VALIDATION
# =============================================================================

check_dependencies() {
  section "Dependency Availability"

  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    error "node_modules directory not found."
    error "Run npm ci from the project root before starting."
    exit 1
  fi

  if [ -L "$PROJECT_ROOT/node_modules" ]; then
    warning "node_modules is a symbolic link."
  fi

  if [ ! -d "$PROJECT_ROOT/node_modules/express" ]; then
    die "Express dependency is missing. Run npm ci."
  fi

  success "Dependency directory and Express are available."
}

# =============================================================================
# 13. ENVIRONMENT VALIDATION
# =============================================================================

check_environment() {
  section "Environment Configuration"

  case "$START_MODE" in
    production)
      NODE_ENV="production"
      ;;
    development)
      NODE_ENV="development"
      ;;
    *)
      die "Unsupported startup mode: $START_MODE" 2
      ;;
  esac

  export NODE_ENV

  if [ -L "$PROJECT_ROOT/.env" ]; then
    die "Root .env must not be a symbolic link."
  fi

  if [ -e "$PROJECT_ROOT/.env" ] &&
     [ ! -f "$PROJECT_ROOT/.env" ]; then
    die "Root .env exists but is not a regular file."
  fi

  if [ -f "$PROJECT_ROOT/.env" ]; then
    warning "Root .env exists. Ensure it is excluded from Git."
  else
    info "No local .env file found."
    info "Deployment environment variables may be used."
  fi

  if [ -n "${DATABASE_URL:-}" ]; then
    success "PostgreSQL connection configuration is present."
  else
    warning "DATABASE_URL is not exported by the shell."
    info "The application may load it through dotenv or deployment configuration."
  fi

  success "Runtime mode: $NODE_ENV"
}

# =============================================================================
# 14. STARTUP CHECKS
# =============================================================================

run_checks() {
  section "MEDORBITS STARTUP VALIDATION"

  info "Application: $APP_NAME"
  info "Project version: $PROJECT_VERSION"
  info "Startup engine: $SCRIPT_VERSION"
  info "Mode: $START_MODE"

  resolve_project_root
  check_node
  check_npm
  check_manifest
  check_lockfile
  check_startup_script
  check_application_entry
  check_dependencies
  check_environment

  section "VALIDATION RESULT"

  success "All startup checks passed."
  success "Application is ready to start."
}

# =============================================================================
# 15. START APPLICATION
# =============================================================================

start_application() {
  run_checks

  section "STARTING MEDORBITS"

  info "Mode: $START_MODE"
  info "Command: npm run $NPM_SCRIPT"
  info "Working directory: $PROJECT_ROOT"

  printf '\n'

  # Replace the shell with npm.
  # Signals and exit codes are passed through to the application process.
  exec npm run "$NPM_SCRIPT" -- "$@"
}

# =============================================================================
# 16. ARGUMENT PARSING
# =============================================================================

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
# 17. MAIN EXECUTION
# =============================================================================

if [ "$CHECK_ONLY" = "true" ]; then
  run_checks
  exit 0
fi

start_application "$@"

# =============================================================================
# END OF FILE
# =============================================================================
