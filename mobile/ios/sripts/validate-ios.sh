#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: validate-ios.sh
# Version: 3.2.2
# Purpose: Validate iOS project structure, configuration and scripts
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="$IOS_ROOT/app"

PROJECT="$APP_DIR/MedOrbits.xcodeproj"
PBXPROJ="$PROJECT/project.pbxproj"

ERRORS=0
WARNINGS=0

log()  { printf '[INFO] %s\n' "$*"; }
pass() { printf '[PASS] %s\n' "$*"; }
warn() { WARNINGS=$((WARNINGS + 1)); printf '[WARN] %s\n' "$*" >&2; }
fail() { ERRORS=$((ERRORS + 1)); printf '[FAIL] %s\n' "$*" >&2; }

# -----------------------------------------------------------------------------
# Required tools
# -----------------------------------------------------------------------------

for tool in xcodebuild swift node npm; do
    if command -v "$tool" >/dev/null 2>&1; then
        pass "$tool available"
    else
        fail "$tool not installed"
    fi
done

# -----------------------------------------------------------------------------
# Project structure
# -----------------------------------------------------------------------------

for path in \
    "$PROJECT" \
    "$PBXPROJ" \
    "$APP_DIR/README.md" \
    "$APP_DIR/.gitignore" \
    "$APP_DIR/.swiftlint.yml" \
    "$APP_DIR/SupportingFiles/PrivacyInfo.xcprivacy" \
    "$APP_DIR/scripts/build.sh" \
    "$APP_DIR/scripts/test.sh" \
    "$APP_DIR/scripts/archive.sh" \
    "$APP_DIR/scripts/lint.sh"
do
    if [[ -e "$path" ]]; then
        pass "Found ${path#"$IOS_ROOT/"}"
    else
        fail "Missing ${path#"$IOS_ROOT/"}"
    fi
done

# -----------------------------------------------------------------------------
# Xcode project checks
# -----------------------------------------------------------------------------

if [[ -f "$PBXPROJ" ]] && command -v xcodebuild >/dev/null 2>&1; then
    if xcodebuild -list -project "$PROJECT" >/dev/null 2>&1; then
        pass "Xcode project is readable"
    else
        fail "Xcode project could not be listed"
    fi

    if grep -q 'PRODUCT_BUNDLE_IDENTIFIER' "$PBXPROJ"; then
        pass "Bundle identifier build setting found"
    else
        fail "Bundle identifier setting missing"
    fi
fi

# -----------------------------------------------------------------------------
# Configuration checks
# -----------------------------------------------------------------------------

for config in Debug Staging Release; do
    if [[ -f "$APP_DIR/$config.xcconfig" ]]; then
        pass "$config.xcconfig found"
    else
        warn "$config.xcconfig missing"
    fi
done

if [[ -f "$APP_DIR/Secrets.example.xcconfig" ]]; then
    pass "Secrets template found"
else
    warn "Secrets.example.xcconfig missing"
fi

# -----------------------------------------------------------------------------
# Privacy manifest validation
# -----------------------------------------------------------------------------

PRIVACY_MANIFEST="$APP_DIR/SupportingFiles/PrivacyInfo.xcprivacy"

if [[ -f "$PRIVACY_MANIFEST" ]]; then
    if plutil -lint "$PRIVACY_MANIFEST" >/dev/null 2>&1; then
        pass "Privacy manifest is valid plist"
    else
        fail "Privacy manifest is invalid"
    fi
fi

# -----------------------------------------------------------------------------
# Shell script syntax
# -----------------------------------------------------------------------------

log "Checking shell script syntax."

while IFS= read -r -d '' script; do
    if bash -n "$script"; then
        pass "Syntax: ${script#"$IOS_ROOT/"}"
    else
        fail "Syntax error: $script"
    fi
done < <(find "$IOS_ROOT/scripts" "$APP_DIR/scripts" \
    -maxdepth 1 -type f -name '*.sh' -print0 2>/dev/null)

# -----------------------------------------------------------------------------
# SwiftLint
# -----------------------------------------------------------------------------

if command -v swiftlint >/dev/null 2>&1; then
    log "Running SwiftLint."

    if swiftlint lint --config "$APP_DIR/.swiftlint.yml" \
        --strict "$APP_DIR/MedOrbits"; then
        pass "SwiftLint completed"
    else
        fail "SwiftLint reported violations"
    fi
else
    warn "SwiftLint is not installed; lint skipped"
fi

# -----------------------------------------------------------------------------
# Summary
# -----------------------------------------------------------------------------

printf '\n========================================\n'
printf ' MEDORBITS iOS VALIDATION SUMMARY\n'
printf '========================================\n'
printf 'Errors:   %s\n' "$ERRORS"
printf 'Warnings: %s\n' "$WARNINGS"

if [[ "$ERRORS" -gt 0 ]]; then
    printf 'Result: FAILED\n'
    exit 1
fi

printf 'Result: PASSED WITH %s WARNING(S)\n' "$WARNINGS"
exit 0
