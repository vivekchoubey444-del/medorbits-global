
#!/usr/bin/env bash
#
# MedOrbits Local Agent
# File: local-agent/scripts/check-shell.sh
# Version: 1.2.0
#
# Purpose:
#   Discover shell scripts and validate their syntax without executing them.
#
# Requirements:
#   Bash 4+
#   find
#
# Usage:
#   bash local-agent/scripts/check-shell.sh
#   bash local-agent/scripts/check-shell.sh --root .
#   bash local-agent/scripts/check-shell.sh --json
#

set -Eeuo pipefail
IFS=$'\n\t'

VERSION="1.2.0"

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"

MAX_FILES=10000
TIMEOUT_SECONDS=15
JSON_OUTPUT=false

CHECKED=0
PASSED=0
FAILED=0
DISCOVERY_ERRORS=0
TRUNCATED=false

declare -a FAILURES=()
declare -a ISSUES=()

TEMP_DIR=""

cleanup() {
  if [[ -n "${TEMP_DIR:-}" && -d "$TEMP_DIR" ]]; then
    rm -rf -- "$TEMP_DIR"
  fi
}

trap cleanup EXIT

usage() {
  cat <<'EOF'
MedOrbits Shell Syntax Checker

Usage:
  bash local-agent/scripts/check-shell.sh [options]

Options:
  --root PATH       Repository root
  --max-files N     Maximum shell files to inspect
  --timeout N       Per-file timeout in seconds
  --json            Print JSON report
  --help            Display help

Exit codes:
  0  All discovered shell scripts passed
  1  Syntax failures or incomplete discovery
  2  Invalid arguments or startup failure
EOF
}

error() {
  printf 'ERROR: %s\n' "$*" >&2
}

is_integer() {
  [[ "$1" =~ ^[0-9]+$ ]]
}

