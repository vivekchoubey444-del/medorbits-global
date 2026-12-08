
#!/bin/sh
#
# MedOrbits -- JSON Validation Engine
# File: .husky/scripts/validation/validate-json.sh
#
# Purpose:
#   Validate JSON files safely and consistently across the repository.
#
# Requirements:
#   - POSIX sh
#   - Git
#   - Python 3.9+
#
# Usage:
#   validate-json.sh
#   validate-json.sh --staged
#   validate-json.sh --changed
#   validate-json.sh --all
#   validate-json.sh --file path/to/file.json
#   validate-json.sh --strict
#   validate-json.sh --help
#
# Default:
#   --staged
#
# Exit codes:
#   0  All selected JSON files passed
#   1  JSON validation failed
#   2  Invalid invocation
#   3  Repository unavailable
#   4  Required dependency unavailable
#
# Security:
#   - NUL-delimited Git filename processing.
#   - Does not execute JSON content.
#   - Does not modify files.
#   - Rejects symlinks and paths outside repository.
#   - Rejects duplicate object keys.
#   - Rejects NaN and Infinity.
#   - Never prints environment variable values.
#

set -u

SCRIPT_NAME="validate-json.sh"
MODE="staged"
STRICT=0
EXPLICIT_FILE=""

fail() {
    code="$1"
    shift
    printf '[MedOrbits][ERROR] %s: %s\n' "$SCRIPT_NAME" "$*" >&2
    exit "$code"
}

usage() {
    cat <<'USAGE'
MedOrbits JSON validation

Usage:
  validate-json.sh [options]

Options:
  --staged       Validate staged JSON files (default).
  --changed      Validate tracked working-tree changes and untracked JSON files.
  --all          Validate every repository JSON file.
  --file PATH    Validate one repository-relative JSON file.
  --strict       Treat empty JSON files and BOMs as errors.
  --help         Display help.

Examples:
  .husky/scripts/validation/validate-json.sh
  .husky/scripts/validation/validate-json.sh --changed
  .husky/scripts/validation/validate-json.sh --all
  .husky/scripts/validation/validate-json.sh --file package.json
USAGE
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --staged)
            MODE="staged"
            ;;
        --changed)
            MODE="changed"
            ;;
        --all)
            MODE="all"
            ;;
        --file)
            [ "$#" -ge 2 ] || fail 2 "--file requires a path."
            MODE="file"
            shift
            EXPLICIT_FILE=$1
            ;;
        --strict)
            STRICT=1
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            fail 2 "Unknown option: $1"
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

export MEDORBITS_JSON_REPO_ROOT="$REPO_ROOT"
export MEDORBITS_JSON_MODE="$MODE"
export MEDORBITS_JSON_STRICT="$STRICT"
export MEDORBITS_JSON_FILE="$EXPLICIT_FILE"

python3 - <<'PY'
from __future__ import annotations

import json
import os
import re
import stat
import subprocess
import sys
from pathlib import Path
from typing import Any


EXIT_FAILURE = 1
EXIT_INVOCATION = 2
EXIT_REPOSITORY = 3

MAX_FILE_BYTES = 5_000_000
MAX_FILES = 10_000

ERRORS: list[str] = []
WARNINGS: list[str] = []
VALIDATED = 0
SKIPPED = 0


def error(message: str) -> None:
    ERRORS.append(message)


def warning(message: str) -> None:
    WARNINGS.append(message)


def git_bytes(*args: str) -> bytes:
    result = subprocess.run(
        ["git", *args],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
    )

    if result.returncode != 0:
        detail = result.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(detail or f"Git command failed: {' '.join(args)}")

    return result.stdout


