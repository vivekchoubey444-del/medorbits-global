#!/usr/bin/env python3
#
# MedOrbits Career Pages Builder
# ==============================
#
# File: scripts/complete_medorbits_career.py
# Version: 4.0.0
# Python: 3.10+
# Dependencies: Python standard library only
#
# Usage:
#     python scripts/complete_medorbits_career.py
#     python scripts/complete_medorbits_career.py —dry-run
#     python scripts/complete_medorbits_career.py —validate-only
#     python scripts/complete_medorbits_career.py —force
#     python scripts/complete_medorbits_career.py —report-json reports/career-build.json
#     python scripts/complete_medorbits_career.py —root .
#
# Behaviour:
#     - Generates and maintains the MedOrbits Career Hub.
#     - Preserves existing files unless —force is supplied.
#     - Creates missing HTML, CSS, JS, JSON and documentation files.
#     - Updates the career README when —force is supplied.
#     - Validates generated and existing project files.
#     - Uses atomic writes.
#     - Rejects paths outside the selected repository root.
#     - Does not delete, commit, push, deploy or merge files.
#
# The enquiry form uses mailto: only. It does not submit data to a server.
# Vacancy pages provide guidance and do not claim to advertise live vacancies.
#

from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
import html
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from typing import Any
from urllib.parse import urlsplit


SITE_NAME = “MedOrbits”
SITE_URL = “https://medorbits.in”
CAREERS_EMAIL = “careers@medorbits.in”

VERSION = “4.0.0”
POLICY_ID = “MO-CAREER-BUILDER-001”
GENERATOR = “scripts/complete_medorbits_career.py”

CAREER_DIR = “career”
ASSET_DIR = “career/assets”
CSS_DIR = “career/assets/css”
JS_DIR = “career/assets/js”
DATA_DIR = “career/data”
IMAGE_DIR = “career/assets/images”
REPORT_DIR = “reports”

PHOTO_IDS = {
    “team”: “photo-1521737711867-e3b97375f902”,
    “office”: “photo-1521791136064-7986c2920216”,
    “students”: “photo-1523240795612-9a054b0db644”,
    “training”: “photo-1522071820081-009f0129c71c”,
    “planning”: “photo-1454165804606-c3d57bc86b40”,
    “writing”: “photo-1455390582262-044cdead277a”,
    “meeting”: “photo-1552664730-d307ca884978”,
    “support”: “photo-1553877522-43269d4ea984”,
    “technology”: “photo-1516321318423-f06f85e504b3”,
    “remote”: “photo-1498050108023-c5249f4df085”,
}


# —————————————————————————
# CAREER PAGE CONTENT
# —————————————————————————

