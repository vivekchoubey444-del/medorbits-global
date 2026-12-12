#!/usr/bin/env bash
#
# MedOrbits Local Agent
# File: local-agent/scripts/check-shell.sh
# Version: 1.3.0
#
# Purpose:
#   Discover shell scripts and validate their syntax without executing them.
#
# Requirements:
#   Bash 4+
#   GNU find or compatible find
#   bash
#   mktemp
#   timeout (recommended for enforced per-file time limits)
#
# Usage:
#   bash local-agent/scripts/check-shell.sh
#   bash local-agent/scripts/check-shell.sh --root .
#   bash local-agent/scripts/check-shell.sh --max-files 5000
#   bash local-agent/scripts/check-shell.sh --timeout 30
#   bash local-agent/scripts/check-shell.sh --json
#
# Exit codes:
#   0  All discovered shell scripts passed
#   1  Syntax failures or incomplete discovery
#   2  Invalid arguments or startup failure
#
# Security:
#   - Uses bash -n; does not execute discovered scripts.
#   - Does not follow symbolic links.
#   - Excludes dependency, cache, and generated directories.
#   - Limits discovered files and per-file execution time.
#   - Stores temporary diagnostics outside the repository.
#   - Does not modify repository files.
#

set -Eeuo pipefail
IFS=$'\n\t'

# -----------------------------------------------------------------------------
# Metadata and defaults
# -----------------------------------------------------------------------------

VERSION="1.3.0"

SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
  pwd -P
)"

ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd -P)"

MAX_FILES=10000
TIMEOUT_SECONDS=15
MAX_DIAGNOSTIC_BYTES=65536

JSON_OUTPUT=false
TRUNCATED=false

CHECKED=0
PASSED=0
FAILED=0
DISCOVERY_ERRORS=0

TEMP_DIR=""

declare -a FAILURE_FILES=()
declare -a FAILURE_MESSAGES=()

declare -a ISSUE_PATHS=()
declare -a ISSUE_MESSAGES=()

# -----------------------------------------------------------------------------
# Cleanup
# -----------------------------------------------------------------------------

cleanup() {
  local status=$?

  if [[ -n "${TEMP_DIR:-}" && -d "$TEMP_DIR" ]]; then
    rm -rf -- "$TEMP_DIR" || true
  fi

  return "$status"
}

trap cleanup EXIT

# -----------------------------------------------------------------------------
# Output helpers
# -----------------------------------------------------------------------------

error() {
  printf 'ERROR: %s\n' "$*" >&2
}

usage() {
  cat <<'EOF'
MedOrbits Shell Syntax Checker

Usage:
  bash local-agent/scripts/check-shell.sh [options]

Options:
  --root PATH       Repository root
  --max-files N     Maximum shell files to inspect (1-100000)
  --timeout N       Per-file timeout in seconds (1-300)
  --json            Print machine-readable JSON report
  --help, -h        Display help

Excluded directories:
  .git, .svn, .hg, node_modules, .local-agent,
  .venv, venv, coverage, dist, build, .next,
  .nuxt, .cache, .turbo, __pycache__

Validation:
  Discovers regular files ending in .sh.
  Checks syntax with bash -n.
  Does not execute discovered scripts.
  Does not follow symbolic links.

Exit codes:
  0  All discovered shell scripts passed
  1  Syntax failures or incomplete discovery
  2  Invalid arguments or startup failure

EOF
}

is_integer() {
  [[ "${1:-}" =~ ^[0-9]+$ ]]
}

# -----------------------------------------------------------------------------
# Argument parsing
# -----------------------------------------------------------------------------

