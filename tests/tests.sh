#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: tests/tests.sh
# Version: 4.0.0
# Policy: MO-TEST-ORCHESTRATION-004
#
# PURPOSE
#   - Validate the Node.js and npm runtime.
#   - Validate the CI test-suite configuration.
#   - Validate approved test paths and required database test suites.
#   - Reject missing files, duplicate entries and unsafe symlinks.
#   - Execute the required database test suites explicitly.
#   - Execute the complete npm test suite.
#   - Produce CI-compatible summaries and actionable failure reports.
#
# REQUIREMENTS
#   Node.js >= 22.19.0
#   npm     >= 10.9.0
#
# CONFIGURATION
#   config/ci-test-suite.json
#
# REQUIRED DATABASE TESTS
#   tests/database/database.test.js
#   tests/database/health.test.js
#   tests/database/seed.test.js
#
# EXECUTION
#   bash tests/tests.sh
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

readonly SCRIPT_VERSION="4.0.0"
readonly SCRIPT_NAME="MEDORBITS TEST ORCHESTRATION"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
ROOT_DIR="$(cd -- "${SCRIPT_DIR}/.." && pwd -P)"

readonly CONFIG_FILE="${ROOT_DIR}/config/ci-test-suite.json"
readonly PACKAGE_FILE="${ROOT_DIR}/package.json"
readonly LOG_DIR="${ROOT_DIR}/reports/tests"
readonly LOG_FILE="${LOG_DIR}/test-orchestration.log"

readonly MIN_NODE_MAJOR=22
readonly MIN_NODE_MINOR=19
readonly MIN_NODE_PATCH=0

readonly MIN_NPM_MAJOR=10
readonly MIN_NPM_MINOR=9
readonly MIN_NPM_PATCH=0

readonly REQUIRED_DATABASE_TESTS=(
  "tests/database/database.test.js"
  "tests/database/health.test.js"
  "tests/database/seed.test.js"
)

START_TIME="$(date +%s)"
FAILURES=0
WARNINGS=0
PASSED=0
SKIPPED=0
CURRENT_STEP="initialization"

mkdir -p -- "${LOG_DIR}"

# -----------------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------------

timestamp() {
  date -u '+%Y-%m-%dT%H:%M:%SZ'
}

log() {
  local level="$1"
  shift

  local message="$*"
  local line

  line="[$(timestamp)] [${level}] ${message}"

  printf '%s\n' "${line}" | tee -a "${LOG_FILE}"
}

info() {
  log "INFO" "$@"
}

success() {
  PASSED=$((PASSED + 1))
  log "PASS" "$@"
}

warn() {
  WARNINGS=$((WARNINGS + 1))
  log "WARN" "$@"
}

fail() {
  FAILURES=$((FAILURES + 1))
  log "FAIL" "$@"
}

die() {
  fail "$@"
  exit 1
}

# -----------------------------------------------------------------------------
# CI summary
# -----------------------------------------------------------------------------

write_ci_summary() {
  local result="$1"
  local duration="$2"

  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    {
      echo "## MedOrbits Test Orchestration"
      echo
      echo "- Version: ${SCRIPT_VERSION}"
      echo "- Result: **${result}**"
      echo "- Duration: ${duration}s"
      echo "- Passed checks: ${PASSED}"
      echo "- Warnings: ${WARNINGS}"
      echo "- Failures: ${FAILURES}"
      echo "- Skipped checks: ${SKIPPED}"
      echo
      echo "### Required database test suites"
      for test_file in "${REQUIRED_DATABASE_TESTS[@]}"; do
        echo "- \`${test_file}\`"
      done
      echo
      echo "### Log"
      echo "\`${LOG_FILE#${ROOT_DIR}/}\`"
    } >> "${GITHUB_STEP_SUMMARY}"
  fi
}

# -----------------------------------------------------------------------------
# Exit handling
# -----------------------------------------------------------------------------

