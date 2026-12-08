
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- PYTHON QUALITY VALIDATOR
# ==============================================================================
#
# File:
#   .husky/scripts/quality/python-check.sh
#
# Purpose:
#   Validate staged Python files for syntax, lint and formatting issues.
#
# Compatibility:
#   - POSIX sh
#   - Python 3.9+
#   - Git 2.30+
#   - Ruff
#
# Checks:
#   1. Python source encoding and syntax
#   2. Ruff lint rules
#   3. Ruff formatting
#   4. Staged Git index consistency
#
# Configuration:
#   MEDORBITS_PYTHON_VERBOSE=0|1
#   MEDORBITS_PYTHON_MAX_FILE_BYTES=5242880
#   MEDORBITS_PYTHON_SKIP_FORMAT=0|1
#
# Security:
#   - Reads source from staged Git blobs.
#   - Does not execute staged Python modules.
#   - Does not write bytecode files.
#   - Does not modify working-tree files.
#   - Does not automatically install dependencies.
#   - Uses NUL-delimited Git path processing.
#
# Usage:
#   sh .husky/scripts/quality/python-check.sh
#
# ==============================================================================

set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_PYTHON_VERBOSE="${MEDORBITS_PYTHON_VERBOSE:-0}"
MEDORBITS_PYTHON_MAX_FILE_BYTES="${MEDORBITS_PYTHON_MAX_FILE_BYTES:-5242880}"
MEDORBITS_PYTHON_SKIP_FORMAT="${MEDORBITS_PYTHON_SKIP_FORMAT:-0}"

case "$MEDORBITS_PYTHON_VERBOSE" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid MEDORBITS_PYTHON_VERBOSE." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_PYTHON_SKIP_FORMAT" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid MEDORBITS_PYTHON_SKIP_FORMAT." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_PYTHON_MAX_FILE_BYTES" in
    ""|*[!0-9]*)
        printf '%s\n' "[MedOrbits] ERROR: Invalid Python file-size limit." >&2
        exit 2
        ;;
esac

if [ "$MEDORBITS_PYTHON_MAX_FILE_BYTES" -lt 1024 ]; then
    printf '%s\n' "[MedOrbits] ERROR: Python file-size limit is too small." >&2
    exit 2
fi

# ------------------------------------------------------------------------------
# Dependencies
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
# Repository root
# ------------------------------------------------------------------------------

if ! MEDORBITS_PYTHON_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_PYTHON_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

export MEDORBITS_PYTHON_ROOT
export MEDORBITS_PYTHON_VERBOSE
export MEDORBITS_PYTHON_MAX_FILE_BYTES
export MEDORBITS_PYTHON_SKIP_FORMAT

# ------------------------------------------------------------------------------
# Execute Python validator
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_PYTHON_ROOT" <<'PY'
import ast
import io
import os
import shutil
import subprocess
import sys
import tokenize

from pathlib import PurePosixPath


ROOT = os.path.realpath(sys.argv[1])

VERBOSE = os.environ.get("MEDORBITS_PYTHON_VERBOSE", "0") == "1"
MAX_FILE_BYTES = int(
    os.environ.get("MEDORBITS_PYTHON_MAX_FILE_BYTES", "5242880")
)
SKIP_FORMAT = (
    os.environ.get("MEDORBITS_PYTHON_SKIP_FORMAT", "0") == "1"
)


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


def find_ruff():
    candidates = [
        os.path.join(ROOT, ".venv", "bin", "ruff"),
        os.path.join(ROOT, "venv", "bin", "ruff"),
    ]

    for candidate in candidates:
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return [candidate]

    local_ruff = os.path.join(ROOT, "node_modules", ".bin", "ruff")

    if os.path.isfile(local_ruff) and os.access(local_ruff, os.X_OK):
        return [local_ruff]

    executable = shutil.which("ruff")

    if executable:
        return [executable]

    return None


