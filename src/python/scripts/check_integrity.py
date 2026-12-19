#!/usr/bin/env python3
“””
MedOrbits Global — Repository Integrity Checker
================================================

Features:
- SHA-256 file integrity verification.
- Create and verify integrity baselines.
- Detect modified and missing files.
- Detect duplicate file content.
- Detect empty files.
- Detect symbolic links.
- Validate JSON files.
- Detect files outside the project root.
- Exclude generated and dependency directories.
- JSON and CSV reports.
- CI-friendly exit codes.

Python: 3.9+
Dependencies: Python standard library only.

Examples:
    # Create baseline
    python src/python/scripts/check_integrity.py \
        —root . \
        —create-baseline

    # Verify against baseline
    python src/python/scripts/check_integrity.py \
        —root . \
        —baseline reports/integrity-baseline.json

    # Check without baseline
    python src/python/scripts/check_integrity.py \
        —root .

    # Include additional directories
    python src/python/scripts/check_integrity.py \
        —root . \
        —include apps/web \
        —include config

    # Generate JSON report
    python src/python/scripts/check_integrity.py \
        —root . \
        —format json \
        —output reports/integrity-report.json

    # Strict mode
    python src/python/scripts/check_integrity.py \
        —root . \
        —strict

Baseline policy:
- Baselines are generated only when explicitly requested.
- Baseline files are not included in their own scan.
- Baselines should be stored in a trusted, access-controlled location.
- A baseline is not a digital signature and must be protected against tampering.
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import stat
import sys

from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Sequence


APP_NAME = “MedOrbits Repository Integrity Checker”
VERSION = “1.0.0”

CHUNK_SIZE = 1024 * 1024

DEFAULT_EXCLUDES = (
    “.git”,
    “.venv”,
    “venv”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.next”,
    “dist”,
    “build”,
    “coverage”,
    “backups”,
    “.medorbits-local-agent”,
)

DEFAULT_EXCLUDE_PATTERNS = (
    “*.pyc”,
    “*.pyo”,
    “*.log”,
    “*.log.*”,
    “*.tmp”,
    “*.swp”,
    “*.swo”,
    “.DS_Store”,
    “Thumbs.db”,
)

LOGGER = logging.getLogger(“medorbits.integrity”)


@dataclass
class FileRecord:
    “””Integrity metadata for a single regular file.”””

    path: str
    size_bytes: int
    sha256: str


@dataclass
class IntegrityIssue:
    “””A detected repository integrity issue.”””

    category: str
    path: str
    status: str
    message: str


@dataclass
class IntegrityReport:
    “””Repository integrity audit summary.”””

    application: str
    version: str
    generated_at: str
    project_root: str
    files_scanned: int
    total_bytes: int
    baseline_used: bool
    unchanged: int
    added: int
    modified: int
    missing: int
    duplicates: int
    invalid_json: int
    empty_files: int
    symbolic_links: int
    errors: int
    issues: list[dict]


class IntegrityError(Exception):
    “””Raised when integrity checking cannot continue.”””


def sha256_file(path: Path) -> str:
    “””Calculate SHA-256 using bounded memory and no symlink following.”””

    flags = os.O_RDONLY

    if hasattr(os, “O_NOFOLLOW”):
        flags |= os.O_NOFOLLOW

    try:
        descriptor = os.open(str(path), flags)
    except OSError as exc:
        raise IntegrityError(
            f”Cannot open file safely: {path}: {exc}”
        ) from exc

    digest = hashlib.sha256()

    try:
        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise IntegrityError(f”Not a regular file: {path}”)

        with os.fdopen(descriptor, “rb”, closefd=False) as handle:
            while True:
                chunk = handle.read(CHUNK_SIZE)

                if not chunk:
                    break

                digest.update(chunk)

    finally:
        os.close(descriptor)

    return digest.hexdigest()


def is_within(path: Path, root: Path) -> bool:
    “””Check whether a path is inside a root directory.”””

    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def matches_exclusion(relative: str, patterns: Sequence[str]) -> bool:
    “””Match exclusions against a path or any path component.”””

    import fnmatch

    normalized = relative.replace(“\\”, “/“)

    for pattern in patterns:
        pattern = pattern.replace(“\\”, “/“)

        if fnmatch.fnmatch(normalized, pattern):
            return True

        if any(
            fnmatch.fnmatch(part, pattern)
            for part in normalized.split(“/“)
        ):
            return True

    return False


