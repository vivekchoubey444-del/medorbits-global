# ============================================================
# MEDORBITS GLOBAL
# PYTHON CONFIGURATION DIRECTORY GOVERNANCE
# ============================================================
#
# Organization : MedOrbits Global
# Component    : Python Configuration Management
# Directory    : /python/config/
# Filename     : README.md
# Version      : 3.1.0
# Classification : Internal Documentation
# Policy       : Controlled Configuration Governance
# Encoding     : UTF-8
# Line Endings : LF
#
# ============================================================

# MedOrbits Python Configuration

**Directory:** `/python/config/`

**Application:** MedOrbits Global

**Version:** 3.1.0

**Classification:** Internal Configuration Documentation

**Purpose:** Centralize and govern configuration for Python-based importers, data processing services, validation pipelines, database diagnostics and scheduled background jobs.

—

## 1. Overview

The `/python/config/` directory contains configuration files controlling the operational behavior of MedOrbits Python services.

Its responsibilities include:

- External data-source registration.
- Secure source retrieval.
- Data import configuration.
- Configuration validation.
- Database diagnostic requirements.
- Data normalization and processing.
- Record deduplication.
- Import and publication governance.
- Background task configuration.
- Operational monitoring.
- Environment-specific settings.

Configuration files define operational policies and parameters.

They do not independently implement or enforce application behavior.

Python services must explicitly load, validate, interpret and enforce every applicable configuration setting.

The configuration directory follows these principles:

1. Explicit configuration ownership.
2. Fail-closed validation.
3. Controlled external-source trust.
4. Separation of configuration and implementation.
5. Protection of manually maintained data.
6. Traceable configuration changes.
7. Environment-aware execution.
8. Human-controlled publication.

—

## 2. Directory Structure

### 2.1 Current directory layout

```text
python/
├── config/
│   ├── README.md
│   │
│   ├── live-source-import.json
│   │
│   ├── database/
│   │   └── diagnostics.json
│   │
│   └── schemas/
│       └── live-source-import.schema.json
│
├── ...
```

### 2.2 Directory responsibilities

| Path | Responsibility |
|—|—|
| `README.md` | Configuration directory documentation |
| `live-source-import.json` | External source import configuration |
| `database/diagnostics.json` | Database schema diagnostic requirements |
| `schemas/` | JSON Schema validation definitions |

Additional configuration files should be registered in this README when introduced.

Do not place generated reports, runtime logs, temporary data or imported datasets in this directory.

### 2.3 File ownership

Configuration files must have a clearly defined operational owner.

Changes to security-sensitive settings, trusted hosts, publication rules and database requirements must undergo review before deployment.

—

## 3. Configuration Registry

### 3.1 Live Source Import Configuration

**File:** `live-source-import.json`

**Path:** `/python/config/live-source-import.json`

**Version:** 3.1.0

**Component:** Live Source Import Engine

**Purpose:** Govern the retrieval, validation, normalization, deduplication, quarantine, review and publication of external JSON data.

The configuration controls the following components.

| Section | Responsibility |
|—|—|
| `governance` | Configuration ownership and policy enforcement |
| `schema_validation` | Configuration schema validation |
| `allowed_hosts` | Approved hostname registry |
| `sources` | Registered external data endpoints |
| `settings` | HTTP and execution limits |
| `security` | Network and SSRF protections |
| `validation` | Incoming data validation |
| `normalization` | Data normalization rules |
| `deduplication` | Duplicate record detection |
| `publication` | Review and publication permissions |
| `retry` | Failure recovery and backoff |
| `rate_limit` | Request frequency restrictions |
| `change_detection` | Record change tracking |
| `provenance` | Source attribution and traceability |
| `storage` | Persistence and retention policies |
| `quarantine` | Invalid record isolation |
| `logging` | Operational and audit logging |
| `monitoring` | Health and performance monitoring |
| `execution` | Import execution controls |
| `compatibility` | Configuration migration compatibility |

### 3.2 Registered source categories

The source registry supports:

| Category | Resource |
|—|—|
| `announcement` | Announcements |
| `notification` | Notifications |
| `news` | News and updates |
| `admission` | Admission information |
| `college` | College catalogue |
| `university` | University catalogue |
| `course` | Course catalogue |
| `exam` | Entrance examinations |
| `scholarship` | Scholarships |
| `fee` | Fee structures |
| `hostel` | Hostel information |
| `career` | Career options |
| `job` | Job opportunities |
| `service` | Consultancy services |
| `faq` | Frequently asked questions |
| `testimonial` | Testimonials |
| `document_resource` | Document resources |
| `country` | Country catalogue |

