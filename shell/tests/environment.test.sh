#!/usr/bin/env sh
# =============================================================================
# MEDORBITS ENVIRONMENT TESTS
# File: shell/tests/environment.test.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX shell
# =============================================================================

set -eu

TEST_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$TEST_DIR/../.." && pwd -P)"

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0

# Output helpers.
pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  printf 'PASS: %s\n' "$1"
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf 'FAIL: %s\n' "$1" >&2
}

skip() {
  SKIP_COUNT=$((SKIP_COUNT + 1))
  printf 'SKIP: %s\n' "$1"
}

section() {
  printf '\n%s\n' "[$1]"
}

# File and directory assertions.
check_file() {
  if [ -f "$PROJECT_ROOT/$1" ]; then
    pass "File exists: $1"
  else
    fail "Required file missing: $1"
  fi
}

check_directory() {
  if [ -d "$PROJECT_ROOT/$1" ]; then
    pass "Directory exists: $1"
  else
    fail "Required directory missing: $1"
  fi
}

# Executable checks.
check_command() {
  if command -v "$1" >/dev/null 2>&1; then
    pass "Command available: $1"
  else
    fail "Command unavailable: $1"
  fi
}

# Version checks using Node.js for reliable numeric comparison.
check_node_version() {
  if ! command -v node >/dev/null 2>&1; then
    fail "Node.js is unavailable; version cannot be checked"
    return
  fi

  NODE_VERSION="$(node -p 'process.versions.node')"

  if node -e '
    const [major, minor] = process.versions.node.split(".").map(Number);
    process.exit(
      major > 22 || (major === 22 && minor >= 13) ? 0 : 1
    );
  '; then
    pass "Node.js version: $NODE_VERSION"
  else
    fail "Node.js >=22.13.0 required; found $NODE_VERSION"
  fi
}

check_npm_version() {
  if ! command -v npm >/dev/null 2>&1; then
    fail "npm is unavailable; version cannot be checked"
    return
  fi

  NPM_VERSION="$(npm --version)"

  if printf '%s\n' "$NPM_VERSION" | node -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk);
    process.stdin.on("end", () => {
      const [major, minor] = input.trim().split(".").map(Number);
      process.exit(
        major > 10 || (major === 10 && minor >= 8) ? 0 : 1
      );
    });
  '; then
    pass "npm version: $NPM_VERSION"
  else
    fail "npm >=10.8.0 required; found $NPM_VERSION"
  fi
}

check_python_version() {
  PYTHON=""

  if command -v python3 >/dev/null 2>&1; then
    PYTHON="python3"
  elif command -v python >/dev/null 2>&1; then
    PYTHON="python"
  fi

  if [ -z "$PYTHON" ]; then
    fail "Python 3.12 or newer is required"
    return
  fi

  PYTHON_VERSION="$("$PYTHON" --version 2>&1)"

  if "$PYTHON" -c '
import sys
raise SystemExit(0 if sys.version_info >= (3, 12) else 1)
'; then
    pass "$PYTHON_VERSION"
  else
    fail "Python >=3.12 required; found $PYTHON_VERSION"
  fi
}

