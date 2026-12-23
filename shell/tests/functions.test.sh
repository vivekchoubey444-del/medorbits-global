#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# SHELL FUNCTION TEST SUITE
#
# File: shell/tests/functions.test.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-FUNCTION-TEST-002
# Runtime: POSIX shell
#
# PURPOSE
#   - Validate shell utility function behavior.
#   - Test logging and input validation.
#   - Test command detection and directory resolution.
#   - Verify argument and whitespace preservation.
#   - Verify exit-code propagation.
#   - Validate temporary-file handling.
#   - Test production CLI integration.
#
# EXIT CODES
#   0 = All mandatory tests passed.
#   1 = One or more tests failed.
#
# SECURITY
#   - Uses an isolated temporary directory.
#   - Does not modify project files.
#   - Executes only explicitly configured CLI integration tests.
#   - Uses temporary test fixtures.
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
# 2. Test configuration
# -----------------------------------------------------------------------------

PROJECT_NAME="MedOrbits Global"
PROJECT_VERSION="4.1.0"
TEST_VERSION="2.0.0"

TEMP_BASE="${TMPDIR:-/tmp}"
TEMP_DIR="$TEMP_BASE/medorbits-functions-tests-$$"

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0
WARNING_COUNT=0

# -----------------------------------------------------------------------------
# 3. Temporary directory
# -----------------------------------------------------------------------------

if [ ! -d "$TEMP_BASE" ] || [ ! -w "$TEMP_BASE" ]; then
  printf 'ERROR: Temporary directory unavailable: %s\n' "$TEMP_BASE" >&2
  exit 1
fi

if ! mkdir -m 700 "$TEMP_DIR" 2>/dev/null; then
  printf 'ERROR: Cannot create temporary test directory.\n' >&2
  exit 1
fi

cleanup() {
  if [ -n "${TEMP_DIR:-}" ] &&
     [ -d "$TEMP_DIR" ] &&
     [ "$TEMP_DIR" != "/" ] &&
     [ "$TEMP_DIR" != "$TEMP_BASE" ]; then
    rm -rf -- "$TEMP_DIR"
  fi
}

trap 'cleanup' EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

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

# -----------------------------------------------------------------------------
# 5. Assertion helpers
# -----------------------------------------------------------------------------

assert_equal() {
  EXPECTED="$1"
  ACTUAL="$2"
  DESCRIPTION="$3"

  if [ "$EXPECTED" = "$ACTUAL" ]; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION"
    printf '  Expected: <%s>\n' "$EXPECTED" >&2
    printf '  Actual:   <%s>\n' "$ACTUAL" >&2
  fi
}

assert_not_equal() {
  EXPECTED="$1"
  ACTUAL="$2"
  DESCRIPTION="$3"

  if [ "$EXPECTED" != "$ACTUAL" ]; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION"
  fi
}

assert_file() {
  if [ -f "$1" ]; then
    pass "$2"
  else
    fail "$2"
  fi
}

assert_directory() {
  if [ -d "$1" ]; then
    pass "$2"
  else
    fail "$2"
  fi
}

assert_executable() {
  if [ -x "$1" ]; then
    pass "$2"
  else
    fail "$2"
  fi
}

assert_contains() {
  FILE="$1"
  EXPECTED="$2"
  DESCRIPTION="$3"

  if [ ! -f "$FILE" ]; then
    fail "$DESCRIPTION (file missing)"
    return
  fi

  if grep -Fq "$EXPECTED" "$FILE"; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION"
  fi
}

assert_not_contains() {
  FILE="$1"
  UNEXPECTED="$2"
  DESCRIPTION="$3"

  if [ ! -f "$FILE" ]; then
    fail "$DESCRIPTION (file missing)"
    return
  fi

  if grep -Fq "$UNEXPECTED" "$FILE"; then
    fail "$DESCRIPTION"
  else
    pass "$DESCRIPTION"
  fi
}

assert_nonempty() {
  FILE="$1"
  DESCRIPTION="$2"

  if [ -s "$FILE" ]; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION"
  fi
}

assert_empty() {
  FILE="$1"
  DESCRIPTION="$2"

  if [ ! -s "$FILE" ]; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION"
  fi
}

