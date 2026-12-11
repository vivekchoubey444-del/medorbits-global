#!/usr/bin/env python3
“””
MedOrbits Education Repository Builder
Version: 2.1.0
Python: 3.10+
Dependencies: Python standard library only.

Usage:
    python tools/build_education_repository.py —dry-run
    python tools/build_education_repository.py
    python tools/build_education_repository.py —validate
    python tools/build_education_repository.py —force
    python tools/build_education_repository.py —root .
    python tools/build_education_repository.py —site-url https://medorbits.in

Safety:
    - Writes only inside the selected repository root.
    - Rejects symlinked output paths and unsafe path traversal.
    - Existing files are skipped unless —force is supplied.
    - Forced replacements are backed up under .local-agent/backups/.
    - Writes use temporary files and atomic replacement.
    - Does not install packages, download resources, execute generated
      code, run SQL, deploy, or mutate Git state.
“””

from __future__ import annotations

import argparse
import hashlib
import json
import os
import secrets
import shutil
import sys
import tempfile

from datetime import datetime, timezone
from html import escape
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET


# ==============================================================================
# 01. CONFIGURATION
# ==============================================================================

VERSION = “2.1.0”

DEFAULT_SITE_URL = “https://medorbits.in”

EDU = Path(“education”)
BACKUPS = Path(“.local-agent”) / “backups”

MAX_FILE_BYTES = 2_000_000
MAX_URL_LENGTH = 2048

Artifact = tuple[str, str, str]


# ==============================================================================
# 02. GENERAL UTILITIES
# ==============================================================================

def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def build_timestamp() -> str:
    return now_utc().isoformat(timespec=“seconds”)


def backup_stamp() -> str:
    return now_utc().strftime(“%Y%m%dT%H%M%SZ”)


def dump_json(value: Any) -> str:
    return json.dumps(
        value,
        indent=2,
        ensure_ascii=False,
        allow_nan=False,
    ) + “\n”


def digest(value: str) -> str:
    return hashlib.sha256(
        value.encode(“utf-8”)
    ).hexdigest()


def byte_size(value: str) -> int:
    return len(value.encode(“utf-8”))


def safe_path(value: str) -> Path:
    “””Accept only safe repository-relative paths.”””
    if not isinstance(value, str) or not value:
        raise ValueError(“Output path must be a non-empty string.”)

    if “\x00” in value:
        raise ValueError(“Null bytes are not permitted in paths.”)

    path = Path(value)

    if path.is_absolute():
        raise ValueError(f”Absolute output path is forbidden: {value}”)

    if “..” in path.parts:
        raise ValueError(f”Path traversal is forbidden: {value}”)

    if not path.parts:
        raise ValueError(f”Invalid output path: {value}”)

    if any(part in {“”, “.”, “..”} for part in path.parts):
        raise ValueError(f”Invalid output path: {value}”)

    return path


def validate_site_url(value: str) -> str:
    “””Validate a public HTTP or HTTPS origin.”””
    if not value or len(value) > MAX_URL_LENGTH:
        raise ValueError(“Site URL is empty or too long.”)

    if any(ord(char) < 32 for char in value):
        raise ValueError(“Site URL contains control characters.”)

    try:
        parsed = urlsplit(value)
        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError(f”Invalid site URL: {exc}”) from exc

    if parsed.scheme.lower() not in {“http”, “https”}:
        raise ValueError(“Site URL must use HTTP or HTTPS.”)

    if not parsed.netloc or not hostname:
        raise ValueError(“Site URL must contain a hostname.”)

    if parsed.username is not None or parsed.password is not None:
        raise ValueError(“Credentials are not permitted in the site URL.”)

    if parsed.query or parsed.fragment:
        raise ValueError(“Site URL cannot contain a query or fragment.”)

    if parsed.path not in {“”, “/“}:
        raise ValueError(“Site URL must be an origin without a path.”)

    if any(char.isspace() for char in hostname):
        raise ValueError(“Invalid whitespace in hostname.”)

    if port is not None and not 1 <= port <= 65535:
        raise ValueError(“Invalid site URL port.”)

    return value.rstrip(“/“)