Each source must have a unique identifier and an explicitly registered category.

### 3.3 Source activation policy

New sources must remain disabled until their ownership, hostname, endpoint and expected content have been verified.

A source being present in the configuration does not mean it is trusted.

Required conditions include:

- Approved hostname.
- Verified source identity.
- Valid HTTPS endpoint.
- Successful configuration validation.
- Successful endpoint and content verification.
- Explicit source approval.
- Authorized activation.

An unverified source must not be fetched or published.

—

## 4. Database Diagnostics Configuration

**File:** `diagnostics.json`

**Path:** `/python/config/database/diagnostics.json`

**Component:** Database Schema Verification

**Purpose:** Define mandatory database objects and requirements used by database diagnostic and schema verification services.

The configuration may define:

- Required database tables.
- Required columns.
- Column types and nullability.
- Primary-key requirements.
- Required indexes.
- Additional index definitions.
- Foreign-key relationships.
- Unique constraints.
- Referential integrity checks.
- Schema migration compatibility.
- Diagnostic reporting requirements.

Database diagnostic configuration must remain separate from live-source import configuration.

The diagnostic service must compare configured expectations against the actual database schema.

Do not treat declared requirements as proof that a database object exists.

Database migrations must be reviewed independently.

—

## 5. JSON Schema Management

**Directory:** `/python/config/schemas/`

**Primary schema:** `live-source-import.schema.json`

JSON configuration files and JSON Schema definitions have different responsibilities.

### Configuration files

Define actual operational values, such as:

- Enabled sources.
- Allowed hosts.
- Timeouts.
- Import limits.
- Publication policies.

### JSON Schema files

Define structural requirements, including:

- Required properties.
- Accepted property types.
- Enumerated values.
- Array constraints.
- Numeric limits.
- Nested object structures.
- Validation rules.

### Schema validation requirements

The importer should:

1. Load the configuration.
2. Load the corresponding schema.
3. Validate the schema itself.
4. Validate the configuration against the schema.
5. Reject invalid configuration.
6. Continue only after successful validation.

Use JSON Schema Draft 2020-12.

Schema files must be maintained independently from operational configuration files.

A schema reference inside a configuration file does not automatically validate that configuration.

—

## 6. Configuration Loading

Python services must load configuration from an explicitly controlled directory.

Configuration loading must:

- Restrict access to registered configuration filenames.
- Reject path traversal.
- Resolve and verify filesystem paths.
- Use UTF-8 encoding.
- Reject malformed JSON.
- Reject duplicate JSON object keys.
- Require a JSON object at the root.
- Avoid printing sensitive configuration values.

### 6.1 Recommended configuration loader

**Suggested file:** `/python/config_loader.py`

```python
#!/usr/bin/env python3
“””
MedOrbits Global
Central Python Configuration Loader

Responsibilities:
- Controlled configuration file access.
- Path traversal prevention.
- UTF-8 JSON loading.
- Duplicate JSON key rejection.
- Root object validation.
“””

import json
from pathlib import Path
from typing import Any


PROJECT_ROOT = Path(__file__).resolve().parent

CONFIG_DIR = (PROJECT_ROOT / “config”).resolve()


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]]
) -> dict[str, Any]:
    “””Reject duplicate keys in JSON objects.”””

    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON configuration key: {key}”
            )

        result[key] = value

    return result


def load_json_config(filename: str) -> dict[str, Any]:
    “””Load a JSON configuration from the trusted config directory.”””

    if not isinstance(filename, str):
        raise TypeError(“Configuration filename must be a string.”)

    if not filename or Path(filename).name != filename:
        raise ValueError(
            “Configuration filename must not contain a path.”
        )

    if not filename.endswith(“.json”):
        raise ValueError(
            “Only JSON configuration files are supported.”
        )

    config_path = (CONFIG_DIR / filename).resolve()

    if not config_path.is_relative_to(CONFIG_DIR):
        raise ValueError(
            “Configuration path is outside the config directory.”
        )

    if not config_path.is_file():
        raise RuntimeError(
            f”Required configuration file is missing: {filename}”
        )

    try:
        with config_path.open(“r”, encoding=“utf-8”) as file:
            configuration = json.load(
                file,
                object_pairs_hook=reject_duplicate_keys
            )

    except json.JSONDecodeError as exc:
        raise RuntimeError(
            f”Invalid JSON configuration: {filename}”
        ) from exc

    except UnicodeDecodeError as exc:
        raise RuntimeError(
            f”Invalid configuration encoding: {filename}”
        ) from exc

    except ValueError as exc:
        raise RuntimeError(
            f”Configuration validation failed: {filename}”
        ) from exc

    if not isinstance(configuration, dict):
        raise RuntimeError(
            f”Configuration must contain a JSON object: {filename}”
        )

    return configuration


if __name__ == “__main__”:
    configuration = load_json_config(
        “live-source-import.json”
    )

    sources = configuration.get(“sources”, [])

    print(“MedOrbits configuration loaded successfully.”)
    print(f”Registered source count: {len(sources)}”)
```

