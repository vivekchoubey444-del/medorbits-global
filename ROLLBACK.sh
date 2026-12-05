
#!/usr/bin/env bash

# ============================================================
# MedOrbits -- Conservative Git Recovery and Rollback Helper
#
# File: /ROLLBACK.sh
# Version: 2.2.0
#
# Purpose:
# - Inspect repository state.
# - Preview tracked-file restoration.
# - Create and verify an external working-file backup.
# - Restore tracked files to the current HEAD.
#
# Commands:
#   bash ROLLBACK.sh --status
#   bash ROLLBACK.sh --preview
#   bash ROLLBACK.sh --backup
#   bash ROLLBACK.sh --restore
#   bash ROLLBACK.sh --help
#
# Safety:
# - Status and preview do not modify repository files.
# - Backup is created outside the repository.
# - Backup includes hidden, untracked and ignored working files.
# - Git metadata is excluded from the backup.
# - Backup archive integrity and listing are checked.
# - Restore requires explicit typed confirmation.
# - Restore refuses unresolved merge conflicts.
# - Restore refuses detected untracked/ignored path obstructions.
# - Restore requires a verified external backup.
# - Restore targets tracked files only.
# - No branch reset, history rewriting, commit or push.
#
# Requirements:
# Bash 4+, Git, GNU tar, gzip and standard Unix utilities.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="${0##*/}"
readonly SCRIPT_VERSION="2.2.0"

MODE="--status"
REPO_ROOT=""
BACKUP_DIR=""
BACKUP_ARCHIVE=""
TIMESTAMP="$(date '+%Y%m%d-%H%M%S')"

TEMP_FILES=()
TEMP_DIRS=()

# ============================================================
# 01. LOGGING AND ERROR HANDLING
# ============================================================

log() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 1
}

cleanup() {
    local item

    for item in "${TEMP_FILES[@]}"; do
        if [[ -n "$item" && -f "$item" ]]; then
            rm -f -- "$item" 2>/dev/null || true
        fi
    done

    for item in "${TEMP_DIRS[@]}"; do
        if [[ -n "$item" && -d "$item" ]]; then
            rm -rf -- "$item" 2>/dev/null || true
        fi
    done
}

on_error() {
    local exit_code=$?
    local line_number="${1:-unknown}"

    printf '[ERROR] %s failed near line %s (exit %s).\n' \
        "$SCRIPT_NAME" "$line_number" "$exit_code" >&2

    if [[ "$MODE" == "--restore" ]]; then
        warn "Inspect Git status before attempting another recovery."
        warn "Preserve the external backup if restoration began."
    fi

    exit "$exit_code"
}

trap cleanup EXIT
trap 'on_error "$LINENO"' ERR

# ============================================================
# 02. HELP
# ============================================================

usage() {
    cat <<'USAGE'
MedOrbits -- Conservative Git Recovery and Rollback Helper

Usage:
  bash ROLLBACK.sh [COMMAND]

Commands:
  --status     Display branch, HEAD, changes and conflict status
  --preview    Preview tracked-file restoration and affected paths
  --backup     Create and verify an external working-file backup
  --restore    Back up, confirm and restore tracked files to HEAD
  --help       Display this help

Environment:
  ROLLBACK_BACKUP_DIR

  Optional backup destination. Must be outside the repository.

Examples:
  bash ROLLBACK.sh --status
  bash ROLLBACK.sh --preview
  bash ROLLBACK.sh --backup

  ROLLBACK_BACKUP_DIR="$HOME/MedOrbits-Recovery" \
    bash ROLLBACK.sh --backup

Restore safety:

1. Review --status and --preview.
2. Preserve important working files.
3. Resolve or separately preserve merge conflicts.
4. Run --restore and read the confirmation prompt carefully.
5. Keep the external backup until recovery is confirmed.

The restore operation targets tracked files using current HEAD.
It does not reset commits, change branches, commit or push.

The archive may contain credentials, private documents, .env files,
ignored files and other sensitive data. Store it securely.

The archive is checked for gzip integrity and readable tar listing.
It is not extracted automatically.
USAGE
}

# ============================================================
# 03. DEPENDENCY CHECKS
# ============================================================

require_command() {
    command -v "$1" >/dev/null 2>&1 ||
        die "Required command not found: $1"
}

check_dependencies() {
    local command_name

    for command_name in \
        git \
        tar \
        gzip \
        date \
        mkdir \
        chmod \
        mktemp \
        cp \
        mv \
        rm \
        dirname \
        grep
    do
        require_command "$command_name"
    done

    tar --version 2>/dev/null | grep -q 'GNU tar' ||
        die "GNU tar is required. Install or use an environment with GNU tar."
}

# ============================================================
# 04. REPOSITORY DETECTION
# ============================================================

