#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# MAINTENANCE COMMANDS
#
# File: shell/commands/maintenance.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-MAINTENANCE-002
# Runtime: POSIX sh
#
# Commands:
#   status
#   check
#   dependencies
#   syntax
#   logs
#   cache
#   clean-temp
#   validate
#   version
#   help
#
# Options:
#   --yes
#   --dry-run
#   --json
# =============================================================================

set -eu


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME="medorbits-maintenance"
CLI_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"

SCRIPT_DIR=$(
  CDPATH= cd -P "$(dirname "$0")" 2>/dev/null &&
    pwd -P
) || {
  printf '[ERROR] Cannot determine script directory.\n' >&2
  exit 1
}

PROJECT_ROOT=$(
  CDPATH= cd -P "$SCRIPT_DIR/../.." 2>/dev/null &&
    pwd -P
) || {
  printf '[ERROR] Cannot determine project root.\n' >&2
  exit 1
}

CONFIRM=false
DRY_RUN=false
JSON_OUTPUT=false

PASS_COUNT=0
FAIL_COUNT=0
WARN_COUNT=0
SKIP_COUNT=0

TEMP_DIR=${TMPDIR:-/tmp}/medorbits-maintenance-$$


# =============================================================================
# 02. TEMPORARY DIRECTORY
# =============================================================================

if [ -L "${TMPDIR:-/tmp}" ] || [ ! -d "${TMPDIR:-/tmp}" ]; then
  printf '[ERROR] Temporary directory base is invalid.\n' >&2
  exit 1
fi

if ! (umask 077 && mkdir "$TEMP_DIR") 2>/dev/null; then
  printf '[ERROR] Cannot create private temporary directory.\n' >&2
  exit 1
fi

if [ -L "$TEMP_DIR" ] || [ ! -d "$TEMP_DIR" ]; then
  printf '[ERROR] Temporary directory validation failed.\n' >&2
  exit 1
fi

cleanup() {
  if [ -n "${TEMP_DIR:-}" ] &&
    [ -d "$TEMP_DIR" ] &&
    [ ! -L "$TEMP_DIR" ]; then
    rm -rf "$TEMP_DIR"
  fi
}

trap cleanup 0
trap 'exit 1' HUP INT TERM


# =============================================================================
# 03. OUTPUT HELPERS
# =============================================================================

pass() {
  PASS_COUNT=$((PASS_COUNT + 1))

  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[PASS] %s\n' "$*"
  fi
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))

  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[FAIL] %s\n' "$*" >&2
  fi
}

warn() {
  WARN_COUNT=$((WARN_COUNT + 1))

  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[WARN] %s\n' "$*" >&2
  fi
}

skip() {
  SKIP_COUNT=$((SKIP_COUNT + 1))

  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[SKIP] %s\n' "$*"
  fi
}

info() {
  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[INFO] %s\n' "$*"
  fi
}

error() {
  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[ERROR] %s\n' "$*" >&2
  fi
}

section() {
  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '\n[%s]\n' "$1"
  fi
}


# =============================================================================
# 04. HELP
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Global Maintenance CLI

Usage:
  sh shell/commands/maintenance.sh <command> [options]

Commands:
  status          Display project maintenance status
  check           Check project configuration and files
  dependencies    Inspect dependency manifests and lockfiles
  syntax          Validate shell script syntax
  logs            List application log file paths
  cache           Inspect supported cache directories
  clean-temp      Remove contents of approved cache directories
  validate        Run configured root repository validation
  version         Display CLI version
  help            Display this help

Options:
  --yes           Confirm cleanup operations
  --dry-run       Preview cleanup without removing files
  --json          Output machine-readable JSON summary
  --help, -h      Display help

Examples:
  sh shell/commands/maintenance.sh status
  sh shell/commands/maintenance.sh check
  sh shell/commands/maintenance.sh dependencies
  sh shell/commands/maintenance.sh syntax
  sh shell/commands/maintenance.sh cache
  sh shell/commands/maintenance.sh clean-temp --dry-run
  sh shell/commands/maintenance.sh clean-temp --yes
  sh shell/commands/maintenance.sh clean-temp --yes --dry-run
  sh shell/commands/maintenance.sh validate
  sh shell/commands/maintenance.sh check --json

