#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: tests/tests.sh
# Version: 5.0.0
# Policy: MO-TEST-ORCHESTRATION-005
#
# PURPOSE
#   - Validate the Node.js and npm runtime.
#   - Validate the CI test-suite configuration.
#   - Validate approved test paths and required database test suites.
#   - Reject missing files, duplicate entries and unsafe symlinks.
#   - Validate test configuration before executing test code.
#   - Execute required database test suites explicitly.
#   - Execute the complete root npm test suite.
#   - Produce CI-compatible summaries and actionable failure reports.
#   - Preserve execution evidence and exit status.
#
# REQUIREMENTS
#   Bash    >= 4.0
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
#
# OPTIONAL ENVIRONMENT
#   GITHUB_STEP_SUMMARY
#       GitHub Actions step summary destination.
#
#   TEST_LOG_DIR
#       Optional absolute or relative log directory.
#
# SECURITY NOTES
#   - This script executes repository test code.
#   - Test code MUST be trusted and reviewed.
#   - Do not expose production credentials to test processes.
#   - Use synthetic or appropriately sanitized test data.
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

readonly SCRIPT_VERSION="5.0.0"
readonly SCRIPT_NAME="MEDORBITS TEST ORCHESTRATION"

readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
  pwd -P
)"

readonly ROOT_DIR="$(
  cd -- "${SCRIPT_DIR}/.." &&
  pwd -P
)"

readonly CONFIG_FILE="${ROOT_DIR}/config/ci-test-suite.json"
readonly PACKAGE_FILE="${ROOT_DIR}/package.json"

readonly DEFAULT_LOG_DIR="${ROOT_DIR}/reports/tests"
readonly LOG_DIR="${TEST_LOG_DIR:-${DEFAULT_LOG_DIR}}"
readonly LOG_FILE="${LOG_DIR}/test-orchestration.log"

readonly MIN_NODE_VERSION="22.19.0"
readonly MIN_NPM_VERSION="10.9.0"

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
FINALIZED=0
FINAL_EXIT_CODE=0

NODE_VERSION=""
NPM_VERSION=""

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
# Runtime version comparison
# -----------------------------------------------------------------------------

