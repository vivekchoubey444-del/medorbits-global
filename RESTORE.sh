
#!/usr/bin/env bash

# ============================================================
# MedOrbits Safe Restore Utility
#
# File: /RESTORE.sh
# Version: 2.0.0
#
# Purpose:
#   Inspect repository state, create and verify recovery backups,
#   and optionally create a new branch at a selected Git commit.
#
# Safety:
#   - Never runs git reset --hard.
#   - Never runs git clean.
#   - Never commits or pushes.
#   - Never intentionally deletes repository files.
#   - Never automatically applies recovery patches.
#   - Refuses uncommitted changes and merge conflicts.
#   - Checks untracked and ignored path obstructions.
#   - Creates backups outside the repository.
#   - Verifies backup artifacts where possible.
#
# Usage:
#   bash RESTORE.sh
#   bash RESTORE.sh inspect
#   bash RESTORE.sh backup
#   bash RESTORE.sh restore-commit COMMIT_HASH
#   bash RESTORE.sh help
#
# Optional:
#   RESTORE_BACKUP_DIR=/absolute/path bash RESTORE.sh backup
#
# Requirements:
#   Bash 4+, Git, GNU tar, gzip and standard Unix utilities.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="RESTORE.sh"
readonly SCRIPT_VERSION="2.0.0"
readonly TIMESTAMP="$(date '+%Y%m%d-%H%M%S')"

ROOT=""
BACKUP_PARENT=""
BACKUP_PATH=""
TEMP_DIR=""

# ============================================================
# 01. LOGGING AND ERROR HANDLING
# ============================================================

log() {
    printf '[RESTORE] %s\n' "$*"
}

warn() {
    printf '[RESTORE][WARNING] %s\n' "$*" >&2
}

die() {
    printf '[RESTORE][ERROR] %s\n' "$*" >&2
    exit 1
}

cleanup() {
    # TEMP_DIR is assigned only from mktemp -d.
    # Never use this variable for repository or backup paths.
    if [[ -n "${TEMP_DIR:-}" &&
          -d "$TEMP_DIR" &&
          ! -L "$TEMP_DIR" ]]; then
        rm -rf -- "$TEMP_DIR" 2>/dev/null || true
    fi
}

on_error() {
    local exit_code=$?
    local line_number="${1:-unknown}"

    printf '[RESTORE][ERROR] Failure near line %s (exit %s).\n' \
        "$line_number" "$exit_code" >&2

    if [[ -n "${BACKUP_PATH:-}" ]]; then
        warn "Preserve any backup already created at: $BACKUP_PATH"
    fi

    exit "$exit_code"
}

trap cleanup EXIT
trap 'on_error "$LINENO"' ERR

# ============================================================
# 02. DEPENDENCY CHECKS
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
        basename \
        grep \
        cat
    do
        require_command "$command_name"
    done

    tar --version 2>/dev/null | grep -q 'GNU tar' ||
        die "GNU tar is required."
}

# ============================================================
# 03. REPOSITORY DETECTION
# ============================================================

find_repository() {
    git rev-parse --show-toplevel 2>/dev/null ||
        die "Run this script from inside a Git repository."
}

check_repository() {
    git -C "$ROOT" rev-parse --is-inside-work-tree \
        >/dev/null 2>&1 ||
        die "The selected directory is not a Git working tree."

    git -C "$ROOT" rev-parse --verify HEAD \
        >/dev/null 2>&1 ||
        die "The repository does not have a valid HEAD commit."
}

# ============================================================
# 04. REPOSITORY STATUS
# ============================================================

