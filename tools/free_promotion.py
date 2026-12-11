#!/usr/bin/env python3
“””
MedOrbits Free Promotion Toolkit
================================

File: tools/free_promotion.py
Version: 2.2.0
Python: >=3.10

Requirements:
    Python standard library only.

Usage:
    python tools/free_promotion.py campaign
    python tools/free_promotion.py captions
    python tools/free_promotion.py seo
    python tools/free_promotion.py calendar
    python tools/free_promotion.py ideas
    python tools/free_promotion.py referrals
    python tools/free_promotion.py repurpose
    python tools/free_promotion.py all

    python tools/free_promotion.py all —output reports/free-promotion.json
    python tools/free_promotion.py all —format markdown
    python tools/free_promotion.py all —output reports/campaign.md —format markdown
    python tools/free_promotion.py —brand MedOrbits captions
    python tools/free_promotion.py all —start-date 2026-12-07

Safety:
    - Organic promotion content only.
    - No paid advertising or spending.
    - No automated posting or messaging.
    - No scraping or unsolicited bulk messaging.
    - No fabricated testimonials, rankings, or statistics.
    - No guaranteed admission, employment, or visa claims.
    - No collection of personal information.
    - Existing reports are never overwritten.
    - Drafts require human review before publication.
“””

from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta
import json
import os
from pathlib import Path
import re
import stat
import sys
from typing import Any
from urllib.parse import urlsplit


# ============================================================
# CONFIGURATION
# ============================================================

TOOL_NAME = “MedOrbits Free Promotion Toolkit”
VERSION = “2.2.0”
SCHEMA_VERSION = “2.2”

DEFAULT_BRAND = “MedOrbits”
DEFAULT_WEBSITE = “https://medorbits.in/“
DEFAULT_OFFER = “Education, admission, and career guidance”

MAX_OUTPUT_BYTES = 5 * 1024 * 1024
MAX_BRAND_LENGTH = 100
MAX_OFFER_LENGTH = 200
MAX_URL_LENGTH = 2048
MAX_FILENAME_LENGTH = 180

COMMANDS = (
    “campaign”,
    “captions”,
    “seo”,
    “calendar”,
    “ideas”,
    “referrals”,
    “repurpose”,
    “all”,
)


# ============================================================
# INPUT VALIDATION
# ============================================================

def clean_text(
    value: str,
    field: str,
    limit: int = 300,
) -> str:
    “””Validate and normalize ordinary text input.”””

    if not isinstance(value, str):
        raise ValueError(f”{field} must be text.”)

    value = value.strip()

    if not value:
        raise ValueError(f”{field} cannot be empty.”)

    if len(value) > limit:
        raise ValueError(
            f”{field} cannot exceed {limit} characters.”
        )

    if any(
        ord(char) < 32 or 127 <= ord(char) <= 159
        for char in value
    ):
        raise ValueError(
            f”{field} contains invalid control characters.”
        )

    return value


def validate_website(value: str) -> str:
    “””Validate an HTTP or HTTPS website URL.”””

    value = clean_text(
        value,
        “Website URL”,
        MAX_URL_LENGTH,
    )

    if any(char.isspace() for char in value):
        raise ValueError(
            “Website URL cannot contain whitespace.”
        )

    if “\\” in value:
        raise ValueError(
            “Website URL cannot contain backslashes.”
        )

    try:
        parsed = urlsplit(value)
        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError(
            “Website URL is malformed.”
        ) from exc

    if parsed.scheme.lower() not in {“https”, “http”}:
        raise ValueError(
            “Website must use HTTP or HTTPS.”
        )

    if not parsed.netloc or not hostname:
        raise ValueError(
            “Website URL must contain a hostname.”
        )

    if parsed.username is not None or parsed.password is not None:
        raise ValueError(
            “Website URL must not contain embedded credentials.”
        )

    if parsed.fragment:
        raise ValueError(
            “Website URL must not contain a fragment.”
        )

    if port is not None and not 1 <= port <= 65535:
        raise ValueError(
            “Website URL contains an invalid port.”
        )

    if any(
        char in value
        for char in (“\r”, “\n”, “\x00”)
    ):
        raise ValueError(
            “Website URL contains invalid characters.”
        )

    return value


