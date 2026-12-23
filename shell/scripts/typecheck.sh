#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL | TYPESCRIPT TYPECHECK ENGINE
# File: shell/scripts/typecheck.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-TYPECHECK-002
#
# PURPOSE
#   - Validate TypeScript application source code.
#   - Verify the local TypeScript compiler.
#   - Validate TypeScript project configuration.
#   - Integrate with the root npm typecheck script.
#   - Execute the repository TypeScript discovery checker.
#   - Support custom TypeScript compiler arguments.
#   - Support watch and formatted compiler output.
#   - Provide predictable exit codes for CI/CD.
#
# RUNTIME
#   - POSIX sh
#   - Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
#   - npm >=10.9.0
#   - Local TypeScript compiler
#
# USAGE
#   sh shell/scripts/typecheck.sh
#   sh shell/scripts/typecheck.sh --check
#   sh shell/scripts/typecheck.sh --discover
#   sh shell/scripts/typecheck.sh --watch
#   sh shell/scripts/typecheck.sh --project tsconfig.app.json
#   sh shell/scripts/typecheck.sh -- --strict
#
# SAFETY
#   - No automatic dependency installation.
#   - No source-code modifications.
#   - No application execution.
#   - No environment secret disclosure.
#   - No eval or dynamically evaluated shell commands.
#   - No generated build output requested by this utility.
#
# EXIT CODES
#   0   Validation successful.
#   1   TypeScript validation failed.
#   2   Configuration or usage error.
#   3   Repository or runtime validation failed.
#   127 Required executable unavailable.
# =============================================================================

set -eu

# -----------------------------------------------------------------------------
# 01. Constants and defaults
# -----------------------------------------------------------------------------

SCRIPT_NAME="typecheck.sh"
SCRIPT_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"
POLICY="MO-SHELL-TYPECHECK-002"

PROJECT_ROOT=""
SCRIPT_DIR=""

CHECK_MODE="compile"
CONFIG_FILE="tsconfig.json"

WATCH_MODE=false
PRETTY_MODE=false
CONFIG_EXPLICIT=false
QUIET=false
VERBOSE=false

NODE_VERSION=""
NPM_VERSION=""
TYPESCRIPT_VERSION=""

TYPESCRIPT_COMPILER=""
CONFIG_PATH=""
DISCOVERY_SCRIPT=""

# -----------------------------------------------------------------------------
# 02. Output
# -----------------------------------------------------------------------------

info() {
  if [ "$QUIET" != true ]; then
    printf '[INFO] %s\n' "$*"
  fi
}

success() {
  if [ "$QUIET" != true ]; then
    printf '[SUCCESS] %s\n' "$*"
  fi
}

warning() {
  printf '[WARNING] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

section() {
  if [ "$QUIET" != true ]; then
    printf '\n============================================================\n'
    printf ' %s\n' "$*"
    printf '============================================================\n'
  fi
}

debug() {
  if [ "$VERBOSE" = true ]; then
    printf '[DEBUG] %s\n' "$*" >&2
  fi
}

# -----------------------------------------------------------------------------
# 03. Help
# -----------------------------------------------------------------------------

usage() {
  cat <<'HELP'
MedOrbits Global - TypeScript Typecheck Engine

Usage:
  sh shell/scripts/typecheck.sh [options] [-- compiler-arguments]

Execution modes:
  --check
      Validate the TypeScript configuration and local compiler.
      Do not compile source files.

  --discover
      Run the repository TypeScript validation engine:
      .github/scripts/check-typescript.mjs

  Default
      Run the root npm typecheck script.

Project:
  --project FILE
      Specify a TypeScript project configuration.
      Example: --project tsconfig.app.json

Compiler options:
  --watch
      Enable TypeScript watch mode.

  --pretty
      Enable formatted TypeScript compiler output.

  --no-pretty
      Disable formatted TypeScript compiler output.

General:
  --quiet
      Reduce informational output.

  --verbose
      Display additional diagnostic output.

  --help, -h
      Display this help.

  --version
      Display the script version.

Custom compiler arguments:
  Arguments after -- are forwarded to the npm typecheck script.

Examples:
  sh shell/scripts/typecheck.sh
  sh shell/scripts/typecheck.sh --check
  sh shell/scripts/typecheck.sh --discover
  sh shell/scripts/typecheck.sh --project tsconfig.app.json
  sh shell/scripts/typecheck.sh --project tsconfig.node.json
  sh shell/scripts/typecheck.sh --watch
  sh shell/scripts/typecheck.sh -- --strict
  sh shell/scripts/typecheck.sh --project tsconfig.app.json -- --noEmit

Runtime:
  Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
  npm:     >=10.9.0
  TypeScript: local project dependency

Exit codes:
  0    Validation successful.
  1    TypeScript validation failed.
  2    Configuration or usage error.
  3    Repository or runtime validation failed.
  127  Required executable unavailable.

HELP
}

# -----------------------------------------------------------------------------
# 04. Project root resolution
# -----------------------------------------------------------------------------

resolve_project_root() {
  SCRIPT_DIR="$(
    CDPATH= cd -- "$(dirname -- "$0")" &&
    pwd -P
  )" || {
    error "Unable to resolve script directory."
    return 3
  }

  PROJECT_ROOT="$(
    CDPATH= cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || {
    error "Unable to resolve project root."
    return 3
  }

  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json not found."
    return 3
  fi

  if [ -L "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json must not be a symbolic link."
    return 3
  fi

  cd "$PROJECT_ROOT" || {
    error "Unable to enter project root."
    return 3
  }

  success "Project root: $PROJECT_ROOT"
  return 0
}

