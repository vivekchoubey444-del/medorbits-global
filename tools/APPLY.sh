#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS GLOBAL
# SAFE APPLY UTILITY
# ==============================================================================
#
# File: tools/APPLY.sh
# Version: 3.0.0
# Shell: Bash >=4.0
#
# DEPENDENCIES
#   - Git
#   - SHA-256 utility: sha256sum or shasum
#   - GNU timeout or gtimeout
#   - Standard Unix utilities: find, sort, awk, cmp, date, mktemp
#
# PURPOSE
#   Safely validate and execute an explicitly configured repository-local
#   change-application hook.
#
# USAGE
#   bash tools/APPLY.sh --check
#   bash tools/APPLY.sh --dry-run
#   bash tools/APPLY.sh --apply
#   bash tools/APPLY.sh --help
#
# ENVIRONMENT VARIABLES
#   MEDORBITS_APPLY_HOOK
#       Repository-relative or absolute path to the apply hook.
#
#   MEDORBITS_APPLY_LOG
#       Repository-local log file.
#       Default: tools/logs/apply.log
#
#   MEDORBITS_ALLOW_DIRTY
#       0 = Require a clean Git working tree (default).
#       1 = Permit a dirty Git working tree.
#
#   MEDORBITS_HOOK_TIMEOUT
#       Maximum hook execution time in seconds.
#       Default: 900. Maximum: 86400.
#
# SAFETY POLICY
#   - Never executes Git reset, clean, checkout, commit, or push.
#   - Never deploys the application.
#   - Never installs dependencies.
#   - Requires an explicitly configured repository-local hook.
#   - Requires interactive confirmation for --apply.
#   - Requires a clean Git working tree by default.
#   - Verifies the hook using SHA-256 before execution.
#   - Rejects symbolic-link paths for the hook and log.
#   - Applies an execution timeout.
#   - Compares regular repository file contents before and after dry-run.
#
# IMPORTANT
#   A dry-run is not a sandbox.
#   The configured hook must independently implement --dry-run safely.
#   Repository snapshot comparison detects file-content changes afterward;
#   it cannot prevent changes or detect every filesystem side effect.
#
# ==============================================================================

set -Eeuo pipefail

IFS=$'\n\t'
umask 077


# ==============================================================================
# 01. CONSTANTS AND RUNTIME STATE
# ==============================================================================

readonly VERSION="3.0.0"

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

readonly REPO_ROOT="$(
    cd -- "${SCRIPT_DIR}/.." &&
    pwd -P
)"

readonly DEFAULT_LOG_RELATIVE="tools/logs/apply.log"

MODE=""

HOOK=""
HOOK_HASH=""

LOG_FILE=""

TIMEOUT_BIN=""

HOOK_EXIT_CODE=0

SNAPSHOT_DIR=""

ALLOW_DIRTY="${MEDORBITS_ALLOW_DIRTY:-0}"

HOOK_TIMEOUT="${MEDORBITS_HOOK_TIMEOUT:-900}"

START_TIME=$SECONDS


# ==============================================================================
# 02. OUTPUT AND ERROR HANDLING
# ==============================================================================

log() {
    printf '[MedOrbits] %s\n' "$*"
}

info() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 1
}

usage() {
    cat <<'USAGE'
MedOrbits Safe Apply Utility

Usage:
  bash tools/APPLY.sh --check
  bash tools/APPLY.sh --dry-run
  bash tools/APPLY.sh --apply
  bash tools/APPLY.sh --help

Options:

  --check
      Validate the Git repository and required utilities.
      Does not execute the configured hook.

  --dry-run
      Execute the configured hook with --dry-run.
      Compare repository file contents before and after execution.

  --apply
      Execute the configured hook with --apply.
      Requires explicit interactive confirmation.

  --help
      Display this help.

Environment:

  MEDORBITS_APPLY_HOOK
      Repository-relative or absolute path to the reviewed hook.

  MEDORBITS_APPLY_LOG
      Repository-local log file.
      Default: tools/logs/apply.log

  MEDORBITS_ALLOW_DIRTY
      0 = Require clean Git working tree (default).
      1 = Permit existing working-tree changes.

  MEDORBITS_HOOK_TIMEOUT
      Hook timeout in seconds.
      Default: 900.
      Maximum: 86400.

Examples:

  MEDORBITS_APPLY_HOOK=tools/apply-changes.sh \
    bash tools/APPLY.sh --check

  MEDORBITS_APPLY_HOOK=tools/apply-changes.sh \
    bash tools/APPLY.sh --dry-run

  MEDORBITS_APPLY_HOOK=tools/apply-changes.sh \
    bash tools/APPLY.sh --apply

Safety:

  - No automatic Git reset, clean, checkout, commit, or push.
  - No automatic deployment.
  - No dependency installation.
  - No hook execution outside this repository.
  - No automatic deletion or replacement of repository files.
  - Apply requires an interactive confirmation.
  - Dry-run hooks must implement their own non-destructive behavior.

Review the configured hook before executing it.
USAGE
}

