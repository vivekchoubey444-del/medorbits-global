
#!/usr/bin/env bash
#
# MedOrbits -- Commit Message Validator Tests
# File: .github/scripts/test-validate-commit-message.sh
# Version: 1.0.0
#
# Purpose:
#   Test .github/scripts/validate-commit-message.sh
#
# Requirements:
#   Bash 4+
#
# Usage:
#   bash .github/scripts/test-validate-commit-message.sh
#   bash .github/scripts/test-validate-commit-message.sh --validator PATH
#
# Exit codes:
#   0 = All tests passed
#   1 = One or more tests failed
#   2 = Configuration or execution error
#
# Notes:
#   - Does not modify the validator.
#   - Does not create commits.
#   - Uses temporary files only.
#   - Tests the validator through its command-line interface.

set -Eeuo pipefail

readonly VERSION="1.0.0"
readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd
)"

VALIDATOR="${SCRIPT_DIR}/validate-commit-message.sh"

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0

TEMP_DIR=""

cleanup() {
  if [[ -n "${TEMP_DIR}" && -d "${TEMP_DIR}" ]]; then
    rm -rf -- "${TEMP_DIR}"
  fi
}

trap cleanup EXIT

usage() {
  cat <<'EOF'
MedOrbits Commit Message Validator Tests

Usage:
  bash .github/scripts/test-validate-commit-message.sh [options]

Options:
  --validator PATH   Path to the commit-message validator
  --help             Display this help
  --version          Display version
EOF
}

fail_configuration() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 2
}

while (($#)); do
  case "$1" in
    --validator)
      (($# >= 2)) || fail_configuration "--validator requires a path"
      VALIDATOR="$2"
      shift 2
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    --version)
      printf 'MedOrbits commit-message tests %s\n' "${VERSION}"
      exit 0
      ;;
    *)
      fail_configuration "Unknown argument: $1"
      ;;
  esac
done

if [[ ! -f "${VALIDATOR}" ]]; then
  fail_configuration "Validator not found: ${VALIDATOR}"
fi

if [[ ! -r "${VALIDATOR}" ]]; then
  fail_configuration "Validator is not readable: ${VALIDATOR}"
fi

if ! command -v bash >/dev/null 2>&1; then
  fail_configuration "Bash is required."
fi

TEMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-commit-tests.XXXXXX")" ||
  fail_configuration "Could not create temporary directory."

readonly TEMP_DIR

print_header() {
  printf '\n'
  printf '%s\n' "============================================================"
  printf '%s\n' " MedOrbits Commit Message Validator Tests"
  printf ' Version: %s\n' "${VERSION}"
  printf '%s\n' "============================================================"
  printf 'Validator: %s\n\n' "${VALIDATOR}"
}

run_test() {
  local description="$1"
  local expected="$2"
  local message="$3"
  local output_file="${TEMP_DIR}/test-output.log"
  local actual=0

  if printf '%s\n' "${message}" |
    bash "${VALIDATOR}" >"${output_file}" 2>&1; then
    actual=0
  else
    actual=$?
  fi

  if [[ "${expected}" == "pass" && "${actual}" -eq 0 ]]; then
    printf '[PASS] %s\n' "${description}"
    ((PASS_COUNT += 1))
    return 0
  fi

  if [[ "${expected}" == "fail" && "${actual}" -ne 0 ]]; then
    printf '[PASS] %s (correctly rejected)\n' "${description}"
    ((PASS_COUNT += 1))
    return 0
  fi

  printf '[FAIL] %s\n' "${description}"
  printf '       Expected: %s\n' "${expected}"
  printf '       Exit code: %s\n' "${actual}"

  if [[ -s "${output_file}" ]]; then
    printf '       Validator output:\n'
    sed 's/^/         /' "${output_file}"
  fi

  ((FAIL_COUNT += 1))
  return 0
}

print_header

printf '%s\n' "Valid commit messages"
printf '%s\n' "---------------------"

run_test \
  "feat: add student registration" \
  pass \
  "feat: add student registration"

run_test \
  "fix: correct admission form validation" \
  pass \
  "fix: correct admission form validation"

run_test \
  "docs: update installation guide" \
  pass \
  "docs: update installation guide"

run_test \
  "test: add authentication tests" \
  pass \
  "test: add authentication tests"

run_test \
  "refactor: simplify dependency scanner" \
  pass \
  "refactor: simplify dependency scanner"

run_test \
  "chore: update repository metadata" \
  pass \
  "chore: update repository metadata"

run_test \
  "feat(auth): add login endpoint" \
  pass \
  "feat(auth): add login endpoint"

run_test \
  "fix(api): handle missing request body" \
  pass \
  "fix(api): handle missing request body"

run_test \
  "feat!: remove deprecated authentication flow" \
  pass \
  "feat!: remove deprecated authentication flow"

run_test \
  "feat(api)!: change response format" \
  pass \
  "feat(api)!: change response format"

printf '\n%s\n' "Invalid commit messages"
printf '%s\n' "-----------------------"

run_test \
  "Reject empty message" \
  fail \
  ""

run_test \
  "Reject plain sentence" \
  fail \
  "Updated the login page"

run_test \
  "Reject missing colon" \
  fail \
  "feat add login"

run_test \
  "Reject uppercase type" \
  fail \
  "FEAT: add login"

run_test \
  "Reject unsupported type" \
  fail \
  "unknown: add login"

run_test \
  "Reject missing description" \
  fail \
  "feat:"

run_test \
  "Reject leading whitespace" \
  fail \
  " feat: add login"

run_test \
  "Reject missing type" \
  fail \
  ": add login"

printf '\n%s\n' "Additional checks"
printf '%s\n' "-----------------"

if grep -qE '(^|[[:space:]])(exit|return)[[:space:]]+0([[:space:]]|$)' \
  "${VALIDATOR}"; then
  printf '[INFO] Validator contains an explicit success exit.\n'
else
  printf '[INFO] No explicit success exit detected; runtime tests remain authoritative.\n'
fi

printf '\n%s\n' "============================================================"
printf 'Passed:  %s\n' "${PASS_COUNT}"
printf 'Failed:  %s\n' "${FAIL_COUNT}"
printf 'Skipped: %s\n' "${SKIP_COUNT}"
printf '%s\n' "============================================================"

if ((FAIL_COUNT > 0)); then
  printf '%s\n' "RESULT: FAILED"
  exit 1
fi

printf '%s\n' "RESULT: PASSED"
exit 0
