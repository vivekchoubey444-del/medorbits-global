#!/usr/bin/env python3
"""
MedOrbits Linked Career Page Generator
======================================

Creates and integrates a MedOrbits Career page.

Features:
- Creates a premium, responsive career.html page.
- Connects existing jobs, career-options and services JSON files.
- Discovers career-related JSON files automatically.
- Integrates Career links into existing navigation and footer sections.
- Uses relative links for nested HTML pages.
- Preserves existing content and avoids duplicate links.
- Creates timestamped backups before modifying existing files.
- Supports dry-run, apply, force, check and report modes.
- Generates JSON execution reports.
- Uses only the Python standard library.

Python: 3.12+

Default behavior:
    Preview changes without modifying website files.

Apply changes:
    python create_linked_medorbits_career.py --apply

Replace an existing career.html:
    python create_linked_medorbits_career.py --apply --force
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from html import escape
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit


SCRIPT_VERSION = "1.0.0"
MINIMUM_PYTHON = (3, 12)

SCRIPT_RELATIVE_PATH = Path(
    "python/scripts/html_java_python_other_files/"
    "create_linked_medorbits_career.py"
)

CAREER_PAGE_NAME = "career.html"

CAREER_JSON_NAMES = {
    "jobs.json",
    "career-options.json",
    "career_options.json",
    "services.json",
}

EXCLUDED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    ".next",
    ".nuxt",
    ".cache",
    ".idea",
    ".vscode",
    "__pycache__",
    "node_modules",
    "vendor",
    "dist",
    "build",
    "coverage",
    "backups",
    "backup",
    ".venv",
    "venv",
}

EXCLUDED_HTML_NAMES = {
    "404.html",
    "offline.html",
    "maintenance.html",
}

CAREER_MARKER = "data-medorbits-career-link"

MAX_JSON_FILE_SIZE = 5 * 1024 * 1024
MAX_HTML_FILE_SIZE = 10 * 1024 * 1024


@dataclass
class FileChange:
    path: str
    action: str
    reason: str
    status: str = "planned"
    backup: str | None = None
    sha256_before: str | None = None
    sha256_after: str | None = None


@dataclass
class ExecutionReport:
    version: str
    started_at: str
    finished_at: str | None = None
    repository_root: str = ""
    mode: str = "dry-run"
    status: str = "running"
    career_page: str = ""
    discovered_json: list[str] = field(default_factory=list)
    scanned_html: int = 0
    updated_html: int = 0
    changes: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


class CareerIntegrationError(RuntimeError):
    """Raised when a repository integration operation cannot be completed."""


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_text(content: str) -> str:
    return hashlib.sha256(
        content.encode("utf-8")
    ).hexdigest()


def is_inside(path: Path, root: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def read_text(path: Path) -> str:
    return path.read_text(
        encoding="utf-8-sig",
        errors="replace",
    )


def write_text(path: Path, content: str) -> None:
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


def discover_repository_root(
    supplied_root: Path | None,
) -> Path:
    if supplied_root:
        root = supplied_root.expanduser().resolve()

        if not root.is_dir():
            raise CareerIntegrationError(
                f"Repository root does not exist: {root}"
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

    raise CareerIntegrationError(
        "Could not identify repository root. "
        "Pass --root with the repository directory."
    )


def safe_repository_path(
    root: Path,
    relative_path: str | Path,
) -> Path:
    candidate = (root / relative_path).resolve()

    if not is_inside(candidate, root):
        raise CareerIntegrationError(
            f"Path escapes repository root: {relative_path}"
        )

    return candidate


def should_skip_directory(path: Path) -> bool:
    return any(
        part in EXCLUDED_DIRECTORIES
        for part in path.parts
    )


def discover_html_files(root: Path) -> list[Path]:
    results: list[Path] = []

    for path in root.rglob("*.html"):
        if should_skip_directory(path.relative_to(root)):
            continue

        if path.name.lower() in EXCLUDED_HTML_NAMES:
            continue

        if path.is_symlink() or not is_inside(path, root):
            continue

        try:
            if path.stat().st_size > MAX_HTML_FILE_SIZE:
                continue
        except OSError:
            continue

        results.append(path)

    return sorted(results)


def discover_career_json(root: Path) -> list[Path]:
    results: list[Path] = []

    for path in root.rglob("*.json"):
        relative = path.relative_to(root)

        if should_skip_directory(relative):
            continue

        if path.name.lower() not in CAREER_JSON_NAMES:
            continue

        if path.is_symlink() or not is_inside(path, root):
            continue

        try:
            if path.stat().st_size > MAX_JSON_FILE_SIZE:
                continue
        except OSError:
            continue

        results.append(path)

    return sorted(results)


def relative_web_path(
    source_html: Path,
    target: Path,
    root: Path,
) -> str:
    source_directory = source_html.parent

    relative = os.path.relpath(
        target,
        start=source_directory,
    )

    return relative.replace(os.sep, "/")


def json_paths_for_browser(
    source_html: Path,
    json_files: list[Path],
    root: Path,
) -> list[str]:
    return [
        relative_web_path(source_html, item, root)
        for item in json_files
    ]


def build_career_page(
    json_files: list[Path],
    root: Path,
) -> str:
    json_paths = json_paths_for_browser(
        root / CAREER_PAGE_NAME,
        json_files,
        root,
    )

    json_paths_literal = json.dumps(
        json_paths,
        ensure_ascii=False,
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#401b32">
    <meta name="description" content="Explore career opportunities, career guidance, job assistance and recruitment services with MedOrbits Global.">
    <meta name="robots" content="index, follow">
    <title>Careers & Opportunities | MedOrbits Global</title>

    <style>
        :root {{
            --mo-wine: #401b32;
            --mo-wine-light: #6c304e;
            --mo-blue: #234d70;
            --mo-blue-light: #e8f0f7;
            --mo-cream: #f5eee5;
            --mo-sand: #eee1d0;
            --mo-rose: #f3e5e9;
            --mo-sage: #e6eee8;
            --mo-text: #29232b;
            --mo-muted: #706772;
            --mo-border: #dfd1d5;
            --mo-radius: 18px;
            --mo-shadow: 0 12px 35px rgba(48, 24, 42, .09);
        }}

        * {{
            box-sizing: border-box;
        }}

        html {{
            scroll-behavior: smooth;
        }}

        body {{
            margin: 0;
            color: var(--mo-text);
            font-family: Inter, Arial, sans-serif;
            line-height: 1.65;
            background:
                linear-gradient(
                    135deg,
                    #f5eee5,
                    #f2e8ed,
                    #e9eff5,
                    #edf1e9
                );
            background-size: 300% 300%;
            animation: backgroundShift 18s ease infinite;
        }}

        @keyframes backgroundShift {{
            0%, 100% {{ background-position: 0% 50%; }}
            50% {{ background-position: 100% 50%; }}
        }}

        a {{
            color: inherit;
        }}

        .container {{
            width: min(1160px, calc(100% - 36px));
            margin: 0 auto;
        }}

        .topbar {{
            background: var(--mo-wine);
            color: #f9f1f3;
            padding: 12px 0;
        }}

        .topbar-inner {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 16px;
            flex-wrap: wrap;
            font-size: 13px;
        }}

        .brand {{
            color: var(--mo-wine);
            font-size: 21px;
            font-weight: 800;
            letter-spacing: .4px;
            text-decoration: none;
        }}

        .brand span {{
            color: var(--mo-blue);
        }}

        .main-nav {{
            background: rgba(245, 238, 229, .94);
            border-bottom: 1px solid var(--mo-border);
            backdrop-filter: blur(12px);
        }}

        .nav-inner {{
            min-height: 72px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 20px;
        }}

        .nav-links {{
            display: flex;
            align-items: center;
            gap: 22px;
            flex-wrap: wrap;
        }}

        .nav-links a {{
            color: var(--mo-text);
            text-decoration: none;
            font-size: 14px;
            font-weight: 650;
        }}

        .nav-links a:hover {{
            color: var(--mo-blue);
        }}

        .hero {{
            padding: 82px 0 72px;
        }}

        .hero-panel {{
            position: relative;
            overflow: hidden;
            padding: clamp(28px, 6vw, 68px);
            border-radius: 28px;
            background:
                linear-gradient(
                    115deg,
                    rgba(64, 27, 50, .97),
                    rgba(35, 77, 112, .94)
                );
            color: #fff8f5;
            box-shadow: var(--mo-shadow);
        }}

        .hero-panel::after {{
            content: "";
            position: absolute;
            width: 320px;
            height: 320px;
            right: -90px;
            top: -120px;
            border: 1px solid rgba(255,255,255,.22);
            border-radius: 50%;
            box-shadow:
                0 0 0 35px rgba(255,255,255,.04),
                0 0 0 75px rgba(255,255,255,.03);
        }}

        .eyebrow {{
            text-transform: uppercase;
            letter-spacing: 2px;
            font-size: 12px;
            font-weight: 800;
            color: #e7c7d3;
        }}

        h1 {{
            max-width: 760px;
            margin: 12px 0 18px;
            font-size: clamp(34px, 5vw, 58px);
            line-height: 1.12;
        }}

        .hero p {{
            max-width: 700px;
            color: #f0e8ed;
            font-size: 17px;
        }}

        .actions {{
            display: flex;
            flex-wrap: wrap;
            gap: 12px;
            margin-top: 28px;
        }}

        .button {{
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 46px;
            padding: 11px 20px;
            border-radius: 999px;
            text-decoration: none;
            font-weight: 750;
            font-size: 14px;
            border: 1px solid transparent;
        }}

        .button-primary {{
            background: #f0d9e2;
            color: var(--mo-wine);
        }}

        .button-secondary {{
            border-color: rgba(255,255,255,.55);
            color: white;
        }}

        section {{
            padding: 48px 0;
        }}

        .section-heading {{
            margin-bottom: 25px;
        }}

        .section-heading h2 {{
            margin: 0 0 8px;
            color: var(--mo-wine);
            font-size: clamp(25px, 3vw, 35px);
        }}

        .section-heading p {{
            margin: 0;
            max-width: 760px;
            color: var(--mo-muted);
        }}

        .grid {{
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 20px;
        }}

        .card {{
            padding: 25px;
            border: 1px solid var(--mo-border);
            border-radius: var(--mo-radius);
            background: rgba(245, 238, 229, .88);
            box-shadow: var(--mo-shadow);
        }}

        .card:nth-child(3n + 2) {{
            background: rgba(243, 229, 233, .92);
        }}

        .card:nth-child(3n) {{
            background: rgba(232, 240, 247, .92);
        }}

        .card h3 {{
            margin: 0 0 10px;
            color: var(--mo-wine);
            font-size: 19px;
        }}

        .card p {{
            color: var(--mo-muted);
            margin: 0;
            font-size: 14px;
        }}

        .data-panel {{
            padding: 28px;
            border-radius: var(--mo-radius);
            background: rgba(230, 238, 232, .94);
            border: 1px solid #ceddd1;
        }}

        .data-list {{
            display: grid;
            gap: 12px;
        }}

        .data-item {{
            padding: 17px;
            border-radius: 13px;
            background: rgba(245, 238, 229, .92);
            border: 1px solid var(--mo-border);
        }}

        .data-item h3 {{
            margin: 0 0 5px;
            color: var(--mo-wine);
            font-size: 17px;
        }}

        .data-item p {{
            margin: 4px 0;
            color: var(--mo-muted);
            font-size: 14px;
        }}

        .status {{
            font-size: 13px;
            color: var(--mo-muted);
            margin-top: 12px;
        }}

        .cta {{
            padding: 35px;
            border-radius: 22px;
            color: #fff8f5;
            background: linear-gradient(
                115deg,
                var(--mo-wine),
                var(--mo-blue)
            );
        }}

        .cta h2 {{
            margin-top: 0;
        }}

        .cta p {{
            color: #eee4eb;
        }}

        footer {{
            margin-top: 50px;
            padding: 35px 0;
            background: #2d2030;
            color: #f3eaf0;
        }}

        footer a {{
            color: #f3dce5;
            text-decoration: none;
        }}

        .footer-links {{
            display: flex;
            gap: 20px;
            flex-wrap: wrap;
            margin-top: 15px;
        }}

        .empty {{
            padding: 20px;
            border: 1px dashed var(--mo-border);
            border-radius: 12px;
            color: var(--mo-muted);
        }}

        @media (max-width: 800px) {{
            .grid {{
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }}

            .nav-inner {{
                padding: 15px 0;
                align-items: flex-start;
                flex-direction: column;
            }}
        }}

        @media (max-width: 560px) {{
            .grid {{
                grid-template-columns: 1fr;
            }}

            .hero {{
                padding: 35px 0;
            }}

            .hero-panel {{
                border-radius: 19px;
            }}

            .nav-links {{
                gap: 12px;
            }}
        }}

        @media (prefers-reduced-motion: reduce) {{
            *, *::before, *::after {{
                animation-duration: .01ms !important;
                scroll-behavior: auto !important;
            }}
        }}
    </style>
</head>

<body>
    <div class="topbar">
        <div class="container topbar-inner">
            <span>MedOrbits Global</span>
            <span>Career Guidance | Job Assistance | Recruitment</span>
        </div>
    </div>

    <header class="main-nav">
        <div class="container nav-inner">
            <a class="brand" href="index.html">
                MEDORBITS <span>GLOBAL</span>
            </a>

            <nav class="nav-links" aria-label="Main navigation">
                <a href="index.html">Home</a>
                <a href="courses.html">Courses</a>
                <a href="about.html">About</a>
                <a href="career.html" aria-current="page">Career</a>
                <a href="contact.html">Contact</a>
            </nav>
        </div>
    </header>

    <main>
        <section class="hero">
            <div class="container">
                <div class="hero-panel">
                    <div class="eyebrow">MedOrbits Global Careers</div>
                    <h1>Build your next opportunity with confidence.</h1>
                    <p>
                        Explore career pathways, professional guidance,
                        job-assistance services and recruitment support
                        through MedOrbits Global.
                    </p>

                    <div class="actions">
                        <a class="button button-primary"
                           href="#career-options">
                            Explore career options
                        </a>

                        <a class="button button-secondary"
                           href="contact.html">
                            Contact MedOrbits
                        </a>
                    </div>
                </div>
            </div>
        </section>

        <section>
            <div class="container">
                <div class="section-heading">
                    <h2>Career support and services</h2>
                    <p>
                        Career-related support areas offered through
                        MedOrbits Global. Specific eligibility, availability
                        and service terms should be confirmed with the team.
                    </p>
                </div>

                <div class="grid">
                    <article class="card">
                        <h3>Career Guidance</h3>
                        <p>
                            Explore education and career pathways,
                            understand available options and plan
                            your next professional step.
                        </p>
                    </article>

                    <article class="card">
                        <h3>Job Assistance</h3>
                        <p>
                            Get guidance with job searches, application
                            preparation and identifying suitable
                            opportunities.
                        </p>
                    </article>

                    <article class="card">
                        <h3>Recruitment Services</h3>
                        <p>
                            Recruitment support and candidate-employer
                            coordination, subject to available roles
                            and service requirements.
                        </p>
                    </article>

                    <article class="card">
                        <h3>Application Support</h3>
                        <p>
                            Guidance on preparing professional
                            application information and supporting
                            documents.
                        </p>
                    </article>

                    <article class="card">
                        <h3>Professional Development</h3>
                        <p>
                            Identify useful skills and learning
                            opportunities aligned with your
                            career direction.
                        </p>
                    </article>

                    <article class="card">
                        <h3>Opportunity Discovery</h3>
                        <p>
                            Review available career information
                            and explore relevant pathways.
                        </p>
                    </article>
                </div>
            </div>
        </section>

        <section id="career-options">
            <div class="container">
                <div class="section-heading">
                    <h2>Explore career options</h2>
                    <p>
                        Career information is loaded from the existing
                        MedOrbits JSON data files when available.
                    </p>
                </div>

                <div class="data-panel">
                    <div id="career-options-list" class="data-list">
                        <div class="empty">
                            Loading career information...
                        </div>
                    </div>
                    <p id="career-options-status" class="status"
                       aria-live="polite"></p>
                </div>
            </div>
        </section>

        <section id="job-opportunities">
            <div class="container">
                <div class="section-heading">
                    <h2>Job information</h2>
                    <p>
                        Job listings are displayed only when supported
                        by the connected repository data.
                    </p>
                </div>

                <div class="data-panel">
                    <div id="jobs-list" class="data-list">
                        <div class="empty">
                            Checking available job information...
                        </div>
                    </div>
                    <p id="jobs-status" class="status"
                       aria-live="polite"></p>
                </div>
            </div>
        </section>

        <section id="career-services">
            <div class="container">
                <div class="section-heading">
                    <h2>Connected services</h2>
                    <p>
                        Services are loaded from the existing services
                        data file where relevant information is available.
                    </p>
                </div>

                <div class="data-panel">
                    <div id="services-list" class="data-list">
                        <div class="empty">
                            Loading service information...
                        </div>
                    </div>
                    <p id="services-status" class="status"
                       aria-live="polite"></p>
                </div>
            </div>
        </section>

        <section>
            <div class="container">
                <div class="cta">
                    <h2>Take the next step in your career.</h2>
                    <p>
                        Contact MedOrbits Global to discuss your
                        career goals, guidance requirements or
                        recruitment-related enquiries.
                    </p>
                    <div class="actions">
                        <a class="button button-primary"
                           href="contact.html">
                            Contact Us
                        </a>
                        <a class="button button-secondary"
                           href="request-guidance.html">
                            Request Guidance
                        </a>
                    </div>
                </div>
            </div>
        </section>
    </main>

    <footer>
        <div class="container">
            <strong>MedOrbits Global</strong>
            <p>
                Education guidance, career support and
                professional opportunity services.
            </p>

            <div class="footer-links">
                <a href="index.html">Home</a>
                <a href="courses.html">Courses</a>
                <a href="career.html">Career</a>
                <a href="about.html">About</a>
                <a href="contact.html">Contact</a>
            </div>
        </div>
    </footer>

    <script>
    (() => {{
        "use strict";

        const DATA_PATHS = {json_paths_literal};

        const groups = [
            {{
                element: "career-options-list",
                status: "career-options-status",
                names: ["career-options.json", "career_options.json"]
            }},
            {{
                element: "jobs-list",
                status: "jobs-status",
                names: ["jobs.json"]
            }},
            {{
                element: "services-list",
                status: "services-status",
                names: ["services.json"]
            }}
        ];

        function safeText(value) {{
            if (value === null || value === undefined) return "";
            if (typeof value === "string" ||
                typeof value === "number" ||
                typeof value === "boolean") {{
                return String(value);
            }}
            return "";
        }}

        function getRecords(data) {{
            if (Array.isArray(data)) return data;

            if (data && typeof data === "object") {{
                for (const key of [
                    "data", "items", "jobs", "careers",
                    "services", "careerOptions", "career_options",
                    "results", "records"
                ]) {{
                    if (Array.isArray(data[key])) return data[key];
                }}

                return Object.entries(data).map(([key, value]) => {{
                    if (value && typeof value === "object") {{
                        return {{ name: key, ...value }};
                    }}
                    return {{ name: key, description: safeText(value) }};
                }});
            }}

            return [];
        }}

        function firstValue(record, keys) {{
            for (const key of keys) {{
                if (record && record[key] !== undefined &&
                    record[key] !== null) {{
                    return safeText(record[key]);
                }}
            }}
            return "";
        }}

        function renderRecords(element, status, records, label) {{
            const target = document.getElementById(element);
            const statusTarget = document.getElementById(status);

            if (!target || !statusTarget) return;

            target.replaceChildren();

            if (!records.length) {{
                const empty = document.createElement("div");
                empty.className = "empty";
                empty.textContent =
                    "No published " + label +
                    " records were found in the connected data.";
                target.appendChild(empty);
                statusTarget.textContent = "";
                return;
            }}

            let rendered = 0;

            for (const record of records) {{
                if (!record || typeof record !== "object") continue;

                const title = firstValue(record, [
                    "title", "name", "role", "position",
                    "course", "service", "career"
                ]);

                const description = firstValue(record, [
                    "description", "summary", "details",
                    "overview", "short_description"
                ]);

                const category = firstValue(record, [
                    "category", "type", "sector", "department"
                ]);

                const location = firstValue(record, [
                    "location", "city", "work_location"
                ]);

                const item = document.createElement("article");
                item.className = "data-item";

                const heading = document.createElement("h3");
                heading.textContent = title || "Career information";
                item.appendChild(heading);

                if (description) {{
                    const paragraph = document.createElement("p");
                    paragraph.textContent = description;
                    item.appendChild(paragraph);
                }}

                const metadata = [category, location]
                    .filter(Boolean)
                    .join(" | ");

                if (metadata) {{
                    const meta = document.createElement("p");
                    meta.textContent = metadata;
                    item.appendChild(meta);
                }}

                target.appendChild(item);
                rendered++;
            }}

            statusTarget.textContent =
                rendered + " " + label +
                " record(s) loaded from repository data.";
        }}

        async function loadGroup(group) {{
            const candidates = DATA_PATHS.filter(path => {{
                const filename = path.split("/").pop().toLowerCase();
                return group.names.includes(filename);
            }});

            for (const path of candidates) {{
                try {{
                    const response = await fetch(path, {{
                        headers: {{ "Accept": "application/json" }},
                        cache: "no-cache"
                    }});

                    if (!response.ok) continue;

                    const data = await response.json();
                    const records = getRecords(data);

                    renderRecords(
                        group.element,
                        group.status,
                        records,
                        group.names[0].replace(".json", "")
                    );
                    return;
                }} catch (error) {{
                    // Try the next discovered data source.
                }}
            }}

            renderRecords(
                group.element,
                group.status,
                [],
                group.names[0].replace(".json", "")
            );
        }}

        document.addEventListener("DOMContentLoaded", () => {{
            groups.forEach(loadGroup);
        }});
    }})();
    </script>
</body>
</html>
"""


