#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL | REPOSITORY AUDIT ENGINE
# File: shell/scripts/audit.sh
# Version: 1.0.0
# Policy: MO-AUDIT-001
#
# Purpose:
#   - Validate repository structure.
#   - Verify Node.js and npm runtime.
#   - Validate package.json and lockfiles.
#   - Check dependencies and Git status.
#   - Validate JSON datasets.
#   - Detect common security and configuration issues.
#   - Generate machine-readable audit reports.
#
# Usage:
#   bash shell/scripts/audit.sh
#   bash shell/scripts/audit.sh --strict
#   bash shell/scripts/audit.sh --json
#   bash shell/scripts/audit.sh --help
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

readonly SCRIPT_NAME="MedOrbits Repository Audit"
readonly SCRIPT_VERSION="1.0.0"
readonly POLICY_ID="MO-AUDIT-001"

ROOT_DIR="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
REPORT_DIR="${ROOT_DIR}/reports/audit"
TIMESTAMP="$(date -u +"%Y%m%dT%H%M%SZ")"

REPORT_FILE="${REPORT_DIR}/audit-${TIMESTAMP}.json"

STRICT_MODE=false
JSON_ONLY=false
CHECK_COUNT=0
PASS_COUNT=0
WARN_COUNT=0
FAIL_COUNT=0

declare -a RESULTS=()

# -----------------------------------------------------------------------------
# COLORS
# -----------------------------------------------------------------------------

if [[ -t 1 ]]; then
  RED='\033[0;31m'
  GREEN='\033[0;32m'
  YELLOW='\033[0;33m'
  BLUE='\033[0;34m'
  RESET='\033[0m'
else
  RED=''
  GREEN=''
  YELLOW=''
  BLUE=''
  RESET=''
fi

# -----------------------------------------------------------------------------
# OUTPUT
# -----------------------------------------------------------------------------

log() {
  [[ "$JSON_ONLY" == true ]] && return 0
  printf '%b\n' "$*"
}

info() {
  log "${BLUE}[INFO]${RESET} $*"
}

success() {
  log "${GREEN}[PASS]${RESET} $*"
}

warning() {
  log "${YELLOW}[WARN]${RESET} $*"
}

error() {
  log "${RED}[FAIL]${RESET} $*"
}

usage() {
  cat <<EOF
${SCRIPT_NAME} v${SCRIPT_VERSION}

Usage:
  bash shell/scripts/audit.sh [options]

Options:
  --strict    Treat warnings as failures.
  --json      Suppress console output.
  --help      Display this help message.

Environment:
  NODE_MIN_VERSION   Minimum Node.js version (default: 22.0.0)
  NPM_MIN_VERSION    Minimum npm version (default: 10.8.0)
  AUDIT_REPORT_DIR   Custom audit report directory
EOF
}

# -----------------------------------------------------------------------------
# ARGUMENTS
# -----------------------------------------------------------------------------

for arg in "$@"; do
  case "$arg" in
    --strict)
      STRICT_MODE=true
      ;;
    --json)
      JSON_ONLY=true
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      error "Unknown argument: ${arg}"
      usage
      exit 2
      ;;
  esac
done

REPORT_DIR="${AUDIT_REPORT_DIR:-$REPORT_DIR}"
REPORT_FILE="${REPORT_DIR}/audit-${TIMESTAMP}.json"

# -----------------------------------------------------------------------------
# VERSION COMPARISON
# -----------------------------------------------------------------------------

version_gte() {
  local actual="${1#v}"
  local required="${2#v}"

  [[ "$(printf '%s\n%s\n' "$required" "$actual" | sort -V | head -n 1)" == "$required" ]]
}

# -----------------------------------------------------------------------------
# AUDIT RESULT TRACKING
# -----------------------------------------------------------------------------

