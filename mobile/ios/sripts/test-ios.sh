#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: test-ios.sh
# Version: 3.2.2
# Purpose: Execute iOS unit and UI tests
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="$IOS_ROOT/app"

PROJECT="$APP_DIR/MedOrbits.xcodeproj"
SCHEME="${SCHEME:-MedOrbits}"
CONFIGURATION="${CONFIGURATION:-Debug}"
DESTINATION="${DESTINATION:-platform=iOS Simulator,name=iPhone 17}"
OUTPUT_DIR="${OUTPUT_DIR:-$APP_DIR/build/test-results}"
RESULT_BUNDLE="$OUTPUT_DIR/MedOrbits-Tests.xcresult"

log()  { printf '[INFO] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
fail() { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

trap 'fail "iOS tests failed at line $LINENO."' ERR

# -----------------------------------------------------------------------------
# Validate environment
# -----------------------------------------------------------------------------

[[ "$(uname -s)" == "Darwin" ]] ||
    fail "iOS testing requires macOS."

command -v xcodebuild >/dev/null 2>&1 ||
    fail "Xcode is not installed."

command -v xcrun >/dev/null 2>&1 ||
    fail "Xcode command-line tools are unavailable."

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

log "Resolving Swift package dependencies."

xcodebuild \
    -resolvePackageDependencies \
    -project "$PROJECT" \
    -scheme "$SCHEME"

# -----------------------------------------------------------------------------
# Validate simulator
# -----------------------------------------------------------------------------

log "Checking simulator destination."

xcrun simctl list devices available >/dev/null

# -----------------------------------------------------------------------------
# Run tests
# -----------------------------------------------------------------------------

if [[ -d "$RESULT_BUNDLE" ]]; then
    rm -rf "$RESULT_BUNDLE"
fi

log "Running MedOrbits iOS tests."

xcodebuild \
    -project "$PROJECT" \
    -scheme "$SCHEME" \
    -configuration "$CONFIGURATION" \
    -destination "$DESTINATION" \
    -derivedDataPath "$OUTPUT_DIR/DerivedData" \
    -resultBundlePath "$RESULT_BUNDLE" \
    -parallel-testing-enabled NO \
    CODE_SIGNING_ALLOWED=NO \
    test

# -----------------------------------------------------------------------------
# Extract test summary
# -----------------------------------------------------------------------------

if [[ -d "$RESULT_BUNDLE" ]]; then
    log "Test result bundle: $RESULT_BUNDLE"

    if xcrun xcresulttool get test-results summary \
        --path "$RESULT_BUNDLE" \
        --format json \
        > "$OUTPUT_DIR/test-summary.json"; then
        log "Test summary generated."
    else
        warn "Could not export test summary."
    fi
fi

# -----------------------------------------------------------------------------
# Completion
# -----------------------------------------------------------------------------

log "MedOrbits iOS test workflow completed."
