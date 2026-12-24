# MedOrbits Python

**Project:** MedOrbits Global  
**Package:** `medorbits-python`  
**Version:** `3.2.3`  
**Status:** Development  
**Module System:** ECMAScript Modules (ESM)  
**Package Manager:** npm 10.9.0  
**Python Requirement:** Python 3.12 or later

—

## 1. Overview

The `python/` directory contains Python-based tooling, automation resources, repository maintenance utilities, auditing workflows, reporting systems, validation utilities and supporting project integrations for MedOrbits Global.

MedOrbits Global provides medical education, admissions, student services, career guidance and recruitment services.

The Python project is intended to support the technical and operational infrastructure behind these services through structured automation, data processing, dependency auditing, reporting and repository governance.

This directory may also contain JavaScript and other supporting project files where required by its package configuration.

—

## 2. Project Objectives

The principal objectives are:

- Automate repetitive repository maintenance operations.
- Support dependency and software composition auditing.
- Generate structured security and compliance reports.
- Maintain historical dependency audit records.
- Support Software Bill of Materials (SBOM) generation.
- Validate project configuration and structured data.
- Maintain file integrity and provenance records.
- Support repository diagnostics and operational reporting.
- Improve reproducibility and deployment preparation.
- Provide controlled integration points for PostgreSQL-backed services.

—

## 3. Directory Architecture

The current Python scripts architecture is organized as follows:

```text
python/
├── scripts/
│   ├── Status/
│   ├── automation/
│   ├── html-pages/
│   ├── maintenance/
│   ├── migrations/
│   ├── reporting/
│   ├── repository/
│   ├── validators/
│   ├── auditing/
│   ├── diagnostics/
│   ├── ai/
│   ├── backup/
│   ├── data/
│   ├── deployment/
│   ├── __init__.py
│   └── README.md
│
├── reports/
│   └── dependency-audit/
│       ├── manifests/
│       ├── licenses/
│       ├── sbom/
│       └── historical/
│
├── package.json
├── package-lock.json
├── CHANGELOG.md
└── README.md
```

The architecture above describes the principal known project areas. Additional files may exist within these directories.

### 3.1 Scripts

| Directory | Responsibility |
|—|—|
| `Status/` | Status information and operational state utilities |
| `automation/` | Automated repository and project workflows |
| `html-pages/` | HTML page generation and related utilities |
| `maintenance/` | Maintenance and cleanup operations |
| `migrations/` | Migration-related scripts |
| `reporting/` | Report generation and processing |
| `repository/` | Repository inspection and management |
| `validators/` | Input, configuration and data validation |
| `auditing/` | Dependency and security auditing |
| `diagnostics/` | Diagnostic and troubleshooting utilities |
| `ai/` | AI-related integration utilities |
| `backup/` | Backup-related operations |
| `data/` | Data processing and supporting datasets |
| `deployment/` | Deployment preparation and automation |

Directory names describe intended responsibilities; they do not establish that every feature is implemented.

—

## 4. Dependency Audit Architecture

The dependency audit reporting area is:

```text
reports/dependency-audit/
├── manifests/
├── licenses/
├── sbom/
└── historical/
```

### 4.1 Manifests

The manifests area maintains structured audit registration, dependency metadata, provenance, integrity, validation, verification, history and policy records.

### 4.2 License Auditing

The licenses area maintains license inventory, compliance assessment, attribution, third-party notices, exceptions and evidence references.

License assessment must preserve the distinction between automated identification and legal interpretation.

### 4.3 SBOM

The SBOM area maintains Software Bill of Materials records and related generation, validation and integrity metadata.

CycloneDX 1.6 is the designated primary SBOM format in the current project configuration.

### 4.4 Historical Auditing

The historical area preserves monthly dependency audit snapshots.

The monthly archive is intended to include:

- Audit manifest.
- Critical vulnerability findings.
- High-severity vulnerability findings.
- Moderate vulnerability findings.
- Low-severity vulnerability findings.
- Audit summary.
- Dependency inventory.
- License compliance report.
- SBOM snapshot.

Historical records must preserve original audit evidence and must not be silently overwritten.

—

## 5. Runtime Requirements

