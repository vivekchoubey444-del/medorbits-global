#!/usr/bin/env python3
# ===============================================================================
# MedOrbits Education Repository Builder
# ===============================================================================
#
# File       : tools/build_education_repository.py
# Version    : 3.0.0
# Python     : 3.10+
# Dependencies: Python standard library only
#
# PURPOSE
#     Build and synchronize the MedOrbits Education repository section.
#
# WORKFLOW
#     1. Read existing generated files.
#     2. Compare them with the current Python string templates.
#     3. Skip unchanged files.
#     4. Back up outdated files.
#     5. Regenerate missing or outdated files.
#     6. Validate generated content.
#     7. Write a build manifest and report.
#
# USAGE
#     python tools/build_education_repository.py
#     python tools/build_education_repository.py —dry-run
#     python tools/build_education_repository.py —validate
#     python tools/build_education_repository.py —root .
#     python tools/build_education_repository.py —site-url https://medorbits.in
#     python tools/build_education_repository.py —force
#     python tools/build_education_repository.py —version
#
# SAFETY
#     - Writes only inside the selected repository root.
#     - Rejects symlinked output paths.
#     - Rejects path traversal.
#     - Reads existing generated files before changing them.
#     - Automatically backs up replaced files.
#     - Uses temporary files and atomic replacement.
#     - Does not install dependencies.
#     - Does not download external resources.
#     - Does not execute generated code.
#     - Does not run SQL or deploy.
#     - Does not modify Git state.
#
# IMPORTANT
#     This builder owns the files listed in its artifact manifest.
#     Manual changes to those files may be replaced during synchronization.
#     Their previous contents are backed up before replacement.
# ===============================================================================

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


# =============================================================================
# 01. CONFIGURATION
# =============================================================================

VERSION = “3.0.0”

DEFAULT_SITE_URL = “https://medorbits.in”

EDU = Path(“education”)
BACKUPS = Path(“.local-agent”) / “backups”

MAX_FILE_BYTES = 2_000_000
MAX_URL_LENGTH = 2048

Artifact = tuple[str, str, str]


# =============================================================================
# 02. GENERAL UTILITIES
# =============================================================================

def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def build_timestamp() -> str:
    return now_utc().isoformat(timespec=“seconds”)


def backup_stamp() -> str:
    return now_utc().strftime(“%Y%m%dT%H%M%SZ”)


def dump_json(value: Any) -> str:
    return (
        json.dumps(
            value,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        )
        + “\n”
    )


def digest(value: str) -> str:
    return hashlib.sha256(
        value.encode(“utf-8”)
    ).hexdigest()


def digest_file(path: Path) -> str:
    hasher = hashlib.sha256()

    with path.open(“rb”) as handle:
        for chunk in iter(lambda: handle.read(65536), b””):
            hasher.update(chunk)

    return hasher.hexdigest()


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
        raise ValueError(
            f”Absolute output path is forbidden: {value}”
        )

    if “..” in path.parts:
        raise ValueError(
            f”Path traversal is forbidden: {value}”
        )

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
        raise ValueError(
            “Site URL contains control characters.”
        )

    try:
        parsed = urlsplit(value)
        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError(
            f”Invalid site URL: {exc}”
        ) from exc

    if parsed.scheme.lower() not in {“http”, “https”}:
        raise ValueError(
            “Site URL must use HTTP or HTTPS.”
        )

    if not parsed.netloc or not hostname:
        raise ValueError(
            “Site URL must contain a hostname.”
        )

    if parsed.username is not None or parsed.password is not None:
        raise ValueError(
            “Credentials are not permitted in the site URL.”
        )

    if parsed.query or parsed.fragment:
        raise ValueError(
            “Site URL cannot contain a query or fragment.”
        )

    if parsed.path not in {“”, “/“}:
        raise ValueError(
            “Site URL must be an origin without a path.”
        )

    if any(char.isspace() for char in hostname):
        raise ValueError(
            “Invalid whitespace in hostname.”
        )

    if port is not None and not 1 <= port <= 65535:
        raise ValueError(“Invalid site URL port.”)

    return value.rstrip(“/“)


