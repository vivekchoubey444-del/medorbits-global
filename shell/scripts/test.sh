#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# CENTRALIZED TEST EXECUTION ENGINE
# File: shell/scripts/test.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-TEST-RUNNER-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   - Centralized test execution and validation.
#   - Discover available npm test scripts.
#   - Support unit, integration and E2E test suites.
#   - Support coverage, CI and watch modes.
#   - Support aggregate test execution.
#   - Support custom test-runner arguments.
#   - Provide reliable CI/CD exit codes.
#
# RUNTIME
#   Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
#   npm: >=10.9.0
#
# USAGE
#   bash shell/scripts/test.sh
#   bash shell/scripts/test.sh --unit
#   bash shell/scripts/test.sh --integration
#   bash shell/scripts/test.sh --e2e
#   bash shell/scripts/test.sh --coverage
#   bash shell/scripts/test.sh --ci
#   bash shell/scripts/test.sh --watch
#   bash shell/scripts/test.sh --all
#   bash shell/scripts/test.sh --dry-run
#
# ADDITIONAL ARGUMENTS
#   bash shell/scripts/test.sh -- --reporter=verbose
#
# SAFETY
#   - No automatic dependency installation.
#   - No source-code modifications by this runner.
#   - No eval or dynamically evaluated shell commands.
#   - No application deployment or publication.
#   - No environment secret disclosure.
#
# EXIT CODES
#   0  All requested test suites passed.
#   1  One or more test suites failed.
#   2  Invalid arguments or configuration.
#   3  Repository or runtime prerequisite failure.
#   127 Required executable unavailable.
# =============================================================================

set -uo pipefail

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] test.sh requires Bash >= 4.0.\n' >&2
  exit 3
fi

# -----------------------------------------------------------------------------
# 01. Project metadata
# -----------------------------------------------------------------------------

SCRIPT_NAME="test.sh"
SCRIPT_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"
POLICY="MO-SHELL-TEST-RUNNER-002"

# -----------------------------------------------------------------------------
# 02. Paths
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

MODE="default"
DRY_RUN=false
QUIET=false
VERBOSE=false

declare -a EXTRA_ARGS=()
declare -a AVAILABLE_SCRIPTS=()
declare -a SELECTED_SUITES=()
declare -a CHECK_NAMES=()
declare -a CHECK_RESULTS=()

TOTAL_SUITES=0
PASSED_SUITES=0
FAILED_SUITES=0
SKIPPED_SUITES=0

# -----------------------------------------------------------------------------
# 04. Logging
# -----------------------------------------------------------------------------

log() {
  if [[ "$QUIET" != true ]]; then
    printf '[TEST] %s\n' "$*"
  fi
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
MedOrbits Global - Test Runner

Usage:
  bash shell/scripts/test.sh [options] [-- test-runner-arguments]

Execution modes:
  --unit
      Run unit tests.

  --integration
      Run integration tests.

  --e2e
      Run end-to-end tests.

  --coverage
      Run tests with coverage.

  --ci
      Run CI-compatible tests with CI=true.

  --watch
      Run tests in watch mode.

  --all
      Run all available unit, integration and E2E suites.

  Default
      Run the root test script, or test:unit as fallback.

General:
  --dry-run
      Preview selected commands without executing them.

  --quiet
      Reduce informational output.

  --verbose
      Display additional diagnostic information.

  --help, -h
      Display this help.

  --version
      Display the script version.

Additional arguments:
  Pass test-runner arguments after --.

Examples:
  bash shell/scripts/test.sh
  bash shell/scripts/test.sh --unit
  bash shell/scripts/test.sh --integration
  bash shell/scripts/test.sh --e2e
  bash shell/scripts/test.sh --coverage
  bash shell/scripts/test.sh --ci
  bash shell/scripts/test.sh --watch
  bash shell/scripts/test.sh --all
  bash shell/scripts/test.sh --dry-run
  bash shell/scripts/test.sh -- --reporter=verbose
  bash shell/scripts/test.sh --unit -- --runInBand

Runtime:
  Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
  npm: >=10.9.0

Exit codes:
  0    All requested suites passed.
  1    One or more suites failed.
  2    Invalid arguments or configuration.
  3    Repository or runtime prerequisite failure.
  127  Required executable unavailable.

HELP
}

# -----------------------------------------------------------------------------
# 06. Argument parsing
# -----------------------------------------------------------------------------

