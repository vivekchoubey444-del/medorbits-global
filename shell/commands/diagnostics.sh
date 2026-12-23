#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# SYSTEM DIAGNOSTICS
#
# File: shell/commands/diagnostics.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SYSTEM-DIAGNOSTICS-002
# Runtime: POSIX sh
#
# Usage:
#   sh shell/commands/diagnostics.sh <command> [options]
#
# Commands:
#   all
#   runtime
#   project
#   shell
#   database
#   dependencies
#   summary
#   version
#   help
#
# Options:
#   --json
#   --strict
#
# Read-only policy:
#   - Does not install dependencies.
#   - Does not source environment files.
#   - Does not print credentials.
#   - Does not connect to PostgreSQL.
#   - Does not modify project files.
#   - Does not execute migrations or deployment.
# =============================================================================

set -eu


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME="medorbits-diagnostics"
CLI_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"

SCRIPT_DIR=$(
  CDPATH= cd -P "$(dirname "$0")" 2>/dev/null &&
    pwd -P
) || {
  printf '[ERROR] Cannot determine diagnostics directory.\n' >&2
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

cd "$PROJECT_ROOT"


# =============================================================================
# 02. OUTPUT HELPERS
# =============================================================================

info() {
  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[INFO] %s\n' "$*"
  fi
}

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

section() {
  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '\n[%s]\n' "$1"
  fi
}


# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Global System Diagnostics

Usage:
  sh shell/commands/diagnostics.sh <command> [options]

Commands:
  all             Run all diagnostic groups
  runtime         Check Node.js, npm, Python and shell
  project         Check project files and configuration
  shell           Check shell utilities and scripts
  database        Check PostgreSQL configuration availability
  dependencies    Check package manifests and lockfiles
  summary         Display diagnostic counters
  version         Display diagnostic CLI version
  help            Display this help message

Options:
  --json          Produce machine-readable JSON output
  --strict        Treat warnings as failures
  --help, -h      Display help

Examples:
  sh shell/commands/diagnostics.sh all
  sh shell/commands/diagnostics.sh runtime
  sh shell/commands/diagnostics.sh project
  sh shell/commands/diagnostics.sh shell
  sh shell/commands/diagnostics.sh database
  sh shell/commands/diagnostics.sh dependencies
  sh shell/commands/diagnostics.sh all --strict
  sh shell/commands/diagnostics.sh all --json

Runtime requirements:
  Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
  npm: >=10.9.0
  Python: >=3.12 (optional)
  Shell: POSIX sh

Read-only guarantees:
  - No dependency installation.
  - No environment file execution.
  - No database connection.
  - No database modification.
  - No deployment.
  - No project file modification.
  - No credential or secret output.

EOF
}


# =============================================================================
# 04. JSON OUTPUT SUPPORT
# =============================================================================

json_escape() {
  if command -v node >/dev/null 2>&1; then
    node -e '
      let value = "";

      process.stdin.setEncoding("utf8");
      process.stdin.on("data", chunk => value += chunk);
      process.stdin.on("end", () => {
        process.stdout.write(JSON.stringify(value));
      });
    '
  else
    # Fallback for environments without Node.js.
    # Escape common JSON control characters.
    sed \
      -e 's/\\/\\\\/g' \
      -e 's/"/\\"/g' \
      -e 's/	/\\t/g' |
      awk '
        BEGIN { printf "\"" }
        {
          if (NR > 1) printf "\\n";
          printf "%s", $0;
        }
        END { printf "\"" }
      '
  fi
}

