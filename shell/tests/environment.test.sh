#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# ENVIRONMENT VALIDATION TEST SUITE
#
# File: shell/tests/environment.test.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-ENVIRONMENT-TEST-002
# Runtime: POSIX shell
#
# PURPOSE
#   - Validate project structure and required configuration files.
#   - Validate Node.js, npm and Python runtime requirements.
#   - Validate package metadata and JSON configuration.
#   - Inspect environment-file presence and permissions.
#   - Validate runtime directory accessibility.
#   - Validate production CLI permissions.
#   - Detect common environment configuration problems.
#
# RUNTIME REQUIREMENTS
#   - Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
#   - npm: >=10.9.0
#   - Python: >=3.12
#
# SECURITY
#   - Never prints environment variable values.
#   - Does not source environment files.
#   - Does not modify project configuration.
#   - Does not create files inside project directories.
#   - Inspects private environment-file permissions.
#
# EXIT CODES
#   0 = All mandatory tests passed.
#   1 = One or more mandatory tests failed.
# =============================================================================

set -eu

# -----------------------------------------------------------------------------
# 1. Resolve project paths
# -----------------------------------------------------------------------------

TEST_DIR="$(
  CDPATH= cd -- "$(dirname -- "$0")" &&
  pwd -P
)"

PROJECT_ROOT="$(
  CDPATH= cd -- "$TEST_DIR/../.." &&
  pwd -P
)"

SHELL_ROOT="$PROJECT_ROOT/shell"
SHELL_BIN="$SHELL_ROOT/bin"

# -----------------------------------------------------------------------------
# 2. Project configuration
# -----------------------------------------------------------------------------

PROJECT_NAME="MedOrbits Global"
PROJECT_VERSION="4.1.0"
TEST_VERSION="2.0.0"

MIN_NODE_22="22.19.0"
MIN_NPM="10.9.0"
MIN_PYTHON="3.12"

# -----------------------------------------------------------------------------
# 3. Counters
# -----------------------------------------------------------------------------

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0
WARNING_COUNT=0

# -----------------------------------------------------------------------------
# 4. Reporting
# -----------------------------------------------------------------------------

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

warning() {
  WARNING_COUNT=$((WARNING_COUNT + 1))
  printf 'WARN: %s\n' "$1"
}

section() {
  printf '\n[%s]\n' "$1"
}

