#!/usr/bin/env bash
#
# ==============================================================================
# MedOrbits Local Agent -- Safe Git Commit Helper
# File: /local-agent/COMMIT.sh
# Version: 1.2.0
#
# Purpose:
#   Validate repository files and create a Git commit only after explicit
#   interactive confirmation.
#
# Requirements:
#   - Bash 4+
#   - Git
#   - Python 3 (recommended for JSON and Python validation)
#
# Usage:
#   bash local-agent/COMMIT.sh
#   bash local-agent/COMMIT.sh --message "fix: improve validation"
#   bash local-agent/COMMIT.sh --dry-run
#   bash local-agent/COMMIT.sh --allow-existing-staged
#
# Safety:
#   - Requires an existing Git working tree.
#   - Refuses detached HEAD and unfinished Git operations.
#   - Refuses pre-staged changes by default.
#   - Dry-run uses a separate temporary Git index.
#   - Checks staged paths for secret-looking filenames.
#   - Scans staged additions for common secret patterns.
#   - Does not push, deploy, reset, clean or rewrite history.
#   - Does not intentionally stage ignored or secret-looking files.
#   - Disables repository Git hooks for the commit created by this helper.
#   - Does not execute repository validation scripts or arbitrary commands.
#
# Important:
#   - Secret detection is heuristic and cannot guarantee that credentials
#     are absent.
#   - VS Code JSONC files are identified but are not parsed by Python's
#     strict JSON validator.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

VERSION="1.2.0"

DRY_RUN=false
ALLOW_EXISTING_STAGED=false
COMMIT_MESSAGE=""

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"

TMP=""
INDEX_FILE=""
PYTHON_BIN=""

log() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 1
}

usage() {
    cat <<'USAGE'
MedOrbits Local Agent -- Safe Git Commit Helper

Usage:
  bash local-agent/COMMIT.sh [OPTIONS]

Options:
  --message TEXT
      Commit message. If omitted, an interactive prompt is used.

  --dry-run
      Validate and preview changes without modifying the real Git index
      or creating a commit.

  --allow-existing-staged
      Permit deliberately including changes already present in the
      Git index. Secret-looking staged paths are still rejected.

  --help, -h
      Display this help message.

Safety:
  - Requires an existing Git working tree.
  - Refuses detached HEAD.
  - Refuses unfinished Git operations and unresolved conflicts.
  - Skips secret-looking paths during automatic staging.
  - Checks staged changes for common secret patterns.
  - Does not push, deploy, reset, clean or rewrite history.
  - Disables repository Git hooks for commits created by this helper.
USAGE
}

# ------------------------------------------------------------------------------
# Argument parsing
# ------------------------------------------------------------------------------

while (($#)); do
    case "$1" in
        --message)
            (($# >= 2)) || die "--message requires a value."

            COMMIT_MESSAGE="$2"
            shift 2
            ;;

        --dry-run)
            DRY_RUN=true
            shift
            ;;

        --allow-existing-staged)
            ALLOW_EXISTING_STAGED=true
            shift
            ;;

        --help|-h)
            usage
            exit 0
            ;;

        *)
            die "Unknown option: $1"
            ;;
    esac
done

# ------------------------------------------------------------------------------
# Dependencies
# ------------------------------------------------------------------------------

command -v git >/dev/null 2>&1 ||
    die "Git is not installed or unavailable in PATH."

if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
elif command -v python >/dev/null 2>&1; then
    PYTHON_BIN="python"
else
    warn "Python is unavailable. Python and JSON validation will be skipped."
fi

# ------------------------------------------------------------------------------
# Repository detection
# ------------------------------------------------------------------------------

REPO_ROOT="$(
    git -C "$SCRIPT_DIR" rev-parse --show-toplevel 2>/dev/null
)" || die "This script must be inside a Git working tree."

REPO_ROOT="$(cd -- "$REPO_ROOT" && pwd -P)"

cd -- "$REPO_ROOT"

git rev-parse --is-inside-work-tree >/dev/null 2>&1 ||
    die "Not inside a Git working tree."

BRANCH="$(
    git symbolic-ref --quiet --short HEAD 2>/dev/null || true
)"