# -----------------------------------------------------------------------------
# 05. Required command validation
# -----------------------------------------------------------------------------

require_command() {
  command_name=$1

  if ! command -v "$command_name" >/dev/null 2>&1; then
    error "Required command not found: $command_name"
    return 127
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 06. Node.js version validation
# -----------------------------------------------------------------------------

check_node_version() {
  section "Node.js Runtime Validation"

  require_command node || return $?

  NODE_VERSION="$(node --version 2>/dev/null)" || {
    error "Unable to determine Node.js version."
    return 3
  }

  if ! node -e '
    const value = process.versions.node;
    const match = value.match(/^(\d+)\.(\d+)\.(\d+)$/);

    if (!match) {
      console.error("Invalid Node.js version: " + value);
      process.exit(1);
    }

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
  '; then
    error "Supported Node.js runtime required."
    error "Required: ^22.19.0 || ^24.0.0 || >=26.0.0"
    return 3
  fi

  success "Node.js: $NODE_VERSION"
  return 0
}

# -----------------------------------------------------------------------------
# 07. npm version validation
# -----------------------------------------------------------------------------

check_npm_version() {
  section "npm Runtime Validation"

  require_command npm || return $?

  NPM_VERSION="$(npm --version 2>/dev/null)" || {
    error "Unable to determine npm version."
    return 3
  }

  if ! node -e '
    const value = process.argv[1];
    const match = value.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);

    if (!match) {
      console.error("Invalid npm version: " + value);
      process.exit(1);
    }

    const major = Number(match[1]);
    const minor = Number(match[2]);

    if (major < 10 || (major === 10 && minor < 9)) {
      console.error("npm >=10.9.0 required.");
      process.exit(1);
    }
  ' "$NPM_VERSION"; then
    error "npm >=10.9.0 required."
    return 3
  fi

  success "npm: $NPM_VERSION"
  return 0
}

# -----------------------------------------------------------------------------
# 08. Runtime validation
# -----------------------------------------------------------------------------

check_runtime() {
  section "Runtime Validation"

  check_node_version || return $?
  check_npm_version || return $?

  return 0
}

# -----------------------------------------------------------------------------
# 09. Package manifest validation
# -----------------------------------------------------------------------------

check_manifest() {
  section "Package Manifest Validation"

  node --input-type=module - "$PROJECT_ROOT/package.json" "$CHECK_MODE" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];
const mode = process.argv[3];

try {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
    throw new Error("package.json must contain a JSON object.");
  }

  if (typeof pkg.name !== "string" || !pkg.name.trim()) {
    throw new Error("Missing package name.");
  }

  if (typeof pkg.version !== "string" || !pkg.version.trim()) {
    throw new Error("Missing package version.");
  }

  if (mode === "compile") {
    if (typeof pkg.scripts?.typecheck !== "string" ||
        !pkg.scripts.typecheck.trim()) {
      throw new Error("Missing npm script: typecheck");
    }
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);

  if (mode === "compile") {
    console.log(`Typecheck: ${pkg.scripts.typecheck}`);
  }

  if (mode === "discover") {
    console.log("Repository discovery mode selected.");
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE
}

