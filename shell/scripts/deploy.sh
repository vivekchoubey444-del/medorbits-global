#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL | PRODUCTION DEPLOYMENT ENGINE
# File: shell/scripts/deploy.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-DEPLOY-002
#
# PURPOSE
#   - Validate production deployment prerequisites.
#   - Validate supported Node.js and npm versions.
#   - Validate package manifest and lockfile consistency.
#   - Verify installed dependencies.
#   - Execute production validation and builds.
#   - Validate Git repository and deployment configuration.
#   - Push an approved commit to a configured Git remote branch.
#   - Support deployment previews without updating remote branches.
#
# RUNTIME
#   - Bash >=4.0
#   - Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
#   - npm >=10.9.0
#   - Git
#
# DEPLOYMENT
#   GIT_REMOTE=origin
#   DEPLOY_BRANCH=main
#
# USAGE
#   bash shell/scripts/deploy.sh --check
#   bash shell/scripts/deploy.sh --build
#   bash shell/scripts/deploy.sh --deploy
#   bash shell/scripts/deploy.sh --deploy --dry-run
#   bash shell/scripts/deploy.sh --deploy --yes
#
# SAFETY
#   - Never installs dependencies.
#   - Never force-pushes.
#   - Never resets or cleans Git history.
#   - Requires a clean working tree for deployment.
#   - Never executes database migrations.
#   - Never deploys through provider-specific APIs.
#   - Does not claim hosting deployment completion after Git push.
#   - Build commands remain authoritative in package.json.
#
# EXIT CODES
#   0   Operation completed successfully.
#   1   Validation, build or deployment failed.
#   2   Invalid arguments or configuration.
#   3   Repository structure failure.
#   127 Required executable unavailable.
# =============================================================================

set -Eeuo pipefail

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="deploy.sh"
SCRIPT_VERSION="2.0.0"

PROJECT_VERSION="4.1.0"
POLICY="MO-SHELL-DEPLOY-002"

SCRIPT_DIR=""
ROOT_DIR=""

GIT_REMOTE="${GIT_REMOTE:-origin}"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-main}"

MODE="build"
DRY_RUN=false
ASSUME_YES=false

NODE_SUPPORTED_RANGE="^22.19.0 || ^24.0.0 || >=26.0.0"

CURRENT_COMMIT=""
CURRENT_BRANCH=""
REMOTE_URL=""

BUILD_SCRIPTS=(
  "build:production"
  "build:frontend"
  "build:site:strict"
)

PASSED=0
WARNINGS=0
FAILURES=0

# =============================================================================
# 02. OUTPUT
# =============================================================================

log() {
  printf '[DEPLOY] %s\n' "$*"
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
MedOrbits Global Production Deployment Engine

Usage:
  bash shell/scripts/deploy.sh [options]

Modes:

  --check
      Validate runtime, package configuration, dependencies
      and Git repository without executing production builds.

  --build
      Run production validation and build scripts.
      This is the default mode.

  --deploy
      Run production builds and push the current commit
      to the configured deployment branch.

Execution options:

  --dry-run
      Build and validate, then preview the Git push.
      Does not update the remote branch.

  --yes
      Confirm deployment without an interactive prompt.
      Intended for controlled automation.

General options:

  --help, -h
      Display help.

  --version
      Display script version.

Environment:

  GIT_REMOTE
      Git remote name. Default: origin.

  DEPLOY_BRANCH
      Deployment branch. Default: main.

Examples:

  bash shell/scripts/deploy.sh --check

  bash shell/scripts/deploy.sh --build

  bash shell/scripts/deploy.sh --deploy

  bash shell/scripts/deploy.sh --deploy --dry-run

  bash shell/scripts/deploy.sh --deploy --yes

  GIT_REMOTE=origin DEPLOY_BRANCH=main \
    bash shell/scripts/deploy.sh --deploy

Production build scripts:

  build:production
  build:frontend
  build:site:strict

Requirements:

  Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
  npm >=10.9.0
  Git
  package.json
  package-lock.json
  server.js
  node_modules/

Safety:

  No dependency installation.
  No force pushes.
  No automatic Git commits.
  No database migrations.
  No provider-specific deployment API calls.

A successful Git push does not prove that the hosting
provider has completed its deployment.

HELP
}

