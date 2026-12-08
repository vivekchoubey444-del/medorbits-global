
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- CHANGED FILES UTILITY
# ==============================================================================
#
# File:
#   .husky/scripts/utilities/changed-files.sh
#
# Purpose:
#   Safely identify changed files in a Git repository for validation,
#   formatting, linting, security and quality-control scripts.
#
# Requirements:
#   - POSIX sh
#   - Git 2.30+
#
# Usage:
#   changed-files.sh [MODE] [OPTIONS]
#
# Modes:
#   staged       Files staged in the Git index.
#   unstaged     Tracked files modified in the working tree.
#   untracked    Untracked, non-ignored files.
#   working      Tracked modifications, staged changes and untracked files.
#   all          All files changed relative to HEAD, including staged,
#                unstaged and untracked files.
#   names        Alias for working.
#   status       Show change status and filenames.
#   count        Print the number of matching files.
#
# Options:
#   --null       NUL-delimited output (default).
#   --newline    Newline-delimited output (unsafe for unusual filenames).
#   --absolute   Return absolute repository paths.
#   --relative   Return repository-relative paths (default).
#   --deleted    Include deleted files.
#   --no-deleted Exclude deleted files.
#   --cached     Alias for staged mode.
#   --help       Display usage.
#
# Environment:
#   MEDORBITS_CHANGED_ROOT
#   MEDORBITS_CHANGED_BASE
#   MEDORBITS_CHANGED_INCLUDE_UNTRACKED
#
# Exit codes:
#   0  Success
#   1  Invalid usage or Git operation failure
#   2  Not a Git repository
#   3  Invalid Git index (unmerged entries)
#
# Security:
#   - Does not execute changed files.
#   - Does not modify the Git index or working tree.
#   - Uses NUL-delimited Git output internally.
#   - Does not print remote URLs or credentials.
#   - Does not follow symbolic links.
#
# ==============================================================================

set -eu

PROGRAM_NAME="changed-files.sh"

MODE="working"
OUTPUT_FORMAT="null"
PATH_FORMAT="relative"
INCLUDE_DELETED=0
HELP=0

# ------------------------------------------------------------------------------
# Help
# ------------------------------------------------------------------------------

usage() {
    cat <<'EOF'
MedOrbits Changed Files Utility

Usage:
  changed-files.sh [MODE] [OPTIONS]

Modes:
  staged       Staged Git index changes.
  unstaged     Unstaged tracked changes.
  untracked    Untracked non-ignored files.
  working      Staged, unstaged and untracked changes.
  all          All changes relative to HEAD, including untracked files.
  names        Alias for working.
  status       Show status and filenames.
  count        Count matching files.

Options:
  --null       NUL-delimited output (default).
  --newline    Newline-delimited output.
  --absolute   Absolute repository paths.
  --relative   Repository-relative paths.
  --deleted    Include deleted files.
  --no-deleted Exclude deleted files.
  --cached     Alias for staged mode.
  --help       Show this help.

Examples:
  changed-files.sh staged
  changed-files.sh working --null
  changed-files.sh unstaged --newline
  changed-files.sh count
  changed-files.sh status
EOF
}

# ------------------------------------------------------------------------------
# Argument parsing
# ------------------------------------------------------------------------------

while [ "$#" -gt 0 ]; do
    case "$1" in
        staged|unstaged|untracked|working|all|names|status|count)
            MODE="$1"
            ;;
        --null)
            OUTPUT_FORMAT="null"
            ;;
        --newline)
            OUTPUT_FORMAT="newline"
            ;;
        --absolute)
            PATH_FORMAT="absolute"
            ;;
        --relative)
            PATH_FORMAT="relative"
            ;;
        --deleted)
            INCLUDE_DELETED=1
            ;;
        --no-deleted)
            INCLUDE_DELETED=0
            ;;
        --cached)
            MODE="staged"
            ;;
        --help|-h)
            HELP=1
            ;;
        *)
            printf '%s\n' \
                "[MedOrbits] ERROR: Unknown argument: $1" >&2
            usage >&2
            exit 1
            ;;
    esac
    shift
done

if [ "$HELP" -eq 1 ]; then
    usage
    exit 0
fi

case "$MODE" in
    names)
        MODE="working"
        ;;
    staged|unstaged|untracked|working|all|status|count)
        ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid mode." >&2
        exit 1
        ;;
esac

# ------------------------------------------------------------------------------
# Resolve repository root
# ------------------------------------------------------------------------------

if ! command -v git >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Git is not installed." >&2
    exit 1
fi

ROOT_INPUT="${MEDORBITS_CHANGED_ROOT:-.}"

if ! REPOSITORY_ROOT="$(
    git -C "$ROOT_INPUT" rev-parse --show-toplevel 2>/dev/null
)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$REPOSITORY_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 1
fi

export REPOSITORY_ROOT

# ------------------------------------------------------------------------------
# Validate index
# ------------------------------------------------------------------------------

if [ "$MODE" = "staged" ] ||
   [ "$MODE" = "working" ] ||
   [ "$MODE" = "all" ] ||
   [ "$MODE" = "status" ] ||
   [ "$MODE" = "count" ]; then

    if ! git ls-files --unmerged -z >/dev/null 2>&1; then
        printf '%s\n' "[MedOrbits] ERROR: Unable to inspect Git index." >&2
        exit 1
    fi

    if git ls-files --unmerged -z | grep -q .; then
        printf '%s\n' \
            "[MedOrbits] ERROR: Resolve Git merge conflicts first." >&2
        exit 3
    fi
fi

