MEDORBITS GLOBAL — PROJECT BACKUP MANAGEMENT

File: .medorbits-local-agent/backups/projects/medorbits/README.md
Document Version: 4.0.0
Project: MedOrbits Global
Project Version: 4.2.0
Policy ID: MO-LOCAL-AGENT-BACKUP-001
Classification: Internal / Confidential
Schema Standard: JSON Schema Draft 2020-12

⸻

1. Purpose

This directory defines the governance and operational requirements for managing MedOrbits Global project backups through the MedOrbits Local Agent.

It establishes a consistent framework for:

* Project backup creation.
* Backup manifest generation.
* Backup inventory management.
* Cryptographic integrity verification.
* Security and encryption validation.
* Historical lifecycle recording.
* Verified backup registration.
* Recovery and restoration.
* Retention and archival.
* Audit traceability.
* Backup lifecycle accountability.

The objective is to maintain reliable, traceable and recoverable project backup records without exposing confidential project information.

2. Directory Structure

.medorbits-local-agent/
└── backups/
    └── projects/
        └── medorbits/
            ├── README.md
            ├── .gitkeep
            │
            ├── manifests/
            │   ├── README.md
            │   ├── manifest.json
            │   └── manifest.schema.json
            │
            ├── history/
            │   ├── README.md
            │   ├── .gitkeep
            │   └── history-record.schema.json
            │
            └── verified/
                ├── README.md
                ├── .gitkeep
                └── verified-record.schema.json

Component responsibilities

Component	Primary responsibility
manifests/	Backup identity, source metadata, inventory and integrity metadata
history/	Historical backup lifecycle events
verified/	Records of backups that passed mandatory verification
Root README.md	Project backup governance and coordination
Root .gitkeep	Preserves the project backup directory

These components have distinct responsibilities and must reference the same backup identities.

3. Version and Policy Alignment

Component	Version
Project	4.2.0
Project backup README	4.0.0
Manifest template	3.0.0
Manifest schema	3.0.0
History schema	3.0.0
Verified record schema	3.0.0
Policy	MO-LOCAL-AGENT-BACKUP-001

Schema and document versions are independent of the project version.

Historical records must preserve the actual project version associated with each backup. They must not automatically inherit the latest project version.

4. Backup Classification

Project backups must be classified according to their contents and sensitivity.

Supported classifications:

Classification	Description
public	Approved non-sensitive resources
internal	Internal project resources
confidential	Sensitive operational or business information
restricted	Highly sensitive resources requiring stricter controls

The backup classification must be at least as restrictive as the most sensitive included resource.

5. Backup Types

Supported backup types include:

* Full backup.
* Incremental backup.
* Differential backup.
* Configuration backup.
* Database backup.
* File backup.
* Snapshot backup.

Each backup must identify its type, scope and dependencies.

Incremental and differential backups must preserve references to their required parent or base backups.

6. Backup Lifecycle

The standard backup lifecycle is:

1. Authorization and scope assessment.
2. Source project identification.
3. Pre-backup checks.
4. Resource inventory generation.
5. Backup creation.
6. Archive or payload validation.
7. Checksum calculation.
8. Manifest generation.
9. Schema validation.
10. Security and encryption-policy verification.
11. Backup integrity verification.
12. Historical event recording.
13. Verified record creation, when all mandatory checks pass.
14. Retention assignment.
15. Recovery readiness assessment.

A backup operation must not report success before the required operations have completed.

Lifecycle separation

Manifest creation records backup metadata.

History recording records lifecycle events and outcomes.

Verification evaluates the actual backup.

Verified registration records a backup only after all mandatory acceptance checks pass.

These operations must not be treated as interchangeable.

7. Manifest Management

The manifests/ component is the authoritative metadata reference for each project backup.

Required manifest information includes:

