#!/usr/bin/env python3
“””
MedOrbits New Releases Manager
==============================
Discovers records from local datasets and RSS/Atom feeds, then generates
a homepage-ready JSON release feed and persistent discovery history.

Supported inputs:
    .json, .jsonl, .ndjson, .csv, .tsv, .xml, .rss, .atom

Python: 3.10+
Dependency: defusedxml

Security:
- Safe XML parsing through defusedxml.
- Bounded input sizes and record counts.
- No symbolic-link traversal during recursive discovery.
- Output paths reject symbolic-link components.
- Atomic individual output writes.
- No overwrite by default.
- No network requests are made by this script.

The tool does not verify the truth of source data. A record without a
publication date is not treated as a confirmed recent publication.
“””

from __future__ import annotations

import argparse
import csv
import hashlib
import html
import io
import json
import os
import re
import sys
import tempfile
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

from defusedxml import ElementTree as SafeET
from defusedxml.common import DefusedXmlException


VERSION = “2.0.0”

SUPPORTED_EXTENSIONS = {
    “.json”, “.jsonl”, “.ndjson”, “.csv”, “.tsv”,
    “.xml”, “.rss”, “.atom”,
}

MAX_INPUT_BYTES = 20 * 1024 * 1024
MAX_RECORDS_PER_FILE = 100_000
MAX_TOTAL_RECORDS = 500_000
MAX_HISTORY_RECORDS = 500_000
MAX_JSON_DEPTH = 100

EXCLUDED_DIRS = {
    “.git”,
    “node_modules”,
    “__pycache__”,
    “.venv”,
    “venv”,
    “dist”,
    “build”,
    “.next”,
    “.cache”,
}

DATE_FIELDS = (
    “release_date”,
    “published_at”,
    “publishedAt”,
    “published”,
    “created_at”,
    “createdAt”,
    “date_published”,
    “date”,
    “updated_at”,
    “updatedAt”,
    “releaseDate”,
)

TITLE_FIELDS = (
    “title”,
    “name”,
    “course_name”,
    “college_name”,
    “university_name”,
    “job_title”,
    “headline”,
    “label”,
)

DESCRIPTION_FIELDS = (
    “description”,
    “summary”,
    “excerpt”,
    “details”,
    “short_description”,
    “message”,
)

URL_FIELDS = (
    “url”,
    “link”,
    “website”,
    “official_url”,
    “apply_url”,
    “course_url”,
    “source_url”,
)

CATEGORY_RULES = {
    “colleges”: (
        “college”, “colleges”, “medical-colleges”, “institutions”,
    ),
    “universities”: (
        “university”, “universities”,
    ),
    “courses”: (
        “course”, “courses”, “programmes”, “programs”,
        “degrees”, “academic-programmes”,
    ),
    “admissions”: (
        “admission”, “admissions”, “admission-guides”,
        “counselling”, “counseling”, “applications”,
    ),
    “examinations”: (
        “exam”, “exams”, “examinations”, “entrance-exams”,
        “entrance_exams”,
    ),
    “jobs”: (
        “job”, “jobs”, “job-listings”, “vacancies”, “openings”,
    ),
    “careers”: (
        “career”, “careers”, “career-options”,
        “career-pathways”, “career-resources”,
    ),
    “internships”: (
        “internship”, “internships”, “apprenticeships”, “fellowships”,
    ),
    “scholarships”: (
        “scholarship”, “scholarships”, “grants”, “financial-aid”,
    ),
    “certifications”: (
        “certification”, “certifications”, “certificates”, “training”,
    ),
    “news”: (
        “news”, “announcements”, “notifications”, “updates”,
    ),
    “features”: (
        “feature”, “features”, “releases”, “changelog”, “platform-updates”,
    ),
    “resources”: (
        “resource”, “resources”, “guides”, “articles”, “faqs”,
    ),
}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat()


