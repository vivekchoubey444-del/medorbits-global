#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: mobile/ios/app/scripts/build.sh
# Version: 3.2.2
#
# Purpose:
#   - Validate Xcode environment
#   - Resolve Swift Package Manager dependencies
#   - Build MedOrbits for iOS
#   - Support simulator and device destinations
#   - Generate build logs and derived data
#
# Usage:
#   ./scripts/build.sh
#   ./scripts/build.sh Debug
#   ./scripts/build.sh Staging simulator
#   ./scripts/build.sh Release device
#
# Environment:
#   SCHEME=MedOrbits
#   DESTINATION="generic/platform=iOS Simulator"
#   OUTPUT_DIR=/custom/build/path
#   CLEAN_BUILD=true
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

SCHEME="${SCHEME:-MedOrbits}"
OUTPUT_DIR="${OUTPUT_DIR:-${IOS_ROOT}/build}"
DERIVED_DATA="${OUTPUT_DIR}/DerivedData"
LOG_DIR="${OUTPUT_DIR}/logs"

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------

CONFIGURATION="${1:-Debug}"
TARGET="${2:-simulator}"

case "${CONFIGURATION}" in
    Debug|Staging|Release)
        ;;
    *)
        echo "ERROR: Invalid configuration: ${CONFIGURATION}" >&2
        echo "Allowed: Debug, Staging, Release" >&2
        exit 2
        ;;
esac

case "${TARGET}" in
    simulator)
        DESTINATION="${DESTINATION:-generic/platform=iOS Simulator}"
        ;;
    device)
        DESTINATION="${DESTINATION:-generic/platform=iOS}"
        ;;
    *)
        echo "ERROR: Invalid target: ${TARGET}" >&2
        echo "Allowed: simulator, device" >&2
        exit 2
        ;;
esac

CLEAN_BUILD="${CLEAN_BUILD:-false}"

# -----------------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------------

mkdir -p "${OUTPUT_DIR}" "${LOG_DIR}"

TIMESTAMP="$(date '+%Y%m%d-%H%M%S')"
LOG_FILE="${LOG_DIR}/build-${CONFIGURATION}-${TARGET}-${TIMESTAMP}.log"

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
    log "BUILD FAILED with exit code ${exit_code}."
    log "Log file: ${LOG_FILE}"
    exit "${exit_code}"
}

trap on_error ERR

# -----------------------------------------------------------------------------
# Environment Validation
# -----------------------------------------------------------------------------

log "Starting MedOrbits build."
log "Configuration: ${CONFIGURATION}"
log "Target: ${TARGET}"
log "Scheme: ${SCHEME}"

[[ -d "${PROJECT_PATH}" ]] ||
    fail "Xcode project not found: ${PROJECT_PATH}"

[[ -f "${PROJECT_PATH}/project.pbxproj" ]] ||
    fail "project.pbxproj not found."

command -v xcodebuild >/dev/null 2>&1 ||
    fail "xcodebuild is not installed."

command -v xcrun >/dev/null 2>&1 ||
    fail "xcrun is not available."

# -----------------------------------------------------------------------------
# Xcode Information
# -----------------------------------------------------------------------------

log "Xcode version:"
xcodebuild -version

log "Active developer directory:"
xcode-select -p

# -----------------------------------------------------------------------------
# Clean Build
# -----------------------------------------------------------------------------

if [[ "${CLEAN_BUILD}" == "true" ]]; then
    log "Cleaning previous build."

    xcodebuild \
        -project "${PROJECT_PATH}" \
        -scheme "${SCHEME}" \
        -configuration "${CONFIGURATION}" \
        clean
fi

# -----------------------------------------------------------------------------
# Resolve Dependencies
# -----------------------------------------------------------------------------

log "Resolving Swift Package Manager dependencies."

xcodebuild \
    -resolvePackageDependencies \
    -project "${PROJECT_PATH}" \
    -scheme "${SCHEME}"

# -----------------------------------------------------------------------------
# Build
# -----------------------------------------------------------------------------

log "Building ${PROJECT_NAME}."

xcodebuild \
    -project "${PROJECT_PATH}" \
    -scheme "${SCHEME}" \
    -configuration "${CONFIGURATION}" \
    -destination "${DESTINATION}" \
    -derivedDataPath "${DERIVED_DATA}" \
    -skipPackagePluginValidation \
    CODE_SIGNING_ALLOWED=NO \
    build

# -----------------------------------------------------------------------------
# Build Artifact
# -----------------------------------------------------------------------------

APP_PATH="${DERIVED_DATA}/Build/Products/${CONFIGURATION}-$( \
    [[ "${TARGET}" == "simulator" ]] && echo "iphonesimulator" || echo "iphoneos" \
)/${PROJECT_NAME}.app"

if [[ -d "${APP_PATH}" ]]; then
    log "Build artifact found: ${APP_PATH}"
else
    log "WARNING: Expected app artifact was not found at ${APP_PATH}."
    log "Check Xcode build output and target product settings."
fi

# -----------------------------------------------------------------------------
# Summary
# -----------------------------------------------------------------------------

log "============================================================"
log "MEDORBITS BUILD SUMMARY"
log "============================================================"
log "Project:       ${PROJECT_NAME}"
log "Configuration: ${CONFIGURATION}"
log "Target:        ${TARGET}"
log "Destination:   ${DESTINATION}"
log "Derived Data:  ${DERIVED_DATA}"
log "Log:           ${LOG_FILE}"
log "============================================================"

log "Build process completed."
