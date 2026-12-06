
#!/usr/bin/env python3
“””
MedOrbits Education Repository Builder
======================================

Python 3.10+ | Standard library only

Usage from repository root:
    python tools/build_education_repository.py —dry-run
    python tools/build_education_repository.py
    python tools/build_education_repository.py —validate
    python tools/build_education_repository.py —force

Safety:
    - Writes only inside the repository root.
    - Existing files are skipped unless —force is supplied.
    - Forced replacements are backed up under .local-agent/backups/.
    - Rejects symlinks in output paths.
    - Uses atomic file replacement.
    - Does not install packages, download resources, execute generated code,
      run SQL, deploy, or mutate Git state.
“””

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from html import escape
from pathlib import Path, PureWindowsPath
from typing import Any
from urllib.parse import urlparse
from xml.etree import ElementTree as ET


VERSION = “1.1.0”
DEFAULT_SITE_URL = “https://medorbits.in”

EDU = Path(“education”)
BACKUPS = Path(“.local-agent”) / “backups”

MAX_FILE_BYTES = 2_000_000
MAX_ARTIFACTS = 100


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def stamp() -> str:
    return now_utc().strftime(“%Y%m%dT%H%M%SZ”)


def dump_json(value: Any) -> str:
    return json.dumps(
        value,
        indent=2,
        ensure_ascii=False,
        allow_nan=False,
    ) + “\n”


def digest(value: str) -> str:
    return hashlib.sha256(value.encode(“utf-8”)).hexdigest()


def safe_path(value: str) -> Path:
    “””Validate a repository-relative path.”””
    if not isinstance(value, str) or not value or “\x00” in value:
        raise ValueError(f”Invalid output path: {value!r}”)

    windows_path = PureWindowsPath(value)
    path = Path(value)

    if (
        path.is_absolute()
        or windows_path.is_absolute()
        or windows_path.drive
        or “..” in path.parts
        or “..” in windows_path.parts
    ):
        raise ValueError(f”Unsafe output path: {value}”)

    if not path.parts or any(part in {“”, “.”} for part in path.parts):
        raise ValueError(f”Invalid output path: {value}”)

    return path


def ensure_inside_root(root: Path, relative: str) -> Path:
    “””Check every existing path component and reject symlinks.”””
    rel = safe_path(relative)
    current = root

    for index, part in enumerate(rel.parts):
        current = current / part

        try:
            info = current.lstat()
        except FileNotFoundError:
            continue

        if current.is_symlink():
            raise ValueError(f”Symlink is not allowed in output path: {relative}”)

        if index < len(rel.parts) - 1 and not current.is_dir():
            raise ValueError(f”Parent path is not a directory: {current}”)

        if index == len(rel.parts) - 1 and not (
            current.is_file() or current.is_dir()
        ):
            raise ValueError(f”Unsupported filesystem object: {current}”)

    resolved = current.resolve(strict=False)
    root_resolved = root.resolve()

    if resolved != root_resolved and root_resolved not in resolved.parents:
        raise ValueError(f”Output escapes repository root: {relative}”)

    return current


