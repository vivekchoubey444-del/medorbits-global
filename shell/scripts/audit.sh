#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# REPOSITORY INTEGRITY AND SECURITY AUDIT ENGINE
# File: shell/scripts/audit.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-AUDIT-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   - Repository structure and integrity auditing.
#   - Package manifest and lockfile validation.
#   - Dependency installation inspection.
#   - Dependency vulnerability auditing.
#   - Security validator integration.
#   - Repository validator integration.
#   - Git working-tree inspection.
#   - CI/CD audit reporting.
#
# RUNTIME
#   Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
#   npm: >=10.9.0
#
# USAGE
#   bash shell/scripts/audit.sh
#   bash shell/scripts/audit.sh --repository
#   bash shell/scripts/audit.sh --dependencies
#   bash shell/scripts/audit.sh --security
#   bash shell/scripts/audit.sh --all
#   bash shell/scripts/audit.sh --dry-run
#
# SAFETY
#   - No dependency installation.
#   - No automatic dependency updates.
#   - No automatic vulnerability remediation.
#   - No source-code modifications.
#   - No deployment or publication.
#   - No environment secret disclosure.
#
# EXIT CODES
#   0   Audit completed without failures.
#   1   One or more audit checks failed.
#   2   Invalid arguments or configuration.
#   3   Repository or runtime prerequisite failure.
#   127 Required executable unavailable.
# =============================================================================

set -uo pipefail

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] audit.sh requires Bash >= 4.0.\n' >&2
  exit 3
fi

# -----------------------------------------------------------------------------
# 01. Metadata
# -----------------------------------------------------------------------------

SCRIPT_NAME="audit.sh"
SCRIPT_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"
POLICY="MO-AUDIT-002"

# -----------------------------------------------------------------------------
# 02. Path resolution
# -----------------------------------------------------------------------------

SCRIPT_DIR="$(
  CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve script directory.\n' >&2
  exit 3
}

ROOT_DIR="$(
  CDPATH= cd -- "$SCRIPT_DIR/../.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve repository root.\n' >&2
  exit 3
}

# -----------------------------------------------------------------------------
# 03. Defaults
# -----------------------------------------------------------------------------

MODE="all"
MODE_SELECTED=false
DRY_RUN=false
QUIET=false
VERBOSE=false

FAILURES=0
WARNINGS=0
PASSED=0
SKIPPED=0
TOTAL=0

declare -a CHECK_NAMES=()
declare -a CHECK_RESULTS=()
declare -a AVAILABLE_SCRIPTS=()

# -----------------------------------------------------------------------------
# 04. Logging
# -----------------------------------------------------------------------------

log() {
  if [[ "$QUIET" != true ]]; then
    printf '[AUDIT] %s\n' "$*"
  fi
}

info() {
  if [[ "$QUIET" != true ]]; then
    printf '[INFO] %s\n' "$*"
  fi
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
  WARNINGS=$((WARNINGS + 1))
}

fail() {
  printf '[FAIL] %s\n' "$*" >&2
  FAILURES=$((FAILURES + 1))
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  error "$*"
  exit 2
}

debug() {
  if [[ "$VERBOSE" == true ]]; then
    printf '[DEBUG] %s\n' "$*" >&2
  fi
}

section() {
  if [[ "$QUIET" != true ]]; then
    printf '\n============================================================\n'
    printf ' %s\n' "$*"
    printf '============================================================\n'
  fi
}

# -----------------------------------------------------------------------------
# 05. Help
# -----------------------------------------------------------------------------

