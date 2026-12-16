#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/install.sh
# Version: 1.0.0
#
# Purpose:
#   Install and validate project dependencies.
#
# Requirements:
#   Node.js >=22.19 (Node 22), Node 24, or Node >=26
#   npm >=10.9
#
# Usage:
#   bash shell/scripts/install.sh
#   bash shell/scripts/install.sh --ci
#   bash shell/scripts/install.sh --check
#   bash shell/scripts/install.sh --force
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

MODE="install"
OMIT=""
DRY_RUN=false

log()  { printf '[INSTALL] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
die()  { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
MedOrbits Dependency Installer

Options:
  --ci          Install using npm ci.
  --check       Validate runtime and package files only.
  --force       Pass --force to npm install.
  --omit-dev    Omit development dependencies.
  --dry-run     Preview the selected installation command.
  --help        Display help.

Default:
  npm install

CI mode:
  npm ci

Examples:
  bash shell/scripts/install.sh
  bash shell/scripts/install.sh --ci
  bash shell/scripts/install.sh --check
  bash shell/scripts/install.sh --omit-dev
EOF
}

while (($#)); do
  case "$1" in
    --ci) MODE="ci" ;;
    --check) MODE="check" ;;
    --force) MODE="force" ;;
    --omit-dev) OMIT="--omit=dev" ;;
    --dry-run) DRY_RUN=true ;;
    --help|-h) usage; exit 0 ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

cd "$ROOT_DIR"

[[ -f package.json ]] || die "Root package.json not found."
[[ -f package-lock.json ]] || die "package-lock.json not found."

command -v node >/dev/null 2>&1 || die "Node.js is not installed."
command -v npm >/dev/null 2>&1 || die "npm is not installed."

NODE_VERSION="$(node -p 'process.versions.node')"
NPM_VERSION="$(npm --version)"

log "Repository: $ROOT_DIR"
log "Node.js: $NODE_VERSION"
log "npm: $NPM_VERSION"

node --input-type=module <<'NODE'
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));

if (!pkg.name) {
  throw new Error('package.json is missing its package name.');
}

if (!pkg.engines?.node || !pkg.engines?.npm) {
  throw new Error('Node.js and npm engine requirements must be defined.');
}

if (lock.name && lock.name !== pkg.name) {
  throw new Error('package-lock.json name does not match package.json.');
}

if (lock.version && lock.version !== pkg.version) {
  throw new Error('package-lock.json version does not match package.json.');
}

if (!lock.lockfileVersion) {
  throw new Error('Invalid package-lock.json: lockfileVersion missing.');
}

console.log('[INSTALL] Package manifest and lockfile validated.');
NODE

log "Checking Node.js compatibility..."

node --input-type=module <<'NODE'
const [major, minor] = process.versions.node.split('.').map(Number);

const supported =
  (major === 22 && minor >= 19) ||
  major === 24 ||
  major >= 26;

if (!supported) {
  console.error('[ERROR] Unsupported Node.js version.');
  console.error('Required: Node 22.19+, Node 24, or Node 26+.');
  process.exit(1);
}
NODE

log "Checking npm compatibility..."

npm --version | node --input-type=module -e '
let value = "";
for await (const chunk of process.stdin) value += chunk;
const [major, minor] = value.trim().split(".").map(Number);
if (major < 10 || (major === 10 && minor < 9)) {
  console.error("[ERROR] npm >=10.9 is required.");
  process.exit(1);
}
'

if [[ "$MODE" == "check" ]]; then
  log "Environment and package checks passed."
  exit 0
fi

NPM_ARGS=()

case "$MODE" in
  ci)
    NPM_ARGS+=("ci")
    ;;
  force)
    NPM_ARGS+=("install" "--force")
    ;;
  install)
    NPM_ARGS+=("install")
    ;;
  *)
    die "Invalid installation mode."
    ;;
esac

if [[ -n "$OMIT" ]]; then
  NPM_ARGS+=("$OMIT")
fi

if [[ "$DRY_RUN" == true ]]; then
  printf '[INSTALL] Would execute: npm'
  printf ' %q' "${NPM_ARGS[@]}"
  printf '\n'
  exit 0
fi

log "Installing project dependencies..."
npm "${NPM_ARGS[@]}"

log "Dependency installation completed."
log "Installed dependency summary:"
npm ls --depth=0 || warn "Some dependencies may be optional or unmet."
