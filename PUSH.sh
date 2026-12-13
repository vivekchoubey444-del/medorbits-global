#!/usr/bin/env bash

# ============================================================
# MEDORBITS -- AUTOMATED SAFE GIT PUSH UTILITY
# File: /PUSH.sh
# Version: 3.0.0
#
# Features:
#   - Automatically push after every successful local commit.
#   - Install and uninstall the Git post-commit hook.
#   - Detect and validate the current branch.
#   - Reject detached HEAD and pull-request contexts.
#   - Require a clean working tree.
#   - Fetch and rebase remote changes.
#   - Abort failed rebases where possible.
#   - Retry bounded push failures.
#   - Never force-push.
#   - Never create commits automatically.
#   - Never stash or discard user changes.
#   - Prevent concurrent push executions.
#
# Usage:
#   ./PUSH.sh                 Run safe synchronization
#   ./PUSH.sh --install-hook  Enable automatic pushing
#   ./PUSH.sh --uninstall-hook Disable automatic pushing
#   ./PUSH.sh --help          Show help
# ============================================================

set -Eeuo pipefail

readonly SCRIPT_NAME="MedOrbits Automated Safe Push"
readonly REMOTE="origin"
readonly MAX_PUSH_ATTEMPTS=3
readonly LOCK_NAME="medorbits-safe-push"

REBASE_STARTED_BY_SCRIPT=0
PUSH_COMPLETED=0
LOCK_DIR=""

log() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

fail() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 1
}

show_help() {
    cat <<'EOF'
MedOrbits Automated Safe Push

Commands:
  ./PUSH.sh
      Fetch, rebase and push the current branch.

  ./PUSH.sh --install-hook
      Install automatic push after every successful commit.

  ./PUSH.sh --uninstall-hook
      Remove the MedOrbits automatic push hook.

  ./PUSH.sh --help
      Display this help.

Safety:
  No force-push.
  No automatic commits.
  No automatic stash.
  No automatic discard.
  No automatic branch creation.
EOF
}

cleanup() {
    local exit_code=$?

    if (( REBASE_STARTED_BY_SCRIPT == 1 )); then
        warn "A rebase may still be in progress."
        warn "Inspect the repository using: git status"
    fi

    if [[ -n "$LOCK_DIR" && -d "$LOCK_DIR" ]]; then
        rmdir "$LOCK_DIR" 2>/dev/null || true
    fi

    if (( PUSH_COMPLETED == 1 )); then
        log "Safe push completed."
    elif (( exit_code != 0 )); then
        warn "Safe push did not complete successfully."
    fi

    return 0
}

trap cleanup EXIT

# ------------------------------------------------------------
# 01. Resolve repository and script paths
# ------------------------------------------------------------

REPOSITORY_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" \
    || fail "This directory is not inside a Git repository."

readonly REPOSITORY_ROOT

SCRIPT_PATH="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)/$(basename "${BASH_SOURCE[0]}")"
readonly SCRIPT_PATH

GIT_DIR="$(git rev-parse --absolute-git-dir)"
readonly GIT_DIR