* Manifest ID.
* Backup ID.
* Project identity and source version.
* Repository revision.
* Backup type and classification.
* Filename and format.
* Storage reference.
* Backup scope.
* Inventory information.
* Checksum metadata.
* Encryption information.
* Verification results.
* Retention information.
* Recovery references.
* Ownership and audit references.

The approved schema is:

manifests/manifest.schema.json

The source template is:

manifests/manifest.json

Generated backup-specific manifests must have unique identifiers and must not overwrite the source template.

8. History Management

The history/ component maintains chronological records of actual backup lifecycle events.

Supported events include:

* Backup creation.
* Successful verification.
* Failed verification.
* Archival.
* Restoration.
* Restore testing.
* Retention review.
* Expiration.
* Deletion approval.
* Deletion completion.
* Quarantine.
* Recovery.
* Operation failure.

The approved schema is:

history/history-record.schema.json

History records must preserve:

* History ID.
* Backup ID.
* Manifest ID.
* Event type.
* Operation status.
* Timestamp.
* Project and backup references.
* Integrity information.
* Recovery information.
* Audit references.

Append-only policy

Historical records should be append-only.

Corrections and subsequent verification attempts should create new records referencing earlier records rather than silently rewriting finalized history.

9. Verified Backup Management

The verified/ component is reserved for successfully verified backup records.

Approved schema:

verified/verified-record.schema.json

A backup must pass all mandatory verification requirements before registration.

Mandatory verification areas:

* JSON Schema validation.
* Archive validation.
* Independent checksum verification.
* Metadata consistency.
* Inventory validation.
* Path-safety validation.
* Encryption-policy validation.
* Archive readability.
* Archive structure validity.
* File count and size consistency.
* Sensitive-data scan completion.
* Security-policy validation.
* No detected tampering.
* No detected secret exposure.

A backup with failed, incomplete or inconclusive mandatory checks must not be registered as verified.

Verification versus restoration

Verification establishes the results of the backup integrity and security checks.

Restore testing establishes whether the backup can actually be restored in the tested environment.

A verified backup is not automatically a restore-tested backup.

Both statuses must be recorded accurately.

10. Project Source Traceability

Every backup must identify its actual source.

Capture the following information when available:

* Project ID: medorbits.
* Project name: MedOrbits Global.
* Actual project version.
* Repository provider.
* Repository reference.
* Branch.
* Commit ID.
* Source revision.
* Working-tree cleanliness.
* Source environment.
* Operating platform.

Repository references must not include credentials, private tokens or embedded authentication information.

11. Backup Scope and Inventory

The backup scope must be explicitly defined before execution.

Requirements:

* Include only authorized project resources.
* Apply approved inclusion and exclusion rules.
* Prevent unauthorized external path inclusion.
* Reject path traversal.
* Validate symbolic links.
* Exclude secrets and unnecessary temporary data.
* Record material exclusions.
* Generate a complete inventory.
* Verify inventory consistency after backup creation.

The inventory must accurately represent the backup payload.

Do not report an inventory as complete when any required resource remains unaccounted for.

12. Integrity and Checksum Policy

Approved checksum algorithms:

* SHA-256.
* SHA-384.
* SHA-512.

SHA-256 is the default.

Required controls:

1. Calculate checksums from actual backup content.
2. Record algorithm and checksum scope.
3. Store checksum values in the correct encoding.
4. Recalculate checksums during verification.
5. Compare the calculated and recorded values.
6. Validate archive readability.
7. Validate archive structure.
8. Reconcile inventory counts and sizes.
9. Record verification timestamps.
10. Preserve evidence references.

A checksum value alone does not establish integrity. Independent verification is required.

13. Encryption and Security

Backup encryption must follow the approved security policy.

Requirements:

* Use approved encryption mechanisms.
* Store secure key references only.
* Keep encryption keys separate from backup payloads.
* Verify encryption and authentication where applicable.
* Prohibit silent plaintext fallback.
* Never store key material in manifests or history records.
* Redact credentials and sensitive values.
* Apply least-privilege storage access.