# -----------------------------------------------------------------------------
# 6. Command execution helper
# -----------------------------------------------------------------------------

run_test() {
  DESCRIPTION="$1"
  EXPECTED_CODE="$2"

  shift 2

  ACTUAL_CODE=0

  "$@" >"$TEMP_DIR/test-output.txt" 2>&1 || ACTUAL_CODE=$?

  assert_equal "$EXPECTED_CODE" "$ACTUAL_CODE" "$DESCRIPTION"
}

# -----------------------------------------------------------------------------
# 7. Test header
# -----------------------------------------------------------------------------

printf '\n%s\n' "$PROJECT_NAME Shell Function Test Suite"
printf '%s\n' '==========================================='
printf 'Project version: %s\n' "$PROJECT_VERSION"
printf 'Test version:    %s\n' "$TEST_VERSION"
printf 'Project root:    %s\n' "$PROJECT_ROOT"

# -----------------------------------------------------------------------------
# 8. Project paths and directories
# -----------------------------------------------------------------------------

section "Path and directory validation"

assert_directory "$PROJECT_ROOT" "Project root resolves"
assert_directory "$SHELL_ROOT" "Shell directory exists"
assert_directory "$SHELL_BIN" "Shell binary directory exists"
assert_directory "$TEST_DIR" "Shell test directory exists"

RESOLVED_ROOT="$(
  CDPATH= cd -- "$TEST_DIR/../.." &&
  pwd -P
)"

assert_equal \
  "$PROJECT_ROOT" \
  "$RESOLVED_ROOT" \
  "Relative project-root resolution"

assert_file \
  "$PROJECT_ROOT/package.json" \
  "Root package.json exists"

# -----------------------------------------------------------------------------
# 9. Command availability
# -----------------------------------------------------------------------------

section "Command availability"

for COMMAND_NAME in sh node npm; do
  if command -v "$COMMAND_NAME" >/dev/null 2>&1; then
    pass "Command available: $COMMAND_NAME"
  else
    fail "Command unavailable: $COMMAND_NAME"
  fi
done

# -----------------------------------------------------------------------------
# 10. Create isolated function library
# -----------------------------------------------------------------------------

section "Temporary function library"

FUNCTION_SCRIPT="$TEMP_DIR/functions.sh"

cat >"$FUNCTION_SCRIPT" <<'EOF'
#!/usr/bin/env sh

# Test fixture only.
# These functions are isolated from production project files.

set -eu

log_info() {
  printf '[INFO] %s\n' "$*"
}

log_warn() {
  printf '[WARN] %s\n' "$*"
}

log_error() {
  printf '[ERROR] %s\n' "$*" >&2
}

require_value() {
  VALUE="${1:-}"

  if [ -z "$VALUE" ]; then
    log_error "A value is required."
    return 2
  fi

  printf '%s\n' "$VALUE"
}

is_command_available() {
  [ "$#" -eq 1 ] || return 2

  command -v "$1" >/dev/null 2>&1
}

resolve_directory() {
  [ "$#" -eq 1 ] || return 2

  [ -d "$1" ] || return 1

  CDPATH= cd -- "$1" &&
    pwd -P
}

is_file_readable() {
  [ "$#" -eq 1 ] || return 2

  [ -f "$1" ] && [ -r "$1" ]
}

is_directory_writable() {
  [ "$#" -eq 1 ] || return 2

  [ -d "$1" ] && [ -w "$1" ]
}

require_command() {
  [ "$#" -eq 1 ] || return 2

  if ! command -v "$1" >/dev/null 2>&1; then
    log_error "Required command unavailable: $1"
    return 127
  fi
}

EOF

if sh -n "$FUNCTION_SCRIPT"; then
  pass "Temporary function library syntax"
else
  fail "Temporary function library syntax"
fi

assert_file "$FUNCTION_SCRIPT" "Function fixture created"
assert_nonempty "$FUNCTION_SCRIPT" "Function fixture is non-empty"

# -----------------------------------------------------------------------------
# 11. Logging functions
# -----------------------------------------------------------------------------

section "Logging function validation"

sh -c '
  . "$1"
  log_info "test-message"