usage() {
  cat <<'HELP'
MedOrbits Global - Repository Audit Engine

Usage:
  bash shell/scripts/audit.sh [options]

Audit categories:
  --repository
      Audit repository structure, required files and Git status.

  --dependencies
      Audit package manifests, lockfiles and installed dependencies.

  --security
      Run repository security checks and npm vulnerability auditing.

  --all
      Run all audit categories (default).

General:
  --dry-run
      Preview checks without executing audit commands.

  --quiet
      Reduce informational output.

  --verbose
      Display additional diagnostics.

  --help, -h
      Display this help.

  --version
      Display the audit script version.

Examples:
  bash shell/scripts/audit.sh
  bash shell/scripts/audit.sh --repository
  bash shell/scripts/audit.sh --dependencies
  bash shell/scripts/audit.sh --security
  bash shell/scripts/audit.sh --all
  bash shell/scripts/audit.sh --all --dry-run

Runtime:
  Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
  npm: >=10.9.0

Exit codes:
  0    Audit completed without failures.
  1    One or more audit checks failed.
  2    Invalid arguments or configuration.
  3    Repository or runtime prerequisite failure.
  127  Required executable unavailable.

Notes:
  Security auditing may require network access.
  This utility does not automatically fix vulnerabilities.
  Missing optional npm validators are reported as warnings.
HELP
}

# -----------------------------------------------------------------------------
# 06. Argument parsing
# -----------------------------------------------------------------------------

while (($#)); do
  case "$1" in
    --repository)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one audit category."

      MODE="repository"
      MODE_SELECTED=true
      ;;
    --dependencies)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one audit category."

      MODE="dependencies"
      MODE_SELECTED=true
      ;;
    --security)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one audit category."

      MODE="security"
      MODE_SELECTED=true
      ;;
    --all)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one audit category."

      MODE="all"
      MODE_SELECTED=true
      ;;
    --dry-run)
      DRY_RUN=true
      ;;
    --quiet)
      QUIET=true
      ;;
    --verbose)
      VERBOSE=true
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
      die "Unknown option: $1"
      ;;
  esac

  shift
done

# -----------------------------------------------------------------------------
# 07. Check result management
# -----------------------------------------------------------------------------

record_result() {
  local name="$1"
  local result="$2"

  CHECK_NAMES+=("$name")
  CHECK_RESULTS+=("$result")

  TOTAL=$((TOTAL + 1))

  case "$result" in
    PASS)
      PASSED=$((PASSED + 1))
      log "[PASS] $name"
      ;;
    FAIL)
      FAILURES=$((FAILURES + 1))
      error "[FAIL] $name"
      ;;
    WARN)
      WARNINGS=$((WARNINGS + 1))
      warn "$name"
      ;;
    SKIP)
      SKIPPED=$((SKIPPED + 1))
      info "[SKIP] $name"
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 08. Runtime validation
# -----------------------------------------------------------------------------

check_node_version() {
  NODE_VERSION="$(node --version 2>/dev/null)" || return 1

  node -e '
    const match = process.versions.node.match(/^(\d+)\.(\d+)\.(\d+)$/);

    if (!match) process.exit(1);

    const major = Number(match[1]);
    const minor = Number(match[2]);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    if (!supported) {
      console.error("Unsupported Node.js: " + process.versions.node);
      process.exit(1);
    }
  '
}

check_npm_version() {
  NPM_VERSION="$(npm --version 2>/dev/null)" || return 1

  node -e '
    const match = process.argv[1].match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);

    if (!match) process.exit(1);

    const major = Number(match[1]);
    const minor = Number(match[2]);

    if (major < 10 || (major === 10 && minor < 9)) {
      console.error("npm >=10.9.0 required.");
      process.exit(1);
    }
  ' "$NPM_VERSION"
}

check_runtime() {
  section "Runtime Validation"

  if ! command -v node >/dev/null 2>&1; then
    error "Node.js is not installed."
    return 127
  fi

  if ! command -v npm >/dev/null 2>&1; then
    error "npm is not installed."
    return 127
  fi

  if ! check_node_version; then
    error "Supported Node.js runtime required."
    error "Required: ^22.19.0 || ^24.0.0 || >=26.0.0"
    return 3
  fi

  if ! check_npm_version; then
    error "npm >=10.9.0 required."
    return 3
  fi

  log "Node.js: $NODE_VERSION"
  log "npm: $NPM_VERSION"

  return 0
}

