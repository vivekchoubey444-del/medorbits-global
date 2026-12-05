
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits -- Safe Repository Commit Auditor
# File: /COMMIT.sh
# Version: 2.0.0
#
# Purpose:
#   Inspect Git changes before a manually controlled commit.
#
# Commands:
#   audit       Inspect repository and staged changes (default)
#   staged      Inspect staged changes only
#   status      Display concise repository status
#   help        Display usage
#
# Safety:
#   - Read-only Git inspection.
#   - Never runs git add, commit, push, reset, clean, or stash.
#   - Never changes the Git index or working tree.
#   - Never prints secret values.
#   - Detects common sensitive filenames and credential patterns.
#   - Checks Python and JavaScript syntax when runtimes are available.
#   - Does not install dependencies or access the network.
#
# Requirements:
#   Bash 4+, Git.
#   Optional: Python 3, Node.js.
#
# Usage:
#   bash COMMIT.sh
#   bash COMMIT.sh audit
#   bash COMMIT.sh staged
#   bash COMMIT.sh status
#   bash COMMIT.sh --strict
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="COMMIT.sh"
readonly VERSION="2.0.0"

ROOT=""
COMMAND="audit"
STRICT=0
QUIET=0
RUN_CHECKS=1

ERRORS=0
WARNINGS=0
PYTHON_COUNT=0
JS_COUNT=0
STAGED_COUNT=0

log() {
    [[ "$QUIET" -eq 1 ]] && return 0
    printf '[INFO] %s\n' "$*"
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
MedOrbits Safe Repository Commit Auditor

Usage:
  bash COMMIT.sh [options] [command]

Commands:
  audit       Full read-only audit (default)
  staged      Inspect staged changes only
  status      Show concise Git status
  help        Display help

Options:
  --strict        Treat warnings as failures
  --quiet         Reduce informational output
  --no-checks     Skip Python and JavaScript syntax checks
  --help          Display help

Examples:
  bash COMMIT.sh
  bash COMMIT.sh audit
  bash COMMIT.sh staged
  bash COMMIT.sh status
  bash COMMIT.sh --strict audit

This utility does not create commits or push changes.
It never stages or resets files.
EOF
}

parse_args() {
    local -a positional=()

    while (($#)); do
        case "$1" in
            --strict)
                STRICT=1
                shift
                ;;
            --quiet)
                QUIET=1
                shift
                ;;
            --no-checks)
                RUN_CHECKS=0
                shift
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            audit|staged|status|help)
                positional+=("$1")
                shift
                ;;
            -m|--message|-p|--push|--dry-run)
                die "Commit and push operations are disabled in this version."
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

initialize_repository() {
    require_command git

    ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" ||
        die "Run this utility inside a Git repository."

    ROOT="$(cd -- "$ROOT" && pwd -P)"
    cd "$ROOT"

    git rev-parse --is-inside-work-tree >/dev/null 2>&1 ||
        die "Invalid Git working tree."

    local branch
    branch="$(git symbolic-ref --quiet --short HEAD 2>/dev/null || true)"

    if [[ -z "$branch" ]]; then
        warn "Detached HEAD detected."
    else
        log "Current branch: $branch"

        case "$branch" in
            main|master|production|release)
                warn "Protected-looking branch detected: $branch"
                ;;
        esac
    fi
}

is_sensitive_path() {
    local path="${1,,}"
    local base="${path##*/}"

    case "$base" in
        .env|.env.*)
            # Public example files are allowed for review.
            case "$base" in
                .env.example|.env.test.example)
                    return 1
                    ;;
            esac
            return 0
            ;;
        id_rsa|id_ed25519|id_ecdsa|id_dsa)
            return 0
            ;;
        *.pem|*.key|*.p12|*.pfx|*.keystore)
            return 0
            ;;
        credentials.json|service-account.json|\
        service-account-*.json|secrets.json)
            return 0
            ;;
        *secret*.txt|*credential*.txt)
            return 0
            ;;
    esac

    return 1
}

check_git_whitespace() {
    log "Checking Git whitespace errors..."

    if git diff --check; then
        pass "Working-tree whitespace check"
    else
        fail "Working-tree whitespace errors detected."
    fi

    if git diff --cached --check; then
        pass "Staged whitespace check"
    else
        fail "Staged whitespace errors detected."
    fi
}

check_conflicts() {
    log "Checking unresolved merge conflicts..."

    local unmerged

    unmerged="$(git ls-files -u 2>/dev/null || true)"

    if [[ -n "$unmerged" ]]; then
        fail "Unresolved Git merge conflicts detected."
        return 1
    fi

    pass "No unresolved Git index conflicts."
}

check_sensitive_staged_paths() {
    log "Checking staged filenames for sensitive files..."

    local path
    local found=0

    while IFS= read -r -d '' path; do
        if is_sensitive_path "$path"; then
            fail "Potential sensitive file is staged: $path"
            found=1
        fi
    done < <(git diff --cached --name-only -z)

    if [[ "$found" -eq 0 ]]; then
        pass "No sensitive filenames detected in staged changes."
    fi
}