MODE_SELECTED=false

while (($#)); do
  case "$1" in
    --unit)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one execution mode."

      MODE="unit"
      MODE_SELECTED=true
      shift
      ;;

    --integration)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one execution mode."

      MODE="integration"
      MODE_SELECTED=true
      shift
      ;;

    --e2e)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one execution mode."

      MODE="e2e"
      MODE_SELECTED=true
      shift
      ;;

    --coverage)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one execution mode."

      MODE="coverage"
      MODE_SELECTED=true
      shift
      ;;

    --ci)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one execution mode."

      MODE="ci"
      MODE_SELECTED=true
      shift
      ;;

    --watch)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one execution mode."

      MODE="watch"
      MODE_SELECTED=true
      shift
      ;;

    --all)
      [[ "$MODE_SELECTED" == false ]] ||
        die "Select only one execution mode."

      MODE="all"
      MODE_SELECTED=true
      shift
      ;;

    --dry-run)
      DRY_RUN=true
      shift
      ;;

    --quiet)
      QUIET=true
      shift
      ;;

    --verbose)
      VERBOSE=true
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
      EXTRA_ARGS=("$@")
      break
      ;;

    -*)
      die "Unknown option: $1"
      ;;

    *)
      die "Unexpected positional argument: $1"
      ;;
  esac
done

# -----------------------------------------------------------------------------
# 07. Repository validation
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
    error "Root package.json not found."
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

  log "Repository: $ROOT_DIR"
  log "Project: MedOrbits Global"
  log "Project version: $PROJECT_VERSION"

  return 0
}

# -----------------------------------------------------------------------------
# 08. Runtime validation
# -----------------------------------------------------------------------------

check_node_version() {
  NODE_VERSION="$(node --version 2>/dev/null)" || return 1

  node -e '
    const value = process.versions.node;
    const match = value.match(/^(\d+)\.(\d+)\.(\d+)$/);

    if (!match) process.exit(1);

    const major = Number(match[1]);
    const minor = Number(match[2]);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    if (!supported) {
      console.error("Unsupported Node.js version: " + value);
      process.exit(1);
    }
  ' || return 1

  return 0
}

check_npm_version() {
  NPM_VERSION="$(npm --version 2>/dev/null)" || return 1

  node -e '
    const value = process.argv[1];
    const match = value.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);

    if (!match) process.exit(1);

    const major = Number(match[1]);
    const minor = Number(match[2]);

    if (major < 10 || (major === 10 && minor < 9)) {
      console.error("npm >=10.9.0 required.");
      process.exit(1);
    }
  ' "$NPM_VERSION" || return 1

  return 0
}

check_runtime() {
  section "Runtime Validation"

  command -v node >/dev/null 2>&1 || {
    error "Node.js is not installed."
    return 127
  }

  command -v npm >/dev/null 2>&1 || {
    error "npm is not installed."
    return 127
  }

  check_node_version || {
    error "Supported Node.js runtime required."
    error "Required: ^22.19.0 || ^24.0.0 || >=26.0.0"
    return 3
  }

  check_npm_version || {
    error "npm >=10.9.0 required."
    return 3
  }

  log "Node.js: $NODE_VERSION"
  log "npm: $NPM_VERSION"

  return 0
}

# -----------------------------------------------------------------------------
# 09. Package manifest validation
# -----------------------------------------------------------------------------