**Implementation note:** This loader validates file access and JSON syntax. It does not replace JSON Schema validation or application-specific security checks.

The loader also assumes the configuration directory is protected against concurrent filesystem modification by unauthorized processes.

—

## 7. Environment-Specific Configuration

Supported environments:

- `development`
- `test`
- `staging`
- `production`

Use environment variables for deployment-specific settings and secrets.

### 7.1 Recommended environment variables

```dotenv
MEDORBITS_ENV=development

MEDORBITS_IMPORT_ENABLED=false

MEDORBITS_IMPORT_TIMEOUT_SECONDS=15

MEDORBITS_IMPORT_MAX_RESPONSE_BYTES=5242880

MEDORBITS_IMPORT_LOG_LEVEL=INFO
```

These names are proposed conventions.

The Python implementation must explicitly read and validate them.

### 7.2 Environment policies

| Environment | Import policy |
|—|—|
| Development | Disabled by default |
| Test | Mocked or controlled test sources |
| Staging | Approved test endpoints |
| Production | Explicitly approved sources |

Environment variables must never silently weaken security settings.

In particular, deployment overrides must not bypass:

- Host allowlists.
- HTTPS requirements.
- TLS verification.
- Private-network restrictions.
- Redirect validation.
- Source verification.
- Publication approval.

Do not store passwords, API keys, tokens or database credentials in committed JSON files.

Keep `.env` files excluded from version control.

Provide `.env.example` with placeholders only.

—

## 8. Live-Source Security Requirements

External sources must be treated as untrusted until independently verified.

Before connecting to a source, the importer must:

1. Confirm that the importer is enabled.
2. Confirm that the source is registered.
3. Confirm that the source is explicitly enabled.
4. Verify the source approval state.
5. Validate the source URL.
6. Check the exact hostname against the allowlist.
7. Require HTTPS.
8. Validate the DNS resolution.
9. Reject prohibited network destinations.
10. Enforce TLS certificate verification.
11. Apply request timeout limits.
12. Enforce response-size restrictions.
13. Validate redirect destinations before following redirects.
14. Apply request frequency restrictions.

### 8.1 Hostname verification

Use exact hostname matching.

Do not authorize a hostname through substring matching.

For example, approving:

```text
medorbits.in
```

must not automatically authorize:

```text
medorbits.in.attacker.example
```

Subdomains must be explicitly approved when needed.

### 8.2 Network restrictions

Reject destinations resolving to:

- Loopback addresses.
- Private network addresses.
- Link-local addresses.
- Reserved addresses.
- Cloud metadata endpoints.

DNS validation must account for rebinding and changes between validation and connection.

Imported records must never be allowed to modify the trusted-host registry.

### 8.3 Redirect restrictions

Redirects must be validated independently.

A trusted initial hostname does not authorize an arbitrary redirect destination.

—

## 9. Data Validation and Integrity

Configuration validation and imported-record validation are separate operations.

### 9.1 Configuration validation

Verify:

- Valid JSON syntax.
- Unique JSON keys.
- Correct root object type.
- Valid hostname entries.
- Valid source definitions.
- Unique source identifiers.
- Valid source categories.
- Supported formats.
- Valid URLs.
- Acceptable request limits.
- Valid retry settings.
- Valid publication settings.
- Valid nested configuration structures.

