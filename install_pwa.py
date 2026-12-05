
#!/usr/bin/env python3
"""
===============================================================================
MedOrbits -- PWA Integration Utility
File: /install_pwa.py
Project version: 3.0.0
Python: 3.12+

Purpose:
    Add missing Progressive Web App metadata and registration scripts
    to MedOrbits HTML pages.

Features:
    - Manifest integration
    - Theme color metadata
    - Apple mobile web application metadata
    - Apple touch icon
    - PWA registration script
    - Duplicate detection
    - Dry-run mode
    - Check-only mode
    - Atomic file updates
    - UTF-8 validation
    - Preservation of existing HTML content

Safety:
    - Does not delete HTML content.
    - Does not overwrite existing manifest references.
    - Does not create missing image assets.
    - Does not generate a missing registration script.
    - Does not modify files in dry-run or check mode.
===============================================================================
"""

from __future__ import annotations

import argparse
import os
import re
import sys

from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from tempfile import NamedTemporaryFile


# =============================================================================
# 01. PROJECT CONFIGURATION
# =============================================================================

ROOT = Path(__file__).resolve().parent

MANIFEST_PATH = "/manifest.json"
THEME_COLOR = "#041321"
APPLE_ICON_PATH = "/assets/pwa/icon-192.png"
REGISTER_SCRIPT_PATH = "/pwa-register.js"

EXCLUDED_DIRECTORIES = {
    ".git",
    ".github",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "dist",
    "build",
    "coverage",
    "htmlcov",
    ".next",
    ".nuxt",
    ".cache",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "vendor",
    "generated",
    "storage",
    "duplicate-quarantine",
    "repository-reports",
}

EXCLUDED_FILES = {
    "404.html",
}

HTML_EXTENSIONS = {
    ".html",
    ".htm",
}


# =============================================================================
# 02. HTML INSPECTION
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