def resolve_root(value: Path) -> Path:
    root = value.resolve(strict=True)

    if not root.is_dir():
        raise ValueError(f”Repository root is not a directory: {root}”)

    return root


# ==============================================================================
# 03. PATH SAFETY
# ==============================================================================

def checked_path(root: Path, relative: Path) -> Path:
    “””
    Resolve a repository-relative path while rejecting symlink components.

    This is a defensive check, not a substitute for filesystem isolation
    against a concurrently malicious process changing directories.
    “””
    relative = safe_path(relative.as_posix())
    current = root

    for part in relative.parts:
        current = current / part

        if current.is_symlink():
            raise ValueError(
                f”Symlinked output path is forbidden: {relative}”
            )

    try:
        current.resolve(strict=False).relative_to(root)
    except ValueError as exc:
        raise ValueError(
            f”Output path escapes repository root: {relative}”
        ) from exc

    return current


def ensure_parent(root: Path, relative: Path) -> Path:
    target = checked_path(root, relative)
    parent = target.parent

    missing: list[Path] = []
    current = parent

    while not current.exists():
        missing.append(current)
        current = current.parent

    if current.is_symlink() or not current.is_dir():
        raise ValueError(f”Unsafe parent directory: {current}”)

    for directory in reversed(missing):
        directory.mkdir()

        if directory.is_symlink() or not directory.is_dir():
            raise ValueError(
                f”Unsafe directory encountered: {directory}”
            )

    return checked_path(root, relative)


def require_regular_file(path: Path, label: str) -> None:
    if path.is_symlink():
        raise ValueError(f”Symlink file is not permitted: {label}”)

    if not path.is_file():
        raise ValueError(f”Expected a regular file: {label}”)