# =============================================================================
# 04. RUNTIME VALIDATION
# =============================================================================

require_command() {
  local command_name="$1"

  if ! command -v "$command_name" >/dev/null 2>&1; then
    error "Required executable unavailable: $command_name"
    exit 127
  fi
}

check_bash() {
  if (( BASH_VERSINFO[0] < 4 )); then
    die "Bash 4.0 or newer is required." 3
  fi
}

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

  record_pass "npm version $NPM_VERSION"
}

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
  )" || die "Unable to resolve repository root." 3

  [[ -d "$ROOT_DIR" ]] ||
    die "Repository root not found." 3

  [[ -f "$ROOT_DIR/package.json" ]] ||
    die "Root package.json not found." 3

  [[ ! -L "$ROOT_DIR/package.json" ]] ||
    die "Root package.json must not be a symbolic link." 3

  [[ -f "$ROOT_DIR/package-lock.json" ]] ||
    die "Root package-lock.json not found." 3

  [[ ! -L "$ROOT_DIR/package-lock.json" ]] ||
    die "Root package-lock.json must not be a symbolic link." 3

  [[ -f "$ROOT_DIR/server.js" ]] ||
    die "Root server.js not found." 3

  [[ ! -L "$ROOT_DIR/server.js" ]] ||
    die "Root server.js must not be a symbolic link." 3

  cd -- "$ROOT_DIR" ||
    die "Unable to enter repository root." 3

  log "Repository: $ROOT_DIR"
}

# =============================================================================
# 06. PACKAGE MANIFEST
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

  if (!pkg.scripts ||
      typeof pkg.scripts !== "object" ||
      Array.isArray(pkg.scripts)) {
    fail("Package scripts object is missing.");
  }

  if (pkg.packageManager &&
      pkg.packageManager !== "npm@10.9.0") {
    fail("Unexpected package manager declaration.");
  }

  console.log(`Application: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Module system: ${pkg.type}`);
  console.log(`Package manager: ${pkg.packageManager || "not declared"}`);

  if (pkg.version !== "4.1.0") {
    console.warn("Package version differs from project version 4.1.0.");
  }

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
# 07. LOCKFILE VALIDATION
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
# 08. DEPENDENCY VALIDATION
# =============================================================================

check_dependencies() {
  section "Dependency Validation"

  [[ -d "$ROOT_DIR/node_modules" ]] ||
    die "node_modules missing. Run npm ci before deployment."

  if [[ -L "$ROOT_DIR/node_modules" ]]; then
    warn "node_modules is a symbolic link."
  fi

  if ! npm ls --depth=0; then
    record_failure "Installed dependency tree contains errors."
    return 1
  fi

  record_pass "Installed dependency tree validated."
}

# =============================================================================
# 09. PRODUCTION BUILD SCRIPT VALIDATION
# =============================================================================

check_build_scripts() {
  section "Production Build Scripts"

  if ! node --input-type=module - \
    "$ROOT_DIR/package.json" \
    "${BUILD_SCRIPTS[@]}" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];
const required = process.argv.slice(3);

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  let failed = false;

  for (const name of required) {
    const command = pkg.scripts?.[name];

    if (typeof command !== "string" || !command.trim()) {
      console.error(`[ERROR] Missing npm script: ${name}`);
      failed = true;
      continue;
    }

    console.log(`[OK] ${name}: ${command}`);
  }

  if (failed) {
    process.exit(1);
  }

  console.log("[DEPLOY] Required production scripts verified.");
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  then
    record_failure "Required production npm scripts are unavailable."
    return 1
  fi

  record_pass "Production build scripts verified."
}

# =============================================================================
# 10. GIT REPOSITORY VALIDATION
# =============================================================================

check_git_repository() {
  section "Git Repository"

  require_command git

  if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    record_failure "Not inside a Git working tree."
    return 1
  fi

  GIT_ROOT="$(git rev-parse --show-toplevel)" ||
    die "Unable to determine Git repository root." 3

  GIT_ROOT="$(cd -- "$GIT_ROOT" && pwd -P)"

  if [[ "$GIT_ROOT" != "$ROOT_DIR" ]]; then
    record_failure "Git root does not match MedOrbits project root."
    return 1
  fi

  CURRENT_COMMIT="$(git rev-parse --verify HEAD)" || {
    record_failure "Unable to identify current Git commit."
    return 1
  }

  CURRENT_BRANCH="$(git branch --show-current)"

  if [[ -z "$CURRENT_BRANCH" ]]; then
    warn "Current checkout is detached HEAD."
  else
    info "Current branch: $CURRENT_BRANCH"
  fi

  info "Current commit: $CURRENT_COMMIT"

  record_pass "Git repository validated."
}

