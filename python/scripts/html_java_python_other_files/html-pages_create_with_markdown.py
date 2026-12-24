#!/usr/bin/env python3
"""
MedOrbits Markdown-to-HTML Page Generator
=========================================

Python 3.12+

Converts approved Markdown page sources into HTML and maintains:
- Markdown-to-HTML reference index
- Public page index
- XML sitemap
- Execution reports
- Timestamped backups

Reference files:
    .automation/markdown-html/reference-index.json
    data/page-index.json
    sitemap.xml

Default source directory:
    content/pages/

Default output directory:
    pages/

Safety:
- Dry-run by default.
- No repository-wide README conversion.
- No overwriting existing HTML without --force.
- Rejects path traversal and symlink escapes.
- Writes files atomically.
- Preserves source Markdown.
- Does not publish or push to Git.
- Watch mode detects future Markdown changes.

Commands:
    python html-pages_create_with_markdown.py --scan
    python html-pages_create_with_markdown.py --plan
    python html-pages_create_with_markdown.py --apply
    python html-pages_create_with_markdown.py --apply --force
    python html-pages_create_with_markdown.py --watch
    python html-pages_create_with_markdown.py --check
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import re
import sys
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote


VERSION = "1.0.0"
MIN_PYTHON = (3, 12)

DEFAULT_SOURCE = Path("content/pages")
DEFAULT_OUTPUT = Path("pages")

REFERENCE_INDEX = Path(
    ".automation/markdown-html/reference-index.json"
)
PAGE_INDEX = Path("data/page-index.json")
SITEMAP = Path("sitemap.xml")
REPORT_DIRECTORY = Path(
    ".automation/markdown-html/reports"
)
BACKUP_DIRECTORY = Path(
    ".automation/markdown-html/backups"
)

EXCLUDED_DIRECTORIES = {
    ".git",
    ".github",
    ".idea",
    ".vscode",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    "dist",
    "build",
    "coverage",
    "vendor",
    "storage",
    "logs",
    "backups",
    ".automation",
}

MAX_MARKDOWN_SIZE = 5 * 1024 * 1024

GENERATED_MARKER = "<!-- MEDORBITS-MARKDOWN-GENERATED -->"


@dataclass
class PageRecord:
    source: str
    output: str
    title: str
    description: str
    category: str
    source_sha256: str
    output_sha256: str | None = None
    last_generated: str | None = None
    status: str = "planned"


@dataclass
class Change:
    path: str
    action: str
    reason: str
    status: str = "planned"
    backup: str | None = None


@dataclass
class Report:
    version: str
    started_at: str
    finished_at: str | None = None
    repository_root: str = ""
    mode: str = "dry-run"
    status: str = "running"
    scanned_sources: int = 0
    generated_pages: int = 0
    skipped_pages: int = 0
    changes: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


class GeneratorError(RuntimeError):
    pass


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256(data: str) -> str:
    return hashlib.sha256(
        data.encode("utf-8")
    ).hexdigest()


def inside(path: Path, root: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def safe_path(root: Path, relative: Path) -> Path:
    result = (root / relative).resolve()

    if not inside(result, root):
        raise GeneratorError(
            f"Path escapes repository root: {relative}"
        )

    return result


def write_atomic(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    temporary = path.with_name(
        path.name + ".medorbits-tmp"
    )

    try:
        temporary.write_text(
            content,
            encoding="utf-8",
            newline="\n",
        )
        os.replace(temporary, path)
    finally:
        if temporary.exists():
            temporary.unlink()


def discover_root(supplied: Path | None) -> Path:
    if supplied:
        root = supplied.expanduser().resolve()

        if not root.is_dir():
            raise GeneratorError(
                f"Repository root not found: {root}"
            )

        return root

    current = Path(__file__).resolve().parent

    for candidate in [current, *current.parents]:
        if (
            (candidate / ".git").exists()
            or (candidate / "package.json").exists()
            or (candidate / "index.html").exists()
        ):
            return candidate

    raise GeneratorError(
        "Repository root not found. Use --root."
    )


def excluded(path: Path) -> bool:
    return any(
        part in EXCLUDED_DIRECTORIES
        for part in path.parts
    )


def discover_markdown(source_root: Path) -> list[Path]:
    if not source_root.exists():
        return []

    if source_root.is_symlink():
        raise GeneratorError(
            "Markdown source directory cannot be a symlink."
        )

    if not source_root.is_dir():
        raise GeneratorError(
            f"Source path is not a directory: {source_root}"
        )

    results = []

    for path in source_root.rglob("*.md"):
        relative = path.relative_to(source_root)

        if excluded(relative):
            continue

        if path.is_symlink():
            continue

        if path.stat().st_size > MAX_MARKDOWN_SIZE:
            continue

        results.append(path)

    return sorted(results)


def parse_front_matter(
    source: str,
) -> tuple[dict[str, str], str]:
    if not source.startswith("---\n"):
        return {}, source

    end = source.find("\n---", 4)

    if end == -1:
        return {}, source

    header = source[4:end]
    body = source[end + 4:].lstrip("\n")

    metadata: dict[str, str] = {}

    for line in header.splitlines():
        if ":" not in line:
            continue

        key, value = line.split(":", 1)
        metadata[key.strip().lower()] = (
            value.strip().strip("\"'")
        )

    return metadata, body


def slugify(value: str) -> str:
    value = value.strip().lower()
    value = re.sub(r"[^\w\s-]", "", value)
    value = re.sub(r"[\s_-]+", "-", value)

    return value.strip("-") or "page"


def extract_title(
    metadata: dict[str, str],
    markdown: str,
    source_path: Path,
) -> str:
    if metadata.get("title"):
        return metadata["title"]

    for line in markdown.splitlines():
        match = re.match(r"^\s*#\s+(.+?)\s*#*\s*$", line)

        if match:
            return match.group(1).strip()

    return source_path.stem.replace("-", " ").title()


def extract_description(
    metadata: dict[str, str],
    markdown: str,
) -> str:
    if metadata.get("description"):
        return metadata["description"]

    for line in markdown.splitlines():
        line = line.strip()

        if (
            line
            and not line.startswith("#")
            and not line.startswith("```")
            and not line.startswith(">")
        ):
            plain = re.sub(r"[`*_~]", "", line)
            plain = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", plain)

            return plain[:240]

    return "MedOrbits Global information and resources."


def render_inline(text: str) -> str:
    placeholders: list[str] = []

    def preserve(value: str) -> str:
        placeholders.append(value)
        return f"\x00{len(placeholders) - 1}\x00"

    text = re.sub(
        r"`([^`]+)`",
        lambda match: preserve(
            "<code>" + html.escape(match.group(1)) + "</code>"
        ),
        text,
    )

    text = html.escape(text, quote=False)

    text = re.sub(
        r"\[([^\]]+)\]\((https?://[^)\s]+|/[^)\s]+|[^)\s]+)\)",
        r'<a href="\2">\1</a>',
        text,
    )

    text = re.sub(
        r"\*\*(.+?)\*\*",
        r"<strong>\1</strong>",
        text,
    )

    text = re.sub(
        r"(?<!\*)\*([^*]+)\*(?!\*)",
        r"<em>\1</em>",
        text,
    )

    text = re.sub(
        r"~~(.+?)~~",
        r"<del>\1</del>",
        text,
    )

    for index, value in enumerate(placeholders):
        text = text.replace(
            f"\x00{index}\x00",
            value,
        )

    return text


def markdown_to_html(markdown: str) -> str:
    lines = markdown.splitlines()
    output: list[str] = []

    paragraph: list[str] = []
    list_type: str | None = None
    code_lines: list[str] = []
    in_code = False
    code_language = ""

    def flush_paragraph() -> None:
        if paragraph:
            output.append(
                "<p>"
                + " ".join(
                    render_inline(line.strip())
                    for line in paragraph
                )
                + "</p>"
            )
            paragraph.clear()

    def close_list() -> None:
        nonlocal list_type

        if list_type:
            output.append(f"</{list_type}>")
            list_type = None

    for line in lines:
        stripped = line.strip()

        if stripped.startswith("```"):
            flush_paragraph()
            close_list()

            if not in_code:
                in_code = True
                code_language = stripped[3:].strip()
                code_lines = []
            else:
                language_class = (
                    ' class="language-' +
                    html.escape(code_language, quote=True) +
                    '"'
                    if code_language
                    else ""
                )

                output.append(
                    f"<pre><code{language_class}>"
                    + html.escape("\n".join(code_lines))
                    + "</code></pre>"
                )

                in_code = False
                code_language = ""

            continue

        if in_code:
            code_lines.append(line)
            continue

        if not stripped:
            flush_paragraph()
            close_list()
            continue

        if re.fullmatch(r"[-*_]{3,}", stripped):
            flush_paragraph()
            close_list()
            output.append("<hr>")
            continue

        heading = re.match(r"^(#{1,6})\s+(.+)$", stripped)

        if heading:
            flush_paragraph()
            close_list()

            level = len(heading.group(1))
            output.append(
                f"<h{level}>"
                + render_inline(heading.group(2))
                + f"</h{level}>"
            )
            continue

        quote = re.match(r"^>\s?(.*)$", stripped)

        if quote:
            flush_paragraph()
            close_list()

            output.append(
                "<blockquote>"
                + render_inline(quote.group(1))
                + "</blockquote>"
            )
            continue

        unordered = re.match(r"^[-*+]\s+(.+)$", stripped)
        ordered = re.match(r"^\d+[.)]\s+(.+)$", stripped)

        if unordered or ordered:
            flush_paragraph()

            desired = "ul" if unordered else "ol"

            if list_type != desired:
                close_list()
                output.append(f"<{desired}>")
                list_type = desired

            item = (
                unordered.group(1)
                if unordered
                else ordered.group(1)
            )

            output.append(
                "<li>" + render_inline(item) + "</li>"
            )
            continue

        flush_paragraph()
        close_list()
        paragraph.append(stripped)

    flush_paragraph()
    close_list()

    if in_code:
        output.append(
            "<pre><code>"
            + html.escape("\n".join(code_lines))
            + "</code></pre>"
        )

    return "\n".join(output)


def render_page(
    title: str,
    description: str,
    body: str,
    source: str,
) -> str:
    safe_title = html.escape(title)
    safe_description = html.escape(description)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="{safe_description}">
    <meta name="theme-color" content="#401b32">
    <meta name="generator" content="MedOrbits Markdown Page Generator {VERSION}">
    <title>{safe_title} | MedOrbits Global</title>

    <style>
        :root {{
            --wine: #401b32;
            --blue: #234d70;
            --gold: #c7a66a;
            --cream: #f5eee5;
            --rose: #f2e6eb;
            --sage: #e8eee8;
            --text: #29232b;
            --muted: #706772;
            --border: #dfd1d5;
        }}

        * {{ box-sizing: border-box; }}

        body {{
            margin: 0;
            color: var(--text);
            background: linear-gradient(
                125deg,
                var(--cream),
                var(--rose),
                #e9eff5,
                var(--sage)
            );
            background-size: 300% 300%;
            animation: shift 18s ease infinite;
            font-family: Inter, Arial, sans-serif;
            line-height: 1.75;
        }}

        @keyframes shift {{
            0%, 100% {{ background-position: 0% 50%; }}
            50% {{ background-position: 100% 50%; }}
        }}

        a {{ color: var(--blue); }}

        .top {{
            padding: 13px 20px;
            color: #fff4f2;
            background: var(--wine);
        }}

        .top-inner {{
            width: min(1100px, 100%);
            margin: auto;
            display: flex;
            justify-content: space-between;
            gap: 15px;
            flex-wrap: wrap;
        }}

        header {{
            background: rgba(245, 238, 229, .95);
            border-bottom: 1px solid var(--border);
        }}

        nav {{
            width: min(1100px, calc(100% - 36px));
            min-height: 72px;
            margin: auto;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 20px;
            flex-wrap: wrap;
        }}

        .brand {{
            color: var(--wine);
            font-weight: 850;
            text-decoration: none;
            letter-spacing: .5px;
        }}

        .brand span {{ color: var(--blue); }}

        .links {{
            display: flex;
            flex-wrap: wrap;
            gap: 19px;
        }}

        .links a {{
            color: var(--text);
            text-decoration: none;
            font-size: 14px;
            font-weight: 700;
        }}

        main {{
            width: min(920px, calc(100% - 36px));
            min-height: 60vh;
            margin: 55px auto;
            padding: clamp(24px, 5vw, 58px);
            border: 1px solid var(--border);
            border-radius: 23px;
            background: rgba(245, 238, 229, .91);
            box-shadow: 0 15px 40px rgba(48, 24, 42, .08);
            overflow-wrap: anywhere;
        }}

        h1, h2, h3, h4 {{
            color: var(--wine);
            line-height: 1.3;
        }}

        h1 {{
            font-size: clamp(30px, 5vw, 45px);
            margin-top: 0;
        }}

        h2 {{
            margin-top: 36px;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--border);
        }}

        p, li {{ color: var(--text); }}

        blockquote {{
            margin: 22px 0;
            padding: 15px 22px;
            border-left: 4px solid var(--gold);
            background: var(--rose);
            border-radius: 8px;
        }}

        pre {{
            overflow-x: auto;
            padding: 18px;
            border-radius: 12px;
            background: #302637;
            color: #f7eaf0;
        }}

        code {{
            font-family: Consolas, monospace;
        }}

        p code, li code {{
            padding: 2px 5px;
            border-radius: 5px;
            background: var(--rose);
        }}

        table {{
            width: 100%;
            border-collapse: collapse;
            display: block;
            overflow-x: auto;
        }}

        th, td {{
            padding: 10px;
            border: 1px solid var(--border);
            text-align: left;
        }}

        th {{ background: var(--rose); }}

        footer {{
            padding: 30px 20px;
            background: #2d2030;
            color: #f3eaf0;
        }}

        .footer-inner {{
            width: min(1100px, 100%);
            margin: auto;
        }}

        footer a {{
            color: #f3dce5;
            margin-right: 18px;
        }}

        @media (max-width: 600px) {{
            nav {{
                padding: 15px 0;
                align-items: flex-start;
                flex-direction: column;
            }}

            main {{
                margin: 25px auto;
            }}
        }}

        @media (prefers-reduced-motion: reduce) {{
            *, *::before, *::after {{
                animation-duration: .01ms !important;
            }}
        }}
    </style>
</head>
<body>
    {GENERATED_MARKER}

    <div class="top">
        <div class="top-inner">
            <span>MedOrbits Global</span>
            <span>Education | Admissions | Career Guidance</span>
        </div>
    </div>

    <header>
        <nav aria-label="Main navigation">
            <a class="brand" href="../index.html">
                MEDORBITS <span>GLOBAL</span>
            </a>
            <div class="links">
                <a href="../index.html">Home</a>
                <a href="../about.html">About</a>
                <a href="../courses.html">Courses</a>
                <a href="../career.html">Career</a>
                <a href="../contact.html">Contact</a>
            </div>
        </nav>
    </header>

    <main>
        <article>
            <h1>{safe_title}</h1>
            {body}
        </article>
    </main>

    <footer>
        <div class="footer-inner">
            <strong>MedOrbits Global</strong>
            <p>Education guidance and professional support.</p>
            <a href="../index.html">Home</a>
            <a href="../career.html">Career</a>
            <a href="../contact.html">Contact</a>
        </div>
    </footer>
</body>
</html>
"""