class IntegrityChecker:
    “””Perform repository integrity checks.”””

    def __init__(
        self,
        root: Path,
        excludes: Sequence[str],
        exclude_patterns: Sequence[str],
        include_paths: Sequence[str],
        baseline_path: Optional[Path] = None,
    ) -> None:
        self.root = root.resolve(strict=True)
        self.excludes = tuple(excludes)
        self.exclude_patterns = tuple(exclude_patterns)
        self.include_paths = tuple(include_paths)
        self.baseline_path = (
            baseline_path.resolve(strict=False)
            if baseline_path
            else None
        )

        self.records: dict[str, FileRecord] = {}
        self.issues: list[IntegrityIssue] = []
        self.total_bytes = 0

    def add_issue(
        self,
        category: str,
        path: str,
        status: str,
        message: str,
    ) -> None:
        self.issues.append(
            IntegrityIssue(
                category=category,
                path=path,
                status=status,
                message=message,
            )
        )

    def should_exclude(self, relative: str) -> bool:
        “””Check whether a path should be excluded.”””

        if matches_exclusion(relative, self.excludes):
            return True

        if matches_exclusion(relative, self.exclude_patterns):
            return True

        return False

    def selected_sources(self) -> list[Path]:
        “””Resolve configured include paths.”””

        if not self.include_paths:
            return [self.root]

        sources = []

        for value in self.include_paths:
            candidate = Path(value)

            if not candidate.is_absolute():
                candidate = self.root / candidate

            if candidate.is_symlink():
                self.add_issue(
                    “SYMLINK”,
                    str(value),
                    “WARNING”,
                    “Selected source is a symbolic link.”,
                )
                continue

            try:
                resolved = candidate.resolve(strict=True)
            except OSError:
                self.add_issue(
                    “MISSING_SOURCE”,
                    str(value),
                    “ERROR”,
                    “Selected source does not exist.”,
                )
                continue

            if not is_within(resolved, self.root):
                self.add_issue(
                    “PATH_ESCAPE”,
                    str(value),
                    “ERROR”,
                    “Selected source is outside the project root.”,
                )
                continue

            sources.append(resolved)

        return sources

    def collect_files(self) -> list[Path]:
        “””Collect regular files without following symbolic links.”””

        collected: set[Path] = set()

        for source in self.selected_sources():

            if source.is_file():
                relative = source.relative_to(self.root).as_posix()

                if not self.should_exclude(relative):
                    collected.add(source)

                continue

            if not source.is_dir():
                continue

            for current_root, directories, filenames in os.walk(
                source,
                topdown=True,
                followlinks=False,
            ):
                current = Path(current_root)

                safe_directories = []

                for directory in directories:
                    candidate = current / directory
                    relative = candidate.relative_to(
                        self.root
                    ).as_posix()

                    if candidate.is_symlink():
                        self.add_issue(
                            “SYMLINK”,
                            relative,
                            “WARNING”,
                            “Symbolic-link directory skipped.”,
                        )
                        continue

                    if self.should_exclude(relative):
                        continue

                    safe_directories.append(directory)

                directories[:] = safe_directories

                for filename in filenames:
                    candidate = current / filename
                    relative = candidate.relative_to(
                        self.root
                    ).as_posix()

                    if candidate.is_symlink():
                        self.add_issue(
                            “SYMLINK”,
                            relative,
                            “WARNING”,
                            “Symbolic-link file skipped.”,
                        )
                        continue

                    if self.should_exclude(relative):
                        continue

                    try:
                        metadata = candidate.stat(
                            follow_symlinks=False
                        )
                    except OSError as exc:
                        self.add_issue(
                            “READ_ERROR”,
                            relative,
                            “ERROR”,
                            f”Cannot inspect file: {exc}”,
                        )
                        continue

                    if not stat.S_ISREG(metadata.st_mode):
                        continue

                    collected.add(candidate)

        return sorted(collected)

    def scan_files(self) -> None:
        “””Generate SHA-256 records for all selected files.”””

        files = self.collect_files()

        for index, path in enumerate(files, start=1):
            relative = path.relative_to(self.root).as_posix()

            LOGGER.info(
                “Scanning %d/%d: %s”,
                index,
                len(files),
                relative,
            )

            try:
                metadata = path.stat(follow_symlinks=False)

                if not stat.S_ISREG(metadata.st_mode):
                    continue

                digest = sha256_file(path)

                record = FileRecord(
                    path=relative,
                    size_bytes=metadata.st_size,
                    sha256=digest,
                )

                self.records[relative] = record
                self.total_bytes += metadata.st_size

                if metadata.st_size == 0:
                    self.add_issue(
                        “EMPTY_FILE”,
                        relative,
                        “WARNING”,
                        “File is empty.”,
                    )

            except (OSError, IntegrityError) as exc:
                self.add_issue(
                    “READ_ERROR”,
                    relative,
                    “ERROR”,
                    str(exc),
                )

    def check_json_files(self) -> None:
        “””Validate JSON syntax for scanned JSON files.”””

        for relative, record in self.records.items():
            if not relative.lower().endswith(“.json”):
                continue

            path = self.root / relative

            try:
                # Bound JSON validation memory usage.
                if record.size_bytes > 20 * 1024 * 1024:
                    self.add_issue(
                        “JSON_SIZE”,
                        relative,
                        “WARNING”,
                        “JSON file exceeds the 20 MB validation limit.”,
                    )
                    continue

                with path.open(“r”, encoding=“utf-8”) as handle:
                    json.load(handle)

            except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
                self.add_issue(
                    “INVALID_JSON”,
                    relative,
                    “ERROR”,
                    f”Invalid JSON: {exc}”,
                )

    def check_duplicates(self) -> None:
        “””Detect duplicate file contents by SHA-256.”””

        groups: dict[str, list[str]] = defaultdict(list)

        for record in self.records.values():
            if record.size_bytes == 0:
                continue

            groups[record.sha256].append(record.path)

        for paths in groups.values():
            if len(paths) < 2:
                continue

            for path in paths:
                others = [item for item in paths if item != path]

                self.add_issue(
                    “DUPLICATE”,
                    path,
                    “WARNING”,
                    “Identical file content found at: “
                    + “, “.join(others),
                )

    def load_baseline(self) -> dict[str, dict]:
        “””Load and validate a baseline manifest.”””

        if self.baseline_path is None:
            return {}

        if not self.baseline_path.is_file():
            raise IntegrityError(
                f”Baseline file not found: {self.baseline_path}”
            )

        if self.baseline_path.is_symlink():
            raise IntegrityError(“Baseline cannot be a symbolic link.”)

        try:
            with self.baseline_path.open(
                “r”,
                encoding=“utf-8”,
            ) as handle:
                baseline = json.load(handle)

        except (OSError, json.JSONDecodeError) as exc:
            raise IntegrityError(
                f”Cannot read baseline: {exc}”
            ) from exc

        if not isinstance(baseline, dict):
            raise IntegrityError(“Baseline must be a JSON object.”)

        if baseline.get(“application”) != APP_NAME:
            raise IntegrityError(“Baseline application identifier mismatch.”)

        files = baseline.get(“files”)

        if not isinstance(files, dict):
            raise IntegrityError(“Baseline files field is invalid.”)

        validated = {}

        for relative, entry in files.items():
            if not isinstance(relative, str) or not isinstance(entry, dict):
                raise IntegrityError(“Baseline contains an invalid file record.”)

            if Path(relative).is_absolute() or “..” in Path(relative).parts:
                raise IntegrityError(“Baseline contains an unsafe file path.”)

            digest = entry.get(“sha256”)
            size = entry.get(“size_bytes”)

            if (
                not isinstance(digest, str)
                or len(digest) != 64
                or any(char not in “0123456789abcdef” for char in digest)
            ):
                raise IntegrityError(
                    f”Invalid SHA-256 entry for {relative}.”
                )

            if (
                isinstance(size, bool)
                or not isinstance(size, int)
                or size < 0
            ):
                raise IntegrityError(
                    f”Invalid file size entry for {relative}.”
                )

            validated[relative] = entry

        return validated

    def compare_baseline(self, baseline: dict[str, dict]) -> dict:
        “””Compare current files against the baseline.”””

        current_paths = set(self.records)
        baseline_paths = set(baseline)

        added = sorted(current_paths - baseline_paths)
        missing = sorted(baseline_paths - current_paths)
        unchanged = []
        modified = []

        for relative in sorted(current_paths & baseline_paths):
            current = self.records[relative]
            previous = baseline[relative]

            if (
                current.sha256 == previous[“sha256”]
                and current.size_bytes == previous[“size_bytes”]
            ):
                unchanged.append(relative)
            else:
                modified.append(relative)

        for relative in added:
            self.add_issue(
                “ADDED”,
                relative,
                “INFO”,
                “File is not present in the baseline.”,
            )

        for relative in modified:
            self.add_issue(
                “MODIFIED”,
                relative,
                “ERROR”,
                “File content differs from the baseline.”,
            )

        for relative in missing:
            self.add_issue(
                “MISSING”,
                relative,
                “ERROR”,
                “Baseline file is missing from the current project.”,
            )

        return {
            “added”: len(added),
            “modified”: len(modified),
            “missing”: len(missing),
            “unchanged”: len(unchanged),
        }

    def create_baseline(self, output: Path) -> None:
        “””Create a SHA-256 baseline manifest.”””

        output = output.expanduser().resolve(strict=False)

        if not is_within(output, self.root):
            raise IntegrityError(
                “Baseline output must be inside the project root.”
            )

        if output == self.root or output.is_dir():
            raise IntegrityError(“Baseline output must be a file path.”)

        if output.is_symlink():
            raise IntegrityError(“Baseline output cannot be a symbolic link.”)

        output.parent.mkdir(parents=True, exist_ok=True)

        manifest = {
            “application”: APP_NAME,
            “version”: VERSION,
            “created_at”: datetime.now(timezone.utc).isoformat(),
            “algorithm”: “SHA-256”,
            “project_root”: self.root.name,
            “files”: {
                relative: {
                    “size_bytes”: record.size_bytes,
                    “sha256”: record.sha256,
                }
                for relative, record in sorted(self.records.items())
            },
        }

        temporary = output.with_name(output.name + “.tmp”)

        try:
            with temporary.open(“x”, encoding=“utf-8”) as handle:
                json.dump(
                    manifest,
                    handle,
                    indent=2,
                    ensure_ascii=False,
                )
                handle.write(“\n”)

            os.replace(temporary, output)

        finally:
            temporary.unlink(missing_ok=True)

        LOGGER.info(“Integrity baseline created: %s”, output)

    def run(self) -> IntegrityReport:
        “””Execute the full integrity audit.”””

        self.scan_files()
        self.check_json_files()
        self.check_duplicates()

        baseline_summary = {
            “added”: 0,
            “modified”: 0,
            “missing”: 0,
            “unchanged”: 0,
        }

        if self.baseline_path:
            baseline = self.load_baseline()
            baseline_summary = self.compare_baseline(baseline)

        if self.baseline_path is None:
            baseline_summary[“unchanged”] = len(self.records)

        return IntegrityReport(
            application=APP_NAME,
            version=VERSION,
            generated_at=datetime.now(timezone.utc).isoformat(),
            project_root=str(self.root),
            files_scanned=len(self.records),
            total_bytes=self.total_bytes,
            baseline_used=self.baseline_path is not None,
            unchanged=baseline_summary[“unchanged”],
            added=baseline_summary[“added”],
            modified=baseline_summary[“modified”],
            missing=baseline_summary[“missing”],
            duplicates=sum(
                issue.category == “DUPLICATE”
                for issue in self.issues
            ),
            invalid_json=sum(
                issue.category == “INVALID_JSON”
                for issue in self.issues
            ),
            empty_files=sum(
                issue.category == “EMPTY_FILE”
                for issue in self.issues
            ),
            symbolic_links=sum(
                issue.category == “SYMLINK”
                for issue in self.issues
            ),
            errors=sum(
                issue.status == “ERROR”
                for issue in self.issues
            ),
            issues=[asdict(issue) for issue in self.issues],
        )


