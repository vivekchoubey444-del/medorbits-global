
#!/usr/bin/env bash
# ============================================================
# MedOrbits -- Safe Cleanup Auditor
# File: /CLEAN.sh
# Version: 2.0.0
#
# Purpose:
#   Identify generated artifacts and temporary files without
#   modifying or deleting repository content.
#
# Commands:
#   audit       Inspect eligible cleanup candidates (default)
#   files       Inspect temporary and editor-generated files
#   python      Inspect Python caches
#   logs        Inspect log files
#   build       Inspect common build output directories
#   help        Display usage
#
# Safety:
#   - Strictly read-only.
#   - No deletion, renaming, or file modification.
#   - No recursive cleanup.
#   - No dependency installation or network access.
#   - No Git reset, clean, checkout, or stash.
#   - Does not print environment variable values or secrets.
#   - Rejects symlinked repository roots.
#   - Does not follow symlinks during discovery.
#   - Skips protected directories.
#   - Reports tracked and untracked status.
#
# Requirements:
#   Bash 4+, find, git, realpath.
#
# Usage:
#   bash CLEAN.sh
#   bash CLEAN.sh audit
#   bash CLEAN.sh python
#   bash CLEAN.sh logs
#   bash CLEAN.sh build
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="CLEAN.sh"
readonly VERSION="2.0.0"

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
COMMAND="audit"
STRICT=0
QUIET=0

SCANNED=0
CANDIDATES=0
TRACKED=0
UNTRACKED=0
WARNINGS=0
ERRORS=0

log() {
    [[ "$QUIET" -eq 1 ]] && return 0
    printf '[%s] %s\n' "$SCRIPT_NAME" "$*"
}

pass() {
    printf '[PASS] %s\n' "$*"
}

warn() {
    WARNINGS=$((WARNINGS + 1))
    printf '[WARN] %s\n' "$*" >&2
}

fail() {
    ERRORS=$((ERRORS + 1))
    printf '[FAIL] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 2
}

usage() {
    cat <<'EOF'
MedOrbits Safe Cleanup Auditor

Usage:
  bash CLEAN.sh [options] [command]

Commands:
  audit       Inspect all supported cleanup candidates (default)
  files       Inspect temporary and editor-generated files
  python      Inspect Python bytecode and cache directories
  logs        Inspect log files
  build       Inspect common generated build directories
  help        Display help

Options:
  --root PATH     Specify repository root
  --strict        Treat warnings as failures
  --quiet         Reduce informational output
  --help          Display help

Examples:
  bash CLEAN.sh
  bash CLEAN.sh audit
  bash CLEAN.sh python
  bash CLEAN.sh logs
  bash CLEAN.sh build
  bash CLEAN.sh --strict audit

Safety:
  This version is read-only.
  It does not support --apply or destructive cleanup.
  It never deletes, modifies, or moves repository files.
EOF
}

parse_args() {
    local -a positional=()

    while (($#)); do
        case "$1" in
            --root)
                (($# >= 2)) || die "--root requires a directory."
                ROOT="$2"
                shift 2
                ;;
            --strict)
                STRICT=1
                shift
                ;;
            --quiet)
                QUIET=1
                shift
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            audit|files|python|logs|build|help)
                positional+=("$1")
                shift
                ;;
            --apply|--delete|--force)
                die "Destructive operations are disabled in this version."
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
}

require_command() {
    command -v "$1" >/dev/null 2>&1 ||
        die "Required command not found: $1"
}

canonicalize_root() {
    [[ -d "$ROOT" ]] || die "Repository directory does not exist."

    [[ ! -L "$ROOT" ]] ||
        die "Repository root must not be a symbolic link."

    ROOT="$(cd -- "$ROOT" && pwd -P)"

    [[ -f "$ROOT/package.json" ]] ||
        die "package.json not found; refusing to identify this as MedOrbits."

    [[ -d "$ROOT/.git" || -f "$ROOT/.git" ]] ||
        die "Git repository metadata not found."
    
    local git_root
    git_root="$(git -C "$ROOT" rev-parse --show-toplevel 2>/dev/null)" ||
        die "Unable to identify Git repository root."

    git_root="$(cd -- "$git_root" && pwd -P)"

    [[ "$git_root" == "$ROOT" ]] ||
        die "Run this script from the actual repository root."
}

is_protected_directory() {
    case "$1" in
        .git|.github|.husky|\
        node_modules|vendor|\
        uploads|storage|\
        database|databases|\
        backups|backup|\
        secrets|certificates|\
        private|user-data|user_data|\
        documents|documents-private|\
        logs-private|.venv|venv)
            return 0
            ;;
    esac

    return 1
}

is_tracked() {
    local relative="$1"

    git -C "$ROOT" ls-files --error-unmatch -- "$relative" \
        >/dev/null 2>&1
}

is_safe_regular_file() {
    local path="$1"

    [[ -f "$path" ]] || return 1
    [[ ! -L "$path" ]] || return 1

    # Reject hard-linked files.
    local links
    links="$(stat -c '%h' "$path" 2>/dev/null)" || return 1

    [[ "$links" == "1" ]]
}

