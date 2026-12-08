
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- STAGED FILE LINT VALIDATOR
# ==============================================================================
#
# File:
#   .husky/scripts/quality/lint.sh
#
# Purpose:
#   Run language-specific lint and syntax checks against staged Git content.
#
# Compatibility:
#   - POSIX sh
#   - Python 3.9+
#   - Git 2.30+
#   - Node.js 22+
#
# Supported checks:
#   JavaScript / TypeScript : ESLint
#   Python                  : Ruff
#   Shell                   : ShellCheck
#   YAML                    : yamllint
#   JSON                    : Python JSON parser
#
# Configuration:
#   MEDORBITS_LINT_VERBOSE=0|1
#   MEDORBITS_LINT_MAX_FILE_BYTES=20971520
#
# Security:
#   - Reads staged blobs directly from the Git index.
#   - Does not execute staged repository files.
#   - Does not modify working-tree files.
#   - Does not automatically stage changes.
#   - Handles unusual filenames using NUL-delimited Git output.
#   - Skips staged symbolic links and submodules.
#   - Rejects unresolved merge entries.
#
# Usage:
#   sh .husky/scripts/quality/lint.sh
#
# ==============================================================================

set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_LINT_VERBOSE="${MEDORBITS_LINT_VERBOSE:-0}"
MEDORBITS_LINT_MAX_FILE_BYTES="${MEDORBITS_LINT_MAX_FILE_BYTES:-20971520}"

case "$MEDORBITS_LINT_VERBOSE" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid MEDORBITS_LINT_VERBOSE." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_LINT_MAX_FILE_BYTES" in
    ""|*[!0-9]*)
        printf '%s\n' "[MedOrbits] ERROR: Invalid lint file-size limit." >&2
        exit 2
        ;;
esac

if [ "$MEDORBITS_LINT_MAX_FILE_BYTES" -lt 1024 ]; then
    printf '%s\n' "[MedOrbits] ERROR: Lint file-size limit is too small." >&2
    exit 2
fi

if ! command -v git >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Git is required." >&2
    exit 2
fi

if ! command -v python3 >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Python 3 is required." >&2
    exit 2
fi

# ------------------------------------------------------------------------------
# Resolve repository root
# ------------------------------------------------------------------------------

if ! MEDORBITS_LINT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_LINT_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

export MEDORBITS_LINT_ROOT
export MEDORBITS_LINT_VERBOSE
export MEDORBITS_LINT_MAX_FILE_BYTES

# ------------------------------------------------------------------------------
# Execute staged-content validator
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_LINT_ROOT" <<'PY'
import json
import os
import shutil
import subprocess
import sys

from pathlib import PurePosixPath


ROOT = os.path.realpath(sys.argv[1])

VERBOSE = os.environ.get("MEDORBITS_LINT_VERBOSE", "0") == "1"
MAX_FILE_BYTES = int(
    os.environ.get("MEDORBITS_LINT_MAX_FILE_BYTES", "20971520")
)

JS_EXTENSIONS = {
    ".js", ".jsx", ".ts", ".tsx",
    ".mjs", ".cjs", ".mts", ".cts",
}

PYTHON_EXTENSIONS = {".py"}

SHELL_EXTENSIONS = {".sh", ".bash"}

YAML_EXTENSIONS = {".yaml", ".yml"}


def log(message):
    print("[MedOrbits] " + message)


def debug(message):
    if VERBOSE:
        log("DEBUG: " + message)


def fail(message, code=2):
    print("[MedOrbits] ERROR: " + message, file=sys.stderr)
    raise SystemExit(code)


