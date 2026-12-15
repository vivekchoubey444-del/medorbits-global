#!/usr/bin/env python3
# -*- coding: utf-8 -*-

“””
===============================================================================
MEDORBITS — PROGRESSIVE WEB APP INTEGRATION UTILITY
File: install_pwa.py
Project version: 3.0.4
Configuration revision: 5.1.0

Python: 3.12+

PURPOSE
-——
Safely integrate Progressive Web App metadata and registration references
into eligible MedOrbits HTML documents.

FEATURES
———
- Web app manifest integration.
- Theme color metadata.
- Android mobile web application metadata.
- Apple mobile web application metadata.
- Apple status bar configuration.
- Apple touch icon integration.
- Service worker registration script integration.
- Duplicate metadata detection.
- Dry-run mode.
- Check-only mode.
- Explicit write authorization.
- Atomic file replacement.
- UTF-8 validation.
- Original newline preservation.
- Original file permission preservation.
- Protected directory and symlink exclusion.
- Detailed execution summary.
- Machine-readable JSON reporting.
- Source-change detection before file replacement.

SAFETY
——
- Default execution is read-only.
- Actual modifications require —write.
- Does not delete existing HTML content.
- Does not overwrite existing metadata.
- Does not create missing PWA assets.
- Does not generate a missing registration script.
- Does not execute JavaScript.
- Does not install dependencies.
- Does not perform network operations.
- Does not intentionally follow symbolic links.
- Does not modify excluded directories.
- Does not modify files during —dry-run or —check.

EXIT CODES
-———
0   Successful operation or validation.
1   Validation failure, skipped file, or incomplete operation.
2   Invalid configuration or missing required PWA assets.
130 Operation interrupted.

===============================================================================
“””

from __future__ import annotations

import argparse
import json
import os
import re
import stat
import sys

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from tempfile import NamedTemporaryFile


# =============================================================================
# 01. PROJECT CONFIGURATION
# =============================================================================

PROJECT_ROOT = Path(__file__).resolve().parent

MANIFEST_PATH = “/manifest.json”
THEME_COLOR = “#173B67”
APPLE_ICON_PATH = “/assets/pwa/icon-192.png”
REGISTER_SCRIPT_PATH = “/pwa-register.js”

REQUIRED_ASSETS = (
    “manifest.json”,
    “assets/pwa/icon-192.png”,
)

EXCLUDED_DIRECTORIES = {
    “.git”,
    “.github”,
    “.venv”,
    “venv”,
    “env”,
    “node_modules”,
    “dist”,
    “build”,
    “coverage”,
    “htmlcov”,
    “.next”,
    “.nuxt”,
    “.cache”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “vendor”,
    “generated”,
    “storage”,
    “duplicate-quarantine”,
    “repository-reports”,
}

EXCLUDED_FILES = {
    “404.html”,
}

HTML_EXTENSIONS = {
    “.html”,
    “.htm”,
}

SCRIPT_FILENAME = “pwa-register.js”

REPORT_DIRECTORY = “.reports”
REPORT_FILENAME = “pwa-integration-report.json”


# =============================================================================
# 02. DATA STRUCTURES
# =============================================================================

@dataclass
class HTMLMetadata:
    manifest: int = 0
    theme_color: int = 0
    mobile_web_app: int = 0
    apple_web_app: int = 0
    apple_status_bar: int = 0
    apple_touch_icon: int = 0
    registration_script: int = 0

    @property
    def has_duplicates(self) -> bool:
        return any(
            value > 1
            for value in asdict(self).values()
        )

    @property
    def has_complete_metadata(self) -> bool:
        return all(
            value == 1
            for value in asdict(self).values()
        )


@dataclass
class FileResult:
    path: str
    status: str
    changes: list[str] = field(default_factory=list)
    issues: list[str] = field(default_factory=list)
    message: str = “”


@dataclass
class IntegrationSummary:
    discovered: int = 0
    updated: int = 0
    would_update: int = 0
    unchanged: int = 0
    skipped: int = 0
    failed: int = 0
    duplicate_metadata: int = 0


# =============================================================================
# 03. LOGGING
# =============================================================================

def log(level: str, message: str) -> None:
    “””Print a structured console message.”””

    print(f”[{level.upper()}] {message}”)


# =============================================================================
# 04. HTML INSPECTION
# =============================================================================

