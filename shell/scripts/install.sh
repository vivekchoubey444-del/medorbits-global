#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL | DEPENDENCY INSTALLATION ENGINE
# File: shell/scripts/install.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-INSTALL-002
#
# PURPOSE
#   - Validate Node.js and npm runtime compatibility.
#   - Validate package.json and package-lock.json.
#   - Install dependencies using npm install or npm ci.
#   - Support production-only dependency installation.
#   - Support explicit npm --force installation.
#   - Provide a non-mutating installation preview.
#   - Verify the installed dependency tree.
#
# RUNTIME
#   Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
#   npm >=10.9.0
#   Bash >=4.0
#
# MODES
#   Default       npm install
#   --ci          npm ci
#   --check       Validation only
#
# OPTIONS
#   --force       Pass --force to the selected npm command.
#   --omit-dev    Omit development dependencies.
#   --dry-run     Preview without installing.
#   --verify      Verify installed dependency tree after installation.
#
# SAFETY
#   - Never prints environment variable values.
#   - Never edits package.json directly.
#   - Never silently modifies dependency declarations.
#   - Never runs installation during --check or --dry-run.
#   - npm lifecycle scripts may execute during installation.
#   - --force may bypass npm dependency protections.
#   - npm ci removes the existing node_modules directory.
#
# EXIT CODES
#   0   Successful operation.
#   1   Validation or installation failure.
#   2   Invalid arguments or configuration.
#   3   Project structure failure.
#   127 Required executable unavailable.
# =============================================================================

set -Eeuo pipefail

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="install.sh"
SCRIPT_VERSION="2.0.0"

PROJECT_VERSION="4.1.0"
POLICY="MO-SHELL-INSTALL-002"

NODE_SUPPORTED_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"

SCRIPT_DIR=""
ROOT_DIR=""

MODE="install"

FORCE=false
OMIT_DEV=false
DRY_RUN=false
VERIFY=true

NODE_VERSION=""
NPM_VERSION=""

PASSED=0
WARNINGS=0
FAILURES=0

# =============================================================================
# 02. OUTPUT
# =============================================================================

log() {
  printf '[INSTALL] %s\n' "$*"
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
MedOrbits Global Dependency Installer

Usage:
  bash shell/scripts/install.sh [options]

Installation modes:

  (default)
      Install dependencies using npm install.

  --ci
      Perform a clean lockfile-driven installation using npm ci.

  --check
      Validate runtime, package manifest and lockfile.
      Does not install dependencies.

Installation options:

  --force
      Pass --force to the selected npm installation command.
      Use only when you understand the dependency conflict.

  --omit-dev
      Omit development dependencies.

Execution options:

  --dry-run
      Display the selected npm command without executing it.

  --verify
      Verify the installed dependency tree after installation.
      This is enabled by default.

  --no-verify
      Skip post-install dependency-tree verification.

General options:

  --help, -h
      Display help.

  --version
      Display installer version.

Examples:

  bash shell/scripts/install.sh

  bash shell/scripts/install.sh --ci

  bash shell/scripts/install.sh --check

  bash shell/scripts/install.sh --force

  bash shell/scripts/install.sh --ci --omit-dev

  bash shell/scripts/install.sh --dry-run

  bash shell/scripts/install.sh --ci --dry-run

  bash shell/scripts/install.sh --ci --verify

Requirements:

  Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
  npm >=10.9.0
  package.json
  package-lock.json

Important:

  npm ci removes the existing node_modules directory before
  installation.

  npm install and npm ci may execute package lifecycle scripts.

  --force can bypass npm dependency protections.

  --dry-run and --check do not install dependencies.

HELP
}

# =============================================================================
# 04. ARGUMENT PARSING
# =============================================================================

while (($#)); do
  case "$1" in
    --ci)
      if [[ "$MODE" == "check" ]]; then
        die "--ci cannot be combined with --check." 2
      fi
      MODE="ci"
      ;;

    --check)
      if [[ "$MODE" != "install" ]]; then
        die "--check cannot be combined with another installation mode." 2
      fi
      MODE="check"
      ;;

    --force)
      FORCE=true
      ;;

    --omit-dev)
      OMIT_DEV=true
      ;;

    --dry-run)
      DRY_RUN=true
      ;;

    --verify)
      VERIFY=true
      ;;

    --no-verify)
      VERIFY=false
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

if [[ "$MODE" == "check" ]] &&
   { [[ "$FORCE" == true ]] || [[ "$OMIT_DEV" == true ]]; }; then
  die "Installation modifiers cannot be used with --check." 2
