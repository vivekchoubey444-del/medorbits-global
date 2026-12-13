#!/usr/bin/env bash
#
# MedOrbits -- Repository Verification Orchestrator
# File: scripts/verify.sh
# Version: 3.0.0
# Policy: MO-VERIFY-001
#
# Purpose:
#   Execute repository validation checks in a predictable order.
#   Produce human-readable or machine-readable results.
#   Return CI-compatible exit codes.
#
# Usage:
#   bash scripts/verify.sh
#   bash scripts/verify.sh --strict
#   bash scripts/verify.sh --json
#   bash scripts/verify.sh --strict --json
#   bash scripts/verify.sh --help
#
# Options:
#   --strict    Enable strict JSON validation.
#   --json      Print a machine-readable JSON summary.
#   --help      Display usage information.
#
# Environment:
#   NODE_BINARY    Node.js executable (default: node).
#   NPM_BINARY     npm executable (default: npm).
#
# Runtime requirements:
#   Node.js >= 22.13.0
#   npm     >= 10.8.0
#
# Exit codes:
#   0  All checks passed.
#   1  One or more validation checks failed.
#   2  Configuration or prerequisite error.
#
# Safety:
#   - Does not install packages.
#   - Does not modify application source files.
#   - Does not execute database migrations.
#   - Does not delete repository files.
#   - Does not bypass failing checks.
#   - Does not expose secrets in its JSON summary.
#

set -uo pipefail

readonly SCRIPT_VERSION="3.0.0"
readonly SCRIPT_NAME="verify.sh"

readonly MIN_NODE_MAJOR=22
readonly MIN_NODE_MINOR=13
readonly MIN_NODE_PATCH=0

readonly MIN_NPM_MAJOR=10
readonly MIN_NPM_MINOR=8
readonly MIN_NPM_PATCH=0

readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
  pwd -P
)" || exit 2

readonly ROOT_DIR="$(
  cd -- "$SCRIPT_DIR/.." &&
  pwd -P
)" || exit 2

NODE_BINARY="${NODE_BINARY:-node}"
NPM_BINARY="${NPM_BINARY:-npm}"

STRICT=0
JSON_OUTPUT=0

FAIL=0
TOTAL=0
PASSED=0
FAILED=0
SKIPPED=0

declare -a CHECK_NAMES=()
declare -a CHECK_STATUSES=()
declare -a CHECK_DETAILS=()

START_TIME=$SECONDS

# ------------------------------------------------------------
# Output helpers
# ------------------------------------------------------------

info() {
  printf '[INFO] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

pass() {
  printf '[PASS] %s\n' "$*"
}

fail() {
  printf '[FAIL] %s\n' "$*" >&2
}

usage() {
  cat <<'EOF'
MedOrbits Repository Verification

Usage:
  bash scripts/verify.sh [options]

Options:
  --strict    Enable strict JSON validation.
  --json      Print a JSON summary at the end.
  --help      Display this help message.

Environment:
  NODE_BINARY    Override the Node.js executable.
  NPM_BINARY     Override the npm executable.

Runtime requirements:
  Node.js >= 22.13.0
  npm     >= 10.8.0

Validation sequence:
  1. Lockfile validation
  2. JSON validation
  3. Data validation
  4. HTML validation
  5. Link validation
  6. Security configuration audit

Exit codes:
  0  All checks passed.
  1  One or more checks failed.
  2  Configuration or prerequisite error.
EOF
}

# ------------------------------------------------------------
# Argument parsing
# ------------------------------------------------------------

for arg in "$@"; do
  case "$arg" in
    --strict)
      STRICT=1
      ;;

    --json)
      JSON_OUTPUT=1
      ;;

    --help|-h)
      usage
      exit 0
      ;;

    *)
      error "Unknown argument: $arg"
      usage >&2
      exit 2
      ;;
  esac
done

# ------------------------------------------------------------
# Version validation
# ------------------------------------------------------------

validate_version() {
  local label="$1"
  local version="$2"
  local minimum_major="$3"
  local minimum_minor="$4"
  local minimum_patch="$5"

  local major
  local minor
  local patch
  local suffix

  if [[ ! "$version" =~ ^v?([0-9]+)\.([0-9]+)\.([0-9]+)([-+].*)?$ ]]; then
    error "$label version is invalid: $version"
    return 1
  fi

  major="${BASH_REMATCH[1]}"
  minor="${BASH_REMATCH[2]}"
  patch="${BASH_REMATCH[3]}"
  suffix="${BASH_REMATCH[4]:-}"

  if [[ "$suffix" == -* ]]; then
    error "$label prerelease versions are not accepted: $version"
    return 1
  fi

  if (( major < minimum_major )); then
    return 1
  fi

  if (( major == minimum_major && minor < minimum_minor )); then
    return 1
  fi

  if (( major == minimum_major &&
        minor == minimum_minor &&
        patch < minimum_patch )); then
    return 1
  fi

  return 0
}

