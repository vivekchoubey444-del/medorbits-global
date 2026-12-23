#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL | DEVELOPMENT PROCESS MANAGER
# File: shell/scripts/dev.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-DEV-002
#
# PURPOSE
#   - Validate the local development environment.
#   - Launch the Express backend.
#   - Launch the configured frontend development server.
#   - Validate npm scripts and installed dependencies.
#   - Provide predictable process and exit-code handling.
#
# RUNTIME
#   - Bash >=4.0
#   - Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
#   - npm >=10.9.0
#
# MODES
#   --backend     npm run dev
#   --frontend    npm run dev:frontend
#   --check       Environment validation only
#
# ENVIRONMENT
#   NODE_ENV             Set to development.
#   HOST                 Optional development host.
#   PORT                 Optional backend port.
#   FRONTEND_PORT        Optional frontend port.
#   BACKEND_HOST         Optional backend host.
#   FRONTEND_HOST        Optional frontend host.
#
# SAFETY
#   - Does not install dependencies.
#   - Does not modify package.json or lockfiles.
#   - Does not start production processes.
#   - Does not execute database migrations.
#   - Does not expose environment variable values.
#   - Does not assume Vite or another frontend framework.
#
# =============================================================================

set -Eeuo pipefail

# =============================================================================
# 01. CONSTANTS AND DEFAULTS
# =============================================================================

SCRIPT_NAME="dev.sh"
SCRIPT_VERSION="2.0.0"

PROJECT_VERSION="4.1.0"
POLICY="MO-SHELL-DEV-002"

NODE_SUPPORTED_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"

SCRIPT_DIR=""
ROOT_DIR=""

MODE="backend"

BACKEND_NPM_SCRIPT="dev"
FRONTEND_NPM_SCRIPT="dev:frontend"

NODE_VERSION=""
NPM_VERSION=""

PASSED=0
WARNINGS=0
FAILURES=0

# =============================================================================
# 02. OUTPUT
# =============================================================================

log() {
  printf '[DEV] %s\n' "$*"
}

info() {
  printf '[INFO] %s\n' "$*"
}

success() {
  printf '[SUCCESS] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
  WARNINGS=$((WARNINGS + 1))
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  local message="$1"
  local exit_code="${2:-1}"

  error "$message"
  exit "$exit_code"
}

section() {
  printf '\n============================================================\n'
  printf ' %s\n' "$*"
  printf '============================================================\n'
}

record_pass() {
  PASSED=$((PASSED + 1))
  success "$*"
}

record_failure() {
  FAILURES=$((FAILURES + 1))
  error "$*"
}

# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'HELP'
MedOrbits Global Development Launcher

Usage:
  bash shell/scripts/dev.sh [options]

Modes:

  --backend
      Start the Express backend.
      Executes: npm run dev

  --frontend
      Start the configured frontend development server.
      Executes: npm run dev:frontend

  --check
      Validate the development environment without
      starting a development server.

Options:

  --help, -h
      Display this help.

  --version
      Display script version.

Development environment variables:

  HOST
      Generic development host.

  PORT
      Backend port.

  BACKEND_HOST
      Backend host.

  FRONTEND_HOST
      Frontend host.

  FRONTEND_PORT
      Frontend port.

  NODE_ENV
      Set automatically to development.

Requirements:

  Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
  npm >=10.9.0
  package.json
  package-lock.json
  node_modules/

Examples:

  bash shell/scripts/dev.sh

  bash shell/scripts/dev.sh --backend

  bash shell/scripts/dev.sh --frontend

  bash shell/scripts/dev.sh --check

Run backend and frontend in separate terminals for
full-stack local development.

The actual host and port behavior depends on the
npm scripts and application configuration.

HELP
}

# =============================================================================
# 04. ARGUMENT PARSING
# =============================================================================

