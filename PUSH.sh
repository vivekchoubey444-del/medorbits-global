
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits -- Safe Git Push Utility
#
# File: PUSH.sh
# Release target: 3.0.x
#
# Purpose:
#   Inspect, validate, preview, and optionally push committed changes to a
#   configured Git remote.
#
# Usage:
#   bash PUSH.sh --check
#   bash PUSH.sh --dry-run
#   bash PUSH.sh --push
#   bash PUSH.sh --help
#
# Environment:
#   PUSH_REMOTE=origin
#   PUSH_BRANCH=main
#   PUSH_ALLOW_NON_CURRENT_BRANCH=false
#   PUSH_ALLOW_NEW_BRANCH=false
#
# Safety:
#   - Never stages or commits files.
#   - Never force-pushes.
#   - Never resets, cleans, checks out, or deploys.
#   - Requires a clean working tree for push operations.
#   - Checks the actual remote branch, not only a cached tracking ref.
#   - Checks ancestry before attempting a push.
#   - Requires explicit typed confirmation for a real push.
#   - Uses an explicit HEAD-to-branch refspec.
#   - Git server-side checks remain authoritative.
#
# Requirements:
#   - Bash 4+
#   - Git
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
        pwd -P
)"

REPO_ROOT="$(
    git -C "$SCRIPT_DIR" rev-parse --show-toplevel 2>/dev/null
)" || {
    printf '[ERROR] Cannot locate the Git repository root.\n' >&2
    exit 1
}

readonly REPO_ROOT

readonly DEFAULT_REMOTE="origin"

REMOTE="${PUSH_REMOTE:-$DEFAULT_REMOTE}"
BRANCH="${PUSH_BRANCH:-}"
MODE=""

HEAD_BEFORE=""
REMOTE_OID_BEFORE=""

ALLOW_NON_CURRENT="${PUSH_ALLOW_NON_CURRENT_BRANCH:-false}"
ALLOW_NEW_BRANCH="${PUSH_ALLOW_NEW_BRANCH:-false}"

# ------------------------------------------------------------------------------
# Logging
# ------------------------------------------------------------------------------

log() {
    printf '[MedOrbits Push] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 1
}

usage() {
    cat <<'HELP'
MedOrbits Safe Git Push Utility

Usage:
  bash PUSH.sh --check
  bash PUSH.sh --dry-run
  bash PUSH.sh --push
  bash PUSH.sh --help

Modes:

  --check
      Inspect repository state, destination, and working tree.
      Does not fetch or push.

  --dry-run
      Fetches the selected remote branch, checks ancestry, and asks Git
      to simulate the push. Does not update the remote branch.

  --push
      Validates local and remote state, asks for typed confirmation,
      refreshes the remote state, and performs a normal Git push.

  --help
      Display this help.

Environment:

  PUSH_REMOTE
      Remote name. Defaults to origin.

  PUSH_BRANCH
      Destination branch. Defaults to the current local branch.

  PUSH_ALLOW_NON_CURRENT_BRANCH=true
      Permit pushing the current HEAD to a destination branch other
      than the current local branch.

      Also required when pushing from detached HEAD with an explicit
      PUSH_BRANCH.

  PUSH_ALLOW_NEW_BRANCH=true
      Permit pushing to a branch that does not yet exist remotely.

Safety:

  - No automatic staging or commits.
  - No force-pushes.
  - No reset, clean, checkout, merge, or rebase.
  - No deployment or release publication.
  - Push operations require a clean working tree.
  - Existing remote history must be an ancestor of local HEAD.
  - A remote update racing with this script is still protected by
    Git's normal non-fast-forward rejection.

Examples:

  bash PUSH.sh --check

  bash PUSH.sh --dry-run

  PUSH_REMOTE=origin PUSH_BRANCH=main bash PUSH.sh --dry-run

  PUSH_ALLOW_NEW_BRANCH=true \
    PUSH_BRANCH=feature/example \
    bash PUSH.sh --push

Review the destination and committed changes before pushing.
HELP
}

# ------------------------------------------------------------------------------
# Basic validation
# ------------------------------------------------------------------------------

require_command() {
    command -v "$1" >/dev/null 2>&1 ||
        die "Required command not found: $1"
}

validate_boolean() {
    local name="$1"
    local value="$2"

    case "$value" in
        true|false)
            ;;
        *)
            die "$name must be exactly 'true' or 'false'."
            ;;
    esac
}