timestamp() {
    date -u '+%Y-%m-%dT%H:%M:%SZ'
}


# ==============================================================================
# 03. TEMPORARY RESOURCE CLEANUP
# ==============================================================================

cleanup() {
    if [[ -n "$SNAPSHOT_DIR" && -d "$SNAPSHOT_DIR" ]]; then
        rm -rf -- "$SNAPSHOT_DIR"
    fi
}

trap cleanup EXIT


# ==============================================================================
# 04. ENVIRONMENT VALIDATION
# ==============================================================================

validate_environment() {
    [[ "$ALLOW_DIRTY" == "0" || "$ALLOW_DIRTY" == "1" ]] ||
        die "MEDORBITS_ALLOW_DIRTY must be 0 or 1."

    [[ "$HOOK_TIMEOUT" =~ ^[1-9][0-9]{0,5}$ ]] ||
        die "MEDORBITS_HOOK_TIMEOUT must be an integer between 1 and 999999."

    if (( HOOK_TIMEOUT > 86400 )); then
        die "Hook timeout cannot exceed 86400 seconds."
    fi

    info "Environment configuration validated."
}


# ==============================================================================
# 05. COMMAND VALIDATION
# ==============================================================================

require_command() {
    local command_name="$1"

    command -v "$command_name" >/dev/null 2>&1 ||
        die "Required command not found: $command_name"
}

require_sha256() {
    if command -v sha256sum >/dev/null 2>&1; then
        SHA256_COMMAND="sha256sum"
    elif command -v shasum >/dev/null 2>&1; then
        SHA256_COMMAND="shasum"
    else
        die "Neither sha256sum nor shasum is available."
    fi
}

require_timeout() {
    if command -v timeout >/dev/null 2>&1; then
        TIMEOUT_BIN="timeout"
    elif command -v gtimeout >/dev/null 2>&1; then
        TIMEOUT_BIN="gtimeout"
    else
        die "Neither timeout nor gtimeout is available."
    fi
}

check_required_commands() {
    require_command git
    require_command bash
    require_command date
    require_command awk
    require_command find
    require_command sort
    require_command cmp
    require_command mktemp

    require_sha256

    info "Required commands are available."
    info "SHA-256 utility: $SHA256_COMMAND"
}


# ==============================================================================
# 06. SHA-256 INTEGRITY UTILITIES
# ==============================================================================

sha256_file() {
    local file="$1"

    case "$SHA256_COMMAND" in
        sha256sum)
            sha256sum -- "$file" | awk '{print $1}'
            ;;
        shasum)
            shasum -a 256 -- "$file" | awk '{print $1}'
            ;;
        *)
            die "SHA-256 utility has not been initialized."
            ;;
    esac
}


# ==============================================================================
# 07. REPOSITORY VALIDATION
# ==============================================================================

check_repository() {
    git -C "$REPO_ROOT" rev-parse --show-toplevel >/dev/null 2>&1 ||
        die "Not inside a Git working tree: $REPO_ROOT"

    local git_root

    git_root="$(
        git -C "$REPO_ROOT" rev-parse --show-toplevel
    )"

    git_root="$(
        cd -- "$git_root" &&
        pwd -P
    )"

    [[ "$git_root" == "$REPO_ROOT" ]] ||
        die "Unexpected Git repository root: $git_root"

    info "Repository: $REPO_ROOT"
    info "Git working tree detected."
}