# Validate JSON without displaying file contents.
check_json() {
  FILE="$1"

  if ! command -v node >/dev/null 2>&1; then
    skip "JSON validation: Node.js unavailable ($FILE)"
    return
  fi

  if [ ! -f "$PROJECT_ROOT/$FILE" ]; then
    fail "Cannot validate missing JSON: $FILE"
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

# Validate package metadata.
check_package_metadata() {
  if [ ! -f "$PROJECT_ROOT/package.json" ] || ! command -v node >/dev/null 2>&1; then
    skip "Package metadata validation unavailable"
    return
  fi

  if node -e '
    const fs = require("node:fs");
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

    if (pkg.type !== "module") process.exit(1);
    if (!pkg.name || !pkg.version) process.exit(1);
    if (!pkg.engines?.node) process.exit(1);
  '; then
    pass "Package metadata contains required ESM and runtime fields"
  else
    fail "Package metadata is missing required fields"
  fi
}

# Inspect environment file presence and permissions only.
check_environment_file() {
  FILE="$1"

  if [ ! -f "$PROJECT_ROOT/$FILE" ]; then
    skip "Environment file not present: $FILE"
    return
  fi

  pass "Environment file exists: $FILE"

  if command -v stat >/dev/null 2>&1; then
    MODE="$(stat -c '%a' "$PROJECT_ROOT/$FILE" 2>/dev/null || stat -f '%Lp' "$PROJECT_ROOT/$FILE" 2>/dev/null || true)"

    case "$MODE" in
      600|400)
        pass "Restrictive permissions: $FILE ($MODE)"
        ;;
      '')
        skip "Cannot determine permissions: $FILE"
        ;;
      *)
        warn_message="Permissions may be too broad for $FILE ($MODE)"
        fail "$warn_message"
        ;;
    esac
  else
    skip "Permission check unavailable: stat command missing"
  fi
}

# Check whether a directory is writable without creating files.
check_writable_directory() {
  DIR="$1"

  if [ ! -d "$PROJECT_ROOT/$DIR" ]; then
    skip "Optional directory not present: $DIR"
    return
  fi

  if [ -w "$PROJECT_ROOT/$DIR" ]; then
    pass "Writable directory: $DIR"
  else
    fail "Directory is not writable: $DIR"
  fi
}

printf '\nMedOrbits Environment Test Suite\n'
printf '%s\n' '================================'
printf 'Project root: %s\n' "$PROJECT_ROOT"

# 1. Required project files.
section "Project files"

check_file "package.json"
check_file "package-lock.json"
check_file "server.js"
check_file "project.manifest.json"
check_file ".nvmrc"
check_file "pyproject.toml"

# 2. Required project directories.
section "Project directories"

check_directory "shell"
check_directory "shell/bin"
check_directory "shell/tests"

# 3. Runtime executables.
section "Runtime executables"

check_command "sh"
check_command "node"
check_command "npm"
check_command "python3"

# 4. Runtime versions.
section "Runtime versions"

check_node_version

if command -v node >/dev/null 2>&1; then
  check_npm_version
else
  skip "npm version check requires Node.js"
fi

check_python_version

# 5. Project configuration.
section "Configuration validation"

check_json "package.json"
check_json "project.manifest.json"
check_package_metadata

# 6. Environment file checks.
section "Environment configuration"

check_environment_file ".env"
check_environment_file ".env.test"
check_environment_file ".env.example"
check_environment_file ".env.test.example"

# 7. Runtime and dependency directories.
section "Runtime directories"

check_writable_directory "logs"
check_writable_directory ".reports"
check_writable_directory "storage"

# 8. Shell script permissions.
section "CLI permissions"

for SCRIPT in \
  "shell/bin/medorbits" \
  "shell/bin/medorbits-admin" \
  "shell/bin/medorbits-dev"
do
  if [ ! -f "$PROJECT_ROOT/$SCRIPT" ]; then
    skip "Executable check skipped; file missing: $SCRIPT"
  elif [ -x "$PROJECT_ROOT/$SCRIPT" ]; then
    pass "Executable permission: $SCRIPT"
  else
    fail "Missing executable permission: $SCRIPT"
  fi
done

# 9. Final summary.
section "Test summary"

printf 'Passed:  %s\n' "$PASS_COUNT"
printf 'Failed:  %s\n' "$FAIL_COUNT"
printf 'Skipped: %s\n' "$SKIP_COUNT"

if [ "$FAIL_COUNT" -gt 0 ]; then
  printf '\nRESULT: FAILED\n' >&2
  exit 1
fi

printf '\nRESULT: PASSED\n'
exit 0
