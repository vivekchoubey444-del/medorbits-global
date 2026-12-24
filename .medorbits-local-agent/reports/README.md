# MedOrbits Local Agent — Reports Directory

**Document:** Reports Directory Governance and Management  
**Version:** 3.1.0  
**Application:** MedOrbits Local Agent  
**Directory:** `.medorbits-local-agent/reports/`  
**Historical Directory:** `.medorbits-local-agent/reports/history/`  
**Owner:** MedOrbits Global  
**Maintained by:** MedOrbits Engineering  
**Classification:** Internal  
**Implementation Status:** Proposed  
**Approval Status:** Proposed  
**Last Reviewed:** 2026-12-24

—

## 1. Purpose

This directory stores generated operational reports and maintains the registries required to identify, classify, validate, verify, protect and track their lifecycle.

It provides a controlled reporting storage boundary for MedOrbits Local Agent.

The directory is intended to support:

- Runtime and operational reports.
- Configuration validation reports.
- Security and access-control reports.
- Diagnostic and health reports.
- Backup and recovery reports.
- Integrity and verification reports.
- Retention and compliance reports.
- Historical report preservation.
- Report generation and lifecycle tracking.

This directory is not the primary location for source code, application configuration or permanent business documents.

## 2. Directory Structure

```text
.medorbits-local-agent/
└── reports/
    ├── .gitignore
    ├── .gitkeep
    ├── README.md
    ├── report-manifest.json
    ├── report-index.json
    ├── report-registry.json
    ├── report-catalogue.json
    ├── report-generation.json
    ├── report-validation.json
    ├── report-integrity.json
    ├── report-verification.json
    ├── report-history.json
    ├── report-events.json
    ├── report-access.json
    ├── report-retention.json
    └── history/
        └── .gitkeep
```

The registries describe report artifacts. They are not substitutes for the actual generated report files.

## 3. Directory Responsibilities

### 3.1 Current reports

The root `reports/` directory is the controlled storage location for current generated report artifacts.

Generated artifacts must:

- Have a unique report identifier.
- Have a recognized report category and format.
- Record their generation timestamp in UTC.
- Identify the generating application and component.
- Have a registered relative storage path.
- Record their validation and integrity status.
- Follow the applicable access and retention policies.

### 3.2 Historical reports

The `history/` directory preserves historical report versions and superseded report artifacts.

Historical records must:

- Retain their original report identifiers.
- Preserve generation and archival timestamps.
- Maintain source and version references.
- Preserve integrity evidence.
- Record lifecycle transitions.
- Remain subject to applicable legal holds and retention restrictions.

Historical reports must not be silently overwritten or removed.

## 4. Registry File Responsibilities

| File | Responsibility |
|—|—|
| `report-manifest.json` | Master report inventory and metadata |
| `report-index.json` | Search and lookup index |
| `report-registry.json` | Report registration and lifecycle records |
| `report-catalogue.json` | Supported report categories and formats |
| `report-generation.json` | Generation configuration and execution records |
| `report-validation.json` | Report structure and content validation |
| `report-integrity.json` | Integrity metadata and SHA-256 checksums |
| `report-verification.json` | Verification results and evidence |
| `report-history.json` | Historical versions and lifecycle snapshots |
| `report-events.json` | Append-only report activity records |
| `report-access.json` | Access authorization and access history |
| `report-retention.json` | Retention periods and disposal eligibility |

Each registry must have a clearly defined owner and schema.

## 5. Report Identification

Every report should have a stable identifier.

Recommended format:

```text
MOR-RPT-<CATEGORY>-<YYYYMMDD>-<UNIQUE_ID>
```

Example:

```text
MOR-RPT-SECURITY-20261224-000001
```

The identifier must:

- Be unique within the reporting system.
- Remain stable throughout the report lifecycle.
- Never be reused after retirement or deletion.
- Be referenced consistently across registries.
- Avoid embedding personal or confidential information.

## 6. Supported Report Categories

The reporting system may support:

| Category | Description |
|—|—|
| runtime | Runtime execution and operational status |
| configuration | Configuration loading and validation |
| security | Security events and control assessments |
| diagnostics | Diagnostic and troubleshooting reports |
| health | Application and component health |
| backup | Backup and recovery reporting |
| integrity | File and data integrity verification |
| retention | Retention policy and eligibility reporting |
| audit | Authorized audit activity |
| integration | Registered integration status |
| performance | Runtime performance and resource utilization |

