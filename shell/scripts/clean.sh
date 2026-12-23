#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL | CLEANUP AUTOMATION ENGINE
# File: shell/scripts/clean.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-CLEAN-002
#
# PURPOSE
#   - Safely remove generated build artifacts.
#   - Remove explicitly approved temporary caches.
#   - Provide dry-run cleanup previews.
#   - Enforce repository path containment.
#   - Protect application data and user-generated files.
#   - Report cleanup results.
#
# RUNTIME
#   - Bash >=4.0
#
# USAGE
#   bash shell/scripts/clean.sh
#   bash shell/scripts/clean.sh --build
#   bash shell/scripts/clean.sh --cache
#   bash shell/scripts/clean.sh --all --dry-run
#   bash shell/scripts/clean.sh --all
#   bash shell/scripts/clean.sh --all --yes
#
# SAFETY
#   - Never removes node_modules.
#   - Never removes .env files.
#   - Never removes storage or data directories.
#   - Never removes source code or Git metadata.
#   - Never follows symbolic-link cleanup targets.
#   - Never runs git clean.
#   - Never performs database operations.
#   - --all requires explicit confirmation unless --yes is supplied.
#
# EXIT CODES
#   0   Cleanup completed successfully.
#   1   Cleanup operation failed.
#   2   Invalid arguments or configuration.
#   3   Repository root or path validation failed.
# =============================================================================

set -Eeuo pipefail

# =============================================================================
# 01. CONSTANTS
# =============================================================================

SCRIPT_NAME="clean.sh"
SCRIPT_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"
POLICY="MO-SHELL-CLEAN-002"

SCRIPT_DIR=""
ROOT_DIR=""

MODE="default"
DRY_RUN=false
ASSUME_YES=false

REMOVED_COUNT=0
SKIPPED_COUNT=0
FAILED_COUNT=0

# =============================================================================
# 02. OUTPUT
# =============================================================================

log() {
  printf '[CLEAN] %s\n' "$*"
}

info() {
  printf '[INFO] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  local message="$1"
  local exit_code="${2:-2}"

  error "$message"
  exit "$exit_code"
}

section() {
  printf '\n============================================================\n'
  printf ' %s\n' "$*"
  printf '============================================================\n'
}

# =============================================================================
# 03. HELP
# =============================================================================

usage() {
  cat <<'HELP'
MedOrbits Global Cleanup Engine

Usage:
  bash shell/scripts/clean.sh [options]

Cleanup modes:

  --build
      Remove generated build outputs.
      This is the default mode.

  --cache
      Remove explicitly listed temporary caches.

  --all
      Remove build outputs and approved temporary caches.
      Requires interactive confirmation.

Execution options:

  --dry-run
      Preview cleanup without deleting anything.

  --yes
      Confirm the requested cleanup without an interactive prompt.
      Intended for controlled automation.

General options:

  --help, -h
      Display help.

  --version
      Display script version.

Examples:

  bash shell/scripts/clean.sh

  bash shell/scripts/clean.sh --build

  bash shell/scripts/clean.sh --cache

  bash shell/scripts/clean.sh --all --dry-run

  bash shell/scripts/clean.sh --all

  bash shell/scripts/clean.sh --all --yes

Build cleanup targets:
  dist/
  build/
  .vite/
  .turbo/
  coverage/
  storybook-static/
  apps/web/dist/
  apps/admin/dist/
  apps/student/dist/

Cache cleanup targets:
  .cache/
  .eslintcache
  .stylelintcache
  .pytest_cache/
  .mypy_cache/
  .ruff_cache/
  .vitest/
  tmp/
  temp/

Protected paths:
  .git/
  node_modules/
  .env*
  storage/
  data/
  src/
  apps/
  tests/
  package.json
  package-lock.json

Safety:
  No database operations.
  No Git history modifications.
  No dependency installation.
  No source-code deletion.
HELP
}

# =============================================================================
# 04. RUNTIME VALIDATION
# =============================================================================

check_runtime() {
  if (( BASH_VERSINFO[0] < 4 )); then
    die "Bash 4.0 or newer is required." 3
  fi

  log "Bash version: ${BASH_VERSION}"
}

