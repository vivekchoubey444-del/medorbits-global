#!/usr/bin/env bash
#
# =============================================================================
# MEDORBITS GLOBAL
# File: scripts/verify.sh
# Version: 3.1.0
# Policy: MO-VERIFY-001
#
# PURPOSE
#   Centralized repository verification orchestrator.
#
# FEATURES
#   - Node.js and npm prerequisite validation.
#   - Lockfile validation.
#   - JSON validation.
#   - Data validation.
#   - HTML validation.
#   - Internal link validation.
#   - Security configuration audit.
#   - Human-readable and JSON reports.
#   - CI-compatible exit codes.
#   - Signal-aware execution.
#
# REQUIREMENTS
#   Bash >= 4.0
#   Node.js >= 22.13.0
#   npm >= 10.8.0
#
# EXIT CODES
#   0  All checks passed.
#   1  Validation failure.
#   2  Configuration or prerequisite error.
#   130 Interrupted by SIGINT.
#   143 Terminated by SIGTERM.
#
# SAFETY
#   - Does not install packages.
#   - Does not modify application source files.
#   - Does not execute database migrations.
#   - Does not delete repository files.
#   - Does not bypass failed checks.
#   - Does not intentionally print environment secrets.
# =============================================================================

set -uo pipefail

readonly SCRIPT_VERSION="3.1.0"
readonly SCRIPT_NAME="verify.sh"
readonly POLICY_ID="MO-VERIFY-001"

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
INTERRUPTED=0
EXIT_STATUS=0

FAIL=0
TOTAL=0
PASSED=0
FAILED=0
SKIPPED=0

START_TIME=$SECONDS

declare -a CHECK_NAMES=()
declare -a CHECK_STATUSES=()
declare -a CHECK_DETAILS=()

ACTIVE_PID=""

NODE_VERSION=""
NPM_VERSION=""

# -----------------------------------------------------------------------------
# Output helpers
# -----------------------------------------------------------------------------

info() {
  if (( JSON_OUTPUT == 0 )); then
    printf '[INFO] %s\n' "$*"
  fi
}

warn() {
  if (( JSON_OUTPUT == 0 )); then
    printf '[WARN] %s\n' "$*" >&2
  fi
}

error() {
  if (( JSON_OUTPUT == 0 )); then
    printf '[ERROR] %s\n' "$*" >&2
  fi
}

pass() {
  if (( JSON_OUTPUT == 0 )); then
    printf '[PASS] %s\n' "$*"
  fi
}

fail() {
  if (( JSON_OUTPUT == 0 )); then
    printf '[FAIL] %s\n' "$*" >&2
  fi
}

usage() {
  cat <<'EOF'
MedOrbits Global Repository Verification

Usage:
  bash scripts/verify.sh [options]

Options:
  --strict    Enable strict JSON validation.
  --json      Print a machine-readable JSON summary.
  --help      Display this help message.

Environment:
  NODE_BINARY    Node.js executable (default: node).
  NPM_BINARY     npm executable (default: npm).

Runtime requirements:
  Bash          >= 4.0
  Node.js       >= 22.13.0
  npm           >= 10.8.0

Validation sequence:
  1. Lockfile validation
  2. JSON validation
  3. Data validation
  4. HTML validation
  5. Link validation
  6. Security configuration audit

Exit codes:
  0    All checks passed.
  1    Validation failure.
  2    Configuration or prerequisite error.
  130  Interrupted by SIGINT.
  143  Terminated by SIGTERM.
EOF
}

# -----------------------------------------------------------------------------
# Argument parsing
# -----------------------------------------------------------------------------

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

# -----------------------------------------------------------------------------
# Prerequisite checks
# -----------------------------------------------------------------------------

if [[ ! -d "$ROOT_DIR" ]]; then
  error "Repository root does not exist."
  exit 2
fi

if (( BASH_VERSINFO[0] < 4 )); then
  error "Bash >= 4.0 is required."
  exit 2
fi

if ! command -v "$NODE_BINARY" >/dev/null 2>&1; then
  error "Node.js executable not found: $NODE_BINARY"
  exit 2
fi

if ! command -v "$NPM_BINARY" >/dev/null 2>&1; then
  error "npm executable not found: $NPM_BINARY"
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

# -----------------------------------------------------------------------------
# Semantic version validation
# -----------------------------------------------------------------------------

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

cd -- "$ROOT_DIR" || {
  error "Unable to enter repository root."
  exit 2
}

# -----------------------------------------------------------------------------
# Signal handling
# -----------------------------------------------------------------------------

handle_signal() {
  local signal="$1"
  local exit_code="$2"

  if (( INTERRUPTED == 1 )); then
    return
  fi

  INTERRUPTED=1
  EXIT_STATUS="$exit_code"

  if (( JSON_OUTPUT == 0 )); then
    warn "Received $signal. Stopping verification."
  fi

  if [[ -n "$ACTIVE_PID" ]]; then
    kill -TERM "$ACTIVE_PID" 2>/dev/null || true
  fi
}

trap 'handle_signal SIGINT 130' INT
trap 'handle_signal SIGTERM 143' TERM

# -----------------------------------------------------------------------------
# Result recording
# -----------------------------------------------------------------------------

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
      FAILED=$((FAILED + 1))
      FAIL=1
      CHECK_STATUSES[$((TOTAL - 1))]="FAIL"
      CHECK_DETAILS[$((TOTAL - 1))]="Internal result status error"
      ;;
  esac
}

# -----------------------------------------------------------------------------
# JSON escaping
# -----------------------------------------------------------------------------

