#!/usr/bin/env sh
# =============================================================================
# MEDORBITS MAINTENANCE COMMANDS
# File: shell/commands/maintenance.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
# =============================================================================

set -eu

APP_NAME="medorbits-maintenance"
CLI_VERSION="1.0.0"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd -P)"

CONFIRM="false"
JSON_OUTPUT="false"

# Output helpers.
info() {
  printf '[INFO] %s\n' "$*"
}

pass() {
  printf '[PASS] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

usage() {
  cat <<'EOF'
MedOrbits Maintenance CLI

Usage:
  sh shell/commands/maintenance.sh <command> [options]

Commands:
  status          Display maintenance status
  check           Check project configuration and files
  dependencies    Inspect dependency manifests and lockfiles
  syntax          Validate shell script syntax
  logs            List application log files
  cache           Inspect supported cache directories
  clean-temp      Remove files from designated temporary directories
  validate        Run configured repository validation
  help            Display this help message

Options:
  --yes           Confirm cleanup operations
  --json          Output machine-readable status where supported

Examples:
  sh shell/commands/maintenance.sh status
  sh shell/commands/maintenance.sh check
  sh shell/commands/maintenance.sh dependencies
  sh shell/commands/maintenance.sh clean-temp --yes

Safety:
  - No production deployment or database reset.
  - No automatic dependency upgrades.
  - No removal of source files or user documents.
  - Cleanup is restricted to approved temporary directories.

EOF
}

# Validate project root.
check_project() {
  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    error "Root package.json is missing."
    exit 1
  fi
}

# Check a required executable.
require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    error "Required command unavailable: $1"
    exit 127
  fi
}

# Validate JSON.
check_json() {
  FILE="$1"

  if [ ! -f "$PROJECT_ROOT/$FILE" ]; then
    warn "Missing JSON file: $FILE"
    return 1
  fi

  require_command node

  if node -e '
    const fs = require("node:fs");
    JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  ' "$PROJECT_ROOT/$FILE"; then
    pass "Valid JSON: $FILE"
  else
    error "Invalid JSON: $FILE"
    return 1
  fi
}

# Inspect project files.
run_check() {
  check_project

  FAILED=0

  for FILE in \
    package.json \
    package-lock.json \
    project.manifest.json \
    server.js
  do
    if [ -f "$PROJECT_ROOT/$FILE" ]; then
      pass "File exists: $FILE"
    else
      warn "File missing: $FILE"
      FAILED=1
    fi
  done

  if check_json "package.json" &&
    check_json "project.manifest.json"; then
    pass "Project JSON configuration checks passed"
  else
    FAILED=1
  fi

  if [ "$FAILED" -ne 0 ]; then
    return 1
  fi
}

# Inspect dependency metadata without installing packages.
run_dependencies() {
  check_project
  require_command node

  check_json "package.json"

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    pass "Root package lockfile exists"
  else
    error "Root package-lock.json is missing"
    return 1
  fi

  if [ -f "$PROJECT_ROOT/shell/package.json" ]; then
    check_json "shell/package.json"
  else
    warn "Nested shell package manifest is missing"
  fi

  if [ -f "$PROJECT_ROOT/shell/package-lock.json" ]; then
    pass "Nested shell lockfile exists"
  else
    info "No nested shell lockfile; root lockfile remains authoritative unless workspaces are configured."
  fi
}

# Validate all shell scripts.
run_syntax() {
  check_project
  require_command find

  SCRIPT_LIST="${TMPDIR:-/tmp}/medorbits-maintenance-scripts-$$"
  trap 'rm -f "$SCRIPT_LIST"' EXIT HUP INT TERM

  find "$PROJECT_ROOT/shell" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ \
    \) -prune -o \
    -type f -name '*.sh' -print >"$SCRIPT_LIST"

  FAILED=0

  while IFS= read -r SCRIPT; do
    [ -n "$SCRIPT" ] || continue

    if sh -n "$SCRIPT" 2>/dev/null; then
      pass "Syntax valid: ${SCRIPT#"$PROJECT_ROOT"/}"
    else
      error "Syntax invalid: ${SCRIPT#"$PROJECT_ROOT"/}"
      FAILED=1
    fi
  done <"$SCRIPT_LIST"

  if [ "$FAILED" -ne 0 ]; then
    return 1
  fi
}

