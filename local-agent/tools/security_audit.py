
#!/usr/bin/env python3
"""
MedOrbits Local Agent — Security Audit

Run lightweight, read-only security checks against repository filenames
and selected text files.

Python 3.10+
Standard-library only.

Detects potential:
- Private key material.
- Hardcoded API keys and secrets.
- Password and access-token assignments.

The scanner never prints detected secret values and never modifies files.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import stat
import sys

from pathlib import Path
from typing import Any, Sequence


VERSION = "1.2.0"

DEFAULT_MAX_FILES = 10_000
DEFAULT_MAX_BYTES = 1_000_000
DEFAULT_MAX_TOTAL_BYTES = 50_000_000
DEFAULT_MAX_FINDINGS = 5_000

MAX_FILES_LIMIT = 100_000
MAX_FILE_BYTES_LIMIT = 5_000_000
MAX_TOTAL_BYTES_LIMIT = 500_000_000
MAX_FINDINGS_LIMIT = 50_000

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

# The scanner reports only the rule and location.
# It never includes matched content in its findings.
SECRET_PATTERNS = [
    (
        "possible-private-key",
        re.compile(
            r"——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——"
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
                ["'][^"'\r\n]{8,}["']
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
            ["']?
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
    )
except ImportError:
    try:
        from repository_manager import (
            RepositoryError,
            iter_files,
            resolve_root,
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
        "—json",
        action="store_true",
        help="Print the complete audit result as JSON.",
    )

    parser.add_argument(
        "—max-files",
        type=int,
        default=DEFAULT_MAX_FILES,
        help="Maximum total repository files to inspect.",
    )

    parser.add_argument(
        "—max-bytes",
        type=int,
        default=DEFAULT_MAX_BYTES,
        help="Maximum bytes to read from an individual file.",
    )

    parser.add_argument(
        "—max-total-bytes",
        type=int,
        default=DEFAULT_MAX_TOTAL_BYTES,
        help="Maximum cumulative bytes read during the audit.",
    )

    parser.add_argument(
        "—max-findings",
        type=int,
        default=DEFAULT_MAX_FINDINGS,
        help="Maximum findings retained in the report.",
    )

    parser.add_argument(
        "—version",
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


def _scan_content(
    content: str,
    relative_path: str,
    max_findings: int,
) -> tuple[list[dict[str, Any]], bool]:
    """Scan decoded text and return findings without secret values."""
    findings: list[dict[str, Any]] = []
    truncated = False

    for line_number, line in enumerate(content.splitlines(), start=1):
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
    validate_limit("max_files", max_files, 1, MAX_FILES_LIMIT)
    validate_limit("max_bytes", max_bytes, 1, MAX_FILE_BYTES_LIMIT)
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
    total_bytes_read = 0

    files_truncated = False
    findings_truncated = False
    bytes_truncated = False

    for path in iter_files(root):
        if files_seen >= max_files:
            files_truncated = True
            break

        files_seen += 1

        if path.suffix.lower() not in TEXT_EXTENSIONS:
            files_skipped_unsupported += 1
            continue

        relative = path.relative_to(root).as_posix()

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
            message = str(exc)

            if "size limit" in message:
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
            # We cannot know whether more eligible content exists
            # without attempting another read.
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

    return {
        "version": VERSION,
        "root": str(root),
        "complete": complete,
        "files_seen": files_seen,
        "files_scanned": files_scanned,
        "files_skipped": {
            "unsupported_extension": files_skipped_unsupported,
            "oversized": files_skipped_oversized,
            "invalid_utf8": files_skipped_invalid_utf8,
            "unreadable_or_unsafe": files_skipped_unreadable,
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
        "findings": findings,
        "note": (
            "Heuristic scan only. Findings require manual verification. "
            "A clean result does not prove that the repository contains "
            "no secrets or security vulnerabilities."
        ),
    }


def format_text_report(result: dict[str, Any]) -> str:
    """Format an audit result for terminal output."""
    skipped = result["files_skipped"]

    lines = [
        f"MedOrbits Security Audit {result['version']}",
        f"Repository: {result['root']}",
        f"Audit complete: {'YES' if result['complete'] else 'NO'}",
        f"Files seen: {result['files_seen']}",
        f"Files scanned: {result['files_scanned']}",
        f"Bytes read: {result['total_bytes_read']}",
        f"Potential findings: {result['finding_count']}",
        "",
        "Skipped files:",
        f"  Unsupported extensions: {skipped['unsupported_extension']}",
        f"  Oversized: {skipped['oversized']}",
        f"  Invalid UTF-8: {skipped['invalid_utf8']}",
        f"  Unreadable or unsafe: {skipped['unreadable_or_unsafe']}",
        "",
        "Findings:",
    ]

    if result["findings"]:
        for item in result["findings"]:
            lines.append(
                f"[{item['rule']}] {item['path']}:{item['line']}"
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

        if args.json:
            print(
                json.dumps(
                    result,
                    indent=2,
                    ensure_ascii=False,
                    allow_nan=False,
                )
            )
        else:
            print(format_text_report(result))

        if result["finding_count"] > 0:
            return 1

        if not result["complete"]:
            return 2

        return 0

    except (RepositoryError, SecurityAuditError, OSError, ValueError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


__all__ = [
    "VERSION",
    "TEXT_EXTENSIONS",
    "SECRET_PATTERNS",
    "SecurityAuditError",
    "validate_limit",
    "build_parser",
    "run_audit",
    "format_text_report",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