show_json_summary() {
  printf '{\n'
  printf '  "tool": "%s",\n' "$APP_NAME"
  printf '  "version": "%s",\n' "$CLI_VERSION"
  printf '  "projectVersion": "%s",\n' "$PROJECT_VERSION"
  printf '  "projectRoot": '

  printf '%s' "$PROJECT_ROOT" | json_escape

  printf ',\n'
  printf '  "passed": %s,\n' "$PASS_COUNT"
  printf '  "failed": %s,\n' "$FAIL_COUNT"
  printf '  "warnings": %s,\n' "$WARN_COUNT"
  printf '  "skipped": %s,\n' "$SKIP_COUNT"
  printf '  "strict": %s,\n' "$STRICT_MODE"

  if [ "$FAIL_COUNT" -gt 0 ]; then
    printf '  "status": "failed"\n'
  elif [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
    printf '  "status": "failed"\n'
  else
    printf '  "status": "passed"\n'
  fi

  printf '}\n'
}


# =============================================================================
# 05. SUMMARY
# =============================================================================

show_summary() {
  printf '\n'
  printf '%s\n' '=================================================='
  printf '%s\n' 'MEDORBITS GLOBAL DIAGNOSTIC SUMMARY'
  printf '%s\n' '=================================================='
  printf 'Project version: %s\n' "$PROJECT_VERSION"
  printf 'CLI version: %s\n' "$CLI_VERSION"
  printf 'Passed:   %s\n' "$PASS_COUNT"
  printf 'Failed:   %s\n' "$FAIL_COUNT"
  printf 'Warnings: %s\n' "$WARN_COUNT"
  printf 'Skipped:  %s\n' "$SKIP_COUNT"
  printf '%s\n' '=================================================='
}


# =============================================================================
# 06. SHELL RUNTIME CHECK
# =============================================================================

check_shell() {
  section "Shell Runtime"

  if [ -n "${BASH_VERSION:-}" ]; then
    pass "Bash runtime detected."
  elif [ -n "${ZSH_VERSION:-}" ]; then
    pass "Zsh runtime detected."
  else
    pass "POSIX-compatible shell runtime detected."
  fi

  if command -v sh >/dev/null 2>&1; then
    pass "POSIX sh executable is available."
  else
    fail "POSIX sh executable is unavailable."
  fi
}


# =============================================================================
# 07. NODE.JS CHECK
# =============================================================================

check_node() {
  section "Node.js"

  if ! command -v node >/dev/null 2>&1; then
    fail "Node.js executable not found."
    return
  fi

  VERSION=$(node -p 'process.versions.node' 2>/dev/null) || {
    fail "Unable to determine Node.js version."
    return
  }

  if node -e '
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(
      process.versions.node
    );

    if (!match) process.exit(1);

    const major = Number(match[1]);
    const minor = Number(match[2]);

    const supported =
      (major === 22 && minor >= 19) ||
      major === 24 ||
      major >= 26;

    process.exit(supported ? 0 : 1);
  '; then
    pass "Node.js version: $VERSION"
  else
    fail "Unsupported Node.js version: $VERSION"
    info "Required: ^22.19.0 || ^24.0.0 || >=26.0.0"
  fi
}


# =============================================================================
# 08. NPM CHECK
# =============================================================================

check_npm() {
  section "npm"

  if ! command -v npm >/dev/null 2>&1; then
    fail "npm executable not found."
    return
  fi

  if ! command -v node >/dev/null 2>&1; then
    fail "Node.js is required to validate npm version."
    return
  fi

  VERSION=$(npm --version 2>/dev/null) || {
    fail "Unable to determine npm version."
    return
  }

  if node -e '
    const version = process.argv[1];
    const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version);

    if (!match) process.exit(1);

    const actual = match.slice(1, 4).map(Number);
    const required = [10, 9, 0];

    for (let i = 0; i < 3; i++) {
      if (actual[i] > required[i]) process.exit(0);
      if (actual[i] < required[i]) process.exit(1);
    }

    process.exit(version.includes("-") ? 1 : 0);
  ' "$VERSION"; then
    pass "npm version: $VERSION"
  else
    fail "Unsupported npm version: $VERSION"
    info "Required: >=10.9.0"
  fi
}


# =============================================================================
# 09. PYTHON CHECK
# =============================================================================

check_python() {
  section "Python"

  PYTHON=""

  if command -v python3 >/dev/null 2>&1; then
    PYTHON=python3
  elif command -v python >/dev/null 2>&1; then
    PYTHON=python
  fi

  if [ -z "$PYTHON" ]; then
    skip "Python is optional and is not installed."
    return
  fi

  VERSION=$("$PYTHON" --version 2>&1) || {
    warn "Python executable could not report its version."
    return
  }

  if "$PYTHON" -c '
import sys
raise SystemExit(0 if sys.version_info >= (3, 12) else 1)
' >/dev/null 2>&1; then
    pass "$VERSION"
  else
    warn "$VERSION detected; Python 3.12 or newer is recommended."
  fi
}


# =============================================================================
# 10. PROJECT FILE CHECKS
# =============================================================================

check_project_files() {
  section "Project Files"

  for FILE in \
    package.json \
    package-lock.json \
    server.js
  do
    if [ -f "$PROJECT_ROOT/$FILE" ]; then
      pass "Required project file exists: $FILE"
    else
      fail "Required project file missing: $FILE"
    fi
  done

  for FILE in \
    project.manifest.json \
    pyproject.toml \
    README.md \
    .gitignore
  do
    if [ -f "$PROJECT_ROOT/$FILE" ]; then
      pass "Optional project file exists: $FILE"
    else
      warn "Optional project file missing: $FILE"
    fi
  done

  for DIR in \
    shell \
    shell/commands \
    shell/config \
    shell/functions \
    shell/scripts \
    shell/tests \
    shell/environment \
    src \
    data
  do
    if [ -d "$PROJECT_ROOT/$DIR" ]; then
      pass "Project directory exists: $DIR"
    else
      warn "Project directory not found: $DIR"
    fi
  done
}