def has_career_link(fragment: str) -> bool:
    return bool(
        re.search(
            r"""href\s*=\s*["'][^"']*career(?:\.html)?(?:[?#][^"']*)?["']""",
            fragment,
            flags=re.IGNORECASE,
        )
    )


def build_career_anchor(relative_link: str) -> str:
    return (
        f'<a href="{escape(relative_link, quote=True)}" '
        f'{CAREER_MARKER}="true">Career</a>'
    )


def inject_link_into_section(
    content: str,
    tag: str,
    relative_link: str,
) -> tuple[str, bool]:
    pattern = re.compile(
        rf"<{tag}\\b[^>]*>(.*?)</{tag}\\s*>",
        flags=re.IGNORECASE | re.DOTALL,
    )

    matches = list(pattern.finditer(content))

    if not matches:
        return content, False

    updated = content
    changed = False

    for match in reversed(matches):
        full_section = match.group(0)
        inner = match.group(1)

        if has_career_link(full_section):
            continue

        anchor = build_career_anchor(relative_link)

        closing = re.search(
            rf"</{tag}\\s*>$",
            full_section,
            flags=re.IGNORECASE,
        )

        if not closing:
            continue

        insertion_position = match.start() + closing.start()

        updated = (
            updated[:insertion_position]
            + anchor
            + updated[insertion_position:]
        )

        changed = True

    return updated, changed


