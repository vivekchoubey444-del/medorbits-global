#!/usr/bin/env bash
#
# ==============================================================================
# MedOrbits Local Agent -- Backup Manager
# File: /local-agent/agent-backup/agent-backup.sh
# Version: 1.2.0
#
# Purpose:
#   Create timestamped backups of the local-agent directory or complete
#   repository. Supports SHA-256 checksums, verification, retention,
#   and isolated restoration.
#
# Requirements:
#   Bash >= 4
#   GNU tar, gzip, sha256sum, find, date, mktemp, mkdir, rm, mv, du
#   Python 3 (required for safe archive restoration)
#
# Usage:
#   ./local-agent/agent-backup/agent-backup.sh backup
#   ./local-agent/agent-backup/agent-backup.sh backup --full
#   ./local-agent/agent-backup/agent-backup.sh list
#   ./local-agent/agent-backup/agent-backup.sh verify
#   ./local-agent/agent-backup/agent-backup.sh restore ARCHIVE.tar.gz
#   ./local-agent/agent-backup/agent-backup.sh --help
#
# Security:
#   - Excludes common credentials, secrets, caches, and dependencies.
#   - Uses an exclusive operation lock.
#   - Publishes completed archives and checksums atomically.
#   - Validates archive members before extraction.
#   - Rejects traversal paths, links, and special archive entries.
#   - Restores only into a new isolated directory.
#   - Never overwrites the original repository intentionally.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_VERSION="1.2.0"

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

readonly AGENT_DIR="$(
    cd -- "$SCRIPT_DIR/.." &&
    pwd -P
)"

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

RETENTION_DAYS="${MEDORBITS_BACKUP_RETENTION_DAYS:-30}"

BACKUP_ROOT="${MEDORBITS_BACKUP_DIR:-$AGENT_DIR/backups}"

LOCK_DIR="$SCRIPT_DIR/.agent-backup.lock.d"

REPO_ROOT=""

LOCK_ACQUIRED=false
TEMP_ARCHIVE=""
TEMP_CHECKSUM=""
TEMP_INSPECTION=""

declare -a TAR_EXCLUDES=()

# ------------------------------------------------------------------------------
# Logging
# ------------------------------------------------------------------------------

