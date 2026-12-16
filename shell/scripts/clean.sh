#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/scripts/clean.sh
# Version: 1.0.0
#
# Purpose:
#   Safely clean generated build artifacts and temporary files.
#
# Usage:
#   bash shell/scripts/clean.sh
#   bash shell/scripts/clean.sh --build
#   bash shell/scripts/clean.sh --cache
#   bash shell/scripts/clean.sh --all
#   bash shell/scripts/clean.sh --dry-run
# =============================================================================

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"

MODE="default"
DRY_RUN=false

log()  { printf '[CLEAN] %s\n' "$*"; }
warn() { printf '[WARN] %s\n' "$*" >&2; }
die()  { printf '[ERROR] %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
MedOrbits Clean Utility

Options:
  --build       Remove generated build outputs.
  --cache       Remove temporary cache directories.
  --all         Remove build outputs and caches.
  --dry-run     Preview cleanup without deleting.
  --help        Display help.

Default:
  Remove standard build outputs only.
EOF
}

while (($#)); do
  case "$1" in
    --build) MODE="build" ;;
    --cache) MODE="cache" ;;
    --all) MODE="all" ;;
    --dry-run) DRY_RUN=true ;;
    --help|-h) usage; exit 0 ;;
    *) die "Unknown option: $1" ;;
  esac
  shift
done

[[ -d "$ROOT_DIR" ]] || die "Repository root not found."
[[ -f "$ROOT_DIR/package.json" ]] || die "Root package.json not found."

clean_path() {
  local target="$1"

  [[ -n "$target" ]] || return 0

  case "$target" in
    "$ROOT_DIR"/*) ;;
    *) die "Refusing to clean path outside repository: $target" ;;
  esac

  [[ -e "$target" || -L "$target" ]] || return 0

  if [[ "$DRY_RUN" == true ]]; then
    log "Would remove: ${target#"$ROOT_DIR"/}"
  else
    rm -rf -- "$target"
    log "Removed: ${target#"$ROOT_DIR"/}"
  fi
}

clean_build() {
  log "Cleaning build outputs..."

  local paths=(
    "$ROOT_DIR/dist"
    "$ROOT_DIR/build"
    "$ROOT_DIR/.vite"
    "$ROOT_DIR/.turbo"
    "$ROOT_DIR/coverage"
    "$ROOT_DIR/storybook-static"
    "$ROOT_DIR/apps/web/dist"
    "$ROOT_DIR/apps/admin/dist"
    "$ROOT_DIR/apps/student/dist"
  )

  for path in "${paths[@]}"; do
    clean_path "$path"
  done
}

clean_cache() {
  log "Cleaning temporary caches..."

  local paths=(
    "$ROOT_DIR/.cache"
    "$ROOT_DIR/.eslintcache"
    "$ROOT_DIR/.stylelintcache"
    "$ROOT_DIR/.pytest_cache"
    "$ROOT_DIR/.mypy_cache"
    "$ROOT_DIR/.ruff_cache"
    "$ROOT_DIR/.vitest"
    "$ROOT_DIR/tmp"
    "$ROOT_DIR/temp"
  )

  for path in "${paths[@]}"; do
    clean_path "$path"
  done
}

case "$MODE" in
  default|build)
    clean_build
    ;;
  cache)
    clean_cache
    ;;
  all)
    clean_build
    clean_cache
    ;;
  *)
    die "Invalid cleanup mode."
    ;;
esac

if [[ "$DRY_RUN" == true ]]; then
  log "Dry run completed. No files were deleted."
else
  log "Cleanup completed successfully."
fi