' sh "$FUNCTION_SCRIPT" \
  >"$TEMP_DIR/info.txt" 2>"$TEMP_DIR/info-error.txt"

assert_contains \
  "$TEMP_DIR/info.txt" \
  "[INFO] test-message" \
  "Information logger output"

assert_empty \
  "$TEMP_DIR/info-error.txt" \
  "Information logger does not write to stderr"

sh -c '
  . "$1"
  log_warn "test-warning"
' sh "$FUNCTION_SCRIPT" \
  >"$TEMP_DIR/warning.txt" 2>"$TEMP_DIR/warning-error.txt"

assert_contains \
  "$TEMP_DIR/warning.txt" \
  "[WARN] test-warning" \
  "Warning logger output"

sh -c '
  . "$1"
  log_error "test-error"
' sh "$FUNCTION_SCRIPT" \
  >"$TEMP_DIR/error.txt" 2>"$TEMP_DIR/error-output.txt"

assert_contains \
  "$TEMP_DIR/error-output.txt" \
  "[ERROR] test-error" \
  "Error logger writes to stderr"

assert_empty \
  "$TEMP_DIR/error.txt" \
  "Error logger does not write to stdout"

# -----------------------------------------------------------------------------
# 12. Input validation
# -----------------------------------------------------------------------------

section "Input validation"

run_test \
  "Required value accepts valid input" \
  0 \
  sh -c '. "$1"; require_value "MedOrbits"' sh "$FUNCTION_SCRIPT"

assert_contains \
  "$TEMP_DIR/test-output.txt" \
  "MedOrbits" \
  "Required value returns supplied input"

run_test \
  "Required value rejects empty input" \
  2 \
  sh -c '. "$1"; require_value ""' sh "$FUNCTION_SCRIPT"

run_test \
  "Required value rejects missing input" \
  2 \
  sh -c '. "$1"; require_value' sh "$FUNCTION_SCRIPT"

run_test \
  "Required value preserves spaces" \
  0 \
  sh -c '. "$1"; require_value "MedOrbits Global Platform"' sh "$FUNCTION_SCRIPT"

assert_contains \
  "$TEMP_DIR/test-output.txt" \
  "MedOrbits Global Platform" \
  "Required value preserves whitespace"

run_test \
  "Required value preserves special characters" \
  0 \
  sh -c '. "$1"; require_value "MedOrbits: 4.1.0 / Global"' sh "$FUNCTION_SCRIPT"

assert_contains \
  "$TEMP_DIR/test-output.txt" \
  "MedOrbits: 4.1.0 / Global" \
  "Required value preserves special characters"

# -----------------------------------------------------------------------------
# 13. Command detection
# -----------------------------------------------------------------------------

section "Command detection"

run_test \
  "Detects available shell" \
  0 \
  sh -c '. "$1"; is_command_available sh' sh "$FUNCTION_SCRIPT"

run_test \
  "Detects available Node.js" \
  0 \
  sh -c '. "$1"; is_command_available node' sh "$FUNCTION_SCRIPT"

run_test \
  "Rejects nonexistent command" \
  1 \
  sh -c '. "$1"; is_command_available medorbits-command-that-does-not-exist' sh "$FUNCTION_SCRIPT"

run_test \
  "Rejects missing command argument" \
  2 \
  sh -c '. "$1"; is_command_available' sh "$FUNCTION_SCRIPT"

run_test \
  "Rejects multiple command arguments" \
  2 \
  sh -c '. "$1"; is_command_available sh node' sh "$FUNCTION_SCRIPT"

run_test \
  "Required command accepts available command" \
  0 \
  sh -c '. "$1"; require_command sh' sh "$FUNCTION_SCRIPT"

run_test \
  "Required command rejects unavailable command" \
  127 \
  sh -c '. "$1"; require_command medorbits-command-that-does-not-exist' sh "$FUNCTION_SCRIPT"

# -----------------------------------------------------------------------------
# 14. Directory resolution
# -----------------------------------------------------------------------------

section "Directory resolution"

if sh -c '
  . "$1"
  resolve_directory "$2"