record_result() {
  local status="$1"
  local name="$2"
  local details="$3"

  CHECK_COUNT=$((CHECK_COUNT + 1))

  case "$status" in
    PASS)
      PASS_COUNT=$((PASS_COUNT + 1))
      success "$name: $details"
      ;;
    WARN)
      WARN_COUNT=$((WARN_COUNT + 1))
      warning "$name: $details"
      ;;
    FAIL)
      FAIL_COUNT=$((FAIL_COUNT + 1))
      error "$name: $details"
      ;;
  esac

  RESULTS+=(
    "$(STATUS="$status" NAME="$name" DETAILS="$details" python3 -c '
import json, os
print(json.dumps({
    "status": os.environ["STATUS"],
    "name": os.environ["NAME"],
    "details": os.environ["DETAILS"]
}))
')"
  )
}

check_pass() {
  record_result PASS "$1" "$2"
}

check_warn() {
  record_result WARN "$1" "$2"
}

check_fail() {
  record_result FAIL "$1" "$2"
}

# -----------------------------------------------------------------------------
# REQUIRED TOOLS
# -----------------------------------------------------------------------------

check_command() {
  local command_name="$1"

  if command -v "$command_name" >/dev/null 2>&1; then
    check_pass "Tool: ${command_name}" "Available"
  else
    check_warn "Tool: ${command_name}" "Not installed"
  fi
}

# -----------------------------------------------------------------------------
# REPOSITORY STRUCTURE
# -----------------------------------------------------------------------------

audit_structure() {
  info "Checking repository structure..."

  local required_paths=(
    "package.json"
    ".github"
    "hooks"
    "data"
    "shell"
    "scripts"
  )

  local path

  for path in "${required_paths[@]}"; do
    if [[ -e "${ROOT_DIR}/${path}" ]]; then
      check_pass "Repository path" "${path}"
    else
      check_warn "Repository path" "${path} is missing"
    fi
  done
}

# -----------------------------------------------------------------------------
# NODE.JS
# -----------------------------------------------------------------------------

audit_node() {
  info "Checking Node.js runtime..."

  local minimum="${NODE_MIN_VERSION:-22.0.0}"

  if ! command -v node >/dev/null 2>&1; then
    check_fail "Node.js" "Not installed"
    return
  fi

  local actual
  actual="$(node --version)"

  if version_gte "$actual" "$minimum"; then
    check_pass "Node.js" "${actual} >= ${minimum}"
  else
    check_fail "Node.js" "${actual} is below ${minimum}"
  fi
}

# -----------------------------------------------------------------------------
# NPM
# -----------------------------------------------------------------------------

audit_npm() {
  info "Checking npm runtime..."

  local minimum="${NPM_MIN_VERSION:-10.8.0}"

  if ! command -v npm >/dev/null 2>&1; then
    check_fail "npm" "Not installed"
    return
  fi

  local actual
  actual="$(npm --version)"

  if version_gte "$actual" "$minimum"; then
    check_pass "npm" "${actual} >= ${minimum}"
  else
    check_fail "npm" "${actual} is below ${minimum}"
  fi
}

# -----------------------------------------------------------------------------
# PACKAGE.JSON
# -----------------------------------------------------------------------------

audit_package() {
  info "Checking package configuration..."

  local package_file="${ROOT_DIR}/package.json"

  if [[ ! -f "$package_file" ]]; then
    check_fail "package.json" "Missing"
    return
  fi

  if ! node -e '
    const p = require(process.argv[1]);
    if (!p.name || !p.version || !p.scripts) process.exit(1);
  ' "$package_file" >/dev/null 2>&1; then
    check_fail "package.json" "Invalid or missing required fields"
    return
  fi

  check_pass "package.json" "Valid package configuration"

  local package_type
  package_type="$(node -p "require('${package_file}').type || 'commonjs'")"

  check_pass "Package module type" "$package_type"

  local lockfile_found=false

  for lockfile in \
    "${ROOT_DIR}/package-lock.json" \
    "${ROOT_DIR}/npm-shrinkwrap.json"; do

    if [[ -f "$lockfile" ]]; then
      lockfile_found=true

      if node -e '
        JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
      ' "$lockfile" >/dev/null 2>&1; then
        check_pass "Lockfile" "$(basename "$lockfile")"
      else
        check_fail "Lockfile" "$(basename "$lockfile") is invalid"
      fi
    fi
  done

  if [[ "$lockfile_found" == false ]]; then
    check_warn "Lockfile" "No npm lockfile found"
  fi
}

