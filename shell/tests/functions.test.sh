#!/usr/bin/env sh
# =============================================================================
# MEDORBITS SHELL FUNCTION TESTS
# File: shell/tests/functions.test.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX shell
# =============================================================================

set -eu

TEST_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$TEST_DIR/../.." && pwd -P)"

PASS_COUNT=0
FAIL_COUNT=0
TEMP_DIR="${TMPDIR:-/tmp}/medorbits-functions-tests-$$"

mkdir -p "$TEMP_DIR"

cleanup() {
  rm -rf "$TEMP_DIR"
}

trap cleanup EXIT HUP INT TERM

# Test reporting.
pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  printf 'PASS: %s\n' "$1"
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf 'FAIL: %s\n' "$1" >&2
}

assert_equal() {
  EXPECTED="$1"
  ACTUAL="$2"
  DESCRIPTION="$3"

  if [ "$EXPECTED" = "$ACTUAL" ]; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION (expected: '$EXPECTED', received: '$ACTUAL')"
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

assert_contains() {
  FILE="$1"
  EXPECTED="$2"
  DESCRIPTION="$3"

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

  if grep -Fq "$UNEXPECTED" "$FILE"; then
    fail "$DESCRIPTION"
  else
    pass "$DESCRIPTION"
  fi
}

# Execute a test without terminating the suite.
run_test() {
  DESCRIPTION="$1"
  EXPECTED_CODE="$2"
  shift 2

  ACTUAL_CODE=0
  "$@" >"$TEMP_DIR/test-output.txt" 2>&1 || ACTUAL_CODE=$?

  assert_equal "$EXPECTED_CODE" "$ACTUAL_CODE" "$DESCRIPTION"
}

printf '\nMedOrbits Shell Function Tests\n'
printf '%s\n' '=============================='

# 1. Path and directory functions.
printf '\n[Path and directory checks]\n'

assert_directory "$PROJECT_ROOT" "Project root resolves"
assert_directory "$PROJECT_ROOT/shell" "Shell directory exists"
assert_directory "$PROJECT_ROOT/shell/bin" "CLI directory exists"
assert_directory "$PROJECT_ROOT/shell/tests" "Test directory exists"

assert_equal \
  "$PROJECT_ROOT" \
  "$(CDPATH= cd -- "$TEST_DIR/../.." && pwd -P)" \
  "Relative path resolution"

# 2. Executable availability.
printf '\n[Command availability]\n'

for COMMAND_NAME in sh node npm; do
  if command -v "$COMMAND_NAME" >/dev/null 2>&1; then
    pass "Command available: $COMMAND_NAME"
  else
    fail "Command unavailable: $COMMAND_NAME"
  fi
done

# 3. Shell function behavior.
printf '\n[Shell function behavior]\n'

FUNCTION_SCRIPT="$TEMP_DIR/functions.sh"

cat >"$FUNCTION_SCRIPT" <<'EOF'
#!/usr/bin/env sh

set -eu

log_info() {
  printf '[INFO] %s\n' "$*"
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
  command -v "$1" >/dev/null 2>&1
}

resolve_directory() {
  CDPATH= cd -- "$1" && pwd -P
}

EOF

if sh -n "$FUNCTION_SCRIPT"; then
  pass "Temporary function library has valid shell syntax"
else
  fail "Temporary function library syntax"
fi

# 4. Logging function tests.
printf '\n[Logging functions]\n'

sh -c '
  . "$1"
  log_info "test-message"
' sh "$FUNCTION_SCRIPT" >"$TEMP_DIR/info.txt" 2>&1

assert_contains "$TEMP_DIR/info.txt" "[INFO] test-message" "Information logger"

sh -c '
  . "$1"
  log_error "test-error"
' sh "$FUNCTION_SCRIPT" >"$TEMP_DIR/error.txt" 2>&1

assert_contains "$TEMP_DIR/error.txt" "[ERROR] test-error" "Error logger"

# 5. Input validation tests.
printf '\n[Input validation]\n'

run_test "Required value accepts valid input" 0 \
  sh -c '. "$1"; require_value "MedOrbits"' sh "$FUNCTION_SCRIPT"

run_test "Required value rejects empty input" 2 \
  sh -c '. "$1"; require_value ""' sh "$FUNCTION_SCRIPT"

run_test "Required value rejects missing input" 2 \
  sh -c '. "$1"; require_value' sh "$FUNCTION_SCRIPT"

# 6. Command detection tests.
printf '\n[Command detection]\n'

run_test "Detects available shell" 0 \
  sh -c '. "$1"; is_command_available sh' sh "$FUNCTION_SCRIPT"

run_test "Rejects nonexistent command" 1 \
  sh -c '. "$1"; is_command_available medorbits-command-that-does-not-exist' sh "$FUNCTION_SCRIPT"

# 7. Directory resolution tests.
printf '\n[Directory resolution]\n'

if sh -c '. "$1"; resolve_directory "$2"' sh "$FUNCTION_SCRIPT" "$PROJECT_ROOT" \
  >"$TEMP_DIR/resolved.txt" 2>&1; then
  assert_equal "$PROJECT_ROOT" "$(cat "$TEMP_DIR/resolved.txt")" "Resolve project directory"
else
  fail "Resolve project directory"
fi

# 8. Argument and whitespace handling.
printf '\n[Argument handling]\n'

ARGUMENT_OUTPUT="$TEMP_DIR/arguments.txt"

sh -c '
  for ARGUMENT do
    printf "<%s>\n" "$ARGUMENT"
  done
' sh "first argument" "second" "value with spaces" >"$ARGUMENT_OUTPUT"

assert_contains "$ARGUMENT_OUTPUT" "<first argument>" "Preserves first argument"
assert_contains "$ARGUMENT_OUTPUT" "<second>" "Preserves second argument"
assert_contains "$ARGUMENT_OUTPUT" "<value with spaces>" "Preserves whitespace in arguments"

# 9. Exit-code propagation.
printf '\n[Exit-code propagation]\n'

run_test "Successful command returns zero" 0 sh -c 'exit 0'
run_test "Failed command preserves exit code" 7 sh -c 'exit 7'
run_test "Missing executable returns failure" 127 \
  sh -c 'command-that-does-not-exist-med-orbits'

# 10. Temporary-file handling.
printf '\n[Temporary-file handling]\n'

TEMP_FILE="$TEMP_DIR/safe-test.txt"

printf '%s\n' "MedOrbits test data" >"$TEMP_FILE"

assert_file "$TEMP_FILE" "Temporary file creation"

assert_equal \
  "MedOrbits test data" \
  "$(cat "$TEMP_FILE")" \
  "Temporary file content"

if rm "$TEMP_FILE"; then
  pass "Temporary file removal"
else
  fail "Temporary file removal"
fi

# 11. CLI integration checks.
printf '\n[CLI integration]\n'

for CLI in medorbits medorbits-admin medorbits-dev; do
  CLI_PATH="$PROJECT_ROOT/shell/bin/$CLI"

  if [ ! -f "$CLI_PATH" ]; then
    fail "CLI file missing: $CLI"
    continue
  fi

  if sh -n "$CLI_PATH"; then
    pass "CLI syntax: $CLI"
  else
    fail "CLI syntax: $CLI"
  fi

  if sh "$CLI_PATH" root >"$TEMP_DIR/cli-root.txt" 2>&1; then
    assert_equal "$PROJECT_ROOT" "$(cat "$TEMP_DIR/cli-root.txt")" "CLI root: $CLI"
  else
    fail "CLI root execution: $CLI"
  fi
done

# 12. Final summary.
printf '\n%s\n' '=============================='
printf 'Passed: %s\n' "$PASS_COUNT"
printf 'Failed: %s\n' "$FAIL_COUNT"
printf '%s\n' '=============================='

if [ "$FAIL_COUNT" -gt 0 ]; then
  printf 'RESULT: FAILED\n' >&2
  exit 1
fi

printf 'RESULT: PASSED\n'
exit 0
