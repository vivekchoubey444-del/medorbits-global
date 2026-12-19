#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: archive-ios.sh
# Version: 3.2.2
# Purpose: Create signed iOS application archives
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="$IOS_ROOT/app"

PROJECT="$APP_DIR/MedOrbits.xcodeproj"
SCHEME="${SCHEME:-MedOrbits}"
CONFIGURATION="${CONFIGURATION:-Release}"
OUTPUT_DIR="${OUTPUT_DIR:-$APP_DIR/build}"
ARCHIVE_PATH="$OUTPUT_DIR/MedOrbits-${CONFIGURATION}.xcarchive"

log()  { printf '[INFO] %s\n' "$*"; }
fail() { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

trap 'fail "Archive failed at line $LINENO."' ERR

# -----------------------------------------------------------------------------
# Validation
# -----------------------------------------------------------------------------

[[ "$(uname -s)" == "Darwin" ]] ||
    fail "Archiving requires macOS."

command -v xcodebuild >/dev/null 2>&1 ||
    fail "Xcode is not installed."

[[ -d "$PROJECT" ]] ||
    fail "Xcode project not found: $PROJECT"

case "$CONFIGURATION" in
    Debug|Staging|Release) ;;
    *) fail "Invalid configuration: $CONFIGURATION" ;;
esac

mkdir -p "$OUTPUT_DIR"

# -----------------------------------------------------------------------------
# Resolve dependencies
# -----------------------------------------------------------------------------

log "Resolving Swift Package Manager dependencies."

xcodebuild \
    -resolvePackageDependencies \
    -project "$PROJECT" \
    -scheme "$SCHEME"

# -----------------------------------------------------------------------------
# Archive
# -----------------------------------------------------------------------------

log "Creating $CONFIGURATION archive."

xcodebuild \
    -project "$PROJECT" \
    -scheme "$SCHEME" \
    -configuration "$CONFIGURATION" \
    -destination "generic/platform=iOS" \
    -archivePath "$ARCHIVE_PATH" \
    -derivedDataPath "$OUTPUT_DIR/DerivedData" \
    -skipPackagePluginValidation \
    CODE_SIGN_STYLE=Automatic \
    archive

[[ -d "$ARCHIVE_PATH" ]] ||
    fail "Archive was not created."

log "Archive created: $ARCHIVE_PATH"

# -----------------------------------------------------------------------------
# Optional IPA export
# -----------------------------------------------------------------------------

if [[ -n "${EXPORT_OPTIONS_PLIST:-}" ]]; then

    [[ -f "$EXPORT_OPTIONS_PLIST" ]] ||
        fail "Export options plist not found: $EXPORT_OPTIONS_PLIST"

    EXPORT_DIR="$OUTPUT_DIR/export"

    mkdir -p "$EXPORT_DIR"

    log "Exporting IPA."

    xcodebuild \
        -exportArchive \
        -archivePath "$ARCHIVE_PATH" \
        -exportPath "$EXPORT_DIR" \
        -exportOptionsPlist "$EXPORT_OPTIONS_PLIST"

    log "Export completed: $EXPORT_DIR"
else
    log "IPA export skipped. Set EXPORT_OPTIONS_PLIST to enable export."
fi

log "iOS archive workflow completed."
