#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# QUALITY ASSURANCE
# File: shell/scripts/lint.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-LINT-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   Run JavaScript, TypeScript, Python and formatting quality checks.
#
# SUPPORTED RUNTIMES
#   Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
#   npm:     >=10.9.0
#   Python:  >=3.12 (optional; required for Python checks)
#
# USAGE
#   bash shell/scripts/lint.sh
#   bash shell/scripts/lint.sh --all
#   bash shell/scripts/lint.sh --python
#   bash shell/scripts/lint.sh --format
#   bash shell/scripts/lint.sh --fix
#   bash shell/scripts/lint.sh --python-fix
#   bash shell/scripts/lint.sh --format-fix
#   bash shell/scripts/lint.sh --all --dry-run
#
# EXIT CODES
#   0  All requested checks passed.
#   1  One or more checks failed.
#   2  Invalid arguments or configuration.
#   3  Required runtime or repository prerequisite missing.
# =============================================================================

set -uo pipefail

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] lint.sh requires Bash >= 4.0.\n' >&2
  exit 3
fi

# -----------------------------------------------------------------------------
# 01. Script and repository paths
# -----------------------------------------------------------------------------

SCRIPT_SOURCE="${BASH_SOURCE[0]}"

SCRIPT_DIR="$(
  CDPATH= cd -- "$(dirname -- "$SCRIPT_SOURCE")" &&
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
# 02. Defaults
# -----------------------------------------------------------------------------

RUN_PYTHON=false
RUN_FORMAT=false

FIX_ESLINT=false
FIX_PYTHON=false
FIX_FORMAT=false

DRY_RUN=false
STRICT=false
QUIET=false

TOTAL_CHECKS=0
PASSED_CHECKS=0
FAILED_CHECKS=0
SKIPPED_CHECKS=0

declare -a CHECK_NAMES=()
declare -a CHECK_RESULTS=()

# -----------------------------------------------------------------------------
# 03. Logging
# -----------------------------------------------------------------------------

log() {
  printf '[LINT] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  error "$*"
  exit 2
}

debug() {
  if [[ "${VERBOSE:-0}" == "1" ]]; then
    printf '[DEBUG] %s\n' "$*" >&2
  fi
}

# -----------------------------------------------------------------------------
# 04. Usage
# -----------------------------------------------------------------------------

usage() {
  cat <<'HELP'
MedOrbits Global - Lint Utility

Usage:
  bash shell/scripts/lint.sh [options]

Options:
  --all           Run ESLint, Ruff and Prettier checks.
  --python        Run Python lint checks.
  --format        Run formatting checks.
  --fix           Apply ESLint fixes.
  --python-fix    Apply Ruff fixes and enable Python checks.
  --format-fix    Apply formatting changes and enable format checks.
  --dry-run       Display commands without executing them.
  --strict        Treat missing optional tools as failures.
  --quiet         Reduce informational output.
  --verbose       Show additional diagnostic output.
  --help, -h      Display this help.

Default:
  Run the root npm lint script.

Examples:
  bash shell/scripts/lint.sh
  bash shell/scripts/lint.sh --all
  bash shell/scripts/lint.sh --python
  bash shell/scripts/lint.sh --format
  bash shell/scripts/lint.sh --fix
  bash shell/scripts/lint.sh --python-fix
  bash shell/scripts/lint.sh --format-fix
  bash shell/scripts/lint.sh --all --dry-run

Notes:
  --all enables JavaScript/TypeScript, Python and formatting checks.
  --fix does not imply --python or --format.
  --python-fix implies --python.
  --format-fix implies --format.
  --dry-run does not execute lint or formatting commands.
HELP
}

# -----------------------------------------------------------------------------
# 05. Argument parsing
# -----------------------------------------------------------------------------

while (($#)); do
  case "$1" in
    --all)
      RUN_PYTHON=true
      RUN_FORMAT=true
      ;;
    --python)
      RUN_PYTHON=true
      ;;
    --format)
      RUN_FORMAT=true
      ;;
    --fix)
      FIX_ESLINT=true
      ;;
    --python-fix)
      FIX_PYTHON=true
      RUN_PYTHON=true
      ;;
    --format-fix)
      FIX_FORMAT=true
      RUN_FORMAT=true
      ;;
    --dry-run)
      DRY_RUN=true
      ;;
    --strict)
      STRICT=true
      ;;
    --quiet)
      QUIET=true
      ;;
    --verbose)
      VERBOSE=1
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    --)
      shift
      (($# == 0)) || die "Unexpected positional arguments."
      break
      ;;
    -*)
      die "Unknown option: $1"
      ;;
    *)
      die "Unexpected argument: $1"
      ;;
  esac
  shift
done

# -----------------------------------------------------------------------------
# 06. Output helpers
# -----------------------------------------------------------------------------

info() {
  if [[ "$QUIET" != true ]]; then
    log "$*"
  fi
}

