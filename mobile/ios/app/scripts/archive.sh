#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: mobile/ios/app/scripts/archive.sh
# Version: 3.2.2
#
# Purpose:
#   - Validate Xcode build environment
#   - Resolve Swift Package Manager dependencies
#   - Archive MedOrbits for iOS devices
#   - Export IPA when export options are provided
#   - Preserve build logs and archive artifacts
#
# Usage:
#   ./scripts/archive.sh
#   ./scripts/archive.sh Release
#   ./scripts/archive.sh Staging
#
# Optional environment:
#   EXPORT_OPTIONS_PLIST=/path/to/ExportOptions.plist
#   ARCHIVE_PATH=/path/to/MedOrbits.xcarchive
#   OUTPUT_DIR=/path/to/output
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
ARCHIVE_PATH="${ARCHIVE_PATH:-${OUTPUT_DIR}/${PROJECT_NAME}.xcarchive}"
LOG_DIR="${OUTPUT_DIR}/logs"

EXPORT_OPTIONS_PLIST="${EXPORT_OPTIONS_PLIST:-}"

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------

CONFIGURATION="${1:-Release}"

case "${CONFIGURATION}" in
    Debug|Staging|Release)
        ;;
    *)
        echo "ERROR: Unsupported configuration: ${CONFIGURATION}" >&2
        echo "Allowed: Debug, Staging, Release" >&2
        exit 2
        ;;
esac

# -----------------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------------

mkdir -p "${OUTPUT_DIR}" "${LOG_DIR}"

TIMESTAMP="$(date '+%Y%m%d-%H%M%S')"
LOG_FILE="${LOG_DIR}/archive-${CONFIGURATION}-${TIMESTAMP}.log"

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
    log "FAILED: Archive process exited with code ${exit_code}."
    log "Log file: ${LOG_FILE}"
    exit "${exit_code}"
}

trap on_error ERR

# -----------------------------------------------------------------------------
# Environment Validation
# -----------------------------------------------------------------------------

log "Starting MedOrbits archive process."
log "Configuration: ${CONFIGURATION}"
log "Project: ${PROJECT_PATH}"
log "Scheme: ${SCHEME}"

[[ -d "${PROJECT_PATH}" ]] ||
    fail "Xcode project not found: ${PROJECT_PATH}"

[[ -f "${PROJECT_PATH}/project.pbxproj" ]] ||
    fail "project.pbxproj not found."

command -v xcodebuild >/dev/null 2>&1 ||
    fail "xcodebuild is not installed or unavailable."

command -v xcrun >/dev/null 2>&1 ||
    fail "xcrun is not available."

# -----------------------------------------------------------------------------
# Xcode Validation
# -----------------------------------------------------------------------------

XCODE_VERSION="$(xcodebuild -version | tr '\n' ' ')"
log "Xcode: ${XCODE_VERSION}"

DEVELOPER_DIR="$(xcode-select -p)"
log "Developer directory: ${DEVELOPER_DIR}"

# -----------------------------------------------------------------------------
# Swift Package Manager
# -----------------------------------------------------------------------------

log "Resolving Swift Package Manager dependencies."

xcodebuild \
    -resolvePackageDependencies \
    -project "${PROJECT_PATH}" \
    -scheme "${SCHEME}"

# -----------------------------------------------------------------------------
# Archive Preparation
# -----------------------------------------------------------------------------

mkdir -p "$(dirname "${ARCHIVE_PATH}")"

if [[ -d "${ARCHIVE_PATH}" ]]; then
    log "Removing previous archive: ${ARCHIVE_PATH}"
    rm -rf "${ARCHIVE_PATH}"
fi

# -----------------------------------------------------------------------------
# Archive
# -----------------------------------------------------------------------------

log "Archiving ${PROJECT_NAME}."

xcodebuild \
    -project "${PROJECT_PATH}" \
    -scheme "${SCHEME}" \
    -configuration "${CONFIGURATION}" \
    -destination "generic/platform=iOS" \
    -archivePath "${ARCHIVE_PATH}" \
    -derivedDataPath "${OUTPUT_DIR}/DerivedData" \
    -skipPackagePluginValidation \
    CODE_SIGN_STYLE=Automatic \
    archive

[[ -d "${ARCHIVE_PATH}" ]] ||
    fail "Archive was not generated."

log "Archive completed successfully."
log "Archive path: ${ARCHIVE_PATH}"

# -----------------------------------------------------------------------------
# IPA Export
# -----------------------------------------------------------------------------

if [[ -n "${EXPORT_OPTIONS_PLIST}" ]]; then

    [[ -f "${EXPORT_OPTIONS_PLIST}" ]] ||
        fail "Export options plist not found: ${EXPORT_OPTIONS_PLIST}"

    EXPORT_DIR="${OUTPUT_DIR}/export"

    mkdir -p "${EXPORT_DIR}"

    log "Exporting IPA."

    xcodebuild \
        -exportArchive \
        -archivePath "${ARCHIVE_PATH}" \
        -exportOptionsPlist "${EXPORT_OPTIONS_PLIST}" \
        -exportPath "${EXPORT_DIR}"

    log "IPA export completed."
    log "Export directory: ${EXPORT_DIR}"

else
    log "IPA export skipped."
    log "Set EXPORT_OPTIONS_PLIST to export an IPA."
fi

# -----------------------------------------------------------------------------
# Summary
# -----------------------------------------------------------------------------

log "============================================================"
log "MEDORBITS ARCHIVE SUMMARY"
log "============================================================"
log "Project:       ${PROJECT_NAME}"
log "Configuration: ${CONFIGURATION}"
log "Scheme:        ${SCHEME}"
log "Archive:       ${ARCHIVE_PATH}"
log "Output:        ${OUTPUT_DIR}"
log "Log:           ${LOG_FILE}"
log "============================================================"

log "Archive process completed."