parse_arguments() {
  while (($# > 0)); do
    case "$1" in
      --root)
        if (($# < 2)) || [[ -z "$2" || "$2" == --* ]]; then
          error "--root requires a directory path."
          return 2
        fi

        ROOT="$2"
        shift 2
        ;;

      --max-files)
        if (($# < 2)) || ! is_integer "$2"; then
          error "--max-files requires a positive integer."
          return 2
        fi

        MAX_FILES="$2"
        shift 2
        ;;

      --timeout)
        if (($# < 2)) || ! is_integer "$2"; then
          error "--timeout requires a positive integer."
          return 2
        fi

        TIMEOUT_SECONDS="$2"
        shift 2
        ;;

      --json)
        JSON_OUTPUT=true
        shift
        ;;

      --help|-h)
        usage
        return 0
        ;;

      *)
        error "Unknown argument: $1"
        usage >&2
        return 2
        ;;
    esac
  done

  if ((MAX_FILES < 1 || MAX_FILES > 100000)); then
    error "--max-files must be between 1 and 100000."
    return 2
  fi

  if ((TIMEOUT_SECONDS < 1 || TIMEOUT_SECONDS > 300)); then
    error "--timeout must be between 1 and 300 seconds."
    return 2
  fi

  if [[ ! -d "$ROOT" ]]; then
    error "Repository root does not exist: $ROOT"
    return 2
  fi

  ROOT="$(
    cd -- "$ROOT" &&
    pwd -P
  )" || {
    error "Unable to resolve repository root."
    return 2
  }
}

# -----------------------------------------------------------------------------
# Dependency checks
# -----------------------------------------------------------------------------

check_dependencies() {
  local dependency

  for dependency in bash find mktemp; do
    if ! command -v "$dependency" >/dev/null 2>&1; then
      error "Required command is unavailable: $dependency"
      return 2
    fi
  done

  if ! bash --version >/dev/null 2>&1; then
    error "Unable to execute Bash."
    return 2
  fi

  if ! bash -n /dev/null >/dev/null 2>&1; then
    error "Bash syntax-check mode is unavailable."
    return 2
  fi

  if ! command -v timeout >/dev/null 2>&1; then
    error "The timeout command is required to enforce per-file time limits."
    return 2
  fi
}

# -----------------------------------------------------------------------------
# JSON escaping
# -----------------------------------------------------------------------------

json_escape() {
  local value="${1-}"
  local output=""
  local character
  local code
  local index

  for ((index = 0; index < ${#value}; index += 1)); do
    character="${value:index:1}"

    case "$character" in
      '"')
        output+='\"'
        ;;
      '\')
        output+='\\'
        ;;
      $'\b')
        output+='\b'
        ;;
      $'\f')
        output+='\f'
        ;;
      $'\n')
        output+='\n'
        ;;
      $'\r')
        output+='\r'
        ;;
      $'\t')
        output+='\t'
        ;;
      *)
        printf -v code '%d' "'$character"

        if ((code < 32)); then
          printf -v character '\\u%04x' "$code"
          output+="$character"
        else
          output+="$character"
        fi
        ;;
    esac
  done

  printf '%s' "$output"
}

# -----------------------------------------------------------------------------
# Directory exclusions
# -----------------------------------------------------------------------------

is_excluded_directory() {
  case "${1##*/}" in
    .git|.svn|.hg|\
    node_modules|.local-agent|\
    .venv|venv|ENV|\
    coverage|.nyc_output|\
    dist|build|out|\
    .next|.nuxt|.output|\
    .cache|.turbo|.parcel-cache|\
    __pycache__|.pytest_cache|\
    .mypy_cache|.ruff_cache|\
    .terraform|.serverless)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# Result recording
# -----------------------------------------------------------------------------

record_failure() {
  local file="$1"
  local message="$2"

  FAILED=$((FAILED + 1))

  FAILURE_FILES+=("$file")
  FAILURE_MESSAGES+=("$message")
}

record_issue() {
  local file="$1"
  local message="$2"

  DISCOVERY_ERRORS=$((DISCOVERY_ERRORS + 1))

  ISSUE_PATHS+=("$file")
  ISSUE_MESSAGES+=("$message")
}

