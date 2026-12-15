#!/usr/bin/env sh
# =============================================================================
# MEDORBITS SYSTEM DIAGNOSTICS
# File: shell/commands/diagnostics.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
# =============================================================================

set -eu

APP_NAME="medorbits-diagnostics"
CLI_VERSION="1.0.0"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd -P)"

PASS_COUNT=0
FAIL_COUNT=0
WARN_COUNT=0
SKIP_COUNT=0

JSON_OUTPUT="false"
STRICT_MODE="false"

# Output helpers.
info() {
  printf '[INFO] %s\n' "$*"
}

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
MedOrbits Diagnostics

Usage:
  sh shell/commands/diagnostics.sh <command> [options]

Commands:
  all          Run all diagnostic checks
  runtime      Check Node.js, npm, Python and shell
  project      Check project files and configuration
  shell        Check shell utilities and scripts
  database     Check database configuration availability
  dependencies Check package manifests and lockfiles
  summary      Display diagnostic counters
  version      Display diagnostic CLI version
  help         Display this help message

Options:
  --json       Produce JSON output
  --strict     Treat warnings as failures

Examples:
  sh shell/commands/diagnostics.sh all
  sh shell/commands/diagnostics.sh runtime
  sh shell/commands/diagnostics.sh database
  sh shell/commands/diagnostics.sh all --strict

This utility performs read-only checks. It does not connect to a
database, install packages, modify files, or deploy the application.

EOF
}

# JSON string escaping through Node.js.
json_escape() {
  if command -v node >/dev/null 2>&1; then
    node -e '
      let value = "";
      process.stdin.on("data", chunk => value += chunk);
      process.stdin.on("end", () => process.stdout.write(JSON.stringify(value)));
    '
  else
    printf '"diagnostics-unavailable"'
  fi
}

# Runtime checks.
check_shell() {
  if [ -n "${BASH_VERSION:-}" ]; then
    pass "Shell runtime: Bash $BASH_VERSION"
  elif [ -n "${ZSH_VERSION:-}" ]; then
    pass "Shell runtime: Zsh $ZSH_VERSION"
  else
    pass "Shell runtime: POSIX-compatible sh"
  fi
}

