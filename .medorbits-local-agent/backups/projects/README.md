Project Backup Registry

Project: MedOrbits Global
File: .medorbits-local-agent/backups/projects/README.md
Document Version: 4.0.0
Policy ID: MO-LOCAL-AGENT-PROJECT-BACKUPS-001
Project Version: 4.2.0
Classification: Internal Operational Documentation
Status: Active Governance Specification
Last Updated: 2026-12-23

⸻

1. Purpose

This directory contains the governance structure for project-specific backup management within the MedOrbits Local Agent.

It establishes common requirements for:

* Project backup organization.
* Backup manifests and metadata.
* Backup history and lifecycle records.
* Verification records.
* Source-project traceability.
* Integrity and checksum validation.
* Encryption and access control.
* Recovery and restoration readiness.
* Retention, archival and deletion.
* Auditability and operational accountability.

This document governs the project backup registry. It does not itself create, execute, verify, encrypt, restore or delete backups.

2. Directory Structure

.medorbits-local-agent/
└── backups/
    └── projects/
        ├── README.md
        ├── .gitkeep
        ├── shared/
        │   ├── README.md
        │   ├── .gitkeep
        │   ├── manifests/
        │   │   ├── README.md
        │   │   ├── manifest.json
        │   │   └── manifest.schema.json
        │   └── verified/
        │       ├── README.md
        │       ├── .gitkeep
        │       └── verified-record.schema.json
        │
        └── medorbits/
            ├── README.md
            ├── .gitkeep
            ├── manifests/
            │   ├── README.md
            │   ├── manifest.json
            │   └── manifest.schema.json
            ├── history/
            │   ├── README.md
            │   ├── .gitkeep
            │   └── history-record.schema.json
            └── verified/
                ├── README.md
                ├── .gitkeep
                └── verified-record.schema.json

The tree describes the expected governance layout. A missing directory or file must not be interpreted as proof that a backup exists or that an operation succeeded.

3. Governance Scope

This directory supports two distinct governance scopes.

3.1 Shared backup governance

Location:

shared/

Contains reusable standards, common schemas, templates and policies that apply across project backup directories.

Shared governance must not contain confidential backup payloads or operational records belonging to a specific project.

3.2 Project-specific backup governance

Example:

medorbits/

Contains project-specific backup documentation, manifest definitions, lifecycle history and verification record requirements.

Each project directory must identify its project ID, project name, version, source repository and applicable policies.

4. Project Identity

Every project-specific backup must be traceable to a known project identity.

The minimum identity fields are:

Field	Requirement
Project ID	Stable, lowercase identifier
Project name	Official project name
Project version	Version of the source project
Repository	Canonical source repository URI
Revision	Exact source commit or revision
Branch	Source branch, when applicable
Environment	Source environment classification
Backup ID	Unique backup operation identifier

For MedOrbits Global:

* Project ID: medorbits
* Project name: MedOrbits Global
* Project version: 4.2.0
* Repository: https://github.com/vivekchoubey444-del/medorbits-global.git

The repository URL identifies the project source. It does not establish that a particular revision has been backed up.

5. Backup Classification

Every backup must be assigned an explicit classification.

Supported classifications:

* source: Application source code and project configuration.
* database: Database backup or export.
* uploads: User-uploaded and application-managed files.
* configuration: Operational configuration and deployment settings.
* assets: Static and generated application assets.
* full: Approved complete project backup.
* incremental: Changes since a defined baseline.
* differential: Changes since the last full backup.
* recovery: Backup specifically prepared for recovery operations.

A backup must not be labelled full unless its inventory and scope establish that all required components are included.

6. Backup Lifecycle

The standard backup lifecycle is:

1. Planned.
2. In progress.
3. Created.
4. Integrity checked.
5. Security checked.
6. Compatibility checked.
7. Verified.
8. Archived, retained or expired.
9. Deletion reviewed and authorized, where applicable.

Failure at any mandatory stage must be recorded. A failed or partial operation must not be represented as verified.

Verification and restoration testing are separate activities. A verified backup is not automatically a successfully restored backup.

7. Manifest Requirements