PAGES: list[dict[str, Any]] = [
    {
        “file”: “index.html”,
        “title”: “Explore Education”,
        “headline”: “Build your future<br>with the right education”,
        “eyebrow”: “MEDORBITS EDUCATION”,
        “description”: (
            “Explore universities, colleges, courses, admissions, “
            “scholarships, and study pathways with MedOrbits.”
        ),
        “intro”: (
            “Clear information for every step of your education journey.”
        ),
        “sections”: [
            (
                “Explore academic pathways”,
                “Compare institutions, understand course options, and plan “
                “your next academic step using structured education resources.”,
            ),
            (
                “Plan with better information”,
                “Review admission processes, entrance examinations, “
                “scholarships, and document requirements before you apply.”,
            ),
        ],
    },
    {
        “file”: “universities.html”,
        “title”: “Universities”,
        “headline”: “Find a university<br>that fits your goals”,
        “eyebrow”: “INSTITUTION DIRECTORY”,
        “description”: (
            “Explore university profiles, academic offerings, “
            “and institution information.”
        ),
        “intro”: (
            “A structured starting point for researching universities “
            “and higher education institutions.”
        ),
        “sections”: [
            (
                “Research before you shortlist”,
                “Review location, institution type, available programs, “
                “and official recognition information. Confirm current “
                “details directly with the institution and relevant regulator.”,
            ),
        ],
    },
    {
        “file”: “universitiy.html”,
        “title”: “University Guide”,
        “headline”: “University guide<br>and planning resources”,
        “eyebrow”: “UNIVERSITY GUIDE”,
        “description”: “A university planning guide from MedOrbits.”,
        “intro”: (
            “Use this guide to organize your research and compare study options.”
        ),
        “sections”: [
            (
                “Verify official information”,
                “Institution status, program availability, fees, and admission “
                “rules can change. Check the institution’s official website “
                “and applicable regulator before making decisions.”,
            ),
        ],
    },
    {
        “file”: “colleges.html”,
        “title”: “Colleges”,
        “headline”: “Discover colleges<br>and study options”,
        “eyebrow”: “COLLEGE DIRECTORY”,
        “description”: (
            “Explore college information and compare possible study destinations.”
        ),
        “intro”: (
            “Build a shortlist using course fit, location, facilities, fees, “
            “and verified admission information.”
        ),
        “sections”: [
            (
                “Compare the complete picture”,
                “Confirm affiliation, approvals, course availability, “
                “fee schedules, practical exposure, and student support.”,
            ),
        ],
    },
    {
        “file”: “courses.html”,
        “title”: “Courses”,
        “headline”: “Choose a course<br>with a clear direction”,
        “eyebrow”: “COURSE EXPLORER”,
        “description”: (
            “Explore academic and professional courses across education pathways.”
        ),
        “intro”: (
            “Understand course levels, eligibility, duration, “
            “and possible career pathways.”
        ),
        “sections”: [
            (
                “Match eligibility with ambition”,
                “Check subject prerequisites, entrance requirements, “
                “course duration, practical training, and progression “
                “opportunities before applying.”,
            ),
        ],
    },
    {
        “file”: “admissions.html”,
        “title”: “Admissions”,
        “headline”: “Understand the<br>admission process”,
        “eyebrow”: “ADMISSION PLANNING”,
        “description”: (
            “Plan applications, counselling, documents, and admission milestones.”
        ),
        “intro”: (
            “A practical overview of the steps commonly involved “
            “in applying to an institution.”
        ),
        “sections”: [
            (
                “Prepare in advance”,
                “Track application windows, eligibility criteria, entrance “
                “requirements, counselling notices, document verification, “
                “fee payment, and reporting instructions.”,
            ),
        ],
    },
    {
        “file”: “medical-admissions.html”,
        “title”: “Medical Admissions”,
        “headline”: “Navigate medical<br>admissions responsibly”,
        “eyebrow”: “MEDICAL EDUCATION”,
        “description”: (
            “Understand medical education admission pathways “
            “and official counselling resources.”
        ),
        “intro”: (
            “Use official examination, counselling, and regulator “
            “information when planning medical education.”
        ),
        “sections”: [
            (
                “Use authoritative sources”,
                “Eligibility, seat matrix, reservation, fee, counselling “
                “schedules, and admission rules are notification-specific. “
                “Rely on the current official bulletin and counselling authority.”,
            ),
            (
                “No admission guarantees”,
                “MedOrbits provides guidance and information. Admission “
                “outcomes are determined by competent authorities “
                “and applicable rules.”,
            ),
        ],
    },
    {
        “file”: “entrance-exams.html”,
        “title”: “Entrance Exams”,
        “headline”: “Prepare for entrance<br>examinations”,
        “eyebrow”: “EXAM PLANNING”,
        “description”: (
            “Review entrance examination planning and preparation resources.”
        ),
        “intro”: (
            “Organize examination dates, eligibility, syllabus, application “
            “steps, and preparation milestones.”
        ),
        “sections”: [
            (
                “Follow the current bulletin”,
                “Exam dates, syllabus, eligibility, fees, and application “
                “procedures can change each year. Confirm details from “
                “the official examination authority.”,
            ),
        ],
    },
    {
        “file”: “scholarships.html”,
        “title”: “Scholarships”,
        “headline”: “Explore scholarship<br>and funding options”,
        “eyebrow”: “FINANCIAL SUPPORT”,
        “description”: (
            “Learn how to research scholarships, financial aid, “
            “and education funding.”
        ),
        “intro”: (
            “Identify potential funding sources and prepare supporting “
            “documents early.”
        ),
        “sections”: [
            (
                “Check eligibility and deadlines”,
                “Review official scholarship rules, income criteria, “
                “academic requirements, renewal conditions, required “
                “documents, and application deadlines.”,
            ),
        ],
    },
    {
        “file”: “study-abroad.html”,
        “title”: “Study Abroad”,
        “headline”: “Plan your study<br>abroad journey”,
        “eyebrow”: “GLOBAL EDUCATION”,
        “description”: (
            “Explore the key considerations for international education planning.”
        ),
        “intro”: (
            “Compare destinations, institutions, costs, entry requirements, “
            “and student support.”
        ),
        “sections”: [
            (
                “Plan beyond admission”,
                “Research recognition, language requirements, visa rules, “
                “living costs, insurance, accommodation, and post-study “
                “conditions using official sources.”,
            ),
        ],
    },
    {
        “file”: “documents.html”,
        “title”: “Admission Documents”,
        “headline”: “Keep your documents<br>ready and organized”,
        “eyebrow”: “DOCUMENT CHECKLIST”,
        “description”: (
            “Prepare a checklist of common education and admission documents.”
        ),
        “intro”: (
            “Document requirements vary by course, institution, category, “
            “and admission authority.”
        ),
        “sections”: [
            (
                “Common document groups”,
                “Academic records, identity and address proof, entrance “
                “examination records, photographs, category or domicile “
                “certificates where applicable, and payment receipts “
                “may be requested.”,
            ),
        ],
    },
]