# -----------------------------------------------------------------------------
# DEPENDENCIES
# -----------------------------------------------------------------------------

audit_dependencies() {
  info "Checking dependency installation..."

  if [[ ! -d "${ROOT_DIR}/node_modules" ]]; then
    check_warn "Dependencies" "node_modules not installed"
    return
  fi

  check_pass "Dependencies" "node_modules directory exists"

  if npm ls --depth=0 --omit=optional \
      >/dev/null 2>&1; then
    check_pass "Dependency tree" "Top-level dependencies resolve"
  else
    check_warn "Dependency tree" "Missing or invalid dependencies detected"
  fi
}

# -----------------------------------------------------------------------------
# JSON DATASETS
# -----------------------------------------------------------------------------

audit_json() {
  info "Validating JSON datasets..."

  if ! command -v python3 >/dev/null 2>&1; then
    check_warn "JSON validation" "Python 3 unavailable"
    return
  fi

  local count=0
  local invalid=0
  local file

  while IFS= read -r -d '' file; do
    count=$((count + 1))

    if ! python3 -c '
import json, sys
with open(sys.argv[1], encoding="utf-8") as f:
    json.load(f)
' "$file" >/dev/null 2>&1; then
      invalid=$((invalid + 1))
      check_fail "JSON dataset" "${file#"$ROOT_DIR"/}"
    fi
  done < <(
    find "$ROOT_DIR/data" \
      -type f \
      -name '*.json' \
      -not -path '*/node_modules/*' \
      -print0 2>/dev/null || true
  )

  if [[ "$invalid" -eq 0 ]]; then
    check_pass "JSON datasets" "${count} files validated"
  else
    check_fail "JSON datasets" "${invalid} invalid files out of ${count}"
  fi
}

# -----------------------------------------------------------------------------
# GIT
# -----------------------------------------------------------------------------

audit_git() {
  info "Checking Git repository..."

  if ! git -C "$ROOT_DIR" rev-parse \
      --is-inside-work-tree >/dev/null 2>&1; then
    check_warn "Git" "Repository metadata unavailable"
    return
  fi

  check_pass "Git" "Valid Git working tree"

  local branch
  branch="$(git -C "$ROOT_DIR" branch --show-current 2>/dev/null || true)"

  if [[ -n "$branch" ]]; then
    check_pass "Git branch" "$branch"
  else
    check_warn "Git branch" "Detached HEAD or unavailable"
  fi

  if [[ -z "$(git -C "$ROOT_DIR" status --porcelain)" ]]; then
    check_pass "Git working tree" "Clean"
  else
    check_warn "Git working tree" "Uncommitted changes detected"
  fi
}

# -----------------------------------------------------------------------------
# SECURITY CONFIGURATION
# -----------------------------------------------------------------------------

audit_security() {
  info "Checking basic security configuration..."

  local env_file="${ROOT_DIR}/.env"

  if [[ -f "$env_file" ]]; then
    check_warn ".env file" "Ensure it is excluded from Git"
  else
    check_pass ".env file" "No root .env file present"
  fi

  if [[ -f "${ROOT_DIR}/.gitignore" ]]; then
    check_pass ".gitignore" "Present"

    if grep -Eq '(^|/)\.env(\*|$)' \
        "${ROOT_DIR}/.gitignore"; then
      check_pass "Environment exclusion" ".env pattern found"
    else
      check_warn "Environment exclusion" ".env exclusion not detected"
    fi
  else
    check_warn ".gitignore" "Missing"
  fi

  if git -C "$ROOT_DIR" check-ignore \
      -q .env; then
    check_pass "Git secret protection" ".env is ignored"
  else
    check_warn "Git secret protection" ".env is not confirmed ignored"
  fi

  if command -v npm >/dev/null 2>&1 &&
     [[ -f "${ROOT_DIR}/package-lock.json" ]]; then
    check_pass "Dependency lockfile" "Available for reproducible installation"
  else
    check_warn "Dependency lockfile" "Reproducible installation not confirmed"
  fi
}

