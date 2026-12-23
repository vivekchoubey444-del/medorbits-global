#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# SHELL COMMAND TEST SUITE
#
# File: shell/tests/commands.test.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-COMMAND-TEST-002
# Runtime: POSIX shell
#
# PURPOSE
#   - Validate production CLI launchers.
#   - Verify shell syntax and POSIX shebangs.
#   - Test help and version commands.
#   - Verify project-root resolution.
#   - Validate invalid-command handling.
#   - Check executable permissions.
#   - Capture stdout and stderr independently.
#   - Test CLI behavior from an unrelated working directory.
#
# CLI TARGETS
#   - shell/bin/medorbits
#   - shell/bin/medorbits-admin
#   - shell/bin/medorbits-dev
#
# SECURITY
#   - Does not execute destructive administrative operations.
#   - Does not run clean, restart, reset or deployment commands.
#   - Uses an isolated temporary directory.
#   - Does not modify production project files.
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

BIN_DIR="$PROJECT_ROOT/shell/bin"

# -----------------------------------------------------------------------------
# 2. Configuration
# -----------------------------------------------------------------------------

PROJECT_NAME="MedOrbits Global"
PROJECT_VERSION="4.1.0"
TEST_VERSION="2.0.0"

TEMP_BASE="${TMPDIR:-/tmp}"
TEMP_DIR="$TEMP_BASE/medorbits-command-tests-$$"

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0
WARNING_COUNT=0

# -----------------------------------------------------------------------------
# 3. Temporary directory initialization
# -----------------------------------------------------------------------------

if [ ! -d "$TEMP_BASE" ] || [ ! -w "$TEMP_BASE" ]; then
  printf 'ERROR: Temporary directory unavailable: %s\n' "$TEMP_BASE" >&2
  exit 1
fi

if ! mkdir -m 700 "$TEMP_DIR" 2>/dev/null; then
  printf 'ERROR: Cannot create isolated temporary directory.\n' >&2
  exit 1
fi

# -----------------------------------------------------------------------------
# 4. Cleanup
# -----------------------------------------------------------------------------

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
# 5. Reporting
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
# 6. Assertions
# -----------------------------------------------------------------------------

assert_file() {
  FILE="$1"
  DESCRIPTION="$2"

  if [ -f "$FILE" ]; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION"
  fi
}

assert_contains() {
  FILE="$1"
  EXPECTED="$2"
  DESCRIPTION="$3"

  if [ ! -f "$FILE" ]; then
    fail "$DESCRIPTION (output file missing)"
    return
  fi

  if grep -Fq "$EXPECTED" "$FILE"; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION"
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

# -----------------------------------------------------------------------------
# 7. Command execution helpers
# -----------------------------------------------------------------------------

run_capture() {
  OUTPUT_FILE="$1"
  ERROR_FILE="$2"

  shift 2

  "$@" >"$OUTPUT_FILE" 2>"$ERROR_FILE"
}

run_expect_exit() {
  EXPECTED_CODE="$1"
  OUTPUT_FILE="$2"
  ERROR_FILE="$3"
  DESCRIPTION="$4"

  shift 4

  ACTUAL_CODE=0

  "$@" >"$OUTPUT_FILE" 2>"$ERROR_FILE" || ACTUAL_CODE=$?

  assert_exit_code "$ACTUAL_CODE" "$EXPECTED_CODE" "$DESCRIPTION"
}

# -----------------------------------------------------------------------------
# 8. CLI syntax and metadata checks
# -----------------------------------------------------------------------------

check_cli_syntax() {
  CLI="$1"
  RELATIVE="$(relative_path "$CLI")"

  if sh -n "$CLI" 2>"$TEMP_DIR/syntax-error.txt"; then
    pass "POSIX shell syntax: $RELATIVE"
  else
    fail "POSIX shell syntax: $RELATIVE"
    cat "$TEMP_DIR/syntax-error.txt" >&2
  fi
}

check_cli_shebang() {
  CLI="$1"
  RELATIVE="$(relative_path "$CLI")"

  FIRST_LINE="$(sed -n '1p' "$CLI")"

  case "$FIRST_LINE" in
    '#!/bin/sh'|'#!/usr/bin/env sh')
      pass "POSIX shell shebang: $RELATIVE"
      ;;
    *)
      fail "Invalid POSIX shell shebang: $RELATIVE"
      ;;
  esac
}