# =============================================================================
# 11. JSON FILE VALIDATION
# =============================================================================

check_json_file() {
  FILE=$1

  if [ ! -f "$PROJECT_ROOT/$FILE" ]; then
    skip "JSON file not found: $FILE"
    return
  fi

  if ! command -v node >/dev/null 2>&1; then
    skip "Node.js unavailable; JSON validation skipped: $FILE"
    return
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
  ' "$PROJECT_ROOT/$FILE"; then
    pass "Valid JSON object: $FILE"
  else
    fail "Invalid JSON object: $FILE"
  fi
}


# =============================================================================
# 12. DEPENDENCY MANIFEST CHECKS
# =============================================================================

check_dependencies() {
  section "Dependencies"

  check_json_file package.json

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    check_json_file package-lock.json

    if node -e '
      const fs = require("node:fs");

      try {
        const lock = JSON.parse(
          fs.readFileSync(process.argv[1], "utf8")
        );

        if (
          !lock ||
          typeof lock !== "object" ||
          !Number.isInteger(lock.lockfileVersion) ||
          ![2, 3].includes(lock.lockfileVersion)
        ) {
          process.exit(1);
        }
      } catch {
        process.exit(1);
      }
    ' "$PROJECT_ROOT/package-lock.json"; then
      pass "Root npm lockfile format is supported."
    else
      fail "Root npm lockfile version is invalid or unsupported."
    fi
  else
    fail "Root npm lockfile is missing."
  fi

  if [ -f "$PROJECT_ROOT/shell/package.json" ]; then
    check_json_file shell/package.json
  else
    skip "Nested shell package manifest is not present."
  fi

  if [ -f "$PROJECT_ROOT/shell/package-lock.json" ]; then
    check_json_file shell/package-lock.json
  else
    skip "Nested shell lockfile is not present."
  fi

  if [ -d "$PROJECT_ROOT/node_modules" ]; then
    pass "Root node_modules directory exists."
  else
    warn "Root node_modules directory is not installed."
  fi
}


# =============================================================================
# 13. SHELL SCRIPT SYNTAX CHECKS
# =============================================================================

