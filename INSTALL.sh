
#!/usr/bin/env bash
# ============================================================
# MEDORBITS -- SAFE CLEANUP UTILITY
# File: /INSTALL.sh
# Version: 2.0.0
#
# NOTE:
#   This is a cleanup utility, NOT a dependency installer.
#   Recommended filename: CLEAN.sh
#
# Commands:
#   preview       Preview cleanup candidates (default)
#   clean         Preview or execute with --execute
#   status        Show Git status and cleanup candidates
#   help          Display usage
#
# Options:
#   --root PATH       Project root
#   --execute         Remove approved generated directories
#   --include-cache   Include selected cache directories
#   --yes             Skip confirmation (requires --execute)
#
# Safety:
#   - Preview-only by default.
#   - Explicit allowlist of cleanup targets.
#   - No Git history modifications.
#   - No dependency installation.
#   - No symlink cleanup targets.
#   - No recursive traversal outside approved targets.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="INSTALL.sh"

PROJECT_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
COMMAND="preview"

EXECUTE=0
INCLUDE_CACHE=0
ASSUME_YES=0

REMOVED=0
SKIPPED=0
ERRORS=0

log() {
    printf '[CLEAN] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

error() {
    ERRORS=$((ERRORS + 1))
    printf '[ERROR] %s\n' "$*" >&2
}

die() {
    error "$*"
    exit 1
}

usage() {
    cat <<'EOF'
MedOrbits Safe Cleanup Utility

Usage:
  ./CLEAN.sh [options] [command]

Commands:
  preview       Preview generated directories (default)
  clean         Preview or execute with --execute
  status        Show Git status and cleanup candidates
  help          Show this help

Options:
  --root PATH       Project root directory
  --execute         Enable deletion of approved targets
  --include-cache   Include selected cache directories
  --yes             Skip confirmation; requires --execute
  --help            Show this help

Approved build-output targets:
  dist
  build
  coverage
  .next
  .nuxt
  .output
  playwright-report
  test-results

Optional cache targets:
  .pytest_cache
  .mypy_cache
  .ruff_cache
  htmlcov

Examples:
  ./CLEAN.sh
  ./CLEAN.sh status
  ./CLEAN.sh --execute
  ./CLEAN.sh --execute --include-cache
  ./CLEAN.sh --execute --yes

Important:
  - Without --execute, nothing is deleted.
  - node_modules, .git, uploads, storage, backups,
    environment files, source code, and user data are protected.
  - Back up important work before cleanup.
EOF
}

parse_args() {
    local -a positional=()

    while (($#)); do
        case "$1" in
            --root)
                (($# >= 2)) || die "--root requires a path."
                [[ -n "$2" ]] || die "--root cannot be empty."

                PROJECT_ROOT="$2"
                shift 2
                ;;

            --execute)
                EXECUTE=1
                shift
                ;;

            --include-cache)
                INCLUDE_CACHE=1
                shift
                ;;

            --yes)
                ASSUME_YES=1
                shift
                ;;

            --help|-h)
                usage
                exit 0
                ;;

            preview|clean|status|help)
                positional+=("$1")
                shift
                ;;

            *)
                die "Unknown option or command: $1"
                ;;
        esac
    done

    ((${#positional[@]} <= 1)) ||
        die "Specify only one command."

    if ((${#positional[@]} == 1)); then
        COMMAND="${positional[0]}"
    fi

    if ((ASSUME_YES && !EXECUTE)); then
        die "--yes requires --execute."
    fi
}

canonicalize_root() {
    [[ -d "$PROJECT_ROOT" ]] ||
        die "Project root does not exist."

    PROJECT_ROOT="$(cd -- "$PROJECT_ROOT" && pwd -P)"

    [[ "$PROJECT_ROOT" != "/" ]] ||
        die "Refusing to operate on filesystem root."

    [[ "$PROJECT_ROOT" != "/home" &&
       "$PROJECT_ROOT" != "/root" &&
       "$PROJECT_ROOT" != "/Users" &&
       "$PROJECT_ROOT" != "/var" &&
       "$PROJECT_ROOT" != "/tmp" ]] ||
        die "Refusing to operate on a broad system directory."

    if [[ ! -f "$PROJECT_ROOT/package.json" ]]; then
        warn "package.json not found; verify the selected project root."
    fi
}

check_git_status() {
    if ! command -v git >/dev/null 2>&1; then
        warn "Git is unavailable; cannot inspect repository status."
        return 0
    fi

    if ! git -C "$PROJECT_ROOT" \
        rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        warn "Project root is not inside a Git working tree."
        return 0
    fi

    local status

    if ! status="$(
        git -C "$PROJECT_ROOT" status --short 2>/dev/null
    )"; then
        warn "Unable to read Git status."
        return 0
    fi

    if [[ -z "$status" ]]; then
        log "Git working tree reports no changes."
    else
        warn "Git reports changes. Review before cleanup:"
        printf '%s\n' "$status" | sed -n '1,40p'

        local line_count
        line_count="$(printf '%s\n' "$status" | wc -l | tr -d ' ')"

        if ((line_count > 40)); then
            log "Git status output truncated to 40 lines."
        fi
    fi

    local unmerged

    if unmerged="$(
        git -C "$PROJECT_ROOT" diff \
            --name-only \
            --diff-filter=U 2>/dev/null
    )"; then
        if [[ -n "$unmerged" ]]; then
            warn "Unmerged Git paths exist."
            printf '%s\n' "$unmerged"
        fi
    else
        warn "Unable to inspect unmerged Git paths."
    fi
}

get_candidates() {
    local -a targets=(
        dist
        build
        coverage
        .next
        .nuxt
        .output
        playwright-report
        test-results
    )

    if ((INCLUDE_CACHE)); then
        targets+=(
            .pytest_cache
            .mypy_cache
            .ruff_cache
            htmlcov
        )
    fi

    printf '%s\n' "${targets[@]}"
}

is_approved_target() {
    local name="$1"

    case "$name" in
        dist|build|coverage|.next|.nuxt|.output|playwright-report|test-results)
            return 0
            ;;

        .pytest_cache|.mypy_cache|.ruff_cache|htmlcov)
            ((INCLUDE_CACHE))
            ;;

        *)
            return 1
            ;;
    esac
}