def slugify(value: str) -> str:
    “””Create a filesystem-friendly campaign identifier.”””

    result = re.sub(
        r”[^a-z0-9]+”,
        “-“,
        value.lower(),
    ).strip(“-“)

    return result[:70] or “campaign”


def validate_start_date(value: str) -> date:
    “””Parse a strict ISO-8601 calendar date.”””

    try:
        parsed = date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError(
            “Start date must use YYYY-MM-DD format.”
        ) from exc

    if parsed.isoformat() != value:
        raise ValueError(
            “Start date must use YYYY-MM-DD format.”
        )

    if not 2000 <= parsed.year <= 9998:
        raise ValueError(
            “Start date year must be between 2000 and 9998.”
        )

    return parsed


# ============================================================
# SOCIAL MEDIA CAPTIONS
# ============================================================

def build_captions(
    brand: str,
    offer: str,
    website: str,
) -> dict[str, str]:
    “””Generate platform-specific social media drafts.”””

    return {
        “Instagram”: (
            “Planning your next education or career step? 🎓\n\n”
            f”Explore useful information and guidance with {brand}.\n\n”
            “Research your options, understand eligibility, “
            “and verify requirements with official institutions “
            “before making a decision.\n\n”
            f”Explore more: {website}\n\n”
            “#Education #CareerGuidance #Admissions “
            “#StudentResources #MedOrbits”
        ),

        “Facebook”: (
            “Looking for information about your next step?\n\n”
            f”{brand} brings together resources related to “
            f”{offer.lower()}.\n\n”
            “Compare available options, review eligibility, “
            “and verify important details with official sources.\n\n”
            f”Visit: {website}\n\n”
            “Share this resource with someone who may find it useful.”
        ),

        “LinkedIn”: (
            “Making an informed education or career decision “
            “starts with good research.\n\n”
            f”{brand} shares resources related to {offer.lower()}.\n\n”
            “Review entry requirements, timelines, and official “
            “sources before taking action.\n\n”
            f”Explore the resources: {website}\n\n”
            “#Education #CareerDevelopment #StudentResources”
        ),

        “YouTube”: (
            f”Explore education and career resources with {brand}.\n\n”
            f”In this video, we discuss {offer.lower()}.\n\n”
            “Always confirm eligibility, deadlines, fees, and “
            “admission requirements with the relevant official “
            “institution.\n\n”
            f”More resources: {website}\n\n”
            “Subscribe for more educational guides and useful updates.”
        ),
    }


# ============================================================
# PLATFORM STRATEGY
# ============================================================

def build_platform_strategy() -> list[dict[str, Any]]:
    “””Return organic platform recommendations.”””

    return [
        {
            “platform”: “Instagram”,
            “recommended_formats”: [
                “Reels”,
                “Carousels”,
                “Stories”,
                “Educational infographics”,
            ],
            “content_focus”: (
                “Short educational explainers, admission reminders, “
                “student checklists and visual guides.”
            ),
            “call_to_action”: (
                “Save this guide and explore the full resource.”
            ),
        },
        {
            “platform”: “Facebook”,
            “recommended_formats”: [
                “Educational posts”,
                “Short videos”,
                “Community discussions”,
                “Informational albums”,
            ],
            “content_focus”: (
                “Detailed explanations, FAQs, educational resources “
                “and community discussions.”
            ),
            “call_to_action”: (
                “Share this information with someone who may need it.”
            ),
        },
        {
            “platform”: “LinkedIn”,
            “recommended_formats”: [
                “Professional articles”,
                “Document posts”,
                “Industry insights”,
                “Career guidance”,
            ],
            “content_focus”: (
                “Career development, education planning, “
                “institutional information and professional insights.”
            ),
            “call_to_action”: (
                “Explore the resource and review official requirements.”
            ),
        },
        {
            “platform”: “YouTube”,
            “recommended_formats”: [
                “Shorts”,
                “Explainer videos”,
                “Tutorials”,
                “Educational series”,
            ],
            “content_focus”: (
                “Step-by-step admission guides, application “
                “explanations, FAQs and career education.”
            ),
            “call_to_action”: (
                “Subscribe for educational resources and updates.”
            ),
        },
    ]


# ============================================================
# SEO RECOMMENDATIONS
# ============================================================

