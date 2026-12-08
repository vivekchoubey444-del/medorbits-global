
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- REPOSITORY PERMISSIONS SECURITY VALIDATOR
# ==============================================================================
#
# File:
#   .husky/scripts/security/permissions-check.sh
#
# Purpose:
#   Detect unsafe file permissions, executable-mode inconsistencies,
#   sensitive tracked files and unsafe repository symlinks.
#
# Requirements:
#   - POSIX sh
#   - Python 3.9+
#   - Git 2.30+
#
# Configuration:
#   MEDORBITS_PERMISSIONS_VERBOSE=0|1
#   MEDORBITS_PERMISSIONS_STRICT=0|1
#   MEDORBITS_PERMISSIONS_CHECK_UNTRACKED=0|1
#
# Checks:
#   1. Git index executable modes.
#   2. Required executable permissions for root Husky hooks.
#   3. Unexpected executable permissions on non-script files.
#   4. Group-writable and world-writable tracked files.
#   5. Sensitive environment, key and credential files.
#   6. Symlink targets escaping the repository.
#   7. Unmerged Git index entries.
#   8. Optional untracked-file permission inspection.
#
# Security:
#   - Read-only; never runs chmod or chown.
#   - Does not follow symlinks when inspecting file permissions.
#   - Does not display file contents or secret values.
#   - Handles filenames containing spaces and newlines.
#   - Uses Git index metadata for tracked-file classification.
#
# Usage:
#   sh .husky/scripts/security/permissions-check.sh
#
# ==============================================================================

set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_PERMISSIONS_VERBOSE="${MEDORBITS_PERMISSIONS_VERBOSE:-0}"
MEDORBITS_PERMISSIONS_STRICT="${MEDORBITS_PERMISSIONS_STRICT:-1}"
MEDORBITS_PERMISSIONS_CHECK_UNTRACKED="${MEDORBITS_PERMISSIONS_CHECK_UNTRACKED:-0}"

for variable_name in \
    MEDORBITS_PERMISSIONS_VERBOSE \
    MEDORBITS_PERMISSIONS_STRICT \
    MEDORBITS_PERMISSIONS_CHECK_UNTRACKED
do
    case "$variable_name" in
        MEDORBITS_PERMISSIONS_VERBOSE)
            variable_value="$MEDORBITS_PERMISSIONS_VERBOSE"
            ;;
        MEDORBITS_PERMISSIONS_STRICT)
            variable_value="$MEDORBITS_PERMISSIONS_STRICT"
            ;;
        MEDORBITS_PERMISSIONS_CHECK_UNTRACKED)
            variable_value="$MEDORBITS_PERMISSIONS_CHECK_UNTRACKED"
            ;;
    esac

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

if ! MEDORBITS_PERMISSIONS_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_PERMISSIONS_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

export MEDORBITS_PERMISSIONS_ROOT
export MEDORBITS_PERMISSIONS_VERBOSE
export MEDORBITS_PERMISSIONS_STRICT
export MEDORBITS_PERMISSIONS_CHECK_UNTRACKED

# ------------------------------------------------------------------------------
# Execute validator
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_PERMISSIONS_ROOT" <<'PY'
import os
import pathlib
import stat
import subprocess
import sys

from collections import Counter


ROOT = pathlib.Path(sys.argv[1]).resolve()

VERBOSE = os.environ.get("MEDORBITS_PERMISSIONS_VERBOSE", "0") == "1"
STRICT = os.environ.get("MEDORBITS_PERMISSIONS_STRICT", "1") == "1"
CHECK_UNTRACKED = (
    os.environ.get("MEDORBITS_PERMISSIONS_CHECK_UNTRACKED", "0") == "1"
)

errors = []
warnings = []
checked = Counter()


def log(message):
    print("[MedOrbits] " + message)


def debug(message):
    if VERBOSE:
        log("DEBUG: " + message)


def error(message):
    errors.append(message)
    print("[MedOrbits] ERROR: " + message, file=sys.stderr)


def warning(message):
    warnings.append(message)
    print("[MedOrbits] WARNING: " + message, file=sys.stderr)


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
        error("Unable to execute Git.")
        raise SystemExit(2)

    if result.returncode != 0:
        error("Git failed while reading repository metadata.")
        raise SystemExit(2)

    return result.stdout


