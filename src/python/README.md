# MedOrbits Python

**Project:** MedOrbits Global  
**Package:** `medorbits-src-python`  
**Version:** 3.2.2  
**Runtime:** Python 3.10+  
**License:** MIT

—

## 1. Overview

The `/src/python/` directory contains the Python application layer of MedOrbits Global.

It provides reusable Python modules for:

- Data importing and exporting.
- Data validation and normalization.
- Automation and scheduled processing.
- Database integration.
- Reporting and analytics.
- Repository maintenance.
- System diagnostics.
- Security auditing.
- Data transformation.
- Application support utilities.

The Python layer follows a modular architecture with separation between business logic, infrastructure, command-line utilities, and external integrations.

—

## 2. Architecture

Recommended directory structure:

```text
src/python/
│
├── README.md
├── package.json
├── manifest.json
├── cli.py
│
├── medorbits/
│   ├── __init__.py
│   └── data_import.py
│
├── scripts/
│   ├── README.md
│   ├── bootstrap/
│   ├── data/
│   ├── database/
│   ├── development/
│   ├── diagnostics/
│   ├── maintenance/
│   ├── migrations/
│   ├── reports/
│   ├── security/
│   ├── testing/
│   └── deployment/
│
├── services/
│
├── repositories/
│
├── validators/
│
├── integrations/
│
├── utils/
│
├── tests/
│
├── requirements.txt
└── pyproject.toml
```

This structure is the recommended architecture. Directories and modules should be added as their implementations become available.

—

## 3. Runtime Requirements

| Component | Requirement |
|—|—|
| Python | 3.10 or newer |
| Encoding | UTF-8 |
| Operating systems | Windows, Linux, macOS |
| Data formats | JSON, CSV |
| Testing | unittest / pytest |
| Linting | Ruff |
| Type checking | mypy |
| Security analysis | Bandit |

Check the installed Python version:

```bash
python —version
```

Check Python module availability:

```bash
python -m pip —version
```

—

## 4. Core Modules

### 4.1 Centralized CLI

**File:** `cli.py`

Provides a unified command-line interface for Python utilities.

Available commands:

```bash
python -m medorbits.cli —help

python -m medorbits.cli version

python -m medorbits.cli health

python -m medorbits.cli file-info colleges.csv

python -m medorbits.cli data-validate colleges.csv

python -m medorbits.cli data-import colleges.csv —json
```

The CLI supports:

- Structured JSON output.
- Dataset validation.
- Import previews.
- File metadata inspection.
- Local runtime diagnostics.
- Consistent exit codes.

### 4.2 Data Import Module

**File:** `medorbits/data_import.py`

Provides:

- JSON import.
- CSV import.
- Record validation.
- Duplicate detection.
- SHA-256 fingerprinting.
- Batch processing.
- Dry-run execution.
- Import reporting.
- Persistence adapter integration.

Database persistence must be supplied through an application-level callback.

—

## 5. Module Responsibilities

| Module | Responsibility |
|—|—|
| `medorbits/` | Core Python package |
| `scripts/` | Standalone operational scripts |
| `services/` | Application business services |
| `repositories/` | Database access and persistence |
| `validators/` | Input and business-rule validation |
| `integrations/` | External service integrations |
| `utils/` | Shared utility functions |
| `tests/` | Automated test suites |

### Separation of concerns

- Services contain application workflows.
- Repositories manage persistence.
- Validators enforce input and domain constraints.
- Integrations communicate with external providers.
- Scripts execute operational tasks.
- CLI exposes supported commands.

Avoid putting database queries, business rules, and command-line parsing into one module.

—

## 6. Python Coding Standards

All production Python modules should follow these conventions:

1. Use `snake_case` for functions and module names.
2. Use `PascalCase` for classes.
3. Use `UPPER_SNAKE_CASE` for constants.
4. Add type annotations.
5. Document public functions and classes.
6. Prefer `pathlib` for filesystem operations.
7. Use structured exception handling.
8. Use dependency injection where appropriate.
9. Avoid unnecessary global state.
10. Keep functions focused and reusable.

Recommended module template:

```python
“””
MedOrbits Global
Module: example.py
Version: 3.2.2

Purpose:
    Description of module responsibilities.
“””

from __future__ import annotations

import logging
from typing import Any

LOGGER = logging.getLogger(__name__)


def process_record(record: dict[str, Any]) -> bool:
    “””Validate and process a record.”””

    if not record:
        raise ValueError(“Record cannot be empty.”)

    LOGGER.info(“Processing record.”)

    return True


__all__ = [
    “process_record”,
]
```

—

## 7. Dependency Management

Use Python-native dependency management.

Recommended files:

| File | Purpose |
|—|—|
| `requirements.txt` | Runtime dependencies |
| `requirements-dev.txt` | Development and testing dependencies |
| `pyproject.toml` | Project metadata and tool configuration |
| `package.json` | Existing Node/npm metadata for this subtree |

Install dependencies:

```bash
python -m pip install -r requirements.txt
```

Install development dependencies when configured:

```bash
python -m pip install -r requirements-dev.txt
```

Do not treat `package.json` as a replacement for Python dependency management.

—

## 8. Configuration Management

Configuration must be supplied through approved sources:

1. Command-line arguments.
2. Environment variables.
3. Validated configuration files.
4. Application defaults.

Example:

```python
import os

DATABASE_URL = os.getenv(“DATABASE_URL”)
API_BASE_URL = os.getenv(“API_BASE_URL”)

if not DATABASE_URL:
    raise RuntimeError(
        “DATABASE_URL is not configured.”
    )
```

Never hardcode:

- Database passwords.
- API keys.
- Payment gateway secrets.
- Authentication tokens.
- SMTP credentials.
- Private encryption keys.

Do not expose environment variables in diagnostic output.

—

## 9. Data Import and Export

All import operations must follow a controlled workflow.

```text
Source File
    |
    v
File Access Validation
    |
    v
Format Detection
    |
    v
Parsing
    |
    v
Record Normalization
    |
    v
Schema Validation
    |
    v
Duplicate Detection
    |
    v
Dry Run / Preview
    |
    v
Repository Persistence
    |
    v
Import Report
```

### Supported formats

- JSON
- CSV

### Import requirements

- Validate file extensions.
- Restrict file access to approved directories.
- Apply file-size limits.
- Validate required fields.
- Detect duplicate records.
- Preserve source data.
- Report rejected records.
- Support dry-run execution.
- Use transactional persistence.

For large datasets, use streaming and bounded batches rather than loading the entire dataset into memory.

—

## 10. Database Integration

Database access must be implemented through repository and adapter modules.

Supported architectural integrations may include:

- MySQL.
- PostgreSQL.
- SQLite for local testing.

Database-specific drivers should be declared in Python dependency manifests when selected.

Requirements:

- Parameterized SQL.
- Connection pooling.
- Transaction management.
- Database migrations.
- Unique constraints.
- Query timeouts.
- Controlled retries.
- Structured database errors.
- Audit logging for sensitive operations.

The Python package should not create a separate database schema that conflicts with the main MedOrbits backend.

—

## 11. Security Standards

### Input validation

Validate all external inputs, including:

- CSV and JSON records.
- File paths.
- API responses.
- Environment configuration.
- Database identifiers.
- Command-line arguments.

### File security

- Prevent path traversal.
- Resolve symbolic links safely.
- Restrict file access.
- Validate file formats.
- Apply size limits.
- Avoid unsafe temporary-file handling.

### Sensitive data

Never log or expose:

- Passwords.
- Access tokens.
- Payment credentials.
- Student identity documents.
- Private admission records.
- Confidential application data.

### Production execution

Destructive scripts must require explicit authorization and appropriate confirmation.

Use dry-run functionality wherever practical.

—

## 12. Logging and Error Handling

Use Python’s `logging` framework.

Recommended logging levels:

| Level | Purpose |
|—|—|
| DEBUG | Development diagnostics |
| INFO | Normal execution |
| WARNING | Recoverable issues |
| ERROR | Failed operation |
| CRITICAL | Severe system failure |

Recommended logging configuration:

```python
import logging

logging.basicConfig(
    level=logging.INFO,
    format=(
        “%(asctime)s “
        “%(levelname)s “
        “%(name)s: %(message)s”
    ),
)

logger = logging.getLogger(“medorbits”)
```

Use application-specific exceptions instead of silently ignoring failures.

—

## 13. Testing Standards

Recommended test structure:

```text
tests/
├── __init__.py
├── unit/
│   ├── test_data_import.py
│   ├── test_validators.py
│   └── test_utils.py
│
├── integration/
│   ├── test_repositories.py
│   └── test_services.py
│
├── fixtures/
│   ├── valid/
│   └── invalid/
│
└── conftest.py
```

Run tests:

```bash
python -m unittest discover -s tests -v
```

If pytest is configured:

```bash
python -m pytest tests -v
```

Run static checks:

```bash
ruff check .
ruff format —check .
mypy .
bandit -r .
```

Only run tools installed and configured in the environment.

—

## 14. CLI Exit Codes

| Code | Meaning |
|—|—|
| `0` | Success |
| `1` | General execution error |
| `2` | Invalid arguments |
| `3` | Data validation failure |
| `4` | Database or external service failure |
| `5` | Security or permission failure |
| `130` | Execution interrupted |

Keep exit codes consistent across scripts and automated workflows.

—

## 15. Automation and Background Processing

Python utilities may integrate with:

- GitHub Actions.
- Cron.
- Windows Task Scheduler.
- Backend worker processes.
- Approved queue systems.
- CI/CD pipelines.

Production automation should be:

- Idempotent where possible.
- Safe to retry.
- Observable.
- Time-bounded.
- Protected against concurrent execution.
- Designed for recoverable failures.

Critical payment, admission, and notification workflows should use durable job processing and database-backed state transitions.

—

## 16. Node.js Integration

The Python layer operates alongside the main Node.js application.

Integration options:

- Controlled subprocess execution.
- Internal HTTP APIs.
- Background job queues.
- Shared database repositories.
- Scheduled automation.

Do not expose arbitrary Python execution through public HTTP endpoints.

The existing `/src/python/package.json` provides npm metadata; it does not install or execute Python dependencies automatically.

—

## 17. Development Commands

From the Python source directory:

```bash
python —version

python -m medorbits.cli —help

python -m medorbits.cli health

python -m medorbits.cli version

python -m compileall -q .

python -m unittest discover -s tests -v
```

Run a CSV validation preview:

```bash
python -m medorbits.cli data-validate colleges.csv \
  —import-dir ../../data/staging
```

Run an import preview:

```bash
python -m medorbits.cli data-import colleges.csv \
  —import-dir ../../data/staging \
  —json
```

—

## 18. Implementation Status

The following files have been defined in the current architecture:

| File | Responsibility |
|—|—|
| `cli.py` | Centralized Python CLI |
| `medorbits/data_import.py` | CSV and JSON import utilities |
| `manifest.json` | Architecture manifest |
| `package.json` | npm metadata |
| `scripts/README.md` | Scripts directory documentation |

Other directories and modules in this README are architectural recommendations, not confirmation of implemented files.

—

## 19. Development Checklist

Before adding a Python module:

- [ ] Confirm that functionality does not already exist.
- [ ] Select the correct architectural layer.
- [ ] Follow Python naming conventions.
- [ ] Add type hints and docstrings.
- [ ] Validate external input.
- [ ] Implement structured logging.
- [ ] Add meaningful exception handling.
- [ ] Add unit tests.
- [ ] Document configuration requirements.
- [ ] Review security implications.
- [ ] Verify Python compatibility.
- [ ] Update the manifest when architecture changes.

—

## 20. Maintenance Policy

The MedOrbits Python layer must remain:

- Modular.
- Secure.
- Maintainable.
- Testable.
- Automation-friendly.
- Database-independent where practical.
- Compatible with the main MedOrbits backend.

Prefer shared utilities and reusable services over duplicated implementations.

All production changes must undergo code review, testing, and security validation before deployment.

—

**Maintainer:** MedOrbits Global  
**Package:** `medorbits-src-python`  
**Version:** 3.2.2  
**License:** MIT