def clean_text(value: Any, limit: int = 700) -> str:
    “””Convert source text to bounded plain text.”””
    if value is None:
        return “”

    text = html.unescape(str(value))
    text = re.sub(r”<[^>]*>”, “ “, text)
    text = re.sub(r”\s+”, “ “, text).strip()

    return text[:limit]


def get_first(
    record: dict[str, Any],
    fields: tuple[str, ...],
) -> Any:
    for field in fields:
        value = record.get(field)
        if value is not None and str(value).strip():
            return value
    return None


def parse_date(value: Any) -> datetime | None:
    “””Parse common ISO-8601, RFC-2822 and Unix timestamp dates.”””
    if value is None or str(value).strip() == “”:
        return None

    try:
        if isinstance(value, bool):
            return None

        if isinstance(value, (int, float)):
            result = datetime.fromtimestamp(value, tz=timezone.utc)
        else:
            text = str(value).strip()

            try:
                result = datetime.fromisoformat(
                    text.replace(“Z”, “+00:00”)
                )
            except ValueError:
                result = parsedate_to_datetime(text)

        if result.tzinfo is None:
            result = result.replace(tzinfo=timezone.utc)

        return result.astimezone(timezone.utc)

    except (ValueError, TypeError, OverflowError, OSError):
        return None


def canonical_url(value: Any) -> str:
    “””
    Normalize HTTP(S) URLs for display and deduplication.

    This function does not fetch URLs. URLs are treated as untrusted
    source data and should be safely rendered by the frontend.
    “””
    if not value:
        return “”

    if isinstance(value, dict):
        value = value.get(“url”) or value.get(“href”)

    if not isinstance(value, str):
        return “”

    value = value.strip()

    try:
        from urllib.parse import urlsplit, urlunsplit

        parsed = urlsplit(value)

        if parsed.scheme.lower() not in {“https”, “http”}:
            return “”

        if not parsed.hostname:
            return “”

        if parsed.username is not None or parsed.password is not None:
            return “”

        # Accessing .port validates malformed port syntax.
        port = parsed.port

        hostname = parsed.hostname.encode(“idna”).decode(“ascii”).lower()

        if “:” in hostname:
            hostname = f”[{hostname}]”

        netloc = hostname
        if port is not None:
            default_port = (
                parsed.scheme.lower() == “https” and port == 443
            ) or (
                parsed.scheme.lower() == “http” and port == 80
            )
            if not default_port:
                netloc = f”{netloc}:{port}”

        return urlunsplit((
            parsed.scheme.lower(),
            netloc,
            parsed.path.rstrip(“/“) or “/“,
            parsed.query,
            “”,
        ))

    except (ValueError, UnicodeError):
        return “”


def normalize_category(value: str) -> str:
    normalized = re.sub(
        r”[^a-z0-9]+”,
        “-“,
        value.lower(),
    ).strip(“-“)

    for category, aliases in CATEGORY_RULES.items():
        for alias in aliases:
            normalized_alias = re.sub(
                r”[^a-z0-9]+”,
                “-“,
                alias.lower(),
            ).strip(“-“)

            if (
                normalized == normalized_alias
                or normalized.startswith(normalized_alias + “-“)
            ):
                return category

    return normalized or “general”


def infer_category(
    path: Path,
    record: dict[str, Any],
) -> str:
    explicit = get_first(
        record,
        (
            “release_category”,
            “category”,
            “content_type”,
            “type”,
            “dataset”,
        ),
    )

    if explicit:
        return normalize_category(str(explicit))

    return normalize_category(path.stem)


def check_json_depth(
    value: Any,
    max_depth: int = MAX_JSON_DEPTH,
) -> None:
    stack: list[tuple[Any, int]] = [(value, 1)]

    while stack:
        current, depth = stack.pop()

        if depth > max_depth:
            raise ValueError(
                f”JSON nesting exceeds {max_depth} levels.”
            )

        if isinstance(current, dict):
            stack.extend(
                (item, depth + 1)
                for item in current.values()
            )
        elif isinstance(current, list):
            stack.extend(
                (item, depth + 1)
                for item in current
            )


