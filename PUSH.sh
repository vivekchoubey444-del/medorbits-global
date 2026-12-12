#!/usr/bin/env bash

# ============================================================
# MEDORBITS -- SAFE GIT PUSH UTILITY
# File: /PUSH.sh
# Version: 2.1.0
#
# Purpose:
#   Safely synchronize local commits with the remote branch
#   and push without rewriting remote history.
#
# Features:
#   - Detects the current local branch.
#   - Validates Git branch names.
#   - Rejects detached HEAD states.
#   - Rejects pull-request merge references.
#   - Verifies the working tree is clean.
#   - Fetches remote changes.
#   - Rebases local commits onto remote history.
#   - Aborts safely on rebase conflicts.
#   - Retries bounded non-fast-forward failures.
#   - Never force-pushes.
#   - Never automatically stashes or discards changes.
#
# Security:
#   - No credential storage.
#   - No force push.
#   - No automatic commit creation.
#   - No automatic branch creation.
#   - No history rewriting of the remote branch.
# ============================================================

set -Eeuo pipefail

readonly SCRIPT_NAME="MedOrbits Safe Push"
readonly REMOTE="origin"
readonly MAX_PUSH_ATTEMPTS=3

REBASE_STARTED_BY_SCRIPT=0
PUSH_COMPLETED=0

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

cleanup() {
    local exit_code=$?

    if (( REBASE_STARTED_BY_SCRIPT == 1 )); then
        if git rev-parse --verify -q REBASE_HEAD >/dev/null 2>&1; then
            warn "An unfinished rebase remains."
            warn "Manual recovery is required."
            warn "Inspect with: git status"
        fi
    fi

    if (( PUSH_COMPLETED == 1 )); then
        log "Safe push operation completed."
    elif (( exit_code != 0 )); then
        warn "Safe push operation terminated without success."
    fi

    return 0
}

trap cleanup EXIT

# ------------------------------------------------------------
# 01. Verify Git repository
# ------------------------------------------------------------

log "Starting ${SCRIPT_NAME}"

git rev-parse --is-inside-work-tree >/dev/null 2>&1 \
    || fail "This directory is not a Git repository."

# ------------------------------------------------------------
# 02. Reject an existing rebase or merge
# ------------------------------------------------------------

if git rev-parse --verify -q REBASE_HEAD >/dev/null 2>&1; then
    fail "An existing rebase is in progress. Resolve it manually first."
fi

if [[ -f "$(git rev-parse --git-path MERGE_HEAD)" ]]; then
    fail "An existing merge is in progress. Resolve it manually first."
fi

# ------------------------------------------------------------
# 03. Verify remote
# ------------------------------------------------------------

git remote get-url "$REMOTE" >/dev/null 2>&1 \
    || fail "Git remote '${REMOTE}' is not configured."

REMOTE_URL="$(git remote get-url "$REMOTE")"

[[ -n "$REMOTE_URL" ]] \
    || fail "Remote URL is empty."

# ------------------------------------------------------------
# 04. Detect and validate current branch
# ------------------------------------------------------------

BRANCH="$(git symbolic-ref --quiet --short HEAD || true)"

[[ -n "$BRANCH" ]] \
    || fail "Detached HEAD detected. Checkout a local branch first."

git check-ref-format --branch "$BRANCH" >/dev/null 2>&1 \
    || fail "Invalid local branch name: ${BRANCH}"

# Do not use pull-request merge references as push targets.
if [[ "${GITHUB_EVENT_NAME:-}" == "pull_request" ||
      "${GITHUB_EVENT_NAME:-}" == "pull_request_target" ]]; then
    fail "Pull-request workflows are not permitted to push using this utility."
fi

# If running in GitHub Actions, verify the expected branch.
if [[ -n "${GITHUB_REF_NAME:-}" ]]; then
    [[ "${GITHUB_REF_TYPE:-branch}" == "branch" ]] \
        || fail "GitHub reference is not a branch."

    [[ "$GITHUB_REF_NAME" == "$BRANCH" ]] \
        || fail "Checked-out branch does not match GITHUB_REF_NAME."
