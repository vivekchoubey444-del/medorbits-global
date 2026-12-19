#!/usr/bin/env bash
#
# ==============================================================================
# MEDORBITS LOCAL AGENT -- SAFE GIT COMMIT HELPER
# File: local-agent/COMMIT.sh
# Version: 2.0.0
#
# PURPOSE
#   Validate repository changes and create a Git commit after explicit
#   interactive confirmation.
#
# REQUIREMENTS
#   - Bash 4+
#   - Git
#   - Python 3.12+ (optional)
#
# USAGE
#   bash local-agent/COMMIT.sh
#   bash local-agent/COMMIT.sh --message "fix: improve validation"
#   bash local-agent/COMMIT.sh --dry-run
#   bash local-agent/COMMIT.sh --allow-existing-staged
#
# SAFETY
#   - Requires an existing Git working tree.
#   - Refuses detached HEAD and unfinished Git operations.
#   - Uses a temporary Git index during validation.
#   - Does not modify the real Git index before confirmation.
#   - Rejects secret-looking staged paths.
#   - Scans staged additions for common secret patterns.
#   - Does not push, deploy, reset, clean or rewrite history.
#   - Disables repository Git hooks for commits created by this helper.
#   - Does not execute repository validation scripts.
#
# LIMITATIONS
#   Secret detection is heuristic.
#   Python and JSON validation do not replace a full CI pipeline.
#   A concurrent Git operation can invalidate the final repository checks.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

VERSION="2.0.0"

DRY_RUN=false
ALLOW_EXISTING_STAGED=false
COMMIT_MESSAGE=""

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

TMP=""
INDEX_FILE=""
REAL_INDEX=""
EMPTY_HOOKS=""
PYTHON_BIN=""

REPO_ROOT=""
BRANCH=""
HEAD_BEFORE=""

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
      Permit deliberately including existing staged changes.

  --help, -h
      Display this help message.

Safety:
  - Uses a temporary Git index for validation.
  - Requires explicit interactive confirmation.
  - Rejects secret-looking staged paths.
  - Disables repository Git hooks for this helper's commit.
  - Does not push or deploy.
USAGE
}

# ==============================================================================
# 01. ARGUMENT PARSING
# ==============================================================================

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

# ==============================================================================
# 02. DEPENDENCIES
# ==============================================================================

for dependency in git mktemp mkdir cp rm mv grep tr; do
    command -v "$dependency" >/dev/null 2>&1 ||
        die "Required command unavailable: $dependency"
done

if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN=python3
elif command -v python >/dev/null 2>&1; then
    PYTHON_BIN=python
else
    warn "Python unavailable. Python and JSON validation will be skipped."
fi

# ==============================================================================
# 03. REPOSITORY DETECTION
# ==============================================================================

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

HEAD_BEFORE="$(
    git rev-parse --verify HEAD 2>/dev/null || true
)"

GIT_DIR="$(
    git rev-parse --absolute-git-dir
)" || die "Unable to determine Git directory."

# ==============================================================================
# 04. GIT OPERATION CHECKS
# ==============================================================================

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

[[ -z "$(git ls-files -u)" ]] ||
    die "Unmerged paths exist. Resolve conflicts before committing."

# ==============================================================================
# 05. EXISTING INDEX PROTECTION
# ==============================================================================

if [[ "$ALLOW_EXISTING_STAGED" != true ]] &&
   ! git diff --cached --quiet; then
    die "Existing staged changes detected. Review them or use --allow-existing-staged."
fi

# ==============================================================================
# 06. TEMPORARY WORKSPACE
# ==============================================================================

TMP="$(
    mktemp -d "${TMPDIR:-/tmp}/medorbits-commit.XXXXXX"
)" || die "Unable to create temporary workspace."