relative_path() {
  case "$1" in
    "$PROJECT_ROOT"/*)
      printf '%s\n' "${1#"$PROJECT_ROOT"/}"
      ;;
    *)
      printf '%s\n' "$1"
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 5. File and directory assertions
# -----------------------------------------------------------------------------

check_file() {
  FILE="$PROJECT_ROOT/$1"

  if [ -f "$FILE" ]; then
    pass "File exists: $1"
  else
    fail "Required file missing: $1"
  fi
}

check_optional_file() {
  FILE="$PROJECT_ROOT/$1"

  if [ -f "$FILE" ]; then
    pass "Optional file exists: $1"
  else
    skip "Optional file not present: $1"
  fi
}

check_directory() {
  DIR="$PROJECT_ROOT/$1"

  if [ -d "$DIR" ]; then
    pass "Directory exists: $1"
  else
    fail "Required directory missing: $1"
  fi
}

check_optional_directory() {
  DIR="$PROJECT_ROOT/$1"

  if [ -d "$DIR" ]; then
    pass "Optional directory exists: $1"
  else
    skip "Optional directory not present: $1"
  fi
}

# -----------------------------------------------------------------------------
# 6. Command availability
# -----------------------------------------------------------------------------

check_command() {
  COMMAND_NAME="$1"

  if command -v "$COMMAND_NAME" >/dev/null 2>&1; then
    pass "Command available: $COMMAND_NAME"
  else
    fail "Command unavailable: $COMMAND_NAME"
  fi
}

# -----------------------------------------------------------------------------
# 7. Numeric version validation
# -----------------------------------------------------------------------------

# Compare three numeric version components.
#
# Return:
#   0 = actual >= minimum
#   1 = actual < minimum
#   2 = invalid version
#
# Arguments:
#   actual
#   minimum

version_at_least() {
  ACTUAL_VERSION="$1"
  MINIMUM_VERSION="$2"

  VERSION_RESULT="$(
    node -e '
      const actual = process.argv[1];
      const minimum = process.argv[2];

      function parse(value) {
        const match = value.match(
          /^v?([0-9]+)\.([0-9]+)\.([0-9]+)(?:[-+].*)?$/
        );

        if (!match) return null;

        return match.slice(1, 4).map(Number);
      }

      const a = parse(actual);
      const b = parse(minimum);

      if (!a || !b) process.exit(2);

      for (let i = 0; i < 3; i++) {
        if (a[i] > b[i]) process.exit(0);
        if (a[i] < b[i]) process.exit(1);
      }

      process.exit(0);
    ' "$ACTUAL_VERSION" "$MINIMUM_VERSION" 2>/dev/null
  )" || return $?

  return 0
}

# -----------------------------------------------------------------------------
# 8. Node.js runtime validation
# -----------------------------------------------------------------------------

check_node_version() {
  if ! command -v node >/dev/null 2>&1; then
    fail "Node.js unavailable; runtime cannot be checked"
    return
  fi

  NODE_VERSION="$(node -p 'process.versions.node' 2>/dev/null)" || {
    fail "Unable to determine Node.js version"
    return
  }

  case "$NODE_VERSION" in
    22.*)
      if version_at_least "$NODE_VERSION" "$MIN_NODE_22"; then
        pass "Node.js supported version: $NODE_VERSION"
      else
        fail "Node.js 22.19.0 or newer required; found $NODE_VERSION"
      fi
      ;;
    24.*)
      pass "Node.js supported major release: $NODE_VERSION"
      ;;
    *)
      if version_at_least "$NODE_VERSION" "26.0.0"; then
        pass "Node.js supported major release: $NODE_VERSION"
      else
        fail "Unsupported Node.js release: $NODE_VERSION"
      fi
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 9. npm runtime validation
# -----------------------------------------------------------------------------

check_npm_version() {
  if ! command -v npm >/dev/null 2>&1; then
    fail "npm unavailable; package manager cannot be checked"
    return
  fi

  if ! command -v node >/dev/null 2>&1; then
    skip "npm semantic version validation requires Node.js"
    return
  fi

  NPM_VERSION="$(npm --version 2>/dev/null)" || {
    fail "Unable to determine npm version"
    return
  }

  if version_at_least "$NPM_VERSION" "$MIN_NPM"; then
    pass "npm version: $NPM_VERSION"
  else
    fail "npm >=$MIN_NPM required; found $NPM_VERSION"
  fi
}

# -----------------------------------------------------------------------------
# 10. Python runtime validation
# -----------------------------------------------------------------------------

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

  PYTHON_VERSION="$("$PYTHON" --version 2>&1)" || {
    fail "Unable to determine Python version"
    return
  }

  if "$PYTHON" -c '
import sys
raise SystemExit(
    0 if sys.version_info >= (3, 12) else 1
)
' >/dev/null 2>&1; then
    pass "$PYTHON_VERSION"
  else
    fail "Python >=3.12 required; found $PYTHON_VERSION"
  fi
}

# -----------------------------------------------------------------------------
# 11. JSON validation
# -----------------------------------------------------------------------------

check_json() {
  FILE="$1"
  FULL_PATH="$PROJECT_ROOT/$FILE"

  if ! command -v node >/dev/null 2>&1; then
    skip "JSON validation requires Node.js: $FILE"
    return
  fi

  if [ ! -f "$FULL_PATH" ]; then
    fail "Cannot validate missing JSON: $FILE"
    return
  fi

  if node -e '
    const fs = require("node:fs");
    const path = process.argv[1];

    JSON.parse(fs.readFileSync(path, "utf8"));
  ' "$FULL_PATH" >/dev/null 2>&1; then
    pass "Valid JSON: $FILE"
  else
    fail "Invalid JSON: $FILE"
  fi
}

# -----------------------------------------------------------------------------
# 12. Package metadata validation
# -----------------------------------------------------------------------------

check_package_metadata() {
  PACKAGE_FILE="$PROJECT_ROOT/package.json"

  if [ ! -f "$PACKAGE_FILE" ]; then
    fail "Package metadata file missing"
    return
  fi

  if ! command -v node >/dev/null 2>&1; then
    skip "Package metadata validation requires Node.js"
    return
  fi

  if node -e '
    const fs = require("node:fs");

    const pkg = JSON.parse(
      fs.readFileSync(process.argv[1], "utf8")
    );

    const failures = [];

    if (!pkg.name) failures.push("name");
    if (!pkg.version) failures.push("version");

    if (pkg.type !== "module") {
      failures.push("type must be module");
    }

    if (!pkg.engines || !pkg.engines.node) {
      failures.push("engines.node");
    }

    if (!pkg.packageManager ||
        !/^npm@10\.9\.0(?:[-+].*)?$/.test(pkg.packageManager)) {
      failures.push("packageManager must specify npm@10.9.0");
    }

    if (failures.length) {
      process.stderr.write(
        "Invalid package metadata: " + failures.join(", ") + "\n"
      );
      process.exit(1);
    }
  ' "$PACKAGE_FILE"; then
    pass "Package metadata contains required fields"
  else
    fail "Package metadata validation failed"
  fi
}

# -----------------------------------------------------------------------------
# 13. .nvmrc validation
# -----------------------------------------------------------------------------

check_nvmrc() {
  FILE="$PROJECT_ROOT/.nvmrc"

  if [ ! -f "$FILE" ]; then
    fail ".nvmrc is missing"
    return
  fi

  NVM_VERSION="$(sed -n '1p' "$FILE" | tr -d '[:space:]')"

  case "$NVM_VERSION" in
    22.19.0|22.19.*|22.*|24|24.*|26|26.*)
      pass ".nvmrc declares a supported Node.js release: $NVM_VERSION"
      ;;
    *)
      fail ".nvmrc contains an unsupported or unrecognized runtime: $NVM_VERSION"
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 14. Environment file security
# -----------------------------------------------------------------------------

# Inspect permissions of actual private environment files only.
# Never read or print their contents.

check_private_environment_file() {
  FILE="$1"
  FULL_PATH="$PROJECT_ROOT/$FILE"

  if [ ! -f "$FULL_PATH" ]; then
    skip "Private environment file not present: $FILE"
    return
  fi

  pass "Private environment file exists: $FILE"

  if ! command -v stat >/dev/null 2>&1; then
    skip "Permission check unavailable: stat command missing"
    return
  fi

  MODE="$(
    stat -c '%a' "$FULL_PATH" 2>/dev/null ||
    stat -f '%Lp' "$FULL_PATH" 2>/dev/null ||
    true
  )"

  case "$MODE" in
    400|600)
      pass "Restrictive permissions: $FILE ($MODE)"
      ;;
    '')
      skip "Cannot determine permissions: $FILE"
      ;;
    *)
      fail "Private environment file permissions too broad: $FILE ($MODE)"
      ;;
  esac
}

# Example files are templates and must not contain actual secrets.
# Their permissions are not required to be 400 or 600.

check_environment_template() {
  FILE="$1"
  FULL_PATH="$PROJECT_ROOT/$FILE"

  if [ -f "$FULL_PATH" ]; then
    pass "Environment template exists: $FILE"
  else
    skip "Environment template not present: $FILE"
  fi
}

# -----------------------------------------------------------------------------
# 15. Runtime directory permissions
# -----------------------------------------------------------------------------

check_writable_directory() {
  DIR="$1"
  FULL_PATH="$PROJECT_ROOT/$DIR"

  if [ ! -d "$FULL_PATH" ]; then
    skip "Optional runtime directory not present: $DIR"
    return
  fi

  if [ -w "$FULL_PATH" ]; then
    pass "Writable runtime directory: $DIR"
  else
    fail "Runtime directory is not writable: $DIR"
  fi
}

check_readable_directory() {
  DIR="$1"
  FULL_PATH="$PROJECT_ROOT/$DIR"

  if [ ! -d "$FULL_PATH" ]; then
    skip "Optional directory not present: $DIR"
    return
  fi

  if [ -r "$FULL_PATH" ]; then
    pass "Readable directory: $DIR"
  else
    fail "Directory is not readable: $DIR"
  fi
}

# -----------------------------------------------------------------------------
# 16. CLI permissions
# -----------------------------------------------------------------------------

check_cli_permissions() {
  SCRIPT="$1"
  FULL_PATH="$PROJECT_ROOT/$SCRIPT"

  if [ ! -f "$FULL_PATH" ]; then
    fail "Required CLI file missing: $SCRIPT"
    return
  fi

  if [ -x "$FULL_PATH" ]; then
    pass "Executable permission: $SCRIPT"
  else
    fail "Missing executable permission: $SCRIPT"
  fi

  if [ -r "$FULL_PATH" ]; then
    pass "Readable CLI file: $SCRIPT"
  else
    fail "CLI file is not readable: $SCRIPT"
  fi
}

# -----------------------------------------------------------------------------
# 17. Environment variable name validation
# -----------------------------------------------------------------------------

# This check does not source environment files or expose values.
# It checks variable names and assignment syntax only.

check_environment_variable_names() {
  FILE="$1"
  FULL_PATH="$PROJECT_ROOT/$FILE"

  if [ ! -f "$FULL_PATH" ]; then
    skip "Environment variable inspection skipped: $FILE"
    return
  fi

  if ! command -v awk >/dev/null 2>&1; then
    skip "Environment variable inspection requires awk"
    return
  fi

  if awk '
    /^[[:space:]]*$/ { next }
    /^[[:space:]]*#/ { next }

    {
      line = $0

      sub(/^[[:space:]]*/, "", line)

      if (line ~ /^export[[:space:]]+/) {
        sub(/^export[[:space:]]+/, "", line)
      }

      if (line !~ /^[A-Za-z_][A-Za-z0-9_]*=/) {
        invalid = 1
      }
    }

    END {
      exit invalid
    }
  ' "$FULL_PATH"; then
    pass "Environment variable assignment names valid: $FILE"
  else
    fail "Invalid environment variable assignment syntax: $FILE"
  fi
}

