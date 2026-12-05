
#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS -- GIT BOT IDENTITY CONFIGURATION
#
# File: tools/FIX_GIT_BOT.sh
# Version: 2.0.0
#
# Purpose:
#   Configure repository-local Git author identity for MedOrbits.
#
# Usage:
#   bash tools/FIX_GIT_BOT.sh
#   bash tools/FIX_GIT_BOT.sh --dry-run
#   bash tools/FIX_GIT_BOT.sh --check
#   GIT_BOT_EMAIL=verified-email@example.com bash tools/FIX_GIT_BOT.sh
#
# Options:
#   --dry-run       Preview configuration changes.
#   --check         Inspect local Git identity without modifying it.
#   --help, -h      Display help.
#   --version       Display version.
#
# Environment:
#   GIT_BOT_EMAIL   Optional verified email address.
#
# Safety:
#   - Changes repository-local Git identity only.
#   - Never changes global or system Git configuration.
#   - Preserves existing email unless explicitly supplied.
#   - Never prints email addresses or remote URLs.
#   - Does not rewrite commits or modify Git history.
#   - Does not create commits or push changes.
#   - Does not modify branches or remotes.
#   - Does not create persistent logs containing identity information.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly VERSION="2.0.0"
readonly SCRIPT_NAME="FIX_GIT_BOT.sh"
readonly BOT_NAME="MedOrbits Bot"

SCRIPT_DIR=""
ROOT_DIR=""

BOT_EMAIL="${GIT_BOT_EMAIL:-}"
MODE="apply"

# ------------------------------------------------------------------------------
# Output
# ------------------------------------------------------------------------------

info() {
    printf '[GIT-BOT] [INFO] %s\n' "$*"
}

success() {
    printf '[GIT-BOT] [PASS] %s\n' "$*"
}

warn() {
    printf '[GIT-BOT] [WARN] %s\n' "$*" >&2
}

fail() {
    printf '[GIT-BOT] [ERROR] %s\n' "$*" >&2
    exit 1
}

usage() {
    cat <<'HELP'
MedOrbits Git Bot Identity Configuration v2.0.0

Usage:
  bash tools/FIX_GIT_BOT.sh [options]

Options:
  --dry-run       Preview changes without modifying Git configuration.
  --check         Inspect local Git identity without modifying it.
  --help, -h      Display help.
  --version       Display version.

Optional environment variable:

  GIT_BOT_EMAIL=your-verified-email@example.com

Examples:

  bash tools/FIX_GIT_BOT.sh

  bash tools/FIX_GIT_BOT.sh --dry-run

  bash tools/FIX_GIT_BOT.sh --check

  GIT_BOT_EMAIL=your-verified-email@example.com \
    bash tools/FIX_GIT_BOT.sh

Configuration behavior:

  - Local Git user.name is set to "MedOrbits Bot".
  - Existing local user.email is preserved by default.
  - user.email is updated only when GIT_BOT_EMAIL is supplied.
  - Global and system Git settings are not modified.

Security:

  - Email addresses are never printed.
  - Remote URLs are never printed.
  - Existing commits are never rewritten.
  - No commit, push, branch, or remote operation is performed.
HELP
}

# ------------------------------------------------------------------------------
# Arguments
# ------------------------------------------------------------------------------

parse_args() {
    while (($#)); do
        case "$1" in
            --dry-run)
                [[ "$MODE" == "apply" ]] ||
                    fail "Only one operating mode may be selected."
                MODE="dry-run"
                ;;
            --check)
                [[ "$MODE" == "apply" ]] ||
                    fail "Only one operating mode may be selected."
                MODE="check"
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            --version)
                printf '%s %s\n' "$SCRIPT_NAME" "$VERSION"
                exit 0
                ;;
            *)
                fail "Unknown option: $1"
                ;;
        esac
        shift
    done
}

# ------------------------------------------------------------------------------
# Repository resolution
# ------------------------------------------------------------------------------