json_escape() {
  local value="$1"

  value="${value//\\/\\\\}"
  value="${value//\"/\\\"}"
  value="${value//$'\n'/\\n}"
  value="${value//$'\r'/\\r}"
  value="${value//$'\t'/\\t}"
  value="${value//$'\b'/\\b}"
  value="${value//$'\f'/\\f}"

  printf '%s' "$value"
}

# -----------------------------------------------------------------------------
# Check execution
# -----------------------------------------------------------------------------

run() {
  local label="$1"
  shift

  local status=0

  if (( INTERRUPTED == 1 )); then
    record_result "$label" "SKIP" "Interrupted before execution"
    return 0
  fi

  if (( JSON_OUTPUT == 0 )); then
    printf '\n'
    printf '%s\n' "============================================================"
    printf '== %s\n' "$label"
    printf '%s\n' "============================================================"
  fi

  if (( JSON_OUTPUT == 0 )); then
    "$@" &
    ACTIVE_PID=$!
    wait "$ACTIVE_PID"
    status=$?
    ACTIVE_PID=""
  else
    "$@" >/dev/null 2>&1 &
    ACTIVE_PID=$!
    wait "$ACTIVE_PID"
    status=$?
    ACTIVE_PID=""
  fi

  if (( INTERRUPTED == 1 )); then
    record_result "$label" "SKIP" "Interrupted"
    return 0
  fi

  if (( status == 0 )); then
    pass "$label"
    record_result "$label" "PASS"
  else
    fail "$label (exit code: $status)"
    record_result "$label" "FAIL" "exit code: $status"
  fi

  return 0
}

# -----------------------------------------------------------------------------
# Node.js validation script runner
# -----------------------------------------------------------------------------

run_node_script() {
  local label="$1"
  local script="$2"
  shift 2

  local script_path="$SCRIPT_DIR/$script"

  if (( INTERRUPTED == 1 )); then
    record_result "$label" "SKIP" "Interrupted before execution"
    return 0
  fi

  if [[ ! -f "$script_path" ]]; then
    error "Required validation script is missing: scripts/$script"
    record_result "$label" "FAIL" "Missing validation script"
    return 0
  fi

  if [[ ! -r "$script_path" ]]; then
    error "Validation script is not readable: scripts/$script"
    record_result "$label" "FAIL" "Unreadable validation script"
    return 0
  fi

  run "$label" "$NODE_BINARY" "$script_path" "$@"
}

# -----------------------------------------------------------------------------
# Verification banner
# -----------------------------------------------------------------------------

if (( JSON_OUTPUT == 0 )); then
  printf '\n'
  printf '%s\n' "============================================================"
  printf '%s\n' "          MEDORBITS REPOSITORY VERIFICATION"
  printf '%s\n' "============================================================"

  printf 'Version       : %s\n' "$SCRIPT_VERSION"
  printf 'Policy        : %s\n' "$POLICY_ID"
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

# -----------------------------------------------------------------------------
# Validation sequence
# -----------------------------------------------------------------------------

JSON_ARGS=()

if (( STRICT == 1 )); then
  JSON_ARGS+=(--strict)
fi

run_node_script \
  "Lockfile validation" \
  "validate-lockfile.js" \
  --all

run_node_script \
  "JSON validation" \
  "validate-json.js" \
  "${JSON_ARGS[@]}"

run_node_script \
  "Data validation" \
  "validate-data.mjs"

run_node_script \
  "HTML validation" \
  "validate-html.mjs"

run_node_script \
  "Link validation" \
  "check-links.mjs"

run_node_script \
  "Security configuration audit" \
  "check-security.mjs"

# -----------------------------------------------------------------------------
# Final summary
# -----------------------------------------------------------------------------

DURATION=$((SECONDS - START_TIME))

if (( INTERRUPTED == 1 )); then
  FINAL_RESULT="INTERRUPTED"
elif (( FAIL == 0 )); then
  FINAL_RESULT="PASS"
else
  FINAL_RESULT="FAIL"
fi

if (( JSON_OUTPUT == 1 )); then
  printf '{\n'

  printf '  "tool": "%s",\n' \
    "$(json_escape "$SCRIPT_NAME")"

  printf '  "version": "%s",\n' \
    "$(json_escape "$SCRIPT_VERSION")"

  printf '  "policy": "%s",\n' \
    "$(json_escape "$POLICY_ID")"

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

    printf '    {"name":"%s","status":"%s","detail":"%s"}' \
      "$escaped_name" \
      "${CHECK_STATUSES[$i]}" \
      "$escaped_detail"

    if (( i < ${#CHECK_NAMES[@]} - 1 )); then
      printf ','
    fi

    printf '\n'
  done

  printf '  ],\n'
  printf '  "result": "%s"\n' "$FINAL_RESULT"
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

  case "$FINAL_RESULT" in
    PASS)
      printf '%s\n' "RESULT: ALL CHECKS PASSED"
      ;;

    FAIL)
      printf '%s\n' "RESULT: VERIFICATION FAILED"
      printf '%s\n' "Review failed checks before merging or deploying."
      ;;

    INTERRUPTED)
      printf '%s\n' "RESULT: VERIFICATION INTERRUPTED"
      ;;
  esac

  printf '%s\n' "============================================================"
fi

# -----------------------------------------------------------------------------
# CI-compatible exit status
# -----------------------------------------------------------------------------

if (( INTERRUPTED == 1 )); then
  exit "$EXIT_STATUS"
fi

if (( FAIL != 0 )); then
  exit 1
fi

exit 0