Cleanup policy:
  Approved targets:
    .cache
    .pytest_cache
    .ruff_cache

  Cleanup does not target:
    node_modules
    .next
    dist
    build
    logs
    uploads
    user documents
    database files

Safety:
  - No production deployment or database reset.
  - No automatic dependency upgrades.
  - No environment files are sourced.
  - No shell scripts are executed during syntax checks.
  - Cleanup requires explicit --yes unless using --dry-run.

EOF
}


# =============================================================================
# 05. COMMAND VALIDATION
# =============================================================================

has_command() {
  command -v "$1" >/dev/null 2>&1
}

require_command() {
  if ! has_command "$1"; then
    error "Required command unavailable: $1"
    return 127
  fi

  return 0
}


# =============================================================================
# 06. PROJECT VALIDATION
# =============================================================================

check_project() {
  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    fail "Root package.json is missing."
    return 1
  fi

  if [ -L "$PROJECT_ROOT/package.json" ]; then
    fail "Root package.json is a symbolic link."
    return 1
  fi

  pass "Root package.json exists."
  return 0
}


# =============================================================================
# 07. NODE RUNTIME VALIDATION
# =============================================================================

check_runtime() {
  if ! has_command node; then
    fail "Node.js is unavailable."
    return 1
  fi

  if ! has_command npm; then
    fail "npm is unavailable."
    return 1
  fi

  if ! node -e '
    const [major, minor] = process.versions.node
      .split(".")
      .map(Number);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    process.exit(supported ? 0 : 1);
  '; then
    fail "Unsupported Node.js version; required ^22.19.0 || ^24.0.0 || >=26.0.0."
    return 1
  fi

  NPM_VERSION=$(npm --version) || {
    fail "Unable to determine npm version."
    return 1
  }

  if ! printf '%s\n' "$NPM_VERSION" | node -e '
    let input = "";

    process.stdin.on("data", chunk => {
      input += chunk;
    });

    process.stdin.on("end", () => {
      const match = input.trim().match(/^(\d+)\.(\d+)\.(\d+)/);

      if (!match) {
        process.exit(1);
      }

      const major = Number(match[1]);
      const minor = Number(match[2]);

      process.exit(
        major > 10 || (major === 10 && minor >= 9)
          ? 0
          : 1
      );
    });
  '; then
    fail "npm >=10.9.0 is required; found $NPM_VERSION."
    return 1
  fi

  pass "Node.js and npm versions are supported."
  return 0
}


# =============================================================================
# 08. JSON VALIDATION
# =============================================================================

check_json() {
  RELATIVE_FILE=$1
  JSON_FILE="$PROJECT_ROOT/$RELATIVE_FILE"

  if [ ! -f "$JSON_FILE" ]; then
    warn "Missing JSON file: $RELATIVE_FILE"
    return 1
  fi

  if [ -L "$JSON_FILE" ]; then
    fail "JSON file is a symbolic link: $RELATIVE_FILE"
    return 1
  fi

  if ! has_command node; then
    fail "Node.js is required to validate JSON."
    return 1
  fi

  if node -e '
    const fs = require("node:fs");

    try {
      const value = JSON.parse(
        fs.readFileSync(process.argv[1], "utf8")
      );

      if (
        value === null ||
        typeof value !== "object" ||
        Array.isArray(value)
      ) {
        process.exit(1);
      }
    } catch {
      process.exit(1);
    }
  ' "$JSON_FILE"; then
    pass "Valid JSON object: $RELATIVE_FILE"
    return 0
  fi

  fail "Invalid JSON object: $RELATIVE_FILE"
  return 1
}


# =============================================================================
# 09. PROJECT FILE CHECK
# =============================================================================

run_check() {
  section "Project configuration"

  check_project || return 1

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

  check_json package.json || FAILED=1
  check_json project.manifest.json || FAILED=1

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    if node -e '
      const fs = require("node:fs");

      try {
        const lock = JSON.parse(
          fs.readFileSync(process.argv[1], "utf8")
        );

        if (
          !lock ||
          ![2, 3].includes(lock.lockfileVersion)
        ) {
          process.exit(1);
        }
      } catch {
        process.exit(1);
      }
    ' "$PROJECT_ROOT/package-lock.json"; then
      pass "Root npm lockfile is valid."
    else
      fail "Root npm lockfile is invalid or unsupported."
      FAILED=1
    fi
  fi

  if [ "$FAILED" -ne 0 ]; then
    return 1
  fi

  return 0
}