def read_bytes(path: Path) -> bytes:
    try:
        if path.stat().st_size > MAX_INPUT_BYTES:
            raise ValueError(
                f”Input exceeds {MAX_INPUT_BYTES} bytes: {path}”
            )

        data = path.read_bytes()

    except OSError as exc:
        raise ValueError(f”Cannot read {path}: {exc}”) from exc

    if len(data) > MAX_INPUT_BYTES:
        raise ValueError(
            f”Input exceeds {MAX_INPUT_BYTES} bytes: {path}”
        )

    return data


def enforce_record_limit(
    records: list[Any],
    source: str,
) -> list[Any]:
    if len(records) > MAX_RECORDS_PER_FILE:
        raise ValueError(
            f”{source}: record count exceeds {MAX_RECORDS_PER_FILE}.”
        )

    return records


def unwrap_json(value: Any) -> list[Any]:
    if isinstance(value, list):
        return value

    if isinstance(value, dict):
        for key in (“records”, “items”, “results”, “entries”, “data”):
            if isinstance(value.get(key), list):
                return value[key]

        return [value]

    raise ValueError(“JSON root must be an object or array.”)


def read_json(path: Path) -> list[Any]:
    try:
        value = json.loads(
            read_bytes(path).decode(“utf-8-sig”)
        )
    except (UnicodeError, json.JSONDecodeError) as exc:
        raise ValueError(f”Invalid JSON: {exc}”) from exc

    check_json_depth(value)

    return enforce_record_limit(
        unwrap_json(value),
        str(path),
    )


def read_jsonl(path: Path) -> list[Any]:
    try:
        content = read_bytes(path).decode(“utf-8-sig”)
    except UnicodeError as exc:
        raise ValueError(f”Invalid JSONL encoding: {exc}”) from exc

    records: list[Any] = []

    for line_number, line in enumerate(content.splitlines(), 1):
        if not line.strip():
            continue

        try:
            record = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(
                f”Invalid JSONL at line {line_number}: {exc.msg}.”
            ) from exc

        check_json_depth(record)
        records.append(record)

        if len(records) > MAX_RECORDS_PER_FILE:
            raise ValueError(
                f”Record count exceeds {MAX_RECORDS_PER_FILE}.”
            )

    return records


def read_table(path: Path, delimiter: str) -> list[Any]:
    try:
        content = read_bytes(path).decode(“utf-8-sig”)
    except UnicodeError as exc:
        raise ValueError(f”Invalid CSV/TSV encoding: {exc}”) from exc

    try:
        reader = csv.DictReader(
            io.StringIO(content, newline=“”),
            delimiter=delimiter,
            strict=True,
        )

        if not reader.fieldnames:
            raise ValueError(“Missing CSV/TSV header.”)

        headers = [
            header.strip() if header else “”
            for header in reader.fieldnames
        ]

        if any(not header for header in headers):
            raise ValueError(“CSV/TSV contains an empty header.”)

        if len(set(headers)) != len(headers):
            raise ValueError(“CSV/TSV contains duplicate headers.”)

        records: list[dict[str, Any]] = []

        for line_number, row in enumerate(reader, 2):
            if None in row:
                raise ValueError(
                    f”CSV/TSV line {line_number} has extra columns.”
                )

            record = {
                headers[index]: value
                for index, value in enumerate(row.values())
            }

            if all(value in (None, “”) for value in record.values()):
                continue

            records.append(record)

            if len(records) > MAX_RECORDS_PER_FILE:
                raise ValueError(
                    f”Record count exceeds {MAX_RECORDS_PER_FILE}.”
                )

        return records

    except csv.Error as exc:
        raise ValueError(f”Invalid CSV/TSV: {exc}”) from exc


def xml_local_name(tag: Any) -> str:
    if not isinstance(tag, str):
        return “”
    return tag.rsplit(“}”, 1)[-1].lower()


def xml_child_text(element: Any) -> str:
    “””Extract element text including nested markup text.”””
    return “”.join(element.itertext()).strip()


