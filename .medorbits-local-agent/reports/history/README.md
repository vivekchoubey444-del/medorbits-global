# MEDORBITS GLOBAL
## Local Agent — Historical Reports

| Property | Value |
|—|—|
| Component | MedOrbits Local Agent |
| Subsystem | Report Management |
| Directory | `.medorbits-local-agent/reports/history/` |
| Document | `README.md` |
| Document Version | 3.1.0 |
| Policy | `MO-LOCAL-AGENT-REPORT-001` |
| Classification | Internal / Operational |
| Report Format | JSON |
| Timestamp Standard | UTC / ISO 8601 |
| Schema Standard | JSON Schema Draft 2020-12 |
| Integrity Standard | SHA-256 / RFC 8785 where configured |
| Implementation Status | Proposed / Runtime enforcement pending |

—

## 1. Purpose

This directory stores finalized historical snapshots and supporting evidence produced by the MedOrbits Local Agent Report Management Subsystem.

Its purpose is to maintain a controlled, traceable record of report lifecycle activities, operational conditions, diagnostics, health monitoring, startup operations, security events and error investigations.

Historical records must be:

- Generated only for an authorized and justified operational purpose.
- Validated against their applicable report schema.
- Sanitized before persistence.
- Assigned unique and stable identifiers.
- Protected against unauthorized access, modification and deletion.
- Retained according to the approved retention policy.
- Preserved when subject to an authorized audit, investigation or legal hold.

This directory is an evidence-preservation location. It is not a general-purpose temporary or working directory.

## 2. Directory Scope

The directory is reserved for historical report records and its approved directory marker.

```text
.medorbits-local-agent/
└── reports/
    └── history/
        ├── .gitkeep
        └── README.md
```

Generated historical report payloads are not committed to Git.

The directory must remain flat unless a separately approved operational requirement justifies a structural change.

Temporary reports, incomplete reports, intermediate validation output and working files must remain outside this directory.

## 3. Supported Historical Report Types

The following report types are supported by the historical reporting policy.

| Report Type | Purpose |
|—|—|
| `activity` | Records authorized operational activity. |
| `audit` | Records security and administrative events. |
| `diagnostics` | Records diagnostic checks and findings. |
| `error` | Records application and runtime errors. |
| `health` | Records agent and service health information. |
| `start` | Records agent startup operations. |

Only create a historical report when the corresponding event, approved workflow or operational requirement justifies its creation.

Report type registration and lifecycle authorization must be controlled by the report subsystem. Unsupported report types must be rejected.

## 4. File Naming Convention

Historical report filenames must follow this convention:

```text
<report-type>_<YYYYMMDDTHHMMSSZ>_<unique-id>.json
```

Example:

```text
health_20261223T120000Z_HR-000001.json
```

### 4.1 Naming requirements

- Use an approved lowercase report-type identifier.
- Use UTC timestamps in compact ISO 8601 basic format.
- Include a unique report identifier.
- Prevent filename collisions.
- Restrict filename characters to an approved safe character set.
- Do not include personal information, credentials, tokens or confidential content in filenames.
- Do not silently overwrite finalized reports.
- Preserve the original filename and identifier during authorized recovery.
- Reject malformed, ambiguous or unsafe filenames.

### 4.2 Collision prevention

The report generator must verify that the destination filename does not already exist.

Where a collision occurs, generation must stop or produce a new independently assigned identifier under the approved identifier-generation policy.

A timestamp alone must not be treated as a unique identifier.

## 5. Report Schema Validation

Every historical report must be validated against its corresponding approved schema before finalization.

The report subsystem’s schema catalogue and registration mechanisms determine the authoritative schema reference and supported version.

The planned schema location is:

```text
.medorbits-local-agent/reports/schemas/
```

This location is a referenced schema-management location, not an assertion that the directory or its schemas have already been implemented.

### 5.1 Required validation controls

The report generator must:

1. Validate required fields and data types.
2. Validate the report type and schema identity.
3. Validate supported schema versions.
4. Validate UTC timestamp formats.
5. Reject malformed JSON and duplicate JSON object keys.
6. Validate enumerated values and permitted field structures.
7. Check cross-field consistency through application-level validation.
8. Verify applicable schema references and schema integrity.
9. Reject unknown or unregistered schema references.
10. Prevent finalization when required validation fails.