require_git_repository() {
    require_command git

    git -C "$REPO_ROOT" rev-parse --is-inside-work-tree \
        >/dev/null 2>&1 ||
        die "Not inside a Git working tree: $REPO_ROOT"
}

# ------------------------------------------------------------------------------
# Branch and destination validation
# ------------------------------------------------------------------------------

resolve_branch() {
    local current_branch

    current_branch="$(
        git -C "$REPO_ROOT" symbolic-ref \
            --quiet --short HEAD 2>/dev/null || true
    )"

    if [[ -z "$BRANCH" ]]; then
        BRANCH="$current_branch"
    fi

    [[ -n "$BRANCH" ]] ||
        die "Detached HEAD detected. Set PUSH_BRANCH explicitly."

    git -C "$REPO_ROOT" check-ref-format \
        --branch "$BRANCH" >/dev/null 2>&1 ||
        die "Invalid destination branch: $BRANCH"

    if [[ -z "$current_branch" ]]; then
        [[ "$ALLOW_NON_CURRENT" == "true" ]] ||
            die "Detached HEAD requires PUSH_ALLOW_NON_CURRENT_BRANCH=true."
    elif [[ "$BRANCH" != "$current_branch" ]]; then
        [[ "$ALLOW_NON_CURRENT" == "true" ]] ||
            die "Destination '$BRANCH' differs from current branch '$current_branch'. Set PUSH_ALLOW_NON_CURRENT_BRANCH=true only after reviewing the destination."
    fi

    log "Repository: $REPO_ROOT"
    log "Current branch: ${current_branch:-DETACHED HEAD}"
    log "Destination branch: $BRANCH"
}

# ------------------------------------------------------------------------------
# Remote validation
# ------------------------------------------------------------------------------

check_remote() {
    [[ -n "$REMOTE" ]] ||
        die "PUSH_REMOTE must not be empty."

    git -C "$REPO_ROOT" remote get-url "$REMOTE" \
        >/dev/null 2>&1 ||
        die "Remote '$REMOTE' is not configured."

    # Do not print the remote URL. It could contain embedded credentials.
    log "Remote: $REMOTE"
    log "Destination ref: refs/heads/$BRANCH"
}

# ------------------------------------------------------------------------------
# Commit validation
# ------------------------------------------------------------------------------

check_commit() {
    git -C "$REPO_ROOT" rev-parse --verify HEAD \
        >/dev/null 2>&1 ||
        die "No commit exists yet. Create and review a commit first."

    HEAD_BEFORE="$(
        git -C "$REPO_ROOT" rev-parse HEAD
    )"

    log "Local HEAD: $(git -C "$REPO_ROOT" rev-parse --short HEAD)"
}

# ------------------------------------------------------------------------------
# Working tree validation
# ------------------------------------------------------------------------------

check_conflicts() {
    local conflicts

    conflicts="$(
        git -C "$REPO_ROOT" ls-files --unmerged
    )"

    if [[ -n "$conflicts" ]]; then
        warn "Unresolved index conflicts detected:"
        printf '%s\n' "$conflicts" >&2
        return 1
    fi

    return 0
}

check_working_tree() {
    local status

    check_conflicts ||
        die "Resolve Git conflicts before continuing."

    status="$(
        git -C "$REPO_ROOT" status \
            --porcelain=v1 \
            --untracked-files=all
    )"

    if [[ -n "$status" ]]; then
        warn "Uncommitted or untracked files detected:"
        git -C "$REPO_ROOT" status --short >&2

        die "Working tree is not clean. Preserve and review these changes before pushing."
    fi

    log "Working tree is clean."
}

check_state_unchanged() {
    local current_head

    current_head="$(
        git -C "$REPO_ROOT" rev-parse HEAD
    )"

    [[ "$current_head" == "$HEAD_BEFORE" ]] ||
        die "Local HEAD changed during preflight. Restart the push operation."

    check_working_tree
}

# ------------------------------------------------------------------------------
# Upstream information
# ------------------------------------------------------------------------------

check_upstream() {
    local upstream

    upstream="$(
        git -C "$REPO_ROOT" rev-parse \
            --abbrev-ref \
            --symbolic-full-name \
            '@{upstream}' 2>/dev/null || true
    )"

    if [[ -n "$upstream" ]]; then
        log "Configured upstream: $upstream"
    else
        log "No upstream configured. The explicit destination will be used."
    fi
}

# ------------------------------------------------------------------------------
# Remote branch inspection
# ------------------------------------------------------------------------------