PAGES: dict[str, dict[str, Any]] = {
    “index.html”: {
        “title”: “MedOrbits Career Hub | Jobs, Internships and Career Support”,
        “description”: “Explore career guidance, fresher jobs, internships, apprenticeships and interview preparation.”,
        “eyebrow”: “CAREER HUB”,
        “heading”: “Build your next chapter with confidence.”,
        “intro”: “Explore career resources, prepare for interviews and take practical steps toward your next career move.”,
        “image”: “team”,
        “primary”: [“Explore opportunities”, “#opportunities”],
        “secondary”: [“Career enquiry”, “application-form.html”],
        “cards”: [
            [“Fresher jobs”, “Entry-level job-search guidance.”, “fresher-jobs.html”, “office”],
            [“Work from home”, “Explore remote-work categories and evaluate listings.”, “work-from-home.html”, “remote”],
            [“Internships”, “Build practical experience and strengthen your profile.”, “internships.html”, “students”],
            [“Apprenticeships”, “Understand structured workplace training.”, “apprenticeships.html”, “training”],
            [“Walk-in interviews”, “Prepare documents and verify interview details.”, “walk-in-interviews.html”, “team”],
            [“Resume guide”, “Create a readable, relevant resume.”, “resume-guide.html”, “writing”],
            [“Interview preparation”, “Practise genuine examples and prepare questions.”, “interview-preparation.html”, “meeting”],
            [“Career guidance”, “Explore career planning and professional development.”, “career-guidance.html”, “planning”],
            [“Job assistance”, “Learn about job-search support and application preparation.”, “job-assistance.html”, “support”],
            [“Recruitment services”, “Explore recruitment information and employer enquiries.”, “recruitment-services.html”, “office”],
            [“Career enquiry”, “Contact MedOrbits about career support.”, “application-form.html”, “planning”],
        ],
        “faqs”: [
            [“Does MedOrbits guarantee employment?”, “No. Guidance may support your search, but selection depends on the employer and your eligibility.”],
            [“Are the vacancies on these pages live?”, “These pages provide career guidance. Verify active vacancies through the employer’s official careers website.”],
            [“Should I pay an employer to get hired?”, “Be cautious of upfront fees, deposits and guaranteed-placement payments. Verify the organisation independently.”],
        ],
    },
    “fresher-jobs.html”: {
        “title”: “Fresher Jobs | MedOrbits Career Hub”,
        “description”: “Entry-level job-search guidance and application preparation for freshers.”,
        “eyebrow”: “EARLY CAREER”,
        “heading”: “Start strong. Learn fast. Grow with purpose.”,
        “intro”: “Identify realistic entry-level roles and prepare applications that communicate your strengths.”,
        “image”: “office”,
        “primary”: [“Prepare an application”, “application-form.html”],
        “secondary”: [“Explore internships”, “internships.html”],
        “cards”: [
            [“Choose target roles”, “Match opportunities to your qualification, location and skills.”, “career-guidance.html”, “planning”],
            [“Build a focused resume”, “Highlight education, projects and demonstrable skills.”, “resume-guide.html”, “writing”],
            [“Track applications”, “Record employers, roles, dates and application status.”, “application-form.html”, “meeting”],
            [“Operations and administration”, “Explore coordinator and office-support role categories.”, “job-assistance.html”, “team”],
            [“Customer support”, “Review communication, shifts and language expectations.”, “work-from-home.html”, “support”],
            [“Technology and digital”, “Show projects, portfolio links and practical skills.”, “internships.html”, “technology”],
        ],
        “faqs”: [
            [“Can I apply without experience?”, “Yes, when the role accepts freshers. Highlight projects, coursework and transferable skills.”],
            [“Are these live vacancies?”, “No. Confirm active vacancies through an employer’s official careers website.”],
            [“How do I avoid fake job offers?”, “Verify employer identity and official contact details. Never disclose OTPs or passwords.”],
        ],
    },
    “work-from-home.html”: {
        “title”: “Work From Home Opportunities | MedOrbits”,
        “description”: “Remote-work search guidance, application preparation and safety checks.”,
        “eyebrow”: “REMOTE WORK”,
        “heading”: “Find remote work with a clear, careful plan.”,
        “intro”: “Explore remote-work categories and verify listings before sharing personal information.”,
        “image”: “remote”,
        “primary”: [“Start an enquiry”, “application-form.html”],
        “secondary”: [“Explore fresher jobs”, “fresher-jobs.html”],
        “cards”: [
            [“Customer support”, “Check shifts, language requirements and equipment.”, “application-form.html”, “support”],
            [“Writing and content”, “Prepare samples and clarify deadlines and ownership.”, “resume-guide.html”, “writing”],
            [“Digital and technical”, “Show projects, practical skills and a portfolio.”, “internships.html”, “technology”],
            [“Virtual administration”, “Review confidentiality and communication requirements.”, “application-form.html”, “planning”],
            [“Verify the employer”, “Check the official website and independently sourced contacts.”, “fresher-jobs.html”, “meeting”],
            [“Protect your information”, “Never share OTPs, passwords or banking credentials.”, “career-guidance.html”, “technology”],
        ],
        “faqs”: [
            [“Does remote work always mean flexible hours?”, “No. Remote roles may have fixed shifts, targets and location restrictions.”],
            [“Should I pay to receive remote work?”, “Be cautious of fees connected to guaranteed employment. Verify independently.”],
            [“How can I check a remote job?”, “Cross-check the vacancy on the employer’s official careers page.”],
        ],
    },
    “internships.html”: {
        “title”: “Internships and Practical Experience | MedOrbits”,
        “description”: “Internship-search guidance and practical ways to build experience.”,
        “eyebrow”: “PRACTICAL EXPERIENCE”,
        “heading”: “Turn what you learn into work you can show.”,
        “intro”: “Build practical skills, understand workplace expectations and develop evidence for future applications.”,
        “image”: “students”,
        “primary”: [“Prepare your application”, “application-form.html”],
        “secondary”: [“Explore apprenticeships”, “apprenticeships.html”],
        “cards”: [
            [“Match your interests”, “Choose a field where you can build transferable skills.”, “career-guidance.html”, “technology”],
            [“Check the learning plan”, “Clarify supervision, duration, hours and deliverables.”, “application-form.html”, “team”],
            [“Prepare examples”, “Use projects, coursework and volunteering to demonstrate ability.”, “resume-guide.html”, “writing”],
            [“Confirm the terms”, “Request written details about duties and compensation.”, “application-form.html”, “planning”],
            [“Protect your work”, “Understand confidentiality and ownership rules.”, “career-guidance.html”, “meeting”],
            [“Set a learning target”, “Define what you want to practise and how progress is reviewed.”, “apprenticeships.html”, “training”],
        ],
        “faqs”: [
            [“Are all internships paid?”, “No. Confirm compensation, expenses, hours and learning outcomes before accepting.”],
            [“Can an internship guarantee a permanent job?”, “No. Ask whether conversion is possible and obtain written terms.”],
            [“What if I have no experience?”, “Use academic projects, volunteering and self-directed work.”],
        ],
    },
    “apprenticeships.html”: {
        “title”: “Apprenticeships and Skill Training | MedOrbits”,
        “description”: “Understand apprenticeship pathways, training expectations and application preparation.”,
        “eyebrow”: “LEARN WHILE YOU WORK”,
        “heading”: “Build skills through structured workplace learning.”,
        “intro”: “Understand apprenticeship opportunities, review training agreements and prepare an accurate application.”,
        “image”: “training”,
        “primary”: [“Prepare an application”, “application-form.html”],
        “secondary”: [“Explore internships”, “internships.html”],
        “cards”: [
            [“Eligibility”, “Check qualification, trade, location and programme requirements.”, “application-form.html”, “planning”],
            [“Training structure”, “Understand practical training, assessments and supervision.”, “internships.html”, “team”],
            [“Stipend and conditions”, “Read written terms for stipend, duration and working hours.”, “application-form.html”, “meeting”],
            [“Gather documents”, “Prepare records requested through verified channels.”, “resume-guide.html”, “writing”],
            [“Use official portals”, “Confirm scheme and employer details through official sources.”, “fresher-jobs.html”, “technology”],
            [“Keep records”, “Save agreements, references and important communications.”, “application-form.html”, “planning”],
        ],
        “faqs”: [
            [“Is an apprenticeship a regular job?”, “Not necessarily. It is generally a structured training arrangement with defined terms.”],
            [“Do all apprenticeships have the same eligibility?”, “No. Requirements depend on the trade, employer and applicable scheme.”],
            [“Where should I confirm official details?”, “Use the relevant official programme portal and verified employer channel.”],
        ],
    },
    “walk-in-interviews.html”: {
        “title”: “Walk-In Interviews | Preparation Guide | MedOrbits”,
        “description”: “Prepare for walk-in interviews with document checklists and employer verification guidance.”,
        “eyebrow”: “INTERVIEW PREPARATION”,
        “heading”: “Walk in prepared. Leave a clear impression.”,
        “intro”: “Plan your documents, understand the role and verify the organiser before travelling.”,
        “image”: “team”,
        “primary”: [“Prepare an application”, “application-form.html”],
        “secondary”: [“Interview preparation”, “interview-preparation.html”],
        “cards”: [
            [“Verify the drive”, “Confirm date, venue and organiser through official channels.”, “fresher-jobs.html”, “meeting”],
            [“Prepare documents”, “Carry relevant resume copies and requested certificates.”, “application-form.html”, “writing”],
            [“Plan your arrival”, “Check the route, reporting time and contact details.”, “application-form.html”, “planning”],
            [“Introduce yourself”, “Summarise your education, skills and interest.”, “interview-preparation.html”, “team”],
            [“Clarify the job”, “Ask about responsibilities, location and compensation.”, “application-form.html”, “planning”],
            [“Watch for red flags”, “Do not pay for guaranteed selection or share credentials.”, “career-guidance.html”, “technology”],
        ],
        “faqs”: [
            [“Are walk-in details on this page current?”, “No specific live drive is advertised here. Confirm details directly with the employer.”],
            [“Should I surrender original certificates?”, “Keep originals in your possession. Show them for inspection only when genuinely required.”],
            [“Is a recruitment fee normal?”, “Be cautious of fees tied to guaranteed selection.”],
        ],
    },
    “application-form.html”: {
        “title”: “Career Support Enquiry | MedOrbits”,
        “description”: “Contact MedOrbits about career guidance, job-search resources and recruitment support.”,
        “eyebrow”: “CAREER SUPPORT”,
        “heading”: “Tell us what you want to work toward.”,
        “intro”: “Share basic details about your career enquiry. This form prepares an email draft and does not submit information to a server.”,
        “image”: “planning”,
        “primary”: [“Browse opportunities”, “index.html#opportunities”],
        “secondary”: [“Review interview tips”, “interview-preparation.html”],
        “cards”: [
            [“Use a professional email”, “Choose an address you can access regularly.”, “resume-guide.html”, “writing”],
            [“Keep documents safe”, “Do not include passwords, OTPs or unnecessary identity details.”, “career-guidance.html”, “technology”],
            [“Describe your goal”, “Explain the role, field or support you are seeking.”, “internships.html”, “team”],
        ],
        “faqs”: [
            [“Does this form send my details to MedOrbits?”, “No. It opens an email draft on your device. It does not transmit or store form data.”],
            [“Should I upload identity documents?”, “No upload is provided. Share sensitive documents only through a verified secure process.”],
            [“Does an enquiry guarantee placement?”, “No. An enquiry is not a job offer or guarantee of employment.”],
        ],
    },
    “resume-guide.html”: {
        “title”: “Resume Guide | MedOrbits Career Hub”,
        “description”: “Create a clear, accurate resume with practical guidance for early-career applicants.”,
        “eyebrow”: “APPLICATION TOOLKIT”,
        “heading”: “Make your skills easy to understand.”,
        “intro”: “Show what you know, what you have done and how your experience relates to the opportunity.”,
        “image”: “writing”,
        “primary”: [“Career support enquiry”, “application-form.html”],
        “secondary”: [“Explore fresher jobs”, “fresher-jobs.html”],
        “cards”: [
            [“Contact details”, “Include professional contact details and omit unnecessary sensitive data.”, “application-form.html”, “planning”],
            [“Skills and projects”, “Show concrete examples and outcomes you can explain honestly.”, “internships.html”, “technology”],
            [“Education and training”, “List relevant qualifications and certificates accurately.”, “apprenticeships.html”, “training”],
        ],
        “faqs”: [
            [“How long should a fresher resume be?”, “One page is often sufficient, but relevance and readability matter more than strict length.”],
            [“Should I include skills I have not used?”, “Only list skills you can discuss honestly.”],
            [“Should I use one resume for every role?”, “Keep a master resume and tailor relevant details to each role.”],
        ],
    },
    “interview-preparation.html”: {
        “title”: “Interview Preparation | MedOrbits”,
        “description”: “Prepare for interviews with research, structured examples and useful questions.”,
        “eyebrow”: “CAREER TOOLKIT”,
        “heading”: “Prepare with evidence, not memorised scripts.”,
        “intro”: “Research the employer, practise clear examples and prepare thoughtful questions.”,
        “image”: “meeting”,
        “primary”: [“Walk-in interview guide”, “walk-in-interviews.html”],
        “secondary”: [“Career support enquiry”, “application-form.html”],
        “cards”: [
            [“Research the role”, “Understand responsibilities, required skills and interview format.”, “fresher-jobs.html”, “planning”],
            [“Prepare real examples”, “Describe the situation, your actions and the result.”, “resume-guide.html”, “writing”],
            [“Ask useful questions”, “Clarify success measures, training and work arrangements.”, “application-form.html”, “team”],
        ],
        “faqs”: [
            [“What if I do not know an answer?”, “Be honest and explain how you would approach the problem.”],
            [“How early should I arrive?”, “Follow the employer’s instructions and plan enough travel time.”],
            [“What should I ask about salary?”, “Ask professionally about compensation, benefits and written terms.”],
        ],
    },
    “career-guidance.html”: {
        “title”: “Career Guidance and Planning | MedOrbits”,
        “description”: “Career planning resources for skills development, role exploration and informed decisions.”,
        “eyebrow”: “CAREER PLANNING”,
        “heading”: “Make your next career decision with clarity.”,
        “intro”: “Understand your interests, compare pathways and create practical steps toward your career goals.”,
        “image”: “planning”,
        “primary”: [“Make an enquiry”, “application-form.html”],
        “secondary”: [“Explore job assistance”, “job-assistance.html”],
        “cards”: [
            [“Assess your interests”, “Identify subjects, tasks and environments that motivate you.”, “application-form.html”, “students”],
            [“Map your skills”, “Compare current skills with the requirements of target roles.”, “resume-guide.html”, “writing”],
            [“Build experience”, “Explore projects, internships and structured training.”, “internships.html”, “training”],
        ],
        “faqs”: [
            [“Does career guidance guarantee a job?”, “No. It can help with planning but cannot guarantee selection.”],
            [“Can freshers use career guidance?”, “Yes. Early-career applicants can use it to explore roles and prepare.”],
            [“Should I choose a role only by salary?”, “Consider skills, work conditions, development, location and compensation.”],
        ],
    },
    “job-assistance.html”: {
        “title”: “Job Assistance and Application Support | MedOrbits”,
        “description”: “Learn about job-search planning, resume preparation and application support resources.”,
        “eyebrow”: “JOB ASSISTANCE”,
        “heading”: “Bring structure to your job search.”,
        “intro”: “Organise applications, improve your preparation and evaluate opportunities carefully.”,
        “image”: “support”,
        “primary”: [“Submit a career enquiry”, “application-form.html”],
        “secondary”: [“Explore fresher jobs”, “fresher-jobs.html”],
        “cards”: [
            [“Application planning”, “Organise target roles, deadlines and application status.”, “career-guidance.html”, “planning”],
            [“Resume preparation”, “Present relevant qualifications and demonstrable skills.”, “resume-guide.html”, “writing”],
            [“Interview practice”, “Prepare examples and questions for employers.”, “interview-preparation.html”, “meeting”],
        ],
        “faqs”: [
            [“Does job assistance guarantee placement?”, “No. Employment decisions remain with the employer.”],
            [“Are vacancies included?”, “This page describes support resources and does not advertise confirmed vacancies.”],
            [“Are payments required for job offers?”, “Be cautious of guaranteed-job fees and independently verify any payment request.”],
        ],
    },
    “recruitment-services.html”: {
        “title”: “Recruitment Services | MedOrbits”,
        “description”: “Recruitment information and employer enquiry resources from MedOrbits.”,
        “eyebrow”: “RECRUITMENT SERVICES”,
        “heading”: “Clear communication. Responsible recruitment.”,
        “intro”: “Explore recruitment information and contact MedOrbits with a relevant employer or candidate enquiry.”,
        “image”: “office”,
        “primary”: [“Contact MedOrbits”, “application-form.html”],
        “secondary”: [“Career guidance”, “career-guidance.html”],
        “cards”: [
            [“Employer enquiries”, “Use the enquiry route to describe your organisation and requirements.”, “application-form.html”, “meeting”],
            [“Candidate preparation”, “Review resume and interview preparation resources.”, “resume-guide.html”, “writing”],
            [“Responsible recruitment”, “Communicate role requirements and selection processes accurately.”, “career-guidance.html”, “team”],
        ],
        “faqs”: [
            [“Does MedOrbits guarantee recruitment outcomes?”, “No. Hiring decisions depend on employers and candidate suitability.”],
            [“Are employer partnerships implied?”, “No. A page visit or enquiry does not establish a partnership.”],
            [“Can employers submit vacancies?”, “Use the contact route to enquire. Publication requires review and verification.”],
        ],
    },
}


# —————————————————————————
# SHARED CSS
# —————————————————————————

CSS = r”””
:root {
  color-scheme: dark;
  —bg: #0b1713;
  —panel: #12251e;
  —panel-2: #182c24;
  —gold: #d7b77a;
  —gold-light: #f0d9a6;
  —cream: #f4eee2;
  —muted: #c0c8bf;
  —line: rgba(215,183,122,.24);
  —wine: #572b38;
  —radius: 22px;
  —shadow: 0 20px 60px rgba(0,0,0,.26);
}

* { box-sizing: border-box; }

html {
  scroll-behavior: smooth;
  scroll-padding-top: 100px;
}

body {
  margin: 0;
  background:
    radial-gradient(ellipse at 10% 0%, rgba(87,43,56,.34), transparent 38%),
    radial-gradient(ellipse at 90% 12%, rgba(215,183,122,.10), transparent 30%),
    var(—bg);
  color: var(—cream);
  font-family: Inter, system-ui, -apple-system, “Segoe UI”, sans-serif;
  line-height: 1.65;
}

a { color: inherit; text-decoration: none; }
img { display: block; max-width: 100%; }
button, input, select, textarea { font: inherit; }
[hidden] { display: none !important; }

.wrap {
  width: min(1160px, calc(100% - 40px));
  margin-inline: auto;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(8,20,15,.96);
  backdrop-filter: blur(18px);
  border-bottom: 1px solid var(—line);
}

.nav {
  min-height: 76px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  font-weight: 800;
}

.brandmark {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 14px;
  background: linear-gradient(135deg, #f0d9a6, #a98143);
  color: #15241b;
  font-weight: 900;
}

.brand small {
  display: block;
  color: var(—muted);
  font-size: .68rem;
  letter-spacing: .12em;
  text-transform: uppercase;
}

.navlinks {
  display: flex;
  align-items: center;
  gap: 14px;
  color: #e5e0d5;
  font-size: .86rem;
}

.navlinks a:hover, .footer a:hover { color: var(—gold-light); }

.menu-toggle {
  display: none;
  background: transparent;
  color: var(—cream);
  border: 1px solid var(—line);
  border-radius: 12px;
  padding: 8px 12px;
}

.hero { padding: 66px 0 54px; }

.hero-grid {
  display: grid;
  grid-template-columns: 1.03fr .97fr;
  gap: 44px;
  align-items: center;
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: var(—gold-light);
  font-size: .75rem;
  font-weight: 800;
  letter-spacing: .19em;
  text-transform: uppercase;
}

.eyebrow::before {
  content: “”;
  width: 28px;
  height: 1px;
  background: var(—gold);
}

h1, h2, h3, p { margin-top: 0; }

h1 {
  font-size: clamp(2.45rem, 5vw, 4.6rem);
  line-height: 1.05;
  letter-spacing: -.05em;
  margin: 18px 0 22px;
}

.lead {
  color: #d0d6ce;
  font-size: 1.1rem;
  max-width: 650px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 26px;
}

.btn {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 9px;
  border: 1px solid var(—line);
  border-radius: 999px;
  padding: 12px 19px;
  font-weight: 750;
  transition: transform .2s, background .2s;
  cursor: pointer;
}

.btn:hover { transform: translateY(-2px); }

.btn-primary {
  background: linear-gradient(135deg, #e7cc91, #bd9658);
  color: #15231b;
  border-color: transparent;
}

.btn-secondary { background: rgba(255,255,255,.035); }

:focus-visible {
  outline: 3px solid var(—gold-light);
  outline-offset: 3px;
}

.hero-media {
  min-height: 390px;
  border-radius: 30px;
  overflow: hidden;
  border: 1px solid var(—line);
  box-shadow: var(—shadow);
  position: relative;
}

.hero-media img {
  width: 100%;
  height: 390px;
  object-fit: cover;
  filter: saturate(.78);
}

.hero-media::after {
  content: “”;
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 45%, rgba(6,17,12,.82));
  pointer-events: none;
}

.image-note {
  position: absolute;
  z-index: 1;
  bottom: 22px;
  left: 24px;
  right: 24px;
}

.image-note strong { display: block; font-size: 1.2rem; }
.image-note span { color: #e4dfd4; font-size: .9rem; }

.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0,1fr));
  gap: 12px;
  margin-top: 32px;
}

.stat {
  padding: 16px;
  border: 1px solid var(—line);
  border-radius: 16px;
  background: rgba(255,255,255,.025);
}

.stat strong {
  display: block;
  color: var(—gold-light);
  font-size: .98rem;
}

.stat span { color: var(—muted); font-size: .82rem; }

.section { padding: 60px 0; }

.section-head {
  max-width: 780px;
  margin-bottom: 28px;
}

.section-head h2 {
  font-size: clamp(1.8rem, 3vw, 2.7rem);
  line-height: 1.15;
  letter-spacing: -.035em;
  margin: 12px 0;
}

.section-head p { color: var(—muted); }

.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0,1fr));
  gap: 18px;
}