check_cli_executable() {
  CLI="$1"
  RELATIVE="$(relative_path "$CLI")"

  if [ -x "$CLI" ]; then
    pass "Executable permission: $RELATIVE"
  else
    fail "Missing executable permission: $RELATIVE"
  fi
}

# -----------------------------------------------------------------------------
# 9. Help command validation
# -----------------------------------------------------------------------------

check_help() {
  CLI="$1"
  CLI_NAME="$2"
  EXPECTED_TITLE="$3"

  OUTPUT="$TEMP_DIR/$CLI_NAME-help-output.txt"
  ERROR="$TEMP_DIR/$CLI_NAME-help-error.txt"

  if run_capture "$OUTPUT" "$ERROR" sh "$CLI" help; then
    assert_nonempty "$OUTPUT" "$CLI_NAME help output"

    if [ -n "$EXPECTED_TITLE" ]; then
      if grep -Fq "$EXPECTED_TITLE" "$OUTPUT" ||
         grep -Fq "$EXPECTED_TITLE" "$ERROR"; then
        pass "$CLI_NAME help title"
      else
        fail "$CLI_NAME help title"
      fi
    fi
  else
    fail "$CLI_NAME help command"

    cat "$OUTPUT" >&2
    cat "$ERROR" >&2
  fi
}

# -----------------------------------------------------------------------------
# 10. Version command validation
# -----------------------------------------------------------------------------

check_version() {
  CLI="$1"
  CLI_NAME="$2"
  EXPECTED_PREFIX="$3"

  OUTPUT="$TEMP_DIR/$CLI_NAME-version-output.txt"
  ERROR="$TEMP_DIR/$CLI_NAME-version-error.txt"

  if run_capture "$OUTPUT" "$ERROR" sh "$CLI" --version; then
    assert_nonempty "$OUTPUT" "$CLI_NAME version output"

    if grep -Fq "$EXPECTED_PREFIX" "$OUTPUT"; then
      pass "$CLI_NAME version identifier"
    else
      fail "$CLI_NAME version identifier"
      cat "$OUTPUT" >&2
    fi
  else
    fail "$CLI_NAME version command"

    cat "$OUTPUT" >&2
    cat "$ERROR" >&2
  fi
}

# -----------------------------------------------------------------------------
# 11. Project-root resolution
# -----------------------------------------------------------------------------

check_root() {
  CLI="$1"
  CLI_NAME="$2"

  OUTPUT="$TEMP_DIR/$CLI_NAME-root-output.txt"
  ERROR="$TEMP_DIR/$CLI_NAME-root-error.txt"

  if (
    cd "$TEMP_DIR" &&
    sh "$CLI" root
  ) >"$OUTPUT" 2>"$ERROR"; then

    ACTUAL_ROOT="$(cat "$OUTPUT")"

    assert_equal \
      "$PROJECT_ROOT" \
      "$ACTUAL_ROOT" \
      "$CLI_NAME project-root resolution"
  else
    fail "$CLI_NAME root command"

    cat "$OUTPUT" >&2
    cat "$ERROR" >&2
  fi
}

# -----------------------------------------------------------------------------
# 12. Invalid-command validation
# -----------------------------------------------------------------------------

check_invalid_command() {
  CLI="$1"
  CLI_NAME="$2"

  OUTPUT="$TEMP_DIR/$CLI_NAME-invalid-output.txt"
  ERROR="$TEMP_DIR/$CLI_NAME-invalid-error.txt"

  run_expect_exit \
    2 \
    "$OUTPUT" \
    "$ERROR" \
    "$CLI_NAME rejects unknown command" \
    sh "$CLI" medorbits-invalid-test-command

  if [ -s "$OUTPUT" ] || [ -s "$ERROR" ]; then
    pass "$CLI_NAME provides invalid-command feedback"
  else
    fail "$CLI_NAME provides invalid-command feedback"
  fi
}

# -----------------------------------------------------------------------------
# 13. Generic CLI test runner
# -----------------------------------------------------------------------------