# -----------------------------------------------------------------------------
# 18. Test suite header
# -----------------------------------------------------------------------------

printf '\n%s\n' "$PROJECT_NAME Environment Test Suite"
printf '%s\n' '========================================'
printf 'Project version: %s\n' "$PROJECT_VERSION"
printf 'Test version:    %s\n' "$TEST_VERSION"
printf 'Project root:    %s\n' "$PROJECT_ROOT"

# -----------------------------------------------------------------------------
# 19. Required project files
# -----------------------------------------------------------------------------

section "Required project files"

check_file "package.json"
check_file "package-lock.json"
check_file "server.js"
check_file "project.manifest.json"
check_file ".nvmrc"
check_file "pyproject.toml"

# -----------------------------------------------------------------------------
# 20. Required project directories
# -----------------------------------------------------------------------------

section "Required project directories"

check_directory "shell"
check_directory "shell/bin"
check_directory "shell/tests"

# -----------------------------------------------------------------------------
# 21. Optional project directories
# -----------------------------------------------------------------------------

section "Optional project directories"

check_optional_directory "logs"
check_optional_directory ".reports"
check_optional_directory "storage"
check_optional_directory "data"
check_optional_directory "config"

# -----------------------------------------------------------------------------
# 22. Runtime executables
# -----------------------------------------------------------------------------