For approved unencrypted backups, record and verify the applicable plaintext policy explicitly.

14. Recovery and Restoration

Every backup should have a documented recovery assessment.

Record:

* Recovery support.
* Recovery readiness.
* Recovery manifest reference.
* Recovery record reference.
* Restore-test status.
* Last restore-test timestamp.
* Target project version.
* Migration requirements.
* Rollback support.
* Recovery evidence.

Restoration must be performed only by authorized operations in an appropriately isolated environment.

A successful backup checksum check does not establish restoration success.

15. Retention and Archival Policy

All project backups must follow an approved retention policy.

Record:

* Retention policy reference.
* Retention duration.
* Expiration timestamp.
* Legal-hold status.
* Archival status.
* Deletion eligibility.
* Retention review timestamp.

Before deletion:

1. Confirm expiration and retention eligibility.
2. Check legal holds.
3. Confirm required recovery points are preserved.
4. Obtain required authorization.
5. Record deletion approval.
6. Perform deletion.
7. Record the actual deletion outcome.

Expiration alone does not authorize deletion.

16. Security and Filesystem Controls

Apply the following controls:

* Restrict access to authorized services and operators.
* Use least-privilege filesystem permissions.
* Reject path traversal.
* Reject unauthorized symbolic links.
* Validate all generated filenames.
* Enforce file and archive size limits.
* Prevent unauthorized overwrites.
* Protect manifests and history records.
* Redact confidential information.
* Protect backups during transfer and storage.
* Maintain audit evidence for sensitive operations.

Recommended POSIX permissions:

Resource	Permission
Project backup directory	0700
Confidential backup records	0600

Use equivalent restrictive ACLs on Windows.

17. Audit and Accountability

Every important backup operation should have a traceable audit event.

Where applicable, record:

* Operation ID.
* Correlation ID.
* Request ID.
* Actor identity.
* Authorization status.
* Audit reference.
* Backup ID.
* Manifest ID.
* History ID.
* Verification ID.
* Operation outcome.

The audit service must independently enforce its integrity and access-control requirements.

18. Failure Handling

If a backup operation fails:

* Preserve the actual failure status.
* Record the failure stage.
* Capture sanitized error information.
* Record retry information.
* Preserve operation identifiers.
* Do not classify incomplete backups as verified.
* Do not silently overwrite a previously successful backup.
* Quarantine suspicious or potentially corrupted artifacts when required.
* Preserve recovery evidence.

A failed backup must remain distinguishable from a backup that was never attempted.

19. Git and Repository Policy

Track approved documentation, schemas and templates.

Approved source-controlled files

* Root README.md.
* Root .gitkeep.
* manifests/README.md.
* manifests/manifest.json.
* manifests/manifest.schema.json.
* history/README.md.
* history/.gitkeep.
* history/history-record.schema.json.
* verified/README.md.
* verified/.gitkeep.
* verified/verified-record.schema.json.

Do not commit

* Production backup payloads.
* Confidential generated manifests.
* Runtime history records.
* Generated verified records.
* Encryption keys.
* Credentials.
* Unredacted diagnostic reports.
* Private storage references.
* Sensitive operational evidence.

Generated artifacts must be protected by appropriate Git ignore rules.

Do not force-add confidential runtime files.

20. Schema Validation

All three schemas must use JSON Schema Draft 2020-12.

Required validation:

* JSON syntax validation.
* Schema self-validation.
* Instance validation.
* Format checking.
* Conditional validation.
* Required-field validation.
* Cross-record reference validation.
* Application-level semantic validation.

Validate all three schemas

for file in \
  .medorbits-local-agent/backups/projects/medorbits/manifests/manifest.schema.json \
  .medorbits-local-agent/backups/projects/medorbits/history/history-record.schema.json \
  .medorbits-local-agent/backups/projects/medorbits/verified/verified-record.schema.json
