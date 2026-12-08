
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- TYPE CHECKING VALIDATOR
# ==============================================================================
#
# File:
#   .husky/scripts/quality/typecheck.sh
#
# Purpose:
#   Run TypeScript and Python static type checking for changed source files.
#
# Requirements:
#   - POSIX sh
#   - Python 3.9+
#   - Git 2.30+
#   - TypeScript compiler (when TypeScript files are staged)
#   - mypy (when Python files are staged)
#
# Configuration:
#   MEDORBITS_TYPECHECK_VERBOSE=0|1
#   MEDORBITS_TYPESCRIPT_REQUIRED=0|1
#   MEDORBITS_PYTHON_REQUIRED=0|1
#
# Behavior:
#   - Detects changed files from the Git index.
#   - Runs TypeScript project checking with --noEmit.
#   - Runs mypy against changed Python files.
#   - Does not install dependencies.
#   - Does not modify source files.
#   - Does not generate TypeScript build output.
#
# IMPORTANT:
#   TypeScript and mypy read source files from the working tree.
#   They do not automatically type-check staged Git blob contents.
#   Stage and working-tree content should therefore be synchronized
#   before relying on this local check.
#
# Usage:
#   sh .husky/scripts/quality/typecheck.sh
#
# ==============================================================================

set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_TYPECHECK_VERBOSE="${MEDORBITS_TYPECHECK_VERBOSE:-0}"
MEDORBITS_TYPESCRIPT_REQUIRED="${MEDORBITS_TYPESCRIPT_REQUIRED:-1}"
MEDORBITS_PYTHON_REQUIRED="${MEDORBITS_PYTHON_REQUIRED:-1}"

for variable_name in \
    MEDORBITS_TYPECHECK_VERBOSE \
    MEDORBITS_TYPESCRIPT_REQUIRED \
    MEDORBITS_PYTHON_REQUIRED
do
    eval "variable_value=\${$variable_name}"

    case "$variable_value" in
        0|1) ;;
        *)
            printf '%s\n' \
                "[MedOrbits] ERROR: Invalid configuration: $variable_name" >&2
            exit 2
            ;;
    esac
done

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

if ! MEDORBITS_TYPECHECK_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_TYPECHECK_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

export MEDORBITS_TYPECHECK_ROOT
export MEDORBITS_TYPECHECK_VERBOSE
export MEDORBITS_TYPESCRIPT_REQUIRED
export MEDORBITS_PYTHON_REQUIRED

# ------------------------------------------------------------------------------
# Run validator
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_TYPECHECK_ROOT" <<'PY'
import os
import shutil
import subprocess
import sys

from pathlib import PurePosixPath


ROOT = os.path.realpath(sys.argv[1])

VERBOSE = os.environ.get("MEDORBITS_TYPECHECK_VERBOSE", "0") == "1"
TYPESCRIPT_REQUIRED = (
    os.environ.get("MEDORBITS_TYPESCRIPT_REQUIRED", "1") == "1"
)
PYTHON_REQUIRED = (
    os.environ.get("MEDORBITS_PYTHON_REQUIRED", "1") == "1"
)


def log(message):
    print("[MedOrbits] " + message)


def debug(message):
    if VERBOSE:
        log("DEBUG: " + message)


def fail(message, code=2):
    print("[MedOrbits] ERROR: " + message, file=sys.stderr)
    raise SystemExit(code)


