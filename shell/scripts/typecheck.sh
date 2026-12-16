#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | TYPESCRIPT TYPECHECK ENGINE
# File: shell/scripts/typecheck.sh
# Version: 1.0.0
# Policy: MO-SHELL-TYPECHECK-001
#
# PURPOSE
#   - Validate TypeScript application source code.
#   - Verify the local TypeScript compiler.
#   - Validate the root TypeScript configuration.
#   - Integrate with existing npm typecheck scripts.
#   - Support repository-level TypeScript validation.
#   - Support custom TypeScript compiler arguments.
#   - Provide predictable exit codes for CI/CD.
#
# RUNTIME
#   - POSIX sh
#   - Node.js >=22.19.0 (22.x), 24.x or >=26.0.0
#   - npm >=10.9.0
#   - TypeScript installed locally
#
# USAGE
#   sh shell/scripts/typecheck.sh
#   sh shell/scripts/typecheck.sh --check
#   sh shell/scripts/typecheck.sh --discover
#   sh shell/scripts/typecheck.sh --watch
#   sh shell/scripts/typecheck.sh --project tsconfig.app.json
#   sh shell/scripts/typecheck.sh --help
#
# SAFETY
#   - No automatic dependency installation.
#   - No source-code modifications.
#   - No generated build output.
#   - No environment secret disclosure.
#   - No application execution.
# =============================================================================

set -eu

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="typecheck.sh"
SCRIPT_VERSION="1.0.0"

PROJECT_ROOT=""
SCRIPT_DIR=""

CHECK_MODE="compile"
CONFIG_FILE="tsconfig.json"
CONFIG_EXPLICIT=false

# =============================================================================
# 02. OUTPUT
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
MedOrbits TypeScript Typecheck Engine

Usage:
  sh shell/scripts/typecheck.sh [options]

Options:
  --check
      Validate TypeScript configuration and compiler availability.
      Do not compile source files.

  --discover
      Run the existing repository TypeScript validation engine:
      .github/scripts/check-typescript.mjs

  --project FILE
      Specify a TypeScript project configuration.
      Example: --project tsconfig.app.json

  --watch
      Run TypeScript in watch mode.

  --pretty
      Enable formatted TypeScript compiler output.

  --no-pretty
      Disable formatted TypeScript compiler output.

  --help, -h
      Display this help.

  --version
      Display the script version.

Additional TypeScript arguments:
  Pass compiler arguments after --.

Examples:
  sh shell/scripts/typecheck.sh
  sh shell/scripts/typecheck.sh --check
  sh shell/scripts/typecheck.sh --discover
  sh shell/scripts/typecheck.sh --project tsconfig.app.json
  sh shell/scripts/typecheck.sh --project tsconfig.node.json
  sh shell/scripts/typecheck.sh --watch
  sh shell/scripts/typecheck.sh -- --strict

Exit codes:
  0  Validation successful.
  1  TypeScript validation failed.
  2  Configuration or usage error.
  127 Required executable unavailable.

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
    error "Required command not found: $1"
    exit 127
  fi
}

# =============================================================================
# 06. RUNTIME VALIDATION
# =============================================================================

check_runtime() {
  section "Runtime Validation"

  require_command node
  require_command npm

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
        "Unsupported Node.js: " + process.versions.node
      );
      process.exit(1);
    }
  '; then
    error "Supported Node.js runtime required."
    exit 2
  fi

  NODE_VERSION="$(node --version)"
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

  success "Node.js: $NODE_VERSION"
  success "npm: $NPM_VERSION"
}

# =============================================================================
# 07. PACKAGE MANIFEST VALIDATION
# =============================================================================