def get_staged_entries():
    """
    Return stage-zero entries from the Git index.

    Git output:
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
                "Unresolved Git merge entries exist. "
                "Resolve conflicts before running Python checks."
            )

        entries[raw_path] = (
            mode.decode("ascii"),
            object_id.decode("ascii"),
        )

    return entries


def get_changed_paths():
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

    if (
        not path
        or path.startswith("/")
        or "\x00" in path
    ):
        fail("Invalid staged file path.")

    if ".." in PurePosixPath(path).parts:
        fail("Staged file path escapes the repository.")

    return path


def get_staged_blob(object_id):
    return git(["cat-file", "blob", object_id])


def decode_python_source(content, path):
    """
    Respect Python source encoding declarations using PEP 263.
    """

    try:
        encoding, _ = tokenize.detect_encoding(
            io.BytesIO(content).readline
        )

        return content.decode(encoding)

    except (SyntaxError, UnicodeDecodeError, LookupError) as exc:
        print(
            "[MedOrbits] ENCODING ERROR: "
            + repr(path)
            + ": "
            + str(exc),
            file=sys.stderr,
        )
        return None


def check_syntax(source, path):
    try:
        # compile() validates syntax without writing .pyc files.
        compile(
            source,
            path,
            "exec",
            flags=0,
            dont_inherit=True,
            optimize=0,
        )
    except (SyntaxError, ValueError, TypeError) as exc:
        print(
            "[MedOrbits] SYNTAX ERROR: "
            + repr(path)
            + ": "
            + str(exc),
            file=sys.stderr,
        )
        return False

    return True


def run_ruff(command, content, path):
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
        fail("Unable to execute Ruff.")

    if result.stdout:
        sys.stdout.buffer.write(result.stdout)

    if result.stderr:
        sys.stderr.buffer.write(result.stderr)

    if result.returncode != 0:
        print(
            "[MedOrbits] RUFF CHECK FAILED: " + repr(path),
            file=sys.stderr,
        )
        return False

    debug("Ruff check passed: " + repr(path))
    return True


def check_lint(ruff, path, content):
    command = [
        *ruff,
        "check",
        "--stdin-filename",
        path,
        "-",
    ]

    return run_ruff(command, content, path)


def check_format(ruff, path, content):
    command = [
        *ruff,
        "format",
        "--check",
        "--stdin-filename",
        path,
        "-",
    ]

    return run_ruff(command, content, path)


def main():
    log("Python quality validation started.")

    entries = get_staged_entries()
    changed_paths = get_changed_paths()

    if not changed_paths:
        log("No staged changes to validate.")
        return 0

    candidates = []

    for raw_path in changed_paths:
        entry = entries.get(raw_path)

        if entry is None:
            continue

        mode, object_id = entry

        # Ignore symlinks and Git submodules.
        if mode not in {"100644", "100755"}:
            debug("Skipping non-regular staged entry.")
            continue

        path = normalize_path(raw_path)

        if PurePosixPath(path).suffix.lower() != ".py":
            continue

        if not object_id or len(object_id) not in {40, 64}:
            fail("Invalid staged Git object identifier.")

        candidates.append((path, object_id))

    if not candidates:
        log("No staged Python files require validation.")
        return 0

    ruff = find_ruff()

    if ruff is None:
        fail(
            "Ruff is required for staged Python validation. "
            "Install it with: python3 -m pip install ruff"
        )

    passed = 0
    failed = 0

    for path, object_id in candidates:
        debug("Checking " + repr(path))

        content = get_staged_blob(object_id)

        if len(content) > MAX_FILE_BYTES:
            print(
                "[MedOrbits] FILE TOO LARGE: "
                + repr(path),
                file=sys.stderr,
            )
            failed += 1
            continue

        if b"\0" in content:
            print(
                "[MedOrbits] INVALID PYTHON SOURCE: "
                + repr(path)
                + " (binary content detected)",
                file=sys.stderr,
            )
            failed += 1
            continue

        source = decode_python_source(content, path)

        if source is None:
            failed += 1
            continue

        syntax_ok = check_syntax(source, path)

        if not syntax_ok:
            failed += 1
            continue

        lint_ok = check_lint(ruff, path, content)

        format_ok = True

        if not SKIP_FORMAT:
            format_ok = check_format(ruff, path, content)

        if syntax_ok and lint_ok and format_ok:
            passed += 1
        else:
            failed += 1

    print()
    log("Python quality summary:")
    log("Files checked: " + str(len(candidates)))
    log("Passed: " + str(passed))
    log("Failed: " + str(failed))

    if failed:
        log("Python quality validation failed.")
        return 1

    log("All staged Python files passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
