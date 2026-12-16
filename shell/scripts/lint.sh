#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/lint.sh
# Version: 1.0.0
#
# Purpose:
#   JavaScript, TypeScript, Python and formatting quality checks.
#
# Usage:
#   bash shell/scripts/lint.sh
#   bash shell/scripts/lint.sh --all
#   bash shell/scripts/lint.sh --python
#   bash shell/scripts/lint.sh --format
#   bash shell/scripts/lint.sh --fix
#   bash shell/scripts/lint.sh --all --dry-run
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

RUN_PYTHON=false
RUN_FORMAT=false
FIX_ESLINT=false
FIX_PYTHON=false
FIX_FORMAT=false
DRY_RUN=false

log()  { printf '[LINT] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
die()  { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
MedOrbits Lint Utility

Options:
  --all           Run ESLint, Ruff and Prettier checks.
  --python        Run Python lint checks.
  --format        Run Prettier formatting checks.
  --fix           Automatically fix ESLint issues.
  --python-fix    Automatically fix Python lint issues.
  --format-fix    Automatically format supported files.
  --dry-run       Preview commands without executing.
  --help          Display help.

Default:
  npm run lint

Examples:
  bash shell/scripts/lint.sh
  bash shell/scripts/lint.sh --all
  bash shell/scripts/lint.sh --python
  bash shell/scripts/lint.sh --format
  bash shell/scripts/lint.sh --fix
EOF
}

while (($#)); do
  case "$1" in
    --all)
      RUN_PYTHON=true
      RUN_FORMAT=true
      ;;
    --python) RUN_PYTHON=true ;;
    --format) RUN_FORMAT=true ;;
    --fix) FIX_ESLINT=true ;;
    --python-fix) FIX_PYTHON=true ;;
    --format-fix) FIX_FORMAT=true ;;
    --dry-run) DRY_RUN=true ;;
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

# Validate required npm scripts.
node --input-type=module <<'NODE'
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

const required = ['lint', 'lint:fix'];

for (const script of required) {
  if (!pkg.scripts?.[script]) {
    console.error(`[ERROR] Missing npm script: ${script}`);
    process.exitCode = 1;
  }
}

if (process.exitCode) process.exit(process.exitCode);

console.log('[LINT] ESLint scripts verified.');
NODE

run() {
  log "Running: $*"

  if [[ "$DRY_RUN" == true ]]; then
    log "Dry run: command skipped."
    return 0
  fi

  "$@"
}

run_npm() {
  local script="$1"

  node --input-type=module - "$script" <<'NODE'
import fs from 'node:fs';

const name = process.argv[2];
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

if (!pkg.scripts?.[name]) {
  console.error(`[ERROR] Missing npm script: ${name}`);
  process.exit(1);
}
NODE

  run npm run "$script"
}

log "Starting JavaScript and TypeScript linting..."

if [[ "$FIX_ESLINT" == true ]]; then
  run_npm "lint:fix"
else
  run_npm "lint"
fi

if [[ "$RUN_PYTHON" == true ]]; then
  command -v ruff >/dev/null 2>&1 ||
    die "Ruff is required for Python linting."

  log "Running Python lint checks..."

  if [[ "$FIX_PYTHON" == true ]]; then
    run ruff check . --fix
  else
    run_npm "lint:python"
  fi
fi

if [[ "$RUN_FORMAT" == true ]]; then
  log "Checking code formatting..."

  if [[ "$FIX_FORMAT" == true ]]; then
    run_npm "format:write"
  else
    run_npm "format:check"
  fi
fi

log "Lint workflow completed successfully."
