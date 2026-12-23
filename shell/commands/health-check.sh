#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# APPLICATION HEALTH CHECK
#
# File: shell/commands/health-check.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-APPLICATION-HEALTH-002
# Runtime: POSIX sh
#
# Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
# npm: >=10.9.0
# Python: >=3.12 (optional)
# Database: PostgreSQL
#
# Commands:
#   all
#   application
#   runtime
#   database
#   http
#   shell
#   summary
#   version
#   help
#
# Options:
#   --json
#   --strict
#   --url URL
# =============================================================================

set -eu


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME="medorbits-health-check"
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

PASS_COUNT=0
FAIL_COUNT=0
WARN_COUNT=0
SKIP_COUNT=0

JSON_OUTPUT=false
STRICT_MODE=false

HTTP_URL=${MEDORBITS_HEALTH_URL:-}

TEMP_BASE=${TMPDIR:-/tmp}
TEMP_DIR="$TEMP_BASE/medorbits-health-$$"


# =============================================================================
# 02. TEMPORARY DIRECTORY
# =============================================================================

if [ -L "$TEMP_BASE" ] || [ ! -d "$TEMP_BASE" ]; then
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

cd "$PROJECT_ROOT"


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
MedOrbits Global Application Health Check

Usage:
  sh shell/commands/health-check.sh <command> [options]

Commands:
  all          Run all health checks
  application  Check application files and entry points
  runtime      Check Node.js, npm and optional Python
  database     Check PostgreSQL configuration
  http         Check an HTTP health endpoint
  shell        Check shell command files
  summary      Display health-check counters
  version      Display CLI version
  help         Display help

Options:
  --json       Output machine-readable JSON summary
  --strict     Treat warnings as failures
  --url URL    HTTP health endpoint to check
  --help, -h   Display help

Environment:
  MEDORBITS_HEALTH_URL
      Optional HTTP health endpoint.

  DATABASE_CLIENT
      Must be postgres when specified.

  DATABASE_URL
      PostgreSQL connection string supplied by the runtime.

Examples:
  sh shell/commands/health-check.sh all
  sh shell/commands/health-check.sh runtime
  sh shell/commands/health-check.sh database
  sh shell/commands/health-check.sh http --url https://medorbits.in/api/health
  sh shell/commands/health-check.sh all --strict
  sh shell/commands/health-check.sh all --json

Safety:
  - No services are restarted.
  - No configuration is modified.
  - No migrations are executed.
  - No environment files are sourced.
  - No database credentials are printed.
  - Database configuration checks do not imply live connectivity.

EOF
}


# =============================================================================
# 05. COMMAND AVAILABILITY
# =============================================================================

has_command() {
  command -v "$1" >/dev/null 2>&1
}


# =============================================================================
# 06. APPLICATION FILE CHECK
# =============================================================================

check_application() {
  section "Application"

  FAILED=0

  for FILE in \
    package.json \
    package-lock.json \
    server.js
  do
    if [ -f "$PROJECT_ROOT/$FILE" ] &&
      [ ! -L "$PROJECT_ROOT/$FILE" ]; then
      pass "Application file exists: $FILE"
    else
      fail "Required application file missing or invalid: $FILE"
      FAILED=1
    fi
  done

  if [ -f "$PROJECT_ROOT/project.manifest.json" ]; then
    pass "Project manifest exists."
  else
    warn "Project manifest not found."
  fi

  if [ -d "$PROJECT_ROOT/src" ]; then
    pass "Source directory exists."
  else
    warn "Source directory not found."
  fi

  if [ -d "$PROJECT_ROOT/apps/web" ]; then
    pass "Frontend application directory exists."
  else
    info "Optional apps/web directory not present."
  fi

  if [ -d "$PROJECT_ROOT/public" ]; then
    pass "Root public directory exists."
  else
    info "Root public directory not present."
  fi

  if [ -f "$PROJECT_ROOT/manifest.json" ]; then
    pass "Root PWA manifest exists."
  elif [ -f "$PROJECT_ROOT/public/manifest.json" ]; then
    pass "Public PWA manifest exists."
  else
    info "No root-level PWA manifest discovered."
  fi

  if [ -f "$PROJECT_ROOT/service-worker.js" ] ||
    [ -f "$PROJECT_ROOT/public/service-worker.js" ] ||
    [ -f "$PROJECT_ROOT/sw.js" ] ||
    [ -f "$PROJECT_ROOT/public/sw.js" ]; then
    pass "A conventional service-worker file exists."
  else
    info "No conventional service-worker file discovered."
  fi

  if [ "$FAILED" -ne 0 ]; then
    return 1
  fi

  return 0
}


