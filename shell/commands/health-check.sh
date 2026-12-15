#!/usr/bin/env sh
# =============================================================================
# MEDORBITS APPLICATION HEALTH CHECK
# File: shell/commands/health-check.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
# =============================================================================

set -eu

APP_NAME="medorbits-health-check"
CLI_VERSION="1.0.0"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd -P)"

PASS_COUNT=0
FAIL_COUNT=0
WARN_COUNT=0
SKIP_COUNT=0

JSON_OUTPUT="false"
STRICT_MODE="false"
HTTP_URL="${MEDORBITS_HEALTH_URL:-}"

# Output helpers.
pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  printf '[PASS] %s\n' "$*"
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf '[FAIL] %s\n' "$*" >&2
}

warn() {
  WARN_COUNT=$((WARN_COUNT + 1))
  printf '[WARN] %s\n' "$*" >&2
}

skip() {
  SKIP_COUNT=$((SKIP_COUNT + 1))
  printf '[SKIP] %s\n' "$*"
}

section() {
  printf '\n[%s]\n' "$1"
}

usage() {
  cat <<'EOF'
MedOrbits Health Check

Usage:
  sh shell/commands/health-check.sh <command> [options]

Commands:
  all          Run all health checks
  application  Check application files and entry points
  runtime      Check Node.js, npm and Python
  database     Check database configuration and connectivity
  http         Check an HTTP health endpoint
  shell        Check shell command files
  summary      Display health-check counters
  version      Display CLI version
  help         Display help

Options:
  --json       Output machine-readable summary
  --strict     Treat warnings as failures
  --url URL    HTTP health endpoint to check

Environment:
  MEDORBITS_HEALTH_URL
      Optional HTTP health endpoint.

Examples:
  sh shell/commands/health-check.sh all
  sh shell/commands/health-check.sh runtime
  sh shell/commands/health-check.sh http --url https://medorbits.in/api/health
  sh shell/commands/health-check.sh all --strict

This utility does not restart services, alter configuration,
run migrations, or modify application data.

EOF
}

# Check command availability.
has_command() {
  command -v "$1" >/dev/null 2>&1
}

# Validate project files.
check_application() {
  section "Application"

  for FILE in \
    package.json \
    package-lock.json \
    server.js \
    project.manifest.json
  do
    if [ -f "$PROJECT_ROOT/$FILE" ]; then
      pass "Required file exists: $FILE"
    else
      fail "Required file missing: $FILE"
    fi
  done

  if [ -d "$PROJECT_ROOT/src" ]; then
    pass "Source directory exists"
  else
    warn "Source directory not found"
  fi

  if [ -d "$PROJECT_ROOT/public" ]; then
    pass "Public directory exists"
  else
    warn "Public directory not found"
  fi

  if [ -f "$PROJECT_ROOT/manifest.json" ]; then
    pass "PWA manifest exists"
  else
    warn "PWA manifest not found"
  fi

  if [ -f "$PROJECT_ROOT/service-worker.js" ]; then
    pass "Service worker exists"
  else
    warn "Service worker not found"
  fi
}

# Validate Node.js.
check_node() {
  section "Node.js"

  if ! has_command node; then
    fail "Node.js executable is unavailable"
    return
  fi

  VERSION="$(node -p 'process.versions.node')"

  if node -e '
    const [major, minor] = process.versions.node.split(".").map(Number);
    process.exit(
      major > 22 || (major === 22 && minor >= 13) ? 0 : 1
    );
  '; then
    pass "Node.js version: $VERSION"
  else
    fail "Node.js >=22.13.0 required; found $VERSION"
  fi
}

# Validate npm.
check_npm() {
  section "npm"

  if ! has_command npm; then
    fail "npm executable is unavailable"
    return
  fi

  VERSION="$(npm --version)"

  if ! printf '%s\n' "$VERSION" | node -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const [major, minor] = input.trim().split(".").map(Number);
      process.exit(
        major > 10 || (major === 10 && minor >= 8) ? 0 : 1
      );
    });
  '; then
    fail "npm >=10.8.0 required; found $VERSION"
  else
    pass "npm version: $VERSION"
  fi
}

# Validate Python.
check_python() {
  section "Python"

  PYTHON=""

  if has_command python3; then
    PYTHON="python3"
  elif has_command python; then
    PYTHON="python"
  fi

  if [ -z "$PYTHON" ]; then
    warn "Python is not installed"
    return
  fi

  VERSION="$("$PYTHON" --version 2>&1)"

  if "$PYTHON" -c '
import sys
raise SystemExit(0 if sys.version_info >= (3, 12) else 1)
'; then
    pass "$VERSION"
  else
    fail "Python >=3.12 required; found $VERSION"
  fi
}

# Validate shell command files.
check_shell() {
  section "Shell commands"

  if [ ! -d "$PROJECT_ROOT/shell" ]; then
    fail "Shell directory is missing"
    return
  fi

  find "$PROJECT_ROOT/shell" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ \
    \) -prune -o \
    -type f -name '*.sh' -print >"${TMPDIR:-/tmp}/medorbits-health-files-$$"

  SCRIPT_LIST="${TMPDIR:-/tmp}/medorbits-health-files-$$"

  while IFS= read -r SCRIPT; do
    [ -n "$SCRIPT" ] || continue

    if sh -n "$SCRIPT" 2>/dev/null; then
      pass "Shell syntax: ${SCRIPT#"$PROJECT_ROOT"/}"
    else
      fail "Invalid shell syntax: ${SCRIPT#"$PROJECT_ROOT"/}"
    fi
  done <"$SCRIPT_LIST"

  rm -f "$SCRIPT_LIST"
}

