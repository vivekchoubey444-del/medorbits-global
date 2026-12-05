
#!/usr/bin/env python3
"""
MEDORBITS AUTOMATED REPOSITORY BUILDER
=====================================

Creates missing MedOrbits repository directories and safe
placeholder files.

Safety:
- Never overwrites existing files.
- Never deletes existing files.
- Never generates real credentials.
- Rejects paths outside the repository root.
- Detects unsafe symlink destinations.
- Uses exclusive file creation.
- Preserves existing generation reports.
- Supports custom repository paths.
- Supports dry-run mode.

Runtime: Python 3.10+
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


PROJECT_NAME = "MedOrbits"
GENERATOR_VERSION = "1.0.0"
REPORT_NAME = "repository-generation-report.json"


# ============================================================
# REPOSITORY DIRECTORIES
# ============================================================

DIRECTORIES = [
    # Application configuration
    "config",

    # Backend architecture
    "controllers",
    "models",
    "routes",
    "services",
    "middleware",
    "validators",
    "database",
    "integrations",

    # Authentication and authorization
    "auth",
    "permissions",
    "policies",

    # Background processing
    "events",
    "jobs",
    "workers",
    "queues",

    # Communication
    "templates/email",
    "templates/sms",
    "templates/notifications",

    # API documentation
    "docs",
    "docs/api",
    "docs/architecture",
    "docs/deployment",
    "docs/security",

    # Tests
    "tests",
    "tests/unit",
    "tests/integration",
    "tests/e2e",
    "tests/auth",
    "tests/api",
    "tests/database",
    "tests/security",

    # Website assets
    "assets",
    "assets/css",
    "assets/js",
    "assets/images",
    "assets/fonts",
    "assets/icons",

    # Website pages
    "pages",
    "pages/mbbs",
    "pages/bds",
    "pages/bams",
    "pages/paramedical",
    "pages/colleges",
    "pages/universities",
    "pages/admissions",
    "pages/scholarships",
    "pages/careers",

    # Public resources
    "public",
    "public/uploads",

    # Data resources
    "data",
    "data/colleges",
    "data/universities",
    "data/courses",
    "data/scholarships",
    "data/fees",
    "data/admissions",
    "data/faqs",
    "data/news",
    "data/i18n",

    # Private storage
    "storage",
    "storage/private",
    "storage/documents",
    "storage/backups",
    "storage/exports",
    "storage/quarantine",
    "storage/temp",
    "storage/logs",

    # Operational scripts
    "scripts",
    "scripts/validation",
    "scripts/deployment",
    "scripts/maintenance",

    # Infrastructure
    "infrastructure",
    "infrastructure/backup",
    "infrastructure/deployment",
    "infrastructure/docker",
    "infrastructure/monitoring",
    "infrastructure/security",

    # GitHub
    ".github",
    ".github/workflows",
    ".github/ISSUE_TEMPLATE",
    ".github/scripts",
    ".github/dependabot",
]


# ============================================================
# SAFE PLACEHOLDER FILES
# ============================================================

FILES: dict[str, Any] = {

    ".env.example": """\
NODE_ENV=development
HOST=127.0.0.1
PORT=3000

APP_URL=http://localhost:3000
APP_VERSION=1.0.0

DATABASE_URL=
SESSION_SECRET=
JWT_SECRET=
JWT_REFRESH_SECRET=

CORS_ORIGINS=http://localhost:3000

LOG_LEVEL=info

AI_API_KEY=
AI_API_URL=
AI_MODEL=

SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=

S3_BUCKET=
S3_REGION=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

PAYMENT_PROVIDER=
PAYMENT_PUBLIC_KEY=
PAYMENT_SECRET_KEY=
PAYMENT_WEBHOOK_SECRET=
""",

    "docs/README.md": """\
# MedOrbits Documentation

Central documentation for the MedOrbits platform.

## Documentation Areas