class MetadataParser(HTMLParser):
    “””
    Inspect HTML metadata without modifying the original document.
    “””

    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.metadata = HTMLMetadata()

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        self._inspect(tag, attrs)

    def handle_startendtag(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        self._inspect(tag, attrs)

    def _inspect(
        self,
        tag: str,
        attrs: list[tuple[str, str | None]],
    ) -> None:
        attributes = {
            key.lower(): (value or “”).strip()
            for key, value in attrs
        }

        tag = tag.lower()

        if tag == “link”:
            rel = attributes.get(“rel”, “”).lower().split()

            if “manifest” in rel:
                self.metadata.manifest += 1

            if “apple-touch-icon” in rel:
                self.metadata.apple_touch_icon += 1

        elif tag == “meta”:
            name = attributes.get(“name”, “”).lower()

            if name == “theme-color”:
                self.metadata.theme_color += 1

            elif name == “mobile-web-app-capable”:
                self.metadata.mobile_web_app += 1

            elif name == “apple-mobile-web-app-capable”:
                self.metadata.apple_web_app += 1

            elif name == “apple-mobile-web-app-status-bar-style”:
                self.metadata.apple_status_bar += 1

        elif tag == “script”:
            src = attributes.get(“src”, “”).strip()

            if src:
                clean_src = re.split(r”[?#]”, src, maxsplit=1)[0]
                filename = clean_src.rstrip(“/“).rsplit(“/“, 1)[-1]

                if filename.lower() == SCRIPT_FILENAME:
                    self.metadata.registration_script += 1


def inspect_html(source: str) -> HTMLMetadata:
    “””Parse HTML and return detected PWA metadata.”””

    parser = MetadataParser()
    parser.feed(source)
    parser.close()

    return parser.metadata


# =============================================================================
# 05. PROJECT PATH VALIDATION
# =============================================================================

def validate_root(root: Path) -> Path:
    “””Validate and normalize the project root.”””

    if root.is_symlink():
        raise ValueError(
            “Project root cannot be a symbolic link.”
        )

    resolved = root.resolve(strict=True)

    if not resolved.is_dir():
        raise ValueError(
            f”Project root is not a directory: {resolved}”
        )

    return resolved


def is_inside_root(path: Path, root: Path) -> bool:
    “””Verify that a path remains inside the project root.”””

    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def is_excluded(path: Path, root: Path) -> bool:
    “””Exclude protected paths, files, and symbolic links.”””

    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    if path.is_symlink():
        return True

    if path.name in EXCLUDED_FILES:
        return True

    if any(
        part in EXCLUDED_DIRECTORIES
        for part in relative.parts
    ):
        return True

    return False


def discover_html_files(root: Path) -> list[Path]:
    “””
    Discover eligible HTML documents without following directory symlinks.
    “””

    results: list[Path] = []

    for current, directories, files in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in EXCLUDED_DIRECTORIES
            and not (current_path / directory).is_symlink()
        )

        for filename in files:
            path = current_path / filename

            if path.suffix.lower() not in HTML_EXTENSIONS:
                continue

            if is_excluded(path, root):
                continue

            if not path.is_file():
                continue

            results.append(path)

    return sorted(results)


# =============================================================================
# 06. REQUIRED ASSET VALIDATION
# =============================================================================

def validate_required_assets(root: Path) -> list[str]:
    “””Verify required PWA resources before execution.”””

    missing: list[str] = []

    for relative_path in REQUIRED_ASSETS:
        path = root / relative_path

        if path.is_symlink() or not path.is_file():
            missing.append(relative_path)

    return missing


def registration_script_available(root: Path) -> bool:
    “””Check whether the registration script exists.”””

    path = root / “pwa-register.js”

    return (
        path.is_file()
        and not path.is_symlink()
    )


# =============================================================================
# 07. NEWLINE VALIDATION
# =============================================================================

def detect_newline(
    content: str,
) -> tuple[bool, str, str]:
    “””
    Detect the newline convention.

    Mixed newline styles and standalone carriage returns are rejected.
    “””

    has_crlf = “\r\n” in content
    without_crlf = content.replace(“\r\n”, “”)

    if “\r” in without_crlf:
        return (
            False,
            “”,
            “Standalone CR line endings are unsupported.”,
        )

    has_lf = “\n” in without_crlf

    if has_crlf and has_lf:
        return (
            False,
            “”,
            “Mixed LF and CRLF line endings.”,
        )

    newline = “\r\n” if has_crlf else “\n”

    return True, newline, “”


# =============================================================================
# 08. HTML INSERTION
# =============================================================================

def insert_into_head(
    source: str,
    content: str,
    newline: str,
) -> str:
    “””Insert metadata before the closing head element.”””

    pattern = re.compile(
        r”</head\s*>”,
        re.IGNORECASE,
    )

    if not pattern.search(source):
        raise ValueError(
            “Missing closing </head> element.”
        )

    return pattern.sub(
        lambda match: content + newline + match.group(0),
        source,
        count=1,
    )


def insert_before_body(
    source: str,
    content: str,
    newline: str,
) -> str:
    “””Insert registration script before the closing body element.”””

    pattern = re.compile(
        r”</body\s*>”,
        re.IGNORECASE,
    )

    if not pattern.search(source):
        raise ValueError(
            “Missing closing </body> element.”
        )

    return pattern.sub(
        lambda match: content + newline + match.group(0),
        source,
        count=1,
    )


# =============================================================================
# 09. HTML UPDATE LOGIC
# =============================================================================

def update_html(
    source: str,
    *,
    registration_available: bool,
    newline: str,
) -> tuple[str, list[str], list[str]]:
    “””
    Add missing PWA metadata without replacing existing references.

    Existing duplicate metadata is reported, never automatically deleted.
    “””

    metadata = inspect_html(source)

    head_additions: list[str] = []
    body_additions: list[str] = []
    changes: list[str] = []
    issues: list[str] = []

    # -————————————————————————
    # Duplicate detection
    # -————————————————————————

    for field_name, count in asdict(metadata).items():
        if count > 1:
            issues.append(
                f”Duplicate metadata: {field_name} ({count} occurrences).”
            )

    # -————————————————————————
    # Manifest
    # -————————————————————————

    if metadata.manifest == 0:
        head_additions.append(
            f’<link rel=“manifest” href=“{MANIFEST_PATH}”>’
        )
        changes.append(“manifest”)

    # -————————————————————————
    # Theme color
    # -————————————————————————

    if metadata.theme_color == 0:
        head_additions.append(
            f’<meta name=“theme-color” content=“{THEME_COLOR}”>’
        )
        changes.append(“theme-color”)

    # -————————————————————————
    # Android metadata
    # -————————————————————————

    if metadata.mobile_web_app == 0:
        head_additions.append(
            ‘<meta name=“mobile-web-app-capable” content=“yes”>’
        )
        changes.append(“mobile-web-app”)

    # -————————————————————————
    # Apple metadata
    # -————————————————————————

    if metadata.apple_web_app == 0:
        head_additions.append(
            ‘<meta name=“apple-mobile-web-app-capable” content=“yes”>’
        )
        changes.append(“apple-web-app”)

    if metadata.apple_status_bar == 0:
        head_additions.append(
            ‘<meta name=“apple-mobile-web-app-status-bar-style” ‘
            ‘content=“black-translucent”>’
        )
        changes.append(“apple-status-bar”)

    if metadata.apple_touch_icon == 0:
        head_additions.append(
            f’<link rel=“apple-touch-icon” href=“{APPLE_ICON_PATH}”>’
        )
        changes.append(“apple-touch-icon”)

    # -————————————————————————
    # Service worker registration
    # -————————————————————————

    if registration_available:
        if metadata.registration_script == 0:
            body_additions.append(
                f’<script src=“{REGISTER_SCRIPT_PATH}” defer></script>’
            )
            changes.append(“service-worker-registration”)

    # -————————————————————————
    # Apply head additions
    # -————————————————————————

    updated = source

    if head_additions:
        block = (
            newline
            + “  “
            + (newline + “  “).join(head_additions)
        )

        updated = insert_into_head(
            updated,
            block,
            newline,
        )

    # -————————————————————————
    # Apply body additions
    # -————————————————————————

    if body_additions:
        block = (
            newline
            + “  “
            + (newline + “  “).join(body_additions)
        )

        updated = insert_before_body(
            updated,
            block,
            newline,
        )

    return updated, changes, issues


# =============================================================================
# 10. UTF-8 FILE READING
# =============================================================================

def read_utf8_preserving_newlines(
    path: Path,
) -> tuple[str, bytes]:
    “””Read UTF-8 content without newline conversion.”””

    raw = path.read_bytes()

    if raw.startswith(b”\xef\xbb\xbf”):
        raise ValueError(
            “UTF-8 BOM detected; refusing automatic modification.”
        )

    source = raw.decode(“utf-8”)

    return source, raw


# =============================================================================
# 11. ATOMIC FILE WRITING
# =============================================================================

def atomic_write(
    path: Path,
    content: str,
    original_bytes: bytes,
    original_stat: os.stat_result,
) -> None:
    “””
    Replace a file atomically while preserving permissions.

    Before replacement, verify that the source still has the same
    file identity and content that were originally inspected.
    “””

    if path.is_symlink():
        raise ValueError(
            “Refusing to modify a symbolic link.”
        )

    if not path.is_file():
        raise ValueError(
            “Target is not a regular file.”
        )

    current_stat = path.stat()

    if not stat.S_ISREG(current_stat.st_mode):
        raise ValueError(
            “Target is not a regular file.”
        )

    if (
        current_stat.st_dev != original_stat.st_dev
        or current_stat.st_ino != original_stat.st_ino
    ):
        raise ValueError(
            “Source file identity changed.”
        )

    current_bytes = path.read_bytes()

    if current_bytes != original_bytes:
        raise ValueError(
            “Source content changed during processing.”
        )

    temporary_path: Path | None = None

    try:
        with NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“”,
            dir=path.parent,
            prefix=f”.{path.name}.”,
            suffix=“.tmp”,
            delete=False,
        ) as temporary:

            temporary.write(content)
            temporary.flush()
            os.fsync(temporary.fileno())

            temporary_path = Path(temporary.name)

        os.chmod(
            temporary_path,
            stat.S_IMODE(original_stat.st_mode),
        )

        # Recheck source immediately before replacement.
        if path.is_symlink():
            raise ValueError(
                “Source became a symbolic link.”
            )

        final_stat = path.stat()

        if (
            final_stat.st_dev != original_stat.st_dev
            or final_stat.st_ino != original_stat.st_ino
        ):
            raise ValueError(
                “Source identity changed before replacement.”
            )

        if path.read_bytes() != original_bytes:
            raise ValueError(
                “Source content changed before replacement.”
            )

        os.replace(
            temporary_path,
            path,
        )

        temporary_path = None

        # Synchronize containing directory where supported.
        try:
            directory_fd = os.open(
                path.parent,
                os.O_RDONLY,
            )

            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)

        except OSError:
            pass

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