# -----------------------------------------------------------------------------
# 07. Version comparison
# -----------------------------------------------------------------------------

version_at_least() {
  local actual="${1#v}"
  local required="${2#v}"

  node - "$actual" "$required" <<'NODE'
const actual = process.argv[2];
const required = process.argv[3];

function parse(value) {
  if (!/^\d+\.\d+\.\d+$/.test(value)) {
    return null;
  }

  return value.split(".").map(Number);
}

const a = parse(actual);
const b = parse(required);

if (!a || !b) {
  process.exit(2);
}

for (let i = 0; i < 3; i++) {
  if (a[i] > b[i]) process.exit(0);
  if (a[i] < b[i]) process.exit(1);
}

process.exit(0);
NODE
}

validate_node_version() {
  local version
  local major
  local minor

  version="$(node --version 2>/dev/null)" || return 1
  version="${version#v}"

  if [[ ! "$version" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]]; then
    error "Unable to parse Node.js version: $version"
    return 1
  fi

  major="${BASH_REMATCH[1]}"
  minor="${BASH_REMATCH[2]}"

  if (( major == 22 && minor >= 19 )); then
    return 0
  fi

  if (( major == 24 )); then
    return 0
  fi

  if (( major >= 26 )); then
    return 0
  fi

  error "Unsupported Node.js version: $version"
  error "Required: ^22.19.0 || ^24.0.0 || >=26.0.0"
  return 1
}

validate_npm_version() {
  local version

  version="$(npm --version 2>/dev/null)" || return 1

  if ! version_at_least "$version" "10.9.0"; then
    error "Unsupported npm version: $version"
    error "Required: >=10.9.0"
    return 1
  fi

  return 0
}

validate_python_version() {
  local executable="${1:-python3}"
  local version

  command -v "$executable" >/dev/null 2>&1 || return 1

  version="$(
    "$executable" -c '
import sys
print(".".join(map(str, sys.version_info[:3])))
' 2>/dev/null
  )" || return 1

  version_at_least "$version" "3.12.0"
}

# -----------------------------------------------------------------------------
# 08. Check result management
# -----------------------------------------------------------------------------

record_result() {
  local name="$1"
  local result="$2"

  CHECK_NAMES+=("$name")
  CHECK_RESULTS+=("$result")

  TOTAL_CHECKS=$((TOTAL_CHECKS + 1))

  case "$result" in
    PASS)
      PASSED_CHECKS=$((PASSED_CHECKS + 1))
      info "[PASS] $name"
      ;;
    FAIL)
      FAILED_CHECKS=$((FAILED_CHECKS + 1))
      error "[FAIL] $name"
      ;;
    SKIP)
      SKIPPED_CHECKS=$((SKIPPED_CHECKS + 1))
      info "[SKIP] $name"
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 09. Command execution
# -----------------------------------------------------------------------------