### 5.2 Validation dependencies

The proposed validation implementation uses:

- JSON Schema Draft 2020-12.
- Ajv major version 8.
- `ajv-formats` for applicable format validation.
- Strict validation mode.
- Application-level cross-reference and lifecycle checks.

A successful schema validation alone does not establish authorization, filesystem safety, integrity or operational compliance.

### 5.3 Validation failures

Validation failures must be handled through the approved error-reporting and event-recording mechanisms.

Failed or incomplete reports must not be presented as finalized historical records.

## 6. Security and Privacy

Historical reports may contain sensitive operational information and must be protected accordingly.

### 6.1 Data protection

Mandatory controls include:

- Redact credentials, passwords, tokens, API keys and private information.
- Never persist authentication secrets or private signing keys.
- Do not expose unrestricted environment variables.
- Do not persist unrestricted request bodies or confidential user data.
- Apply approved data minimization and classification rules.
- Scan report content for prohibited secret material before finalization.
- Preserve only information required for the documented operational purpose.

### 6.2 Filesystem protection

The implementation must:

- Apply least-privilege filesystem permissions.
- Verify directory and file ownership before sensitive operations.
- Reject unsafe paths and path traversal.
- Reject unauthorized symbolic links and unsafe hard-link references.
- Verify that resolved paths remain inside the authorized repository and report directory.
- Prevent unauthorized external filesystem access.
- Prevent unauthorized modification, replacement or deletion.
- Use safe file creation and finalization procedures.

### 6.3 Access control

Access must be governed by the report access-control configuration:

```text
.medorbits-local-agent/reports/report-access.json
```

The policy requires:

- Explicit authorization for protected operations.
- Verified requester and process identity.
- Resource, operation and scope binding.
- Expiry and revocation checks.
- Default-deny authorization.
- Separation of duties where approval is required.
- No implicit access based solely on file existence.

Unauthenticated or unverified access must be denied.

## 7. Retention Policy

Historical report retention must follow the approved Local Agent retention configuration:

```text
.medorbits-local-agent/reports/report-retention.json
```

Retention periods must not be independently invented or overridden by this directory’s README.

### 7.1 Retention requirements

- Apply the configured retention class and period.
- Enforce approved storage and resource limits.
- Preserve records subject to an authorized audit, incident or legal hold.
- Verify file location and ownership before any authorized retention operation.
- Record retention reviews and permitted cleanup activities.
- Preserve records when retention settings are missing, invalid or unverifiable.
- Do not automatically delete, purge or overwrite historical reports.
- Use approved backup and recovery procedures where required.

### 7.2 Retention failure

If retention policy validation, ownership verification, authorization or legal-hold checks fail, the operation must stop without deleting historical evidence.

Retention enforcement remains disabled until its implementation and approval requirements are satisfied.

## 8. Integrity and Evidence Preservation

Historical reports must retain their original identifiers and finalized content.

Where integrity verification is enabled and implemented, the report subsystem must apply the approved integrity configuration:

```text
.medorbits-local-agent/reports/report-integrity.json
```

### 8.1 Integrity requirements

- Calculate checksums using the configured algorithm.
- Use SHA-256 where specified by the current integrity configuration.
- Preserve original checksum evidence.
- Apply RFC 8785 canonicalization to structured JSON when required.
- Verify signatures when present and required.
- Verify hash-chain relationships when enabled.
- Detect unexpected content modification.
- Preserve verification results and supporting evidence.
- Block operations involving unverified or invalid integrity evidence.

### 8.2 Integrity declarations

No report may be described as integrity-verified unless the required verification has actually been performed and its evidence has been preserved.

A configured integrity requirement is not proof that an integrity implementation is operational.

## 9. Historical Report Finalization

Historical reports must follow a controlled lifecycle.

```text
Report request
      |
Authorization check
      |
Input and path validation
      |
Report generation
      |
Redaction and security checks
      |
Schema validation
      |
Integrity processing
      |
Finalization
      |
Historical persistence
      |
History and event recording
```

The implementation must enforce the applicable checks before a report is considered finalized.

### 9.1 Finalization requirements

- Use an approved report identifier.
- Validate the report against its registered schema.
- Verify the target directory and destination.
- Verify filesystem ownership and permissions.
- Apply redaction and security checks.
- Prevent partial publication.
- Prevent accidental overwrite.
- Preserve required validation and integrity evidence.
- Record the applicable lifecycle event.