while (($#)); do
  case "$1" in
    --backend)
      MODE="backend"
      ;;

    --frontend)
      MODE="frontend"
      ;;

    --check)
      MODE="check"
      ;;

    --help|-h)
      usage
      exit 0
      ;;

    --version)
      printf '%s %s\n' "$SCRIPT_NAME" "$SCRIPT_VERSION"
      exit 0
      ;;

    *)
      die "Unknown option: $1" 2
      ;;
  esac

  shift
done

# =============================================================================
# 05. PROJECT ROOT
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
  )" || die "Unable to resolve script directory." 3

  ROOT_DIR="$(
    cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || die "Unable to resolve project root." 3

  [[ -d "$ROOT_DIR" ]] ||
    die "Project root does not exist." 3

  [[ -f "$ROOT_DIR/package.json" ]] ||
    die "Root package.json not found." 3

  [[ ! -L "$ROOT_DIR/package.json" ]] ||
    die "Root package.json must not be a symbolic link." 3

  [[ -f "$ROOT_DIR/package-lock.json" ]] ||
    die "Root package-lock.json not found." 3

  [[ ! -L "$ROOT_DIR/package-lock.json" ]] ||
    die "Root package-lock.json must not be a symbolic link." 3

  cd -- "$ROOT_DIR" ||
    die "Unable to enter project root." 3

  log "Repository: $ROOT_DIR"
}

# =============================================================================
# 06. REQUIRED COMMANDS
# =============================================================================

require_command() {
  local command_name="$1"

  if ! command -v "$command_name" >/dev/null 2>&1; then
    error "Required executable unavailable: $command_name"
    exit 127
  fi
}

# =============================================================================
# 07. NODE.JS VALIDATION
# =============================================================================

check_node() {
  section "Node.js Runtime"

  require_command node

  NODE_VERSION="$(node --version)" || {
    record_failure "Unable to read Node.js version."
    return 1
  }

  if ! node -e '
    const version = process.versions.node;
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)$/);

    if (!match) {
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    if (!supported) {
      console.error("Unsupported Node.js version: " + version);
      process.exit(1);
    }
  '; then
    record_failure "Unsupported Node.js version. Required: $NODE_SUPPORTED_RANGE"
    return 1
  fi

  record_pass "Node.js $NODE_VERSION"
}

# =============================================================================
# 08. NPM VALIDATION
# =============================================================================

check_npm() {
  section "npm Runtime"

  require_command npm

  NPM_VERSION="$(npm --version)" || {
    record_failure "Unable to read npm version."
    return 1
  }

  if ! node -e '
    const version = process.argv[1];
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);

    if (!match) {
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

    if (major < 10 || (major === 10 && minor < 9)) {
      console.error("npm >=10.9.0 is required.");
      process.exit(1);
    }
  ' "$NPM_VERSION"; then
    record_failure "npm >=10.9.0 is required."
    return 1
  fi

  record_pass "npm $NPM_VERSION"
}

# =============================================================================
# 09. PACKAGE MANIFEST VALIDATION
# =============================================================================

check_package_manifest() {
  section "Package Manifest"

  if ! node --input-type=module - "$ROOT_DIR/package.json" <<'NODE'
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
    fail("Package name is missing.");
  }

  if (typeof pkg.version !== "string" ||
      !/^\d+\.\d+\.\d+$/.test(pkg.version)) {
    fail("Invalid package version.");
  }

  if (pkg.type !== "module") {
    fail("Expected ESM package configuration.");
  }

  if (!pkg.scripts ||
      typeof pkg.scripts !== "object" ||
      Array.isArray(pkg.scripts)) {
    fail("Package scripts object is missing.");
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);

  if (!pkg.engines?.node) {
    console.warn("Node.js engine requirement is not declared.");
  }

  if (!pkg.engines?.npm) {
    console.warn("npm engine requirement is not declared.");
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Package manifest validation failed."
    return 1
  fi

  record_pass "Package manifest validated."
}

# =============================================================================
# 10. LOCKFILE VALIDATION
# =============================================================================

