#!/usr/bin/env python3

# =============================================================================
# MEDORBITS GLOBAL
# File: /local-agent/scripts/security-audit.py
# Version: 1.0.0
#
# Purpose:
#   Run lightweight, read-only security checks against repository filenames
#   and selected text files.
#
# Runtime:
#   Python 3.10+
#   Standard library only
#
# Detects potential:
#   - Private key material.
#   - Hardcoded API keys and secrets.
#   - Password and access-token assignments.
#   - Sensitive filenames and credential files.
#
# Security:
#   - Never prints detected secret values.
#   - Does not modify source files.
#   - Uses read-only scanning.
#   - Optional audit reports are created as new files.
# =============================================================================

from __future__ import annotations

import argparse
import json
import os
import re
import stat
import sys

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


VERSION = "1.3.0"

DEFAULT_MAX_FILES = 10_000
DEFAULT_MAX_BYTES = 1_000_000
DEFAULT_MAX_TOTAL_BYTES = 50_000_000
DEFAULT_MAX_FINDINGS = 5_000

MAX_FILES_LIMIT = 100_000
MAX_FILE_BYTES_LIMIT = 5_000_000
MAX_TOTAL_BYTES_LIMIT = 500_000_000
MAX_FINDINGS_LIMIT = 50_000

DEFAULT_REPORT_DIR = ".local-agent/reports"

TEXT_EXTENSIONS = {
    ".js",
    ".cjs",
    ".mjs",
    ".jsx",
    ".ts",
    ".tsx",
    ".py",
    ".json",
    ".yml",
    ".yaml",
    ".toml",
    ".ini",
    ".cfg",
    ".conf",
    ".md",
    ".txt",
    ".sh",
    ".bash",
    ".html",
    ".htm",
    ".css",
    ".scss",
    ".sass",
    ".sql",
    ".xml",
    ".properties",
    ".env",
}

SENSITIVE_FILENAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "id_rsa",
    "id_ed25519",
    "credentials.json",
    "secrets.json",
    "authorized_keys",
    "known_hosts",
}

SENSITIVE_SUFFIXES = (
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".keystore",
)

# The scanner reports only the rule and location.
# It never includes matched content in its findings.
SECRET_PATTERNS = [
    (
        "possible-private-key",
        re.compile(
            r"----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY----"
        ),
    ),
    (
        "possible-token-assignment",
        re.compile(
            r"""(?ix)
            \b
            (?:
                api[_-]?key
                |secret(?:[_-]?(?:key|access|token))?
                |access[_-]?token
                |auth[_-]?token
                |client[_-]?secret
                |password
                |passwd
                |private[_-]?key
            )
            \b
            \s*[:=]\s*
            (?:
                ["’][^"’\r\n]{8,}["’]
                |
                [^\s,;#]{12,}
            )
            """
        ),
    ),
    (
        "possible-authorization-credential",
        re.compile(
            r"""(?ix)
            \b
            authorization
            \s*[:=]\s*
            ["’]?
            (?:bearer|basic)\s+\S{8,}
            """
        ),
    ),
    (
        "possible-github-token",
        re.compile(
            r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b"
        ),
    ),
    (
        "possible-aws-access-key",
        re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    ),
]


class SecurityAuditError(RuntimeError):
    """Raised when the security audit cannot complete safely."""


# Support both:
#   python tools/security_audit.py
#   python -m tools.security_audit
try:
    from .repository_manager import (
        RepositoryError,
        iter_files,
        resolve_root,
        write_report,
    )
except ImportError:
    try:
        from repository_manager import (
            RepositoryError,
            iter_files,
            resolve_root,
            write_report,
        )
    except ImportError as exc:
        raise ImportError(
            "Cannot import repository_manager.py. "
            "Ensure it exists in the tools directory."
        ) from exc


