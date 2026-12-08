
#!/bin/sh
#
# MedOrbits -- Repository Integrity Validator
# File: .husky/scripts/validation/validate-repository.sh
#
# Purpose:
#   Perform a comprehensive, read-only repository integrity audit.
#
# Profiles:
#   standard  Core repository, Git, metadata and filesystem checks.
#   strict    Standard checks plus configuration and JSON validation.
#   ci        Strict checks plus Git integrity and clean metadata checks.
#
# Requirements:
#   - POSIX sh
#   - Git
#   - Python 3.9+
#
# Usage:
#   validate-repository.sh
#   validate-repository.sh --profile standard
#   validate-repository.sh --profile strict
#   validate-repository.sh --profile ci
#   validate-repository.sh --help
#
# Exit codes:
#   0  Validation passed
#   1  Repository validation failed
#   2  Invalid invocation
#   3  Repository unavailable
#   4  Required dependency unavailable
#
# Security:
#   - Read-only; does not rewrite repository files.
#   - Supports Git worktrees and submodules (.git file).
#   - Uses NUL-delimited Git filename processing.
#   - Does not execute package scripts.
#   - Does not print environment variables or remote URLs.
#   - Does not follow symlinked directories during filesystem scans.
#
# Important:
#   This validator is a local quality gate, not a security boundary.
#   Enforce critical policies in CI and GitHub repository rulesets.
#

set -u

SCRIPT_NAME="validate-repository.sh"
PROFILE="standard"

fail() {
    code="$1"
    shift
    printf '[MedOrbits][ERROR] %s: %s\n' "$SCRIPT_NAME" "$*" >&2
    exit "$code"
}

usage() {
    cat <<'USAGE'
MedOrbits repository integrity validator

Usage:
  validate-repository.sh [options]

Options:
  --profile standard    Core repository checks (default).
  --profile strict      Include configuration and JSON validation.
  --profile ci          Strict checks plus Git integrity checks.
  --help                Display help.

Examples:
  .husky/scripts/validation/validate-repository.sh
  .husky/scripts/validation/validate-repository.sh --profile strict
  .husky/scripts/validation/validate-repository.sh --profile ci
USAGE
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --profile)
            [ "$#" -ge 2 ] || fail 2 "--profile requires a value."
            PROFILE=$2
            shift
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

case "$PROFILE" in
    standard|strict|ci)
        ;;
    *)
        fail 2 "Invalid profile '$PROFILE'. Use standard, strict, or ci."
        ;;
esac

command -v git >/dev/null 2>&1 ||
    fail 4 "Git is required."

command -v python3 >/dev/null 2>&1 ||
    fail 4 "Python 3 is required."

REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null) ||
    fail 3 "Run this validator inside a Git repository."

[ -d "$REPO_ROOT" ] ||
    fail 3 "Repository root is unavailable."

export MEDORBITS_REPO_ROOT="$REPO_ROOT"
export MEDORBITS_REPO_PROFILE="$PROFILE"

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

MAX_FILE_BYTES = 10_000_000
MAX_SCAN_FILES = 100_000

ERRORS: list[str] = []
WARNINGS: list[str] = []
CHECKS_PASSED = 0
CHECKS_SKIPPED = 0

PROFILE = "standard"
ROOT = Path(".")


def passed(message: str) -> None:
    global CHECKS_PASSED
    CHECKS_PASSED += 1
    print(f"[MedOrbits][PASS] {message}")


def skipped(message: str) -> None:
    global CHECKS_SKIPPED
    CHECKS_SKIPPED += 1
    print(f"[MedOrbits][SKIP] {message}")


def warning(message: str) -> None:
    WARNINGS.append(message)


def error(message: str) -> None:
    ERRORS.append(message)