# =============================================================================
# 10. DEPENDENCY METADATA
# =============================================================================

run_dependencies() {
  section "Dependency metadata"

  check_project || return 1
  require_command node || return 1

  check_json package.json || return 1

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    check_json package-lock.json || return 1
    pass "Root package lockfile exists."
  else
    fail "Root package-lock.json is missing."
    return 1
  fi

  if [ -f "$PROJECT_ROOT/shell/package.json" ]; then
    check_json shell/package.json || return 1
    pass "Nested shell package manifest exists."
  else
    warn "Nested shell package manifest is missing."
  fi

  if [ -f "$PROJECT_ROOT/shell/package-lock.json" ]; then
    check_json shell/package-lock.json || return 1
    pass "Nested shell lockfile exists."
  else
    info "No nested shell lockfile found."
    info "Root lockfile remains authoritative unless workspaces are configured."
  fi

  if node -e '
    const fs = require("node:fs");

    try {
      const root = JSON.parse(
        fs.readFileSync("package.json", "utf8")
      );

      const nestedPath = "shell/package.json";

      if (!fs.existsSync(nestedPath)) {
        process.exit(0);
      }

      const nested = JSON.parse(
        fs.readFileSync(nestedPath, "utf8")
      );

      if (root.workspaces) {
        process.exit(0);
      }

      if (nested.name !== "@medorbits/shell") {
        process.exit(1);
      }

      if (nested.private !== true) {
        process.exit(1);
      }
    } catch {
      process.exit(1);
    }
  '; then
    pass "Dependency package metadata is consistent with the configured nested-package model."
  else
    warn "Nested shell package metadata needs review."
  fi

  return 0
}


# =============================================================================
# 11. SHELL SYNTAX VALIDATION
# =============================================================================

run_syntax() {
  section "Shell syntax validation"

  check_project || return 1
  require_command find || return 1
  require_command sh || return 1

  if [ ! -d "$PROJECT_ROOT/shell" ]; then
    fail "Shell directory is missing."
    return 1
  fi

  SCRIPT_LIST="$TEMP_DIR/shell-files.txt"

  if ! find "$PROJECT_ROOT/shell" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ -o \
      -name vendor \
    \) -prune -o \
    -type f -name '*.sh' -print >"$SCRIPT_LIST"; then
    fail "Unable to discover shell scripts."
    return 1
  fi

  FAILED=0
  SCRIPT_COUNT=0

  while IFS= read -r SCRIPT; do
    [ -n "$SCRIPT" ] || continue

    SCRIPT_COUNT=$((SCRIPT_COUNT + 1))

    if sh -n "$SCRIPT" 2>/dev/null; then
      pass "Syntax valid: ${SCRIPT#"$PROJECT_ROOT"/}"
    else
      fail "Syntax invalid: ${SCRIPT#"$PROJECT_ROOT"/}"
      FAILED=1
    fi
  done <"$SCRIPT_LIST"

  if [ "$SCRIPT_COUNT" -eq 0 ]; then
    warn "No shell scripts were discovered."
  else
    info "Shell scripts inspected: $SCRIPT_COUNT"
  fi

  [ "$FAILED" -eq 0 ]
}


# =============================================================================
# 12. LOG INSPECTION
# =============================================================================

run_logs() {
  section "Application log inspection"

  LOG_DIR="$PROJECT_ROOT/logs"

  if [ ! -d "$LOG_DIR" ]; then
    info "Logs directory does not exist."
    skip "No application log directory available."
    return 0
  fi

  if [ -L "$LOG_DIR" ]; then
    fail "Logs directory is a symbolic link."
    return 1
  fi

  require_command find || return 1

  LOG_LIST="$TEMP_DIR/log-files.txt"

  if ! find "$LOG_DIR" -type f -name '*.log' -print >"$LOG_LIST"; then
    fail "Unable to enumerate log files."
    return 1
  fi

  LOG_COUNT=0

  while IFS= read -r LOG_FILE; do
    [ -n "$LOG_FILE" ] || continue

    LOG_COUNT=$((LOG_COUNT + 1))
    info "Log file: ${LOG_FILE#"$PROJECT_ROOT"/}"
  done <"$LOG_LIST"

  info "Log files discovered: $LOG_COUNT"
  info "Log contents were not read."
}