check_node() {
  if ! command -v node >/dev/null 2>&1; then
    fail "Node.js executable not found"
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

check_npm() {
  if ! command -v npm >/dev/null 2>&1; then
    fail "npm executable not found"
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

check_python() {
  PYTHON=""

  if command -v python3 >/dev/null 2>&1; then
    PYTHON="python3"
  elif command -v python >/dev/null 2>&1; then
    PYTHON="python"
  fi

  if [ -z "$PYTHON" ]; then
    warn "Python is unavailable"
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

# Project file checks.
check_project_files() {
  for FILE in \
    package.json \
    package-lock.json \
    project.manifest.json \
    server.js \
    pyproject.toml
  do
    if [ -f "$PROJECT_ROOT/$FILE" ]; then
      pass "Project file exists: $FILE"
    else
      warn "Project file missing: $FILE"
    fi
  done

  for DIR in shell shell/bin shell/commands shell/tests; do
    if [ -d "$PROJECT_ROOT/$DIR" ]; then
      pass "Project directory exists: $DIR"
    else
      warn "Project directory missing: $DIR"
    fi
  done
}

# Validate JSON files.
check_json_file() {
  FILE="$1"

  if [ ! -f "$PROJECT_ROOT/$FILE" ]; then
    skip "JSON validation skipped: $FILE"
    return
  fi

  if ! command -v node >/dev/null 2>&1; then
    skip "JSON validation requires Node.js: $FILE"
    return
  fi

  if node -e '
    const fs = require("node:fs");
    JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  ' "$PROJECT_ROOT/$FILE"; then
    pass "Valid JSON: $FILE"
  else
    fail "Invalid JSON: $FILE"
  fi
}

# Dependency checks.
check_dependencies() {
  check_json_file "package.json"

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    pass "Root npm lockfile exists"
  else
    fail "Root npm lockfile missing"
  fi

  if [ -f "$PROJECT_ROOT/shell/package.json" ]; then
    check_json_file "shell/package.json"
  else
    skip "Nested shell package manifest not found"
  fi

  if [ -f "$PROJECT_ROOT/shell/package-lock.json" ]; then
    pass "Nested shell lockfile exists"
  else
    skip "Nested shell lockfile not present"
  fi

  if [ -d "$PROJECT_ROOT/node_modules" ]; then
    pass "Root node_modules directory exists"
  else
    warn "Root node_modules directory not found"
  fi
}

# Shell script checks.
check_shell_scripts() {
  if [ ! -d "$PROJECT_ROOT/shell" ]; then
    fail "Shell directory is missing"
    return
  fi

  if ! command -v find >/dev/null 2>&1; then
    fail "find command is unavailable"
    return
  fi

  find "$PROJECT_ROOT/shell" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ \
    \) -prune -o \
    -type f -name '*.sh' -print |
    while IFS= read -r SCRIPT; do
      if sh -n "$SCRIPT" 2>/dev/null; then
        printf '[PASS] Shell syntax: %s\n' "${SCRIPT#"$PROJECT_ROOT"/}"
      else
        printf '[FAIL] Shell syntax: %s\n' "${SCRIPT#"$PROJECT_ROOT"/}" >&2
      fi
    done
}

# CLI checks.
check_cli_tools() {
  for CLI in medorbits medorbits-admin medorbits-dev; do
    SCRIPT="$PROJECT_ROOT/shell/bin/$CLI"

    if [ ! -f "$SCRIPT" ]; then
      warn "CLI missing: $CLI"
      continue
    fi

    if [ -x "$SCRIPT" ]; then
      pass "CLI executable: $CLI"
    else
      warn "CLI is not executable: $CLI"
    fi

    if sh "$SCRIPT" root >/dev/null 2>&1; then
      pass "CLI execution: $CLI"
    else
      fail "CLI execution failed: $CLI"
    fi
  done
}

# Database configuration checks.
check_database() {
  if [ -n "${DATABASE_URL:-}" ]; then
    pass "DATABASE_URL is present in the process environment"
  else
    warn "DATABASE_URL is not present in the process environment"
  fi

  if [ -f "$PROJECT_ROOT/.env" ]; then
    pass ".env file exists; contents not inspected"
  else
    warn ".env file not found"
  fi

  if [ -f "$PROJECT_ROOT/.env.example" ]; then
    pass ".env.example exists"
  else
    warn ".env.example is missing"
  fi

  if [ -f "$PROJECT_ROOT/shell/commands/database.sh" ]; then
    if sh -n "$PROJECT_ROOT/shell/commands/database.sh"; then
      pass "Database command syntax is valid"
    else
      fail "Database command syntax is invalid"
    fi
  else
    warn "Database command script is missing"
  fi
}

# Run all diagnostic groups.
run_all() {
  check_shell
  check_node
  check_npm
  check_python
  check_project_files
  check_dependencies
  check_shell_scripts
  check_cli_tools
  check_database
}

# Summary.
show_summary() {
  printf '\nDiagnostic Summary\n'
  printf '%s\n' '------------------'
  printf 'Passed:   %s\n' "$PASS_COUNT"
  printf 'Failed:   %s\n' "$FAIL_COUNT"
  printf 'Warnings: %s\n' "$WARN_COUNT"
  printf 'Skipped:  %s\n' "$SKIP_COUNT"
}

# JSON output.
show_json_summary() {
  printf '{\n'
  printf '  "tool": "%s",\n' "$APP_NAME"
  printf '  "version": "%s",\n' "$CLI_VERSION"
  printf '  "project": "MedOrbits",\n'
  printf '  "projectRoot": '
  printf '%s' "$PROJECT_ROOT" | json_escape
  printf ',\n'
  printf '  "passed": %s,\n' "$PASS_COUNT"
  printf '  "failed": %s,\n' "$FAIL_COUNT"
  printf '  "warnings": %s,\n' "$WARN_COUNT"
  printf '  "skipped": %s\n' "$SKIP_COUNT"
  printf '}\n'
}

# Argument parsing.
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
    --help|-h)
      COMMAND="help"
      ;;
    *)
      printf '[ERROR] Unsupported option: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

cd "$PROJECT_ROOT"

# Command dispatch.
case "$COMMAND" in
  all)
    run_all
    ;;
  runtime)
    check_shell
    check_node
    check_npm
    check_python
    ;;
  project)
    check_project_files
    check_json_file "package.json"
    check_json_file "project.manifest.json"
    ;;
  shell)
    check_shell
    check_shell_scripts
    check_cli_tools
    ;;
  database)
    check_database
    ;;
  dependencies)
    check_dependencies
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

# Output and exit policy.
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