validate_manifest() {
  section "Package Manifest Validation"

  node --input-type=module <<'NODE'
import fs from "node:fs";

try {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
    throw new Error("package.json must contain a JSON object.");
  }

  if (!pkg.name || typeof pkg.name !== "string") {
    throw new Error("Missing package name.");
  }

  if (!pkg.scripts || typeof pkg.scripts !== "object") {
    throw new Error("Missing npm scripts object.");
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version ?? "not declared"}`);
  console.log("Package manifest is valid.");
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE

  local result=$?

  if (( result != 0 )); then
    error "Package manifest validation failed."
    return 3
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 10. Test script discovery
# -----------------------------------------------------------------------------

discover_test_scripts() {
  section "Test Script Discovery"

  local output

  output="$(
    node --input-type=module <<'NODE'
import fs from "node:fs";

try {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

  for (const name of Object.keys(pkg.scripts ?? {}).sort()) {
    if (/^test(?::|$)/.test(name)) {
      console.log(name);
    }
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
  )" || {
    error "Unable to discover npm test scripts."
    return 3
  }

  AVAILABLE_SCRIPTS=()

  if [[ -n "$output" ]]; then
    mapfile -t AVAILABLE_SCRIPTS <<< "$output"
  fi

  if ((${#AVAILABLE_SCRIPTS[@]} == 0)); then
    error "No test scripts found in package.json."
    return 2
  fi

  log "Available test scripts:"

  local script

  for script in "${AVAILABLE_SCRIPTS[@]}"; do
    printf '  %s\n' "$script"
  done

  return 0
}

# -----------------------------------------------------------------------------
# 11. Script lookup
# -----------------------------------------------------------------------------

has_script() {
  local requested="$1"
  local script

  for script in "${AVAILABLE_SCRIPTS[@]}"; do
    if [[ "$script" == "$requested" ]]; then
      return 0
    fi
  done

  return 1
}

require_script() {
  local requested="$1"

  if ! has_script "$requested"; then
    error "Required npm script is not defined: $requested"
    return 2
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 12. Command preview
# -----------------------------------------------------------------------------

print_command() {
  local script="$1"
  shift

  printf '[TEST] Would execute: npm run %q --' "$script"

  local argument

  for argument in "$@"; do
    printf ' %q' "$argument"
  done

  printf '\n'
}

# -----------------------------------------------------------------------------
# 13. Suite result tracking
# -----------------------------------------------------------------------------

record_result() {
  local suite="$1"
  local result="$2"

  CHECK_NAMES+=("$suite")
  CHECK_RESULTS+=("$result")

  TOTAL_SUITES=$((TOTAL_SUITES + 1))

  case "$result" in
    PASS)
      PASSED_SUITES=$((PASSED_SUITES + 1))
      log "[PASS] $suite"
      ;;
    FAIL)
      FAILED_SUITES=$((FAILED_SUITES + 1))
      error "[FAIL] $suite"
      ;;
    SKIP)
      SKIPPED_SUITES=$((SKIPPED_SUITES + 1))
      warn "[SKIP] $suite"
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 14. npm test execution
# -----------------------------------------------------------------------------

run_script() {
  local script="$1"
  shift

  require_script "$script" || {
    record_result "$script" FAIL
    return 2
  }

  local -a arguments=("$@")

  section "Executing $script"

  if [[ "$DRY_RUN" == true ]]; then
    print_command "$script" "${arguments[@]}"
    record_result "$script" SKIP
    return 0
  fi

  log "Running npm script: $script"

  if npm run "$script" -- "${arguments[@]}"; then
    record_result "$script" PASS
    return 0
  else
    local result=$?
    warn "$script failed with exit code $result."
    record_result "$script" FAIL
    return "$result"
  fi
}

# -----------------------------------------------------------------------------
# 15. Dependency validation
# -----------------------------------------------------------------------------

check_dependencies() {
  if [[ "$DRY_RUN" == true ]]; then
    log "Dry-run mode: dependency directory check skipped."
    return 0
  fi

  if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
    error "Dependencies are missing."
    error "Run npm ci before executing tests."
    return 3
  fi

  if [[ -L "$ROOT_DIR/node_modules" ]]; then
    warn "node_modules is a symbolic link."
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 16. Default test mode
# -----------------------------------------------------------------------------

run_default() {
  if has_script "test"; then
    run_script "test" "${EXTRA_ARGS[@]}"
    return $?
  fi

  if has_script "test:unit"; then
    run_script "test:unit" "${EXTRA_ARGS[@]}"
    return $?
  fi

  error "Neither 'test' nor 'test:unit' is defined."
  return 2
}

# -----------------------------------------------------------------------------
# 17. Unit tests
# -----------------------------------------------------------------------------

run_unit() {
  if has_script "test:unit"; then
    run_script "test:unit" "${EXTRA_ARGS[@]}"
  elif has_script "test"; then
    run_script "test" "${EXTRA_ARGS[@]}"
  else
    error "No unit or default test script is defined."
    return 2
  fi
}

# -----------------------------------------------------------------------------
# 18. Integration tests
# -----------------------------------------------------------------------------

run_integration() {
  run_script "test:integration" "${EXTRA_ARGS[@]}"
}

# -----------------------------------------------------------------------------
# 19. End-to-end tests
# -----------------------------------------------------------------------------

run_e2e() {
  run_script "test:e2e" "${EXTRA_ARGS[@]}"
}

# -----------------------------------------------------------------------------
# 20. Coverage tests
# -----------------------------------------------------------------------------

run_coverage() {
  if has_script "test:coverage"; then
    run_script "test:coverage" "${EXTRA_ARGS[@]}"
    return $?
  fi

  if has_script "test"; then
    local -a arguments=(--coverage)
    arguments+=("${EXTRA_ARGS[@]}")

    run_script "test" "${arguments[@]}"
    return $?
  fi

  error "No coverage-compatible test script is defined."
  return 2
}

# -----------------------------------------------------------------------------
# 21. CI tests
# -----------------------------------------------------------------------------

run_ci() {
  export CI=true

  if has_script "test:ci"; then
    run_script "test:ci" "${EXTRA_ARGS[@]}"
    return $?
  fi

  if has_script "test"; then
    run_script "test" "${EXTRA_ARGS[@]}"
    return $?
  fi

  error "No CI-compatible test script is defined."
  return 2
}

# -----------------------------------------------------------------------------
# 22. Watch tests
# -----------------------------------------------------------------------------

run_watch() {
  if has_script "test:watch"; then
    run_script "test:watch" "${EXTRA_ARGS[@]}"
    return $?
  fi

  if has_script "test"; then
    local -a arguments=(--watch)
    arguments+=("${EXTRA_ARGS[@]}")

    run_script "test" "${arguments[@]}"
    return $?
  fi

  error "No watch-compatible test script is defined."
  return 2
}

# -----------------------------------------------------------------------------
# 23. All test suites
# -----------------------------------------------------------------------------

run_all() {
  section "All Test Suites"

  local suite
  local suite_failed=0
  local suite_found=0

  for suite in \
    test:unit \
    test:integration \
    test:e2e
  do
    if has_script "$suite"; then
      suite_found=1

      if ! run_script "$suite" "${EXTRA_ARGS[@]}"; then
        suite_failed=1
        warn "Continuing after failure in $suite."
      fi
    else
      warn "Test suite not configured: $suite"
    fi
  done

  if (( suite_found == 0 )); then
    error "No separate unit, integration or E2E scripts are configured."
    return 2
  fi

  if (( suite_failed != 0 )); then
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 24. Summary
# -----------------------------------------------------------------------------

print_summary() {
  section "MEDORBITS GLOBAL - TEST SUMMARY"

  printf 'Mode:           %s\n' "$MODE"
  printf 'Total suites:   %s\n' "$TOTAL_SUITES"
  printf 'Passed:         %s\n' "$PASSED_SUITES"
  printf 'Failed:         %s\n' "$FAILED_SUITES"
  printf 'Skipped:        %s\n' "$SKIPPED_SUITES"

  printf '\n'

  local index

  for (( index=0; index<TOTAL_SUITES; index++ )); do
    printf '  %-6s %s\n' \
      "${CHECK_RESULTS[$index]}" \
      "${CHECK_NAMES[$index]}"
  done

  printf '\n'

  if (( FAILED_SUITES > 0 )); then
    error "Test workflow completed with failures."
    return 1
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Dry-run completed. No test commands were executed."
  else
    log "Test workflow completed successfully."
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 25. Main execution
# -----------------------------------------------------------------------------

main() {
  section "MEDORBITS GLOBAL TEST EXECUTION ENGINE"

  log "Script version: $SCRIPT_VERSION"
  log "Project version: $PROJECT_VERSION"
  log "Policy: $POLICY"

  validate_repository || return $?

  check_runtime || return $?

  validate_manifest || return $?

  discover_test_scripts || return $?

  check_dependencies || return $?

  case "$MODE" in
    default)
      run_default || true
      ;;
    unit)
      run_unit || true
      ;;
    integration)
      run_integration || true
      ;;
    e2e)
      run_e2e || true
      ;;
    coverage)
      run_coverage || true
      ;;
    ci)
      run_ci || true
      ;;
    watch)
      run_watch || true
      ;;
    all)
      run_all || true
      ;;
    *)
      error "Unsupported test mode: $MODE"
      return 2
      ;;
  esac

  print_summary
}

# -----------------------------------------------------------------------------
# 26. Entry point
# -----------------------------------------------------------------------------

main
RESULT=$?

exit "$RESULT"

# =============================================================================
# END OF MEDORBITS TEST EXECUTION ENGINE
# =============================================================================