check_lockfile() {
  section "Package Lockfile"

  if ! node --input-type=module - \
    "$ROOT_DIR/package.json" \
    "$ROOT_DIR/package-lock.json" <<'NODE'
import fs from "node:fs";

const pkgFile = process.argv[2];
const lockFile = process.argv[3];

function fail(message) {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
}

try {
  const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
  const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));

  if (![2, 3].includes(lock.lockfileVersion)) {
    fail("Unsupported npm lockfile version.");
  }

  const root = lock.packages?.[""];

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
  console.log(`Package entries: ${Object.keys(lock.packages || {}).length}`);
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Package lockfile validation failed."
    return 1
  fi

  record_pass "Package manifest and lockfile are consistent."
}

# =============================================================================
# 11. DEPENDENCY VALIDATION
# =============================================================================

check_dependencies() {
  section "Installed Dependencies"

  [[ -d "$ROOT_DIR/node_modules" ]] ||
    die "Dependencies missing. Run npm ci first."

  if [[ -L "$ROOT_DIR/node_modules" ]]; then
    warn "node_modules is a symbolic link."
  fi

  if ! npm ls --depth=0; then
    record_failure "Installed dependency tree contains errors."
    return 1
  fi

  record_pass "Installed dependencies validated."
}

# =============================================================================
# 12. DEVELOPMENT SCRIPT VALIDATION
# =============================================================================

check_development_scripts() {
  section "Development Scripts"

  local requested_script=""

  case "$MODE" in
    backend)
      requested_script="$BACKEND_NPM_SCRIPT"
      ;;

    frontend)
      requested_script="$FRONTEND_NPM_SCRIPT"
      ;;

    check)
      requested_script=""
      ;;
  esac

  if ! node --input-type=module - \
    "$ROOT_DIR/package.json" \
    "$MODE" \
    "$BACKEND_NPM_SCRIPT" \
    "$FRONTEND_NPM_SCRIPT" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];
const mode = process.argv[3];
const backend = process.argv[4];
const frontend = process.argv[5];

function fail(message) {
  console.error(`[ERROR] ${message}`);
  process.exitCode = 1;
}

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  const scripts = pkg.scripts || {};

  const required = mode === "backend"
    ? [backend]
    : mode === "frontend"
      ? [frontend]
      : [backend, frontend];

  for (const name of required) {
    if (typeof scripts[name] !== "string" || !scripts[name].trim()) {
      fail(`Missing npm development script: ${name}`);
    } else {
      console.log(`[OK] ${name}: ${scripts[name]}`);
    }
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exitCode = 1;
}
NODE
  then
    record_failure "Development script validation failed."
    return 1
  fi

  record_pass "Requested development script verified."
}

# =============================================================================
# 13. BACKEND ENTRY VALIDATION
# =============================================================================

check_backend_entry() {
  if [[ "$MODE" != "backend" ]]; then
    return 0
  fi

  section "Backend Entry Point"

  [[ -f "$ROOT_DIR/server.js" ]] ||
    die "Root server.js not found." 3

  [[ ! -L "$ROOT_DIR/server.js" ]] ||
    die "Root server.js must not be a symbolic link." 3

  if ! node --check "$ROOT_DIR/server.js"; then
    record_failure "Backend entry point syntax validation failed."
    return 1
  fi

  record_pass "Backend entry point syntax validated."
}

# =============================================================================
# 14. ENVIRONMENT VALIDATION
# =============================================================================