log() {
    printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

die() {
    log "ERROR: $*"
    exit 1
}

# ------------------------------------------------------------------------------
# Help
# ------------------------------------------------------------------------------

usage() {
    cat <<'EOF'
MedOrbits Local Agent -- Backup Manager

Commands:

  backup
      Create a backup of the local-agent directory.

  backup --full
      Create a backup of the complete repository.

  list
      List recognized backup archives.

  verify
      Verify backup checksums and archive readability.

  restore ARCHIVE.tar.gz
      Verify and restore an archive into a new isolated directory.

  --help, -h
      Display this help.

  --version
      Display the backup manager version.

Environment variables:

  MEDORBITS_REPO_ROOT
      Override automatic repository-root detection.

  MEDORBITS_BACKUP_DIR
      Override the backup storage directory.

  MEDORBITS_BACKUP_RETENTION_DAYS
      Retention period in days. Default: 30.
      Set to 0 to disable automatic rotation.

Examples:

  ./local-agent/agent-backup/agent-backup.sh backup

  ./local-agent/agent-backup/agent-backup.sh backup --full

  ./local-agent/agent-backup/agent-backup.sh list

  ./local-agent/agent-backup/agent-backup.sh verify

  ./local-agent/agent-backup/agent-backup.sh restore \
      /path/to/medorbits-local-agent-20261212-020000.tar.gz

EOF
}

# ------------------------------------------------------------------------------
# Dependency validation
# ------------------------------------------------------------------------------

require_commands() {
    local command_name

    for command_name in \
        tar \
        gzip \
        sha256sum \
        find \
        date \
        mktemp \
        mkdir \
        rm \
        mv \
        du \
        awk \
        sort \
        tr
    do
        command -v "$command_name" >/dev/null 2>&1 ||
            die "Required command is missing: $command_name"
    done

    [[ "${BASH_VERSINFO[0]}" -ge 4 ]] ||
        die "Bash 4 or later is required."

    tar --version 2>/dev/null |
        grep -q 'GNU tar' ||
        die "GNU tar is required."

    if ! command -v python3 >/dev/null 2>&1; then
        die "Python 3 is required for safe archive inspection and restoration."
    fi
}

# ------------------------------------------------------------------------------
# Repository detection
# ------------------------------------------------------------------------------

detect_repo_root() {
    local directory="$AGENT_DIR"

    if [[ -n "${MEDORBITS_REPO_ROOT:-}" ]]; then
        [[ -d "$MEDORBITS_REPO_ROOT" ]] || {
            printf 'ERROR: Repository root does not exist.\n' >&2
            return 1
        }

        (
            cd -- "$MEDORBITS_REPO_ROOT" &&
            pwd -P
        )

        return
    fi

    while [[ "$directory" != "/" ]]; do
        if [[ -d "$directory/.git" || -f "$directory/.git" ]] ||
           [[ -f "$directory/package.json" &&
              -d "$directory/.github" ]]; then
            printf '%s\n' "$directory"
            return 0
        fi

        directory="$(dirname -- "$directory")"
    done

    printf '%s\n' "$(dirname -- "$AGENT_DIR")"
}

# ------------------------------------------------------------------------------
# Configuration validation
# ------------------------------------------------------------------------------

validate_configuration() {
    [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] ||
        die "MEDORBITS_BACKUP_RETENTION_DAYS must be a non-negative integer."

    REPO_ROOT="$(detect_repo_root)" ||
        die "Unable to detect repository root."

    [[ -d "$REPO_ROOT" ]] ||
        die "Repository root does not exist."

    REPO_ROOT="$(cd -- "$REPO_ROOT" && pwd -P)" ||
        die "Cannot resolve repository root."

    [[ -d "$AGENT_DIR" ]] ||
        die "Local-agent directory does not exist."

    mkdir -p -- "$BACKUP_ROOT" ||
        die "Cannot create backup directory."

    BACKUP_ROOT="$(
        cd -- "$BACKUP_ROOT" &&
        pwd -P
    )" || die "Cannot resolve backup directory."

    [[ -n "$BACKUP_ROOT" && "$BACKUP_ROOT" != "/" ]] ||
        die "Unsafe backup directory."

    [[ "$BACKUP_ROOT" != "$REPO_ROOT" ]] ||
        die "Backup directory cannot equal the repository root."

    [[ "$BACKUP_ROOT" != "$AGENT_DIR" ]] ||
        die "Backup directory cannot equal the local-agent directory."

    [[ "$BACKUP_ROOT" != "$SCRIPT_DIR" ]] ||
        die "Backup directory cannot equal the backup script directory."
}

# ------------------------------------------------------------------------------
# Cleanup
# ------------------------------------------------------------------------------

