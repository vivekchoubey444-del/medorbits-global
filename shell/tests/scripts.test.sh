#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# SHELL SCRIPT TEST SUITE
#
# File: shell/tests/scripts.test.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-TEST-002
# Runtime: POSIX shell
#
# PURPOSE
#   - Discover and validate project shell scripts.
#   - Verify POSIX syntax and shebang declarations.
#   - Check executable permissions for production CLIs.
#   - Validate CLI root and help commands.
#   - Detect potentially dangerous command patterns.
#   - Validate line endings and basic file integrity.
#   - Optionally execute ShellCheck when available.
#
# EXIT CODES
#   0 = All mandatory tests passed.
#   1 = One or more mandatory tests failed.
#
# SECURITY
#   - Does not execute discovered shell scripts automatically.
#   - CLI integration checks execute only the explicitly configured CLIs.
#   - Temporary files are isolated and cleaned up on exit.
#   - Destructive-pattern checks are heuristic and require review.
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
TEMP_DIR="$TEMP_BASE/medorbits-shell-tests-$$"

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0
WARNING_COUNT=0

SCRIPT_COUNT=0

SHELLCHECK_AVAILABLE=0

# -----------------------------------------------------------------------------
# 3. Temporary directory initialization
# -----------------------------------------------------------------------------

if [ ! -d "$TEMP_BASE" ] || [ ! -w "$TEMP_BASE" ]; then
  printf 'ERROR: Temporary directory is unavailable: %s\n' "$TEMP_BASE" >&2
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
  CLEANUP_STATUS=0

  if [ -n "${TEMP_DIR:-}" ] &&
     [ -d "$TEMP_DIR" ] &&
     [ "$TEMP_DIR" != "/" ] &&
     [ "$TEMP_DIR" != "$TEMP_BASE" ]; then
    rm -rf -- "$TEMP_DIR" || CLEANUP_STATUS=1
  fi

  return "$CLEANUP_STATUS"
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
# 6. File validation helpers
# -----------------------------------------------------------------------------

check_file_exists() {
  FILE="$1"
  DESCRIPTION="$2"

  if [ -f "$FILE" ]; then
    pass "$DESCRIPTION"
  else
    fail "$DESCRIPTION"
  fi
}

check_syntax() {
  SCRIPT="$1"
  RELATIVE="$(relative_path "$SCRIPT")"

  if sh -n "$SCRIPT" 2>"$TEMP_DIR/syntax-error.txt"; then
    pass "POSIX syntax: $RELATIVE"
  else
    fail "POSIX syntax: $RELATIVE"
    cat "$TEMP_DIR/syntax-error.txt" >&2
  fi
}

check_shebang() {
  SCRIPT="$1"
  RELATIVE="$(relative_path "$SCRIPT")"

  FIRST_LINE="$(sed -n '1p' "$SCRIPT")"

  case "$FIRST_LINE" in
    '#!/bin/sh'|'#!/usr/bin/env sh')
      pass "POSIX shebang: $RELATIVE"
      ;;
    *)
      fail "Invalid or missing POSIX shebang: $RELATIVE"
      ;;
  esac
}

check_executable() {
  SCRIPT="$1"
  RELATIVE="$(relative_path "$SCRIPT")"

  if [ -x "$SCRIPT" ]; then
    pass "Executable permission: $RELATIVE"
  else
    fail "Missing executable permission: $RELATIVE"
  fi
}

check_nonempty() {
  FILE="$1"
  RELATIVE="$(relative_path "$FILE")"

  if [ -s "$FILE" ]; then
    pass "Non-empty file: $RELATIVE"
  else
    fail "Empty file: $RELATIVE"
  fi
}

# -----------------------------------------------------------------------------
# 7. CLI integration helpers
# -----------------------------------------------------------------------------

check_cli_root() {
  CLI="$1"
  EXPECTED_ROOT="$PROJECT_ROOT"
  RELATIVE="$(relative_path "$CLI")"

  if [ ! -f "$CLI" ]; then
    skip "CLI root check unavailable: $RELATIVE"
    return
  fi

  if (
    cd "$PROJECT_ROOT" &&
    sh "$CLI" root
  ) >"$TEMP_DIR/root-output.txt" 2>"$TEMP_DIR/root-error.txt"; then

    ACTUAL_ROOT="$(cat "$TEMP_DIR/root-output.txt")"

    if [ "$ACTUAL_ROOT" = "$EXPECTED_ROOT" ]; then
      pass "CLI project-root resolution: $RELATIVE"
    else
      fail "Incorrect CLI project-root resolution: $RELATIVE"

      printf 'Expected: %s\n' "$EXPECTED_ROOT" >&2
      printf 'Actual:   %s\n' "$ACTUAL_ROOT" >&2
    fi
  else
    fail "CLI root command failed: $RELATIVE"
    cat "$TEMP_DIR/root-error.txt" >&2
  fi
}

