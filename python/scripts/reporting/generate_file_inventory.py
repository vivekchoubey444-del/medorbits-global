#!/usr/bin/env python3
"""
MedOrbits Global -- Repository File Inventory Generator
=======================================================

Features:
- Recursive repository file discovery.
- File and directory metadata.
- SHA-256 checksums.
- File size in bytes and KB.
- Text encoding detection.
- Line counting.
- File type and extension classification.
- Git tracked / ignored / modified status.
- Hidden and executable file detection.
- Empty file detection.
- Python, JavaScript, TypeScript and JSON syntax checks.
- Duplicate file detection using SHA-256.
- Basic sensitive-file detection.
- CSV, JSON and Excel inventory exports.
- Exclusion patterns.
- Maximum file size protection.
- Optional Git integration.
- Summary statistics.
- Dry-run mode.

Default output:
    tools/repository-reports/file-inventory.csv

Python: 3.9+
Optional dependency:
    openpyxl>=3.1.2,<4.0.0

Examples:
    python src/python/scripts/generate_file_inventory.py

    python src/python/scripts/generate_file_inventory.py \
        --root . \
        --output tools/repository-reports/file-inventory.csv

    python src/python/scripts/generate_file_inventory.py \
        --format json \
        --output tools/repository-reports/file-inventory.json

    python src/python/scripts/generate_file_inventory.py \
        --format xlsx \
        --output tools/repository-reports/file-inventory.xlsx

    python src/python/scripts/generate_file_inventory.py \
        --include-ignored \
        --include-hidden

    python src/python/scripts/generate_file_inventory.py \
        --check-syntax \
        --check-security \
        --verbose
"""

from __future__ import annotations

import argparse
import ast
import csv
import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import tokenize

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass, fields
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger("medorbits.file_inventory")

VERSION = "1.0.0"

DEFAULT_EXCLUDED_DIRECTORIES = {
    ".git",
    "node_modules",
    "__pycache__",
    ".venv",
    "venv",
    "env",
    ".tox",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    ".next",
    ".nuxt",
    ".turbo",
    "coverage",
    "dist",
    "build",
    "vendor",
    ".idea",
    ".vscode-test",
}

DEFAULT_EXCLUDED_FILES = {
    ".DS_Store",
    "Thumbs.db",
    "desktop.ini",
}

DEFAULT_MAX_FILE_SIZE = 100 * 1024 * 1024

SENSITIVE_PATTERNS = [
    re.compile(r"(^|/)\.env($|\.)", re.IGNORECASE),
    re.compile(r"(^|/).*credentials.*", re.IGNORECASE),
    re.compile(r"(^|/).*secrets?.*", re.IGNORECASE),
    re.compile(r"(^|/).*private[-_]?key.*", re.IGNORECASE),
    re.compile(r"\.(pem|p12|pfx|key)$", re.IGNORECASE),
]

TEXT_EXTENSIONS = {
    ".py", ".pyi", ".js", ".jsx", ".mjs", ".cjs",
    ".ts", ".tsx", ".json", ".jsonc", ".yaml", ".yml",
    ".toml", ".ini", ".cfg", ".conf", ".env",
    ".md", ".rst", ".txt", ".csv", ".xml", ".html",
    ".htm", ".css", ".scss", ".sass", ".less",
    ".sh", ".bash", ".zsh", ".ps1", ".bat", ".cmd",
    ".sql", ".graphql", ".gql", ".go", ".rs", ".java",
    ".c", ".h", ".cpp", ".hpp", ".php", ".rb",
    ".swift", ".kt", ".dart", ".vue", ".svelte",
    ".properties", ".gradle", ".dockerfile",
}

SYNTAX_EXTENSIONS = {
    ".py",
    ".json",
    ".js",
    ".mjs",
    ".cjs",
    ".ts",
    ".tsx",
}