test_cli() {
  CLI="$1"
  CLI_NAME="$2"
  HELP_TITLE="$3"
  VERSION_PREFIX="$4"

  printf '\n[%s CLI]\n' "$CLI_NAME"

  if [ ! -f "$CLI" ]; then
    fail "$CLI_NAME CLI missing: $(relative_path "$CLI")"
    return
  fi

  check_cli_syntax "$CLI"
  check_cli_shebang "$CLI"
  check_cli_executable "$CLI"

  check_help "$CLI" "$CLI_NAME" "$HELP_TITLE"

  check_version "$CLI" "$CLI_NAME" "$VERSION_PREFIX"

  check_root "$CLI" "$CLI_NAME"

  check_invalid_command "$CLI" "$CLI_NAME"
}

# -----------------------------------------------------------------------------
# 14. Test suite header
# -----------------------------------------------------------------------------

printf '\n%s\n' "$PROJECT_NAME Shell Command Test Suite"
printf '%s\n' '=========================================='
printf 'Project version: %s\n' "$PROJECT_VERSION"
printf 'Test version:    %s\n' "$TEST_VERSION"
printf 'Project root:    %s\n' "$PROJECT_ROOT"

# -----------------------------------------------------------------------------
# 15. Required project files
# -----------------------------------------------------------------------------

section "Project prerequisites"

assert_file \
  "$PROJECT_ROOT/package.json" \
  "Project package.json exists"

assert_file \
  "$TEST_DIR/commands.test.sh" \
  "Command test file exists"

# -----------------------------------------------------------------------------
# 16. Production CLI launchers
# -----------------------------------------------------------------------------

section "CLI launcher availability"

for CLI in \
  "$BIN_DIR/medorbits" \
  "$BIN_DIR/medorbits-admin" \
  "$BIN_DIR/medorbits-dev"
do
  assert_file "$CLI" "CLI exists: $(relative_path "$CLI")"
done

# -----------------------------------------------------------------------------
# 17. Main CLI
# -----------------------------------------------------------------------------

test_cli \
  "$BIN_DIR/medorbits" \
  "Main" \
  "MedOrbits Command Line Interface" \
  "medorbits"

# -----------------------------------------------------------------------------
# 18. Administrative CLI
# -----------------------------------------------------------------------------

test_cli \
  "$BIN_DIR/medorbits-admin" \
  "Admin" \
  "MedOrbits Administrative CLI" \
  "medorbits-admin"

# -----------------------------------------------------------------------------
# 19. Development CLI
# -----------------------------------------------------------------------------

test_cli \
  "$BIN_DIR/medorbits-dev" \
  "Development" \
  "MedOrbits Development CLI" \
  "medorbits-dev"

# -----------------------------------------------------------------------------
# 20. Administrative destructive-command policy
# -----------------------------------------------------------------------------

section "Administrative command safety"

warning "Destructive administrative commands are not executed by this test suite."

skip "Admin clean command execution requires an isolated integration environment"
skip "Admin restart command execution requires an isolated integration environment"
skip "Production deployment and reset commands are intentionally excluded"

# -----------------------------------------------------------------------------
# 21. Temporary-directory isolation
# -----------------------------------------------------------------------------

section "Temporary-directory isolation"

if [ -d "$TEMP_DIR" ]; then
  pass "Temporary test directory exists"
else
  fail "Temporary test directory missing"
fi

case "$TEMP_DIR" in
  "$TEMP_BASE"/medorbits-command-tests-*)
    pass "Temporary test directory uses expected path"
    ;;
  *)
    fail "Unexpected temporary directory path"
    ;;
esac

# -----------------------------------------------------------------------------
# 22. Final summary
# -----------------------------------------------------------------------------

section "Test summary"

printf 'Project version: %s\n' "$PROJECT_VERSION"
printf 'Test version:    %s\n' "$TEST_VERSION"
printf 'Passed:          %s\n' "$PASS_COUNT"
printf 'Failed:          %s\n' "$FAIL_COUNT"
printf 'Skipped:         %s\n' "$SKIP_COUNT"
printf 'Warnings:        %s\n' "$WARNING_COUNT"

printf '%s\n' '=========================================='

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
