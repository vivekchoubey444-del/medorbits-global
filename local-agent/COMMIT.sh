
#!/usr/bin/env bash
#
# ==============================================================================
# MedOrbits Local Agent -- Safe Git Commit Helper
# File: /local-agent/COMMIT.sh
# Version: 1.1.0
#
# Purpose:
#   Validate repository files and create a Git commit only after explicit
#   confirmation.
#
# Usage:
#   bash local-agent/COMMIT.sh
#   bash local-agent/COMMIT.sh --message "fix: improve repository validation"
#   bash local-agent/COMMIT.sh --dry-run
#   bash local-agent/COMMIT.sh --allow-existing-staged
#
# Safety:
#   - Requires an existing Git working tree.
#   - Refuses detached HEAD and unfinished Git operations.
#   - Refuses pre-staged changes by default.
#   - Dry-run uses a temporary Git index.
#   - Does not push, deploy, reset, clean or rewrite history.
#   - Does not intentionally stage ignored or secret-looking files.
#   - Does not execute repository scripts.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

VERSION="1.1.0"

DRY_RUN=false
ALLOW_EXISTING_STAGED=false
COMMIT_MESSAGE=""

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"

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

Options:
  --message TEXT
      Commit message. Otherwise prompted interactively.

  --dry-run
      Validate and preview without modifying the real Git index
      or creating a commit.

  --allow-existing-staged
      Allow deliberately including changes already staged.

  --help, -h
      Display this help.

Safety:
  - Requires an existing Git repository.
  - Refuses detached HEAD.
  - Refuses merge, rebase, cherry-pick and revert operations.
  - Refuses unresolved merge conflicts.
  - Skips secret-looking files during automatic staging.
  - Does not push or deploy.
USAGE
}

# ------------------------------------------------------------------------------
# Arguments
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
    PYTHON_BIN=""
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
# Temporary workspace
# ------------------------------------------------------------------------------

TMP="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-commit.XXXXXX")"

cleanup() {
    rm -rf -- "$TMP"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

REAL_INDEX="$(git rev-parse --git-path index)"

if [[ "$DRY_RUN" == true ]]; then
    INDEX_FILE="$TMP/index"

    if [[ -f "$REAL_INDEX" ]]; then
        cp -- "$REAL_INDEX" "$INDEX_FILE"
    else
        GIT_INDEX_FILE="$INDEX_FILE" git read-tree HEAD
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
    if [[ ! -t 0 ]]; then
        die "Provide --message when running non-interactively."
    fi

    printf 'Commit message: '
    IFS= read -r COMMIT_MESSAGE
fi

[[ -n "${COMMIT_MESSAGE//[[:space:]]/}" ]] ||
    die "Commit message cannot be empty."

[[ "$COMMIT_MESSAGE" != -* ]] ||
    die "Commit message must not start with a hyphen."

if ((${#COMMIT_MESSAGE} > 200)); then
    die "Commit message must be 200 characters or fewer."
fi

if [[ "$COMMIT_MESSAGE" == *$'\n'* ||
      "$COMMIT_MESSAGE" == *$'\r'* ]]; then
    die "Commit message must be a single line."
fi

# ------------------------------------------------------------------------------
# Secret-looking path detection
# ------------------------------------------------------------------------------

is_secret_path() {
    local file="${1,,}"
    local base="${file##*/}"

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

        id_rsa|id_ed25519|id_ecdsa)
            return 0
            ;;
    esac

    return 1
}

# ------------------------------------------------------------------------------
# Python syntax validation without generating __pycache__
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
# JSON validation
# ------------------------------------------------------------------------------

if [[ -n "$PYTHON_BIN" ]]; then
    log "Checking JSON files..."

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
    ".local-agent",
    "coverage",
}

max_files = 10000
max_size = 5_000_000

checked = 0
errors = []
oversized = 0

for current, dirs, names in os.walk(root, followlinks=False):
    base = Path(current)

    dirs[:] = [
        name
        for name in dirs
        if name not in excluded
        and not (base / name).is_symlink()
    ]

    for name in names:
        file_path = base / name

        if file_path.is_symlink():
            continue

        if not file_path.is_file():
            continue

        if file_path.suffix.lower() != ".json":
            continue

        checked += 1

        if checked > max_files:
            print(
                f"ERROR: JSON scan exceeded {max_files} files.",
                file=sys.stderr,
            )
            sys.exit(2)

        try:
            if file_path.stat().st_size > max_size:
                oversized += 1
                continue

            with file_path.open("r", encoding="utf-8") as handle:
                json.load(handle)

        except Exception as exc:
            relative = file_path.relative_to(root)
            errors.append(f"{relative}: {exc}")

for error in errors:
    print(f"ERROR: {error}", file=sys.stderr)

print(f"JSON files scanned: {checked}")
print(f"Large JSON files skipped: {oversized}")

if errors:
    sys.exit(1)

print("JSON validation passed.")
PY
    then
        die "JSON validation failed."
    fi
fi

# ------------------------------------------------------------------------------
# Stage tracked modifications and deletions
# ------------------------------------------------------------------------------

log "Staging eligible tracked changes..."

while IFS= read -r -d '' file; do
    if is_secret_path "$file"; then
        warn "Skipping secret-looking tracked path: $file"
        continue
    fi

    git_index add -A -- "$file"
done < <(git_index diff --name-only -z)

# ------------------------------------------------------------------------------
# Stage eligible untracked files
# ------------------------------------------------------------------------------

log "Staging eligible untracked files..."

while IFS= read -r -d '' file; do
    if is_secret_path "$file"; then
        warn "Skipping secret-looking untracked path: $file"
        continue
    fi

    if git check-ignore -q -- "$file"; then
        continue
    fi

    git_index add -- "$file"
done < <(git_index ls-files --others --exclude-standard -z)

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

log "Scanning staged changes for obvious secret patterns..."

if git_index diff --cached --no-ext-diff --unified=0 -- . |
    grep -Eiq \
        'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}'
then
    die "Possible secret material detected. Review the staged diff before committing."
fi

# ------------------------------------------------------------------------------
# Dry-run
# ------------------------------------------------------------------------------

if [[ "$DRY_RUN" == true ]]; then
    log "Dry run completed successfully."
    log "The real Git index has not been modified."
    log "No commit was created."
    log "Review the proposed changes using:"

    printf '  git diff HEAD\n'
    printf '  git status --short\n'

    exit 0
fi

# ------------------------------------------------------------------------------
# Explicit confirmation
# ------------------------------------------------------------------------------

if [[ ! -t 0 ]]; then
    die "Non-interactive commit requires --dry-run. Run interactively to confirm."
fi

printf '\n'
printf 'Repository: %s\n' "$REPO_ROOT"
printf 'Branch:     %s\n' "$BRANCH"
printf 'Message:    %s\n' "$COMMIT_MESSAGE"
printf '\n'
printf 'Create this commit? Type YES to confirm: '

IFS= read -r confirmation

[[ "$confirmation" == "YES" ]] ||
    die "Commit cancelled."

# ------------------------------------------------------------------------------
# Commit
# ------------------------------------------------------------------------------

log "Creating Git commit..."

git_index commit -m "$COMMIT_MESSAGE"

log "Commit created successfully:"
git log -1 --format='%h %s'

log "No push or deployment was performed."