COURSES = [
    {
        “id”: “course-mbbs”,
        “name”: “MBBS”,
        “category”: “Medical”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Medicine and Bachelor of Surgery.”,
        “eligibility_note”: (
            “Confirm current eligibility and admission rules from official sources.”
        ),
        “duration_note”: (
            “Confirm the current approved course and internship structure.”
        ),
    },
    {
        “id”: “course-bds”,
        “name”: “BDS”,
        “category”: “Dental”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Dental Surgery.”,
        “eligibility_note”: (
            “Confirm current eligibility and entrance requirements “
            “from official sources.”
        ),
        “duration_note”: (
            “Confirm the current approved academic and internship structure.”
        ),
    },
    {
        “id”: “course-bams”,
        “name”: “BAMS”,
        “category”: “Ayush”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Ayurvedic Medicine and Surgery.”,
        “eligibility_note”: (
            “Confirm current eligibility and counselling requirements.”
        ),
        “duration_note”: (
            “Refer to the current regulator-approved course structure.”
        ),
    },
    {
        “id”: “course-bhms”,
        “name”: “BHMS”,
        “category”: “Ayush”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Homeopathic Medicine and Surgery.”,
        “eligibility_note”: (
            “Confirm current eligibility and counselling requirements.”
        ),
        “duration_note”: (
            “Refer to the current regulator-approved course structure.”
        ),
    },
    {
        “id”: “course-bpt”,
        “name”: “BPT”,
        “category”: “Allied Health”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Physiotherapy.”,
        “eligibility_note”: (
            “Requirements vary by institution and applicable rules.”
        ),
        “duration_note”: “Check the institution’s current program structure.”,
    },
    {
        “id”: “course-bsc-nursing”,
        “name”: “B.Sc. Nursing”,
        “category”: “Nursing”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Science in Nursing.”,
        “eligibility_note”: (
            “Check current subject, age, entrance, and institution requirements.”
        ),
        “duration_note”: “Check the current approved program structure.”,
    },
]


UNIVERSITIES = [
    {
        “id”: “university-example-001”,
        “name”: “Example University Record”,
        “country”: “India”,
        “state”: “”,
        “city”: “”,
        “institution_type”: “University”,
        “website”: “”,
        “programs”: [],
        “verification_status”: “placeholder”,
        “last_verified”: None,
        “notes”: (
            “Placeholder only. Replace with verified institution data “
            “and official source references.”
        ),
    }
]


CATEGORIES = [
    {
        “id”: “medical”,
        “name”: “Medical”,
        “description”: “Medicine and clinical education pathways.”,
    },
    {
        “id”: “dental”,
        “name”: “Dental”,
        “description”: “Dental education pathways.”,
    },
    {
        “id”: “ayush”,
        “name”: “Ayush”,
        “description”: “Ayush education pathways.”,
    },
    {
        “id”: “nursing”,
        “name”: “Nursing”,
        “description”: “Nursing education and professional pathways.”,
    },
    {
        “id”: “allied-health”,
        “name”: “Allied Health”,
        “description”: “Allied health and rehabilitation pathways.”,
    },
    {
        “id”: “general”,
        “name”: “General Education”,
        “description”: “Other academic and professional pathways.”,
    },
]


FAQS = [
    {
        “question”: “Where should I verify admission eligibility?”,
        “answer”: (
            “Use the current official admission bulletin, counselling “
            “authority, institution, and applicable regulator.”
        ),
    },
    {
        “question”: “Are the generated university records complete?”,
        “answer”: (
            “No. The generated university record is a placeholder. “
            “Add records only after checking authoritative sources.”
        ),
    },
    {
        “question”: “Does MedOrbits guarantee admission?”,
        “answer”: (
            “No. Admission decisions are made by competent authorities “
            “under applicable rules.”
        ),
    },
    {
        “question”: “Can admission requirements change?”,
        “answer”: (
            “Yes. Eligibility, fees, dates, seat availability, and procedures “
            “may change. Confirm the current official notification.”
        ),
    },
]


def css() -> str:
    return r”””/* MedOrbits Education - premium tinted responsive design */