find_repo_root() {
    git rev-parse --show-toplevel 2>/dev/null ||
        die "Run this script from inside a Git repository."
}

ensure_repository_has_commit() {
    git -C "$REPO_ROOT" rev-parse --verify HEAD >/dev/null 2>&1 ||
        die "This repository has no valid HEAD commit."
}

ensure_worktree_available() {
    local is_worktree

    is_worktree="$(
        git -C "$REPO_ROOT" rev-parse --is-inside-work-tree 2>/dev/null
    )" || die "Cannot identify this Git working tree."

    [[ "$is_worktree" == "true" ]] ||
        die "The selected directory is not a Git working tree."
}

# ============================================================
# 05. REPOSITORY STATE
# ============================================================

current_branch() {
    local branch

    branch="$(
        git -C "$REPO_ROOT" symbolic-ref \
            --quiet --short HEAD 2>/dev/null || true
    )"

    if [[ -n "$branch" ]]; then
        printf '%s\n' "$branch"
    else
        printf '%s\n' "(detached HEAD)"
    fi
}

current_head() {
    git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null ||
        printf '%s\n' "(unavailable)"
}

has_unmerged_paths() {
    local output

    output="$(
        git -C "$REPO_ROOT" ls-files --unmerged
    )" || die "Unable to inspect merge-conflict state."

    [[ -n "$output" ]]
}

show_status() {
    log "Repository: $REPO_ROOT"
    log "Script version: $SCRIPT_VERSION"
    log "Branch: $(current_branch)"
    log "HEAD: $(current_head)"

    printf '\n--- Git status ---\n'
    git -C "$REPO_ROOT" status --short --branch

    printf '\n--- Unmerged paths ---\n'

    if has_unmerged_paths; then
        git -C "$REPO_ROOT" ls-files --unmerged
        warn "Unresolved conflicts detected."
        warn "Restore mode refuses to proceed."
    else
        printf 'No unmerged paths reported by Git.\n'
    fi

    printf '\n--- Unstaged tracked changes ---\n'
    git -C "$REPO_ROOT" diff --stat

    printf '\n--- Staged changes ---\n'
    git -C "$REPO_ROOT" diff --cached --stat

    printf '\n--- Untracked files ---\n'
    git -C "$REPO_ROOT" ls-files --others --exclude-standard

    printf '\n--- Ignored files ---\n'
    git -C "$REPO_ROOT" ls-files \
        --others --ignored --exclude-standard
}

# ============================================================
# 06. RESTORE PREVIEW
# ============================================================

preview_restore() {
    printf '%s\n' \
        '--- Preview: tracked working-tree changes ---' \
        'Review the following paths before using restore mode.'

    printf '\n--- Unstaged tracked changes ---\n'
    git -C "$REPO_ROOT" diff --name-status

    printf '\n--- Staged changes ---\n'
    git -C "$REPO_ROOT" diff --cached --name-status

    printf '\n--- Deleted tracked paths ---\n'
    git -C "$REPO_ROOT" ls-files --deleted

    printf '\n--- Untracked files ---\n'
    git -C "$REPO_ROOT" ls-files --others --exclude-standard

    printf '\n--- Ignored files ---\n'
    git -C "$REPO_ROOT" ls-files \
        --others --ignored --exclude-standard

    cat <<'PLAN'

--- Restore plan ---

1. Inspect and preserve important working files.
2. Resolve or separately preserve merge conflicts.
3. Check for untracked and ignored path obstructions.
4. Create an external archive backup.
5. Verify the backup archive.
6. Require explicit typed confirmation.
7. Restore tracked working-tree and index files from current HEAD.
8. Report final repository status.

Important:

- Staged changes will be discarded from the index.
- Unstaged tracked changes will be discarded.
- Deleted tracked files present in HEAD will be restored.
- Untracked files are not deliberately deleted.
- Ignored files are not deliberately deleted.
- Untracked or ignored files can obstruct restoration.
- Branches, commits and remote history are not rewritten.

PLAN
}

# ============================================================
# 07. BACKUP PATH VALIDATION
# ============================================================

