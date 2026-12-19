#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: prepare-ios.sh
# Version: 3.2.2
# Purpose: Prepare and validate the iOS development environment
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="$IOS_ROOT/app"

log()  { printf '[INFO] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
fail() { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

trap 'fail "Preparation failed at line $LINENO."' ERR

# -----------------------------------------------------------------------------
# Validate environment
# -----------------------------------------------------------------------------

[[ "$(uname -s)" == "Darwin" ]] || fail "iOS preparation requires macOS."

command -v xcodebuild >/dev/null 2>&1 ||
    fail "Xcode command-line tools are not installed."

command -v swift >/dev/null 2>&1 ||
    fail "Swift is not available."

command -v node >/dev/null 2>&1 ||
    fail "Node.js is not installed."

command -v npm >/dev/null 2>&1 ||
    fail "npm is not installed."

[[ -d "$APP_DIR" ]] ||
    fail "iOS application directory not found: $APP_DIR"

[[ -d "$APP_DIR/MedOrbits.xcodeproj" ]] ||
    fail "MedOrbits.xcodeproj not found."

# -----------------------------------------------------------------------------
# Display toolchain information
# -----------------------------------------------------------------------------

log "MedOrbits iOS preparation started."
log "Xcode: $(xcodebuild -version | head -n 1)"
log "Swift: $(swift --version | head -n 1)"
log "Node: $(node --version)"
log "npm: $(npm --version)"

# -----------------------------------------------------------------------------
# Validate JavaScript project
# -----------------------------------------------------------------------------

PROJECT_ROOT="$(cd "$IOS_ROOT/../.." && pwd)"

if [[ -f "$PROJECT_ROOT/package.json" ]]; then
    log "JavaScript project manifest found."

    if [[ -f "$PROJECT_ROOT/package-lock.json" ]]; then
        log "Installing locked npm dependencies."
        npm --prefix "$PROJECT_ROOT" ci
    else
        warn "package-lock.json missing; skipping npm ci."
    fi
else
    warn "Root package.json not found; skipping npm dependency installation."
fi

# -----------------------------------------------------------------------------
# Capacitor synchronization
# -----------------------------------------------------------------------------

if [[ -f "$PROJECT_ROOT/node_modules/.bin/cap" ]]; then
    log "Synchronizing Capacitor iOS project."

    (
        cd "$PROJECT_ROOT"
        npx cap sync ios
    )
else
    warn "Capacitor CLI not found. Install project dependencies first."
fi

# -----------------------------------------------------------------------------
# Resolve Swift packages
# -----------------------------------------------------------------------------

log "Resolving Xcode package dependencies."

xcodebuild \
    -resolvePackageDependencies \
    -project "$APP_DIR/MedOrbits.xcodeproj" \
    -scheme MedOrbits

# -----------------------------------------------------------------------------
# Validate scripts
# -----------------------------------------------------------------------------

if [[ -d "$APP_DIR/scripts" ]]; then
    while IFS= read -r -d '' script; do
        bash -n "$script" || fail "Shell syntax error: $script"
    done < <(find "$APP_DIR/scripts" -maxdepth 1 -type f -name '*.sh' -print0)

    log "Application shell scripts passed syntax checks."
fi

# -----------------------------------------------------------------------------
# Completion
# -----------------------------------------------------------------------------

log "MedOrbits iOS preparation completed."
log "Project: $APP_DIR"
log "Next: run app/scripts/build.sh"

exit 0