:root {
  color-scheme: light;
  —ink: #26354a;
  —muted: #627187;
  —navy: #183b63;
  —blue: #2867a5;
  —border: rgba(38,53,74,.13);
  —radius: 22px;
  —width: 1160px;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, “Segoe UI”, sans-serif;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  min-height: 100vh;
  color: var(—ink);
  line-height: 1.65;
  background:
    radial-gradient(circle at 8% 8%, #dceaf5 0, transparent 34rem),
    radial-gradient(circle at 92% 24%, #e9e5f2 0, transparent 32rem),
    linear-gradient(135deg, #f4eee5, #eaf0ee 48%, #e9eff6);
}
a { color: var(—blue); text-underline-offset: .18em; }
a:hover { color: var(—navy); }
.skip-link {
  position: absolute;
  left: -9999px;
  top: 1rem;
  z-index: 1000;
  background: #fff;
  padding: .7rem 1rem;
}
.skip-link:focus { left: 1rem; }
.site-header {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(239,243,245,.88);
  border-bottom: 1px solid var(—border);
  backdrop-filter: blur(18px);
}
.nav-wrap {
  max-width: var(—width);
  margin: auto;
  padding: .85rem 1.2rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.brand {
  color: var(—navy);
  text-decoration: none;
  font-weight: 850;
  letter-spacing: .08em;
}
.brand small {
  display: block;
  color: var(—muted);
  font-size: .62rem;
  letter-spacing: .2em;
}
.nav-links {
  display: flex;
  flex-wrap: wrap;
  gap: .8rem 1.1rem;
  align-items: center;
}
.nav-links a {
  color: var(—ink);
  text-decoration: none;
  font-size: .91rem;
  font-weight: 650;
}
.nav-links a[aria-current=“page”] { color: var(—blue); }
.menu-toggle {
  display: none;
  border: 1px solid var(—border);
  border-radius: 12px;
  padding: .55rem .8rem;
  background: rgba(255,255,255,.6);
  color: var(—ink);
}
.container {
  width: min(var(—width), calc(100% - 2.4rem));
  margin-inline: auto;
}
.hero {
  padding: clamp(4rem,8vw,7.5rem) 0 4rem;
  position: relative;
  overflow: hidden;
}
.hero:after {
  content: “”;
  position: absolute;
  width: 24rem;
  height: 24rem;
  border-radius: 50%;
  right: -8rem;
  top: 2rem;
  background: rgba(242,232,216,.7);
  filter: blur(3px);
  z-index: -1;
}
.eyebrow {
  color: var(—blue);
  font-size: .75rem;
  letter-spacing: .2em;
  font-weight: 800;
}
.hero h1 {
  max-width: 900px;
  margin: .65rem 0 1rem;
  color: var(—navy);
  font-size: clamp(2.6rem,7vw,5.7rem);
  line-height: 1.02;
  letter-spacing: -.055em;
}
.hero p {
  max-width: 690px;
  color: var(—muted);
  font-size: clamp(1.05rem,2vw,1.25rem);
}
.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: .8rem;
  margin-top: 1.6rem;
}
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  padding: .78rem 1.15rem;
  border: 1px solid transparent;
  background: var(—navy);
  color: #fff;
  text-decoration: none;
  font-weight: 750;
}
.button:hover { color: #fff; background: var(—blue); }
.button.secondary {
  background: rgba(255,255,255,.48);
  color: var(—navy);
  border-color: var(—border);
}
.section { padding: 2.5rem 0 4rem; }
.section-heading { margin-bottom: 1.35rem; }
.section-heading h2 {
  margin: 0;
  color: var(—navy);
  font-size: clamp(1.7rem,3vw,2.5rem);
  letter-spacing: -.035em;
}
.section-heading p { margin: .35rem 0 0; color: var(—muted); }
.card-grid {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  gap: 1rem;
}
.card {
  min-width: 0;
  padding: 1.35rem;
  border: 1px solid var(—border);
  border-radius: var(—radius);
  background: rgba(255,255,255,.68);
  box-shadow: 0 18px 48px rgba(36,57,82,.10);
  backdrop-filter: blur(12px);
}
.card h3 { margin: 0 0 .45rem; color: var(—navy); font-size: 1.15rem; }
.card p { margin: 0; color: var(—muted); }
.card a { display: inline-block; margin-top: .8rem; font-weight: 750; }
.tone-sand {
  background: linear-gradient(145deg,rgba(242,232,216,.95),rgba(255,255,255,.55));
}
.tone-sage {
  background: linear-gradient(145deg,rgba(227,236,229,.95),rgba(255,255,255,.55));
}
.tone-lavender {
  background: linear-gradient(145deg,rgba(233,229,242,.95),rgba(255,255,255,.55));
}
.tone-blue {
  background: linear-gradient(145deg,rgba(220,234,245,.95),rgba(255,255,255,.55));
}
.search-panel {
  display: flex;
  gap: .7rem;
  flex-wrap: wrap;
  margin: 1.2rem 0;
}
.search-panel input {
  flex: 1 1 240px;
  min-width: 0;
  padding: .85rem 1rem;
  border-radius: 14px;
  border: 1px solid var(—border);
  background: rgba(255,255,255,.7);
  color: var(—ink);
}
.notice {
  border-left: 4px solid var(—blue);
  padding: 1rem 1.1rem;
  border-radius: 0 14px 14px 0;
  background: rgba(220,234,245,.65);
}
.site-footer {
  margin-top: 3rem;
  padding: 2.5rem 0;
  background: rgba(31,52,75,.96);
  color: #eaf0f6;
}
.footer-grid {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr;
  gap: 2rem;
}
.site-footer a { color: #d7e8f8; }
.site-footer p { color: #c0cfdd; }
.footer-title { color: #fff; font-weight: 800; }
.small-print {
  font-size: .82rem;
  color: #bdcbd8;
  border-top: 1px solid rgba(255,255,255,.16);
  margin-top: 1.5rem;
  padding-top: 1rem;
}
.empty-state { padding: 1.2rem; color: var(—muted); }
[hidden] { display: none !important; }

@media(max-width:850px) {
  .card-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .footer-grid { grid-template-columns: 1fr 1fr; }
}
@media(max-width:640px) {
  .menu-toggle { display: inline-flex; }
  .nav-wrap { flex-wrap: wrap; }
  .nav-links {
    display: none;
    width: 100%;
    flex-direction: column;
    align-items: flex-start;
    padding: .6rem 0;
  }
  .nav-links.is-open { display: flex; }
  .card-grid,.footer-grid { grid-template-columns: 1fr; }
  .hero { padding-top: 3.2rem; }
  .container { width: min(calc(100% - 1.4rem),var(—width)); }
}
@media(prefers-reduced-motion:no-preference) {
  .hero h1 { animation: rise-in .7s ease both; }
  .card { transition: transform .2s ease,box-shadow .2s ease; }
  .card:hover {
    transform: translateY(-4px);
    box-shadow: 0 22px 52px rgba(36,57,82,.14);
  }
  @keyframes rise-in {
    from { opacity: 0; transform: translateY(14px); }
    to { opacity: 1; transform: translateY(0); }
  }
}
“””


def javascript() -> str:
    return r”””/* MedOrbits Education - navigation and catalog search */
(() => {
  “use strict”;

  const menuButton = document.querySelector(“[data-menu-toggle]”);
  const nav = document.querySelector(“[data-primary-nav]”);

  if (menuButton && nav) {
    menuButton.addEventListener(“click”, () => {
      const expanded =
        menuButton.getAttribute(“aria-expanded”) === “true”;

      menuButton.setAttribute(“aria-expanded”, String(!expanded));
      nav.classList.toggle(“is-open”, !expanded);
    });
  }

  const input = document.querySelector(“[data-catalog-search]”);
  const catalog = document.querySelector(“[data-catalog]”);
  const empty = document.querySelector(“[data-empty-state]”);

  if (input && catalog) {
    const cards = Array.from(
      catalog.querySelectorAll(“[data-search-item]”)
    );

    const update = () => {
      const query = input.value.trim().toLocaleLowerCase();
      let visible = 0;

      for (const card of cards) {
        const content = (card.textContent || “”).toLocaleLowerCase();
        const match = !query || content.includes(query);

        card.hidden = !match;
        if (match) visible += 1;
      }

      if (empty) empty.hidden = visible !== 0;
    };

    input.addEventListener(“input”, update);
    update();
  }
})();
“””


def render_page(page: dict[str, Any], site_url: str) -> str:
    nav_items = [
        (“index.html”, “Overview”),
        (“universities.html”, “Universities”),
        (“colleges.html”, “Colleges”),
        (“courses.html”, “Courses”),
        (“admissions.html”, “Admissions”),
        (“medical-admissions.html”, “Medical”),
        (“scholarships.html”, “Scholarships”),
    ]

    nav_parts = []

    for href, label in nav_items:
        current = (
            ‘ aria-current=“page”’
            if href == page[“file”]
            else “”
        )
        nav_parts.append(
            f’<a href=“{escape(href, quote=True)}”{current}>’
            f”{escape(label)}</a>”
        )

    nav = “\n”.join(nav_parts)

    sections = “\n”.join(
        (
            ‘<article class=“card”>’
            f”<h3>{escape(title)}</h3>”
            f”<p>{escape(body)}</p>”
            “</article>”
        )
        for title, body in page[“sections”]
    )

    cards: list[str] = []

    tones = (
        “tone-blue”,
        “tone-sand”,
        “tone-sage”,
        “tone-lavender”,
    )

    for index, item in enumerate(PAGES):
        if item[“file”] in {page[“file”], “universitiy.html”}:
            continue

        tone = tones[index % len(tones)]
        filename = escape(item[“file”], quote=True)
        title = escape(item[“title”])
        description = escape(item[“description”])

        cards.append(
            f’<article class=“card {tone}” data-search-item>’
            f”<h3>{title}</h3>”
            f”<p>{description}</p>”
            f’<a href=“{filename}”>Explore {title} &rarr;</a>’
            “</article>”
        )

    canonical = (
        f’{site_url.rstrip(“/“)}/education/{page[“file”]}’
    )

    return f”””<!doctype html>
<html lang=“en”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>
  <meta name=“description” content=“{escape(page[“description”], quote=True)}”>
  <meta name=“robots” content=“index, follow”>
  <title>{escape(page[“title”])} | MedOrbits Education</title>
  <link rel=“canonical” href=“{escape(canonical, quote=True)}”>
  <link rel=“stylesheet” href=“assets/css/education.css”>
  <script src=“assets/js/education.js” defer></script>
</head>
<body>
  <a class=“skip-link” href=“#main-content”>Skip to content</a>

  <header class=“site-header”>
    <div class=“nav-wrap”>
      <a class=“brand” href=“index.html”>
        MEDORBITS
        <small>EDUCATION</small>
      </a>

      <button
        class=“menu-toggle”
        type=“button”
        data-menu-toggle
        aria-expanded=“false”
        aria-controls=“primary-nav”
      >Menu</button>

      <nav
        class=“nav-links”
        id=“primary-nav”
        data-primary-nav
        aria-label=“Primary navigation”
      >
        {nav}
      </nav>
    </div>
  </header>

  <main id=“main-content”>
    <section class=“hero”>
      <div class=“container”>
        <span class=“eyebrow”>{escape(page[“eyebrow”])}</span>
        <h1>{page[“headline”]}</h1>
        <p>{escape(page[“intro”])}</p>

        <div class=“hero-actions”>
          <a class=“button” href=“courses.html”>Explore courses</a>
          <a class=“button secondary” href=“admissions.html”>
            Admission guidance
          </a>
        </div>
      </div>
    </section>

    <section class=“section”>
      <div class=“container”>
        <div class=“section-heading”>
          <h2>Useful information and resources</h2>
          <p>Start with the topic that matches your next step.</p>
        </div>

        <div class=“card-grid”>
          {sections}
        </div>
      </div>
    </section>

    <section class=“section”>
      <div class=“container”>
        <div class=“section-heading”>
          <h2>Explore the education directory</h2>
          <p>Search the available MedOrbits education sections.</p>
        </div>

        <div class=“search-panel”>
          <input
            type=“search”
            data-catalog-search
            aria-label=“Search education resources”
            placeholder=“Search universities, courses, admissions...”
          >
        </div>

        <div class=“card-grid” data-catalog>
          {“”.join(cards)}
        </div>

        <p class=“empty-state” data-empty-state hidden>
          No matching resources found.
        </p>
      </div>
    </section>

    <section class=“section”>
      <div class=“container”>
        <div class=“notice”>
          <strong>Important:</strong>
          Admission rules, fees, eligibility, recognition, and deadlines
          may change. Verify current information with the relevant official
          authority. MedOrbits does not guarantee admission.
        </div>
      </div>
    </section>
  </main>

  <footer class=“site-footer”>
    <div class=“container”>
      <div class=“footer-grid”>
        <div>
          <div class=“footer-title”>MedOrbits Education</div>
          <p>
            Education information and guidance to help students research
            academic pathways with greater clarity.
          </p>
        </div>

        <div>
          <div class=“footer-title”>Explore</div>
          <p>
            <a href=“universities.html”>Universities</a><br>
            <a href=“colleges.html”>Colleges</a><br>
            <a href=“courses.html”>Courses</a>
          </p>
        </div>

        <div>
          <div class=“footer-title”>Plan</div>
          <p>
            <a href=“admissions.html”>Admissions</a><br>
            <a href=“documents.html”>Documents</a><br>
            <a href=“scholarships.html”>Scholarships</a>
          </p>
        </div>
      </div>

      <div class=“small-print”>
        &copy; {now_utc().year} MedOrbits.
        Verify all admission information with official sources.
      </div>
    </div>
  </footer>
</body>
</html>
“””


def university_schema() -> dict[str, Any]:
    return {
        “$schema”: “https://json-schema.org/draft/2020-12/schema”,
        “title”: “MedOrbits University Record”,
        “type”: “object”,
        “required”: [
            “id”,
            “name”,
            “country”,
            “institution_type”,
            “verification_status”,
        ],
        “properties”: {
            “id”: {“type”: “string”, “minLength”: 1},
            “name”: {“type”: “string”, “minLength”: 1},
            “country”: {“type”: “string”, “minLength”: 1},
            “state”: {“type”: “string”},
            “city”: {“type”: “string”},
            “institution_type”: {“type”: “string”},
            “website”: {“type”: “string”},
            “programs”: {
                “type”: “array”,
                “items”: {“type”: “string”},
            },
            “verification_status”: {
                “enum”: [
                    “verified”,
                    “pending”,
                    “placeholder”,
                    “unverified”,
                ]
            },
            “last_verified”: {
                “type”: [“string”, “null”],
                “format”: “date”,
            },
            “notes”: {“type”: “string”},
        },
        “additionalProperties”: False,
    }


def course_schema() -> dict[str, Any]:
    return {
        “$schema”: “https://json-schema.org/draft/2020-12/schema”,
        “title”: “MedOrbits Course Record”,
        “type”: “object”,
        “required”: [
            “id”,
            “name”,
            “category”,
            “level”,
            “description”,
        ],
        “properties”: {
            “id”: {“type”: “string”, “minLength”: 1},
            “name”: {“type”: “string”, “minLength”: 1},
            “category”: {“type”: “string”, “minLength”: 1},
            “level”: {“type”: “string”, “minLength”: 1},
            “description”: {“type”: “string”},
            “eligibility_note”: {“type”: “string”},
            “duration_note”: {“type”: “string”},
        },
        “additionalProperties”: False,
    }


def sitemap(site_url: str) -> str:
    namespace = “http://www.sitemaps.org/schemas/sitemap/0.9”
    root = ET.Element(“urlset”, xmlns=namespace)

    for page in PAGES:
        node = ET.SubElement(root, “url”)
        ET.SubElement(node, “loc”).text = (
            f’{site_url.rstrip(“/“)}/education/{page[“file”]}’
        )

    ET.indent(root, space=“  “)

    return (
        ‘<?xml version=“1.0” encoding=“UTF-8”?>\n’
        + ET.tostring(root, encoding=“unicode”)
        + “\n”
    )


def readme(site_url: str) -> str:
    return f”””# MedOrbits Education

Static education pages and starter catalogs generated by
`tools/build_education_repository.py`.

## Contents

- HTML pages for universities, colleges, courses, admissions,
  medical admissions, exams, scholarships, study abroad, and documents.
- Shared responsive CSS and accessible navigation/search JavaScript.
- JSON catalogs under `data/` and JSON Schemas under `schemas/`.
- `sitemap.xml`, `build-manifest.json`, and `build-report.json`.

## Configuration

Public site: {site_url.rstrip(“/“)}

Education path: `/education/`

## Data quality

The university catalog includes a placeholder record only. Replace it
with verified institution data before publication. Store official source
references in your own data workflow and update `last_verified` accurately.

Admission eligibility, dates, seat availability, fees, recognition, and
counselling rules can change. Verify current official notifications before
advising students.

## Commands

```bash
python tools/build_education_repository.py —dry-run
python tools/build_education_repository.py
python tools/build_education_repository.py —validate
python tools/build_education_repository.py —force
```

`—force` backs up overwritten files under `.local-agent/backups/`.

## Scope

This builder creates static pages and catalogs. It does not implement
student login, registration, payments, live admission feeds, a live
university API, or real-time notifications. Those require separately
designed backend services.
“””


def build(site_url: str) -> list[tuple[str, str, str]]:
    result: list[tuple[str, str, str]] = []

    for page in PAGES:
        result.append(
            (
                str(EDU / page[“file”]),
                render_page(page, site_url),
                “html”,
            )
        )

    config = {
        “name”: “MedOrbits Education”,
        “version”: VERSION,
        “site_url”: site_url.rstrip(“/“),
        “base_path”: “/education/“,
        “language”: “en”,
        “generated_by”: “tools/build_education_repository.py”,
        “features”: {
            “static_catalogs”: True,
            “client_side_search”: True,
            “live_admission_data”: False,
            “student_authentication”: False,
            “payment_processing”: False,
        },
    }

    result.extend(
        [
            (
                str(EDU / “assets/css/education.css”),
                css(),
                “css”,
            ),
            (
                str(EDU / “assets/js/education.js”),
                javascript(),
                “javascript”,
            ),
            (
                str(EDU / “data/universities.json”),
                dump_json(UNIVERSITIES),
                “json”,
            ),
            (
                str(EDU / “data/courses.json”),
                dump_json(COURSES),
                “json”,
            ),
            (
                str(EDU / “data/categories.json”),
                dump_json(CATEGORIES),
                “json”,
            ),
            (
                str(EDU / “data/faqs.json”),
                dump_json(FAQS),
                “json”,
            ),
            (
                str(EDU / “data/education-config.json”),
                dump_json(config),
                “json”,
            ),
            (
                str(EDU / “schemas/universities.schema.json”),
                dump_json(university_schema()),
                “json”,
            ),
            (
                str(EDU / “schemas/courses.schema.json”),
                dump_json(course_schema()),
                “json”,
            ),
            (
                str(EDU / “README.md”),
                readme(site_url),
                “markdown”,
            ),
            (
                str(EDU / “sitemap.xml”),
                sitemap(site_url),
                “xml”,
            ),
            (
                “robots.txt”,
                (
                    “User-agent: *\n”
                    “Allow: /\n”
                    f’Sitemap: {site_url.rstrip(“/“)}/education/sitemap.xml\n’
                ),
                “text”,
            ),
        ]
    )

    manifest = {
        “builder”: “MedOrbits Education Repository Builder”,
        “builder_version”: VERSION,
        “generated_at”: now_utc().isoformat(),
        “site_url”: site_url.rstrip(“/“),
        “files”: [
            {
                “path”: path,
                “kind”: kind,
                “sha256”: digest(content),
                “bytes”: len(content.encode(“utf-8”)),
            }
            for path, content, kind in result
        ],
    }

    result.append(
        (
            str(EDU / “build-manifest.json”),
            dump_json(manifest),
            “json”,
        )
    )

    report = {
        “builder_version”: VERSION,
        “generated_at”: now_utc().isoformat(),
        “artifact_count”: len(result) + 1,
        “status”: “generated”,
        “notes”: [
            (
                “Catalog records are starter data and must be verified “
                “before publication.”
            ),
            (
                “No live admissions, authentication, payment, “
                “or notification integration is created.”
            ),
        ],
    }

    result.append(
        (
            str(EDU / “build-report.json”),
            dump_json(report),
            “json”,
        )
    )

    if len(result) > MAX_ARTIFACTS:
        raise ValueError(
            f”Artifact count exceeds safety limit: {len(result)}”
        )

    return result


def validate(
    root: Path,
    artifacts: list[tuple[str, str, str]],
) -> list[str]:
    errors: list[str] = []

    for relative, _expected, kind in artifacts:
        try:
            path = ensure_inside_root(root, relative)
        except (OSError, ValueError) as exc:
            errors.append(f”Unsafe path {relative}: {exc}”)
            continue

        if not path.exists():
            errors.append(f”Missing file: {relative}”)
            continue

        if path.is_symlink() or not path.is_file():
            errors.append(f”Not a regular file: {relative}”)
            continue

        try:
            info = path.stat()

            if info.st_size > MAX_FILE_BYTES:
                errors.append(
                    f”File exceeds {MAX_FILE_BYTES} bytes: {relative}”
                )
                continue

            content = path.read_text(encoding=“utf-8”)

        except (OSError, UnicodeError) as exc:
            errors.append(f”Cannot read {relative}: {exc}”)
            continue

        if kind == “json”:
            try:
                json.loads(content)
            except (json.JSONDecodeError, ValueError) as exc:
                errors.append(f”Invalid JSON in {relative}: {exc}”)

        elif kind == “xml”:
            try:
                ET.fromstring(content)
            except ET.ParseError as exc:
                errors.append(f”Invalid XML in {relative}: {exc}”)

        elif kind == “html”:
            lowered = content.lower()

            required_items = [
                (“<!doctype html>”, “doctype”),
                (‘name=“description”’, “meta description”),
                (‘name=“robots” content=“index, follow”’, “robots directive”),
                (“<title>”, “title”),
                (“<h1”, “H1”),
            ]

            for required, label in required_items:
                if required not in lowered:
                    errors.append(f”Missing {label}: {relative}”)

    return errors


def write_all(fd: int, data: bytes) -> None:
    “””Write all bytes, handling partial writes.”””
    view = memoryview(data)

    while view:
        written = os.write(fd, view)

        if written <= 0:
            raise OSError(“File write returned no progress”)

        view = view[written:]


def atomic_write(target: Path, content: str) -> None:
    “””Write content to a temporary file and atomically replace target.”””
    target.parent.mkdir(parents=True, exist_ok=True)

    if target.parent.is_symlink():
        raise ValueError(f”Symlink parent directory rejected: {target.parent}”)

    existing_mode = None

    try:
        info = target.lstat()

        if target.is_symlink() or not target.is_file():
            raise ValueError(f”Refusing to replace non-regular file: {target}”)

        existing_mode = info.st_mode & 0o777

    except FileNotFoundError:
        pass

    fd, temp_name = tempfile.mkstemp(
        prefix=f”.{target.name}.”,
        suffix=“.tmp”,
        dir=str(target.parent),
    )

    temp_path = Path(temp_name)

    try:
        data = content.encode(“utf-8”)

        with os.fdopen(fd, “wb”) as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())

        if existing_mode is not None:
            os.chmod(temp_path, existing_mode)

        # Recheck the destination immediately before replacement.
        try:
            latest = target.lstat()

            if target.is_symlink() or not target.is_file():
                raise ValueError(
                    f”Destination changed to an unsafe object: {target}”
                )

            if existing_mode is not None and (
                latest.st_mode & 0o777
            ) != existing_mode:
                raise ValueError(
                    f”Destination permissions changed during write: {target}”
                )

        except FileNotFoundError:
            if existing_mode is not None:
                raise ValueError(
                    f”Destination disappeared during write: {target}”
                )

        os.replace(temp_path, target)

        try:
            directory_fd = os.open(
                target.parent,
                getattr(os, “O_DIRECTORY”, 0) | os.O_RDONLY,
            )
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except (OSError, AttributeError):
            pass

    finally:
        try:
            temp_path.unlink(missing_ok=True)
        except OSError:
            pass


def create_backup(
    root: Path,
    source: Path,
    relative: Path,
    backup_root: Path,
) -> Path:
    “””Create a timestamped backup without overwriting an earlier backup.”””
    backup = backup_root / relative
    backup = ensure_inside_root(root, str(backup.relative_to(root)))

    if backup.exists() or backup.is_symlink():
        raise FileExistsError(f”Backup already exists: {backup}”)

    backup.parent.mkdir(parents=True, exist_ok=True)

    if backup.parent.is_symlink():
        raise ValueError(f”Backup directory is a symlink: {backup.parent}”)

    source_info = source.lstat()

    if source.is_symlink() or not source.is_file():
        raise ValueError(f”Refusing to back up non-regular file: {source}”)

    shutil.copy2(source, backup)

    backup_info = backup.lstat()

    if not backup.is_file() or backup.is_symlink():
        raise OSError(f”Backup verification failed: {backup}”)

    if backup_info.st_size != source_info.st_size:
        raise OSError(f”Backup size verification failed: {backup}”)

    return backup


def write_files(
    root: Path,
    artifacts: list[tuple[str, str, str]],
    force: bool,
    dry_run: bool,
) -> tuple[int, int]:
    created = 0
    skipped = 0

    backup_root = root / BACKUPS / stamp()

    for relative, content, _kind in artifacts:
        target = ensure_inside_root(root, relative)

        exists = target.exists() or target.is_symlink()

        if exists and target.is_symlink():
            raise ValueError(f”Refusing to write through symlink: {relative}”)

        if exists and not target.is_file():
            raise ValueError(f”Target is not a regular file: {relative}”)

        if exists and not force:
            print(f”SKIP   {relative} (exists; use —force to replace)”)
            skipped += 1
            continue

        if exists and force:
            backup_relative = target.relative_to(root)
            backup_display = backup_root / backup_relative

            print(
                f”BACKUP {relative} -> “
                f”{backup_display.relative_to(root)}”
            )

            if not dry_run:
                create_backup(
                    root,
                    target,
                    backup_relative,
                    backup_root,
                )

        print(f”WRITE  {relative}”)

        if not dry_run:
            # Recheck path components before creating directories or writing.
            target = ensure_inside_root(root, relative)
            atomic_write(target, content)

        created += 1

    return created, skipped


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Build the MedOrbits static education section.”
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=None,
        help=(
            “Repository root; defaults to the parent of this script’s “
            “tools directory.”
        ),
    )

    parser.add_argument(
        “—site-url”,
        default=DEFAULT_SITE_URL,
        help=f”Canonical public URL (default: {DEFAULT_SITE_URL}).”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Print planned file operations without writing.”,
    )

    parser.add_argument(
        “—validate”,
        action=“store_true”,
        help=“Validate generated files without writing.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up and replace existing generated files.”,
    )

    args = parser.parse_args(argv)

    if args.dry_run and args.validate:
        parser.error(“—dry-run and —validate cannot be used together”)

    if args.force and args.validate:
        parser.error(“—force cannot be used with —validate”)

    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(
        argv if argv is not None else sys.argv[1:]
    )

    parsed = urlparse(args.site_url)

    if (
        parsed.scheme not in {“http”, “https”}
        or not parsed.netloc
        or parsed.username
        or parsed.password
    ):
        print(
            “ERROR: —site-url must be an absolute HTTP or HTTPS URL “
            “without embedded credentials.”,
            file=sys.stderr,
        )
        return 2

    try:
        if args.root:
            root = args.root.expanduser().resolve(strict=True)
        else:
            root = Path(__file__).resolve().parent.parent

        if not root.is_dir():
            print(
                f”ERROR: Repository root is not a directory: {root}”,
                file=sys.stderr,
            )
            return 2

        artifacts = build(args.site_url)

        if args.validate:
            errors = validate(root, artifacts)

            if errors:
                print(“VALIDATION FAILED”)

                for error in errors:
                    print(f” - {error}”)

                return 1

            print(
                f”VALIDATION PASSED: {len(artifacts)} generated files checked.”
            )
            return 0

        print(f”MedOrbits Education Builder v{VERSION}”)
        print(f”Repository root: {root}”)

        mode = “DRY RUN” if args.dry_run else “WRITE”
        if args.force:
            mode += “ WITH BACKUPS”

        print(f”Mode: {mode}”)

        created, skipped = write_files(
            root=root,
            artifacts=artifacts,
            force=args.force,
            dry_run=args.dry_run,
        )

        print(
            f”\nPlanned/written: {created} | “
            f”Skipped: {skipped} | “
            f”Total: {len(artifacts)}”
        )

        if args.dry_run:
            print(“Dry run complete; no files changed.”)
        else:
            print(
                “Build complete. Run with —validate to check generated files.”
            )

        return 0

    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
