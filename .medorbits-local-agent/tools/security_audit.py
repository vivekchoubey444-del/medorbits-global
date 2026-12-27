#!/usr/bin/env python3
"""
===============================================================================
MEDORBITS GLOBAL
File: local-agent/scripts/security-audit.py
Version: 1.4.0

Purpose:
    Perform bounded, read-only security checks against repository filenames
    and selected text files.

Runtime:
    Python 3.10+
    Standard library only.

Detects potential:
    - Private key material.
    - Hardcoded API keys and secrets.
    - Password and access-token assignments.
    - Authorization credentials.
    - Common credential filenames.
    - GitHub and AWS access-token formats.

Security:
    - Never prints detected secret values.
    - Does not modify source files.
    - Does not follow symbolic links.
    - Uses bounded file reads.
    - Rejects unsafe paths.
    - Creates optional reports without overwriting existing files.
    - Does not execute commands or install packages.

Limitations:
    This is a heuristic scanner, not a complete secrets detector.
    Path checks cannot completely eliminate filesystem race conditions.
===============================================================================
"""

from __future__ import annotations

import argparse
import json
import os
import re
import stat
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


# =============================================================================
# VERSION AND LIMITS
# =============================================================================

VERSION = "1.4.0"

DEFAULT_MAX_FILES = 10_000
DEFAULT_MAX_BYTES = 1_000_000
DEFAULT_MAX_TOTAL_BYTES = 50_000_000
DEFAULT_MAX_FINDINGS = 5_000

MAX_FILES_LIMIT = 100_000
MAX_FILE_BYTES_LIMIT = 5_000_000
MAX_TOTAL_BYTES_LIMIT = 500_000_000
MAX_FINDINGS_LIMIT = 50_000

DEFAULT_REPORT_DIR = ".local-agent/reports"

READ_CHUNK_SIZE = 65_536


# =============================================================================
# FILE CLASSIFICATION
# =============================================================================

TEXT_EXTENSIONS = {
    ".js",
    ".cjs",
    ".mjs",
    ".jsx",
    ".ts",
    ".tsx",
    ".py",
    ".json",
    ".jsonc",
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
    ".gitignore",
    ".dockerignore",
}

SENSITIVE_FILENAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    ".env.staging",
    "id_rsa",
    "id_ed25519",
    "id_ecdsa",
    "id_dsa",
    "credentials.json",
    "secrets.json",
    "authorized_keys",
    "known_hosts",
    "service-account.json",
}

SENSITIVE_SUFFIXES = (
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".keystore",
)

IGNORED_DIRECTORIES = {
    ".git",
    ".hg",
    ".svn",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".venv",
    "venv",
    "node_modules",
}


# =============================================================================
# SECRET DETECTION RULES
# =============================================================================