def read_xml_feed(path: Path) -> list[Any]:
    try:
        root = SafeET.fromstring(read_bytes(path))
    except (DefusedXmlException, SafeET.ParseError, ValueError) as exc:
        raise ValueError(
            f”Invalid or unsafe XML feed: {exc}”
        ) from exc

    records: list[dict[str, Any]] = []

    for element in root.iter():
        tag = xml_local_name(element.tag)

        if tag not in {“item”, “entry”}:
            continue

        record: dict[str, Any] = {}

        for child in list(element):
            key = xml_local_name(child.tag)
            value = xml_child_text(child)

            if key == “link”:
                href = child.attrib.get(“href”)
                rel = child.attrib.get(“rel”, “alternate”)

                if href and rel in {“alternate”, “”}:
                    record[“url”] = href.strip()
                elif value:
                    record[“url”] = value

            elif key in {
                “title”,
                “description”,
                “summary”,
                “content”,
                “published”,
                “updated”,
                “pubdate”,
                “id”,
                “guid”,
            }:
                if key in record:
                    if not isinstance(record[key], list):
                        record[key] = [record[key]]
                    record[key].append(value)
                else:
                    record[key] = value

        records.append(record)

        if len(records) > MAX_RECORDS_PER_FILE:
            raise ValueError(
                f”XML record count exceeds {MAX_RECORDS_PER_FILE}.”
            )

    return records


def read_local_records(path: Path) -> list[Any]:
    suffix = path.suffix.lower()

    if suffix == “.json”:
        return read_json(path)

    if suffix in {“.jsonl”, “.ndjson”}:
        return read_jsonl(path)

    if suffix == “.csv”:
        return read_table(path, “,”)

    if suffix == “.tsv”:
        return read_table(path, “\t”)

    if suffix in {“.xml”, “.rss”, “.atom”}:
        return read_xml_feed(path)

    raise ValueError(f”Unsupported file type: {suffix}”)


def stable_fingerprint(
    category: str,
    record: dict[str, Any],
    title: str,
    url: str,
) -> str:
    “””
    Build a deterministic fingerprint.

    Explicit IDs are preferred. URLs are next. If neither exists,
    normalized title plus description is used to reduce collisions.
    “””
    identity = (
        record.get(“id”)
        or record.get(“uuid”)
        or record.get(“guid”)
        or record.get(“slug”)
        or url
    )

    if identity is None or not str(identity).strip():
        description = clean_text(
            get_first(record, DESCRIPTION_FIELDS),
            700,
        )
        identity = f”{title.casefold()}|{description.casefold()}”

    raw = f”{category}|{str(identity).strip()}”.encode(“utf-8”)

    return hashlib.sha256(raw).hexdigest()[:32]


def normalize_release(
    path: Path,
    record: Any,
    discovered_at: str,
) -> dict[str, Any] | None:
    if not isinstance(record, dict):
        return None

    title = clean_text(
        get_first(record, TITLE_FIELDS),
        220,
    )

    if not title:
        return None

    description = clean_text(
        get_first(record, DESCRIPTION_FIELDS),
        700,
    )

    url = canonical_url(
        get_first(record, URL_FIELDS)
    )

    category = infer_category(path, record)

    date_value = get_first(record, DATE_FIELDS)
    published = parse_date(date_value)

    record_id = (
        record.get(“id”)
        or record.get(“uuid”)
        or record.get(“guid”)
        or record.get(“slug”)
    )

    fingerprint = stable_fingerprint(
        category,
        record,
        title,
        url,
    )

    return {
        “id”: fingerprint,
        “sourceRecordId”: (
            str(record_id) if record_id is not None else None
        ),
        “title”: title,
        “description”: description,
        “category”: category,
        “url”: url,
        “sourceFile”: path.name,
        “publishedAt”: published.isoformat() if published else None,
        “dateVerified”: published is not None,
        “firstDiscoveredAt”: discovered_at,
    }


