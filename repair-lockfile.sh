
#!/usr/bin/env bash

# =============================================================================
# MedOrbits -- Root npm Lockfile Repair
# File: /repair-lockfile.sh
# Project version: 3.0.0
# Configuration revision: 2.1.0
#
# Purpose:
#   Safely regenerate, back up and validate the root package-lock.json.
#
# Requirements:
#   Bash 4+
#   Node.js >= 22
#   npm >= 10.8.2
#
# Safety:
#   - Does not commit, push, reset or switch branches.
#   - Does not execute npm lifecycle scripts.
#   - Does not intentionally modify package.json.
#   - Creates a verified backup outside the repository.
#   - Restores the original lockfile if repair or validation fails.
#   - Does not install application packages into node_modules.
#   - Does not use npm audit or automatically apply security fixes.
#
# IMPORTANT:
#   Regenerating a lockfile can resolve newer versions within the
#   version ranges declared in package.json.
#   Review the resulting lockfile diff before committing.
# =============================================================================

set -Eeuo pipefail

IFS=$'\n\t'
umask 077

# -----------------------------------------------------------------------------
# 01. CONSTANTS AND STATE
# -----------------------------------------------------------------------------

readonly SCRIPT_VERSION="2.1.0"
readonly MIN_NODE_MAJOR=22
readonly MIN_NPM_VERSION="10.8.2"

readonly LOCKFILE="package-lock.json"
readonly PACKAGE_FILE="package.json"

ROOT_DIR=""
BACKUP_DIR=""
BACKUP_FILE=""
BACKUP_SHA256=""
PACKAGE_SHA256=""

ORIGINAL_LOCK_EXISTS=false
BACKUP_CREATED=false
REPAIR_SUCCEEDED=false
RESTORATION_ATTEMPTED=false

# -----------------------------------------------------------------------------
# 02. LOGGING AND ERROR HANDLING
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
)" || fail "Unable to determine script directory."

ROOT_DIR="$SCRIPT_DIR"

cd -- "$ROOT_DIR" ||
    fail "Unable to enter repository root."

[[ -f "$PACKAGE_FILE" ]] ||
    fail "package.json was not found beside this script."

[[ ! -L "$PACKAGE_FILE" ]] ||
    fail "Refusing to operate on a symbolic-link package.json."

[[ -r "$PACKAGE_FILE" && -w "$ROOT_DIR" ]] ||
    fail "Repository files are not accessible for this operation."

if [[ -L "$LOCKFILE" ]]; then
    fail "Refusing to operate on a symbolic-link package-lock.json."
fi

info "Repository: $ROOT_DIR"
info "Script version: $SCRIPT_VERSION"

# -----------------------------------------------------------------------------
# 04. REQUIREMENTS
# -----------------------------------------------------------------------------

command -v node >/dev/null 2>&1 ||
    fail "Node.js is not installed or not on PATH."

command -v npm >/dev/null 2>&1 ||
    fail "npm is not installed or not on PATH."

command -v git >/dev/null 2>&1 ||
    warn "Git is unavailable. Git status and diff commands will not be available."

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
const major = Number(process.versions.node.split(".")[0]);
const minimum = Number(process.argv[2]);

if (!Number.isInteger(major) || major < minimum) {
    console.error(`Node.js ${minimum} or later is required.`);
    process.exit(1);
}
NODE
    fail "Unsupported Node.js version."

node - "$NPM_VERSION" "$MIN_NPM_VERSION" <<'NODE' ||
function parseVersion(value) {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(value);

    if (!match) {
        throw new Error(`Invalid semantic version: ${value}`);
    }

    return match.slice(1).map(Number);
}

function compareVersions(a, b) {
    for (let i = 0; i < 3; i++) {
        if (a[i] > b[i]) return 1;
        if (a[i] < b[i]) return -1;
    }

    return 0;
}

const actual = parseVersion(process.argv[2]);
const minimum = parseVersion(process.argv[3]);

if (compareVersions(actual, minimum) < 0) {
    console.error(`npm ${process.argv[3]} or later is required.`);
    process.exit(1);
}
NODE
    fail "Unsupported npm version."

# -----------------------------------------------------------------------------
# 06. PACKAGE MANIFEST VALIDATION
# -----------------------------------------------------------------------------

info "Validating package.json."