report_candidate() {
    local path="$1"
    local reason="$2"
    local relative="${path#"$ROOT"/}"

    SCANNED=$((SCANNED + 1))

    [[ "$relative" != "$path" ]] ||
        return 0

    [[ "$relative" != "." ]] ||
        return 0

    if [[ -L "$path" ]]; then
        warn "Symlink skipped: $relative"
        return 0
    fi

    local resolved
    resolved="$(realpath -m -- "$path" 2>/dev/null)" || {
        warn "Could not safely resolve: $relative"
        return 0
    }

    case "$resolved" in
        "$ROOT"/*)
            ;;
        *)
            warn "Outside-root path skipped: $relative"
            return 0
            ;;
    esac

    local first="${relative%%/*}"

    if is_protected_directory "$first"; then
        return 0
    fi

    CANDIDATES=$((CANDIDATES + 1))

    if is_tracked "$relative"; then
        TRACKED=$((TRACKED + 1))
        log "TRACKED CANDIDATE: $relative -- $reason"
    else
        UNTRACKED=$((UNTRACKED + 1))
        log "UNTRACKED CANDIDATE: $relative -- $reason"
    fi
}

scan_files() {
    local pattern="$1"
    local reason="$2"
    local path

    while IFS= read -r -d '' path; do
        report_candidate "$path" "$reason"
    done < <(
        find "$ROOT" \
            -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name vendor -o \
                -name uploads -o \
                -name storage -o \
                -name backups -o \
                -name secrets -o \
                -name private -o \
                -name .venv -o \
                -name venv \
            \) -prune -o \
            -type f -name "$pattern" -print0 \
            2>/dev/null
    )
}

scan_python() {
    log "Inspecting Python cache artifacts..."

    scan_files '*.pyc' "Python bytecode"
    scan_files '*.pyo' "Python optimized bytecode"

    local path

    while IFS= read -r -d '' path; do
        report_candidate "$path" "Python cache directory"
    done < <(
        find "$ROOT" \
            -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name vendor -o \
                -name uploads -o \
                -name storage -o \
                -name backups -o \
                -name secrets -o \
                -name private -o \
                -name .venv -o \
                -name venv \
            \) -prune -o \
            -type d -name __pycache__ -print0 \
            2>/dev/null
    )
}

scan_temporary_files() {
    log "Inspecting temporary files..."

    scan_files '*.tmp' "Temporary file"
    scan_files '*.temp' "Temporary file"
    scan_files '*~' "Editor backup"
    scan_files '.DS_Store' "macOS metadata"
    scan_files 'Thumbs.db' "Windows thumbnail cache"
    scan_files 'desktop.ini' "Windows folder metadata"
}

scan_logs() {
    log "Inspecting log files..."
    scan_files '*.log' "Log file"
}

scan_build_directories() {
    log "Inspecting generated build directories..."

    local name
    local path
    local relative
    local tracked_inside

    for name in dist build coverage .next .nuxt out; do
        path="$ROOT/$name"
        relative="$name"

        [[ -d "$path" ]] || continue
        [[ ! -L "$path" ]] || {
            warn "Symlinked build directory skipped: $relative"
            continue
        }

        if is_tracked "$relative"; then
            warn "Tracked build directory: $relative"
            continue
        fi

        tracked_inside="$(
            git -C "$ROOT" ls-files -- "$relative/" 2>/dev/null || true
        )"

        if [[ -n "$tracked_inside" ]]; then
            warn "Build directory contains tracked files: $relative"
            continue
        fi

        report_candidate "$path" "Generated build directory"
    done
}

print_summary() {
    printf '\n'
    log "Cleanup audit summary"
    log "  Paths examined: $SCANNED"
    log "  Candidates: $CANDIDATES"
    log "  Tracked candidates: $TRACKED"
    log "  Untracked candidates: $UNTRACKED"
    log "  Warnings: $WARNINGS"
    log "  Errors: $ERRORS"

    log "No files or directories were modified or deleted."

    if ((ERRORS > 0)); then
        return 1
    fi

    if ((STRICT == 1 && WARNINGS > 0)); then
        warn "Strict mode: warnings result in a non-zero exit."
        return 1
    fi

    return 0
}

main() {
    parse_args "$@"

    if [[ "$COMMAND" == "help" ]]; then
        usage
        return 0
    fi

    require_command find
    require_command git
    require_command realpath
    require_command stat

    canonicalize_root

    log "MedOrbits Safe Cleanup Auditor v$VERSION"
    log "Repository: $ROOT"
    log "Mode: READ-ONLY"

    case "$COMMAND" in
        audit)
            scan_python
            scan_temporary_files
            scan_logs
            scan_build_directories
            ;;
        files)
            scan_temporary_files
            ;;
        python)
            scan_python
            ;;
        logs)
            scan_logs
            ;;
        build)
            scan_build_directories
            ;;
        *)
            die "Unsupported command: $COMMAND"
            ;;
    esac

    print_summary
}

main "$@"