[[ -n "$BRANCH" ]] ||
    die "Detached HEAD detected. Checkout a branch first."

GIT_DIR="$(git rev-parse --absolute-git-dir)" ||
    die "Unable to determine the Git directory."

# ------------------------------------------------------------------------------
# Git operation checks
# ------------------------------------------------------------------------------

for marker in \
    MERGE_HEAD \
    CHERRY_PICK_HEAD \
    REVERT_HEAD \
    BISECT_START
do
    marker_path="$(git rev-parse --git-path "$marker")"

    [[ ! -e "$marker_path" ]] ||
        die "Git operation in progress: $marker"
done

for marker in rebase-merge rebase-apply; do
    marker_path="$(git rev-parse --git-path "$marker")"

    [[ ! -e "$marker_path" ]] ||
        die "Git operation in progress: $marker"
done

if [[ -n "$(git ls-files -u)" ]]; then
    die "Unmerged paths exist. Resolve conflicts before committing."
fi

# ------------------------------------------------------------------------------
# Existing index protection
# ------------------------------------------------------------------------------

if [[ "$ALLOW_EXISTING_STAGED" != true ]] &&
   ! git diff --cached --quiet; then
    die "The Git index already contains staged changes. Review them or pass --allow-existing-staged."
fi

# ------------------------------------------------------------------------------
# Temporary workspace and cleanup
# ------------------------------------------------------------------------------

TMP="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-commit.XXXXXX")" ||
    die "Unable to create a temporary workspace."

cleanup() {
    if [[ -n "$TMP" && -d "$TMP" ]]; then
        rm -rf -- "$TMP"
    fi
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Use a private empty hooks directory. Git hooks are intentionally disabled
# for this helper's commit operation to honor the no-repository-scripts policy.
EMPTY_HOOKS="$TMP/empty-hooks"
mkdir -p -- "$EMPTY_HOOKS"

# ------------------------------------------------------------------------------
# Git index selection
# ------------------------------------------------------------------------------

REAL_INDEX="$(git rev-parse --git-path index)"

if [[ "$REAL_INDEX" != /* ]]; then
    REAL_INDEX="$REPO_ROOT/$REAL_INDEX"
fi

if [[ "$DRY_RUN" == true ]]; then
    INDEX_FILE="$TMP/index"

    if [[ -f "$REAL_INDEX" ]]; then
        cp -- "$REAL_INDEX" "$INDEX_FILE"
    else
        if git rev-parse --verify HEAD >/dev/null 2>&1; then
            GIT_INDEX_FILE="$INDEX_FILE" git read-tree HEAD
        else
            GIT_INDEX_FILE="$INDEX_FILE" git read-tree --empty
        fi
    fi
else
    INDEX_FILE="$REAL_INDEX"
fi

git_index() {
    GIT_INDEX_FILE="$INDEX_FILE" git "$@"
}

# ------------------------------------------------------------------------------
# Commit message validation
# ------------------------------------------------------------------------------

if [[ -z "$COMMIT_MESSAGE" ]]; then
    [[ -r /dev/tty ]] ||
        die "Provide --message when running non-interactively."

    printf 'Commit message: ' >/dev/tty

    IFS= read -r COMMIT_MESSAGE </dev/tty ||
        die "Unable to read the commit message."
fi

[[ -n "${COMMIT_MESSAGE//[[:space:]]/}" ]] ||
    die "Commit message cannot be empty."

[[ "$COMMIT_MESSAGE" != -* ]] ||
    die "Commit message must not start with a hyphen."

if [[ "$COMMIT_MESSAGE" == *$'\n'* ||
      "$COMMIT_MESSAGE" == *$'\r'* ]]; then
    die "Commit message must be a single line."
fi

if ((${#COMMIT_MESSAGE} > 200)); then
    die "Commit message must be 200 characters or fewer."
fi

# ------------------------------------------------------------------------------
# Secret-looking path detection
# ------------------------------------------------------------------------------

is_secret_path() {
    local file="$1"
    local lower_file
    local base

    lower_file="$(printf '%s' "$file" | tr '[:upper:]' '[:lower:]')"
    base="${lower_file##*/}"

    case "$base" in
        .env)
            return 0
            ;;

        .env.*)
            case "$base" in
                .env.example|.env.sample|.env.template)
                    return 1
                    ;;
                *)
                    return 0
                    ;;
            esac
            ;;

        credentials.json|credential.json|secrets.json|secret.json)
            return 0
            ;;

        *.pem|*.key|*.p12|*.pfx|*.keystore|*.jks)
            return 0
            ;;

        id_rsa|id_ed25519|id_ecdsa|id_dsa)
            return 0
            ;;

        *)
            return 1
            ;;
    esac
}