@dataclass
class FileRecord:
    file_id: str
    relative_path: str
    file_name: str
    directory: str
    extension: str
    file_type: str
    size_bytes: int
    size_kb: float
    sha256: str
    encoding: str
    line_count: Optional[int]
    git_status: str
    tracked: bool
    ignored: bool
    hidden: bool
    executable: bool
    empty_file: bool
    syntax_status: str
    json_status: str
    reference_status: str
    duplicate_status: str
    security_status: str
    last_modified: str
    last_scanned: str
    detected_by: str
    notes: str


@dataclass
class InventorySummary:
    generated_at: str
    repository_root: str
    total_files: int
    total_directories: int
    total_size_bytes: int
    total_size_mb: float
    tracked_files: int
    untracked_files: int
    ignored_files: int
    hidden_files: int
    executable_files: int
    empty_files: int
    duplicate_files: int
    sensitive_files: int
    syntax_errors: int
    extensions: dict[str, int]
    file_types: dict[str, int]


class InventoryError(Exception):
    """Base inventory exception."""


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def sha256_file(path: Path) -> str:
    """Calculate SHA-256 incrementally."""

    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def detect_encoding(path: Path) -> str:
    """Detect text encoding using BOM and UTF-8 validation."""

    try:
        with path.open("rb") as handle:
            sample = handle.read(65536)

        if sample.startswith(b"\xef\xbb\xbf"):
            return "utf-8-sig"

        if sample.startswith(b"\xff\xfe"):
            return "utf-16-le"

        if sample.startswith(b"\xfe\xff"):
            return "utf-16-be"

        sample.decode("utf-8")
        return "utf-8"

    except UnicodeDecodeError:
        return "binary"

    except OSError:
        return "unknown"


def count_lines(
    path: Path,
    encoding: str,
) -> Optional[int]:
    """Count lines in a text file."""

    if encoding in {"binary", "unknown"}:
        return None

    count = 0

    try:
        with path.open(
            "r",
            encoding=encoding,
            errors="replace",
            newline="",
        ) as handle:
            for _ in handle:
                count += 1

        return count

    except (OSError, UnicodeError):
        return None


def classify_file(path: Path) -> str:
    """Classify a file using its extension and name."""

    name = path.name.lower()
    extension = path.suffix.lower()

    if name in {"dockerfile", "containerfile"}:
        return "container"

    if name in {
        "makefile",
        "gnumakefile",
    }:
        return "build"

    if name in {
        "license",
        "licence",
        "notice",
    }:
        return "legal"

    if extension in {".py", ".pyi"}:
        return "python"

    if extension in {
        ".js", ".jsx", ".mjs", ".cjs",
        ".ts", ".tsx",
    }:
        return "javascript_typescript"

    if extension in {".json", ".jsonc"}:
        return "json"

    if extension in {".yaml", ".yml", ".toml", ".ini", ".cfg"}:
        return "configuration"

    if extension in {".html", ".htm", ".css", ".scss", ".sass"}:
        return "frontend"

    if extension in {".md", ".rst", ".txt"}:
        return "documentation"

    if extension in {".csv", ".xlsx", ".xls"}:
        return "data"

    if extension in {".sql"}:
        return "database"

    if extension in {".png", ".jpg", ".jpeg", ".svg", ".webp", ".gif"}:
        return "image"

    if extension in {".mp4", ".mov", ".webm", ".mp3", ".wav"}:
        return "media"

    if extension in {".pdf", ".doc", ".docx", ".pptx", ".xlsx"}:
        return "document"

    if extension in {".sh", ".bash", ".ps1", ".bat", ".cmd"}:
        return "script"

    if extension in {".zip", ".gz", ".tar", ".7z"}:
        return "archive"

    if extension in {".lock"}:
        return "dependency_lock"

    if extension in {".log"}:
        return "log"

    if not extension:
        return "extensionless"

    return "other"