def resolve_root(value: Path) -> Path:
    root = value.resolve(strict=True)

    if not root.is_dir():
        raise ValueError(
            f”Repository root is not a directory: {root}”
        )

    return root


def read_text_file(path: Path) -> str:
    “””Read an existing UTF-8 file with a size limit.”””

    if path.is_symlink():
        raise ValueError(
            f”Refusing to read symlink: {path}”
        )

    if not path.is_file():
        raise ValueError(
            f”Expected a regular file: {path}”
        )

    size = path.stat().st_size

    if size > MAX_FILE_BYTES:
        raise ValueError(
            f”Existing file exceeds size limit: {path}”
        )

    return path.read_text(encoding=“utf-8”)


# =============================================================================
# 03. PATH SAFETY
# =============================================================================

def checked_path(root: Path, relative: Path) -> Path:
    “””
    Resolve a repository-relative path while rejecting symlink components.

    This is defensive validation. It is not a substitute for filesystem
    isolation against a concurrently malicious process.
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
        raise ValueError(
            f”Unsafe parent directory: {current}”
        )

    for directory in reversed(missing):
        directory.mkdir()

        if directory.is_symlink() or not directory.is_dir():
            raise ValueError(
                f”Unsafe directory encountered: {directory}”
            )

    return checked_path(root, relative)


def require_regular_file(path: Path, label: str) -> None:
    if path.is_symlink():
        raise ValueError(
            f”Symlink file is not permitted: {label}”
        )

    if not path.is_file():
        raise ValueError(
            f”Expected a regular file: {label}”
        )


