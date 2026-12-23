#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | BUILD AUTOMATION ENGINE
# File: shell/scripts/build.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-BUILD-002
#
# PURPOSE
#   - Orchestrate the existing MedOrbits build pipeline.
#   - Validate supported Node.js and npm runtime requirements.
#   - Validate package.json and package-lock.json consistency.
#   - Verify installed dependencies.
#   - Validate requested npm build scripts.
#   - Execute standard and production builds.
#   - Execute frontend, website and document build targets.
#   - Support complete and selective builds.
#
# RUNTIME
#   - POSIX sh
#   - Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
#   - npm >=10.9.0
#
# BUILD AUTHORITY
#   - package.json
#   - package-lock.json
#   - Existing npm scripts
#   - Project-specific build configurations
#
# SAFETY
#   - Does not install dependencies.
#   - Does not delete existing build directories.
#   - Does not intentionally modify source files.
#   - Does not execute database migrations.
#   - Does not deploy automatically.
#   - Does not duplicate package build logic.
#   - Preserves npm build exit codes.
#
# EXIT CODES
#   0   Build or validation completed successfully.
#   1   Build or prerequisite validation failed.
#   2   Invalid arguments or configuration.
#   3   Repository structure failure.
#   127 Required executable unavailable.
# =============================================================================

set -eu

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="build.sh"
SCRIPT_VERSION="2.0.0"

PROJECT_VERSION="4.1.0"

PROJECT_ROOT=""
SCRIPT_DIR=""

BUILD_MODE="standard"
NPM_SCRIPT="build"

CHECK_ONLY=false

FAILURES=0
WARNINGS=0
PASSED=0

NODE_SUPPORTED_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"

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
  WARNINGS=$((WARNINGS + 1))
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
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
MedOrbits Build Automation Engine

Usage:
  sh shell/scripts/build.sh [options]

Build options:

  --standard
      Execute npm run build.

  --production
      Execute npm run build:production.

  --frontend
      Execute npm run build:frontend.

  --site
      Execute npm run build:site.

  --site-strict
      Execute npm run build:site:strict.

  --site-check
      Execute npm run build:site:check.

  --documents
      Execute npm run build:documents.

  --all
      Execute npm run build:all.

Validation options:

  --check
      Validate runtime, package manifest, lockfile,
      dependencies and selected build script.
      Does not execute the build.

General options:

  --help, -h
      Display help.

  --version
      Display script version.

Examples:

  sh shell/scripts/build.sh

  sh shell/scripts/build.sh --check

  sh shell/scripts/build.sh --production

  sh shell/scripts/build.sh --frontend

  sh shell/scripts/build.sh --site

  sh shell/scripts/build.sh --site-strict

  sh shell/scripts/build.sh --site-check

  sh shell/scripts/build.sh --documents

  sh shell/scripts/build.sh --all

Requirements:

  Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
  npm >=10.9.0
  package.json
  package-lock.json
  node_modules/

Important:

  Build operations are delegated to existing npm scripts.
  This script does not install dependencies.
  This script does not clean previous build artifacts.
  This script does not execute database migrations.
  This script does not deploy the application.

Note:

  --site-check delegates to the package script.
  Its actual side effects depend on that script's implementation.

HELP
}

# =============================================================================
# 04. REQUIRED COMMANDS
# =============================================================================

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    error "Required executable unavailable: $1"
    exit 127
  fi
}

# =============================================================================
# 05. PROJECT ROOT RESOLUTION
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    CDPATH= cd -- "$(dirname -- "$0")" &&
    pwd -P
  )" || {
    error "Unable to resolve script directory."
    exit 3
  }

  PROJECT_ROOT="$(
    CDPATH= cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || {
    error "Unable to resolve project root."
    exit 3
  }

  if [ ! -f "$PROJECT_ROOT/package.json" ] ||
     [ -L "$PROJECT_ROOT/package.json" ]; then
    error "Valid root package.json not found."
    exit 3
  fi

  if [ ! -f "$PROJECT_ROOT/package-lock.json" ] ||
     [ -L "$PROJECT_ROOT/package-lock.json" ]; then
    error "Valid root package-lock.json not found."
    exit 3
  fi

  cd "$PROJECT_ROOT" || {
    error "Unable to enter project root."
    exit 3
  }

  record_pass "Project root: $PROJECT_ROOT"
}

# =============================================================================
# 06. NODE.JS VALIDATION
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
      console.error("Invalid Node.js version: " + version);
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
    record_failure "Supported Node.js runtime required: $NODE_SUPPORTED_RANGE"
    return 1
  fi

  record_pass "Node.js $NODE_VERSION"
}

# =============================================================================
# 07. NPM VALIDATION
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
      console.error("Invalid npm version: " + version);
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

    if (major < 10 || (major === 10 && minor < 9)) {
      console.error("npm >=10.9.0 is required.");
      process.exit(1);
    }
  ' "$NPM_VERSION"; then
    record_failure "npm >=10.9.0 required."
    return 1
  fi

  record_pass "npm version: $NPM_VERSION"
}

