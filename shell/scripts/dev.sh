#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/dev.sh
# Version: 1.0.0
#
# Purpose:
#   Start and manage local development processes.
#
# Usage:
#   bash shell/scripts/dev.sh
#   bash shell/scripts/dev.sh --backend
#   bash shell/scripts/dev.sh --frontend
#   bash shell/scripts/dev.sh --check
#   bash shell/scripts/dev.sh --help
#
# Backend:  npm run dev
# Frontend: npm run dev:frontend
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

MODE="backend"

log()  { printf '[DEV] %s\n' "$*"; }
die()  { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
MedOrbits Development Launcher

Options:
  --backend     Start the Node.js backend (default).
  --frontend    Start the Vite frontend.
  --check       Validate development environment.
  --help        Display this help.

Examples:
  bash shell/scripts/dev.sh
  bash shell/scripts/dev.sh --backend
  bash shell/scripts/dev.sh --frontend
  bash shell/scripts/dev.sh --check

Run backend and frontend in separate terminals for full-stack development.
EOF
}

while (($#)); do
  case "$1" in
    --backend) MODE="backend" ;;
    --frontend) MODE="frontend" ;;
    --check) MODE="check" ;;
    --help|-h) usage; exit 0 ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

cd "$ROOT_DIR"

[[ -f package.json ]] || die "Root package.json not found."
[[ -d node_modules ]] || die "Dependencies missing. Run npm ci first."

command -v node >/dev/null 2>&1 || die "Node.js is not installed."
command -v npm >/dev/null 2>&1 || die "npm is not installed."

log "Repository: $ROOT_DIR"
log "Node.js: $(node --version)"
log "npm: $(npm --version)"

SCRIPT_NAME=""

case "$MODE" in
  backend)
    SCRIPT_NAME="dev"
    [[ -f server.js ]] || die "Root server.js not found."
    ;;
  frontend)
    SCRIPT_NAME="dev:frontend"
    ;;
  check)
    log "Checking development scripts..."
    ;;
esac

node --input-type=module <<'NODE'
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

for (const script of ['dev', 'dev:frontend']) {
  if (!pkg.scripts?.[script]) {
    console.error(`[ERROR] Missing npm script: ${script}`);
    process.exitCode = 1;
  }
}

if (process.exitCode) process.exit(process.exitCode);

console.log('[DEV] Backend and frontend scripts verified.');
NODE

if [[ "$MODE" == "check" ]]; then
  log "Development environment checks passed."
  exit 0
fi

log "Starting $MODE development server..."
log "Press Ctrl+C to stop."

export NODE_ENV=development

case "$MODE" in
  backend)
    exec npm run dev
    ;;
  frontend)
    exec npm run dev:frontend
    ;;
  *)
    die "Unsupported development mode."
    ;;
esac
