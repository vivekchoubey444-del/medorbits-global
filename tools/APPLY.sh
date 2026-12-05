
#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS -- SAFE APPLY UTILITY
#
# File: tools/APPLY.sh
# Version: 2.0.0
# Requirements: Bash 4+, Git, sha256sum or shasum
#
# Usage:
#   bash tools/APPLY.sh --check
#   bash tools/APPLY.sh --dry-run
#   bash tools/APPLY.sh --apply
#   bash tools/APPLY.sh --help
#
# Environment:
#   MEDORBITS_APPLY_HOOK=tools/apply-changes.sh
#   MEDORBITS_APPLY_LOG=tools/logs/apply.log
#   MEDORBITS_ALLOW_DIRTY=0
#   MEDORBITS_HOOK_TIMEOUT=900
#
# Safety:
#   - Never runs Git reset, clean, checkout, commit, push, or deployment.
#   - Never installs dependencies.
#   - Requires an explicitly configured repository-local hook.
#   - Requires explicit interactive confirmation for apply.
#   - Requires a clean Git working tree by default.
#   - Uses a SHA-256 hook integrity check.
#   - Dry-run compares tracked and untracked file contents before/after.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly VERSION="2.0.0"
readonly SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
readonly REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd -P)"
readonly DEFAULT_LOG_RELATIVE="tools/logs/apply.log"

MODE=""
HOOK=""
HOOK_HASH=""
LOG_FILE=""
HOOK_EXIT_CODE=0

ALLOW_DIRTY="${MEDORBITS_ALLOW_DIRTY:-0}"
HOOK_TIMEOUT="${MEDORBITS_HOOK_TIMEOUT:-900}"

START_TIME=$SECONDS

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
  --check       Validate Git repository and required tools.
  --dry-run     Execute the configured hook in dry-run mode.
  --apply       Execute the hook after explicit confirmation.
  --help        Display this help.

Environment:
  MEDORBIT​S_APPLY_HOOK
      Repository-relative or absolute path to the reviewed apply hook.

  MEDORBIT​S_APPLY_LOG
      Optional repository-local log file path.

  MEDORBIT​S_ALLOW_DIRTY
      Default: 0. Set to 1 to permit a dirty working tree.
      Not recommended.

  MEDORBIT​S_HOOK_TIMEOUT
      Hook timeout in seconds. Default: 900.

Examples:
  MEDORBIT​S_APPLY_HOOK=tools/apply-changes.sh \
    bash tools/APPLY.sh --dry-run

  MEDORBIT​S_APPLY_HOOK=tools/apply-changes.sh \
    bash tools/APPLY.sh --apply

Safety:
  - No automatic Git reset, clean, checkout, commit, push, or deployment.
  - No automatic dependency installation.
  - No hook execution outside this repository.
  - No automatic deletion or replacement of existing files.
  - Dry-run compares repository file contents before and after execution.

Review the configured hook before executing it.
USAGE
}

timestamp() {
    date -u '+%Y-%m-%dT%H:%M:%SZ'
}

require_command() {
    command -v "$1" >/dev/null 2>&1 ||
        die "Required command not found: $1"
}

validate_environment() {
    [[ "$ALLOW_DIRTY" == "0" || "$ALLOW_DIRTY" == "1" ]] ||
        die "MEDORBIT​S_ALLOW_DIRTY must be 0 or 1."

    [[ "$HOOK_TIMEOUT" =~ ^[1-9][0-9]{0,5}$ ]] ||
        die "MEDORBIT​S_HOOK_TIMEOUT must be an integer between 1 and 999999."

    if [[ "$HOOK_TIMEOUT" -gt 86400 ]]; then
        die "Hook timeout cannot exceed 86400 seconds."
    fi
}

sha256_file() {
    local file="$1"

    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum -- "$file" | awk '{print $1}'
    elif command -v shasum >/dev/null 2>&1; then
        shasum -a 256 -- "$file" | awk '{print $1}'
    else
        die "Neither sha256sum nor shasum is available."
    fi
}