def print_report(report: IntegrityReport) -> None:
    “””Print the integrity audit summary.”””

    print(“\n” + “=“ * 78)
    print(f”{report.application} v{report.version}”)
    print(“=“ * 78)

    print(f”Project root:       {report.project_root}”)
    print(f”Files scanned:      {report.files_scanned}”)
    print(f”Total bytes:        {report.total_bytes:,}”)
    print(f”Baseline used:      {report.baseline_used}”)
    print(f”Unchanged:          {report.unchanged}”)
    print(f”Added:              {report.added}”)
    print(f”Modified:           {report.modified}”)
    print(f”Missing:            {report.missing}”)
    print(f”Duplicates:         {report.duplicates}”)
    print(f”Invalid JSON:       {report.invalid_json}”)
    print(f”Empty files:        {report.empty_files}”)
    print(f”Symbolic links:     {report.symbolic_links}”)
    print(f”Errors:             {report.errors}”)

    print(“\nISSUES”)
    print(“-“ * 78)

    if not report.issues:
        print(“No integrity issues detected.”)
    else:
        for issue in report.issues:
            print(
                f”[{issue[‘status’]}] “
                f”{issue[‘category’]} | “
                f”{issue[‘path’]} | “
                f”{issue[‘message’]}”
            )

    print(“=“ * 78)