def git(
    *args: str,
    check: bool = True,
    timeout: int = 60,
) -> subprocess.CompletedProcess[bytes]:
    try:
        result = subprocess.run(
            ["git", *args],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(
            f"Git command timed out: git {' '.join(args)}"
        ) from exc
    except OSError as exc:
        raise RuntimeError(f"Unable to execute Git: {exc}") from exc

    if check and result.returncode != 0:
        detail = result.stderr.decode(
            "utf-8",
            errors="replace",
        ).strip()

        raise RuntimeError(
            detail or f"Git command failed: git {' '.join(args)}"
        )

    return result


def decode_paths(raw: bytes) -> list[str]:
    result: list[str] = []

    for item in raw.split(b"\0"):
        if not item:
            continue

        result.append(
            item.decode("utf-8", errors="surrogateescape")
        )

    return result


def display(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def check_python_version() -> None:
    if sys.version_info < (3, 9):
        error(
            "Python 3.9 or newer is required; "
            f"found {sys.version.split()[0]}."
        )
        return

    passed(f"Python {sys.version.split()[0]} is available.")


def check_git_repository() -> None:
    try:
        top = git("rev-parse", "--show-toplevel")
        root = Path(
            os.fsdecode(top.stdout.rstrip(b"\n"))
        ).resolve(strict=True)

        if root != ROOT:
            error("Resolved Git root does not match the supplied repository root.")
            return

        # Works for normal repositories, linked worktrees and submodules.
        git_dir = git("rev-parse", "--absolute-git-dir")
        git_path = Path(
            os.fsdecode(git_dir.stdout.rstrip(b"\n"))
        ).resolve(strict=True)

        if not git_path.is_dir():
            error("Git metadata directory is unavailable.")
            return

        inside = git("rev-parse", "--is-inside-work-tree")
        if inside.stdout.strip() != b"true":
            error("The current directory is not inside a Git worktree.")
            return

        passed("Git repository and metadata are accessible.")

    except (RuntimeError, OSError, ValueError) as exc:
        error(f"Git repository integrity check failed: {exc}")


def check_git_version() -> None:
    try:
        result = git("--version")
        version = result.stdout.decode(
            "utf-8",
            errors="replace",
        ).strip()

        if not re.fullmatch(r"git version \d+(?:\.\d+)+(?:[-+.\w]*)?", version):
            warning(f"Unrecognized Git version output: {version}")
        else:
            passed(version)

    except RuntimeError as exc:
        error(f"Cannot determine Git version: {exc}")


def check_tracked_files() -> None:
    try:
        tracked = decode_paths(git("ls-files", "-z").stdout)
        deleted = set(
            decode_paths(git("ls-files", "--deleted", "-z").stdout)
        )

        missing: list[str] = []
        oversized: list[str] = []

        for name in tracked:
            if name in deleted:
                continue

            path = ROOT / name

            try:
                metadata = path.lstat()
            except FileNotFoundError:
                missing.append(name)
                continue
            except OSError as exc:
                error(f"Cannot inspect tracked file {name!r}: {exc}")
                continue

            # A tracked symlink is a valid Git object. Validate that its
            # target remains inside the repository if it currently resolves.
            if stat.S_ISLNK(metadata.st_mode):
                try:
                    target = path.resolve(strict=True)
                except (OSError, RuntimeError):
                    warning(f"Tracked symlink has an unresolved target: {name}")
                    continue

                if not is_within(target, ROOT):
                    error(f"Tracked symlink escapes repository: {name}")
                continue

            if not stat.S_ISREG(metadata.st_mode):
                continue

            if metadata.st_size > MAX_FILE_BYTES:
                oversized.append(name)

        if missing:
            for name in missing[:50]:
                error(f"Tracked file is missing from working tree: {name}")

            if len(missing) > 50:
                error(
                    f"{len(missing) - 50} additional missing tracked files "
                    "were not individually listed."
                )

        if oversized:
            for name in oversized[:50]:
                warning(f"Large tracked file ({name}).")

        if not missing:
            passed(f"Checked {len(tracked)} tracked Git paths.")

    except RuntimeError as exc:
        error(f"Unable to inspect tracked files: {exc}")


def check_repository_filesystem() -> None:
    ignored_directories = {
        ".git",
        "node_modules",
        ".venv",
        "venv",
        "__pycache__",
        ".next",
        "dist",
        "build",
        "coverage",
    }

    scanned = 0
    symlink_directories: list[str] = []

    for current, dirnames, filenames in os.walk(
        ROOT,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)
        retained: list[str] = []

        for dirname in dirnames:
            child = current_path / dirname

            if dirname in ignored_directories:
                continue

            if child.is_symlink():
                symlink_directories.append(display(child))
                continue

            retained.append(dirname)

        dirnames[:] = retained

        for filename in filenames:
            scanned += 1

            if scanned > MAX_SCAN_FILES:
                warning(
                    f"Filesystem scan stopped at {MAX_SCAN_FILES} entries."
                )
                break

        if scanned > MAX_SCAN_FILES:
            break

    for name in symlink_directories[:50]:
        warning(f"Symlinked directory found: {name}")

    if len(symlink_directories) > 50:
        warning(
            f"{len(symlink_directories) - 50} additional symlinked "
            "directories were not individually listed."
        )

    passed(f"Scanned {scanned} filesystem entries.")


def load_json_file(path: Path) -> dict[str, Any] | None:
    try:
        if path.is_symlink():
            raise ValueError("File must not be a symbolic link.")

        metadata = path.lstat()

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError("Path is not a regular file.")

        if metadata.st_size > MAX_FILE_BYTES:
            raise ValueError("File exceeds the 10 MB validation limit.")

        resolved = path.resolve(strict=True)

        if not is_within(resolved, ROOT):
            raise ValueError("File resolves outside the repository.")

        raw = resolved.read_bytes()

        if not raw:
            raise ValueError("JSON file is empty.")

        content = raw.decode("utf-8-sig")

        def unique_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
            result: dict[str, Any] = {}

            for key, value in pairs:
                if key in result:
                    raise ValueError(f"Duplicate JSON key: {key!r}")
                result[key] = value

            return result

        def reject_constant(value: str) -> None:
            raise ValueError(
                f"Non-standard JSON constant: {value}"
            )

        data = json.loads(
            content,
            object_pairs_hook=unique_keys,
            parse_constant=reject_constant,
        )

        if not isinstance(data, dict):
            raise ValueError("JSON root must be an object.")

        return data

    except (
        OSError,
        UnicodeError,
        ValueError,
        json.JSONDecodeError,
        RecursionError,
    ) as exc:
        error(f"{display(path)}: {exc}")
        return None


def check_package_metadata() -> None:
    package_path = ROOT / "package.json"

    if not package_path.exists():
        warning("Root package.json is not present.")
        return

    package = load_json_file(package_path)

    if package is None:
        return

    name = package.get("name")
    version = package.get("version")
    package_type = package.get("type")
    engines = package.get("engines", {})
    scripts = package.get("scripts", {})

    if not isinstance(name, str) or not name.strip():
        error("package.json: 'name' must be a non-empty string.")

    if not isinstance(version, str) or not re.fullmatch(
        r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?",
        version,
    ):
        error("package.json: 'version' must be valid semantic version syntax.")

    if package_type not in {"module", "commonjs"}:
        warning(
            "package.json: explicitly declare 'type' as module or commonjs."
        )

    if not isinstance(engines, dict):
        error("package.json: 'engines' must be an object.")
    else:
        node_engine = engines.get("node")

        if not isinstance(node_engine, str) or not node_engine.strip():
            warning("package.json: Node.js engine requirement is not declared.")

        npm_engine = engines.get("npm")

        if npm_engine is not None and not isinstance(npm_engine, str):
            error("package.json: engines.npm must be a string.")

    if not isinstance(scripts, dict):
        error("package.json: 'scripts' must be an object.")
    else:
        for script_name, script_value in scripts.items():
            if not isinstance(script_name, str) or not isinstance(script_value, str):
                error("package.json: script names and values must be strings.")
                break

    if package_type == "module":
        passed("package.json declares ESM module mode.")

    passed("Root package.json metadata parsed.")


def check_lockfiles() -> None:
    package_path = ROOT / "package.json"

    if not package_path.is_file():
        skipped("JavaScript lockfile check: package.json not present.")
        return

    supported = (
        "package-lock.json",
        "npm-shrinkwrap.json",
        "pnpm-lock.yaml",
        "yarn.lock",
    )

    found = [
        filename
        for filename in supported
        if (ROOT / filename).is_file()
    ]

    if len(found) == 0:
        warning("No supported JavaScript dependency lockfile was found.")
    elif len(found) > 1:
        warning(
            "Multiple JavaScript lockfiles found: "
            + ", ".join(found)
            + ". Use one canonical package manager."
        )
    else:
        passed(f"Dependency lockfile found: {found[0]}")

    package_lock = ROOT / "package-lock.json"

    if package_lock.is_file():
        lock_data = load_json_file(package_lock)

        if lock_data is not None:
            lock_version = lock_data.get("lockfileVersion")

            if not isinstance(lock_version, (int, float)):
                error("package-lock.json: lockfileVersion is missing or invalid.")
            else:
                passed(
                    f"package-lock.json lockfileVersion={lock_version}."
                )


def check_required_project_paths() -> None:
    # These are core structural paths, not a complete application manifest.
    required_directories = (
        ".github",
        ".husky",
    )

    for name in required_directories:
        path = ROOT / name

        if not path.is_dir() or path.is_symlink():
            error(f"Required project directory is missing or unsafe: {name}")
        else:
            passed(f"Required directory exists: {name}")

    required_hooks = (
        ".husky/pre-commit",
        ".husky/commit-msg",
    )

    for name in required_hooks:
        path = ROOT / name

        if not path.is_file() or path.is_symlink():
            warning(f"Expected Git hook file is missing or unsafe: {name}")
        else:
            passed(f"Git hook file exists: {name}")


def check_python_project_metadata() -> None:
    pyproject = ROOT / "pyproject.toml"
    requirements = ROOT / "requirements.txt"

    if not pyproject.exists() and not requirements.exists():
        skipped("Python project metadata not present.")
        return

    if pyproject.exists():
        if pyproject.is_symlink() or not pyproject.is_file():
            error("pyproject.toml is not a regular file.")
        elif pyproject.stat().st_size > MAX_FILE_BYTES:
            error("pyproject.toml exceeds the 10 MB size limit.")
        else:
            try:
                content = pyproject.read_text(encoding="utf-8")
                if not content.strip():
                    error("pyproject.toml is empty.")
                else:
                    passed("pyproject.toml is readable and non-empty.")
            except (OSError, UnicodeError) as exc:
                error(f"Cannot read pyproject.toml: {exc}")

    if requirements.exists():
        if requirements.is_symlink() or not requirements.is_file():
            error("requirements.txt is not a regular file.")
        else:
            passed("requirements.txt exists.")


def check_husky_configuration() -> None:
    config_dir = ROOT / ".husky" / "config"

    if not config_dir.exists():
        warning(".husky/config directory is missing.")
        return

    if config_dir.is_symlink() or not config_dir.is_dir():
        error(".husky/config must be a real directory.")
        return

    required = (
        "hooks.json",
        "branch-rules.json",
        "commit-rules.json",
        "security-rules.json",
        "validation-rules.json",
    )

    for filename in required:
        path = config_dir / filename

        if not path.is_file() or path.is_symlink():
            error(f"Required Husky configuration is missing: {filename}")
            continue

        data = load_json_file(path)

        if data is not None:
            passed(f"Valid Husky configuration: {filename}")


def run_validator(script: Path, arguments: list[str], label: str) -> None:
    if not script.exists():
        skipped(f"{label} validator is not installed.")
        return

    if script.is_symlink() or not script.is_file():
        error(f"{label} validator path is unsafe.")
        return

    try:
        result = subprocess.run(
            [str(script), *arguments],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
            timeout=180,
        )
    except subprocess.TimeoutExpired:
        error(f"{label} validator timed out.")
        return
    except OSError as exc:
        error(f"Unable to run {label} validator: {exc}")
        return

    stdout = result.stdout.decode("utf-8", errors="replace").strip()
    stderr = result.stderr.decode("utf-8", errors="replace").strip()

    if stdout:
        print(stdout)

    if stderr:
        print(stderr, file=sys.stderr)

    if result.returncode != 0:
        error(f"{label} validator failed with exit code {result.returncode}.")
    else:
        passed(f"{label} validator completed successfully.")


def check_git_integrity() -> None:
    try:
        result = git(
            "fsck",
            "--full",
            "--no-reflogs",
            timeout=180,
        )

        output = result.stdout.decode(
            "utf-8",
            errors="replace",
        ).strip()

        if output:
            for line in output.splitlines()[:30]:
                print(f"[MedOrbits][GIT] {line}")

        passed("Git object database integrity check completed.")

    except RuntimeError as exc:
        error(f"Git object database check failed: {exc}")


def check_profile() -> None:
    print(f"[MedOrbits] Repository validation profile: {PROFILE}")

    if PROFILE == "standard":
        return

    config_validator = ROOT / ".husky/scripts/validation/validate-config.sh"
    json_validator = ROOT / ".husky/scripts/validation/validate-json.sh"

    run_validator(
        config_validator,
        ["--strict"],
        "Configuration",
    )

    run_validator(
        json_validator,
        ["--all", "--strict"],
        "JSON",
    )

    if PROFILE == "ci":
        check_git_integrity()


def print_report() -> int:
    for item in WARNINGS:
        print(f"[MedOrbits][WARN] {item}", file=sys.stderr)

    if ERRORS:
        for item in ERRORS:
            print(f"[MedOrbits][ERROR] {item}", file=sys.stderr)

        print(
            f"[MedOrbits] Repository validation FAILED: "
            f"{len(ERRORS)} error(s), {len(WARNINGS)} warning(s), "
            f"{CHECKS_PASSED} passed, {CHECKS_SKIPPED} skipped.",
            file=sys.stderr,
        )
        return EXIT_FAILURE

    print(
        f"[MedOrbits] Repository validation PASSED: "
        f"{CHECKS_PASSED} passed, {CHECKS_SKIPPED} skipped, "
        f"{len(WARNINGS)} warning(s)."
    )
    return 0


def main() -> int:
    global ROOT, PROFILE

    root_value = os.environ.get("MEDORBITS_REPO_ROOT")
    PROFILE = os.environ.get("MEDORBITS_REPO_PROFILE", "standard")

    if not root_value:
        print("[MedOrbits][ERROR] Repository root is missing.", file=sys.stderr)
        return EXIT_INVOCATION

    if PROFILE not in {"standard", "strict", "ci"}:
        print("[MedOrbits][ERROR] Invalid validation profile.", file=sys.stderr)
        return EXIT_INVOCATION

    try:
        ROOT = Path(root_value).resolve(strict=True)

        if not ROOT.is_dir():
            raise ValueError("Repository root is not a directory.")

    except (OSError, RuntimeError, ValueError) as exc:
        print(
            f"[MedOrbits][ERROR] Repository root is invalid: {exc}",
            file=sys.stderr,
        )
        return EXIT_REPOSITORY

    print("[MedOrbits] Starting repository integrity validation.")

    check_python_version()
    check_git_version()
    check_git_repository()
    check_tracked_files()
    check_repository_filesystem()
    check_required_project_paths()
    check_package_metadata()
    check_lockfiles()
    check_python_project_metadata()
    check_husky_configuration()

    if PROFILE in {"strict", "ci"}:
        check_profile()

    return print_report()


raise SystemExit(main())
PY
