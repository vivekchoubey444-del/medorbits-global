
#!/bin/sh
#
# MedOrbits -- Staged Changes Validator
# File: .husky/scripts/validation/validate-staged.sh
# Version: 3.1.0
#
# Requirements:
#   POSIX sh
#   Git
#   Python 3.9+
#
# Usage:
#   validate-staged.sh
#   validate-staged.sh --staged
#   validate-staged.sh --max-file-bytes 10485760
#   validate-staged.sh --help
#
# Exit codes:
#   0  Validation passed
#   1  Validation findings
#   2  Invalid arguments
#   3  Repository unavailable
#   4  Required dependency unavailable
#
# This validator reads staged Git blobs, not working-tree files.
# It never changes the Git index or working-tree content.
#

set -u

SCRIPT_NAME="validate-staged.sh"
MAX_FILE_BYTES=10485760

fail() {
    code="$1"
    shift
    printf '[MedOrbits][ERROR] %s: %s\n' "$SCRIPT_NAME" "$*" >&2
    exit "$code"
}

usage() {
    cat <<'USAGE'
MedOrbits staged changes validator

Usage:
  validate-staged.sh [options]

Options:
  --staged                  Validate staged changes (default).
  --max-file-bytes NUMBER   Maximum staged blob size in bytes.
  --help                    Display help.

Examples:
  .husky/scripts/validation/validate-staged.sh
  .husky/scripts/validation/validate-staged.sh --staged
  .husky/scripts/validation/validate-staged.sh --max-file-bytes 5242880
USAGE
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --staged)
            ;;
        --max-file-bytes)
            [ "$#" -ge 2 ] ||
                fail 2 "--max-file-bytes requires a value."

            MAX_FILE_BYTES=$2
            shift

            case "$MAX_FILE_BYTES" in
                ''|*[!0-9]*)
                    fail 2 "Maximum file size must be a positive integer."
                    ;;
            esac

            [ "$MAX_FILE_BYTES" -gt 0 ] 2>/dev/null ||
                fail 2 "Maximum file size must be greater than zero."
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            fail 2 "Unknown argument: $1"
            ;;
    esac
    shift
done

command -v git >/dev/null 2>&1 ||
    fail 4 "Git is required."

command -v python3 >/dev/null 2>&1 ||
    fail 4 "Python 3 is required."

REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null) ||
    fail 3 "Run this validator inside a Git repository."

[ -d "$REPO_ROOT" ] ||
    fail 3 "Repository root is unavailable."

export MEDORBITS_STAGED_REPO_ROOT="$REPO_ROOT"
export MEDORBITS_STAGED_MAX_BYTES="$MAX_FILE_BYTES"

python3 - <<'PY'
from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path


EXIT_FAILURE = 1
EXIT_REPOSITORY = 3

MAX_FILES = 50_000
MAX_MARKER_CHECK_BYTES = 10 * 1024 * 1024

ERRORS: list[str] = []
WARNINGS: list[str] = []

CHECKED = 0
SKIPPED = 0

SAFE_ENV_FILES = {
    b".env.example",
    b".env.sample",
    b".env.template",
    b".env.defaults",
}

BLOCKED_FILENAMES = {
    b".env",
    b".env.local",
    b".env.production",
    b".env.development",
    b".env.staging",
    b".npmrc",
    b".pypirc",
    b"credentials.json",
    b"service-account.json",
    b"service_account.json",
    b"id_rsa",
    b"id_dsa",
    b"id_ecdsa",
    b"id_ed25519",
    b"private.key",
    b"server.key",
}

BLOCKED_EXTENSIONS = {
    b".pem",
    b".p12",
    b".pfx",
    b".key",
    b".keystore",
    b".jks",
    b".ppk",
}

BLOCKED_SUFFIXES = (
    b".dump",
    b".sql.gz",
    b".sqlite",
    b".sqlite3",
)

ALLOWED_MODES = {
    b"100644",
    b"100755",
}

CONFLICT_MARKERS = (
    re.compile(rb"^<<<<<<<(?: |$)"),
    re.compile(rb"^=======$"),
    re.compile(rb"^>>>>>>>?(?: |$)"),
)