If a required operation fails, the report must not be silently finalized.

## 10. Recovery and Restoration

Historical reports must be recoverable only through approved recovery procedures.

Recovery operations must:

- Require explicit authorization.
- Verify the original report identity.
- Verify source and destination path containment.
- Check available integrity evidence.
- Preserve original report identifiers.
- Avoid overwriting existing finalized reports.
- Preserve the original evidence where possible.
- Record restoration and recovery activities.
- Require reverification after restoration where applicable.

Recovery must not silently reconstruct, replace or modify original evidence.

## 11. Logging and Event Integration

Historical report operations must integrate with the report event and audit mechanisms.

Relevant subsystem references include:

| Component | Configuration |
|—|—|
| Report events | `../report-events.json` |
| Report history | `../report-history.json` |
| Report verification | `../report-verification.json` |
| Report access | `../report-access.json` |
| Report retention | `../report-retention.json` |
| Archive audit | `../../logs/archive/archive-audit.json` |

Where implemented and enabled, relevant events include:

- Report generation and finalization.
- Schema validation success or failure.
- Integrity verification success or failure.
- Authorization denial.
- Historical record access.
- Retention review and blocked retention operations.
- Restoration and recovery.
- Security incidents and integrity violations.

Event recording must not expose credentials or prohibited sensitive information.

## 12. Git Policy

Only approved governance and directory-preservation files should be tracked.

### 12.1 Approved tracked files

```text
.medorbits-local-agent/reports/history/
├── .gitkeep
└── README.md
```

### 12.2 Excluded files

- Generated historical JSON reports.
- Temporary and incomplete report payloads.
- Diagnostic dumps and logs.
- Credentials, tokens and private keys.
- Confidential or restricted operational data.
- Backup and recovery payloads.
- Editor and operating-system artifacts.

The parent report directory’s `.gitignore` must preserve the `history/` directory and its approved `.gitkeep` marker while excluding generated historical payloads.

Existing tracked payloads must be explicitly removed from Git’s index if they are to become ignored.

## 13. Operational Responsibilities

The MedOrbits Local Agent implementation is responsible for:

| Responsibility | Required implementation area |
|—|—|
| Report generation | Report generation engine |
| Schema validation | Report validation engine |
| Schema registration | Report catalogue and registry |
| Data redaction | Security and sanitization controls |
| Access control | Report access-control subsystem |
| Integrity verification | Report integrity subsystem |
| Verification | Report verification subsystem |
| Retention | Report retention subsystem |
| Historical persistence | Report history subsystem |
| Event recording | Report event subsystem |
| Recovery | Approved recovery and restoration workflow |

This document defines directory governance and operational expectations.

It does not itself implement or enforce these controls.

## 14. Implementation Status

The presence of this README and `.gitkeep` establishes directory governance only.

The following distinctions must be preserved:

| Status | Meaning |
|—|—|
| Proposed | Defined but not implemented or approved. |
| Not implemented | No operational implementation exists. |
| Partially implemented | Some functionality exists but is incomplete. |
| Implemented | Functionality has been implemented. |
| Verified | Implementation has passed the required verification. |

Do not classify a subsystem as implemented or verified solely because its configuration or schema file exists.

## 15. Maintenance and Change Control

Update this document when any of the following changes:

- Historical report types or naming conventions.
- Report schemas or supported schema versions.
- Report lifecycle and finalization requirements.
- Security or privacy controls.
- Access-control requirements.
- Integrity verification requirements.
- Retention and legal-hold policies.
- Recovery and restoration procedures.
- Git tracking and exclusion policies.

Changes must preserve traceability and backward compatibility where practical.

Breaking changes must be documented and approved through the applicable project governance process.

—

## 16. Current Operating Declaration

The historical reports directory is governed as a controlled storage location for finalized operational report records.

No automatic generation, deletion, retention enforcement, integrity verification, recovery or access-control capability is claimed by this document.

All such capabilities remain dependent on their respective implementation, validation, authorization and approval requirements.

—

**MEDORBITS GLOBAL — Local Agent**

**Policy:** `MO-LOCAL-AGENT-REPORT-001`  
**Document Version:** `3.1.0`  
**Classification:** Internal / Operational  
**End of Document**