- API documentation
- Application architecture
- Database design
- Deployment procedures
- Security policies
- Configuration standards
- Maintenance procedures

Update the relevant documentation whenever application behavior changes.
""",

    "docs/architecture/README.md": """\
# MedOrbits Application Architecture

MedOrbits follows a modular application architecture.

## Core Components

- Controllers: HTTP request handling
- Models: Data access and persistence
- Routes: API endpoint definitions
- Services: Application business logic
- Middleware: Request processing and security
- Validators: Input validation
- Database: Database connectivity and migrations
- Integrations: External provider integrations
- Jobs: Scheduled and asynchronous tasks
- Workers: Background processing

## Architecture Principles

- Separation of concerns
- Centralized error handling
- Environment-based configuration
- Least-privilege access
- Secure document handling
- Auditable administrative operations
- Automated testing
""",

    "docs/security/README.md": """\
# MedOrbits Security Standards

## Credential Management

- Never commit real credentials.
- Keep production and testing secrets separate.
- Use environment variables or a secrets manager.
- Rotate compromised credentials immediately.

## Applicant Data

- Protect personal and admission documents.
- Store private documents outside public directories.
- Apply authorization checks before document access.
- Avoid exposing sensitive information in logs.

## Application Security

- Validate all external input.
- Enforce authentication and authorization.
- Apply rate limits to sensitive endpoints.
- Use secure cookies in production.
- Verify payment webhook signatures.
- Restrict CORS to approved origins.

## Vulnerability Reporting

Report security vulnerabilities through the private
security reporting channel configured for the repository.
Do not publish credentials or private applicant data in issues.
""",

    "docs/deployment/README.md": """\
# MedOrbits Deployment

## Deployment Requirements

- Supported Node.js runtime
- Configured application environment
- Database connection
- Application secrets
- Approved CORS origins
- Persistent private storage where required

## Docker

Validate Compose configuration:

```bash
docker compose config -q
```

Build:

```bash
docker compose build
```

Start:

```bash
docker compose up -d
```

Inspect:

```bash
docker compose ps
docker compose logs --tail=100 app
```

## Deployment Safety

- Back up persistent data before maintenance.
- Do not run destructive database operations automatically.
- Do not expose private storage publicly.
- Verify health checks after deployment.
""",

    "storage/README.md": """\
# MedOrbits Storage

This directory contains application-managed storage.

## Directories

- private: Internal application files
- documents: Applicant and supporting documents
- backups: Database and application backups
- exports: Generated exports
- quarantine: Suspicious or rejected files
- temp: Temporary processing files
- logs: Application-managed logs

## Security

Do not expose private storage through static web hosting.

Do not commit real applicant documents, database backups,
exports, credentials, or production logs.
""",

    "data/README.md": """\
# MedOrbits Data Resources

This directory contains structured application data.

Potential data collections include:

- Colleges
- Universities
- Courses
- Scholarships
- Fee structures
- Admission processes
- FAQs
- News
- Language translations

Validate JSON resources before publishing them.

Do not store personal applicant records in public data files.
""",

    "tests/README.md": """\
# MedOrbits Tests

Organize automated tests by application responsibility.

## Test Categories

- Unit tests
- Integration tests
- End-to-end tests
- Authentication tests
- API tests
- Database tests
- Security tests

Tests must use isolated test resources.

Never execute destructive test operations against production.
""",

    "infrastructure/README.md": """\
# MedOrbits Infrastructure

Infrastructure configuration and operational resources.

## Areas

- Docker deployment
- Backup procedures
- Monitoring
- Security configuration
- Deployment automation

Review infrastructure changes before production deployment.
""",

    "scripts/README.md": """\
# MedOrbits Operational Scripts

Repository scripts for validation, deployment, and maintenance.

## Guidelines

- Validate inputs.
- Use explicit exit codes.
- Never print secret values.
- Avoid destructive defaults.
- Support safe preview modes where applicable.
- Document required environment variables.
""",

    ".github/scripts/README.md": """\