# ==============================================================================
# 04. EDUCATION PAGES
# ==============================================================================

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
        “intro”: “Clear information for every step of your education journey.”,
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
                “details directly with the institution and regulator.”,
            ),
        ],
    },
    {
        “file”: “university.html”,
        “title”: “University Guide”,
        “headline”: “University guide<br>and planning resources”,
        “eyebrow”: “UNIVERSITY GUIDE”,
        “description”: “A university planning guide from MedOrbits.”,
        “intro”: (
            “Use this guide to organize your research “
            “and compare study options.”
        ),
        “sections”: [
            (
                “Verify official information”,
                “Institution status, program availability, fees, and “
                “admission rules can change. Check the institution’s “
                “official website and applicable regulator.”,
            ),
        ],
    },
    {
        “file”: “colleges.html”,
        “title”: “Colleges”,
        “headline”: “Discover colleges<br>and study options”,
        “eyebrow”: “COLLEGE DIRECTORY”,
        “description”: (
            “Explore college information and compare possible “
            “study destinations.”
        ),
        “intro”: (
            “Build a shortlist using course fit, location, facilities, “
            “fees, and verified admission information.”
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
            “Explore academic and professional courses “
            “across education pathways.”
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
            “Plan applications, counselling, documents, “
            “and admission milestones.”
        ),
        “intro”: (
            “A practical overview of the steps commonly involved “
            “in applying to an institution.”
        ),
        “sections”: [
            (
                “Prepare in advance”,
                “Track application windows, eligibility criteria, “
                “entrance requirements, counselling notices, “
                “document verification, fee payment, and reporting.”,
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
                “Rely on the current official bulletin and authority.”,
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
            “Review entrance examination planning “
            “and preparation resources.”
        ),
        “intro”: (
            “Organize examination dates, eligibility, syllabus, “
            “application steps, and preparation milestones.”
        ),
        “sections”: [
            (
                “Follow the current bulletin”,
                “Exam dates, syllabus, eligibility, fees, and application “
                “procedures can change each year. Confirm details “
                “from the official examination authority.”,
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
            “Identify potential funding sources “
            “and prepare supporting documents early.”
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
            “Explore the key considerations “
            “for international education planning.”
        ),
        “intro”: (
            “Compare destinations, institutions, costs, “
            “entry requirements, and student support.”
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
            “Prepare a checklist of common education “
            “and admission documents.”
        ),
        “intro”: (
            “Document requirements vary by course, institution, “
            “category, and admission authority.”
        ),
        “sections”: [
            (
                “Common document groups”,
                “Academic records, identity and address proof, entrance “
                “examination records, photographs, applicable category “
                “or domicile certificates, and payment receipts.”,
            ),
        ],
    },
]


# ==============================================================================
# 05. STARTER DATA
# ==============================================================================

COURSES = [
    {
        “id”: “course-mbbs”,
        “name”: “MBBS”,
        “category”: “Medical”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Medicine and Bachelor of Surgery.”,
        “eligibility_note”: “Confirm current eligibility and admission rules from official sources.”,
        “duration_note”: “Confirm the current approved course and internship structure.”,
    },
    {
        “id”: “course-bds”,
        “name”: “BDS”,
        “category”: “Dental”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Dental Surgery.”,
        “eligibility_note”: “Confirm current eligibility and entrance requirements from official sources.”,
        “duration_note”: “Confirm the current approved academic and internship structure.”,
    },
    {
        “id”: “course-bams”,
        “name”: “BAMS”,
        “category”: “Ayush”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Ayurvedic Medicine and Surgery.”,
        “eligibility_note”: “Confirm current eligibility and counselling requirements.”,
        “duration_note”: “Refer to the current regulator-approved course structure.”,
    },
    {
        “id”: “course-bhms”,
        “name”: “BHMS”,
        “category”: “Ayush”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Homeopathic Medicine and Surgery.”,
        “eligibility_note”: “Confirm current eligibility and counselling requirements.”,
        “duration_note”: “Refer to the current regulator-approved course structure.”,
    },
    {
        “id”: “course-bpt”,
        “name”: “BPT”,
        “category”: “Allied Health”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Physiotherapy.”,
        “eligibility_note”: “Requirements vary by institution and applicable rules.”,
        “duration_note”: “Check the institution’s current program structure.”,
    },
    {
        “id”: “course-bsc-nursing”,
        “name”: “B.Sc. Nursing”,
        “category”: “Nursing”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Science in Nursing.”,
        “eligibility_note”: “Check current subject, age, entrance, and institution requirements.”,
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
            “Placeholder only. Replace with verified institution “
            “data and official source references.”
        ),
    },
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
            “Yes. Eligibility, fees, dates, seat availability, and “
            “procedures may change. Confirm the current official notification.”
        ),
    },
]


# ==============================================================================
# 06. CSS
# ==============================================================================

def css() -> str:
    return r’’’/* MedOrbits Education — premium responsive design */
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
‘’’


# ==============================================================================
# 07. JAVASCRIPT
# ==============================================================================

def javascript() -> str:
    return r’’’/* MedOrbits Education — navigation and catalog search */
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
        const match = !query ||
          (card.textContent || “”)
            .toLocaleLowerCase()
            .includes(query);

        card.hidden = !match;

        if (match) {
          visible += 1;
        }
      }

      if (empty) {
        empty.hidden = visible !== 0;
      }
    };

    input.addEventListener(“input”, update);
    update();
  }
})();
‘’’


# ==============================================================================
# 08. JSON SCHEMAS
# ==============================================================================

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
                ],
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


# ==============================================================================
# 09. XML AND README
# ==============================================================================

def sitemap(site_url: str) -> str:
    root = ET.Element(
        “urlset”,
        xmlns=“http://www.sitemaps.org/schemas/sitemap/0.9”,
    )

    for page in PAGES:
        node = ET.SubElement(root, “url”)
        ET.SubElement(node, “loc”).text = (
            f’{site_url}/education/{page[“file”]}’
        )

    ET.indent(root, space=“  “)

    return (
        ‘<?xml version=“1.0” encoding=“UTF-8”?>\n’
        + ET.tostring(root, encoding=“unicode”)
        + “\n”
    )


def readme(site_url: str) -> str:
    return f’’’# MedOrbits Education

Static education pages and starter catalogs generated by
`tools/build_education_repository.py`.

## Contents

- HTML pages for universities, colleges, courses, admissions,
  medical admissions, exams, scholarships, study abroad, and documents.