# -----------------------------------------------------------------------------
# 09. Repository validation
# -----------------------------------------------------------------------------

validate_repository() {
  section "Repository Validation"

  if [[ ! -d "$ROOT_DIR" ]]; then
    error "Repository root does not exist."
    return 3
  fi

  if [[ -L "$ROOT_DIR/package.json" ]]; then
    error "Root package.json must not be a symbolic link."
    return 3
  fi

  if [[ ! -f "$ROOT_DIR/package.json" ]]; then
    error "Root package.json is missing."
    return 3
  fi

  if [[ ! -r "$ROOT_DIR/package.json" ]]; then
    error "Root package.json is not readable."
    return 3
  fi

  cd "$ROOT_DIR" || {
    error "Unable to enter repository root."
    return 3
  }

  log "Project: MedOrbits Global"
  log "Version: $PROJECT_VERSION"
  log "Root: $ROOT_DIR"

  return 0
}

# -----------------------------------------------------------------------------
# 10. Package and lockfile validation
# -----------------------------------------------------------------------------

check_package() {
  section "Package Manifest and Lockfile Audit"

  local package_file="$ROOT_DIR/package.json"
  local lock_file="$ROOT_DIR/package-lock.json"

  if [[ ! -f "$package_file" ]]; then
    record_result "Root package.json" FAIL
    return
  fi

  if [[ ! -f "$lock_file" ]]; then
    record_result "Root package-lock.json" FAIL
    return
  fi

  if [[ -L "$lock_file" ]]; then
    record_result "Package lockfile symlink validation" FAIL
    return
  fi

  if [[ "$DRY_RUN" == true ]]; then
    record_result "Package and lockfile JSON validation" SKIP
    return
  fi

  if node --input-type=module <<'NODE'
import fs from "node:fs";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));

if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
  throw new Error("package.json must contain an object.");
}

if (!lock || typeof lock !== "object" || Array.isArray(lock)) {
  throw new Error("package-lock.json must contain an object.");
}

if (typeof pkg.name !== "string" || !pkg.name.trim()) {
  throw new Error("Package name is missing.");
}

if (typeof pkg.version !== "string" || !pkg.version.trim()) {
  throw new Error("Package version is missing.");
}

if (!pkg.scripts || typeof pkg.scripts !== "object") {
  throw new Error("Package scripts are missing.");
}

if (!Number.isInteger(lock.lockfileVersion) || lock.lockfileVersion < 1) {
  throw new Error("Invalid lockfileVersion.");
}

if (lock.name && lock.name !== pkg.name) {
  throw new Error("Package and lockfile names do not match.");
}

if (lock.version && lock.version !== pkg.version) {
  throw new Error("Package and lockfile versions do not match.");
}

if (lock.packages?.[""]?.name &&
    lock.packages[""].name !== pkg.name) {
  throw new Error("Root lockfile package name does not match.");
}

if (lock.packages?.[""]?.version &&
    lock.packages[""].version !== pkg.version) {
  throw new Error("Root lockfile package version does not match.");
}

console.log(`[AUDIT] Validated ${pkg.name}@${pkg.version}`);
console.log(`[AUDIT] Lockfile version: ${lock.lockfileVersion}`);
NODE
  then
    record_result "Package and lockfile consistency" PASS
  else
    record_result "Package and lockfile consistency" FAIL
  fi
}

# -----------------------------------------------------------------------------
# 11. Required repository files
# -----------------------------------------------------------------------------