# =============================================================================
# 05. PROJECT ROOT RESOLUTION
# =============================================================================

resolve_project_root() {
  SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
  )" || die "Unable to resolve script directory." 3

  ROOT_DIR="$(
    cd -- "$SCRIPT_DIR/../.." &&
    pwd -P
  )" || die "Unable to resolve repository root." 3

  [[ -d "$ROOT_DIR" ]] ||
    die "Repository root not found." 3

  [[ -f "$ROOT_DIR/package.json" ]] ||
    die "Root package.json not found." 3

  [[ ! -L "$ROOT_DIR/package.json" ]] ||
    die "Root package.json must not be a symbolic link." 3

  [[ -f "$ROOT_DIR/package-lock.json" ]] ||
    die "Root package-lock.json not found." 3

  ROOT_DIR="$(cd -- "$ROOT_DIR" && pwd -P)"

  log "Repository root: $ROOT_DIR"
}

# =============================================================================
# 06. PROTECTED PATHS
# =============================================================================

is_protected_path() {
  local relative="$1"

  case "$relative" in
    .git|.git/*)
      return 0
      ;;

    node_modules|node_modules/*)
      return 0
      ;;

    storage|storage/*)
      return 0
      ;;

    data|data/*)
      return 0
      ;;

    src|src/*)
      return 0
      ;;

    apps|apps/*)
      # Individual approved app build directories are allowed below.
      case "$relative" in
        apps/web/dist|apps/admin/dist|apps/student/dist)
          return 1
          ;;
        *)
          return 0
          ;;
      esac
      ;;

    tests|tests/*)
      return 0
      ;;

    .env|.env.*)
      return 0
      ;;

    package.json|package-lock.json|npm-shrinkwrap.json)
      return 0
      ;;

    server.js|README.md|LICENSE|.gitignore)
      return 0
      ;;
  esac

  return 1
}

# =============================================================================
# 07. TARGET VALIDATION
# =============================================================================

validate_target() {
  local target="$1"
  local relative

  [[ -n "$target" ]] ||
    die "Empty cleanup target rejected." 3

  case "$target" in
    "$ROOT_DIR"/*)
      ;;
    *)
      die "Refusing path outside repository: $target" 3
      ;;
  esac

  relative="${target#"$ROOT_DIR"/}"

  [[ -n "$relative" ]] ||
    die "Repository root cannot be a cleanup target." 3

  case "$relative" in
    "."|..|../*|*/../*|*/..)
      die "Unsafe relative cleanup path: $relative" 3
      ;;
  esac

  if is_protected_path "$relative"; then
    die "Protected cleanup target rejected: $relative" 3
  fi

  # Check each existing component. A symbolic link in an ancestor could
  # otherwise redirect a seemingly contained path outside the repository.
  local current="$ROOT_DIR"
  local component

  IFS='/' read -r -a components <<< "$relative"

  for component in "${components[@]}"; do
    [[ -n "$component" ]] || continue

    current="$current/$component"

    if [[ -L "$current" ]]; then
      die "Symbolic-link path component rejected: $current" 3
    fi
  done

  # Canonicalize the parent directory when it exists.
  local parent
  parent="$(dirname -- "$target")"

  if [[ -d "$parent" ]]; then
    local physical_parent
    physical_parent="$(cd -- "$parent" && pwd -P)" ||
      die "Unable to resolve cleanup target parent." 3

    case "$physical_parent" in
      "$ROOT_DIR"|"$ROOT_DIR"/*)
        ;;
      *)
        die "Cleanup target resolves outside repository: $target" 3
        ;;
    esac
  fi
}

# =============================================================================
# 08. CLEANUP OPERATION
# =============================================================================

clean_path() {
  local target="$1"
  local relative

  validate_target "$target"

  relative="${target#"$ROOT_DIR"/}"

  if [[ ! -e "$target" && ! -L "$target" ]]; then
    SKIPPED_COUNT=$((SKIPPED_COUNT + 1))
    info "Not present: $relative"
    return 0
  fi

  [[ ! -L "$target" ]] ||
    die "Symbolic-link cleanup target rejected: $relative" 3

  if [[ ! -f "$target" && ! -d "$target" ]]; then
    warn "Unsupported filesystem object skipped: $relative"
    SKIPPED_COUNT=$((SKIPPED_COUNT + 1))
    return 0
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Would remove: $relative"
    SKIPPED_COUNT=$((SKIPPED_COUNT + 1))
    return 0
  fi

  rm -rf -- "$target" || {
    FAILED_COUNT=$((FAILED_COUNT + 1))
    error "Unable to remove: $relative"
    return 1
  }

  REMOVED_COUNT=$((REMOVED_COUNT + 1))
  log "Removed: $relative"
}

# =============================================================================
# 09. BUILD CLEANUP
# =============================================================================

clean_build() {
  section "Build Artifact Cleanup"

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

  local path

  for path in "${paths[@]}"; do
    clean_path "$path" || true
  done
}

# =============================================================================
# 10. CACHE CLEANUP
# =============================================================================

clean_cache() {
  section "Temporary Cache Cleanup"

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

  local path

  for path in "${paths[@]}"; do
    clean_path "$path" || true
  done
}

# =============================================================================
# 11. DESTRUCTIVE OPERATION CONFIRMATION
# =============================================================================

confirm_cleanup() {
  if [[ "$DRY_RUN" == true ]]; then
    return 0
  fi

  if [[ "$MODE" != "all" ]]; then
    return 0
  fi

  if [[ "$ASSUME_YES" == true ]]; then
    warn "Non-interactive cleanup confirmation supplied."
    return 0
  fi

  if [[ ! -t 0 ]]; then
    die "--all requires an interactive terminal or explicit --yes." 2
  fi

  printf '\n'
  warn "You are about to remove all approved build artifacts and caches."
  printf 'Repository: %s\n' "$ROOT_DIR"
  printf 'Continue? Type YES: '

  local answer
  IFS= read -r answer || die "Unable to read confirmation." 2

  if [[ "$answer" != "YES" ]]; then
    log "Cleanup cancelled."
    exit 0
  fi
}

# =============================================================================
# 12. SUMMARY
# =============================================================================

show_summary() {
  section "CLEANUP SUMMARY"

  printf 'Project:       MedOrbits Global\n'
  printf 'Version:       %s\n' "$PROJECT_VERSION"
  printf 'Engine:        %s\n' "$SCRIPT_VERSION"
  printf 'Mode:          %s\n' "$MODE"
  printf 'Dry run:       %s\n' "$DRY_RUN"
  printf 'Removed:       %s\n' "$REMOVED_COUNT"
  printf 'Skipped:       %s\n' "$SKIPPED_COUNT"
  printf 'Failed:        %s\n' "$FAILED_COUNT"
}

# =============================================================================
# 13. ARGUMENT PARSING
# =============================================================================

while (($#)); do
  case "$1" in
    --build)
      MODE="build"
      ;;

    --cache)
      MODE="cache"
      ;;

    --all)
      MODE="all"
      ;;

    --dry-run)
      DRY_RUN=true
      ;;

    --yes)
      ASSUME_YES=true
      ;;

    --help|-h)
      usage
      exit 0
      ;;

    --version)
      printf '%s %s\n' "$SCRIPT_NAME" "$SCRIPT_VERSION"
      exit 0
      ;;

    *)
      die "Unknown option: $1"
      ;;
  esac

  shift
done

# =============================================================================
# 14. MAIN
# =============================================================================

main() {
  section "MEDORBITS GLOBAL CLEANUP ENGINE"

  log "Project version: $PROJECT_VERSION"
  log "Cleanup engine: $SCRIPT_VERSION"
  log "Policy: $POLICY"

  check_runtime
  resolve_project_root

  confirm_cleanup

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

  show_summary

  if (( FAILED_COUNT > 0 )); then
    die "Cleanup completed with failures." 1
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log "Dry run completed. No files were deleted."
  else
    log "Cleanup completed successfully."
  fi
}

main "$@"

# =============================================================================
# END OF FILE
# =============================================================================