def integrate_career_links(
    content: str,
    relative_link: str,
) -> tuple[str, bool, list[str]]:
    changed = False
    sections: list[str] = []

    updated, nav_changed = inject_link_into_section(
        content,
        "nav",
        relative_link,
    )

    if nav_changed:
        changed = True
        sections.append("navigation")

    updated, footer_changed = inject_link_into_section(
        updated,
        "footer",
        relative_link,
    )

    if footer_changed:
        changed = True
        sections.append("footer")

    return updated, changed, sections


def validate_json_files(
    json_files: list[Path],
) -> list[str]:
    warnings: list[str] = []

    for path in json_files:
        try:
            with path.open("r", encoding="utf-8-sig") as file:
                json.load(file)
        except json.JSONDecodeError as exc:
            warnings.append(
                f"Invalid JSON: {path} "
                f"(line {exc.lineno}, column {exc.colno})"
            )
        except OSError as exc:
            warnings.append(
                f"Could not read JSON {path}: {exc}"
            )

    return warnings


def backup_file(
    path: Path,
    root: Path,
    backup_root: Path,
) -> Path:
    relative = path.relative_to(root)

    backup_path = (
        backup_root
        / relative
    )

    backup_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    backup_path.write_bytes(path.read_bytes())

    return backup_path