# =============================================================================
# 12. FILE PROCESSING
# =============================================================================

def process_file(
    path: Path,
    root: Path,
    *,
    write: bool,
    registration_available: bool,
) -> FileResult:
    “””Inspect and optionally update one HTML document.”””

    relative = path.relative_to(root)
    relative_name = relative.as_posix()

    try:
        original, original_bytes = read_utf8_preserving_newlines(path)

        safe, newline, reason = detect_newline(original)

        if not safe:
            return FileResult(
                path=relative_name,
                status=“skipped”,
                message=reason,
            )

        original_stat = path.stat()

        updated, changes, issues = update_html(
            original,
            registration_available=registration_available,
            newline=newline,
        )

        if not changes:
            status = “unchanged”

            if issues:
                status = “issues”

            return FileResult(
                path=relative_name,
                status=status,
                issues=issues,
            )

        if not write:
            return FileResult(
                path=relative_name,
                status=“would-update”,
                changes=changes,
                issues=issues,
            )

        atomic_write(
            path,
            updated,
            original_bytes,
            original_stat,
        )

        return FileResult(
            path=relative_name,
            status=“updated”,
            changes=changes,
            issues=issues,
        )

    except (
        UnicodeDecodeError,
        OSError,
        ValueError,
    ) as error:

        return FileResult(
            path=relative_name,
            status=“failed”,
            message=str(error),
        )