resolve_repository() {
    local script_path
    local git_root

    script_path="${BASH_SOURCE[0]}"

    [[ -f "$script_path" && ! -L "$script_path" ]] ||
        fail "Script must be a regular, non-symlink file."

    SCRIPT_DIR="$(
        cd -- "$(dirname -- "$script_path")" &&
        pwd -P
    )" || fail "Cannot resolve script directory."

    ROOT_DIR="$(
        cd -- "${SCRIPT_DIR}/.." &&
        pwd -P
    )" || fail "Cannot resolve repository root."

    [[ -d "$ROOT_DIR" && ! -L "$ROOT_DIR" ]] ||
        fail "Repository root is not a safe directory."

    command -v git >/dev/null 2>&1 ||
        fail "Git is not installed."

    git -C "$ROOT_DIR" rev-parse --show-toplevel >/dev/null 2>&1 ||
        fail "The script directory is not inside a Git repository."

    git_root="$(git -C "$ROOT_DIR" rev-parse --show-toplevel)" ||
        fail "Cannot determine Git repository root."

    git_root="$(cd -- "$git_root" && pwd -P)" ||
        fail "Cannot resolve Git repository root."

    [[ "$git_root" == "$ROOT_DIR" ]] ||
        fail "Script parent is not the Git repository root."

    info "Repository: $ROOT_DIR"
}

# ------------------------------------------------------------------------------
# Email validation
# ------------------------------------------------------------------------------

