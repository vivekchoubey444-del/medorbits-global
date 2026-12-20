#!/usr/bin/env bash
#
# =============================================================================
# MEDORBITS GLOBAL - DOCUMENTATION BUILD ORCHESTRATOR
# =============================================================================
#
# File: scripts/build-docs.sh
# Version: 2.0.0
# Policy: MO-DOCS-BUILD-001
# Runtime: Bash 4+
# Dependencies: Node.js and npm
#
# PURPOSE
#   - Locate the repository root automatically.
#   - Validate the root package.json.
#   - Detect an available documentation build script.
#   - Support multiple documentation script naming conventions.
#   - Execute the selected npm script from the repository root.
#   - Forward additional command-line arguments.
#   - Provide clear CI-compatible error messages.
#   - Preserve the npm process exit code.
#
# SCRIPT PRIORITY
#   1. docs
#   2. docs:build
#   3. build:docs
#
# SECURITY
#   - Does not install dependencies.
#   - Does not modify package.json.
#   - Does not generate or modify lockfiles.
#   - Does not execute arbitrary scripts during detection.
#   - Does not use eval.
#   - Does not execute shell commands from package.json during detection.
#
# USAGE
#   bash scripts/build-docs.sh
#   bash scripts/build-docs.sh --strict
#   bash scripts/build-docs.sh --verbose
#
# =============================================================================

set -Eeuo pipefail

readonly SCRIPT_NAME="MedOrbits Documentation Build"
readonly SCRIPT_VERSION="2.0.0"

log() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARNING] %s\n' "$*" >&2
}

error() {
    printf '[ERROR] %s\n' "$*" >&2
}

die() {
    local message="$1"
    local exit_code="${2:-2}"

    error "$message"
    exit "$exit_code"
}

handle_error() {
    local exit_code="$1"
    local line_number="$2"

    error "Execution failed at line ${line_number} (exit code: ${exit_code})."
    exit "$exit_code"
}

trap 'handle_error "$?" "$LINENO"' ERR

trap '
    error "Documentation build interrupted."
    exit 130
' INT TERM

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
    pwd -P
)" || die "Unable to resolve script directory."

ROOT_DIR="$(
    cd -- "$SCRIPT_DIR/.."
    pwd -P
)" || die "Unable to resolve repository root."

PACKAGE_JSON="$ROOT_DIR/package.json"

printf '\n'
printf '%s\n' "============================================================"
printf '%s\n' "$SCRIPT_NAME"
printf '%s\n' "Version: $SCRIPT_VERSION"
printf '%s\n' "============================================================"

log "Repository: $ROOT_DIR"

# ---------------------------------------------------------------------------
# Validate repository configuration
# ---------------------------------------------------------------------------

[[ -d "$ROOT_DIR" ]] || die "Repository root does not exist."

[[ -f "$PACKAGE_JSON" ]] || die "Root package.json was not found."

[[ ! -L "$PACKAGE_JSON" ]] || die "Root package.json cannot be a symbolic link."

command -v node >/dev/null 2>&1 || die "Node.js is required but was not found."

command -v npm >/dev/null 2>&1 || die "npm is required but was not found."

NODE_VERSION="$(node --version)" || die "Unable to determine Node.js version."

NPM_VERSION="$(npm --version)" || die "Unable to determine npm version."

log "Node.js: $NODE_VERSION"
log "npm: $NPM_VERSION"

# ---------------------------------------------------------------------------
# Validate package.json and identify the documentation script
# ---------------------------------------------------------------------------

if ! SCRIPT_NAME_SELECTED="$(
    node - "$PACKAGE_JSON" <<'NODE'
'use strict';

const fs = require('node:fs');

const packagePath = process.argv[2];

const candidates = [
    'docs',
    'docs:build',
    'build:docs',
];

try {
    const raw = fs.readFileSync(packagePath, 'utf8');
    const packageData = JSON.parse(raw);

    if (
        !packageData ||
        typeof packageData !== 'object' ||
        Array.isArray(packageData)
    ) {
        throw new Error('package.json must contain a JSON object.');
    }

    const scripts = packageData.scripts || {};

    if (
        typeof scripts !== 'object' ||
        Array.isArray(scripts)
    ) {
        throw new Error('The scripts field must be a JSON object.');
    }

    for (const candidate of candidates) {
        if (
            Object.prototype.hasOwnProperty.call(scripts, candidate) &&
            typeof scripts[candidate] === 'string' &&
            scripts[candidate].trim().length > 0
        ) {
            process.stdout.write(candidate);
            process.exit(0);
        }
    }

    process.exit(1);

} catch (error) {
    process.stderr.write(
        `[ERROR] package.json validation failed: ${error.message}\n`
    );

    process.exit(2);
}
NODE
)"; then
    die "No valid documentation build script was found. Expected: docs, docs:build, or build:docs."
fi

[[ -n "$SCRIPT_NAME_SELECTED" ]] || die "Detected documentation script name is empty."

log "Selected npm script: $SCRIPT_NAME_SELECTED"

# ---------------------------------------------------------------------------
# Execute documentation build
# ---------------------------------------------------------------------------

cd -- "$ROOT_DIR" || die "Unable to enter repository root."

log "Starting documentation build..."

printf '\n'

npm run "$SCRIPT_NAME_SELECTED" -- "$@"

BUILD_EXIT_CODE=$?

printf '\n'

if [[ "$BUILD_EXIT_CODE" -ne 0 ]]; then
    die "Documentation build failed with exit code $BUILD_EXIT_CODE." "$BUILD_EXIT_CODE"
fi

# ---------------------------------------------------------------------------
# Completion
# ---------------------------------------------------------------------------

log "Documentation build completed successfully."

printf '%s\n' "============================================================"
printf '%s\n' "DOCUMENTATION BUILD SUCCESSFUL"
printf '%s\n' "============================================================"

exit 0