# Query the actual remote branch.
#
# Return codes:
#   0 = branch exists
#   1 = branch does not exist
#
# Other remote errors terminate the script.
inspect_remote_branch() {
    local output
    local result
    local ref

    ref="refs/heads/$BRANCH"
    REMOTE_OID_BEFORE=""

    if output="$(
        git -C "$REPO_ROOT" ls-remote \
            --exit-code \
            --heads \
            "$REMOTE" \
            "$ref"
    )"; then
        [[ -n "$output" ]] ||
            die "Remote query returned no branch information."

        REMOTE_OID_BEFORE="${output%%$'\t'*}"

        [[ "$REMOTE_OID_BEFORE" =~ ^[0-9a-fA-F]{40,64}$ ]] ||
            die "Remote returned an invalid object ID."

        return 0
    else
        result=$?

        if [[ "$result" -eq 2 ]]; then
            REMOTE_OID_BEFORE=""
            return 1
        fi

        die "Unable to inspect remote branch. Check remote access and credentials."
    fi
}

# Fetch the exact destination branch into FETCH_HEAD.
#
# This intentionally does not depend on a possibly stale local
# refs/remotes/<remote>/<branch> tracking reference.
fetch_destination_branch() {
    log "Fetching destination branch for ancestry validation..."

    git -C "$REPO_ROOT" fetch \
        --no-tags \
        "$REMOTE" \
        "refs/heads/$BRANCH" ||
        die "Fetch failed. The remote branch may have changed or become unavailable."

    git -C "$REPO_ROOT" rev-parse \
        --verify 'FETCH_HEAD^{commit}' \
        >/dev/null 2>&1 ||
        die "Could not resolve the fetched destination commit."

    REMOTE_OID_BEFORE="$(
        git -C "$REPO_ROOT" rev-parse 'FETCH_HEAD^{commit}'
    )"

    log "Fetched remote commit: $(git -C "$REPO_ROOT" rev-parse --short "$REMOTE_OID_BEFORE")"
}

# ------------------------------------------------------------------------------
# Remote ancestry validation
# ------------------------------------------------------------------------------

check_remote_ancestry() {
    local local_oid

    local_oid="$(
        git -C "$REPO_ROOT" rev-parse HEAD
    )"

    if [[ -z "$REMOTE_OID_BEFORE" ]]; then
        [[ "$ALLOW_NEW_BRANCH" == "true" ]] ||
            die "Remote branch does not exist. Set PUSH_ALLOW_NEW_BRANCH=true only after reviewing the new-branch destination."

        log "New remote branch explicitly permitted."
        return 0
    fi

    if [[ "$REMOTE_OID_BEFORE" == "$local_oid" ]]; then
        log "Remote branch already points to local HEAD."
        return 2
    fi

    if git -C "$REPO_ROOT" merge-base --is-ancestor \
        "$REMOTE_OID_BEFORE" "$local_oid"; then
        log "Remote history is contained in local HEAD."
        log "Fast-forward preflight passed."
        return 0
    else
        local result=$?

        if [[ "$result" -ne 1 ]]; then
            die "Git could not determine remote ancestry."
        fi
    fi

    if git -C "$REPO_ROOT" merge-base --is-ancestor \
        "$local_oid" "$REMOTE_OID_BEFORE"; then
        die "Remote branch is ahead of local HEAD. Integrate remote commits before pushing."
    else
        local result=$?

        if [[ "$result" -ne 1 ]]; then
            die "Git could not determine local ancestry."
        fi
    fi

    die "Local and remote histories have diverged. Reconcile them before pushing."
}

# ------------------------------------------------------------------------------
# Push preview
# ------------------------------------------------------------------------------

show_preview() {
    printf '\n'
    printf '%s\n' '--- Push plan ---'
    printf 'Repository: %s\n' "$REPO_ROOT"
    printf 'Remote:     %s\n' "$REMOTE"
    printf 'Branch:     %s\n' "$BRANCH"
    printf 'Commit:     %s\n' "$HEAD_BEFORE"
    printf 'Refspec:    HEAD:refs/heads/%s\n' "$BRANCH"

    printf '\n%s\n' '--- Commits to publish ---'

    if [[ -n "$REMOTE_OID_BEFORE" ]]; then
        git -C "$REPO_ROOT" log \
            --oneline \
            --decorate \
            "$REMOTE_OID_BEFORE..HEAD"
    else
        git -C "$REPO_ROOT" log \
            --oneline \
            --decorate \
            -10 HEAD

        log "No existing remote branch was found."
    fi

    printf '\n'
}

