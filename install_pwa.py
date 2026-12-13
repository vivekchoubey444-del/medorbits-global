#!/usr/bin/env python3
# -*- coding: utf-8 -*-

“””
===============================================================================
MEDORBITS — PROGRESSIVE WEB APP INTEGRATION UTILITY
File: /install_pwa.py
Project version: 3.0.4
Configuration revision: 5.0.0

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

SAFETY
——
- Default execution is read-only.
- Actual modifications require —write.
- Does not delete HTML content.
- Does not overwrite existing manifest references.
- Does not replace existing metadata.
- Does not create missing PWA assets.
- Does not generate a missing registration script.
- Does not execute JavaScript.
- Does not install dependencies.
- Does not perform network operations.
- Does not modify excluded directories.
- Does not intentionally follow symbolic links.
- Does not modify files during —dry-run or —check.

EXIT CODES
-———
0   Successful operation or validation.
1   Validation failure, skipped file, or incomplete operation.
2   Invalid configuration or missing required PWA assets.
130 Operation interrupted.

IMPORTANT
———
This is a conservative HTML integration utility, not a full HTML
rewriter or JavaScript service-worker generator.
===============================================================================
“””

from __future__ import annotations

import argparse
import os
import re
import stat
import sys

from dataclasses import dataclass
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


# =============================================================================
# 02. DATA STRUCTURES
# =============================================================================

@dataclass
class HTMLMetadata:
    manifest: bool = False
    theme_color: bool = False
    mobile_web_app: bool = False
    apple_web_app: bool = False
    apple_status_bar: bool = False
    apple_touch_icon: bool = False
    registration_script: bool = False


@dataclass
class FileResult:
    path: Path
    status: str
    changes: tuple[str, ...] = ()
    message: str = “”


@dataclass
class IntegrationSummary:
    discovered: int = 0
    updated: int = 0
    would_update: int = 0
    unchanged: int = 0
    skipped: int = 0
    failed: int = 0