def is_hidden(path: Path, root: Path) -> bool:
    """Detect hidden files and hidden parent directories."""

    try:
        relative = path.relative_to(root)
    except ValueError:
        return False

    return any(
        part.startswith(".")
        for part in relative.parts
    )


def is_executable(path: Path) -> bool:
    """Check executable permission."""

    try:
        return os.access(path, os.X_OK)
    except OSError:
        return False


def matches_exclusions(
    path: Path,
    root: Path,
    excluded_directories: set[str],
    excluded_files: set[str],
    patterns: Sequence[str],
) -> bool:
    """Determine whether a file should be excluded."""

    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    if path.name in excluded_files:
        return True

    if any(
        part in excluded_directories
        for part in relative.parts[:-1]
    ):
        return True

    normalized = relative.as_posix()

    for pattern in patterns:
        if Path(normalized).match(pattern):
            return True

    return False


def discover_files(
    root: Path,
    recursive: bool = True,
    include_hidden: bool = False,
    include_ignored: bool = False,
    excluded_directories: Optional[set[str]] = None,
    excluded_files: Optional[set[str]] = None,
    patterns: Optional[Sequence[str]] = None,
) -> list[Path]:
    """Discover repository files without following symbolic links."""

    directories = (
        excluded_directories
        if excluded_directories is not None
        else DEFAULT_EXCLUDED_DIRECTORIES
    )

    files_to_exclude = (
        excluded_files
        if excluded_files is not None
        else DEFAULT_EXCLUDED_FILES
    )

    exclusion_patterns = patterns or []

    results = []

    if not root.is_dir():
        raise InventoryError(
            f"Repository root is not a directory: {root}"
        )

    def walk_error(error: OSError) -> None:
        LOGGER.warning(
            "Unable to scan directory: %s",
            error,
        )

    if recursive:
        for current, dirnames, filenames in os.walk(
            root,
            topdown=True,
            followlinks=False,
            onerror=walk_error,
        ):
            current_path = Path(current)

            dirnames[:] = [
                directory
                for directory in dirnames
                if directory not in directories
                and (
                    include_hidden
                    or not directory.startswith(".")
                )
                and not (current_path / directory).is_symlink()
            ]

            for filename in filenames:
                path = current_path / filename

                if path.is_symlink():
                    continue

                if not include_hidden and is_hidden(path, root):
                    continue

                if matches_exclusions(
                    path,
                    root,
                    directories,
                    files_to_exclude,
                    exclusion_patterns,
                ):
                    continue

                results.append(path)

    else:
        for path in root.iterdir():
            if path.is_symlink() or not path.is_file():
                continue

            if not include_hidden and is_hidden(path, root):
                continue

            if matches_exclusions(
                path,
                root,
                directories,
                files_to_exclude,
                exclusion_patterns,
            ):
                continue

            results.append(path)

    return sorted(results)


