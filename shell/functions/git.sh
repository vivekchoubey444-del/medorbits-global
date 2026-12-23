#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# GIT OPERATIONS
# File: shell/functions/git.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-GIT-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   Centralized Git operations for repository maintenance and automation.
#
# FEATURES
#   - Repository and Git availability checks
#   - Optional centralized logging integration
#   - Branch and remote inspection
#   - Status, diff and history
#   - Controlled staging and commits
#   - Fetch, pull, push and synchronization
#   - Branch creation and switching
#   - Tag management
#   - Conflict detection
#   - Commit identity inspection
#   - Git maintenance
#   - Credential-conscious configuration inspection
#
# USAGE
#   source shell/functions/git.sh
#   mo_git status
#   mo_git commit "chore: repository maintenance"
#   mo_git push
#
# SAFETY
#   - Sourcing this module does not modify the repository.
#   - No automatic commits or pushes.
#   - Bulk staging excludes common secret-file patterns.
#   - Pull operations require a clean working tree.
#   - Pull operations use --ff-only.
#   - Remote URLs are sanitized before display.
# =============================================================================

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] git.sh requires Bash >= 4.0.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# 01. Load guard
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_GIT_LOADED:-false}" == "true" ]]; then
  return 0
fi

# -----------------------------------------------------------------------------
# 02. Repository root resolution
# -----------------------------------------------------------------------------

_mo_git_source="${BASH_SOURCE[0]}"

_mo_git_function_dir="$(
  CDPATH= cd -- "$(dirname -- "$_mo_git_source")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve Git module directory.\n' >&2
  return 1
}

_mo_git_detected_root="$(
  CDPATH= cd -- "$_mo_git_function_dir/../.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve MedOrbits repository root.\n' >&2
  return 1
}

if [[ -n "${MEDORBITS_PROJECT_ROOT:-}" ]]; then
  _mo_git_requested_root="$MEDORBITS_PROJECT_ROOT"
elif [[ -n "${MEDORBITS_ROOT:-}" ]]; then
  _mo_git_requested_root="$MEDORBITS_ROOT"
elif [[ -n "${PROJECT_ROOT:-}" ]]; then
  _mo_git_requested_root="$PROJECT_ROOT"
else
  _mo_git_requested_root="$_mo_git_detected_root"
fi

if [[ ! -d "$_mo_git_requested_root" ]]; then
  printf '[ERROR] Configured Git root is not a directory.\n' >&2
  return 1
fi

MEDORBITS_ROOT="$(
  CDPATH= cd -- "$_mo_git_requested_root" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to canonicalize Git root.\n' >&2
  return 1
}

if [[ "$MEDORBITS_ROOT" != "$_mo_git_detected_root" ]]; then
  printf '[ERROR] Configured root does not match Git module location.\n' >&2
  return 1
fi

MEDORBITS_PROJECT_ROOT="$MEDORBITS_ROOT"

export MEDORBITS_ROOT MEDORBITS_PROJECT_ROOT

# -----------------------------------------------------------------------------
# 03. Module configuration
# -----------------------------------------------------------------------------

MO_GIT_NAME="MedOrbits Git Utilities"
MO_GIT_VERSION="2.0.0"
MO_GIT_POLICY="MO-SHELL-GIT-002"

MO_GIT_ROOT="${MEDORBITS_GIT_ROOT:-$MEDORBITS_ROOT}"
MO_GIT_REMOTE="${MEDORBITS_GIT_REMOTE:-origin}"
MO_GIT_DEFAULT_BRANCH="${MEDORBITS_GIT_BRANCH:-main}"

MO_GIT_LOG_DIR="${MEDORBITS_LOG_DIR:-${MO_GIT_ROOT}/.medorbits-local-agent/logs}"
MO_GIT_LOG_FILE="${MO_GIT_LOG_DIR}/git.log"

# -----------------------------------------------------------------------------
# 04. Validate configured repository root
# -----------------------------------------------------------------------------

if [[ ! -d "$MO_GIT_ROOT" ]]; then
  printf '[ERROR] Git repository root does not exist.\n' >&2
  return 1