def build_seo(
    brand: str,
    offer: str,
    website: str,
) -> dict[str, Any]:
    “””Build basic, non-guaranteed SEO recommendations.”””

    keywords = [
        “education guidance”,
        “admission information”,
        “career guidance”,
        “college research”,
        “student resources”,
        “education planning”,
        “college admission guidance”,
        “career development resources”,
        “admission eligibility”,
        “student application guidance”,
    ]

    title = f”{brand} | Education and Career Guidance”

    description = (
        f”Explore {offer.lower()} resources with {brand}. “
        “Review eligibility, compare options, and verify details “
        “with official sources.”
    )

    return {
        “website”: website,
        “suggested_title”: title[:60],
        “suggested_meta_description”: description[:160],
        “keyword_ideas”: keywords,
        “on_page_actions”: [
            “Give every important page a unique title and meta description.”,
            “Use headings that accurately describe page content.”,
            “Create useful internal links between related guides.”,
            “Compress images and provide descriptive alt text.”,
            “Ensure mobile usability and accessible navigation.”,
            “Keep course fees, deadlines and eligibility information current.”,
            “Add structured data only when it accurately describes the page.”,
            “Connect the website to Google Search Console.”,
            “Submit an accurate XML sitemap.”,
            “Use canonical URLs where duplicate pages exist.”,
            “Avoid keyword stuffing and misleading page titles.”,
            “Cite official sources for admission and regulatory information.”,
        ],
        “content_ideas”: [
            “How to research a college before applying”,
            “Understanding admission eligibility”,
            “Documents commonly needed for applications”,
            “How to compare course options”,
            “Questions to ask before choosing a college”,
            “How to verify official admission notifications”,
            “Career planning after graduation”,
        ],
        “note”: (
            “Keyword suggestions are ideas, not verified search volumes, “
            “rankings, or traffic guarantees.”
        ),
    }


# ============================================================
# ORGANIC PROMOTION IDEAS
# ============================================================

def build_promotion_ideas(
    brand: str,
    offer: str,
    website: str,
) -> list[dict[str, str]]:
    “””Generate practical organic promotion ideas.”””

    return [
        {
            “channel”: “Organic social media”,
            “action”: (
                f”Publish useful short videos and carousels about “
                f”{offer.lower()}. Use accurate captions and link “
                f”to the relevant resource on {website}.”
            ),
            “frequency”: “2–4 useful posts per week”,
            “cost”: “Free”,
        },
        {
            “channel”: “YouTube”,
            “action”: (
                “Create explainers, FAQs, application checklists “
                “and step-by-step guides.”
            ),
            “frequency”: “1 helpful video per week”,
            “cost”: “Free with existing equipment”,
        },
        {
            “channel”: “Community participation”,
            “action”: (
                “Answer relevant questions in student communities “
                “where participation and promotion are permitted. “
                “Disclose your affiliation.”
            ),
            “frequency”: “A few meaningful contributions per week”,
            “cost”: “Free”,
        },
        {
            “channel”: “Partnership outreach”,
            “action”: (
                “Approach colleges, educators, student clubs and “
                “career communities with a specific collaboration proposal.”
            ),
            “frequency”: “Personalized outreach each week”,
            “cost”: “Free to contact; partnerships may have costs”,
        },
        {
            “channel”: “Website content”,
            “action”: (
                “Publish accurate guides, checklists, FAQs and comparison “
                “pages. Cite official sources and update expired information.”
            ),
            “frequency”: “1–2 substantial resources per week”,
            “cost”: “Free if written in-house”,
        },
        {
            “channel”: “Voluntary referrals”,
            “action”: (
                “Invite users to voluntarily share useful resources. “
                “Never invent reviews or require positive testimonials.”
            ),
            “frequency”: “Occasional invitation where appropriate”,
            “cost”: “Free without incentives”,
        },
        {
            “channel”: “Google Business Profile”,
            “action”: (
                “If eligible as a real business, maintain accurate “
                “business details, hours, contact information and updates.”
            ),
            “frequency”: “Review details monthly”,
            “cost”: “Free profile; eligibility rules apply”,
        },
        {
            “channel”: “Educational collaborations”,
            “action”: (
                “Prepare a useful webinar, Q&A session or educational “
                “resource with a relevant educator or student organization.”
            ),
            “frequency”: “One collaboration proposal per week”,
            “cost”: “Free if partners contribute voluntarily”,
        },
    ]


# ============================================================
# REFERRAL STRATEGY
# ============================================================