# ------------------------------------------------------------
# Prerequisite validation
# ------------------------------------------------------------

if [[ ! -d "$ROOT_DIR" ]]; then
  error "Repository root does not exist: $ROOT_DIR"
  exit 2
fi

if ! command -v "$NODE_BINARY" >/dev/null 2>&1; then
  error "Node.js executable not found: $NODE_BINARY"
  error "Install Node.js or configure NODE_BINARY."
  exit 2
fi

if ! command -v "$NPM_BINARY" >/dev/null 2>&1; then
  error "npm executable not found: $NPM_BINARY"
  error "Install npm or configure NPM_BINARY."
  exit 2
fi

NODE_VERSION="$("$NODE_BINARY" --version 2>/dev/null)" || {
  error "Unable to determine Node.js version."
  exit 2
}

NPM_VERSION="$("$NPM_BINARY" --version 2>/dev/null)" || {
  error "Unable to determine npm version."
  exit 2
}

if ! validate_version \
  "Node.js" \
  "$NODE_VERSION" \
  "$MIN_NODE_MAJOR" \
  "$MIN_NODE_MINOR" \
  "$MIN_NODE_PATCH"; then

  error "Node.js >= 22.13.0 is required. Detected: $NODE_VERSION"
  exit 2
fi

if ! validate_version \
  "npm" \
  "$NPM_VERSION" \
  "$MIN_NPM_MAJOR" \
  "$MIN_NPM_MINOR" \
  "$MIN_NPM_PATCH"; then

  error "npm >= 10.8.0 is required. Detected: $NPM_VERSION"
  exit 2
fi

# Ensure all relative commands execute from the repository root.
cd -- "$ROOT_DIR" || {
  error "Unable to enter repository root."
  exit 2
}

# ------------------------------------------------------------
# Result recording
# ------------------------------------------------------------

record_result() {
  local label="$1"
  local status="$2"
  local detail="${3:-}"

  CHECK_NAMES+=("$label")
  CHECK_STATUSES+=("$status")
  CHECK_DETAILS+=("$detail")

  TOTAL=$((TOTAL + 1))

  case "$status" in
    PASS)
      PASSED=$((PASSED + 1))
      ;;

    FAIL)
      FAILED=$((FAILED + 1))
      FAIL=1
      ;;

    SKIP)
      SKIPPED=$((SKIPPED + 1))
      ;;

    *)
      error "Internal error: unknown result status: $status"
      FAILED=$((FAILED + 1))
      FAIL=1
      ;;
  esac
}

# ------------------------------------------------------------
# JSON escaping
# ------------------------------------------------------------

json_escape() {
  local value="$1"

  value="${value//\\/\\\\}"
  value="${value//\"/\\\"}"
  value="${value//$'\n'/\\n}"
  value="${value//$'\r'/\\r}"
  value="${value//$'\t'/\\t}"

  printf '%s' "$value"
}

# ------------------------------------------------------------
# Check execution
# ------------------------------------------------------------

run() {
  local label="$1"
  shift

  local status=0

  if (( JSON_OUTPUT == 0 )); then
    printf '\n'
    printf '%s\n' "============================================================"
    printf '== %s\n' "$label"
    printf '%s\n' "============================================================"

    if "$@"; then
      pass "$label"
      record_result "$label" "PASS"
    else
      status=$?
      fail "$label (exit code: $status)"
      record_result "$label" "FAIL" "exit code: $status"
    fi
  else
    if "$@" >/dev/null 2>&1; then
      record_result "$label" "PASS"
    else
      status=$?
      record_result "$label" "FAIL" "exit code: $status"
    fi
  fi

  return 0
}

# ------------------------------------------------------------
# Node.js validation script runner
# ------------------------------------------------------------

run_node_script() {
  local label="$1"
  local script="$2"
  shift 2

  local script_path="$SCRIPT_DIR/$script"

  if [[ ! -f "$script_path" ]]; then
    if (( JSON_OUTPUT == 0 )); then
      error "Required validation script is missing: scripts/$script"
    fi

    record_result "$label" "FAIL" "missing scripts/$script"
    return 0
  fi

  if [[ ! -r "$script_path" ]]; then
    if (( JSON_OUTPUT == 0 )); then
      error "Validation script is not readable: scripts/$script"
    fi

    record_result "$label" "FAIL" "unreadable scripts/$script"
    return 0
  fi

  run "$label" "$NODE_BINARY" "$script_path" "$@"
}

# ------------------------------------------------------------
# Verification banner
# ------------------------------------------------------------