path_is_inside_repository() {
    local candidate="$1"

    case "$candidate" in
        "$REPO_ROOT"|"$REPO_ROOT"/*)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

prepare_backup_directory() {
    local requested_dir

    requested_dir="${ROLLBACK_BACKUP_DIR:-$(dirname "$REPO_ROOT")/rollback-backups}"

    if [[ "$requested_dir" != /* ]]; then
        requested_dir="$PWD/$requested_dir"
    fi

    mkdir -p -- "$requested_dir" ||
        die "Cannot create backup directory."

    BACKUP_DIR="$(cd "$requested_dir" && pwd -P)" ||
        die "Cannot resolve backup directory."

    if path_is_inside_repository "$BACKUP_DIR"; then
        die "Backup destination must be outside the repository: $BACKUP_DIR"
    fi

    chmod 700 "$BACKUP_DIR" ||
        die "Cannot restrict permissions on backup directory."
}

# ============================================================
# 08. BACKUP CREATION AND VERIFICATION
# ============================================================

create_backup() {
    local archive_name
    local partial_archive
    local manifest_file
    local status_file
    local head_file
    local branch_file
    local final_manifest
    local final_status
    local final_head
    local final_branch

    check_dependencies
    prepare_backup_directory

    archive_name="${REPO_ROOT##*/}-$TIMESTAMP-$$.tar.gz"
    BACKUP_ARCHIVE="$BACKUP_DIR/$archive_name"

    [[ ! -e "$BACKUP_ARCHIVE" ]] ||
        die "Backup already exists: $BACKUP_ARCHIVE"

    partial_archive="$(
        mktemp "$BACKUP_DIR/.rollback-archive.XXXXXX"
    )"

    manifest_file="$(
        mktemp "$BACKUP_DIR/.rollback-manifest.XXXXXX"
    )"

    status_file="$(
        mktemp "$BACKUP_DIR/.rollback-status.XXXXXX"
    )"

    head_file="$(
        mktemp "$BACKUP_DIR/.rollback-head.XXXXXX"
    )"

    branch_file="$(
        mktemp "$BACKUP_DIR/.rollback-branch.XXXXXX"
    )"

    TEMP_FILES+=(
        "$partial_archive"
        "$manifest_file"
        "$status_file"
        "$head_file"
        "$branch_file"
    )

    log "Repository: $REPO_ROOT"
    log "Backup directory: $BACKUP_DIR"
    log "Preparing working-file archive..."

    # Capture repository state for recovery diagnostics.
    git -C "$REPO_ROOT" status --porcelain=v2 --branch > "$status_file"
    git -C "$REPO_ROOT" rev-parse HEAD > "$head_file"
    current_branch > "$branch_file"

    {
        printf 'MedOrbits rollback backup\n'
        printf 'Created: %s\n' "$(date -Is)"
        printf 'Repository: %s\n' "$REPO_ROOT"
        printf 'Branch: %s\n' "$(cat "$branch_file")"
        printf 'HEAD: %s\n' "$(cat "$head_file")"
        printf '\nGit status:\n'
        cat "$status_file"
        printf '\nArchive contents:\n'
        printf 'Working files excluding version-control metadata.\n'
    } > "$manifest_file"

    # Archive the working tree, including hidden, untracked and ignored
    # files. GNU tar's --exclude-vcs excludes Git metadata.
    #
    # Symbolic links are archived as links; they are not followed.
    # Close editors and avoid changing files during this operation.
    tar \
        --exclude-vcs \
        -czf "$partial_archive" \
        -C "$REPO_ROOT" \
        .

    [[ -s "$partial_archive" ]] ||
        die "Backup archive is empty or missing."

    gzip -t "$partial_archive" ||
        die "Backup archive failed gzip integrity verification."

    tar -tzf "$partial_archive" >/dev/null ||
        die "Backup archive listing verification failed."

    chmod 600 "$partial_archive" ||
        die "Cannot restrict permissions on backup archive."

    # Publish the completed archive.
    mv -- "$partial_archive" "$BACKUP_ARCHIVE" ||
        die "Could not publish completed backup archive."

    final_manifest="${BACKUP_ARCHIVE%.tar.gz}.manifest.txt"
    final_status="${BACKUP_ARCHIVE%.tar.gz}.git-status.txt"
    final_head="${BACKUP_ARCHIVE%.tar.gz}.head.txt"
    final_branch="${BACKUP_ARCHIVE%.tar.gz}.branch.txt"

    cp -- "$manifest_file" "$final_manifest"
    cp -- "$status_file" "$final_status"
    cp -- "$head_file" "$final_head"
    cp -- "$branch_file" "$final_branch"

    chmod 600 \
        "$final_manifest" \
        "$final_status" \
        "$final_head" \
        "$final_branch"

    [[ -s "$BACKUP_ARCHIVE" ]] ||
        die "Published backup archive is missing or empty."

    gzip -t "$BACKUP_ARCHIVE" ||
        die "Published backup archive failed verification."

    tar -tzf "$BACKUP_ARCHIVE" >/dev/null ||
        die "Published backup archive listing verification failed."

    log "Backup created and verified."
    log "Archive: $BACKUP_ARCHIVE"
    log "Manifest: $final_manifest"
    log "Git status snapshot: $final_status"
    log "HEAD snapshot: $final_head"
    log "Branch snapshot: $final_branch"

    warn "The backup may contain secrets and private documents."
    warn "Keep it private and never commit it to the repository."
}