def run_git(arguments):
    try:
        result = subprocess.run(
            ["git", *arguments],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
    except OSError:
        fail("Unable to execute Git.")

    if result.returncode != 0:
        fail("Git failed while inspecting staged changes.")

    return result.stdout


def get_staged_paths():
    """
    Retrieve added, copied, modified, renamed and type-changed paths.

    NUL-delimited output safely supports spaces and newlines in filenames.
    Deleted files are excluded because they cannot be type-checked.
    """

    output = run_git([
        "diff",
        "--cached",
        "--name-only",
        "--diff-filter=ACMRT",
        "-z",
    ])

    return [
        os.fsdecode(path)
        for path in output.split(b"\0")
        if path
    ]


def check_unmerged_entries():
    """
    Refuse to run when the Git index contains unresolved merge stages.
    """

    output = run_git(["ls-files", "--unmerged", "-z"])

    if output:
        fail(
            "Unresolved Git merge conflicts exist. "
            "Resolve them before type checking.",
            1,
        )


def validate_path(path):
    if not path or path.startswith("/"):
        fail("Invalid staged source path.")

    parts = PurePosixPath(path).parts

    if ".." in parts:
        fail("Staged source path escapes the repository.")

    absolute = os.path.realpath(os.path.join(ROOT, path))

    try:
        if os.path.commonpath([ROOT, absolute]) != ROOT:
            fail("Source path escapes the repository.")
    except ValueError:
        fail("Invalid source path.")

    if not os.path.isfile(absolute):
        debug("Skipping unavailable working-tree file: " + repr(path))
        return None

    return absolute


def find_typescript_compiler():
    """
    Prefer the project's locally installed TypeScript compiler.
    Fall back to a globally available tsc executable.
    """

    local_candidates = [
        os.path.join(ROOT, "node_modules", ".bin", "tsc"),
    ]

    for candidate in local_candidates:
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate

    return shutil.which("tsc")


def find_mypy():
    """
    Prefer the active Python environment's mypy executable.
    """

    return shutil.which("mypy")


def run_command(command, description):
    log(description)

    debug("Command: " + repr(command))

    try:
        result = subprocess.run(
            command,
            cwd=ROOT,
            check=False,
        )
    except OSError as error:
        print(
            "[MedOrbits] ERROR: Unable to start "
            + description
            + ": "
            + str(error),
            file=sys.stderr,
        )
        return False

    if result.returncode != 0:
        log(description + " failed with exit code " + str(result.returncode))
        return False

    log(description + " passed.")
    return True


def check_typescript(paths):
    typescript_files = [
        path for path in paths
        if PurePosixPath(path).suffix.lower()
        in {".ts", ".tsx", ".mts", ".cts"}
    ]

    if not typescript_files:
        log("No staged TypeScript files detected.")
        return True, False

    config = os.path.join(ROOT, "tsconfig.json")

    if not os.path.isfile(config):
        fail(
            "TypeScript files are staged, but root tsconfig.json "
            "does not exist.",
            1,
        )

    compiler = find_typescript_compiler()

    if compiler is None:
        if TYPESCRIPT_REQUIRED:
            fail(
                "TypeScript compiler not found. "
                "Install the project's TypeScript development dependency.",
                1,
            )

        log("WARNING: TypeScript compiler unavailable; skipped.")
        return True, True

    command = [
        compiler,
        "--project",
        config,
        "--noEmit",
        "--pretty",
        "false",
    ]

    return run_command(
        command,
        "TypeScript project type checking",
    ), True


def check_python(paths):
    python_files = [
        path for path in paths
        if PurePosixPath(path).suffix.lower() in {".py", ".pyi"}
    ]

    if not python_files:
        log("No staged Python files detected.")
        return True, False

    valid_paths = []

    for path in python_files:
        absolute = validate_path(path)

        if absolute is not None:
            valid_paths.append(absolute)

    if not valid_paths:
        log("No available Python files require type checking.")
        return True, True

    mypy = find_mypy()

    if mypy is None:
        if PYTHON_REQUIRED:
            fail(
                "mypy is required for staged Python files. "
                "Install it in the active Python environment.",
                1,
            )

        log("WARNING: mypy unavailable; Python type checking skipped.")
        return True, True

    command = [
        mypy,
        "--no-incremental",
        "--show-error-codes",
        "--no-color-output",
        *valid_paths,
    ]

    return run_command(
        command,
        "Python mypy type checking",
    ), True


def main():
    log("Type checking started.")

    check_unmerged_entries()

    staged_paths = get_staged_paths()

    if not staged_paths:
        log("No staged changes detected.")
        return 0

    typescript_paths = []
    python_paths = []

    for path in staged_paths:
        suffix = PurePosixPath(path).suffix.lower()

        if suffix in {".ts", ".tsx", ".mts", ".cts"}:
            typescript_paths.append(path)

        elif suffix in {".py", ".pyi"}:
            python_paths.append(path)

    if not typescript_paths and not python_paths:
        log("No staged TypeScript or Python files require type checking.")
        return 0

    log(
        "Detected TypeScript files: "
        + str(len(typescript_paths))
    )
    log(
        "Detected Python files: "
        + str(len(python_paths))
    )

    typescript_ok, typescript_ran = check_typescript(staged_paths)
    python_ok, python_ran = check_python(staged_paths)

    print()
    log("Type checking summary:")

    if typescript_ran:
        log(
            "TypeScript: "
            + ("PASS" if typescript_ok else "FAIL")
        )

    if python_ran:
        log(
            "Python: "
            + ("PASS" if python_ok else "FAIL")
        )

    if not typescript_ok or not python_ok:
        log("Type checking failed.")
        return 1

    log("All applicable type checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