if (( JSON_OUTPUT == 0 )); then
  printf '\n'
  printf '%s\n' "============================================================"
  printf '%s\n' "          MEDORBITS REPOSITORY VERIFICATION"
  printf '%s\n' "============================================================"

  printf 'Version       : %s\n' "$SCRIPT_VERSION"
  printf 'Repository    : %s\n' "$ROOT_DIR"
  printf 'Node.js       : %s\n' "$NODE_VERSION"
  printf 'npm           : %s\n' "$NPM_VERSION"

  if (( STRICT == 1 )); then
    printf 'Strict mode   : enabled\n'
  else
    printf 'Strict mode   : disabled\n'
  fi

  printf 'Started       : %s\n' \
    "$(date -u '+%Y-%m-%d %H:%M:%S UTC')"

  printf '%s\n' "============================================================"
fi

# ------------------------------------------------------------
# Validation sequence
# ------------------------------------------------------------

JSON_ARGS=()

if (( STRICT == 1 )); then
  JSON_ARGS+=(--strict)
fi

# 1. Lockfile validation

run_node_script \
  "Lockfile validation" \
  "validate-lockfile.js" \
  --all

# 2. JSON validation

run_node_script \
  "JSON validation" \
  "validate-json.js" \
  "${JSON_ARGS[@]}"

# 3. Data validation

run_node_script \
  "Data validation" \
  "validate-data.mjs"

# 4. HTML validation

run_node_script \
  "HTML validation" \
  "validate-html.mjs"

# 5. Link validation

run_node_script \
  "Link validation" \
  "check-links.mjs"

# 6. Security configuration audit

run_node_script \
  "Security configuration audit" \
  "check-security.mjs"

# ------------------------------------------------------------
# Final summary
# ------------------------------------------------------------

DURATION=$((SECONDS - START_TIME))

if (( JSON_OUTPUT == 1 )); then
  printf '{\n'

  printf '  "tool": "%s",\n' \
    "$(json_escape "$SCRIPT_NAME")"

  printf '  "version": "%s",\n' \
    "$(json_escape "$SCRIPT_VERSION")"

  printf '  "node": "%s",\n' \
    "$(json_escape "$NODE_VERSION")"

  printf '  "npm": "%s",\n' \
    "$(json_escape "$NPM_VERSION")"

  if (( STRICT == 1 )); then
    printf '  "strict": true,\n'
  else
    printf '  "strict": false,\n'
  fi

  printf '  "total": %d,\n' "$TOTAL"
  printf '  "passed": %d,\n' "$PASSED"
  printf '  "failed": %d,\n' "$FAILED"
  printf '  "skipped": %d,\n' "$SKIPPED"
  printf '  "duration_seconds": %d,\n' "$DURATION"

  printf '  "checks": [\n'

  for ((i = 0; i < ${#CHECK_NAMES[@]}; i++)); do
    escaped_name="$(json_escape "${CHECK_NAMES[$i]}")"
    escaped_detail="$(json_escape "${CHECK_DETAILS[$i]}")"

    printf '    {"name": "%s", "status": "%s", "detail": "%s"}' \
      "$escaped_name" \
      "${CHECK_STATUSES[$i]}" \
      "$escaped_detail"

    if (( i < ${#CHECK_NAMES[@]} - 1 )); then
      printf ','
    fi

    printf '\n'
  done

  printf '  ],\n'

  if (( FAIL == 0 )); then
    printf '  "result": "PASS"\n'
  else
    printf '  "result": "FAIL"\n'
  fi

  printf '}\n'

else
  printf '\n'
  printf '%s\n' "============================================================"
  printf '%s\n' "                VERIFICATION SUMMARY"
  printf '%s\n' "============================================================"

  printf 'Total checks : %d\n' "$TOTAL"
  printf 'Passed       : %d\n' "$PASSED"
  printf 'Failed       : %d\n' "$FAILED"
  printf 'Skipped      : %d\n' "$SKIPPED"
  printf 'Duration     : %d seconds\n' "$DURATION"

  printf '\n'

  for ((i = 0; i < ${#CHECK_NAMES[@]}; i++)); do
    printf '[%s] %s' \
      "${CHECK_STATUSES[$i]}" \
      "${CHECK_NAMES[$i]}"

    if [[ -n "${CHECK_DETAILS[$i]}" ]]; then
      printf ' -- %s' "${CHECK_DETAILS[$i]}"
    fi

    printf '\n'
  done

  printf '\n'

  if (( FAIL == 0 )); then
    printf '%s\n' "RESULT: ALL CHECKS PASSED"
  else
    printf '%s\n' "RESULT: VERIFICATION FAILED"
    printf '%s\n' \
      "Review the failed checks before merging or deploying."
  fi

  printf '%s\n' "============================================================"
fi

# ------------------------------------------------------------
# Exit status
# ------------------------------------------------------------

if (( FAIL == 0 )); then
  exit 0
fi

exit 1