finish() {
  local exit_code=$?
  local end_time
  local duration
  local result

  end_time="$(date +%s)"
  duration=$((end_time - START_TIME))

  if (( exit_code == 0 && FAILURES == 0 )); then
    result="SUCCESS"
  else
    result="FAILED"
  fi

  log "SUMMARY" "Result: ${result}"
  log "SUMMARY" "Duration: ${duration}s"
  log "SUMMARY" "Passed: ${PASSED}"
  log "SUMMARY" "Warnings: ${WARNINGS}"
  log "SUMMARY" "Failures: ${FAILURES}"
  log "SUMMARY" "Skipped: ${SKIPPED}"

  write_ci_summary "${result}" "${duration}"

  if (( exit_code != 0 )); then
    log "ERROR" "Execution stopped during: ${CURRENT_STEP}"
  fi

  exit "${exit_code}"
}

trap finish EXIT

on_error() {
  local exit_code="$1"
  local line="$2"
  local command="$3"

  log "ERROR" "Unexpected command failure."
  log "ERROR" "Exit code: ${exit_code}"
  log "ERROR" "Line: ${line}"
  log "ERROR" "Command: ${command}"

  exit "${exit_code}"
}

trap 'on_error "$?" "$LINENO" "$BASH_COMMAND"' ERR

# -----------------------------------------------------------------------------
# Version comparison
# -----------------------------------------------------------------------------

version_at_least() {
  local actual="$1"
  local required="$2"

  local actual_major actual_minor actual_patch
  local required_major required_minor required_patch

  IFS='.' read -r actual_major actual_minor actual_patch <<< "${actual}"
  IFS='.' read -r required_major required_minor required_patch <<< "${required}"

  actual_patch="${actual_patch:-0}"
  required_patch="${required_patch:-0}"

  [[ "${actual_major}" =~ ^[0-9]+$ ]] || return 1
  [[ "${actual_minor}" =~ ^[0-9]+$ ]] || return 1
  [[ "${actual_patch}" =~ ^[0-9]+$ ]] || return 1

  if (( actual_major > required_major )); then
    return 0
  fi

  if (( actual_major < required_major )); then
    return 1
  fi

  if (( actual_minor > required_minor )); then
    return 0
  fi

  if (( actual_minor < required_minor )); then
    return 1
  fi

  (( actual_patch >= required_patch ))
}

# -----------------------------------------------------------------------------
# Repository validation
# -----------------------------------------------------------------------------

CURRENT_STEP="repository validation"

[[ -d "${ROOT_DIR}" ]] || die "Repository root does not exist."
[[ -f "${CONFIG_FILE}" ]] || die "Missing configuration: config/ci-test-suite.json"
[[ -f "${PACKAGE_FILE}" ]] || die "Missing root package.json"

success "Repository root and required configuration files exist."

# -----------------------------------------------------------------------------
# Runtime validation
# -----------------------------------------------------------------------------

CURRENT_STEP="runtime validation"

command -v node >/dev/null 2>&1 || die "Node.js is not installed."
command -v npm >/dev/null 2>&1 || die "npm is not installed."

NODE_VERSION="$(node --version)"
NPM_VERSION="$(npm --version)"

NODE_VERSION="${NODE_VERSION#v}"

info "Node.js: ${NODE_VERSION}"
info "npm: ${NPM_VERSION}"

version_at_least \
  "${NODE_VERSION}" \
  "${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}.${MIN_NODE_PATCH}" \
  || die "Node.js ${NODE_VERSION} is below the required version."

version_at_least \
  "${NPM_VERSION}" \
  "${MIN_NPM_MAJOR}.${MIN_NPM_MINOR}.${MIN_NPM_PATCH}" \
  || die "npm ${NPM_VERSION} is below the required version."

success "Runtime versions meet minimum requirements."

# -----------------------------------------------------------------------------
# Configuration validation
# -----------------------------------------------------------------------------

CURRENT_STEP="CI configuration validation"

node --input-type=module - \
  "${CONFIG_FILE}" \
  "${ROOT_DIR}" \
  "${PACKAGE_FILE}" \
  "${REQUIRED_DATABASE_TESTS[@]}" <<'NODE'
import fs from 'node:fs';
import path from 'node:path';

const [
  configFile,
  rootDir,
  packageFile,
  ...requiredDatabaseTests
] = process.argv.slice(2);

function stop(message) {
  console.error(`[CONFIG ERROR] ${message}`);
  process.exit(1);
}

