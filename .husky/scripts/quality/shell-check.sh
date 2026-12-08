
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- SHELL SCRIPT QUALITY VALIDATOR
# ==============================================================================
#
# File:
#   .husky/scripts/quality/shell-check.sh
#
# Purpose:
#   Validate staged shell scripts for syntax, portability and common errors.
#
# Compatibility:
#   - POSIX sh
#   - Python 3.9+
#   - Git 2.30+
#   - ShellCheck 0.9+
#
# Checks:
#   1. Staged shell source identification
#   2. POSIX sh syntax validation
#   3. Bash syntax validation where applicable
#   4. ShellCheck static analysis
#   5. Shebang validation for extensionless Husky hooks
#   6. Staged executable permission validation
#
# Configuration:
#   MEDORBITS_SHELL_VERBOSE=0|1
#   MEDORBITS_SHELL_MAX_FILE_BYTES=5242880
#   MEDORBITS_SHELLCHECK_REQUIRED=1|0
#
# Security:
#   - Reads staged Git blobs directly.
#   - Does not execute staged scripts.
#   - Does not modify working-tree files.
#   - Does not change file permissions.
#   - Handles filenames containing spaces and newlines.
#   - Skips symlinks and submodules.
#   - Rejects unresolved Git index entries.
#
# Usage:
#   sh .husky/scripts/quality/shell-check.sh
#
# ==============================================================================

set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_SHELL_VERBOSE="${MEDORBITS_SHELL_VERBOSE:-0}"
MEDORBITS_SHELL_MAX_FILE_BYTES="${MEDORBITS_SHELL_MAX_FILE_BYTES:-5242880}"
MEDORBITS_SHELLCHECK_REQUIRED="${MEDORBITS_SHELLCHECK_REQUIRED:-1}"

case "$MEDORBITS_SHELL_VERBOSE" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid MEDORBITS_SHELL_VERBOSE." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_SHELLCHECK_REQUIRED" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid MEDORBITS_SHELLCHECK_REQUIRED." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_SHELL_MAX_FILE_BYTES" in
    ""|*[!0-9]*)
        printf '%s\n' "[MedOrbits] ERROR: Invalid shell file-size limit." >&2
        exit 2
        ;;
esac

if [ "$MEDORBITS_SHELL_MAX_FILE_BYTES" -lt 1024 ]; then
    printf '%s\n' "[MedOrbits] ERROR: Shell file-size limit is too small." >&2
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

if ! command -v sh >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: POSIX sh is required." >&2
    exit 2
fi

# ------------------------------------------------------------------------------
# Repository root
# ------------------------------------------------------------------------------

if ! MEDORBITS_SHELL_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_SHELL_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

export MEDORBITS_SHELL_ROOT
export MEDORBITS_SHELL_VERBOSE
export MEDORBITS_SHELL_MAX_FILE_BYTES
export MEDORBITS_SHELLCHECK_REQUIRED

# ------------------------------------------------------------------------------
# Execute staged-content validator
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_SHELL_ROOT" <<'PY'
import os
import shutil
import subprocess
import sys

from pathlib import PurePosixPath


ROOT = os.path.realpath(sys.argv[1])

VERBOSE = os.environ.get("MEDORBITS_SHELL_VERBOSE", "0") == "1"
MAX_FILE_BYTES = int(
    os.environ.get("MEDORBITS_SHELL_MAX_FILE_BYTES", "5242880")
)
SHELLCHECK_REQUIRED = (
    os.environ.get("MEDORBITS_SHELLCHECK_REQUIRED", "1") == "1"
)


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
            stderr=subprocess.PIPE,
            check=False,
        )
    except OSError:
        fail("Unable to execute Git.")

    if result.returncode != 0:
        fail("A Git operation failed.")

    return result.stdout


def find_executable(name):
    return shutil.which(name)