def get_git_data(
    root: Path,
    files: Sequence[Path],
) -> dict[str, dict[str, Any]]:
    """
    Collect Git metadata in batches.

    Git status is unavailable when the root is not a Git repository.
    """

    result = {}

    try:
        check = subprocess.run(
            ["git", "-C", str(root), "rev-parse", "--show-toplevel"],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )

        if check.returncode != 0:
            return result

        tracked_result = subprocess.run(
            [
                "git", "-C", str(root),
                "ls-files", "-z",
            ],
            capture_output=True,
            timeout=30,
            check=False,
        )

        ignored_result = subprocess.run(
            [
                "git", "-C", str(root),
                "ls-files", "--others", "--ignored",
                "--exclude-standard", "-z",
            ],
            capture_output=True,
            timeout=30,
            check=False,
        )

        status_result = subprocess.run(
            [
                "git", "-C", str(root),
                "status", "--porcelain=v1", "-z",
                "--untracked-files=all",
            ],
            capture_output=True,
            timeout=30,
            check=False,
        )

        tracked = {
            item.decode("utf-8", errors="replace")
            for item in tracked_result.stdout.split(b"\0")
            if item
        }

        ignored = {
            item.decode("utf-8", errors="replace")
            for item in ignored_result.stdout.split(b"\0")
            if item
        }

        statuses = {}

        # Porcelain v1 -z entries use two status characters
        # followed by a space and path.
        entries = status_result.stdout.split(b"\0")
        index = 0

        while index < len(entries):
            entry = entries[index]

            if not entry:
                index += 1
                continue

            decoded = entry.decode(
                "utf-8",
                errors="replace",
            )

            if len(decoded) < 4:
                index += 1
                continue

            status_code = decoded[:2]
            relative = decoded[3:]

            statuses[relative] = status_code.strip() or "unmodified"

            if "R" in status_code or "C" in status_code:
                index += 2
            else:
                index += 1

        for path in files:
            relative = path.relative_to(root).as_posix()

            is_tracked = relative in tracked
            is_ignored = relative in ignored

            if relative in statuses:
                git_status = statuses[relative]
            elif is_tracked:
                git_status = "clean"
            elif is_ignored:
                git_status = "ignored"
            else:
                git_status = "untracked"

            result[relative] = {
                "tracked": is_tracked,
                "ignored": is_ignored,
                "git_status": git_status,
            }

    except (
        OSError,
        subprocess.TimeoutExpired,
    ) as exc:
        LOGGER.warning(
            "Git metadata unavailable: %s",
            exc,
        )

    return result


def check_python_syntax(path: Path) -> str:
    try:
        with tokenize.open(path) as handle:
            source = handle.read()

        ast.parse(
            source,
            filename=str(path),
        )

        return "valid"

    except (SyntaxError, UnicodeError, OSError) as exc:
        return f"error: {exc}"


def check_json_syntax(path: Path) -> str:
    try:
        with path.open(
            "r",
            encoding="utf-8-sig",
        ) as handle:
            json.load(handle)

        return "valid"

    except json.JSONDecodeError as exc:
        return f"error: line {exc.lineno}: {exc.msg}"

    except (OSError, UnicodeError) as exc:
        return f"error: {exc}"


def check_javascript_syntax(path: Path) -> str:
    """
    Run Node.js syntax validation when available.

    TypeScript and TSX are not passed to node --check because Node.js
    does not natively validate general TypeScript source files.
    """

    if path.suffix.lower() in {".ts", ".tsx"}:
        return "not_checked: typescript compiler required"

    executable = shutil.which("node")

    if not executable:
        return "not_checked: node unavailable"

    try:
        result = subprocess.run(
            [
                executable,
                "--check",
                str(path),
            ],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )

        if result.returncode == 0:
            return "valid"

        message = (
            result.stderr or result.stdout
        ).strip()

        return f"error: {message[:500]}"

    except (
        OSError,
        subprocess.TimeoutExpired,
    ) as exc:
        return f"not_checked: {exc}"


def syntax_check(
    path: Path,
    enabled: bool,
) -> str:
    if not enabled:
        return "not_checked"

    extension = path.suffix.lower()

    if extension == ".py":
        return check_python_syntax(path)

    if extension == ".json":
        return check_json_syntax(path)

    if extension in {".js", ".mjs", ".cjs"}:
        return check_javascript_syntax(path)

    if extension in {".ts", ".tsx"}:
        return "not_checked: typescript compiler required"

    return "not_applicable"


def security_check(
    path: Path,
    relative_path: str,
    enabled: bool,
) -> str:
    """Perform basic filename-based sensitive-file detection."""

    if not enabled:
        return "not_checked"

    normalized = relative_path.replace("\\", "/")

    for pattern in SENSITIVE_PATTERNS:
        if pattern.search(normalized):
            return "review_required"

    return "no_filename_indicator"