cleanup() {
    local exit_status=$?

    if [[ -n "$TEMP_ARCHIVE" && -f "$TEMP_ARCHIVE" ]]; then
        rm -f -- "$TEMP_ARCHIVE" || true
    fi

    if [[ -n "$TEMP_CHECKSUM" && -f "$TEMP_CHECKSUM" ]]; then
        rm -f -- "$TEMP_CHECKSUM" || true
    fi

    if [[ -n "$TEMP_INSPECTION" && -f "$TEMP_INSPECTION" ]]; then
        rm -f -- "$TEMP_INSPECTION" || true
    fi

    if [[ "$LOCK_ACQUIRED" == true ]]; then
        rm -f -- "$LOCK_DIR/pid" || true
        rmdir -- "$LOCK_DIR" 2>/dev/null || true
    fi

    return "$exit_status"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# ------------------------------------------------------------------------------
# Concurrency protection
# ------------------------------------------------------------------------------

acquire_lock() {
    if ! mkdir -- "$LOCK_DIR" 2>/dev/null; then
        local owner="unknown"

        if [[ -f "$LOCK_DIR/pid" ]]; then
            owner="$(cat "$LOCK_DIR/pid" 2>/dev/null || printf 'unknown')"
        fi

        if [[ "$owner" =~ ^[0-9]+$ ]]; then
            if kill -0 "$owner" 2>/dev/null; then
                die "Another backup operation is running (PID $owner)."
            fi

            warn "The existing lock appears stale (PID $owner)."
            warn "Review the lock before removing it manually: $LOCK_DIR"
        fi

        die "Backup lock already exists: $LOCK_DIR"
    fi

    LOCK_ACQUIRED=true

    printf '%s\n' "$$" > "$LOCK_DIR/pid" ||
        die "Could not write lock owner information."

    log "Operation lock acquired."
}

# ------------------------------------------------------------------------------
# Archive exclusions
# ------------------------------------------------------------------------------

build_tar_exclusions() {
    local source_dir="$1"
    local relative_backup=""
    local symlink
    local relative_symlink

    TAR_EXCLUDES=(
        --exclude-vcs

        --exclude='./node_modules'
        --exclude='*/node_modules'

        --exclude='./.venv'
        --exclude='./venv'
        --exclude='./env'
        --exclude='./ENV'
        --exclude='*/.venv'
        --exclude='*/venv'
        --exclude='*/__pycache__'

        --exclude='./.pytest_cache'
        --exclude='./.mypy_cache'
        --exclude='./.ruff_cache'
        --exclude='./.tox'
        --exclude='./.nox'
        --exclude='./.hypothesis'

        --exclude='./.next'
        --exclude='./.nuxt'
        --exclude='./.output'
        --exclude='./.vercel'
        --exclude='./.turbo'

        --exclude='./dist'
        --exclude='./build'
        --exclude='./coverage'
        --exclude='./htmlcov'
        --exclude='./.nyc_output'

        --exclude='./.env'
        --exclude='./.env.*'
        --exclude='*/.env'
        --exclude='*/.env.*'

        --exclude='*.pem'
        --exclude='*.key'
        --exclude='*.p12'
        --exclude='*.pfx'
        --exclude='*.keystore'
        --exclude='*.jks'

        --exclude='credentials.json'
        --exclude='credential.json'
        --exclude='secrets.json'
        --exclude='secret.json'
        --exclude='service-account*.json'

        --exclude='id_rsa'
        --exclude='id_ed25519'
        --exclude='id_ecdsa'
        --exclude='id_dsa'

        --exclude='*.sqlite'
        --exclude='*.sqlite3'
        --exclude='*.db'
        --exclude='*.db-wal'
        --exclude='*.db-shm'
        --exclude='*.db-journal'

        --exclude='*.log'
        --exclude='*.pid'
        --exclude='*.pid.lock'

        --exclude='*.tmp'
        --exclude='*.temp'
        --exclude='*.bak'
        --exclude='*.backup'

        --exclude='*.gguf'
        --exclude='*.safetensors'
        --exclude='*.onnx'
        --exclude='*.pt'
        --exclude='*.pth'

        --exclude='./.agent-backup.lock.d'
        --exclude='*/.agent-backup.lock.d'

        --exclude='./backups'
        --exclude='./backups/*'
    )

    # Exclude the configured backup directory if it is inside the source.
    case "$BACKUP_ROOT/" in
        "$source_dir/"*)
            relative_backup="${BACKUP_ROOT#"$source_dir"/}"

            [[ -n "$relative_backup" ]] ||
                die "Backup directory cannot equal its source."

            TAR_EXCLUDES+=(
                "--exclude=./$relative_backup"
                "--exclude=./$relative_backup/*"
            )
            ;;
    esac

    # Symbolic links are deliberately omitted. This makes the generated
    # archives compatible with the strict link-free restore policy.
    while IFS= read -r -d '' symlink; do
        relative_symlink="${symlink#"$source_dir"/}"

        TAR_EXCLUDES+=(
            "--exclude=./$relative_symlink"
        )

        warn "Excluding symbolic link from backup: $relative_symlink"
    done < <(
        find "$source_dir" \
            -type d \
            \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name __pycache__ -o \
                -name backups \
            \) -prune -o \
            -type l \
            -print0
    )

    # Reject special filesystem entries instead of creating archives
    # that cannot safely be restored.
    if find "$source_dir" \
        -type d \
        \( \
            -name .git -o \
            -name node_modules -o \
            -name .venv -o \
            -name venv -o \
            -name __pycache__ -o \
            -name backups \
        \) -prune -o \
        ! -type f \
        ! -type d \
        ! -type l \
        -print -quit |
        grep -q .
    then
        die "Special filesystem entries were found. Remove or exclude them before backing up."
    fi
}