show_status() {
    log "MedOrbits Restore Utility $SCRIPT_VERSION"
    log "Repository: $ROOT"

    printf '\n--- Current branch ---\n'
    git -C "$ROOT" branch --show-current ||
        warn "Unable to read the current branch."

    printf '\n--- HEAD commit ---\n'
    git -C "$ROOT" log -1 --format='%H%n%s' ||
        warn "Unable to read HEAD."

    printf '\n--- Git status ---\n'
    git -C "$ROOT" status --short --branch ||
        warn "Unable to read Git status."

    printf '\n--- Staged changes ---\n'
    git -C "$ROOT" diff --cached --stat

    printf '\n--- Unstaged changes ---\n'
    git -C "$ROOT" diff --stat

    printf '\n--- Unresolved merge conflicts ---\n'

    if git -C "$ROOT" ls-files --unmerged | grep -q .; then
        git -C "$ROOT" ls-files --unmerged
        warn "Unresolved merge conflicts exist."
    else
        printf 'None detected.\n'
    fi

    printf '\n--- Untracked, non-ignored files ---\n'
    git -C "$ROOT" ls-files --others --exclude-standard

    printf '\n--- Ignored files ---\n'
    git -C "$ROOT" ls-files \
        --others --ignored --exclude-standard

    printf '\n--- Working tree summary ---\n'

    if [[ -n "$(
        git -C "$ROOT" status --porcelain=v1
    )" ]]; then
        log "Working tree has tracked or untracked changes."
    else
        log "No tracked or non-ignored untracked changes detected."
    fi
}

# ============================================================
# 05. BACKUP DESTINATION VALIDATION
# ============================================================

prepare_backup_parent() {
    local requested_parent

    if [[ -n "${RESTORE_BACKUP_DIR:-}" ]]; then
        requested_parent="$RESTORE_BACKUP_DIR"

        [[ "$requested_parent" == /* ]] ||
            die "RESTORE_BACKUP_DIR must be an absolute path."
    else
        requested_parent="$(dirname "$ROOT")/.agent-backups"
    fi

    mkdir -p -- "$requested_parent" ||
        die "Cannot create backup parent directory."

    BACKUP_PARENT="$(
        cd "$requested_parent" && pwd -P
    )" || die "Cannot resolve backup parent directory."

    case "$BACKUP_PARENT" in
        "$ROOT"|"$ROOT"/*)
            die "Backup directory must be outside the repository: $BACKUP_PARENT"
            ;;
    esac

    chmod 700 "$BACKUP_PARENT" ||
        die "Cannot restrict backup parent directory permissions."
}

# ============================================================
# 06. BACKUP ARTIFACT VERIFICATION
# ============================================================

verify_file() {
    local file="$1"

    [[ -f "$file" && -r "$file" ]] ||
        die "Required backup artifact is missing or unreadable: $file"
}

verify_backup() {
    local path="$1"

    [[ -d "$path" && ! -L "$path" ]] ||
        die "Backup directory is missing or invalid: $path"

    log "Verifying backup artifacts..."

    verify_file "$path/unstaged.patch"
    verify_file "$path/staged.patch"
    verify_file "$path/status.txt"
    verify_file "$path/head.txt"
    verify_file "$path/branch.txt"
    verify_file "$path/recent-commits.txt"
    verify_file "$path/README.txt"

    # Verify that the recorded commit is syntactically valid.
    local recorded_head
    recorded_head="$(cat "$path/head.txt")"

    git -C "$ROOT" cat-file -e "${recorded_head}^{commit}" ||
        die "Recorded HEAD commit is not available in the repository."

    if [[ -f "$path/repository.bundle" ]]; then
        git -C "$ROOT" bundle verify "$path/repository.bundle" ||
            die "Git bundle verification failed."
    else
        warn "Git bundle unavailable; commit-history backup is incomplete."
    fi

    if [[ -f "$path/untracked-files.tar.gz" ]]; then
        gzip -t "$path/untracked-files.tar.gz" ||
            die "Untracked-file archive failed gzip verification."

        tar -tzf "$path/untracked-files.tar.gz" >/dev/null ||
            die "Untracked-file archive listing verification failed."
    fi

    log "Required backup artifacts verified."
}

# ============================================================
# 07. BACKUP CREATION
# ============================================================

create_backup() {
    local backup_name
    local untracked_list
    local backup_head
    local backup_branch
    local status_after_backup

    prepare_backup_parent

    backup_name="${ROOT##*/}-restore-${TIMESTAMP}-$$"
    BACKUP_PATH="$BACKUP_PARENT/$backup_name"

    [[ ! -e "$BACKUP_PATH" ]] ||
        die "Backup destination already exists: $BACKUP_PATH"

    mkdir -m 700 -- "$BACKUP_PATH" ||
        die "Cannot create backup directory."

    log "Creating recovery backup: $BACKUP_PATH"

    backup_head="$(
        git -C "$ROOT" rev-parse HEAD
    )" || die "Could not record HEAD."

    backup_branch="$(
        git -C "$ROOT" symbolic-ref --quiet --short HEAD 2>/dev/null ||
            printf '%s' '(detached HEAD)'
    )"

    # Capture unstaged tracked-file differences.
    git -C "$ROOT" diff --binary \
        > "$BACKUP_PATH/unstaged.patch" ||
        die "Could not write unstaged patch."

    # Capture staged changes separately.
    git -C "$ROOT" diff --cached --binary \
        > "$BACKUP_PATH/staged.patch" ||
        die "Could not write staged patch."

    # Record status, including untracked files.
    git -C "$ROOT" status --porcelain=v1 --untracked-files=all \
        > "$BACKUP_PATH/status.txt" ||
        die "Could not record Git status."

    printf '%s\n' "$backup_head" \
        > "$BACKUP_PATH/head.txt"

    printf '%s\n' "$backup_branch" \
        > "$BACKUP_PATH/branch.txt"

    git -C "$ROOT" log -20 --oneline --decorate \
        > "$BACKUP_PATH/recent-commits.txt" ||
        die "Could not record recent commits."

    # Capture reachable Git history and references.
    if git -C "$ROOT" bundle create \
        "$BACKUP_PATH/repository.bundle" --all; then

        git -C "$ROOT" bundle verify \
            "$BACKUP_PATH/repository.bundle" ||
            die "Git bundle was created but could not be verified."
    else
        warn "Git bundle creation failed. Other backup artifacts are retained."
    fi

    # Archive untracked, non-ignored files.
    # NUL-delimited paths support spaces and newline characters.
    TEMP_DIR="$(
        mktemp -d "${TMPDIR:-/tmp}/medorbits-restore.XXXXXX"
    )" || die "Could not create temporary directory."

    untracked_list="$TEMP_DIR/untracked-files.list"

    git -C "$ROOT" ls-files --others --exclude-standard -z \
        > "$untracked_list" ||
        die "Could not enumerate untracked files."

    if [[ -s "$untracked_list" ]]; then
        tar --null -T "$untracked_list" \
            -czf "$BACKUP_PATH/untracked-files.tar.gz" \
            -C "$ROOT" ||
            die "Could not archive untracked files."
    else
        log "No untracked, non-ignored files found."
    fi

    cat > "$BACKUP_PATH/README.txt" <<EOF