.card {
  overflow: hidden;
  min-width: 0;
  background: linear-gradient(145deg, rgba(25,47,37,.96), rgba(15,31,24,.96));
  border: 1px solid var(—line);
  border-radius: var(—radius);
  transition: transform .25s, border-color .25s;
}

.card:hover {
  transform: translateY(-4px);
  border-color: rgba(240,217,166,.62);
}

.card img {
  width: 100%;
  height: 185px;
  object-fit: cover;
}

.card-body { padding: 21px; }
.card h3 { font-size: 1.15rem; margin-bottom: 8px; }
.card p { color: var(—muted); font-size: .93rem; }

.text-link {
  display: inline-flex;
  gap: 8px;
  color: var(—gold-light);
  font-weight: 800;
  font-size: .92rem;
}

.text-link::after { content: “↗”; }

.split {
  display: grid;
  grid-template-columns: .8fr 1.2fr;
  gap: 32px;
  align-items: start;
}

.checklist { display: grid; gap: 12px; }

.check {
  display: flex;
  gap: 13px;
  padding: 17px;
  border-radius: 16px;
  border: 1px solid var(—line);
  background: rgba(255,255,255,.025);
}

.checkmark {
  flex: 0 0 30px;
  width: 30px;
  height: 30px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: rgba(215,183,122,.13);
  color: var(—gold-light);
}