# =============================================================================
# 07. NODE.JS VALIDATION
# =============================================================================

check_node() {
  section "Node.js"

  if ! has_command node; then
    fail "Node.js executable is unavailable."
    return 1
  fi

  VERSION=$(node -p 'process.versions.node') || {
    fail "Unable to determine Node.js version."
    return 1
  }

  if node -e '
    const [major, minor] = process.versions.node
      .split(".")
      .map(Number);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    process.exit(supported ? 0 : 1);
  '; then
    pass "Supported Node.js version: $VERSION"
    return 0
  fi

  fail "Unsupported Node.js version: $VERSION"
  fail "Required: ^22.19.0 || ^24.0.0 || >=26.0.0."
  return 1
}


# =============================================================================
# 08. NPM VALIDATION
# =============================================================================

check_npm() {
  section "npm"

  if ! has_command npm; then
    fail "npm executable is unavailable."
    return 1
  fi

  if ! has_command node; then
    fail "Node.js is required to validate npm version."
    return 1
  fi

  VERSION=$(npm --version) || {
    fail "Unable to determine npm version."
    return 1
  }

  if ! printf '%s\n' "$VERSION" | node -e '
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
    fail "npm >=10.9.0 required; found $VERSION."
    return 1
  fi

  pass "Supported npm version: $VERSION"
  return 0
}


# =============================================================================
# 09. PYTHON VALIDATION
# =============================================================================

check_python() {
  section "Python"

  PYTHON=""

  if has_command python3; then
    PYTHON=python3
  elif has_command python; then
    PYTHON=python
  fi

  if [ -z "$PYTHON" ]; then
    skip "Python is optional and is not installed."
    return 0
  fi

  VERSION=$("$PYTHON" --version 2>&1) || {
    warn "Python version could not be determined."
    return 0
  }

  if "$PYTHON" -c '
import sys
raise SystemExit(0 if sys.version_info >= (3, 12) else 1)
'; then
    pass "$VERSION"
  else
    warn "Python 3.12 or newer is recommended; found $VERSION."
  fi

  return 0
}


# =============================================================================
# 10. SHELL SCRIPT VALIDATION
# =============================================================================