A category’s presence in this documentation does not establish that its report generator has been implemented.

## 7. Report Formats

Potential report formats include:

- JSON for structured machine-readable reports.
- JSONL for append-oriented event exports.
- CSV for tabular reporting.
- PDF for finalized human-readable reports.
- HTML for locally rendered reports.

The report catalogue must define supported formats and validation requirements.

Executable report formats and embedded scripts are prohibited.

## 8. Report Generation Controls

Report generation must be controlled by the Local Agent runtime.

Before generating a report, the implementation should verify:

1. The requested report type is registered.
2. The generating operation is authorized.
3. The destination is inside the approved reports directory.
4. The output format is permitted.
5. Required input data is available and authorized.
6. Sensitive information is classified and minimized.
7. Available storage and configured resource limits are sufficient.

Generation must fail closed when required security or path checks cannot be completed.

Report generation must not automatically authorize report publication, external transmission or deletion.

## 9. Validation Requirements

Every generated report should undergo applicable validation.

Validation should cover:

- File existence and regular-file status.
- Report identifier and metadata.
- Expected format and encoding.
- Required fields and structural completeness.
- Schema conformance where a schema exists.
- Timestamp and version consistency.
- Registered storage path.
- Sensitive-data handling.
- Duplicate identifier detection.
- Cross-registry reference consistency.

Validation results must distinguish:

- `passed`
- `failed`
- `warning`
- `not_run`
- `not_applicable`

A report that has not been validated must not be described as validated.

## 10. Integrity Requirements

The reporting system should use SHA-256 to calculate integrity digests for report artifacts.

Integrity records should identify:

- Report identifier.
- Artifact relative path.
- Hash algorithm.
- Digest.
- Artifact size.
- Verification timestamp.
- Verification result.
- Verification component.

For structured JSON registry data, RFC 8785 JSON Canonicalization Scheme may be used when canonicalized-content hashing is required.

Raw artifact integrity and canonicalized registry integrity must not be confused.

A missing digest, malformed digest or mismatch must result in an integrity failure.

Integrity failures must preserve the original artifact for investigation.

Hash chains and digital signatures must not be claimed as implemented unless their mechanisms are actually deployed and verified.

## 11. Access Control

Report access must follow least-privilege principles.

Recommended access boundaries:

| Resource | Permitted operations |
|—|—|
| Current reports | Authorized read and write |
| Historical reports | Authorized read; controlled archival operations |
| Report registries | Authorized read and controlled updates |
| Integrity records | Authorized read and controlled append/update operations |
| Access records | Authorized read and controlled audit recording |
| Protected reports | No modification or deletion without explicit authorization |

All report access and mutation operations should be attributable to an identified actor or process.

Unauthorized access must be rejected and recorded without exposing sensitive report contents.

## 12. Sensitive Information Protection

Reports may contain operational information and potentially sensitive personal, educational, financial or security-related data.

The reporting implementation must:

- Apply data classification.
- Collect only information required for the report purpose.
- Redact credentials and secret values.
- Avoid unrestricted personal-data exports.
- Restrict access to confidential reports.
- Avoid exposing private file paths unnecessarily.
- Prevent secrets from entering logs and error messages.
- Apply applicable retention and legal-hold requirements.

No report should be considered safe for external sharing solely because it was generated successfully.

## 13. Retention and Legal Holds

Report retention must follow:

`config/local_agent/retention.config.json`

The reporting directory must not independently override the central retention policy.

Before archival or disposal, the implementation must verify:

- Applicable retention policy.
- Report ownership.
- Report integrity.
- Legal-hold status.
- Dependency and reference status.
- Required approval.
- Authorization of the requesting actor.
- Successful audit recording.

Automatic deletion and purge must remain disabled unless separately approved and implemented.

Legal holds must block prohibited destruction or retention-reducing operations.

## 14. Historical Preservation

Historical reports must preserve their provenance and lifecycle.

Historical records should include:

- Original report ID.
- Original artifact path.
- Historical storage path.
- Original generation timestamp.
- Archival timestamp.
- Previous and current version references.
- Integrity digest.
- Archival actor or process.
- Verification status.

Historical report preservation must not be treated as proof of successful restoration.

## 15. Report Events

`report-events.json` is the registry for report lifecycle events.

Events should cover:

- Report registration.
- Generation started.
- Generation completed.
- Generation failed.
- Validation completed.
- Integrity verified.
- Integrity failed.
- Access granted or denied.
- Report archived.
- Report restored.
- Retention reviewed.
- Legal hold applied or released.
- Authorized report disposal.