- Shared responsive CSS.
- Accessible navigation and client-side catalog search.
- JSON catalogs under `data/`.
- JSON Schemas under `schemas/`.
- `sitemap.xml`.
- `build-manifest.json`.
- `build-report.json`.

## Configuration

Public site: {site_url}
Education path: `/education/`

## Data quality

The university catalog includes a placeholder record only.
Replace it with verified institution data before publication.

Store official source references in your data-management workflow
and update `last_verified` accurately.

Admission eligibility, dates, seat availability, fees, recognition,
and counselling rules can change. Verify current official notifications.

## Commands

```bash
python tools/build_education_repository.py —dry-run
python tools/build_education_repository.py
python tools/build_education_repository.py —validate
python tools/build_education_repository.py —force
```

`—force` backs up overwritten files under `.local-agent/backups/`.

## Scope

This builder creates static pages and catalogs.

It does not implement student login, registration, payments,
live admission feeds, a live university API, or real-time notifications.
Those require separately designed backend services.
‘’’


# ==============================================================================
# 10. ARTIFACT GENERATION
# ==============================================================================

def build_base(site_url: str) -> list[Artifact]:
    result: list[Artifact] = []

    for page in PAGES:
        result.append((
            str(EDU / page[“file”]),
            render_page(page, site_url),
            “html”,
        ))

    result.extend([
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
            dump_json({
                “name”: “MedOrbits Education”,
                “version”: VERSION,
                “site_url”: site_url,
                “base_path”: “/education/“,
                “language”: “en”,
                “generated_by”: (
                    “tools/build_education_repository.py”
                ),
                “features”: {
                    “static_catalogs”: True,
                    “client_side_search”: True,
                    “live_admission_data”: False,
                    “student_authentication”: False,
                    “payment_processing”: False,
                },
            }),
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
                f”Sitemap: {site_url}/education/sitemap.xml\n”
            ),
            “text”,
        ),
    ])

    return result


def build(
    site_url: str,
    generated_at: str | None = None,
) -> list[Artifact]:
    “””
    Build the complete artifact list using one shared timestamp.

    The manifest includes all generated files except itself.
    Its own hash cannot be included without creating a circular digest.
    “””
    timestamp = generated_at or build_timestamp()

    result = build_base(site_url)

    report = {
        “builder”: “MedOrbits Education Repository Builder”,
        “builder_version”: VERSION,
        “generated_at”: timestamp,
        “artifact_count”: len(result) + 2,
        “status”: “generated”,
        “notes”: [
            “Catalog records are starter data and must be verified.”,
            “The university catalog contains a placeholder record.”,
            “No live admissions integration is created.”,
            “No authentication or payment integration is created.”,
            “The manifest does not include its own hash.”,
        ],
    }

    report_content = dump_json(report)

    result.append((
        str(EDU / “build-report.json”),
        report_content,
        “json”,
    ))

    manifest = {
        “builder”: “MedOrbits Education Repository Builder”,
        “builder_version”: VERSION,
        “generated_at”: timestamp,
        “site_url”: site_url,
        “files”: [
            {
                “path”: path,
                “kind”: kind,
                “sha256”: digest(content),
                “bytes”: byte_size(content),
            }
            for path, content, kind in result
        ],
        “manifest_policy”: (
            “The manifest intentionally excludes its own hash.”
        ),
    }

    result.append((
        str(EDU / “build-manifest.json”),
        dump_json(manifest),
        “json”,
    ))

    return result


# ==============================================================================
# 11. VALIDATION
# ==============================================================================

def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f”Duplicate JSON key: {key}”)
        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    raise ValueError(f”Invalid JSON constant: {value}”)


def validate_json(content: str) -> None:
    json.loads(
        content,
        object_pairs_hook=reject_duplicate_json_keys,
        parse_constant=reject_json_constant,
    )


