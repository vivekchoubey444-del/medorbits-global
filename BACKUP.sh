
#!/usr/bin/env bash
# ============================================================
# MEDORBITS -- SAFE BACKUP UTILITY
# File: /BACKUP.sh
# Version: 3.0.0
#
# Requirements:
#   Bash 4+, tar, gzip, find, date, awk, wc
#   Optional: git, sha256sum or shasum
#
# Usage:
#   bash BACKUP.sh
#   bash BACKUP.sh create
#   bash BACKUP.sh create --include-deps
#   bash BACKUP.sh create --include-env
#   bash BACKUP.sh create --include-git
#   bash BACKUP.sh create --root /path/to/project
#   bash BACKUP.sh create --output /path/to/backups
#   bash BACKUP.sh verify /path/to/archive.tar.gz
#   bash BACKUP.sh list
#   bash BACKUP.sh help
#
# SAFETY:
#   - Source project files are never intentionally modified.
#   - Existing backup archives are never overwritten.
#   - Default backup destination is outside the project.
#   - Dependencies and generated files are excluded by default.
#   - Environment files and credentials are excluded by default.
#   - Private keys and certificates remain excluded even with
#     --include-env.
#   - Git metadata is included only with --include-git.
#   - No Git mutations, package installation, network requests,
#     database operations, or deployment operations.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="BACKUP.sh"
readonly SCRIPT_VERSION="3.0.0"

PROJECT_ROOT="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

OUTPUT_DIR=""

INCLUDE_DEPS=0
INCLUDE_ENV=0
INCLUDE_GIT=0
CREATE_CHECKSUM=1
VERIFY_AFTER_CREATE=1
QUIET=0

TEMP_DIR=""
ARCHIVE_PATH=""
CHECKSUM_PATH=""

# ------------------------------------------------------------
# Logging
# ------------------------------------------------------------

log() {
  if (( QUIET == 0 )); then
    printf '[BACKUP] %s\n' "$*"
  fi
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  error "$*"
  exit 1
}

# ------------------------------------------------------------
# Cleanup
# ------------------------------------------------------------

cleanup() {
  if [[ -n "${TEMP_DIR:-}" && -d "$TEMP_DIR" ]]; then
    rm -rf -- "$TEMP_DIR"
  fi
}

trap cleanup EXIT

# ------------------------------------------------------------
# Help
# ------------------------------------------------------------

usage() {
  cat <<'HELP'
MedOrbits Safe Backup Utility

Commands:
  create                  Create a timestamped backup (default)
  verify ARCHIVE          Verify archive readability and checksum
  list                    List available backup archives
  help                    Display this help

Options for create:
  --root PATH             Project root
  --output PATH           Backup destination
  --include-deps          Include dependency directories
  --include-env            Include common .env files
  --include-git           Include .git and Git metadata
  --no-checksum           Disable SHA-256 checksum generation
  --no-verify             Skip archive verification
  --quiet                 Reduce informational output
  --help                  Display help

Examples:
  bash BACKUP.sh
  bash BACKUP.sh create --output "$HOME/MedOrbits-backups"
  bash BACKUP.sh create --include-git
  bash BACKUP.sh create --include-env --output /secure/backups
  bash BACKUP.sh verify ./MedOrbits-backup-YYYYMMDD-HHMMSS.tar.gz
  bash BACKUP.sh list

Default behavior:
  - Backup destination is outside the project directory.
  - Untracked project files are included.
  - Git-ignored files are included unless excluded by this script.
  - Dependencies, generated files and common secrets are excluded.

Security:
  --include-env can place credentials inside the archive.
  --include-git can include Git configuration and remote URLs.
  Store sensitive backups in a protected location.

This utility does not guarantee that every secret is detected.
HELP
}

# ------------------------------------------------------------
# Requirements
# ------------------------------------------------------------

has() {
  command -v "$1" >/dev/null 2>&1
}

require_command() {
  has "$1" || die "Required command not found: $1"
}

require_commands() {
  local command

  for command in "$@"; do
    require_command "$command"
  done
}

# ------------------------------------------------------------
# Option parsing
# ------------------------------------------------------------

parse_create_options() {
  while (($#)); do
    case "$1" in
      --root)
        (($# >= 2)) || die "--root requires a path."
        PROJECT_ROOT="$2"
        shift 2
        ;;

      --output)
        (($# >= 2)) || die "--output requires a path."
        OUTPUT_DIR="$2"
        shift 2
        ;;

      --include-deps)
        INCLUDE_DEPS=1
        shift
        ;;

      --include-env)
        INCLUDE_ENV=1
        shift
        ;;

      --include-git)
        INCLUDE_GIT=1
        shift
        ;;

      --no-checksum)
        CREATE_CHECKSUM=0
        shift
        ;;

      --no-verify)
        VERIFY_AFTER_CREATE=0
        shift
        ;;

      --quiet)
        QUIET=1
        shift
        ;;

      --help|-h)
        usage
        exit 0
        ;;

      *)
        die "Unknown option: $1. Run '$SCRIPT_NAME help'."
        ;;
    esac
  done
}