check_manifest() {
  section "Package Manifest Validation"

  if ! node --input-type=module - "$PROJECT_ROOT/package.json" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!pkg.name) {
    throw new Error("Missing package name.");
  }

  if (!pkg.scripts?.typecheck) {
    throw new Error("Missing npm typecheck script.");
  }

  if (!pkg.scripts?.["check:typescript"]) {
    throw new Error("Missing check:typescript script.");
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);
  console.log(`Typecheck: ${pkg.scripts.typecheck}`);
  console.log(`Repository checker: ${pkg.scripts["check:typescript"]}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
NODE
  then
    error "Package manifest validation failed."
    exit 2
  fi

  success "Package scripts validated."
}

# =============================================================================
# 08. TYPESCRIPT COMPILER VALIDATION
# =============================================================================

check_compiler() {
  section "TypeScript Compiler"

  TYPESCRIPT_COMPILER="$PROJECT_ROOT/node_modules/typescript/bin/tsc"

  if [ ! -f "$TYPESCRIPT_COMPILER" ]; then
    error "Local TypeScript compiler not found."
    error "Install project dependencies using npm ci."
    exit 127
  fi

  TYPESCRIPT_VERSION="$(
    node "$TYPESCRIPT_COMPILER" --version
  )"

  success "Compiler: $TYPESCRIPT_VERSION"
}

# =============================================================================
# 09. CONFIGURATION VALIDATION
# =============================================================================

check_configuration() {
  section "TypeScript Configuration"

  CONFIG_PATH="$PROJECT_ROOT/$CONFIG_FILE"

  if [ ! -f "$CONFIG_PATH" ]; then
    error "TypeScript configuration not found: $CONFIG_FILE"
    exit 2
  fi

  if [ ! -r "$CONFIG_PATH" ]; then
    error "TypeScript configuration is not readable."
    exit 2
  fi

  if [ ! -s "$CONFIG_PATH" ]; then
    error "TypeScript configuration is empty."
    exit 2
  fi

  info "Configuration: $CONFIG_FILE"

  success "TypeScript configuration exists."
}

# =============================================================================
# 10. DISCOVERY ENGINE
# =============================================================================

run_discovery() {
  section "Repository TypeScript Validation"

  DISCOVERY_SCRIPT="$PROJECT_ROOT/.github/scripts/check-typescript.mjs"

  if [ ! -f "$DISCOVERY_SCRIPT" ]; then
    error "Repository TypeScript checker not found."
    exit 2
  fi

  info "Executing repository TypeScript validation."

  node "$DISCOVERY_SCRIPT" "$@"
}

# =============================================================================
# 11. COMPILATION ENGINE
# =============================================================================

run_typecheck() {
  section "TypeScript Compilation"

  info "Project: $CONFIG_FILE"
  info "Compiler: TypeScript"

  if [ "$CONFIG_EXPLICIT" = false ]; then
    CONFIG_FILE="tsconfig.json"
    check_configuration
  fi

  check_configuration

  set +e

  npm run typecheck -- \
    --project "$CONFIG_PATH" \
    --pretty false \
    "$@"

  RESULT=$?

  set -e

  if [ "$RESULT" -ne 0 ]; then
    error "TypeScript compilation failed (exit: $RESULT)."
    exit "$RESULT"
  fi

  success "TypeScript compilation completed successfully."
}

# =============================================================================
# 12. CONFIGURATION-ONLY CHECK
# =============================================================================

run_check_only() {
  section "TypeScript Environment Check"

  check_configuration
  check_compiler

  success "TypeScript environment is ready."
}

# =============================================================================
# 13. ARGUMENT PARSING
# =============================================================================

EXTRA_ARGUMENTS=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --check)
      CHECK_MODE="check"
      shift
      ;;

    --discover)
      CHECK_MODE="discover"
      shift
      ;;

    --project)
      if [ "$#" -lt 2 ]; then
        error "--project requires a configuration filename."
        exit 2
      fi

      CONFIG_FILE="$2"
      CONFIG_EXPLICIT=true
      shift 2
      ;;

    --watch)
      EXTRA_ARGUMENTS="$EXTRA_ARGUMENTS --watch"
      shift
      ;;

    --pretty)
      EXTRA_ARGUMENTS="$EXTRA_ARGUMENTS --pretty"
      shift
      ;;

    --no-pretty)
      EXTRA_ARGUMENTS="$EXTRA_ARGUMENTS --pretty false"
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
      break
      ;;

    *)
      error "Unknown option: $1"
      usage
      exit 2
      ;;
  esac
done

# =============================================================================
# 14. MAIN
# =============================================================================

main() {
  section "MEDORBITS TYPESCRIPT TYPECHECK ENGINE"

  info "Version: $SCRIPT_VERSION"

  resolve_project_root
  check_runtime
  check_manifest

  case "$CHECK_MODE" in
    check)
      run_check_only
      ;;

    discover)
      check_compiler
      run_discovery "$@"
      ;;

    compile)
      check_compiler
      run_typecheck "$@"
      ;;

    *)
      error "Invalid execution mode."
      exit 2
      ;;
  esac

  section "TYPECHECK RESULT"

  success "MedOrbits TypeScript validation completed."
}

main "$@"

# =============================================================================
# END OF FILE
# =============================================================================
