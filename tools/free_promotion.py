
#!/usr/bin/env python3
“””
MedOrbits Free Promotion Toolkit
================================

File: tools/free_promotion.py
Version: 2.0.0
Python: >=3.10

PURPOSE
-——
Generate organic marketing assets for MedOrbits without paid advertising.

FEATURES
———
- Instagram, Facebook, LinkedIn and YouTube captions.
- SEO metadata and keyword suggestions.
- Organic promotion and community outreach ideas.
- Seven-day organic marketing calendar.
- Referral and content repurposing strategies.
- Campaign planning JSON export.
- Custom brand, offer, website and campaign start date.
- Optional Markdown campaign report.
- Bounded and safe output handling.

SAFETY
——
- No paid advertising or spending.
- No automated posting.
- No scraping or unsolicited bulk messaging.
- No fabricated testimonials, rankings or statistics.
- No guaranteed admission, employment or visa claims.
- No collection of personal information.
- Existing reports are never overwritten.
- Drafts require human review before publication.

USAGE
——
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


TOOL_NAME = “MedOrbits Free Promotion Toolkit”
VERSION = “2.0.0”

DEFAULT_BRAND = “MedOrbits”
DEFAULT_WEBSITE = “https://medorbits.in/“
DEFAULT_OFFER = “Education, admission, and career guidance”

PLATFORMS = (
    “Instagram”,
    “Facebook”,
    “LinkedIn”,
    “YouTube”,
)

MAX_OUTPUT_BYTES = 5 * 1024 * 1024
MAX_BRAND_LENGTH = 100
MAX_OFFER_LENGTH = 200
MAX_URL_LENGTH = 2048
MAX_CAMPAIGN_DAYS = 30

INVALID_FILENAME_PATTERN = re.compile(r”[^a-zA-Z0-9._-]+”)


# —————————————————————————
# Input validation
# —————————————————————————

def clean_text(
    value: str,
    field: str,
    limit: int = 300,
) -> str:
    if not isinstance(value, str):
        raise ValueError(f”{field} must be text.”)

    value = value.strip()

    if not value:
        raise ValueError(f”{field} cannot be empty.”)

    if len(value) > limit:
        raise ValueError(
            f”{field} cannot exceed {limit} characters.”
        )

    if any(ord(char) < 32 and char not in “\t\n\r” for char in value):
        raise ValueError(
            f”{field} contains invalid control characters.”
        )

    if “\x00” in value:
        raise ValueError(
            f”{field} contains an invalid character.”
        )

    return value


def validate_website(value: str) -> str:
    value = clean_text(
        value,
        “Website URL”,
        MAX_URL_LENGTH,
    )

    if any(char.isspace() for char in value):
        raise ValueError(
            “Website URL cannot contain whitespace.”
        )

    try:
        parsed = urlsplit(value)

        hostname = parsed.hostname
        port = parsed.port
    except ValueError as exc:
        raise ValueError(
            “Website URL is malformed.”
        ) from exc

    if parsed.scheme not in {“https”, “http”}:
        raise ValueError(
            “Website must use HTTP or HTTPS.”
        )

    if not hostname:
        raise ValueError(
            “Website URL must contain a hostname.”
        )

    if parsed.username or parsed.password:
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

    return value


def slugify(value: str) -> str:
    result = re.sub(
        r”[^a-z0-9]+”,
        “-“,
        value.lower(),
    ).strip(“-“)

    return result[:70] or “campaign”