fi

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
# 06. COMMAND VALIDATION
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
    fail("Package manifest must contain a JSON object.");
  }

  if (typeof pkg.name !== "string" || !pkg.name.trim()) {
    fail("Package name is missing.");
  }

  if (typeof pkg.version !== "string" ||
      !/^\d+\.\d+\.\d+$/.test(pkg.version)) {
    fail("Invalid package semantic version.");
  }

  if (pkg.type !== "module") {
    fail("Expected ESM package configuration.");
  }

  if (!pkg.engines ||
      typeof pkg.engines.node !== "string" ||
      typeof pkg.engines.npm !== "string") {
    fail("Node.js and npm engine requirements must be declared.");
  }

  if (pkg.packageManager &&
      !/^npm@\d+\.\d+\.\d+$/.test(pkg.packageManager)) {
    fail("Invalid npm packageManager declaration.");
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);
  console.log(`Node engine: ${pkg.engines.node}`);
  console.log(`npm engine: ${pkg.engines.npm}`);
  console.log(`Package manager: ${pkg.packageManager || "not declared"}`);

  if (pkg.version !== "4.1.0") {
    console.warn("Package version differs from project version 4.1.0.");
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
    fail("Unsupported npm lockfile version. Expected version 2 or 3.");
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
  console.log(`Root package: ${root.name}`);
  console.log(`Root version: ${root.version}`);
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
# 11. INSTALLATION PLAN
# =============================================================================

build_install_arguments() {
  NPM_ARGS=()

  case "$MODE" in
    install)
      NPM_ARGS+=("install")
      ;;

    ci)
      NPM_ARGS+=("ci")
      ;;

    *)
      die "Invalid installation mode." 2
      ;;
  esac

  if [[ "$OMIT_DEV" == true ]]; then
    NPM_ARGS+=("--omit=dev")
  fi

  if [[ "$FORCE" == true ]]; then
    NPM_ARGS+=("--force")
  fi
}

show_install_plan() {
  section "INSTALLATION PLAN"

  printf '[INSTALL] Command: npm'
  printf ' %q' "${NPM_ARGS[@]}"
  printf '\n'

  printf '[INSTALL] Mode: %s\n' "$MODE"
  printf '[INSTALL] Omit development dependencies: %s\n' "$OMIT_DEV"
  printf '[INSTALL] Force: %s\n' "$FORCE"
  printf '[INSTALL] Verify after installation: %s\n' "$VERIFY"
  printf '[INSTALL] Dry run: %s\n' "$DRY_RUN"

  if [[ "$MODE" == "ci" ]]; then
    warn "npm ci removes the existing node_modules directory."
  fi

  if [[ "$FORCE" == true ]]; then
    warn "npm --force can bypass dependency protections."
  fi

  warn "npm installation may execute package lifecycle scripts."
}

# =============================================================================
# 12. POST-INSTALL VERIFICATION
# =============================================================================

verify_installed_dependencies() {
  section "Installed Dependency Verification"

  if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
    record_failure "node_modules directory was not created."
    return 1
  fi

  if ! npm ls --depth=0; then
    record_failure "npm dependency-tree verification failed."
    return 1
  fi

  record_pass "Installed dependency tree verified."
}

# =============================================================================
# 13. SUMMARY
# =============================================================================

show_summary() {
  section "INSTALLATION SUMMARY"

  printf 'Project:          MedOrbits Global\n'
  printf 'Project version:  %s\n' "$PROJECT_VERSION"
  printf 'Installer:        %s\n' "$SCRIPT_VERSION"
  printf 'Mode:             %s\n' "$MODE"
  printf 'Node.js:          %s\n' "${NODE_VERSION:-not checked}"
  printf 'npm:              %s\n' "${NPM_VERSION:-not checked}"
  printf 'Force:            %s\n' "$FORCE"
  printf 'Omit dev:         %s\n' "$OMIT_DEV"
  printf 'Dry run:          %s\n' "$DRY_RUN"
  printf 'Passed:           %s\n' "$PASSED"
  printf 'Warnings:         %s\n' "$WARNINGS"
  printf 'Failed:           %s\n' "$FAILURES"
}

# =============================================================================
# 14. PREFLIGHT
# =============================================================================

run_preflight() {
  section "DEPENDENCY INSTALLATION PREFLIGHT"

  resolve_project_root

  check_node || true
  check_npm || true

  if (( FAILURES > 0 )); then
    return 1
  fi

  check_package_manifest || true
  check_lockfile || true

  if (( FAILURES > 0 )); then
    return 1
  fi

  success "Installation preflight passed."
}

# =============================================================================
# 15. INSTALLATION
# =============================================================================

run_installation() {
  section "DEPENDENCY INSTALLATION"

  log "Executing npm dependency installation."

  npm "${NPM_ARGS[@]}"

  success "npm installation command completed."

  if [[ "$VERIFY" == true ]]; then
    verify_installed_dependencies || return 1
  else
    warn "Post-install dependency verification was skipped."
  fi
}

# =============================================================================
# 16. MAIN
# =============================================================================

main() {
  section "MEDORBITS GLOBAL DEPENDENCY INSTALLER"

  log "Project version: $PROJECT_VERSION"
  log "Installer version: $SCRIPT_VERSION"
  log "Policy: $POLICY"

  run_preflight || {
    show_summary
    die "Installation preflight failed."
  }

  if [[ "$MODE" == "check" ]]; then
    section "CHECK COMPLETED"
    success "Runtime, package manifest and lockfile validated."
    info "No dependencies were installed."
    show_summary
    return 0
  fi

  build_install_arguments
  show_install_plan

  if [[ "$DRY_RUN" == true ]]; then
    section "DRY RUN COMPLETED"
    success "Installation command preview generated."
    info "No installation command was executed."
    show_summary
    return 0
  fi

  run_installation || {
    show_summary
    die "Dependency installation or verification failed."
  }

  section "INSTALLATION COMPLETED"
  success "Dependency installation process completed."
  show_summary
}

main "$@"

# =============================================================================
# END OF FILE
# =============================================================================
