#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/functions/git.sh
# Version: 3.1.0
#
# PURPOSE
#   Centralized Git operations for repository maintenance and automation.
#
# FEATURES
#   - Repository and Git availability checks
#   - Automatic logging module integration
#   - Branch and remote inspection
#   - Status, diff and history
#   - Stage and commit changes
#   - Push and pull operations
#   - Fetch and synchronization
#   - Branch creation and switching
#   - Tag management
#   - Conflict detection
#   - Commit identity inspection
#   - Automated maintenance commits
#   - Centralized Git operation logging
#
# USAGE
#   source shell/functions/git.sh
#   mo_git status
#   mo_git commit "chore: repository maintenance"
#   mo_git push
# =============================================================================

# ---------------------------------------------------------------------------
# LOAD GUARD
# ---------------------------------------------------------------------------

if [[ "${MEDORBITS_GIT_LOADED:-0}" == "1" ]]; then
    return 0
fi

MEDORBITS_GIT_LOADED=1

# ---------------------------------------------------------------------------
# ROOT CONFIGURATION
# ---------------------------------------------------------------------------

if [[ -z "${MEDORBITS_ROOT:-}" ]]; then
    MEDORBITS_ROOT="$(
        git rev-parse --show-toplevel 2>/dev/null ||
        pwd
    )"
fi

export MEDORBITS_ROOT

MO_GIT_VERSION="3.1.0"

MO_GIT_ROOT="${MEDORBITS_GIT_ROOT:-$MEDORBITS_ROOT}"
MO_GIT_REMOTE="${MEDORBITS_GIT_REMOTE:-origin}"
MO_GIT_DEFAULT_BRANCH="${MEDORBITS_GIT_BRANCH:-main}"

MO_GIT_LOG_DIR="${MEDORBITS_LOG_DIR:-${MO_GIT_ROOT}/.medorbits-local-agent/logs}"
MO_GIT_LOG_FILE="${MO_GIT_LOG_DIR}/git.log"

MO_GIT_AUTO_STAGE="${MEDORBITS_GIT_AUTO_STAGE:-1}"
MO_GIT_AUTO_COMMIT="${MEDORBITS_GIT_AUTO_COMMIT:-0}"

# ---------------------------------------------------------------------------
# LOAD CENTRALIZED LOGGING
# ---------------------------------------------------------------------------

source "$MEDORBITS_ROOT/shell/functions/logging.sh"

# ---------------------------------------------------------------------------
# GIT LOGGING
# ---------------------------------------------------------------------------

mo_git_log() {
    local level="${1:-INFO}"
    shift || true

    local message="$*"
    local timestamp

    timestamp="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"

    if declare -F mo_log >/dev/null 2>&1; then
        mo_log "$level" "[GIT] $message"
    else
        printf '[%s] [%s] [GIT] %s\n' \
            "$timestamp" "$level" "$message" >&2

        mkdir -p "$MO_GIT_LOG_DIR" 2>/dev/null || true

        printf '[%s] [%s] [GIT] %s\n' \
            "$timestamp" "$level" "$message" \
            >> "$MO_GIT_LOG_FILE" 2>/dev/null || true
    fi
}

mo_git_error() {
    mo_git_log ERROR "$*"
    return 1
}

mo_git_success() {
    mo_git_log SUCCESS "$*"
}

# ---------------------------------------------------------------------------
# BASIC VALIDATION
# ---------------------------------------------------------------------------

mo_git_require() {
    command -v git >/dev/null 2>&1 || {
        mo_git_error "Git executable not found."
        return 1
    }

    git -C "$MO_GIT_ROOT" rev-parse \
        --is-inside-work-tree >/dev/null 2>&1 || {
        mo_git_error "Not a Git repository: $MO_GIT_ROOT"
        return 1
    }
}

mo_git_root() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" rev-parse --show-toplevel
}

mo_git_branch() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" branch --show-current
}

mo_git_remote_url() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" remote get-url "$MO_GIT_REMOTE"
}