check_shell_scripts() {
  section "Shell Script Syntax"

  if [ ! -d "$PROJECT_ROOT/shell" ]; then
    fail "Shell directory is missing."
    return
  fi

  if ! command -v find >/dev/null 2>&1; then
    fail "find command is unavailable."
    return
  fi

  if ! command -v sh >/dev/null 2>&1; then
    fail "POSIX sh is unavailable."
    return
  fi

  # Each script is checked in a separate child shell.
  # The child emits a result marker; the parent aggregates the final status.
  #
  # This avoids the POSIX pipeline subshell problem where counters updated
  # inside a while-read pipeline are lost.

  if find "$PROJECT_ROOT/shell" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ -o \
      -name vendor \
    \) -prune -o \
    -type f -name '*.sh' \
    -exec sh -c '
      SCRIPT=$1
      ROOT=$2

      case "$SCRIPT" in
        "$ROOT"/*)
          DISPLAY_PATH=${SCRIPT#"$ROOT"/}
          ;;
        *)
          DISPLAY_PATH=$SCRIPT
          ;;
      esac

      if sh -n "$SCRIPT" 2>/dev/null; then
        printf "[PASS] Shell syntax: %s\n" "$DISPLAY_PATH"
        exit 0
      fi

      printf "[FAIL] Shell syntax: %s\n" "$DISPLAY_PATH" >&2
      exit 1
    ' sh {} "$PROJECT_ROOT" \; ; then
    pass "All discovered shell scripts passed syntax validation."
  else
    fail "One or more shell scripts failed syntax validation."
  fi
}


# =============================================================================
# 14. CLI VALIDATION
# =============================================================================

check_cli_tools() {
  section "CLI Tools"

  for CLI in \
    medorbits \
    medorbits-admin \
    medorbits-dev
  do
    SCRIPT="$PROJECT_ROOT/shell/bin/$CLI"

    if [ ! -f "$SCRIPT" ]; then
      warn "CLI not found: $CLI"
      continue
    fi

    if [ ! -x "$SCRIPT" ]; then
      warn "CLI is not executable: $CLI"
    else
      pass "CLI executable: $CLI"
    fi

    if sh -n "$SCRIPT" 2>/dev/null; then
      pass "CLI syntax valid: $CLI"
    else
      fail "CLI syntax invalid: $CLI"
      continue
    fi

    if "$SCRIPT" root >/dev/null 2>&1; then
      pass "CLI root command: $CLI"
    else
      fail "CLI root command failed: $CLI"
    fi
  done
}


# =============================================================================
# 15. DATABASE CONFIGURATION CHECKS
# =============================================================================

check_database() {
  section "PostgreSQL Configuration"

  if [ -n "${DATABASE_URL:-}" ]; then
    pass "DATABASE_URL is present in the process environment."
    info "Credential contents were not inspected or printed."
  else
    warn "DATABASE_URL is not present in the process environment."
  fi

  if [ -f "$PROJECT_ROOT/.env" ]; then
    if [ -L "$PROJECT_ROOT/.env" ]; then
      fail ".env is a symbolic link."
    else
      pass ".env file exists; contents were not inspected."
    fi
  else
    warn "Root .env file is not present."
  fi

  if [ -f "$PROJECT_ROOT/shell/environment/.env" ]; then
    if [ -L "$PROJECT_ROOT/shell/environment/.env" ]; then
      fail "Shell environment file is a symbolic link."
    else
      pass "Shell environment file exists; contents were not inspected."
    fi
  else
    warn "Shell environment file is not present."
  fi

  if [ -f "$PROJECT_ROOT/shell/environment/environment.example" ]; then
    pass "Shell environment template exists."
  else
    warn "Shell environment template is missing."
  fi

  if [ -f "$PROJECT_ROOT/src/database/database.js" ]; then
    pass "Database module exists."
  else
    warn "Database module was not found."
  fi

  if [ -d "$PROJECT_ROOT/src/config/database" ]; then
    pass "Database configuration directory exists."
  else
    warn "Database configuration directory was not found."
  fi

  DATABASE_COMMAND="$PROJECT_ROOT/shell/commands/database.sh"

  if [ -f "$DATABASE_COMMAND" ]; then
    if sh -n "$DATABASE_COMMAND" 2>/dev/null; then
      pass "Database command syntax is valid."
    else
      fail "Database command syntax is invalid."
    fi
  else
    warn "Database command script is missing."
  fi

  if [ -f "$PROJECT_ROOT/package.json" ] &&
    command -v node >/dev/null 2>&1; then

    for SCRIPT_NAME in db:check database:check db:migrate migrate db:seed seed; do
      if node -e '
        const fs = require("node:fs");

        try {
          const pkg = JSON.parse(
            fs.readFileSync("package.json", "utf8")
          );

          const scripts = pkg.scripts || {};

          process.exit(
            Object.hasOwn(scripts, process.argv[1]) ? 0 : 1
          );
        } catch {
          process.exit(2);
        }
      ' "$SCRIPT_NAME"; then
        pass "Database npm script configured: $SCRIPT_NAME"
      fi
    done
  fi

  info "No database connection was attempted."
}


# =============================================================================
# 16. DIAGNOSTIC GROUPS
# =============================================================================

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

run_runtime() {
  check_shell
  check_node
  check_npm
  check_python
}

run_project() {
  check_project_files
  check_json_file package.json
  check_json_file project.manifest.json
}

run_shell() {
  check_shell
  check_shell_scripts
  check_cli_tools
}


# =============================================================================
# 17. ARGUMENT PARSING
# =============================================================================

COMMAND=${1:-help}

if [ "$#" -gt 0 ]; then
  shift
fi

while [ "$#" -gt 0 ]; do
  case "$1" in
    --json)
      if [ "$JSON_OUTPUT" = "true" ]; then
        printf '[ERROR] Duplicate --json option.\n' >&2
        exit 2
      fi

      JSON_OUTPUT=true
      ;;

    --strict)
      if [ "$STRICT_MODE" = "true" ]; then
        printf '[ERROR] Duplicate --strict option.\n' >&2
        exit 2
      fi

      STRICT_MODE=true
      ;;

    --help|-h)
      COMMAND=help
      ;;

    *)
      printf '[ERROR] Unsupported option: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac

  shift
done


# =============================================================================
# 18. COMMAND DISPATCH
# =============================================================================

case "$COMMAND" in
  all)
    run_all
    ;;

  runtime)
    run_runtime
    ;;

  project)
    run_project
    ;;

  shell)
    run_shell
    ;;

  database)
    check_database
    ;;

  dependencies)
    check_dependencies
    ;;

  summary)
    if [ "$JSON_OUTPUT" = "true" ]; then
      show_json_summary
    else
      show_summary
    fi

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


# =============================================================================
# 19. FINAL SUMMARY
# =============================================================================

if [ "$JSON_OUTPUT" = "true" ]; then
  show_json_summary
else
  show_summary
fi


# =============================================================================
# 20. EXIT POLICY
# =============================================================================

if [ "$FAIL_COUNT" -gt 0 ]; then
  printf '[FAIL] Diagnostics detected %s failure(s).\n' "$FAIL_COUNT" >&2
  exit 1
fi

if [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
  printf '[FAIL] Strict mode rejected %s warning(s).\n' "$WARN_COUNT" >&2
  exit 1
fi

printf '[PASS] Diagnostics completed successfully.\n'
exit 0

# =============================================================================
# END OF FILE
# =============================================================================