candidate_exists() {
    local name="$1"
    local path="$PROJECT_ROOT/$name"

    is_approved_target "$name" || return 1

    # Only direct children of the canonical project root.
    [[ "$(dirname -- "$path")" == "$PROJECT_ROOT" ]] ||
        return 1

    # Reject symbolic links, including broken symbolic links.
    [[ ! -L "$path" ]] || return 1

    [[ -d "$path" ]]
}

preview_candidates() {
    log "Project root: $PROJECT_ROOT"

    if ((EXECUTE)); then
        log "Mode: EXECUTION ENABLED"
    else
        log "Mode: PREVIEW ONLY"
    fi

    local name
    local path
    local size
    local found=0

    while IFS= read -r name; do
        path="$PROJECT_ROOT/$name"

        if candidate_exists "$name"; then
            found=1

            size="$(
                du -sh -- "$path" 2>/dev/null |
                    awk '{print $1}' || printf 'unknown'
            )"

            printf '[CANDIDATE] %s (%s)\n' "$name" "$size"

        elif [[ -L "$path" ]]; then
            printf '[SKIP] %s is a symbolic link.\n' "$name"
            SKIPPED=$((SKIPPED + 1))
        fi

    done < <(get_candidates)

    if ((found == 0)); then
        log "No approved cleanup directories found."
    fi

    cat <<'NOTICE'

Protected paths:
  .git
  node_modules
  backups
  uploads
  storage
  .env*
  api
  src
  assets
  education
  routes
  controllers
  models
  middleware
  services
  tests
  package files
  lockfiles
  all unlisted directories

NOTICE

    if ((!EXECUTE)); then
        log "Preview complete. No files were deleted."
        log "Execution requires the explicit --execute option."
    fi
}

confirm_execution() {
    ((EXECUTE)) || return 0

    ((ASSUME_YES)) && return 0

    [[ -t 0 ]] ||
        die "Interactive confirmation unavailable. Review targets before using --yes."

    printf '\n'
    printf 'WARNING: This permanently removes listed directories.\n'
    printf 'Review Git status and back up important work.\n'
    printf 'Type CLEAN to continue: '

    local answer
    IFS= read -r answer

    [[ "$answer" == "CLEAN" ]] ||
        die "Cleanup cancelled."
}

execute_cleanup() {
    confirm_execution

    local name
    local path

    while IFS= read -r name; do
        path="$PROJECT_ROOT/$name"

        if ! is_approved_target "$name"; then
            error "Rejected unapproved target: $name"
            continue
        fi

        if [[ -L "$path" ]]; then
            warn "Symbolic link rejected: $name"
            SKIPPED=$((SKIPPED + 1))
            continue
        fi

        if [[ ! -d "$path" ]]; then
            continue
        fi

        [[ "$(dirname -- "$path")" == "$PROJECT_ROOT" ]] || {
            error "Target outside project root: $name"
            continue
        }

        # Recheck immediately before deletion.
        [[ ! -L "$path" && -d "$path" ]] || {
            warn "Target changed; skipping: $name"
            SKIPPED=$((SKIPPED + 1))
            continue
        }

        log "Removing approved generated directory: $name"

        if rm -r -- "$path"; then
            REMOVED=$((REMOVED + 1))
        else
            error "Failed to remove: $name"
        fi

    done < <(get_candidates)

    printf '\n'
    printf '[CLEAN] Removed: %s\n' "$REMOVED"
    printf '[CLEAN] Skipped: %s\n' "$SKIPPED"
    printf '[CLEAN] Errors: %s\n' "$ERRORS"

    ((ERRORS == 0))
}

main() {
    parse_args "$@"
    canonicalize_root

    case "$COMMAND" in
        help)
            usage
            ;;

        status)
            check_git_status
            preview_candidates
            ;;

        preview|clean)
            check_git_status
            preview_candidates

            if ((EXECUTE)); then
                execute_cleanup
            fi
            ;;

        *)
            die "Unknown command: $COMMAND"
            ;;
    esac
}

main "$@"