def write_json(report: IntegrityReport, output: Path) -> None:
    “””Write JSON report atomically.”””

    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_name(output.name + “.tmp”)

    try:
        with temporary.open(“w”, encoding=“utf-8”) as handle:
            json.dump(
                asdict(report),
                handle,
                indent=2,
                ensure_ascii=False,
            )
            handle.write(“\n”)

        os.replace(temporary, output)

    finally:
        temporary.unlink(missing_ok=True)


def write_csv(report: IntegrityReport, output: Path) -> None:
    “””Write issue-level CSV report atomically.”””

    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_name(output.name + “.tmp”)

    fields = (“category”, “path”, “status”, “message”)

    try:
        with temporary.open(
            “w”,
            newline=“”,
            encoding=“utf-8”,
        ) as handle:
            writer = csv.DictWriter(handle, fieldnames=fields)
            writer.writeheader()
            writer.writerows(report.issues)

        os.replace(temporary, output)

    finally:
        temporary.unlink(missing_ok=True)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Audit MedOrbits repository file integrity.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path(“.”),
        help=“Project root directory.”,
    )

    parser.add_argument(
        “—include”,
        action=“append”,
        default=[],
        help=“Additional scan path relative to project root.”,
    )

    parser.add_argument(
        “—exclude”,
        action=“append”,
        default=[],
        help=“Additional excluded directory or file pattern.”,
    )

    parser.add_argument(
        “—exclude-pattern”,
        action=“append”,
        default=[],
        help=“Additional filename or path pattern to exclude.”,
    )

    parser.add_argument(
        “—baseline”,
        type=Path,
        help=“Existing integrity baseline to verify against.”,
    )

    parser.add_argument(
        “—create-baseline”,
        type=Path,
        nargs=“?”,
        const=Path(“reports/integrity-baseline.json”),
        help=“Create a baseline at the specified path.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat warnings and added files as failures.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“console”, “json”, “csv”),
        default=“console”,
        help=“Report output format.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        help=“Report output path.”,
    )

    parser.add_argument(
        “—verbose”,
        action=“store_true”,
        help=“Enable debug logging.”,
    )

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format=“%(asctime)s | %(levelname)s | %(message)s”,
    )

    try:
        if args.baseline and args.create_baseline:
            raise IntegrityError(
                “Use either —baseline or —create-baseline, not both.”
            )

        root = args.root.expanduser().resolve(strict=True)

        if not root.is_dir():
            raise IntegrityError(“Project root must be a directory.”)

        baseline_path = args.baseline

        excludes = list(DEFAULT_EXCLUDES) + list(args.exclude)
        exclude_patterns = (
            list(DEFAULT_EXCLUDE_PATTERNS)
            + list(args.exclude_pattern)
        )

        if args.create_baseline:
            target = args.create_baseline
            if not target.is_absolute():
                target = root / target

            # Exclude the baseline from the scan that creates it.
            try:
                relative_target = target.resolve(
                    strict=False
                ).relative_to(root).as_posix()
                excludes.append(relative_target)
            except ValueError:
                raise IntegrityError(
                    “Baseline output must be inside the project root.”
                )

        if baseline_path and not baseline_path.is_absolute():
            baseline_path = root / baseline_path

        if baseline_path:
            try:
                relative_baseline = baseline_path.resolve(
                    strict=False
                ).relative_to(root).as_posix()
                excludes.append(relative_baseline)
            except ValueError:
                raise IntegrityError(
                    “Baseline file must be inside the project root.”
                )

        checker = IntegrityChecker(
            root=root,
            excludes=excludes,
            exclude_patterns=exclude_patterns,
            include_paths=args.include,
            baseline_path=baseline_path,
        )

        report = checker.run()

        if args.create_baseline:
            checker.create_baseline(args.create_baseline)

        print_report(report)

        if args.output:
            output = args.output

            if not output.is_absolute():
                output = root / output

            if args.format == “json”:
                write_json(report, output)
            elif args.format == “csv”:
                write_csv(report, output)
            else:
                raise IntegrityError(
                    “—output requires —format json or csv.”
                )

            LOGGER.info(“Report saved: %s”, output)

        elif args.format != “console”:
            raise IntegrityError(
                “—format json or csv requires —output.”
            )

        has_errors = report.errors > 0

        has_warnings = any(
            issue[“status”] == “WARNING”
            for issue in report.issues
        )

        has_added_files = report.added > 0

        if has_errors:
            return 1

        if args.strict and (has_warnings or has_added_files):
            return 1

        return 0

    except (IntegrityError, OSError, ValueError) as exc:
        LOGGER.error(“%s”, exc)
        return 2

    except KeyboardInterrupt:
        LOGGER.warning(“Integrity check interrupted.”)
        return 130


if __name__ == “__main__”:
    sys.exit(main())