# ------------------------------------------------------------------------------
# Python syntax validation
# ------------------------------------------------------------------------------

if [[ -n "$PYTHON_BIN" ]]; then
    AGENT_FILE="$REPO_ROOT/local-agent/agent.py"

    if [[ -f "$AGENT_FILE" ]]; then
        log "Checking local-agent/agent.py syntax..."

        if ! "$PYTHON_BIN" - "$AGENT_FILE" <<'PY'
import pathlib
import sys

source_path = pathlib.Path(sys.argv[1])

try:
    source = source_path.read_text(encoding="utf-8")
    compile(source, str(source_path), "exec")
except Exception as exc:
    print(f"Python syntax error: {exc}", file=sys.stderr)
    sys.exit(1)

print("Python syntax validation passed.")
PY
        then
            die "Python syntax validation failed."
        fi
    else
        warn "local-agent/agent.py not found; skipping that file."
    fi
fi

# ------------------------------------------------------------------------------
# Strict JSON validation
# ------------------------------------------------------------------------------

if [[ -n "$PYTHON_BIN" ]]; then
    log "Checking strict JSON files..."

    if ! "$PYTHON_BIN" - "$REPO_ROOT" <<'PY'
import json
import os
import sys
from pathlib import Path

root = Path(sys.argv[1]).resolve()

excluded = {
    ".git",
    "node_modules",
    "vendor",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    ".nuxt",
    ".output",
    ".local-agent",
    "coverage",
}

max_files = 10000
max_size = 5_000_000

checked = 0
jsonc_skipped = 0
errors = []

def walk_error(error):
    print(f"ERROR: Unable to scan directory: {error}", file=sys.stderr)
    raise SystemExit(2)

for current, dirs, names in os.walk(
    root,
    followlinks=False,
    onerror=walk_error,
):
    base = Path(current)

    dirs[:] = [
        name
        for name in dirs
        if name not in excluded
        and not (base / name).is_symlink()
    ]

    for name in names:
        file_path = base / name

        if file_path.is_symlink() or not file_path.is_file():
            continue

        if file_path.suffix.lower() == ".jsonc":
            jsonc_skipped += 1
            continue

        if file_path.suffix.lower() != ".json":
            continue

        # VS Code configuration files use JSONC syntax despite their
        # .json extensions. Do not incorrectly parse them as strict JSON.
        if file_path.parent == root / ".vscode":
            jsonc_skipped += 1
            continue

        checked += 1

        if checked > max_files:
            print(
                f"ERROR: JSON scan exceeded the {max_files}-file limit.",
                file=sys.stderr,
            )
            sys.exit(2)

        try:
            if file_path.stat().st_size > max_size:
                raise ValueError(
                    f"File exceeds the {max_size}-byte validation limit."
                )

            with file_path.open("r", encoding="utf-8") as handle:
                json.load(handle)

        except Exception as exc:
            relative = file_path.relative_to(root)
            errors.append(f"{relative}: {exc}")

for error in errors:
    print(f"ERROR: {error}", file=sys.stderr)

print(f"Strict JSON files checked: {checked}")
print(f"JSONC files skipped: {jsonc_skipped}")

if errors:
    sys.exit(1)

print("Strict JSON validation passed.")
PY
    then
        die "JSON validation failed."
    fi
fi

# ------------------------------------------------------------------------------
# Stage tracked modifications and deletions
# ------------------------------------------------------------------------------

log "Staging eligible tracked changes..."

git_index diff --name-only -z > "$TMP/tracked-changes"

while IFS= read -r -d '' file; do
    if is_secret_path "$file"; then
        warn "Skipping secret-looking tracked path."
        continue
    fi

    git_index add -A -- "$file"
done < "$TMP/tracked-changes"