def decode_git_paths(data: bytes) -> list[str]:
    """Decode NUL-delimited Git paths without losing unusual filenames."""
    paths: list[str] = []

    for item in data.split(b"\0"):
        if not item:
            continue

        try:
            paths.append(item.decode("utf-8", errors="surrogateescape"))
        except UnicodeError:
            error("Git returned a filename that could not be decoded.")
    return paths


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def display(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def reject_symlink_components(path: Path) -> None:
    current = ROOT

    try:
        relative_path = path.relative_to(ROOT)
    except ValueError:
        raise ValueError("File path is outside the repository.")

    for component in relative_path.parts:
        current = current / component

        if current.is_symlink():
            raise ValueError(
                f"Symbolic link detected in path component: {display(current)}"
            )


def duplicate_key_check(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key!r}")
        result[key] = value

    return result


def reject_constant(value: str) -> None:
    raise ValueError(f"Non-standard JSON constant is not allowed: {value}")


def validate_json_file(path: Path, strict: bool) -> None:
    global VALIDATED, SKIPPED

    try:
        if not path.exists():
            SKIPPED += 1
            warning(f"{display(path)}: file no longer exists; skipped.")
            return

        reject_symlink_components(path)

        metadata = path.lstat()

        if stat.S_ISLNK(metadata.st_mode):
            raise ValueError("Symbolic links are not allowed.")

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError("Path is not a regular file.")

        if metadata.st_size > MAX_FILE_BYTES:
            raise ValueError(
                f"File exceeds the {MAX_FILE_BYTES}-byte size limit."
            )

        resolved = path.resolve(strict=True)

        if not is_within(resolved, ROOT):
            raise ValueError("File resolves outside the repository.")

        raw = resolved.read_bytes()

        if len(raw) > MAX_FILE_BYTES:
            raise ValueError(
                f"File exceeds the {MAX_FILE_BYTES}-byte size limit."
            )

        if not raw:
            if strict:
                raise ValueError("Empty JSON files are not allowed in strict mode.")
            warning(f"{display(path)}: empty file skipped.")
            SKIPPED += 1
            return

        if raw.startswith(b"\xef\xbb\xbf"):
            if strict:
                raise ValueError("UTF-8 BOM is not allowed in strict mode.")
            warning(f"{display(path)}: UTF-8 BOM detected.")

        try:
            content = raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise ValueError(f"Invalid UTF-8 encoding: {exc}") from exc

        try:
            json.loads(
                content,
                object_pairs_hook=duplicate_key_check,
                parse_constant=reject_constant,
            )
        except json.JSONDecodeError as exc:
            raise ValueError(
                f"Invalid JSON at line {exc.lineno}, "
                f"column {exc.colno}: {exc.msg}"
            ) from exc

        VALIDATED += 1
        print(f"[MedOrbits][PASS] {display(path)}")

    except (
        OSError,
        UnicodeError,
        ValueError,
        RecursionError,
    ) as exc:
        error(f"{display(path)}: {exc}")


def select_staged_files() -> list[Path]:
    # --diff-filter excludes deleted paths. The NUL delimiter preserves
    # filenames containing spaces, tabs, and newlines.
    output = git_bytes(
        "diff",
        "--cached",
        "--name-only",
        "--diff-filter=ACMR",
        "-z",
        "--",
    )

    return [ROOT / item for item in decode_git_paths(output) if item.lower().endswith(".json")]


def select_changed_files() -> list[Path]:
    tracked = git_bytes(
        "diff",
        "HEAD",
        "--name-only",
        "--diff-filter=ACMR",
        "-z",
        "--",
    )

    untracked = git_bytes(
        "ls-files",
        "--others",
        "--exclude-standard",
        "-z",
    )

    paths = decode_git_paths(tracked) + decode_git_paths(untracked)

    return [
        ROOT / item
        for item in paths
        if item.lower().endswith(".json")
    ]


def select_all_files() -> list[Path]:
    selected: list[Path] = []

    for current, dirnames, filenames in os.walk(
        ROOT,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        retained: list[str] = []

        for dirname in dirnames:
            candidate = current_path / dirname

            if candidate.is_symlink():
                error(
                    f"{display(candidate)}: symbolic-link directory "
                    "encountered during full scan."
                )
                continue

            # Ignore Git internals and dependency/vendor directories.
            if dirname in {
                ".git",
                "node_modules",
                ".venv",
                "venv",
                "__pycache__",
            }:
                continue

            retained.append(dirname)

        dirnames[:] = retained

        for filename in filenames:
            if filename.lower().endswith(".json"):
                selected.append(current_path / filename)

            if len(selected) > MAX_FILES:
                raise RuntimeError(
                    f"Repository contains more than {MAX_FILES} JSON files."
                )

    return selected


def normalize_file_argument(value: str) -> Path:
    candidate = Path(value)

    if candidate.is_absolute():
        resolved = candidate.resolve(strict=False)
    else:
        resolved = (ROOT / candidate).resolve(strict=False)

    if not is_within(resolved, ROOT):
        raise ValueError("--file must refer to a path inside the repository.")

    if resolved.suffix.lower() != ".json":
        raise ValueError("--file must specify a .json file.")

    return resolved


def report() -> int:
    for item in WARNINGS:
        print(f"[MedOrbits][WARN] {item}", file=sys.stderr)

    if ERRORS:
        for item in ERRORS:
            print(f"[MedOrbits][ERROR] {item}", file=sys.stderr)

        print(
            f"[MedOrbits] JSON validation failed: "
            f"{len(ERRORS)} error(s), {len(WARNINGS)} warning(s).",
            file=sys.stderr,
        )
        return EXIT_FAILURE

    print(
        f"[MedOrbits] JSON validation completed: "
        f"{VALIDATED} passed, {SKIPPED} skipped, "
        f"{len(WARNINGS)} warning(s)."
    )
    return 0


def main() -> int:
    global ROOT

    root_value = os.environ.get("MEDORBITS_JSON_REPO_ROOT")
    mode = os.environ.get("MEDORBITS_JSON_MODE", "staged")
    strict_value = os.environ.get("MEDORBITS_JSON_STRICT", "0")
    explicit_file = os.environ.get("MEDORBITS_JSON_FILE", "")

    if not root_value:
        print("[MedOrbits][ERROR] Repository root is missing.", file=sys.stderr)
        return EXIT_INVOCATION

    if mode not in {"staged", "changed", "all", "file"}:
        print("[MedOrbits][ERROR] Invalid validation mode.", file=sys.stderr)
        return EXIT_INVOCATION

    if strict_value not in {"0", "1"}:
        print("[MedOrbits][ERROR] Invalid strict-mode value.", file=sys.stderr)
        return EXIT_INVOCATION

    strict = strict_value == "1"

    try:
        ROOT = Path(root_value).resolve(strict=True)

        if not ROOT.is_dir():
            raise ValueError("Repository root is not a directory.")

        if mode == "staged":
            selected = select_staged_files()
        elif mode == "changed":
            selected = select_changed_files()
        elif mode == "all":
            selected = select_all_files()
        else:
            if not explicit_file:
                raise ValueError("--file path is missing.")
            selected = [normalize_file_argument(explicit_file)]

        # Deduplicate paths while preserving order.
        unique: list[Path] = []
        seen: set[str] = set()

        for path in selected:
            key = str(path)
            if key not in seen:
                seen.add(key)
                unique.append(path)

        if len(unique) > MAX_FILES:
            raise RuntimeError(
                f"Selected file count exceeds the {MAX_FILES}-file limit."
            )

        if not unique:
            print("[MedOrbits] No JSON files selected for validation.")
            return 0

        for path in unique:
            validate_json_file(path, strict)

        return report()

    except (
        OSError,
        RuntimeError,
        ValueError,
    ) as exc:
        print(f"[MedOrbits][ERROR] {exc}", file=sys.stderr)
        return EXIT_REPOSITORY


ROOT = Path(".")
raise SystemExit(main())
PY