# =============================================================================
# 11. DEPLOYMENT CONFIGURATION
# =============================================================================

validate_deployment_configuration() {
  section "Deployment Configuration"

  [[ -n "$GIT_REMOTE" ]] ||
    die "GIT_REMOTE cannot be empty." 2

  [[ -n "$DEPLOY_BRANCH" ]] ||
    die "DEPLOY_BRANCH cannot be empty." 2

  if [[ "$GIT_REMOTE" == -* ]]; then
    die "Git remote name cannot begin with a hyphen." 2
  fi

  if [[ "$DEPLOY_BRANCH" == -* ]] ||
     ! git check-ref-format --branch "$DEPLOY_BRANCH" >/dev/null 2>&1; then
    die "Invalid deployment branch name: $DEPLOY_BRANCH" 2
  fi

  if ! git remote get-url "$GIT_REMOTE" >/dev/null 2>&1; then
    record_failure "Git remote '$GIT_REMOTE' does not exist."
    return 1
  fi

  REMOTE_URL="$(git remote get-url "$GIT_REMOTE")"

  # Do not print remote URLs because they may contain credentials.
  info "Git remote: $GIT_REMOTE"
  info "Deployment branch: $DEPLOY_BRANCH"

  record_pass "Deployment configuration validated."
}

# =============================================================================
# 12. WORKING TREE VALIDATION
# =============================================================================

check_clean_working_tree() {
  section "Git Working Tree"

  if [[ -n "$(git status --porcelain --untracked-files=all)" ]]; then
    record_failure "Working tree is not clean."
    error "Commit, stash or otherwise resolve tracked and untracked changes."
    return 1
  fi

  record_pass "Git working tree is clean."
}

# =============================================================================
# 13. DEPLOYMENT PREFLIGHT
# =============================================================================

run_preflight() {
  section "MEDORBITS PRODUCTION PREFLIGHT"

  check_bash
  resolve_project_root

  check_node || true
  check_npm || true

  if (( FAILURES > 0 )); then
    return 1
  fi

  check_package_manifest || true
  check_lockfile || true
  check_dependencies || true
  check_build_scripts || true

  if (( FAILURES > 0 )); then
    return 1
  fi

  check_git_repository || true

  if (( FAILURES > 0 )); then
    return 1
  fi

  if [[ "$MODE" == "deploy" ]]; then
    validate_deployment_configuration || true
    check_clean_working_tree || true
  fi

  if (( FAILURES > 0 )); then
    error "Production preflight failed."
    return 1
  fi

  success "Production preflight passed."
}

# =============================================================================
# 14. PRODUCTION BUILD
# =============================================================================

run_npm() {
  local script="$1"

  log "Running npm script: $script"

  npm run "$script"
}

run_production_build() {
  section "PRODUCTION VALIDATION AND BUILD"

  run_npm "build:production"
  run_npm "build:frontend"
  run_npm "build:site:strict"

  success "Production build pipeline completed."
}

# =============================================================================
# 15. POST-BUILD REPOSITORY VALIDATION
# =============================================================================

check_post_build_repository() {
  section "Post-Build Repository Validation"

  if [[ -n "$(git status --porcelain --untracked-files=all)" ]]; then
    record_failure "Build modified or created Git-visible repository files."
    error "Review build-generated files before deployment."
    return 1
  fi

  record_pass "Repository remains clean after production build."
}

# =============================================================================
# 16. DEPLOYMENT CONFIRMATION
# =============================================================================