def reject_symlink_components(path: Path) -> None:
    “””Reject symbolic links in any existing component of a path.”””
    absolute = Path(os.path.abspath(path))
    current = Path(absolute.anchor)

    for part in absolute.parts[1:]:
        current = current / part

        try:
            if current.is_symlink():
                raise ValueError(
                    f”Symbolic links are not allowed: {current}”
                )
        except OSError as exc:
            raise ValueError(
                f”Cannot inspect path {current}: {exc}”
            ) from exc


def validate_input_path(path: Path) -> Path:
    reject_symlink_components(path)

    try:
        resolved = path.resolve(strict=True)
    except OSError as exc:
        raise ValueError(
            f”Cannot resolve input path {path}: {exc}”
        ) from exc

    if not resolved.is_file() and not resolved.is_dir():
        raise ValueError(
            f”Input must be a regular file or directory: {resolved}”
        )

    return resolved


def prepare_output_path(
    path: Path,
    create_parent: bool = True,
) -> Path:
    absolute = Path(os.path.abspath(path))
    reject_symlink_components(absolute)

    parent = absolute.parent

    if create_parent:
        try:
            parent.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            raise ValueError(
                f”Cannot create output directory {parent}: {exc}”
            ) from exc

    try:
        resolved_parent = parent.resolve(strict=create_parent)
    except OSError as exc:
        raise ValueError(
            f”Cannot resolve output directory {parent}: {exc}”
        ) from exc

    destination = resolved_parent / absolute.name

    if destination.exists() and destination.is_dir():
        raise ValueError(
            f”Output destination is a directory: {destination}”
        )

    if destination.is_symlink():
        raise ValueError(
            f”Output destination cannot be a symbolic link: {destination}”
        )

    return destination


def load_json_file(path: Path, default: Any) -> Any:
    if not path.exists():
        return default

    if path.is_symlink():
        raise ValueError(
            f”History file cannot be a symbolic link: {path}”
        )

    try:
        if path.stat().st_size > MAX_INPUT_BYTES:
            raise ValueError(
                f”History file exceeds {MAX_INPUT_BYTES} bytes.”
            )

        value = json.loads(
            path.read_text(encoding=“utf-8-sig”)
        )

        check_json_depth(value)
        return value

    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise ValueError(
            f”Cannot read history file {path}: {exc}”
        ) from exc


def validate_history(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise ValueError(“History root must be a JSON object.”)

    seen = value.get(“seen”, {})

    if not isinstance(seen, dict):
        raise ValueError(“History ‘seen’ property must be an object.”)

    if len(seen) > MAX_HISTORY_RECORDS:
        raise ValueError(
            f”History exceeds {MAX_HISTORY_RECORDS} entries.”
        )

    for fingerprint, metadata in seen.items():
        if not isinstance(fingerprint, str):
            raise ValueError(“History contains a non-string fingerprint.”)
        if not isinstance(metadata, dict):
            raise ValueError(
                f”History entry {fingerprint!r} must be an object.”
            )

    return seen


def atomic_write_json(
    path: Path,
    data: Any,
    overwrite: bool,
) -> None:
    “””Atomically publish one JSON file in its destination directory.”””
    destination = prepare_output_path(path, create_parent=True)

    serialized = (
        json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        )
        + “\n”
    )

    temporary_path: Path | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode=“w”,
            encoding=“utf-8”,
            newline=“\n”,
            dir=destination.parent,
            prefix=f”.{destination.name}.”,
            suffix=“.tmp”,
            delete=False,
        ) as stream:
            temporary_path = Path(stream.name)
            stream.write(serialized)
            stream.flush()
            os.fsync(stream.fileno())

        if destination.is_symlink():
            raise ValueError(
                f”Refusing to replace symbolic link: {destination}”
            )

        if overwrite:
            os.replace(temporary_path, destination)
            temporary_path = None
        else:
            # Atomic creation that fails if destination already exists.
            os.link(temporary_path, destination)
            temporary_path.unlink()
            temporary_path = None

    except FileExistsError:
        raise FileExistsError(
            f”Output already exists: {destination}. Use —overwrite.”
        )
    except OSError as exc:
        raise OSError(
            f”Could not publish {destination}: {exc}”
        ) from exc
    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(missing_ok=True)
            except OSError:
                pass