# Inspect application logs without reading their contents.
run_logs() {
  LOG_DIR="$PROJECT_ROOT/logs"

  if [ ! -d "$LOG_DIR" ]; then
    warn "Logs directory does not exist."
    return 0
  fi

  require_command find

  find "$LOG_DIR" -type f -name '*.log' -print
}

# Inspect cache directories without deleting anything.
run_cache() {
  for CACHE_DIR in \
    "$PROJECT_ROOT/.cache" \
    "$PROJECT_ROOT/.mypy_cache" \
    "$PROJECT_ROOT/.pytest_cache" \
    "$PROJECT_ROOT/.ruff_cache" \
    "$PROJECT_ROOT/node_modules/.cache"
  do
    if [ -d "$CACHE_DIR" ]; then
      info "Cache directory exists: ${CACHE_DIR#"$PROJECT_ROOT"/}"
    else
      info "Cache directory not present: ${CACHE_DIR#"$PROJECT_ROOT"/}"
    fi
  done
}

# Validate cleanup targets.
validate_cleanup_target() {
  TARGET="$1"

  case "$TARGET" in
    "$PROJECT_ROOT/.cache"|\
    "$PROJECT_ROOT/.pytest_cache"|\
    "$PROJECT_ROOT/.ruff_cache")
      ;;
    *)
      error "Cleanup target is not approved: $TARGET"
      return 1
      ;;
  esac

  if [ -L "$TARGET" ]; then
    error "Symbolic-link cleanup targets are prohibited: $TARGET"
    return 1
  fi

  if [ -e "$TARGET" ] && [ ! -d "$TARGET" ]; then
    error "Cleanup target is not a directory: $TARGET"
    return 1
  fi

  return 0
}

# Remove only explicitly approved temporary cache contents.
run_clean_temp() {
  if [ "$CONFIRM" != "true" ]; then
    error "Cleanup requires --yes."
    return 2
  fi

  require_command find

  for RELATIVE_TARGET in \
    .cache \
    .pytest_cache \
    .ruff_cache
  do
    TARGET="$PROJECT_ROOT/$RELATIVE_TARGET"

    validate_cleanup_target "$TARGET" || return 1

    if [ ! -d "$TARGET" ]; then
      info "Skipping absent directory: $RELATIVE_TARGET"
      continue
    fi

    info "Cleaning approved cache: $RELATIVE_TARGET"

    find "$TARGET" -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +
    pass "Cleaned cache: $RELATIVE_TARGET"
  done
}

# Execute the root repository validation script.
run_validate() {
  check_project
  require_command npm

  if ! node -e '
    const pkg = require("./package.json");
    process.exit(pkg.scripts?.validate ? 0 : 1);
  '; then
    error "Root npm script 'validate' is not configured."
    return 2
  fi

  info "Running root repository validation."
  exec npm run validate
}

# Argument parsing.
COMMAND="${1:-help}"

if [ "$#" -gt 0 ]; then
  shift
fi

while [ "$#" -gt 0 ]; do
  case "$1" in
    --yes)
      CONFIRM="true"
      ;;
    --json)
      JSON_OUTPUT="true"
      ;;
    --help|-h)
      COMMAND="help"
      ;;
    *)
      error "Unsupported option: $1"
      usage >&2
      exit 2
      ;;
  esac
  shift
done

cd "$PROJECT_ROOT"

# Command dispatch.
case "$COMMAND" in
  status)
    check_project
    printf 'Application: MedOrbits\n'
    printf 'Version: %s\n' "$(node -p "require('./package.json').version" 2>/dev/null || printf 'unknown')"
    printf 'Project root: %s\n' "$PROJECT_ROOT"
    printf 'Maintenance CLI: %s\n' "$CLI_VERSION"
    ;;
  check)
    run_check
    ;;
  dependencies)
    run_dependencies
    ;;
  syntax)
    run_syntax
    ;;
  logs)
    run_logs
    ;;
  cache)
    run_cache
    ;;
  clean-temp)
    run_clean_temp
    ;;
  validate)
    run_validate
    ;;
  help|-h|--help)
    usage
    ;;
  version|--version|-v)
    printf '%s %s\n' "$APP_NAME" "$CLI_VERSION"
    ;;
  *)
    error "Unknown command: $COMMAND"
    usage >&2
    exit 2
    ;;
esac

if [ "$JSON_OUTPUT" = "true" ]; then
  printf '{"tool":"%s","version":"%s","status":"completed"}\n' \
    "$APP_NAME" "$CLI_VERSION"
fi

exit 0