# GitHub Repository Scripts

This directory contains repository automation utilities.

Examples:

- Repository validation
- JSON validation
- Environment validation
- Secret scanning
- Link checking
- Dependency reporting
- Commit message validation

Scripts should fail clearly and return non-zero exit codes
when validation fails.

Never disable security checks simply to obtain a passing workflow.
""",
}


# ============================================================
# PLACEHOLDER FILES
# ============================================================

PLACEHOLDERS = [
    "storage/private/.gitkeep",
    "storage/documents/.gitkeep",
    "storage/backups/.gitkeep",
    "storage/exports/.gitkeep",
    "storage/quarantine/.gitkeep",
    "storage/temp/.gitkeep",
    "storage/logs/.gitkeep",
    "public/uploads/.gitkeep",
]


# ============================================================
# PATH VALIDATION
# ============================================================

def validate_relative_path(relative_path: str) -> Path:
    if not isinstance(relative_path, str) or not relative_path.strip():
        raise ValueError("Invalid or empty repository path.")

    path = Path(relative_path)

    if path.is_absolute():
        raise ValueError(
            f"Absolute paths are not allowed: {relative_path}"
        )

    if ".." in path.parts:
        raise ValueError(
            f"Parent-directory traversal is not allowed: {relative_path}"
        )

    if path == Path("."):
        raise ValueError("Repository root cannot be a target.")

    return path


def safe_target(root: Path, relative_path: str) -> Path:
    relative = validate_relative_path(relative_path)
    target = root / relative

    resolved = target.resolve(strict=False)

    try:
        resolved.relative_to(root)
    except ValueError as error:
        raise ValueError(
            f"Path escapes repository root: {relative_path}"
        ) from error

    return target


# ============================================================
# ROOT DISCOVERY
# ============================================================

def find_root(path: str | None = None) -> Path:

    if path:
        root = Path(path).expanduser().resolve()

        if not root.exists():
            raise FileNotFoundError(root)

        if not root.is_dir():
            raise NotADirectoryError(root)

        return root

    current = Path(__file__).resolve().parent

    for directory in [current, *current.parents]:

        if (directory / ".git").exists():
            return directory

        package_file = directory / "package.json"

        if package_file.is_file():
            try:
                package = json.loads(
                    package_file.read_text(encoding="utf-8")
                )

                if "medorbits" in str(package.get("name", "")).lower():
                    return directory

            except (OSError, json.JSONDecodeError):
                pass

    return current


# ============================================================
# DIRECTORY GENERATION
# ============================================================

def create_directory(
    root: Path,
    relative_path: str,
    dry_run: bool = False
) -> str:

    target = safe_target(root, relative_path)

    if target.is_symlink():

        if not target.exists():
            raise ValueError(
                f"Broken symlink detected: {relative_path}"
            )

        if not target.is_dir():
            raise NotADirectoryError(relative_path)

        return "EXISTS"

    if target.exists():

        if not target.is_dir():
            raise NotADirectoryError(
                f"Directory path exists as a file: {relative_path}"
            )

        return "EXISTS"

    if dry_run:
        return "PLANNED"

    target.mkdir(parents=True, exist_ok=True)

    return "CREATED"


# ============================================================
# FILE GENERATION
# ============================================================

def create_file(
    root: Path,
    relative_path: str,
    content: Any,
    dry_run: bool = False
) -> str:

    target = safe_target(root, relative_path)

    if target.is_symlink():
        return "SKIPPED"

    if target.exists():
        return "SKIPPED"

    if dry_run:
        return "PLANNED"

    target.parent.mkdir(parents=True, exist_ok=True)

    if isinstance(content, (dict, list)):
        data = json.dumps(
            content,
            indent=2,
            ensure_ascii=False
        ) + "\n"
    else:
        data = str(content)

    try:
        with target.open("x", encoding="utf-8", newline="\n") as file:
            file.write(data)

        return "CREATED"

    except FileExistsError:
        return "SKIPPED"


# ============================================================
# REPORT GENERATION
# ============================================================

def write_report(
    root: Path,
    report: dict[str, Any]
) -> str:

    target = safe_target(root, REPORT_NAME)

    if target.is_symlink() or target.exists():
        return "SKIPPED"

    try:
        with target.open("x", encoding="utf-8") as file:
            json.dump(report, file, indent=2)
            file.write("\n")

        return "CREATED"

    except FileExistsError:
        return "SKIPPED"


# ============================================================
# MAIN GENERATOR
# ============================================================

def generate(
    root: Path,
    dry_run: bool = False
) -> dict[str, Any]:

    print("\n========================================")
    print("       MEDORBITS REPOSITORY BUILDER")
    print("========================================\n")

    created = []
    skipped = []
    planned = []
    failures = []

    print("[1/3] Creating directories...")

    for directory in DIRECTORIES:

        try:
            result = create_directory(
                root,
                directory,
                dry_run
            )

            if result == "CREATED":
                created.append(directory)
                print(f"  [+] {directory}")

            elif result == "PLANNED":
                planned.append(directory)
                print(f"  [?] {directory}")

            else:
                skipped.append(directory)

        except (OSError, ValueError) as error:
            failures.append({
                "path": directory,
                "operation": "directory",
                "error": str(error)
            })

            print(f"  [!] {directory}: {error}")

    print("\n[2/3] Creating safe files...")

    all_files = dict(FILES)

    for placeholder in PLACEHOLDERS:
        all_files[placeholder] = ""

    for relative_path, content in all_files.items():

        try:
            result = create_file(
                root,
                relative_path,
                content,
                dry_run
            )

            if result == "CREATED":
                created.append(relative_path)
                print(f"  [+] {relative_path}")

            elif result == "PLANNED":
                planned.append(relative_path)
                print(f"  [?] {relative_path}")

            else:
                skipped.append(relative_path)
                print(f"  [=] Preserved: {relative_path}")

        except (OSError, ValueError) as error:
            failures.append({
                "path": relative_path,
                "operation": "file",
                "error": str(error)
            })

            print(f"  [!] {relative_path}: {error}")

    report = {
        "project": PROJECT_NAME,
        "generator_version": GENERATOR_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "root": str(root),
        "dry_run": dry_run,
        "summary": {
            "created": len(created),
            "skipped": len(skipped),
            "planned": len(planned),
            "failed": len(failures)
        },
        "created": created,
        "skipped": skipped,
        "planned": planned,
        "failures": failures
    }

    print("\n[3/3] Generation report...")

    if dry_run:
        print("  [?] Report not written during dry run.")

    else:
        report_status = write_report(root, report)

        if report_status == "CREATED":
            print(f"  [+] {REPORT_NAME}")
        else:
            print(f"  [=] Existing report preserved: {REPORT_NAME}")

    print("\n========================================")
    print("             SUMMARY")
    print("========================================")
    print(f"Created : {len(created)}")
    print(f"Skipped : {len(skipped)}")
    print(f"Planned : {len(planned)}")
    print(f"Failed  : {len(failures)}")
    print(f"Root    : {root}")
    print("========================================")

    if dry_run:
        print("\nDRY RUN: No files were created.")

    elif failures:
        print("\nGeneration completed with errors.")

    else:
        print("\nMedOrbits repository generation completed.")

    return report


# ============================================================
# COMMAND LINE
# ============================================================

def main() -> int:

    parser = argparse.ArgumentParser(
        description="MedOrbits automated repository builder"
    )

    parser.add_argument(
        "--root",
        help="Existing repository directory"
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview changes without creating files"
    )

    args = parser.parse_args()

    try:
        root = find_root(args.root)

        print(f"\nRepository: {root}")

        report = generate(
            root,
            dry_run=args.dry_run
        )

        return 1 if report["failures"] else 0

    except (OSError, ValueError) as error:
        print(f"\n[FATAL] {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