fi

MO_GIT_ROOT="$(
  CDPATH= cd -- "$MO_GIT_ROOT" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve configured Git repository root.\n' >&2
  return 1
}

# -----------------------------------------------------------------------------
# 05. Optional logging integration
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_GIT_LOAD_LOGGING:-true}" == "true" ]]; then
  _mo_git_logging_file="$MEDORBITS_ROOT/shell/functions/logging.sh"

  if [[ -f "$_mo_git_logging_file" ]] &&
     ! declare -F mo_log >/dev/null 2>&1; then
    if [[ "${MEDORBITS_GIT_LOADING_LOGGING:-false}" != "true" ]]; then
      MEDORBITS_GIT_LOADING_LOGGING=true
      source "$_mo_git_logging_file" || {
        printf '[WARNING] Git logging module could not be loaded.\n' >&2
      }
      unset MEDORBITS_GIT_LOADING_LOGGING
    fi
  fi
fi

unset _mo_git_logging_file

# -----------------------------------------------------------------------------
# 06. Logging
# -----------------------------------------------------------------------------

mo_git_log() {
  local level="${1:-INFO}"
  shift || true

  local message="$*"
  local timestamp

  if declare -F mo_log >/dev/null 2>&1; then
    mo_log "$level" "[GIT] $message"
    return $?
  fi

  timestamp="$(date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null)" ||
    timestamp="unknown-time"

  case "$level" in
    ERROR|WARN|WARNING)
      printf '[%s] [%s] [GIT] %s\n' \
        "$timestamp" "$level" "$message" >&2
      ;;
    *)
      printf '[%s] [%s] [GIT] %s\n' \
        "$timestamp" "$level" "$message"
      ;;
  esac

  # File logging is optional and must never prevent Git operations.
  if [[ "${MEDORBITS_GIT_FILE_LOGGING:-0}" == "1" ]]; then
    if mkdir -p -- "$MO_GIT_LOG_DIR" 2>/dev/null; then
      printf '[%s] [%s] [GIT] %s\n' \
        "$timestamp" "$level" "$message" \
        >> "$MO_GIT_LOG_FILE" 2>/dev/null || true
    fi
  fi
}

mo_git_error() {
  mo_git_log ERROR "$*"
  return 1
}

mo_git_warning() {
  mo_git_log WARN "$*"
  return 0
}

mo_git_success() {
  mo_git_log SUCCESS "$*"
  return 0
}

# -----------------------------------------------------------------------------
# 07. Basic Git validation
# -----------------------------------------------------------------------------

mo_git_require() {
  if ! command -v git >/dev/null 2>&1; then
    mo_git_error "Git executable not found."
    return 1
  fi

  if ! git -C "$MO_GIT_ROOT" rev-parse \
    --is-inside-work-tree >/dev/null 2>&1; then
    mo_git_error "Not a Git worktree: $MO_GIT_ROOT"
    return 1
  fi

  return 0
}

mo_git_require_remote() {
  local remote="${1:-$MO_GIT_REMOTE}"

  mo_git_require || return 1

  if ! git -C "$MO_GIT_ROOT" remote get-url "$remote" \
    >/dev/null 2>&1; then
    mo_git_error "Git remote is not configured: $remote"
    return 1
  fi
}

mo_git_root() {
  mo_git_require || return 1
  git -C "$MO_GIT_ROOT" rev-parse --show-toplevel
}

mo_git_branch() {
  mo_git_require || return 1
  git -C "$MO_GIT_ROOT" branch --show-current
}

# -----------------------------------------------------------------------------
# 08. Remote URL sanitization
# -----------------------------------------------------------------------------