.check p { margin: 0; color: var(—muted); font-size: .92rem; }

.faq-list { display: grid; gap: 10px; }

.faq-list details {
  background: rgba(255,255,255,.025);
  border: 1px solid var(—line);
  border-radius: 16px;
  padding: 17px 20px;
}

.faq-list summary { font-weight: 800; cursor: pointer; }
.faq-list details p { margin: 12px 0 0; color: var(—muted); }

.feature-band {
  padding: 34px;
  border: 1px solid var(—line);
  border-radius: 28px;
  background: linear-gradient(120deg, rgba(87,43,56,.38), rgba(215,183,122,.08)), var(—panel);
}

.feature-band p { color: var(—muted); max-width: 760px; }

.notice {
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(215,183,122,.09);
  border: 1px solid var(—line);
  color: #e8ddc7;
  font-size: .9rem;
}

.form-shell {
  display: grid;
  grid-template-columns: .8fr 1.2fr;
  gap: 24px;
}

.form-aside, .form-panel {
  padding: 27px;
  border: 1px solid var(—line);
  border-radius: 24px;
  background: var(—panel);
}

.form-aside p { color: var(—muted); }

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0,1fr));
  gap: 16px;
}

.field { display: grid; gap: 7px; min-width: 0; }
.field.full { grid-column: 1 / -1; }
.field label { font-weight: 750; font-size: .9rem; }

.field input, .field select, .field textarea {
  width: 100%;
  min-width: 0;
  border: 1px solid rgba(215,183,122,.36);
  border-radius: 12px;
  padding: 12px 13px;
  background: #0b1913;
  color: var(—cream);
}

.field textarea { min-height: 120px; resize: vertical; }
.field input:focus, .field select:focus, .field textarea:focus {
  outline: 2px solid var(—gold);
  outline-offset: 2px;
}

.hint { color: var(—muted); font-size: .82rem; }
.form-message { color: var(—gold-light); overflow-wrap: anywhere; }

.breadcrumb {
  padding-top: 20px;
  color: var(—muted);
  font-size: .86rem;
  overflow-wrap: anywhere;
}

.breadcrumb a { color: var(—gold-light); }

.footer {
  padding: 42px 0 25px;
  border-top: 1px solid var(—line);
  background: rgba(4,12,8,.38);
}

.footer-grid {
  display: grid;
  grid-template-columns: 1.4fr 1fr 1fr;
  gap: 28px;
}

.footer p, .footer li { color: var(—muted); font-size: .91rem; }
.footer ul { list-style: none; padding: 0; display: grid; gap: 8px; }
.footer h3 { font-size: 1rem; }

.footer-bottom {
  display: flex;
  justify-content: space-between;
  gap: 15px;
  flex-wrap: wrap;
  margin-top: 28px;
  padding-top: 18px;
  border-top: 1px solid var(—line);
  color: var(—muted);
  font-size: .82rem;
}

.reveal {
  opacity: 0;
  transform: translateY(16px);
  transition: opacity .55s ease, transform .55s ease;
}

.reveal.visible { opacity: 1; transform: none; }

.back-top {
  position: fixed;
  right: 18px;
  bottom: 18px;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(—gold);
  color: #17241b;
  box-shadow: var(—shadow);
  z-index: 10;
  opacity: 0;
  pointer-events: none;
}

.back-top.show { opacity: 1; pointer-events: auto; }

@media (max-width: 1000px) {
  .navlinks { gap: 9px; font-size: .78rem; }
  .hero-grid { gap: 26px; }
}

