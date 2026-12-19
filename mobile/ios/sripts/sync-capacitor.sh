#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: sync-capacitor.sh
# Version: 3.2.2
# Purpose: Synchronize Capacitor web assets and native iOS dependencies
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PROJECT_ROOT="$(cd "$IOS_ROOT/../.." && pwd)"
APP_DIR="$IOS_ROOT/app"

log()  { printf '[INFO] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
fail() { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

trap 'fail "Capacitor synchronization failed at line $LINENO."' ERR

# -----------------------------------------------------------------------------
# Validate project
# -----------------------------------------------------------------------------

[[ -f "$PROJECT_ROOT/package.json" ]] ||
    fail "Root package.json not found: $PROJECT_ROOT"

[[ -d "$APP_DIR" ]] ||
    fail "iOS application directory not found: $APP_DIR"

command -v node >/dev/null 2>&1 ||
    fail "Node.js is required."

command -v npm >/dev/null 2>&1 ||
    fail "npm is required."

cd "$PROJECT_ROOT"

# -----------------------------------------------------------------------------
# Validate Capacitor installation
# -----------------------------------------------------------------------------

if [[ ! -x "$PROJECT_ROOT/node_modules/.bin/cap" ]]; then
    log "Installing project dependencies."

    if [[ -f "$PROJECT_ROOT/package-lock.json" ]]; then
        npm ci
    else
        npm install
    fi
fi

[[ -x "$PROJECT_ROOT/node_modules/.bin/cap" ]] ||
    fail "Capacitor CLI not found after dependency installation."

# -----------------------------------------------------------------------------
# Verify Capacitor packages
# -----------------------------------------------------------------------------

log "Checking Capacitor package versions."

npm ls @capacitor/core @capacitor/cli @capacitor/ios --depth=0 ||
    fail "Capacitor packages are missing or inconsistent."

# -----------------------------------------------------------------------------
# Synchronize iOS
# -----------------------------------------------------------------------------

log "Synchronizing Capacitor iOS platform."

npx cap sync ios

# -----------------------------------------------------------------------------
# Validate generated platform
# -----------------------------------------------------------------------------

[[ -d "$APP_DIR" ]] ||
    fail "iOS application directory is missing after synchronization."

if [[ -f "$APP_DIR/MedOrbits.xcodeproj/project.pbxproj" ]]; then
    log "MedOrbits Xcode project detected."
else
    warn "MedOrbits.xcodeproj not found. Verify capacitor.config and iOS platform setup."
fi

# -----------------------------------------------------------------------------
# Completion
# -----------------------------------------------------------------------------

log "Capacitor iOS synchronization completed."
log "Project: $PROJECT_ROOT"
log "iOS directory: $APP_DIR"

exit 0