### 5.1 Node.js

Supported Node.js engine declaration:

```json
{
  “node”: “^22.19.0 || ^24.0.0 || >=26.0.0”
}
```

### 5.2 npm

Minimum npm version:

```text
10.9.0
```

Configured package manager:

```text
npm@10.9.0
```

### 5.3 Python

Python scripts should target Python 3.12 or later unless a specific script documents a different compatibility requirement.

Recommended practices:

- Use isolated virtual environments.
- Declare third-party dependencies explicitly.
- Avoid relying on globally installed packages.
- Use type annotations where practical.
- Handle filesystem and database failures explicitly.
- Keep secrets outside source-controlled configuration files.

—

## 6. Installation

Run commands from the repository root or the appropriate project directory.

### 6.1 Install Node.js Dependencies

```bash
cd python
npm ci
```

`npm ci` is preferred for reproducible installations when a synchronized `package-lock.json` is available.

### 6.2 Configure Python Environment

```bash
cd python

python3 -m venv .venv
```

Activate the environment on Linux or macOS:

```bash
source .venv/bin/activate
```

Activate on Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Upgrade pip:

```bash
python -m pip install —upgrade pip
```

Install project Python dependencies only after the applicable dependency declaration has been identified.

—

## 7. Execution

Python scripts should be executed using their documented paths and entry points.

Example:

```bash
python python/scripts/auditing/example.py
```

For scripts requiring the virtual environment, activate it first.

Do not assume that every script supports direct execution. Some utilities may require configuration, arguments, environment variables or other modules.

### Execution Requirements

- Validate arguments before processing.
- Use explicit exit codes.
- Log operational errors.
- Avoid exposing credentials in console output.
- Use deterministic processing where possible.
- Preserve source files during report generation.
- Avoid destructive operations without explicit authorization.

—

## 8. Dependency Security Auditing

The dependency auditing workflow is intended to support:

1. Repository source discovery.
2. Package manifest identification.
3. Lockfile inspection.
4. Dependency collection.
5. Direct and transitive dependency classification.
6. Component normalization.
7. Package URL identification.
8. Vulnerability correlation.
9. License identification.
10. SBOM reconciliation.
11. Report generation.
12. Integrity calculation.
13. Validation.
14. Verification.
15. Historical preservation.

A completed audit must be based on actual source discovery and recorded execution results.

An empty findings array must never be interpreted as proof that a repository contains no vulnerabilities.

—

## 9. Reporting Standards

Reports should use structured JSON wherever machine-readable records are required.

Recommended standards include:

| Area | Standard |
|—|—|
| JSON | JSON syntax and consistent field definitions |
| Timestamps | UTC and ISO 8601 |
| File integrity | SHA-256 |
| Structured canonicalization | RFC 8785 JCS where applicable |
| SBOM | CycloneDX 1.6 |
| Package identifiers | Package URL (purl) |
| Vulnerability identifiers | CVE, GHSA, OSV and supported advisory identifiers |
| Versioning | Semantic Versioning |
| Change documentation | Keep a Changelog |

Raw-file integrity hashes must be calculated from the exact file bytes.

Canonicalization of structured JSON must not replace raw-file hashing where the integrity policy requires the original bytes.

—

## 10. Database Integration

PostgreSQL integration may be used for structured audit metadata, reporting records and operational registries.

Proposed database configuration:

| Setting | Value |
|—|—|
| Database engine | PostgreSQL |
| Schema | `security` |
| Connection variable | `DATABASE_URL` |
| Synchronization | Disabled by default |
| Transaction handling | Required for implemented synchronization |
| Failure handling | Rollback on transaction failure |

Database integration must remain explicitly identified as proposed until the required migrations, application services, permissions and synchronization workflows are implemented and verified.

Never store database passwords or connection secrets directly in this README.

—

## 11. Security Requirements

All scripts and automation workflows must follow these principles:

- Apply least-privilege access.
- Validate external and user-provided input.
- Keep credentials outside committed files.
- Avoid unsafe shell command construction.
- Use controlled filesystem paths.
- Protect historical audit records.
- Record security-relevant changes.
- Verify file integrity where required.
- Quarantine suspicious or integrity-failing artifacts.
- Avoid unauthorized deletion or modification.
- Separate validation from verification.
- Preserve audit provenance.

