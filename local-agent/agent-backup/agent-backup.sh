
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits Local Agent -- Backup Manager
# File: /local-agent/agent-backup/agent-backup.sh
# Version: 1.1.0
#
# Purpose:
#   Create timestamped backups of the local-agent directory or full repository.
#   Supports checksums, verification, retention and isolated restoration.
#
# Requirements:
#   Bash 4+
#   tar, gzip, sha256sum, find, date, mktemp, mkdir, rm, mv, du
#
# Usage:
#   ./local-agent/agent-backup/agent-backup.sh backup
#   ./local-agent/agent-backup/agent-backup.sh backup --full
#   ./local-agent/agent-backup/agent-backup.sh list
#   ./local-agent/agent-backup/agent-backup.sh verify
#   ./local-agent/agent-backup/agent-backup.sh restore ARCHIVE.tar.gz
#   ./local-agent/agent-backup/agent-backup.sh --help
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_VERSION="1.1.0"

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P
)"

readonly AGENT_DIR="$(
    cd -- "$SCRIPT_DIR/.." && pwd -P
)"

# ------------------------------------------------------------------------------
# Repository detection
# ------------------------------------------------------------------------------

detect_repo_root() {
    local dir="$AGENT_DIR"

    if [[ -n "${MEDORBITS_REPO_ROOT:-}" ]]; then
        [[ -d "$MEDORBITS_REPO_ROOT" ]] || {
            printf 'ERROR: Repository root does not exist: %s\n' \
                "$MEDORBITS_REPO_ROOT" >&2
            return 1
        }

        cd -- "$MEDORBITS_REPO_ROOT" && pwd -P
        return
    fi

    while [[ "$dir" != "/" ]]; do
        if [[ -d "$dir/.git" || -f "$dir/.git" ]] ||
           [[ -f "$dir/package.json" && -d "$dir/.github" ]]; then
            printf '%s\n' "$dir"
            return 0
        fi

        dir="$(dirname -- "$dir")"
    done

    # Fallback: parent directory of local-agent.
    printf '%s\n' "$(dirname -- "$AGENT_DIR")"
}

readonly REPO_ROOT="$(detect_repo_root)"

BACKUP_ROOT="${MEDORBITS_BACKUP_DIR:-$AGENT_DIR/backups}"

readonly RETENTION_DAYS="${MEDORBITS_BACKUP_RETENTION_DAYS:-30}"

readonly LOCK_DIR="$SCRIPT_DIR/.agent-backup.lock.d"

LOCK_ACQUIRED=false
TEMP_ARCHIVE=""
TEMP_CHECKSUM=""

# ------------------------------------------------------------------------------
# Logging
# ------------------------------------------------------------------------------

