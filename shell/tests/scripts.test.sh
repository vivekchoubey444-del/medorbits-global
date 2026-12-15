#!/usr/bin/env sh
# =============================================================================
# MEDORBITS SHELL SCRIPT TESTS
# File: shell/tests/scripts.test.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX shell
# =============================================================================

set -eu

TEST_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$TEST_DIR/../.." && pwd -P)"
SHELL_ROOT="$PROJECT_ROOT/shell"
TEMP_DIR="${TMPDIR:-/tmp}/medorbits-scripts-tests-$$"

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0

mkdir -p "$TEMP_DIR"

cleanup() {
  rm -rf "$TEMP_DIR"
}

trap cleanup EXIT HUP INT TERM

# Reporting.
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
  printf '\n[%s]\n' "$1"
}

# Verify that a shell file has a valid POSIX syntax.
check_syntax() {
  SCRIPT="$1"

  if sh -n "$SCRIPT" 2>"$TEMP_DIR/syntax-error.txt"; then
    pass "Shell syntax: ${SCRIPT#"$PROJECT_ROOT"/}"
  else
    fail "Shell syntax: ${SCRIPT#"$PROJECT_ROOT"/}"
    cat "$TEMP_DIR/syntax-error.txt" >&2
  fi
}

# Verify executable permissions.
check_executable() {
  SCRIPT="$1"

  if [ -x "$SCRIPT" ]; then
    pass "Executable permission: ${SCRIPT#"$PROJECT_ROOT"/}"
  else
    fail "Missing executable permission: ${SCRIPT#"$PROJECT_ROOT"/}"
  fi
}

# Verify a POSIX shell shebang.
check_shebang() {
  SCRIPT="$1"
  FIRST_LINE="$(sed -n '1p' "$SCRIPT")"

  case "$FIRST_LINE" in
    '#!/bin/sh'|'#!/usr/bin/env sh')
      pass "POSIX shell shebang: ${SCRIPT#"$PROJECT_ROOT"/}"
      ;;
    *)
      fail "Invalid or missing shell shebang: ${SCRIPT#"$PROJECT_ROOT"/}"
      ;;
  esac
}

# Verify CLI root resolution.
check_cli_root() {
  SCRIPT="$1"

  if [ ! -f "$SCRIPT" ]; then
    skip "CLI root check skipped: ${SCRIPT#"$PROJECT_ROOT"/}"
    return
  fi

  if sh "$SCRIPT" root >"$TEMP_DIR/root-output.txt" 2>&1; then
    ACTUAL_ROOT="$(cat "$TEMP_DIR/root-output.txt")"

    if [ "$ACTUAL_ROOT" = "$PROJECT_ROOT" ]; then
      pass "Project-root resolution: ${SCRIPT#"$PROJECT_ROOT"/}"
    else
      fail "Incorrect project-root resolution: ${SCRIPT#"$PROJECT_ROOT"/}"
    fi
  else
    fail "CLI root command failed: ${SCRIPT#"$PROJECT_ROOT"/}"
  fi
}

# Verify help output.
check_cli_help() {
  SCRIPT="$1"

  if sh "$SCRIPT" help >"$TEMP_DIR/help-output.txt" 2>&1; then
    if [ -s "$TEMP_DIR/help-output.txt" ]; then
      pass "CLI help command: ${SCRIPT#"$PROJECT_ROOT"/}"
    else
      fail "Empty CLI help output: ${SCRIPT#"$PROJECT_ROOT"/}"
    fi
  else
    fail "CLI help command failed: ${SCRIPT#"$PROJECT_ROOT"/}"
  fi
}

printf '\nMedOrbits Shell Script Test Suite\n'
printf '%s\n' '================================='
printf 'Project root: %s\n' "$PROJECT_ROOT"

# 1. Project prerequisites.
section "Project prerequisites"

if [ -d "$SHELL_ROOT" ]; then
  pass "Shell directory exists"
else
  fail "Shell directory missing"
fi

if [ -f "$PROJECT_ROOT/package.json" ]; then
  pass "Project package.json exists"
else
  fail "Project package.json missing"
fi

if [ -d "$SHELL_ROOT/bin" ]; then
  pass "Shell binary directory exists"