# ------------------------------------------------------------
# Path validation
# ------------------------------------------------------------

is_inside_path() {
  local child="$1"
  local parent="$2"

  [[ "$child" == "$parent" || "$child" == "$parent/"* ]]
}

canonicalize_paths() {
  [[ -d "$PROJECT_ROOT" ]] ||
    die "Project root does not exist: $PROJECT_ROOT"

  PROJECT_ROOT="$(cd -- "$PROJECT_ROOT" && pwd -P)"

  [[ "$PROJECT_ROOT" != "/" ]] ||
    die "Refusing to back up the filesystem root."

  if [[ -z "$OUTPUT_DIR" ]]; then
    local parent_dir
    local project_name

    parent_dir="$(dirname -- "$PROJECT_ROOT")"
    project_name="$(basename -- "$PROJECT_ROOT")"

    OUTPUT_DIR="${parent_dir}/${project_name}-backups"
  fi

  mkdir -p -- "$OUTPUT_DIR"

  [[ -d "$OUTPUT_DIR" ]] ||
    die "Backup destination is not a directory."

  OUTPUT_DIR="$(cd -- "$OUTPUT_DIR" && pwd -P)"

  [[ -w "$OUTPUT_DIR" ]] ||
    die "Backup destination is not writable."

  [[ "$OUTPUT_DIR" != "/" ]] ||
    die "Refusing to use filesystem root as backup destination."

  if is_inside_path "$OUTPUT_DIR" "$PROJECT_ROOT"; then
    die "Backup destination must be outside the project directory."
  fi
}

# ------------------------------------------------------------
# Exclusion rules
# ------------------------------------------------------------

make_excludes() {
  local exclude_file="$1"

  : > "$exclude_file"

  # Dependency directories.
  if (( INCLUDE_DEPS == 0 )); then
    cat >> "$exclude_file" <<'EXCLUDES'
node_modules
vendor
.venv
venv
bower_components
EXCLUDES
  fi

  # Generated and temporary directories.
  cat >> "$exclude_file" <<'EXCLUDES'
backups
coverage
htmlcov
dist
build
.next
.nuxt
.output
.turbo
.parcel-cache
.cache
.pytest_cache
.mypy_cache
.ruff_cache
__pycache__
playwright-report
test-results
.git-objects
EXCLUDES

  # Git history and metadata are excluded by default.
  if (( INCLUDE_GIT == 0 )); then
    printf '%s\n' '.git' >> "$exclude_file"
  fi

  # Environment files are excluded unless explicitly requested.
  if (( INCLUDE_ENV == 0 )); then
    cat >> "$exclude_file" <<'EXCLUDES'
.env
.env.local
.env.development
.env.test
.env.production
.env.development.local
.env.test.local
.env.production.local
EXCLUDES
  fi

  # Always exclude private keys, certificates and common credentials.
  cat >> "$exclude_file" <<'EXCLUDES'
*.pem
*.key
*.p12
*.pfx
*.jks
*.keystore
id_rsa
id_dsa
id_ecdsa
id_ed25519
credentials.json
service-account.json
service-account-key.json
secrets.json
private-key.json
EXCLUDES

  # Common temporary files.
  cat >> "$exclude_file" <<'EXCLUDES'
.DS_Store
Thumbs.db
*.log
*.tmp
*.swp
*.swo
*.bak
*.orig
*.rej
*.pid
*.sock
*.cache
EXCLUDES
}

# ------------------------------------------------------------
# Disk-space estimate
# ------------------------------------------------------------

check_disk_space() {
  local available_kb
  local project_size_kb

  if ! has df || ! has du; then
    warn "Disk-space estimate unavailable."
    return 0
  fi

  available_kb="$(
    df -Pk "$OUTPUT_DIR" |
      awk 'NR == 2 {print $4}'
  )"

  project_size_kb="$(
    du -sk "$PROJECT_ROOT" 2>/dev/null |
      awk '{print $1}' || true
  )"

  [[ "$available_kb" =~ ^[0-9]+$ ]] || {
    warn "Could not determine available disk space."
    return 0
  }

  [[ "$project_size_kb" =~ ^[0-9]+$ ]] ||
    project_size_kb=0

  if (( available_kb < project_size_kb )); then
    warn "Available disk space may be insufficient."
    warn "Available: ${available_kb} KB."
    warn "Estimated project size: ${project_size_kb} KB."
  fi
}