mo_git_has_changes() {
    mo_git_require || return 1

    ! git -C "$MO_GIT_ROOT" diff \
        --quiet --ignore-submodules --
    || ! git -C "$MO_GIT_ROOT" diff \
        --cached --quiet --ignore-submodules --
    || [[ -n "$(git -C "$MO_GIT_ROOT" ls-files --others --exclude-standard)" ]]
}

# ---------------------------------------------------------------------------
# STATUS AND INSPECTION
# ---------------------------------------------------------------------------

mo_git_status() {
    mo_git_require || return 1

    mo_git_log INFO "Reading Git status."

    git -C "$MO_GIT_ROOT" status \
        --short \
        --branch
}

mo_git_full_status() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" status
}

mo_git_diff() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" diff "$@"
}

mo_git_staged_diff() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" diff --cached "$@"
}

mo_git_history() {
    mo_git_require || return 1

    local count="${1:-20}"

    [[ "$count" =~ ^[0-9]+$ ]] || {
        mo_git_error "History count must be a non-negative integer."
        return 1
    }

    git -C "$MO_GIT_ROOT" log \
        "-${count}" \
        --date=short \
        --pretty=format:'%h | %ad | %an | %s' \
        --decorate
}

mo_git_branches() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" branch -vv
}

mo_git_remotes() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" remote -v
}

mo_git_tags() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" tag --sort=-version:refname
}

# ---------------------------------------------------------------------------
# CHANGE STAGING
# ---------------------------------------------------------------------------

mo_git_stage_all() {
    mo_git_require || return 1

    mo_git_log INFO "Staging repository changes."

    # Stage tracked changes while excluding sensitive paths.
    git -C "$MO_GIT_ROOT" add -u -- . \
        ':(exclude)**/.env' \
        ':(exclude).env' \
        ':(exclude)**/*.pem' \
        ':(exclude)**/*.key' \
        ':(exclude)**/id_rsa' \
        ':(exclude)**/id_ed25519' \
        ':(exclude)**/credentials.json' \
        ':(exclude)**/service-account.json' || return 1

    # Stage untracked files with the same exclusions.
    git -C "$MO_GIT_ROOT" add --all -- . \
        ':(exclude)**/.env' \
        ':(exclude).env' \
        ':(exclude)**/*.pem' \
        ':(exclude)**/*.key' \
        ':(exclude)**/id_rsa' \
        ':(exclude)**/id_ed25519' \
        ':(exclude)**/credentials.json' \
        ':(exclude)**/service-account.json' || return 1

    mo_git_success "Repository changes staged."
}

mo_git_stage() {
    mo_git_require || return 1

    if [[ "$#" -eq 0 ]]; then
        mo_git_error "Specify one or more paths to stage."
        return 1
    fi

    git -C "$MO_GIT_ROOT" add -- "$@"
}

mo_git_unstage() {
    mo_git_require || return 1

    if [[ "$#" -eq 0 ]]; then
        git -C "$MO_GIT_ROOT" reset
    else
        git -C "$MO_GIT_ROOT" reset -- "$@"
    fi
}

# ---------------------------------------------------------------------------
# COMMIT
# ---------------------------------------------------------------------------

mo_git_commit() {
    mo_git_require || return 1

    local message="${1:-}"

    if [[ -z "$message" ]]; then
        mo_git_error "Commit message is required."
        return 1
    fi

    if git -C "$MO_GIT_ROOT" diff --cached --quiet; then
        mo_git_error "No staged changes to commit."
        return 1
    fi

    mo_git_log INFO "Creating commit: $message"

    git -C "$MO_GIT_ROOT" commit -m "$message" || return 1

    mo_git_success "Commit created."
}

mo_git_auto_commit() {
    mo_git_require || return 1

    local message="${1:-chore: automated MedOrbits maintenance}"

    mo_git_stage_all || return 1

    if git -C "$MO_GIT_ROOT" diff --cached --quiet; then
        mo_git_log INFO "No changes available for commit."
        return 0
    fi

    mo_git_commit "$message"
}