@media (max-width: 900px) {
  .hero-grid, .split, .form-shell { grid-template-columns: 1fr; }
  .cards { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .footer-grid { grid-template-columns: 1fr 1fr; }
  .footer-grid > div:first-child { grid-column: 1 / -1; }
}

@media (max-width: 640px) {
  .wrap { width: min(calc(100% - 28px), 1160px); }
  .nav { min-height: 68px; }
  .menu-toggle { display: block; }
  .navlinks {
    display: none;
    position: absolute;
    top: 68px;
    left: 14px;
    right: 14px;
    padding: 15px;
    border: 1px solid var(—line);
    border-radius: 16px;
    background: #0d1d15;
    flex-direction: column;
    align-items: stretch;
  }
  .navlinks.open { display: flex; }
  .navlinks a { padding: 9px; }
  .hero { padding: 36px 0 28px; }
  .hero-media, .hero-media img { min-height: 260px; height: 260px; }
  .stats { gap: 8px; }
  .stat { padding: 11px 9px; }
  .stat span { font-size: .72rem; }
  .section { padding: 42px 0; }
  .cards, .form-grid, .footer-grid { grid-template-columns: 1fr; }
  .field.full, .footer-grid > div:first-child { grid-column: auto; }
  .form-aside, .form-panel { padding: 20px; }
  .actions .btn { width: 100%; }
  .footer-bottom { display: block; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    scroll-behavior: auto !important;
    transition: none !important;
    animation: none !important;
  }
  .reveal { opacity: 1; transform: none; }
}
“””


# —————————————————————————
# SHARED JAVASCRIPT
# —————————————————————————

JS = r”””
(function () {
  “use strict”;

  const reducedMotion = window.matchMedia(
    “(prefers-reduced-motion: reduce)”
  );

  const menu = document.querySelector(“.menu-toggle”);
  const nav = document.querySelector(“.navlinks”);

  function closeMenu(returnFocus) {
    if (!menu || !nav) return;
    nav.classList.remove(“open”);
    menu.setAttribute(“aria-expanded”, “false”);
    if (returnFocus) menu.focus();
  }

  if (menu && nav) {
    menu.addEventListener(“click”, function () {
      const open = nav.classList.toggle(“open”);
      menu.setAttribute(“aria-expanded”, String(open));
    });

    nav.querySelectorAll(“a”).forEach(function (link) {
      link.addEventListener(“click”, function () {
        closeMenu(false);
      });
    });

    document.addEventListener(“keydown”, function (event) {
      if (event.key === “Escape”) closeMenu(true);
    });

    document.addEventListener(“click”, function (event) {
      if (!nav.contains(event.target) && !menu.contains(event.target)) {
        closeMenu(false);
      }
    });

    window.addEventListener(“resize”, function () {
      if (window.innerWidth > 640) closeMenu(false);
    });
  }

  const revealElements = document.querySelectorAll(“.reveal”);

  if (“IntersectionObserver” in window && !reducedMotion.matches) {
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add(“visible”);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });

    revealElements.forEach(function (element) {
      observer.observe(element);
    });
  } else {
    revealElements.forEach(function (element) {
      element.classList.add(“visible”);
    });
  }

  const backTop = document.querySelector(“.back-top”);

  if (backTop) {
    function updateBackTop() {
      backTop.classList.toggle(“show”, window.scrollY > 500);
    }

    window.addEventListener(“scroll”, updateBackTop, { passive: true });
    updateBackTop();

    backTop.addEventListener(“click”, function () {
      window.scrollTo({
        top: 0,
        behavior: reducedMotion.matches ? “auto” : “smooth”
      });
    });
  }

  const form = document.querySelector(“#career-form”);

  if (form) {
    form.addEventListener(“submit”, function (event) {
      event.preventDefault();

      if (!form.reportValidity()) return;

      const data = new FormData(form);

      function value(name, fallback) {
        const item = String(data.get(name) || “”).trim();
        return item || fallback;
      }

      const subject = encodeURIComponent(
        “MedOrbits career enquiry - “ + value(“interest”, “Career support”)
      );

      const body = encodeURIComponent([
        “Career enquiry”,
        “”,
        “Name: “ + value(“name”, “”),
        “Email: “ + value(“email”, “”),
        “Phone: “ + value(“phone”, “Not provided”),
        “Interest: “ + value(“interest”, “”),
        “Location: “ + value(“location”, “Not provided”),
        “Message: “ + value(“message”, “Not provided”),
        “”,
        “Please review and reply to this enquiry.”
      ].join(“\n”));

      const status = document.querySelector(“.form-message”);

      if (status) {
        status.textContent =
          “An email draft may open in your email application. “ +
          “This page has not sent or stored your information.”;
      }

      window.location.href =
        “mailto:careers@medorbits.in?subject=“ + subject + “&body=“ + body;
    });
  }

  const year = document.querySelector(“[data-year]”);
  if (year) year.textContent = String(new Date().getFullYear());
})();
“””


# —————————————————————————
# FILE CONTENT GENERATORS
# —————————————————————————

def esc(value: object) -> str:
    return html.escape(str(value), quote=True)


def photo_url(key: str) -> str:
    if key not in PHOTO_IDS:
        raise ValueError(f”Unknown image key: {key!r}”)

    return (
        f”https://images.unsplash.com/{PHOTO_IDS[key]}”
        “?auto=format&fit=crop&w=1200&q=82”
    )


def image_tag(key: str, alt: str, *, priority: bool = False) -> str:
    loading = “eager” if priority else “lazy”
    fetch = ‘ fetchpriority=“high”’ if priority else “”

    return (
        f’<img src=“{esc(photo_url(key))}” alt=“{esc(alt)}” ‘
        f’loading=“{loading}” decoding=“async”{fetch} ‘
        ‘width=“1200” height=“800”>’
    )


def nav_html() -> str:
    links = [
        (“Career Hub”, “index.html”),
        (“Fresher Jobs”, “fresher-jobs.html”),
        (“Remote Work”, “work-from-home.html”),
        (“Internships”, “internships.html”),
        (“Apprenticeships”, “apprenticeships.html”),
        (“Career Guidance”, “career-guidance.html”),
    ]

    items = “”.join(
        f’<a href=“{esc(href)}”>{esc(label)}</a>’
        for label, href in links
    )

    return f”””
<nav class=“nav wrap” aria-label=“Main navigation”>
  <a class=“brand” href=“../index.html” aria-label=“MedOrbits home”>
    <span class=“brandmark” aria-hidden=“true”>M</span>
    <span>MedOrbits<small>Education · Admissions · Careers</small></span>
  </a>
  <button class=“menu-toggle” type=“button”
    aria-expanded=“false” aria-controls=“primary-nav”>Menu</button>
  <div class=“navlinks” id=“primary-nav”>
    {items}
    <a class=“btn btn-primary” href=“application-form.html”>Career enquiry</a>
  </div>
</nav>
“””


def render_cards(cards: list[list[str]]) -> str:
    output = []

    for title, description, href, image in cards:
        output.append(f”””
<article class=“card reveal”>
  {image_tag(image, title)}
  <div class=“card-body”>
    <h3>{esc(title)}</h3>
    <p>{esc(description)}</p>
    <a class=“text-link” href=“{esc(href)}”>Explore guide</a>
  </div>
</article>
“””)

    return ‘<div class=“cards”>’ + “”.join(output) + “</div>”


def render_form() -> str:
    return f”””
<section class=“section” id=“enquiry”>
  <div class=“wrap form-shell”>
    <aside class=“form-aside reveal”>
      <span class=“eyebrow”>CAREER ENQUIRY</span>
      <h2>Share your next step.</h2>
      <p>
        This form prepares an email draft in your email application.
        It does not submit information to a server or store it on this website.
      </p>
      <div class=“notice”>
        Do not enter passwords, OTPs, banking credentials or unnecessary
        identity-document numbers.
      </div>
      <p style=“margin-top:18px”>
        Email:
        <a class=“text-link” href=“mailto:{esc(CAREERS_EMAIL)}”>
          {esc(CAREERS_EMAIL)}
        </a>
      </p>
    </aside>

    <div class=“form-panel reveal”>
      <form id=“career-form”>
        <div class=“form-grid”>
          <div class=“field”>
            <label for=“name”>Full name *</label>
            <input id=“name” name=“name” autocomplete=“name”
              required maxlength=“100”>
          </div>

          <div class=“field”>
            <label for=“email”>Email address *</label>
            <input id=“email” name=“email” type=“email”
              autocomplete=“email” required maxlength=“160”>
          </div>

          <div class=“field”>
            <label for=“phone”>Phone (optional)</label>
            <input id=“phone” name=“phone” type=“tel”
              autocomplete=“tel” maxlength=“30”>
          </div>

          <div class=“field”>
            <label for=“interest”>Area of interest *</label>
            <select id=“interest” name=“interest” required>
              <option value=“”>Choose an area</option>
              <option>Fresher jobs</option>
              <option>Work from home</option>
              <option>Internships</option>
              <option>Apprenticeships</option>
              <option>Interview preparation</option>
              <option>Resume guidance</option>
              <option>Job assistance</option>
              <option>Recruitment services</option>
              <option>Career guidance</option>
              <option>Other career support</option>
            </select>
          </div>

          <div class=“field full”>
            <label for=“location”>Preferred location (optional)</label>
            <input id=“location” name=“location” maxlength=“120”
              placeholder=“City, state or remote”>
          </div>

          <div class=“field full”>
            <label for=“message”>Tell us about your goal *</label>
            <textarea id=“message” name=“message” required
              maxlength=“2000”
              placeholder=“Mention your qualification, target role and support needed.”></textarea>
            <span class=“hint”>
              Keep your message focused. Do not include sensitive credentials.
            </span>
          </div>

          <div class=“field full”>
            <button class=“btn btn-primary” type=“submit”>
              Prepare email enquiry
            </button>
            <p class=“form-message” role=“status” aria-live=“polite”></p>
          </div>
        </div>
      </form>
    </div>
  </div>
