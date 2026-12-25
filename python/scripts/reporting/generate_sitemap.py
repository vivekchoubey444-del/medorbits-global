#!/usr/bin/env python3
"""
MedOrbits Global -- XML Sitemap Generator
=========================================

Features:
- Recursive HTML page discovery.
- XML sitemap generation.
- Sitemap index generation.
- Optional image sitemap entries.
- Canonical URL generation.
- robots.txt sitemap declaration.
- Exclusion patterns for private routes.
- HTML noindex detection.
- Canonical link detection.
- Last-modified timestamps.
- Configurable change frequency and priority.
- XML validation.
- Atomic output writing.
- Dry-run mode.

Default website:
    https://medorbits.in

Default output:
    public/sitemap.xml
    public/sitemaps/pages.xml
    public/robots.txt

Python: 3.9+
Dependencies: Python standard library only.

Examples:
    python src/python/scripts/generate_sitemap.py

    python src/python/scripts/generate_sitemap.py \
        --root apps/web \
        --site-url https://medorbits.in \
        --output public/sitemap.xml

    python src/python/scripts/generate_sitemap.py \
        --include-images \
        --validate

    python src/python/scripts/generate_sitemap.py \
        --exclude-pattern "admin/*" \
        --exclude-pattern "dashboard/*"
"""

from __future__ import annotations

import argparse
import logging
import os
import re
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Sequence
from urllib.parse import quote, urljoin, urlsplit, urlunsplit
from xml.etree import ElementTree as ET
from xml.dom import minidom


LOGGER = logging.getLogger("medorbits.sitemap")

APP_NAME = "MedOrbits Global"
VERSION = "1.0.0"

SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
IMAGE_NS = "http://www.google.com/schemas/sitemap-image/1.1"

ET.register_namespace("", SITEMAP_NS)
ET.register_namespace("image", IMAGE_NS)

DEFAULT_SITE_URL = "https://medorbits.in"

DEFAULT_EXCLUDED_DIRECTORIES = {
    ".git",
    "node_modules",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".vercel",
    ".netlify",
    "admin",
    "dashboard",
    "private",
    "internal",
    "auth",
    "authentication",
    "account",
    "profile",
    "api",
    "assets",
    "components",
    "partials",
    "includes",
    "templates",
}

DEFAULT_EXCLUDED_PATTERNS = [
    "404.html",
    "offline.html",
    "login.html",
    "register.html",
    "signup.html",
    "forgot-password.html",
    "reset-password.html",
    "dashboard/*",
    "admin/*",
    "account/*",
    "profile/*",
    "auth/*",
    "api/*",
    "private/*",
]

DEFAULT_IMAGE_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
}

MAX_URLS_PER_SITEMAP = 50_000
MAX_SITEMAP_BYTES = 50 * 1024 * 1024


class SitemapError(Exception):
    """Base sitemap exception."""


class SitemapValidationError(SitemapError):
    """Invalid sitemap configuration or content."""


class SitemapWriteError(SitemapError):
    """Sitemap output error."""


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def utc_timestamp(timestamp: float) -> str:
    return datetime.fromtimestamp(
        timestamp,
        tz=timezone.utc,
    ).date().isoformat()


def validate_site_url(value: str) -> str:
    """Validate and normalize the public website origin."""

    parsed = urlsplit(value.strip())

    if parsed.scheme not in {"http", "https"}:
        raise SitemapValidationError(
            "Site URL must use HTTP or HTTPS."
        )

    if not parsed.hostname:
        raise SitemapValidationError(
            "Site URL must include a hostname."
        )

    if parsed.username or parsed.password:
        raise SitemapValidationError(
            "Site URL must not contain credentials."
        )

    if parsed.query or parsed.fragment:
        raise SitemapValidationError(
            "Site URL must not contain a query or fragment."
        )

    if parsed.path not in {"", "/"}:
        raise SitemapValidationError(
            "Site URL must be an origin without a path."
        )

    try:
        port = parsed.port
    except ValueError as exc:
        raise SitemapValidationError(
            "Invalid port in site URL."
        ) from exc

    if port is not None and not (1 <= port <= 65535):
        raise SitemapValidationError(
            "Invalid port in site URL."
        )

    return urlunsplit((
        parsed.scheme.lower(),
        parsed.netloc.lower(),
        "",
        "",
        "",
    )).rstrip("/")