# =============================================================================
# 13. COMMAND-LINE ARGUMENTS
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    “””Parse and validate command-line arguments.”””

    parser = argparse.ArgumentParser(
        description=(
            “Safely integrate missing MedOrbits PWA metadata “
            “into eligible HTML pages.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    mode = parser.add_mutually_exclusive_group()

    mode.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview proposed changes without modifying files.”,
    )

    mode.add_argument(
        “—check”,
        action=“store_true”,
        help=“Validate PWA integration without modifying files.”,
    )

    mode.add_argument(
        “—write”,
        action=“store_true”,
        help=“Explicitly authorize HTML file modifications.”,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=PROJECT_ROOT,
        help=“Project root directory.”,
    )

    parser.add_argument(
        “—report”,
        type=Path,
        default=None,
        help=“Optional JSON report output path.”,
    )

    parser.add_argument(
        “—no-report”,
        action=“store_true”,
        help=“Disable JSON report generation.”,
    )

    return parser.parse_args()


# =============================================================================
# 14. REPORTING
# =============================================================================

def print_header() -> None:
    “””Display execution header.”””

    print(“=“ * 72)
    print(“MEDORBITS | PROGRESSIVE WEB APP INTEGRATION”)
    print(“Configuration revision: 5.1.0”)
    print(“=“ * 72)


def print_result(result: FileResult) -> None:
    “””Display an individual file result.”””

    if result.status == “updated”:
        print(
            f”[UPDATED] {result.path} “
            f”[{‘, ‘.join(result.changes)}]”
        )

    elif result.status == “would-update”:
        print(
            f”[PREVIEW] {result.path} “
            f”[{‘, ‘.join(result.changes)}]”
        )

    elif result.status == “unchanged”:
        print(f”[OK] {result.path}”)

    elif result.status == “issues”:
        print(
            f”[ISSUE] {result.path}: “
            f”{‘; ‘.join(result.issues)}”
        )

    elif result.status == “skipped”:
        log(
            “WARNING”,
            f”{result.path}: {result.message}”,
        )

    elif result.status == “failed”:
        log(
            “ERROR”,
            f”{result.path}: {result.message}”,
        )

    if result.issues and result.status != “issues”:
        for issue in result.issues:
            log(“WARNING”, issue)


def print_summary(summary: IntegrationSummary) -> None:
    “””Display the execution summary.”””

    print()
    print(“=“ * 72)
    print(“INTEGRATION SUMMARY”)
    print(“=“ * 72)

    print(f”HTML files discovered:       {summary.discovered}”)
    print(f”Files updated:               {summary.updated}”)
    print(f”Files requiring changes:     {summary.would_update}”)
    print(f”Files unchanged:             {summary.unchanged}”)
    print(f”Files skipped:               {summary.skipped}”)
    print(f”Files failed:                {summary.failed}”)
    print(f”Files with duplicate data:   {summary.duplicate_metadata}”)

    print(“=“ * 72)


# =============================================================================
# 15. JSON REPORT
# =============================================================================

def write_report(
    root: Path,
    results: list[FileResult],
    summary: IntegrationSummary,
    mode: str,
    report_path: Path,
) -> None:
    “””Write a machine-readable execution report.”””

    if not is_inside_root(report_path, root):
        raise ValueError(
            “Report path must be located inside the project root.”
        )

    if report_path.is_symlink():
        raise ValueError(
            “Report destination cannot be a symbolic link.”
        )

    report_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    report = {
        “application”: “MedOrbits”,
        “utility”: “Progressive Web App Integration”,
        “version”: “3.0.4”,
        “configuration_revision”: “5.1.0”,
        “generated_at”: datetime.now(timezone.utc).isoformat(),
        “mode”: mode,
        “summary”: asdict(summary),
        “results”: [
            asdict(result)
            for result in results
        ],
    }

    temporary_path: Path | None = None

    try:
        with NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“\n”,
            dir=report_path.parent,
            prefix=“.pwa-report-“,
            suffix=“.tmp”,
            delete=False,
        ) as temporary:

            json.dump(
                report,
                temporary,
                indent=2,
                ensure_ascii=False,
            )

            temporary.write(“\n”)
            temporary.flush()
            os.fsync(temporary.fileno())

            temporary_path = Path(temporary.name)

        os.replace(
            temporary_path,
            report_path,
        )

        temporary_path = None

    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