def detect_reference_status(
    path: Path,
    relative_path: str,
    reference_files: Optional[set[str]] = None,
) -> str:
    """
    Determine whether a file is listed in an optional reference set.

    This does not infer whether the file is genuinely unused.
    """

    if reference_files is None:
        return "not_checked"

    return (
        "referenced"
        if relative_path in reference_files
        else "not_listed"
    )


def scan_file(
    path: Path,
    root: Path,
    file_id: str,
    git_data: dict[str, dict[str, Any]],
    max_file_size: int,
    check_syntax_enabled: bool,
    check_security_enabled: bool,
    reference_files: Optional[set[str]],
) -> FileRecord:
    """Generate inventory metadata for one file."""

    stat = path.stat()
    relative = path.relative_to(root).as_posix()
    extension = path.suffix.lower()

    if stat.st_size > max_file_size:
        encoding = "not_scanned"
        line_count = None
        checksum = ""
        syntax_status = "not_checked: size limit"
        json_status = (
            "not_checked: size limit"
            if extension == ".json"
            else "not_applicable"
        )
        notes = "File exceeded scan size limit."

    else:
        encoding = detect_encoding(path)

        line_count = count_lines(
            path,
            encoding,
        )

        checksum = sha256_file(path)

        syntax_status = syntax_check(
            path,
            check_syntax_enabled,
        )

        json_status = (
            syntax_status
            if extension == ".json"
            else "not_applicable"
        )

        notes = ""

    git = git_data.get(
        relative,
        {
            "tracked": False,
            "ignored": False,
            "git_status": "unknown",
        },
    )

    security_status = security_check(
        path,
        relative,
        check_security_enabled,
    )

    return FileRecord(
        file_id=file_id,
        relative_path=relative,
        file_name=path.name,
        directory=path.parent.relative_to(root).as_posix(),
        extension=extension,
        file_type=classify_file(path),
        size_bytes=stat.st_size,
        size_kb=round(stat.st_size / 1024, 3),
        sha256=checksum,
        encoding=encoding,
        line_count=line_count,
        git_status=git["git_status"],
        tracked=git["tracked"],
        ignored=git["ignored"],
        hidden=is_hidden(path, root),
        executable=is_executable(path),
        empty_file=stat.st_size == 0,
        syntax_status=syntax_status,
        json_status=json_status,
        reference_status=detect_reference_status(
            path,
            relative,
            reference_files,
        ),
        duplicate_status="pending",
        security_status=security_status,
        last_modified=datetime.fromtimestamp(
            stat.st_mtime,
            tz=timezone.utc,
        ).isoformat(),
        last_scanned=datetime.now(
            timezone.utc
        ).isoformat(),
        detected_by="filesystem",
        notes=notes,
    )


def mark_duplicates(
    records: Sequence[FileRecord],
) -> None:
    """Mark duplicate files using SHA-256 fingerprints."""

    groups = defaultdict(list)

    for record in records:
        if record.sha256:
            groups[record.sha256].append(record)

    for group in groups.values():
        if len(group) < 2:
            continue

        for index, record in enumerate(group):
            record.duplicate_status = (
                "original" if index == 0 else "duplicate"
            )


def build_summary(
    root: Path,
    records: Sequence[FileRecord],
    total_directories: int,
) -> InventorySummary:
    """Generate repository inventory summary."""

    extensions = Counter(
        record.extension or "[no extension]"
        for record in records
    )

    file_types = Counter(
        record.file_type
        for record in records
    )

    return InventorySummary(
        generated_at=datetime.now(
            timezone.utc
        ).isoformat(),
        repository_root=str(root),
        total_files=len(records),
        total_directories=total_directories,
        total_size_bytes=sum(
            record.size_bytes for record in records
        ),
        total_size_mb=round(
            sum(record.size_bytes for record in records)
            / (1024 * 1024),
            3,
        ),
        tracked_files=sum(
            record.tracked for record in records
        ),
        untracked_files=sum(
            record.git_status == "untracked"
            for record in records
        ),
        ignored_files=sum(
            record.ignored for record in records
        ),
        hidden_files=sum(
            record.hidden for record in records
        ),
        executable_files=sum(
            record.executable for record in records
        ),
        empty_files=sum(
            record.empty_file for record in records
        ),
        duplicate_files=sum(
            record.duplicate_status == "duplicate"
            for record in records
        ),
        sensitive_files=sum(
            record.security_status == "review_required"
            for record in records
        ),
        syntax_errors=sum(
            record.syntax_status.startswith("error:")
            for record in records
        ),
        extensions=dict(extensions),
        file_types=dict(file_types),
    )


