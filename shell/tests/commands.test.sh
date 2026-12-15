#!/usr/bin/env sh
# =============================================================================
# MEDORBITS SHELL COMMAND TESTS
# File: shell/tests/commands.test.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX shell
# =============================================================================

set -eu

TEST_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$TEST_DIR/../.." && pwd -P)"
BIN_DIR="$PROJECT_ROOT/shell/bin"

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0

TEMP_DIR="${TMPDIR:-/tmp}/medorbits-shell-tests-$$"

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

skip() {
  SKIP_COUNT=$((SKIP_COUNT + 1))
  printf 'SKIP: %s\n' "$1"
}

# Assertions.
assert_file() {
  if [ -f "$1" ]; then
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

assert_exit_code() {
  ACTUAL="$1"
  EXPECTED="$2"
  DESCRIPTION="$3"

  if [ "$ACTUAL" -eq "$EXPECTED" ]; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION (expected $EXPECTED, received $ACTUAL)"
  fi
}

run_capture() {
  OUTPUT_FILE="$1"
  shift

  "$@" >"$OUTPUT_FILE" 2>&1
}

run_expect_failure() {
  EXPECTED_CODE="$1"
  OUTPUT_FILE="$2"
  shift 2

  ACTUAL_CODE=0

  "$@" >"$OUTPUT_FILE" 2>&1 || ACTUAL_CODE=$?

  assert_exit_code "$ACTUAL_CODE" "$EXPECTED_CODE" "$*"
}

printf '\nMedOrbits Shell Command Test Suite\n'
printf '%s\n' '=================================='
printf 'Project root: %s\n\n' "$PROJECT_ROOT"

# 1. Required files.
assert_file "$PROJECT_ROOT/package.json" "Project package.json exists"
assert_file "$BIN_DIR/medorbits" "Main CLI exists"
assert_file "$BIN_DIR/medorbits-admin" "Admin CLI exists"
assert_file "$BIN_DIR/medorbits-dev" "Development CLI exists"

# 2. Shell syntax.
for SCRIPT in \
  "$BIN_DIR/medorbits" \
  "$BIN_DIR/medorbits-admin" \
  "$BIN_DIR/medorbits-dev" \
  "$TEST_DIR/commands.test.sh"
do
  if [ -f "$SCRIPT" ] && sh -n "$SCRIPT"; then
    pass "Shell syntax: ${SCRIPT##*/}"
  else
    fail "Shell syntax: ${SCRIPT##*/}"
  fi
done

# 3. Main CLI.
if [ -f "$BIN_DIR/medorbits" ]; then
  if run_capture "$TEMP_DIR/main-help.txt" sh "$BIN_DIR/medorbits" help; then
    assert_contains "$TEMP_DIR/main-help.txt" "MedOrbits Command Line Interface" "Main CLI help"
  else
    fail "Main CLI help command"
  fi

  if run_capture "$TEMP_DIR/main-version.txt" sh "$BIN_DIR/medorbits" --version; then
    assert_contains "$TEMP_DIR/main-version.txt" "medorbits 1.0.0" "Main CLI version"
  else
    fail "Main CLI version command"
  fi

  if run_capture "$TEMP_DIR/main-root.txt" sh "$BIN_DIR/medorbits" root; then
    if [ "$(cat "$TEMP_DIR/main-root.txt")" = "$PROJECT_ROOT" ]; then
      pass "Main CLI project-root resolution"
    else
      fail "Main CLI project-root resolution"
    fi
  else
    fail "Main CLI root command"
  fi

  run_expect_failure 2 "$TEMP_DIR/main-invalid.txt" \
    sh "$BIN_DIR/medorbits" invalid-command
else
  skip "Main CLI tests: launcher missing"
fi

# 4. Administrative CLI.
if [ -f "$BIN_DIR/medorbits-admin" ]; then
  if run_capture "$TEMP_DIR/admin-help.txt" sh "$BIN_DIR/medorbits-admin" help; then
    assert_contains "$TEMP_DIR/admin-help.txt" "MedOrbits Administrative CLI" "Admin CLI help"
  else
    fail "Admin CLI help command"
  fi

  if run_capture "$TEMP_DIR/admin-version.txt" sh "$BIN_DIR/medorbits-admin" --version; then
    assert_contains "$TEMP_DIR/admin-version.txt" "medorbits-admin 1.0.0" "Admin CLI version"
  else
    fail "Admin CLI version command"
  fi

  if run_capture "$TEMP_DIR/admin-root.txt" sh "$BIN_DIR/medorbits-admin" root; then
    if [ "$(cat "$TEMP_DIR/admin-root.txt")" = "$PROJECT_ROOT" ]; then
      pass "Admin CLI project-root resolution"
    else
      fail "Admin CLI project-root resolution"
    fi
  else
    fail "Admin CLI root command"
  fi

  run_expect_failure 2 "$TEMP_DIR/admin-clean.txt" \
    sh "$BIN_DIR/medorbits-admin" clean

  run_expect_failure 2 "$TEMP_DIR/admin-restart.txt" \
    sh "$BIN_DIR/medorbits-admin" restart

  run_expect_failure 2 "$TEMP_DIR/admin-invalid.txt" \
    sh "$BIN_DIR/medorbits-admin" invalid-command
else
  skip "Admin CLI tests: launcher missing"
fi

# 5. Development CLI.
if [ -f "$BIN_DIR/medorbits-dev" ]; then
  if run_capture "$TEMP_DIR/dev-help.txt" sh "$BIN_DIR/medorbits-dev" help; then
    assert_contains "$TEMP_DIR/dev-help.txt" "MedOrbits Development CLI" "Development CLI help"
  else
    fail "Development CLI help command"
  fi

  if run_capture "$TEMP_DIR/dev-version.txt" sh "$BIN_DIR/medorbits-dev" --version; then
    assert_contains "$TEMP_DIR/dev-version.txt" "medorbits-dev 1.0.0" "Development CLI version"
  else
    fail "Development CLI version command"
  fi

  if run_capture "$TEMP_DIR/dev-root.txt" sh "$BIN_DIR/medorbits-dev" root; then
    if [ "$(cat "$TEMP_DIR/dev-root.txt")" = "$PROJECT_ROOT" ]; then
      pass "Development CLI project-root resolution"
    else
      fail "Development CLI project-root resolution"
    fi
  else
    fail "Development CLI root command"
  fi

  run_expect_failure 2 "$TEMP_DIR/dev-invalid.txt" \
    sh "$BIN_DIR/medorbits-dev" invalid-command
else
  skip "Development CLI tests: launcher missing"
fi

# 6. Final summary.
printf '\n%s\n' '=================================='
printf 'Passed:  %s\n' "$PASS_COUNT"
printf 'Failed:  %s\n' "$FAIL_COUNT"
printf 'Skipped: %s\n' "$SKIP_COUNT"
printf '%s\n' '=================================='

if [ "$FAIL_COUNT" -gt 0 ]; then
  printf 'RESULT: FAILED\n' >&2
  exit 1
fi

printf 'RESULT: PASSED\n'
exit 0
