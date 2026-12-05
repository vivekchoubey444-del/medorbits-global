
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits -- Python Repository Manager
# File: /PYTHON.sh
# Requirements: Bash 4+, Python 3.10+, Git (optional)
#
# Usage:
#   bash PYTHON.sh
#   bash PYTHON.sh --force
#   bash PYTHON.sh --compile
#   bash PYTHON.sh --force --compile
#   bash PYTHON.sh --commit
#
# --force    Replace only managed baseline files, preserving unique backups.
# --compile  Compile Python source without generating __pycache__ files.
# --commit   Commit only files changed by this script; never pushes.
# --help     Display usage.
#
# Safety:
#   - Does not install dependencies.
#   - Does not deploy or access remote Git repositories.
#   - Does not modify existing files without --force.
#   - Does not automatically replace existing compatible_share.py.
#   - Does not commit pre-existing staged changes.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 022

FORCE=false
COMPILE=false
COMMIT=false

CREATED=0
SKIPPED=0
UPDATED=0
FAILURES=0

ROOT=""
TEMP_FILES=()
MANAGED_PATHS=()

log() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 1
}

cleanup() {
    local file

    for file in "${TEMP_FILES[@]}"; do
        if [[ -n "$file" && -f "$file" ]]; then
            rm -f -- "$file"
        fi
    done
}

trap cleanup EXIT

usage() {
    cat <<'EOF'
MedOrbits Python Repository Manager

Usage:
  bash PYTHON.sh [options]

Options:
  --force       Replace managed files and preserve unique backups.
  --compile     Compile Python source without generating bytecode files.
  --commit      Commit only files changed by this script.
  --help        Show this help.

Examples:
  bash PYTHON.sh
  bash PYTHON.sh --compile
  bash PYTHON.sh --force --compile
  bash PYTHON.sh --commit

No dependencies are installed automatically.
No remote Git operations or deployments are performed.
EOF
}

# ----------------------------------------------------------------------
# Argument parsing
# ----------------------------------------------------------------------

while (($#)); do
    case "$1" in
        --force)
            FORCE=true
            ;;
        --compile)
            COMPILE=true
            ;;
        --commit)
            COMMIT=true
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            die "Unknown argument: $1"
            ;;
    esac
    shift
done

# ----------------------------------------------------------------------
# Repository detection
# ----------------------------------------------------------------------

if ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    :
else
    ROOT="$(pwd -P)"
fi

ROOT="$(cd "$ROOT" && pwd -P)"
cd "$ROOT"

if [[ "$COMMIT" == true ]]; then
    git rev-parse --is-inside-work-tree >/dev/null 2>&1 ||
        die "--commit requires a Git repository."

    if ! git diff --cached --quiet; then
        die "Existing staged changes detected. Commit or unstage them before using --commit."
    fi
fi

command -v python3 >/dev/null 2>&1 ||
    die "Python 3 is required."

PYTHON_VERSION="$(
    python3 -c 'import sys; print(".".join(map(str, sys.version_info[:2])))'
)"

python3 - <<'PY'
import sys

if sys.version_info < (3, 10):
    raise SystemExit("Python 3.10 or later is required.")
PY

log "Repository: $ROOT"
log "Python: $PYTHON_VERSION"
log "Force mode: $FORCE"
log "Compile mode: $COMPILE"
log "Commit mode: $COMMIT"

# ----------------------------------------------------------------------
# Safe path validation
# ----------------------------------------------------------------------