SECRET_PATTERNS = [
    (
        "possible-private-key",
        re.compile(
            r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"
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
                ["'][^"\r\n]{8,}["']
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
        re.compile(
            r"\bAKIA[0-9A-Z]{16}\b"
        ),
    ),
]


# =============================================================================
# EXCEPTIONS
# =============================================================================

class SecurityAuditError(RuntimeError):
    """Raised when the security audit cannot complete safely."""


# =============================================================================
# VALIDATION
# =============================================================================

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


def resolve_root(root_path: str | Path) -> Path:
    """Resolve and validate an existing repository directory."""

    try:
        supplied = Path(root_path).expanduser()

        if supplied.is_symlink():
            raise SecurityAuditError(
                "Symbolic-link repository roots are not permitted."
            )

        root = supplied.resolve(strict=True)

        if not root.is_dir():
            raise SecurityAuditError(
                "Repository root must be an existing directory."
            )

        return root

    except SecurityAuditError:
        raise

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise SecurityAuditError(
            f"Cannot resolve repository root: {exc}"
        ) from exc


def validate_report_directory(
    report_dir: str | Path,
) -> Path:
    """Validate a repository-relative report directory."""

    try:
        relative = Path(report_dir)

        if relative.is_absolute():
            raise SecurityAuditError(
                "Report directory must be repository-relative."
            )

        if not relative.parts:
            raise SecurityAuditError(
                "Report directory cannot be empty."
            )

        if any(part in {".", ".."} for part in relative.parts):
            raise SecurityAuditError(
                "Report directory cannot contain traversal components."
            )

        return relative

    except SecurityAuditError:
        raise

    except (OSError, RuntimeError, ValueError, TypeError) as exc:
        raise SecurityAuditError(
            f"Invalid report directory: {exc}"
        ) from exc


def ensure_inside_root(
    target: Path,
    root: Path,
) -> None:
    """Reject paths outside the repository root."""

    try:
        target.relative_to(root)

    except ValueError as exc:
        raise SecurityAuditError(
            "Path is outside the repository root."
        ) from exc


def reject_symlink_components(
    target: Path,
    root: Path,
) -> None:
    """Reject existing symbolic links below the repository root."""

    ensure_inside_root(target, root)

    current = root

    for component in target.relative_to(root).parts:
        current = current / component

        try:
            metadata = current.lstat()

        except FileNotFoundError:
            continue

        except OSError as exc:
            raise SecurityAuditError(
                f"Cannot inspect filesystem path: {exc}"
            ) from exc

        if stat.S_ISLNK(metadata.st_mode):
            raise SecurityAuditError(
                "Symbolic-link paths are not permitted."
            )


# =============================================================================
# REPOSITORY DISCOVERY
# =============================================================================

def iter_repository_files(
    root: Path,
):
    """
    Yield regular repository files in deterministic order.

    Symbolic-link directories and files are not followed.
    """

    def walk_error(error: OSError) -> None:
        raise SecurityAuditError(
            f"Repository traversal failed: {error}"
        )

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
        onerror=walk_error,
    ):
        current_path = Path(current)

        directories[:] = sorted(
            directory
            for directory in directories
            if directory not in IGNORED_DIRECTORIES
            and not (current_path / directory).is_symlink()
        )

        for filename in sorted(filenames):
            path = current_path / filename

            try:
                metadata = path.lstat()

            except OSError as exc:
                raise SecurityAuditError(
                    f"Cannot inspect repository file: {exc}"
                ) from exc

            if stat.S_ISLNK(metadata.st_mode):
                continue

            if not stat.S_ISREG(metadata.st_mode):
                continue

            yield path


# =============================================================================
# FILE READING
# =============================================================================

def read_bounded_file(
    path: Path,
    max_bytes: int,
) -> bytes:
    """
    Read a regular file using a bounded file descriptor.

    O_NOFOLLOW is used where supported to reject a final-component
    symbolic link at open time.
    """

    validate_limit(
        "max_bytes",
        max_bytes,
        1,
        MAX_FILE_BYTES_LIMIT,
    )

    flags = os.O_RDONLY

    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW

    descriptor: int | None = None
    data = b""
    read_error: BaseException | None = None

    try:
        descriptor = os.open(path, flags)

        metadata = os.fstat(descriptor)

        if not stat.S_ISREG(metadata.st_mode):
            raise SecurityAuditError(
                "Target is not a regular file."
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
                min(READ_CHUNK_SIZE, remaining + 1),
            )

            if not chunk:
                break

            total += len(chunk)

            if total > max_bytes:
                raise SecurityAuditError(
                    "File exceeds the configured per-file size limit."
                )

            chunks.append(chunk)

        data = b"".join(chunks)

    except SecurityAuditError as exc:
        read_error = exc

    except OSError as exc:
        read_error = SecurityAuditError(
            f"Cannot safely read file: {exc}"
        )

    finally:
        if descriptor is not None:
            try:
                os.close(descriptor)

            except OSError as exc:
                if read_error is None:
                    read_error = SecurityAuditError(
                        f"Cannot close file descriptor: {exc}"
                    )

    if read_error is not None:
        raise read_error

    return data


# =============================================================================
# SENSITIVE FILENAME DETECTION
# =============================================================================

def is_sensitive_filename(path: Path) -> bool:
    """Identify filenames commonly associated with credentials."""

    name = path.name.lower()

    return (
        name in SENSITIVE_FILENAMES
        or name.startswith(".env.")
        or name.endswith(SENSITIVE_SUFFIXES)
    )


# =============================================================================
# CONTENT SCANNING
# =============================================================================

def scan_content(
    content: str,
    relative_path: str,
    max_findings: int,
) -> tuple[list[dict[str, Any]], bool]:
    """Scan decoded text without returning matched secret values."""

    validate_limit(
        "max_findings",
        max_findings,
        0,
        MAX_FINDINGS_LIMIT,
    )

    findings: list[dict[str, Any]] = []

    for line_number, line in enumerate(
        content.splitlines(),
        start=1,
    ):
        for rule, pattern in SECRET_PATTERNS:
            if not pattern.search(line):
                continue

            if len(findings) >= max_findings:
                return findings, True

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

    return findings, False


# =============================================================================
# ANALYTICS
# =============================================================================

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
        "file_extensions": dict(sorted(extension_counts.items())),
    }