</section>
“””


def render_faqs(faqs: list[list[str]]) -> str:
    return “”.join(
        f”””
<details class=“reveal”>
  <summary>{esc(question)}</summary>
  <p>{esc(answer)}</p>
</details>
“””
        for question, answer in faqs
    )


def render_page(filename: str, data: dict[str, Any]) -> str:
    title = data[“title”]
    description = data[“description”]
    canonical = f”{SITE_URL}/career/{filename}”

    stats = [
        (“Career resources”, “Explore”),
        (“Practical guidance”, “Prepare”),
        (“Next step”, “Start today”),
    ]

    stats_html = “”.join(
        f’<div class=“stat”><strong>{esc(value)}</strong>’
        f’<span>{esc(label)}</span></div>’
        for value, label in stats
    )

    sections = f”””
<section class=“section” id=“opportunities”>
  <div class=“wrap”>
    <div class=“section-head reveal”>
      <span class=“eyebrow”>EXPLORE RESOURCES</span>
      <h2>Find the guidance that matches your next step.</h2>
      <p>Explore practical resources and verify opportunity details before applying.</p>
    </div>
    {render_cards(data[“cards”])}
  </div>
</section>
“””

    form_html = render_form() if filename == “application-form.html” else “”

    return f”””<!doctype html>
<html lang=“en”>
<head>
<meta charset=“utf-8”>
<meta name=“viewport” content=“width=device-width, initial-scale=1”>
<meta name=“theme-color” content=“#102c23”>
<meta name=“description” content=“{esc(description)}”>
<meta name=“robots” content=“index,follow”>
<link rel=“canonical” href=“{esc(canonical)}”>
<link rel=“stylesheet” href=“assets/css/career.css”>
<title>{esc(title)}</title>
</head>
<body>
<header class=“topbar”>{nav_html()}</header>

<main id=“main-content”>
  <div class=“wrap breadcrumb”>
    <a href=“../index.html”>Home</a> /
    <a href=“index.html”>Career Hub</a> /
    <span>{esc(title.split(“|”, 1)[0].strip())}</span>
  </div>

  <section class=“hero”>
    <div class=“wrap hero-grid”>
      <div class=“reveal”>
        <span class=“eyebrow”>{esc(data[“eyebrow”])}</span>
        <h1>{esc(data[“heading”])}</h1>
        <p class=“lead”>{esc(data[“intro”])}</p>
        <div class=“actions”>
          <a class=“btn btn-primary” href=“{esc(data[“primary”][1])}”>
            {esc(data[“primary”][0])}
          </a>
          <a class=“btn btn-secondary” href=“{esc(data[“secondary”][1])}”>
            {esc(data[“secondary”][0])}
          </a>
        </div>
        <div class=“stats”>{stats_html}</div>
      </div>

      <div class=“hero-media reveal”>
        {image_tag(data[“image”], “Career planning and professional development”, priority=True)}
        <div class=“image-note”>
          <strong>Move forward with a plan.</strong>
          <span>Useful resources. Clear steps. Safer decisions.</span>
        </div>
      </div>
    </div>
  </section>

  {sections}
  {form_html}

  <section class=“section”>
    <div class=“wrap split”>
      <div class=“section-head reveal”>
        <span class=“eyebrow”>A SMARTER SEARCH</span>
        <h2>Small steps make progress visible.</h2>
        <p>Use a consistent process, verify details and keep applications organised.</p>
        <a class=“btn btn-primary” href=“application-form.html”>Plan your next step</a>
      </div>

      <div class=“checklist”>
        <div class=“check reveal”>
          <span class=“checkmark” aria-hidden=“true”>✓</span>
          <div><strong>Confirm the opportunity</strong>
            <p>Check the job description, employer identity and application route.</p>
          </div>
        </div>
        <div class=“check reveal”>
          <span class=“checkmark” aria-hidden=“true”>✓</span>
          <div><strong>Present accurate information</strong>
            <p>Keep your resume and qualifications truthful and up to date.</p>
          </div>
        </div>
        <div class=“check reveal”>
          <span class=“checkmark” aria-hidden=“true”>✓</span>
          <div><strong>Protect your privacy</strong>
            <p>Share only necessary information through verified channels.</p>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class=“section”>
    <div class=“wrap”>
      <div class=“section-head reveal”>
        <span class=“eyebrow”>COMMON QUESTIONS</span>
        <h2>Before you take the next step</h2>
      </div>
      <div class=“faq-list”>{render_faqs(data[“faqs”])}</div>
    </div>
  </section>

  <section class=“section”>
    <div class=“wrap”>
      <div class=“feature-band reveal”>
        <span class=“eyebrow”>MEDORBITS CAREER HUB</span>
        <h2>Make your next move a considered one.</h2>
        <p>
          Explore the guides, verify every opportunity and prepare an
          application that reflects your real skills and goals.
        </p>
        <div class=“actions”>
          <a class=“btn btn-primary” href=“application-form.html”>Contact career support</a>
          <a class=“btn btn-secondary” href=“index.html”>Back to career hub</a>
        </div>
      </div>
    </div>
  </section>
</main>

<footer class=“footer”>
  <div class=“wrap”>
    <div class=“footer-grid”>
      <div>
        <a class=“brand” href=“../index.html”>
          <span class=“brandmark” aria-hidden=“true”>M</span>
          <span>MedOrbits<small>Education · Admissions · Careers</small></span>
        </a>
        <p>Career resources and practical guidance for informed next steps.</p>
      </div>
      <div>
        <h3>Career resources</h3>
        <ul>
          <li><a href=“fresher-jobs.html”>Fresher jobs</a></li>
          <li><a href=“work-from-home.html”>Work from home</a></li>
          <li><a href=“internships.html”>Internships</a></li>
          <li><a href=“apprenticeships.html”>Apprenticeships</a></li>
          <li><a href=“career-guidance.html”>Career guidance</a></li>
        </ul>
      </div>
      <div>
        <h3>Support and preparation</h3>
        <ul>
          <li><a href=“walk-in-interviews.html”>Walk-in interviews</a></li>
          <li><a href=“resume-guide.html”>Resume guide</a></li>
          <li><a href=“interview-preparation.html”>Interview preparation</a></li>
          <li><a href=“job-assistance.html”>Job assistance</a></li>
          <li><a href=“recruitment-services.html”>Recruitment services</a></li>
          <li><a href=“application-form.html”>Career enquiry</a></li>
          <li><a href=“../contact.html”>Contact MedOrbits</a></li>
        </ul>
      </div>
    </div>
    <div class=“footer-bottom”>
      <span>© <span data-year></span> MedOrbits. All rights reserved.</span>
      <span>Verify vacancies with the employer before applying.</span>
    </div>
  </div>
</footer>

<button class=“back-top” type=“button” aria-label=“Back to top”>↑</button>
<script src=“assets/js/career.js” defer></script>
</body>
</html>
“””


# —————————————————————————
# GENERATED JSON AND DOCUMENTATION
# —————————————————————————

def json_page_data() -> dict[str, Any]:
    return {
        “project”: SITE_NAME,
        “version”: VERSION,
        “generated_at”: datetime.now(timezone.utc).isoformat(),
        “pages”: [
            {
                “file”: filename,
                “title”: data[“title”],
                “description”: data[“description”],
                “canonical”: f”{SITE_URL}/career/{filename}”,
            }
            for filename, data in PAGES.items()
        ],
    }