# ------------------------------------------------------------------------------
# Python implementation
# ------------------------------------------------------------------------------

exec python3 - "$MODE" "$OUTPUT_FORMAT" "$PATH_FORMAT" \
    "$INCLUDE_DELETED" "${MEDORBITS_CHANGED_BASE:-}" <<'PY'
import os
import pathlib
import subprocess
import sys


mode = sys.argv[1]
output_format = sys.argv[2]
path_format = sys.argv[3]
include_deleted = sys.argv[4] == "1"
base_reference = sys.argv[5]

root = pathlib.Path(os.environ["REPOSITORY_ROOT"]).resolve()


def fail(message, code=1):
    print("[MedOrbits] ERROR: " + message, file=sys.stderr)
    raise SystemExit(code)


def git(args, check=True):
    try:
        result = subprocess.run(
            ["git", *args],
            cwd=root,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
    except OSError:
        fail("Unable to execute Git.")

    if check and result.returncode != 0:
        fail("Git operation failed.")

    return result


def decode_paths(output):
    return [
        os.fsdecode(item)
        for item in output.split(b"\0")
        if item
    ]


def normalize_path(path):
    if not path or path.startswith("/"):
        fail("Invalid repository path.")

    parts = pathlib.PurePosixPath(path.replace("\\", "/")).parts

    if ".." in parts:
        fail("Path escapes repository.")

    return path


def get_staged():
    result = git([
        "diff",
        "--cached",
        "--name-only",
        "--diff-filter=ACMRT" if not include_deleted
        else "--diff-filter=ACMRTD",
        "-z",
    ])

    return set(decode_paths(result.stdout))


def get_unstaged():
    result = git([
        "diff",
        "--name-only",
        "--diff-filter=ACMRT" if not include_deleted
        else "--diff-filter=ACMRTD",
        "-z",
    ])

    return set(decode_paths(result.stdout))


def get_untracked():
    result = git([
        "ls-files",
        "--others",
        "--exclude-standard",
        "-z",
    ])

    return set(decode_paths(result.stdout))


def get_all_from_head():
    """
    Compare HEAD with the working tree, including staged and unstaged changes.
    Untracked files are added separately.
    """

    result = git([
        "diff",
        "HEAD",
        "--name-only",
        "--diff-filter=ACMRT" if not include_deleted
        else "--diff-filter=ACMRTD",
        "-z",
    ])

    return set(decode_paths(result.stdout)) | get_untracked()


def get_status_records():
    result = git([
        "status",
        "--porcelain=v1",
        "-z",
        "--untracked-files=all",
    ])

    records = []
    data = result.stdout
    index = 0

    while index < len(data):
        end = data.find(b"\0", index)

        if end < 0:
            fail("Malformed Git status output.")

        record = data[index:end]
        index = end + 1

        if len(record) < 4:
            fail("Malformed Git status record.")

        status_code = os.fsdecode(record[:2])
        raw_path = record[3:]

        # Rename and copy records contain a second NUL-delimited path.
        if "R" in status_code or "C" in status_code:
            second_end = data.find(b"\0", index)

            if second_end < 0:
                fail("Malformed rename/copy status record.")

            index = second_end + 1

        path = normalize_path(os.fsdecode(raw_path))

        if not include_deleted and "D" in status_code:
            continue

        records.append((status_code, path))

    return records


def get_base_comparison():
    if not base_reference:
        fail(
            "MEDORBITS_CHANGED_BASE is required for base comparison."
        )

    verify = git([
        "rev-parse",
        "--verify",
        base_reference + "^{commit}",
    ])

    verified_base = verify.stdout.decode("ascii").strip()

    result = git([
        "diff",
        "--name-only",
        "--diff-filter=ACMRT" if not include_deleted
        else "--diff-filter=ACMRTD",
        "-z",
        verified_base,
        "--",
    ])

    return set(decode_paths(result.stdout))


def absolute_path(path):
    candidate = (root / pathlib.PurePosixPath(path)).absolute()

    try:
        candidate.relative_to(root)
    except ValueError:
        fail("Resolved path escapes repository.")

    return str(candidate)


def collect():
    if mode == "staged":
        return get_staged()

    if mode == "unstaged":
        return get_unstaged()

    if mode == "untracked":
        return get_untracked()

    if mode == "working":
        return get_staged() | get_unstaged() | get_untracked()

    if mode == "all":
        return get_all_from_head()

    if mode == "status":
        return get_status_records()

    if mode == "count":
        return get_staged() | get_unstaged() | get_untracked()

    fail("Unsupported mode.")


def emit_path(path):
    path = normalize_path(path)

    if path_format == "absolute":
        path = absolute_path(path)

    return os.fsencode(path)


def main():
    result = collect()

    if mode == "status":
        for status_code, path in sorted(result):
            output_path = emit_path(path)
            prefix = status_code.encode("ascii") + b" "

            if output_format == "null":
                sys.stdout.buffer.write(prefix + output_path + b"\0")
            else:
                sys.stdout.buffer.write(
                    prefix + output_path + b"\n"
                )

        return 0

    paths = sorted(result)

    if mode == "count":
        print(len(paths))
        return 0

    for path in paths:
        output_path = emit_path(path)

        if output_format == "null":
            sys.stdout.buffer.write(output_path + b"\0")
        else:
            # Newline output cannot safely represent filenames containing
            # embedded newline characters. NUL output is recommended.
            if b"\n" in output_path:
                fail(
                    "Filename contains a newline; use --null output."
                )

            sys.stdout.buffer.write(output_path + b"\n")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