' sh "$FUNCTION_SCRIPT" "$PROJECT_ROOT" \
  >"$TEMP_DIR/resolved.txt" 2>&1; then

  assert_equal \
    "$PROJECT_ROOT" \
    "$(cat "$TEMP_DIR/resolved.txt")" \
    "Resolve project directory"
else
  fail "Resolve project directory"
fi

run_test \
  "Rejects nonexistent directory" \
  1 \
  sh -c '. "$1"; resolve_directory "$2"' sh \
  "$FUNCTION_SCRIPT" \
  "$TEMP_DIR/nonexistent-directory"

run_test \
  "Rejects missing directory argument" \
  2 \
  sh -c '. "$1"; resolve_directory' sh "$FUNCTION_SCRIPT"

run_test \
  "Rejects multiple directory arguments" \
  2 \
  sh -c '. "$1"; resolve_directory / /tmp' sh "$FUNCTION_SCRIPT"

# -----------------------------------------------------------------------------
# 15. File and directory validation
# -----------------------------------------------------------------------------

section "File and directory validation"

assert_file \
  "$FUNCTION_SCRIPT" \
  "Function fixture recognized as file"

assert_directory \
  "$TEMP_DIR" \
  "Temporary directory recognized"

run_test \
  "Readable file check succeeds" \
  0 \
  sh -c '. "$1"; is_file_readable "$2"' sh \
  "$FUNCTION_SCRIPT" \
  "$FUNCTION_SCRIPT"

run_test \
  "Readable file check rejects directory" \
  1 \
  sh -c '. "$1"; is_file_readable "$2"' sh \
  "$FUNCTION_SCRIPT" \
  "$TEMP_DIR"

run_test \
  "Writable directory check succeeds" \
  0 \
  sh -c '. "$1"; is_directory_writable "$2"' sh \
  "$FUNCTION_SCRIPT" \
  "$TEMP_DIR"

run_test \
  "Writable directory check rejects missing directory" \
  1 \
  sh -c '. "$1"; is_directory_writable "$2"' sh \
  "$FUNCTION_SCRIPT" \
  "$TEMP_DIR/missing"

# -----------------------------------------------------------------------------
# 16. Argument and whitespace handling
# -----------------------------------------------------------------------------

section "Argument handling"

ARGUMENT_OUTPUT="$TEMP_DIR/arguments.txt"

sh -c '
  for ARGUMENT do
    printf "<%s>\n" "$ARGUMENT"
  done
' sh \
  "first argument" \
  "second" \
  "value with spaces" \
  "special: @#$%&" \
  >"$ARGUMENT_OUTPUT"

assert_contains \
  "$ARGUMENT_OUTPUT" \
  "<first argument>" \
  "Preserves first argument"

assert_contains \
  "$ARGUMENT_OUTPUT" \
  "<second>" \
  "Preserves second argument"

assert_contains \
  "$ARGUMENT_OUTPUT" \
  "<value with spaces>" \
  "Preserves whitespace in arguments"

assert_contains \
  "$ARGUMENT_OUTPUT" \
  '<special: @#$%&>' \
  "Preserves special characters in arguments"

# -----------------------------------------------------------------------------
# 17. Multiline argument handling
# -----------------------------------------------------------------------------

section "Multiline input handling"

MULTILINE_OUTPUT="$TEMP_DIR/multiline.txt"

MULTILINE_VALUE='First line
Second line
Third line'

sh -c '
  printf "%s\n" "$1"
' sh "$MULTILINE_VALUE" >"$MULTILINE_OUTPUT"

assert_contains \
  "$MULTILINE_OUTPUT" \
  "First line" \
  "Preserves first multiline value"

assert_contains \
  "$MULTILINE_OUTPUT" \
  "Second line" \
  "Preserves second multiline value"

assert_contains \
  "$MULTILINE_OUTPUT" \
  "Third line" \
  "Preserves third multiline value"

# -----------------------------------------------------------------------------
# 18. Exit-code propagation
# -----------------------------------------------------------------------------

section "Exit-code propagation"

run_test \
  "Successful command returns zero" \
  0 \
  sh -c 'exit 0'

run_test \
  "Failed command preserves exit code 7" \
  7 \
  sh -c 'exit 7'