def count_directories(root: Path) -> int:
    """Count directories excluding common generated folders."""

    total = 0

    for current, dirnames, _ in os.walk(
        root,
        followlinks=False,
    ):
        dirnames[:] = [
            name
            for name in dirnames
            if name not in DEFAULT_EXCLUDED_DIRECTORIES
            and not (Path(current) / name).is_symlink()
        ]

        total += len(dirnames)

    return total


def write_csv(
    records: Sequence[FileRecord],
    destination: Path,
) -> None:
    """Write inventory CSV."""

    column_names = [
        field.name
        for field in fields(FileRecord)
    ]

    def writer(path: Path) -> None:
        with path.open(
            "w",
            encoding="utf-8-sig",
            newline="",
        ) as handle:
            output = csv.DictWriter(
                handle,
                fieldnames=column_names,
                extrasaction="ignore",
            )

            output.writeheader()

            for record in records:
                output.writerow(asdict(record))

    atomic_write(destination, writer)


def write_json(
    records: Sequence[FileRecord],
    summary: InventorySummary,
    destination: Path,
) -> None:
    """Write inventory JSON."""

    data = {
        "metadata": {
            "application": "MedOrbits Global",
            "inventory_version": VERSION,
            "generated_at": summary.generated_at,
        },
        "summary": asdict(summary),
        "files": [
            asdict(record)
            for record in records
        ],
    }

    def writer(path: Path) -> None:
        with path.open(
            "w",
            encoding="utf-8",
        ) as handle:
            json.dump(
                data,
                handle,
                indent=2,
                ensure_ascii=False,
            )
            handle.write("\n")

    atomic_write(destination, writer)


def write_excel(
    records: Sequence[FileRecord],
    summary: InventorySummary,
    destination: Path,
) -> None:
    """Write formatted Excel inventory."""

    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
        from openpyxl.utils import get_column_letter

    except ImportError as exc:
        raise InventoryError(
            "Excel export requires openpyxl. "
            "Install openpyxl>=3.1.2,<4.0.0."
        ) from exc

    workbook = Workbook()

    summary_sheet = workbook.active
    summary_sheet.title = "Summary"

    summary_sheet.append(["Metric", "Value"])

    summary_data = asdict(summary)

    for key, value in summary_data.items():
        if isinstance(value, dict):
            value = json.dumps(
                value,
                ensure_ascii=False,
            )

        summary_sheet.append([key, value])

    inventory_sheet = workbook.create_sheet("File Inventory")

    column_names = [
        field.name
        for field in fields(FileRecord)
    ]

    inventory_sheet.append(column_names)

    for record in records:
        inventory_sheet.append([
            getattr(record, column)
            for column in column_names
        ])

    for sheet in workbook.worksheets:
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions

        for cell in sheet[1]:
            cell.font = Font(
                bold=True,
                color="FFFFFF",
            )

            cell.fill = PatternFill(
                fill_type="solid",
                fgColor="263D35",
            )

        for index, column in enumerate(
            sheet.columns,
            start=1,
        ):
            width = min(
                max(
                    len(str(cell.value or ""))
                    for cell in list(column)[:500]
                ) + 2,
                55,
            )

            sheet.column_dimensions[
                get_column_letter(index)
            ].width = max(width, 12)

    try:
        atomic_write(
            destination,
            lambda path: workbook.save(path),
        )
    finally:
        workbook.close()