MedOrbits recovery backup
Version: ${SCRIPT_VERSION}
Created: ${TIMESTAMP}
Repository: ${ROOT}
Original HEAD: ${backup_head}
Original branch: ${backup_branch}

Contents:
- unstaged.patch: tracked unstaged changes
- staged.patch: staged changes
- status.txt: Git status including untracked paths
- head.txt: original HEAD commit
- branch.txt: original branch
- recent-commits.txt: recent commit history
- repository.bundle: reachable Git history, if creation succeeded
- untracked-files.tar.gz: untracked non-ignored files, if present

Limitations:
- Ignored files are not included.
- .env files may be ignored and are not automatically backed up.
- Git LFS object contents may not be included in the bundle.
- Submodule working-tree changes are not included.
- Uncommitted changes inside submodules are not included.
- This backup does not automatically restore patches or files.
- Database contents are not included.

Keep another copy in independent secure storage.
EOF

    chmod 600 "$BACKUP_PATH"/* ||
        die "Could not restrict backup artifact permissions."

    # Verify the recorded repository state did not change during backup.
    status_after_backup="$(
        git -C "$ROOT" status --porcelain=v1 --untracked-files=all
    )"

    if [[ "$status_after_backup" != "$(
        cat "$BACKUP_PATH/status.txt"
    )" ]]; then
        die "Repository changed during backup. Preserve the backup and retry after reviewing the working tree."
    fi

    if [[ "$(git -C "$ROOT" rev-parse HEAD)" != "$backup_head" ]]; then
        die "HEAD changed during backup. Preserve the backup and investigate."
    fi

    verify_backup "$BACKUP_PATH"

    log "Backup completed successfully."
    log "Backup directory: $BACKUP_PATH"

    warn "Ignored files are not included."
    warn "Protect .env files and other ignored secrets separately."
    warn "Copy this backup to independent secure storage."
}

# ============================================================
# 08. RESTORE TARGET VALIDATION
# ============================================================

validate_target_commit() {
    local target="$1"

    git -C "$ROOT" cat-file -e "${target}^{commit}" 2>/dev/null ||
        die "Requested commit does not exist in this repository."

    git -C "$ROOT" rev-parse --verify "${target}^{commit}" ||
        die "Could not resolve requested commit."
}

ensure_clean_worktree() {
    local status

    status="$(
        git -C "$ROOT" status --porcelain=v1 --untracked-files=all
    )" || die "Could not inspect working tree."

    [[ -z "$status" ]] ||
        die "Working tree is not clean. Preserve or commit your changes before creating a recovery branch."
    
    if git -C "$ROOT" ls-files --unmerged | grep -q .; then
        die "Unresolved merge conflicts detected."
    fi
}

# ============================================================
# 09. TARGET PATH COLLISION CHECK
# ============================================================

check_target_obstructions() {
    local target="$1"
    local -a target_paths=()
    local -a untracked_paths=()
    local -a ignored_paths=()
    local path
    local other
    local collision_found=0

    while IFS= read -r -d '' path; do
        target_paths+=("$path")
    done < <(
        git -C "$ROOT" ls-tree -r --name-only -z "$target"
    )

    while IFS= read -r -d '' path; do
        untracked_paths+=("$path")
    done < <(
        git -C "$ROOT" ls-files --others --exclude-standard -z
    )

    while IFS= read -r -d '' path; do
        ignored_paths+=("$path")
    done < <(
        git -C "$ROOT" ls-files \
            --others --ignored --exclude-standard -z
    )

    for path in "${target_paths[@]}"; do
        for other in "${untracked_paths[@]}" "${ignored_paths[@]}"; do
            if [[ "$path" == "$other" ||
                  "$path" == "$other/"* ||
                  "$other" == "$path/"* ]]; then

                warn "Potential target-commit path obstruction:"
                warn "  Target path: $path"
                warn "  Existing path: $other"

                collision_found=1
            fi
        done
    done

    [[ "$collision_found" -eq 0 ]] ||
        die "Untracked or ignored files may obstruct the selected commit. Preserve them manually before retrying."

    log "No untracked or ignored path collisions detected."
}

# ============================================================
# 10. EXPLICIT RESTORE CONFIRMATION
# ============================================================

confirm_branch_creation() {
    local branch_name="$1"
    local target="$2"
    local confirmation

    printf '\n'
    warn "This operation creates a new local Git branch."
    warn "It does not reset or delete your current branch."
    warn "The working tree will switch to the selected commit."

    printf '\nTarget commit: %s\n' "$target"
    printf 'New branch: %s\n' "$branch_name"

    printf '\nType exactly CREATE-RECOVERY-BRANCH to continue: '

    IFS= read -r confirmation ||
        die "No confirmation received."

    [[ "$confirmation" == "CREATE-RECOVERY-BRANCH" ]] ||
        die "Confirmation did not match. No branch created."
}

# ============================================================
# 11. RESTORE BRANCH CREATION
# ============================================================

restore_commit() {
    local target="${1:-}"
    local resolved_target
    local safe_target
    local restore_branch

    [[ -n "$target" ]] ||
        die "Usage: bash RESTORE.sh restore-commit COMMIT_HASH"

    validate_target_commit "$target"

    resolved_target="$(
        git -C "$ROOT" rev-parse "${target}^{commit}"
    )"

    safe_target="${resolved_target:0:12}"

    restore_branch="recovery/${safe_target}-${TIMESTAMP}"

    if git -C "$ROOT" show-ref --verify --quiet \
        "refs/heads/$restore_branch"; then
        die "Recovery branch already exists: $restore_branch"
    fi

    ensure_clean_worktree
    check_target_obstructions "$resolved_target"

    log "Selected commit:"
    git -C "$ROOT" show -s --format='%H%n%s' "$resolved_target"

    log "Planned recovery branch: $restore_branch"

    printf '\n--- Current repository state ---\n'
    show_status

    confirm_branch_creation "$restore_branch" "$resolved_target"

    # Recheck before creating the backup.
    ensure_clean_worktree
    check_target_obstructions "$resolved_target"

    create_backup

    # Recheck after backup creation.
    ensure_clean_worktree
    check_target_obstructions "$resolved_target"

    log "Creating recovery branch..."

    git -C "$ROOT" switch -c \
        "$restore_branch" "$resolved_target" ||
        die "Could not create recovery branch. Backup retained at: $BACKUP_PATH"

    log "Recovery branch created: $restore_branch"
    log "Selected commit: $resolved_target"
    log "Recovery backup: $BACKUP_PATH"

    printf '\n--- Final repository status ---\n'
    git -C "$ROOT" status --short --branch

    log "The original branch and existing commits were not reset."
    log "No commit or push was performed."
    warn "Run tests and inspect the recovered files before further development."
}

# ============================================================
# 12. HELP
# ============================================================

show_help() {
    cat <<'HELP'
MedOrbits Safe Restore Utility

Usage:
  bash RESTORE.sh
  bash RESTORE.sh inspect
  bash RESTORE.sh backup
  bash RESTORE.sh restore-commit COMMIT_HASH
  bash RESTORE.sh help

Commands:

  inspect
      Inspect current repository status.
      This is the default command.

  backup
      Create and verify a recovery backup outside the repository.

  restore-commit COMMIT_HASH
      Require a clean working tree, create a recovery backup,
      and create a new local branch at the selected commit.

  help
      Display this help.

Optional environment variable:

  RESTORE_BACKUP_DIR=/absolute/path
      Choose an external backup directory.

Safety:

  - Never runs git reset --hard.
  - Never runs git clean.
  - Never commits or pushes.
  - Does not automatically apply recovery patches.
  - Does not intentionally delete repository files.
  - Checks for untracked and ignored target-path obstructions.
  - Ignored files and submodule working-tree contents are not backed up.
  - Database contents are not backed up.

Restore-commit changes the checked-out branch and working-tree files
by creating a new branch at the selected commit.
HELP
}

# ============================================================
# 13. MAIN
# ============================================================

main() {
    local command="${1:-inspect}"

    check_dependencies

    ROOT="$(find_repository)"
    ROOT="$(cd "$ROOT" && pwd -P)"

    check_repository

    case "$command" in
        inspect)
            [[ "$#" -le 1 ]] ||
                die "Usage: bash RESTORE.sh inspect"

            show_status
            ;;

        backup)
            [[ "$#" -eq 1 ]] ||
                die "Usage: bash RESTORE.sh backup"

            show_status
            create_backup
            ;;

        restore-commit)
            [[ "$#" -eq 2 ]] ||
                die "Usage: bash RESTORE.sh restore-commit COMMIT_HASH"

            restore_commit "$2"
            ;;

        help|-h|--help)
            [[ "$#" -le 1 ]] ||
                die "Usage: bash RESTORE.sh help"

            show_help
            ;;

        *)
            die "Unknown command: $command. Run bash RESTORE.sh help."
            ;;
    esac
}

main "$@"

# ============================================================
# END OF MEDORBITS SAFE RESTORE UTILITY
# ============================================================