def build_referral_ideas(
    brand: str,
    website: str,
) -> list[dict[str, str]]:
    “””Generate voluntary, privacy-conscious referral ideas.”””

    return [
        {
            “idea”: “Shareable educational guides”,
            “action”: (
                “Create practical admission checklists and guides “
                “that users can voluntarily share.”
            ),
            “safety”: (
                “Keep the information accurate and link to official sources.”
            ),
        },
        {
            “idea”: “Student resource recommendations”,
            “action”: (
                f”Invite users to share useful {brand} resources “
                “with friends who may need them.”
            ),
            “safety”: (
                “Do not require referrals or collect friends’ contact details.”
            ),
        },
        {
            “idea”: “Community resource page”,
            “action”: (
                f”Create a public page of useful educational resources: “
                f”{website}”
            ),
            “safety”: (
                “Avoid collecting personal information unnecessarily.”
            ),
        },
        {
            “idea”: “Educational Q&A sessions”,
            “action”: (
                “Host informational sessions with time for questions “
                “about education and career planning.”
            ),
            “safety”: (
                “Do not promise admission, employment or guaranteed outcomes.”
            ),
        },
    ]


# ============================================================
# CONTENT REPURPOSING
# ============================================================

def build_repurposing_ideas() -> list[dict[str, Any]]:
    “””Suggest ways to repurpose existing educational content.”””

    return [
        {
            “source”: “One detailed admission guide”,
            “repurposed_assets”: [
                “One YouTube explainer”,
                “Three short videos”,
                “One Instagram carousel”,
                “One LinkedIn document post”,
                “One Facebook educational post”,
                “Five FAQ answers”,
            ],
        },
        {
            “source”: “One student FAQ”,
            “repurposed_assets”: [
                “One short video”,
                “One question-and-answer post”,
                “One website FAQ entry”,
                “One infographic”,
            ],
        },
        {
            “source”: “One college comparison resource”,
            “repurposed_assets”: [
                “One comparison article”,
                “One visual comparison”,
                “One short explainer”,
                “One downloadable checklist”,
            ],
        },
        {
            “source”: “One career guidance article”,
            “repurposed_assets”: [
                “One LinkedIn article”,
                “Two short videos”,
                “One Instagram carousel”,
                “One newsletter topic”,
            ],
        },
    ]


# ============================================================
# SEVEN-DAY CALENDAR
# ============================================================

def build_calendar(
    brand: str,
    website: str,
    start_date: date | None = None,
) -> list[dict[str, str]]:
    “””Build a seven-day organic content calendar.”””

    first_day = start_date or date.today()

    tasks = [
        (
            “Educational carousel”,
            (
                “Explain one common admission or career question “
                “using verified facts.”
            ),
            “Instagram and Facebook”,
        ),
        (
            “Short video”,
            “Answer one frequently asked question in 30–60 seconds.”,
            “Instagram Reels and YouTube Shorts”,
        ),
        (
            “Useful guide”,
            “Publish a checklist or explainer with links to official sources.”,
            “Website and LinkedIn”,
        ),
        (
            “Community engagement”,
            “Answer relevant questions in communities that permit participation.”,
            “Student communities”,
        ),
        (
            “Myth versus fact”,
            “Correct one common misconception and cite an authoritative source.”,
            “Instagram and Facebook”,
        ),
        (
            “Partnership outreach”,
            “Prepare one tailored proposal for a relevant educator or organization.”,
            “Email or professional network”,
        ),
        (
            “Review and improve”,
            “Review available aggregate analytics and plan next week’s content.”,
            “All channels”,
        ),
    ]

    return [
        {
            “date”: (first_day + timedelta(days=index)).isoformat(),
            “day”: f”Day {index + 1}”,
            “brand”: brand,
            “content”: title,
            “action”: action,
            “channel”: channel,
            “destination”: website,
            “status”: “planned”,
        }
        for index, (title, action, channel) in enumerate(tasks)
    ]


# ============================================================
# CAMPAIGN BUILDER
# ============================================================

