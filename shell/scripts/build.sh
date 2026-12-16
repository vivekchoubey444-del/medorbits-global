#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | BUILD AUTOMATION ENGINE
# File: shell/scripts/build.sh
# Version: 1.0.0
# Policy: MO-SHELL-BUILD-001
#
# PURPOSE
#   - Orchestrate the existing MedOrbits build pipeline.
#   - Validate Node.js and npm runtime requirements.
#   - Validate package.json and package-lock.json.
#   - Verify installed dependencies.
#   - Execute repository validation.
#   - Execute strict production validation.
#   - Build the Vite frontend.
#   - Generate the website.
#   - Generate the document index.
#   - Support complete and selective builds.
#
# RUNTIME
#   - POSIX sh
#   - Node.js >=22.19.0 (22.x), 24.x or >=26.0.0
#   - npm >=10.9.0
#
# BUILD AUTHORITY
#   - package.json
#   - package-lock.json
#   - vite.config.ts
#   - TypeScript configurations
#
# USAGE
#   sh shell/scripts/build.sh
#   sh shell/scripts/build.sh --check
#   sh shell/scripts/build.sh --production
#   sh shell/scripts/build.sh --frontend
#   sh shell/scripts/build.sh --site
#   sh shell/scripts/build.sh --all
#
# SAFETY
#   - Does not install dependencies.
#   - Does not delete existing build directories.
#   - Does not modify source files intentionally.
#   - Does not execute database migrations.
#   - Does not deploy automatically.
#   - Preserves npm exit codes.
#
# =============================================================================

set -eu

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="build.sh"
SCRIPT_VERSION="1.0.0"

PROJECT_ROOT=""
SCRIPT_DIR=""

BUILD_MODE="standard"
NPM_SCRIPT="build"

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

# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Build Automation Engine

Usage:
  sh shell/scripts/build.sh [options]

Build options:

  --standard
      Run the standard repository build.
      Equivalent to npm run build.

  --production
      Run strict production validation.
      Equivalent to npm run build:production.

  --frontend
      Build the Vite frontend.
      Equivalent to npm run build:frontend.

  --site
      Generate the website.
      Equivalent to npm run build:site.

  --site-strict
      Generate the website with strict validation.

  --site-check
      Run website generation in dry-run mode.

  --documents
      Generate the document index.

  --all
      Run the complete build pipeline.
      Equivalent to npm run build:all.

Validation options:

  --check
      Validate runtime, manifest, lockfile and dependencies.
      Does not execute a build.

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

  sh shell/scripts/build.sh --documents

  sh shell/scripts/build.sh --all

Requirements:

  Node.js >=22.19.0 (22.x), 24.x or >=26.0.0
  npm >=10.9.0
  package.json
  package-lock.json
  node_modules/

Safety:

  No automatic dependency installation.
  No automatic cleanup of previous builds.
  No database migrations.
  No production deployment.

EOF
}

# =============================================================================
# 04. PROJECT ROOT RESOLUTION
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    CDPATH= cd -- "$(dirname -- "$0")" &&
    pwd -P
  )" || {
    error "Unable to resolve script directory."
    exit 2
  }

  PROJECT_ROOT="$(
    CDPATH= cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || {
    error "Unable to resolve project root."
    exit 2
  }

  cd "$PROJECT_ROOT"

  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json not found."
    exit 2
  fi

  success "Project root: $PROJECT_ROOT"
}

# =============================================================================
# 05. REQUIRED COMMANDS
# =============================================================================

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    error "Required executable unavailable: $1"
    exit 127
  fi
}

# =============================================================================
# 06. NODE.JS VALIDATION
# =============================================================================

check_node() {
  section "Node.js Runtime"

  require_command node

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
    error "Supported Node.js runtime required."
    exit 2
  fi

  success "Node.js $(node --version)"
}

# =============================================================================
# 07. NPM VALIDATION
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
    exit 2
  fi

  success "npm version: $NPM_VERSION"
}

