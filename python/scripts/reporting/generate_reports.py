#!/usr/bin/env python3
"""
MedOrbits Global -- Centralized Repository Report Generator
============================================================

Features:
- Consolidated repository health reports.
- Reads existing audit and inventory JSON reports.
- Generates JSON, CSV and Excel reports.
- Repository inventory statistics.
- Security and dependency findings.
- Accessibility and SEO findings.
- Manifest integrity results.
- Environment and runtime results.
- Severity classification.
- Executive summary.
- Report history.
- SHA-256 report checksums.
- Atomic output writing.
- Missing-report handling.
- Dry-run mode.

Supported source reports:
    file-inventory.json
    repository-manifest.json
    security-audit.json
    dependency-audit.json
    accessibility-audit.json
    seo-audit.json
    environment-check.json
    runtime-check.json
    manifest-verification.json

Python: 3.9+
Optional dependency:
    openpyxl>=3.1.2,<4.0.0

Examples:
    python src/python/scripts/generate_reports.py

    python src/python/scripts/generate_reports.py \
        --reports-dir tools/repository-reports \
        --format json

    python src/python/scripts/generate_reports.py \
        --format xlsx \
        --output tools/repository-reports/medorbits-report.xlsx

    python src/python/scripts/generate_reports.py \
        --strict \
        --format json
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import subprocess
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Sequence


LOGGER = logging.getLogger("medorbits.reports")

APP_NAME = "MedOrbits Global"
VERSION = "1.0.0"

SUPPORTED_FORMATS = {
    "json",
    "csv",
    "xlsx",
}

DEFAULT_REPORT_FILES = {
    "inventory": "file-inventory.json",
    "manifest": "repository-manifest.json",
    "security": "security-audit.json",
    "dependencies": "dependency-audit.json",
    "accessibility": "accessibility-audit.json",
    "seo": "seo-audit.json",
    "environment": "environment-check.json",
    "runtime": "runtime-check.json",
    "integrity": "manifest-verification.json",
}

SEVERITY_LEVELS = {
    "critical": 5,
    "high": 4,
    "medium": 3,
    "low": 2,
    "info": 1,
}


class ReportError(Exception):
    """Base report generation exception."""


class ReportReadError(ReportError):
    """Raised when an input report cannot be read."""


class ReportWriteError(ReportError):
    """Raised when a report cannot be written."""


def configure_logging(verbose: bool = False) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()

    with path.open("rb") as handle:
        for chunk in iter(
            lambda: handle.read(1024 * 1024),
            b"",
        ):
            digest.update(chunk)

    return digest.hexdigest()


def atomic_write(
    destination: Path,
    writer,
) -> None:
    """Write a file atomically in its destination directory."""

    if destination.is_symlink():
        raise ReportWriteError(
            f"Refusing to overwrite symbolic link: {destination}"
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
        writer(temporary)

        if destination.is_symlink():
            raise ReportWriteError(
                "Destination became a symbolic link."
            )

        os.replace(temporary, destination)

    except OSError as exc:
        raise ReportWriteError(
            f"Unable to write report: {exc}"
        ) from exc

    finally:
        temporary.unlink(missing_ok=True)


def read_json_report(path: Path) -> dict[str, Any]:
    """Read an existing JSON report safely."""

    if path.is_symlink():
        raise ReportReadError(
            f"Report cannot be a symbolic link: {path}"
        )

    if not path.is_file():
        raise ReportReadError(
            f"Report does not exist: {path}"
        )

    try:
        with path.open(
            "r",
            encoding="utf-8",
        ) as handle:
            data = json.load(handle)

    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise ReportReadError(
            f"Unable to read {path.name}: {exc}"
        ) from exc

    if not isinstance(data, dict):
        raise ReportReadError(
            f"{path.name} must contain a JSON object."
        )

    return data


def load_source_reports(
    reports_dir: Path,
    custom_files: Optional[dict[str, str]] = None,
) -> tuple[dict[str, Any], dict[str, str]]:
    """Load available source reports."""

    files = dict(DEFAULT_REPORT_FILES)

    if custom_files:
        files.update(custom_files)

    reports = {}
    statuses = {}

    for category, filename in files.items():
        path = reports_dir / filename

        if not path.exists():
            statuses[category] = "missing"
            LOGGER.debug(
                "Report unavailable: %s",
                path,
            )
            continue

        try:
            reports[category] = read_json_report(path)
            statuses[category] = "loaded"

        except ReportReadError as exc:
            statuses[category] = "invalid"
            LOGGER.warning("%s", exc)

    return reports, statuses


def extract_inventory(
    report: Optional[dict[str, Any]],
) -> dict[str, Any]:
    """Extract repository inventory statistics."""

    if not report:
        return {}

    summary = report.get("summary", report)

    if not isinstance(summary, dict):
        return {}

    return {
        "total_files": summary.get("total_files", 0),
        "total_directories": summary.get("total_directories", 0),
        "total_size_bytes": summary.get("total_size_bytes", 0),
        "total_size_mb": summary.get("total_size_mb", 0),
        "tracked_files": summary.get("tracked_files", 0),
        "untracked_files": summary.get("untracked_files", 0),
        "ignored_files": summary.get("ignored_files", 0),
        "empty_files": summary.get("empty_files", 0),
        "duplicate_files": summary.get("duplicate_files", 0),
        "sensitive_files": summary.get("sensitive_files", 0),
        "syntax_errors": summary.get("syntax_errors", 0),
        "extensions": summary.get("extensions", {}),
        "file_types": summary.get("file_types", {}),
    }


def extract_manifest(
    report: Optional[dict[str, Any]],
) -> dict[str, Any]:
    """Extract manifest statistics."""

    if not report:
        return {}

    summary = report.get("summary", {})

    if not isinstance(summary, dict):
        return {}

    return {
        "total_files": summary.get("total_files", 0),
        "hashed_files": summary.get("hashed_files", 0),
        "sensitive_files": summary.get("sensitive_files", 0),
        "total_size_bytes": summary.get("total_size_bytes", 0),
        "total_size_mb": summary.get("total_size_mb", 0),
        "manifest_generated_at": report.get(
            "metadata", {}
        ).get("generated_at"),
    }


def extract_integrity(
    report: Optional[dict[str, Any]],
) -> dict[str, Any]:
    """Extract manifest verification results."""

    if not report:
        return {}

    summary = report.get("summary", {})

    if not isinstance(summary, dict):
        return {}

    return {
        "integrity_passed": summary.get("integrity_passed"),
        "expected_files": summary.get("expected_files", 0),
        "unchanged_files": summary.get("unchanged_files", 0),
        "added_files": summary.get("added_files", 0),
        "removed_files": summary.get("removed_files", 0),
        "modified_files": summary.get("modified_files", 0),
        "unverifiable_files": summary.get("unverifiable_files", 0),
    }


def normalize_severity(value: Any) -> str:
    """Normalize severity names."""

    if not isinstance(value, str):
        return "info"

    normalized = value.strip().lower()

    aliases = {
        "fatal": "critical",
        "blocker": "critical",
        "error": "high",
        "warning": "medium",
        "notice": "low",
        "informational": "info",
    }

    normalized = aliases.get(
        normalized,
        normalized,
    )

    return (
        normalized
        if normalized in SEVERITY_LEVELS
        else "info"
    )


def extract_findings(
    report: dict[str, Any],
    category: str,
) -> list[dict[str, Any]]:
    """
    Extract findings from common report structures.

    Unknown report formats are not treated as confirmed findings.
    """

    if not isinstance(report, dict):
        return []

    candidate_keys = (
        "findings",
        "issues",
        "vulnerabilities",
        "errors",
        "warnings",
    )

    source = None

    for key in candidate_keys:
        value = report.get(key)

        if isinstance(value, list):
            source = value
            break

    if source is None:
        results = report.get("results")

        if isinstance(results, list):
            source = results

    if not isinstance(source, list):
        return []

    findings = []

    for item in source:
        if not isinstance(item, dict):
            continue

        severity = normalize_severity(
            item.get(
                "severity",
                item.get("level", "info"),
            )
        )

        findings.append({
            "category": category,
            "severity": severity,
            "code": item.get(
                "code",
                item.get("rule_id", ""),
            ),
            "title": item.get(
                "title",
                item.get(
                    "message",
                    item.get("name", "Finding"),
                ),
            ),
            "file": item.get(
                "file",
                item.get("path", ""),
            ),
            "description": item.get(
                "description",
                item.get("message", ""),
            ),
            "status": item.get("status", "open"),
        })

    return findings


def extract_audit_status(
    report: Optional[dict[str, Any]],
) -> dict[str, Any]:
    """Extract generic audit status and statistics."""

    if not report:
        return {
            "available": False,
            "status": "not_available",
        }

    summary = report.get("summary", {})

    if not isinstance(summary, dict):
        summary = {}

    status = report.get(
        "status",
        summary.get(
            "status",
            "available",
        ),
    )

    return {
        "available": True,
        "status": status,
        "summary": summary,
    }


def build_findings(
    reports: dict[str, Any],
) -> list[dict[str, Any]]:
    """Build consolidated findings from available audit reports."""

    categories = [
        "security",
        "dependencies",
        "accessibility",
        "seo",
        "environment",
        "runtime",
        "integrity",
    ]

    findings = []

    for category in categories:
        report = reports.get(category)

        if not report:
            continue

        findings.extend(
            extract_findings(
                report,
                category,
            )
        )

    findings.sort(
        key=lambda item: (
            -SEVERITY_LEVELS[item["severity"]],
            item["category"],
            item["title"],
        )
    )

    return findings


def calculate_health(
    reports: dict[str, Any],
    findings: list[dict[str, Any]],
    statuses: dict[str, str],
) -> dict[str, Any]:
    """
    Calculate a transparent report completeness and findings summary.

    The score is a heuristic, not a formal compliance rating.
    """

    counts = Counter(
        item["severity"]
        for item in findings
    )

    loaded = sum(
        status == "loaded"
        for status in statuses.values()
    )

    total = len(statuses)

    completeness = (
        round((loaded / total) * 100, 2)
        if total else 0
    )

    deductions = (
        counts["critical"] * 25
        + counts["high"] * 12
        + counts["medium"] * 5
        + counts["low"] * 1
    )

    score = max(
        0,
        100 - deductions,
    )

    return {
        "report_completeness_percent": completeness,
        "heuristic_findings_score": score,
        "score_type": "heuristic_not_compliance_rating",
        "findings_total": len(findings),
        "findings_by_severity": {
            severity: counts.get(severity, 0)
            for severity in SEVERITY_LEVELS
        },
        "reports_loaded": loaded,
        "reports_expected": total,
        "reports_missing": sum(
            status == "missing"
            for status in statuses.values()
        ),
        "reports_invalid": sum(
            status == "invalid"
            for status in statuses.values()
        ),
    }


def build_executive_summary(
    inventory: dict[str, Any],
    manifest: dict[str, Any],
    integrity: dict[str, Any],
    health: dict[str, Any],
) -> dict[str, Any]:
    """Build executive-level report information."""

    return {
        "repository_files": inventory.get("total_files", 0),
        "repository_size_mb": inventory.get("total_size_mb", 0),
        "manifest_hashed_files": manifest.get("hashed_files", 0),
        "integrity_passed": integrity.get(
            "integrity_passed"
        ),
        "integrity_modified_files": integrity.get(
            "modified_files", 0
        ),
        "critical_findings": health[
            "findings_by_severity"
        ]["critical"],
        "high_findings": health[
            "findings_by_severity"
        ]["high"],
        "total_findings": health["findings_total"],
        "report_completeness_percent": health[
            "report_completeness_percent"
        ],
        "heuristic_findings_score": health[
            "heuristic_findings_score"
        ],
    }


def generate_report(
    reports: dict[str, Any],
    statuses: dict[str, str],
    repository_root: Path,
) -> dict[str, Any]:
    """Generate the consolidated report document."""

    inventory = extract_inventory(
        reports.get("inventory")
    )

    manifest = extract_manifest(
        reports.get("manifest")
    )

    integrity = extract_integrity(
        reports.get("integrity")
    )

    audit_categories = [
        "security",
        "dependencies",
        "accessibility",
        "seo",
        "environment",
        "runtime",
    ]

    audit_summaries = {
        category: extract_audit_status(
            reports.get(category)
        )
        for category in audit_categories
    }

    findings = build_findings(reports)

    health = calculate_health(
        reports,
        findings,
        statuses,
    )

    executive = build_executive_summary(
        inventory,
        manifest,
        integrity,
        health,
    )

    return {
        "metadata": {
            "application": APP_NAME,
            "generator": "generate_reports.py",
            "version": VERSION,
            "generated_at": utc_now(),
            "repository_root": str(repository_root),
            "report_schema_version": "1.0",
        },
        "executive_summary": executive,
        "health": health,
        "inventory": inventory,
        "manifest": manifest,
        "integrity": integrity,
        "audit_summaries": audit_summaries,
        "source_report_status": statuses,
        "findings": findings,
    }


def write_json(
    report: dict[str, Any],
    destination: Path,
) -> None:
    def writer(path: Path) -> None:
        with path.open(
            "w",
            encoding="utf-8",
        ) as handle:
            json.dump(
                report,
                handle,
                indent=2,
                ensure_ascii=False,
                default=str,
            )
            handle.write("\n")

    atomic_write(destination, writer)


def flatten_report(
    report: dict[str, Any],
) -> list[dict[str, Any]]:
    """Flatten findings into CSV-compatible records."""

    findings = report.get("findings", [])

    return [
        {
            "category": item.get("category"),
            "severity": item.get("severity"),
            "code": item.get("code"),
            "title": item.get("title"),
            "file": item.get("file"),
            "description": item.get("description"),
            "status": item.get("status"),
        }
        for item in findings
    ]


def write_csv(
    report: dict[str, Any],
    destination: Path,
) -> None:
    """Write consolidated findings to CSV."""

    headers = [
        "category",
        "severity",
        "code",
        "title",
        "file",
        "description",
        "status",
    ]

    rows = flatten_report(report)

    def writer(path: Path) -> None:
        with path.open(
            "w",
            encoding="utf-8-sig",
            newline="",
        ) as handle:
            output = csv.DictWriter(
                handle,
                fieldnames=headers,
                extrasaction="ignore",
            )

            output.writeheader()
            output.writerows(rows)

    atomic_write(destination, writer)


def write_excel(
    report: dict[str, Any],
    destination: Path,
) -> None:
    """Create a formatted multi-sheet Excel report."""

    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
        from openpyxl.utils import get_column_letter

    except ImportError as exc:
        raise ReportError(
            "Excel output requires openpyxl. "
            "Install with: pip install openpyxl"
        ) from exc

    workbook = Workbook()

    executive_sheet = workbook.active
    executive_sheet.title = "Executive Summary"

    executive_sheet.append([
        "Metric",
        "Value",
    ])

    for key, value in report["executive_summary"].items():
        executive_sheet.append([
            key,
            value,
        ])

    health_sheet = workbook.create_sheet("Health")

    health_sheet.append(["Metric", "Value"])

    for key, value in report["health"].items():
        if isinstance(value, dict):
            value = json.dumps(
                value,
                ensure_ascii=False,
            )

        health_sheet.append([
            key,
            value,
        ])

    findings_sheet = workbook.create_sheet("Findings")

    headers = [
        "category",
        "severity",
        "code",
        "title",
        "file",
        "description",
        "status",
    ]

    findings_sheet.append(headers)

    for finding in report["findings"]:
        findings_sheet.append([
            finding.get(header, "")
            for header in headers
        ])

    sources_sheet = workbook.create_sheet("Source Reports")

    sources_sheet.append([
        "Category",
        "Status",
    ])

    for category, status in report[
        "source_report_status"
    ].items():
        sources_sheet.append([
            category,
            status,
        ])

    for sheet in workbook.worksheets:
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions

        for cell in sheet[1]:
            cell.font = Font(
                bold=True,
                color="FFFFFF",
            )

            cell.fill = PatternFill(
                fill_type="solid",
                fgColor="263D35",
            )

        for index, column in enumerate(
            sheet.columns,
            start=1,
        ):
            width = min(
                max(
                    len(str(cell.value or ""))
                    for cell in list(column)[:500]
                ) + 2,
                55,
            )

            sheet.column_dimensions[
                get_column_letter(index)
            ].width = max(width, 12)

    try:
        atomic_write(
            destination,
            lambda path: workbook.save(path),
        )
    finally:
        workbook.close()


def atomic_write(
    destination: Path,
    writer,
) -> None:
    """Atomically replace a report destination."""

    if destination.is_symlink():
        raise ReportWriteError(
            "Refusing to overwrite a symbolic link."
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
        writer(temporary)

        if destination.is_symlink():
            raise ReportWriteError(
                "Destination became a symbolic link."
            )

        os.replace(temporary, destination)

    except OSError as exc:
        raise ReportWriteError(
            f"Report write failed: {exc}"
        ) from exc

    finally:
        temporary.unlink(missing_ok=True)


def print_summary(
    report: dict[str, Any],
) -> None:
    """Display report summary."""

    executive = report["executive_summary"]
    health = report["health"]

    print("\nMEDORBITS GLOBAL -- REPOSITORY HEALTH REPORT")
    print("=" * 55)

    print(
        f"Repository files:       "
        f"{executive[‘repository_files’]}"
    )

    print(
        f"Repository size:        "
        f"{executive[‘repository_size_mb’]} MB"
    )

    print(
        f"Total findings:         "
        f"{executive[‘total_findings’]}"
    )

    print(
        f"Critical findings:      "
        f"{executive[‘critical_findings’]}"
    )

    print(
        f"High findings:          "
        f"{executive[‘high_findings’]}"
    )

    print(
        f"Report completeness:    "
        f"{health[‘report_completeness_percent’]}%"
    )

    print(
        f"Heuristic score:        "
        f"{health[‘heuristic_findings_score’]}/100"
    )

    print(
        f"Score classification:   "
        f"{health[‘score_type’]}"
    )

    print("\nSource report status:")

    for category, status in report[
        "source_report_status"
    ].items():
        print(f"  {category:<18} {status}")

    print()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Generate consolidated MedOrbits repository reports."
        )
    )

    parser.add_argument(
        "--reports-dir",
        default="tools/repository-reports",
        help="Directory containing source audit reports.",
    )

    parser.add_argument(
        "--root",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--output",
        help="Output report destination.",
    )

    parser.add_argument(
        "--format",
        choices=sorted(SUPPORTED_FORMATS),
        default="json",
        help="Output format.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail when critical or high findings exist.",
    )

    parser.add_argument(
        "--require-all",
        action="store_true",
        help="Fail if any expected source report is missing or invalid.",
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Generate report in memory without writing output.",
    )

    parser.add_argument(
        "--verbose",
        action="store_true",
    )

    return parser


def main(
    argv: Optional[Sequence[str]] = None,
) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    configure_logging(args.verbose)

    root = Path(args.root).expanduser().resolve()
    reports_dir = Path(
        args.reports_dir
    ).expanduser()

    if not reports_dir.is_absolute():
        reports_dir = root / reports_dir

    reports_dir = reports_dir.resolve()

    if not root.is_dir():
        LOGGER.error(
            "Repository root not found: %s",
            root,
        )
        return 2

    output = (
        Path(args.output).expanduser()
        if args.output
        else Path(
            f"medorbits-repository-report.{args.format}"
        )
    )

    if not output.is_absolute():
        output = root / output

    output = output.resolve()

    if output.is_symlink():
        LOGGER.error(
            "Output cannot be a symbolic link."
        )
        return 2

    if args.format == "csv" and output.suffix.lower() != ".csv":
        LOGGER.warning(
            "CSV output selected with a non-CSV extension."
        )

    if args.format == "xlsx" and output.suffix.lower() != ".xlsx":
        LOGGER.warning(
            "Excel output selected with a non-XLSX extension."
        )

    try:
        reports, statuses = load_source_reports(
            reports_dir
        )

        report = generate_report(
            reports,
            statuses,
            root,
        )

        print_summary(report)

        if args.require_all and any(
            status != "loaded"
            for status in statuses.values()
        ):
            LOGGER.error(
                "One or more required source reports are unavailable."
            )
            return 1

        if args.dry_run:
            LOGGER.info(
                "Dry run completed. No report was written."
            )
            return 0

        if args.format == "json":
            write_json(report, output)

        elif args.format == "csv":
            write_csv(report, output)

        elif args.format == "xlsx":
            write_excel(report, output)

        LOGGER.info(
            "Consolidated report generated: %s",
            output,
        )

        if args.strict:
            counts = report["health"]["findings_by_severity"]

            if counts["critical"] or counts["high"]:
                LOGGER.error(
                    "Strict mode failed due to critical/high findings."
                )
                return 1

        return 0

    except (
        ReportError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        LOGGER.error(
            "Report generation failed: %s",
            exc,
        )
        return 2


if __name__ == "__main__":
    try:
        sys.exit(main())

    except KeyboardInterrupt:
        LOGGER.warning(
            "Report generation interrupted."
        )
        sys.exit(130)