def git(arguments, input_data=None):
    try:
        result = subprocess.run(
            ["git", *arguments],
            cwd=ROOT,
            input=input_data,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
    except OSError:
        fail("Unable to execute Git.")

    if result.returncode != 0:
        fail("A Git operation failed.")

    return result.stdout


def find_tool(name):
    """
    Prefer repository-local executables, then PATH.
    """

    local_candidates = [
        os.path.join(ROOT, "node_modules", ".bin", name),
        os.path.join(ROOT, ".venv", "bin", name),
        os.path.join(ROOT, "venv", "bin", name),
    ]

    for candidate in local_candidates:
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return [candidate]

    executable = shutil.which(name)

    if executable:
        return [executable]

    return None


def staged_entries():
    """
    Read the Git index.

    Record format:
        mode SP object-id SP stage TAB path NUL
    """

    output = git(["ls-files", "--stage", "-z"])
    entries = {}

    for record in output.split(b"\0"):
        if not record:
            continue

        metadata, separator, raw_path = record.partition(b"\t")

        if not separator:
            fail("Unable to parse a Git index entry.")

        fields = metadata.split()

        if len(fields) != 3:
            fail("Invalid Git index metadata.")

        mode, object_id, stage = fields

        if stage != b"0":
            fail(
                "Unresolved merge conflicts exist. "
                "Resolve them before linting."
            )

        entries[raw_path] = (
            mode.decode("ascii"),
            object_id.decode("ascii"),
        )

    return entries


def staged_changed_paths():
    output = git([
        "diff",
        "--cached",
        "--name-only",
        "--diff-filter=ACMRT",
        "-z",
    ])

    return [
        path
        for path in output.split(b"\0")
        if path
    ]


def normalize_path(raw_path):
    path = os.fsdecode(raw_path)

    if not path or path.startswith("/") or "\x00" in path:
        fail("An invalid staged path was encountered.")

    parts = PurePosixPath(path).parts

    if ".." in parts:
        fail("A staged path escapes the repository.")

    return path


def get_staged_blob(object_id):
    return git(["cat-file", "blob", object_id])


def get_file_type(path):
    suffix = PurePosixPath(path).suffix.lower()

    if suffix in JS_EXTENSIONS:
        return "eslint"

    if suffix in PYTHON_EXTENSIONS:
        return "ruff"

    if suffix in SHELL_EXTENSIONS:
        return "shellcheck"

    if suffix in YAML_EXTENSIONS:
        return "yamllint"

    if suffix == ".json":
        return "json"

    return None


def locate_tools(required):
    tool_names = {
        "eslint": "eslint",
        "ruff": "ruff",
        "shellcheck": "shellcheck",
        "yamllint": "yamllint",
    }

    tools = {}

    for name in required:
        if name == "json":
            continue

        executable = find_tool(tool_names[name])

        if executable is None:
            install_hints = {
                "eslint": "npm install --save-dev eslint",
                "ruff": "python3 -m pip install ruff",
                "shellcheck": "Install ShellCheck using your OS package manager.",
                "yamllint": "python3 -m pip install yamllint",
            }

            fail(
                "Required linter is missing: "
                + tool_names[name]
                + ". "
                + install_hints[name]
            )

        tools[name] = executable

    return tools


def run_linter(command, content, path):
    """
    Pass staged source through stdin.

    Linter diagnostics are retained because they are needed to identify
    syntax and quality issues.
    """

    try:
        result = subprocess.run(
            command,
            cwd=ROOT,
            input=content,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
    except OSError:
        fail("Unable to start a required linter.")

    if result.stdout:
        sys.stdout.buffer.write(result.stdout)

    if result.stderr:
        sys.stderr.buffer.write(result.stderr)

    if result.returncode != 0:
        print(
            "[MedOrbits] LINT FAILED: " + repr(path),
            file=sys.stderr,
        )
        return False

    debug("Passed: " + repr(path))
    return True


def lint_eslint(tool, path, content):
    command = [
        *tool,
        "--stdin",
        "--stdin-filename",
        path,
    ]

    return run_linter(command, content, path)


def lint_python(tool, path, content):
    command = [
        *tool,
        "check",
        "--stdin-filename",
        path,
        "-",
    ]

    return run_linter(command, content, path)


def lint_shell(tool, path, content):
    suffix = PurePosixPath(path).suffix.lower()

    shell = "bash" if suffix == ".bash" else "sh"

    command = [
        *tool,
        "-s",
        shell,
        "-",
    ]

    return run_linter(command, content, path)


def lint_yaml(tool, path, content):
    command = [
        *tool,
        "--strict",
        "-",
    ]

    return run_linter(command, content, path)


def lint_json(path, content):
    try:
        json.loads(content)
    except (ValueError, UnicodeDecodeError) as exc:
        print(
            "[MedOrbits] JSON INVALID: "
            + repr(path)
            + ": "
            + str(exc),
            file=sys.stderr,
        )
        return False

    debug("Valid JSON: " + repr(path))
    return True


def main():
    log("Staged-file lint validation started.")

    entries = staged_entries()
    changed_paths = staged_changed_paths()

    if not changed_paths:
        log("No staged changes to lint.")
        return 0

    candidates = []
    required_tools = set()

    for raw_path in changed_paths:
        entry = entries.get(raw_path)

        # Deleted files are not present in the current index.
        if entry is None:
            continue

        mode, object_id = entry

        # Only regular staged files are linted.
        # Symlinks and submodules are deliberately excluded.
        if mode not in {"100644", "100755"}:
            debug("Skipping non-regular staged entry.")
            continue

        path = normalize_path(raw_path)
        file_type = get_file_type(path)

        if file_type is None:
            continue

        if not object_id or len(object_id) not in {40, 64}:
            fail("Invalid staged Git object identifier.")

        candidates.append((
            raw_path,
            path,
            object_id,
            file_type,
        ))

        required_tools.add(file_type)

    if not candidates:
        log("No supported staged files require linting.")
        return 0

    tools = locate_tools(required_tools)

    passed = 0
    failed = 0
    skipped = 0

    for raw_path, path, object_id, file_type in candidates:
        content = get_staged_blob(object_id)

        if len(content) > MAX_FILE_BYTES:
            print(
                "[MedOrbits] SKIPPED: "
                + repr(path)
                + " (exceeds configured file-size limit)",
                file=sys.stderr,
            )
            skipped += 1
            continue

        # Binary files should not be sent to text linters.
        if b"\0" in content:
            debug("Skipping binary content: " + repr(path))
            skipped += 1
            continue

        if file_type == "eslint":
            success = lint_eslint(
                tools["eslint"],
                path,
                content,
            )

        elif file_type == "ruff":
            success = lint_python(
                tools["ruff"],
                path,
                content,
            )

        elif file_type == "shellcheck":
            success = lint_shell(
                tools["shellcheck"],
                path,
                content,
            )

        elif file_type == "yamllint":
            success = lint_yaml(
                tools["yamllint"],
                path,
                content,
            )

        elif file_type == "json":
            success = lint_json(path, content)

        else:
            fail("Unexpected linter selection.")

        if success:
            passed += 1
        else:
            failed += 1

    print()
    log("Lint validation summary:")
    log("Passed: " + str(passed))
    log("Failed: " + str(failed))
    log("Skipped: " + str(skipped))

    if failed:
        log("Lint validation failed.")
        return 1

    log("Lint validation completed successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