log() {
    printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

die() {
    log "ERROR: $*"
    exit 1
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

    # Remove only the lock directory created by this process.
    if [[ "$LOCK_ACQUIRED" == "true" ]]; then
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
# Help
# ------------------------------------------------------------------------------

usage() {
    cat <<'EOF'
MedOrbits Local Agent Backup Manager

Commands:

  backup
      Back up the local-agent directory.

  backup --full
      Back up the complete repository.

  list
      List recognized backup archives.

  verify
      Verify archive checksums and archive readability.

  restore ARCHIVE.tar.gz
      Restore an archive into a new, separate directory.

  --help
      Display this help.

  --version
      Display the script version.

Environment variables:

  MEDORBITS_REPO_ROOT
      Override automatic repository-root detection.

  MEDORBITS_BACKUP_DIR
      Override the backup storage directory.

  MEDORBITS_BACKUP_RETENTION_DAYS
      Backup retention period. Default: 30 days.
      Set to 0 to disable automatic rotation.

Examples:

  ./local-agent/agent-backup/agent-backup.sh backup

  ./local-agent/agent-backup/agent-backup.sh backup --full

  ./local-agent/agent-backup/agent-backup.sh list

  ./local-agent/agent-backup/agent-backup.sh verify

  ./local-agent/agent-backup/agent-backup.sh restore \
      /path/to/medorbits-local-agent-20261129-020000.tar.gz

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
        du
    do
        command -v "$command_name" >/dev/null 2>&1 ||
            die "Required command is missing: $command_name"
    done

    [[ "${BASH_VERSINFO[0]}" -ge 4 ]] ||
        die "Bash 4 or later is required."
}

# ------------------------------------------------------------------------------
# Configuration validation
# ------------------------------------------------------------------------------

validate_configuration() {
    [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] ||
        die "MEDORBITS_BACKUP_RETENTION_DAYS must be a non-negative integer."

    [[ -d "$REPO_ROOT" ]] ||
        die "Repository root does not exist: $REPO_ROOT"

    [[ -d "$AGENT_DIR" ]] ||
        die "Local-agent directory does not exist: $AGENT_DIR"

    mkdir -p -- "$BACKUP_ROOT" ||
        die "Cannot create backup directory: $BACKUP_ROOT"

    BACKUP_ROOT="$(
        cd -- "$BACKUP_ROOT" && pwd -P
    )" || die "Cannot resolve backup directory."

    [[ -n "$BACKUP_ROOT" && "$BACKUP_ROOT" != "/" ]] ||
        die "Unsafe backup directory."
}

# ------------------------------------------------------------------------------
# Concurrency protection
# ------------------------------------------------------------------------------

acquire_lock() {
    if ! mkdir -- "$LOCK_DIR" 2>/dev/null; then
        if [[ -f "$LOCK_DIR/pid" ]]; then
            log "Existing lock owner PID: $(cat "$LOCK_DIR/pid" 2>/dev/null || printf 'unknown')"
        fi

        die "Another backup or restore operation may be running. Review: $LOCK_DIR"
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
    local backup_relative=""

    TAR_EXCLUDES=(
        --exclude='./.git'
        --exclude='./.git/*'
        --exclude='*/.git'
        --exclude='*/.git/*'

        --exclude='./node_modules'
        --exclude='./node_modules/*'
        --exclude='*/node_modules'
        --exclude='*/node_modules/*'

        --exclude='./.venv'
        --exclude='./venv'
        --exclude='./env'
        --exclude='./ENV'
        --exclude='*/.venv'
        --exclude='*/venv'

        --exclude='./__pycache__'
        --exclude='./*/__pycache__'
        --exclude='*/__pycache__'

        --exclude='./.pytest_cache'
        --exclude='./.mypy_cache'
        --exclude='./.ruff_cache'
        --exclude='./.tox'
        --exclude='./.nox'

        --exclude='./.next'
        --exclude='./.turbo'
        --exclude='./dist'
        --exclude='./build'
        --exclude='./coverage'
        --exclude='./htmlcov'

        --exclude='./.env'
        --exclude='./.env.*'
        --exclude='*/.env'
        --exclude='*/.env.*'

        --exclude='*.pem'
        --exclude='*.key'
        --exclude='*.p12'
        --exclude='*.pfx'
        --exclude='*.keystore'

        --exclude='credentials.json'
        --exclude='secrets.json'
        --exclude='service-account*.json'

        --exclude='*.sqlite'
        --exclude='*.sqlite3'
        --exclude='*.db'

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

        --exclude='./.agent-backup.lock.d'
        --exclude='*/.agent-backup.lock.d'
    )

    # Exclude the configured backup directory if it is inside
    # the source directory. This prevents recursive backups.
    case "$BACKUP_ROOT/" in
        "$source_dir/"*)
            backup_relative="${BACKUP_ROOT#"$source_dir"/}"

            [[ -n "$backup_relative" ]] ||
                die "Backup directory cannot equal the backup source."

            TAR_EXCLUDES+=(
                "--exclude=./$backup_relative"
                "--exclude=./$backup_relative/*"
                "--exclude=./$backup_relative/**"
            )
            ;;
    esac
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

    local -a TAR_EXCLUDES=()

    if [[ "$full" == "true" ]]; then
        source_dir="$REPO_ROOT"
        archive_type="repository"
    else
        source_dir="$AGENT_DIR"
        archive_type="local-agent"
    fi

    [[ -d "$source_dir" ]] ||
        die "Backup source directory not found: $source_dir"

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
    log "Type: $archive_type"
    log "Source: $source_dir"
    log "Destination: $archive"

    if ! tar -czf "$TEMP_ARCHIVE" \
        -C "$source_dir" \
        "${TAR_EXCLUDES[@]}" \
        .
    then
        die "Backup archive creation failed."
    fi

    gzip -t "$TEMP_ARCHIVE" ||
        die "Backup compression verification failed."

    # Move the completed archive into its final location.
    # The lock prevents another instance of this script from
    # choosing the same final archive name.
    mv -- "$TEMP_ARCHIVE" "$archive" ||
        die "Could not publish the backup archive."

    TEMP_ARCHIVE=""

    # Generate the checksum in the backup directory so the
    # checksum file contains a relative archive filename.
    TEMP_CHECKSUM="$(
        mktemp "$BACKUP_ROOT/.medorbits-checksum-XXXXXXXXXX.tmp"
    )" || die "Unable to create temporary checksum file."

    (
        cd -- "$BACKUP_ROOT"
        sha256sum "$archive_name" > "$TEMP_CHECKSUM"
    ) || {
        rm -f -- "$archive"
        die "Could not generate backup checksum."
    }

    mv -- "$TEMP_CHECKSUM" "$checksum_file" ||
        die "Could not publish checksum file."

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

    log "Available backup archives:"

    local found=0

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
# Archive verification
# ------------------------------------------------------------------------------

