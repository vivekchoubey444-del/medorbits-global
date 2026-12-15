#!/usr/bin/env python3
“””
MedOrbits Repository Tool Factory
File: tools/tool_factory.py
Version: 3.5.0
Python: >= 3.10
Dependencies: Python standard library only
Purpose:
    - Initialize repository tool documentation and catalog.
    - Scaffold new Python maintenance tools.
    - Recommend repository automation tools.
    - Audit Python and JSON files.
    - Generate optional audit reports.
Security:
    - Dry-run by default.
    - Existing files are never overwritten.
    - Python files are parsed, never imported or executed.
    - JSON files are validated, never modified.
    - Symlinked paths are rejected for generated files.
    - No network requests or package installations.
“””
from __future__ import annotations
import argparse
import ast
import json
import keyword
import os
import re
import stat
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
# =============================================================================
# 01. VERSION AND CONFIGURATION
# =============================================================================
VERSION = “3.5.0”
MAX_AUDIT_FILE_SIZE = 5 * 1024 * 1024
DEFAULT_MAX_FILES = 5000
MAX_FILES_LIMIT = 100_000
MAX_TOOL_NAME_LENGTH = 64
MAX_DESCRIPTION_LENGTH = 2000
IGNORED_DIRS = {
    “.git”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “node_modules”,
    “dist”,
    “build”,
    “coverage”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “.turbo”,
    “vendor”,
    “.repair-backups”,
    “repository-reports”,
}
REPORT_RELATIVE = (
    Path(“repository-reports”)
    / “tool-factory-report.json”
)
# =============================================================================
# 02. TOOL CATALOG
# =============================================================================
CATALOG = [
    {
        “name”: “repository_health”,
        “priority”: “high”,
        “purpose”: “Check repository structure and consistency.”,
    },
    {
        “name”: “validate_json”,
        “priority”: “high”,
        “purpose”: “Validate JSON files and optional schemas.”,
    },
    {
        “name”: “validate_html”,
        “priority”: “high”,
        “purpose”: “Check HTML structure, metadata, and references.”,
    },
    {
        “name”: “check_internal_links”,
        “priority”: “high”,
        “purpose”: “Find broken local links.”,
    },
    {
        “name”: “asset_reference_audit”,
        “priority”: “high”,
        “purpose”: “Find missing CSS, JavaScript, image, and font assets.”,
    },
    {
        “name”: “security_audit”,
        “priority”: “high”,
        “purpose”: “Flag suspicious patterns for manual review.”,
    },
    {
        “name”: “accessibility_audit”,
        “priority”: “medium”,
        “purpose”: “Flag common accessibility issues.”,
    },
    {
        “name”: “seo_audit”,
        “priority”: “medium”,
        “purpose”: “Check titles, descriptions, headings, and canonical metadata.”,
    },
    {
        “name”: “i18n_audit”,
        “priority”: “medium”,
        “purpose”: “Check translation-key consistency.”,
    },
    {
        “name”: “data_catalog_builder”,
        “priority”: “medium”,
        “purpose”: “Catalog JSON files and their top-level keys.”,
    },
    {
        “name”: “documentation_builder”,
        “priority”: “medium”,
        “purpose”: “Build a local documentation index.”,
    },
    {
        “name”: “dependency_inventory”,
        “priority”: “medium”,
        “purpose”: “Inventory dependencies without installing packages.”,
    },
    {
        “name”: “release_readiness”,
        “priority”: “medium”,
        “purpose”: “Check release documentation, tests, and workflows.”,
    },
    {
        “name”: “backup_manifest”,
        “priority”: “medium”,
        “purpose”: “Create checksums for selected repository files.”,
    },
    {
        “name”: “test_inventory”,
        “priority”: “medium”,
        “purpose”: “List tests and summarize test functions.”,
    },
]
# =============================================================================
# 03. GENERATED DOCUMENTATION
# =============================================================================
README = “””# MedOrbits Repository Tools
This directory contains repository maintenance and validation utilities.
## Tool Factory
```bash
python tools/tool_factory.py —init
python tools/tool_factory.py —init —apply
python tools/tool_factory.py —audit
python tools/tool_factory.py —audit —strict
python tools/tool_factory.py —audit —report
python tools/tool_factory.py —audit —report —apply
python tools/tool_factory.py —recommend
python tools/tool_factory.py —scaffold validate_json
python tools/tool_factory.py —scaffold validate_json —apply
python tools/tool_factory.py —scaffold validate_json —description “Validate JSON files”

Safety

* Operations are dry-run by default.
* Use –apply to create new files.
* Existing files are never overwritten.
* Python files are parsed, never imported or executed.
* JSON files are validated but never modified.
* Symlinked output paths are rejected.
* No network requests or package installations are performed.
* Reports are created only when explicitly requested.

Runtime

* Python 3.10 or newer.
* Python standard library only. “””

=============================================================================

04. EXCEPTIONS AND GENERAL UTILITIES

=============================================================================

class FactoryError(Exception): “”“Expected configuration or filesystem error.”””

def utc_now() -> str: “”“Return an ISO 8601 UTC timestamp.”””

return datetime.now(timezone.utc).isoformat()

def relative_to_root( root: Path, candidate: Path, ) -> str: “”“Return a repository-relative path when possible.”””

try: return candidate.relative_to(root).as_posix() except ValueError: return str(candidate)

def validate_root(raw_root: Path) -> Path: “”“Validate and resolve the repository root.”””

expanded = raw_root.expanduser()

if expanded.is_symlink(): raise FactoryError( f”Repository root must not be a symlink: “ )

try: if not expanded.exists() or not expanded.is_dir(): raise FactoryError( f”Repository root is not a directory: “ )

root = expanded.resolve(strict=True)

except OSError as exc: raise FactoryError( f”Unable to resolve repository root: “ ) from exc

if not os.access(root, os.R_OK | os.X_OK): raise FactoryError( f”Repository root is not accessible: “ )

return root

=============================================================================

05. PATH AND FILESYSTEM SECURITY

=============================================================================

def validate_relative_path(relative_path: Path) -> None: “”“Reject absolute paths and parent-directory traversal.”””

if relative_path.is_absolute(): raise FactoryError( f”Absolute paths are not permitted: “ )

if not relative_path.parts: raise FactoryError( “An empty relative path is not permitted.” )

if any(part in .. for part in relative_path.parts): raise FactoryError( f”Unsafe relative path: “ )

def ensure_no_symlink_path( root: Path, target: Path, ) -> None: “”“Reject paths outside the repository or containing symlinks.”””

try: relative = target.relative_to(root) except ValueError as exc: raise FactoryError( f”Path escapes repository root: “ ) from exc

current = root

for part in relative.parts: current = current / part

try: if current.is_symlink(): raise FactoryError( f”Symlinked path is not permitted: “ ) except OSError as exc: raise FactoryError( f”Unable to inspect path : “ ) from exc

def fsync_directory(directory: Path) -> None: “”“Synchronize directory metadata where supported.”””

if not hasattr(os, “O_DIRECTORY”): return

descriptor = None

try: descriptor = os.open( directory, os.O_RDONLY | os.O_DIRECTORY, ) os.fsync(descriptor)

except OSError: pass

finally: if descriptor is not None: os.close(descriptor)

=============================================================================

06. SAFE FILE CREATION

=============================================================================

def create_file( root: Path, relative_path: Path, content: str, apply: bool, ) -> str: “”” Create a new UTF-8 file without overwriting existing files.

Uses exclusive creation and rejects symlinked path components. “””

validate_relative_path(relative_path)

target = root / relative_path

ensure_no_symlink_path(root, target)

try: if target.exists(): return f”EXISTS “

except OSError as exc: raise FactoryError( f”Unable to inspect target : “ ) from exc

if not apply: return f”WOULD CREATE “

try: target.parent.mkdir( parents=True, exist_ok=True, )

ensure_no_symlink_path(root, target)

flags = ( os.O_WRONLY | os.O_CREAT | os.O_EXCL )

if hasattr(os, “O_NOFOLLOW”): flags |= os.O_NOFOLLOW

descriptor = os.open( target, flags, ( stat.S_IRUSR | stat.S_IWUSR | stat.S_IRGRP | stat.S_IROTH ), )

try: with os.fdopen( descriptor, “w”, encoding=“utf-8”, newline=”\n”, ) as handle: handle.write(content) handle.flush() os.fsync(handle.fileno())

except BaseException: try: target.unlink(missing_ok=True) except OSError: pass

raise

fsync_directory(target.parent)

except FileExistsError: return f”EXISTS “

except OSError as exc: raise FactoryError( f”Unable to create : “ ) from exc

return f”CREATED “

=============================================================================

07. PYTHON TOOL TEMPLATE GENERATOR

=============================================================================

def make_python_template( tool_name: str, description: str, ) -> str: “”“Generate a valid Python tool without embedding unsafe source text.”””

safe_description = description.strip()

if not safe_description: safe_description = “Repository maintenance utility.”

if len(safe_description) > MAX_DESCRIPTION_LENGTH: raise FactoryError( f”Description exceeds characters.” )

try: safe_description.encode(“utf-8”, errors=“strict”) except UnicodeEncodeError as exc: raise FactoryError( “Description contains invalid Unicode data.” ) from exc

lines = [ “#!/usr/bin/env python3”, ‘”””’, tool_name, “Generated by MedOrbits Tool Factory.”, ‘”””’, “”, “from future import annotations”, “”, “import argparse”, “import sys”, “from pathlib import Path”, “”, f”DESCRIPTION = “, “”, “”, “def parse_args() -> argparse.Namespace:”, “ parser = argparse.ArgumentParser(description=DESCRIPTION)”, ’ parser.add_argument(”–root”, type=Path, default=Path.cwd())’, “ return parser.parse_args()”, “”, “”, “def main() -> int:”, “ args = parse_args()”, “ root = args.root.expanduser()”, “”, “ if root.is_symlink():”, ’ print(“Repository root must not be a symlink.”, file=sys.stderr)’, “ return 2”, “”, “ try:”, “ root = root.resolve(strict=True)”, “ except OSError as exc:”, ’ print(f”Invalid repository root: “, file=sys.stderr)’, “ return 2”, “”, “ if not root.is_dir():”, ’ print(f”Not a directory: “, file=sys.stderr)’, “ return 2”, “”, f” print()”, ’ print(f”Description: “)’, ’ print(f”Repository: “)’, “ return 0”, “”, “”, ‘if name == “main”:’, “ raise SystemExit(main())”, “”, ]

return “\n”.join(lines)

=============================================================================

08. REPOSITORY FILE DISCOVERY

=============================================================================

def discover_files( root: Path, max_files: int, ) -> tuple[list[Path], bool]: “”” Discover regular files without following directory symlinks.

Returns: A sorted file list and an incomplete-scan indicator. “””

found: list[Path] = []

def on_walk_error(error: OSError) -> None: raise FactoryError( f”Repository scan failed: “ ) from error

for current, directories, filenames in os.walk( root, topdown=True, followlinks=False, onerror=on_walk_error, ): current_path = Path(current)

safe_directories = []

for name in directories: candidate = current_path / name

try: if name in IGNORED_DIRS: continue

if candidate.is_symlink(): continue

safe_directories.append(name)

except OSError: continue

directories[:] = sorted(safe_directories)

for filename in sorted(filenames): candidate = current_path / filename

try: if candidate.is_symlink(): continue

if not candidate.is_file(): continue

found.append(candidate)

except OSError: continue

Collect one additional file to distinguish a complete scan

from a scan that actually exceeded the configured limit.

if len(found) > max_files: return sorted(found[:max_files]), True

return sorted(found), False

=============================================================================

09. AUDIT ISSUE BUILDER

=============================================================================

def make_issue( severity: str, path: Path, root: Path, message: str, line: int | None = None, ) -> dict[str, Any]: “”“Create a consistent audit finding.”””

issue: dict[str, Any] =