validate_email() {
    local email="$1"

    [[ -n "$email" ]] ||
        fail "GIT_BOT_EMAIL cannot be empty."

    [[ "$email" != *$'\n'* && "$email" != *$'\r'* ]] ||
        fail "Email cannot contain newline characters."

    [[ "$email" != *[[:space:]]* ]] ||
        fail "Email cannot contain whitespace."

    [[ "$email" =~ ^[^@]+@[^@]+\.[^@]+$ ]] ||
        fail "GIT_BOT_EMAIL does not have a valid basic email format."

    (( ${#email} <= 254 )) ||
        fail "Email address exceeds the permitted length."
}

# ------------------------------------------------------------------------------
# Git configuration access
# ------------------------------------------------------------------------------

get_local_config() {
    local key="$1"

    git -C "$ROOT_DIR" config --local --get "$key" 2>/dev/null || true
}

verify_local_config() {
    local actual_name
    local actual_email

    actual_name="$(get_local_config user.name)"
    actual_email="$(get_local_config user.email)"

    [[ "$actual_name" == "$BOT_NAME" ]] ||
        fail "Git user.name verification failed."

    if [[ -n "$BOT_EMAIL" ]]; then
        [[ "$actual_email" == "$BOT_EMAIL" ]] ||
            fail "Git user.email verification failed."
    fi

    success "Repository-local Git configuration verified."
}

# ------------------------------------------------------------------------------
# Repository inspection
# ------------------------------------------------------------------------------

inspect_repository() {
    local current_name
    local current_email
    local branch

    current_name="$(get_local_config user.name)"
    current_email="$(get_local_config user.email)"

    branch="$(
        git -C "$ROOT_DIR" branch --show-current 2>/dev/null || true
    )"

    info "Current local Git name: ${current_name:-not configured}"

    if [[ -n "$current_email" ]]; then
        info "Current local Git email: configured (value hidden)"
    else
        info "Current local Git email: not configured"
    fi

    info "Current branch: ${branch:-detached HEAD}"

    if git -C "$ROOT_DIR" remote get-url origin >/dev/null 2>&1; then
        info "Origin remote: configured (URL hidden)"
    else
        warn "No origin remote configured."
    fi

    if git -C "$ROOT_DIR" rev-parse --verify HEAD >/dev/null 2>&1; then
        info "Existing commit history detected."
        info "Latest commit identity details are intentionally hidden."
    else
        info "No existing commits detected."
    fi

    if ! git -C "$ROOT_DIR" diff --quiet ||
        ! git -C "$ROOT_DIR" diff --cached --quiet ||
        [[ -n "$(git -C "$ROOT_DIR" ls-files --others --exclude-standard)" ]]; then
        warn "Working tree contains changes. They will not be modified."
    else
        success "Working tree is clean."
    fi
}

# ------------------------------------------------------------------------------
# Configuration operations
# ------------------------------------------------------------------------------

configure_name() {
    local current_name

    current_name="$(get_local_config user.name)"

    if [[ "$current_name" == "$BOT_NAME" ]]; then
        success "Git bot author name is already configured."
        return 0
    fi

    if [[ "$MODE" == "dry-run" ]]; then
        info "DRY-RUN: Would set local user.name to '$BOT_NAME'."
        return 0
    fi

    if [[ "$MODE" == "check" ]]; then
        warn "Local Git author name is not configured as '$BOT_NAME'."
        return 0
    fi

    git -C "$ROOT_DIR" config --local user.name "$BOT_NAME" ||
        fail "Could not configure repository-local user.name."

    success "Repository-local Git author name configured."
}

configure_email() {
    local current_email

    current_email="$(get_local_config user.email)"

    if [[ -z "$BOT_EMAIL" ]]; then
        info "No GIT_BOT_EMAIL supplied."
        info "Existing repository-local email will remain unchanged."
        return 0
    fi

    if [[ "$current_email" == "$BOT_EMAIL" ]]; then
        success "Git bot email is already configured."
        return 0
    fi

    if [[ "$MODE" == "dry-run" ]]; then
        info "DRY-RUN: Would update repository-local user.email."
        return 0
    fi

    if [[ "$MODE" == "check" ]]; then
        warn "Configured local email differs from supplied GIT_BOT_EMAIL."
        return 0
    fi

    git -C "$ROOT_DIR" config --local user.email "$BOT_EMAIL" ||
        fail "Could not configure repository-local user.email."

    success "Repository-local Git email configured (value hidden)."
}

# ------------------------------------------------------------------------------
# Final verification
# ------------------------------------------------------------------------------

verify_result() {
    local final_name
    local final_email

    final_name="$(get_local_config user.name)"
    final_email="$(get_local_config user.email)"

    if [[ "$MODE" == "dry-run" ]]; then
        info "Dry-run completed. No Git configuration was modified."
        return 0
    fi

    if [[ "$MODE" == "check" ]]; then
        if [[ "$final_name" == "$BOT_NAME" ]]; then
            success "Local Git author name check passed."
        else
            warn "Local Git author name check did not pass."
        fi

        if [[ -n "$BOT_EMAIL" ]]; then
            if [[ "$final_email" == "$BOT_EMAIL" ]]; then
                success "Supplied email check passed."
            else
                warn "Supplied email check did not pass."
            fi
        else
            info "Email was not supplied for comparison."
        fi

        return 0
    fi

    [[ "$final_name" == "$BOT_NAME" ]] ||
        fail "Final Git author name verification failed."

    if [[ -n "$BOT_EMAIL" ]]; then
        [[ "$final_email" == "$BOT_EMAIL" ]] ||
            fail "Final Git email verification failed."
    fi

    success "Git bot identity configuration completed."
}

# ------------------------------------------------------------------------------
# Main
# ------------------------------------------------------------------------------

main() {
    parse_args "$@"

    if [[ -n "$BOT_EMAIL" ]]; then
        validate_email "$BOT_EMAIL"
    fi

    printf '\n'
    info "MedOrbits Git Bot Identity Fix v${VERSION}"
    info "Mode: ${MODE}"

    resolve_repository
    inspect_repository

    configure_name
    configure_email

    if [[ "$MODE" == "apply" ]]; then
        verify_local_config
    fi

    verify_result

    info "Existing commits were not rewritten."
    info "No commit, push, branch, remote, or global configuration was changed."

    printf '\n'
}

main "$@"
