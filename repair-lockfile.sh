
#!/usr/bin/env bash

# =============================================================================
# MedOrbits -- Root npm Lockfile Repair
# File: /repair-lockfile.sh
# Project version: 3.0.0
# Configuration revision: 2.0.0
#
# Purpose:
#   Safely regenerate and validate the root package-lock.json.
#
# Requirements:
#   Node.js >= 22
#   npm >= 10.8.2
#
# Safety:
#   - Does not commit or push changes.
#   - Does not execute npm lifecycle scripts.
#   - Preserves an existing lockfile backup.
#   - Does not automatically upgrade package dependencies.
# =============================================================================

set -Eeuo pipefail

IFS=$'\n\t'
umask 077

# -----------------------------------------------------------------------------
# 01. ERROR HANDLING
# -----------------------------------------------------------------------------

fail() {
    printf '\nERROR: %s\n' "$*" >&2
    exit 1
}

info() {
    printf '\n[MedOrbits] %s\n' "$*"
}

warn() {
    printf '\n[WARNING] %s\n' "$*" >&2
}

# -----------------------------------------------------------------------------
# 02. REQUIREMENTS
# -----------------------------------------------------------------------------

command -v node >/dev/null 2>&1 ||
    fail "Node.js is not installed or not on PATH."

command -v npm >/dev/null 2>&1 ||
    fail "npm is not installed or not on PATH."

command -v python3 >/dev/null 2>&1 ||
    fail "Python 3 is required for safe lockfile backup."

# -----------------------------------------------------------------------------
# 03. REPOSITORY ROOT
# -----------------------------------------------------------------------------

ROOT_DIR="$(pwd -P)"

[[ -f "$ROOT_DIR/package.json" ]] ||
    fail "package.json was not found. Run this script from the repository root."

cd "$ROOT_DIR"

[[ ! -L "$ROOT_DIR/package.json" ]] ||
    fail "Refusing to operate on a symbolic-link package.json."

# -----------------------------------------------------------------------------
# 04. NODE AND NPM VERSION CHECKS
# -----------------------------------------------------------------------------

NODE_VERSION="$(node -p 'process.versions.node')"
NPM_VERSION="$(npm --version)"

info "Node.js: $NODE_VERSION"
info "npm: $NPM_VERSION"

node -e '
const [major] = process.versions.node.split(".").map(Number);

if (major < 22) {
  console.error("Node.js 22 or later is required.");
  process.exit(1);
}
' || fail "Unsupported Node.js version."

node -e '
const version = process.argv[1].split(".").map(Number);
const minimum = [10, 8, 2];

for (let i = 0; i < minimum.length; i++) {
  if ((version[i] || 0) > minimum[i]) break;

  if ((version[i] || 0) < minimum[i]) {
    console.error("npm 10.8.2 or later is required.");
    process.exit(1);
  }
}
' "$NPM_VERSION" || fail "Unsupported npm version."

# -----------------------------------------------------------------------------
# 05. PACKAGE.JSON VALIDATION
# -----------------------------------------------------------------------------

info "Validating package.json."

node --input-type=commonjs <<'NODE'
const fs = require("node:fs");

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
  throw new Error("package.json must contain a JSON object.");
}

if (!pkg.name || typeof pkg.name !== "string") {
  throw new Error("package.json must contain a valid package name.");
}

if (!pkg.version || typeof pkg.version !== "string") {
  throw new Error("package.json must contain a version.");
}

if (pkg.engines?.node) {
  console.log(`Declared Node engine: ${pkg.engines.node}`);
}

if (pkg.packageManager) {
  console.log(`Package manager: ${pkg.packageManager}`);
}

console.log(`Package: ${pkg.name}`);
console.log(`Version: ${pkg.version}`);
NODE

# -----------------------------------------------------------------------------
# 06. EXISTING LOCKFILE BACKUP
# -----------------------------------------------------------------------------

