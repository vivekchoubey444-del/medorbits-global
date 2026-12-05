
#!/usr/bin/env bash

# =============================================================================
# MedOrbits -- Root npm Lockfile Repair
# File: /repair-lockfile.sh
# Project version: 3.0.0
# Configuration revision: 3.0.0
#
# Purpose:
#   Back up, regenerate and validate the root package-lock.json safely.
#
# Requirements:
#   Bash >= 4
#   Node.js >= 22
#   npm >= 10.8.2
#
# Safety:
#   - Never commits, pushes, resets or switches branches.
#   - Never intentionally modifies package.json.
#   - Does not execute npm lifecycle scripts.
#   - Does not install application packages into node_modules.
#   - Creates a verified backup outside the repository.
#   - Restores the original lockfile after a failed repair.
#   - Does not automatically apply security fixes.
#
# IMPORTANT:
#   Lockfile regeneration may resolve newer versions within declared ranges.
#   Always review the resulting Git diff before committing.
# =============================================================================

set -Eeuo pipefail

IFS=$'\n\t'
umask 077

# -----------------------------------------------------------------------------
# 01. CONSTANTS AND STATE
# -----------------------------------------------------------------------------

readonly SCRIPT_VERSION="3.0.0"
readonly MIN_NODE_MAJOR=22
readonly MIN_NPM_VERSION="10.8.2"

readonly PACKAGE_FILE="package.json"
readonly LOCKFILE="package-lock.json"

ROOT_DIR=""
BACKUP_DIR=""
BACKUP_FILE=""
LOCK_DIR=""

PACKAGE_SHA256=""
BACKUP_SHA256=""

ORIGINAL_LOCK_EXISTS=false
BACKUP_CREATED=false
REPAIR_SUCCEEDED=false
RESTORATION_ATTEMPTED=false
LOCK_ACQUIRED=false

# -----------------------------------------------------------------------------
# 02. LOGGING
# -----------------------------------------------------------------------------

info() {
    printf '\n[MedOrbits] %s\n' "$*"
}

warn() {
    printf '\n[WARNING] %s\n' "$*" >&2
}

fail() {
    printf '\n[ERROR] %s\n' "$*" >&2
    exit 1
}

# -----------------------------------------------------------------------------
# 03. REPOSITORY ROOT
# -----------------------------------------------------------------------------

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)" || fail "Cannot determine script directory."

ROOT_DIR="$SCRIPT_DIR"

cd -- "$ROOT_DIR" ||
    fail "Cannot enter repository root."

[[ -f "$PACKAGE_FILE" ]] ||
    fail "package.json is missing."

[[ ! -L "$PACKAGE_FILE" ]] ||
    fail "Refusing to use a symbolic-link package.json."

[[ -r "$PACKAGE_FILE" && -w "$ROOT_DIR" ]] ||
    fail "Insufficient repository permissions."

if [[ -L "$LOCKFILE" ]]; then
    fail "Refusing to use a symbolic-link package-lock.json."
fi

info "Repository: $ROOT_DIR"
info "Script version: $SCRIPT_VERSION"

# -----------------------------------------------------------------------------
# 04. TOOL REQUIREMENTS
# -----------------------------------------------------------------------------

command -v node >/dev/null 2>&1 ||
    fail "Node.js is not installed."

command -v npm >/dev/null 2>&1 ||
    fail "npm is not installed."

command -v flock >/dev/null 2>&1 ||
    warn "flock is unavailable. Concurrent execution protection is disabled."

# -----------------------------------------------------------------------------
# 05. NODE AND NPM VERSION VALIDATION
# -----------------------------------------------------------------------------

NODE_VERSION="$(node -p 'process.versions.node')" ||
    fail "Unable to determine Node.js version."

NPM_VERSION="$(npm --version)" ||
    fail "Unable to determine npm version."

info "Node.js: $NODE_VERSION"
info "npm: $NPM_VERSION"

node - "$MIN_NODE_MAJOR" <<'NODE' ||
const actual = Number(process.versions.node.split(".")[0]);
const required = Number(process.argv[2]);

if (!Number.isInteger(actual) || actual < required) {
    console.error(`Node.js ${required}+ is required.`);
    process.exit(1);
}
NODE
    fail "Unsupported Node.js version."

node - "$NPM_VERSION" "$MIN_NPM_VERSION" <<'NODE' ||
function parseVersion(value) {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);

    if (!match) {
        throw new Error(`Unsupported npm version format: ${value}`);
    }

    return match.slice(1).map(Number);
}

function compare(a, b) {
    for (let i = 0; i < 3; i++) {
        if (a[i] !== b[i]) {
            return a[i] - b[i];
        }
    }

    return 0;
}