# Check database configuration.
check_database() {
  section "Database"

  if [ -n "${DATABASE_URL:-}" ]; then
    pass "DATABASE_URL is available in process environment"
  else
    warn "DATABASE_URL is not available"
  fi

  if [ -f "$PROJECT_ROOT/.env" ]; then
    pass ".env file exists; contents not inspected"
  else
    warn ".env file not found"
  fi

  if [ -f "$PROJECT_ROOT/shell/commands/database.sh" ]; then
    pass "Database command utility exists"
  else
    warn "Database command utility not found"
  fi

  if has_command npm && [ -f "$PROJECT_ROOT/package.json" ] && has_command node; then
    if node -e '
      const fs = require("node:fs");
      const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
      const scripts = pkg.scripts ?? {};
      process.exit(
        scripts["db:check"] || scripts["database:check"] ? 0 : 1
      );
    '; then
      pass "Database connectivity script is configured"
    else
      skip "No database connectivity script is configured"
    fi
  else
    skip "Cannot inspect database scripts"
  fi

  # This check does not establish a live database connection.
  skip "Live PostgreSQL connectivity has not been tested"
}

# HTTP endpoint check.
check_http() {
  section "HTTP endpoint"

  if [ -z "$HTTP_URL" ]; then
    skip "No health URL supplied; use --url or MEDORBITS_HEALTH_URL"
    return
  fi

  case "$HTTP_URL" in
    https://*|http://*)
      ;;
    *)
      fail "Health URL must use HTTP or HTTPS"
      return
      ;;
  esac

  if has_command curl; then
    HTTP_STATUS="$(
      curl \
        --silent \
        --show-error \
        --output /dev/null \
        --write-out '%{http_code}' \
        --connect-timeout 5 \
        --max-time 15 \
        "$HTTP_URL" 2>/dev/null
    )" || {
      fail "HTTP health endpoint is unreachable"
      return
    }

    case "$HTTP_STATUS" in
      200|204)
        pass "HTTP health endpoint returned $HTTP_STATUS"
        ;;
      *)
        fail "HTTP health endpoint returned $HTTP_STATUS"
        ;;
    esac
  elif has_command wget; then
    if wget --quiet --timeout=15 --spider "$HTTP_URL"; then
      pass "HTTP endpoint is reachable"
    else
      fail "HTTP endpoint request failed"
    fi
  else
    skip "Neither curl nor wget is available"
  fi
}

# Run all health checks.
run_all() {
  check_application
  check_node
  check_npm
  check_python
  check_shell
  check_database
  check_http
}

# Summary output.
show_summary() {
  printf '\nMedOrbits Health Summary\n'
  printf '%s\n' '-----------------------'
  printf 'Passed:   %s\n' "$PASS_COUNT"
  printf 'Failed:   %s\n' "$FAIL_COUNT"
  printf 'Warnings: %s\n' "$WARN_COUNT"
  printf 'Skipped:  %s\n' "$SKIP_COUNT"
}

show_json_summary() {
  printf '{\n'
  printf '  "tool": "%s",\n' "$APP_NAME"
  printf '  "version": "%s",\n' "$CLI_VERSION"
  printf '  "project": "MedOrbits",\n'
  printf '  "status": "%s",\n' "$(
    if [ "$FAIL_COUNT" -gt 0 ]; then
      printf 'failed'
    elif [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
      printf 'warning'
    else
      printf 'passed'
    fi
  )"
  printf '  "passed": %s,\n' "$PASS_COUNT"
  printf '  "failed": %s,\n' "$FAIL_COUNT"
  printf '  "warnings": %s,\n' "$WARN_COUNT"
  printf '  "skipped": %s\n' "$SKIP_COUNT"
  printf '}\n'
}

# Parse command-line arguments.
COMMAND="${1:-help}"

if [ "$#" -gt 0 ]; then
  shift
fi

while [ "$#" -gt 0 ]; do
  case "$1" in
    --json)
      JSON_OUTPUT="true"
      ;;
    --strict)
      STRICT_MODE="true"
      ;;
    --url)
      shift
      if [ "$#" -eq 0 ]; then
        printf '[ERROR] --url requires a value\n' >&2
        exit 2
      fi
      HTTP_URL="$1"
      ;;
    --help|-h)
      COMMAND="help"
      ;;
    *)
      printf '[ERROR] Unknown option: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

# Command dispatch.
case "$COMMAND" in
  all)
    run_all
    ;;
  application)
    check_application
    ;;
  runtime)
    check_node
    check_npm
    check_python
    ;;
  database)
    check_database
    ;;
  http)
    check_http
    ;;
  shell)
    check_shell
    ;;
  summary)
    show_summary
    exit 0
    ;;
  version)
    printf '%s %s\n' "$APP_NAME" "$CLI_VERSION"
    exit 0
    ;;
  help|-h|--help)
    usage
    exit 0
    ;;
  *)
    printf '[ERROR] Unknown command: %s\n' "$COMMAND" >&2
    usage >&2
    exit 2
    ;;
esac

# Final report.
if [ "$JSON_OUTPUT" = "true" ]; then
  show_json_summary
else
  show_summary
fi

if [ "$FAIL_COUNT" -gt 0 ]; then
  exit 1
fi

if [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
  exit 1
fi

exit 0