check_cli_help() {
  CLI="$1"
  RELATIVE="$(relative_path "$CLI")"

  if [ ! -f "$CLI" ]; then
    skip "CLI help check unavailable: $RELATIVE"
    return
  fi

  if (
    cd "$PROJECT_ROOT" &&
    sh "$CLI" help
  ) >"$TEMP_DIR/help-output.txt" 2>"$TEMP_DIR/help-error.txt"; then

    if [ -s "$TEMP_DIR/help-output.txt" ]; then
      pass "CLI help command: $RELATIVE"
    else
      fail "Empty CLI help output: $RELATIVE"
    fi
  else
    fail "CLI help command failed: $RELATIVE"
    cat "$TEMP_DIR/help-error.txt" >&2
  fi
}

# -----------------------------------------------------------------------------
# 8. Destructive-pattern checks
# -----------------------------------------------------------------------------

check_unsafe_patterns() {
  SCRIPT="$1"
  RELATIVE="$(relative_path "$SCRIPT")"

  if grep -En \
    '(^|[;&|[:space:]])rm[[:space:]]+-[^[:space:]]*r[^[:space:]]*f|(^|[;&|[:space:]])mkfs([[:space:]]|$)|(^|[;&|[:space:]])dd[[:space:]].*(of=/dev/|of=/)' \
    "$SCRIPT" >"$TEMP_DIR/unsafe-patterns.txt"; then

    warning "Potentially destructive command requires review: $RELATIVE"
    cat "$TEMP_DIR/unsafe-patterns.txt" >&2
  else
    pass "Destructive-pattern scan: $RELATIVE"
  fi
}

# -----------------------------------------------------------------------------
# 9. Line-ending validation
# -----------------------------------------------------------------------------

check_line_endings() {
  SCRIPT="$1"
  RELATIVE="$(relative_path "$SCRIPT")"

  if LC_ALL=C grep -q "$(printf '\r')" "$SCRIPT"; then
    fail "CRLF or carriage-return characters detected: $RELATIVE"
  else
    pass "LF line endings: $RELATIVE"
  fi
}

# -----------------------------------------------------------------------------
# 10. ShellCheck integration
# -----------------------------------------------------------------------------

check_shellcheck() {
  SCRIPT="$1"
  RELATIVE="$(relative_path "$SCRIPT")"

  if [ "$SHELLCHECK_AVAILABLE" -ne 1 ]; then
    return
  fi

  if shellcheck -s sh "$SCRIPT" \
    >"$TEMP_DIR/shellcheck-output.txt" \
    2>"$TEMP_DIR/shellcheck-error.txt"; then

    pass "ShellCheck: $RELATIVE"
  else
    fail "ShellCheck: $RELATIVE"

    cat "$TEMP_DIR/shellcheck-output.txt" >&2
    cat "$TEMP_DIR/shellcheck-error.txt" >&2
  fi
}

# -----------------------------------------------------------------------------
# 11. Test suite header
# -----------------------------------------------------------------------------

printf '\n%s\n' "$PROJECT_NAME Shell Script Test Suite"
printf '%s\n' '========================================'
printf 'Project version: %s\n' "$PROJECT_VERSION"
printf 'Test version:    %s\n' "$TEST_VERSION"
printf 'Project root:    %s\n' "$PROJECT_ROOT"
printf 'Shell root:      %s\n' "$SHELL_ROOT"

# -----------------------------------------------------------------------------
# 12. Project prerequisites
# -----------------------------------------------------------------------------

section "Project prerequisites"

check_file_exists \
  "$PROJECT_ROOT/package.json" \
  "Root package.json exists"

if [ -d "$SHELL_ROOT" ]; then
  pass "Shell directory exists"
else
  fail "Shell directory missing"
fi

if [ -d "$SHELL_BIN" ]; then
  pass "Shell binary directory exists"
else
  fail "Shell binary directory missing"
fi

if [ -d "$TEST_DIR" ]; then
  pass "Shell test directory exists"
else
  fail "Shell test directory missing"
fi

check_nonempty "$0"

# -----------------------------------------------------------------------------
# 13. Shell script discovery
# -----------------------------------------------------------------------------

