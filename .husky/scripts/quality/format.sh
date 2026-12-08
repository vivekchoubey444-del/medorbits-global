
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- STAGED FILE FORMAT VALIDATOR
# ==============================================================================
#
# File:
#   .husky/scripts/quality/format.sh
#
# Purpose:
#   Validate and optionally format staged repository files.
#
# Compatibility:
#   - POSIX sh
#   - Python 3
#   - Git 2.30+
#   - Node.js 22+
#
# Supported formatters:
#   - Prettier: JavaScript, TypeScript, JSON, YAML, CSS, HTML, Markdown, etc.
#   - Ruff: Python
#   - shfmt: Shell scripts
#
# Modes:
#   check: Validate formatting without changing the Git index.
#   write: Format staged content and update only the Git index.
#
# Configuration:
#   MEDORBITS_FORMAT_MODE=check|write
#   MEDORBITS_FORMAT_VERBOSE=0|1
#
# Security:
#   - Reads staged blobs directly from the Git index.
#   - Does not execute repository files.
#   - Does not stage unrelated working-tree changes.
#   - Does not follow staged symbolic links.
#   - Does not print source contents or formatter diagnostics.
#   - Handles filenames containing spaces, tabs and newlines.
#
# Usage:
#   sh .husky/scripts/quality/format.sh
#
# Write mode:
#   MEDORBITS_FORMAT_MODE=write sh .husky/scripts/quality/format.sh
#
# ==============================================================================

set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_FORMAT_MODE="${MEDORBITS_FORMAT_MODE:-check}"
MEDORBITS_FORMAT_VERBOSE="${MEDORBITS_FORMAT_VERBOSE:-0}"

case "$MEDORBITS_FORMAT_MODE" in
    check|write)
        ;;
    *)
        printf '%s\n' \
            "[MedOrbits] ERROR: MEDORBITS_FORMAT_MODE must be check or write." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_FORMAT_VERBOSE" in
    0|1)
        ;;
    *)
        printf '%s\n' \
            "[MedOrbits] ERROR: MEDORBITS_FORMAT_VERBOSE must be 0 or 1." >&2
        exit 2
        ;;
esac

# ------------------------------------------------------------------------------
# Dependency validation
# ------------------------------------------------------------------------------

if ! command -v git >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Git is required." >&2
    exit 2
fi

if ! command -v python3 >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Python 3 is required." >&2
    exit 2
fi

# ------------------------------------------------------------------------------
# Repository resolution
# ------------------------------------------------------------------------------

if ! MEDORBITS_FORMAT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_FORMAT_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

export MEDORBITS_FORMAT_MODE
export MEDORBITS_FORMAT_VERBOSE
export MEDORBITS_FORMAT_ROOT

# ------------------------------------------------------------------------------
# Python staged-content formatter
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_FORMAT_ROOT" <<'PY'
import os
import shutil
import subprocess
import sys
from pathlib import PurePosixPath


ROOT = os.path.realpath(sys.argv[1])
MODE = os.environ.get("MEDORBITS_FORMAT_MODE", "check")
VERBOSE = os.environ.get("MEDORBITS_FORMAT_VERBOSE", "0") == "1"

MAX_FILE_BYTES = 5 * 1024 * 1024

PRETTIER_EXTENSIONS = {
    ".js", ".jsx", ".ts", ".tsx",
    ".mjs", ".cjs", ".mts", ".cts",
    ".json", ".jsonc",
    ".yaml", ".yml",
    ".css", ".scss", ".less",
    ".html", ".htm",
    ".md", ".mdx",
    ".graphql", ".gql",
    ".vue", ".svelte",
}

PYTHON_EXTENSIONS = {".py"}
SHELL_EXTENSIONS = {".sh", ".bash"}


def log(message):
    print("[MedOrbits] " + message)


def debug(message):
    if VERBOSE:
        log("DEBUG: " + message)


def fail(message, code=2):
    print("[MedOrbits] ERROR: " + message, file=sys.stderr)
    raise SystemExit(code)