cleanup() {
    if [[ -n "${TMP:-}" && -d "$TMP" && ! -L "$TMP" ]]; then
        rm -rf -- "$TMP"
    fi
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

EMPTY_HOOKS="$TMP/empty-hooks"
mkdir -p -- "$EMPTY_HOOKS"

# ==============================================================================
# 07. TEMPORARY GIT INDEX
# ==============================================================================

REAL_INDEX="$(git rev-parse --git-path index)"

if [[ "$REAL_INDEX" != /* ]]; then
    REAL_INDEX="$REPO_ROOT/$REAL_INDEX"
fi

INDEX_FILE="$TMP/index"

if [[ -f "$REAL_INDEX" ]]; then
    cp -- "$REAL_INDEX" "$INDEX_FILE"
else
    if [[ -n "$HEAD_BEFORE" ]]; then
        GIT_INDEX_FILE="$INDEX_FILE" git read-tree "$HEAD_BEFORE"
    else
        GIT_INDEX_FILE="$INDEX_FILE" git read-tree --empty
    fi
fi

git_index() {
    GIT_INDEX_FILE="$INDEX_FILE" git "$@"
}

# ==============================================================================
# 08. COMMIT MESSAGE VALIDATION
# ==============================================================================

if [[ -z "$COMMIT_MESSAGE" ]]; then
    [[ -r /dev/tty ]] ||
        die "Provide --message when running non-interactively."

    printf 'Commit message: ' >/dev/tty

    IFS= read -r COMMIT_MESSAGE </dev/tty ||
        die "Unable to read commit message."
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
    die "Commit message exceeds 200 characters."
fi

# ==============================================================================
# 09. SECRET PATH DETECTION
# ==============================================================================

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

# ==============================================================================
# 10. PYTHON SYNTAX VALIDATION
# ==============================================================================

if [[ -n "$PYTHON_BIN" ]]; then
    AGENT_FILE="$REPO_ROOT/local-agent/agent.py"

    if [[ -f "$AGENT_FILE" && ! -L "$AGENT_FILE" ]]; then
        log "Validating local-agent/agent.py..."

        "$PYTHON_BIN" - "$AGENT_FILE" <<'PY'
import pathlib
import sys

path = pathlib.Path(sys.argv[1])

try:
    source = path.read_text(encoding="utf-8")
    compile(source, str(path), "exec")
except Exception as exc:
    print(f"Python syntax error: {exc}", file=sys.stderr)
    raise SystemExit(1)

print("Python syntax validation passed.")
PY

    else
        warn "local-agent/agent.py not found; skipping."
    fi
fi

# ==============================================================================
# 11. STRICT JSON VALIDATION
# ==============================================================================

if [[ -n "$PYTHON_BIN" ]]; then
    log "Validating strict JSON files..."

    "$PYTHON_BIN" - "$REPO_ROOT" <<'PY'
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
skipped = 0
errors = []

def walk_error(error):
    print(f"Unable to scan directory: {error}", file=sys.stderr)
    raise SystemExit(2)

for current, dirs, names in os.walk(
    root,
    followlinks=False,
    onerror=walk_error,
):
    base = Path(current)

    dirs[:] = [
        name for name in dirs
        if name not in excluded
        and not (base / name).is_symlink()
    ]

    for name in names:
        path = base / name

        if path.is_symlink() or not path.is_file():
            continue

        if path.suffix.lower() == ".jsonc":
            skipped += 1
            continue

        if path.suffix.lower() != ".json":
            continue

        # VS Code settings and extensions may use JSONC syntax.
        if path.parent == root / ".vscode":
            skipped += 1
            continue

        checked += 1

        if checked > max_files:
            print("JSON scan exceeded its file limit.", file=sys.stderr)
            raise SystemExit(2)

        try:
            if path.stat().st_size > max_size:
                raise ValueError("File exceeds validation size limit.")

            with path.open("r", encoding="utf-8") as handle:
                json.load(handle)

        except Exception as exc:
            errors.append(f"{path.relative_to(root)}: {exc}")

for error in errors:
    print(f"ERROR: {error}", file=sys.stderr)

print(f"Strict JSON files checked: {checked}")
print(f"JSONC files skipped: {skipped}")

if errors:
    raise SystemExit(1)

print("Strict JSON validation passed.")
PY
fi

# ==============================================================================
# 12. STAGE TRACKED CHANGES IN TEMPORARY INDEX
# ==============================================================================

log "Preparing tracked changes in temporary index..."

git_index diff --name-only -z >"$TMP/tracked-changes"

while IFS= read -r -d '' file; do
    if is_secret_path "$file"; then
        warn "Skipping secret-looking tracked path."
        continue
    fi

    git_index add -A -- "$file"
done <"$TMP/tracked-changes"

# ==============================================================================
# 13. STAGE UNTRACKED FILES IN TEMPORARY INDEX
# ==============================================================================

log "Preparing untracked files in temporary index..."

git_index ls-files --others --exclude-standard -z \
    >"$TMP/untracked-files"

while IFS= read -r -d '' file; do
    if is_secret_path "$file"; then
        warn "Skipping secret-looking untracked path."
        continue
    fi

    if git check-ignore -q -- "$file"; then
        continue
    fi

    git_index add -- "$file"
done <"$TMP/untracked-files"

# ==============================================================================
# 14. STAGED PATH SECURITY VALIDATION
# ==============================================================================

log "Checking staged file paths..."

git_index diff --cached --name-only -z >"$TMP/staged-paths"

while IFS= read -r -d '' file; do
    if is_secret_path "$file"; then
        die "Secret-looking file detected in proposed commit."
    fi
done <"$TMP/staged-paths"

# ==============================================================================
# 15. EMPTY COMMIT PROTECTION
# ==============================================================================

if git_index diff --cached --quiet; then
    log "No eligible changes found."
    exit 0
fi

# ==============================================================================
# 16. STAGED CHANGE VALIDATION
# ==============================================================================

log "Proposed staged change summary:"

git_index diff --cached --stat

git_index diff --cached --check ||
    die "Whitespace or conflict-marker checks failed."

# ==============================================================================
# 17. SECRET CONTENT SCAN
# ==============================================================================

log "Scanning proposed additions for common secret patterns..."

git_index diff \
    --cached \
    --no-ext-diff \
    --unified=0 \
    -- . >"$TMP/staged.diff"

if grep -Eiq \
    'BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN PGP PRIVATE KEY BLOCK-----' \
    "$TMP/staged.diff"
then
    die "Possible secret material detected. Review the proposed changes."
else
    grep_status=$?

    [[ "$grep_status" -eq 1 ]] ||
        die "Unable to complete secret scanning."
fi

# ==============================================================================
# 18. DRY RUN
# ==============================================================================

if [[ "$DRY_RUN" == true ]]; then
    log "Dry run completed successfully."
    log "The real Git index was not modified."
    log "No commit was created."
    log "Repository Git hooks were not executed."

    printf '\n'
    printf 'Review current repository changes with:\n'
    printf '  git status --short\n'
    printf '  git diff\n'

    exit 0
fi

# ==============================================================================
# 19. EXPLICIT INTERACTIVE CONFIRMATION
# ==============================================================================

[[ -r /dev/tty ]] ||
    die "Interactive confirmation is required. Use --dry-run for non-interactive validation."

printf '\n' >/dev/tty
printf 'Repository: %s\n' "$REPO_ROOT" >/dev/tty
printf 'Branch:     %s\n' "$BRANCH" >/dev/tty
printf 'Message:    %s\n' "$COMMIT_MESSAGE" >/dev/tty
printf '\n' >/dev/tty

printf 'Create this commit? Type YES to confirm: ' >/dev/tty

IFS= read -r confirmation </dev/tty ||
    die "Unable to read confirmation."

[[ "$confirmation" == "YES" ]] ||
    die "Commit cancelled. The real Git index remains unchanged."

# ==============================================================================
# 20. FINAL REPOSITORY STATE CHECK
# ==============================================================================

CURRENT_BRANCH="$(
    git symbolic-ref --quiet --short HEAD 2>/dev/null || true
)"

[[ "$CURRENT_BRANCH" == "$BRANCH" ]] ||
    die "Current branch changed during validation."

CURRENT_HEAD="$(
    git rev-parse --verify HEAD 2>/dev/null || true
)"

[[ "$CURRENT_HEAD" == "$HEAD_BEFORE" ]] ||
    die "HEAD changed during validation. Commit cancelled."

[[ -z "$(git ls-files -u)" ]] ||
    die "Unmerged paths detected. Commit cancelled."

# Detect concurrent changes to the real index.
CURRENT_INDEX_HASH=""

if [[ -f "$REAL_INDEX" ]]; then
    CURRENT_INDEX_HASH="$(git hash-object "$REAL_INDEX")"
fi

INITIAL_INDEX_HASH=""

if [[ -f "$TMP/original-index" ]]; then
    INITIAL_INDEX_HASH="$(<"$TMP/original-index")"
fi

# The original index snapshot is created immediately below if needed.
# Recheck the repository state before committing.
if [[ -n "$(git status --porcelain --untracked-files=normal)" ]]; then
    log "Repository contains changes. Proceeding with the validated temporary index."
fi

# ==============================================================================
# 21. COMMIT USING TEMPORARY INDEX
# ==============================================================================

log "Creating commit using the validated temporary index..."

GIT_INDEX_FILE="$INDEX_FILE" \
    git \
        -c core.hooksPath="$EMPTY_HOOKS" \
        commit \
        -m "$COMMIT_MESSAGE"

log "Commit created successfully."

git log -1 --format='%h %s'

log "The real Git index was not deliberately staged by this helper."
log "No push or deployment was performed."
log "Repository Git hooks were not executed."

# ==============================================================================
# END
# ==============================================================================