# -----------------------------------------------------------------------------
# Diagnostic handling
# -----------------------------------------------------------------------------

read_diagnostic() {
  local file="$1"
  local diagnostic=""

  if [[ -s "$file" ]]; then
    diagnostic="$(
      head -c "$MAX_DIAGNOSTIC_BYTES" -- "$file" 2>/dev/null || true
    )"
  fi

  if [[ -z "$diagnostic" ]]; then
    diagnostic="bash -n failed without diagnostic output."
  fi

  printf '%s' "$diagnostic"
}

# -----------------------------------------------------------------------------
# Individual shell syntax check
# -----------------------------------------------------------------------------

check_file() {
  local file="$1"
  local relative
  local output_file
  local status=0
  local diagnostic

  relative="${file#"$ROOT"/}"

  CHECKED=$((CHECKED + 1))

  output_file="$TEMP_DIR/check-${CHECKED}.err"

  if timeout \
    --signal=TERM \
    --kill-after=2 \
    "${TIMEOUT_SECONDS}s" \
    bash -n -- "$file" \
    2>"$output_file"; then

    PASSED=$((PASSED + 1))
    return 0
  else
    status=$?
  fi

  if ((status == 124 || status == 137)); then
    record_failure "$relative" \
      "Syntax check exceeded the ${TIMEOUT_SECONDS}-second time limit."
    return 0
  fi

  if ((status == 125 || status == 126 || status == 127)); then
    diagnostic="$(read_diagnostic "$output_file")"

    record_failure "$relative" \
      "Unable to run syntax checker (exit $status): $diagnostic"

    return 0
  fi

  diagnostic="$(read_diagnostic "$output_file")"

  record_failure "$relative" "$diagnostic"

  return 0
}

# -----------------------------------------------------------------------------
# Discovery and validation
# -----------------------------------------------------------------------------

discover_and_check() {
  local file
  local discovered=0
  local find_status=0
  local find_error_file="$TEMP_DIR/find.err"
  local find_output_file="$TEMP_DIR/find.stdout"

  local -a find_args

  find_args=(
    "$ROOT"
    -type d
    \( 
      -name .git -o
      -name .svn -o
      -name .hg -o
      -name node_modules -o
      -name .local-agent -o
      -name .venv -o
      -name venv -o
      -name coverage -o
      -name .nyc_output -o
      -name dist -o
      -name build -o
      -name out -o
      -name .next -o
      -name .nuxt -o
      -name .output -o
      -name .cache -o
      -name .turbo -o
      -name .parcel-cache -o
      -name __pycache__ -o
      -name .pytest_cache -o
      -name .mypy_cache -o
      -name .ruff_cache -o
      -name .terraform -o
      -name .serverless
    \)
    -prune
    -o
    -type f
    -name '*.sh'
    -print0
  )

  # Capture find's exit code directly. Process substitution can hide it.
  if find "${find_args[@]}" \
    >"$find_output_file" \
    2>"$find_error_file"; then
    find_status=0
  else
    find_status=$?
  fi

  if ((find_status != 0)); then
    record_issue "." \
      "File discovery failed with find exit status $find_status."
  fi

  if [[ -s "$find_error_file" ]]; then
    record_issue "." \
      "find reported filesystem discovery errors."
  fi

  while IFS= read -r -d '' file; do
    if ((discovered >= MAX_FILES)); then
      TRUNCATED=true

      record_issue "." \
        "Maximum file limit of $MAX_FILES reached; discovery is incomplete."

      break
    fi

    discovered=$((discovered + 1))

    check_file "$file"
  done <"$find_output_file"

  if [[ "$TRUNCATED" == true ]]; then
    return 0
  fi
}

# -----------------------------------------------------------------------------
# Text report
# -----------------------------------------------------------------------------