# =============================================================================
# 08. PACKAGE MANIFEST VALIDATION
# =============================================================================

check_manifest() {
  section "Package Manifest"

  node --input-type=module - "$PROJECT_ROOT/package.json" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!pkg.name) {
    throw new Error("Package name is missing.");
  }

  if (!pkg.version) {
    throw new Error("Package version is missing.");
  }

  if (pkg.type !== "module") {
    throw new Error("Expected ESM package configuration.");
  }

  if (!pkg.scripts || typeof pkg.scripts !== "object") {
    throw new Error("Package scripts are missing.");
  }

  console.log(`Application: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE

  success "Root package manifest validated."
}

# =============================================================================
# 09. LOCKFILE VALIDATION
# =============================================================================

check_lockfile() {
  section "Dependency Lockfile"

  if [ ! -f "$PROJECT_ROOT/package-lock.json" ]; then
    error "Root package-lock.json not found."
    exit 2
  fi

  node --input-type=module - "$PROJECT_ROOT/package-lock.json" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

try {
  const lock = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!lock.lockfileVersion || !lock.packages) {
    throw new Error("Invalid npm package lockfile.");
  }

  console.log(`Lockfile version: ${lock.lockfileVersion}`);
  console.log(`Package entries: ${Object.keys(lock.packages).length}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE

  success "Root lockfile validated."
}

# =============================================================================
# 10. DEPENDENCY AVAILABILITY
# =============================================================================

check_dependencies() {
  section "Dependency Availability"

  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    error "node_modules directory not found."
    error "Run npm ci from the repository root."
    exit 1
  fi

  if [ ! -x "$PROJECT_ROOT/node_modules/.bin/vite" ]; then
    warning "Vite executable not found."
    warning "Frontend builds may fail."
  fi

  if [ ! -x "$PROJECT_ROOT/node_modules/.bin/tsc" ]; then
    warning "TypeScript compiler not found."
    warning "TypeScript validation may fail."
  fi

  success "Dependency directory verified."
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

  if (
    typeof pkg.scripts?.[script] !== "string" ||
    !pkg.scripts[script].trim()
  ) {
    throw new Error(`npm script not defined: ${script}`);
  }

  console.log(`Build command: npm run ${script}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
  then
    error "Required npm build script is unavailable."
    exit 2
  fi
}

# =============================================================================
# 12. BUILD CONFIGURATION
# =============================================================================

check_build_configuration() {
  section "Build Configuration"

  case "$NPM_SCRIPT" in

    build|build:production|build:all|build:frontend|build:site|build:site:strict|build:site:check|build:documents)
      check_npm_script "$NPM_SCRIPT"
      ;;

    *)
      error "Unsupported build target."
      exit 2
      ;;

  esac

  success "Build configuration validated."
}

# =============================================================================
# 13. PREFLIGHT
# =============================================================================

run_preflight() {
  section "MEDORBITS BUILD PREFLIGHT"

  resolve_project_root
  check_node
  check_npm
  check_manifest
  check_lockfile
  check_dependencies
  check_build_configuration

  success "All build prerequisites passed."
}

# =============================================================================
# 14. BUILD EXECUTION
# =============================================================================

run_build() {
  run_preflight

  section "EXECUTING BUILD"

  info "Application: MedOrbits"
  info "Build mode: $BUILD_MODE"
  info "Command: npm run $NPM_SCRIPT"

  printf '\n'

  # Execute the existing root npm build script.
  # No duplicate build logic is maintained here.

  exec npm run "$NPM_SCRIPT"
}

# =============================================================================
# 15. VALIDATION ONLY
# =============================================================================

run_check() {
  run_preflight

  section "BUILD CHECK COMPLETED"

  success "Repository build prerequisites are valid."
  info "No build output was generated."
}

# =============================================================================
# 16. ARGUMENT PARSING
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
# 17. MAIN
# =============================================================================

case "$BUILD_MODE" in

  check)
    run_check
    ;;

  *)
    run_build
    ;;

esac

# =============================================================================
# END OF FILE
# =============================================================================