const actual = parseVersion(process.argv[2]);
const required = parseVersion(process.argv[3]);

if (compare(actual, required) < 0) {
    console.error(`npm ${process.argv[3]}+ is required.`);
    process.exit(1);
}
NODE
    fail "Unsupported npm version."

# -----------------------------------------------------------------------------
# 06. PACKAGE MANIFEST VALIDATION
# -----------------------------------------------------------------------------

info "Validating package.json."

PACKAGE_SHA256="$(
    node --input-type=commonjs <<'NODE'
const fs = require("node:fs");
const crypto = require("node:crypto");

const content = fs.readFileSync("package.json");
const pkg = JSON.parse(content.toString("utf8"));

if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
    throw new Error("package.json must contain a JSON object.");
}

if (typeof pkg.name !== "string" || !pkg.name.trim()) {
    throw new Error("A valid package name is required.");
}

if (typeof pkg.version !== "string" || !pkg.version.trim()) {
    throw new Error("A valid package version is required.");
}

for (const section of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
    "peerDependenciesMeta"
]) {
    if (
        pkg[section] !== undefined &&
        (
            !pkg[section] ||
            typeof pkg[section] !== "object" ||
            Array.isArray(pkg[section])
        )
    ) {
        throw new Error(`${section} must be an object.`);
    }
}

console.error(`Package: ${pkg.name}`);
console.error(`Version: ${pkg.version}`);

if (pkg.engines?.node) {
    console.error(`Node requirement: ${pkg.engines.node}`);
}

if (pkg.packageManager) {
    console.error(`Package manager: ${pkg.packageManager}`);
}

console.log(
    crypto.createHash("sha256").update(content).digest("hex")
);
NODE
)" || fail "package.json validation failed."

# -----------------------------------------------------------------------------
# 07. CONCURRENT EXECUTION PROTECTION
# -----------------------------------------------------------------------------

if command -v flock >/dev/null 2>&1; then
    LOCK_FILE="${TMPDIR:-/tmp}/medorbits-lockfile-repair-${UID}.lock"

    exec 9>"$LOCK_FILE" ||
        fail "Unable to create repair lock."

    flock -n 9 ||
        fail "Another lockfile repair process is running."

    LOCK_ACQUIRED=true
else
    warn "Install flock to enable concurrent repair protection."
fi

# -----------------------------------------------------------------------------
# 08. BACKUP DIRECTORY
# -----------------------------------------------------------------------------