# -----------------------------------------------------------------------------
# 10. Local TypeScript compiler validation
# -----------------------------------------------------------------------------

check_compiler() {
  section "TypeScript Compiler Validation"

  TYPESCRIPT_COMPILER="$PROJECT_ROOT/node_modules/typescript/bin/tsc"

  if [ ! -f "$TYPESCRIPT_COMPILER" ] ||
     [ ! -r "$TYPESCRIPT_COMPILER" ]; then
    error "Local TypeScript compiler not found or unreadable."
    error "Expected: $TYPESCRIPT_COMPILER"
    error "Install project dependencies using npm ci."
    return 127
  fi

  TYPESCRIPT_VERSION="$(
    node "$TYPESCRIPT_COMPILER" --version 2>/dev/null
  )" || {
    error "Unable to execute local TypeScript compiler."
    return 1
  }

  case "$TYPESCRIPT_VERSION" in
    Version\ *)
      ;;
    *)
      error "Unexpected TypeScript version output."
      return 1
      ;;
  esac

  success "Compiler: $TYPESCRIPT_VERSION"
  return 0
}

# -----------------------------------------------------------------------------
# 11. Configuration path validation
# -----------------------------------------------------------------------------

validate_config_name() {
  case "$CONFIG_FILE" in
    "")
      error "TypeScript configuration filename cannot be empty."
      return 2
      ;;
    /*)
      error "Absolute TypeScript configuration paths are not allowed."
      return 2
      ;;
    *'
'*|*'
'*)
      error "Newlines are not allowed in configuration paths."
      return 2
      ;;
  esac

  case "/$CONFIG_FILE/" in
    */../*)
      error "Parent-directory traversal is not allowed."
      return 2
      ;;
  esac

  case "$CONFIG_FILE" in
    ./*)
      error "Use a project-relative path without a leading ./."
      return 2
      ;;
  esac

  case "$CONFIG_FILE" in
    *.json)
      ;;
    *)
      error "TypeScript configuration must use a .json filename."
      return 2
      ;;
  esac

  return 0
}

resolve_config_path() {
  validate_config_name || return $?

  config_directory=${CONFIG_FILE%/*}
  config_basename=${CONFIG_FILE##*/}

  if [ "$config_directory" = "$CONFIG_FILE" ]; then
    config_directory="."
  fi

  resolved_directory="$(
    CDPATH= cd -- "$PROJECT_ROOT/$config_directory" 2>/dev/null &&
    pwd -P
  )" || {
    error "Configuration directory does not exist: $config_directory"
    return 2
  }

  case "$resolved_directory" in
    "$PROJECT_ROOT"|"$PROJECT_ROOT"/*)
      ;;
    *)
      error "Configuration path resolves outside the project root."
      return 2
      ;;
  esac

  CONFIG_PATH="$resolved_directory/$config_basename"

  if [ -L "$CONFIG_PATH" ]; then
    error "TypeScript configuration cannot be a symbolic link."
    return 2
  fi

  if [ ! -f "$CONFIG_PATH" ]; then
    error "TypeScript configuration not found: $CONFIG_FILE"
    return 2
  fi

  if [ ! -r "$CONFIG_PATH" ]; then
    error "TypeScript configuration is not readable."
    return 2
  fi

  if [ ! -s "$CONFIG_PATH" ]; then
    error "TypeScript configuration is empty."
    return 2
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 12. Configuration validation
# -----------------------------------------------------------------------------

check_configuration() {
  section "TypeScript Configuration Validation"

  resolve_config_path || return $?

  info "Configuration: $CONFIG_FILE"
  success "TypeScript configuration exists and is readable."

  return 0
}

# -----------------------------------------------------------------------------
# 13. Discovery engine
# -----------------------------------------------------------------------------

run_discovery() {
  section "Repository TypeScript Validation"

  DISCOVERY_SCRIPT="$PROJECT_ROOT/.github/scripts/check-typescript.mjs"

  if [ -L "$DISCOVERY_SCRIPT" ]; then
    error "Repository TypeScript checker cannot be a symbolic link."
    return 2
  fi

  if [ ! -f "$DISCOVERY_SCRIPT" ] ||
     [ ! -r "$DISCOVERY_SCRIPT" ]; then
    error "Repository TypeScript checker not found or unreadable."
    error "Expected: $DISCOVERY_SCRIPT"
    return 2
  fi

  info "Executing repository TypeScript validation."

  if node "$DISCOVERY_SCRIPT" "$@"; then
    success "Repository TypeScript validation completed."
    return 0
  else
    result=$?
    error "Repository TypeScript validation failed (exit: $result)."
    return "$result"
  fi
}

# -----------------------------------------------------------------------------
# 14. Compiler execution
# -----------------------------------------------------------------------------

run_typecheck() {
  section "TypeScript Compilation"

  check_configuration || return $?

  info "Project: $CONFIG_FILE"
  info "Compiler: $TYPESCRIPT_VERSION"

  if [ "$WATCH_MODE" = true ]; then
    info "Watch mode: enabled"
  fi

  if [ "$PRETTY_MODE" = true ]; then
    info "Pretty output: enabled"
  else
    info "Pretty output: disabled"
  fi

  if [ "$WATCH_MODE" = true ] && [ "$PRETTY_MODE" = true ]; then
    if npm run typecheck -- \
      --project "$CONFIG_PATH" \
      --watch \
      --pretty true \
      "$@"; then
      success "TypeScript watch process completed."
      return 0
    else
      result=$?
      error "TypeScript compilation failed (exit: $result)."
      return "$result"
    fi
  fi

  if [ "$WATCH_MODE" = true ]; then
    if npm run typecheck -- \
      --project "$CONFIG_PATH" \
      --watch \
      --pretty false \
      "$@"; then
      success "TypeScript watch process completed."
      return 0
    else
      result=$?
      error "TypeScript compilation failed (exit: $result)."
      return "$result"
    fi
  fi

  if [ "$PRETTY_MODE" = true ]; then
    if npm run typecheck -- \
      --project "$CONFIG_PATH" \
      --pretty true \
      "$@"; then
      success "TypeScript compilation completed successfully."
      return 0
    else
      result=$?
      error "TypeScript compilation failed (exit: $result)."
      return "$result"
    fi
  fi

  if npm run typecheck -- \
    --project "$CONFIG_PATH" \
    --pretty false \
    "$@"; then
    success "TypeScript compilation completed successfully."
    return 0
  else
    result=$?
    error "TypeScript compilation failed (exit: $result)."
    return "$result"
  fi
}

# -----------------------------------------------------------------------------
# 15. Configuration-only check
# -----------------------------------------------------------------------------

run_check_only() {
  section "TypeScript Environment Check"

  check_configuration || return $?
  check_compiler || return $?

  success "TypeScript environment is ready."
  return 0
}

# -----------------------------------------------------------------------------
# 16. Argument parsing
# -----------------------------------------------------------------------------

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

      CONFIG_FILE=$2
      CONFIG_EXPLICIT=true
      shift 2
      ;;

    --watch)
      WATCH_MODE=true
      shift
      ;;

    --pretty)
      PRETTY_MODE=true
      shift
      ;;

    --no-pretty)
      PRETTY_MODE=false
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
      break
      ;;

    -*)
      error "Unknown option: $1"
      usage
      exit 2
      ;;

    *)
      error "Unexpected argument: $1"
      usage
      exit 2
      ;;
  esac
done

# -----------------------------------------------------------------------------
# 17. Main
# -----------------------------------------------------------------------------

main() {
  section "MEDORBITS TYPESCRIPT TYPECHECK ENGINE"

  info "Script: $SCRIPT_NAME"
  info "Version: $SCRIPT_VERSION"
  info "Project version: $PROJECT_VERSION"
  info "Policy: $POLICY"

  resolve_project_root || return $?

  check_runtime || return $?

  check_manifest || {
    error "Package manifest validation failed."
    return 3
  }

  case "$CHECK_MODE" in
    check)
      run_check_only "$@"
      ;;

    discover)
      check_compiler || return $?
      run_discovery "$@"
      ;;

    compile)
      check_compiler || return $?
      run_typecheck "$@"
      ;;

    *)
      error "Invalid execution mode: $CHECK_MODE"
      return 2
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 18. Execution
# -----------------------------------------------------------------------------

main "$@"
RESULT=$?

if [ "$RESULT" -eq 0 ]; then
  section "TYPECHECK RESULT"
  success "MedOrbits TypeScript validation completed."
else
  section "TYPECHECK RESULT"
  error "MedOrbits TypeScript validation failed (exit: $RESULT)."
fi

exit "$RESULT"

# =============================================================================
# END OF MEDORBITS TYPESCRIPT TYPECHECK ENGINE
# =============================================================================
