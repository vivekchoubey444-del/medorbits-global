#!/usr/bin/env bash
set -Eeuo pipefail

# =============================================================================
# MEDORBITS GLOBAL
# SECURITY CONFIGURATION CHECKER LAUNCHER
# =============================================================================
#
# File: scripts/check-security.sh
# Runtime: Bash 4.0+
# Dependency: Node.js >= 20
#
# PURPOSE:
#   - Locate and execute the security configuration checker.
#   - Validate required files and runtime dependencies.
#   - Preserve command-line arguments.
#   - Provide actionable execution diagnostics.
#   - Propagate the checker exit status.
#
# USAGE:
#   ./scripts/check-security.sh
#   ./scripts/check-security.sh --strict
#   ./scripts/check-security.sh --json
#   ./scripts/check-security.sh --audit
#   ./scripts/check-security.sh --root .
#   ./scripts/check-security.sh --help
#
# EXIT CODES:
#   0 - Security checks passed.
#   1 - Security findings detected.
#   2 - Configuration or execution error.
#
# =============================================================================

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

readonly ROOT_DIR="$(
    cd -- "$SCRIPT_DIR/.." &&
    pwd -P
)"

readonly CHECKER="$SCRIPT_DIR/check-security.mjs"

log_info() {
    printf '[INFO] %s\n' "$*"
}

log_error() {
    printf '[ERROR] %s\n' "$*" >&2
}

fail() {
    local message="$1"
    local exit_code="${2:-2}"

    log_error "$message"
    exit "$exit_code"
}

validate_checker() {
    if [[ ! -e "$CHECKER" ]]; then
        fail "Security checker does not exist: $CHECKER"
    fi

    if [[ -L "$CHECKER" ]]; then
        fail "Security checker must not be a symbolic link: $CHECKER"
    fi

    if [[ ! -f "$CHECKER" || ! -r "$CHECKER" ]]; then
        fail "Security checker is not a readable regular file: $CHECKER"
    fi
}

validate_runtime() {
    if ! command -v node >/dev/null 2>&1; then
        fail "Node.js is not installed or is not available in PATH."
    fi

    local node_version
    node_version="$(node --version 2>/dev/null)" ||
        fail "Unable to determine the Node.js version."

    if [[ ! "$node_version" =~ ^v([0-9]+)\. ]]; then
        fail "Invalid Node.js version output: $node_version"
    fi

    local node_major="${BASH_REMATCH[1]}"

    if (( node_major < 20 )); then
        fail "Node.js >= 20 is required. Detected: $node_version"
    fi

    log_info "Node.js runtime: $node_version"
}

main() {
    validate_checker
    validate_runtime

    log_info "Starting MedOrbits security configuration checks."
    log_info "Repository: $ROOT_DIR"
    log_info "Checker: ${CHECKER##*/}"

    cd -- "$ROOT_DIR"

    exec node "$CHECKER" "$@"
}

main "$@"