# -----------------------------------------------------------------------------
# PYTHON SCRIPT VALIDATION
# -----------------------------------------------------------------------------

audit_python() {
  info "Checking Python availability..."

  if ! command -v python3 >/dev/null 2>&1; then
    check_warn "Python" "Python 3 unavailable"
    return
  fi

  local version
  version="$(python3 --version 2>&1)"

  check_pass "Python" "$version"
}

# -----------------------------------------------------------------------------
# REPORT GENERATION
# -----------------------------------------------------------------------------

generate_report() {
  mkdir -p "$REPORT_DIR"

  local results_json

  results_json="$(
    printf '%s\n' "${RESULTS[@]}" |
      python3 -c '
import json, sys
items = []
for line in sys.stdin:
    line = line.strip()
    if line:
        items.append(json.loads(line))
print(json.dumps(items, indent=2))
'
  )"

  local overall_status="passed"

  if [[ "$FAIL_COUNT" -gt 0 ]]; then
    overall_status="failed"
  elif [[ "$WARN_COUNT" -gt 0 ]]; then
    overall_status="warning"
  fi

  local strict_failure=false

  if [[ "$STRICT_MODE" == true &&
        "$WARN_COUNT" -gt 0 ]]; then
    strict_failure=true
  fi

  python3 - \
    "$REPORT_FILE" \
    "$SCRIPT_NAME" \
    "$SCRIPT_VERSION" \
    "$POLICY_ID" \
    "$ROOT_DIR" \
    "$TIMESTAMP" \
    "$CHECK_COUNT" \
    "$PASS_COUNT" \
    "$WARN_COUNT" \
    "$FAIL_COUNT" \
    "$overall_status" \
    "$strict_failure" \
    "$results_json" <<'PY'
import json
import sys

(
    output,
    name,
    version,
    policy,
    root,
    timestamp,
    checks,
    passed,
    warnings,
    failures,
    status,
    strict_failure,
    results
) = sys.argv[1:]

report = {
    "audit": {
        "name": name,
        "version": version,
        "policy": policy,
        "timestamp": timestamp,
        "repository": root
    },
    "summary": {
        "status": status,
        "total_checks": int(checks),
        "passed": int(passed),
        "warnings": int(warnings),
        "failed": int(failures),
        "strict_failure": strict_failure == "True"
    },
    "results": json.loads(results)
}

with open(output, "w", encoding="utf-8") as file:
    json.dump(report, file, indent=2)

print(output)
PY
}

# -----------------------------------------------------------------------------
# MAIN
# -----------------------------------------------------------------------------

main() {
  log ""
  log "============================================================"
  log " ${SCRIPT_NAME} v${SCRIPT_VERSION}"
  log " Policy: ${POLICY_ID}"
  log "============================================================"
  log ""

  audit_structure
  audit_node
  audit_npm
  audit_package
  audit_dependencies
  audit_json
  audit_git
  audit_security
  audit_python

  generate_report >/dev/null

  local exit_code=0

  if [[ "$FAIL_COUNT" -gt 0 ]]; then
    exit_code=1
  fi

  if [[ "$STRICT_MODE" == true &&
        "$WARN_COUNT" -gt 0 ]]; then
    exit_code=1
  fi

  if [[ "$JSON_ONLY" == false ]]; then
    log ""
    log "============================================================"
    log " AUDIT SUMMARY"
    log "============================================================"
    log " Total checks : ${CHECK_COUNT}"
    log " Passed       : ${PASS_COUNT}"
    log " Warnings     : ${WARN_COUNT}"
    log " Failed       : ${FAIL_COUNT}"
    log " Report       : ${REPORT_FILE}"
    log " Exit code    : ${exit_code}"
    log "============================================================"
    log ""
  fi

  return "$exit_code"
}

main "$@"