PACKAGE_SHA256="$(
    node --input-type=commonjs -e '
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
            "peerDependencies"
        ]) {
            if (
                pkg[section] !== undefined &&
                (
                    !pkg[section] ||
                    typeof pkg[section] !== "object" ||
                    Array.isArray(pkg[section])
                )
            ) {
                throw new Error(`${section} must be a JSON object.`);
            }
        }

        console.log(
            crypto.createHash("sha256").update(content).digest("hex")
        );

        console.error(`Package: ${pkg.name}`);
        console.error(`Version: ${pkg.version}`);

        if (pkg.engines?.node) {
            console.error(`Declared Node engine: ${pkg.engines.node}`);
        }

        if (pkg.packageManager) {
            console.error(`Package manager: ${pkg.packageManager}`);
        }
    '
)" || fail "package.json validation failed."

# -----------------------------------------------------------------------------
# 07. BACKUP DIRECTORY
# -----------------------------------------------------------------------------

# Default backup location is outside the repository.
# Override with LOCKFILE_BACKUP_DIR if required.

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
    fail "Unable to secure backup directory permissions."

# -----------------------------------------------------------------------------
# 08. ORIGINAL LOCKFILE BACKUP
# -----------------------------------------------------------------------------

TIMESTAMP="$(date -u '+%Y%m%dT%H%M%SZ')"

BACKUP_FILE="$BACKUP_DIR/package-lock.${TIMESTAMP}.$$.json"

if [[ -e "$LOCKFILE" ]]; then
    [[ -f "$LOCKFILE" ]] ||
        fail "Existing package-lock.json is not a regular file."

    ORIGINAL_LOCK_EXISTS=true

    info "Backing up existing package-lock.json."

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

const backup = fs.readFileSync(destination);

if (!backup.equals(content)) {
    fs.unlinkSync(destination);
    throw new Error("Backup verification failed.");
}

const hash = crypto.createHash("sha256").update(backup).digest("hex");

console.log(hash);
NODE
    BACKUP_SHA256="$(node --input-type=commonjs -e '
        const fs = require("node:fs");
        const crypto = require("node:crypto");

        const file = process.argv[1];

        console.log(
            crypto.createHash("sha256")
                .update(fs.readFileSync(file))
                .digest("hex")
        );
    ' "$BACKUP_FILE")" ||
        fail "Unable to calculate backup checksum."

    BACKUP_CREATED=true

    info "Backup verified."
    info "Backup: $BACKUP_FILE"
    info "SHA-256: $BACKUP_SHA256"
else
    info "No existing package-lock.json found."
fi

# -----------------------------------------------------------------------------
# 09. FAILURE RECOVERY
# -----------------------------------------------------------------------------

restore_original_lockfile() {
    RESTORATION_ATTEMPTED=true

    if [[ "$ORIGINAL_LOCK_EXISTS" == true ]]; then
        [[ "$BACKUP_CREATED" == true && -f "$BACKUP_FILE" ]] ||
            {
                warn "Original backup is unavailable. Manual recovery is required."
                return 1
            }

        info "Restoring original package-lock.json."

        node --input-type=commonjs - "$BACKUP_FILE" "$LOCKFILE" "$BACKUP_SHA256" <<'NODE'
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const backup = process.argv[2];
const destination = process.argv[3];
const expectedHash = process.argv[4];

const content = fs.readFileSync(backup);
const actualHash = crypto.createHash("sha256").update(content).digest("hex");

if (actualHash !== expectedHash) {
    throw new Error("Backup checksum mismatch. Refusing restoration.");
}

const backupStat = fs.statSync(backup);
const temporary = path.join(
    path.dirname(destination),
    `.package-lock.restore.${process.pid}.tmp`
);

const fd = fs.openSync(temporary, "wx", backupStat.mode & 0o777);

try {
    fs.writeFileSync(fd, content);
    fs.fsyncSync(fd);
} finally {
    fs.closeSync(fd);
}

fs.chmodSync(temporary, backupStat.mode & 0o777);
fs.renameSync(temporary, destination);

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

    if [[ "$REPAIR_SUCCEEDED" != true && "$RESTORATION_ATTEMPTED" != true ]]; then
        warn "Repair did not complete successfully."

        if ! restore_original_lockfile; then
            warn "Automatic recovery failed. Inspect the backup manually."
            status=1
        fi
    fi

    exit "$status"
}

trap on_exit EXIT

# -----------------------------------------------------------------------------
# 10. LOCKFILE REGENERATION
# -----------------------------------------------------------------------------

info "Regenerating package-lock.json."

warn "npm may resolve newer versions permitted by package.json ranges."

npm install \
    --package-lock-only \
    --package-lock=true \
    --ignore-scripts \
    --no-audit \
    --no-fund \
    --no-progress ||
    fail "npm failed to regenerate package-lock.json."