def output_for_source(
    source: Path,
    source_root: Path,
    output_root: Path,
) -> Path:
    relative = source.relative_to(source_root)

    return output_root / relative.with_suffix(".html")


def load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default

    try:
        return json.loads(
            path.read_text(encoding="utf-8")
        )
    except (OSError, json.JSONDecodeError):
        return default


def json_text(data: Any) -> str:
    return json.dumps(
        data,
        indent=2,
        ensure_ascii=False,
    ) + "\n"


def public_url(path: str, base_url: str) -> str:
    normalized = path.replace(os.sep, "/").lstrip("/")
    encoded = "/".join(
        quote(part)
        for part in normalized.split("/")
    )

    return base_url.rstrip("/") + "/" + encoded


def build_reference_index(
    records: list[PageRecord],
) -> dict[str, Any]:
    return {
        "schemaVersion": "1.0.0",
        "generator": "MedOrbits Markdown Page Generator",
        "generatorVersion": VERSION,
        "generatedAt": now_iso(),
        "sourceFormat": "Markdown",
        "outputFormat": "HTML",
        "records": [
            asdict(record)
            for record in records
        ],
    }


def build_page_index(
    records: list[PageRecord],
) -> dict[str, Any]:
    return {
        "schemaVersion": "1.0.0",
        "generatedAt": now_iso(),
        "pages": [
            {
                "title": record.title,
                "description": record.description,
                "path": record.output,
                "category": record.category,
                "source": record.source,
                "status": record.status,
            }
            for record in records
        ],
    }