# ---------------------------------------------------------------------------
# FETCH AND SYNCHRONIZATION
# ---------------------------------------------------------------------------

mo_git_fetch() {
    mo_git_require || return 1

    mo_git_log INFO "Fetching remote updates."

    git -C "$MO_GIT_ROOT" fetch \
        --prune \
        "$MO_GIT_REMOTE"
}

mo_git_pull() {
    mo_git_require || return 1

    local branch
    branch="$(mo_git_branch)" || return 1

    if [[ -z "$branch" ]]; then
        mo_git_error "Detached HEAD. Cannot pull without a branch."
        return 1
    fi

    if [[ -n "$(git -C "$MO_GIT_ROOT" status --porcelain)" ]]; then
        mo_git_error "Working tree is not clean. Commit or stash changes first."
        return 1
    fi

    mo_git_log INFO "Pulling updates for $branch."

    git -C "$MO_GIT_ROOT" pull \
        --ff-only \
        "$MO_GIT_REMOTE" \
        "$branch"
}

mo_git_sync() {
    mo_git_require || return 1
    mo_git_fetch || return 1
    mo_git_pull
}

# ---------------------------------------------------------------------------
# PUSH
# ---------------------------------------------------------------------------

mo_git_push() {
    mo_git_require || return 1

    local branch
    branch="$(mo_git_branch)" || return 1

    if [[ -z "$branch" ]]; then
        mo_git_error "Detached HEAD. Cannot push without a branch."
        return 1
    fi

    mo_git_log INFO "Pushing $branch to $MO_GIT_REMOTE."

    git -C "$MO_GIT_ROOT" push \
        -u "$MO_GIT_REMOTE" "$branch" || return 1

    mo_git_success "Push completed."
}

mo_git_push_main() {
    mo_git_require || return 1

    local branch
    branch="$(mo_git_branch)" || return 1

    if [[ "$branch" != "$MO_GIT_DEFAULT_BRANCH" ]]; then
        mo_git_error "Current branch is '$branch', not '$MO_GIT_DEFAULT_BRANCH'."
        return 1
    fi

    mo_git_push
}

mo_git_commit_push() {
    mo_git_require || return 1

    local message="${1:-chore: automated MedOrbits maintenance}"

    mo_git_auto_commit "$message" || return 1
    mo_git_push
}

# ---------------------------------------------------------------------------
# BRANCH MANAGEMENT
# ---------------------------------------------------------------------------

mo_git_create_branch() {
    mo_git_require || return 1

    local branch="${1:-}"

    if [[ -z "$branch" ]]; then
        mo_git_error "Branch name is required."
        return 1
    fi

    git -C "$MO_GIT_ROOT" switch -c "$branch"
}

mo_git_switch_branch() {
    mo_git_require || return 1

    local branch="${1:-}"

    if [[ -z "$branch" ]]; then
        mo_git_error "Branch name is required."
        return 1
    fi

    git -C "$MO_GIT_ROOT" switch "$branch"
}

mo_git_checkout_main() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" switch "$MO_GIT_DEFAULT_BRANCH"
}

# ---------------------------------------------------------------------------
# TAG MANAGEMENT
# ---------------------------------------------------------------------------

mo_git_create_tag() {
    mo_git_require || return 1

    local tag="${1:-}"
    local message="${2:-MedOrbits release}"

    if [[ -z "$tag" ]]; then
        mo_git_error "Tag name is required."
        return 1
    fi

    git -C "$MO_GIT_ROOT" tag \
        -a "$tag" \
        -m "$message"
}

mo_git_push_tags() {
    mo_git_require || return 1

    git -C "$MO_GIT_ROOT" push \
        "$MO_GIT_REMOTE" \
        --tags
}

# ---------------------------------------------------------------------------
# CONFLICT DETECTION
# ---------------------------------------------------------------------------

mo_git_conflicts() {
    mo_git_require || return 1

    git -C "$MO_GIT_ROOT" diff \
        --name-only \
        --diff-filter=U
}