run_check() {
  local name="$1"
  shift

  if (($# == 0)); then
    record_result "$name" FAIL
    return 1
  fi

  info "Running: $*"

  if [[ "$DRY_RUN" == true ]]; then
    info "Dry run: command not executed."
    record_result "$name" SKIP
    return 0
  fi

  if "$@"; then
    record_result "$name" PASS
    return 0
  else
    local status=$?
    warn "$name exited with status $status."
    record_result "$name" FAIL
    return 1
  fi
}

# -----------------------------------------------------------------------------
# 10. npm script validation
# -----------------------------------------------------------------------------

npm_script_exists() {
  local script_name="$1"

  node --input-type=module - "$script_name" <<'NODE'
import fs from "node:fs";

const name = process.argv[2];

try {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

  if (typeof pkg.scripts?.[name] !== "string" ||
      !pkg.scripts[name].trim()) {
    console.error(`[ERROR] Missing npm script: ${name}`);
    process.exit(1);
  }
} catch (error) {
  console.error(`[ERROR] Unable to read package.json: ${error.message}`);
  process.exit(1);
}
NODE
}

run_npm_script() {
  local script_name="$1"

  if ! npm_script_exists "$script_name"; then
    error "Required npm script is unavailable: $script_name"
    record_result "npm run $script_name" FAIL
    return 1
  fi

  run_check "npm run $script_name" npm run "$script_name"
}

# -----------------------------------------------------------------------------
# 11. Repository preflight
# -----------------------------------------------------------------------------

preflight() {
  [[ -f "$ROOT_DIR/package.json" ]] || {
    error "Root package.json not found."
    return 1
  }

  command -v node >/dev/null 2>&1 || {
    error "Node.js is not installed."
    return 1
  }

  command -v npm >/dev/null 2>&1 || {
    error "npm is not installed."
    return 1
  }

  validate_node_version || return 1
  validate_npm_version || return 1

  if [[ "$DRY_RUN" != true && ! -d "$ROOT_DIR/node_modules" ]]; then
    error "Dependencies are missing. Run npm ci first."
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 12. JavaScript and TypeScript linting
# -----------------------------------------------------------------------------

run_javascript_lint() {
  local script_name="lint"

  if [[ "$FIX_ESLINT" == true ]]; then
    script_name="lint:fix"
  fi

  info "Starting JavaScript and TypeScript linting."

  run_npm_script "$script_name"
}

# -----------------------------------------------------------------------------
# 13. Python linting
# -----------------------------------------------------------------------------

run_python_lint() {
  local ruff_command="ruff"

  info "Starting Python linting."

  if ! command -v "$ruff_command" >/dev/null 2>&1; then
    if [[ "$DRY_RUN" == true ]]; then
      info "Ruff availability will be checked during execution."
      record_result "Ruff availability" SKIP
      return 0
    fi

    error "Ruff is required. Install it before running Python checks."
    record_result "Ruff availability" FAIL
    return 1
  fi

  if ! command -v python3 >/dev/null 2>&1; then
    error "Python 3 is required for Python linting."
    record_result "Python runtime" FAIL
    return 1
  fi

  if ! validate_python_version python3; then
    error "Python >=3.12 is required for Python linting."
    record_result "Python runtime" FAIL
    return 1
  fi

  if [[ "$FIX_PYTHON" == true ]]; then
    run_check "Ruff automatic fixes" \
      ruff check . --fix
  else
    run_check "Ruff lint checks" \
      ruff check .
  fi
}

# -----------------------------------------------------------------------------
# 14. Formatting checks
# -----------------------------------------------------------------------------

run_formatting() {
  local script_name="format:check"

  info "Starting formatting checks."

  if [[ "$FIX_FORMAT" == true ]]; then
    script_name="format:write"
  fi

  run_npm_script "$script_name"
}

# -----------------------------------------------------------------------------
# 15. Configuration inspection
# -----------------------------------------------------------------------------

inspect_package_metadata() {
  node --input-type=module <<'NODE'
import fs from "node:fs";

let pkg;

try {
  pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
} catch (error) {
  console.error(`[ERROR] Invalid package.json: ${error.message}`);
  process.exit(1);
}

if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
  console.error("[ERROR] package.json must contain a JSON object.");
  process.exit(1);
}

if (!pkg.scripts || typeof pkg.scripts !== "object") {
  console.error("[ERROR] package.json has no scripts object.");
  process.exit(1);
}

if (!pkg.scripts.lint || typeof pkg.scripts.lint !== "string") {
  console.error("[ERROR] Missing required npm script: lint");
  process.exit(1);
}

console.log("[LINT] Root package metadata verified.");
NODE
}

# -----------------------------------------------------------------------------
# 16. Summary
# -----------------------------------------------------------------------------

print_summary() {
  printf '\n'
  printf '%s\n' '================================================'
  printf '%s\n' 'MEDORBITS GLOBAL - LINT SUMMARY'
  printf '%s\n' '================================================'

  printf 'Total checks:   %s\n' "$TOTAL_CHECKS"
  printf 'Passed:         %s\n' "$PASSED_CHECKS"
  printf 'Failed:         %s\n' "$FAILED_CHECKS"
  printf 'Skipped:        %s\n' "$SKIPPED_CHECKS"

  printf '\n'

  local index

  for (( index=0; index<TOTAL_CHECKS; index++ )); do
    printf '  %-6s %s\n' \
      "${CHECK_RESULTS[$index]}" \
      "${CHECK_NAMES[$index]}"
  done

  printf '%s\n' '================================================'

  if (( FAILED_CHECKS > 0 )); then
    error "Lint workflow completed with failures."
    return 1
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Dry-run workflow completed. No lint commands were executed."
  else
    log "Lint workflow completed successfully."
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 17. Main
# -----------------------------------------------------------------------------

main() {
  cd "$ROOT_DIR" || {
    error "Unable to enter repository root."
    return 3
  }

  info "Repository: $ROOT_DIR"
  info "Project: MedOrbits Global"
  info "Project version: 4.1.0"

  if ! preflight; then
    error "Repository preflight failed."
    return 3
  fi

  info "Node.js: $(node --version)"
  info "npm: $(npm --version)"

  if [[ "$DRY_RUN" == true ]]; then
    warn "Dry-run mode enabled. Commands will not be executed."
  fi

  if ! inspect_package_metadata; then
    error "Package metadata validation failed."
    return 3
  fi

  # JavaScript/TypeScript is always the default check.
  run_javascript_lint || true

  # Python checks are optional unless requested.
  if [[ "$RUN_PYTHON" == true ]]; then
    run_python_lint || true
  fi

  # Formatting checks are optional unless requested.
  if [[ "$RUN_FORMAT" == true ]]; then
    run_formatting || true
  fi

  print_summary
}

main
exit $?