# =============================================================================
# 08. PACKAGE MANIFEST VALIDATION
# =============================================================================

check_manifest() {
  section "Package Manifest"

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
    fail("Package manifest must contain a JSON object.");
  }

  if (typeof pkg.name !== "string" || !pkg.name.trim()) {
    fail("Package name is missing.");
  }

  if (typeof pkg.version !== "string" ||
      !/^\d+\.\d+\.\d+$/.test(pkg.version)) {
    fail("Package version must use stable semantic versioning.");
  }

  if (pkg.type !== "module") {
    fail("Expected ESM package configuration.");
  }

  if (!pkg.scripts ||
      typeof pkg.scripts !== "object" ||
      Array.isArray(pkg.scripts)) {
    fail("Package scripts object is missing.");
  }

  if (pkg.packageManager &&
      pkg.packageManager !== "npm@10.9.0") {
    fail("Unexpected package manager declaration.");
  }

  if (pkg.engines?.node &&
      typeof pkg.engines.node !== "string") {
    fail("Invalid Node.js engine declaration.");
  }

  if (pkg.engines?.npm &&
      typeof pkg.engines.npm !== "string") {
    fail("Invalid npm engine declaration.");
  }

  console.log(`Application: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);
  console.log(`Package manager: ${pkg.packageManager || "not declared"}`);
  console.log(`Build scripts: ${Object.keys(pkg.scripts).length}`);

  if (pkg.version !== "4.1.0") {
    console.warn(
      "Package version differs from the build engine project version 4.1.0."
    );
  }

  if (!pkg.engines?.node) {
    console.warn("Node.js engine range is not declared.");
  }

  if (!pkg.engines?.npm) {
    console.warn("npm engine range is not declared.");
  }

  if (!pkg.packageManager) {
    console.warn("packageManager is not declared.");
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Root package manifest validation failed."
    return 1
  fi

  record_pass "Root package manifest validated."
}

# =============================================================================
# 09. LOCKFILE VALIDATION
# =============================================================================

check_lockfile() {
  section "Dependency Lockfile"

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
    fail("Expected npm lockfile version 2 or 3.");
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
    fail("package.json and package-lock.json names differ.");
  }

  if (root.version !== pkg.version) {
    fail("package.json and package-lock.json versions differ.");
  }

  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies"
  ]) {
    const manifestDependencies = pkg[field] || {};
    const lockDependencies = root[field] || {};

    for (const [name, version] of Object.entries(manifestDependencies)) {
      if (lockDependencies[name] !== version) {
        fail(`Lockfile mismatch: ${field}.${name}`);
      }
    }

    for (const name of Object.keys(lockDependencies)) {
      if (!(name in manifestDependencies)) {
        fail(`Unexpected lockfile root dependency: ${field}.${name}`);
      }
    }
  }

  console.log(`Lockfile version: ${lock.lockfileVersion}`);
  console.log(`Package entries: ${Object.keys(lock.packages).length}`);
  console.log(`Root package: ${root.name}`);
  console.log(`Root version: ${root.version}`);
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Root lockfile validation failed."
    return 1
  fi

  record_pass "Root package and lockfile are consistent."
}

# =============================================================================
# 10. DEPENDENCY AVAILABILITY
# =============================================================================

check_dependencies() {
  section "Dependency Availability"

  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    record_failure "node_modules directory not found."
    error "Run npm ci from the repository root."
    return 1
  fi

  if [ -L "$PROJECT_ROOT/node_modules" ]; then
    warning "node_modules is a symbolic link."
  fi

  if [ ! -d "$PROJECT_ROOT/node_modules/.bin" ]; then
    warning "node_modules/.bin is unavailable."
  else
    record_pass "Local npm executable directory exists."
  fi

  # Inspect the installed dependency tree without installing or modifying it.
  if ! npm ls --depth=0; then
    record_failure "Installed dependency tree contains missing or invalid packages."
    return 1
  fi

  record_pass "Installed dependency tree inspected."
}

# =============================================================================
# 11. NPM SCRIPT VALIDATION
# =============================================================================

check_npm_script() {
  SCRIPT_TO_CHECK="$1"

  if ! node --input-type=module - \
    "$PROJECT_ROOT/package.json" \
    "$SCRIPT_TO_CHECK" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];
const script = process.argv[3];

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  const command = pkg.scripts?.[script];

  if (typeof command !== "string" || !command.trim()) {
    throw new Error(`npm script not defined: ${script}`);
  }

  console.log(`Build target: ${script}`);
  console.log(`Command: ${command}`);
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Required npm build script is unavailable: $SCRIPT_TO_CHECK"
    return 1
  fi

  record_pass "npm script available: $SCRIPT_TO_CHECK"
}

# =============================================================================
# 12. BUILD TARGET VALIDATION
# =============================================================================

check_build_configuration() {
  section "Build Configuration"

  case "$NPM_SCRIPT" in
    build|build:production|build:all|build:frontend|build:site|build:site:strict|build:site:check|build:documents)
      check_npm_script "$NPM_SCRIPT"
      ;;
    *)
      record_failure "Unsupported build target: $NPM_SCRIPT"
      return 1
      ;;
  esac
}

# =============================================================================
# 13. PROJECT CONFIGURATION INSPECTION
# =============================================================================

inspect_project_configuration() {
  section "Project Build Configuration"

  if [ -f "$PROJECT_ROOT/next.config.js" ] ||
     [ -f "$PROJECT_ROOT/next.config.mjs" ] ||
     [ -f "$PROJECT_ROOT/next.config.ts" ]; then
    record_pass "Next.js configuration detected."
  elif [ -f "$PROJECT_ROOT/vite.config.js" ] ||
       [ -f "$PROJECT_ROOT/vite.config.ts" ] ||
       [ -f "$PROJECT_ROOT/vite.config.mjs" ]; then
    record_pass "Vite configuration detected."
  else
    info "No root Next.js or Vite configuration file detected."
    info "The selected npm script remains the authoritative build definition."
  fi

  if [ -f "$PROJECT_ROOT/tsconfig.json" ]; then
    record_pass "Root TypeScript configuration detected."
  else
    info "Root tsconfig.json not detected."
  fi

  if [ -f "$PROJECT_ROOT/server.js" ]; then
    record_pass "Root Express server entrypoint detected."
  else
    warning "Root server.js was not found."
  fi
}

# =============================================================================
# 14. PREFLIGHT
# =============================================================================

run_preflight() {
  section "MEDORBITS BUILD PREFLIGHT"

  resolve_project_root

  check_node || true
  check_npm || true

  if [ "$FAILURES" -gt 0 ]; then
    error "Runtime validation failed."
    return 1
  fi

  check_manifest || true
  check_lockfile || true

  if [ "$FAILURES" -gt 0 ]; then
    error "Package configuration validation failed."
    return 1
  fi

  check_dependencies || true
  check_build_configuration || true
  inspect_project_configuration || true

  if [ "$FAILURES" -gt 0 ]; then
    error "Build preflight failed."
    return 1
  fi

  success "All build prerequisites passed."
}

# =============================================================================
# 15. BUILD EXECUTION
# =============================================================================

run_build() {
  run_preflight

  section "EXECUTING BUILD"

  info "Application: MedOrbits Global"
  info "Project version: $PROJECT_VERSION"
  info "Build engine version: $SCRIPT_VERSION"
  info "Build mode: $BUILD_MODE"
  info "Command: npm run $NPM_SCRIPT"

  printf '\n'

  # Replace this process with npm so that npm's exit status and signals
  # propagate directly to the calling environment.
  exec npm run "$NPM_SCRIPT"
}

# =============================================================================
# 16. VALIDATION ONLY
# =============================================================================

run_check() {
  run_preflight

  section "BUILD CHECK COMPLETED"

  success "Repository build prerequisites are valid."
  info "No build script was executed."
  info "No build artifacts were generated by this engine."
}

# =============================================================================
# 17. SUMMARY
# =============================================================================

show_summary() {
  section "BUILD ENGINE SUMMARY"

  printf 'Project:       MedOrbits Global\n'
  printf 'Project:       %s\n' "$PROJECT_VERSION"
  printf 'Engine:        %s\n' "$SCRIPT_VERSION"
  printf 'Build mode:    %s\n' "$BUILD_MODE"
  printf 'npm script:    %s\n' "$NPM_SCRIPT"
  printf 'Passed:        %s\n' "$PASSED"
  printf 'Warnings:      %s\n' "$WARNINGS"
  printf 'Failed:        %s\n' "$FAILURES"
}

# =============================================================================
# 18. ARGUMENT PARSING
# =============================================================================

while [ "$#" -gt 0 ]; do
  case "$1" in
    --standard)
      BUILD_MODE="standard"
      NPM_SCRIPT="build"
      shift
      ;;

    --production)
      BUILD_MODE="production"
      NPM_SCRIPT="build:production"
      shift
      ;;

    --frontend)
      BUILD_MODE="frontend"
      NPM_SCRIPT="build:frontend"
      shift
      ;;

    --site)
      BUILD_MODE="site"
      NPM_SCRIPT="build:site"
      shift
      ;;

    --site-strict)
      BUILD_MODE="site-strict"
      NPM_SCRIPT="build:site:strict"
      shift
      ;;

    --site-check)
      BUILD_MODE="site-check"
      NPM_SCRIPT="build:site:check"
      shift
      ;;

    --documents)
      BUILD_MODE="documents"
      NPM_SCRIPT="build:documents"
      shift
      ;;

    --all)
      BUILD_MODE="all"
      NPM_SCRIPT="build:all"
      shift
      ;;

    --check)
      CHECK_ONLY=true
      BUILD_MODE="check"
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

    *)
      error "Unknown build option: $1"
      usage
      exit 2
      ;;
  esac
done

# =============================================================================
# 19. MAIN
# =============================================================================

if [ "$CHECK_ONLY" = true ]; then
  run_check
else
  run_build
fi

show_summary

# =============================================================================
# END OF FILE
# =============================================================================