def validate_start_date(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError(
            “Start date must use YYYY-MM-DD format.”
        ) from exc


# —————————————————————————
# Social media captions
# —————————————————————————

def build_captions(
    brand: str,
    offer: str,
    website: str,
) -> dict[str, str]:
    “””Generate platform-specific social media drafts.”””

    return {
        “Instagram”: (
            f”Planning your next education or career step? 🎓\n\n”
            f”Explore useful information and guidance with {brand}.\n\n”
            f”Research your options, understand eligibility, “
            f”and verify requirements with official institutions “
            f”before making a decision.\n\n”
            f”Explore more: {website}\n\n”
            f”#Education #CareerGuidance #Admissions “
            f”#StudentResources #MedOrbits”
        ),

        “Facebook”: (
            f”Looking for information about your next step?\n\n”
            f”{brand} brings together resources related to “
            f”{offer.lower()}.\n\n”
            f”Compare available options, review eligibility, “
            f”and verify important details with official sources.\n\n”
            f”Visit: {website}\n\n”
            f”Share this resource with someone who may find it useful.”
        ),

        “LinkedIn”: (
            f”Making an informed education or career decision “
            f”starts with good research.\n\n”
            f”{brand} shares resources related to “
            f”{offer.lower()}.\n\n”
            f”Review entry requirements, timelines, and official “
            f”sources before taking action.\n\n”
            f”Explore the resources: {website}\n\n”
            f”#Education #CareerDevelopment #StudentResources”
        ),

        “YouTube”: (
            f”Explore education and career resources with {brand}.\n\n”
            f”In this video, we discuss {offer.lower()}.\n\n”
            f”Always confirm eligibility, deadlines, fees, and “
            f”admission requirements with the relevant official “
            f”institution.\n\n”
            f”More resources: {website}\n\n”
            f”Subscribe for more educational guides and useful updates.”
        ),
    }


# —————————————————————————
# Platform-specific content suggestions
# —————————————————————————

def build_platform_strategy() -> list[dict[str, Any]]:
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


# —————————————————————————
# SEO recommendations
# —————————————————————————

def build_seo(
    brand: str,
    offer: str,
    website: str,
) -> dict[str, Any]:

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


# —————————————————————————
# Organic promotion ideas
# —————————————————————————

def build_promotion_ideas(
    brand: str,
    offer: str,
    website: str,
) -> list[dict[str, str]]:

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


# —————————————————————————
# Referral strategy
# —————————————————————————

def build_referral_ideas(
    brand: str,
    website: str,
) -> list[dict[str, str]]:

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


# —————————————————————————
# Content repurposing
# —————————————————————————

def build_repurposing_ideas() -> list[dict[str, Any]]:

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


# —————————————————————————
# Seven-day calendar
# —————————————————————————

def build_calendar(
    brand: str,
    website: str,
    start_date: date | None = None,
) -> list[dict[str, str]]:

    today = start_date or date.today()

    tasks = [
        (
            “Educational carousel”,
            “Explain one common admission or career question using verified facts.”,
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
            “date”: (
                today + timedelta(days=index)
            ).isoformat(),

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


# —————————————————————————
# Campaign builder
# —————————————————————————

def build_campaign(
    brand: str,
    offer: str,
    website: str,
    start_date: date | None = None,
) -> dict[str, Any]:

    return {
        “tool”: TOOL_NAME,
        “version”: VERSION,
        “schema_version”: “2.0”,

        “generated_at”: datetime.now().astimezone().isoformat(),

        “campaign_name”: (
            f”{slugify(brand)}-organic-promotion”
        ),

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
            start_date,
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


# —————————————————————————
# Markdown export
# —————————————————————————

def markdown_escape(value: str) -> str:
    return value.replace(“|”, “\\|”).replace(“\n”, “ “)


def build_markdown_report(
    campaign: dict[str, Any],
) -> str:

    lines = [
        f”# {campaign[‘brand’]} Organic Promotion Campaign”,
        “”,
        f”**Campaign:** {campaign[‘campaign_name’]}”,
        f”**Website:** {campaign[‘website’]}”,
        f”**Offer:** {campaign[‘offer’]}”,
        “**Status:** Draft”,
        “**Paid advertising spend:** 0”,
        “”,
        “## Social Media Captions”,
        “”,
    ]

    for platform, caption in campaign[“captions”].items():
        lines.extend([
            f”### {platform}”,
            “”,
            caption,
            “”,
        ])

    lines.extend([
        “## SEO Recommendations”,
        “”,
        f”**Suggested title:** {campaign[‘seo’][‘suggested_title’]}”,
        “”,
        f”**Meta description:** {campaign[‘seo’][‘suggested_meta_description’]}”,
        “”,
        “**Keyword ideas:**”,
        “”,
    ])

    for keyword in campaign[“seo”][“keyword_ideas”]:
        lines.append(f”- {markdown_escape(keyword)}”)

    lines.extend([
        “”,
        “## Seven-Day Calendar”,
        “”,
        “| Date | Day | Content | Channel |”,
        “|—|—|—|—|”,
    ])

    for item in campaign[“calendar”]:
        lines.append(
            “| “
            + “ | “.join([
                markdown_escape(item[“date”]),
                markdown_escape(item[“day”]),
                markdown_escape(item[“content”]),
                markdown_escape(item[“channel”]),
            ])
            + “ |”
        )

    lines.extend([
        “”,
        “## Promotion Ideas”,
        “”,
    ])

    for item in campaign[“promotion_ideas”]:
        lines.extend([
            f”### {item[‘channel’]}”,
            “”,
            item[“action”],
            “”,
            f”- Frequency: {item[‘frequency’]}”,
            f”- Cost: {item[‘cost’]}”,
            “”,
        ])

    lines.extend([
        “## Publication Review”,
        “”,
    ])

    for item in campaign[“review_checklist”]:
        lines.append(f”- [ ] {item}”)

    lines.extend([
        “”,
        “—“,
        “”,
        “Draft only. Human review is required before publication.”,
        “”,
    ])

    return “\n”.join(lines)


# —————————————————————————
# Safe output handling
# —————————————————————————

def validate_output_path(output: Path) -> Path:

    output = output.expanduser()

    if not output.is_absolute():
        output = Path.cwd() / output

    parent = output.parent

    if not parent.exists():
        parent.mkdir(
            parents=True,
            exist_ok=True,
        )

    resolved_parent = parent.resolve(strict=True)

    if not resolved_parent.is_dir():
        raise ValueError(
            “Output parent must be a directory.”
        )

    destination = resolved_parent / output.name

    if destination.exists() or destination.is_symlink():
        raise FileExistsError(
            “Output already exists. Choose a different filename.”
        )

    if len(destination.name) > 180:
        raise ValueError(
            “Output filename is too long.”
        )

    if destination.name in {“”, “.”, “..”}:
        raise ValueError(
            “Invalid output filename.”
        )

    return destination


def save_json(
    data: dict[str, Any],
    output: Path,
) -> Path:

    destination = validate_output_path(output)

    content = (
        json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
        )
        + “\n”
    )

    encoded = content.encode(“utf-8”)

    if len(encoded) > MAX_OUTPUT_BYTES:
        raise ValueError(
            “Generated JSON exceeds the output size limit.”
        )

    flags = (
        os.O_WRONLY
        | os.O_CREAT
        | os.O_EXCL
        | getattr(os, “O_NOFOLLOW”, 0)
    )

    descriptor = os.open(
        destination,
        flags,
        stat.S_IRUSR | stat.S_IWUSR,
    )

    try:
        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as handle:
            descriptor = -1
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

    finally:
        if descriptor >= 0:
            os.close(descriptor)

    return destination


def save_markdown(
    content: str,
    output: Path,
) -> Path:

    destination = validate_output_path(output)

    encoded = content.encode(“utf-8”)

    if len(encoded) > MAX_OUTPUT_BYTES:
        raise ValueError(
            “Generated Markdown exceeds the output size limit.”
        )

    flags = (
        os.O_WRONLY
        | os.O_CREAT
        | os.O_EXCL
        | getattr(os, “O_NOFOLLOW”, 0)
    )

    descriptor = os.open(
        destination,
        flags,
        stat.S_IRUSR | stat.S_IWUSR,
    )

    try:
        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as handle:
            descriptor = -1
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

    finally:
        if descriptor >= 0:
            os.close(descriptor)

    return destination


# —————————————————————————
# CLI
# —————————————————————————

def parse_args() -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=TOOL_NAME,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—brand”,
        default=DEFAULT_BRAND,
        help=“Brand name.”,
    )

    parser.add_argument(
        “—offer”,
        default=DEFAULT_OFFER,
        help=“Description of the service or offer.”,
    )

    parser.add_argument(
        “—website”,
        default=DEFAULT_WEBSITE,
        help=“Public website URL.”,
    )

    parser.add_argument(
        “—start-date”,
        default=None,
        help=“Campaign start date in YYYY-MM-DD format.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        default=Path(“reports/free-promotion.json”),
        help=“Output path. Existing files are never overwritten.”,
    )

    parser.add_argument(
        “—format”,
        choices=(“json”, “markdown”),
        default=“json”,
        help=“Export format for campaign and all commands.”,
    )

    subparsers = parser.add_subparsers(
        dest=“command”,
        required=True,
    )

    commands = (
        “campaign”,
        “captions”,
        “seo”,
        “calendar”,
        “ideas”,
        “referrals”,
        “repurpose”,
        “all”,
    )

    for command in commands:
        subparsers.add_parser(
            command,
            help=f”Generate {command} content.”,
        )

    return parser.parse_args()


# —————————————————————————
# Command execution
# —————————————————————————

def main() -> int:

    args = parse_args()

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

        start_date = (
            validate_start_date(args.start_date)
            if args.start_date
            else date.today()
        )

        campaign = build_campaign(
            brand,
            offer,
            website,
            start_date,
        )

        if args.command == “campaign”:

            result = {
                “tool”: TOOL_NAME,
                “version”: VERSION,
                “campaign_name”: campaign[“campaign_name”],
                “brand”: brand,
                “offer”: offer,
                “website”: website,
                “promotion_type”: “organic”,
                “paid_ad_spend”: 0,
                “publishing_enabled”: False,
                “review_checklist”: campaign[“review_checklist”],
            }

        elif args.command == “captions”:
            result = campaign[“captions”]

        elif args.command == “seo”:
            result = campaign[“seo”]

        elif args.command == “calendar”:
            result = campaign[“calendar”]

        elif args.command == “ideas”:
            result = campaign[“promotion_ideas”]

        elif args.command == “referrals”:
            result = campaign[“referral_ideas”]

        elif args.command == “repurpose”:
            result = campaign[“content_repurposing”]

        elif args.command == “all”:
            result = campaign

        else:
            raise ValueError(
                “Unsupported command.”
            )

        if args.command in {“campaign”, “all”}:

            if args.format == “markdown”:
                content = build_markdown_report(result)

                output = args.output.with_suffix(“.md”)

                saved = save_markdown(
                    content,
                    output,
                )

            else:
                saved = save_json(
                    result,
                    args.output,
                )

            print(f”Draft saved to: {saved}”)

        else:
            print(
                json.dumps(
                    result,
                    indent=2,
                    ensure_ascii=False,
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