check_repository_structure() {
  section "Repository Structure Audit"

  local -a required_files=(
    "package.json"
    "package-lock.json"
    "server.js"
  )

  local -a recommended_files=(
    "README.md"
    ".gitignore"
    "tsconfig.json"
  )

  local file

  for file in "${required_files[@]}"; do
    if [[ -f "$ROOT_DIR/$file" && ! -L "$ROOT_DIR/$file" ]]; then
      record_result "Required file: $file" PASS
    else
      record_result "Required file: $file" FAIL
    fi
  done

  for file in "${recommended_files[@]}"; do
    if [[ -f "$ROOT_DIR/$file" ]]; then
      record_result "Recommended file: $file" PASS
    else
      record_result "Recommended file: $file" WARN
    fi
  done

  # The project uses Next.js. Do not require a Vite configuration.
  if [[ -f "$ROOT_DIR/next.config.js" ||
        -f "$ROOT_DIR/next.config.mjs" ||
        -f "$ROOT_DIR/next.config.ts" ]]; then
    record_result "Next.js configuration" PASS
  else
    record_result "Next.js configuration" WARN
  fi

  if [[ -d "$ROOT_DIR/src" ]]; then
    record_result "Source directory" PASS
  else
    record_result "Source directory" WARN
  fi

  if [[ -d "$ROOT_DIR/shell" ]]; then
    record_result "Shell tooling directory" PASS
  else
    record_result "Shell tooling directory" WARN
  fi
}

# -----------------------------------------------------------------------------
# 12. Git repository audit
# -----------------------------------------------------------------------------

check_git() {
  section "Git Repository Audit"

  if ! command -v git >/dev/null 2>&1; then
    record_result "Git executable availability" WARN
    return
  fi

  if ! git -C "$ROOT_DIR" rev-parse --is-inside-work-tree \
    >/dev/null 2>&1; then
    record_result "Git repository detection" WARN
    return
  fi

  record_result "Git repository detection" PASS

  if [[ "$DRY_RUN" == true ]]; then
    record_result "Git working-tree inspection" SKIP
    return
  fi

  local status

  status="$(git -C "$ROOT_DIR" status --porcelain 2>/dev/null)" || {
    record_result "Git working-tree inspection" FAIL
    return
  }

  if [[ -n "$status" ]]; then
    record_result "Git working-tree cleanliness" WARN
    debug "Git reports modified or untracked files."
  else
    record_result "Git working-tree cleanliness" PASS
  fi

  local branch

  branch="$(
    git -C "$ROOT_DIR" branch --show-current 2>/dev/null
  )" || branch=""

  if [[ -n "$branch" ]]; then
    info "Current branch: $branch"
  else
    info "Current branch: detached HEAD or unavailable"
  fi
}

# -----------------------------------------------------------------------------
# 13. npm script discovery
# -----------------------------------------------------------------------------