check_git_operations() {
    local git_dir

    git_dir="$(
        git -C "$REPO_ROOT" rev-parse --absolute-git-dir
    )"

    local operation_markers=(
        MERGE_HEAD
        CHERRY_PICK_HEAD
        REVERT_HEAD
        REBASE_HEAD
        rebase-merge
        rebase-apply
        BISECT_LOG
    )

    local marker

    for marker in "${operation_markers[@]}"; do
        [[ ! -e "${git_dir}/${marker}" ]] ||
            die "Active Git operation detected: ${marker}"
    done

    local conflicts

    conflicts="$(
        git -C "$REPO_ROOT" diff \
            --name-only \
            --diff-filter=U
    )"

    [[ -z "$conflicts" ]] ||
        die "Unresolved Git merge conflicts detected."

    info "No active Git operation or unresolved merge conflict detected."
}


# ==============================================================================
# 08. WORKING TREE VALIDATION
# ==============================================================================

working_tree_status() {
    git -C "$REPO_ROOT" status \
        --porcelain=v1 \
        --untracked-files=all
}

check_working_tree() {
    local status

    status="$(working_tree_status)"

    if [[ -n "$status" ]]; then
        warn "Git working tree contains changes:"
        printf '%s\n' "$status" >&2

        [[ "$ALLOW_DIRTY" == "1" ]] ||
            die "Working tree is not clean. Commit, stash, or back up changes first."

        warn "Dirty-tree protection explicitly relaxed."
    else
        info "Git working tree is clean."
    fi
}

check_ignored_sensitive_files() {
    local ignored

    ignored="$(
        git -C "$REPO_ROOT" ls-files \
            --others \
            --ignored \
            --exclude-standard
    )"

    if [[ -n "$ignored" ]]; then
        warn "Ignored untracked files exist:"
        printf '%s\n' "$ignored" >&2

        warn "Review ignored files before executing the hook."
    else
        info "No ignored untracked files detected."
    fi
}


# ==============================================================================
# 09. PATH AND SYMBOLIC-LINK PROTECTION
# ==============================================================================