# ------------------------------------------------------------------------------
# Unique archive naming
# ------------------------------------------------------------------------------

get_archive_path() {
    local prefix="$1"
    local timestamp
    local candidate
    local counter=1

    timestamp="$(date '+%Y%m%d-%H%M%S')"

    candidate="$BACKUP_ROOT/medorbits-${prefix}-${timestamp}.tar.gz"

    while [[ -e "$candidate" || -e "${candidate}.sha256" ]]; do
        candidate="$BACKUP_ROOT/medorbits-${prefix}-${timestamp}-${counter}.tar.gz"
        counter=$((counter + 1))
    done

    printf '%s\n' "$candidate"
}

# ------------------------------------------------------------------------------
# Archive validation
# ------------------------------------------------------------------------------

validate_archive() {
    local archive="$1"

    python3 - "$archive" <<'PY'
import pathlib
import sys
import tarfile

archive_path = pathlib.Path(sys.argv[1])

MAX_MEMBERS = 500_000

try:
    with tarfile.open(archive_path, mode="r:gz") as archive:
        seen = set()
        count = 0

        for member in archive:
            count += 1

            if count > MAX_MEMBERS:
                raise ValueError(
                    f"Archive exceeds the {MAX_MEMBERS}-member limit."
                )

            name = member.name

            if not name or "\x00" in name:
                raise ValueError("Archive contains an invalid member name.")

            if "\\" in name:
                raise ValueError(
                    f"Backslash path is not permitted: {name!r}"
                )

            path = pathlib.PurePosixPath(name)

            if path.is_absolute():
                raise ValueError(
                    f"Absolute archive path is not permitted: {name!r}"
                )

            parts = [part for part in path.parts if part not in ("", ".")]

            if not parts or any(part == ".." for part in parts):
                raise ValueError(
                    f"Path traversal detected: {name!r}"
                )

            normalized = "/".join(parts)

            if normalized in seen:
                raise ValueError(
                    f"Duplicate archive member: {normalized!r}"
                )

            seen.add(normalized)

            if not (member.isfile() or member.isdir()):
                raise ValueError(
                    f"Links and special files are not permitted: {name!r}"
                )

            if member.size < 0:
                raise ValueError(
                    f"Invalid member size: {name!r}"
                )

    print("Archive member validation passed.")

except Exception as exc:
    print(f"Archive validation failed: {exc}", file=sys.stderr)
    sys.exit(1)
PY
}

# ------------------------------------------------------------------------------
# Backup creation
# ------------------------------------------------------------------------------