do
  python -m json.tool “$file” >/dev/null || exit 1
done

Validate schema structures

import json
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker
base = Path(“.medorbits-local-agent/backups/projects/medorbits”)
schema_files = [
    base / “manifests” / “manifest.schema.json”,
    base / “history” / “history-record.schema.json”,
    base / “verified” / “verified-record.schema.json”,
]
for schema_path in schema_files:
    schema = json.loads(schema_path.read_text(encoding=“utf-8”))
    Draft202012Validator.check_schema(schema)
    Draft202012Validator(
        schema,
        format_checker=FormatChecker()
    )
    print(f”VALID SCHEMA: {schema_path}”)

Install the required validator:

pip install jsonschema

Application-level validation

JSON Schema cannot independently establish:

* Actual checksum correctness.
* Backup authenticity.
* Filesystem containment under concurrent changes.
* Authorization correctness.
* Cross-record identifier uniqueness.
* Timestamp chronology.
* Audit-chain integrity.
* Actual restoration success.
* Retention enforcement.

These controls must be implemented and tested by the corresponding application services.

21. Operational Responsibilities

Responsibility	Owner
Backup creation	Backup service
Manifest generation	Manifest service
Inventory generation	Backup inventory service
Checksum calculation	Integrity service
Schema validation	Validation service
Encryption	Security component
Historical records	Backup history service
Verified registration	Verification service
Recovery testing	Authorized recovery operator
Retention enforcement	Backup management service
Audit recording	Audit service
Policy maintenance	Project maintainer

22. Operational Verification Checklist

Directory and structure

* [ ]	Root README exists.
* [ ]	Root .gitkeep exists.
* [ ]	Manifest component is present.
* [ ]	History component is present.
* [ ]	Verified component is present.
* [ ]	Only approved essential source files are tracked.

Manifest

* [ ]	Manifest schema is valid.
* [ ]	Backup identifiers are unique.
* [ ]	Source version is accurate.
* [ ]	Backup scope is documented.
* [ ]	Inventory is complete.
* [ ]	Checksum metadata is accurate.

History

* [ ]	History schema is valid.
* [ ]	Event types are valid.
* [ ]	History identifiers are unique.
* [ ]	UTC timestamps are used.
* [ ]	Lifecycle outcomes are evidence-based.
* [ ]	Historical records are protected.

Verification

* [ ]	Verified schema is valid.
* [ ]	Mandatory checks passed.
* [ ]	Checksums were independently verified.
* [ ]	Archive structure is valid.
* [ ]	Security checks passed.
* [ ]	Encryption policy passed.
* [ ]	Evidence references are traceable.
* [ ]	Restore-test status is accurate.

Security and recovery

* [ ]	Secrets are excluded.
* [ ]	Access permissions are restrictive.
* [ ]	Retention policy is assigned.
* [ ]	Legal holds are respected.
* [ ]	Recovery references are available.
* [ ]	Deletion requires authorization.
* [ ]	Audit events are recorded.

23. Implementation Status

This directory defines the documentation, schema and governance structure for MedOrbits project backups.

The presence of these files does not establish that backup generation, verification, encryption, retention enforcement, immutable history, audit protection or restoration automation is implemented.

Each capability must be independently implemented, tested and operationally verified.

No generated backup should be described as verified or recoverable without the required operational evidence.

24. Change Control

Review this document whenever:

* Project backup architecture changes.
* Manifest schema changes.
* History schema changes.
* Verified record schema changes.
* Backup formats change.
* Security requirements change.
* Encryption policies change.
* Recovery procedures change.
* Retention requirements change.
* Project versioning changes.

All related documentation and schemas must remain consistent.

⸻

End of Document

Policy ID: MO-LOCAL-AGENT-BACKUP-001
Document Version: 4.0.0
Project Version: 4.2.0