def build_sitemap(
    records: list[PageRecord],
    base_url: str,
) -> str:
    entries = []

    for record in records:
        if record.status == "skipped":
            continue

        location = html.escape(
            public_url(record.output, base_url)
        )

        entries.append(
            f"  <url><loc>{location}</loc></url>"
        )

    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(entries)
        + "\n</urlset>\n"
    )


def create_backup(
    root: Path,
    path: Path,
    backup_root: Path,
) -> str:
    relative = path.relative_to(root)
    backup = backup_root / relative

    backup.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    backup.write_bytes(path.read_bytes())

    return backup.relative_to(root).as_posix()


def write_report(
    root: Path,
    report: Report,
) -> Path:
    report.finished_at = now_iso()

    directory = safe_path(
        root,
        REPORT_DIRECTORY,
    )

    directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    stamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d-%H%M%S")

    destination = directory / f"run-{stamp}.json"

    write_atomic(
        destination,
        json_text(asdict(report)),
    )

    return destination


def run(args: argparse.Namespace) -> int:
    root = discover_root(args.root)

    source_root = safe_path(
        root,
        args.source,
    )

    output_root = safe_path(
        root,
        args.output,
    )

    if source_root == output_root:
        raise GeneratorError(
            "Source and output directories must be different."
        )

    report = Report(
        version=VERSION,
        started_at=now_iso(),
        repository_root=str(root),
        mode="apply" if args.apply else "dry-run",
    )

    sources = discover_markdown(source_root)
    report.scanned_sources = len(sources)

    previous_index = load_json(
        safe_path(root, REFERENCE_INDEX),
        {},
    )

    previous_records = {
        item.get("source"): item
        for item in previous_index.get("records", [])
        if isinstance(item, dict)
    }

    records: list[PageRecord] = []
    pending: dict[Path, str] = {}
    changes: list[Change] = []

    for source in sources:
        relative_source = source.relative_to(root).as_posix()

        markdown = source.read_text(
            encoding="utf-8-sig"
        )

        metadata, body_markdown = parse_front_matter(
            markdown
        )

        title = extract_title(
            metadata,
            body_markdown,
            source,
        )

        description = extract_description(
            metadata,
            body_markdown,
        )

        category = metadata.get(
            "category",
            "general",
        )

        output = output_for_source(
            source,
            source_root,
            output_root,
        )

        output = safe_path(
            root,
            output,
        )

        relative_output = output.relative_to(root).as_posix()

        source_hash = sha256(markdown)

        old_record = previous_records.get(
            relative_source,
            {},
        )

        old_hash = old_record.get("source_sha256")

        output_exists = output.exists()

        if output_exists and not args.force:
            generated_file = GENERATED_MARKER in (
                output.read_text(
                    encoding="utf-8",
                    errors="replace",
                )
            )

            if not generated_file:
                report.skipped_pages += 1
                report.warnings.append(
                    f"Existing non-generated HTML preserved: "
                    f"{relative_output}"
                )

                records.append(
                    PageRecord(
                        source=relative_source,
                        output=relative_output,
                        title=title,
                        description=description,
                        category=category,
                        source_sha256=source_hash,
                        status="skipped",
                    )
                )

                changes.append(
                    Change(
                        path=relative_output,
                        action="skip",
                        reason="Existing HTML is not generator-owned.",
                        status="skipped",
                    )
                )
                continue

        if (
            old_hash == source_hash
            and output_exists
            and not args.force
        ):
            existing_output = output.read_text(
                encoding="utf-8",
                errors="replace",
            )

            if GENERATED_MARKER in existing_output:
                output_hash = sha256(existing_output)

                records.append(
                    PageRecord(
                        source=relative_source,
                        output=relative_output,
                        title=title,
                        description=description,
                        category=category,
                        source_sha256=source_hash,
                        output_sha256=output_hash,
                        last_generated=old_record.get(
                            "last_generated"
                        ),
                        status="unchanged",
                    )
                )

                continue

        rendered_body = markdown_to_html(
            body_markdown
        )

        generated = render_page(
            title,
            description,
            rendered_body,
            relative_source,
        )

        pending[output] = generated

        records.append(
            PageRecord(
                source=relative_source,
                output=relative_output,
                title=title,
                description=description,
                category=category,
                source_sha256=source_hash,
                output_sha256=sha256(generated),
                last_generated=now_iso(),
                status="planned",
            )
        )

        changes.append(
            Change(
                path=relative_output,
                action="create" if not output_exists else "update",
                reason=(
                    "Generate HTML from Markdown source: "
                    + relative_source
                ),
            )
        )

    # Keep historical records for sources that were removed.
    current_sources = {
        record.source
        for record in records
    }

    for old_source, old_record in previous_records.items():
        if old_source in current_sources:
            continue

        records.append(
            PageRecord(
                source=old_source,
                output=old_record.get("output", ""),
                title=old_record.get("title", ""),
                description=old_record.get("description", ""),
                category=old_record.get("category", "general"),
                source_sha256=old_record.get("source_sha256", ""),
                output_sha256=old_record.get("output_sha256"),
                last_generated=old_record.get("last_generated"),
                status="source-missing",
            )
        )

        report.warnings.append(
            f"Previously indexed Markdown source is missing: "
            f"{old_source}. Existing HTML was not deleted."
        )

    report.changes = [
        asdict(change)
        for change in changes
    ]

    reference_content = json_text(
        build_reference_index(records)
    )

    page_index_content = json_text(
        build_page_index(records)
    )

    sitemap_content = build_sitemap(
        records,
        args.base_url,
    )

    metadata_updates = {
        safe_path(root, REFERENCE_INDEX): reference_content,
        safe_path(root, PAGE_INDEX): page_index_content,
        safe_path(root, SITEMAP): sitemap_content,
    }

    print("\nMedOrbits Markdown-to-HTML Generator")
    print("=" * 48)
    print(f"Repository: {root}")
    print(f"Source: {source_root}")
    print(f"Output: {output_root}")
    print(f"Markdown sources: {len(sources)}")
    print(f"HTML pages planned: {len(pending)}")
    print(f"Previously indexed records: {len(previous_records)}")
    print()

    if args.scan:
        report.status = "scan-complete"
        report_path = write_report(root, report)
        print(f"Scan report: {report_path}")
        return 0

    for change in changes:
        print(
            f"[{change.status.upper()}] "
            f"{change.action}: {change.path}"
        )

    if args.check:
        missing_sources = [
            item for item in records
            if item.status == "source-missing"
        ]

        report.status = (
            "check-warning"
            if missing_sources
            else "check-complete"
        )

        report_path = write_report(root, report)

        print(f"\nCheck report: {report_path}")

        return 1 if missing_sources else 0

    if not args.apply:
        report.status = "dry-run-complete"
        report_path = write_report(root, report)

        print("\nDry-run completed. No website pages were modified.")
        print(f"Report: {report_path}")
        print(
            "\nRun with --apply to generate HTML and update "
            "the reference index, page index and sitemap."
        )

        return 0

    stamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d-%H%M%S")

    backup_root = safe_path(
        root,
        BACKUP_DIRECTORY / stamp,
    )

    all_updates = {
        **pending,
        **metadata_updates,
    }

    for path, content in all_updates.items():
        if path.exists():
            backup = create_backup(
                root,
                path,
                backup_root,
            )

            for change in changes:
                if change.path == path.relative_to(root).as_posix():
                    change.backup = backup

        write_atomic(path, content)

    report.generated_pages = len(pending)
    report.changes = [
        asdict(change)
        for change in changes
    ]
    report.status = "completed"

    report_path = write_report(root, report)

    print("\nGeneration completed.")
    print(f"HTML pages generated: {len(pending)}")
    print(f"Reference index: {REFERENCE_INDEX}")
    print(f"Page index: {PAGE_INDEX}")
    print(f"Sitemap: {SITEMAP}")
    print(f"Report: {report_path}")

    return 0


