#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/setup.sh
# Version: 1.0.0
#
# Purpose:
#   Initialize and validate the MedOrbits development environment.
#
# Requirements:
#   Node.js >=22.19 (Node 22), Node 24, or Node >=26
#   npm >=10.9
#
# Usage:
#   bash shell/scripts/setup.sh
#   bash shell/scripts/setup.sh --skip-install
#   bash shell/scripts/setup.sh --database-check
#   bash shell/scripts/setup.sh --dry-run
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

SKIP_INSTALL=false
DATABASE_CHECK=false
DRY_RUN=false

log()  { printf '[SETUP] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
die()  { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
MedOrbits Environment Setup

Options:
  --skip-install     Skip npm dependency installation.
  --database-check   Check PostgreSQL connectivity.
  --dry-run          Preview setup without making changes.
  --help             Display help.

Examples:
  bash shell/scripts/setup.sh
  bash shell/scripts/setup.sh --skip-install
  bash shell/scripts/setup.sh --database-check
  bash shell/scripts/setup.sh --dry-run
EOF
}

while (($#)); do
  case "$1" in
    --skip-install) SKIP_INSTALL=true ;;
    --database-check) DATABASE_CHECK=true ;;
    --dry-run) DRY_RUN=true ;;
    --help|-h) usage; exit 0 ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

cd "$ROOT_DIR"

# ---------------------------------------------------------------------------
# 1. Repository validation
# ---------------------------------------------------------------------------

[[ -f package.json ]] || die "Root package.json not found."
[[ -f package-lock.json ]] || die "Root package-lock.json not found."

command -v node >/dev/null 2>&1 ||
  die "Node.js is not installed."

command -v npm >/dev/null 2>&1 ||
  die "npm is not installed."

log "Repository: $ROOT_DIR"
log "Node.js: $(node --version)"
log "npm: $(npm --version)"

# ---------------------------------------------------------------------------
# 2. Runtime compatibility
# ---------------------------------------------------------------------------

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

npm --version | node --input-type=module -e '
let value = "";
for await (const chunk of process.stdin) value += chunk;
const [major, minor] = value.trim().split(".").map(Number);

if (major < 10 || (major === 10 && minor < 9)) {
  console.error("[ERROR] npm >=10.9 is required.");
  process.exit(1);
}
'

# ---------------------------------------------------------------------------
# 3. Package and lockfile validation
# ---------------------------------------------------------------------------

node --input-type=module <<'NODE'
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));

if (!pkg.name || !pkg.version) {
  throw new Error('Package name or version is missing.');
}

if (lock.name && lock.name !== pkg.name) {
  throw new Error('Lockfile package name mismatch.');
}

if (lock.version && lock.version !== pkg.version) {
  throw new Error('Lockfile package version mismatch.');
}

if (!lock.lockfileVersion) {
  throw new Error('Invalid package-lock.json.');
}

console.log(`[SETUP] Package validated: ${pkg.name}@${pkg.version}`);
NODE

# ---------------------------------------------------------------------------
# 4. Environment configuration
# ---------------------------------------------------------------------------

if [[ ! -f "$ROOT_DIR/.env" ]]; then
  if [[ -f "$ROOT_DIR/.env.example" ]]; then
    if [[ "$DRY_RUN" == true ]]; then
      log "Would create .env from .env.example."
    else
      cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
      log "Created .env from .env.example."
      warn "Review .env and configure local secrets before starting."
    fi
  else
    warn ".env.example not found. No environment file created."
  fi
else
  log "Existing .env preserved."
fi

# ---------------------------------------------------------------------------
# 5. Dependency installation
# ---------------------------------------------------------------------------

if [[ "$SKIP_INSTALL" == true ]]; then
  log "Dependency installation skipped."
elif [[ "$DRY_RUN" == true ]]; then
  log "Would execute: npm ci"
else
  log "Installing dependencies using npm ci..."
  npm ci
  log "Dependencies installed successfully."
fi

# ---------------------------------------------------------------------------
# 6. Dependency verification
# ---------------------------------------------------------------------------

if [[ "$SKIP_INSTALL" == true && ! -d "$ROOT_DIR/node_modules" ]]; then
  warn "node_modules not found. Installation was skipped."
elif [[ "$DRY_RUN" == false && -d "$ROOT_DIR/node_modules" ]]; then
  log "Verifying installed dependencies..."
  npm ls --depth=0 || warn "Some dependencies are missing or unmet."
fi

# ---------------------------------------------------------------------------
# 7. Optional PostgreSQL connectivity
# ---------------------------------------------------------------------------

if [[ "$DATABASE_CHECK" == true ]]; then
  if [[ "$DRY_RUN" == true ]]; then
    log "Would check PostgreSQL connectivity."
  else
    command -v pg_isready >/dev/null 2>&1 ||
      die "pg_isready is required for database checks."

    pg_isready ||
      die "PostgreSQL is not accepting connections."

    if [[ -n "${DATABASE_URL:-}" ]]; then
      command -v psql >/dev/null 2>&1 ||
        die "psql is required to verify DATABASE_URL."

      psql "$DATABASE_URL" \
        --no-psqlrc \
        --set=ON_ERROR_STOP=1 \
        --quiet \
        --command="SELECT 1;" >/dev/null ||
        die "PostgreSQL authentication or database connection failed."
    elif [[ -n "${PGDATABASE:-}" ]]; then
      command -v psql >/dev/null 2>&1 ||
        die "psql is required for authenticated database checks."

      psql --no-psqlrc \
        --set=ON_ERROR_STOP=1 \
        --quiet \
        --command="SELECT 1;" >/dev/null ||
        die "PostgreSQL database connection failed."
    else
      warn "Server readiness checked; no database name supplied for authentication."
    fi

    log "PostgreSQL connectivity check completed."
  fi
fi

# ---------------------------------------------------------------------------
# 8. Completion
# ---------------------------------------------------------------------------

if [[ "$DRY_RUN" == true ]]; then
  log "Dry run completed. No setup changes were made."
else
  log "MedOrbits environment setup completed."
  log "Next: npm run dev"
fi