# ------------------------------------------------------------
# Optional Git metadata
# ------------------------------------------------------------

write_git_metadata() {
  local metadata_dir="$1"

  if ! has git; then
    warn "Git is unavailable; Git metadata skipped."
    return 0
  fi

  if ! git -C "$PROJECT_ROOT" rev-parse \
    --is-inside-work-tree >/dev/null 2>&1
  then
    warn "Project is not a Git working tree."
    return 0
  fi

  mkdir -p -- "$metadata_dir"

  git -C "$PROJECT_ROOT" status --short --branch \
    > "$metadata_dir/status.txt" 2>/dev/null || true

  git -C "$PROJECT_ROOT" log -n 100 \
    --date=short \
    --pretty=format:'%h %ad %s' \
    > "$metadata_dir/recent-commits.txt" 2>/dev/null || true

  git -C "$PROJECT_ROOT" rev-parse HEAD \
    > "$metadata_dir/head-commit.txt" 2>/dev/null || true

  log "Git metadata prepared."

  warn "--include-git may include remote URLs and other sensitive Git configuration."
}

# ------------------------------------------------------------
# Archive verification
# ------------------------------------------------------------

verify_archive_contents() {
  local archive="$1"

  require_command tar

  tar -tzf "$archive" >/dev/null 2>&1 ||
    die "Archive is unreadable or corrupt."

  success_message "Archive structure is readable."
}

success_message() {
  if (( QUIET == 0 )); then
    printf '[OK] %s\n' "$*"
  fi
}

# ------------------------------------------------------------
# Checksum generation
# ------------------------------------------------------------

create_checksum() {
  local archive_temp="$1"
  local checksum_temp="$2"
  local archive_name="$3"

  if has sha256sum; then
    (
      cd -- "$(dirname -- "$archive_temp")"
      sha256sum -- "$archive_name" > "$checksum_temp"
    )
    return 0
  fi

  if has shasum; then
    (
      cd -- "$(dirname -- "$archive_temp")"
      shasum -a 256 "$archive_name" > "$checksum_temp"
    )
    return 0
  fi

  warn "No SHA-256 utility available; checksum skipped."
  return 1
}

# ------------------------------------------------------------
# Create backup
# ------------------------------------------------------------

create_backup() {
  require_commands tar gzip find date awk wc mkdir mktemp ln

  canonicalize_paths
  check_disk_space

  local timestamp
  local project_name
  local archive_name
  local checksum_name
  local archive_temp
  local checksum_temp
  local exclude_file
  local staging_dir
  local metadata_dir
  local file_count

  timestamp="$(date '+%Y%m%d-%H%M%S')"

  project_name="$(
    basename -- "$PROJECT_ROOT" |
      tr -cs '[:alnum:]._-' '-'
  )"

  archive_name="${project_name}-backup-${timestamp}.tar.gz"
  checksum_name="${archive_name}.sha256"

  ARCHIVE_PATH="${OUTPUT_DIR}/${archive_name}"
  CHECKSUM_PATH="${OUTPUT_DIR}/${checksum_name}"

  [[ ! -e "$ARCHIVE_PATH" ]] ||
    die "Archive already exists; refusing to overwrite it."

  [[ ! -e "$CHECKSUM_PATH" ]] ||
    die "Checksum already exists; refusing to overwrite it."

  TEMP_DIR="$(mktemp -d "${OUTPUT_DIR}/.backup-work.XXXXXX")"

  archive_temp="${TEMP_DIR}/${archive_name}"
  checksum_temp="${TEMP_DIR}/${checksum_name}"
  exclude_file="${TEMP_DIR}/exclude-patterns.txt"
  staging_dir="${TEMP_DIR}/staging"
  metadata_dir="${staging_dir}/git-metadata"

  mkdir -p -- "$staging_dir"

  make_excludes "$exclude_file"

  if (( INCLUDE_GIT )); then
    write_git_metadata "$metadata_dir"
  fi

  log "Project: $PROJECT_ROOT"
  log "Destination: $OUTPUT_DIR"
  log "Preparing archive: $archive_name"

  local tar_args=()

  while IFS= read -r file || [[ -n "$file" ]]; do
    [[ -n "$file" ]] || continue
    tar_args+=(--exclude="$file")
  done < "$exclude_file"

  # The archive is written to a temporary directory outside
  # the project. The project itself is not modified.
  if (( INCLUDE_GIT )); then
    tar -czf "$archive_temp" \
      "${tar_args[@]}" \
      -C "$PROJECT_ROOT" . \
      -C "$staging_dir" git-metadata
  else
    tar -czf "$archive_temp" \
      "${tar_args[@]}" \
      -C "$PROJECT_ROOT" .
  fi

  [[ -s "$archive_temp" ]] ||
    die "Archive creation failed or produced an empty file."

  if (( VERIFY_AFTER_CREATE )); then
    verify_archive_contents "$archive_temp"
  fi

  # Prepare checksum before publishing the archive.
  local checksum_created=0

  if (( CREATE_CHECKSUM )); then
    if create_checksum "$archive_temp" "$checksum_temp" "$archive_name"; then
      checksum_created=1
    fi
  fi

  # Hard-link publication prevents replacing an existing file.
  # The temporary directory is on the same filesystem.
  [[ ! -e "$ARCHIVE_PATH" ]] ||
    die "Archive appeared during backup; refusing to overwrite it."

  ln -- "$archive_temp" "$ARCHIVE_PATH" ||
    die "Could not publish archive without overwriting an existing file."

  if (( checksum_created )); then
    if ! ln -- "$checksum_temp" "$CHECKSUM_PATH"; then
      warn "Archive was created, but checksum publication failed."
    fi
  fi

  file_count="$(
    tar -tzf "$ARCHIVE_PATH" 2>/dev/null |
      wc -l |
      awk '{print $1}'
  )"

  log "Backup created successfully."
  log "Archive: $ARCHIVE_PATH"
  log "Archived entries: $file_count"

  if [[ -f "$CHECKSUM_PATH" ]]; then
    log "Checksum: $CHECKSUM_PATH"
  fi

  log "Source files were not intentionally modified."
}