def staged_entries():
    """
    Return stage-zero Git index entries.

    Format:
        mode SP object-id SP stage TAB path NUL
    """

    output = run_git(["ls-files", "--stage", "-z"])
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
                "Resolve them before shell validation."
            )

        entries[raw_path] = (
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

    return [
        path
        for path in output.split(b"\0")
        if path
    ]


def normalize_path(raw_path):
    path = os.fsdecode(raw_path)

    if not path or path.startswith("/") or "\x00" in path:
        fail("Invalid staged path encountered.")

    if ".." in PurePosixPath(path).parts:
        fail("Staged path escapes the repository.")

    return path


def staged_blob(object_id):
    return run_git(["cat-file", "blob", object_id])


def shell_kind(path, content):
    """
    Identify shell scripts using extension and shebang.

    Extensionless files are included only under .husky/.
    """

    suffix = PurePosixPath(path).suffix.lower()

    if suffix in {".sh", ".bash"}:
        if suffix == ".bash":
            return "bash"

        first_line = content.splitlines()[0] if content.splitlines() else b""

        if b"bash" in first_line.lower():
            return "bash"

        return "sh"

    if suffix:
        return None

    if not path.startswith(".husky/"):
        return None

    first_line = content.splitlines()[0] if content.splitlines() else b""

    if not first_line.startswith(b"#!"):
        return None

    lowered = first_line.lower()

    if b"bash" in lowered:
        return "bash"

    if b"/sh" in lowered or b"env sh" in lowered:
        return "sh"

    return None


def validate_shebang(path, content, kind):
    """
    Extensionless Husky hooks must declare an interpreter.

    .sh and .bash files may be invoked explicitly by an interpreter,
    so the shebang is not mandatory for those extensions.
    """

    suffix = PurePosixPath(path).suffix.lower()

    if suffix:
        return True

    first_line = content.splitlines()[0] if content.splitlines() else b""

    if not first_line.startswith(b"#!"):
        print(
            "[MedOrbits] SHEBANG ERROR: "
            + repr(path)
            + " (extensionless hook requires a shebang)",
            file=sys.stderr,
        )
        return False

    if kind == "bash" and b"bash" not in first_line.lower():
        print(
            "[MedOrbits] SHEBANG ERROR: "
            + repr(path)
            + " (Bash script must declare Bash)",
            file=sys.stderr,
        )
        return False

    return True


def validate_executable_mode(path, mode):
    """
    Husky root hook files must be executable in the Git index.
    Supporting library scripts are not required to be executable.
    """

    parts = PurePosixPath(path).parts

    if len(parts) == 2 and parts[0] == ".husky":
        if mode != "100755":
            print(
                "[MedOrbits] PERMISSION ERROR: "
                + repr(path)
                + " (Husky hook must have executable Git mode 100755)",
                file=sys.stderr,
            )
            return False

    return True


def run_syntax_check(interpreter, content, path):
    command = [interpreter, "-n"]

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
        fail("Unable to execute shell syntax checker: " + interpreter)

    if result.returncode != 0:
        if result.stderr:
            sys.stderr.buffer.write(result.stderr)

        print(
            "[MedOrbits] SYNTAX ERROR: " + repr(path),
            file=sys.stderr,
        )
        return False

    debug("Syntax passed: " + repr(path))
    return True


def run_shellcheck(executable, kind, content, path):
    command = [
        executable,
        "--shell=" + kind,
        "--external-sources",
        "-",
    ]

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
        fail("Unable to execute ShellCheck.")

    if result.stdout:
        sys.stdout.buffer.write(result.stdout)

    if result.stderr:
        sys.stderr.buffer.write(result.stderr)

    if result.returncode != 0:
        print(
            "[MedOrbits] SHELLCHECK FAILED: " + repr(path),
            file=sys.stderr,
        )
        return False

    debug("ShellCheck passed: " + repr(path))
    return True


def main():
    log("Shell quality validation started.")

    entries = staged_entries()
    changed_paths = staged_changed_paths()

    if not changed_paths:
        log("No staged changes to validate.")
        return 0

    candidates = []
    shell_kinds = set()

    for raw_path in changed_paths:
        entry = entries.get(raw_path)

        if entry is None:
            continue

        mode, object_id = entry

        # Do not lint symlinks or Git submodules.
        if mode not in {"100644", "100755"}:
            debug("Skipping non-regular staged entry.")
            continue

        path = normalize_path(raw_path)
        content = staged_blob(object_id)

        kind = shell_kind(path, content)

        if kind is None:
            continue

        if len(content) > MAX_FILE_BYTES:
            print(
                "[MedOrbits] FILE TOO LARGE: " + repr(path),
                file=sys.stderr,
            )
            return 1

        if b"\0" in content:
            print(
                "[MedOrbits] INVALID SHELL SOURCE: "
                + repr(path)
                + " (binary content detected)",
                file=sys.stderr,
            )
            return 1

        if not validate_shebang(path, content, kind):
            return 1

        if not validate_executable_mode(path, mode):
            return 1

        candidates.append((path, content, kind))
        shell_kinds.add(kind)

    if not candidates:
        log("No staged shell scripts require validation.")
        return 0

    shellcheck = find_executable("shellcheck")

    if shellcheck is None and SHELLCHECK_REQUIRED:
        fail(
            "ShellCheck is required. Install it using your operating "
            "system package manager, then retry."
        )

    if shellcheck is None:
        log("WARNING: ShellCheck is unavailable; static analysis is skipped.")

    passed = 0
    failed = 0

    for path, content, kind in candidates:
        debug("Checking " + repr(path) + " as " + kind)

        interpreter = "bash" if kind == "bash" else "sh"

        syntax_ok = run_syntax_check(
            interpreter,
            content,
            path,
        )

        shellcheck_ok = True

        if shellcheck is not None:
            shellcheck_ok = run_shellcheck(
                shellcheck,
                kind,
                content,
                path,
            )

        if syntax_ok and shellcheck_ok:
            passed += 1
        else:
            failed += 1

    print()
    log("Shell quality summary:")
    log("Files checked: " + str(len(candidates)))
    log("Passed: " + str(passed))
    log("Failed: " + str(failed))

    if failed:
        log("Shell quality validation failed.")
        return 1

    log("All staged shell scripts passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