### 9.2 Imported-record validation

Use the appropriate canonical schema for each resource category.

Where applicable, integrate existing MedOrbits schemas for:

- Applications.
- Colleges.
- Universities.
- Courses.
- Entrance examinations.
- Scholarships.
- Fees.
- Jobs.
- Documents.
- Notifications.

Validate cross-field conditions separately when they cannot be reliably represented by JSON Schema.

Valid JSON does not automatically represent valid business data.

—

## 10. Normalization and Deduplication

Imported records should be normalized before comparison and persistence.

Normalization must preserve original source values where required.

Deduplication should consider:

- Stable identifiers.
- Slugs.
- Canonical URLs.
- Record URLs.
- Content hashes.

Existing record identifiers must remain stable.

Imported records must not overwrite manually maintained records without authorization.

Missing upstream records must not be automatically deleted.

Potential identifier collisions must be sent for review.

—

## 11. Publication and Review

The default publication policy is:

| Control | Required state |
|—|—|
| Automatic publication | Disabled |
| Human approval | Required |
| Source attribution | Required |
| Source verification | Required |
| Invalid records | Quarantined |
| Manual edits | Protected |
| Automatic deletion | Disabled |
| Important changes | Review required |
| Audit trail | Required |

Publication must happen only after:

1. Source verification.
2. Successful parsing.
3. Successful record validation.
4. Deduplication.
5. Provenance assignment.
6. Review approval.
7. Successful persistence transaction.

Remote content must never be executed as code.

Remote content must never be interpreted as instructions for the importer or other application services.

—

## 12. Quarantine Management

Invalid or suspicious records must be isolated from normal application data.

Quarantine records should retain:

- Source identifier.
- Source URL.
- Import timestamp.
- Validation failure details.
- Record identifier, where safe.
- Content hash, where available.

Quarantined records must not be published automatically.

Quarantine release must require an authorized review process.

Retention and deletion must follow the configured storage policy.

—

## 13. Logging and Monitoring

The importer should record:

- Import execution start and completion.
- Source identifier.
- Approved hostname.
- Execution duration.
- Number of discovered records.
- Number of imported records.
- Number of updated records.
- Number of skipped records.
- Number of quarantined records.
- Retry attempts.
- Validation failures.
- Duplicate detection results.
- Publication outcomes.
- Security violations.

### 13.1 Restricted logging

Never log:

- Authentication headers.
- Cookies.
- API secrets.
- Passwords.
- Database credentials.
- Complete private applicant records.
- Uploaded document contents.
- Unnecessary personal information.

Use structured logs.

Do not record complete HTTP response bodies by default.

—

## 14. Testing Requirements

Tests must use mocked HTTP responses or controlled local test servers.

Do not depend on live production endpoints for ordinary unit testing.

### 14.1 Configuration tests

- Valid configuration loads successfully.
- Missing files produce controlled errors.
- Malformed JSON is rejected.
- Duplicate JSON keys are rejected.
- Invalid field types are rejected.
- Invalid hostnames are rejected.
- Invalid source identifiers are rejected.
- Invalid configuration paths are rejected.

### 14.2 Security tests

- Disabled sources are not contacted.
- Unapproved hosts are rejected.
- Redirects to unapproved hosts are blocked.
- Private network destinations are blocked.
- Loopback destinations are blocked.
- Cloud metadata destinations are blocked.
- DNS rebinding protections are enforced.
- Invalid TLS certificates are rejected.
- Oversized responses are rejected.

### 14.3 Import tests

- Timeouts are enforced.
- HTTP 429 respects `Retry-After`.
- Invalid JSON is rejected.
- Invalid records are quarantined.
- Duplicate records are not inserted twice.
- Existing manual records remain protected.
- Failed imports do not partially publish records.
- Publication requires approval.

### 14.4 CI requirements

All relevant configuration, security and import tests must pass before production deployment.

—

## 15. Operational Checklist

Before deploying configuration changes:

- [ ] JSON syntax is valid.
- [ ] Duplicate JSON keys are absent.
- [ ] JSON Schema validation succeeds.
- [ ] Source URLs are intentional.
- [ ] Source ownership has been verified.
- [ ] Hostnames are explicitly approved.
- [ ] Source activation is reviewed.
- [ ] HTTPS and TLS validation are enabled.
- [ ] Redirect validation is implemented.
- [ ] Network destination restrictions are tested.
- [ ] Timeouts and response limits are enforced.
- [ ] Retry and rate-limit controls are tested.
- [ ] Record validation is operational.
- [ ] Deduplication is operational.
- [ ] Provenance is retained.
- [ ] Quarantine is operational.
- [ ] Publication requires review.
- [ ] Manual data is protected.
- [ ] Sensitive information is excluded from logs.
- [ ] Automated tests pass.
- [ ] Configuration changes are reviewed.
- [ ] Changes are committed to version control.

—

## 16. Troubleshooting

| Problem | Recommended action |
|—|—|
| Configuration file missing | Verify the resolved configuration directory and deployment packaging. |
| JSON decoding error | Check syntax, encoding and duplicate keys. |
| Schema validation failure | Check required properties and accepted data types. |
| Source rejected | Verify URL, hostname allowlist and source approval. |
| DNS validation failure | Inspect hostname resolution and destination restrictions. |
| TLS failure | Verify certificate chain and hostname matching. |
| Redirect rejected | Check the final destination against the hostname allowlist. |
| HTTP 429 | Respect `Retry-After` and reduce request frequency. |
| Request timeout | Check endpoint availability and adjust limits only when justified. |
| Invalid records | Inspect validation diagnostics and source mappings. |
| Duplicate records | Review canonical identifiers and content hashes. |
| Quarantined records | Review validation errors and authorization requirements. |
| Records remain unpublished | Check source verification and human approval. |
| Database mismatch | Compare configured requirements against actual database migrations and schema. |

—

## 17. Maintenance Policy

The following policies apply to the configuration directory:

1. Keep authoritative configuration files in version control.
2. Review source ownership periodically.
3. Remove retired sources through reviewed changes.
4. Keep source endpoints and category mappings synchronized.
5. Test changes before production deployment.
6. Document new configuration properties.
7. Keep schemas synchronized with their configurations.
8. Maintain backward compatibility where practical.
9. Review security-sensitive configuration changes.
10. Keep implementation and documentation aligned.
11. Do not claim a security control is enforced until implementation and tests verify it.
12. Never treat a configuration flag as a substitute for application-level enforcement.

—

## 18. Version and Change Management

| Version | Change |
|—|—|
| 1.0.0 | Initial configuration documentation |
| 2.0.0 | Expanded configuration governance |
| 3.0.0 | Live-source security and publication governance |
| 3.1.0 | Source verification, schema management, quarantine and operational documentation alignment |

All configuration changes must be traceable through version control.

Changes to trusted hosts, publication permissions and security controls require explicit review.

—

## 19. Implementation Responsibilities

| Component | Responsibility |
|—|—|
| Configuration loader | Secure filesystem loading |
| Schema validator | Configuration structure validation |
| Source registry | Source registration and approval |
| HTTP client | Secure external retrieval |
| Network validator | DNS, IP and redirect validation |
| Import processor | Data parsing and normalization |
| Record validator | Business and structural validation |
| Deduplication service | Duplicate prevention |
| Provenance service | Source attribution |
| Quarantine service | Invalid record isolation |
| Publication service | Authorized review and publication |
| Monitoring service | Operational visibility |
| Audit service | Traceable security and administrative events |

Each component must enforce its own responsibility.

Do not assume that one successful configuration load proves that all runtime controls are functioning.

—

## 20. Final Governance Statement

The MedOrbits Python configuration directory is the authoritative location for approved Python service configuration.

All configuration-driven operations must follow these principles:

- Explicit source trust.
- Strict configuration validation.
- Secure external communication.
- Controlled data imports.
- Preserved data integrity.
- Traceable record provenance.
- Isolated invalid records.
- Reviewed publication.
- Protected manual data.
- Auditable operational changes.

Configuration defines the policy.

Python implementation enforces the policy.

Automated tests verify the implementation.

Production deployment requires all three to remain aligned.

—

**Project:** MedOrbits Global

**Directory:** `/python/config/`

**Primary configuration:** `live-source-import.json`

**Database configuration:** `database/diagnostics.json`

**Schema directory:** `schemas/`

**Documentation version:** 3.1.0

**Operational principle:** Explicit source trust, strict validation, controlled imports and reviewed publication.

# ============================================================
# END OF MEDORBITS PYTHON CONFIGURATION README
# ============================================================