def create_report_directory(root: Path) -> Path:
    report_directory = safe_repository_path(
        root,
        ".automation/medorbits-career/reports",
    )

    report_directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    return report_directory


def save_report(
    root: Path,
    report: ExecutionReport,
) -> Path:
    report.finished_at = utc_now()

    report_directory = create_report_directory(root)

    timestamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d-%H%M%S")

    report_path = report_directory / (
        f"career-integration-{timestamp}.json"
    )

    write_text(
        report_path,
        json.dumps(
            asdict(report),
            indent=2,
            ensure_ascii=False,
        ),
    )

    return report_path


def plan_changes(
    root: Path,
    career_page: Path,
    html_files: list[Path],
    json_files: list[Path],
    force: bool,
) -> tuple[list[FileChange], dict[Path, str]]:
    changes: list[FileChange] = []
    content_updates: dict[Path, str] = {}

    if career_page.exists() and not force:
        changes.append(
            FileChange(
                path=career_page.relative_to(root).as_posix(),
                action="skip",
                reason=(
                    "Career page already exists. "
                    "Use --force to replace it."
                ),
                status="skipped",
            )
        )
    else:
        page_content = build_career_page(
            json_files,
            root,
        )

        changes.append(
            FileChange(
                path=career_page.relative_to(root).as_posix(),
                action="create" if not career_page.exists() else "replace",
                reason="Generate MedOrbits linked career page.",
                sha256_before=(
                    sha256_text(read_text(career_page))
                    if career_page.exists()
                    else None
                ),
                sha256_after=sha256_text(page_content),
            )
        )

        content_updates[career_page] = page_content

    for html_file in html_files:
        if html_file.resolve() == career_page.resolve():
            continue

        try:
            original = read_text(html_file)
        except OSError as exc:
            changes.append(
                FileChange(
                    path=html_file.relative_to(root).as_posix(),
                    action="skip",
                    reason=f"Could not read file: {exc}",
                    status="skipped",
                )
            )
            continue

        relative_link = relative_web_path(
            html_file,
            career_page,
            root,
        )

        updated, changed, sections = integrate_career_links(
            original,
            relative_link,
        )

        if not changed:
            continue

        content_updates[html_file] = updated

        changes.append(
            FileChange(
                path=html_file.relative_to(root).as_posix(),
                action="update",
                reason=(
                    "Add Career link to: "
                    + ", ".join(sections)
                ),
                sha256_before=sha256_text(original),
                sha256_after=sha256_text(updated),
            )
        )

    return changes, content_updates