check_development_environment() {
  section "Development Environment"

  if [[ "${NODE_ENV:-}" == "production" ]]; then
    record_failure "NODE_ENV is set to production."
    return 1
  fi

  if [[ -n "${PORT:-}" ]] &&
     ! [[ "$PORT" =~ ^[0-9]{1,5}$ ]]; then
    record_failure "PORT must be a numeric port."
    return 1
  fi

  if [[ -n "${FRONTEND_PORT:-}" ]] &&
     ! [[ "$FRONTEND_PORT" =~ ^[0-9]{1,5}$ ]]; then
    record_failure "FRONTEND_PORT must be a numeric port."
    return 1
  fi

  if [[ -n "${PORT:-}" ]] &&
     (( 10#$PORT < 1 || 10#$PORT > 65535 )); then
    record_failure "PORT must be between 1 and 65535."
    return 1
  fi

  if [[ -n "${FRONTEND_PORT:-}" ]] &&
     (( 10#$FRONTEND_PORT < 1 || 10#$FRONTEND_PORT > 65535 )); then
    record_failure "FRONTEND_PORT must be between 1 and 65535."
    return 1
  fi

  record_pass "Development environment configuration validated."
}

# =============================================================================
# 15. SUMMARY
# =============================================================================

show_summary() {
  section "DEVELOPMENT ENVIRONMENT SUMMARY"

  printf 'Project:       MedOrbits Global\n'
  printf 'Project ver.:  %s\n' "$PROJECT_VERSION"
  printf 'Script:        %s\n' "$SCRIPT_VERSION"
  printf 'Mode:          %s\n' "$MODE"
  printf 'Node.js:       %s\n' "${NODE_VERSION:-not checked}"
  printf 'npm:           %s\n' "${NPM_VERSION:-not checked}"
  printf 'Passed:        %s\n' "$PASSED"
  printf 'Warnings:      %s\n' "$WARNINGS"
  printf 'Failed:        %s\n' "$FAILURES"
}

# =============================================================================
# 16. PREFLIGHT
# =============================================================================

run_preflight() {
  section "DEVELOPMENT PREFLIGHT"

  resolve_project_root

  check_node || true
  check_npm || true

  if (( FAILURES > 0 )); then
    return 1
  fi

  check_package_manifest || true
  check_lockfile || true
  check_dependencies || true
  check_development_scripts || true
  check_backend_entry || true
  check_development_environment || true

  if (( FAILURES > 0 )); then
    error "Development environment validation failed."
    return 1
  fi

  success "Development preflight passed."
}

# =============================================================================
# 17. SERVER LAUNCH
# =============================================================================

start_development_server() {
  local npm_script=""

  case "$MODE" in
    backend)
      npm_script="$BACKEND_NPM_SCRIPT"
      ;;

    frontend)
      npm_script="$FRONTEND_NPM_SCRIPT"
      ;;

    *)
      die "Unsupported development mode." 2
      ;;
  esac

  export NODE_ENV=development

  section "STARTING DEVELOPMENT SERVER"

  log "Project: $ROOT_DIR"
  log "Mode: $MODE"
  log "npm script: $npm_script"

  if [[ "$MODE" == "backend" ]]; then
    [[ -z "${BACKEND_HOST:-}" ]] ||
      export HOST="$BACKEND_HOST"

    if [[ -n "${PORT:-}" ]]; then
      info "Backend port: $PORT"
    fi

    if [[ -n "${HOST:-}" ]]; then
      info "Backend host: $HOST"
    fi
  else
    [[ -z "${FRONTEND_HOST:-}" ]] ||
      export HOST="$FRONTEND_HOST"

    if [[ -n "${FRONTEND_PORT:-}" ]]; then
      info "Frontend port: $FRONTEND_PORT"
    fi

    if [[ -n "${HOST:-}" ]]; then
      info "Frontend host: $HOST"
    fi
  fi

  log "Starting $MODE development server."
  log "Press Ctrl+C to stop."

  # Replace this process with npm so signals and exit codes
  # are handled by the launched development process.
  exec npm run "$npm_script"
}

# =============================================================================
# 18. MAIN
# =============================================================================

main() {
  section "MEDORBITS GLOBAL DEVELOPMENT LAUNCHER"

  log "Project version: $PROJECT_VERSION"
  log "Launcher version: $SCRIPT_VERSION"
  log "Policy: $POLICY"

  run_preflight || {
    show_summary
    die "Development preflight failed."
  }

  if [[ "$MODE" == "check" ]]; then
    section "DEVELOPMENT CHECK COMPLETED"
    success "Development environment checks passed."
    info "No development server was started."
    show_summary
    return 0
  fi

  show_summary

  start_development_server
}

main "$@"

# =============================================================================
# END OF FILE
# =============================================================================
