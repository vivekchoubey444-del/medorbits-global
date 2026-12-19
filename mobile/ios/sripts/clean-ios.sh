#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: clean-ios.sh
# Version: 3.2.2
# Purpose: Clean generated iOS build artifacts and caches
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
IOS_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="$IOS_ROOT/app"

OUTPUT_DIR="${OUTPUT_DIR:-$APP_DIR/build}"
DERIVED_DATA="${DERIVED_DATA:-$OUTPUT_DIR/DerivedData}"

log() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

remove_path() {
    local target="$1"

    if [[ -e "$target" ]]; then
        rm -rf -- "$target"
        log "Removed: $target"
    fi
}

# -----------------------------------------------------------------------------
# Safety validation
# -----------------------------------------------------------------------------

[[ "$OUTPUT_DIR" == "$APP_DIR/"* ]] ||
    { printf '[ERROR] Unsafe output directory.\n' >&2; exit 1; }

[[ "$DERIVED_DATA" == "$APP_DIR/"* ]] ||
    { printf '[ERROR] Unsafe DerivedData directory.\n' >&2; exit 1; }

log "Starting MedOrbits iOS cleanup."

# -----------------------------------------------------------------------------
# Clean application build artifacts
# -----------------------------------------------------------------------------

remove_path "$OUTPUT_DIR"
remove_path "$APP_DIR/build"
remove_path "$APP_DIR/Build"

# -----------------------------------------------------------------------------
# Clean Xcode-generated project artifacts
# -----------------------------------------------------------------------------

remove_path "$APP_DIR/DerivedData"

# -----------------------------------------------------------------------------
# Optional global DerivedData cleanup
# -----------------------------------------------------------------------------

if [[ "${CLEAN_GLOBAL_DERIVED_DATA:-false}" == "true" ]]; then
    GLOBAL_DERIVED_DATA="${HOME}/Library/Developer/Xcode/DerivedData"

    if [[ -d "$GLOBAL_DERIVED_DATA" ]]; then
        warn "Removing all Xcode DerivedData."
        rm -rf -- "$GLOBAL_DERIVED_DATA"
        log "Global DerivedData cleaned."
    fi
fi

# -----------------------------------------------------------------------------
# Optional Swift Package Manager cache cleanup
# -----------------------------------------------------------------------------

if [[ "${CLEAN_SPM_CACHE:-false}" == "true" ]]; then
    if command -v swift >/dev/null 2>&1; then
        log "Resetting Swift package caches."

        (
            cd "$APP_DIR"
            swift package reset
        ) || warn "Swift package reset skipped or unavailable."
    fi
fi

# -----------------------------------------------------------------------------
# Completion
# -----------------------------------------------------------------------------

log "MedOrbits iOS cleanup completed."
log "Project source files and signing configuration were preserved."

exit 0