HOOKS_PATH="$(git rev-parse --git-path hooks)"
if [[ "$HOOKS_PATH" != /* ]]; then
    HOOKS_PATH="${REPOSITORY_ROOT}/${HOOKS_PATH}"
fi

readonly HOOKS_PATH
readonly POST_COMMIT_HOOK="${HOOKS_PATH}/post-commit"

# ------------------------------------------------------------
# 02. Install automatic post-commit hook
# ------------------------------------------------------------

install_hook() {
    mkdir -p "$HOOKS_PATH"

    if [[ -f "$POST_COMMIT_HOOK" ]]; then
        if grep -Fq "$LOCK_NAME" "$POST_COMMIT_HOOK"; then
            log "MedOrbits automatic push hook is already installed."
            return 0
        fi

        fail "An existing post-commit hook was found. It was not overwritten. Integrate the MedOrbits hook manually."
    fi

    local temporary_hook
    temporary_hook="$(mktemp "${HOOKS_PATH}/.post-commit.XXXXXX")"

    {
        printf '%s\n' '#!/usr/bin/env bash'
        printf '%s\n' '# MedOrbits automatic push hook'
        printf '# %s\n' "$LOCK_NAME"
        printf 'REPOSITORY_ROOT=%q\n' "$REPOSITORY_ROOT"
        printf 'PUSH_SCRIPT=%q\n' "$SCRIPT_PATH"
        cat <<'HOOK'
set -Eeuo pipefail

cd "$REPOSITORY_ROOT"

if ! "$PUSH_SCRIPT"; then
    printf '%s\n' \
      "[MedOrbits] Automatic push failed. Your local commit is preserved." >&2
    printf '%s\n' \
      "[MedOrbits] Run ./PUSH.sh manually after resolving the issue." >&2
fi

exit 0
HOOK
    } > "$temporary_hook"

    chmod 0755 "$temporary_hook"

    if [[ -e "$POST_COMMIT_HOOK" ]]; then
        rm -f "$temporary_hook"
        fail "A post-commit hook appeared during installation. No existing hook was replaced."
    fi

    mv "$temporary_hook" "$POST_COMMIT_HOOK"

    log "Automatic push hook installed."
    log "Every successful local commit will trigger PUSH.sh."
}

# ------------------------------------------------------------
# 03. Uninstall automatic post-commit hook
# ------------------------------------------------------------

uninstall_hook() {
    if [[ ! -f "$POST_COMMIT_HOOK" ]]; then
        log "No post-commit hook is installed."
        return 0
    fi

    if ! grep -Fq "$LOCK_NAME" "$POST_COMMIT_HOOK"; then
        fail "The existing post-commit hook is not identified as a MedOrbits hook. It was preserved."
    fi

    rm -- "$POST_COMMIT_HOOK"

    log "MedOrbits automatic push hook removed."
}

# ------------------------------------------------------------
# 04. Command handling
# ------------------------------------------------------------

case "${1:-}" in
    --help|-h)
        show_help
        exit 0
        ;;
    --install-hook)
        install_hook
        exit 0
        ;;
    --uninstall-hook)
        uninstall_hook
        exit 0
        ;;
    "")
        ;;
    *)
        fail "Unknown option: $1. Use --help."
        ;;
esac

# ------------------------------------------------------------
# 05. Verify Git repository state
# ------------------------------------------------------------

log "Starting ${SCRIPT_NAME}"

cd "$REPOSITORY_ROOT"

if git rev-parse --verify -q REBASE_HEAD >/dev/null 2>&1; then
    fail "An existing rebase is in progress. Resolve it manually first."
fi

if [[ -f "$(git rev-parse --git-path MERGE_HEAD)" ]]; then
    fail "An existing merge is in progress. Resolve it manually first."
fi

if [[ -f "$(git rev-parse --git-path CHERRY_PICK_HEAD)" ]]; then
    fail "A cherry-pick is in progress. Resolve it manually first."
fi

# ------------------------------------------------------------
# 06. Prevent concurrent executions
# ------------------------------------------------------------

LOCK_DIR="${GIT_DIR}/${LOCK_NAME}.lock"

if ! mkdir "$LOCK_DIR" 2>/dev/null; then
    fail "Another MedOrbits push operation may already be running. Lock: ${LOCK_DIR}"
fi

# ------------------------------------------------------------
# 07. Verify remote
# ------------------------------------------------------------

git remote get-url "$REMOTE" >/dev/null 2>&1 \
    || fail "Git remote '${REMOTE}' is not configured."

REMOTE_URL="$(git remote get-url "$REMOTE")"

[[ -n "$REMOTE_URL" ]] \
    || fail "Remote URL is empty."

# ------------------------------------------------------------
# 08. Detect and validate current branch
# ------------------------------------------------------------

BRANCH="$(git symbolic-ref --quiet --short HEAD || true)"

[[ -n "$BRANCH" ]] \
    || fail "Detached HEAD detected."

git check-ref-format --branch "$BRANCH" >/dev/null 2>&1 \
    || fail "Invalid branch name: ${BRANCH}"

if [[ "${GITHUB_EVENT_NAME:-}" == "pull_request" ||
      "${GITHUB_EVENT_NAME:-}" == "pull_request_target" ]]; then
    fail "Pull-request workflows cannot push using this utility."
fi

if [[ -n "${GITHUB_REF_NAME:-}" ]]; then
    [[ "${GITHUB_REF_TYPE:-branch}" == "branch" ]] \
        || fail "GitHub reference is not a branch."

    [[ "$GITHUB_REF_NAME" == "$BRANCH" ]] \
        || fail "Local branch does not match the GitHub branch."
fi

log "Remote: ${REMOTE}"
log "Branch: ${BRANCH}"

# ------------------------------------------------------------
# 09. Verify working tree and index
# ------------------------------------------------------------

if [[ -n "$(git status --porcelain=v1 --untracked-files=all)" ]]; then
    fail "Working tree is not clean. Commit or safely stash changes first."
fi

# ------------------------------------------------------------
# 10. Verify Git identity
# ------------------------------------------------------------

git var GIT_COMMITTER_IDENT >/dev/null 2>&1 \
    || fail "Git committer identity is not configured."

# ------------------------------------------------------------
# 11. Fetch remote changes
# ------------------------------------------------------------

log "Fetching remote changes..."

git fetch --prune "$REMOTE" \
    || fail "Unable to fetch remote changes."

REMOTE_REF="refs/remotes/${REMOTE}/${BRANCH}"

git show-ref --verify --quiet "$REMOTE_REF" \
    || fail "Remote branch '${BRANCH}' does not exist."

# ------------------------------------------------------------
# 12. Verify common history
# ------------------------------------------------------------

git merge-base HEAD "$REMOTE_REF" >/dev/null 2>&1 \
    || fail "Local and remote histories have no common ancestor."

# ------------------------------------------------------------
# 13. Rebase helper
# ------------------------------------------------------------

rebase_onto_remote() {
    if git merge-base --is-ancestor "$REMOTE_REF" HEAD; then
        log "Local branch already contains remote history."
        return 0
    fi

    log "Rebasing local commits onto ${REMOTE_REF}..."

    REBASE_STARTED_BY_SCRIPT=1

    if git rebase "$REMOTE_REF"; then
        REBASE_STARTED_BY_SCRIPT=0
        log "Rebase completed."
        return 0
    fi

    warn "Rebase failed."

    if git rev-parse --verify -q REBASE_HEAD >/dev/null 2>&1; then
        if git rebase --abort; then
            REBASE_STARTED_BY_SCRIPT=0
            warn "Incomplete rebase aborted."
        else
            warn "Unable to abort rebase automatically. Manual recovery required."
        fi
    else
        REBASE_STARTED_BY_SCRIPT=0
    fi

    return 1
}

# ------------------------------------------------------------
# 14. Initial synchronization
# ------------------------------------------------------------

rebase_onto_remote \
    || fail "Initial synchronization failed."

# ------------------------------------------------------------
# 15. Bounded push retries
# ------------------------------------------------------------

for ((attempt = 1; attempt <= MAX_PUSH_ATTEMPTS; attempt++)); do

    log "Push attempt ${attempt}/${MAX_PUSH_ATTEMPTS}"

    if git push --porcelain "$REMOTE" "HEAD:refs/heads/${BRANCH}"; then
        PUSH_COMPLETED=1
        log "Successfully pushed ${BRANCH} to ${REMOTE}."
        exit 0
    fi

    if (( attempt == MAX_PUSH_ATTEMPTS )); then
        fail "Push failed after ${MAX_PUSH_ATTEMPTS} attempts."
    fi

    warn "Push failed or was rejected."

    git fetch "$REMOTE" \
        || fail "Unable to fetch remote changes during retry."

    git show-ref --verify --quiet "$REMOTE_REF" \
        || fail "Remote branch disappeared."

    git merge-base HEAD "$REMOTE_REF" >/dev/null 2>&1 \
        || fail "Remote history changed incompatibly."

    rebase_onto_remote \
        || fail "Retry synchronization failed."
done

fail "Unexpected push termination."

