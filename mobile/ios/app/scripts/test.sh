#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: mobile/ios/app/scripts/test.sh
# Version: 3.2.2
#
# Purpose:
#   - Validate Xcode testing environment
#   - Resolve Swift Package Manager dependencies
#   - Run unit and UI tests
#   - Generate XCTest result bundles
#   - Collect code coverage
#   - Support CI execution
#
# Usage:
#   ./scripts/test.sh
#   ./scripts/test.sh Debug
#   ./scripts/test.sh Staging
#   ./scripts/test.sh Release
#
# Optional environment:
#   SCHEME=MedOrbits
#   DESTINATION="platform=iOS Simulator,name=iPhone 17"
#   TEST_PLAN=MedOrbits
#   ONLY_TESTING=MedOrbitsTests/AuthenticationTests
#   SKIP_TESTING=MedOrbitsTests/ExampleTests
#   ENABLE_COVERAGE=true
#   PARALLEL_TESTING=true
#   RESULT_BUNDLE_PATH=/path/to/results.xcresult
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"

PROJECT_PATH="${IOS_ROOT}/MedOrbits.xcodeproj"
PROJECT_NAME="MedOrbits"

OUTPUT_DIR="${OUTPUT_DIR:-${IOS_ROOT}/build}"
DERIVED_DATA="${OUTPUT_DIR}/DerivedData"
RESULT_DIR="${OUTPUT_DIR}/test-results"
LOG_DIR="${OUTPUT_DIR}/logs"

SCHEME="${SCHEME:-MedOrbits}"
CONFIGURATION="${1:-Debug}"

# -----------------------------------------------------------------------------
# Test Configuration
# -----------------------------------------------------------------------------

case "${CONFIGURATION}" in
    Debug|Staging|Release)
        ;;
    *)
        echo "ERROR: Invalid configuration: ${CONFIGURATION}" >&2
        exit 2
        ;;
esac

DESTINATION="${DESTINATION:-platform=iOS Simulator,name=iPhone 17}"

ENABLE_COVERAGE="${ENABLE_COVERAGE:-true}"
PARALLEL_TESTING="${PARALLEL_TESTING:-true}"

ONLY_TESTING="${ONLY_TESTING:-}"
SKIP_TESTING="${SKIP_TESTING:-}"
TEST_PLAN="${TEST_PLAN:-}"

TIMESTAMP="$(date '+%Y%m%d-%H%M%S')"

RESULT_BUNDLE_PATH="${RESULT_BUNDLE_PATH:-${RESULT_DIR}/MedOrbits-${TIMESTAMP}.xcresult}"

# -----------------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------------

mkdir -p "${OUTPUT_DIR}" "${RESULT_DIR}" "${LOG_DIR}"

LOG_FILE="${LOG_DIR}/test-${CONFIGURATION}-${TIMESTAMP}.log"

exec > >(tee -a "${LOG_FILE}") 2>&1

log() {
    printf '[%s] %s\n' "$(date '+%H:%M:%S')" "$*"
}

fail() {
    log "ERROR: $*"
    exit 1
}

on_error() {
    local exit_code=$?
    log "TEST EXECUTION FAILED: ${exit_code}"
    log "Log: ${LOG_FILE}"
    exit "${exit_code}"
}

trap on_error ERR

# -----------------------------------------------------------------------------
# Validate Environment
# -----------------------------------------------------------------------------

log "Starting MedOrbits test execution."
log "Configuration: ${CONFIGURATION}"
log "Scheme: ${SCHEME}"
log "Destination: ${DESTINATION}"

[[ -d "${PROJECT_PATH}" ]] ||
    fail "Xcode project not found: ${PROJECT_PATH}"

[[ -f "${PROJECT_PATH}/project.pbxproj" ]] ||
    fail "project.pbxproj not found."

command -v xcodebuild >/dev/null 2>&1 ||
    fail "xcodebuild is unavailable."

command -v xcrun >/dev/null 2>&1 ||
    fail "xcrun is unavailable."

# -----------------------------------------------------------------------------
# Xcode Information
# -----------------------------------------------------------------------------

log "Xcode version:"
xcodebuild -version

log "Developer directory:"
xcode-select -p

# -----------------------------------------------------------------------------
# Resolve Dependencies
# -----------------------------------------------------------------------------

log "Resolving Swift Package Manager dependencies."

xcodebuild \
    -resolvePackageDependencies \
    -project "${PROJECT_PATH}" \
    -scheme "${SCHEME}"

# -----------------------------------------------------------------------------
# Test Arguments
# -----------------------------------------------------------------------------

TEST_ARGS=(
    -project "${PROJECT_PATH}"
    -scheme "${SCHEME}"
    -configuration "${CONFIGURATION}"
    -destination "${DESTINATION}"
    -derivedDataPath "${DERIVED_DATA}"
    -resultBundlePath "${RESULT_BUNDLE_PATH}"
    -enableCodeCoverage "${ENABLE_COVERAGE}"
    -parallel-testing-enabled "${PARALLEL_TESTING}"
)

if [[ -n "${TEST_PLAN}" ]]; then
    TEST_ARGS+=(
        -testPlan "${TEST_PLAN}"
    )
fi

if [[ -n "${ONLY_TESTING}" ]]; then
    TEST_ARGS+=(
        -only-testing:"${ONLY_TESTING}"
    )
fi

if [[ -n "${SKIP_TESTING}" ]]; then
    TEST_ARGS+=(
        -skip-testing:"${SKIP_TESTING}"
    )
fi

# -----------------------------------------------------------------------------
# Execute Tests
# -----------------------------------------------------------------------------

log "Running XCTest suite."

xcodebuild \
    "${TEST_ARGS[@]}" \
    test

# -----------------------------------------------------------------------------
# Result Validation
# -----------------------------------------------------------------------------

if [[ ! -d "${RESULT_BUNDLE_PATH}" ]]; then
    fail "Expected XCTest result bundle was not generated."
fi

log "XCTest result bundle generated."

# -----------------------------------------------------------------------------
# Coverage Report
# -----------------------------------------------------------------------------

if [[ "${ENABLE_COVERAGE}" == "true" ]]; then

    COVERAGE_DIR="${OUTPUT_DIR}/coverage"

    mkdir -p "${COVERAGE_DIR}"

    log "Generating coverage report."

    if xcrun xcresulttool get code-coverage \
        --path "${RESULT_BUNDLE_PATH}" \
        --format json \
        > "${COVERAGE_DIR}/coverage-${TIMESTAMP}.json"; then

        log "Coverage report generated."
    else
        log "WARNING: Coverage extraction was unavailable."
    fi
fi

# -----------------------------------------------------------------------------
# Test Summary
# -----------------------------------------------------------------------------

log "============================================================"
log "MEDORBITS TEST SUMMARY"
log "============================================================"
log "Project:       ${PROJECT_NAME}"
log "Configuration: ${CONFIGURATION}"
log "Scheme:        ${SCHEME}"
log "Destination:   ${DESTINATION}"
log "Result Bundle: ${RESULT_BUNDLE_PATH}"
log "Coverage:      ${ENABLE_COVERAGE}"
log "Log:           ${LOG_FILE}"
log "============================================================"

log "Test execution completed successfully."