def validate_content(
    relative: str,
    content: str,
    kind: str,
) -> list[str]:
    errors: list[str] = []

    if byte_size(content) > MAX_FILE_BYTES:
        errors.append(f”File exceeds size limit: {relative}”)

    if not content.endswith(“\n”):
        errors.append(f”Missing final newline: {relative}”)

    if “\r” in content:
        errors.append(f”Unexpected CR line ending: {relative}”)

    if kind == “json”:
        try:
            validate_json(content)
        except (json.JSONDecodeError, ValueError) as exc:
            errors.append(f”Invalid JSON in {relative}: {exc}”)

    elif kind == “xml”:
        try:
            ET.fromstring(content)
        except ET.ParseError as exc:
            errors.append(f”Invalid XML in {relative}: {exc}”)

    elif kind == “html”:
        lowered = content.lower()

        required = [
            (“<!doctype html>”, “doctype”),
            (‘name=“description”’, “meta description”),
            (‘name=“robots” content=“index, follow”’, “robots directive”),
            (“<title>”, “title”),
            (“<h1”, “H1”),
            (‘id=“main-content”’, “main content landmark”),
        ]

        for token, label in required:
            if token not in lowered:
                errors.append(f”Missing {label}: {relative}”)

    return errors


def read_existing_timestamp(root: Path) -> str:
    “””
    Read the previous report timestamp so validation can recreate
    the same timestamp-dependent manifest and report.
    “””
    relative = EDU / “build-report.json”
    path = checked_path(root, relative)

    if not path.exists():
        raise ValueError(
            “Cannot validate: education/build-report.json is missing. “
            “Run the builder first.”
        )

    require_regular_file(path, relative.as_posix())

    if path.stat().st_size > MAX_FILE_BYTES:
        raise ValueError(“Existing build report exceeds the size limit.”)

    content = path.read_text(encoding=“utf-8”)
    validate_json(content)

    report = json.loads(content)
    timestamp = report.get(“generated_at”)

    if not isinstance(timestamp, str) or not timestamp:
        raise ValueError(
            “Build report has no valid generated_at timestamp.”
        )

    try:
        parsed = datetime.fromisoformat(timestamp)
    except ValueError as exc:
        raise ValueError(
            “Build report generated_at is not a valid ISO timestamp.”
        ) from exc

    if parsed.tzinfo is None:
        raise ValueError(“Build report timestamp must include a timezone.”)

    return timestamp


def validate(
    root: Path,
    artifacts: list[Artifact],
) -> list[str]:
    errors: list[str] = []

    for relative, expected, kind in artifacts:
        try:
            rel = safe_path(relative)
            target = checked_path(root, rel)

            if not target.exists():
                errors.append(f”Missing generated file: {relative}”)
                continue

            require_regular_file(target, relative)

            if target.stat().st_size > MAX_FILE_BYTES:
                errors.append(
                    f”File exceeds {MAX_FILE_BYTES} bytes: {relative}”
                )
                continue

            actual = target.read_text(encoding=“utf-8”)

            errors.extend(
                validate_content(relative, actual, kind)
            )

            if actual != expected:
                errors.append(
                    f”Generated content mismatch: {relative}”
                )

        except (OSError, UnicodeError, ValueError) as exc:
            errors.append(f”Cannot validate {relative}: {exc}”)

    return errors


# ==============================================================================
# 12. ATOMIC WRITES AND BACKUPS
# ==============================================================================