def normalize_path(raw_path):
    path = os.fsdecode(raw_path)

    if not path or path.startswith("/"):
        error("Invalid repository path encountered.")
        return None

    parts = pathlib.PurePosixPath(path).parts

    if ".." in parts:
        error("Repository path escapes repository: " + repr(path))
        return None

    return path


def read_index():
    """
    Read Git index entries.

    Git index format:
        mode SP object-id SP stage TAB path NUL
    """

    output = run_git(["ls-files", "--stage", "-z"])
    entries = {}

    for record in output.split(b"\0"):
        if not record:
            continue

        metadata, separator, raw_path = record.partition(b"\t")

        if not separator:
            error("Malformed Git index entry.")
            continue

        fields = metadata.split()

        if len(fields) != 3:
            error("Invalid Git index metadata.")
            continue

        mode, object_id, stage = fields

        path = normalize_path(raw_path)

        if path is None:
            continue

        if stage != b"0":
            error(
                "Unresolved merge conflict in Git index: "
                + repr(path)
            )
            continue

        try:
            mode_text = mode.decode("ascii")
            object_id_text = object_id.decode("ascii")
        except UnicodeDecodeError:
            error("Invalid Git index metadata encoding.")
            continue

        entries[path] = {
            "mode": mode_text,
            "object": object_id_text,
        }

    return entries


def is_root_husky_hook(path):
    parts = pathlib.PurePosixPath(path).parts

    if len(parts) != 2 or parts[0] != ".husky":
        return False

    return parts[1] in {
        "pre-commit",
        "prepare-commit-msg",
        "commit-msg",
        "applypatch-msg",
        "post-commit",
        "pre-push",
        "post-checkout",
        "post-merge",
        "post-rewrite",
    }


def is_script_file(path, content=None):
    suffix = pathlib.PurePosixPath(path).suffix.lower()

    script_suffixes = {
        ".sh",
        ".bash",
        ".zsh",
        ".py",
        ".pl",
        ".rb",
    }

    if suffix in script_suffixes:
        return True

    if content is not None and content.startswith(b"#!"):
        return True

    return False


def is_sensitive_path(path):
    """
    Detect sensitive filenames and private credential material.

    This is a filename policy, not a substitute for content scanning.
    """

    normalized = path.replace("\\", "/").lower()
    name = pathlib.PurePosixPath(normalized).name

    if name in {
        ".env",
        ".env.local",
        ".env.production",
        ".env.development",
        ".npmrc",
        ".pypirc",
        "credentials",
        "credentials.json",
        "service-account.json",
        "id_rsa",
        "id_dsa",
        "id_ecdsa",
        "id_ed25519",
    }:
        return True

    sensitive_suffixes = {
        ".pem",
        ".key",
        ".p12",
        ".pfx",
        ".jks",
        ".keystore",
    }

    if pathlib.PurePosixPath(name).suffix in sensitive_suffixes:
        return True

    sensitive_directories = {
        "credentials",
        "private-keys",
        "private_keys",
        "secrets",
    }

    if any(
        part in sensitive_directories
        for part in pathlib.PurePosixPath(normalized).parts
    ):
        return True

    if name.startswith(".env.") and not (
        name.endswith(".example")
        or name.endswith(".sample")
        or name.endswith(".template")
    ):
        return True

    return False


def validate_symlink(path, absolute):
    try:
        target = os.readlink(absolute)
    except OSError:
        error("Unable to read symlink: " + repr(path))
        return

    if os.path.isabs(target):
        error(
            "Absolute symlink target is not allowed: "
            + repr(path)
        )
        return

    resolved = os.path.realpath(
        os.path.join(os.path.dirname(absolute), target)
    )

    try:
        if os.path.commonpath([str(ROOT), resolved]) != str(ROOT):
            error(
                "Symlink escapes repository: "
                + repr(path)
            )
            return
    except ValueError:
        error("Invalid symlink target: " + repr(path))
        return

    debug("Symlink target remains inside repository: " + repr(path))