parse_arguments() {
  while (($# > 0)); do
    case "$1" in
      --root)
        if (($# < 2)); then
          error "--root requires a directory."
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
        exit 0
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

  ROOT="$(cd -- "$ROOT" && pwd -P)"
}

json_escape() {
  local value="$1"

  value="${value//\\/\\\\}"
  value="${value//\"/\\\"}"
  value="${value//$'\n'/\\n}"
  value="${value//$'\r'/\\r}"
  value="${value//$'\t'/\\t}"

  printf '%s' "$value"
}

is_excluded() {
  local file="$1"

  case "$file" in
    */.git/*|*/.git|\
    */node_modules/*|*/node_modules|\
    */.local-agent/*|*/.local-agent|\
    */.venv/*|*/.venv|\
    */venv/*|*/venv|\
    */coverage/*|*/coverage|\
    */dist/*|*/dist|\
    */build/*|*/build|\
    */.next/*|*/.next|\
    */.cache/*|*/.cache|\
    */__pycache__/*|*/__pycache__)
      return 0
      ;;
  esac

  return 1
}

record_failure() {
  local file="$1"
  local message="$2"

  FAILED=$((FAILED + 1))

  FAILURES+=(
    "$(printf '%s\t%s' "$file" "$message")"
  )
}

record_issue() {
  local file="$1"
  local message="$2"

  DISCOVERY_ERRORS=$((DISCOVERY_ERRORS + 1))

  ISSUES+=(
    "$(printf '%s\t%s' "$file" "$message")"
  )
}

check_file() {
  local file="$1"
  local relative
  local output_file
  local status

  relative="${file#"$ROOT"/}"

  CHECKED=$((CHECKED + 1))

  output_file="$TEMP_DIR/check-$CHECKED.err"

  if command -v timeout >/dev/null 2>&1; then
    if timeout --signal=TERM --kill-after=2 \
      "${TIMEOUT_SECONDS}s" \
      bash -n -- "$file" 2>"$output_file"; then
      PASSED=$((PASSED + 1))
      return 0
    else
      status=$?
    fi
  else
    if bash -n -- "$file" 2>"$output_file"; then
      PASSED=$((PASSED + 1))
      return 0
    else
      status=$?
    fi
  fi

  if [[ "$status" -eq 124 || "$status" -eq 137 ]]; then
    record_failure "$relative" "Syntax check timed out."
  else
    local diagnostic

    diagnostic="$(<"$output_file")"

    if [[ -z "$diagnostic" ]]; then
      diagnostic="bash -n exited with status $status."
    fi

    record_failure "$relative" "$diagnostic"
  fi

  return 0
}

discover_and_check() {
  local file
  local discovered=0
  local find_status=0
  local -a find_args

  find_args=(
    "$ROOT"
    -type d
    \( 
      -name .git -o
      -name node_modules -o
      -name .local-agent -o
      -name .venv -o
      -name venv -o
      -name coverage -o
      -name dist -o
      -name build -o
      -name .next -o
      -name .cache -o
      -name __pycache__
    \)
    -prune
    -o
    -type f
    -name '*.sh'
    -print0
  )

  while IFS= read -r -d '' file; do
    if is_excluded "$file"; then
      continue
    fi

    if ((discovered >= MAX_FILES)); then
      TRUNCATED=true
      record_issue "." "Maximum file limit of $MAX_FILES reached."
      break
    fi

    discovered=$((discovered + 1))

    check_file "$file"
  done < <(
    find "${find_args[@]}" 2>"$TEMP_DIR/find.err" || find_status=$?
  )

  if ((find_status != 0)); then
    record_issue "." "File discovery encountered an error."
  fi

  if [[ -s "$TEMP_DIR/find.err" ]]; then
    record_issue "." "find reported filesystem discovery warnings."
  fi
}

print_text_report() {
  printf '\nMedOrbits Shell Syntax Checker v%s\n' "$VERSION"
  printf 'Repository: %s\n\n' "$ROOT"

  if ((${#FAILURES[@]} > 0)); then
    printf 'Shell syntax failures (%s):\n' "$FAILED"

    local item
    for item in "${FAILURES[@]}"; do
      printf '\n%s\n' "${item%%$'\t'*}"
      printf '%s\n' "${item#*$'\t'}"
    done
  fi

  if ((${#ISSUES[@]} > 0)); then
    printf '\nDiscovery issues (%s):\n' "$DISCOVERY_ERRORS"

    local item
    for item in "${ISSUES[@]}"; do
      printf '\n%s\n' "${item%%$'\t'*}"
      printf '%s\n' "${item#*$'\t'}"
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

print_json_report() {
  printf '{\n'
  printf '  "version": "%s",\n' "$VERSION"
  printf '  "status": "%s",\n' \
    "$([[ "$FAILED" -eq 0 && "$DISCOVERY_ERRORS" -eq 0 ]] && printf passed || printf failed)"
  printf '  "root": "%s",\n' "$(json_escape "$ROOT")"
  printf '  "checked": %s,\n' "$CHECKED"
  printf '  "passed": %s,\n' "$PASSED"
  printf '  "failed": %s,\n' "$FAILED"
  printf '  "discoveryErrors": %s,\n' "$DISCOVERY_ERRORS"
  printf '  "truncated": %s,\n' "$TRUNCATED"
  printf '  "failures": ['

  local first=true
  local item
  for item in "${FAILURES[@]}"; do
    [[ "$first" == true ]] || printf ','
    first=false

    printf '\n    {"file":"%s","message":"%s"}' \
      "$(json_escape "${item%%$'\t'*}")" \
      "$(json_escape "${item#*$'\t'}")"
  done

  printf '\n  ],\n  "issues": ['

  first=true
  for item in "${ISSUES[@]}"; do
    [[ "$first" == true ]] || printf ','
    first=false

    printf '\n    {"path":"%s","message":"%s"}' \
      "$(json_escape "${item%%$'\t'*}")" \
      "$(json_escape "${item#*$'\t'}")"
  done

  printf '\n  ]\n}\n'
}

main() {
  parse_arguments "$@" || return $?

  TEMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-shell-check.XXXXXX")" || {
    error "Unable to create temporary directory."
    return 2
  }

  discover_and_check

  if [[ "$JSON_OUTPUT" == true ]]; then
    print_json_report
  else
    print_text_report
  fi

  if ((FAILED > 0 || DISCOVERY_ERRORS > 0)); then
    return 1
  fi

  return 0
}

main "$@"