def atomic_write(target: Path, content: str) -> None:
    “””Write safely to a temporary file and atomically replace the target.”””
    fd = -1
    temporary: Path | None = None

    try:
        fd, temp_name = tempfile.mkstemp(
            prefix=f”.{target.name}.”,
            suffix=“.tmp”,
            dir=str(target.parent),
        )

        temporary = Path(temp_name)

        with os.fdopen(
            fd,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as handle:
            fd = -1
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        if temporary.is_symlink():
            raise ValueError(“Temporary file unexpectedly became a symlink.”)

        os.replace(temporary, target)
        temporary = None

    finally:
        if fd >= 0:
            os.close(fd)

        if temporary is not None:
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                pass


def backup_file(
    root: Path,
    source: Path,
    relative: Path,
    backup_root: Path,
) -> Path:
    backup_relative = backup_root / relative
    destination = ensure_parent(root, backup_relative)

    require_regular_file(source, relative.as_posix())

    if destination.exists():
        raise FileExistsError(
            f”Backup already exists: {destination}”
        )

    shutil.copy2(source, destination)

    return destination


def write_files(
    root: Path,
    artifacts: list[Artifact],
    force: bool,
    dry_run: bool,
) -> tuple[int, int]:
    created = 0
    skipped = 0

    backup_root = (
        BACKUPS
        / f”{backup_stamp()}-{secrets.token_hex(4)}”
    )

    for relative, content, _kind in artifacts:
        rel = safe_path(relative)
        target = checked_path(root, rel)

        if target.exists():
            require_regular_file(target, relative)

            if not force:
                print(
                    f”SKIP   {relative} “
                    “(exists; use —force to replace)”
                )
                skipped += 1
                continue

            backup_relative = backup_root / rel

            print(
                f”BACKUP {relative} -> “
                f”{backup_relative.as_posix()}”
            )

            if not dry_run:
                saved = backup_file(
                    root,
                    target,
                    rel,
                    backup_root,
                )
                print(
                    f”       Backup created: “
                    f”{saved.relative_to(root).as_posix()}”
                )

        print(f”WRITE  {relative}”)

        if not dry_run:
            target = ensure_parent(root, rel)

            if target.exists():
                require_regular_file(target, relative)

            atomic_write(target, content)

        created += 1

    return created, skipped


# ==============================================================================
# 13. COMMAND-LINE ARGUMENTS
# ==============================================================================

def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Build the MedOrbits static education section.”
        )
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=None,
        help=(
            “Repository root. Defaults to the parent of this “
            “script’s tools directory.”
        ),
    )

    parser.add_argument(
        “—site-url”,
        default=DEFAULT_SITE_URL,
        help=f”Canonical public site origin (default: {DEFAULT_SITE_URL}).”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Print planned operations without writing files.”,
    )

    parser.add_argument(
        “—validate”,
        action=“store_true”,
        help=“Validate existing files without writing.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up and replace existing generated files.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args(argv)

    if args.validate and (args.force or args.dry_run):
        parser.error(“—validate cannot be combined with —force or —dry-run”)

    if args.force and args.dry_run:
        parser.error(“—force cannot be combined with —dry-run”)

    return args


# ==============================================================================
# 14. MAIN
# ==============================================================================

def main(argv: list[str] | None = None) -> int:
    args = parse_args(
        argv if argv is not None else sys.argv[1:]
    )

    try:
        site_url = validate_site_url(args.site_url)

        if args.root is not None:
            root = resolve_root(args.root)
        else:
            root = resolve_root(
                Path(__file__).resolve().parent.parent
            )

        if args.validate:
            timestamp = read_existing_timestamp(root)
            artifacts = build(site_url, generated_at=timestamp)

            errors = validate(root, artifacts)

            if errors:
                print(“\nVALIDATION FAILED”)

                for error in errors:
                    print(f”  - {error}”)

                print(f”\nTotal errors: {len(errors)}”)
                return 1

            print(
                f”VALIDATION PASSED: “
                f”{len(artifacts)} generated files checked.”
            )
            return 0

        artifacts = build(site_url)

        print(“=“ * 68)
        print(f”MEDORBITS EDUCATION BUILDER v{VERSION}”)
        print(“=“ * 68)
        print(f”Repository root : {root}”)
        print(f”Public site     : {site_url}”)
        print(f”Artifacts       : {len(artifacts)}”)
        print(f”Mode            : {‘DRY RUN’ if args.dry_run else ‘WRITE’}”)
        print()

        created, skipped = write_files(
            root=root,
            artifacts=artifacts,
            force=args.force,
            dry_run=args.dry_run,
        )

        print()
        print(“=“ * 68)
        print(f”Planned/written : {created}”)
        print(f”Skipped         : {skipped}”)
        print(f”Total           : {len(artifacts)}”)
        print(“=“ * 68)

        if args.dry_run:
            print(“Dry run complete. No files were intentionally changed.”)
        else:
            print(“Build complete.”)
            print(
                “Run —validate to check generated files “
                “against the build manifest and expected content.”
            )

        return 0

    except (OSError, ValueError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