def build_campaign(
    brand: str,
    offer: str,
    website: str,
    start_date: date | None = None,
) -> dict[str, Any]:
    “””Build the complete organic promotion campaign.”””

    campaign_date = start_date or date.today()

    return {
        “tool”: TOOL_NAME,
        “version”: VERSION,
        “schema_version”: SCHEMA_VERSION,
        “generated_at”: datetime.now().astimezone().isoformat(),
        “campaign_name”: f”{slugify(brand)}-organic-promotion”,
        “campaign_start_date”: campaign_date.isoformat(),
        “campaign_duration_days”: 7,
        “status”: “draft”,
        “promotion_type”: “organic”,
        “paid_ad_spend”: 0,
        “brand”: brand,
        “offer”: offer,
        “website”: website,
        “target_audience”: [
            “Students researching education options”,
            “Applicants seeking admission information”,
            “People exploring career development resources”,
        ],
        “captions”: build_captions(
            brand,
            offer,
            website,
        ),
        “platform_strategy”: build_platform_strategy(),
        “seo”: build_seo(
            brand,
            offer,
            website,
        ),
        “promotion_ideas”: build_promotion_ideas(
            brand,
            offer,
            website,
        ),
        “referral_ideas”: build_referral_ideas(
            brand,
            website,
        ),
        “content_repurposing”: build_repurposing_ideas(),
        “calendar”: build_calendar(
            brand,
            website,
            campaign_date,
        ),
        “publishing_enabled”: False,
        “automation_enabled”: False,
        “personal_data_collection”: False,
        “safety_review_required”: True,
        “review_checklist”: [
            “Verify facts, fees, deadlines, eligibility and links.”,
            “Check platform rules and community promotion policies.”,
            “Obtain permission to use third-party images, logos and music.”,
            “Do not promise guaranteed admission, jobs, visas or outcomes.”,
            “Do not send unsolicited bulk messages or scrape contact details.”,
            “Disclose brand affiliation when relevant.”,
            “Review analytics without collecting unnecessary personal data.”,
            “Confirm that every published statistic has a reliable source.”,
            “Review all content before publication.”,
        ],
    }


# ============================================================
# MARKDOWN EXPORT
# ============================================================

def markdown_escape(value: Any) -> str:
    “””Escape Markdown table separators and line breaks.”””

    text_value = str(value)

    return (
        text_value
        .replace(“\\”, “\\\\”)
        .replace(“|”, r”\|”)
        .replace(“\r”, “ “)
        .replace(“\n”, “ “)
    )


def build_markdown_report(
    campaign: dict[str, Any],
) -> str:
    “””Render a complete campaign as a Markdown report.”””

    lines = [
        f”# {markdown_escape(campaign[‘brand’])} Organic Promotion Campaign”,
        “”,
        f”**Campaign:** {markdown_escape(campaign[‘campaign_name’])}”,
        f”**Website:** {markdown_escape(campaign[‘website’])}”,
        f”**Offer:** {markdown_escape(campaign[‘offer’])}”,
        f”**Start date:** {markdown_escape(campaign[‘campaign_start_date’])}”,
        “**Status:** Draft”,
        “**Paid advertising spend:** 0”,
        “”,
        “## Social Media Captions”,
        “”,
    ]

    for platform, caption in campaign[“captions”].items():
        lines.extend([
            f”### {markdown_escape(platform)}”,
            “”,
            caption,
            “”,
        ])

    seo = campaign[“seo”]

    lines.extend([
        “## SEO Recommendations”,
        “”,
        f”**Suggested title:** {markdown_escape(seo[‘suggested_title’])}”,
        “”,
        f”**Meta description:** {markdown_escape(seo[‘suggested_meta_description’])}”,
        “”,
        “**Keyword ideas:**”,
        “”,
    ])

    for keyword in seo[“keyword_ideas”]:
        lines.append(f”- {markdown_escape(keyword)}”)

    lines.extend([
        “”,
        “## Seven-Day Calendar”,
        “”,
        “| Date | Day | Content | Channel |”,
        “| — | — | — | — |”,
    ])

    for item in campaign[“calendar”]:
        cells = [
            markdown_escape(item[“date”]),
            markdown_escape(item[“day”]),
            markdown_escape(item[“content”]),
            markdown_escape(item[“channel”]),
        ]

        lines.append(“| “ + “ | “.join(cells) + “ |”)

    lines.extend([
        “”,
        “## Promotion Ideas”,
        “”,
    ])

    for item in campaign[“promotion_ideas”]:
        lines.extend([
            f”### {markdown_escape(item[‘channel’])}”,
            “”,
            item[“action”],
            “”,
            f”- Frequency: {markdown_escape(item[‘frequency’])}”,
            f”- Cost: {markdown_escape(item[‘cost’])}”,
            “”,
        ])

    lines.extend([
        “## Referral Ideas”,
        “”,
    ])

    for item in campaign[“referral_ideas”]:
        lines.extend([
            f”### {markdown_escape(item[‘idea’])}”,
            “”,
            item[“action”],
            “”,
            f”**Safety:** {item[‘safety’]}”,
            “”,
        ])

    lines.extend([
        “## Content Repurposing”,
        “”,
    ])

    for item in campaign[“content_repurposing”]:
        lines.extend([
            f”### {markdown_escape(item[‘source’])}”,
            “”,
        ])

        for asset in item[“repurposed_assets”]:
            lines.append(f”- {markdown_escape(asset)}”)

        lines.append(“”)

    lines.extend([
        “## Publication Review”,
        “”,
    ])

    for item in campaign[“review_checklist”]:
        lines.append(f”- [ ] {markdown_escape(item)}”)

    lines.extend([
        “”,
        “—“,
        “”,
        “Draft only. Human review is required before publication.”,
        “”,
    ])

    return “\n”.join(lines)


