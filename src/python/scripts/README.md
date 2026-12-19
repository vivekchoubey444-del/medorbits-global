# MedOrbits Python Scripts

**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Directory:** `/src/python/scripts/`  
**Runtime:** Python 3.10+  
**License:** MIT

—

## 1. Overview

The `scripts/` directory contains standalone Python utilities for maintaining, validating, automating, and supporting the MedOrbits platform.

Scripts should be independently executable, reusable, testable, and safe to run in development, staging, and production environments.

Typical responsibilities include:

- Data processing and transformation.
- Import and export automation.
- Dataset validation.
- Repository maintenance.
- Database migration support.
- File inventory and integrity checks.
- Scheduled maintenance operations.
- Deployment preparation.
- Diagnostic and reporting utilities.
- Security and compliance checks.

—

## 2. Directory Architecture

Recommended structure:

```text
scripts/
├── README.md
│
├── bootstrap/
│   ├── setup_environment.py
│   ├── initialize_project.py
│   └── verify_runtime.py
│
├── data/
│   ├── import_data.py
│   ├── export_data.py
│   ├── validate_data.py
│   ├── normalize_data.py
│   ├── deduplicate_data.py
│   └── generate_reports.py
│
├── database/
│   ├── check_connection.py
│   ├── backup_database.py
│   ├── restore_database.py
│   ├── migrate_database.py
│   └── verify_schema.py
│
├── development/
│   ├── dev_check.py
│   ├── generate_fixtures.py
│   └── reset_local_environment.py
│
├── diagnostics/
│   ├── system_health.py
│   ├── dependency_check.py
│   ├── inspect_environment.py
│   └── diagnose_imports.py
│
├── maintenance/
│   ├── cleanup_cache.py
│   ├── cleanup_temp_files.py
│   ├── archive_logs.py
│   └── verify_file_integrity.py
│
├── migrations/
│   ├── README.md
│   └── versions/
│
├── reports/
│   ├── repository_report.py
│   ├── data_quality_report.py
│   └── dependency_report.py
│
├── security/
│   ├── audit_dependencies.py
│   ├── scan_secrets.py
│   ├── validate_permissions.py
│   └── check_configuration.py
│
├── testing/
│   ├── run_unit_tests.py
│   ├── run_integration_tests.py
│   └── validate_test_data.py
│
└── deployment/
    ├── pre_deploy_check.py
    ├── verify_release.py
    └── post_deploy_check.py
```

This is a recommended architecture. Create individual scripts only when their functionality is implemented and tested.

—

## 3. Script Naming Conventions

Use descriptive lowercase `snake_case` names.

| Convention | Example |
|—|—|
| Data import | `import_data.py` |
| Data export | `export_data.py` |
| Validation | `validate_data.py` |
| Diagnostics | `system_health.py` |
| Maintenance | `cleanup_cache.py` |
| Security | `audit_dependencies.py` |
| Deployment | `pre_deploy_check.py` |
| Reporting | `generate_reports.py` |

Avoid:

- Generic names such as `script1.py`.
- Ambiguous names such as `helper.py`.
- Duplicate functionality across directories.
- Names that conflict with Python standard-library modules.

—

## 4. Python Runtime Standards

All scripts should:

- Support Python 3.10 or newer.
- Use UTF-8 encoding.
- Include type hints.
- Include meaningful docstrings.
- Use `pathlib` for filesystem operations.
- Use `logging` instead of uncontrolled print statements.
- Use explicit exception handling.
- Provide predictable exit codes.
- Avoid unnecessary third-party dependencies.

Use the following standard structure:

```python
from __future__ import annotations

import argparse
import logging
import sys

LOGGER = logging.getLogger(__name__)


def run() -> int:
    “””Execute the script.”””

    LOGGER.info(“Starting operation.”)

    return 0


def main() -> int:
    “””Application entry point.”””

    try:
        return run()

    except KeyboardInterrupt:
        LOGGER.warning(“Operation cancelled.”)
        return 130

    except Exception:
        LOGGER.exception(“Operation failed.”)
        return 1


if __name__ == “__main__”:
    logging.basicConfig(
        level=logging.INFO,
        format=(
            “%(asctime)s “
            “%(levelname)s “
            “%(name)s: %(message)s”
        ),
    )

    sys.exit(main())
```

—

## 5. CLI Integration

The centralized CLI is:

`/src/python/cli.py`

The data-import module is:

`/src/python/medorbits/data_import.py`

Scripts should reuse these modules rather than duplicating import, validation, and reporting logic.

Example:

```bash
python -m medorbits.cli —help

python -m medorbits.cli health

python -m medorbits.cli version

python -m medorbits.cli data-validate colleges.csv

python -m medorbits.cli data-import colleges.csv —json
```

Standalone scripts should provide their own `—help` documentation and appropriate command-line arguments.

—

## 6. Configuration Management

Configuration should come from:

1. Explicit command-line arguments.
2. Environment variables.
3. Approved configuration files.
4. Safe application defaults.

Never hardcode:

- Database passwords.
- API keys.
- Authentication tokens.
- SMTP credentials.
- Payment gateway secrets.
- Production connection strings.

Example:

```python
import os

DATABASE_URL = os.getenv(“DATABASE_URL”)

if not DATABASE_URL:
    raise RuntimeError(
        “DATABASE_URL is not configured.”
    )
```