version_at_least() {
  local actual="$1"
  local required="$2"

  local actual_major
  local actual_minor
  local actual_patch

  local required_major
  local required_minor
  local required_patch

  if [[ ! "${actual}" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]]; then
    return 1
  fi

  actual_major="${BASH_REMATCH[1]}"
  actual_minor="${BASH_REMATCH[2]}"
  actual_patch="${BASH_REMATCH[3]}"

  if [[ ! "${required}" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]]; then
    return 1
  fi

  required_major="${BASH_REMATCH[1]}"
  required_minor="${BASH_REMATCH[2]}"
  required_patch="${BASH_REMATCH[3]}"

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
# CI summary
# -----------------------------------------------------------------------------

write_ci_summary() {
  local result="$1"
  local duration="$2"

  [[ -n "${GITHUB_STEP_SUMMARY:-}" ]] || return 0

  if ! {
    {
      printf '%s\n' "## MedOrbits Test Orchestration"
      printf '\n'
      printf '%s\n' "- Version: ${SCRIPT_VERSION}"
      printf '%s\n' "- Result: **${result}**"
      printf '%s\n' "- Node.js: ${NODE_VERSION:-Not detected}"
      printf '%s\n' "- npm: ${NPM_VERSION:-Not detected}"
      printf '%s\n' "- Duration: ${duration}s"
      printf '%s\n' "- Passed checks: ${PASSED}"
      printf '%s\n' "- Warnings: ${WARNINGS}"
      printf '%s\n' "- Failures: ${FAILURES}"
      printf '%s\n' "- Skipped checks: ${SKIPPED}"
      printf '\n'
      printf '%s\n' "### Required database test suites"

      for test_file in "${REQUIRED_DATABASE_TESTS[@]}"; do
        printf '%s\n' "- \`${test_file}\`"
      done

      printf '\n'
      printf '%s\n' "### Execution log"
      printf '%s\n' "\`${LOG_FILE#${ROOT_DIR}/}\`"
    } >> "${GITHUB_STEP_SUMMARY}"
  } 2>/dev/null; then
    warn "Unable to write GitHub Actions step summary."
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# Finalization
# -----------------------------------------------------------------------------

finish() {
  local exit_code=$?

  if (( FINALIZED == 1 )); then
    return "${exit_code}"
  fi

  FINALIZED=1

  trap - EXIT ERR

  local end_time
  local duration
  local result

  end_time="$(date +%s)"
  duration=$((end_time - START_TIME))

  if (( exit_code == 0 && FAILURES == 0 )); then
    result="SUCCESS"
  else
    result="FAILED"

    if (( exit_code == 0 )); then
      exit_code=1
    fi
  fi

  FINAL_EXIT_CODE="${exit_code}"

  log "SUMMARY" "Script: ${SCRIPT_NAME}"
  log "SUMMARY" "Version: ${SCRIPT_VERSION}"
  log "SUMMARY" "Result: ${result}"
  log "SUMMARY" "Duration: ${duration}s"
  log "SUMMARY" "Passed: ${PASSED}"
  log "SUMMARY" "Warnings: ${WARNINGS}"
  log "SUMMARY" "Failures: ${FAILURES}"
  log "SUMMARY" "Skipped: ${SKIPPED}"

  if (( exit_code != 0 )); then
    log "ERROR" "Execution stopped during: ${CURRENT_STEP}"
  fi

  write_ci_summary "${result}" "${duration}" || true

  exit "${exit_code}"
}

on_error() {
  local exit_code="$1"
  local line="$2"
  local command="$3"

  log "ERROR" "Unexpected command failure."
  log "ERROR" "Exit code: ${exit_code}"
  log "ERROR" "Line: ${line}"
  log "ERROR" "Command: ${command}"

  return "${exit_code}"
}

trap finish EXIT

trap 'on_error "$?" "$LINENO" "$BASH_COMMAND"' ERR

# -----------------------------------------------------------------------------
# Initialization
# -----------------------------------------------------------------------------

CURRENT_STEP="initialization"

info "Starting ${SCRIPT_NAME}."
info "Version: ${SCRIPT_VERSION}"
info "Repository: ${ROOT_DIR}"
info "Log file: ${LOG_FILE}"

if (( BASH_VERSINFO[0] < 4 )); then
  die "Bash 4.0 or later is required."
fi

success "Bash runtime requirement satisfied."

# -----------------------------------------------------------------------------
# Repository validation
# -----------------------------------------------------------------------------

CURRENT_STEP="repository validation"

[[ -d "${ROOT_DIR}" ]] ||
  die "Repository root does not exist."

[[ -f "${CONFIG_FILE}" ]] ||
  die "Missing configuration: config/ci-test-suite.json"

[[ -f "${PACKAGE_FILE}" ]] ||
  die "Missing root package.json"

[[ -r "${CONFIG_FILE}" ]] ||
  die "CI test configuration is not readable."

[[ -r "${PACKAGE_FILE}" ]] ||
  die "Root package.json is not readable."

success "Repository root and required configuration files exist."

# -----------------------------------------------------------------------------
# Runtime validation
# -----------------------------------------------------------------------------

CURRENT_STEP="runtime validation"

command -v node >/dev/null 2>&1 ||
  die "Node.js is not installed."

command -v npm >/dev/null 2>&1 ||
  die "npm is not installed."

NODE_VERSION="$(node --version)"
NPM_VERSION="$(npm --version)"

NODE_VERSION="${NODE_VERSION#v}"

info "Node.js: ${NODE_VERSION}"
info "npm: ${NPM_VERSION}"

version_at_least "${NODE_VERSION}" "${MIN_NODE_VERSION}" ||
  die "Node.js ${NODE_VERSION} is below ${MIN_NODE_VERSION}."

version_at_least "${NPM_VERSION}" "${MIN_NPM_VERSION}" ||
  die "npm ${NPM_VERSION} is below ${MIN_NPM_VERSION}."

success "Node.js and npm meet the required runtime baseline."

# -----------------------------------------------------------------------------
# Configuration and test path validation
# -----------------------------------------------------------------------------

CURRENT_STEP="CI configuration validation"

info "Validating CI test configuration and approved test paths."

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
  if (!condition) {
    stop(message);
  }
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function normalizeTestPath(relativePath, label) {
  assert(
    typeof relativePath === 'string',
    `${label}: path must be a string.`
  );

  assert(
    relativePath.trim() !== '',
    `${label}: path cannot be empty.`
  );

  assert(
    relativePath === relativePath.trim(),
    `${label}: leading or trailing whitespace is forbidden.`
  );

  assert(
    !path.isAbsolute(relativePath),
    `${label}: absolute paths are forbidden.`
  );

  assert(
    !relativePath.includes('\\'),
    `${label}: use POSIX path separators.`
  );

  assert(
    !relativePath.includes('\0'),
    `${label}: NUL characters are forbidden.`
  );

  const segments = relativePath.split('/');

  assert(
    segments.every(
      (segment) =>
        segment !== '' &&
        segment !== '.' &&
        segment !== '..'
    ),
    `${label}: empty, current-directory, and traversal segments are forbidden.`
  );

  assert(
    /\.(test|spec)\.js$/i.test(relativePath),
    `${label}: only .test.js or .spec.js files are permitted.`
  );

  const normalized = path.posix.normalize(relativePath);

  assert(
    normalized === relativePath,
    `${label}: path must use canonical POSIX notation.`
  );

  return normalized;
}

function resolveSafeFile(relativePath, label) {
  const normalized = normalizeTestPath(relativePath, label);

  const candidate = path.resolve(rootDir, ...normalized.split('/'));

  assert(
    isInside(rootDir, candidate),
    `${label}: path escapes repository root.`
  );

  let current = rootDir;

  for (const segment of normalized.split('/')) {
    current = path.join(current, segment);

    assert(
      fs.existsSync(current),
      `${label}: path does not exist: ${normalized}`
    );

    const stat = fs.lstatSync(current);

    assert(
      !stat.isSymbolicLink(),
      `${label}: symbolic links are forbidden: ${normalized}`
    );

    if (current !== candidate) {
      assert(
        stat.isDirectory(),
        `${label}: intermediate path component is not a directory: ${normalized}`
      );
    } else {
      assert(
        stat.isFile(),
        `${label}: target must be a regular file: ${normalized}`
      );
    }
  }

  const realPath = fs.realpathSync(candidate);

  assert(
    isInside(rootDir, realPath),
    `${label}: resolved path escapes repository root.`
  );

  assert(
    realPath === candidate,
    `${label}: resolved path differs from its approved path.`
  );

  fs.accessSync(candidate, fs.constants.R_OK);

  return normalized;
}

// ---------------------------------------------------------------------------
// Load configuration
// ---------------------------------------------------------------------------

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
  stop(`Invalid root package.json: ${error.message}`);
}

assert(
  config !== null &&
    typeof config === 'object' &&
    !Array.isArray(config),
  'CI test configuration must be a JSON object.'
);

assert(
  config.verified !== null &&
    typeof config.verified === 'object' &&
    !Array.isArray(config.verified),
  'Missing or invalid config.verified object.'
);

assert(
  Array.isArray(config.verified.files),
  'config.verified.files must be an array.'
);

assert(
  config.verified.files.length > 0,
  'The approved test file list cannot be empty.'
);

// ---------------------------------------------------------------------------
// Validate approved test paths
// ---------------------------------------------------------------------------

const approved = new Set();

for (let index = 0; index < config.verified.files.length; index += 1) {
  const entry = config.verified.files[index];

  const relativePath =
    typeof entry === 'string'
      ? entry
      : entry?.path;

  const safePath = resolveSafeFile(
    relativePath,
    `Approved test entry ${index + 1}`
  );

  assert(
    !approved.has(safePath),
    `Duplicate approved test entry: ${safePath}`
  );

  approved.add(safePath);
}

// ---------------------------------------------------------------------------
// Validate required database suites
// ---------------------------------------------------------------------------

const required = new Set();

for (const requiredPath of requiredDatabaseTests) {
  const safePath = resolveSafeFile(
    requiredPath,
    'Required database test'
  );

  assert(
    !required.has(safePath),
    `Duplicate required database test: ${safePath}`
  );

  required.add(safePath);

  assert(
    approved.has(safePath),
    `Required database test is missing from config.verified.files: ${safePath}`
  );
}

// ---------------------------------------------------------------------------
// Validate npm test command
// ---------------------------------------------------------------------------

assert(
  packageJson.scripts !== null &&
    typeof packageJson.scripts === 'object' &&
    !Array.isArray(packageJson.scripts),
  'Root package.json scripts object is missing or invalid.'
);

assert(
  typeof packageJson.scripts.test === 'string' &&
    packageJson.scripts.test.trim() !== '',
  'Root package.json must define a non-empty scripts.test command.'
);

// ---------------------------------------------------------------------------
// Validation summary
// ---------------------------------------------------------------------------

console.log(`[CONFIG PASS] Approved test files: ${approved.size}`);
console.log(`[CONFIG PASS] Required database tests: ${required.size}`);
console.log('[CONFIG PASS] Duplicate paths: none');
console.log('[CONFIG PASS] Unsafe symlinks: none');
console.log('[CONFIG PASS] Repository path boundaries: valid');
console.log('[CONFIG PASS] Root npm test command: configured');
NODE

success "CI configuration and approved test paths validated."

# -----------------------------------------------------------------------------
# Required database test execution
# -----------------------------------------------------------------------------

CURRENT_STEP="database test execution"

info "Executing mandatory database test suites."

for test_file in "${REQUIRED_DATABASE_TESTS[@]}"; do
  test_path="${ROOT_DIR}/${test_file}"

  [[ -f "${test_path}" ]] ||
    die "Required database test is missing: ${test_file}"

  [[ -r "${test_path}" ]] ||
    die "Required database test is not readable: ${test_file}"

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

info "Executing the complete root npm test suite."

if npm test; then
  success "Complete root npm test suite passed."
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
