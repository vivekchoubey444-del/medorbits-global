#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/deploy.sh
# Version: 1.0.0
#
# Purpose:
#   Production validation, frontend/site builds and controlled deployment.
#
# Deployment:
#   Git-based deployment (e.g. Render auto-deploy).
#
# Usage:
#   bash shell/scripts/deploy.sh
#   bash shell/scripts/deploy.sh --check
#   bash shell/scripts/deploy.sh --build
#   bash shell/scripts/deploy.sh --deploy
#   bash shell/scripts/deploy.sh --deploy --dry-run
#
# Environment:
#   GIT_REMOTE       Git remote (default: origin)
#   DEPLOY_BRANCH    Deployment branch (default: main)
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

GIT_REMOTE="${GIT_REMOTE:-origin}"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-main}"

MODE="build"
DRY_RUN=false

log()  { printf '[DEPLOY] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
die()  { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
MedOrbits Production Deployment

Options:
  --check       Run environment and repository checks only.
  --build       Run production validation and builds (default).
  --deploy      Build and push the current commit to deployment branch.
  --dry-run     Preview deployment without pushing.
  --help        Display help.

Environment:
  GIT_REMOTE     Git remote name (default: origin).
  DEPLOY_BRANCH  Deployment branch (default: main).

Examples:
  bash shell/scripts/deploy.sh --check
  bash shell/scripts/deploy.sh --build
  bash shell/scripts/deploy.sh --deploy
  GIT_REMOTE=origin DEPLOY_BRANCH=main \
    bash shell/scripts/deploy.sh --deploy
EOF
}

while (($#)); do
  case "$1" in
    --check) MODE="check" ;;
    --build) MODE="build" ;;
    --deploy) MODE="deploy" ;;
    --dry-run) DRY_RUN=true ;;
    --help|-h) usage; exit 0 ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

cd "$ROOT_DIR"

[[ -f package.json ]] || die "Root package.json not found."
[[ -f package-lock.json ]] || die "package-lock.json not found."
[[ -f server.js ]] || die "Root server.js not found."

command -v node >/dev/null 2>&1 || die "Node.js is not installed."
command -v npm >/dev/null 2>&1 || die "npm is not installed."
command -v git >/dev/null 2>&1 || die "Git is not installed."

NODE_VERSION="$(node -p 'process.versions.node')"
NPM_VERSION="$(npm --version)"

log "Repository: $ROOT_DIR"
log "Node.js: $NODE_VERSION"
log "npm: $NPM_VERSION"

node --input-type=module <<'NODE'
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

const required = [
  'build:production',
  'build:frontend',
  'build:site:strict'
];

for (const name of required) {
  if (!pkg.scripts?.[name]) {
    console.error(`[ERROR] Missing npm script: ${name}`);
    process.exitCode = 1;
  }
}

if (process.exitCode) process.exit(process.exitCode);

console.log('[DEPLOY] Required production scripts verified.');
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
  console.error('Required: >=22.19 within Node 22, Node 24, or Node >=26.');
  process.exit(1);
}
NODE

log "Checking npm dependencies..."

[[ -d node_modules ]] || die "node_modules missing. Run npm ci first."

log "Checking Git repository..."

git rev-parse --is-inside-work-tree >/dev/null 2>&1 ||
  die "Not inside a Git repository."

if [[ "$MODE" == "check" ]]; then
  log "Pre-deployment checks passed."
  exit 0
fi

run_npm() {
  local script="$1"
  log "Running: npm run $script"
  npm run "$script"
}

log "Starting production validation..."

run_npm "build:production"
run_npm "build:frontend"
run_npm "build:site:strict"

log "Production build completed successfully."

if [[ "$MODE" != "deploy" ]]; then
  log "Build-only mode. No deployment was initiated."
  exit 0
fi

[[ -n "$GIT_REMOTE" ]] || die "GIT_REMOTE cannot be empty."
[[ -n "$DEPLOY_BRANCH" ]] || die "DEPLOY_BRANCH cannot be empty."

git remote get-url "$GIT_REMOTE" >/dev/null 2>&1 ||
  die "Git remote '$GIT_REMOTE' does not exist."

CURRENT_COMMIT="$(git rev-parse HEAD)"
CURRENT_BRANCH="$(git branch --show-current)"

[[ -n "$CURRENT_COMMIT" ]] || die "Unable to identify current commit."

if [[ -n "$(git status --porcelain)" ]]; then
  die "Working tree is not clean. Commit or stash changes before deployment."
fi

log "Deployment target: $GIT_REMOTE/$DEPLOY_BRANCH"
log "Commit: $CURRENT_COMMIT"
log "Current branch: ${CURRENT_BRANCH:-detached HEAD}"

if [[ "$DRY_RUN" == true ]]; then
  log "Dry run: deployment push skipped."
  exit 0
fi

log "Pushing current commit to deployment branch..."

git push "$GIT_REMOTE" "HEAD:refs/heads/$DEPLOY_BRANCH"

log "Deployment push completed."
log "If hosting uses Git-based auto-deployment, its deployment pipeline should now start."