section "Runtime executables"

check_command "sh"
check_command "node"
check_command "npm"
check_command "python3"
check_command "awk"
check_command "grep"
check_command "sed"
check_command "stat"

# -----------------------------------------------------------------------------
# 23. Runtime versions
# -----------------------------------------------------------------------------

section "Runtime versions"

check_node_version
check_npm_version
check_python_version

# -----------------------------------------------------------------------------
# 24. Project configuration validation
# -----------------------------------------------------------------------------

section "Configuration validation"

check_json "package.json"
check_json "project.manifest.json"

check_package_metadata
check_nvmrc

# -----------------------------------------------------------------------------
# 25. Environment file inspection
# -----------------------------------------------------------------------------

section "Environment configuration"

check_private_environment_file ".env"
check_private_environment_file ".env.test"

check_environment_template ".env.example"
check_environment_template ".env.test.example"

check_environment_variable_names ".env.example"
check_environment_variable_names ".env.test.example"

# -----------------------------------------------------------------------------
# 26. Runtime directory permissions
# -----------------------------------------------------------------------------

section "Runtime directory permissions"

check_writable_directory "logs"
check_writable_directory ".reports"
check_writable_directory "storage"

check_readable_directory "config"
check_readable_directory "data"

# -----------------------------------------------------------------------------
# 27. Production CLI permissions
# -----------------------------------------------------------------------------

section "Production CLI permissions"

check_cli_permissions "shell/bin/medorbits"
check_cli_permissions "shell/bin/medorbits-admin"
check_cli_permissions "shell/bin/medorbits-dev"

# -----------------------------------------------------------------------------
# 28. Shell test suite availability
# -----------------------------------------------------------------------------

section "Shell test suite availability"

check_file "shell/tests/scripts.test.sh"
check_file "shell/tests/functions.test.sh"
check_file "shell/tests/environment.test.sh"

# -----------------------------------------------------------------------------
# 29. Final summary
# -----------------------------------------------------------------------------

section "Test summary"

printf 'Project version: %s\n' "$PROJECT_VERSION"
printf 'Test version:    %s\n' "$TEST_VERSION"
printf 'Passed:          %s\n' "$PASS_COUNT"
printf 'Failed:          %s\n' "$FAIL_COUNT"
printf 'Skipped:         %s\n' "$SKIP_COUNT"
printf 'Warnings:        %s\n' "$WARNING_COUNT"

printf '%s\n' '========================================'

if [ "$FAIL_COUNT" -gt 0 ]; then
  printf 'RESULT: FAILED\n' >&2
  exit 1
fi

if [ "$WARNING_COUNT" -gt 0 ]; then
  printf 'RESULT: PASSED WITH WARNINGS\n'
else
  printf 'RESULT: PASSED\n'
fi

exit 0