function assert(condition, message) {
  if (!condition) stop(message);
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative === '' ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== '..' &&
      !path.isAbsolute(relative))
  );
}

function resolveSafeFile(relativePath, label) {
  assert(typeof relativePath === 'string', `${label}: path must be a string.`);
  assert(relativePath.trim() !== '', `${label}: path cannot be empty.`);
  assert(!path.isAbsolute(relativePath), `${label}: absolute paths are forbidden.`);
  assert(!relativePath.includes('\\'), `${label}: use POSIX path separators.`);
  assert(!relativePath.split('/').includes('..'), `${label}: traversal is forbidden.`);
  assert(
    /\.(test|spec)\.js$/i.test(relativePath),
    `${label}: only .test.js or .spec.js files are permitted.`
  );

  const candidate = path.resolve(rootDir, relativePath);

  assert(isInside(rootDir, candidate), `${label}: path escapes repository root.`);
  assert(fs.existsSync(candidate), `${label}: file does not exist: ${relativePath}`);

  const stat = fs.lstatSync(candidate);
  assert(stat.isFile(), `${label}: path must be a regular file.`);

  const realPath = fs.realpathSync(candidate);
  assert(isInside(rootDir, realPath), `${label}: symlink escapes repository root.`);

  return relativePath;
}

let config;
let packageJson;

try {
  config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
} catch (error) {
  stop(`Invalid JSON in ci-test-suite.json: ${error.message}`);
}

try {
  packageJson = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
} catch (error) {
  stop(`Invalid package.json: ${error.message}`);
}

assert(
  config && typeof config === 'object' && !Array.isArray(config),
  'CI test configuration must be a JSON object.'
);

assert(
  config.verified && typeof config.verified === 'object',
  'Missing config.verified object.'
);

assert(
  Array.isArray(config.verified.files),
  'config.verified.files must be an array.'
);

assert(
  config.verified.files.length > 0,
  'The approved test file list cannot be empty.'
);

const approved = new Set();

for (const entry of config.verified.files) {
  const relativePath = typeof entry === 'string' ? entry : entry?.path;

  const safePath = resolveSafeFile(relativePath, 'Approved test');

  assert(
    !approved.has(safePath),
    `Duplicate approved test entry: ${safePath}`
  );

  approved.add(safePath);
}

for (const requiredPath of requiredDatabaseTests) {
  resolveSafeFile(requiredPath, 'Required database test');

  assert(
    approved.has(requiredPath),
    `Required database test is missing from config.verified.files: ${requiredPath}`
  );
}

assert(
  packageJson.scripts &&
    typeof packageJson.scripts.test === 'string' &&
    packageJson.scripts.test.trim() !== '',
  'Root package.json must define a non-empty scripts.test command.'
);

console.log(`[CONFIG PASS] Approved tests: ${approved.size}`);
console.log('[CONFIG PASS] Required database test suites are registered.');
console.log('[CONFIG PASS] Root npm test script exists.');
NODE

success "CI configuration and approved test paths validated."

# -----------------------------------------------------------------------------
# Required database test execution
# -----------------------------------------------------------------------------

CURRENT_STEP="database test execution"

for test_file in "${REQUIRED_DATABASE_TESTS[@]}"; do
  test_path="${ROOT_DIR}/${test_file}"

  [[ -f "${test_path}" ]] || die "Required database test is missing: ${test_file}"
  [[ -r "${test_path}" ]] || die "Required database test is not readable: ${test_file}"

  info "Running database test: ${test_file}"

  if node --test "${test_path}"; then
    success "Database test passed: ${test_file}"
  else
    die "Database test failed: ${test_file}"
  fi
done

# -----------------------------------------------------------------------------
# Complete project test suite
# -----------------------------------------------------------------------------

CURRENT_STEP="complete npm test suite"

info "Executing the root npm test script."

if npm test; then
  success "Complete npm test suite passed."
else
  die "The root npm test command failed."
fi

# -----------------------------------------------------------------------------
# Final verification
# -----------------------------------------------------------------------------

CURRENT_STEP="final verification"

info "All required test execution stages completed."
success "MedOrbits test orchestration completed successfully."

exit 0