# ============================================================
# SAFE OUTPUT HANDLING
# ============================================================

def prepare_output_path(output: Path) -> Path:
    “””
    Prepare an output path.

    Reject symbolic-link directory components and existing files.
    Create missing parent directories when necessary.

    This is defensive path validation, not a guarantee against
    concurrent filesystem changes by another process.
    “””

    output = output.expanduser()

    if not output.is_absolute():
        output = Path.cwd() / output

    output = Path(os.path.abspath(os.fspath(output)))

    if output.name in {“”, “.”, “..”}:
        raise ValueError(“Invalid output filename.”)

    if len(output.name) > MAX_FILENAME_LENGTH:
        raise ValueError(“Output filename is too long.”)

    parent = output.parent
    current = Path(parent.anchor)

    for part in parent.parts[1:]:
        current = current / part

        try:
            if current.is_symlink():
                raise ValueError(
                    f”Symbolic-link output directory rejected: {current}”
                )

            if current.exists():
                if not current.is_dir():
                    raise ValueError(
                        “Output parent component is not a directory: “
                        f”{current}”
                    )
            else:
                current.mkdir()

        except OSError as exc:
            raise ValueError(
                f”Cannot prepare output directory {current}: {exc}”
            ) from exc

    if output.exists() or output.is_symlink():
        raise FileExistsError(
            “Output already exists; refusing to overwrite: “
            f”{output}”
        )

    return output


def write_new_file(
    output: Path,
    content: str,
) -> Path:
    “””Create a new UTF-8 file without overwriting an existing file.”””

    encoded = content.encode(“utf-8”)

    if len(encoded) > MAX_OUTPUT_BYTES:
        raise ValueError(
            “Generated output exceeds the 5 MB size limit.”
        )

    destination = prepare_output_path(output)

    flags = (
        os.O_WRONLY
        | os.O_CREAT
        | os.O_EXCL
        | getattr(os, “O_NOFOLLOW”, 0)
    )

    try:
        descriptor = os.open(
            destination,
            flags,
            stat.S_IRUSR | stat.S_IWUSR,
        )
    except FileExistsError:
        raise FileExistsError(
            “Output already exists; refusing to overwrite: “
            f”{destination}”
        ) from None

    try:
        with os.fdopen(
            descriptor,
            “wb”,
        ) as handle:
            descriptor = -1
            handle.write(encoded)
            handle.flush()
            os.fsync(handle.fileno())

    except OSError:
        # Do not silently leave a partially written report.
        # The path is removed only if it is still a regular file.
        try:
            if destination.is_file() and not destination.is_symlink():
                destination.unlink()
        except OSError:
            pass
        raise

    finally:
        if descriptor >= 0:
            os.close(descriptor)

    return destination


def save_json(
    data: Any,
    output: Path,
) -> Path:
    “””Serialize JSON and create a new report file.”””

    content = (
        json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
            allow_nan=False,
        )
        + “\n”
    )

    return write_new_file(
        output,
        content,
    )


def save_markdown(
    content: str,
    output: Path,
) -> Path:
    “””Create a new Markdown report file.”””

    return write_new_file(
        output,
        content,
    )


