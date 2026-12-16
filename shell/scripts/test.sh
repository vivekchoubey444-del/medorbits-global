#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/test.sh
# Version: 1.0.0
#
# Purpose:
#   Centralized test execution and validation.
#
# Usage:
#   bash shell/scripts/test.sh
#   bash shell/scripts/test.sh --unit
#   bash shell/scripts/test.sh --integration
#   bash shell/scripts/test.sh --coverage
#   bash shell/scripts/test.sh --ci
#   bash shell/scripts/test.sh --watch
#   bash shell/scripts/test.sh --dry-run
#
# Additional arguments:
#   bash shell/scripts/test.sh -- --reporter=verbose
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

MODE="default"
DRY_RUN=false
EXTRA_ARGS=()

log()  { printf '[TEST] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
die()  { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
MedOrbits Test Runner

Options:
  --unit          Run unit tests.
  --integration   Run integration tests.
  --e2e           Run end-to-end tests.
  --coverage      Run tests with coverage.
  --ci            Run tests in CI mode.
  --watch         Run tests in watch mode.
  --all           Run available test suites.
  --dry-run       Preview the selected test command.
  --help          Display help.

Additional arguments:
  Use -- followed by arguments to pass them to the npm test script.

Examples:
  bash shell/scripts/test.sh
  bash shell/scripts/test.sh --unit
  bash shell/scripts/test.sh --coverage
  bash shell/scripts/test.sh --ci
  bash shell/scripts/test.sh -- --reporter=verbose
EOF
}

while (($#)); do
  case "$1" in
    --unit) MODE="unit" ;;
    --integration) MODE="integration" ;;
    --e2e) MODE="e2e" ;;
    --coverage) MODE="coverage" ;;
    --ci) MODE="ci" ;;
    --watch) MODE="watch" ;;
    --all) MODE="all" ;;
    --dry-run) DRY_RUN=true ;;
    --help|-h) usage; exit 0 ;;
    --)
      shift
      EXTRA_ARGS=("$@")
      break
      ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

cd "$ROOT_DIR"

[[ -f package.json ]] || die "Root package.json not found."
[[ -d node_modules ]] || die "Dependencies missing. Run npm ci first."

command -v node >/dev/null 2>&1 || die "Node.js is not installed."
command -v npm >/dev/null 2>&1 || die "npm is not installed."

log "Repository: $ROOT_DIR"
log "Node.js: $(node --version)"
log "npm: $(npm --version)"

# Read available test scripts from package.json.
mapfile -t AVAILABLE_SCRIPTS < <(
  node --input-type=module <<'NODE'
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

for (const name of Object.keys(pkg.scripts ?? {})) {
  if (/^test(?::|$)/.test(name)) {
    console.log(name);
  }
}
NODE
)

has_script() {
  local requested="$1"
  local script

  for script in "${AVAILABLE_SCRIPTS[@]}"; do
    [[ "$script" == "$requested" ]] && return 0
  done

  return 1
}

require_script() {
  local requested="$1"

  has_script "$requested" ||
    die "Required npm script '$requested' is not defined in package.json."
}

run_script() {
  local script="$1"
  local -a args=("$@")

  unset 'args[0]'

  require_script "$script"

  log "Running npm script: $script"

  if [[ "$DRY_RUN" == true ]]; then
    printf '[TEST] Would execute: npm run %q' "$script"
    printf ' %q' "${args[@]}"
    printf '\n'
    return 0
  fi

  npm run "$script" -- "${args[@]}"
}

if ((${#AVAILABLE_SCRIPTS[@]} == 0)); then
  die "No test scripts found in package.json."
fi

log "Available test scripts:"
printf '  %s\n' "${AVAILABLE_SCRIPTS[@]}"

case "$MODE" in
  default)
    if has_script "test"; then
      run_script "test" "${EXTRA_ARGS[@]}"
    elif has_script "test:unit"; then
      run_script "test:unit" "${EXTRA_ARGS[@]}"
    else
      die "Neither 'test' nor 'test:unit' is defined."
    fi
    ;;

  unit)
    if has_script "test:unit"; then
      run_script "test:unit" "${EXTRA_ARGS[@]}"
    else
      run_script "test" "${EXTRA_ARGS[@]}"
    fi
    ;;

  integration)
    run_script "test:integration" "${EXTRA_ARGS[@]}"
    ;;

  e2e)
    run_script "test:e2e" "${EXTRA_ARGS[@]}"
    ;;

  coverage)
    if has_script "test:coverage"; then
      run_script "test:coverage" "${EXTRA_ARGS[@]}"
    else
      require_script "test"
      run_script "test" --coverage "${EXTRA_ARGS[@]}"
    fi
    ;;

  ci)
    export CI=true

    if has_script "test:ci"; then
      run_script "test:ci" "${EXTRA_ARGS[@]}"
    elif has_script "test"; then
      run_script "test" "${EXTRA_ARGS[@]}"
    else
      die "No CI-compatible test script found."
    fi
    ;;

  watch)
    if has_script "test:watch"; then
      run_script "test:watch" "${EXTRA_ARGS[@]}"
    else
      run_script "test" --watch "${EXTRA_ARGS[@]}"
    fi
    ;;

  all)
    SUITES=()

    for suite in test:unit test:integration test:e2e; do
      if has_script "$suite"; then
        SUITES+=("$suite")
      fi
    done

    if ((${#SUITES[@]} == 0)); then
      die "No separate unit, integration or E2E test scripts found."
    fi

    for suite in "${SUITES[@]}"; do
      run_script "$suite" "${EXTRA_ARGS[@]}"
    done
    ;;

  *)
    die "Unsupported test mode: $MODE"
    ;;
esac

log "Test workflow completed successfully."