# =============================================================================
# 04. EDUCATION PAGE DEFINITIONS
# =============================================================================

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
                “Compare institutions, understand course options, “
                “and plan your next academic step using structured “
                “education resources.”,
            ),
            (
                “Plan with better information”,
                “Review admission processes, entrance examinations, “
                “scholarships, and document requirements before applying.”,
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


# =============================================================================
# 05. STARTER DATA
# =============================================================================

COURSES = [
    {
        “id”: “course-mbbs”,
        “name”: “MBBS”,
        “category”: “Medical”,
        “level”: “Undergraduate”,
        “description”: (
            “Bachelor of Medicine and Bachelor of Surgery.”
        ),
        “eligibility_note”: (
            “Confirm current eligibility and admission rules “
            “from official sources.”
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
        “description”: (
            “Bachelor of Ayurvedic Medicine and Surgery.”
        ),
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
        “description”: (
            “Bachelor of Homeopathic Medicine and Surgery.”
        ),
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
        “duration_note”: (
            “Check the institution’s current program structure.”
        ),
    },
    {
        “id”: “course-bsc-nursing”,
        “name”: “B.Sc. Nursing”,
        “category”: “Nursing”,
        “level”: “Undergraduate”,
        “description”: “Bachelor of Science in Nursing.”,
        “eligibility_note”: (
            “Check current subject, age, entrance, “
            “and institution requirements.”
        ),
        “duration_note”: (
            “Check the current approved program structure.”
        ),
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
        “description”: (
            “Medicine and clinical education pathways.”
        ),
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
        “description”: (
            “Nursing education and professional pathways.”
        ),
    },
    {
        “id”: “allied-health”,
        “name”: “Allied Health”,
        “description”: (
            “Allied health and rehabilitation pathways.”
        ),
    },
    {
        “id”: “general”,
        “name”: “General Education”,
        “description”: (
            “Other academic and professional pathways.”
        ),
    },
]


FAQS = [
    {
        “question”: “Where should I verify admission eligibility?”,
        “answer”: (
            “Use the current official admission bulletin, “
            “counselling authority, institution, and applicable regulator.”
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


# =============================================================================
# 06. CSS STRING TEMPLATE
# =============================================================================

def css() -> str:
    return r”””/* MedOrbits Education - premium responsive design */

:root {
  color-scheme: light;
  —ink: #26354a;
  —muted: #627187;
  —navy: #183b63;
  —blue: #2867a5;
  —border: rgba(38,53,74,.13);
  —radius: 22px;
  —width: 1160px;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system,
    BlinkMacSystemFont, “Segoe UI”, sans-serif;
}

* {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
}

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

a {
  color: var(—blue);
  text-underline-offset: .18em;
}

a:hover {
  color: var(—navy);
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 1rem;
  z-index: 1000;
  background: #f4eee5;
  padding: .7rem 1rem;
}

.skip-link:focus {
  left: 1rem;
}

.site-header {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(239,243,245,.92);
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

.nav-links a[aria-current=“page”] {
  color: var(—blue);
}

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

.button:hover {
  color: #fff;
  background: var(—blue);
}

.button.secondary {
  background: rgba(255,255,255,.48);
  color: var(—navy);
  border-color: var(—border);
}

.section {
  padding: 2.5rem 0 4rem;
}

.section-heading {
  margin-bottom: 1.35rem;
}

.section-heading h2 {
  margin: 0;
  color: var(—navy);
  font-size: clamp(1.7rem,3vw,2.5rem);
  letter-spacing: -.035em;
}

.section-heading p {
  margin: .35rem 0 0;
  color: var(—muted);
}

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

.card h3 {
  margin: 0 0 .45rem;
  color: var(—navy);
  font-size: 1.15rem;
}

.card p {
  margin: 0;
  color: var(—muted);
}

.card a {
  display: inline-block;
  margin-top: .8rem;
  font-weight: 750;
}

.tone-sand {
  background: linear-gradient(
    145deg,
    rgba(242,232,216,.95),
    rgba(255,255,255,.55)
  );
}

.tone-sage {
  background: linear-gradient(
    145deg,
    rgba(227,236,229,.95),
    rgba(255,255,255,.55)
  );
}

.tone-lavender {
  background: linear-gradient(
    145deg,
    rgba(233,229,242,.95),
    rgba(255,255,255,.55)
  );
}

.tone-blue {
  background: linear-gradient(
    145deg,
    rgba(220,234,245,.95),
    rgba(255,255,255,.55)
  );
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

.site-footer a {
  color: #d7e8f8;
}

.site-footer p {
  color: #c0cfdd;
}

.footer-title {
  color: #fff;
  font-weight: 800;
}

.small-print {
  font-size: .82rem;
  color: #bdcbd8;
  border-top: 1px solid rgba(255,255,255,.16);
  margin-top: 1.5rem;
  padding-top: 1rem;
}

.empty-state {
  padding: 1.2rem;
  color: var(—muted);
}

[hidden] {
  display: none !important;
}

@media(max-width:850px) {
  .card-grid {
    grid-template-columns: repeat(2,minmax(0,1fr));
  }

  .footer-grid {
    grid-template-columns: 1fr 1fr;
  }
}

@media(max-width:640px) {
  .menu-toggle {
    display: inline-flex;
  }

  .nav-wrap {
    flex-wrap: wrap;
  }

  .nav-links {
    display: none;
    width: 100%;
    flex-direction: column;
    align-items: flex-start;
    padding: .6rem 0;
  }

  .nav-links.is-open {
    display: flex;
  }

  .card-grid,
  .footer-grid {
    grid-template-columns: 1fr;
  }

  .hero {
    padding-top: 3.2rem;
  }

  .container {
    width: min(calc(100% - 1.4rem),var(—width));
  }
}

@media(prefers-reduced-motion:no-preference) {
  .hero h1 {
    animation: rise-in .7s ease both;
  }

  .card {
    transition: transform .2s ease,box-shadow .2s ease;
  }

  .card:hover {
    transform: translateY(-4px);
    box-shadow: 0 22px 52px rgba(36,57,82,.14);
  }

  @keyframes rise-in {
    from {
      opacity: 0;
      transform: translateY(14px);
    }

    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
}
“””


# =============================================================================
# 07. JAVASCRIPT STRING TEMPLATE
# =============================================================================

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

      menuButton.setAttribute(
        “aria-expanded”,
        String(!expanded)
      );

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
“””


# =============================================================================
# 08. JSON SCHEMAS
# =============================================================================

def university_schema() -> dict[str, Any]:
    return {
        “$schema”: (
            “https://json-schema.org/draft/2020-12/schema”
        ),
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
            “id”: {
                “type”: “string”,
                “minLength”: 1,
            },
            “name”: {
                “type”: “string”,
                “minLength”: 1,
            },
            “country”: {
                “type”: “string”,
                “minLength”: 1,
            },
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
        “$schema”: (
            “https://json-schema.org/draft/2020-12/schema”
        ),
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
            “id”: {
                “type”: “string”,
                “minLength”: 1,
            },
            “name”: {
                “type”: “string”,
                “minLength”: 1,
            },
            “category”: {
                “type”: “string”,
                “minLength”: 1,
            },
            “level”: {
                “type”: “string”,
                “minLength”: 1,
            },
            “description”: {“type”: “string”},
            “eligibility_note”: {“type”: “string”},
            “duration_note”: {“type”: “string”},
        },
        “additionalProperties”: False,
    }


# =============================================================================
# 09. HTML PAGE RENDERING
# =============================================================================

NAV_ITEMS = [
    (“index.html”, “Overview”),
    (“universities.html”, “Universities”),
    (“colleges.html”, “Colleges”),
    (“courses.html”, “Courses”),
    (“admissions.html”, “Admissions”),
    (“medical-admissions.html”, “Medical”),
    (“entrance-exams.html”, “Exams”),
    (“scholarships.html”, “Scholarships”),
    (“study-abroad.html”, “Study Abroad”),
    (“documents.html”, “Documents”),
]


def render_navigation(current_file: str) -> str:
    links = []

    for filename, label in NAV_ITEMS:
        current = (
            ‘ aria-current=“page”’
            if filename == current_file
            else “”
        )

        links.append(
            f’<a href=“{escape(filename)}”{current}>’
            f’{escape(label)}</a>’
        )

    return “\n”.join(links)


def render_sections(page: dict[str, Any]) -> str:
    sections = page.get(“sections”, [])
    cards = []

    tones = [
        “tone-sand”,
        “tone-sage”,
        “tone-lavender”,
        “tone-blue”,
    ]

    for index, (heading, description) in enumerate(sections):
        tone = tones[index % len(tones)]

        cards.append(
            f”””
            <article class=“card {tone}”>
              <h3>{escape(heading)}</h3>
              <p>{escape(description)}</p>
            </article>
            “””
        )

    return “\n”.join(cards)


def render_page(
    page: dict[str, Any],
    site_url: str,
) -> str:
    “””Render a complete, accessible education HTML page.”””

    title = escape(page[“title”])
    description = escape(page[“description”])
    eyebrow = escape(page[“eyebrow”])
    intro = escape(page[“intro”])

    # Headline markup is authored in the trusted PAGES configuration.
    headline = page[“headline”]

    filename = page[“file”]
    navigation = render_navigation(filename)
    sections = render_sections(page)

    canonical = (
        f”{site_url}/education/{escape(filename, quote=True)}”
    )

    return f”””<!doctype html>
<html lang=“en”>
<head>
  <meta charset=“utf-8”>
  <meta name=“viewport” content=“width=device-width, initial-scale=1”>

  <title>{title} | MedOrbits Education</title>

  <meta name=“description” content=“{description}”>
  <meta name=“robots” content=“index, follow”>
  <meta name=“theme-color” content=“#183b63”>

  <link rel=“canonical” href=“{canonical}”>
  <link rel=“stylesheet” href=“assets/css/education.css”>

  <meta property=“og:type” content=“website”>
  <meta property=“og:title” content=“{title} | MedOrbits”>
  <meta property=“og:description” content=“{description}”>
  <meta property=“og:url” content=“{canonical}”>
</head>

<body>
  <a class=“skip-link” href=“#main-content”>
    Skip to main content
  </a>

  <header class=“site-header”>
    <div class=“nav-wrap”>
      <a class=“brand” href=“index.html” aria-label=“MedOrbits Education home”>
        MEDORBITS
        <small>EDUCATION</small>
      </a>

      <button
        class=“menu-toggle”
        type=“button”
        data-menu-toggle
        aria-expanded=“false”
        aria-controls=“primary-navigation”
      >
        Menu
      </button>

      <nav
        class=“nav-links”
        id=“primary-navigation”
        data-primary-nav
        aria-label=“Primary navigation”
      >
        {navigation}
      </nav>
    </div>
  </header>

  <main id=“main-content”>
    <section class=“hero”>
      <div class=“container”>
        <div class=“eyebrow”>{eyebrow}</div>

        <h1>{headline}</h1>

        <p>{description}</p>

        <div class=“hero-actions”>
          <a class=“button” href=“courses.html”>
            Explore courses
          </a>

          <a class=“button secondary” href=“admissions.html”>
            Admission guidance
          </a>
        </div>
      </div>
    </section>

    <section class=“section”>
      <div class=“container”>
        <div class=“section-heading”>
          <h2>{title}</h2>
          <p>{intro}</p>
        </div>

        <div class=“card-grid” data-catalog>
          {sections}
        </div>

        <div class=“notice” style=“margin-top:1.5rem”>
          <strong>Important information</strong>
          <p>
            Admission eligibility, fees, recognition, deadlines,
            seat availability, and counselling procedures may change.
            Always verify current details with the relevant official
            authority or institution.
          </p>
        </div>
      </div>
    </section>
  </main>

  <footer class=“site-footer”>
    <div class=“container”>
      <div class=“footer-grid”>
        <div>
          <div class=“footer-title”>MEDORBITS EDUCATION</div>
          <p>
            Structured education information and admission
            planning resources.
          </p>
        </div>

        <div>
          <div class=“footer-title”>Explore</div>
          <p><a href=“universities.html”>Universities</a></p>
          <p><a href=“colleges.html”>Colleges</a></p>
          <p><a href=“courses.html”>Courses</a></p>
        </div>

        <div>
          <div class=“footer-title”>Planning</div>
          <p><a href=“admissions.html”>Admissions</a></p>
          <p><a href=“documents.html”>Documents</a></p>
          <p><a href=“scholarships.html”>Scholarships</a></p>
        </div>
      </div>

      <div class=“small-print”>
        <p>
          MedOrbits provides education information and guidance.
          Admission decisions are made by the competent authorities
          under applicable rules.
        </p>
        <p>
          &copy; {now_utc().year} MedOrbits. All rights reserved.
        </p>
      </div>
    </div>
  </footer>

  <script src=“assets/js/education.js” defer></script>
</body>
</html>
“””


# =============================================================================
# 10. README AND XML
# =============================================================================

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
    return f”””# MedOrbits Education

Static education pages and starter catalogs generated by
`tools/build_education_repository.py`.

## Contents

- HTML education pages.
- Shared responsive CSS.
- Accessible navigation.
- JSON starter catalogs.
- JSON Schemas.
- XML sitemap.
- Build manifest.
- Build report.

## Configuration

Public site: {site_url}

Education path: `/education/`

## Data quality

The university catalog includes a placeholder record only.

Replace placeholder records with verified institution data
before publication.

Admission eligibility, dates, seat availability, fees,
recognition, and counselling rules can change.

Verify current information through official sources.

## Build commands

```bash
python tools/build_education_repository.py
python tools/build_education_repository.py —dry-run
python tools/build_education_repository.py —validate
python tools/build_education_repository.py —force
```

## Synchronization

The builder reads existing generated files and compares them
with the current templates.

Missing files are created.

Unchanged files are skipped.

Outdated files are backed up and regenerated.

Backups are stored under:

`.local-agent/backups/`

## Scope

This builder creates static pages and catalogs.

It does not implement student login, registration, payments,
live admission feeds, a live university API, or real-time
notifications.

Those require separately designed backend services.
“””


# =============================================================================
# 11. ARTIFACT GENERATION
# =============================================================================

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
    Build all artifacts using one shared timestamp.

    The manifest includes all generated files except itself.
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

    result.append((
        str(EDU / “build-report.json”),
        dump_json(report),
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


# =============================================================================
# 12. VALIDATION
# =============================================================================

def reject_duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON key: {key}”
            )

        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    raise ValueError(
        f”Invalid JSON constant: {value}”
    )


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
        errors.append(
            f”File exceeds size limit: {relative}”
        )

    if not content.endswith(“\n”):
        errors.append(
            f”Missing final newline: {relative}”
        )

    if “\r” in content:
        errors.append(
            f”Unexpected CR line ending: {relative}”
        )

    if kind == “json”:
        try:
            validate_json(content)
        except (json.JSONDecodeError, ValueError) as exc:
            errors.append(
                f”Invalid JSON in {relative}: {exc}”
            )

    elif kind == “xml”:
        try:
            ET.fromstring(content)
        except ET.ParseError as exc:
            errors.append(
                f”Invalid XML in {relative}: {exc}”
            )

    elif kind == “html”:
        lowered = content.lower()

        required = [
            (“<!doctype html>”, “doctype”),
            (‘name=“description”’, “meta description”),
            (
                ‘name=“robots” content=“index, follow”’,
                “robots directive”,
            ),
            (“<title>”, “title”),
            (“<h1”, “H1”),
            (‘id=“main-content”’, “main content landmark”),
        ]

        for token, label in required:
            if token not in lowered:
                errors.append(
                    f”Missing {label}: {relative}”
                )

    return errors


def read_existing_timestamp(root: Path) -> str:
    relative = EDU / “build-report.json”
    path = checked_path(root, relative)

    if not path.exists():
        raise ValueError(
            “Cannot validate: education/build-report.json is missing. “
            “Run the builder first.”
        )

    content = read_text_file(path)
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
        raise ValueError(
            “Build report timestamp must include a timezone.”
        )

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
                errors.append(
                    f”Missing generated file: {relative}”
                )
                continue

            actual = read_text_file(target)

            errors.extend(
                validate_content(relative, actual, kind)
            )

            if actual != expected:
                errors.append(
                    f”Generated content mismatch: {relative}”
                )

        except (OSError, UnicodeError, ValueError) as exc:
            errors.append(
                f”Cannot validate {relative}: {exc}”
            )

    return errors


# =============================================================================
# 13. ATOMIC WRITES AND BACKUPS
# =============================================================================

def atomic_write(
    target: Path,
    content: str,
) -> None:
    “””Write through a temporary file and atomically replace the target.”””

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
            raise ValueError(
                “Temporary file unexpectedly became a symlink.”
            )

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

    require_regular_file(
        source,
        relative.as_posix(),
    )

    if destination.exists():
        raise FileExistsError(
            f”Backup already exists: {destination}”
        )

    shutil.copy2(source, destination)

    return destination


# =============================================================================
# 14. READ / COMPARE / SYNCHRONIZE
# =============================================================================

def synchronize(
    root: Path,
    artifacts: list[Artifact],
    dry_run: bool = False,
    force: bool = False,
) -> dict[str, int]:
    “””
    Read each existing file, compare it with the template, and synchronize.

    Missing files:
        Created.

    Unchanged files:
        Skipped.

    Changed files:
        Backed up, then regenerated.

    Dry-run:
        Reads and compares files but performs no writes.
    “””

    stats = {
        “created”: 0,
        “updated”: 0,
        “unchanged”: 0,
        “backed_up”: 0,
        “errors”: 0,
    }

    backup_root = (
        BACKUPS
        / f”{backup_stamp()}-{secrets.token_hex(4)}”
    )

    print(“\nREAD / COMPARE / SYNCHRONIZE\n”)

    for relative, expected, kind in artifacts:
        rel = safe_path(relative)

        try:
            target = checked_path(root, rel)

            if not target.exists():
                print(f”CREATE  {relative}”)

                if not dry_run:
                    target = ensure_parent(root, rel)
                    atomic_write(target, expected)

                stats[“created”] += 1
                continue

            require_regular_file(
                target,
                relative,
            )

            existing = read_text_file(target)

            # Compare both bytes and expected UTF-8 text.
            unchanged = existing == expected

            if unchanged and not force:
                print(f”CURRENT {relative}”)
                stats[“unchanged”] += 1
                continue

            print(f”UPDATE  {relative}”)

            if dry_run:
                print(
                    “        Dry run: backup and regeneration “
                    “would be performed.”
                )
                stats[“updated”] += 1
                continue

            saved = backup_file(
                root,
                target,
                rel,
                backup_root,
            )

            print(
                f”        BACKUP {saved.relative_to(root).as_posix()}”
            )

            stats[“backed_up”] += 1

            # Recheck immediately before replacing the file.
            target = ensure_parent(root, rel)

            if target.exists():
                require_regular_file(
                    target,
                    relative,
                )

            atomic_write(target, expected)
            stats[“updated”] += 1

        except (OSError, UnicodeError, ValueError) as exc:
            stats[“errors”] += 1
            print(
                f”ERROR   {relative}: {exc}”,
                file=sys.stderr,
            )

    return stats


# =============================================================================
# 15. COMMAND-LINE INTERFACE
# =============================================================================

def parse_args(
    argv: list[str],
) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Build and synchronize the MedOrbits Education section.”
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
        help=(
            “Canonical public site origin.”
        ),
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=(
            “Read and compare files without writing.”
        ),
    )

    parser.add_argument(
        “—validate”,
        action=“store_true”,
        help=(
            “Validate existing generated files without writing.”
        ),
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=(
            “Regenerate every artifact, including unchanged files.”
        ),
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args(argv)

    if args.validate and (
        args.force or args.dry_run
    ):
        parser.error(
            “—validate cannot be combined with —force or —dry-run”
        )

    if args.force and args.dry_run:
        parser.error(
            “—force cannot be combined with —dry-run”
        )

    return args


# =============================================================================
# 16. REPORTING
# =============================================================================

def print_summary(
    stats: dict[str, int],
    total: int,
    dry_run: bool,
) -> None:
    print(“\n” + “=“ * 72)
    print(“MEDORBITS EDUCATION BUILD SUMMARY”)
    print(“=“ * 72)

    print(f”Total artifacts : {total}”)
    print(f”Created         : {stats[‘created’]}”)
    print(f”Updated         : {stats[‘updated’]}”)
    print(f”Unchanged       : {stats[‘unchanged’]}”)
    print(f”Backed up       : {stats[‘backed_up’]}”)
    print(f”Errors          : {stats[‘errors’]}”)

    print(“=“ * 72)

    if dry_run:
        print(
            “DRY RUN COMPLETE - no files were intentionally changed.”
        )
    elif stats[“errors”]:
        print(
            “BUILD COMPLETED WITH ERRORS.”
        )
    else:
        print(
            “BUILD AND SYNCHRONIZATION COMPLETED.”
        )


# =============================================================================
# 17. MAIN
# =============================================================================

def main(
    argv: list[str] | None = None,
) -> int:
    args = parse_args(
        argv if argv is not None else sys.argv[1:]
    )

    try:
        site_url = validate_site_url(
            args.site_url
        )

        if args.root is not None:
            root = resolve_root(args.root)
        else:
            root = resolve_root(
                Path(__file__).resolve().parent.parent
            )

        print(“=“ * 72)
        print(
            f”MEDORBITS EDUCATION BUILDER v{VERSION}”
        )
        print(“=“ * 72)
        print(f”Repository root : {root}”)
        print(f”Public site     : {site_url}”)
        print(
            f”Mode            : “
            f”{‘VALIDATE’ if args.validate else ‘DRY RUN’ if args.dry_run else ‘FORCE’ if args.force else ‘AUTO SYNC’}”
        )

        if args.validate:
            timestamp = read_existing_timestamp(root)

            artifacts = build(
                site_url,
                generated_at=timestamp,
            )

            errors = validate(
                root,
                artifacts,
            )

            if errors:
                print(“\nVALIDATION FAILED”)

                for error in errors:
                    print(f”  - {error}”)

                print(
                    f”\nTotal errors: {len(errors)}”
                )

                return 1

            print(
                f”\nVALIDATION PASSED: “
                f”{len(artifacts)} generated files checked.”
            )

            return 0

        artifacts = build(site_url)

        print(
            f”Artifacts       : {len(artifacts)}”
        )

        stats = synchronize(
            root=root,
            artifacts=artifacts,
            dry_run=args.dry_run,
            force=args.force,
        )

        print_summary(
            stats,
            len(artifacts),
            args.dry_run,
        )

        if stats[“errors”]:
            return 1

        if args.dry_run:
            return 0

        # Validate the exact content just synchronized.
        print(“\nPOST-BUILD VALIDATION\n”)

        validation_errors = validate(
            root,
            artifacts,
        )

        if validation_errors:
            print(“POST-BUILD VALIDATION FAILED”)

            for error in validation_errors:
                print(f”  - {error}”)

            return 1

        print(
            f”POST-BUILD VALIDATION PASSED: “
            f”{len(artifacts)} files verified.”
        )

        return 0

    except (OSError, ValueError) as exc:
        print(
            f”ERROR: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