run_test \
  "Failed command preserves exit code 42" \
  42 \
  sh -c 'exit 42'

run_test \
  "Missing executable returns 127" \
  127 \
  sh -c 'command-that-does-not-exist-med-orbits'

# -----------------------------------------------------------------------------
# 19. Temporary-file handling
# -----------------------------------------------------------------------------

section "Temporary-file handling"

TEMP_FILE="$TEMP_DIR/safe-test.txt"

printf '%s\n' "MedOrbits test data" >"$TEMP_FILE"

assert_file \
  "$TEMP_FILE" \
  "Temporary file creation"

assert_equal \
  "MedOrbits test data" \
  "$(cat "$TEMP_FILE")" \
  "Temporary file content"

if rm "$TEMP_FILE"; then
  pass "Temporary file removal"
else
  fail "Temporary file removal"
fi

if [ ! -e "$TEMP_FILE" ]; then
  pass "Temporary file no longer exists"
else
  fail "Temporary file removal verification"
fi

# -----------------------------------------------------------------------------
# 20. File readability checks
# -----------------------------------------------------------------------------

section "Project file validation"

for FILE in \
  "$PROJECT_ROOT/package.json" \
  "$PROJECT_ROOT/shell/bin/medorbits" \
  "$PROJECT_ROOT/shell/bin/medorbits-admin" \
  "$PROJECT_ROOT/shell/bin/medorbits-dev"
do
  if [ -f "$FILE" ]; then
    if [ -r "$FILE" ]; then
      pass "Readable project file: ${FILE#"$PROJECT_ROOT"/}"
    else
      fail "Unreadable project file: ${FILE#"$PROJECT_ROOT"/}"
    fi
  else
    fail "Required project file missing: ${FILE#"$PROJECT_ROOT"/}"
  fi
done

# -----------------------------------------------------------------------------
# 21. CLI integration
# -----------------------------------------------------------------------------

section "CLI integration"

for CLI in medorbits medorbits-admin medorbits-dev; do
  CLI_PATH="$SHELL_BIN/$CLI"

  if [ ! -f "$CLI_PATH" ]; then
    fail "CLI file missing: $CLI"
    continue
  fi

  if sh -n "$CLI_PATH"; then
    pass "CLI syntax: $CLI"
  else
    fail "CLI syntax: $CLI"
  fi

  if [ -x "$CLI_PATH" ]; then
    pass "CLI executable permission: $CLI"
  else
    fail "CLI executable permission: $CLI"
  fi

  if sh "$CLI_PATH" root \
    >"$TEMP_DIR/cli-root.txt" \
    2>"$TEMP_DIR/cli-error.txt"; then

    ACTUAL_ROOT="$(cat "$TEMP_DIR/cli-root.txt")"

    assert_equal \
      "$PROJECT_ROOT" \
      "$ACTUAL_ROOT" \
      "CLI project-root resolution: $CLI"
  else
    fail "CLI root execution: $CLI"
    cat "$TEMP_DIR/cli-error.txt" >&2
  fi
done

# -----------------------------------------------------------------------------
# 22. Test fixture isolation
# -----------------------------------------------------------------------------

section "Test isolation"

if [ -f "$FUNCTION_SCRIPT" ]; then
  pass "Function fixture remains isolated in temporary directory"
else
  fail "Function fixture unexpectedly missing"
fi

case "$FUNCTION_SCRIPT" in
  "$TEMP_DIR"/*)
    pass "Function fixture is inside temporary directory"
    ;;
  *)
    fail "Function fixture escaped temporary directory"
    ;;
esac

# -----------------------------------------------------------------------------
# 23. Final summary
# -----------------------------------------------------------------------------

section "Test summary"

printf 'Project version: %s\n' "$PROJECT_VERSION"
printf 'Test version:    %s\n' "$TEST_VERSION"
printf 'Passed:          %s\n' "$PASS_COUNT"
printf 'Failed:          %s\n' "$FAIL_COUNT"
printf 'Skipped:         %s\n' "$SKIP_COUNT"
printf 'Warnings:        %s\n' "$WARNING_COUNT"

printf '%s\n' '==========================================='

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