def discover_files(input_path: Path) -> list[Path]:
    if input_path.is_file():
        if input_path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            raise ValueError(f”Unsupported input: {input_path}”)
        return [input_path]

    found: list[Path] = []

    for root, directories, filenames in os.walk(
        input_path,
        followlinks=False,
    ):
        root_path = Path(root)

        directories[:] = [
            name
            for name in directories
            if name not in EXCLUDED_DIRS
            and not (root_path / name).is_symlink()
        ]

        for filename in filenames:
            path = root_path / filename

            if path.is_symlink() or not path.is_file():
                continue

            if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                continue

            found.append(path)

    return sorted(found)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=“Discover and publish new MedOrbits releases.”
    )

    parser.add_argument(
        “input”,
        nargs=“?”,
        type=Path,
        default=Path(“data”),
        help=“Input file or directory (default: data).”,
    )
    parser.add_argument(
        “—output”,
        type=Path,
        default=Path(“assets/data/new-releases.json”),
        help=“Homepage-ready JSON output.”,
    )
    parser.add_argument(
        “—history”,
        type=Path,
        default=Path(“data/state/new-releases-history.json”),
        help=“Persistent release history.”,
    )
    parser.add_argument(
        “—days”,
        type=int,
        default=30,
        help=“Include dated releases from the last N days.”,
    )
    parser.add_argument(
        “—limit”,
        type=int,
        default=50,
        help=“Maximum number of releases in the public feed.”,
    )
    parser.add_argument(
        “—overwrite”,
        action=“store_true”,
        help=“Allow replacing existing output and history files.”,
    )
    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Discover and preview releases without writing.”,
    )
    parser.add_argument(
        “—include-undated”,
        action=“store_true”,
        help=“Include records without a verifiable publication date.”,
    )

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.days < 1:
        parser.error(“—days must be at least 1.”)

    if args.limit < 1:
        parser.error(“—limit must be at least 1.”)

    try:
        input_path = validate_input_path(args.input)

        output_path = prepare_output_path(
            args.output,
            create_parent=not args.dry_run,
        )
        history_path = prepare_output_path(
            args.history,
            create_parent=not args.dry_run,
        )

        if output_path == history_path:
            raise ValueError(
                “Output and history paths must be different.”
            )

        if input_path.is_dir():
            try:
                if output_path.is_relative_to(input_path):
                    raise ValueError(
                        “Output feed cannot be inside the input directory.”
                    )
                if history_path.is_relative_to(input_path):
                    raise ValueError(
                        “History file cannot be inside the input directory.”
                    )
            except AttributeError:
                # Python 3.10 supports Path.is_relative_to.
                raise

        files = discover_files(input_path)

        if not files:
            print(
                “ERROR: no supported source files found.”,
                file=sys.stderr,
            )
            return 2

        previous = load_json_file(
            history_path,
            {“schemaVersion”: “1.0.0”, “seen”: {}},
        )
        seen_history = validate_history(previous)

        now = utc_now()
        now_iso = now.isoformat()
        cutoff = now - timedelta(days=args.days)

        all_records: list[dict[str, Any]] = []
        errors: list[dict[str, str]] = []
        records_read = 0
        files_processed = 0

        for path in files:
            try:
                raw_records = read_local_records(path)

                records_read += len(raw_records)
                if records_read > MAX_TOTAL_RECORDS:
                    raise ValueError(
                        f”Total records exceed {MAX_TOTAL_RECORDS}.”
                    )

                files_processed += 1

                for raw_record in raw_records:
                    release = normalize_release(
                        path,
                        raw_record,
                        now_iso,
                    )

                    if release is None:
                        continue

                    published = parse_date(release[“publishedAt”])

                    if published is not None:
                        # Exclude old and future-dated records.
                        if published < cutoff or published > now:
                            continue
                    elif not args.include_undated:
                        continue

                    all_records.append(release)

            except (OSError, ValueError) as exc:
                errors.append({
                    “file”: str(path),
                    “error”: str(exc),
                })

        # Deduplicate current records by stable fingerprint.
        unique: dict[str, dict[str, Any]] = {}

        for release in all_records:
            existing = unique.get(release[“id”])

            if existing is None:
                unique[release[“id”]] = release
            else:
                # Preserve a useful description or URL from a duplicate.
                if not existing[“description”] and release[“description”]:
                    existing[“description”] = release[“description”]
                if not existing[“url”] and release[“url”]:
                    existing[“url”] = release[“url”]

        all_records = list(unique.values())

        # A record is newly discovered only if it is absent from history.
        new_releases = [
            release
            for release in all_records
            if release[“id”] not in seen_history
        ]

        # Dated releases sort by publication date. Undated items follow.
        new_releases.sort(
            key=lambda item: (
                item[“publishedAt”] is not None,
                item[“publishedAt”] or “”,
                item[“title”].casefold(),
            ),
            reverse=True,
        )

        public_releases = new_releases[:args.limit]

        # Update discovery history for all valid current records, not only
        # records that fit inside the public feed limit.
        for release in all_records:
            if release[“id”] not in seen_history:
                seen_history[release[“id”]] = {
                    “title”: release[“title”],
                    “category”: release[“category”],
                    “firstDiscoveredAt”: now_iso,
                    “publishedAt”: release[“publishedAt”],
                    “sourceFile”: release[“sourceFile”],
                }

        feed = {
            “schemaVersion”: “1.0.0”,
            “generatedAt”: now_iso,
            “tool”: f”MedOrbits New Releases {VERSION}”,
            “windowDays”: args.days,
            “count”: len(public_releases),
            “releases”: public_releases,
            “categories”: sorted({
                item[“category”]
                for item in public_releases
            }),
            “sourceFilesFound”: len(files),
            “sourceFilesProcessed”: files_processed,
            “recordsRead”: records_read,
            “sourceErrors”: errors,
        }

        new_history = {
            “schemaVersion”: “1.0.0”,
            “updatedAt”: now_iso,
            “seen”: seen_history,
        }

        print(“\nMedOrbits New Releases”)
        print(“-———————“)
        print(f”Source files found:  {len(files)}”)
        print(f”Files processed:     {files_processed}”)
        print(f”Records read:        {records_read}”)
        print(f”Valid records:       {len(all_records)}”)
        print(f”Newly discovered:    {len(new_releases)}”)
        print(f”Published in feed:   {len(public_releases)}”)
        print(f”History entries:     {len(seen_history)}”)
        print(f”Source errors:       {len(errors)}”)

        if public_releases:
            print(“\nPreview:”)
            for item in public_releases[:10]:
                date_label = item[“publishedAt”] or “Undated”
                print(
                    f”- [{item[‘category’]}] “
                    f”{item[‘title’]} ({date_label})”
                )

        for error in errors:
            print(
                f”WARNING: {error[‘file’]}: {error[‘error’]}”,
                file=sys.stderr,
            )

        if args.dry_run:
            print(“\nDRY RUN: no files were written.”)
            print(
                json.dumps(
                    feed,
                    indent=2,
                    ensure_ascii=False,
                )
            )
            return 1 if errors else 0

        if not args.overwrite:
            conflicts = [
                str(path)
                for path in (output_path, history_path)
                if path.exists()
            ]

            if conflicts:
                raise FileExistsError(
                    “Output files already exist; use —overwrite:\n”
                    + “\n”.join(conflicts)
                )

        # These are individually atomic writes, not a two-file transaction.
        atomic_write_json(
            output_path,
            feed,
            overwrite=args.overwrite,
        )

        atomic_write_json(
            history_path,
            new_history,
            overwrite=args.overwrite,
        )

        print(f”\nRelease feed: {output_path}”)
        print(f”History:      {history_path}”)

        return 1 if errors else 0

    except (OSError, ValueError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