# ============================================================
# 09. RESTORE SAFETY CHECKS
# ============================================================

check_restore_prerequisites() {
    ensure_repository_has_commit
    ensure_worktree_available

    if has_unmerged_paths; then
        die "Unresolved merge conflicts detected. Preserve or resolve them before restoring."
    fi

    log "Current HEAD: $(git -C "$REPO_ROOT" rev-parse HEAD)"
}

# Compare paths from HEAD with untracked and ignored working-tree files.
# A path collision can prevent Git from restoring a tracked file safely.
check_restore_obstructions() {
    local -a tracked_paths=()
    local -a other_paths=()
    local tracked
    local other
    local collision_found=0

    while IFS= read -r -d '' tracked; do
        tracked_paths+=("$tracked")
    done < <(
        git -C "$REPO_ROOT" ls-tree -r --name-only -z HEAD
    )

    while IFS= read -r -d '' other; do
        other_paths+=("$other")
    done < <(
        git -C "$REPO_ROOT" ls-files \
            --others --ignored --exclude-standard -z
    )

    for tracked in "${tracked_paths[@]}"; do
        for other in "${other_paths[@]}"; do
            if [[ "$tracked" == "$other" ||
                  "$tracked" == "$other/"* ||
                  "$other" == "$tracked/"* ]]; then

                warn "Potential restore obstruction:"
                warn "  HEAD path: $tracked"
                warn "  Other path: $other"

                collision_found=1
            fi
        done
    done

    if [[ "$collision_found" -ne 0 ]]; then
        die "Potential untracked/ignored path obstruction detected. Preserve or move the conflicting files manually, then run --preview again."
    fi

    log "No untracked or ignored path collisions detected."
}

confirm_restore() {
    local confirmation

    printf '\n'

    warn "This operation discards staged and unstaged tracked changes."
    warn "Untracked and ignored files are not deliberately deleted."
    warn "A verified external archive backup will be created first."

    printf '\n'

    git -C "$REPO_ROOT" status --short --branch

    printf '\nType exactly RESTORE-TRACKED-FILES to continue: '

    IFS= read -r confirmation ||
        die "No confirmation received."

    [[ "$confirmation" == "RESTORE-TRACKED-FILES" ]] ||
        die "Confirmation did not match. No restore performed."
}

# ============================================================
# 10. TRACKED FILE RESTORATION
# ============================================================

restore_tracked_files() {
    check_restore_prerequisites
    check_restore_obstructions

    printf '\n--- Restore preview ---\n'
    preview_restore

    confirm_restore

    # Back up after explicit confirmation and before restoration.
    create_backup

    [[ -s "$BACKUP_ARCHIVE" ]] ||
        die "No verified backup archive exists. Restore cancelled."

    gzip -t "$BACKUP_ARCHIVE" ||
        die "Backup integrity check failed. Restore cancelled."

    tar -tzf "$BACKUP_ARCHIVE" >/dev/null ||
        die "Backup listing check failed. Restore cancelled."

    log "Restoring tracked files from current HEAD..."

    git -C "$REPO_ROOT" restore \
        --source=HEAD \
        --worktree \
        --staged \
        -- .

    log "Git restore command completed."

    printf '\n--- Final status ---\n'
    git -C "$REPO_ROOT" status --short --branch

    printf '\n--- Recovery backup ---\n'
    printf '%s\n' "$BACKUP_ARCHIVE"

    log "No branch reset, commit rewrite, commit or push was performed."

    warn "Review final status before continuing development."
    warn "Keep the backup until you have confirmed the recovered files."
}

# ============================================================
# 11. MAIN ENTRY POINT
# ============================================================

main() {
    if [[ "$#" -gt 1 ]]; then
        usage
        die "Supply no more than one command."
    fi

    if [[ "$#" -eq 1 ]]; then
        MODE="$1"
    fi

    case "$MODE" in
        --help|-h)
            usage
            exit 0
            ;;

        --status|--preview|--backup|--restore)
            ;;

        *)
            usage
            die "Unknown command: $MODE"
            ;;
    esac

    check_dependencies

    REPO_ROOT="$(find_repo_root)"
    REPO_ROOT="$(cd "$REPO_ROOT" && pwd -P)"

    ensure_worktree_available

    case "$MODE" in
        --status)
            show_status
            ;;

        --preview)
            show_status
            printf '\n'
            preview_restore
            ;;

        --backup)
            ensure_repository_has_commit
            create_backup
            ;;

        --restore)
            restore_tracked_files
            ;;
    esac
}

main "$@"

# ============================================================
# END OF MEDORBITS ROLLBACK HELPER
# ============================================================