# ------------------------------------------------------------------------------
# Remote preflight
# ------------------------------------------------------------------------------

refresh_remote_state() {
    if inspect_remote_branch; then
        fetch_destination_branch
    else
        log "Remote branch does not currently exist."
        REMOTE_OID_BEFORE=""
    fi
}

validate_remote_state() {
    local ancestry_result=0

    refresh_remote_state

    check_remote_ancestry || ancestry_result=$?

    if [[ "$ancestry_result" -eq 2 ]]; then
        return 2
    fi

    [[ "$ancestry_result" -eq 0 ]] ||
        die "Remote ancestry validation failed."

    return 0
}

# ------------------------------------------------------------------------------
# Dry-run
# ------------------------------------------------------------------------------

push_dry_run() {
    local ancestry_result=0

    check_working_tree

    validate_remote_state || ancestry_result=$?

    if [[ "$ancestry_result" -eq 2 ]]; then
        log "No push necessary. Remote already matches local HEAD."
        return 0
    fi

    [[ "$ancestry_result" -eq 0 ]] ||
        die "Remote validation failed."

    show_preview
    check_state_unchanged

    log "Running Git push dry-run..."

    git -C "$REPO_ROOT" push \
        --dry-run \
        --porcelain \
        "$REMOTE" \
        "HEAD:refs/heads/$BRANCH" ||
        die "Git push dry-run failed."

    log "Dry-run completed."
    log "No remote branch update was requested."
}

# ------------------------------------------------------------------------------
# Real push
# ------------------------------------------------------------------------------

push_for_real() {
    local ancestry_result=0
    local confirmation

    check_working_tree

    validate_remote_state || ancestry_result=$?

    if [[ "$ancestry_result" -eq 2 ]]; then
        log "No push necessary. Remote already matches local HEAD."
        return 0
    fi

    [[ "$ancestry_result" -eq 0 ]] ||
        die "Remote validation failed."

    show_preview
    check_state_unchanged

    printf '\n'
    warn "A real push to the configured remote is about to be performed."
    warn "Review the destination branch and every commit listed above."

    printf 'Type exactly PUSH-%s to continue: ' "$BRANCH"

    IFS= read -r confirmation ||
        die "Confirmation was not received."

    [[ "$confirmation" == "PUSH-$BRANCH" ]] ||
        die "Confirmation failed. No push was performed."

    # Check local state again after confirmation.
    check_state_unchanged

    # Refresh remote state immediately before the push.
    # Git itself will still reject a concurrent non-fast-forward update.
    log "Rechecking remote state before push..."

    ancestry_result=0
    validate_remote_state || ancestry_result=$?

    if [[ "$ancestry_result" -eq 2 ]]; then
        log "Remote now matches local HEAD. No push necessary."
        return 0
    fi

    [[ "$ancestry_result" -eq 0 ]] ||
        die "Remote state changed or ancestry validation failed."

    check_state_unchanged

    log "Pushing committed changes..."

    # No '+' refspec and no --force option are used.
    # Git's normal fast-forward rules remain enabled.
    git -C "$REPO_ROOT" push \
        --porcelain \
        "$REMOTE" \
        "HEAD:refs/heads/$BRANCH" ||
        die "Push failed. Review the remote branch before retrying."

    log "Git push completed successfully."
    log "Pushed commit: $HEAD_BEFORE"

    warn "No deployment, migration, or release publication was performed."
}

# ------------------------------------------------------------------------------
# Main
# ------------------------------------------------------------------------------

main() {
    [[ "$#" -eq 1 ]] || {
        usage
        die "Provide exactly one mode."
    }

    MODE="$1"

    case "$MODE" in
        --help|-h)
            usage
            return 0
            ;;
        --check|--dry-run|--push)
            ;;
        *)
            usage
            die "Unknown option: $MODE"
            ;;
    esac

    validate_boolean "PUSH_ALLOW_NON_CURRENT_BRANCH" "$ALLOW_NON_CURRENT"
    validate_boolean "PUSH_ALLOW_NEW_BRANCH" "$ALLOW_NEW_BRANCH"

    require_git_repository
    resolve_branch
    check_remote
    check_commit
    check_upstream

    case "$MODE" in
        --check)
            check_conflicts ||
                die "Resolve conflicts before continuing."

            git -C "$REPO_ROOT" status \
                --short \
                --branch

            check_working_tree

            log "Check completed. No fetch or push was performed."
            ;;

        --dry-run)
            push_dry_run
            ;;

        --push)
            push_for_real
            ;;
    esac
}

main "$@"