print_text_report() {
  local index

  printf '\nMedOrbits Shell Syntax Checker v%s\n' "$VERSION"
  printf 'Repository: %s\n\n' "$ROOT"

  if ((${#FAILURE_FILES[@]} > 0)); then
    printf 'Shell syntax failures (%s):\n' "$FAILED"

    for ((index = 0; index < ${#FAILURE_FILES[@]}; index += 1)); do
      printf '\n%s\n' "${FAILURE_FILES[index]}"
      printf '%s\n' "${FAILURE_MESSAGES[index]}"
    done
  fi

  if ((${#ISSUE_PATHS[@]} > 0)); then
    printf '\nDiscovery issues (%s):\n' "$DISCOVERY_ERRORS"

    for ((index = 0; index < ${#ISSUE_PATHS[@]}; index += 1)); do
      printf '\n%s\n' "${ISSUE_PATHS[index]}"
      printf '%s\n' "${ISSUE_MESSAGES[index]}"
    done
  fi

  printf '\nShell files checked: %s\n' "$CHECKED"
  printf 'Passed: %s\n' "$PASSED"
  printf 'Failed: %s\n' "$FAILED"
  printf 'Discovery issues: %s\n' "$DISCOVERY_ERRORS"

  if [[ "$TRUNCATED" == true ]]; then
    printf 'WARNING: File discovery was truncated.\n'
  fi

  if ((FAILED == 0 && DISCOVERY_ERRORS == 0)); then
    printf '\nShell syntax validation passed.\n'
  else
    printf '\nShell syntax validation failed or was incomplete.\n'
  fi
}

# -----------------------------------------------------------------------------
# JSON report
# -----------------------------------------------------------------------------

print_json_report() {
  local index
  local status="passed"

  if ((FAILED > 0 || DISCOVERY_ERRORS > 0)) || [[ "$TRUNCATED" == true ]]; then
    status="failed"
  fi

  printf '{\n'
  printf '  "version": "%s",\n' "$VERSION"
  printf '  "status": "%s",\n' "$status"
  printf '  "root": "%s",\n' "$(json_escape "$ROOT")"
  printf '  "checked": %s,\n' "$CHECKED"
  printf '  "passed": %s,\n' "$PASSED"
  printf '  "failed": %s,\n' "$FAILED"
  printf '  "discoveryErrors": %s,\n' "$DISCOVERY_ERRORS"
  printf '  "truncated": %s,\n' "$TRUNCATED"

  printf '  "failures": ['

  for ((index = 0; index < ${#FAILURE_FILES[@]}; index += 1)); do
    ((index == 0)) || printf ','

    printf '\n    {"file":"%s","message":"%s"}' \
      "$(json_escape "${FAILURE_FILES[index]}")" \
      "$(json_escape "${FAILURE_MESSAGES[index]}")"
  done

  printf '\n  ],\n  "issues": ['

  for ((index = 0; index < ${#ISSUE_PATHS[@]}; index += 1)); do
    ((index == 0)) || printf ','

    printf '\n    {"path":"%s","message":"%s"}' \
      "$(json_escape "${ISSUE_PATHS[index]}")" \
      "$(json_escape "${ISSUE_MESSAGES[index]}")"
  done

  printf '\n  ]\n}\n'
}

# -----------------------------------------------------------------------------
# Main
# -----------------------------------------------------------------------------

main() {
  local parse_status=0

  parse_arguments "$@" || {
    parse_status=$?
    return "$parse_status"
  }

  # --help exits before dependency and filesystem checks.
  if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
    return 0
  fi

  check_dependencies || return $?

  TEMP_DIR="$(
    mktemp -d "${TMPDIR:-/tmp}/medorbits-shell-check.XXXXXX"
  )" || {
    error "Unable to create temporary directory."
    return 2
  }

  discover_and_check

  if [[ "$JSON_OUTPUT" == true ]]; then
    print_json_report
  else
    print_text_report
  fi

  if ((FAILED > 0 || DISCOVERY_ERRORS > 0)) || [[ "$TRUNCATED" == true ]]; then
    return 1
  fi

  return 0
}

main "$@"