class MetadataParser(HTMLParser):
    """Inspect HTML metadata without changing the original document."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.metadata = HTMLMetadata()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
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
            key.lower(): (value or "")
            for key, value in attrs
        }

        tag = tag.lower()

        if tag == "link":
            rel = attributes.get("rel", "").lower().split()

            if "manifest" in rel:
                self.metadata.manifest = True

            if "apple-touch-icon" in rel:
                self.metadata.apple_touch_icon = True

        elif tag == "meta":
            name = attributes.get("name", "").lower()

            if name == "theme-color":
                self.metadata.theme_color = True

            elif name == "mobile-web-app-capable":
                self.metadata.mobile_web_app = True

            elif name == "apple-mobile-web-app-capable":
                self.metadata.apple_web_app = True

            elif name == "apple-mobile-web-app-status-bar-style":
                self.metadata.apple_status_bar = True

        elif tag == "script":
            src = attributes.get("src", "").split("?")[0].split("#")[0]

            if src.endswith("pwa-register.js"):
                self.metadata.registration_script = True


def inspect_html(source: str) -> HTMLMetadata:
    parser = MetadataParser()
    parser.feed(source)
    parser.close()
    return parser.metadata


# =============================================================================
# 03. PATH FILTERING
# =============================================================================

def is_excluded(path: Path) -> bool:
    relative = path.relative_to(ROOT)

    if path.name in EXCLUDED_FILES:
        return True

    return any(
        part in EXCLUDED_DIRECTORIES
        for part in relative.parts
    )


def discover_html_files() -> list[Path]:
    results: list[Path] = []

    for path in ROOT.rglob("*"):
        if not path.is_file():
            continue

        if path.is_symlink():
            continue

        if path.suffix.lower() not in HTML_EXTENSIONS:
            continue

        if is_excluded(path):
            continue

        results.append(path)

    return sorted(results)


# =============================================================================
# 04. HTML MODIFICATION
# =============================================================================

def insert_into_head(source: str, content: str) -> str:
    pattern = re.compile(r"</head\s*>", re.IGNORECASE)

    if not pattern.search(source):
        raise ValueError("Missing closing </head> element.")

    return pattern.sub(
        lambda match: content + "\n" + match.group(0),
        source,
        count=1,
    )


def insert_before_body(source: str, content: str) -> str:
    pattern = re.compile(r"</body\s*>", re.IGNORECASE)

    if not pattern.search(source):
        raise ValueError("Missing closing </body> element.")

    return pattern.sub(
        lambda match: content + "\n" + match.group(0),
        source,
        count=1,
    )


def update_html(source: str, registration_available: bool) -> tuple[str, list[str]]:
    metadata = inspect_html(source)

    head_additions: list[str] = []
    body_additions: list[str] = []
    changes: list[str] = []

    # -------------------------------------------------
    # Manifest
    # -------------------------------------------------

    if not metadata.manifest:
        head_additions.append(
            f'<link rel="manifest" href="{MANIFEST_PATH}">'
        )
        changes.append("manifest")

    # -------------------------------------------------
    # Theme color
    # -------------------------------------------------

    if not metadata.theme_color:
        head_additions.append(
            f'<meta name="theme-color" content="{THEME_COLOR}">'
        )
        changes.append("theme-color")

    # -------------------------------------------------
    # Android metadata
    # -------------------------------------------------

    if not metadata.mobile_web_app:
        head_additions.append(
            '<meta name="mobile-web-app-capable" content="yes">'
        )
        changes.append("mobile-web-app")

    # -------------------------------------------------
    # Apple metadata
    # -------------------------------------------------

    if not metadata.apple_web_app:
        head_additions.append(
            '<meta name="apple-mobile-web-app-capable" content="yes">'
        )
        changes.append("apple-web-app")

    if not metadata.apple_status_bar:
        head_additions.append(
            '<meta name="apple-mobile-web-app-status-bar-style" '
            'content="black-translucent">'
        )
        changes.append("apple-status-bar")

    if not metadata.apple_touch_icon:
        head_additions.append(
            f'<link rel="apple-touch-icon" href="{APPLE_ICON_PATH}">'
        )
        changes.append("apple-touch-icon")

    # -------------------------------------------------
    # PWA registration
    # -------------------------------------------------

    if registration_available and not metadata.registration_script:
        body_additions.append(
            f'<script src="{REGISTER_SCRIPT_PATH}" defer></script>'
        )
        changes.append("service-worker-registration")

    # -------------------------------------------------
    # Apply changes
    # -------------------------------------------------

    updated = source

    if head_additions:
        block = "\n  " + "\n  ".join(head_additions)
        updated = insert_into_head(updated, block)

    if body_additions:
        block = "\n  " + "\n  ".join(body_additions)
        updated = insert_before_body(updated, block)

    return updated, changes


# =============================================================================
# 05. SAFE FILE WRITING
# =============================================================================

def atomic_write(path: Path, content: str) -> None:
    original_mode = path.stat().st_mode

    temporary_path: Path | None = None

    try:
        with NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="",
            dir=path.parent,
            prefix=f".{path.name}.",
            suffix=".tmp",
            delete=False,
        ) as temporary:
            temporary.write(content)
            temporary.flush()
            os.fsync(temporary.fileno())

            temporary_path = Path(temporary.name)

        os.chmod(temporary_path, original_mode)

        os.replace(temporary_path, path)

    except Exception:
        if temporary_path and temporary_path.exists():
            temporary_path.unlink()

        raise


# =============================================================================
# 06. FILE PROCESSING
# =============================================================================

def process_file(
    path: Path,
    *,
    dry_run: bool,
    registration_available: bool,
) -> tuple[bool, str]:
    relative = path.relative_to(ROOT)

    try:
        original = path.read_text(encoding="utf-8")

        updated, changes = update_html(
            original,
            registration_available,
        )

        if not changes:
            return False, f"UNCHANGED: {relative}"

        if dry_run:
            return True, (
                f"WOULD UPDATE: {relative} "
                f"[{', '.join(changes)}]"
            )

        atomic_write(path, updated)

        return True, (
            f"UPDATED: {relative} "
            f"[{', '.join(changes)}]"
        )

    except (UnicodeDecodeError, OSError, ValueError) as error:
        return False, f"SKIPPED: {relative} ({error})"


# =============================================================================
# 07. COMMAND-LINE ARGUMENTS
# =============================================================================

def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Integrate missing MedOrbits PWA metadata into HTML pages."
    )

    mode = parser.add_mutually_exclusive_group()

    mode.add_argument(
        "--dry-run",
        action="store_true",
        help="Show proposed changes without modifying files.",
    )

    mode.add_argument(
        "--check",
        action="store_true",
        help="Check for missing PWA metadata and return a failure if found.",
    )

    mode.add_argument(
        "--write",
        action="store_true",
        help="Explicitly write changes to HTML files.",
    )

    return parser.parse_args()


# =============================================================================
# 08. MAIN
# =============================================================================

def main() -> int:
    args = parse_arguments()

    dry_run = args.dry_run or args.check

    print("=" * 65)
    print("MedOrbits PWA Integration")
    print("=" * 65)

    manifest_file = ROOT / "manifest.json"
    icon_file = ROOT / "assets" / "pwa" / "icon-192.png"
    registration_file = ROOT / "pwa-register.js"

    if not manifest_file.is_file():
        print("WARNING: manifest.json was not found.")

    if not icon_file.is_file():
        print("WARNING: PWA icon was not found.")

    registration_available = registration_file.is_file()

    if not registration_available:
        print(
            "WARNING: pwa-register.js was not found. "
            "Registration script tags will not be inserted."
        )

    files = discover_html_files()

    if not files:
        print("No eligible HTML files found.")
        return 0

    print(f"HTML files discovered: {len(files)}")

    changed = 0
    skipped = 0
    unchanged = 0

    for path in files:
        modified, message = process_file(
            path,
            dry_run=dry_run,
            registration_available=registration_available,
        )

        print(message)

        if message.startswith(("UPDATED:", "WOULD UPDATE:")):
            changed += 1

        elif message.startswith("SKIPPED:"):
            skipped += 1

        else:
            unchanged += 1

    print("\n" + "=" * 65)
    print("PWA INTEGRATION SUMMARY")
    print("=" * 65)

    print(f"Files discovered: {len(files)}")
    print(f"Files requiring changes: {changed}")
    print(f"Files unchanged: {unchanged}")
    print(f"Files skipped: {skipped}")

    if args.check:
        if changed or skipped:
            print("\nCHECK FAILED: Review the proposed changes and skipped files.")
            return 1

        print("\nCHECK PASSED: All eligible HTML files contain required metadata.")
        return 0

    if dry_run:
        print("\nDRY RUN COMPLETE: No files were modified.")
        print("Run with --write to apply changes.")
        return 0

    print("\nPWA integration completed.")
    print("Review changes using: git diff --check && git diff")

    return 1 if skipped else 0


# =============================================================================
# 09. ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        print("\nOperation cancelled.", file=sys.stderr)
        sys.exit(130)

    except Exception as error:
        print(
            f"\nFATAL ERROR: {error}",
            file=sys.stderr,
        )
        sys.exit(1)


# =============================================================================
# END OF MEDORBITS PWA INTEGRATION UTILITY
# =============================================================================