# =============================================================================
# 13. CACHE INSPECTION
# =============================================================================

run_cache() {
  section "Cache inspection"

  for RELATIVE_CACHE in \
    .cache \
    .mypy_cache \
    .pytest_cache \
    .ruff_cache \
    node_modules/.cache
  do
    CACHE_DIR="$PROJECT_ROOT/$RELATIVE_CACHE"

    if [ -L "$CACHE_DIR" ]; then
      warn "Cache path is a symbolic link: $RELATIVE_CACHE"
    elif [ -d "$CACHE_DIR" ]; then
      pass "Cache directory exists: $RELATIVE_CACHE"
    else
      info "Cache directory not present: $RELATIVE_CACHE"
    fi
  done
}


# =============================================================================
# 14. CLEANUP TARGET VALIDATION
# =============================================================================

validate_cleanup_target() {
  TARGET=$1
  EXPECTED="$PROJECT_ROOT/$2"

  if [ "$TARGET" != "$EXPECTED" ]; then
    fail "Cleanup target does not match approved path."
    return 1
  fi

  case "$TARGET" in
    "$PROJECT_ROOT/.cache"|\
    "$PROJECT_ROOT/.pytest_cache"|\
    "$PROJECT_ROOT/.ruff_cache")
      ;;
    *)
      fail "Cleanup target is not approved."
      return 1
      ;;
  esac

  if [ -L "$TARGET" ]; then
    fail "Symbolic-link cleanup target is prohibited: ${TARGET#"$PROJECT_ROOT"/}"
    return 1
  fi

  if [ -e "$TARGET" ] && [ ! -d "$TARGET" ]; then
    fail "Cleanup target is not a directory: ${TARGET#"$PROJECT_ROOT"/}"
    return 1
  fi

  return 0
}


# =============================================================================
# 15. SAFE TEMPORARY CACHE CLEANUP
# =============================================================================

run_clean_temp() {
  section "Approved cache cleanup"

  if [ "$CONFIRM" != "true" ] && [ "$DRY_RUN" != "true" ]; then
    error "Cleanup requires --yes or --dry-run."
    return 2
  fi

  require_command find || return 1
  require_command rm || return 1

  FAILED=0

  for RELATIVE_TARGET in \
    .cache \
    .pytest_cache \
    .ruff_cache
  do
    TARGET="$PROJECT_ROOT/$RELATIVE_TARGET"

    validate_cleanup_target "$TARGET" "$RELATIVE_TARGET" || {
      FAILED=1
      continue
    }

    if [ ! -d "$TARGET" ]; then
      info "Skipping absent directory: $RELATIVE_TARGET"
      continue
    fi

    if [ "$DRY_RUN" = "true" ]; then
      info "Dry-run: contents would be removed from $RELATIVE_TARGET"

      if ! find "$TARGET" -mindepth 1 -maxdepth 1 -print; then
        fail "Unable to inspect cleanup contents: $RELATIVE_TARGET"
        FAILED=1
      fi

      continue
    fi

    info "Cleaning approved cache: $RELATIVE_TARGET"

    if find "$TARGET" -mindepth 1 -maxdepth 1 \
      -exec rm -rf {} \;; then
      pass "Cleaned approved cache: $RELATIVE_TARGET"
    else
      fail "Cache cleanup failed: $RELATIVE_TARGET"
      FAILED=1
    fi
  done

  [ "$FAILED" -eq 0 ]
}


# =============================================================================
# 16. ROOT VALIDATION SCRIPT
# =============================================================================

run_validate() {
  section "Repository validation"

  check_project || return 1
  require_command node || return 1
  require_command npm || return 1

  if ! node -e '
    const fs = require("node:fs");

    try {
      const pkg = JSON.parse(
        fs.readFileSync("package.json", "utf8")
      );

      process.exit(
        typeof pkg.scripts?.validate === "string" &&
        pkg.scripts.validate.trim().length > 0
          ? 0
          : 1
      );
    } catch {
      process.exit(1);
    }
  '; then
    error "Root npm script 'validate' is not configured."
    return 2
  fi

  if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    warn "node_modules is missing; validation may fail."
  fi

  info "Running root repository validation."

  if npm --prefix "$PROJECT_ROOT" run validate; then
    pass "Root repository validation completed."
    return 0
  else
    VALIDATION_STATUS=$?
    fail "Root repository validation failed."
    return "$VALIDATION_STATUS"
  fi
}