Security controls must not be described as active until their implementation has been established.

—

## 12. Development Standards

### Code Quality

- Prefer readable and maintainable code.
- Use descriptive function and variable names.
- Keep responsibilities separated.
- Avoid unnecessary duplication.
- Document complex processing logic.
- Handle exceptions explicitly.
- Keep configuration separate from business logic.

### Python Standards

- Follow PEP 8.
- Use type annotations.
- Use `pathlib` for filesystem paths.
- Use context managers for resource handling.
- Use structured logging.
- Avoid hardcoded environment-specific paths.
- Keep third-party imports documented.

### JavaScript Standards

- Use ECMAScript modules.
- Avoid unnecessary CommonJS interoperability.
- Follow the declared Node.js engine range.
- Maintain package-lock consistency.
- Use asynchronous error handling correctly.

—

## 13. Testing and Validation

Testing should cover:

- Unit tests.
- Integration tests.
- JSON configuration validation.
- Dependency collection.
- Package identifier validation.
- Source traceability.
- SBOM consistency.
- License reference consistency.
- Vulnerability reference consistency.
- Integrity calculation.
- Historical archive consistency.
- Database transaction handling where implemented.

A successful test result must be supported by actual execution evidence.

Do not treat a configured test plan as proof that tests have passed.

—

## 14. Version Management

The package identity is:

```text
Package: medorbits-python
Version: 3.2.3
License: UNLICENSED
Private: true
Module system: ESM
Package manager: npm 10.9.0
```

Version changes must be synchronized across:

- `package.json`
- `package-lock.json`
- Package metadata registries
- `CHANGELOG.md`
- Release documentation where applicable

Use Semantic Versioning:

- MAJOR: Breaking changes.
- MINOR: Backward-compatible features.
- PATCH: Backward-compatible fixes and maintenance.

—

## 15. Changelog

All notable project changes are documented in:

```text
CHANGELOG.md
```

The changelog must distinguish implemented changes from planned work.

Release dates and version entries must reflect actual releases.

—

## 16. Environment Configuration

Environment-specific settings should be supplied through environment variables or protected configuration.

Example variable names:

```text
DATABASE_URL
NODE_ENV
PYTHON_ENV
LOG_LEVEL
```

These are configuration examples, not confirmation that every variable is currently consumed by the application.

Never commit real credentials, tokens, private keys or database passwords.

—

## 17. Operational Readiness

Before deploying a new version, verify:

- [ ] Runtime compatibility.
- [ ] Package metadata consistency.
- [ ] Lockfile synchronization.
- [ ] Dependency installation.
- [ ] Applicable automated tests.
- [ ] Configuration validation.
- [ ] Security review.
- [ ] Report generation.
- [ ] SBOM validation.
- [ ] License assessment.
- [ ] Integrity verification.
- [ ] Historical archive consistency.
- [ ] Database migration readiness, if applicable.
- [ ] Backup and recovery readiness.
- [ ] Deployment configuration.

A checked item must represent an actually completed and evidenced activity.

—

## 18. Governance and Maintenance

This README defines the general operating and development conventions for the `python/` project directory.

More specific requirements should be documented in the relevant subdirectory README files and associated governance registries.

When updating the architecture:

1. Preserve existing working interfaces.
2. Document structural changes.
3. Update affected references.
4. Maintain backward compatibility where possible.
5. Validate file paths and cross-references.
6. Update the changelog.
7. Preserve historical records.
8. Document implementation status accurately.

—

## 19. Project Information

**Project:** MedOrbits Global  
**Package:** `medorbits-python`  
**Website:** https://medorbits.in  
**Version:** 3.2.3  
**Status:** Development  
**License:** UNLICENSED  
**Package visibility:** Private

—

## 20. Disclaimer

This README describes the project architecture, intended responsibilities and operating conventions.

It does not certify that all documented automation, auditing, database, security, reporting or deployment capabilities have been implemented.

Operational claims must be supported by source code, configuration, execution results and verification evidence.

—

**Maintained by MedOrbits Global.**
