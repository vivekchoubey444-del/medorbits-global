
#!/usr/bin/env bash
# ============================================================
# MEDORBITS SAFE APPLICATION RUNNER
# File: /RUN.sh
# Version: 3.0.4
#
# Purpose:
#   Safely inspect, test, and run MedOrbits from its root.
#
# Usage:
#   bash RUN.sh
#   bash RUN.sh start
#   bash RUN.sh dev
#   bash RUN.sh test
#   bash RUN.sh test-quick
#   bash RUN.sh test-python
#   bash RUN.sh test-node
#   bash RUN.sh check
#   bash RUN.sh help
#
# Safety:
#   - No automatic package installation.
#   - No destructive Git operations.
#   - No automatic deployment or publishing.
#   - No intentional deletion or overwriting of files.
#   - Never deliberately displays environment variable values.
#
# Important:
#   npm scripts execute project-defined commands. Review
#   package.json before running start, dev, or test commands.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="MedOrbits Safe Runner"
readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"
readonly ROOT_DIR="$SCRIPT_DIR"
readonly PACKAGE_FILE="$ROOT_DIR/package.json"
readonly TEST_FILE="$ROOT_DIR/tools/TEST.sh"

COMMAND="${1:-start}"

log() {
  printf '[INFO] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  error "$*"
  exit 1
}

section() {
  printf '\n%s\n' '============================================================'
  printf '%s\n' "$*"
  printf '%s\n\n' '============================================================'
}

has_command() {
  command -v "$1" >/dev/null 2>&1
}

require_command() {
  has_command "$1" ||
    die "Required command not found: $1"
}

require_file() {
  local file="$1"
  local purpose="$2"

  [[ -f "$file" ]] ||
    die "$purpose file not found: $file"

  [[ -r "$file" ]] ||
    die "$purpose file is not readable: $file"
}

show_help() {
  cat <<'HELP'
MedOrbits Safe Runner

Usage:
  bash RUN.sh [command]

Commands:
  start        Run npm start.
  dev          Run npm run dev.
  test         Run tools/TEST.sh.
  test-quick   Run essential tests.
  test-python  Run Python checks.
  test-node    Run Node.js checks.
  check        Inspect basic project configuration.
  help         Display this help.

Safety:
  - No automatic dependency installation.
  - No destructive Git operations.
  - No automatic deployment or publishing.
  - No intentional file deletion or overwriting.
  - No intentional display of environment secret values.

Requirements:
  - Node.js and npm for application commands.
  - Python 3 for Python test commands.
  - Existing dependencies for npm commands.
  - tools/TEST.sh for test commands.

Examples:
  bash RUN.sh check
  bash RUN.sh test-quick
  bash RUN.sh test-python
  bash RUN.sh start

Review package.json scripts before executing them.
HELP
}

validate_package_json() {
  require_file "$PACKAGE_FILE" "Node.js package configuration"
  require_command node

  node - "$PACKAGE_FILE" <<'NODE'
'use strict';

const fs = require('node:fs');

const file = process.argv[2];

try {
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));

  if (
    !pkg ||
    typeof pkg !== 'object' ||
    Array.isArray(pkg)
  ) {
    throw new Error('package.json must contain a JSON object');
  }

  if (
    pkg.scripts !== undefined &&
    (
      !pkg.scripts ||
      typeof pkg.scripts !== 'object' ||
      Array.isArray(pkg.scripts)
    )
  ) {
    throw new Error('package.json scripts must be an object');
  }

  console.log('package.json syntax: valid');
} catch (error) {
  console.error(`Invalid package.json: ${error.message}`);
  process.exitCode = 1;
}
NODE
}

get_npm_script() {
  local script_name="$1"

  node - "$PACKAGE_FILE" "$script_name" <<'NODE'
'use strict';

const fs = require('node:fs');

const packageFile = process.argv[2];
const scriptName = process.argv[3];

try {
  const pkg = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
  const script = pkg.scripts?.[scriptName];

  if (
    typeof script !== 'string' ||
    script.trim() === ''
  ) {
    console.error(`Missing or empty npm script: ${scriptName}`);
    process.exit(1);
  }

  // Do not print the script definition.
  process.stdout.write('available');
} catch (error) {
  console.error(`Cannot validate package.json: ${error.message}`);
  process.exit(1);
}
NODE
}