# =============================================================================
# 17. STATUS
# =============================================================================

run_status() {
  section "Maintenance status"

  check_project || return 1
  check_runtime || return 1

  APP_VERSION=$(node -e '
    const fs = require("node:fs");

    try {
      const pkg = JSON.parse(
        fs.readFileSync("package.json", "utf8")
      );

      process.stdout.write(String(pkg.version || "unknown"));
    } catch {
      process.stdout.write("unknown");
      process.exitCode = 1;
    }
  ' 2>/dev/null) || APP_VERSION=unknown

  pass "Project root identified."
  info "Application: MedOrbits Global"
  info "Package version: $APP_VERSION"
  info "Expected project version: $PROJECT_VERSION"
  info "Maintenance CLI version: $CLI_VERSION"
  info "Project root: $PROJECT_ROOT"

  if [ "$APP_VERSION" != "$PROJECT_VERSION" ]; then
    warn "Root package version differs from the expected project version."
  fi

  if [ -d "$PROJECT_ROOT/node_modules" ]; then
    pass "Dependency directory exists."
  else
    warn "Dependency directory is missing."
  fi

  if [ -f "$PROJECT_ROOT/.env" ]; then
    if [ -L "$PROJECT_ROOT/.env" ]; then
      fail "Root .env is a symbolic link."
    else
      pass "Root .env file exists; its contents were not read."
    fi
  else
    info "Root .env file is not present."
  fi
}


# =============================================================================
# 18. ARGUMENT PARSING
# =============================================================================

COMMAND=${1:-help}

if [ "$#" -gt 0 ]; then
  shift
fi

while [ "$#" -gt 0 ]; do
  case "$1" in
    --yes)
      CONFIRM=true
      ;;

    --dry-run)
      DRY_RUN=true
      ;;

    --json)
      JSON_OUTPUT=true
      ;;

    --help|-h)
      COMMAND=help
      ;;

    *)
      error "Unsupported option: $1"
      usage >&2
      exit 2
      ;;
  esac

  shift
done


# =============================================================================
# 19. COMMAND DISPATCH
# =============================================================================

cd "$PROJECT_ROOT"

case "$COMMAND" in
  status)
    run_status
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

  version|--version|-v)
    printf '%s %s\n' "$APP_NAME" "$CLI_VERSION"
    exit 0
    ;;

  help|-h|--help)
    usage
    exit 0
    ;;

  *)
    error "Unknown command: $COMMAND"
    usage >&2
    exit 2
    ;;
esac


# =============================================================================
# 20. JSON SUMMARY
# =============================================================================

if [ "$JSON_OUTPUT" = "true" ]; then
  STATUS=completed

  if [ "$FAIL_COUNT" -gt 0 ]; then
    STATUS=failed
  elif [ "$WARN_COUNT" -gt 0 ]; then
    STATUS=warning
  fi

  printf '{\n'
  printf '  "tool": "%s",\n' "$APP_NAME"
  printf '  "version": "%s",\n' "$CLI_VERSION"
  printf '  "projectVersion": "%s",\n' "$PROJECT_VERSION"
  printf '  "status": "%s",\n' "$STATUS"
  printf '  "passed": %s,\n' "$PASS_COUNT"
  printf '  "failed": %s,\n' "$FAIL_COUNT"
  printf '  "warnings": %s,\n' "$WARN_COUNT"
  printf '  "skipped": %s\n' "$SKIP_COUNT"
  printf '}\n'
else
  printf '\n'
  printf '%s\n' '=============================================='
  printf '%s\n' 'MEDORBITS MAINTENANCE SUMMARY'
  printf '%s\n' '=============================================='
  printf 'Passed:   %s\n' "$PASS_COUNT"
  printf 'Failed:   %s\n' "$FAIL_COUNT"
  printf 'Warnings: %s\n' "$WARN_COUNT"
  printf 'Skipped:  %s\n' "$SKIP_COUNT"
  printf '%s\n' '=============================================='
fi


# =============================================================================
# 21. FINAL EXIT POLICY
# =============================================================================

if [ "$FAIL_COUNT" -gt 0 ]; then
  exit 1
fi

exit 0

# =============================================================================
# END OF FILE
# =============================================================================