check_shell() {
  section "Shell scripts"

  if [ ! -d "$PROJECT_ROOT/shell" ]; then
    fail "Shell directory is missing."
    return 1
  fi

  if ! has_command find; then
    fail "find command is unavailable."
    return 1
  fi

  if ! has_command sh; then
    fail "POSIX sh is unavailable."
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

  SCRIPT_COUNT=0
  FAILED=0

  while IFS= read -r SCRIPT; do
    [ -n "$SCRIPT" ] || continue

    SCRIPT_COUNT=$((SCRIPT_COUNT + 1))

    if sh -n "$SCRIPT" 2>/dev/null; then
      pass "Valid shell syntax: ${SCRIPT#"$PROJECT_ROOT"/}"
    else
      fail "Invalid shell syntax: ${SCRIPT#"$PROJECT_ROOT"/}"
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
# 11. DATABASE CONFIGURATION
# =============================================================================

check_database() {
  section "PostgreSQL database"

  if [ "${DATABASE_CLIENT:-postgres}" != "postgres" ]; then
    fail "Unsupported DATABASE_CLIENT; PostgreSQL is required."
    return 1
  fi

  if [ -z "${DATABASE_URL:-}" ]; then
    warn "DATABASE_URL is not available in the process environment."
  else
    if node -e '
      const value = process.env.DATABASE_URL;

      try {
        if (!value || value.length > 8192) {
          process.exit(1);
        }

        const parsed = new URL(value);

        if (
          parsed.protocol !== "postgres:" &&
          parsed.protocol !== "postgresql:"
        ) {
          process.exit(1);
        }

        if (!parsed.hostname || !parsed.pathname ||
            parsed.pathname === "/") {
          process.exit(1);
        }

        if (parsed.port &&
            (!/^\d+$/.test(parsed.port) ||
             Number(parsed.port) < 1 ||
             Number(parsed.port) > 65535)) {
          process.exit(1);
        }

        process.exit(0);
      } catch {
        process.exit(1);
      }
    '; then
      pass "PostgreSQL DATABASE_URL is syntactically valid."
    else
      fail "DATABASE_URL is not a valid PostgreSQL connection URL."
    fi
  fi

  if [ -f "$PROJECT_ROOT/.env" ]; then
    if [ -L "$PROJECT_ROOT/.env" ]; then
      fail "Root .env is a symbolic link."
    else
      pass "Root .env exists; its contents were not read."
    fi
  else
    info "Root .env file is not present."
  fi

  if [ -f "$PROJECT_ROOT/shell/commands/database.sh" ]; then
    pass "Database command utility exists."
  else
    warn "Database command utility not found."
  fi

  if has_command node && [ -f "$PROJECT_ROOT/package.json" ]; then
    if node -e '
      const fs = require("node:fs");

      try {
        const pkg = JSON.parse(
          fs.readFileSync("package.json", "utf8")
        );

        const scripts = pkg.scripts || {};

        process.exit(
          typeof scripts["db:check"] === "string" ||
          typeof scripts["database:check"] === "string"
            ? 0
            : 1
        );
      } catch {
        process.exit(1);
      }
    '; then
      pass "Database connectivity script is configured."
    else
      skip "No recognized database connectivity npm script is configured."
    fi
  else
    skip "Cannot inspect database npm scripts."
  fi

  skip "Live PostgreSQL connectivity has not been tested."

  return 0
}


# =============================================================================
# 12. HTTP URL VALIDATION
# =============================================================================

validate_http_url() {
  if [ -z "$HTTP_URL" ]; then
    fail "No HTTP health endpoint was supplied."
    return 1
  fi

  if [ "${#HTTP_URL}" -gt 2048 ]; then
    fail "Health URL exceeds the supported length."
    return 1
  fi

  case "$HTTP_URL" in
    https://*|http://*)
      ;;
    *)
      fail "Health URL must use HTTP or HTTPS."
      return 1
      ;;
  esac

  if ! node -e '
    try {
      const url = new URL(process.argv[1]);

      if (
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password
      ) {
        process.exit(1);
      }

      process.exit(0);
    } catch {
      process.exit(1);
    }
  ' "$HTTP_URL"; then
    fail "Health URL is malformed or contains embedded credentials."
    return 1
  fi

  return 0
}


# =============================================================================
# 13. HTTP ENDPOINT CHECK
# =============================================================================