make_backup() {
    local full="${1:-false}"
    local source_dir
    local archive_type
    local archive
    local checksum_file
    local archive_name
    local archive_size

    if [[ "$full" == true ]]; then
        source_dir="$REPO_ROOT"
        archive_type="repository"
    else
        source_dir="$AGENT_DIR"
        archive_type="local-agent"
    fi

    [[ -d "$source_dir" ]] ||
        die "Backup source directory not found."

    source_dir="$(cd -- "$source_dir" && pwd -P)" ||
        die "Cannot resolve backup source."

    build_tar_exclusions "$source_dir"

    archive="$(get_archive_path "$archive_type")"
    checksum_file="${archive}.sha256"
    archive_name="$(basename -- "$archive")"

    TEMP_ARCHIVE="$(
        mktemp "$BACKUP_ROOT/.medorbits-backup-XXXXXXXXXX.tmp"
    )" || die "Unable to create temporary archive."

    log "Starting backup."
    log "Version: $SCRIPT_VERSION"
    log "Type: $archive_type"
    log "Source: $source_dir"
    log "Destination: $archive"

    if ! tar \
        --format=posix \
        -czf "$TEMP_ARCHIVE" \
        -C "$source_dir" \
        "${TAR_EXCLUDES[@]}" \
        .
    then
        die "Backup archive creation failed."
    fi

    gzip -t "$TEMP_ARCHIVE" ||
        die "Backup compression verification failed."

    validate_archive "$TEMP_ARCHIVE" ||
        die "Generated archive failed safety validation."

    TEMP_CHECKSUM="$(
        mktemp "$BACKUP_ROOT/.medorbits-checksum-XXXXXXXXXX.tmp"
    )" || die "Unable to create temporary checksum."

    (
        cd -- "$BACKUP_ROOT"
        sha256sum "$(basename -- "$TEMP_ARCHIVE")" \
            > "$TEMP_CHECKSUM"
    ) || die "Could not generate backup checksum."

    # Publish archive first, then checksum. If checksum publication fails,
    # remove the archive rather than leaving an apparently complete backup.
    mv -- "$TEMP_ARCHIVE" "$archive" ||
        die "Could not publish backup archive."

    TEMP_ARCHIVE=""

    if ! mv -- "$TEMP_CHECKSUM" "$checksum_file"; then
        rm -f -- "$archive"
        die "Could not publish checksum. Incomplete backup removed."
    fi

    TEMP_CHECKSUM=""

    archive_size="$(du -h "$archive" | awk '{print $1}')"

    log "Backup completed successfully."
    log "Archive: $archive"
    log "Checksum: $checksum_file"
    log "Size: $archive_size"

    rotate_backups
}

# ------------------------------------------------------------------------------
# Backup listing
# ------------------------------------------------------------------------------

list_backups() {
    local archive
    local size
    local checksum_status
    local found=0

    log "Available backup archives:"

    while IFS= read -r -d '' archive; do
        found=1

        size="$(du -h "$archive" | awk '{print $1}')"

        if [[ -f "${archive}.sha256" ]]; then
            checksum_status="checksum available"
        else
            checksum_status="checksum missing"
        fi

        printf '%s | %s | %s\n' \
            "$size" \
            "$checksum_status" \
            "$archive"

    done < <(
        find "$BACKUP_ROOT" \
            -maxdepth 1 \
            -type f \
            -name 'medorbits-*.tar.gz' \
            -print0 |
            sort -z
    )

    if [[ "$found" -eq 0 ]]; then
        log "No backup archives found."
    fi
}

# ------------------------------------------------------------------------------
# Checksum verification
# ------------------------------------------------------------------------------

verify_checksum() {
    local archive="$1"
    local checksum="${archive}.sha256"
    local archive_name

    [[ -f "$checksum" ]] || return 1

    archive_name="$(basename -- "$archive")"

    (
        cd -- "$(dirname -- "$archive")"
        sha256sum --check --status "$(basename -- "$checksum")"
    )
}

# ------------------------------------------------------------------------------
# Backup verification
# ------------------------------------------------------------------------------

verify_backups() {
    local archive
    local failures=0
    local found=0

    while IFS= read -r -d '' archive; do
        found=1

        if ! verify_checksum "$archive"; then
            log "FAIL: Missing or invalid checksum: $archive"
            failures=$((failures + 1))
            continue
        fi

        if ! gzip -t "$archive" 2>/dev/null; then
            log "FAIL: Compression verification failed: $archive"
            failures=$((failures + 1))
            continue
        fi

        if ! validate_archive "$archive" >/dev/null; then
            log "FAIL: Archive safety validation failed: $archive"
            failures=$((failures + 1))
            continue
        fi

        log "PASS: $archive"

    done < <(
        find "$BACKUP_ROOT" \
            -maxdepth 1 \
            -type f \
            -name 'medorbits-*.tar.gz' \
            -print0
    )

    if [[ "$found" -eq 0 ]]; then
        log "No backup archives found."
        return 0
    fi

    [[ "$failures" -eq 0 ]] ||
        die "$failures backup verification check(s) failed."

    log "All backup archives passed verification."
}