Do not print secret values in logs or diagnostic reports.

—

## 7. Logging Standards

Use Python’s standard logging framework.

Recommended levels:

| Level | Purpose |
|—|—|
| DEBUG | Detailed development diagnostics |
| INFO | Normal execution progress |
| WARNING | Recoverable problems |
| ERROR | Operation failures |
| CRITICAL | Severe system failures |

Recommended practices:

- Include timestamps.
- Include script and module names.
- Avoid logging sensitive student information.
- Avoid logging passwords and authentication tokens.
- Use rotating log handlers for persistent application logs.
- Keep console output suitable for automation.

—

## 8. Data Processing Standards

Data-processing scripts must:

- Validate input before processing.
- Support CSV and JSON where appropriate.
- Detect duplicate records.
- Preserve source data.
- Use explicit field mappings.
- Validate required fields.
- Report rejected records.
- Avoid silently discarding invalid information.
- Support dry-run execution for potentially destructive operations.

For large datasets, prefer streaming and bounded batch processing.

—

## 9. Database Operations

Database scripts must use approved repository and database adapters.

Requirements:

- Use parameterized SQL queries.
- Apply transactions to related changes.
- Validate backup destinations.
- Verify backup integrity.
- Never overwrite production data without explicit authorization.
- Require confirmation for destructive operations.
- Maintain migration history.
- Record execution results in audit logs.

Database credentials must be obtained from secure environment configuration.

—

## 10. Security Requirements

Every script must follow the MedOrbits security baseline.

### File operations

- Restrict access to approved directories.
- Resolve and validate file paths.
- Protect against path traversal.
- Avoid unsafe symbolic-link handling.
- Validate uploaded and imported file types.
- Apply file-size limits.

### External input

- Validate command-line arguments.
- Validate API responses.
- Reject malformed JSON.
- Avoid executing imported content.
- Never use `eval()` or unsafe dynamic execution.

### Production operations

- Require appropriate authorization.
- Prefer explicit dry-run modes.
- Protect production credentials.
- Record security-sensitive actions.
- Avoid exposing personal or confidential data.

—

## 11. Testing Requirements

Scripts should be tested before integration into automated workflows.

Recommended testing tools:

- `unittest`
- `pytest` (if installed)
- `ruff`
- `mypy`
- `bandit`

Example commands:

```bash
python -m compileall -q src/python

python -m unittest discover \
  -s src/python/tests \
  -v

ruff check src/python

mypy src/python

bandit -r src/python
```

Only execute commands for tools installed in the environment.

Test coverage should include:

- Valid inputs.
- Invalid inputs.
- Empty files.
- Missing configuration.
- Permission failures.
- Duplicate records.
- Unexpected exceptions.
- Large datasets.
- Interrupted execution.

—

## 12. Automation and Scheduling

Scripts may be integrated with:

- GitHub Actions.
- Cron.
- Windows Task Scheduler.
- CI/CD workflows.
- Approved background workers.

Scheduled scripts must be:

- Idempotent where possible.
- Safe to retry.
- Observable through logs.
- Protected against overlapping execution.
- Designed with explicit timeout and failure behavior.

Critical jobs should use durable job queues or distributed scheduling rather than relying on an individual local script process.

—

## 13. Exit Code Convention

| Exit code | Meaning |
|—|—|
| `0` | Successful execution |
| `1` | General execution failure |
| `2` | Invalid arguments or configuration |
| `3` | Validation failure |
| `4` | Database or external service failure |
| `5` | Permission or security failure |
| `130` | Operation interrupted |

Use consistent exit codes across scripts.

—

## 14. Documentation Requirements

Every production-ready script should document:

- Purpose.
- File location.
- Required Python version.
- Dependencies.
- Command-line arguments.
- Environment variables.
- Input and output formats.
- Permissions.
- Side effects.
- Failure behavior.
- Example commands.

Scripts that modify production data must explicitly document their rollback and recovery procedures.

—

## 15. Implementation Status

The directory structure in this document describes the recommended architecture.

It does not confirm that all listed scripts currently exist.

Current known Python modules:

| File | Responsibility |
|—|—|
| `../cli.py` | Centralized command-line interface |
| `../medorbits/data_import.py` | Structured CSV and JSON importing |
| `../manifest.json` | Python package architecture metadata |
| `../package.json` | Node/npm metadata for this subtree |

—

## 16. Development Checklist

Before adding a new script:

- [ ] Confirm the functionality does not already exist.
- [ ] Select the correct directory.
- [ ] Follow Python naming conventions.
- [ ] Add type hints and docstrings.
- [ ] Validate external inputs.
- [ ] Add structured logging.
- [ ] Define exit codes.
- [ ] Add unit tests.
- [ ] Document CLI usage.
- [ ] Review security implications.
- [ ] Test on supported Python versions.
- [ ] Update the relevant documentation.

—

## 17. Maintenance Policy

The MedOrbits Python scripts directory should remain modular, secure, maintainable, and automation-friendly.

Prefer shared services and utilities over duplicated implementations.

All production scripts must be reviewed and tested before deployment.

**Maintainer:** MedOrbits Global  
**Version:** 3.2.2  
**License:** MIT