Events should include:

- Event ID.
- Event type.
- UTC timestamp.
- Report ID.
- Actor or process identity.
- Operation result.
- Correlation ID.
- Relevant non-sensitive context.

Event history should be append-only at the application-policy level.

## 16. Git Exclusion Policy

The `.gitignore` file excludes generated report artifacts, confidential output, temporary files, logs and sensitive material from ordinary Git tracking.

The following governance files are intended to remain trackable:

- `README.md`
- `report-manifest.json`
- `report-index.json`
- `report-registry.json`
- `report-catalogue.json`
- `report-generation.json`
- `report-validation.json`
- `report-integrity.json`
- `report-verification.json`
- `report-history.json`
- `report-events.json`
- `report-access.json`
- `report-retention.json`

Git ignore rules are not a security control. Filesystem permissions, access controls and secure storage remain mandatory.

## 17. Filesystem Security

Recommended permissions:

| Resource | Permission |
|—|—:|
| Reports directory | `0700` |
| Private report files | `0600` |
| Approved non-sensitive public files | `0644` |
| Historical directory | `0700` |

The implementation should reject:

- Symbolic links.
- Path traversal.
- External path references.
- Unverified ownership.
- Unexpected file types.
- Unauthorized overwrite.
- Uncontrolled recursive deletion.
- Cross-project access.
- Unapproved executable content.

Ownership and path boundaries must be revalidated before sensitive filesystem operations.

## 18. Configuration Integration

The reports subsystem should integrate with:

| Configuration | Responsibility |
|—|—|
| `agent.config.json` | Application-wide reporting settings |
| `logging.config.json` | Report generation and operational logging |
| `security.config.json` | Authorization and report protection |
| `runtime.config.json` | Runtime execution and resource controls |
| `paths.config.json` | Approved report directory and path boundaries |
| `retention.config.json` | Report retention and disposal controls |
| `integrations.config.json` | Authorized reporting integrations |

The runtime must verify configuration compatibility before executing report operations.

## 19. PostgreSQL Integration

PostgreSQL integration is not enabled by this directory.

Future database integration may provide persistent report registration, generation history, integrity records, verification history, access records and lifecycle events.

Any future implementation must require:

- Approved database configuration.
- Reviewed schema definitions.
- Explicit authorization.
- Least-privilege database access.
- Migration review.
- Backup and recovery procedures.
- Audit logging.
- Integrity verification.

No database table, migration or database-backed report workflow is implied by this documentation.

## 20. Implementation Status

The following statuses must remain distinct:

| Status | Meaning |
|—|—|
| proposed | Design documented but not approved |
| not_implemented | No working implementation |
| partially_implemented | Some functionality exists |
| implemented | Functionality has been implemented |
| verified | Implementation has passed required verification |
| deprecated | Functionality is retired or scheduled for removal |

Documentation, registry files and configuration declarations do not independently establish implementation or verification.

## 21. Operational Failure Handling

The reporting subsystem must fail closed for:

- Invalid report configuration.
- Unauthorized generation or access.
- Invalid destination paths.
- Unverified ownership.
- Integrity mismatch.
- Schema validation failure.
- Invalid report identifiers.
- Unresolved legal holds.
- Unapproved disposal operations.
- Audit recording failures where audit is mandatory.

Failure handling should preserve original artifacts, redact sensitive error details and record the failure where secure audit recording is available.

## 22. Maintenance

Changes to this directory must be reviewed for:

- Registry and schema compatibility.
- Configuration compatibility.
- Security implications.
- Retention policy impact.
- Historical preservation.
- Integrity verification.
- Git exclusion correctness.
- Backup and restore compatibility.

All governance changes should be versioned and reviewed before production approval.

## 23. Final Governance Statement

The `.medorbits-local-agent/reports/` directory is the controlled reporting storage boundary of MedOrbits Local Agent.

Its registries provide report identification, lifecycle tracking, validation, integrity, verification, access and retention governance.

Actual report generation, filesystem enforcement, authorization, audit integrity and restoration capabilities must be independently implemented and verified.

No proposed control, configuration declaration or documentation statement should be represented as an operational security guarantee without implementation evidence.

—

**Document Owner:** MedOrbits Global  
**Maintained By:** MedOrbits Engineering  
**Version:** 3.1.0  
**Classification:** Internal  
**Implementation Status:** Proposed  
**Approval Status:** Proposed
