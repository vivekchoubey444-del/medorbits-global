#!/usr/bin/env bash

# ============================================================
# MedOrbits -- Safe Git Push Utility
# File: /PUSH.sh
# Version: 2.0.0
#
# Purpose:
#   Safely synchronize local commits with the remote branch
#   and push without force-pushing or rewriting remote history.
#
# Features:
#   - Detects the current branch or GitHub Actions branch.
#   - Fetches remote changes.
#   - Rebases local commits onto the latest remote branch.
#   - Aborts safely if conflicts occur.
#   - Retries a non-fast-forward push.
#   - Never force-pushes.
# ============================================================

set -Eeuo pipefail

readonly SCRIPT_NAME="MedOrbits Safe Push"
readonly MAX_PUSH_ATTEMPTS=3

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
    if git rev-parse --verify -q REBASE_HEAD >/dev/null 2>&1; then
        warn "An unfinished rebase was detected."
        warn "The script will not automatically discard changes."
    fi
}

trap cleanup EXIT

log "Starting ${SCRIPT_NAME}"

# ------------------------------------------------------------
# 1. Verify Git repository
# ------------------------------------------------------------

git rev-parse --is-inside-work-tree >/dev/null 2>&1 \
    || fail "This directory is not a Git repository."

# ------------------------------------------------------------
# 2. Verify remote
# ------------------------------------------------------------

REMOTE="origin"

git remote get-url "$REMOTE" >/dev/null 2>&1 \
    || fail "Git remote 'origin' is not configured."

# ------------------------------------------------------------
# 3. Detect target branch
# ------------------------------------------------------------

BRANCH="${GITHUB_REF_NAME:-}"

if [[ -z "$BRANCH" ]]; then
    BRANCH="$(git symbolic-ref --quiet --short HEAD || true)"
fi

[[ -n "$BRANCH" ]] \
    || fail "Unable to detect branch. Set GITHUB_REF_NAME."

[[ "$BRANCH" != *"/"* ]] \
    || fail "Invalid branch name: $BRANCH"

log "Remote: $REMOTE"
log "Target branch: $BRANCH"

# ------------------------------------------------------------
# 4. Verify working tree
# ------------------------------------------------------------

if [[ -n "$(git status --porcelain)" ]]; then
    fail "Working tree is not clean. Commit or safely stash changes first."
fi

# ------------------------------------------------------------
# 5. Verify Git identity
# ------------------------------------------------------------

git config user.name >/dev/null \
    || fail "Git user.name is not configured."

git config user.email >/dev/null \
    || fail "Git user.email is not configured."

# ------------------------------------------------------------
# 6. Fetch latest remote branch
# ------------------------------------------------------------

log "Fetching latest remote changes..."

git fetch --prune "$REMOTE" \
    || fail "Unable to fetch remote changes."

REMOTE_REF="refs/remotes/${REMOTE}/${BRANCH}"

git show-ref --verify --quiet "$REMOTE_REF" \
    || fail "Remote branch $BRANCH does not exist."

# ------------------------------------------------------------
# 7. Verify local and remote histories
# ------------------------------------------------------------

if git merge-base HEAD "$REMOTE_REF" >/dev/null 2>&1; then
    log "Local and remote histories share a common ancestor."
else
    fail "No common Git history found. Manual reconciliation required."
fi

# ------------------------------------------------------------
# 8. Rebase local commits onto remote
# ------------------------------------------------------------

if git merge-base --is-ancestor "$REMOTE_REF" HEAD; then
    log "Local branch already contains remote changes."
else
    log "Synchronizing local commits with remote branch..."

    if ! git rebase "$REMOTE_REF"; then
        warn "Rebase conflict detected."
        warn "Attempting to abort the incomplete rebase."

        git rebase --abort \
            || warn "Rebase abort failed. Manual recovery is required."

        fail "Push cancelled. Resolve conflicts and run again."
    fi
fi

# ------------------------------------------------------------
# 9. Push with bounded retries
# ------------------------------------------------------------

for ((attempt = 1; attempt <= MAX_PUSH_ATTEMPTS; attempt++)); do

    log "Push attempt ${attempt}/${MAX_PUSH_ATTEMPTS}"

    if git push "$REMOTE" "HEAD:refs/heads/${BRANCH}"; then
        log "Push completed successfully."
        exit 0
    fi

    if (( attempt == MAX_PUSH_ATTEMPTS )); then
        fail "Push failed after ${MAX_PUSH_ATTEMPTS} attempts."
    fi

    warn "Remote branch may have changed during push."
    log "Fetching and rebasing again..."

    git fetch "$REMOTE" \
        || fail "Unable to fetch latest remote changes."

    if ! git rebase "$REMOTE_REF"; then
        warn "Rebase conflict detected during retry."

        git rebase --abort \
            || warn "Rebase abort failed. Manual recovery is required."

        fail "Push cancelled because remote changes conflict."
    fi

done

fail "Unexpected push termination."