# ------------------------------------------------------------------------------
# Backup retention
# ------------------------------------------------------------------------------

rotate_backups() {
    local archive

    if [[ "$RETENTION_DAYS" -eq 0 ]]; then
        log "Automatic backup rotation disabled."
        return 0
    fi

    log "Applying backup retention: $RETENTION_DAYS days."

    while IFS= read -r -d '' archive; do
        log "Expiring backup: $(basename -- "$archive")"

        rm -f -- "$archive" "${archive}.sha256" ||
            die "Could not remove expired backup."
    done < <(
        find "$BACKUP_ROOT" \
            -maxdepth 1 \
            -type f \
            -name 'medorbits-*.tar.gz' \
            -mtime "+$RETENTION_DAYS" \
            -print0
    )
}

# ------------------------------------------------------------------------------
# Restore
# ------------------------------------------------------------------------------

restore_backup() {
    local archive="${1:-}"
    local resolved_archive
    local checksum
    local destination

    [[ -n "$archive" ]] ||
        die "Specify an archive to restore."

    [[ -f "$archive" ]] ||
        die "Archive not found."

    resolved_archive="$(
        cd -- "$(dirname -- "$archive")" &&
        printf '%s/%s\n' "$(pwd -P)" "$(basename -- "$archive")"
    )" || die "Cannot resolve archive path."

    resolved_archive="$(
        cd -- "$(dirname -- "$resolved_archive")" &&
        printf '%s/%s\n' "$(pwd -P)" "$(basename -- "$resolved_archive")"
    )" || die "Cannot canonicalize archive path."

    checksum="${resolved_archive}.sha256"

    log "Inspecting archive: $resolved_archive"

    if [[ -f "$checksum" ]]; then
        verify_checksum "$resolved_archive" ||
            die "Backup checksum verification failed."
    else
        warn "Checksum sidecar is missing. Independent integrity verification is unavailable."
    fi

    gzip -t "$resolved_archive" ||
        die "Archive compression verification failed."

    validate_archive "$resolved_archive" ||
        die "Archive failed safety validation."

    destination="$(
        mktemp -d "$BACKUP_ROOT/restored-$(date '+%Y%m%d-%H%M%S')-XXXXXXXXXX"
    )" || die "Cannot create isolated restore destination."

    chmod 700 "$destination" ||
        die "Cannot restrict restore destination permissions."

    log "Restoring archive."
    log "Destination: $destination"

    if ! tar \
        --extract \
        --gzip \
        --file="$resolved_archive" \
        --directory="$destination" \
        --no-same-owner \
        --no-same-permissions \
        --no-overwrite-dir
    then
        die "Restore failed. Inspect the partial restore at: $destination"
    fi

    log "Restore completed successfully."
    log "Original repository files were not intentionally overwritten."
    log "Restored files are isolated and require manual review."
}

# ------------------------------------------------------------------------------
# Main
# ------------------------------------------------------------------------------

main() {
    local command="${1:-help}"
    shift || true

    case "$command" in
        help|--help|-h)
            usage
            return 0
            ;;

        --version|-V)
            printf 'MedOrbits Local Agent Backup Manager %s\n' \
                "$SCRIPT_VERSION"
            return 0
            ;;
    esac

    require_commands
    validate_configuration

    case "$command" in
        backup)
            local full="false"

            if [[ "${1:-}" == "--full" ]]; then
                full="true"
                shift
            fi

            [[ $# -eq 0 ]] ||
                die "Unknown backup option: $1"

            acquire_lock
            make_backup "$full"
            ;;

        list)
            [[ $# -eq 0 ]] ||
                die "The list command does not accept arguments."

            list_backups
            ;;

        verify)
            [[ $# -eq 0 ]] ||
                die "The verify command does not accept arguments."

            verify_backups
            ;;

        restore)
            [[ $# -eq 1 ]] ||
                die "Usage: $0 restore ARCHIVE.tar.gz"

            acquire_lock
            restore_backup "$1"
            ;;

        *)
            usage
            die "Unknown command: $command"
            ;;
    esac
}

main "$@"