def add_error(path: bytes, reason: str) -> None:
    ERRORS.append(f"{display_path(path)} [{reason}]")


def add_warning(path: bytes, reason: str) -> None:
    WARNINGS.append(f"{display_path(path)} [{reason}]")


def display_path(path: bytes) -> str:
    return (
        path.decode("utf-8", errors="backslashreplace")
        .replace("\n", "\\n")
        .replace("\r", "\\r")
        .replace("\t", "\\t")
    )


def git(
    *args: str,
    input_data: bytes | None = None,
    allow_failure: bool = False,
) -> subprocess.CompletedProcess[bytes]:
    try:
        result = subprocess.run(
            ["git", *args],
            cwd=ROOT,
            input=input_data,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
            timeout=90,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError("A Git operation could not complete.") from exc

    if result.returncode != 0 and not allow_failure:
        raise RuntimeError(f"Git command failed: {' '.join(args)}")

    return result


def load_index() -> list[tuple[bytes, bytes, bytes, bytes]]:
    """
    Parse git ls-files --stage -z.

    Each record contains:
      mode, object ID, stage number, path

    The original path bytes are preserved.
    """
    result = git("ls-files", "--stage", "-z")

    entries = []

    for record in result.stdout.split(b"\0"):
        if not record:
            continue

        metadata, separator, path = record.partition(b"\t")

        if not separator:
            raise RuntimeError("Invalid Git index record.")

        fields = metadata.split()

        if len(fields) != 3:
            raise RuntimeError("Invalid Git index metadata.")

        mode, object_id, stage = fields

        if not re.fullmatch(rb"[0-9a-fA-F]{40}|[0-9a-fA-F]{64}", object_id):
            raise RuntimeError("Invalid Git object ID in index.")

        entries.append((mode, object_id, stage, path))

        if len(entries) > MAX_FILES:
            raise RuntimeError(
                f"Staged file count exceeds the {MAX_FILES} limit."
            )

    return entries


def validate_index(entries: list[tuple[bytes, bytes, bytes, bytes]]) -> None:
    for mode, object_id, stage, path in entries:
        if stage != b"0":
            add_error(path, "UNMERGED_INDEX_ENTRY")
            continue

        if mode == b"160000":
            # Git submodule: validate the gitlink entry, not its contents.
            continue

        if mode == b"120000":
            add_error(path, "STAGED_SYMLINK_NOT_ALLOWED")
            continue

        if mode not in ALLOWED_MODES:
            add_error(path, "UNEXPECTED_GIT_FILE_MODE")
            continue

        if not re.fullmatch(
            rb"[0-9a-fA-F]{40}|[0-9a-fA-F]{64}",
            object_id,
        ):
            add_error(path, "INVALID_GIT_OBJECT_ID")


def validate_filename(path: bytes) -> None:
    normalized = path.replace(b"\\", b"/")
    filename = normalized.rsplit(b"/", 1)[-1].lower()

    if filename in SAFE_ENV_FILES:
        return

    if filename in BLOCKED_FILENAMES:
        add_error(path, "SENSITIVE_FILENAME")

    if filename.startswith(b".env."):
        add_error(path, "ENVIRONMENT_FILE")

    suffix = Path(os.fsdecode(filename)).suffix.encode(
        "ascii", errors="ignore"
    )

    if suffix in BLOCKED_EXTENSIONS:
        add_error(path, "PRIVATE_KEY_OR_CERTIFICATE_FILE")

    if filename.endswith(BLOCKED_SUFFIXES):
        add_error(path, "DATABASE_DUMP_OR_BACKUP")


def get_blob(object_id: bytes) -> bytes:
    result = git(
        "cat-file",
        "blob",
        object_id.decode("ascii"),
    )

    return result.stdout


def validate_blob_size(path: bytes, data: bytes, max_bytes: int) -> bool:
    if len(data) > max_bytes:
        add_error(path, f"FILE_TOO_LARGE ({len(data)} bytes)")
        return False

    return True


def is_binary(data: bytes) -> bool:
    sample = data[:8192]

    if b"\0" in sample:
        return True

    if not sample:
        return False

    control_count = sum(
        1
        for value in sample
        if value < 32 and value not in (9, 10, 12, 13)
    )

    return control_count / len(sample) > 0.10


def validate_conflict_markers(path: bytes, data: bytes) -> None:
    for line_number, line in enumerate(data.splitlines(), start=1):
        for pattern in CONFLICT_MARKERS:
            if pattern.match(line):
                add_error(
                    path,
                    f"CONFLICT_MARKER_AT_LINE_{line_number}",
                )
                return


def validate_blob(
    path: bytes,
    object_id: bytes,
    max_bytes: int,
) -> None:
    global CHECKED, SKIPPED

    data = get_blob(object_id)

    if not validate_blob_size(path, data, max_bytes):
        SKIPPED += 1
        return

    if is_binary(data):
        SKIPPED += 1
        return

    if len(data) <= MAX_MARKER_CHECK_BYTES:
        validate_conflict_markers(path, data)

    CHECKED += 1


def validate_whitespace() -> None:
    """
    Check whitespace errors in the staged diff.

    --cached compares the index against HEAD. --no-ext-diff prevents
    external diff drivers from executing. --no-textconv avoids text
    conversion filters.
    """
    result = git(
        "diff",
        "--cached",
        "--check",
        "--no-ext-diff",
        "--no-textconv",
        allow_failure=True,
    )

    if result.returncode == 0:
        return

    if result.returncode == 1:
        # Git's --check output contains paths and line numbers, not
        # staged file contents. Avoid printing raw diagnostics.
        add_error(b"<staged-diff>", "WHITESPACE_ERRORS")
        return

    raise RuntimeError("Git staged whitespace validation failed.")


def validate_staged_content(
    entries: list[tuple[bytes, bytes, bytes, bytes]],
    max_bytes: int,
) -> None:
    for mode, object_id, stage, path in entries:
        if stage != b"0":
            continue

        validate_filename(path)

        if mode in {b"100644", b"100755"}:
            validate_blob(path, object_id, max_bytes)


def report() -> int:
    print(f"[MedOrbits] Text files checked: {CHECKED}")
    print(f"[MedOrbits] Binary/oversized files skipped: {SKIPPED}")

    for warning in WARNINGS:
        print(f"[MedOrbits][WARN] {warning}", file=sys.stderr)

    if ERRORS:
        print(
            f"[MedOrbits][BLOCKED] {len(ERRORS)} finding(s):",
            file=sys.stderr,
        )

        for error in ERRORS:
            print(f"  - {error}", file=sys.stderr)

        print(
            "[MedOrbits] Review the staged changes and stage the "
            "corrected files before committing.",
            file=sys.stderr,
        )

        return EXIT_FAILURE

    print("[MedOrbits][PASS] Staged changes validation passed.")
    return 0


def main() -> int:
    global ROOT

    root_value = os.environ.get("MEDORBITS_STAGED_REPO_ROOT")
    max_bytes_value = os.environ.get("MEDORBITS_STAGED_MAX_BYTES")

    if not root_value or not max_bytes_value:
        print(
            "[MedOrbits][ERROR] Required environment configuration missing.",
            file=sys.stderr,
        )
        return 2

    try:
        max_bytes = int(max_bytes_value)

        if max_bytes <= 0:
            raise ValueError("Maximum file size must be positive.")

        ROOT = Path(root_value).resolve(strict=True)

        if not ROOT.is_dir():
            raise ValueError("Repository root is not a directory.")

        actual_root = git("rev-parse", "--show-toplevel")
        actual = Path(
            os.fsdecode(actual_root.stdout.rstrip(b"\n"))
        ).resolve(strict=True)

        if actual != ROOT:
            raise ValueError("Repository root does not match Git root.")

        print("[MedOrbits] Validating staged Git index.")

        entries = load_index()

        validate_index(entries)
        validate_staged_content(entries, max_bytes)
        validate_whitespace()

        return report()

    except (OSError, RuntimeError, ValueError) as exc:
        print(
            f"[MedOrbits][ERROR] Validation could not complete: {exc}",
            file=sys.stderr,
        )
        return EXIT_REPOSITORY


raise SystemExit(main())
PY