def career_data_json() -> dict[str, Any]:
    return {
        “project”: SITE_NAME,
        “version”: VERSION,
        “career_email”: CAREERS_EMAIL,
        “disclaimer”: (
            “Career guidance does not guarantee employment. “
            “Verify vacancies with employers.”
        ),
        “categories”: [
            “Fresher jobs”,
            “Remote work”,
            “Internships”,
            “Apprenticeships”,
            “Walk-in interviews”,
            “Resume guidance”,
            “Interview preparation”,
            “Career guidance”,
            “Job assistance”,
            “Recruitment services”,
        ],
        “pages”: list(PAGES.keys()),
    }


def sitemap_xml() -> str:
    urls = “\n”.join(
        f”  <url><loc>{esc(SITE_URL + ‘/career/‘ + name)}</loc></url>”
        for name in PAGES
    )

    return (
        ‘<?xml version=“1.0” encoding=“UTF-8”?>\n’
        ‘<urlset xmlns=“http://www.sitemaps.org/schemas/sitemap/0.9”>\n’
        f”{urls}\n”
        “</urlset>\n”
    )


def career_readme() -> str:
    page_list = “\n”.join(
        f”- `{name}` — {data[‘title’]}”
        for name, data in PAGES.items()
    )

    return f”””# MedOrbits Career Hub

**Generator:** `{GENERATOR}`  
**Generator version:** `{VERSION}`  
**Policy:** `{POLICY_ID}`

## Overview

The Career Hub contains standalone HTML pages for career guidance,
job-search preparation, internships, apprenticeships, resume preparation,
interview preparation and recruitment enquiries.

## Generated pages

{page_list}

## Assets

- `assets/css/career.css` — shared responsive styles.
- `assets/js/career.js` — navigation, accessibility and form behaviour.
- `data/page-manifest.json` — generated page metadata.
- `data/career-content.json` — career categories and site information.
- `sitemap.xml` — career page sitemap.

## Important operational notes

1. Career guidance does not guarantee employment or selection.
2. The pages do not claim to publish verified live vacancies.
3. The enquiry form uses `mailto:` and does not submit data to a server.
4. Do not collect passwords, OTPs, payment credentials or unnecessary identity data.
5. Verify employer identity and application instructions independently.
6. Review canonical URLs and sitemap inclusion before deployment.
7. Remote Unsplash images are used. Review image licensing, availability,
   privacy and performance before production.
8. Connect a secure, validated backend before accepting online form submissions.

## Commands

```bash
python scripts/complete_medorbits_career.py —dry-run
python scripts/complete_medorbits_career.py
python scripts/complete_medorbits_career.py —validate-only
python scripts/complete_medorbits_career.py —force
python scripts/complete_medorbits_career.py —report-json reports/career-build.json
```

## Overwrite behaviour

- Existing files are preserved by default.
- `—force` replaces generated career pages and generator-owned assets.
- `—force-readme` replaces `career/README.md`.
- `—dry-run` previews changes without writing.
- `—validate-only` performs checks without generating files.

## Validation scope

The generator checks basic HTML structure, duplicate IDs, image alt attributes,
local references, JSON parsing, required files, stylesheet and script references.
These smoke checks do not replace browser testing, accessibility audits or a
standards-compliant HTML validator.
“””


# —————————————————————————
# FILESYSTEM SAFETY AND ATOMIC WRITES
# —————————————————————————

def find_repo_root(start: Path) -> Path:
    start = start.resolve()

    for candidate in (start, *start.parents):
        if (candidate / “.git”).exists() or (candidate / “package.json”).is_file():
            return candidate

    if start.name == “scripts”:
        return start.parent

    return start


def inside_root(path: Path, root: Path) -> Path:
    resolved_root = root.resolve()
    resolved_path = path.resolve()

    try:
        resolved_path.relative_to(resolved_root)
    except ValueError as exc:
        raise ValueError(f”Path escapes repository root: {path}”) from exc

    return resolved_path