def validate_limit(
    name: str,
    value: int,
    minimum: int,
    maximum: int,
) -> None:
    """Validate a numeric scanner limit."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{name} must be an integer")

    if not minimum <= value <= maximum:
        raise ValueError(
            f"{name} must be between {minimum} and {maximum}"
        )


def build_parser() -> argparse.ArgumentParser:
    """Create the security audit argument parser."""
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        "root",
        nargs="?",
        default=".",
        help="Repository root directory.",
    )

    parser.add_argument(
        "--json",
        action="store_true",
        help="Print the complete audit result as JSON.",
    )

    parser.add_argument(
        "--max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum total repository files to inspect.",
    )

    parser.add_argument(
        "--max-bytes",
        type=int,
        default=DEFAULT_MAX_BYTES,
        help="Maximum bytes to read from an individual file.",
    )

    parser.add_argument(
        "--max-total-bytes",
        type=int,
        default=DEFAULT_MAX_TOTAL_BYTES,
        help="Maximum cumulative bytes read during the audit.",
    )

    parser.add_argument(
        "--max-findings",
        type=int,
        default=DEFAULT_MAX_FINDINGS,
        help="Maximum findings retained in the report.",
    )

    parser.add_argument(
        "--auto-report",
        action="store_true",
        help="Generate a timestamped JSON security audit report.",
    )

    parser.add_argument(
        "--report-dir",
        default=DEFAULT_REPORT_DIR,
        help="Repository-relative directory for generated reports.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser


def _read_bounded_file(
    path: Path,
    max_bytes: int,
) -> bytes:
    """
    Read a regular file through a bounded file descriptor.

    O_NOFOLLOW is used where supported to reject a final-component
    symbolic link. File metadata is checked after opening.
    """
    flags = os.O_RDONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None

    try:
        descriptor = os.open(path, flags)

        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise SecurityAuditError(
                "Target is no longer a regular file."
            )

        if metadata.st_size > max_bytes:
            raise SecurityAuditError(
                "File exceeds the configured per-file size limit."
            )

        chunks: list[bytes] = []
        total = 0

        while True:
            remaining = max_bytes - total

            chunk = os.read(
                descriptor,
                min(65_536, remaining + 1),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise SecurityAuditError(
                    "File exceeds the configured per-file size limit."
                )

            chunks.append(chunk)

        return b"".join(chunks)

    except SecurityAuditError:
        raise
    except OSError as exc:
        raise SecurityAuditError(
            f"Cannot safely read file: {exc}"
        ) from exc
    finally:
        if descriptor is not None:
            os.close(descriptor)


def _is_sensitive_filename(path: Path) -> bool:
    """Identify filenames commonly associated with credentials."""
    name = path.name.lower()

    return (
        name in SENSITIVE_FILENAMES
        or name.startswith(".env.")
        or name.endswith(SENSITIVE_SUFFIXES)
    )


def _scan_content(
    content: str,
    relative_path: str,
    max_findings: int,
) -> tuple[list[dict[str, Any]], bool]:
    """Scan decoded text and return findings without secret values."""
    findings: list[dict[str, Any]] = []
    truncated = False

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):
        for rule, pattern in SECRET_PATTERNS:
            if not pattern.search(line):
                continue

            if len(findings) >= max_findings:
                truncated = True
                return findings, truncated

            findings.append({
                "rule": rule,
                "path": relative_path,
                "line": line_number,
                "severity": "warning",
                "message": (
                    "Potential secret-like value detected. "
                    "Inspect the file locally without sharing its contents."
                ),
            })

    return findings, truncated


def build_audit_analytics(
    findings: list[dict[str, Any]],
    files_seen: int,
) -> dict[str, Any]:
    """Build summary statistics without exposing detected values."""
    rule_counts: Counter[str] = Counter()
    severity_counts: Counter[str] = Counter()
    extension_counts: Counter[str] = Counter()

    for finding in findings:
        rule_counts[str(finding.get("rule", "unknown"))] += 1
        severity_counts[
            str(finding.get("severity", "unknown"))
        ] += 1

        extension = Path(
            str(finding.get("path", ""))
        ).suffix.lower() or "[no extension]"

        extension_counts[extension] += 1

    return {
        "files_seen": files_seen,
        "finding_count": len(findings),
        "rules": dict(sorted(rule_counts.items())),
        "severities": dict(sorted(severity_counts.items())),
        "file_extensions": dict(
            sorted(extension_counts.items())
        ),
    }


def run_audit(
    root_path: str | Path,
    *,
    max_files: int = DEFAULT_MAX_FILES,
    max_bytes: int = DEFAULT_MAX_BYTES,
    max_total_bytes: int = DEFAULT_MAX_TOTAL_BYTES,
    max_findings: int = DEFAULT_MAX_FINDINGS,
) -> dict[str, Any]:
    """
    Execute a bounded, read-only repository security audit.

    max_files counts all files encountered, not only supported text files.
    max_total_bytes limits cumulative file content read.
    """
    validate_limit(
        "max_files",
        max_files,
        1,
        MAX_FILES_LIMIT,
    )

    validate_limit(
        "max_bytes",
        max_bytes,
        1,
        MAX_FILE_BYTES_LIMIT,
    )

    validate_limit(
        "max_total_bytes",
        max_total_bytes,
        1,
        MAX_TOTAL_BYTES_LIMIT,
    )

    validate_limit(
        "max_findings",
        max_findings,
        1,
        MAX_FINDINGS_LIMIT,
    )

    root = resolve_root(root_path)

    findings: list[dict[str, Any]] = []

    files_seen = 0
    files_scanned = 0
    files_skipped_unsupported = 0
    files_skipped_oversized = 0
    files_skipped_invalid_utf8 = 0
    files_skipped_unreadable = 0
    files_skipped_sensitive_name = 0

    total_bytes_read = 0

    files_truncated = False
    findings_truncated = False
    bytes_truncated = False

    for path in iter_files(root):
        if files_seen >= max_files:
            files_truncated = True
            break

        files_seen += 1

        relative = path.relative_to(root).as_posix()

        # Filename detection does not require opening the file.
        if _is_sensitive_filename(path):
            files_skipped_sensitive_name += 1

            if len(findings) >= max_findings:
                findings_truncated = True
                break

            findings.append({
                "rule": "sensitive-filename",
                "path": relative,
                "line": None,
                "severity": "warning",
                "message": (
                    "Filename matches a common credential or private-key "
                    "filename. Verify that this file is necessary and "
                    "is excluded from public distribution."
                ),
            })

        if path.suffix.lower() not in TEXT_EXTENSIONS:
            files_skipped_unsupported += 1
            continue

        try:
            metadata = path.lstat()

            if not stat.S_ISREG(metadata.st_mode):
                files_skipped_unreadable += 1
                continue

            if metadata.st_size > max_bytes:
                files_skipped_oversized += 1
                continue

            remaining_budget = max_total_bytes - total_bytes_read

            if remaining_budget <= 0:
                bytes_truncated = True
                break

            read_limit = min(max_bytes, remaining_budget)

            raw_content = _read_bounded_file(
                path,
                read_limit,
            )

            total_bytes_read += len(raw_content)

        except SecurityAuditError as exc:
            if "size limit" in str(exc):
                files_skipped_oversized += 1
            else:
                files_skipped_unreadable += 1

            continue

        except OSError:
            files_skipped_unreadable += 1
            continue

        try:
            content = raw_content.decode(
                "utf-8",
                errors="strict",
            )
        except UnicodeDecodeError:
            files_skipped_invalid_utf8 += 1
            continue

        files_scanned += 1

        available_findings = max_findings - len(findings)

        new_findings, was_truncated = _scan_content(
            content,
            relative,
            available_findings,
        )

        findings.extend(new_findings)

        if was_truncated:
            findings_truncated = True
            break

        if total_bytes_read >= max_total_bytes:
            bytes_truncated = True
            break

    complete = not (
        files_truncated
        or findings_truncated
        or bytes_truncated
        or files_skipped_oversized
        or files_skipped_invalid_utf8
        or files_skipped_unreadable
    )

    analytics = build_audit_analytics(
        findings,
        files_seen,
    )

    return {
        "version": VERSION,
        "root": str(root),
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "complete": complete,
        "files_seen": files_seen,
        "files_scanned": files_scanned,
        "files_skipped": {
            "unsupported_extension": files_skipped_unsupported,
            "oversized": files_skipped_oversized,
            "invalid_utf8": files_skipped_invalid_utf8,
            "unreadable_or_unsafe": files_skipped_unreadable,
            "sensitive_filename": files_skipped_sensitive_name,
        },
        "total_bytes_read": total_bytes_read,
        "limits": {
            "max_files": max_files,
            "max_bytes_per_file": max_bytes,
            "max_total_bytes": max_total_bytes,
            "max_findings": max_findings,
        },
        "truncated": {
            "files": files_truncated,
            "findings": findings_truncated,
            "bytes": bytes_truncated,
        },
        "finding_count": len(findings),
        "analytics": analytics,
        "findings": findings,
        "safety": {
            "secret_values_included": False,
            "source_files_modified": False,
            "source_files_deleted": False,
        },
        "note": (
            "Heuristic scan only. Findings require manual verification. "
            "A clean result does not prove that the repository contains "
            "no secrets or security vulnerabilities."
        ),
    }


def generate_audit_report(
    root: Path,
    result: dict[str, Any],
    *,
    report_dir: str = DEFAULT_REPORT_DIR,
) -> Path:
    """
    Generate a timestamped JSON security audit report.

    Uses repository_manager.write_report() for safe report creation.
    Existing reports are not overwritten.
    """
    root = resolve_root(root)

    report = {
        "report_type": "security-audit",
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "version": VERSION,
        "audit": result,
        "report_safety": {
            "secret_values_included": False,
            "source_files_modified": False,
            "source_files_deleted": False,
            "existing_reports_overwritten": False,
        },
    }

    timestamp = datetime.now(timezone.utc).strftime(
        "%Y%m%dT%H%M%SZ"
    )

    filename = (
        f"security-audit-{timestamp}-{os.getpid()}.json"
    )

    relative_path = Path(report_dir) / filename

    return write_report(
        root,
        relative_path,
        report,
        overwrite=False,
    )


def format_text_report(result: dict[str, Any]) -> str:
    """Format an audit result for terminal output."""
    skipped = result["files_skipped"]
    analytics = result["analytics"]

    lines = [
        f"MedOrbits Security Audit {result[‘version’]}",
        f"Repository: {result[‘root’]}",
        f"Audit complete: {‘YES’ if result[‘complete’] else ‘NO’}",
        f"Files seen: {result[‘files_seen’]}",
        f"Files scanned: {result[‘files_scanned’]}",
        f"Bytes read: {result[‘total_bytes_read’]}",
        f"Potential findings: {result[‘finding_count’]}",
        "",
        "Skipped files:",
        f"  Unsupported extensions: {skipped[‘unsupported_extension’]}",
        f"  Oversized: {skipped[‘oversized’]}",
        f"  Invalid UTF-8: {skipped[‘invalid_utf8’]}",
        f"  Unreadable or unsafe: {skipped[‘unreadable_or_unsafe’]}",
        f"  Sensitive filenames: {skipped[‘sensitive_filename’]}",
        "",
        "Rule summary:",
    ]

    if analytics["rules"]:
        for rule, count in analytics["rules"].items():
            lines.append(f"  {rule}: {count}")
    else:
        lines.append("  No rules triggered.")

    lines.extend([
        "",
        "Findings:",
    ])

    if result["findings"]:
        for item in result["findings"]:
            location = item["path"]

            if item["line"] is not None:
                location += f":{item[‘line’]}"

            lines.append(
                f"[{item[‘severity’].upper()}] "
                f"[{item[‘rule’]}] {location}"
            )
    else:
        lines.append("No potential secret patterns detected.")

    if not result["complete"]:
        lines.extend([
            "",
            "WARNING: The audit was incomplete. Review skipped files "
            "and configured limits.",
        ])

    lines.extend([
        "",
        result["note"],
    ])

    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    """Run the security audit command."""
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        result = run_audit(
            args.root,
            max_files=args.max_files,
            max_bytes=args.max_bytes,
            max_total_bytes=args.max_total_bytes,
            max_findings=args.max_findings,
        )

        report_path = None

        if args.auto_report:
            report_path = generate_audit_report(
                Path(result["root"]),
                result,
                report_dir=args.report_dir,
            )

        if args.json:
            output = dict(result)

            if report_path is not None:
                output["report_path"] = (
                    report_path.relative_to(
                        Path(result["root"])
                    ).as_posix()
                )

            print(
                json.dumps(
                    output,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )
        else:
            print(format_text_report(result))

            if report_path is not None:
                print(
                    "\nSecurity report created: "
                    f"{report_path.relative_to(Path(result[‘root’])).as_posix()}"
                )

        if result["finding_count"] > 0:
            return 1

        if not result["complete"]:
            return 2

        return 0

    except (
        RepositoryError,
        SecurityAuditError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


__all__ = [
    "VERSION",
    "TEXT_EXTENSIONS",
    "SENSITIVE_FILENAMES",
    "SECRET_PATTERNS",
    "SecurityAuditError",
    "validate_limit",
    "build_parser",
    "_read_bounded_file",
    "_is_sensitive_filename",
    "_scan_content",
    "build_audit_analytics",
    "run_audit",
    "generate_audit_report",
    "format_text_report",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