# ------------------------------------------------------------
# Verify existing backup
# ------------------------------------------------------------

verify_backup() {
  local archive="${1:-}"

  [[ -n "$archive" ]] ||
    die "Usage: $SCRIPT_NAME verify ARCHIVE"

  [[ -f "$archive" ]] ||
    die "Archive not found: $archive"

  require_command tar

  tar -tzf "$archive" >/dev/null 2>&1 ||
    die "Archive is unreadable or corrupt."

  success_message "Archive structure is readable."

  local checksum_file="${archive}.sha256"

  if [[ ! -f "$checksum_file" ]]; then
    warn "No checksum file found."
    return 0
  fi

  if has sha256sum; then
    (
      cd -- "$(dirname -- "$archive")"
      sha256sum -c "$(basename -- "$checksum_file")"
    ) || die "SHA-256 verification failed."

    success_message "SHA-256 checksum verified."
    return 0
  fi

  if has shasum; then
    local expected
    local actual

    expected="$(
      awk 'NR == 1 {print $1}' "$checksum_file"
    )"

    actual="$(
      shasum -a 256 "$archive" |
        awk '{print $1}'
    )"

    [[ "$expected" == "$actual" ]] ||
      die "SHA-256 checksum mismatch."

    success_message "SHA-256 checksum verified."
    return 0
  fi

  warn "No supported SHA-256 utility is available."
}

# ------------------------------------------------------------
# List backups
# ------------------------------------------------------------

list_backups() {
  canonicalize_paths

  log "Backup destination: $OUTPUT_DIR"

  local found=0
  local file
  local size_bytes

  while IFS= read -r -d '' file; do
    found=1

    size_bytes="$(
      wc -c < "$file" |
        awk '{print $1}'
    )"

    printf '%s\t%s bytes\n' \
      "$(basename -- "$file")" \
      "$size_bytes"

  done < <(
    find "$OUTPUT_DIR" \
      -maxdepth 1 \
      -type f \
      -name '*-backup-*.tar.gz' \
      -print0
  )

  if (( found == 0 )); then
    log "No backup archives found."
  fi
}

# ------------------------------------------------------------
# Main
# ------------------------------------------------------------

main() {
  local command="${1:-create}"

  if (($#)); then
    shift
  fi

  case "$command" in
    create)
      parse_create_options "$@"
      create_backup
      ;;

    verify)
      verify_backup "${1:-}"
      ;;

    list)
      (($# == 0)) ||
        die "Usage: $SCRIPT_NAME list"

      list_backups
      ;;

    help|-h|--help)
      usage
      ;;

    --version)
      printf '%s %s\n' "$SCRIPT_NAME" "$SCRIPT_VERSION"
      ;;

    *)
      usage >&2
      die "Unknown command: $command"
      ;;
  esac
}

main "$@"