check_http() {
  section "HTTP endpoint"

  if [ -z "$HTTP_URL" ]; then
    skip "No health URL supplied; use --url or MEDORBITS_HEALTH_URL."
    return 0
  fi

  if ! validate_http_url; then
    return 1
  fi

  if has_command curl; then
    HTTP_STATUS=$(
      curl \
        --silent \
        --output /dev/null \
        --write-out '%{http_code}' \
        --connect-timeout 5 \
        --max-time 15 \
        --max-redirs 0 \
        --proto '=http,https' \
        "$HTTP_URL" 2>/dev/null
    ) || {
      fail "HTTP health endpoint is unreachable."
      return 1
    }

    case "$HTTP_STATUS" in
      200|204)
        pass "HTTP health endpoint returned $HTTP_STATUS."
        ;;
      100|101|102|103|2??|3??|4??|5??)
        fail "HTTP health endpoint returned $HTTP_STATUS."
        ;;
      *)
        fail "Unexpected HTTP status response."
        ;;
    esac

    return 0
  fi

  if has_command wget; then
    if wget \
      --quiet \
      --timeout=15 \
      --tries=1 \
      --server-response \
      --spider \
      "$HTTP_URL" 2>"$TEMP_DIR/wget-response.txt"; then
      pass "HTTP health endpoint is reachable."
    else
      fail "HTTP health endpoint request failed."
      return 1
    fi

    warn "wget spider check confirms reachability, not an exact HTTP status."
    return 0
  fi

  skip "Neither curl nor wget is available."
  return 0
}


# =============================================================================
# 14. ALL CHECKS
# =============================================================================

run_all() {
  check_application
  check_node
  check_npm
  check_python
  check_shell
  check_database
  check_http
}


# =============================================================================
# 15. SUMMARY
# =============================================================================

show_summary() {
  printf '\n'
  printf '%s\n' '=============================================='
  printf '%s\n' 'MEDORBITS APPLICATION HEALTH SUMMARY'
  printf '%s\n' '=============================================='
  printf 'Passed:   %s\n' "$PASS_COUNT"
  printf 'Failed:   %s\n' "$FAIL_COUNT"
  printf 'Warnings: %s\n' "$WARN_COUNT"
  printf 'Skipped:  %s\n' "$SKIP_COUNT"
  printf '%s\n' '=============================================='
}

show_json_summary() {
  STATUS=passed

  if [ "$FAIL_COUNT" -gt 0 ]; then
    STATUS=failed
  elif [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
    STATUS=failed
  fi

  printf '{\n'
  printf '  "tool": "%s",\n' "$APP_NAME"
  printf '  "version": "%s",\n' "$CLI_VERSION"
  printf '  "projectVersion": "%s",\n' "$PROJECT_VERSION"
  printf '  "status": "%s",\n' "$STATUS"
  printf '  "passed": %s,\n' "$PASS_COUNT"
  printf '  "failed": %s,\n' "$FAIL_COUNT"
  printf '  "warnings": %s,\n' "$WARN_COUNT"
  printf '  "skipped": %s,\n' "$SKIP_COUNT"
  printf '  "strict": %s\n' "$STRICT_MODE"
  printf '}\n'
}


# =============================================================================
# 16. ARGUMENT PARSING
# =============================================================================

COMMAND=${1:-help}

if [ "$#" -gt 0 ]; then
  shift
fi

while [ "$#" -gt 0 ]; do
  case "$1" in
    --json)
      JSON_OUTPUT=true
      ;;

    --strict)
      STRICT_MODE=true
      ;;

    --url)
      shift

      if [ "$#" -eq 0 ] || [ -z "$1" ]; then
        printf '[ERROR] --url requires a non-empty URL.\n' >&2
        exit 2
      fi

      HTTP_URL=$1
      ;;

    --help|-h)
      COMMAND=help
      ;;

    *)
      printf '[ERROR] Unknown option: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac

  shift
done


# =============================================================================
# 17. COMMAND DISPATCH
# =============================================================================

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
    if [ "$JSON_OUTPUT" = "true" ]; then
      show_json_summary
    else
      show_summary
    fi

    exit 0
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
    printf '[ERROR] Unknown command: %s\n' "$COMMAND" >&2
    usage >&2
    exit 2
    ;;
esac


# =============================================================================
# 18. FINAL REPORT
# =============================================================================

if [ "$JSON_OUTPUT" = "true" ]; then
  show_json_summary
else
  show_summary
fi


# =============================================================================
# 19. EXIT POLICY
# =============================================================================

if [ "$FAIL_COUNT" -gt 0 ]; then
  exit 1
fi

if [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
  exit 1
fi

exit 0

# =============================================================================
# END OF FILE
# =============================================================================
