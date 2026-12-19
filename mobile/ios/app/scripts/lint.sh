#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: mobile/ios/app/scripts/lint.sh
# Version: 3.2.2
#
# Purpose:
#   - Validate Swift source files
#   - Run SwiftLint when installed
#   - Run Swift formatting checks when available
#   - Detect whitespace and conflict markers
#   - Validate basic iOS project structure
#
# Usage:
#   ./scripts/lint.sh
#   ./scripts/lint.sh --strict
#   ./scripts/lint.sh --fix
#
# Optional environment:
#   SWIFTLINT_CONFIG=.swiftlint.yml
#   SWIFT_FORMAT_CONFIG=.swift-format
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"

PROJECT_PATH="${IOS_ROOT}/MedOrbits.xcodeproj"
SOURCE_ROOT="${IOS_ROOT}/MedOrbits"

SWIFTLINT_CONFIG="${SWIFTLINT_CONFIG:-${IOS_ROOT}/.swiftlint.yml}"
SWIFT_FORMAT_CONFIG="${SWIFT_FORMAT_CONFIG:-${IOS_ROOT}/.swift-format}"

# -----------------------------------------------------------------------------
# Options
# -----------------------------------------------------------------------------

STRICT=false
FIX=false

for arg in "$@"; do
    case "${arg}" in
        --strict)
            STRICT=true
            ;;
        --fix)
            FIX=true
            ;;
        *)
            echo "ERROR: Unknown option: ${arg}" >&2
            echo "Usage: $0 [--strict] [--fix]" >&2
            exit 2
            ;;
    esac
done

# -----------------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------------

TIMESTAMP="$(date '+%Y%m%d-%H%M%S')"
LOG_DIR="${IOS_ROOT}/build/logs"

mkdir -p "${LOG_DIR}"

LOG_FILE="${LOG_DIR}/lint-${TIMESTAMP}.log"

exec > >(tee -a "${LOG_FILE}") 2>&1

ERRORS=0
WARNINGS=0

log() {
    printf '[%s] %s\n' "$(date '+%H:%M:%S')" "$*"
}

error() {
    log "ERROR: $*"
    ERRORS=$((ERRORS + 1))
}

warning() {
    log "WARNING: $*"
    WARNINGS=$((WARNINGS + 1))
}

# -----------------------------------------------------------------------------
# Required Files
# -----------------------------------------------------------------------------

log "Starting MedOrbits Swift lint checks."

if [[ ! -d "${PROJECT_PATH}" ]]; then
    error "Missing Xcode project: ${PROJECT_PATH}"
fi

if [[ ! -d "${SOURCE_ROOT}" ]]; then
    error "Missing Swift source directory: ${SOURCE_ROOT}"
fi

if [[ ! -f "${PROJECT_PATH}/project.pbxproj" ]]; then
    error "Missing project.pbxproj."
fi

if [[ "${ERRORS}" -gt 0 ]]; then
    log "Cannot continue because required project files are missing."
    exit 1
fi

# -----------------------------------------------------------------------------
# Swift Source Discovery
# -----------------------------------------------------------------------------

mapfile -d '' SWIFT_FILES < <(
    find "${SOURCE_ROOT}" \
        -type f \
        -name '*.swift' \
        -not -path '*/build/*' \
        -not -path '*/DerivedData/*' \
        -print0
)

if [[ "${#SWIFT_FILES[@]}" -eq 0 ]]; then
    warning "No Swift files found."
else
    log "Found ${#SWIFT_FILES[@]} Swift files."
fi

# -----------------------------------------------------------------------------
# SwiftLint
# -----------------------------------------------------------------------------