# =============================================================================
# 03. HTML INSPECTION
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
                self.metadata.manifest = True

            if “apple-touch-icon” in rel:
                self.metadata.apple_touch_icon = True

        elif tag == “meta”:
            name = attributes.get(“name”, “”).lower()

            if name == “theme-color”:
                self.metadata.theme_color = True

            elif name == “mobile-web-app-capable”:
                self.metadata.mobile_web_app = True

            elif name == “apple-mobile-web-app-capable”:
                self.metadata.apple_web_app = True

            elif name == “apple-mobile-web-app-status-bar-style”:
                self.metadata.apple_status_bar = True

        elif tag == “script”:
            src = attributes.get(“src”, “”).strip()

            if src:
                clean_src = re.split(r”[?#]”, src, maxsplit=1)[0]
                filename = clean_src.rstrip(“/“).rsplit(“/“, 1)[-1]

                if filename.lower() == SCRIPT_FILENAME:
                    self.metadata.registration_script = True


def inspect_html(source: str) -> HTMLMetadata:
    “””
    Parse HTML and return detected PWA metadata.
    “””

    parser = MetadataParser()
    parser.feed(source)
    parser.close()

    return parser.metadata


# =============================================================================
# 04. PROJECT PATH VALIDATION
# =============================================================================

def validate_root(root: Path) -> Path:
    “””
    Validate and normalize the project root.
    “””

    if root.is_symlink():
        raise ValueError(“Project root cannot be a symbolic link.”)

    resolved = root.resolve(strict=True)

    if not resolved.is_dir():
        raise ValueError(f”Project root is not a directory: {resolved}”)

    return resolved


def is_excluded(path: Path, root: Path) -> bool:
    “””
    Exclude protected paths, files and symbolic links.
    “””

    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    if path.is_symlink():
        return True

    if path.name in EXCLUDED_FILES:
        return True

    if any(part in EXCLUDED_DIRECTORIES for part in relative.parts):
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
# 05. REQUIRED ASSET VALIDATION
# =============================================================================

def validate_required_assets(root: Path) -> list[str]:
    “””
    Verify required PWA resources before any write operation.
    “””

    missing: list[str] = []

    for relative_path in REQUIRED_ASSETS:
        path = root / relative_path

        if path.is_symlink() or not path.is_file():
            missing.append(relative_path)

    return missing


def registration_script_available(root: Path) -> bool:
    “””
    Check whether the registration script exists.
    “””

    path = root / “pwa-register.js”

    return (
        path.is_file()
        and not path.is_symlink()
    )


# =============================================================================
# 06. NEWLINE VALIDATION
# =============================================================================

def detect_newline(content: str) -> tuple[bool, str, str]:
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
# 07. HTML INSERTION
# =============================================================================

def insert_into_head(
    source: str,
    content: str,
    newline: str,
) -> str:
    “””
    Insert metadata before the closing head element.
    “””

    pattern = re.compile(
        r”</head\s*>”,
        re.IGNORECASE,
    )

    if not pattern.search(source):
        raise ValueError(“Missing closing </head> element.”)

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
    “””
    Insert registration script before the closing body element.
    “””

    pattern = re.compile(
        r”</body\s*>”,
        re.IGNORECASE,
    )

    if not pattern.search(source):
        raise ValueError(“Missing closing </body> element.”)

    return pattern.sub(
        lambda match: content + newline + match.group(0),
        source,
        count=1,
    )


# =============================================================================
# 08. HTML UPDATE LOGIC
# =============================================================================

def update_html(
    source: str,
    *,
    registration_available: bool,
    newline: str,
) -> tuple[str, list[str]]:
    “””
    Add missing PWA metadata without replacing existing references.
    “””

    metadata = inspect_html(source)

    head_additions: list[str] = []
    body_additions: list[str] = []
    changes: list[str] = []

    # -————————————————————————
    # Manifest
    # -————————————————————————

    if not metadata.manifest:
        head_additions.append(
            f’<link rel=“manifest” href=“{MANIFEST_PATH}”>’
        )
        changes.append(“manifest”)

    # -————————————————————————
    # Theme color
    # -————————————————————————

    if not metadata.theme_color:
        head_additions.append(
            f’<meta name=“theme-color” content=“{THEME_COLOR}”>’
        )
        changes.append(“theme-color”)

    # -————————————————————————
    # Android metadata
    # -————————————————————————

    if not metadata.mobile_web_app:
        head_additions.append(
            ‘<meta name=“mobile-web-app-capable” content=“yes”>’
        )
        changes.append(“mobile-web-app”)

    # -————————————————————————
    # Apple metadata
    # -————————————————————————

    if not metadata.apple_web_app:
        head_additions.append(
            ‘<meta name=“apple-mobile-web-app-capable” content=“yes”>’
        )
        changes.append(“apple-web-app”)

    if not metadata.apple_status_bar:
        head_additions.append(
            ‘<meta name=“apple-mobile-web-app-status-bar-style” ‘
            ‘content=“black-translucent”>’
        )
        changes.append(“apple-status-bar”)

    if not metadata.apple_touch_icon:
        head_additions.append(
            f’<link rel=“apple-touch-icon” href=“{APPLE_ICON_PATH}”>’
        )
        changes.append(“apple-touch-icon”)

    # -————————————————————————
    # Service worker registration
    # -————————————————————————

    if registration_available and not metadata.registration_script:
        body_additions.append(
            f’<script src=“{REGISTER_SCRIPT_PATH}” defer></script>’
        )
        changes.append(“service-worker-registration”)

    # -————————————————————————
    # Apply additions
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

    return updated, changes


# =============================================================================
# 09. UTF-8 FILE READING
# =============================================================================

def read_utf8_preserving_newlines(
    path: Path,
) -> tuple[str, bytes]:
    “””
    Read UTF-8 content without newline conversion.
    “””

    raw = path.read_bytes()

    if raw.startswith(b”\xef\xbb\xbf”):
        raise ValueError(
            “UTF-8 BOM detected; refusing automatic modification.”
        )

    source = raw.decode(“utf-8”)

    return source, raw


# =============================================================================
# 10. ATOMIC FILE WRITING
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
        raise ValueError(“Refusing to modify a symbolic link.”)

    if not path.is_file():
        raise ValueError(“Target is not a regular file.”)

    current_stat = path.stat()

    if not stat.S_ISREG(current_stat.st_mode):
        raise ValueError(“Target is not a regular file.”)

    if (
        current_stat.st_dev != original_stat.st_dev
        or current_stat.st_ino != original_stat.st_ino
    ):
        raise ValueError(“Source file identity changed.”)

    current_bytes = path.read_bytes()

    if current_bytes != original_bytes:
        raise ValueError(“Source content changed during processing.”)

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
            raise ValueError(“Source became a symbolic link.”)

        final_stat = path.stat()

        if (
            final_stat.st_dev != original_stat.st_dev
            or final_stat.st_ino != original_stat.st_ino
        ):
            raise ValueError(“Source identity changed before replacement.”)

        if path.read_bytes() != original_bytes:
            raise ValueError(“Source content changed before replacement.”)

        os.replace(temporary_path, path)
        temporary_path = None

        # Attempt to synchronize the containing directory.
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
            # Some platforms do not support directory fsync.
            pass

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


# =============================================================================
# 11. FILE PROCESSING
# =============================================================================

def process_file(
    path: Path,
    root: Path,
    *,
    write: bool,
    registration_available: bool,
) -> FileResult:
    “””
    Inspect and optionally update one HTML document.
    “””

    relative = path.relative_to(root)

    try:
        original, original_bytes = read_utf8_preserving_newlines(path)

        safe, newline, reason = detect_newline(original)

        if not safe:
            return FileResult(
                path=relative,
                status=“skipped”,
                message=reason,
            )

        original_stat = path.stat()

        updated, changes = update_html(
            original,
            registration_available=registration_available,
            newline=newline,
        )

        if not changes:
            return FileResult(
                path=relative,
                status=“unchanged”,
            )

        if not write:
            return FileResult(
                path=relative,
                status=“would-update”,
                changes=tuple(changes),
            )

        atomic_write(
            path,
            updated,
            original_bytes,
            original_stat,
        )

        return FileResult(
            path=relative,
            status=“updated”,
            changes=tuple(changes),
        )

    except (
        UnicodeDecodeError,
        OSError,
        ValueError,
    ) as error:

        return FileResult(
            path=relative,
            status=“skipped”,
            message=str(error),
        )


# =============================================================================
# 12. COMMAND-LINE ARGUMENTS
# =============================================================================

def parse_arguments() -> argparse.Namespace:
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

    return parser.parse_args()


# =============================================================================
# 13. REPORTING
# =============================================================================

def print_header() -> None:
    print(“=“ * 72)
    print(“MEDORBITS | PROGRESSIVE WEB APP INTEGRATION”)
    print(“Configuration revision: 5.0.0”)
    print(“=“ * 72)


def print_result(result: FileResult) -> None:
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

    elif result.status == “skipped”:
        print(
            f”[SKIPPED] {result.path}: {result.message}”
        )


def print_summary(summary: IntegrationSummary) -> None:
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

    print(“=“ * 72)


# =============================================================================
# 14. MAIN EXECUTION
# =============================================================================

def main() -> int:
    args = parse_arguments()

    print_header()

    try:
        root = validate_root(args.root)

    except (OSError, ValueError) as error:
        print(
            f”[ERROR] Invalid project root: {error}”,
            file=sys.stderr,
        )
        return 2

    print(f”Project root: {root}”)

    # -————————————————————————
    # Validate mandatory assets before any modifications.
    # -————————————————————————

    missing_assets = validate_required_assets(root)

    if missing_assets:
        print(“\n[ERROR] Required PWA assets are missing:”)

        for asset in missing_assets:
            print(f”  - {asset}”)

        print(
            “\nCreate or restore these assets before running “
            “the integration utility.”
        )

        return 2

    # -————————————————————————
    # Registration script is optional for metadata integration.
    # -————————————————————————

    registration_available = registration_script_available(root)

    if registration_available:
        print(“[OK] PWA registration script found.”)
    else:
        print(
            “[WARNING] pwa-register.js not found. “
            “Registration references will not be inserted.”
        )

    # -————————————————————————
    # Discover eligible HTML files.
    # -————————————————————————

    files = discover_html_files(root)

    summary = IntegrationSummary(
        discovered=len(files),
    )

    print(f”HTML files discovered: {len(files)}”)

    if not files:
        print(“[INFO] No eligible HTML files found.”)
        return 0

    # -————————————————————————
    # Explicit write authorization.
    # -————————————————————————

    write = args.write

    if write:
        print(“[MODE] WRITE - HTML modifications are authorized.”)
    elif args.check:
        print(“[MODE] CHECK - Read-only validation.”)
    else:
        print(“[MODE] DRY RUN - Read-only preview.”)

    # -————————————————————————
    # Process files.
    # -————————————————————————

    for path in files:
        result = process_file(
            path,
            root,
            write=write,
            registration_available=registration_available,
        )

        print_result(result)

        if result.status == “updated”:
            summary.updated += 1

        elif result.status == “would-update”:
            summary.would_update += 1

        elif result.status == “unchanged”:
            summary.unchanged += 1

        elif result.status == “skipped”:
            summary.skipped += 1

    # -————————————————————————
    # Report.
    # -————————————————————————

    print_summary(summary)

    # -————————————————————————
    # Final status.
    # -————————————————————————

    if args.check:
        if (
            summary.would_update
            or summary.skipped
            or not registration_available
        ):
            print(“[FAILED] PWA validation requires attention.”)
            return 1

        print(“[PASSED] PWA metadata validation completed.”)
        return 0

    if not write:
        print(“[COMPLETE] Preview finished. No files were modified.”)

        if summary.skipped:
            return 1

        print(“To apply changes, explicitly run with —write.”)
        return 0

    if summary.skipped:
        print(
            “[WARNING] Some files could not be updated. “
            “Review the skipped files.”
        )
        return 1

    print(“[SUCCESS] PWA integration completed.”)
    print(“Review the changes before committing.”)

    return 0


# =============================================================================
# 15. ENTRY POINT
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