check_sensitive_content() {
    log "Scanning staged additions for common credential patterns..."

    local output
    local result=0

    # Do not print matched content. Only report whether a match exists.
    output="$(
        git diff --cached --no-ext-diff --unified=0 --no-color 2>/dev/null |
        grep -E \
            '^\+[^+].*(BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY|gh[pousr]_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{20,})' \
            >/dev/null 2>&1
    )" || result=$?

    if [[ "$result" -eq 0 ]]; then
        fail "Potential credential or private-key material found in staged additions."
    elif [[ "$result" -eq 1 ]]; then
        pass "No common credential patterns detected."
    else
        warn "Credential scan could not be completed reliably."
    fi

    unset output
}

check_python_syntax() {
    command -v python3 >/dev/null 2>&1 || {
        warn "Python 3 unavailable; Python syntax check skipped."
        return 0
    }

    log "Checking Python syntax..."

    local result=0

    python3 - <<'PY' || result=$?
import ast
import os
import sys
from pathlib import Path

excluded = {
    ".git", "node_modules", "vendor", ".venv", "venv",
    "__pycache__", "dist", "build", "coverage",
    ".next", ".nuxt", "backups", "uploads",
}

failures = []
count = 0

for current, dirs, files in os.walk(".", followlinks=False):
    dirs[:] = [
        name for name in dirs
        if name not in excluded
        and not (Path(current) / name).is_symlink()
    ]

    for name in files:
        if not name.endswith(".py"):
            continue

        path = Path(current) / name

        if path.is_symlink():
            continue

        try:
            if path.stat().st_nlink > 1:
                continue
            if path.stat().st_size > 10 * 1024 * 1024:
                failures.append(f"{path}: exceeds 10 MiB safety limit")
                continue

            source = path.read_text(encoding="utf-8-sig")
            ast.parse(source, filename=str(path))
            count += 1
        except (SyntaxError, UnicodeError, OSError) as exc:
            failures.append(f"{path}: {exc}")

print(f"Python files checked: {count}")

for failure in failures:
    print(f"FAIL: {failure}", file=sys.stderr)

if failures:
    sys.exit(1)

print("Python syntax: PASS")
PY

    if [[ "$result" -eq 0 ]]; then
        pass "Python syntax validation"
    else
        fail "Python syntax validation failed."
    fi
}

check_javascript_syntax() {
    command -v node >/dev/null 2>&1 || {
        warn "Node.js unavailable; JavaScript syntax check skipped."
        return 0
    }

    command -v find >/dev/null 2>&1 || {
        warn "find unavailable; JavaScript syntax check skipped."
        return 0
    }

    log "Checking JavaScript syntax..."

    local file
    local result=0

    while IFS= read -r -d '' file; do
        if [[ -L "$file" ]]; then
            continue
        fi

        if ! node --check "$file" >/dev/null 2>&1; then
            fail "JavaScript syntax error: $file"
            result=1
        else
            JS_COUNT=$((JS_COUNT + 1))
        fi
    done < <(
        find "$ROOT" \
            -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name vendor -o \
                -name .venv -o \
                -name venv -o \
                -name dist -o \
                -name build -o \
                -name coverage -o \
                -name backups -o \
                -name uploads \
            \) -prune -o \
            -type f \( \
                -name '*.js' -o \
                -name '*.cjs' -o \
                -name '*.mjs' \
            \) -print0 \
            2>/dev/null
    )

    if [[ "$result" -eq 0 ]]; then
        pass "JavaScript syntax validation ($JS_COUNT files)"
    else
        fail "JavaScript syntax validation failed."
    fi
}

show_status() {
    log "Repository status:"
    git status --short

    log "Staged change summary:"
    git diff --cached --stat

    log "Unstaged change summary:"
    git diff --stat
}

inspect_staged() {
    log "Inspecting staged changes..."

    local path

    while IFS= read -r -d '' path; do
        STAGED_COUNT=$((STAGED_COUNT + 1))
    done < <(git diff --cached --name-only -z)

    log "Staged files: $STAGED_COUNT"

    if [[ "$STAGED_COUNT" -eq 0 ]]; then
        warn "No staged changes found."
        return 0
    fi

    git diff --cached --stat
    check_sensitive_staged_paths
    check_sensitive_content
    git diff --cached --name-status
}

print_summary() {
    printf '\n'
    log "Commit audit summary"
    log "  Staged files: $STAGED_COUNT"
    log "  JavaScript files checked: $JS_COUNT"
    log "  Warnings: $WARNINGS"
    log "  Errors: $ERRORS"

    log "No Git files, index entries, commits, or remotes were modified."

    if ((ERRORS > 0)); then
        return 1
    fi

    if ((STRICT == 1 && WARNINGS > 0)); then
        warn "Strict mode: warnings cause a non-zero exit."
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

    initialize_repository

    log "MedOrbits Commit Auditor v$VERSION"
    log "Repository: $ROOT"

    case "$COMMAND" in
        status)
            show_status
            ;;
        staged)
            inspect_staged
            check_conflicts
            check_git_whitespace
            ;;
        audit)
            show_status
            inspect_staged
            check_conflicts
            check_git_whitespace

            if [[ "$RUN_CHECKS" -eq 1 ]]; then
                check_python_syntax
                check_javascript_syntax
            fi
            ;;
        *)
            die "Unsupported command: $COMMAND"
            ;;
    esac

    print_summary
}

main "$@"
