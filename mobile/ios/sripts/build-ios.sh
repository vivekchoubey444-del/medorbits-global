#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: build-ios.sh
# Version: 3.2.2
# Purpose: Build iOS application for simulator or device
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="$IOS_ROOT/app"

PROJECT="$APP_DIR/MedOrbits.xcodeproj"
SCHEME="${SCHEME:-MedOrbits}"
CONFIGURATION="${CONFIGURATION:-Debug}"
PLATFORM="${PLATFORM:-simulator}"
OUTPUT_DIR="${OUTPUT_DIR:-$APP_DIR/build}"
DERIVED_DATA="$OUTPUT_DIR/DerivedData"

log()  { printf '[INFO] %s\n' "$*"; }
fail() { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

trap 'fail "Build failed at line $LINENO."' ERR

# -----------------------------------------------------------------------------
# Validate environment
# -----------------------------------------------------------------------------

[[ "$(uname -s)" == "Darwin" ]] ||
    fail "iOS builds require macOS."

command -v xcodebuild >/dev/null 2>&1 ||
    fail "Xcode is not installed."

[[ -d "$PROJECT" ]] ||
    fail "Xcode project not found: $PROJECT"

case "$CONFIGURATION" in
    Debug|Staging|Release) ;;
    *) fail "Invalid configuration: $CONFIGURATION" ;;
esac

case "$PLATFORM" in
    simulator|device) ;;
    *) fail "PLATFORM must be simulator or device." ;;
esac

mkdir -p "$OUTPUT_DIR"

# -----------------------------------------------------------------------------
# Destination
# -----------------------------------------------------------------------------

if [[ "$PLATFORM" == "simulator" ]]; then
    DESTINATION="${DESTINATION:-generic/platform=iOS Simulator}"
else
    DESTINATION="${DESTINATION:-generic/platform=iOS}"
fi

# -----------------------------------------------------------------------------
# Resolve dependencies
# -----------------------------------------------------------------------------

log "Resolving Swift package dependencies."

xcodebuild \
    -resolvePackageDependencies \
    -project "$PROJECT" \
    -scheme "$SCHEME"

# -----------------------------------------------------------------------------
# Build
# -----------------------------------------------------------------------------

log "Building MedOrbits ($CONFIGURATION / $PLATFORM)."

xcodebuild \
    -project "$PROJECT" \
    -scheme "$SCHEME" \
    -configuration "$CONFIGURATION" \
    -destination "$DESTINATION" \
    -derivedDataPath "$DERIVED_DATA" \
    -skipPackagePluginValidation \
    CODE_SIGNING_ALLOWED=NO \
    build

# -----------------------------------------------------------------------------
# Verify output
# -----------------------------------------------------------------------------

APP_PATH="$DERIVED_DATA/Build/Products/${CONFIGURATION}-$( [[ "$PLATFORM" == "simulator" ]] && printf 'iphonesimulator' || printf 'iphoneos' )/MedOrbits.app"

if [[ -d "$APP_PATH" ]]; then
    log "Build artifact: $APP_PATH"
else
    log "Build command completed. Check Xcode build output for the artifact location."
fi

log "iOS build workflow completed."