BACKUP_DIR="$ROOT_DIR/.lockfile-backups"

mkdir -p "$BACKUP_DIR"

if [[ -f package-lock.json ]]; then
    TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

    BACKUP_FILE="$BACKUP_DIR/package-lock.$TIMESTAMP.json"

    python3 - "$BACKUP_FILE" <<'PY'
import os
import shutil
import sys

source = "package-lock.json"
destination = sys.argv[1]

shutil.copy2(source, destination)

with open(destination, "rb") as file:
    os.fsync(file.fileno())

print(f"Backup created: {destination}")
PY
else
    info "No existing package-lock.json found."
fi

# -----------------------------------------------------------------------------
# 07. LOCKFILE REGENERATION
# -----------------------------------------------------------------------------

info "Generating package-lock.json."

npm install \
    --package-lock-only \
    --ignore-scripts \
    --no-audit \
    --no-fund ||
    fail "npm failed to regenerate package-lock.json."

# -----------------------------------------------------------------------------
# 08. LOCKFILE VALIDATION
# -----------------------------------------------------------------------------

info "Validating package-lock.json."

node --input-type=commonjs <<'NODE'
const fs = require("node:fs");

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(
      `${file} is missing or invalid JSON: ${error.message}`
    );
  }
}

const pkg = readJson("package.json");
const lock = readJson("package-lock.json");

if (lock.lockfileVersion !== 3) {
  throw new Error(
    `Expected lockfileVersion 3; received ${lock.lockfileVersion}.`
  );
}

if (pkg.name !== lock.name) {
  throw new Error("Package name mismatch.");
}

if (pkg.version !== lock.version) {
  throw new Error("Package version mismatch.");
}

if (!lock.packages || !lock.packages[""]) {
  throw new Error('Missing packages[""] root metadata.');
}

const root = lock.packages[""];

if (root.name !== pkg.name || root.version !== pkg.version) {
  throw new Error("Root package metadata mismatch.");
}

for (const section of [
  "dependencies",
  "devDependencies",
  "optionalDependencies"
]) {
  const declared = pkg[section] || {};
  const locked = root[section] || {};

  for (const [name, version] of Object.entries(declared)) {
    if (locked[name] !== version) {
      throw new Error(
        `${section} mismatch for ${name}: ` +
        `package.json=${version}, lockfile=${locked[name] || "missing"}`
      );
    }

    if (!lock.packages[`node_modules/${name}`]) {
      throw new Error(
        `Missing lockfile package entry: ${name}`
      );
    }
  }
}

console.log("PASS: package metadata matches.");
console.log("PASS: dependency declarations match.");
console.log("PASS: lockfile version is compatible.");
NODE

# -----------------------------------------------------------------------------
# 09. NPM LOCKFILE CONSISTENCY CHECK
# -----------------------------------------------------------------------------

info "Checking npm lockfile installation consistency."

npm ci \
    --ignore-scripts \
    --dry-run \
    --no-audit \
    --no-fund ||
    fail "npm ci dry-run failed. Inspect package.json and package-lock.json."

# -----------------------------------------------------------------------------
# 10. FINAL SUMMARY
# -----------------------------------------------------------------------------

info "Lockfile repair completed successfully."

printf '\n%s\n' "Generated file:"
printf '%s\n' "  package-lock.json"

printf '\n%s\n' "Backup directory:"
printf '%s\n' "  .lockfile-backups/"

printf '\n%s\n' "Review changes:"
printf '%s\n' "  git status --short"
printf '%s\n' "  git diff -- package.json package-lock.json"

printf '\n%s\n' "If the changes are correct, commit manually:"
printf '%s\n' '  git add package.json package-lock.json'
printf '%s\n' '  git commit -m "fix: regenerate root npm lockfile"'
printf '%s\n' "  git push"

printf '\n%s\n' "MedOrbits lockfile repair finished."