# ------------------------------------------------------------------------------
# Stage eligible untracked files
# ------------------------------------------------------------------------------

log "Staging eligible untracked files..."

git_index ls-files --others --exclude-standard -z \
    > "$TMP/untracked-files"

while IFS= read -r -d '' file; do
    if is_secret_path "$file"; then
        warn "Skipping secret-looking untracked path."
        continue
    fi

    if git check-ignore -q -- "$file"; then
        continue
    fi

    git_index add -- "$file"
done < "$TMP/untracked-files"

# ------------------------------------------------------------------------------
# Staged path security validation
# ------------------------------------------------------------------------------

log "Checking staged file paths..."

git_index diff --cached --name-only -z \
    > "$TMP/staged-paths"

while IFS= read -r -d '' file; do
    if is_secret_path "$file"; then
        die "A secret-looking file is staged. Remove it from the index before continuing."
    fi
done < "$TMP/staged-paths"

# ------------------------------------------------------------------------------
# Empty commit protection
# ------------------------------------------------------------------------------

if git_index diff --cached --quiet; then
    log "No eligible staged changes found."
    exit 0
fi

# ------------------------------------------------------------------------------
# Staged change validation
# ------------------------------------------------------------------------------

log "Staged change summary:"

git_index diff --cached --stat

if ! git_index diff --cached --check; then
    die "Whitespace or conflict-marker checks failed."
fi

# ------------------------------------------------------------------------------
# Secret material scan
# ------------------------------------------------------------------------------

log "Scanning staged changes for common secret patterns..."

git_index diff \
    --cached \
    --no-ext-diff \
    --unified=0 \
    -- . > "$TMP/staged.diff"

if grep -Eiq \
    'BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN PGP PRIVATE KEY BLOCK-----' \
    "$TMP/staged.diff"
then
    die "Possible secret material detected. Review the staged diff before committing."
else
    grep_status=$?

    [[ "$grep_status" -eq 1 ]] ||
        die "Unable to complete the staged secret scan."
fi

# ------------------------------------------------------------------------------
# Dry-run
# ------------------------------------------------------------------------------

if [[ "$DRY_RUN" == true ]]; then
    log "Dry run completed successfully."
    log "The real Git index has not been modified."
    log "No commit was created."
    log "Repository Git hooks were not executed."

    printf '\n'
    printf 'Review the proposed changes with:\n'
    printf '  git diff HEAD\n'
    printf '  git status --short\n'

    exit 0
fi

# ------------------------------------------------------------------------------
# Explicit interactive confirmation
# ------------------------------------------------------------------------------

[[ -r /dev/tty ]] ||
    die "Interactive confirmation is required. Use --dry-run for non-interactive validation."

printf '\n' >/dev/tty
printf 'Repository: %s\n' "$REPO_ROOT" >/dev/tty
printf 'Branch:     %s\n' "$BRANCH" >/dev/tty
printf 'Message:    %s\n' "$COMMIT_MESSAGE" >/dev/tty
printf '\n' >/dev/tty
printf 'Create this commit? Type YES to confirm: ' >/dev/tty

IFS= read -r confirmation </dev/tty ||
    die "Unable to read commit confirmation."

[[ "$confirmation" == "YES" ]] ||
    die "Commit cancelled."

# ------------------------------------------------------------------------------
# Final repository state check
# ------------------------------------------------------------------------------

CURRENT_BRANCH="$(
    git symbolic-ref --quiet --short HEAD 2>/dev/null || true
)"

[[ "$CURRENT_BRANCH" == "$BRANCH" ]] ||
    die "The current branch changed during validation. Commit cancelled."

if [[ -n "$(git ls-files -u)" ]]; then
    die "Unmerged paths appeared during validation. Commit cancelled."
fi

# ------------------------------------------------------------------------------
# Commit
# ------------------------------------------------------------------------------

log "Creating Git commit..."

GIT_INDEX_FILE="$INDEX_FILE" \
    git \
        -c core.hooksPath="$EMPTY_HOOKS" \
        commit \
        -m "$COMMIT_MESSAGE"

log "Commit created successfully."

git log -1 --format='%h %s'

log "No push or deployment was performed."
log "Repository Git hooks were not executed."