# ============================================================
# COMMAND-LINE ARGUMENTS
# ============================================================

def add_common_arguments(
    parser: argparse.ArgumentParser,
    suppress_defaults: bool = False,
) -> None:
    “””Add common options to the root parser or a subparser.”””

    suppressed = argparse.SUPPRESS

    parser.add_argument(
        “—brand”,
        default=suppressed if suppress_defaults else DEFAULT_BRAND,
        help=“Brand name.”,
    )

    parser.add_argument(
        “—offer”,
        default=suppressed if suppress_defaults else DEFAULT_OFFER,
        help=“Description of the service or offer.”,
    )

    parser.add_argument(
        “—website”,
        default=suppressed if suppress_defaults else DEFAULT_WEBSITE,
        help=“Public website URL.”,
    )

    parser.add_argument(
        “—start-date”,
        default=suppressed,
        help=“Campaign start date in YYYY-MM-DD format.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        default=suppressed,
        help=(
            “Output file path. Existing files are never overwritten. “
            “Defaults to reports/free-promotion.json for campaign/all.”
        ),
    )

    parser.add_argument(
        “—format”,
        choices=(“json”, “markdown”),
        default=suppressed if suppress_defaults else “json”,
        help=“Output format.”,
    )


def build_parser() -> argparse.ArgumentParser:
    “””Construct the command-line interface.”””

    parser = argparse.ArgumentParser(
        description=TOOL_NAME,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    add_common_arguments(parser)

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{TOOL_NAME} {VERSION}”,
    )

    subparsers = parser.add_subparsers(
        dest=“command”,
        required=True,
    )

    for command in COMMANDS:
        subparser = subparsers.add_parser(
            command,
            help=f”Generate {command} content.”,
        )

        # Suppressed subparser defaults preserve options supplied
        # before the subcommand while also accepting them after it.
        add_common_arguments(
            subparser,
            suppress_defaults=True,
        )

    return parser


# ============================================================
# COMMAND EXECUTION
# ============================================================

def generate_result(
    command: str,
    campaign: dict[str, Any],
) -> Any:
    “””Return the requested campaign component.”””

    if command in {“campaign”, “all”}:
        return campaign

    if command == “captions”:
        return campaign[“captions”]

    if command == “seo”:
        return campaign[“seo”]

    if command == “calendar”:
        return campaign[“calendar”]

    if command == “ideas”:
        return campaign[“promotion_ideas”]

    if command == “referrals”:
        return campaign[“referral_ideas”]

    if command == “repurpose”:
        return campaign[“content_repurposing”]

    raise ValueError(f”Unsupported command: {command}”)


def main() -> int:
    “””Run the selected toolkit command.”””

    parser = build_parser()
    args = parser.parse_args()

    try:
        brand = clean_text(
            args.brand,
            “Brand”,
            MAX_BRAND_LENGTH,
        )

        offer = clean_text(
            args.offer,
            “Offer”,
            MAX_OFFER_LENGTH,
        )

        website = validate_website(args.website)

        if args.start_date:
            start_date = validate_start_date(args.start_date)
        else:
            start_date = date.today()

        campaign = build_campaign(
            brand,
            offer,
            website,
            start_date,
        )

        result = generate_result(
            args.command,
            campaign,
        )

        if args.format == “markdown”:
            if args.command not in {“campaign”, “all”}:
                raise ValueError(
                    “Markdown format is available only for “
                    “campaign and all commands.”
                )

            output = args.output or Path(
                “reports/free-promotion.md”
            )

            if output.suffix.lower() != “.md”:
                output = output.with_suffix(“.md”)

            saved = save_markdown(
                build_markdown_report(campaign),
                output,
            )

            print(f”Markdown campaign report saved to: {saved}”)

        elif args.output is not None:
            saved = save_json(
                result,
                args.output,
            )

            print(f”JSON output saved to: {saved}”)

        elif args.command in {“campaign”, “all”}:
            saved = save_json(
                result,
                Path(“reports/free-promotion.json”),
            )

            print(f”JSON campaign report saved to: {saved}”)

        else:
            print(
                json.dumps(
                    result,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )

        print(
            “\nReminder: Review all generated content and verify “
            “education-related facts before publication.”
        )

        return 0

    except (OSError, ValueError) as exc:
        print(
            f”{TOOL_NAME}: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())