def apply_changes(
    root: Path,
    content_updates: dict[Path, str],
    changes: list[FileChange],
) -> None:
    backup_root = safe_repository_path(
        root,
        ".automation/medorbits-career/backups/"
        + datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S"),
    )

    change_by_path = {
        change.path: change
        for change in changes
    }

    for path, updated_content in content_updates.items():
        relative = path.relative_to(root).as_posix()
        change = change_by_path[relative]

        if path.exists():
            backup = backup_file(
                path,
                root,
                backup_root,
            )

            change.backup = backup.relative_to(root).as_posix()

        write_text(path, updated_content)

        change.status = "applied"
        change.sha256_after = sha256_text(updated_content)


def run(args: argparse.Namespace) -> int:
    started = utc_now()

    root = discover_repository_root(args.root)

    report = ExecutionReport(
        version=SCRIPT_VERSION,
        started_at=started,
        repository_root=str(root),
        mode="apply" if args.apply else "dry-run",
        career_page=CAREER_PAGE_NAME,
    )

    career_page = safe_repository_path(
        root,
        CAREER_PAGE_NAME,
    )

    html_files = discover_html_files(root)
    json_files = discover_career_json(root)

    report.scanned_html = len(html_files)

    report.discovered_json = [
        item.relative_to(root).as_posix()
        for item in json_files
    ]

    report.warnings.extend(
        validate_json_files(json_files)
    )

    if not json_files:
        report.warnings.append(
            "No existing jobs.json, career-options.json "
            "or services.json files were discovered. "
            "The Career page will still be created, but "
            "its dynamic data sections will remain empty."
        )

    changes, content_updates = plan_changes(
        root,
        career_page,
        html_files,
        json_files,
        args.force,
    )

    report.changes = [
        asdict(change)
        for change in changes
    ]

    print("\nMedOrbits Career Integration")
    print("=" * 42)
    print(f"Repository: {root}")
    print(f"HTML files scanned: {len(html_files)}")
    print(f"Career JSON files found: {len(json_files)}")
    print(f"Files planned: {len(content_updates)}")
    print()

    for change in changes:
        print(
            f"[{change.status.upper()}] "
            f"{change.action}: {change.path}"
        )
        print(f"  Reason: {change.reason}")

    if args.check:
        invalid_json = [
            warning
            for warning in report.warnings
            if warning.startswith("Invalid JSON:")
        ]

        report.status = (
            "failed" if invalid_json else "checked"
        )

        report_path = save_report(root, report)

        print(f"\nReport: {report_path}")

        return 1 if invalid_json else 0

    if not args.apply:
        report.status = "dry-run-complete"
        report_path = save_report(root, report)

        print("\nDry-run complete. No website files were modified.")
        print(f"Report: {report_path}")
        print(
            "\nTo apply these changes, run the same command "
            "with --apply."
        )

        return 0

    if not content_updates:
        report.status = "no-changes-required"
        report_path = save_report(root, report)

        print("\nNo changes were necessary.")
        print(f"Report: {report_path}")

        return 0

    if career_page.exists() and not args.force:
        print(
            "\nExisting career.html was preserved. "
            "Use --force to replace it."
        )

    apply_changes(
        root,
        content_updates,
        changes,
    )

    report.changes = [
        asdict(change)
        for change in changes
    ]

    report.updated_html = sum(
        1
        for change in changes
        if change.action == "update"
        and change.status == "applied"
    )

    page_change = next(
        (
            change
            for change in changes
            if change.path == CAREER_PAGE_NAME
        ),
        None,
    )

    report.status = "completed"

    report_path = save_report(root, report)

    print("\nIntegration completed.")
    print(f"Career page: {career_page}")
    print(f"HTML files updated: {report.updated_html}")
    print(f"Report: {report_path}")

    if page_change and page_change.status == "skipped":
        print(
            "\nNote: Existing career.html was not replaced. "
            "The navigation integration was still processed."
        )

    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Create and integrate the MedOrbits Career page."
        )
    )

    parser.add_argument(
        "--root",
        type=Path,
        help="Explicit MedOrbits repository root.",
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply changes. Without this flag, run a dry-run.",
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="Replace an existing career.html after backing it up.",
    )

    parser.add_argument(
        "--check",
        action="store_true",
        help="Validate discovered career JSON files and write a report.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {SCRIPT_VERSION}",
    )

    return parser


def main() -> int:
    if sys.version_info < MINIMUM_PYTHON:
        print(
            "Python 3.12 or later is required.",
            file=sys.stderr,
        )
        return 2

    parser = build_parser()
    args = parser.parse_args()

    try:
        return run(args)

    except KeyboardInterrupt:
        print(
            "\nOperation cancelled by user.",
            file=sys.stderr,
        )
        return 130

    except Exception as exc:
        print(
            f"\nCareer integration failed: {exc}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
