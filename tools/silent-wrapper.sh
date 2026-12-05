
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits -- Compatibility Entry Point
# File: tools/silent-wrapper.sh
# Version: 2.0.0
#
# Purpose:
#   Preserve the canonical wrapper name while delegating execution to:
#       tools/silent-wrapler.sh
#
# Requirements:
#   Bash 4+
#
# Safety:
#   - Does not modify repository files.
#   - Does not install dependencies.
#   - Does not execute downloaded code.
#   - Rejects missing, non-regular, or symlinked implementations.
#   - Preserves all command-line arguments exactly.
#   - Does not use eval or reconstruct command strings.
#   - Does not change the caller's working directory.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly VERSION="2.0.0"
readonly SCRIPT_NAME="silent-wrapper.sh"
readonly LEGACY_NAME="silent-wrapler.sh"

log_error() {
    printf '[%s] ERROR: %s\n' "$SCRIPT_NAME" "$*" >&2
}

usage() {
    cat <<'HELP'
MedOrbits silent-wrapper.sh

Usage:
  bash tools/silent-wrapper.sh [legacy arguments...]

Options:
  --help       Display wrapper help.
  --version    Display wrapper version.

All other arguments are passed unchanged to:
  tools/silent-wrapler.sh

Safety:
  The wrapper does not modify repository files or install dependencies.
  The legacy implementation must exist as a regular, readable,
  non-symlink file.
HELP
}

# ------------------------------------------------------------------------------
# Wrapper-only options
# ------------------------------------------------------------------------------

if (($# == 1)); then
    case "$1" in
        --help|-h)
            usage
            exit 0
            ;;
        --version)
            printf '%s %s\n' "$SCRIPT_NAME" "$VERSION"
            exit 0
            ;;
    esac
fi

# ------------------------------------------------------------------------------
# Resolve wrapper directory
# ------------------------------------------------------------------------------

if [[ -z "${BASH_SOURCE[0]:-}" ]]; then
    log_error "Cannot determine wrapper source path."
    exit 2
fi

SOURCE_PATH="${BASH_SOURCE[0]}"

if [[ "$SOURCE_PATH" != /* ]]; then
    SOURCE_PATH="${PWD}/${SOURCE_PATH}"
fi

SOURCE_DIR="$(dirname -- "$SOURCE_PATH")"

if [[ ! -d "$SOURCE_DIR" || -L "$SOURCE_DIR" ]]; then
    log_error "Wrapper directory is missing or unsafe."
    exit 2
fi

SCRIPT_DIR="$(
    cd -- "$SOURCE_DIR" &&
    pwd -P
)" || {
    log_error "Cannot resolve wrapper directory."
    exit 2
}

readonly SCRIPT_DIR

# ------------------------------------------------------------------------------
# Validate legacy implementation
# ------------------------------------------------------------------------------

readonly LEGACY="${SCRIPT_DIR}/${LEGACY_NAME}"

if [[ -L "$LEGACY" ]]; then
    log_error "Legacy implementation must not be a symbolic link."
    exit 2
fi

if [[ ! -e "$LEGACY" ]]; then
    log_error "Legacy implementation is missing."
    printf 'Expected: %s\n' "$LEGACY" >&2
    exit 2
fi

if [[ ! -f "$LEGACY" ]]; then
    log_error "Legacy implementation is not a regular file."
    exit 2
fi

if [[ ! -r "$LEGACY" ]]; then
    log_error "Legacy implementation is not readable."
    exit 2
fi

# Reject a path whose resolved destination differs from the expected file.
RESOLVED_LEGACY="$(
    cd -- "$SCRIPT_DIR" &&
    realpath -- "$LEGACY" 2>/dev/null
)" || {
    log_error "Cannot resolve legacy implementation."
    exit 2
}

if [[ "$RESOLVED_LEGACY" != "$LEGACY" ]]; then
    log_error "Legacy implementation resolves to an unexpected path."
    exit 2
fi

# ------------------------------------------------------------------------------
# Execute legacy implementation
# ------------------------------------------------------------------------------

if [[ "${VERBOSE:-0}" == "1" ]]; then
    printf '[%s] Delegating to legacy implementation.\n' "$SCRIPT_NAME" >&2
fi

exec bash -- "$LEGACY" "$@"
