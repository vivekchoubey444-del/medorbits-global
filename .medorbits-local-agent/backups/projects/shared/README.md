Shared Project Backup Governance

File: .medorbits-local-agent/backups/projects/shared/README.md
Document Version: 3.0.0
Policy ID: MO-LOCAL-AGENT-BACKUP-SHARED-001
Scope: Shared project backup governance
Parent: .medorbits-local-agent/backups/projects/
Project: MedOrbits Global
Project Version: 4.2.0
Status: Governance specification

⸻

1. Purpose

This directory defines common backup governance requirements for projects managed by the MedOrbits Local Agent.

It establishes consistent standards for:

* Backup identification and classification.
* Project and source traceability.
* Backup inventory and scope documentation.
* Integrity and checksum verification.
* Encryption and confidentiality.
* Backup validation and acceptance.
* Retention and archival.
* Recovery and restoration.
* Audit records and accountability.
* Cross-project compatibility.

This document provides shared policy guidance. Individual project directories may define additional requirements but must not weaken mandatory security and integrity controls.

2. Directory Scope

The parent directory contains project-specific backup policies and records.

Example:

.medorbits-local-agent/
└── backups/
    └── projects/
        ├── README.md
        ├── shared/
        │   ├── README.md
        │   └── .gitkeep
        └── medorbits/
            ├── README.md
            ├── .gitkeep
            ├── manifests/
            ├── history/
            └── verified/

The shared/ directory contains common governance documentation.

It must not become a general-purpose storage location for backup archives, project credentials, private configuration files, or generated operational records.

3. Governance Hierarchy

Backup requirements must be interpreted in the following order:

1. Applicable legal, regulatory, contractual, and organizational requirements.
2. Repository-wide security and data-protection policies.
3. Shared backup governance defined in this document.
4. Project-specific backup policies.
5. Individual backup manifests and operational records.

Project-specific policies may impose stricter controls.

If requirements conflict, the stricter applicable security requirement takes precedence unless a documented and authorized exception applies.

4. Backup Classification

Every backup must be assigned an appropriate classification.

Classification	Description
full	Complete backup of the declared project scope.
incremental	Changes since the applicable previous backup.
differential	Changes since the applicable full backup.
configuration	Approved application and infrastructure configuration.
database	Database backup or export.
application	Application source and required application assets.
documents	Approved business or operational documents.
release	Release-related source and deployment artifacts.
recovery	Backup created for a documented recovery operation.

The classification must reflect the actual backup contents.

A backup must not be described as full when its declared scope excludes required project components.

5. Backup Identity

Every backup must have a unique and traceable identifier.

Recommended format:

<PROJECT-ID>-<BACKUP-TYPE>-<UTC-TIMESTAMP>-<UNIQUE-ID>

Example:

MEDORBIT-GLOBAL-FULL-20261223T120000Z-BKP001

Backup identifiers must:

* Be unique within the applicable backup system.
* Remain stable after creation.
* Be referenced consistently by manifests and history records.
* Avoid embedding credentials or personal information.
* Be retained in audit and recovery records.

6. Project Traceability

Every backup must identify its originating project.

Required traceability information:

* Project ID.
* Project name.
* Actual source project version.
* Repository identifier, where applicable.
* Source revision or commit identifier, where applicable.
* Backup creation timestamp.
* Backup tool and version.
* Backup classification.
* Backup scope.
* Backup owner or responsible service identity.

The version of the backup policy must not be substituted for the version of the backed-up source project.

7. Backup Scope and Inventory

Each backup must declare what it includes and excludes.

The inventory should identify:

* Included directories and files.
* Excluded directories and files.
* Database objects or export scope.
* Configuration components.
* Required dependencies.
* File counts.
* Directory counts.
* Total backup size.
* Backup format and compression.
* Relevant symbolic links or filesystem-specific objects.

Sensitive material must be excluded unless explicitly authorized and protected.

Examples of normally excluded material:

node_modules/
.git/
coverage/
dist/
build/
.cache/
tmp/
logs/
.env
*.pem
*.key
*.p12
*.pfx

These exclusions are policy defaults, not a universal guarantee that every matching path is safe to exclude. Project recovery requirements must be considered before applying exclusions.

An inventory must not claim completeness unless it has been compared with the actual backup contents.

8. Integrity and Checksums

Every backup intended for acceptance or recovery must have an integrity verification process.