Every operational backup must have a corresponding manifest.

The manifest must identify:

* Unique manifest ID.
* Unique backup ID.
* Source project and revision.
* Backup type and classification.
* Artifact filename, format and size.
* File and directory counts.
* Included and excluded paths.
* Inventory completeness.
* Creation and completion timestamps.
* Storage location.
* Checksum algorithm and digest.
* Encryption status.
* Verification status.
* Retention policy.
* Recovery information.
* Responsible owner and creator.
* Audit references.

Manifests must reflect actual operation results. Placeholder templates must never be treated as completed backup records.

8. History Requirements

Project-specific history records must preserve the backup lifecycle.

History events may include:

* Backup creation.
* Verification success or failure.
* Metadata changes.
* Retention reviews.
* Archival.
* Recovery attempts.
* Restoration and restore testing.
* Quarantine.
* Expiration.
* Deletion approval.
* Authorized deletion.
* Operational failures.

History should be append-only. Corrections must be represented by new records that reference the earlier record rather than silently rewriting historical evidence.

9. Verification Requirements

A backup may be marked verified only after all mandatory checks pass.

Minimum checks:

1. Artifact existence.
2. Artifact readability.
3. Manifest consistency.
4. Inventory completeness.
5. Checksum generation.
6. Checksum validation.
7. Encryption-policy compliance.
8. Security review.
9. Path and filename safety.
10. Format compatibility.
11. Retention-policy compliance.
12. Evidence recording.

A verification record must reference the exact backup and manifest IDs.

A verification record must not be issued solely because a backup command returned a successful exit code.

10. Integrity and Checksums

Approved checksum algorithms:

* SHA-256.
* SHA-384.
* SHA-512.

The recorded checksum must be generated from the actual backup artifact.

Verification must independently recompute the checksum and compare it with the recorded value.

A checksum mismatch must result in verification failure and appropriate quarantine or investigation.

A manifest checksum and an artifact checksum must not be confused. Each must identify the exact object being hashed.

11. Encryption and Key Management

Backup encryption must follow the applicable security policy.

Requirements:

* Use an approved authenticated encryption implementation.
* Protect encryption keys independently of backup payloads.
* Never store raw key material in manifests or verification records.
* Record the encryption algorithm and non-secret key reference.
* Validate that the encrypted artifact can be authenticated.
* Record any approved plaintext exception explicitly.
* Do not silently fall back to plaintext when encryption fails.

Encryption metadata must describe the actual artifact, not the intended configuration.

12. Security and Access Control

Backup storage must be protected against unauthorized access, modification and deletion.

Where supported, use restrictive filesystem permissions:

* Directories: owner-only access, such as 0700.
* Sensitive files: owner-only access, such as 0600.

Apply equivalent access restrictions on non-POSIX platforms.

Operational controls must include:

* Restricted backup access.
* Restricted deletion privileges.
* Secret and credential exclusion.
* Safe path resolution.
* Symlink and path traversal protection.
* Audit logging.
* Secure temporary-file handling.
* Protection against unauthorized overwrite.

Permissions shown in documentation are recommendations; runtime enforcement must be implemented separately.

13. Recovery and Restoration

Recovery requirements must be documented for each backup class.

A recovery record should identify:

* Target environment.
* Recovery procedure.
* Required dependencies.
* Required credentials or key references.
* Restore prerequisites.
* Validation steps.
* Recovery result.
* Recovery timestamp.
* Responsible operator.

Restore testing must be recorded independently from ordinary backup verification.

A backup must not be advertised as recovery-tested unless an actual restoration test has completed successfully and supporting evidence exists.

14. Retention and Archival

Every operational backup must have a defined retention policy.

Retention records should include:

* Retention duration.
* Retention start date.
* Expiration date.
* Archival status.
* Legal-hold status.
* Deletion eligibility.
* Deletion authorization.
* Actual deletion timestamp, where applicable.

Legal holds override ordinary retention-based deletion.

Expired backups must not be deleted automatically unless the applicable policy and authorization explicitly permit it.

15. Audit and Accountability

Every material backup operation must be attributable to an authorized actor or service.