discover_npm_scripts() {
  local output

  output="$(
    node --input-type=module <<'NODE'
import fs from "node:fs";

try {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

  for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
    if (typeof command === "string" && command.trim()) {
      console.log(name);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
  )" || return 1

  AVAILABLE_SCRIPTS=()

  if [[ -n "$output" ]]; then
    mapfile -t AVAILABLE_SCRIPTS <<< "$output"
  fi

  return 0
}

has_npm_script() {
  local requested="$1"
  local script

  for script in "${AVAILABLE_SCRIPTS[@]}"; do
    if [[ "$script" == "$requested" ]]; then
      return 0
    fi
  done

  return 1
}

# -----------------------------------------------------------------------------
# 14. npm validator execution
# -----------------------------------------------------------------------------

run_npm_validator() {
  local script="$1"

  if ! has_npm_script "$script"; then
    record_result "Optional npm validator: $script" WARN
    return
  fi

  if [[ "$DRY_RUN" == true ]]; then
    info "Would execute: npm run $script"
    record_result "npm run $script" SKIP
    return
  fi

  log "Running npm run $script"

  if npm run "$script"; then
    record_result "npm run $script" PASS
  else
    local result=$?
    warn "npm run $script returned exit code $result."
    record_result "npm run $script" FAIL
  fi
}

# -----------------------------------------------------------------------------
# 15. Dependency installation audit
# -----------------------------------------------------------------------------

check_dependencies() {
  section "Dependency and Lockfile Audit"

  if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
    record_result "Installed dependencies directory" WARN
  else
    record_result "Installed dependencies directory" PASS
  fi

  if [[ "$DRY_RUN" == true ]]; then
    record_result "Dependency consistency inspection" SKIP
    return
  fi

  run_npm_validator "check:lockfiles:strict"

  if [[ -d "$ROOT_DIR/node_modules" ]]; then
    log "Checking installed top-level dependencies."

    if npm ls --depth=0; then
      record_result "npm dependency tree" PASS
    else
      record_result "npm dependency tree" WARN
    fi
  fi

  # npm ci is intentionally not executed by this audit tool.
  info "Dependency installation and modification are not performed."
}

# -----------------------------------------------------------------------------
# 16. Security audit
# -----------------------------------------------------------------------------

check_security() {
  section "Security Audit"

  run_npm_validator "check:security"

  if [[ "$DRY_RUN" == true ]]; then
    info "Would execute: npm audit --audit-level=high"
    record_result "npm dependency vulnerability audit" SKIP
    return
  fi

  log "Running npm dependency vulnerability audit."

  if npm audit --audit-level=high; then
    record_result "npm audit high-severity threshold" PASS
  else
    local result=$?
    error "npm audit returned exit code $result."
    record_result "npm audit high-severity threshold" FAIL
  fi
}

# -----------------------------------------------------------------------------
# 17. Strict repository validator
# -----------------------------------------------------------------------------

check_repository_validator() {
  section "Strict Repository Validation"

  run_npm_validator "validate:repository:strict"
}

# -----------------------------------------------------------------------------
# 18. Audit category selection
# -----------------------------------------------------------------------------

run_repository_audit() {
  check_package
  check_repository_structure
  check_git
  check_repository_validator
}

run_dependency_audit() {
  check_package
  check_dependencies
}

run_security_audit() {
  check_package
  check_security
}

run_all_audits() {
  check_package
  check_repository_structure
  check_git
  check_dependencies
  check_security
  check_repository_validator
}

# -----------------------------------------------------------------------------
# 19. Final report
# -----------------------------------------------------------------------------

print_summary() {
  section "MEDORBITS GLOBAL AUDIT SUMMARY"

  printf 'Mode:       %s\n' "$MODE"
  printf 'Total:      %s\n' "$TOTAL"
  printf 'Passed:     %s\n' "$PASSED"
  printf 'Failed:     %s\n' "$FAILURES"
  printf 'Warnings:   %s\n' "$WARNINGS"
  printf 'Skipped:    %s\n' "$SKIPPED"

  printf '\n'

  local index

  for (( index=0; index<TOTAL; index++ )); do
    printf '  %-6s %s\n' \
      "${CHECK_RESULTS[$index]}" \
      "${CHECK_NAMES[$index]}"
  done

  printf '\n'

  if (( FAILURES > 0 )); then
    error "RESULT: FAILED"
    return 1
  fi

  if (( WARNINGS > 0 )); then
    log "RESULT: PASSED WITH WARNINGS"
  else
    log "RESULT: PASSED"
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 20. Main
# -----------------------------------------------------------------------------

main() {
  section "MEDORBITS GLOBAL AUDIT ENGINE"

  log "Script version: $SCRIPT_VERSION"
  log "Project version: $PROJECT_VERSION"
  log "Policy: $POLICY"

  validate_repository || return $?

  check_runtime || return $?

  if ! discover_npm_scripts; then
    error "Unable to inspect package scripts."
    return 3
  fi

  if [[ "$DRY_RUN" == true ]]; then
    warn "Dry-run mode enabled. Audit commands will not execute."
  fi

  case "$MODE" in
    repository)
      run_repository_audit
      ;;
    dependencies)
      run_dependency_audit
      ;;
    security)
      run_security_audit
      ;;
    all)
      run_all_audits
      ;;
    *)
      error "Invalid audit mode: $MODE"
      return 2
      ;;
  esac

  print_summary
}

# -----------------------------------------------------------------------------
# 21. Entry point
# -----------------------------------------------------------------------------

main
RESULT=$?

exit "$RESULT"

# =============================================================================
# END OF MEDORBITS AUDIT ENGINE
# =============================================================================