def atomic_write(
    destination: Path,
    writer,
) -> None:
    """Write output atomically without following destination symlinks."""

    if destination.is_symlink():
        raise InventoryError(
            f"Refusing to overwrite symbolic link: {destination}"
        )

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{destination.name}.",
        suffix=".tmp",
        dir=str(destination.parent),
    )

    os.close(descriptor)

    temporary = Path(temporary_name)

    try:
        writer(temporary)

        if destination.is_symlink():
            raise InventoryError(
                "Destination became a symbolic link."
            )

        os.replace(temporary, destination)

    finally:
        temporary.unlink(missing_ok=True)


def load_reference_file(
    path: Optional[Path],
) -> Optional[set[str]]:
    """
    Load optional reference paths.

    Expected JSON:
        {
          "files": [
            "src/python/scripts/config.py",
            "src/server.js"
          ]
        }
    """

    if path is None:
        return None

    if path.is_symlink() or not path.is_file():
        raise InventoryError(
            f"Invalid reference file: {path}"
        )

    try:
        with path.open("r", encoding="utf-8") as handle:
            data = json.load(handle)

    except (OSError, json.JSONDecodeError) as exc:
        raise InventoryError(
            f"Unable to read reference file: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise InventoryError(
            "Reference configuration must be a JSON object."
        )

    paths = data.get("files")

    if not isinstance(paths, list):
        raise InventoryError(
            "Reference configuration requires a ‘files’ array."
        )

    if not all(isinstance(item, str) for item in paths):
        raise InventoryError(
            "Reference file entries must be strings."
        )

    return {
        Path(item).as_posix()
        for item in paths
    }


