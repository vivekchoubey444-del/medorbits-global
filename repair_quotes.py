from __future__ import annotations

import subprocess
import sys
from pathlib import Path

EXCLUDED_DIRS = {
    “.git”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “.next”,
    “.nuxt”,
    “dist”,
    “build”,
    “coverage”,
    “.tox”,
    “.mypy_cache”,
    “.pytest_cache”,
    “.ruff_cache”,
    “.pyright”,
}

REPLACEMENTS = {
    “\u201c”: ‘”’,  # Left curly double quotation mark
    “\u201d”: ‘”’,  # Right curly double quotation mark
}


def get_python_files() -> list[Path]:
    result = subprocess.run(
        [“git”, “ls-files”, “-co”, “—exclude-standard”, “-z”],
        check=True,
        capture_output=True,
    )

    files: list[Path] = []

    for raw_path in result.stdout.split(b”\0”):
        if not raw_path:
            continue

        path = Path(raw_path.decode(“utf-8”))

        if path.suffix not in {“.py”, “.pyi”}:
            continue

        if any(part in EXCLUDED_DIRS for part in path.parts):
            continue

        if path.is_symlink() or not path.is_file():
            continue

        files.append(path)

    return sorted(set(files))


def repair_file(path: Path) -> bool:
    try:
        source = path.read_text(encoding=“utf-8”)
    except (OSError, UnicodeDecodeError) as error:
        print(f”SKIP: {path}: {error}”, file=sys.stderr)
        return False

    corrected = source

    for old, new in REPLACEMENTS.items():
        corrected = corrected.replace(old, new)

    if corrected == source:
        return False

    path.write_text(corrected, encoding=“utf-8”, newline=“”)
    print(f”REPAIRED: {path}”)
    return True


def validate_file(path: Path) -> str | None:
    try:
        source = path.read_text(encoding=“utf-8”)
        compile(source, str(path), “exec”)
    except (SyntaxError, UnicodeDecodeError, OSError) as error:
        return f”{path}: {error}”

    return None


def main() -> int:
    files = get_python_files()
    repaired = sum(repair_file(path) for path in files)

    errors = [
        error
        for path in files
        if (error := validate_file(path)) is not None
    ]

    print()
    print(“=“ * 60)
    print(f”Python files scanned : {len(files)}”)
    print(f”Files modified       : {repaired}”)
    print(f”Syntax errors        : {len(errors)}”)
    print(“=“ * 60)

    if errors:
        for error in errors:
            print(f”ERROR: {error}”, file=sys.stderr)

        return 1

    print(“SUCCESS: All scanned Python files compile.”)
    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