mo_git_has_conflicts() {
    local conflicts

    conflicts="$(mo_git_conflicts)" || return 1
    [[ -n "$conflicts" ]]
}

# ---------------------------------------------------------------------------
# CONFIGURATION INSPECTION
# ---------------------------------------------------------------------------

mo_git_identity() {
    mo_git_require || return 1

    printf 'User:  '
    git -C "$MO_GIT_ROOT" config user.name || true

    printf 'Email: '
    git -C "$MO_GIT_ROOT" config user.email || true
}

mo_git_config() {
    mo_git_require || return 1
    git -C "$MO_GIT_ROOT" config --local --list
}

# ---------------------------------------------------------------------------
# MAINTENANCE
# ---------------------------------------------------------------------------

mo_git_maintenance() {
    mo_git_require || return 1

    mo_git_log INFO "Starting Git maintenance."

    git -C "$MO_GIT_ROOT" maintenance run || return 1

    mo_git_success "Git maintenance completed."
}

# ---------------------------------------------------------------------------
# COMMAND ROUTER
# ---------------------------------------------------------------------------

mo_git() {
    local command="${1:-help}"
    shift || true

    case "$command" in
        root)
            mo_git_root
            ;;

        status)
            mo_git_status
            ;;

        full-status)
            mo_git_full_status
            ;;

        diff)
            mo_git_diff "$@"
            ;;

        staged-diff)
            mo_git_staged_diff "$@"
            ;;

        history)
            mo_git_history "$@"
            ;;

        branches)
            mo_git_branches
            ;;

        remotes)
            mo_git_remotes
            ;;

        remote-url)
            mo_git_remote_url
            ;;

        tags)
            mo_git_tags
            ;;

        stage)
            mo_git_stage "$@"
            ;;

        stage-all)
            mo_git_stage_all
            ;;

        unstage)
            mo_git_unstage "$@"
            ;;

        commit)
            mo_git_commit "$@"
            ;;

        auto-commit)
            mo_git_auto_commit "$@"
            ;;

        fetch)
            mo_git_fetch
            ;;

        pull)
            mo_git_pull
            ;;

        sync)
            mo_git_sync
            ;;

        push)
            mo_git_push
            ;;

        push-main)
            mo_git_push_main
            ;;

        commit-push)
            mo_git_commit_push "$@"
            ;;

        create-branch)
            mo_git_create_branch "$@"
            ;;

        switch)
            mo_git_switch_branch "$@"
            ;;

        main)
            mo_git_checkout_main
            ;;

        create-tag)
            mo_git_create_tag "$@"
            ;;

        push-tags)
            mo_git_push_tags
            ;;

        conflicts)
            mo_git_conflicts
            ;;

        identity)
            mo_git_identity
            ;;

        config)
            mo_git_config
            ;;

        maintenance)
            mo_git_maintenance
            ;;

        help|--help|-h)
            cat <<'HELP'
MedOrbits Git Functions

Usage:
  mo_git <command> [arguments]

Inspection:
  root
  status
  full-status
  diff
  staged-diff
  history [count]
  branches
  remotes
  remote-url
  tags
  identity
  config
  conflicts

Changes:
  stage <paths...>
  stage-all
  unstage [paths...]
  commit "message"
  auto-commit "message"

Remote:
  fetch
  pull
  sync
  push
  push-main
  commit-push "message"
  push-tags

Branches:
  create-branch <name>
  switch <name>
  main

Tags:
  create-tag <tag> ["message"]

Maintenance:
  maintenance
HELP
            ;;

        *)
            mo_git_error "Unknown Git command: $command"
            return 1
            ;;
    esac
}

# ---------------------------------------------------------------------------
# OPTIONAL AUTO-INITIALIZATION
# ---------------------------------------------------------------------------

if [[ "${MEDORBITS_GIT_AUTO_INIT:-0}" == "1" ]]; then
    if mo_git_require; then
        mo_git_log INFO "MedOrbits Git functions v${MO_GIT_VERSION} initialized."
    fi
fi