if command -v swiftlint >/dev/null 2>&1; then

    log "SwiftLint detected."

    SWIFTLINT_ARGS=()

    if [[ -f "${SWIFTLINT_CONFIG}" ]]; then
        SWIFTLINT_ARGS+=(
            --config
            "${SWIFTLINT_CONFIG}"
        )
    fi

    if [[ "${FIX}" == "true" ]]; then
        log "Running SwiftLint auto-correction."

        if ! swiftlint lint \
            --fix \
            "${SWIFTLINT_ARGS[@]}" \
            "${SOURCE_ROOT}"; then
            error "SwiftLint auto-correction failed."
        fi
    fi

    log "Running SwiftLint."

    if ! swiftlint lint \
        "${SWIFTLINT_ARGS[@]}" \
        --strict \
        "${SOURCE_ROOT}"; then

        error "SwiftLint reported violations."
    fi

else
    warning "SwiftLint is not installed."
    log "Install with: brew install swiftlint"

    if [[ "${STRICT}" == "true" ]]; then
        error "Strict mode requires SwiftLint."
    fi
fi

# -----------------------------------------------------------------------------
# Swift Format
# -----------------------------------------------------------------------------

if command -v swift-format >/dev/null 2>&1; then

    log "swift-format detected."

    FORMAT_ARGS=()

    if [[ -f "${SWIFT_FORMAT_CONFIG}" ]]; then
        FORMAT_ARGS+=(
            --configuration
            "${SWIFT_FORMAT_CONFIG}"
        )
    fi

    if [[ "${FIX}" == "true" ]]; then
        log "Applying Swift formatting."

        if ! swift-format format \
            --in-place \
            --recursive \
            "${FORMAT_ARGS[@]}" \
            "${SOURCE_ROOT}"; then

            error "Swift formatting failed."
        fi
    else
        log "Checking Swift formatting."

        if ! swift-format lint \
            --strict \
            --recursive \
            "${FORMAT_ARGS[@]}" \
            "${SOURCE_ROOT}"; then

            error "Swift formatting violations found."
        fi
    fi

else
    warning "swift-format is not installed."

    if [[ "${STRICT}" == "true" ]]; then
        error "Strict mode requires swift-format."
    fi
fi

# -----------------------------------------------------------------------------
# Whitespace Checks
# -----------------------------------------------------------------------------

log "Checking trailing whitespace."

while IFS= read -r -d '' file; do

    if grep -nE '[[:blank:]]+$' "${file}" >/dev/null 2>&1; then
        warning "Trailing whitespace detected: ${file}"
    fi

done < <(
    find "${SOURCE_ROOT}" \
        -type f \
        -name '*.swift' \
        -print0
)

# -----------------------------------------------------------------------------
# Merge Conflict Markers
# -----------------------------------------------------------------------------

log "Checking merge conflict markers."

while IFS= read -r -d '' file; do

    if grep -nE '^(<<<<<<< |=======|>>>>>>> )' "${file}" >/dev/null 2>&1; then
        error "Merge conflict marker found: ${file}"
    fi

done < <(
    find "${SOURCE_ROOT}" \
        -type f \
        -name '*.swift' \
        -print0
)

# -----------------------------------------------------------------------------
# Project Configuration Checks
# -----------------------------------------------------------------------------

log "Checking project configuration."

if ! grep -q 'IPHONEOS_DEPLOYMENT_TARGET' \
    "${PROJECT_PATH}/project.pbxproj"; then
    warning "iOS deployment target is not explicitly configured."
fi

if ! grep -q 'SWIFT_VERSION' \
    "${PROJECT_PATH}/project.pbxproj"; then
    warning "Swift version is not explicitly configured."
fi

if [[ ! -f "${SOURCE_ROOT}/Info.plist" ]]; then
    warning "Info.plist not found inside MedOrbits source directory."
fi

# -----------------------------------------------------------------------------
# Summary
# -----------------------------------------------------------------------------

log "============================================================"
log "MEDORBITS LINT SUMMARY"
log "============================================================"
log "Swift files: ${#SWIFT_FILES[@]}"
log "Errors:     ${ERRORS}"
log "Warnings:   ${WARNINGS}"
log "Strict:     ${STRICT}"
log "Auto-fix:   ${FIX}"
log "Log:        ${LOG_FILE}"
log "============================================================"

if [[ "${ERRORS}" -gt 0 ]]; then
    log "Lint failed."
    exit 1
fi

log "Lint completed successfully."
exit 0