Supported checksum algorithms should include:

* SHA-256.
* SHA-384.
* SHA-512.

Integrity records should identify:

* Algorithm.
* Expected checksum.
* Calculated checksum.
* Verification result.
* Verification timestamp.
* Verification method.
* Verification tool.

A checksum mismatch must cause the backup to fail integrity acceptance.

Do not silently replace a failed checksum or overwrite the original verification evidence.

A checksum establishes content consistency against a trusted reference. It does not independently establish authenticity or protect against an attacker who can modify both the backup and its recorded checksum.

9. Encryption and Confidentiality

Backups containing confidential, personal, regulated, or sensitive information must be encrypted using an approved mechanism.

Minimum requirements:

* Use an approved authenticated encryption design.
* Keep encryption keys separate from backup archives.
* Never include raw key material in backup files.
* Restrict key access to authorized identities.
* Document key references without exposing secrets.
* Verify encrypted backup readability through an authorized process.
* Document key rotation and recovery arrangements.
* Prevent plaintext fallback unless explicitly approved.

An unencrypted backup must never be described as encrypted or encryption-verified.

If an approved plaintext exception exists, record the authorization, scope, reason, owner, and expiry or review date.

10. Backup Verification

Backup creation and backup verification are separate operations.

A backup should not receive verified status until all applicable checks have passed.

Required checks include:

1. Backup identity and metadata validation.
2. Manifest or record schema validation.
3. Archive readability.
4. Archive structure validation.
5. Checksum verification.
6. Inventory and scope verification.
7. File and directory count consistency.
8. Backup size consistency.
9. Path safety checks.
10. Encryption-policy validation.
11. Sensitive-data and secret-exposure review.
12. Tampering and corruption checks.
13. Source-project traceability.

Failed checks must be recorded.

A backup with unresolved integrity or security failures must not be represented as verified.

11. Recovery and Restoration

Backup verification does not establish that a backup can be successfully restored.

Recovery procedures must document:

* Recovery objective.
* Target environment.
* Required dependencies.
* Restoration permissions.
* Database recovery requirements.
* Configuration restoration requirements.
* Application compatibility.
* Validation after restoration.
* Recovery outcome.
* Responsible operator.

Where required by project risk or recovery policy, perform a controlled restore test.

Restore tests must use an isolated or otherwise approved environment and must not overwrite production data without explicit authorization.

Record the distinction between:

* Backup verified.
* Recovery-ready.
* Restore tested.
* Production restoration completed.

12. Retention and Archival

Each project must define a retention policy appropriate to its data classification and operational requirements.

Retention records should include:

* Retention period.
* Creation timestamp.
* Expiration timestamp.
* Archive status.
* Legal-hold status.
* Deletion eligibility.
* Deletion authorization.
* Review history.

Do not delete backups subject to a legal hold or other mandatory preservation requirement.

Deletion must be authorized, auditable, and performed through an approved process.

Expired status does not itself authorize deletion.

13. Access Control

Backup access must follow least-privilege principles.

Access must be limited to authorized users, services, and operational identities.

Recommended POSIX permissions:

# Backup directories
chmod 700 /path/to/backup-directory
# Sensitive backup files
chmod 600 /path/to/backup-file

Additional requirements:

* Restrict backup creation and deletion permissions.
* Separate read, write, restore, and administrative privileges.
* Prevent public access to private backup storage.
* Protect backup records from unauthorized modification.
* Avoid exposing storage paths and secrets in public logs.
* Review access permissions periodically.

The commands above are examples and must be adapted to the actual operating system and storage platform.

14. Audit and Accountability

Backup operations must produce traceable audit records.

Relevant events include:

* Backup creation.
* Backup verification.
* Verification failure.
* Archival.
* Retention review.
* Recovery preparation.
* Restore testing.
* Restoration.
* Quarantine.
* Deletion approval.
* Deletion.
* Failed backup operations.

Audit records should include:

* Event identifier.
* Backup identifier.
* Event timestamp in UTC.
* Event type.
* Operation status.
* Actor or service identity.
* Operation result.
* Relevant evidence references.
* Error information, where applicable.

Operational history should be append-only wherever feasible.

Corrections should be recorded as new events rather than silently rewriting historical evidence.

15. Cross-Project Compatibility

Shared backup standards must support different project technologies without assuming that every project has the same runtime or storage design.