if [[ -n "${LOCKFILE_BACKUP_DIR:-}" ]]; then
    BACKUP_DIR="$LOCKFILE_BACKUP_DIR"

    if [[ "$BACKUP_DIR" != /* ]]; then
        BACKUP_DIR="$ROOT_DIR/$BACKUP_DIR"
    fi
else
    REPO_PARENT="$(dirname -- "$ROOT_DIR")"
    REPO_NAME="$(basename -- "$ROOT_DIR")"

    BACKUP_DIR="$REPO_PARENT/.${REPO_NAME}.lockfile-backups"
fi

mkdir -p -- "$BACKUP_DIR" ||
    fail "Unable to create backup directory."

BACKUP_DIR="$(
    cd -- "$BACKUP_DIR" &&
    pwd -P
)" || fail "Unable to resolve backup directory."

case "$BACKUP_DIR/" in
    "$ROOT_DIR/"*)
        fail "Backup directory must be outside the repository."
        ;;
esac

chmod 700 "$BACKUP_DIR" ||
    fail "Unable to secure backup directory."

# -----------------------------------------------------------------------------
# 09. BACKUP ORIGINAL LOCKFILE
# -----------------------------------------------------------------------------

TIMESTAMP="$(date -u '+%Y%m%dT%H%M%SZ')"

BACKUP_FILE="$BACKUP_DIR/package-lock.${TIMESTAMP}.$$.json"

if [[ -e "$LOCKFILE" ]]; then
    [[ -f "$LOCKFILE" ]] ||
        fail "Existing lockfile is not a regular file."

    ORIGINAL_LOCK_EXISTS=true

    info "Creating original lockfile backup."

    node --input-type=commonjs - "$LOCKFILE" "$BACKUP_FILE" <<'NODE'
const fs = require("node:fs");
const crypto = require("node:crypto");

const source = process.argv[2];
const destination = process.argv[3];

const content = fs.readFileSync(source);
const stat = fs.statSync(source);

const fd = fs.openSync(destination, "wx", stat.mode & 0o777);

try {
    fs.writeFileSync(fd, content);
    fs.fsyncSync(fd);
} finally {
    fs.closeSync(fd);
}

fs.chmodSync(destination, stat.mode & 0o777);

const copied = fs.readFileSync(destination);

if (!copied.equals(content)) {
    fs.unlinkSync(destination);
    throw new Error("Backup verification failed.");
}

console.log(
    crypto.createHash("sha256").update(copied).digest("hex")
);
NODE

    BACKUP_SHA256="$(
        node --input-type=commonjs - "$BACKUP_FILE" <<'NODE'
const fs = require("node:fs");
const crypto = require("node:crypto");

console.log(
    crypto.createHash("sha256")
        .update(fs.readFileSync(process.argv[2]))
        .digest("hex")
);
NODE
    )" || fail "Unable to calculate backup checksum."

    BACKUP_CREATED=true

    info "Original lockfile backup verified."
    info "Backup: $BACKUP_FILE"
    info "SHA-256: $BACKUP_SHA256"
else
    info "No existing package-lock.json found."
fi

# -----------------------------------------------------------------------------
# 10. FAILURE RECOVERY
# -----------------------------------------------------------------------------

restore_original_lockfile() {
    RESTORATION_ATTEMPTED=true

    if [[ "$ORIGINAL_LOCK_EXISTS" == true ]]; then
        [[ "$BACKUP_CREATED" == true && -f "$BACKUP_FILE" ]] ||
            {
                warn "Verified backup unavailable. Manual recovery required."
                return 1
            }

        info "Restoring original package-lock.json."

        node --input-type=commonjs - \
            "$BACKUP_FILE" "$LOCKFILE" "$BACKUP_SHA256" <<'NODE'
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const backup = process.argv[2];
const destination = process.argv[3];
const expectedHash = process.argv[4];

const content = fs.readFileSync(backup);

const actualHash = crypto.createHash("sha256")
    .update(content)
    .digest("hex");

if (actualHash !== expectedHash) {
    throw new Error("Backup checksum mismatch.");
}

const stat = fs.statSync(backup);

const temporary = path.join(
    path.dirname(destination),
    `.package-lock.restore.${process.pid}.tmp`
);

const fd = fs.openSync(temporary, "wx", stat.mode & 0o777);

try {
    fs.writeFileSync(fd, content);
    fs.fsyncSync(fd);
} finally {
    fs.closeSync(fd);
}

fs.chmodSync(temporary, stat.mode & 0o777);
fs.renameSync(temporary, destination);

const restored = fs.readFileSync(destination);

if (!restored.equals(content)) {
    throw new Error("Restored lockfile verification failed.");
}

console.log("Original lockfile restored and verified.");
NODE
    else
        info "Removing newly generated lockfile."

        rm -f -- "$LOCKFILE"
    fi
}

on_exit() {
    local status=$?

    trap - EXIT

    if [[ "$REPAIR_SUCCEEDED" != true &&
          "$RESTORATION_ATTEMPTED" != true ]]; then

        warn "Repair failed. Starting recovery."

        if ! restore_original_lockfile; then
            warn "Automatic recovery failed."
            warn "Inspect the verified backup manually."
            status=1
        fi
    fi

    exit "$status"
}

trap on_exit EXIT

# -----------------------------------------------------------------------------
# 11. LOCKFILE REGENERATION
# -----------------------------------------------------------------------------

info "Regenerating package-lock.json."

warn "npm may resolve newer versions within package.json ranges."

npm install \
    --package-lock-only \
    --package-lock=true \
    --ignore-scripts \
    --no-audit \
    --no-fund \
    --no-progress ||
    fail "npm lockfile regeneration failed."

# -----------------------------------------------------------------------------
# 12. PACKAGE MANIFEST INTEGRITY
# -----------------------------------------------------------------------------

info "Verifying package.json integrity."

CURRENT_PACKAGE_SHA256="$(
    node --input-type=commonjs -e '
        const fs = require("node:fs");
        const crypto = require("node:crypto");

        console.log(
            crypto.createHash("sha256")
                .update(fs.readFileSync("package.json"))
                .digest("hex")
        );
    '
)" || fail "Unable to verify package.json."

[[ "$CURRENT_PACKAGE_SHA256" == "$PACKAGE_SHA256" ]] ||
    fail "package.json changed during repair."

# -----------------------------------------------------------------------------
# 13. LOCKFILE STRUCTURAL VALIDATION
# -----------------------------------------------------------------------------

info "Validating package-lock.json structure."

node --input-type=commonjs <<'NODE'
const fs = require("node:fs");
const crypto = require("node:crypto");

function readJson(file) {
    try {
        return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
        throw new Error(
            `${file} is missing or invalid JSON: ${error.message}`
        );
    }
}

function stable(value) {
    if (Array.isArray(value)) {
        return value.map(stable);
    }

    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.keys(value)
                .sort()
                .map(key => [key, stable(value[key])])
        );
    }

    return value;
}

function equalJson(a, b) {
    return JSON.stringify(stable(a ?? {})) ===
        JSON.stringify(stable(b ?? {}));
}

const pkg = readJson("package.json");
const lock = readJson("package-lock.json");

if (lock.lockfileVersion !== 3) {
    throw new Error(
        `Expected lockfileVersion 3; received ${lock.lockfileVersion}.`
    );
}

if (!lock.packages || typeof lock.packages !== "object") {
    throw new Error('Missing lockfile "packages" object.');
}

const root = lock.packages[""];

if (!root || typeof root !== "object") {
    throw new Error('Missing lockfile root entry: packages[""].');
}

if (lock.name !== pkg.name || lock.version !== pkg.version) {
    throw new Error("Top-level package metadata mismatch.");
}

if (root.name !== pkg.name || root.version !== pkg.version) {
    throw new Error("Root package metadata mismatch.");
}

for (const section of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
    "peerDependenciesMeta"
]) {
    if (!equalJson(pkg[section], root[section])) {
        throw new Error(`Dependency metadata mismatch: ${section}.`);
    }
}

for (const section of ["engines", "os", "cpu"]) {
    if (
        pkg[section] !== undefined &&
        !equalJson(pkg[section], root[section])
    ) {
        throw new Error(`Package metadata mismatch: ${section}.`);
    }
}

for (const [entry, metadata] of Object.entries(lock.packages)) {
    if (!metadata || typeof metadata !== "object" ||
        Array.isArray(metadata)) {
        throw new Error(`Invalid package entry: ${entry}`);
    }

    if (
        metadata.integrity !== undefined &&
        typeof metadata.integrity !== "string"
    ) {
        throw new Error(`Invalid integrity metadata: ${entry}`);
    }

    if (
        metadata.resolved !== undefined &&
        typeof metadata.resolved !== "string"
    ) {
        throw new Error(`Invalid resolved URL metadata: ${entry}`);
    }
}

const hash = crypto.createHash("sha256")
    .update(fs.readFileSync("package-lock.json"))
    .digest("hex");

console.log("PASS: Valid JSON.");
console.log("PASS: Lockfile version 3.");
console.log("PASS: Package name and version match.");
console.log("PASS: Root dependency declarations match.");
console.log("PASS: Package entry metadata is valid.");
console.log(`SHA-256: ${hash}`);
NODE

# -----------------------------------------------------------------------------
# 14. NPM LOCKFILE VALIDATION
# -----------------------------------------------------------------------------

info "Running npm lockfile consistency check."

npm install \
    --package-lock-only \
    --package-lock=true \
    --ignore-scripts \
    --no-audit \
    --no-fund \
    --no-progress \
    --dry-run ||
    fail "npm lockfile consistency check failed."

# -----------------------------------------------------------------------------
# 15. FINAL PACKAGE MANIFEST INTEGRITY
# -----------------------------------------------------------------------------

FINAL_PACKAGE_SHA256="$(
    node --input-type=commonjs -e '
        const fs = require("node:fs");
        const crypto = require("node:crypto");

        console.log(
            crypto.createHash("sha256")
                .update(fs.readFileSync("package.json"))
                .digest("hex")
        );
    '
)" || fail "Final package.json verification failed."

[[ "$FINAL_PACKAGE_SHA256" == "$PACKAGE_SHA256" ]] ||
    fail "Final package.json integrity mismatch."

# -----------------------------------------------------------------------------
# 16. SUCCESS
# -----------------------------------------------------------------------------

REPAIR_SUCCEEDED=true

info "Lockfile repair completed successfully."

printf '\nGenerated file:\n'
printf '  %s/%s\n' "$ROOT_DIR" "$LOCKFILE"

if [[ "$BACKUP_CREATED" == true ]]; then
    printf '\nVerified backup:\n'
    printf '  %s\n' "$BACKUP_FILE"
    printf '  SHA-256: %s\n' "$BACKUP_SHA256"
fi

printf '\nReview changes manually:\n'
printf '  git status --short\n'
printf '  git diff -- package.json package-lock.json\n'

printf '\nRecommended follow-up checks:\n'
printf '  npm ci --ignore-scripts --no-audit --no-fund\n'
printf '  npm test\n'
printf '  npm audit\n'

printf '\nCommit manually after reviewing the changes:\n'
printf '  git add package-lock.json\n'
printf '  git commit -m "fix: regenerate root npm lockfile"\n'
printf '  git push\n'

printf '\nMedOrbits lockfile repair finished.\n'