# =============================================================================
# AUDIT ENGINE
# =============================================================================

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

    max_files:
        Maximum number of repository files encountered.

    max_bytes:
        Maximum bytes read from an individual file.

    max_total_bytes:
        Maximum cumulative file content bytes read.

    max_findings:
        Maximum findings retained in the result.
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
    traversal_errors: list[str] = []

    try:
        iterator = iter_repository_files(root)

        for path in iterator:
            if files_seen >= max_files:
                files_truncated = True
                break

            files_seen += 1

            relative = path.relative_to(root).as_posix()

            # Filename detection does not require opening file contents.
            if is_sensitive_filename(path):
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
                        "Filename matches a common credential or "
                        "private-key filename. Verify that this file "
                        "is necessary and excluded from public distribution."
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

                if metadata.st_size > read_limit:
                    files_skipped_oversized += 1
                    bytes_truncated = True
                    break

                raw_content = read_bounded_file(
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

            new_findings, was_truncated = scan_content(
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

    except SecurityAuditError as exc:
        traversal_errors.append(str(exc))

    complete = not (
        files_truncated
        or findings_truncated
        or bytes_truncated
        or files_skipped_oversized
        or files_skipped_invalid_utf8
        or files_skipped_unreadable
        or traversal_errors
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
        "traversal_errors": traversal_errors,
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


# =============================================================================
# ATOMIC REPORT WRITING
# =============================================================================

def write_report_atomic(
    root: Path,
    relative_path: str | Path,
    data: dict[str, Any],
) -> Path:
    """
    Write a JSON report without overwriting an existing file.

    The report is written to a temporary file in its destination directory.
    A hard link is used for atomic create-only publication.
    """

    root = resolve_root(root)

    relative = Path(relative_path)

    if relative.is_absolute():
        raise SecurityAuditError(
            "Report path must be repository-relative."
        )

    if any(part in {".", ".."} for part in relative.parts):
        raise SecurityAuditError(
            "Report path contains invalid traversal components."
        )

    target = root / relative

    ensure_inside_root(target, root)
    reject_symlink_components(target, root)

    try:
        target.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

    except OSError as exc:
        raise SecurityAuditError(
            f"Cannot create report directory: {exc}"
        ) from exc

    reject_symlink_components(target, root)

    try:
        resolved_parent = target.parent.resolve(strict=True)
        resolved_parent.relative_to(root)

    except (OSError, RuntimeError, ValueError) as exc:
        raise SecurityAuditError(
            "Report directory is outside the repository root."
        ) from exc

    if not resolved_parent.is_dir():
        raise SecurityAuditError(
            "Report parent is not a directory."
        )

    if target.exists() or target.is_symlink():
        raise SecurityAuditError(
            "Report already exists; overwriting is prohibited."
        )

    try:
        content = json.dumps(
            data,
            ensure_ascii=False,
            indent=2,
            allow_nan=False,
        ) + "\n"

        encoded = content.encode("utf-8")

    except (TypeError, ValueError, RecursionError) as exc:
        raise SecurityAuditError(
            f"Cannot serialize security report: {exc}"
        ) from exc

    temporary_name: str | None = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=resolved_parent,
            prefix=".security-audit.",
            suffix=".tmp",
            delete=False,
        ) as stream:
            temporary_name = stream.name

            stream.write(encoded)
            stream.flush()
            os.fsync(stream.fileno())

        reject_symlink_components(target, root)

        try:
            os.link(
                temporary_name,
                target,
            )

        except FileExistsError as exc:
            raise SecurityAuditError(
                "Report already exists; it was not overwritten."
            ) from exc

        except OSError as exc:
            raise SecurityAuditError(
                "Cannot publish report atomically. "
                "The filesystem may not support hard links: "
                f"{exc}"
            ) from exc

        try:
            os.unlink(temporary_name)
            temporary_name = None

        except OSError as exc:
            raise SecurityAuditError(
                f"Report was created, but temporary cleanup failed: {exc}"
            ) from exc

        return target

    except SecurityAuditError:
        raise

    except OSError as exc:
        raise SecurityAuditError(
            f"Cannot write security report: {exc}"
        ) from exc

    finally:
        if temporary_name is not None:
            try:
                Path(temporary_name).unlink(missing_ok=True)
            except OSError:
                pass


def generate_audit_report(
    root: Path,
    result: dict[str, Any],
    *,
    report_dir: str = DEFAULT_REPORT_DIR,
) -> Path:
    """Generate a timestamped JSON security audit report."""

    root = resolve_root(root)

    relative_directory = validate_report_directory(report_dir)

    timestamp = datetime.now(timezone.utc).strftime(
        "%Y%m%dT%H%M%SZ"
    )

    filename = (
        f"security-audit-{timestamp}-{os.getpid()}.json"
    )

    relative_path = relative_directory / filename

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

    return write_report_atomic(
        root,
        relative_path,
        report,
    )


# =============================================================================
# TERMINAL REPORT
# =============================================================================

def format_text_report(
    result: dict[str, Any],
) -> str:
    """Format an audit result without displaying secret values."""

    skipped = result["files_skipped"]
    analytics = result["analytics"]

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
        f"  Sensitive filenames: {skipped['sensitive_filename']}",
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
                location += f":{item['line']}"

            lines.append(
                f"[{item['severity'].upper()}] "
                f"[{item['rule']}] {location}"
            )

    else:
        lines.append("No potential secret patterns detected.")

    if result["traversal_errors"]:
        lines.extend([
            "",
            "Traversal errors:",
        ])

        for error in result["traversal_errors"]:
            lines.append(f"  {error}")

    if not result["complete"]:
        lines.extend([
            "",
            "WARNING: The audit was incomplete. Review skipped files, "
            "traversal errors, and configured limits.",
        ])

    lines.extend([
        "",
        result["note"],
    ])

    return "\n".join(lines)


# =============================================================================
# ARGUMENT PARSER
# =============================================================================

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


# =============================================================================
# APPLICATION ENTRY POINT
# =============================================================================

def main(
    argv: Sequence[str] | None = None,
) -> int:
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

        report_path: Path | None = None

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
                relative_report = report_path.relative_to(
                    Path(result["root"])
                ).as_posix()

                print(
                    f"\nSecurity report created: {relative_report}"
                )

        if result["finding_count"] > 0:
            return 1

        if not result["complete"]:
            return 2

        return 0

    except (
        SecurityAuditError,
        OSError,
        ValueError,
        TypeError,
    ) as exc:
        print(
            f"ERROR: {exc}",
            file=sys.stderr,
        )

        return 2


# =============================================================================
# PUBLIC API
# =============================================================================

__all__ = [
    "VERSION",
    "TEXT_EXTENSIONS",
    "SENSITIVE_FILENAMES",
    "SECRET_PATTERNS",
    "SecurityAuditError",
    "validate_limit",
    "resolve_root",
    "validate_report_directory",
    "ensure_inside_root",
    "reject_symlink_components",
    "iter_repository_files",
    "read_bounded_file",
    "is_sensitive_filename",
    "scan_content",
    "build_audit_analytics",
    "run_audit",
    "write_report_atomic",
    "generate_audit_report",
    "format_text_report",
    "build_parser",
    "main",
]


if __name__ == "__main__":
    raise SystemExit(main())