# -----------------------------------------------------------------------------
# 11. MANIFEST INTEGRITY CHECK
# -----------------------------------------------------------------------------

info "Checking that package.json was not modified."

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
    fail "package.json changed during lockfile regeneration."

# -----------------------------------------------------------------------------
# 12. LOCKFILE STRUCTURAL VALIDATION
# -----------------------------------------------------------------------------

info "Validating package-lock.json."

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

function equalJson(a, b) {
    return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

const pkg = readJson("package.json");
const lock = readJson("package-lock.json");

if (lock.lockfileVersion !== 3) {
    throw new Error(
        `Expected lockfileVersion 3; received ${lock.lockfileVersion}.`
    );
}

if (!lock.packages || typeof lock.packages !== "object") {
    throw new Error('Missing or invalid lockfile "packages" object.');
}

const root = lock.packages[""];

if (!root || typeof root !== "object") {
    throw new Error('Missing lockfile root entry: packages[""].');
}

if (lock.name !== pkg.name || lock.version !== pkg.version) {
    throw new Error("Lockfile top-level package metadata mismatch.");
}

if (root.name !== pkg.name || root.version !== pkg.version) {
    throw new Error("Lockfile root package metadata mismatch.");
}

for (const section of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
    "peerDependenciesMeta"
]) {
    if (!equalJson(pkg[section], root[section])) {
        throw new Error(
            `Lockfile root metadata does not match package.json: ${section}.`
        );
    }
}

for (const section of ["engines", "os", "cpu"]) {
    if (
        pkg[section] !== undefined &&
        !equalJson(pkg[section], root[section])
    ) {
        throw new Error(`Lockfile root metadata mismatch: ${section}.`);
    }
}

for (const [entry, metadata] of Object.entries(lock.packages)) {
    if (!metadata || typeof metadata !== "object") {
        throw new Error(`Invalid lockfile package entry: ${entry}`);
    }

    if (entry !== "" && metadata.link === true && !metadata.resolved) {
        throw new Error(`Linked package has no resolved target: ${entry}`);
    }

    if (
        entry !== "" &&
        metadata.integrity !== undefined &&
        typeof metadata.integrity !== "string"
    ) {
        throw new Error(`Invalid integrity metadata: ${entry}`);
    }
}

const hash = crypto.createHash("sha256")
    .update(fs.readFileSync("package-lock.json"))
    .digest("hex");

console.log("PASS: package-lock.json is valid JSON.");
console.log("PASS: lockfileVersion is 3.");
console.log("PASS: package metadata matches.");
console.log("PASS: root dependency declarations match.");
console.log("PASS: package entries have valid metadata.");
console.log(`SHA-256: ${hash}`);
NODE

# -----------------------------------------------------------------------------
# 13. NPM LOCKFILE VALIDATION
# -----------------------------------------------------------------------------

info "Checking npm lockfile consistency."

npm install \
    --package-lock-only \
    --package-lock=true \
    --ignore-scripts \
    --no-audit \
    --no-fund \
    --no-progress \
    --dry-run ||
    fail "npm lockfile validation dry-run failed."

# -----------------------------------------------------------------------------
# 14. FINAL MANIFEST INTEGRITY CHECK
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
)" || fail "Unable to perform final package.json verification."

[[ "$FINAL_PACKAGE_SHA256" == "$PACKAGE_SHA256" ]] ||
    fail "package.json integrity check failed."

# -----------------------------------------------------------------------------
# 15. SUCCESS
# -----------------------------------------------------------------------------

REPAIR_SUCCEEDED=true

info "Lockfile repair completed successfully."

printf '\n%s\n' "Generated file:"
printf '  %s/%s\n' "$ROOT_DIR" "$LOCKFILE"

if [[ "$BACKUP_CREATED" == true ]]; then
    printf '\n%s\n' "Verified backup:"
    printf '  %s\n' "$BACKUP_FILE"
    printf '  SHA-256: %s\n' "$BACKUP_SHA256"
fi

printf '\n%s\n' "Review changes:"
printf '%s\n' "  git status --short"
printf '%s\n' "  git diff -- package.json package-lock.json"

printf '\n%s\n' "Recommended follow-up:"
printf '%s\n' "  npm ci --ignore-scripts --no-audit --no-fund"
printf '%s\n' "  npm test"
printf '%s\n' "  npm audit"

printf '\n%s\n' "Commit manually only after reviewing the changes:"
printf '%s\n' '  git add package-lock.json'
printf '%s\n' '  git commit -m "fix: regenerate root npm lockfile"'
printf '%s\n' "  git push"

printf '\n%s\n' "MedOrbits lockfile repair finished."