fi

log "Remote: ${REMOTE}"
log "Target branch: ${BRANCH}"

# ------------------------------------------------------------
# 05. Verify working tree and index
# ------------------------------------------------------------

if [[ -n "$(git status --porcelain=v1 --untracked-files=all)" ]]; then
    fail "Working tree is not clean. Commit or safely stash changes first."
fi

# ------------------------------------------------------------
# 06. Verify Git identity
# ------------------------------------------------------------

git var GIT_COMMITTER_IDENT >/dev/null 2>&1 \
    || fail "Git committer identity is not configured."

# ------------------------------------------------------------
# 07. Fetch latest remote branch
# ------------------------------------------------------------

log "Fetching latest remote changes..."

git fetch --prune "$REMOTE" \
    || fail "Unable to fetch remote changes."

REMOTE_REF="refs/remotes/${REMOTE}/${BRANCH}"

git show-ref --verify --quiet "$REMOTE_REF" \
    || fail "Remote branch '${BRANCH}' does not exist."

# ------------------------------------------------------------
# 08. Verify shared history
# ------------------------------------------------------------

if ! git merge-base HEAD "$REMOTE_REF" >/dev/null 2>&1; then
    fail "Local and remote histories have no common ancestor."
fi

log "Local and remote histories share a common ancestor."

# ------------------------------------------------------------
# 09. Rebase helper
# ------------------------------------------------------------

rebase_onto_remote() {

    if git merge-base --is-ancestor "$REMOTE_REF" HEAD; then
        log "Local branch already contains the latest remote history."
        return 0
    fi

    log "Rebasing local commits onto ${REMOTE_REF}..."

    REBASE_STARTED_BY_SCRIPT=1

    if git rebase "$REMOTE_REF"; then
        REBASE_STARTED_BY_SCRIPT=0
        log "Rebase completed successfully."
        return 0
    fi

    warn "Rebase failed or conflicts were detected."

    if git rev-parse --verify -q REBASE_HEAD >/dev/null 2>&1; then
        if git rebase --abort; then
            REBASE_STARTED_BY_SCRIPT=0
            warn "The incomplete rebase was aborted safely."
        else
            warn "Unable to abort the rebase automatically."
            warn "Inspect the repository manually before continuing."
        fi
    else
        REBASE_STARTED_BY_SCRIPT=0
    fi

    return 1
}

# ------------------------------------------------------------
# 10. Initial synchronization
# ------------------------------------------------------------

rebase_onto_remote \
    || fail "Initial synchronization failed. Manual reconciliation required."

# ------------------------------------------------------------
# 11. Push with bounded retries
# ------------------------------------------------------------

for ((attempt = 1; attempt <= MAX_PUSH_ATTEMPTS; attempt++)); do

    log "Push attempt ${attempt}/${MAX_PUSH_ATTEMPTS}"

    if git push --porcelain "$REMOTE" "HEAD:refs/heads/${BRANCH}"; then
        PUSH_COMPLETED=1
        log "Successfully pushed to ${REMOTE}/${BRANCH}."
        exit 0
    fi

    if (( attempt == MAX_PUSH_ATTEMPTS )); then
        fail "Push failed after ${MAX_PUSH_ATTEMPTS} attempts."
    fi

    warn "Push was rejected or failed."

    log "Fetching remote updates before retry..."

    git fetch "$REMOTE" \
        || fail "Unable to fetch remote changes during retry."

    git show-ref --verify --quiet "$REMOTE_REF" \
        || fail "Remote branch disappeared during synchronization."

    if ! git merge-base HEAD "$REMOTE_REF" >/dev/null 2>&1; then
        fail "Remote history changed incompatibly. Manual reconciliation required."
    fi

    rebase_onto_remote \
        || fail "Retry synchronization failed. Manual reconciliation required."

done

fail "Unexpected push termination."

# ============================================================
# END OF MEDORBITS SAFE GIT PUSH UTILITY
# ============================================================