def watch(args: argparse.Namespace) -> int:
    print("MedOrbits Markdown watch mode")
    print("Monitoring source directory for changes.")
    print("Press Ctrl+C to stop.\n")

    previous: dict[str, tuple[int, int]] = {}

    while True:
        root = discover_root(args.root)
        source_root = safe_path(root, args.source)

        sources = discover_markdown(source_root)

        current: dict[str, tuple[int, int]] = {}

        for path in sources:
            stat = path.stat()
            current[str(path)] = (
                stat.st_mtime_ns,
                stat.st_size,
            )

        if current != previous:
            print(
                f"[{now_iso()}] Markdown changes detected."
            )

            run_args = argparse.Namespace(**vars(args))
            run_args.watch = False
            run_args.scan = False
            run_args.check = False
            run_args.apply = True

            result = run(run_args)

            if result != 0:
                print(
                    "Generation returned an error. "
                    "Watch mode will continue."
                )

            previous = current

        time.sleep(args.interval)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Generate MedOrbits HTML pages from approved Markdown sources."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        help="MedOrbits repository root.",
    )

    parser.add_argument(
        "--source",
        type=Path,
        default=DEFAULT_SOURCE,
        help="Markdown source directory.",
    )

    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help="Generated HTML output directory.",
    )

    parser.add_argument(
        "--base-url",
        default="https://medorbits.in",
        help="Canonical website base URL for sitemap entries.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Write generated HTML and reference files.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Regenerate existing generator-owned HTML files.",
    )

    parser.add_argument(
        "--scan",
        action="store_true",
        help="Discover Markdown sources and produce a report.",
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Check reference-index consistency.",
    )

    parser.add_argument(
        "--watch",
        action="store_true",
        help="Monitor Markdown sources for future changes.",
    )

    parser.add_argument(
        "--interval",
        type=int,
        default=5,
        help="Watch polling interval in seconds.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser


def main() -> int:
    if sys.version_info < MIN_PYTHON:
        print(
            "Python 3.12 or later is required.",
            file=sys.stderr,
        )
        return 2

    parser = build_parser()
    args = parser.parse_args()

    if args.interval < 1:
        parser.error("--interval must be at least 1 second.")

    if not args.base_url.startswith(("https://", "http://")):
        parser.error("--base-url must use HTTP or HTTPS.")

    try:
        if args.watch:
            if not args.apply:
                print(
                    "Watch mode applies detected changes. "
                    "Start it explicitly with --watch --apply."
                )
                return 2

            return watch(args)

        return run(args)

    except KeyboardInterrupt:
        print("\nStopped.")
        return 130

    except Exception as exc:
        print(
            f"\nMarkdown page generation failed: {exc}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