assert_inside_repo() {
    local candidate="$1"

    case "$candidate" in
        "$REPO_ROOT"/*)
            ;;
        *)
            die "Path is outside repository: $candidate"
            ;;
    esac
}

assert_no_symlink_components() {
    local candidate="$1"
    local relative
    local current="$REPO_ROOT"
    local component

    assert_inside_repo "$candidate"

    relative="${candidate#"$REPO_ROOT"/}"

    local -a components=()

    IFS='/' read -r -a components <<< "$relative"

    for component in "${components[@]}"; do
        [[ -n "$component" &&
           "$component" != "." &&
           "$component" != ".." ]] ||
            die "Unsafe path component: $candidate"

        current="${current}/${component}"

        [[ ! -L "$current" ]] ||
            die "Symbolic-link path component rejected: $current"
    done
}

canonical_existing_file() {
    local candidate="$1"
    local canonical

    [[ -f "$candidate" && ! -L "$candidate" ]] ||
        die "Expected a regular, non-symbolic-link file: $candidate"

    assert_no_symlink_components "$candidate"

    canonical="$(
        cd -- "$(dirname -- "$candidate")" &&
        pwd -P
    )/$(basename -- "$candidate")"

    assert_inside_repo "$canonical"

    [[ -f "$canonical" && ! -L "$canonical" ]] ||
        die "Hook is not a regular file: $canonical"

    printf '%s\n' "$canonical"
}


# ==============================================================================
# 10. LOG CONFIGURATION
# ==============================================================================

resolve_log_path() {
    local configured="${MEDORBITS_APPLY_LOG:-$DEFAULT_LOG_RELATIVE}"

    [[ -n "$configured" ]] ||
        die "Log path cannot be empty."

    local candidate

    if [[ "$configured" == /* ]]; then
        candidate="$configured"
    else
        candidate="${REPO_ROOT}/${configured}"
    fi

    assert_inside_repo "$candidate"

    local parent

    parent="$(dirname -- "$candidate")"

    [[ -d "$parent" ]] ||
        die "Log directory does not exist: $parent"

    parent="$(
        cd -- "$parent" &&
        pwd -P
    )"

    LOG_FILE="${parent}/$(basename -- "$candidate")"

    assert_inside_repo "$LOG_FILE"
    assert_no_symlink_components "$LOG_FILE"

    [[ ! -e "$LOG_FILE" ||
       ( -f "$LOG_FILE" && ! -L "$LOG_FILE" ) ]] ||
        die "Log destination must be a regular file or a new file."

    info "Log file: ${LOG_FILE#"$REPO_ROOT"/}"
}

write_log() {
    local level="$1"
    shift

    local message="$*"

    local line

    line="[$(timestamp)] [$level] $message"

    printf '%s\n' "$line" >&2

    if [[ -n "$LOG_FILE" ]]; then
        printf '%s\n' "$line" >> "$LOG_FILE" ||
            die "Could not append to log file: $LOG_FILE"
    fi
}


# ==============================================================================
# 11. APPLY HOOK RESOLUTION
# ==============================================================================

resolve_hook() {
    local configured="${MEDORBITS_APPLY_HOOK:-}"

    [[ -n "$configured" ]] ||
        die "No apply hook configured. Set MEDORBITS_APPLY_HOOK."

    local candidate

    if [[ "$configured" == /* ]]; then
        candidate="$configured"
    else
        candidate="${REPO_ROOT}/${configured}"
    fi

    HOOK="$(canonical_existing_file "$candidate")"

    [[ -x "$HOOK" ]] ||
        die "Apply hook must have executable permissions: $HOOK"

    [[ "$HOOK" != "$SCRIPT_DIR/APPLY.sh" ]] ||
        die "APPLY.sh cannot be configured as its own hook."

    [[ "$HOOK" != "$LOG_FILE" ]] ||
        die "Apply hook and log file cannot be the same file."

    HOOK_HASH="$(sha256_file "$HOOK")"

    info "Apply hook: ${HOOK#"$REPO_ROOT"/}"
    info "Hook SHA-256: $HOOK_HASH"
}

verify_hook_integrity() {
    [[ -f "$HOOK" && ! -L "$HOOK" && -x "$HOOK" ]] ||
        die "Apply hook is missing, replaced, or no longer executable."

    assert_no_symlink_components "$HOOK"

    local current_hash

    current_hash="$(sha256_file "$HOOK")"

    [[ "$current_hash" == "$HOOK_HASH" ]] ||
        die "Apply hook changed after review. Re-review before execution."

    info "Hook integrity verified."
}


# ==============================================================================
# 12. REPOSITORY CONTENT SNAPSHOTS
# ==============================================================================

repository_snapshot() {
    local temporary_file="$1"

    (
        cd -- "$REPO_ROOT"

        find . \
            -type d \
            \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name __pycache__ \
                -o -name .medorbits-runner \
            \) -prune \
            -o \
            -type f \
            ! -path "./${LOG_FILE#"$REPO_ROOT"/}" \
            -print0 |
            sort -z |
            while IFS= read -r -d '' file; do
                local hash

                hash="$(sha256_file "$file")"

                # Bash %q safely represents unusual filenames.
                printf '%s  %q\n' "$hash" "$file"
            done
    ) > "$temporary_file"
}

create_snapshot_directory() {
    SNAPSHOT_DIR="$(
        mktemp -d "${TMPDIR:-/tmp}/medorbits-apply.XXXXXXXX"
    )" ||
        die "Unable to create temporary snapshot directory."
}


# ==============================================================================
# 13. HOOK EXECUTION
# ==============================================================================

run_hook() {
    local hook_mode="$1"

    local before=""
    local after=""

    verify_hook_integrity

    if [[ "$hook_mode" == "--dry-run" ]]; then
        create_snapshot_directory

        before="${SNAPSHOT_DIR}/before.txt"
        after="${SNAPSHOT_DIR}/after.txt"

        repository_snapshot "$before"

        info "Initial repository content snapshot created."
    fi

    write_log "INFO" \
        "Starting hook: ${HOOK#"$REPO_ROOT"/} ${hook_mode}"

    local hook_status=0

    if (
        cd -- "$REPO_ROOT"

        "$TIMEOUT_BIN" \
            --signal=TERM \
            --kill-after=10 \
            "$HOOK_TIMEOUT" \
            "$HOOK" \
            "$hook_mode"
    ); then
        hook_status=0
    else
        hook_status=$?
    fi

    HOOK_EXIT_CODE="$hook_status"

    write_log "INFO" "Hook exit code: $HOOK_EXIT_CODE"

    # Verify that the hook did not replace itself.
    verify_hook_integrity

    if [[ "$hook_mode" == "--dry-run" ]]; then
        repository_snapshot "$after"

        if ! cmp -s "$before" "$after"; then
            warn "Dry-run changed, added, or removed repository file contents."

            write_log "ERROR" \
                "Dry-run repository content snapshot changed."

            return 1
        fi

        info "Dry-run repository file contents remain unchanged."
    fi

    return "$HOOK_EXIT_CODE"
}


# ==============================================================================
# 14. APPLY CONFIRMATION
# ==============================================================================

confirm_apply() {
    local confirmation

    [[ -t 0 ]] ||
        die "An interactive terminal is required for --apply."

    printf '\n'

    warn "You are about to execute the configured repository apply hook."
    warn "Review the hook and its proposed changes before continuing."
    warn "This operation may modify repository files."

    printf '\nType APPLY to continue: '

    IFS= read -r confirmation ||
        die "Confirmation was not received."

    [[ "$confirmation" == "APPLY" ]] ||
        die "Confirmation did not match. No hook was executed."

    info "Interactive confirmation accepted."
}


# ==============================================================================
# 15. CHECK MODE
# ==============================================================================

run_check() {
    check_required_commands
    require_timeout

    info "Repository root: $REPO_ROOT"
    info "Git validation: passed"
    info "Git operation validation: passed"
    info "Timeout utility: $TIMEOUT_BIN"

    info "Check completed. No apply hook was executed."
}


# ==============================================================================
# 16. DRY-RUN MODE
# ==============================================================================

run_dry_run() {
    check_required_commands
    require_timeout

    check_working_tree
    check_ignored_sensitive_files

    resolve_log_path
    resolve_hook

    if ! run_hook "--dry-run"; then
        die "Dry-run failed. Inspect hook output, logs, and repository state."
    fi

    info "Dry-run completed successfully."
}


# ==============================================================================
# 17. APPLY MODE
# ==============================================================================

run_apply() {
    check_required_commands
    require_timeout

    check_working_tree
    check_ignored_sensitive_files

    resolve_log_path
    resolve_hook

    confirm_apply

    verify_hook_integrity

    local duration

    if ! run_hook "--apply"; then
        duration=$((SECONDS - START_TIME))

        write_log "ERROR" \
            "Apply failed after ${duration}s. Exit code: ${HOOK_EXIT_CODE}"

        die "Apply hook failed. Inspect its logs and repository status."
    fi

    duration=$((SECONDS - START_TIME))

    write_log "SUCCESS" \
        "Apply completed in ${duration}s."

    info "Apply hook completed successfully."
    info "Execution duration: ${duration}s."
}


# ==============================================================================
# 18. MAIN ENTRY POINT
# ==============================================================================

main() {
    [[ "$#" -eq 1 ]] || {
        usage
        die "Provide exactly one option."
    }

    MODE="$1"

    case "$MODE" in
        --help|-h)
            usage
            return 0
            ;;

        --check|--dry-run|--apply)
            ;;

        *)
            usage
            die "Unknown option: $MODE"
            ;;
    esac

    validate_environment

    check_repository
    check_git_operations

    case "$MODE" in
        --check)
            run_check
            ;;

        --dry-run)
            run_dry_run
            ;;

        --apply)
            run_apply
            ;;
    esac
}


# ==============================================================================
# 19. EXECUTION
# ==============================================================================

main "$@"

# ==============================================================================
# END OF MEDORBITS SAFE APPLY UTILITY
# ==============================================================================
