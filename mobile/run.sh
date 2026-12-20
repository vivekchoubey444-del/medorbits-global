#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: /mobile/run.sh
# Version: 1.0.0
#
# Purpose:
#     Provide a controlled command-line entry point for mobile development.
#
# Runtime:
#     Bash 4+
#     Node.js >= 20
#
# COMMANDS
#     install
#     dev
#     build
#     test
#     lint
#     typecheck
#     clean
#
# SECURITY
#     - Uses a fixed command allowlist.
#     - Rejects arbitrary command execution.
#     - Does not evaluate user-supplied shell text.
#     - Does not install global packages.
#     - Validates the mobile project directory.
#     - Does not perform Git operations.
#     - Does not access credentials directly.
#     - Executes project scripts through the selected package manager.
#
# NOTE
#     Project package.json scripts define the actual command behavior.
# =============================================================================

set -Eeuo pipefail

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------

readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
  pwd -P
)"

readonly REPOSITORY_ROOT="$(
  cd -- "$SCRIPT_DIR/.." &&
  pwd -P
)"

readonly PACKAGE_FILE="$SCRIPT_DIR/package.json"

# -----------------------------------------------------------------------------
# Exit codes
# -----------------------------------------------------------------------------

readonly EXIT_SUCCESS=0
readonly EXIT_ERROR=1
readonly EXIT_INVALID_ARGUMENT=2
readonly EXIT_MISSING_DEPENDENCY=3

# -----------------------------------------------------------------------------
# Output helpers
# -----------------------------------------------------------------------------

info() {
  printf '[INFO] %s\n' "$*"
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

usage() {
  cat <<'EOF'
MedOrbits Mobile Runner

Usage:
  bash mobile/run.sh COMMAND

Commands:
  install     Install project dependencies.
  dev         Start the development server.
  build       Build the mobile application.
  test        Run project tests.
  lint        Run project linting.
  typecheck   Run TypeScript checks.
  clean       Run the project's clean script.
  --help      Display this help.

Examples:
  bash mobile/run.sh install
  bash mobile/run.sh dev
  bash mobile/run.sh build
  bash mobile/run.sh test
  bash mobile/run.sh lint
  bash mobile/run.sh typecheck
  bash mobile/run.sh clean

Package manager:
  Automatically detects npm, pnpm, or yarn from lockfiles.

Security:
  Only predefined commands are accepted.
  No arbitrary shell commands or arguments are executed.
EOF
}

# -----------------------------------------------------------------------------
# Argument validation
# -----------------------------------------------------------------------------

if [[ $# -eq 0 ]]; then
  usage >&2
  exit "$EXIT_INVALID_ARGUMENT"
fi

COMMAND="$1"

if [[ $# -gt 1 ]]; then
  error "Additional arguments are not supported."
  usage >&2
  exit "$EXIT_INVALID_ARGUMENT"
fi

case "$COMMAND" in
  --help|-h)
    usage
    exit "$EXIT_SUCCESS"
    ;;

  install|dev|build|test|lint|typecheck|clean)
    ;;

  *)
    error "Unsupported command: $COMMAND"
    usage >&2
    exit "$EXIT_INVALID_ARGUMENT"
    ;;
esac

# -----------------------------------------------------------------------------
# Project validation
# -----------------------------------------------------------------------------

if [[ ! -f "$PACKAGE_FILE" || -L "$PACKAGE_FILE" ]]; then
  error "Mobile package.json is missing or is a symbolic link."
  exit "$EXIT_ERROR"
fi

if [[ ! -d "$SCRIPT_DIR" ]]; then
  error "Mobile project directory is unavailable."
  exit "$EXIT_ERROR"
fi

# -----------------------------------------------------------------------------
# Node.js validation
# -----------------------------------------------------------------------------

if ! command -v node >/dev/null 2>&1; then
  error "Node.js is required."
  exit "$EXIT_MISSING_DEPENDENCY"
fi

if ! node -e \
  'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' \
  >/dev/null 2>&1; then
  error "Node.js 20 or later is required."
  exit "$EXIT_MISSING_DEPENDENCY"
fi

# -----------------------------------------------------------------------------
# Package manager detection
# -----------------------------------------------------------------------------

PACKAGE_MANAGER=""

if [[ -f "$SCRIPT_DIR/pnpm-lock.yaml" ]]; then
  PACKAGE_MANAGER="pnpm"
elif [[ -f "$SCRIPT_DIR/yarn.lock" ]]; then
  PACKAGE_MANAGER="yarn"
elif [[ -f "$SCRIPT_DIR/package-lock.json" ]]; then
  PACKAGE_MANAGER="npm"
else
  error "No supported package-manager lockfile found."
  exit "$EXIT_ERROR"
fi

if ! command -v "$PACKAGE_MANAGER" >/dev/null 2>&1; then
  error "Required package manager is unavailable: $PACKAGE_MANAGER"
  exit "$EXIT_MISSING_DEPENDENCY"
fi

# -----------------------------------------------------------------------------
# Package script validation
# -----------------------------------------------------------------------------

if ! node --input-type=commonjs - "$PACKAGE_FILE" "$COMMAND" <<'NODE'
const fs = require('node:fs');

const packagePath = process.argv[2];
const command = process.argv[3];

const scriptNames = {
  install: null,
  dev: 'dev',
  build: 'build',
  test: 'test',
  lint: 'lint',
  typecheck: 'typecheck',
  clean: 'clean',
};

try {
  const packageJson = JSON.parse(
    fs.readFileSync(packagePath, 'utf8'),
  );

  if (!packageJson || typeof packageJson !== 'object') {
    throw new Error('Invalid package.json structure.');
  }

  if (command === 'install') {
    process.exit(0);
  }

  const scriptName = scriptNames[command];

  if (
    !packageJson.scripts ||
    typeof packageJson.scripts[scriptName] !== 'string' ||
    packageJson.scripts[scriptName].trim() === ''
  ) {
    throw new Error(`Missing package script: ${scriptName}`);
  }
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
NODE
then
  error "Mobile project configuration validation failed."
  exit "$EXIT_ERROR"
fi

# -----------------------------------------------------------------------------
# Execution
# -----------------------------------------------------------------------------

info "MedOrbits Mobile Runner"
info "Project: $SCRIPT_DIR"
info "Node.js: $(node --version)"
info "Package manager: $PACKAGE_MANAGER"
info "Command: $COMMAND"

cd -- "$SCRIPT_DIR"

case "$COMMAND" in
  install)
    case "$PACKAGE_MANAGER" in
      npm)
        exec npm ci --no-audit --no-fund
        ;;
      pnpm)
        exec pnpm install --frozen-lockfile
        ;;
      yarn)
        exec yarn install --immutable
        ;;
    esac
    ;;

  dev)
    exec "$PACKAGE_MANAGER" run dev
    ;;

  build)
    exec "$PACKAGE_MANAGER" run build
    ;;

  test)
    exec "$PACKAGE_MANAGER" run test
    ;;

  lint)
    exec "$PACKAGE_MANAGER" run lint
    ;;

  typecheck)
    exec "$PACKAGE_MANAGER" run typecheck
    ;;

  clean)
    exec "$PACKAGE_MANAGER" run clean
    ;;
esac

exit "$EXIT_SUCCESS"