confirm_deployment() {
  if [[ "$DRY_RUN" == true ]]; then
    return 0
  fi

  if [[ "$ASSUME_YES" == true ]]; then
    warn "Non-interactive deployment confirmation supplied."
    return 0
  fi

  if [[ ! -t 0 ]]; then
    die "Deployment requires interactive confirmation or --yes." 2
  fi

  printf '\n'
  warn "You are about to push a commit to the deployment branch."
  printf 'Remote: %s\n' "$GIT_REMOTE"
  printf 'Branch: %s\n' "$DEPLOY_BRANCH"
  printf 'Commit: %s\n' "$CURRENT_COMMIT"
  printf 'Continue? Type DEPLOY: '

  local answer
  IFS= read -r answer ||
    die "Unable to read deployment confirmation." 2

  if [[ "$answer" != "DEPLOY" ]]; then
    log "Deployment cancelled."
    exit 0
  fi
}

# =============================================================================
# 17. GIT PUSH
# =============================================================================

push_deployment_commit() {
  section "Git Deployment"

  info "Remote: $GIT_REMOTE"
  info "Target branch: $DEPLOY_BRANCH"
  info "Commit: $CURRENT_COMMIT"

  confirm_deployment

  if [[ "$DRY_RUN" == true ]]; then
    log "Executing Git push dry-run."

    git push \
      --dry-run \
      --porcelain \
      "$GIT_REMOTE" \
      "HEAD:refs/heads/$DEPLOY_BRANCH"

    success "Git push dry-run completed."
    info "Remote branch was not updated."
    return 0
  fi

  log "Pushing current commit to deployment branch."

  # No force, mirror, delete or refspec rewriting.
  git push \
    --porcelain \
    "$GIT_REMOTE" \
    "HEAD:refs/heads/$DEPLOY_BRANCH"

  success "Git push completed."
}

# =============================================================================
# 18. SUMMARY
# =============================================================================

show_summary() {
  section "DEPLOYMENT SUMMARY"

  printf 'Project:       MedOrbits Global\n'
  printf 'Version:       %s\n' "$PROJECT_VERSION"
  printf 'Engine:        %s\n' "$SCRIPT_VERSION"
  printf 'Mode:          %s\n' "$MODE"
  printf 'Dry run:       %s\n' "$DRY_RUN"
  printf 'Remote:        %s\n' "$GIT_REMOTE"
  printf 'Branch:        %s\n' "$DEPLOY_BRANCH"

  if [[ -n "$CURRENT_COMMIT" ]]; then
    printf 'Commit:        %s\n' "$CURRENT_COMMIT"
  fi

  printf 'Passed:        %s\n' "$PASSED"
  printf 'Warnings:      %s\n' "$WARNINGS"
  printf 'Failed:        %s\n' "$FAILURES"
}

# =============================================================================
# 19. ARGUMENT PARSING
# =============================================================================

while (($#)); do
  case "$1" in
    --check)
      MODE="check"
      ;;

    --build)
      MODE="build"
      ;;

    --deploy)
      MODE="deploy"
      ;;

    --dry-run)
      DRY_RUN=true
      ;;

    --yes)
      ASSUME_YES=true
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
# 20. MAIN
# =============================================================================

main() {
  section "MEDORBITS GLOBAL PRODUCTION DEPLOYMENT ENGINE"

  log "Project version: $PROJECT_VERSION"
  log "Deployment engine: $SCRIPT_VERSION"
  log "Policy: $POLICY"

  run_preflight || {
    show_summary
    die "Production preflight failed."
  }

  if [[ "$MODE" == "check" ]]; then
    section "DEPLOYMENT CHECK COMPLETED"
    success "Pre-deployment checks passed."
    info "No build or deployment was executed."
    show_summary
    return 0
  fi

  run_production_build

  if [[ "$MODE" != "deploy" ]]; then
    section "BUILD COMPLETED"
    success "Production build completed successfully."
    info "No deployment was initiated."
    show_summary
    return 0
  fi

  # A deployment must correspond to the commit that was validated.
  check_post_build_repository || {
    show_summary
    die "Post-build repository validation failed."
  }

  push_deployment_commit

  section "DEPLOYMENT HANDOFF"

  success "Git deployment operation completed."

  info "Remote: $GIT_REMOTE"
  info "Branch: $DEPLOY_BRANCH"
  info "Commit: $CURRENT_COMMIT"

  warn "Hosting provider deployment completion has not been verified."
  info "Check the hosting provider's deployment logs and health checks."

  show_summary
}

main "$@"

# =============================================================================
# END OF FILE
# =============================================================================