check_project() {
  section "Project configuration"

  require_file "$PACKAGE_FILE" "Node.js package configuration"
  require_command node
  require_command npm

  validate_package_json ||
    die "package.json validation failed."

  log "Node.js: $(node --version)"
  log "npm: $(npm --version)"

  node - "$PACKAGE_FILE" <<'NODE'
'use strict';

const fs = require('node:fs');
const file = process.argv[2];

const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
const scripts = pkg.scripts || {};

console.log(`Package: ${pkg.name || '(unnamed)'}`);
console.log(`Version: ${pkg.version || '(not specified)'}`);
console.log(`Node engine: ${pkg.engines?.node || '(not specified)'}`);
console.log(`Start script: ${scripts.start ? 'available' : 'not defined'}`);
console.log(`Dev script: ${scripts.dev ? 'available' : 'not defined'}`);
console.log(`Test script: ${scripts.test ? 'available' : 'not defined'}`);
NODE

  if [[ -d "$ROOT_DIR/node_modules" ]]; then
    log "node_modules directory exists."
  else
    warn "node_modules is missing. No dependencies were installed."
  fi

  if [[ -f "$ROOT_DIR/.env" ]]; then
    warn ".env exists locally. Verify that it is excluded from Git."
  else
    log "No root .env file found."
  fi

  if [[ -f "$ROOT_DIR/.env.example" ]]; then
    log ".env.example found."
  else
    warn ".env.example not found."
  fi

  if [[ -f "$ROOT_DIR/server.js" ]]; then
    log "server.js found."
  else
    warn "server.js not found. Inspect the configured start script."
  fi

  if [[ -f "$TEST_FILE" ]]; then
    log "tools/TEST.sh found."
  else
    warn "tools/TEST.sh not found."
  fi

  if has_command git &&
    git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then

    log "Git repository detected."

    if git -C "$ROOT_DIR" diff --check; then
      log "Git whitespace checks passed."
    else
      warn "Git whitespace checks reported issues."
    fi

    if git -C "$ROOT_DIR" check-ignore -q .env 2>/dev/null; then
      log ".env is ignored by Git."
    elif [[ -f "$ROOT_DIR/.env" ]]; then
      warn ".env is not confirmed as ignored by Git."
    fi
  else
    warn "Git repository not detected."
  fi

  log "Project configuration inspection completed."
}

run_npm_script() {
  local script_name="$1"

  require_file "$PACKAGE_FILE" "Node.js package configuration"
  require_command node
  require_command npm

  validate_package_json ||
    die "package.json validation failed."

  get_npm_script "$script_name" >/dev/null ||
    die "package.json does not define a usable '$script_name' script."

  if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
    die "node_modules is missing. Install reviewed dependencies manually first."
  fi

  if [[ ! -d "$ROOT_DIR/node_modules/.bin" ]]; then
    warn "node_modules/.bin is missing. Some npm scripts may fail."
  fi

  section "Running npm script"
  log "Executing configured npm script: $script_name"

  cd "$ROOT_DIR"
  npm run "$script_name"
}

run_tests() {
  local mode="${1:-all}"

  require_file "$TEST_FILE" "MedOrbits test runner"
  require_command bash

  section "MedOrbits tests"
  log "Test mode: $mode"

  cd "$ROOT_DIR"

  case "$mode" in
    all)
      bash "$TEST_FILE"
      ;;
    quick)
      bash "$TEST_FILE" --quick
      ;;
    python)
      require_command python3
      bash "$TEST_FILE" --python-only
      ;;
    node)
      require_command node
      bash "$TEST_FILE" --node-only
      ;;
    *)
      die "Unsupported test mode: $mode"
      ;;
  esac
}

handle_error() {
  local exit_code=$?
  local line_number="${1:-unknown}"

  error "Command failed at line $line_number (exit code: $exit_code)."
  exit "$exit_code"
}

trap 'handle_error "$LINENO"' ERR

main() {
  section "$SCRIPT_NAME"

  log "Repository root: $ROOT_DIR"
  log "Command: $COMMAND"

  case "$COMMAND" in
    start)
      run_npm_script start
      ;;
    dev)
      run_npm_script dev
      ;;
    test)
      run_tests all
      ;;
    test-quick)
      run_tests quick
      ;;
    test-python)
      run_tests python
      ;;
    test-node)
      run_tests node
      ;;
    check)
      check_project
      ;;
    help|-h|--help)
      show_help
      ;;
    *)
      show_help >&2
      die "Unknown command: $COMMAND"
      ;;
  esac
}

main "$@"