def print_summary(summary: InventorySummary) -> None:
    """Display inventory summary."""

    print("\nMEDORBITS GLOBAL -- REPOSITORY INVENTORY")
    print("=" * 52)

    print(f"Root:               {summary.repository_root}")
    print(f"Total files:        {summary.total_files}")
    print(f"Total directories:  {summary.total_directories}")
    print(f"Total size:         {summary.total_size_mb} MB")
    print(f"Tracked files:      {summary.tracked_files}")
    print(f"Untracked files:    {summary.untracked_files}")
    print(f"Ignored files:      {summary.ignored_files}")
    print(f"Hidden files:       {summary.hidden_files}")
    print(f"Executable files:   {summary.executable_files}")
    print(f"Empty files:        {summary.empty_files}")
    print(f"Duplicate files:    {summary.duplicate_files}")
    print(f"Sensitive files:    {summary.sensitive_files}")
    print(f"Syntax errors:      {summary.syntax_errors}")

    print("\nFile extensions:")

    for extension, count in sorted(
        summary.extensions.items(),
        key=lambda item: (-item[1], item[0]),
    ):
        print(f"  {extension:<20} {count:>6}")

    print()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Generate a comprehensive MedOrbits repository inventory."
        )
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--output",
        default="tools/repository-reports/file-inventory.csv",
        help="Inventory output destination.",
    )

    parser.add_argument(
        "--format",
        choices=["csv", "json", "xlsx"],
        default="csv",
        help="Inventory export format.",
    )

    parser.add_argument(
        "--recursive",
        action="store_true",
        default=True,
        help="Scan directories recursively (default).",
    )

    parser.add_argument(
        "--include-hidden",
        action="store_true",
        help="Include hidden files and directories.",
    )

    parser.add_argument(
        "--include-ignored",
        action="store_true",
        help="Include Git-ignored files.",
    )

    parser.add_argument(
        "--include-generated",
        action="store_true",
        help="Include common generated directories.",
    )

    parser.add_argument(
        "--exclude",
        action="append",
        default=[],
        help="Additional relative path exclusion pattern.",
    )

    parser.add_argument(
        "--max-file-size",
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help="Maximum file size to hash and syntax-check.",
    )

    parser.add_argument(
        "--check-syntax",
        action="store_true",
        help="Enable supported syntax checks.",
    )

    parser.add_argument(
        "--check-security",
        action="store_true",
        help="Enable basic sensitive-filename detection.",
    )

    parser.add_argument(
        "--reference-file",
        help="Optional JSON file containing referenced paths.",
    )

    parser.add_argument(
        "--no-git",
        action="store_true",
        help="Disable Git metadata collection.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Scan and display summary without exporting.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_file_size < 1:
        parser.error("--max-file-size must be positive.")

    root = Path(args.root).expanduser().resolve()

    if not root.is_dir():
        LOGGER.error("Repository root does not exist: %s", root)
        return 2

    output = Path(args.output).expanduser()

    if not output.is_absolute():
        output = root / output

    output = output.resolve()

    if output.is_symlink():
        LOGGER.error("Output cannot be a symbolic link.")
        return 2

    if output.is_relative_to(root):
        relative_output = output.relative_to(root).as_posix()

        if relative_output in args.exclude:
            LOGGER.error("Output path cannot be excluded.")
            return 2

    excluded_directories = set()

    if not args.include_generated:
        excluded_directories.update(
            DEFAULT_EXCLUDED_DIRECTORIES
        )

    else:
        excluded_directories.update({
            ".git",
            ".venv",
            "venv",
            "__pycache__",
        })

    try:
        reference_files = load_reference_file(
            Path(args.reference_file).expanduser().resolve()
            if args.reference_file
            else None
        )

        files = discover_files(
            root=root,
            recursive=args.recursive,
            include_hidden=args.include_hidden,
            include_ignored=True,
            excluded_directories=excluded_directories,
            patterns=args.exclude,
        )

        if not args.include_ignored:
            # Git ignored files are removed after Git metadata is loaded.
            pass

        LOGGER.info(
            "Discovered %d candidate files.",
            len(files),
        )

        git_data = (
            get_git_data(root, files)
            if not args.no_git
            else {}
        )

        if not args.include_ignored and git_data:
            files = [
                path
                for path in files
                if not git_data.get(
                    path.relative_to(root).as_posix(),
                    {},
                ).get("ignored", False)
            ]

        records = []

        for index, path in enumerate(files, start=1):
            try:
                record = scan_file(
                    path=path,
                    root=root,
                    file_id=f"FILE-{index:06d}",
                    git_data=git_data,
                    max_file_size=args.max_file_size,
                    check_syntax_enabled=args.check_syntax,
                    check_security_enabled=args.check_security,
                    reference_files=reference_files,
                )

                records.append(record)

            except OSError as exc:
                LOGGER.warning(
                    "Could not inspect %s: %s",
                    path,
                    exc,
                )

        mark_duplicates(records)

        summary = build_summary(
            root,
            records,
            count_directories(root),
        )

        print_summary(summary)

        if args.dry_run:
            LOGGER.info("Dry run complete. No inventory file written.")
            return 0

        # Prevent the inventory from including itself when regenerating.
        records = [
            record
            for record in records
            if (
                root / record.relative_path
            ).resolve() != output
        ]

        summary = build_summary(
            root,
            records,
            summary.total_directories,
        )

        if args.format == "csv":
            write_csv(records, output)

        elif args.format == "json":
            write_json(
                records,
                summary,
                output,
            )

        elif args.format == "xlsx":
            write_excel(
                records,
                summary,
                output,
            )

        LOGGER.info("Inventory successfully generated.")
        LOGGER.info("Output: %s", output)
        LOGGER.info("Files inventoried: %d", len(records))

        return 0

    except (
        InventoryError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        LOGGER.error("Inventory generation failed: %s", exc)
        return 1


if __name__ == "__main__":
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning("Inventory generation interrupted.")
        sys.exit(130)