assert_no_symlink_components() {
    local candidate="$1"
    local relative
    local current="$REPO_ROOT"
    local component

    case "$candidate" in
        "$REPO_ROOT"/*)
            relative="${candidate#"$REPO_ROOT"/}"
            ;;
        *)
            die "Path is outside repository: $candidate"
            ;;
    esac

    local -a components=()
    IFS='/' read -r -a components <<< "$relative"

    for component in "${components[@]}"; do
        [[ -n "$component" && "$component" != "." && "$component" != ".." ]] ||
            die "Unsafe path component in: $candidate"

        current="${current}/${component}"

        if [[ -L "$current" ]]; then
            die "Symbolic-link path component rejected: $current"
        fi
    done
}

assert_inside_repo() {
    local candidate="$1"

    case "$candidate" in
        "$REPO_ROOT"/*)
            ;;
        *)
            die "Path must be inside repository: $candidate"
            ;;
    esac
}

canonical_existing_file() {
    local candidate="$1"
    local canonical

    [[ -f "$candidate" && ! -L "$candidate" ]] ||
        die "Expected a regular, non-symlink file: $candidate"

    assert_no_symlink_components "$candidate"

    canonical="$(cd -- "$(dirname -- "$candidate")" && pwd -P)/$(basename -- "$candidate")"

    assert_inside_repo "$canonical"

    [[ -f "$canonical" && ! -L "$canonical" ]] ||
        die "Hook is not a regular file: $canonical"

    printf '%s\n' "$canonical"
}

check_repository() {
    require_command git
    require_command bash
    require_command date
    require_command awk
    require_command find
    require_command sort
    require_command xargs

    git -C "$REPO_ROOT" rev-parse --show-toplevel >/dev/null 2>&1 ||
        die "Not inside a Git working tree: $REPO_ROOT"

    local git_root
    git_root="$(git -C "$REPO_ROOT" rev-parse --show-toplevel)"
    git_root="$(cd -- "$git_root" && pwd -P)"

    [[ "$git_root" == "$REPO_ROOT" ]] ||
        die "Unexpected Git root: $git_root"

    info "Repository: $REPO_ROOT"
    info "Git working tree detected."
}

check_git_operations() {
    local git_dir
    git_dir="$(git -C "$REPO_ROOT" rev-parse --absolute-git-dir)"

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

    [[ -z "$(git -C "$REPO_ROOT" diff --name-only --diff-filter=U)" ]] ||
        die "Unresolved Git merge conflicts detected."

    info "No active Git operation or unresolved merge conflict detected."
}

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
        warn "Ignored files exist in the repository:"
        printf '%s\n' "$ignored" >&2
        warn "Review ignored files before executing the hook."
    else
        info "No ignored untracked files detected."
    fi
}

resolve_log_path() {
    local configured="${MEDORBIT​S_APPLY_LOG:-$DEFAULT_LOG_RELATIVE}"

    [[ -n "$configured" ]] ||
        die "Log path cannot be empty."

    local candidate

    if [[ "$configured" == /* ]]; then
        candidate="$configured"
    else
        candidate="${REPO_ROOT}/${configured}"
    fi

    local parent
    parent="$(dirname -- "$candidate")"

    [[ -d "$parent" ]] ||
        die "Log directory does not exist: $parent"

    parent="$(cd -- "$parent" && pwd -P)"
    LOG_FILE="${parent}/$(basename -- "$candidate")"

    assert_inside_repo "$LOG_FILE"
    assert_no_symlink_components "$LOG_FILE"

    [[ ! -e "$LOG_FILE" || ( -f "$LOG_FILE" && ! -L "$LOG_FILE" ) ]] ||
        die "Log destination must be a regular file or a new file."

    info "Log file: $LOG_FILE"
}

write_log() {
    local level="$1"
    shift

    local message="$*"
    local line

    line="[$(timestamp)] [$level] $message"

    printf '%s\n' "$line" >&2

    if [[ -n "$LOG_FILE" ]]; then
        (
            set -o noclobber
            printf '%s\n' "$line" >> "$LOG_FILE"
        ) || die "Could not safely append to log file: $LOG_FILE"
    fi
}

resolve_hook() {
    local configured="${MEDORBIT​S_APPLY_HOOK:-}"

    [[ -n "$configured" ]] ||
        die "No apply hook configured. Set MEDORBIT​S_APPLY_HOOK."

    local candidate

    if [[ "$configured" == /* ]]; then
        candidate="$configured"
    else
        candidate="${REPO_ROOT}/${configured}"
    fi

    HOOK="$(canonical_existing_file "$candidate")"

    [[ -x "$HOOK" ]] ||
        die "Apply hook must be executable: $HOOK"

    [[ "$HOOK" != "$SCRIPT_DIR/APPLY.sh" ]] ||
        die "APPLY.sh cannot be configured as its own hook."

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
            \) -prune -o \
            -type f -print0 |
            sort -z |
            while IFS= read -r -d '' file; do
                local hash
                hash="$(sha256_file "$file")"
                printf '%s  %s\n' "$hash" "$file"
            done
    ) > "$temporary_file"
}

run_hook() {
    local hook_mode="$1"
    local before=""
    local after=""
    local snapshot_dir=""

    verify_hook_integrity

    if [[ "$hook_mode" == "--dry-run" ]]; then
        snapshot_dir="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-apply.XXXXXXXX")"
        before="${snapshot_dir}/before.txt"
        after="${snapshot_dir}/after.txt"

        repository_snapshot "$before"
    fi

    write_log "INFO" "Starting hook: ${HOOK#"$REPO_ROOT"/} ${hook_mode}"

    set +e
    (
        cd -- "$REPO_ROOT"
        timeout --signal=TERM --kill-after=10 "$HOOK_TIMEOUT" "$HOOK" "$hook_mode"
    )
    HOOK_EXIT_CODE=$?
    set -e

    write_log "INFO" "Hook exit code: $HOOK_EXIT_CODE"

    if [[ "$hook_mode" == "--dry-run" ]]; then
        repository_snapshot "$after"

        if ! cmp -s "$before" "$after"; then
            warn "Dry-run changed or removed repository files."
            warn "Inspect repository state immediately."
            write_log "ERROR" "Dry-run repository content snapshot changed."
            rm -rf -- "$snapshot_dir"
            return 1
        fi

        info "Dry-run repository content snapshot unchanged."
        rm -rf -- "$snapshot_dir"
    fi

    return "$HOOK_EXIT_CODE"
}

confirm_apply() {
    local confirmation

    [[ -t 0 ]] ||
        die "Interactive terminal required for --apply."

    printf '\n'
    warn "You are about to execute the configured repository apply hook."
    warn "Review the hook and its proposed changes before continuing."
    printf 'Type APPLY to continue: '

    IFS= read -r confirmation ||
        die "Confirmation was not received."

    [[ "$confirmation" == "APPLY" ]] ||
        die "Confirmation did not match. No hook was executed."
}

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
            if command -v sha256sum >/dev/null 2>&1 ||
                command -v shasum >/dev/null 2>&1; then
                info "SHA-256 utility available."
            else
                warn "SHA-256 utility unavailable."
            fi

            if command -v timeout >/dev/null 2>&1; then
                info "Timeout utility available."
            else
                warn "timeout command unavailable; hook execution is disabled."
            fi

            info "Repository checks completed. No files modified."
            ;;

        --dry-run)
            require_command timeout
            require_command cmp
            require_command mktemp

            check_working_tree
            check_ignored_sensitive_files
            resolve_log_path
            resolve_hook

            run_hook "--dry-run" ||
                die "Dry-run hook failed or changed repository content."

            info "Dry-run completed."
            ;;

        --apply)
            require_command timeout

            check_working_tree
            check_ignored_sensitive_files
            resolve_log_path
            resolve_hook

            confirm_apply
            verify_hook_integrity

            if ! run_hook "--apply"; then
                local duration=$((SECONDS - START_TIME))

                write_log "ERROR" \
                    "Apply failed after ${duration}s. Exit code: ${HOOK_EXIT_CODE}"

                die "Apply hook failed. Inspect its logs and repository status."
            fi

            local duration=$((SECONDS - START_TIME))

            write_log "SUCCESS" "Apply completed in ${duration}s."
            info "Apply hook completed successfully."
            ;;
    esac
}

main "$@"