else
  fail "Shell binary directory missing"
fi

# 2. Discover shell scripts.
section "Shell script discovery"

if [ ! -d "$SHELL_ROOT" ]; then
  fail "Cannot discover scripts because shell directory is missing"
  SCRIPT_COUNT=0
else
  find "$SHELL_ROOT" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ -o \
      -name fixtures \
    \) -prune -o \
    -type f -name '*.sh' -print |
    sort >"$TEMP_DIR/scripts.txt"

  SCRIPT_COUNT="$(wc -l <"$TEMP_DIR/scripts.txt" | tr -d ' ')"

  if [ "$SCRIPT_COUNT" -gt 0 ]; then
    pass "Discovered $SCRIPT_COUNT shell script(s)"
  else
    fail "No shell scripts discovered"
  fi
fi

# 3. Validate all discovered scripts.
section "Syntax validation"

while IFS= read -r SCRIPT; do
  [ -n "$SCRIPT" ] || continue
  check_syntax "$SCRIPT"
done <"$TEMP_DIR/scripts.txt"

# 4. Validate shebangs.
section "Shebang validation"

while IFS= read -r SCRIPT; do
  [ -n "$SCRIPT" ] || continue
  check_shebang "$SCRIPT"
done <"$TEMP_DIR/scripts.txt"

# 5. Validate executable permissions for production scripts.
section "Executable permissions"

for SCRIPT in \
  "$SHELL_ROOT/bin/medorbits" \
  "$SHELL_ROOT/bin/medorbits-admin" \
  "$SHELL_ROOT/bin/medorbits-dev"
do
  if [ -f "$SCRIPT" ]; then
    check_executable "$SCRIPT"
  else
    fail "Required CLI script missing: ${SCRIPT#"$PROJECT_ROOT"/}"
  fi
done

# 6. CLI integration.
section "CLI integration"

for CLI in \
  "$SHELL_ROOT/bin/medorbits" \
  "$SHELL_ROOT/bin/medorbits-admin" \
  "$SHELL_ROOT/bin/medorbits-dev"
do
  if [ -f "$CLI" ]; then
    check_cli_root "$CLI"
    check_cli_help "$CLI"
  fi
done

# 7. Basic unsafe-pattern checks.
section "Script safety checks"

while IFS= read -r SCRIPT; do
  [ -n "$SCRIPT" ] || continue

  SCRIPT_NAME="${SCRIPT##*/}"

  case "$SCRIPT_NAME" in
    scripts.test.sh|functions.test.sh|commands.test.sh|environment.test.sh)
      continue
      ;;
  esac

  if grep -En \
    'rm[[:space:]]+-rf[[:space:]]+(/|"\$PROJECT_ROOT"|"\$HOME")' \
    "$SCRIPT" >"$TEMP_DIR/unsafe-patterns.txt"; then
    fail "Review potentially destructive command in ${SCRIPT#"$PROJECT_ROOT"/}"
    cat "$TEMP_DIR/unsafe-patterns.txt" >&2
  else
    pass "No matched destructive command pattern: ${SCRIPT#"$PROJECT_ROOT"/}"
  fi
done <"$TEMP_DIR/scripts.txt"

# 8. Line-ending checks.
section "Line-ending validation"

while IFS= read -r SCRIPT; do
  [ -n "$SCRIPT" ] || continue

  if LC_ALL=C grep -q "$(printf '\r')" "$SCRIPT"; then
    fail "CRLF line endings detected: ${SCRIPT#"$PROJECT_ROOT"/}"
  else
    pass "LF line endings: ${SCRIPT#"$PROJECT_ROOT"/}"
  fi
done <"$TEMP_DIR/scripts.txt"

# 9. Final summary.
section "Test summary"

printf 'Scripts discovered: %s\n' "$SCRIPT_COUNT"
printf 'Passed: %s\n' "$PASS_COUNT"
printf 'Failed: %s\n' "$FAIL_COUNT"
printf 'Skipped: %s\n' "$SKIP_COUNT"

printf '%s\n' '================================='

if [ "$FAIL_COUNT" -gt 0 ]; then
  printf 'RESULT: FAILED\n' >&2
  exit 1
fi

printf 'RESULT: PASSED\n'
exit 0