def atomic_write(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

    fd, temporary_name = tempfile.mkstemp(
        prefix=f”.{path.name}.”,
        suffix=“.tmp”,
        dir=str(path.parent),
    )

    temporary_path = Path(temporary_name)

    try:
        with os.fdopen(fd, “w”, encoding=“utf-8”, newline=“\n”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        os.replace(temporary_path, path)

    except Exception:
        temporary_path.unlink(missing_ok=True)
        raise


def write_managed_file(
    root: Path,
    relative: str,
    content: str,
    *,
    force: bool,
    dry_run: bool,
) -> str:
    target = inside_root(root / relative, root)

    if target.exists() and not force:
        return “preserved”

    if dry_run:
        return “would_replace” if target.exists() else “would_create”

    atomic_write(target, content)
    return “replaced” if target.exists() else “created”


# —————————————————————————
# VALIDATION
# —————————————————————————

def validate_html(path: Path, root: Path) -> list[str]:
    issues: list[str] = []
    label = path.relative_to(root).as_posix()

    try:
        content = path.read_text(encoding=“utf-8”)
    except (OSError, UnicodeError) as exc:
        return [f”{label}: cannot read HTML: {exc}”]

    lower = content.lower()

    required = [
        “<!doctype html>”,
        “<html”,
        “<head>”,
        “<body”,
        “</html>”,
        “<title>”,
        ‘<meta name=“description”’,
        “<main”,
        “</main>”,
        “<footer”,
    ]

    for token in required:
        if token not in lower:
            issues.append(f”{label}: missing required markup {token!r}”)

    if len(re.findall(r”<section\b”, content, re.I)) != len(
        re.findall(r”</section\s*>”, content, re.I)
    ):
        issues.append(f”{label}: section tag counts do not match”)

    if not re.search(r”<h1\b”, content, re.I):
        issues.append(f”{label}: missing h1”)

    if re.search(r”<img\b(?![^>]*\balt\s*=)”, content, re.I):
        issues.append(f”{label}: image without alt attribute”)

    ids = re.findall(r’\bid=[“\’]([^”\’]+)[“\’]’, content, re.I)

    for identifier, count in Counter(ids).items():
        if count > 1:
            issues.append(
                f”{label}: duplicate id {identifier!r} ({count} occurrences)”
            )

    # Check local href/src references. External URLs and mailto links are skipped.
    attributes = re.findall(
        r’\b(?:href|src)=[“\’]([^”\’]*)[“\’]’,
        content,
        re.I,
    )

    for raw_value in attributes:
        value = html.unescape(raw_value.strip())

        if not value or value.startswith(“#”):
            continue

        parsed = urlsplit(value)

        if parsed.scheme or parsed.netloc or value.startswith(“//“):
            if parsed.scheme.lower() in {“javascript”, “vbscript”}:
                issues.append(f”{label}: unsafe URL scheme: {value!r}”)
            continue

        if not parsed.path:
            continue

        try:
            target = inside_root(path.parent / parsed.path, root)
        except (OSError, ValueError):
            issues.append(f”{label}: local path escapes repository: {value!r}”)
            continue

        if not target.exists():
            issues.append(f”{label}: missing local target: {value!r}”)
        elif target.is_dir() and not (target / “index.html”).is_file():
            issues.append(f”{label}: directory has no index.html: {value!r}”)

    if path.name == “application-form.html”:
        if ‘id=“career-form”’ not in content:
            issues.append(f”{label}: career form element is missing”)

        if “mailto:” not in content:
            issues.append(f”{label}: mailto behaviour is missing”)

        if “does not submit” not in lower and “does not submit information” not in lower:
            issues.append(f”{label}: form submission disclosure is missing”)

    return issues


def validate_json(path: Path, root: Path) -> list[str]:
    label = path.relative_to(root).as_posix()

    try:
        json.loads(path.read_text(encoding=“utf-8”))
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        return [f”{label}: invalid JSON: {exc}”]

    return []


def validate_project(root: Path) -> list[str]:
    issues: list[str] = []
    career = inside_root(root / CAREER_DIR, root)

    if not career.is_dir():
        return [“career/: directory does not exist”]

    for filename in PAGES:
        target = inside_root(career / filename, root)

        if not target.is_file():
            issues.append(f”career/{filename}: missing page”)
        else:
            issues.extend(validate_html(target, root))

    required_assets = [
        “career/assets/css/career.css”,
        “career/assets/js/career.js”,
        “career/data/page-manifest.json”,
        “career/data/career-content.json”,
        “career/README.md”,
        “career/sitemap.xml”,
    ]

    for relative in required_assets:
        target = inside_root(root / relative, root)
        if not target.is_file():
            issues.append(f”{relative}: required file is missing”)

    for relative in (
        “career/data/page-manifest.json”,
        “career/data/career-content.json”,
    ):
        target = inside_root(root / relative, root)
        if target.is_file():
            issues.extend(validate_json(target, root))

    css = inside_root(root / “career/assets/css/career.css”, root)
    js = inside_root(root / “career/assets/js/career.js”, root)

    if css.is_file():
        css_text = css.read_text(encoding=“utf-8”)
        if “—bg:” not in css_text or “—gold:” not in css_text:
            issues.append(“career/assets/css/career.css: expected theme tokens missing”)

    if js.is_file():
        js_text = js.read_text(encoding=“utf-8”)
        if “career-form” not in js_text:
            issues.append(“career/assets/js/career.js: form handler missing”)

    return issues


# —————————————————————————
# BUILD PLAN
# —————————————————————————

def build_files() -> dict[str, str]:
    files: dict[str, str] = {}

    for filename, data in PAGES.items():
        files[f”career/{filename}”] = render_page(filename, data)

    files[“career/assets/css/career.css”] = CSS.strip() + “\n”
    files[“career/assets/js/career.js”] = JS.strip() + “\n”

    files[“career/data/page-manifest.json”] = (
        json.dumps(json_page_data(), indent=2, ensure_ascii=False) + “\n”
    )

    files[“career/data/career-content.json”] = (
        json.dumps(career_data_json(), indent=2, ensure_ascii=False) + “\n”
    )

    files[“career/sitemap.xml”] = sitemap_xml()
    files[“career/README.md”] = career_readme()

    files[“career/assets/images/README.md”] = “””# Career image assets

The current career pages use remote Unsplash image URLs.

For production, review image licensing and consider using locally hosted,
licensed and optimised image assets.
“””

    files[“career/tests/README.md”] = “””# Career Hub tests

The generator performs dependency-free smoke checks.

Recommended additional checks:
- browser testing at mobile, tablet and desktop widths;
- keyboard-only navigation;
- screen-reader checks;
- accessibility audit;
- link verification;
- HTML standards validation;
- form workflow testing after backend integration.
“””

    files[“docs/career/IMPLEMENTATION.md”] = f”””# Career Hub implementation

Generator: `{GENERATOR}`  
Version: `{VERSION}`  
Policy: `{POLICY_ID}`

## Generated resources

- Career HTML pages.
- Shared CSS and JavaScript.
- JSON page manifest.
- JSON career content.
- Career sitemap.
- Career directory README.

## Safety

- Existing files are preserved by default.
- `—force` replaces generated pages and assets.
- `—force-readme` replaces the career README.
- No files are deleted.
- No Git commands are executed.
- The enquiry form only prepares an email draft.
- No live vacancies are claimed by the generated content.

## Validation

Run:

```bash
python scripts/complete_medorbits_career.py —validate-only
```
“””

    files[“career/robots.txt”] = (
        “User-agent: *\n”
        “Allow: /\n”
        f”Sitemap: {SITE_URL}/career/sitemap.xml\n”
    )

    return files


def main() -> int:
    parser = argparse.ArgumentParser(
        description=“Build and validate MedOrbits Career Hub files.”
    )

    parser.add_argument(“—root”, type=Path, help=“Repository root.”)
    parser.add_argument(“—dry-run”, action=“store_true”)
    parser.add_argument(“—validate-only”, action=“store_true”)
    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Replace existing generated pages, assets and data files.”,
    )
    parser.add_argument(
        “—force-readme”,
        action=“store_true”,
        help=“Replace career/README.md even when it already exists.”,
    )
    parser.add_argument(
        “—report-json”,
        type=Path,
        help=“Write a JSON build report inside the repository root.”,
    )

    args = parser.parse_args()

    if args.dry_run and args.validate_only:
        parser.error(“—dry-run and —validate-only cannot be combined”)

    script_dir = Path(__file__).resolve().parent

    try:
        root = args.root.resolve() if args.root else find_repo_root(script_dir)
        root.mkdir(parents=True, exist_ok=True)
        root = root.resolve()
    except OSError as exc:
        print(f”ERROR: cannot prepare repository root: {exc}”, file=sys.stderr)
        return 2

    print(f”MedOrbits Career Builder v{VERSION}”)
    print(f”Repository root: {root}”)

    if args.validate_only:
        issues = validate_project(root)

        report = {
            “version”: VERSION,
            “mode”: “validate-only”,
            “root”: str(root),
            “issues”: issues,
            “success”: not issues,
        }

        if args.report_json:
            try:
                report_path = inside_root(
                    args.report_json if args.report_json.is_absolute()
                    else root / args.report_json,
                    root,
                )
                atomic_write(
                    report_path,
                    json.dumps(report, indent=2) + “\n”,
                )
                print(f”Report: {report_path.relative_to(root)}”)
            except (OSError, ValueError) as exc:
                print(f”ERROR: report write failed: {exc}”, file=sys.stderr)
                return 2

        if issues:
            print(“\nValidation findings:”)
            for issue in issues:
                print(f”ERROR: {issue}”)
            return 1

        print(“Validation passed.”)
        return 0

    files = build_files()
    results: dict[str, str] = {}
    write_errors: list[str] = []

    for relative, content in files.items():
        try:
            target = inside_root(root / relative, root)

            force_this_file = args.force

            if relative == “career/README.md” and args.force_readme:
                force_this_file = True

            if target.exists() and not force_this_file:
                results[relative] = “preserved”
                print(f”PRESERVED  {relative}”)
                continue

            if args.dry_run:
                results[relative] = (
                    “would_replace” if target.exists() else “would_create”
                )
                print(f”{results[relative].upper():14} {relative}”)
                continue

            atomic_write(target, content)
            results[relative] = (
                “replaced” if target.exists() else “created”
            )
            print(f”{results[relative].upper():14} {relative}”)

        except (OSError, ValueError) as exc:
            message = f”{relative}: {exc}”
            write_errors.append(message)
            print(f”ERROR: {message}”, file=sys.stderr)

    if args.dry_run:
        report = {
            “version”: VERSION,
            “mode”: “dry-run”,
            “root”: str(root),
            “files”: results,
            “success”: not write_errors,
        }

        print(“\nDry run complete. No files were written.”)
        print(f”Files reviewed: {len(results)}”)

    else:
        validation_issues = validate_project(root)
        issues = write_errors + validation_issues

        report = {
            “version”: VERSION,
            “mode”: “write”,
            “root”: str(root),
            “files”: results,
            “validation_issues”: validation_issues,
            “write_errors”: write_errors,
            “success”: not issues,
        }

        print(“\nValidation:”)
        if validation_issues:
            for issue in validation_issues:
                print(f”ERROR: {issue}”)
        elif not write_errors:
            print(“All configured career pages and support files passed smoke checks.”)

    if args.report_json:
        try:
            report_path = inside_root(
                args.report_json if args.report_json.is_absolute()
                else root / args.report_json,
                root,
            )

            if args.dry_run:
                print(“JSON report not written because —dry-run is enabled.”)
            else:
                atomic_write(
                    report_path,
                    json.dumps(report, indent=2, ensure_ascii=False) + “\n”,
                )
                print(f”JSON report: {report_path.relative_to(root)}”)

        except (OSError, ValueError) as exc:
            print(f”ERROR: report write failed: {exc}”, file=sys.stderr)
            return 2

    if args.dry_run:
        return 0

    if not report[“success”]:
        print(“\nBuild completed with validation or write errors.”)
        return 1

    print(“\nCareer Hub build completed successfully.”)
    print(“No files were deleted, committed, pushed or deployed.”)
    print(“The enquiry form remains mailto-draft-only.”)
    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