def run_git(arguments, input_data=None):
    try:
        result = subprocess.run(
            ["git", *arguments],
            cwd=ROOT,
            input=input_data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    except OSError:
        fail("Unable to execute Git.")

    if result.returncode != 0:
        fail("A Git operation failed.")

    return result.stdout


def find_tool(name):
    local_tool = os.path.join(
        ROOT,
        "node_modules",
        ".bin",
        name,
    )

    if os.path.isfile(local_tool) and os.access(local_tool, os.X_OK):
        return [local_tool]

    discovered = shutil.which(name)

    if discovered:
        return [discovered]

    return None


def relative_path(raw_path):
    path = os.fsdecode(raw_path)

    # Git paths are repository-relative POSIX paths.
    if (
        not path
        or path.startswith("/")
        or "\x00" in path
        or "\\" in path
    ):
        fail("An invalid staged path was encountered.")

    parts = PurePosixPath(path).parts

    if ".." in parts:
        fail("A staged path escapes the repository.")

    return path


def staged_entries():
    """
    Return stage-zero Git index entries.

    Format from git ls-files --stage -z:
        mode SP object-id SP stage TAB path NUL
    """

    output = run_git(["ls-files", "--stage", "-z"])
    entries = {}

    for record in output.split(b"\0"):
        if not record:
            continue

        metadata, separator, path = record.partition(b"\t")

        if not separator:
            fail("Unable to parse a Git index entry.")

        fields = metadata.split()

        if len(fields) != 3:
            fail("Invalid Git index metadata.")

        mode, object_id, stage = fields

        if stage != b"0":
            fail("Unmerged index entries must be resolved before formatting.")

        entries[path] = (
            mode.decode("ascii"),
            object_id.decode("ascii"),
        )

    return entries


def staged_changed_paths():
    output = run_git([
        "diff",
        "--cached",
        "--name-only",
        "--diff-filter=ACMRT",
        "-z",
    ])

    return [path for path in output.split(b"\0") if path]


def formatter_for(path, tools):
    suffix = PurePosixPath(path).suffix.lower()

    if suffix in PRETTIER_EXTENSIONS:
        return "prettier", tools.get("prettier")

    if suffix in PYTHON_EXTENSIONS:
        return "ruff", tools.get("ruff")

    if suffix in SHELL_EXTENSIONS:
        return "shfmt", tools.get("shfmt")

    return None, None


def format_content(kind, tool, path, content):
    if kind == "prettier":
        command = [
            *tool,
            "--stdin-filepath",
            path,
        ]

    elif kind == "ruff":
        command = [
            *tool,
            "format",
            "--stdin-filename",
            path,
            "-",
        ]

    elif kind == "shfmt":
        command = [
            *tool,
            "-filename",
            path,
        ]

    else:
        fail("Unsupported formatter selection.")

    try:
        result = subprocess.run(
            command,
            cwd=ROOT,
            input=content,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    except OSError:
        fail("Unable to execute a configured formatter.")

    if result.returncode != 0:
        fail(
            "Formatting failed for "
            + repr(path)
            + " using "
            + kind
            + ". Check the formatter configuration."
        )

    return result.stdout


def get_staged_content(object_id):
    return run_git(["cat-file", "blob", object_id])


def prepare_tools(required):
    tools = {
        "prettier": find_tool("prettier"),
        "ruff": find_tool("ruff"),
        "shfmt": find_tool("shfmt"),
    }

    missing = sorted({
        name
        for name in required
        if tools.get(name) is None
    })

    if missing:
        for name in missing:
            if name == "prettier":
                hint = "Install project dependency: npm install --save-dev prettier"
            elif name == "ruff":
                hint = "Install Ruff: python3 -m pip install ruff"
            else:
                hint = "Install shfmt using your operating system package manager."

            print(
                "[MedOrbits] ERROR: Required formatter missing: "
                + name
                + ". "
                + hint,
                file=sys.stderr,
            )

        raise SystemExit(2)

    return tools


def main():
    if MODE not in {"check", "write"}:
        fail("Invalid formatting mode.")

    log("Staged-file formatting started.")
    debug("Mode: " + MODE)

    entries = staged_entries()
    changed = staged_changed_paths()

    if not changed:
        log("No staged files require formatting.")
        return 0

    candidates = []
    required_tools = set()

    for raw_path in changed:
        entry = entries.get(raw_path)

        # Deleted paths are absent from the current index.
        if entry is None:
            continue

        mode, object_id = entry

        # Ignore symlinks and submodules.
        if mode != "100644" and mode != "100755":
            debug("Skipping non-regular staged entry.")
            continue

        path = relative_path(raw_path)
        kind, _ = formatter_for(path, {})

        if kind is None:
            continue

        if not object_id or len(object_id) not in (40, 64):
            fail("Invalid staged object identifier.")

        candidates.append((raw_path, path, mode, object_id, kind))
        required_tools.add(kind)

    if not candidates:
        log("No supported staged files require formatting.")
        return 0

    tools = prepare_tools(required_tools)

    formatted_changes = []
    formatting_errors = []

    for raw_path, path, mode, object_id, kind in candidates:
        original = get_staged_content(object_id)

        if len(original) > MAX_FILE_BYTES:
            formatting_errors.append(path + " (file exceeds 5 MiB limit)")
            continue

        # Do not send binary content to text formatters.
        if b"\0" in original:
            debug("Skipping binary content: " + repr(path))
            continue

        formatted = format_content(
            kind,
            tools[kind],
            path,
            original,
        )

        if formatted == original:
            debug("Formatting valid: " + repr(path))
            continue

        if MODE == "check":
            formatting_errors.append(path)
            continue

        formatted_changes.append((
            raw_path,
            mode,
            formatted,
        ))

    if formatting_errors:
        for path in formatting_errors:
            print(
                "[MedOrbits] FORMAT REQUIRED: " + repr(path),
                file=sys.stderr,
            )

        print(
            "[MedOrbits] Run with "
            "MEDORBITS_FORMAT_MODE=write to format staged content.",
            file=sys.stderr,
        )

        return 1

    if MODE == "write" and formatted_changes:
        index_records = []

        for raw_path, mode, formatted in formatted_changes:
            object_id = run_git(
                ["hash-object", "-w", "--stdin"],
                input_data=formatted,
            ).strip()

            if not object_id:
                fail("Unable to create a formatted Git object.")

            record = (
                mode.encode("ascii")
                + b" "
                + object_id
                + b"\t"
                + raw_path
                + b"\0"
            )

            index_records.append(record)

        # Update only the index entries. Working-tree files are not staged
        # wholesale, so unrelated unstaged edits remain untouched.
        run_git(
            ["update-index", "-z", "--index-info"],
            input_data=b"".join(index_records),
        )

        log(
            "Updated "
            + str(len(formatted_changes))
            + " staged file(s)."
        )

        log("Working-tree files were not modified.")

    elif MODE == "check":
        log("All supported staged files passed formatting checks.")

    else:
        log("All supported staged files are already formatted.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