# =============================================================================
# 16. MAIN EXECUTION
# =============================================================================

def main() -> int:
    “””Execute the PWA integration utility.”””

    args = parse_arguments()

    print_header()

    try:
        root = validate_root(args.root)

    except (OSError, ValueError) as error:
        log(
            “ERROR”,
            f”Invalid project root: {error}”,
        )
        return 2

    print(f”Project root: {root}”)

    # -————————————————————————
    # Validate mandatory PWA assets.
    # -————————————————————————

    missing_assets = validate_required_assets(root)

    if missing_assets:
        log(
            “ERROR”,
            “Required PWA assets are missing:”,
        )

        for asset in missing_assets:
            print(f”  - {asset}”)

        print(
            “\nCreate or restore these assets before “
            “running the integration utility.”
        )

        return 2

    # -————————————————————————
    # Check registration script.
    # -————————————————————————

    registration_available = registration_script_available(root)

    if registration_available:
        log(
            “SUCCESS”,
            “PWA registration script found.”,
        )
    else:
        log(
            “WARNING”,
            “pwa-register.js not found. “
            “Registration references will not be inserted.”,
        )

    # -————————————————————————
    # Determine execution mode.
    # -————————————————————————

    if args.write:
        mode = “write”
        write = True

    elif args.check:
        mode = “check”
        write = False

    else:
        mode = “dry-run”
        write = False

    log(
        “INFO”,
        f”Execution mode: {mode.upper()}”,
    )

    # -————————————————————————
    # Discover HTML files.
    # -————————————————————————

    files = discover_html_files(root)

    summary = IntegrationSummary(
        discovered=len(files),
    )

    print(f”HTML files discovered: {len(files)}”)

    if not files:
        log(
            “WARNING”,
            “No eligible HTML files found.”,
        )

    # -————————————————————————
    # Process HTML documents.
    # -————————————————————————

    results: list[FileResult] = []

    for path in files:
        result = process_file(
            path,
            root,
            write=write,
            registration_available=registration_available,
        )

        results.append(result)

        print_result(result)

        if result.status == “updated”:
            summary.updated += 1

        elif result.status == “would-update”:
            summary.would_update += 1

        elif result.status == “unchanged”:
            summary.unchanged += 1

        elif result.status == “issues”:
            summary.unchanged += 1

        elif result.status == “skipped”:
            summary.skipped += 1

        elif result.status == “failed”:
            summary.failed += 1

        if result.issues:
            summary.duplicate_metadata += 1

    # -————————————————————————
    # Generate report.
    # -————————————————————————

    if not args.no_report:
        report_path = (
            args.report.resolve()
            if args.report
            else root / REPORT_DIRECTORY / REPORT_FILENAME
        )

        try:
            write_report(
                root,
                results,
                summary,
                mode,
                report_path,
            )

            log(
                “SUCCESS”,
                f”Report saved: {report_path.relative_to(root)}”,
            )

        except (OSError, ValueError) as error:
            log(
                “ERROR”,
                f”Report generation failed: {error}”,
            )
            return 1

    # -————————————————————————
    # Print summary.
    # -————————————————————————

    print_summary(summary)

    # -————————————————————————
    # Final validation.
    # -————————————————————————

    if summary.failed or summary.skipped:
        log(
            “ERROR”,
            “One or more files could not be processed.”,
        )
        return 1

    if summary.duplicate_metadata:
        log(
            “WARNING”,
            “Duplicate metadata detected. “
            “Existing metadata was preserved.”,
        )

    if not registration_available:
        log(
            “WARNING”,
            “Service worker registration is incomplete.”,
        )

        if args.check:
            return 1

    if args.check:
        if summary.would_update or summary.duplicate_metadata:
            log(
                “ERROR”,
                “PWA validation failed. “
                “Missing or duplicate metadata requires attention.”,
            )
            return 1

        log(
            “SUCCESS”,
            “PWA metadata validation passed.”,
        )
        return 0

    if not args.write:
        log(
            “SUCCESS”,
            “Preview completed. No HTML files were modified.”,
        )

        print(
            “To apply the proposed changes, explicitly run “
            “with —write.”
        )

        return 0

    log(
        “SUCCESS”,
        “PWA integration completed.”,
    )

    print(
        “Review the resulting changes before committing.”
    )

    return 0


# =============================================================================
# 17. ENTRY POINT
# =============================================================================

if __name__ == “__main__”:
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        print(
            “\n[INTERRUPTED] Operation cancelled.”,
            file=sys.stderr,
        )
        sys.exit(130)

    except Exception as error:
        print(
            f”\n[FATAL] Unexpected error: {error}”,
            file=sys.stderr,
        )
        sys.exit(1)


# =============================================================================
# END OF MEDORBITS PWA INTEGRATION UTILITY
# =============================================================================