def normalize_relative_path(path: Path, root: Path) -> str:
    """Convert filesystem paths into URL-safe relative paths."""

    relative = path.relative_to(root).as_posix()

    parts = [
        quote(part, safe="-._~")
        for part in relative.split("/")
    ]

    return "/".join(parts)


def matches_pattern(
    relative_path: str,
    patterns: Sequence[str],
) -> bool:
    """Match a path against simple glob patterns."""

    from fnmatch import fnmatchcase

    normalized = relative_path.replace("\\", "/")

    return any(
        fnmatchcase(normalized, pattern)
        or fnmatchcase(
            Path(normalized).name,
            pattern,
        )
        for pattern in patterns
    )


def is_excluded(
    path: Path,
    root: Path,
    excluded_directories: set[str],
    patterns: Sequence[str],
) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    if any(
        directory in excluded_directories
        for directory in relative.parts[:-1]
    ):
        return True

    return matches_pattern(
        relative.as_posix(),
        patterns,
    )


def discover_html_files(
    root: Path,
    include_patterns: Sequence[str],
    exclude_patterns: Sequence[str],
    include_hidden: bool = False,
) -> list[Path]:
    """Discover eligible HTML documents."""

    if not root.is_dir():
        raise SitemapValidationError(
            f"Website root does not exist: {root}"
        )

    results = []

    def on_error(error: OSError) -> None:
        LOGGER.warning(
            "Unable to scan directory: %s",
            error,
        )

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=on_error,
    ):
        current_path = Path(current)

        directories[:] = [
            directory
            for directory in directories
            if directory not in DEFAULT_EXCLUDED_DIRECTORIES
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

            if path.suffix.lower() not in {".html", ".htm"}:
                continue

            relative = path.relative_to(root).as_posix()

            if not include_hidden and any(
                part.startswith(".")
                for part in Path(relative).parts
            ):
                continue

            if is_excluded(
                path,
                root,
                DEFAULT_EXCLUDED_DIRECTORIES,
                exclude_patterns,
            ):
                continue

            if include_patterns and not matches_pattern(
                relative,
                include_patterns,
            ):
                continue

            results.append(path)

    return sorted(results)


def read_html(path: Path, max_bytes: int = 5 * 1024 * 1024) -> str:
    """Read an HTML file with a maximum size limit."""

    if path.is_symlink():
        raise SitemapValidationError(
            f"Symbolic link is not allowed: {path}"
        )

    if path.stat().st_size > max_bytes:
        raise SitemapValidationError(
            f"HTML file exceeds size limit: {path}"
        )

    return path.read_text(
        encoding="utf-8",
        errors="replace",
    )


def has_noindex(html: str) -> bool:
    """Check robots and googlebot meta directives."""

    meta_pattern = re.compile(
        r"<meta\b(?P<attrs>[^>]*)>",
        re.IGNORECASE,
    )

    for match in meta_pattern.finditer(html):
        attrs = match.group("attrs")

        name_match = re.search(
            r"""\bname\s*=\s*["’]([^"’]+)["’]""",
            attrs,
            re.IGNORECASE,
        )

        content_match = re.search(
            r"""\bcontent\s*=\s*["’]([^"’]+)["’]""",
            attrs,
            re.IGNORECASE,
        )

        if not name_match or not content_match:
            continue

        name = name_match.group(1).lower()

        if name not in {"robots", "googlebot"}:
            continue

        directives = {
            item.strip().lower()
            for item in content_match.group(1).split(",")
        }

        if "noindex" in directives:
            return True

    return False


def extract_canonical(html: str) -> Optional[str]:
    """Extract an HTML canonical link."""

    link_pattern = re.compile(
        r"<link\b(?P<attrs>[^>]*)>",
        re.IGNORECASE,
    )

    for match in link_pattern.finditer(html):
        attrs = match.group("attrs")

        rel_match = re.search(
            r"""\brel\s*=\s*["’]([^"’]+)["’]""",
            attrs,
            re.IGNORECASE,
        )

        href_match = re.search(
            r"""\bhref\s*=\s*["’]([^"’]+)["’]""",
            attrs,
            re.IGNORECASE,
        )

        if not rel_match or not href_match:
            continue

        rel_values = {
            item.lower()
            for item in rel_match.group(1).split()
        }

        if "canonical" in rel_values:
            return href_match.group(1).strip()

    return None


def extract_image_urls(
    html: str,
    page_url: str,
    site_url: str,
) -> list[str]:
    """Extract eligible image URLs from HTML."""

    image_pattern = re.compile(
        r"<img\b(?P<attrs>[^>]*)>",
        re.IGNORECASE,
    )

    images = []

    for match in image_pattern.finditer(html):
        attrs = match.group("attrs")

        src_match = re.search(
            r"""\b(?:src|data-src)\s*=\s*["’]([^"’]+)["’]""",
            attrs,
            re.IGNORECASE,
        )

        if not src_match:
            continue

        source = src_match.group(1).strip()

        if not source or source.startswith("data:"):
            continue

        image_url = urljoin(
            page_url,
            source,
        )

        parsed = urlsplit(image_url)

        if parsed.scheme not in {"http", "https"}:
            continue

        if parsed.netloc.lower() != urlsplit(site_url).netloc.lower():
            continue

        if Path(parsed.path).suffix.lower() not in DEFAULT_IMAGE_EXTENSIONS:
            continue

        if image_url not in images:
            images.append(image_url)

    return images


def build_page_url(
    path: Path,
    root: Path,
    site_url: str,
    html: str,
) -> str:
    """Build the canonical URL for an HTML document."""

    canonical = extract_canonical(html)

    if canonical:
        url = urljoin(
            site_url + "/",
            canonical,
        )

        parsed = urlsplit(url)

        if (
            parsed.scheme in {"http", "https"}
            and parsed.netloc.lower()
            == urlsplit(site_url).netloc.lower()
        ):
            return url

        LOGGER.warning(
            "Ignoring external canonical URL in %s",
            path,
        )

    relative = normalize_relative_path(
        path,
        root,
    )

    if relative == "index.html":
        relative = ""

    elif relative.endswith("/index.html"):
        relative = relative[:-10]

    return urljoin(
        site_url + "/",
        relative,
    )


def get_priority(relative_path: str) -> float:
    """Assign conservative default priorities."""

    normalized = relative_path.strip("/").lower()

    if normalized in {"index.html", ""}:
        return 1.0

    if normalized in {
        "about.html",
        "courses.html",
        "contact.html",
    }:
        return 0.8

    if normalized.startswith(
        ("courses/", "admissions/", "services/")
    ):
        return 0.7

    return 0.6


def get_change_frequency(relative_path: str) -> str:
    """Assign a default change frequency."""

    normalized = relative_path.lower()

    if normalized in {
        "index.html",
        "news.html",
        "notifications.html",
    }:
        return "daily"

    if normalized.startswith(
        ("news/", "notifications/")
    ):
        return "weekly"

    return "monthly"


def discover_pages(
    root: Path,
    site_url: str,
    include_patterns: Sequence[str],
    exclude_patterns: Sequence[str],
    include_hidden: bool = False,
) -> list[dict[str, object]]:
    """Discover indexable HTML pages and build sitemap records."""

    files = discover_html_files(
        root,
        include_patterns,
        exclude_patterns,
        include_hidden,
    )

    pages = []
    seen_urls = set()

    for path in files:
        try:
            html = read_html(path)

            if has_noindex(html):
                LOGGER.debug(
                    "Skipping noindex page: %s",
                    path,
                )
                continue

            url = build_page_url(
                path,
                root,
                site_url,
                html,
            )

            if url in seen_urls:
                LOGGER.warning(
                    "Duplicate canonical URL skipped: %s",
                    url,
                )
                continue

            seen_urls.add(url)

            relative = path.relative_to(root).as_posix()

            pages.append({
                "loc": url,
                "lastmod": utc_timestamp(
                    path.stat().st_mtime
                ),
                "changefreq": get_change_frequency(relative),
                "priority": get_priority(relative),
                "images": extract_image_urls(
                    html,
                    url,
                    site_url,
                ),
            })

        except (
            OSError,
            SitemapError,
        ) as exc:
            LOGGER.warning(
                "Unable to process %s: %s",
                path,
                exc,
            )

    return pages


def xml_tag(name: str) -> str:
    return f"{{{SITEMAP_NS}}}{name}"


def image_tag(name: str) -> str:
    return f"{{{IMAGE_NS}}}{name}"


def build_sitemap_tree(
    pages: Sequence[dict[str, object]],
    include_images: bool = False,
) -> ET.Element:
    """Build a standards-based XML sitemap tree."""

    root = ET.Element(
        xml_tag("urlset")
    )

    for page in pages:
        entry = ET.SubElement(
            root,
            xml_tag("url"),
        )

        ET.SubElement(
            entry,
            xml_tag("loc"),
        ).text = str(page["loc"])

        if page.get("lastmod"):
            ET.SubElement(
                entry,
                xml_tag("lastmod"),
            ).text = str(page["lastmod"])

        if page.get("changefreq"):
            ET.SubElement(
                entry,
                xml_tag("changefreq"),
            ).text = str(page["changefreq"])

        if page.get("priority") is not None:
            ET.SubElement(
                entry,
                xml_tag("priority"),
            ).text = str(page["priority"])

        if include_images:
            for image_url in page.get("images", []):
                image = ET.SubElement(
                    entry,
                    image_tag("image"),
                )

                ET.SubElement(
                    image,
                    image_tag("loc"),
                ).text = str(image_url)

    return root


def build_sitemap_index(
    sitemap_urls: Sequence[str],
) -> ET.Element:
    """Build sitemap index XML."""

    root = ET.Element(
        xml_tag("sitemapindex")
    )

    for url in sitemap_urls:
        entry = ET.SubElement(
            root,
            xml_tag("sitemap"),
        )

        ET.SubElement(
            entry,
            xml_tag("loc"),
        ).text = url

        ET.SubElement(
            entry,
            xml_tag("lastmod"),
        ).text = datetime.now(
            timezone.utc
        ).date().isoformat()

    return root


def serialize_xml(root: ET.Element) -> bytes:
    """Serialize formatted XML with declaration."""

    raw = ET.tostring(
        root,
        encoding="utf-8",
        xml_declaration=True,
    )

    parsed = minidom.parseString(raw)

    return parsed.toprettyxml(
        indent="  ",
        encoding="utf-8",
    )


def write_atomic(
    destination: Path,
    content: bytes,
) -> None:
    """Write XML or text atomically."""

    if destination.is_symlink():
        raise SitemapWriteError(
            "Refusing to overwrite symbolic link."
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
        with temporary.open("wb") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if destination.is_symlink():
            raise SitemapWriteError(
                "Destination became a symbolic link."
            )

        os.replace(
            temporary,
            destination,
        )

    except OSError as exc:
        raise SitemapWriteError(
            f"Unable to write {destination}: {exc}"
        ) from exc

    finally:
        temporary.unlink(missing_ok=True)


def split_sitemaps(
    pages: Sequence[dict[str, object]],
    maximum_urls: int,
) -> list[list[dict[str, object]]]:
    """Split pages into sitemap-sized batches."""

    if maximum_urls < 1:
        raise SitemapValidationError(
            "Maximum URLs must be positive."
        )

    return [
        list(pages[index:index + maximum_urls])
        for index in range(
            0,
            len(pages),
            maximum_urls,
        )
    ]


def validate_sitemap_xml(
    content: bytes,
    maximum_bytes: int = MAX_SITEMAP_BYTES,
) -> None:
    """Validate XML syntax and sitemap structure."""

    if len(content) > maximum_bytes:
        raise SitemapValidationError(
            "Sitemap exceeds the 50 MB uncompressed limit."
        )

    try:
        root = ET.fromstring(content)
    except ET.ParseError as exc:
        raise SitemapValidationError(
            f"Invalid XML: {exc}"
        ) from exc

    if root.tag not in {
        xml_tag("urlset"),
        xml_tag("sitemapindex"),
    }:
        raise SitemapValidationError(
            "Invalid sitemap root element."
        )

    entries = list(root)

    if len(entries) > MAX_URLS_PER_SITEMAP:
        raise SitemapValidationError(
            "Sitemap exceeds 50,000 entries."
        )

    for entry in entries:
        location = entry.find(xml_tag("loc"))

        if location is None or not location.text:
            raise SitemapValidationError(
                "Sitemap entry is missing a location URL."
            )

        parsed = urlsplit(location.text)

        if parsed.scheme not in {"http", "https"}:
            raise SitemapValidationError(
                f"Invalid sitemap URL: {location.text}"
            )


def generate_robots_content(
    sitemap_url: str,
    existing_content: Optional[str] = None,
) -> str:
    """Add sitemap declaration without discarding existing robots rules."""

    lines = (
        existing_content.splitlines()
        if existing_content
        else []
    )

    lines = [
        line
        for line in lines
        if not line.strip().lower().startswith("sitemap:")
    ]

    while lines and not lines[-1].strip():
        lines.pop()

    lines.extend([
        "",
        f"Sitemap: {sitemap_url}",
        "",
    ])

    return "\n".join(lines)


def load_existing_robots(path: Path) -> Optional[str]:
    if path.is_symlink():
        raise SitemapValidationError(
            "robots.txt cannot be a symbolic link."
        )

    if not path.exists():
        return None

    if not path.is_file():
        raise SitemapValidationError(
            "robots.txt path is not a regular file."
        )

    return path.read_text(
        encoding="utf-8",
        errors="replace",
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Generate XML sitemaps for MedOrbits Global."
        )
    )

    parser.add_argument(
        "--root",
        default="apps/web",
        help="Website document root.",
    )

    parser.add_argument(
        "--site-url",
        default=DEFAULT_SITE_URL,
        help="Public website origin.",
    )

    parser.add_argument(
        "--output",
        default="public/sitemap.xml",
        help="Sitemap index or sitemap output path.",
    )

    parser.add_argument(
        "--sitemap-directory",
        default="public/sitemaps",
        help="Directory for split page sitemaps.",
    )

    parser.add_argument(
        "--robots",
        default="public/robots.txt",
        help="robots.txt output path.",
    )

    parser.add_argument(
        "--include",
        action="append",
        default=[],
        help="Include glob pattern. Repeatable.",
    )

    parser.add_argument(
        "--exclude-pattern",
        action="append",
        default=[],
        help="Additional exclusion pattern. Repeatable.",
    )

    parser.add_argument(
        "--include-hidden",
        action="store_true",
        help="Include hidden HTML files.",
    )

    parser.add_argument(
        "--include-images",
        action="store_true",
        help="Include local image sitemap entries.",
    )

    parser.add_argument(
        "--no-robots-update",
        action="store_true",
        help="Do not update robots.txt.",
    )

    parser.add_argument(
        "--no-index",
        action="store_true",
        help="Generate a single sitemap instead of a sitemap index.",
    )

    parser.add_argument(
        "--max-urls",
        type=int,
        default=MAX_URLS_PER_SITEMAP,
        help="Maximum URLs per sitemap.",
    )

    parser.add_argument(
        "--validate",
        action="store_true",
        help="Validate generated XML before writing.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Discover pages without writing output.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
    )

    return parser


def resolve_output_path(
    value: str,
    repository_root: Path,
) -> Path:
    path = Path(value).expanduser()

    if not path.is_absolute():
        path = repository_root / path

    return path.resolve()


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    if args.max_urls < 1 or args.max_urls > MAX_URLS_PER_SITEMAP:
        parser.error(
            "--max-urls must be between 1 and 50000."
        )

    try:
        site_url = validate_site_url(
            args.site_url
        )

        root = Path(
            args.root
        ).expanduser().resolve()

        if not root.is_dir():
            raise SitemapValidationError(
                f"Website root does not exist: {root}"
            )

        output = resolve_output_path(
            args.output,
            root,
        )

        sitemap_directory = resolve_output_path(
            args.sitemap_directory,
            root,
        )

        robots_path = resolve_output_path(
            args.robots,
            root,
        )

        pages = discover_pages(
            root=root,
            site_url=site_url,
            include_patterns=args.include,
            exclude_patterns=(
                DEFAULT_EXCLUDED_PATTERNS
                + args.exclude_pattern
            ),
            include_hidden=args.include_hidden,
        )

        LOGGER.info(
            "Discovered %d indexable HTML pages.",
            len(pages),
        )

        if args.dry_run:
            print("\nSITEMAP DRY RUN")
            print("=" * 40)

            for page in pages:
                print(page["loc"])

            print(f"\nTotal pages: {len(pages)}")
            return 0

        if args.no_index:
            if len(pages) > MAX_URLS_PER_SITEMAP:
                raise SitemapValidationError(
                    "Single sitemap exceeds 50,000 URLs. "
                    "Remove --no-index to create a sitemap index."
                )

            sitemap_tree = build_sitemap_tree(
                pages,
                include_images=args.include_images,
            )

            sitemap_content = serialize_xml(
                sitemap_tree
            )

            if args.validate:
                validate_sitemap_xml(
                    sitemap_content
                )

            write_atomic(
                output,
                sitemap_content,
            )

            sitemap_url = urljoin(
                site_url + "/",
                output.relative_to(root).as_posix(),
            )

        else:
            batches = split_sitemaps(
                pages,
                args.max_urls,
            )

            if not batches:
                batches = [[]]

            sitemap_urls = []

            for index, batch in enumerate(
                batches,
                start=1,
            ):
                filename = f"pages-{index:03d}.xml"

                destination = (
                    sitemap_directory / filename
                )

                sitemap_tree = build_sitemap_tree(
                    batch,
                    include_images=args.include_images,
                )

                content = serialize_xml(
                    sitemap_tree
                )

                if args.validate:
                    validate_sitemap_xml(content)

                write_atomic(
                    destination,
                    content,
                )

                relative = destination.relative_to(
                    root
                ).as_posix()

                sitemap_urls.append(
                    urljoin(
                        site_url + "/",
                        relative,
                    )
                )

            index_tree = build_sitemap_index(
                sitemap_urls
            )

            index_content = serialize_xml(
                index_tree
            )

            if args.validate:
                validate_sitemap_xml(
                    index_content
                )

            write_atomic(
                output,
                index_content,
            )

            sitemap_url = urljoin(
                site_url + "/",
                output.relative_to(root).as_posix(),
            )

        if not args.no_robots_update:
            existing = load_existing_robots(
                robots_path
            )

            robots_content = generate_robots_content(
                sitemap_url,
                existing,
            )

            write_atomic(
                robots_path,
                robots_content.encode("utf-8"),
            )

        LOGGER.info(
            "Sitemap generation completed."
        )

        LOGGER.info(
            "Pages indexed: %d",
            len(pages),
        )

        LOGGER.info(
            "Sitemap: %s",
            sitemap_url,
        )

        return 0

    except (
        SitemapError,
        OSError,
        ValueError,
    ) as exc:
        LOGGER.error(
            "Sitemap generation failed: %s",
            exc,
        )
        return 1


if __name__ == "__main__":
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            "Sitemap generation interrupted."
        )
        sys.exit(130)