def validate_working_tree_file(path, index_entry):
    absolute = ROOT / path

    try:
        metadata = os.lstat(absolute)
    except FileNotFoundError:
        debug("Tracked file absent from working tree: " + repr(path))
        return
    except OSError:
        error("Unable to inspect tracked path: " + repr(path))
        return

    checked["tracked_files"] += 1

    if stat.S_ISLNK(metadata.st_mode):
        if index_entry["mode"] != "120000":
            error(
                "Working-tree symlink differs from Git index type: "
                + repr(path)
            )
        else:
            validate_symlink(path, str(absolute))

        return

    if not stat.S_ISREG(metadata.st_mode):
        error(
            "Tracked path is not a regular file or symlink: "
            + repr(path)
        )
        return

    if index_entry["mode"] == "120000":
        error(
            "Git index expects a symlink, but working tree contains "
            "a regular file: " + repr(path)
        )
        return

    if index_entry["mode"] == "160000":
        return

    permissions = stat.S_IMODE(metadata.st_mode)

    if permissions & stat.S_IWOTH:
        error(
            "World-writable tracked file: "
            + repr(path)
            + " (mode "
            + format(permissions, "04o")
            + ")"
        )

    if permissions & stat.S_IWGRP:
        if STRICT:
            error(
                "Group-writable tracked file: "
                + repr(path)
                + " (mode "
                + format(permissions, "04o")
                + ")"
            )
        else:
            warning(
                "Group-writable tracked file: "
                + repr(path)
                + " (mode "
                + format(permissions, "04o")
                + ")"
            )

    if is_sensitive_path(path):
        error(
            "Sensitive file is tracked by Git: "
            + repr(path)
        )

    git_executable = index_entry["mode"] == "100755"
    filesystem_executable = bool(permissions & 0o111)

    if is_root_husky_hook(path):
        if not git_executable:
            error(
                "Root Husky hook must have Git mode 100755: "
                + repr(path)
            )

        if not filesystem_executable:
            error(
                "Root Husky hook is not executable in working tree: "
                + repr(path)
            )

    if git_executable and not is_script_file(path):
        warning(
            "Executable Git mode on a file without a recognized "
            "script extension: " + repr(path)
        )

    if filesystem_executable and not git_executable:
        warning(
            "Working-tree executable bit is not recorded in Git index: "
            + repr(path)
        )

    if git_executable and not filesystem_executable:
        error(
            "Git index marks file executable, but working-tree "
            "permissions do not: " + repr(path)
        )


def untracked_files():
    output = run_git([
        "ls-files",
        "--others",
        "--exclude-standard",
        "-z",
    ])

    return [
        os.fsdecode(path)
        for path in output.split(b"\0")
        if path
    ]


def validate_untracked():
    paths = untracked_files()

    for path in paths:
        if not path or path.startswith("/"):
            continue

        parts = pathlib.PurePosixPath(path).parts

        if ".." in parts:
            continue

        absolute = ROOT / path

        try:
            metadata = os.lstat(absolute)
        except OSError:
            continue

        if stat.S_ISLNK(metadata.st_mode):
            validate_symlink(path, str(absolute))
            continue

        if not stat.S_ISREG(metadata.st_mode):
            continue

        permissions = stat.S_IMODE(metadata.st_mode)

        if permissions & stat.S_IWOTH:
            error(
                "World-writable untracked file: "
                + repr(path)
            )

        if is_sensitive_path(path):
            warning(
                "Sensitive untracked file detected; ensure it is "
                "excluded from Git: " + repr(path)
            )

        checked["untracked_files"] += 1


def main():
    log("Repository permissions validation started.")

    entries = read_index()

    if not entries:
        log("No tracked Git index entries found.")
        return 0

    for path, entry in entries.items():
        mode = entry["mode"]

        if mode == "160000":
            checked["submodules"] += 1
            continue

        if mode not in {"100644", "100755", "120000"}:
            error(
                "Unsupported Git index file mode "
                + mode
                + " for "
                + repr(path)
            )
            continue

        validate_working_tree_file(path, entry)

    if CHECK_UNTRACKED:
        log("Checking untracked files.")
        validate_untracked()

    print()
    log("Permissions validation summary:")
    log("Tracked files inspected: " + str(checked["tracked_files"]))
    log("Untracked files inspected: " + str(checked["untracked_files"]))
    log("Submodules skipped: " + str(checked["submodules"]))
    log("Warnings: " + str(len(warnings)))
    log("Errors: " + str(len(errors)))

    if errors:
        log("Repository permissions validation failed.")
        return 1

    log("Repository permissions validation passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