verify_backups() {
    local archive
    local checksum
    local failures=0
    local found=0

    while IFS= read -r -d '' archive; do
        found=1
        checksum="${archive}.sha256"

        if [[ ! -f "$checksum" ]]; then
            log "FAIL: Missing checksum: $archive"
            failures=$((failures + 1))
            continue
        fi

        if ! (
            cd -- "$BACKUP_ROOT"
            sha256sum --check --status "$(basename -- "$checksum")"
        ); then
            log "FAIL: Checksum mismatch: $archive"
            failures=$((failures + 1))
            continue
        fi

        if ! gzip -t "$archive" 2>/dev/null; then
            log "FAIL: Compression verification failed: $archive"
            failures=$((failures + 1))
            continue
        fi

        if ! tar -tzf "$archive" >/dev/null 2>&1; then
            log "FAIL: Archive readability check failed: $archive"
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
# Backup rotation
# ------------------------------------------------------------------------------

rotate_backups() {
    [[ "$RETENTION_DAYS" -gt 0 ]] || {
        log "Automatic backup rotation disabled."
        return 0
    }

    log "Removing backup archives older than $RETENTION_DAYS days."

    local archive

    while IFS= read -r -d '' archive; do
        log "Expiring: $archive"

        rm -f -- "$archive" "${archive}.sha256" ||
            die "Could not remove expired backup: $archive"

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
# Archive safety validation
# ------------------------------------------------------------------------------

validate_archive_paths() {
    local archive="$1"
    local member
    local listing

    listing="$(mktemp "${TMPDIR:-/tmp}/medorbits-archive-list.XXXXXXXXXX")" ||
        die "Unable to create archive inspection file."

    if ! tar -tzf "$archive" > "$listing"; then
        rm -f -- "$listing"
        die "Cannot read archive contents."
    fi

    while IFS= read -r member; do
        case "$member" in
            /*|..|../*|*/../*|*/..)
                rm -f -- "$listing"
                die "Unsafe archive path detected: $member"
                ;;
        esac
    done < "$listing"

    rm -f -- "$listing"

    # Reject symbolic and hard links. This avoids link-based
    # extraction escapes and keeps restoration predictable.
    listing="$(mktemp "${TMPDIR:-/tmp}/medorbits-archive-types.XXXXXXXXXX")" ||
        die "Unable to create archive type inspection file."

    if ! tar -tvzf "$archive" > "$listing"; then
        rm -f -- "$listing"
        die "Cannot inspect archive entry types."
    fi

    while IFS= read -r member; do
        case "${member:0:1}" in
            l|h)
                rm -f -- "$listing"
                die "Symbolic or hard links are not permitted in restore archives."
                ;;
        esac
    done < "$listing"

    rm -f -- "$listing"
}

# ------------------------------------------------------------------------------
# Restore
# ------------------------------------------------------------------------------

restore_backup() {
    local archive="${1:-}"
    local resolved_archive
    local checksum
    local destination
    local archive_name

    [[ -n "$archive" ]] ||
        die "Specify an archive to restore."

    [[ -f "$archive" ]] ||
        die "Archive not found: $archive"

    resolved_archive="$(
        cd -- "$(dirname -- "$archive")" &&
        printf '%s/%s\n' "$(pwd -P)" "$(basename -- "$archive")"
    )" || die "Cannot resolve archive path."

    resolved_archive="$(cd -- "$(dirname -- "$resolved_archive")" && pwd -P)/$(basename -- "$resolved_archive")"

    archive_name="$(basename -- "$resolved_archive")"
    checksum="${resolved_archive}.sha256"

    log "Checking archive: $resolved_archive"

    if [[ -f "$checksum" ]]; then
        if ! (
            cd -- "$(dirname -- "$resolved_archive")"
            sha256sum --check "$(basename -- "$checksum")"
        ); then
            die "Backup checksum verification failed."
        fi
    else
        log "WARNING: No checksum sidecar found. Integrity cannot be independently verified."
    fi

    gzip -t "$resolved_archive" ||
        die "Archive compression verification failed."

    validate_archive_paths "$resolved_archive"

    destination="$(
        mktemp -d "$BACKUP_ROOT/restored-$(date '+%Y%m%d-%H%M%S')-XXXXXXXXXX"
    )" || die "Cannot create restore destination."

    chmod 700 "$destination" ||
        die "Cannot restrict restore destination permissions."

    log "Restoring archive: $archive_name"
    log "Destination: $destination"

    if ! tar -xzf "$resolved_archive" \
        --no-same-owner \
        --no-same-permissions \
        --no-overwrite-dir \
        -C "$destination"
    then
        die "Restore failed. Inspect the partial restore at: $destination"
    fi

    log "Restore completed successfully."
    log "Original repository files were not intentionally overwritten."
    log "Review restored files before copying them into production."
}

# ------------------------------------------------------------------------------
# Main
# ------------------------------------------------------------------------------

main() {
    local command="${1:-help}"
    shift || true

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

        help|--help|-h)
            usage
            ;;

        --version|-V)
            printf 'MedOrbits Local Agent Backup Manager %s\n' \
                "$SCRIPT_VERSION"
            ;;

        *)
            usage
            die "Unknown command: $command"
            ;;
    esac
}

main "$@"