validate_managed_path() {
    local relative_path="$1"
    local parent
    local current
    local component
    local -a components

    [[ -n "$relative_path" ]] ||
        die "Empty managed path."

    [[ "$relative_path" != /* ]] ||
        die "Absolute managed paths are not permitted: $relative_path"

    [[ "$relative_path" != *".."* ]] ||
        die "Parent-directory references are not permitted: $relative_path"

    parent="$(dirname "$relative_path")"
    IFS='/' read -r -a components <<< "$parent"

    current="$ROOT"

    for component in "${components[@]}"; do
        [[ -n "$component" && "$component" != "." ]] || continue

        current="$current/$component"

        if [[ -L "$current" ]]; then
            die "Refusing to write through a symbolic-link directory: $current"
        fi

        if [[ -e "$current" && ! -d "$current" ]]; then
            die "Expected a directory but found another file: $current"
        fi
    done

    local target="$ROOT/$relative_path"

    if [[ -L "$target" ]]; then
        die "Refusing to replace a symbolic link: $target"
    fi

    if [[ -e "$target" && ! -f "$target" ]]; then
        die "Managed target is not a regular file: $target"
    fi
}

# ----------------------------------------------------------------------
# Managed file writer
# ----------------------------------------------------------------------

write_managed_file() {
    local relative_path="$1"
    local target="$ROOT/$relative_path"
    local parent
    local temporary
    local backup

    validate_managed_path "$relative_path"

    parent="$(dirname "$target")"

    mkdir -p -- "$parent"

    if [[ -e "$target" && "$FORCE" != true ]]; then
        log "Preserved existing file: $relative_path"
        SKIPPED=$((SKIPPED + 1))
        return 0
    fi

    if [[ -e "$target" && "$FORCE" == true ]]; then
        backup="$(mktemp "${target}.bak.XXXXXX")"

        cp -p -- "$target" "$backup"
        chmod 600 "$backup"

        warn "Backup created: ${backup#"$ROOT"/}"
        UPDATED=$((UPDATED + 1))
    else
        CREATED=$((CREATED + 1))
    fi

    temporary="$(mktemp "$parent/.python.XXXXXX")"
    TEMP_FILES+=("$temporary")

    cat > "$temporary"

    chmod 644 "$temporary"

    mv -f -- "$temporary" "$target"

    MANAGED_PATHS+=("$relative_path")

    log "Written: $relative_path"
}

# ----------------------------------------------------------------------
# Directory structure
# ----------------------------------------------------------------------

directories=(
    "python/medorbits_tools"
    "python/scripts"
    "python/tests"
    "local-agent/tools"
    "tests/python"
    "reports/python"
    "scripts"
)

for directory in "${directories[@]}"; do
    if [[ -L "$ROOT/$directory" ]]; then
        die "Refusing to use symbolic-link directory: $directory"
    fi

    mkdir -p -- "$ROOT/$directory"
done

# ----------------------------------------------------------------------
# Python package
# ----------------------------------------------------------------------

write_managed_file "python/medorbits_tools/__init__.py" <<'PY'
"""MedOrbits reusable Python utilities."""

__version__ = "1.0.0"
PY

write_managed_file "python/medorbits_tools/config.py" <<'PY'
"""Environment-backed configuration helpers."""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """Non-secret application configuration."""

    environment: str = "development"
    log_level: str = "INFO"
    api_base_url: str = ""

    @classmethod
    def from_environment(cls) -> "Settings":
        """Build settings from supported environment variables."""
        return cls(
            environment=os.getenv("APP_ENV", "development"),
            log_level=os.getenv("LOG_LEVEL", "INFO"),
            api_base_url=os.getenv("API_BASE_URL", ""),
        )
PY

write_managed_file "python/medorbits_tools/logging_config.py" <<'PY'
"""Standard-library logging configuration."""

from __future__ import annotations

import logging
import os


def configure_logging() -> None:
    """Configure application logging without exposing secrets."""
    level_name = os.getenv("LOG_LEVEL", "INFO").upper()
    level = getattr(logging, level_name, logging.INFO)

    if not isinstance(level, int):
        level = logging.INFO

    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
PY

# ----------------------------------------------------------------------
# Python entry point
# ----------------------------------------------------------------------

write_managed_file "python/main.py" <<'PY'
#!/usr/bin/env python3
"""MedOrbits Python utility entry point."""

from __future__ import annotations

import argparse
import json
import sys


def main() -> int:
    parser = argparse.ArgumentParser(
        description="MedOrbits Python tools."
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Print a JSON health report.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version="MedOrbits Python tools 1.0.0",
    )

    args = parser.parse_args()

    if args.check:
        print(
            json.dumps(
                {
                    "application": "MedOrbits",
                    "status": "ok",
                    "python_version": sys.version.split()[0],
                },
                indent=2,
            )
        )
    else:
        parser.print_help()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY

# ----------------------------------------------------------------------
# Python tests
# ----------------------------------------------------------------------

write_managed_file "python/tests/test_smoke.py" <<'PY'
"""Smoke tests for MedOrbits Python tools."""

import unittest

from medorbits_tools.config import Settings


class SettingsTests(unittest.TestCase):
    def test_defaults_are_available(self) -> None:
        settings = Settings()

        self.assertEqual(settings.environment, "development")
        self.assertEqual(settings.log_level, "INFO")

    def test_environment_factory(self) -> None:
        settings = Settings.from_environment()

        self.assertTrue(settings.environment)


if __name__ == "__main__":
    unittest.main()
PY

# ----------------------------------------------------------------------
# Development requirements
# ----------------------------------------------------------------------

write_managed_file "python/requirements-dev.txt" <<'TXT'
# Optional development dependencies.
# Review and pin versions when changing this file.

pytest==8.4.2
TXT

# ----------------------------------------------------------------------
# Python syntax and compilation validator
# ----------------------------------------------------------------------

write_managed_file "scripts/validate-python.py" <<'PY'
#!/usr/bin/env python3
"""Validate Python syntax throughout a repository."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

IGNORED = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    "dist",
    "build",
    "coverage",
    ".tox",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    ".next",
    ".cache",
    "site-packages",
}


def discover_python_files(root: Path):
    """Yield Python files without traversing excluded directories."""
    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        directories[:] = [
            name
            for name in directories
            if name not in IGNORED
            and not (Path(current) / name).is_symlink()
        ]

        for filename in filenames:
            if not filename.endswith(".py"):
                continue

            path = Path(current) / filename

            if path.is_symlink() or not path.is_file():
                continue

            yield path


def validate_file(path: Path, root: Path, compile_source: bool) -> str | None:
    """Validate one Python file."""
    try:
        source = path.read_text(encoding="utf-8-sig")

        if compile_source:
            compile(source, str(path), "exec")
        else:
            compile(source, str(path), "exec")

    except SyntaxError as exc:
        line = exc.lineno or 1

        try:
            relative = path.relative_to(root)
        except ValueError:
            relative = path

        print(f"\n--- {relative}:{line} ---")

        try:
            lines = source.splitlines()

            start = max(1, line - 2)
            end = min(len(lines), line + 2)

            for number in range(start, end + 1):
                marker = ">>" if number == line else "  "
                print(f"{marker} {number:4}: {lines[number - 1]}")

        except (NameError, IndexError):
            pass

        return f"{relative}:{line}: {exc.msg}"

    except (OSError, UnicodeError) as exc:
        return f"{path}: cannot read source: {exc}"

    return None


def main() -> int:
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--compile",
        action="store_true",
        help="Compile source without generating bytecode files.",
    )

    args = parser.parse_args()

    root = Path.cwd().resolve()
    errors: list[str] = []
    checked = 0

    for path in discover_python_files(root):
        checked += 1

        error = validate_file(
            path,
            root,
            compile_source=args.compile,
        )

        if error:
            errors.append(error)

    report = {
        "repository": str(root),
        "files_checked": checked,
        "error_count": len(errors),
        "compile_mode": args.compile,
        "errors": errors,
    }

    report_dir = root / "reports" / "python"
    report_dir.mkdir(parents=True, exist_ok=True)

    report_path = report_dir / "syntax-report.json"

    report_path.write_text(
        json.dumps(report, indent=2) + "\n",
        encoding="utf-8",
    )

    print()
    print(f"Python files checked: {checked}")
    print(f"Syntax errors: {len(errors)}")
    print(f"Report: {report_path.relative_to(root)}")

    if errors:
        for error in errors:
            print(f"ERROR: {error}", file=sys.stderr)

        return 1

    print("Python syntax validation passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY

# ----------------------------------------------------------------------
# Compatible shared helper
#
# Never automatically replace an existing implementation.
# An existing JavaScript-in-Python file requires manual review.
# ----------------------------------------------------------------------

write_managed_file "local-agent/tools/compatible_share.py" <<'PY'
#!/usr/bin/env python3
"""MedOrbits compatible shared helpers."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any


class CompatibilityError(Exception):
    """Raised when a shared operation fails."""


def read_text(
    path: str | Path,
    *,
    max_bytes: int = 5_000_000,
) -> str:
    """Read a UTF-8 text file with a size limit."""
    target = Path(path)

    try:
        with target.open("rb") as stream:
            data = stream.read(max_bytes + 1)

    except OSError as exc:
        raise CompatibilityError(
            f"Cannot read {target}: {exc}"
        ) from exc

    if len(data) > max_bytes:
        raise CompatibilityError(
            f"File exceeds size limit: {target}"
        )

    try:
        return data.decode("utf-8")

    except UnicodeDecodeError as exc:
        raise CompatibilityError(
            f"Invalid UTF-8 file: {target}"
        ) from exc


def read_json(
    path: str | Path,
    *,
    max_bytes: int = 5_000_000,
) -> Any:
    """Read and parse JSON from a UTF-8 file."""
    try:
        return json.loads(
            read_text(path, max_bytes=max_bytes)
        )

    except json.JSONDecodeError as exc:
        raise CompatibilityError(
            f"Invalid JSON in {path}: "
            f"line {exc.lineno}, column {exc.colno}"
        ) from exc


def write_json(
    path: str | Path,
    data: Any,
) -> Path:
    """Write formatted JSON to a path."""
    target = Path(path)

    target.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    content = json.dumps(
        data,
        indent=2,
        ensure_ascii=False,
        allow_nan=False,
    )

    target.write_text(
        content + "\n",
        encoding="utf-8",
    )

    return target


def operation_result(
    success: bool,
    message: str,
    **details: Any,
) -> dict[str, Any]:
    """Create a consistent operation result."""
    return {
        "success": bool(success),
        "message": str(message),
        "details": details,
    }


if __name__ == "__main__":
    print("MedOrbits compatible shared utilities: PASS")
PY

# ----------------------------------------------------------------------
# Detect potentially incompatible existing files
# ----------------------------------------------------------------------

TARGET="local-agent/tools/compatible_share.py"

if [[ -f "$ROOT/$TARGET" ]]; then
    if grep -Eq \
        '^[[:space:]]*["'\'']use strict["'\''];?|^[[:space:]]*/\*' \
        "$ROOT/$TARGET"; then

        warn "$TARGET may contain JavaScript syntax."
        warn "Inspect it manually; this script will not overwrite an existing implementation."
    fi
fi

# ----------------------------------------------------------------------
# Syntax validation
# ----------------------------------------------------------------------

log "Running Python syntax validation..."

VALIDATOR_ARGS=()

if [[ "$COMPILE" == true ]]; then
    VALIDATOR_ARGS+=(--compile)
fi

if ! python3 scripts/validate-python.py "${VALIDATOR_ARGS[@]}"; then
    FAILURES=$((FAILURES + 1))
fi

# The validator creates or updates this report.
MANAGED_PATHS+=("reports/python/syntax-report.json")

# ----------------------------------------------------------------------
# Summary
# ----------------------------------------------------------------------

printf '\n'
log "Files created: $CREATED"
log "Files replaced: $UPDATED"
log "Existing files preserved: $SKIPPED"

if ((FAILURES > 0)); then
    die "Python validation failed. Review reports/python/syntax-report.json."
fi

# ----------------------------------------------------------------------
# Optional local Git commit
# ----------------------------------------------------------------------

if [[ "$COMMIT" == true ]]; then
    if ! git diff --cached --quiet; then
        die "Staged changes appeared during execution. Refusing to commit."
    fi

    if ((${#MANAGED_PATHS[@]} == 0)); then
        log "No managed files were changed."
        exit 0
    fi

    log "Staging only files managed by this script."

    git add -- "${MANAGED_PATHS[@]}"

    git diff --cached --check ||
        die "Staged whitespace validation failed."

    if git diff --cached --quiet; then
        log "No changes to commit."
    else
        git commit -m "fix: add MedOrbits Python utilities and validation"

        log "Local commit created successfully."
        log "No push or remote operation was performed."
    fi
fi

printf '\n'
log "PYTHON.sh completed successfully."