Audit records should identify:

* Event ID.
* Event type.
* Timestamp.
* Actor or service identity.
* Backup ID.
* Manifest ID.
* Operation result.
* Relevant evidence references.

Audit records must not expose passwords, access tokens, encryption keys, private credentials or other secrets.

16. Naming Conventions

Use UTC timestamps and stable identifiers.

Recommended generated-record patterns:

medorbits-backup-manifest_<YYYYMMDDTHHMMSSZ>_<BACKUP-ID>.json
medorbits-backup-history_<YYYYMMDDTHHMMSSZ>_<BACKUP-ID>.json
verified-medorbits-backup_<YYYYMMDDTHHMMSSZ>_<VERIFICATION-ID>.json

Use unique identifiers. Do not overwrite an existing operational record to reuse its filename.

17. Schema Validation

JSON records must be validated against their applicable JSON Schema.

The shared schemas use JSON Schema Draft 2020-12.

Project-specific schemas must be treated as authoritative for their own record types. Shared and project-specific schemas must not be substituted for one another without an explicit compatibility decision.

Validation must include:

* JSON syntax validation.
* Schema validation.
* Required-field checks.
* Conditional-field checks.
* Identifier consistency.
* Timestamp consistency.
* Checksum format and length.
* Path safety.
* Cross-record references.

Schema validation alone cannot prove that an archive exists, a checksum is correct, encryption is active or restoration succeeded.

18. Git and Repository Policy

Git may track:

* Governance documentation.
* JSON Schemas.
* Non-operational templates.
* Safe directory markers.

Git must not track:

* Backup archives.
* Database dumps.
* Private uploads.
* Credentials or encryption keys.
* Confidential manifests.
* Operational history records.
* Verification evidence containing sensitive information.
* Temporary backup files.
* Recovery packages.

Generated backup records must be stored in access-controlled operational storage unless an explicit approved policy provides otherwise.

19. Failure Handling

The backup process must fail safely.

Examples requiring explicit failure records:

* Source revision unavailable.
* Artifact creation failed.
* Inventory incomplete.
* Checksum mismatch.
* Encryption failed.
* Authentication failed.
* Schema validation failed.
* Storage unavailable.
* Permission denied.
* Recovery test failed.
* Retention or deletion authorization missing.

A partial backup must be labelled partial and must not be promoted to verified.

20. Operational Responsibilities

Responsibility	Required action
Backup operator	Execute authorized backup operations
Project owner	Approve project scope and retention
Security reviewer	Review encryption and exposure risks
Verification operator	Validate integrity and compatibility
Recovery operator	Perform approved restore tests
Administrator	Manage access and deletion authorization

One person may perform multiple roles only where the applicable separation-of-duties policy permits it.

21. Compliance Checklist

Before accepting a project backup:

* [ ]	Project identity is correct.
* [ ]	Source revision is recorded.
* [ ]	Backup ID is unique.
* [ ]	Backup classification is defined.
* [ ]	Scope and inventory are recorded.
* [ ]	Artifact exists and is readable.
* [ ]	Artifact checksum is recorded and validated.
* [ ]	Encryption policy is satisfied.
* [ ]	Security review is complete.
* [ ]	Schema validation passed.
* [ ]	Verification record references the correct manifest.
* [ ]	Retention policy is defined.
* [ ]	Audit evidence is available.
* [ ]	Recovery requirements are documented.
* [ ]	No confidential operational payload is committed to Git.

22. Implementation Boundary

This document defines governance and expected structure.

It does not independently implement:

* Backup scheduling.
* Archive generation.
* Database export.
* Encryption.
* Checksum calculation.
* Schema validation.
* Access enforcement.
* Retention automation.
* Restore execution.
* Audit event generation.

These controls must be implemented and tested by the relevant local-agent services and operational scripts.

23. Change Control

Changes to this policy must:

1. Preserve existing backup traceability.
2. Identify affected project directories.
3. Update relevant documentation and schemas.
4. Review compatibility with existing records.
5. Document migration requirements.
6. Preserve historical audit evidence.
7. Avoid weakening security or retention controls without explicit approval.

End of Document