#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/audit.sh
# Version: 1.0.0
#
# Policy: MO-AUDIT-001
#
# Purpose:
#   Repository integrity, dependency, configuration and security auditing.
#
# Usage:
#   bash shell/scripts/audit.sh
#   bash shell/scripts/audit.sh --repository
#   bash shell/scripts/audit.sh --dependencies
#   bash shell/scripts/audit.sh --security
#   bash shell/scripts/audit.sh --all
#   bash shell/scripts/audit.sh --dry-run
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

MODE="all"
DRY_RUN=false
FAILURES=0
WARNINGS=0

log()  { printf '[AUDIT] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; WARNINGS=$((WARNINGS + 1)); }
fail() { printf '[FAIL] %s\n' "$*" >&2; FAILURES=$((FAILURES + 1)); }

usage() {
  cat <<'EOF'
MedOrbits Repository Audit

Options:
  --repository     Audit repository structure and Git status.
  --dependencies   Audit dependencies and lockfile.
  --security       Run security and vulnerability checks.
  --all            Run all audit categories (default).
  --dry-run        Preview checks without executing them.
  --help           Display help.

Examples:
  bash shell/scripts/audit.sh
  bash shell/scripts/audit.sh --repository
  bash shell/scripts/audit.sh --dependencies
  bash shell/scripts/audit.sh --security
  bash shell/scripts/audit.sh --all
EOF
}

die() {
  printf '[ERROR] %s\n' "$*" >&2
  exit 1
}

while (($#)); do
  case "$1" in
    --repository) MODE="repository" ;;
    --dependencies) MODE="dependencies" ;;
    --security) MODE="security" ;;
    --all) MODE="all" ;;
    --dry-run) DRY_RUN=true ;;
    --help|-h) usage; exit 0 ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

cd "$ROOT_DIR"

log "MedOrbits repository audit"
log "Root: $ROOT_DIR"

# ---------------------------------------------------------------------------
# Common prerequisites
# ---------------------------------------------------------------------------

for command_name in node npm; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    die "Required command not found: $command_name"
  fi
done

[[ -f package.json ]] || die "Root package.json is missing."

log "Node.js: $(node --version)"
log "npm: $(npm --version)"

# ---------------------------------------------------------------------------
# Package manifest validation
# ---------------------------------------------------------------------------

check_package() {
  log "Checking package.json and package-lock.json..."

  if [[ ! -f package-lock.json ]]; then
    fail "package-lock.json is missing."
    return
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Would validate package and lockfile JSON."
    return
  fi

  if ! node --input-type=module <<'NODE'
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));

if (!pkg.name || !pkg.version) {
  throw new Error('Package name or version is missing.');
}

if (!pkg.scripts || typeof pkg.scripts !== 'object') {
  throw new Error('Package scripts are missing.');
}

if (!lock.lockfileVersion) {
  throw new Error('Lockfile version is missing.');
}

if (lock.name && lock.name !== pkg.name) {
  throw new Error('Package and lockfile names do not match.');
}

if (lock.version && lock.version !== pkg.version) {
  throw new Error('Package and lockfile versions do not match.');
}

console.log(`[AUDIT] Validated ${pkg.name}@${pkg.version}`);
NODE
  then
    fail "Package manifest validation failed."
  fi
}

# ---------------------------------------------------------------------------
# Repository integrity
# ---------------------------------------------------------------------------

check_repository() {
  log "Checking repository structure..."

  local required_files=(
    "package.json"
    "package-lock.json"
    "server.js"
    "vite.config.ts"
    "tsconfig.json"
  )

  local file

  for file in "${required_files[@]}"; do
    if [[ -f "$ROOT_DIR/$file" ]]; then
      log "Found: $file"
    else
      fail "Required file missing: $file"
    fi
  done

  if ! git -C "$ROOT_DIR" rev-parse --is-inside-work-tree \
    >/dev/null 2>&1; then
    warn "Git working tree not detected."
    return
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Would inspect Git working tree."
    return
  fi

  if [[ -n "$(git -C "$ROOT_DIR" status --porcelain)" ]]; then
    warn "Git working tree contains uncommitted changes."
  else
    log "Git working tree is clean."
  fi
}

# ---------------------------------------------------------------------------
# Dependency and lockfile audit
# ---------------------------------------------------------------------------

check_dependencies() {
  log "Checking dependency installation..."

  if [[ ! -d "$ROOT_DIR/node_modules" ]]; then
    warn "node_modules is missing. Run npm ci."
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Would execute lockfile validation."
    return
  fi

  if npm run check:lockfiles:strict; then
    log "Lockfile validation passed."
  else
    fail "Lockfile validation failed."
  fi

  if [[ -d "$ROOT_DIR/node_modules" ]]; then
    if npm ls --depth=0; then
      log "Installed dependency validation passed."
    else
      warn "npm reports missing, invalid or unmet dependencies."
    fi
  fi
}

# ---------------------------------------------------------------------------
# Security audit
# ---------------------------------------------------------------------------

check_security() {
  log "Running MedOrbits security checks..."

  if [[ "$DRY_RUN" == true ]]; then
    log "Would execute check:security and npm audit."
    return
  fi

  if npm run check:security; then
    log "Repository security checks passed."
  else
    fail "Repository security checks failed."
  fi

  log "Running npm dependency vulnerability audit..."

  if npm audit --audit-level=high; then
    log "Dependency vulnerability audit passed."
  else
    fail "npm audit reported high-severity vulnerabilities or could not complete."
  fi
}

# ---------------------------------------------------------------------------
# Additional repository validation
# ---------------------------------------------------------------------------

check_repository_validator() {
  log "Running strict repository validation..."

  if [[ "$DRY_RUN" == true ]]; then
    log "Would execute validate:repository:strict."
    return
  fi

  if npm run validate:repository:strict; then
    log "Strict repository validation passed."
  else
    fail "Strict repository validation failed."
  fi
}

# ---------------------------------------------------------------------------
# Execute selected audit categories
# ---------------------------------------------------------------------------

case "$MODE" in
  repository)
    check_package
    check_repository
    check_repository_validator
    ;;
  dependencies)
    check_package
    check_dependencies
    ;;
  security)
    check_package
    check_security
    ;;
  all)
    check_package
    check_repository
    check_dependencies
    check_security
    check_repository_validator
    ;;
  *)
    die "Invalid audit mode."
    ;;
esac

# ---------------------------------------------------------------------------
# Final report
# ---------------------------------------------------------------------------

printf '\n'
log "Audit summary"
printf '  Failures: %s\n' "$FAILURES"
printf '  Warnings: %s\n' "$WARNINGS"

if ((FAILURES > 0)); then
  printf '[AUDIT] RESULT: FAILED\n' >&2
  exit 1
fi

if ((WARNINGS > 0)); then
  log "RESULT: PASSED WITH WARNINGS"
else
  log "RESULT: PASSED"
fi

exit 0