mo_git_remote_url() {
  mo_git_require_remote "$MO_GIT_REMOTE" || return 1

  local url

  url="$(git -C "$MO_GIT_ROOT" remote get-url "$MO_GIT_REMOTE")" ||
    return 1

  # Redact HTTP(S) user information before displaying the URL.
  if [[ "$url" =~ ^https?://[^/@]*@ ]]; then
    url="${url%%://*}://${url#*://}"
    url="${url#*@}"
    url="${url%%/*}/[REDACTED]"
  fi

  printf '%s\n' "$url"
}

mo_git_remotes() {
  mo_git_require || return 1

  local remote
  local url

  while IFS= read -r remote; do
    [[ -n "$remote" ]] || continue

    url="$(git -C "$MO_GIT_ROOT" remote get-url "$remote" 2>/dev/null)" ||
      continue

    if [[ "$url" =~ ^https?://[^/@]*@ ]]; then
      url="${url%%://*}://${url#*://}"
      url="${url#*@}"
      url="${url%%/*}/[REDACTED]"
    fi

    printf '%s\t%s\n' "$remote" "$url"
  done < <(git -C "$MO_GIT_ROOT" remote)
}

# -----------------------------------------------------------------------------
# 09. Change and conflict detection
# -----------------------------------------------------------------------------

mo_git_has_changes() {
  mo_git_require || return 1

  local status

  status="$(
    git -C "$MO_GIT_ROOT" status \
      --porcelain \
      --untracked-files=normal
  )" || return 1

  [[ -n "$status" ]]
}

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

# -----------------------------------------------------------------------------
# 10. Status and inspection
# -----------------------------------------------------------------------------

mo_git_status() {
  mo_git_require || return 1

  mo_git_log INFO "Reading repository status."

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

  if [[ ! "$count" =~ ^[0-9]+$ ]] || (( ${#count} > 6 )); then
    mo_git_error "History count must be a non-negative integer of at most six digits."
    return 1
  fi

  git -C "$MO_GIT_ROOT" log \
    --max-count="$count" \
    --date=short \
    --pretty=format:'%h | %ad | %an | %s' \
    --decorate
}

mo_git_branches() {
  mo_git_require || return 1
  git -C "$MO_GIT_ROOT" branch -vv
}

mo_git_tags() {
  mo_git_require || return 1
  git -C "$MO_GIT_ROOT" tag --sort=-version:refname
}

# -----------------------------------------------------------------------------
# 11. Sensitive path detection
# -----------------------------------------------------------------------------

mo_git_is_sensitive_path() {
  local path="${1:-}"
  local basename="${path##*/}"

  case "$basename" in
    .env|.env.*|*.pem|*.p12|*.pfx|*.key|id_rsa|id_rsa.*|id_ed25519|id_ed25519.*|credentials.json|service-account.json|service-account-*.json|secrets.json|secrets.*.json)
      return 0
      ;;
  esac

  return 1
}

# -----------------------------------------------------------------------------
# 12. Stage all safe changes
# -----------------------------------------------------------------------------

mo_git_stage_all() {
  mo_git_require || return 1

  mo_git_log INFO "Staging repository changes with secret-file exclusions."

  local -a exclusions=(
    ':(exclude).env'
    ':(exclude)**/.env'
    ':(exclude).env.*'
    ':(exclude)**/.env.*'
    ':(exclude)**/*.pem'
    ':(exclude)**/*.p12'
    ':(exclude)**/*.pfx'
    ':(exclude)**/*.key'
    ':(exclude)**/id_rsa'
    ':(exclude)**/id_rsa.*'
    ':(exclude)**/id_ed25519'
    ':(exclude)**/id_ed25519.*'
    ':(exclude)**/credentials.json'
    ':(exclude)**/service-account.json'
    ':(exclude)**/service-account-*.json'
    ':(exclude)**/secrets.json'
    ':(exclude)**/secrets.*.json'
  )

  # Stage tracked modifications and deletions, respecting exclusions.
  git -C "$MO_GIT_ROOT" add -u -- . "${exclusions[@]}" || {
    mo_git_error "Unable to stage tracked changes."
    return 1
  }

  # Stage untracked files, respecting the same exclusions.
  git -C "$MO_GIT_ROOT" add --all -- . "${exclusions[@]}" || {
    mo_git_error "Unable to stage untracked changes."
    return 1
  }

  mo_git_success "Safe repository changes staged."
}

# -----------------------------------------------------------------------------
# 13. Stage explicit paths
# -----------------------------------------------------------------------------

mo_git_stage() {
  mo_git_require || return 1

  if (( $# == 0 )); then
    mo_git_error "Specify one or more paths to stage."
    return 1
  fi

  local path

  for path in "$@"; do
    if mo_git_is_sensitive_path "$path"; then
      mo_git_error "Staging blocked for a sensitive path: $path"
      return 1
    fi
  done

  git -C "$MO_GIT_ROOT" add -- "$@" || return 1

  mo_git_success "Requested paths staged."
}

# -----------------------------------------------------------------------------
# 14. Unstage changes
# -----------------------------------------------------------------------------

mo_git_unstage() {
  mo_git_require || return 1

  if (( $# == 0 )); then
    git -C "$MO_GIT_ROOT" reset
  else
    git -C "$MO_GIT_ROOT" reset -- "$@"
  fi
}

# -----------------------------------------------------------------------------
# 15. Commit
# -----------------------------------------------------------------------------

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

  if mo_git_has_conflicts; then
    mo_git_error "Unresolved merge conflicts prevent committing."
    return 1
  fi

  mo_git_log INFO "Creating commit."

  git -C "$MO_GIT_ROOT" commit -m "$message" || return 1

  mo_git_success "Commit created."
}

# -----------------------------------------------------------------------------
# 16. Explicit automated commit
# -----------------------------------------------------------------------------

mo_git_auto_commit() {
  mo_git_require || return 1

  local message="${1:-chore: automated MedOrbits maintenance}"

  mo_git_stage_all || return 1

  if git -C "$MO_GIT_ROOT" diff --cached --quiet; then
    mo_git_log INFO "No staged changes available for commit."
    return 0
  fi

  mo_git_commit "$message"
}

# -----------------------------------------------------------------------------
# 17. Fetch
# -----------------------------------------------------------------------------

mo_git_fetch() {
  mo_git_require_remote "$MO_GIT_REMOTE" || return 1

  mo_git_log INFO "Fetching remote updates."

  git -C "$MO_GIT_ROOT" fetch \
    --prune \
    "$MO_GIT_REMOTE"
}

# -----------------------------------------------------------------------------
# 18. Pull
# -----------------------------------------------------------------------------

mo_git_pull() {
  mo_git_require_remote "$MO_GIT_REMOTE" || return 1

  local branch

  branch="$(mo_git_branch)" || return 1

  if [[ -z "$branch" ]]; then
    mo_git_error "Detached HEAD. Cannot pull without a branch."
    return 1
  fi

  if mo_git_has_changes; then
    mo_git_error "Working tree is not clean. Commit or stash changes first."
    return 1
  fi

  if mo_git_has_conflicts; then
    mo_git_error "Unresolved merge conflicts prevent pulling."
    return 1
  fi

  mo_git_log INFO "Pulling remote updates using fast-forward-only policy."

  git -C "$MO_GIT_ROOT" pull \
    --ff-only \
    "$MO_GIT_REMOTE" \
    "$branch"
}

# -----------------------------------------------------------------------------
# 19. Synchronization
# -----------------------------------------------------------------------------

mo_git_sync() {
  mo_git_fetch || return 1
  mo_git_pull
}

# -----------------------------------------------------------------------------
# 20. Push
# -----------------------------------------------------------------------------

mo_git_push() {
  mo_git_require_remote "$MO_GIT_REMOTE" || return 1

  local branch

  branch="$(mo_git_branch)" || return 1

  if [[ -z "$branch" ]]; then
    mo_git_error "Detached HEAD. Cannot push without a branch."
    return 1
  fi

  mo_git_log INFO "Pushing current branch to configured remote."

  git -C "$MO_GIT_ROOT" push \
    -u "$MO_GIT_REMOTE" "$branch" || return 1

  mo_git_success "Push completed."
}

mo_git_push_main() {
  mo_git_require || return 1

  local branch

  branch="$(mo_git_branch)" || return 1

  if [[ "$branch" != "$MO_GIT_DEFAULT_BRANCH" ]]; then
    mo_git_error "Current branch does not match the configured default branch."
    return 1
  fi

  mo_git_push
}

mo_git_commit_push() {
  local message="${1:-chore: automated MedOrbits maintenance}"

  mo_git_auto_commit "$message" || return 1
  mo_git_push
}

# -----------------------------------------------------------------------------
# 21. Branch management
# -----------------------------------------------------------------------------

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

# -----------------------------------------------------------------------------
# 22. Tag management
# -----------------------------------------------------------------------------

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
  mo_git_require_remote "$MO_GIT_REMOTE" || return 1

  git -C "$MO_GIT_ROOT" push \
    "$MO_GIT_REMOTE" \
    --tags
}

# -----------------------------------------------------------------------------
# 23. Commit identity
# -----------------------------------------------------------------------------

mo_git_identity() {
  mo_git_require || return 1

  local name
  local email

  name="$(git -C "$MO_GIT_ROOT" config user.name 2>/dev/null)" || name=""
  email="$(git -C "$MO_GIT_ROOT" config user.email 2>/dev/null)" || email=""

  printf 'User:  %s\n' "${name:-[not configured]}"
  printf 'Email: %s\n' "${email:-[not configured]}"
}

# -----------------------------------------------------------------------------
# 24. Safe Git configuration inspection
# -----------------------------------------------------------------------------

mo_git_config() {
  mo_git_require || return 1

  printf 'Repository: %s\n' "$MO_GIT_ROOT"
  printf 'Branch:     %s\n' "$(mo_git_branch)"

  printf 'User:       '
  git -C "$MO_GIT_ROOT" config user.name || true

  printf 'Email:      '
  git -C "$MO_GIT_ROOT" config user.email || true

  printf 'Default:    '
  git -C "$MO_GIT_ROOT" config init.defaultBranch || true

  printf 'Remote:     %s\n' "$MO_GIT_REMOTE"
  printf 'Policy:     %s\n' "$MO_GIT_POLICY"
}

# -----------------------------------------------------------------------------
# 25. Git maintenance
# -----------------------------------------------------------------------------

mo_git_maintenance() {
  mo_git_require || return 1

  mo_git_log INFO "Running Git repository maintenance."

  git -C "$MO_GIT_ROOT" maintenance run || return 1

  mo_git_success "Git maintenance completed."
}

# -----------------------------------------------------------------------------
# 26. Command router
# -----------------------------------------------------------------------------

mo_git() {
  local command_name="${1:-help}"
  shift || true

  case "$command_name" in
    root)
      mo_git_root
      ;;

    branch)
      mo_git_branch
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
MedOrbits Git Utilities

Usage:
  mo_git <command> [arguments]

Repository:
  root
  branch
  status
  full-status

Inspection:
  diff [git-diff-options]
  staged-diff [git-diff-options]
  history [count]
  branches
  remotes
  remote-url
  tags
  conflicts
  identity
  config

Staging and commits:
  stage <paths...>
  stage-all
  unstage [paths...]
  commit "message"
  auto-commit "message"

Remote operations:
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

Notes:
  - Pull requires a clean working tree.
  - Pull uses fast-forward-only behavior.
  - Bulk staging excludes common secret-file patterns.
  - Remote operations require a configured remote.
  - No operation runs automatically when the module is sourced.
HELP
      ;;

    *)
      mo_git_error "Unknown Git command: $command_name"
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 27. Public metadata
# -----------------------------------------------------------------------------

export MO_GIT_NAME
export MO_GIT_VERSION
export MO_GIT_POLICY

# -----------------------------------------------------------------------------
# 28. Initialization complete
# -----------------------------------------------------------------------------

unset _mo_git_source
unset _mo_git_function_dir
unset _mo_git_detected_root
unset _mo_git_requested_root

MEDORBITS_GIT_LOADED="true"
export MEDORBITS_GIT_LOADED

if [[ "${MEDORBITS_GIT_QUIET_INIT:-0}" != "1" ]]; then
  mo_git_log INFO "Git utilities v${MO_GIT_VERSION} initialized."
fi

# =============================================================================
# END OF MEDORBITS GIT UTILITIES
# =============================================================================