section "Shell script discovery"

: >"$TEMP_DIR/scripts.txt"

if [ -d "$SHELL_ROOT" ]; then
  if find "$SHELL_ROOT" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ -o \
      -name fixtures -o \
      -name vendor \
    \) -prune -o \
    -type f -name '*.sh' -print \
    >"$TEMP_DIR/scripts-unsorted.txt"; then

    sort "$TEMP_DIR/scripts-unsorted.txt" >"$TEMP_DIR/scripts.txt"
  else
    fail "Shell script discovery failed"
  fi
else
  fail "Cannot discover scripts because shell directory is missing"
fi

SCRIPT_COUNT="$(wc -l <"$TEMP_DIR/scripts.txt" | tr -d '[:space:]')"

if [ "$SCRIPT_COUNT" -gt 0 ]; then
  pass "Discovered $SCRIPT_COUNT shell script(s)"
else
  fail "No shell scripts discovered"
fi

# -----------------------------------------------------------------------------
# 14. POSIX syntax validation
# -----------------------------------------------------------------------------

section "Syntax validation"

while IFS= read -r SCRIPT; do
  [ -n "$SCRIPT" ] || continue
  check_syntax "$SCRIPT"
done <"$TEMP_DIR/scripts.txt"

# -----------------------------------------------------------------------------
# 15. Shebang validation
# -----------------------------------------------------------------------------

section "Shebang validation"

while IFS= read -r SCRIPT; do
  [ -n "$SCRIPT" ] || continue
  check_shebang "$SCRIPT"
done <"$TEMP_DIR/scripts.txt"

# -----------------------------------------------------------------------------
# 16. Production CLI validation
# -----------------------------------------------------------------------------

section "Production CLI validation"

for CLI in \
  "$SHELL_BIN/medorbits" \
  "$SHELL_BIN/medorbits-admin" \
  "$SHELL_BIN/medorbits-dev"
do
  if [ -f "$CLI" ]; then
    check_executable "$CLI"
  else
    fail "Required production CLI missing: $(relative_path "$CLI")"
  fi
done

# -----------------------------------------------------------------------------
# 17. CLI integration
# -----------------------------------------------------------------------------

section "CLI integration"

for CLI in \
  "$SHELL_BIN/medorbits" \
  "$SHELL_BIN/medorbits-admin" \
  "$SHELL_BIN/medorbits-dev"
do
  if [ -f "$CLI" ]; then
    check_cli_root "$CLI"
    check_cli_help "$CLI"
  fi
done

# -----------------------------------------------------------------------------
# 18. Destructive-pattern review
# -----------------------------------------------------------------------------

section "Script safety checks"

while IFS= read -r SCRIPT; do
  [ -n "$SCRIPT" ] || continue

  SCRIPT_NAME="${SCRIPT##*/}"

  case "$SCRIPT_NAME" in
    scripts.test.sh|functions.test.sh|commands.test.sh|environment.test.sh)
      skip "Safety scan excluded test harness: $(relative_path "$SCRIPT")"
      continue
      ;;
  esac

  check_unsafe_patterns "$SCRIPT"
done <"$TEMP_DIR/scripts.txt"

# -----------------------------------------------------------------------------
# 19. Line-ending validation
# -----------------------------------------------------------------------------

section "Line-ending validation"

while IFS= read -r SCRIPT; do
  [ -n "$SCRIPT" ] || continue
  check_line_endings "$SCRIPT"
done <"$TEMP_DIR/scripts.txt"

# -----------------------------------------------------------------------------
# 20. Optional ShellCheck validation
# -----------------------------------------------------------------------------

section "Optional ShellCheck validation"

if command -v shellcheck >/dev/null 2>&1; then
  SHELLCHECK_AVAILABLE=1
  pass "ShellCheck executable available"

  while IFS= read -r SCRIPT; do
    [ -n "$SCRIPT" ] || continue
    check_shellcheck "$SCRIPT"
  done <"$TEMP_DIR/scripts.txt"
else
  skip "ShellCheck not installed; optional static analysis unavailable"
fi

# -----------------------------------------------------------------------------
# 21. Final summary
# -----------------------------------------------------------------------------

section "Test summary"

printf 'Scripts discovered: %s\n' "$SCRIPT_COUNT"
printf 'Passed:             %s\n' "$PASS_COUNT"
printf 'Failed:             %s\n' "$FAIL_COUNT"
printf 'Skipped:            %s\n' "$SKIP_COUNT"
printf 'Warnings:           %s\n' "$WARNING_COUNT"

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