Project-specific implementations may use:

* Node.js.
* Python.
* SQL database systems.
* Filesystem archives.
* Object storage.
* Approved cloud backup services.
* Version-controlled source repositories.

Each implementation must document its actual backup and recovery capabilities.

Compatibility must not be assumed merely because two projects use the same archive extension or checksum algorithm.

16. Failure Handling

Backup failures must be handled explicitly.

Examples include:

* Insufficient storage.
* Permission denied.
* Source files changing during backup.
* Incomplete inventory.
* Archive corruption.
* Checksum mismatch.
* Encryption failure.
* Missing encryption keys.
* Incompatible backup format.
* Interrupted backup operation.
* Failed restore test.
* Retention or legal-hold conflict.

On failure:

1. Preserve relevant diagnostic evidence.
2. Record the operation status as failed or partial.
3. Prevent failed backups from being marked verified.
4. Quarantine suspect archives where appropriate.
5. Avoid automatic destructive recovery actions.
6. Notify the responsible operator or service.
7. Retry only under an approved retry policy.

17. Git and Repository Policy

The shared directory should contain governance documentation and approved policy templates only.

Do not commit:

* Actual backup archives.
* Database dumps.
* Private documents.
* Runtime backup payloads.
* Encryption keys.
* Credentials.
* Generated private manifests.
* Confidential operational history.
* Restore-test data.
* Sensitive verification evidence.

Use repository ignore rules to prevent accidental inclusion of operational backup data.

A .gitkeep file may preserve an otherwise empty directory, but it does not enforce access control, backup retention, encryption, or Git exclusion.

18. Schema and Record Validation

Where JSON records are used, validate them against the applicable JSON Schema Draft 2020-12 definition.

Validation should include:

* Correct schema version.
* Correct record type.
* Required fields.
* Field types.
* Enumerated values.
* Timestamp formats.
* Identifier formats.
* Conditional requirements.
* Additional-property restrictions.

Schema validation alone cannot prove:

* Actual archive integrity.
* Correct checksum calculation.
* Backup authenticity.
* Encryption effectiveness.
* Authorization.
* Path containment at runtime.
* Retention enforcement.
* Successful restoration.
* Audit immutability.

These controls require runtime checks and operational evidence.

19. Operational Responsibilities

Responsibility	Expected owner
Backup policy	Project or platform owner
Backup execution	Authorized backup service or operator
Integrity verification	Verification service or authorized operator
Encryption management	Authorized security/key-management owner
Retention approval	Project or data owner
Restore authorization	Authorized project owner
Recovery execution	Authorized recovery operator
Audit review	Designated reviewer

Actual ownership must be recorded in the relevant project configuration and operational records.

20. Compliance Checklist

Before accepting a project backup implementation, confirm:

* [ ]	Project identity and source version are recorded.
* [ ]	Backup classification is accurate.
* [ ]	Backup scope and exclusions are documented.
* [ ]	Inventory completeness is checked.
* [ ]	Backup identity is unique.
* [ ]	Checksum verification is implemented.
* [ ]	Encryption policy is defined.
* [ ]	Key material is kept separate.
* [ ]	Backup access is restricted.
* [ ]	Verification failures are recorded.
* [ ]	Restore procedures are documented.
* [ ]	Retention and legal-hold rules are defined.
* [ ]	Deletion is authorized and auditable.
* [ ]	Runtime backup data is excluded from Git.
* [ ]	Applicable schemas are validated.
* [ ]	Recovery responsibilities are assigned.

21. Implementation Boundary

This document defines governance requirements only.

It does not independently:

* Create backups.
* Execute backup schedules.
* Calculate checksums.
* Encrypt or decrypt archives.
* Manage encryption keys.
* Validate backup payloads.
* Enforce access permissions.
* Enforce retention periods.
* Approve deletion.
* Execute restoration.
* Guarantee successful disaster recovery.
* Guarantee immutable audit records.

These capabilities must be implemented and tested in the relevant backup services and project workflows.

22. Change Control

Changes to shared backup governance must be reviewed for compatibility with all affected project-specific backup policies.

When updating this document:

1. Increment the document version appropriately.
2. Record the reason for the change.
3. Identify affected project policies and schemas.
4. Review security and recovery implications.
5. Update dependent documentation where necessary.
6. Validate the resulting policy alignment.

End of document.