#!/usr/bin/env bash
#
# MedOrbits -- Repository Verification Orchestrator
# File: scripts/verify.sh
# Version: 2.0.0
#
# Purpose:
#   Run the repository's validation and security checks in a
#   predictable sequence and return a CI-compatible exit status.
#
# Usage:
#   bash scripts/verify.sh
#   bash scripts/verify.sh --strict
#   bash scripts/verify.sh --json
#   bash scripts/verify.sh --help
#
# Options:
#   --strict       Enable strict JSON validation.
#   --json         Print machine-readable final summary.
#   --help         Display usage.
#
# Environment:
#   NODE_BINARY    Override the Node.js executable (default: node).
#
# Exit codes:
#   0  All checks passed.
#   1  One or more checks failed.
#   2  Configuration or prerequisite error.
#
# Safety:
#   - Does not install packages.
#   - Does not modify application source files.
#   - Does not run migrations.
#   - Does not delete files.
#   - Does not bypass failing checks.
#

set -uo pipefail

readonly SCRIPT_VERSION="2.0.0"
readonly SCRIPT_NAME="verify.sh"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)" || exit 2
ROOT_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd -P)" || exit 2

NODE_BINARY="${NODE_BINARY:-node}"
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
  --strict    Run JSON validation in strict mode.
  --json      Print a JSON summary at the end.
  --help      Display this help message.

Environment:
  NODE_BINARY Override the Node.js executable.

Checks:
  1. JSON validation
  2. Data validation
  3. HTML validation
  4. Link validation
  5. Security configuration audit

Exit codes:
  0  All checks passed.
  1  One or more checks failed.
  2  Missing prerequisites or invalid configuration.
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
# Prerequisite checks
# ------------------------------------------------------------

if ! command -v "$NODE_BINARY" >/dev/null 2>&1; then
  error "Node.js executable not found: $NODE_BINARY"
  error "Install the required Node.js version or set NODE_BINARY."
  exit 2
fi

NODE_VERSION="$("$NODE_BINARY" --version 2>/dev/null)" || {
  error "Unable to determine Node.js version."
  exit 2
}

if [[ ! "$NODE_VERSION" =~ ^v([0-9]+)\. ]]; then
  error "Unrecognized Node.js version: $NODE_VERSION"
  exit 2
fi

NODE_MAJOR="${BASH_REMATCH[1]}"

if (( NODE_MAJOR < 22 )); then
  error "Node.js 22 or newer is required. Found: $NODE_VERSION"
  exit 2
fi

if [[ ! -d "$ROOT_DIR" ]]; then
  error "Repository root does not exist: $ROOT_DIR"
  exit 2
fi

# ------------------------------------------------------------
# Check runner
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
  esac
}

run() {
  local label="$1"
  shift

  printf '\n'
  printf '%s\n' "============================================================"
  printf '== %s\n' "$label"
  printf '%s\n' "============================================================"

  if "$@"; then
    pass "$label"
    record_result "$label" "PASS"
  else
    local status=$?
    fail "$label (exit code: $status)"
    record_result "$label" "FAIL" "exit code: $status"
  fi
}

run_node_script() {
  local label="$1"
  local script="$2"
  shift 2

  if [[ ! -f "$SCRIPT_DIR/$script" ]]; then
    error "Required validation script is missing: scripts/$script"
    record_result "$label" "FAIL" "missing scripts/$script"
    return 0
  fi

  run "$label" "$NODE_BINARY" "$SCRIPT_DIR/$script" "$@"
}

# ------------------------------------------------------------
# Verification banner
# ------------------------------------------------------------

if (( JSON_OUTPUT == 0 )); then
  printf '\n'
  printf '%s\n' "============================================================"
  printf '%s\n' "             MEDORBITS REPOSITORY VERIFICATION"
  printf '%s\n' "============================================================"
  printf 'Version       : %s\n' "$SCRIPT_VERSION"
  printf 'Repository    : %s\n' "$ROOT_DIR"
  printf 'Node.js       : %s\n' "$NODE_VERSION"
  printf 'Strict mode   : %s\n' "$([[ "$STRICT" == 1 ]] && echo enabled || echo disabled)"
  printf 'Started       : %s\n' "$(date -u '+%Y-%m-%d %H:%M:%S UTC')"
  printf '%s\n' "============================================================"
fi

# ------------------------------------------------------------
# Validation sequence
# ------------------------------------------------------------

JSON_ARGS=()

if (( STRICT == 1 )); then
  JSON_ARGS+=(--strict)
fi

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

# ------------------------------------------------------------
# Final summary
# ------------------------------------------------------------

DURATION=$((SECONDS - START_TIME))

if (( JSON_OUTPUT == 1 )); then
  printf '{\n'
  printf '  "tool": "%s",\n' "$SCRIPT_NAME"
  printf '  "version": "%s",\n' "$SCRIPT_VERSION"
  printf '  "node": "%s",\n' "$NODE_VERSION"
  printf '  "strict": %s,\n' "$([[ "$STRICT" == 1 ]] && echo true || echo false)"
  printf '  "total": %d,\n' "$TOTAL"
  printf '  "passed": %d,\n' "$PASSED"
  printf '  "failed": %d,\n' "$FAILED"
  printf '  "skipped": %d,\n' "$SKIPPED"
  printf '  "duration_seconds": %d,\n' "$DURATION"
  printf '  "checks": [\n'

  for ((i = 0; i < ${#CHECK_NAMES[@]}; i++)); do
    escaped_name="${CHECK_NAMES[$i]//\\/\\\\}"
    escaped_name="${escaped_name//\"/\\\"}"

    escaped_detail="${CHECK_DETAILS[$i]//\\/\\\\}"
    escaped_detail="${escaped_detail//\"/\\\"}"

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
  printf '  "result": "%s"\n' "$([[ "$FAIL" == 0 ]] && echo PASS || echo FAIL)"
  printf '}\n'
else
  printf '\n'
  printf '%s\n' "============================================================"
  printf '%s\n' "                 VERIFICATION SUMMARY"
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
    printf '%s\n' "Review the failed checks above before merging or deploying."
  fi

  printf '%s\n' "============================================================"
fi

exit "$FAIL"
