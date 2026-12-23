MEDORBITS GLOBAL — VERIFIED PROJECT BACKUPS

File: .medorbits-local-agent/backups/projects/medorbits/verified/README.md
Document Version: 3.0.0
Project Version: 4.2.0
Policy ID: MO-LOCAL-AGENT-BACKUP-001
Schema Standard: JSON Schema Draft 2020-12
Classification: Internal / Confidential

⸻

1. Purpose

The verified/ directory maintains records of MedOrbits Global project backups that have successfully completed the mandatory backup verification process.

It provides evidence that a backup has passed the required integrity, archive, inventory, security, metadata and encryption-policy checks.

The directory supports:

* Verified backup identification.
* Backup integrity assurance.
* Checksum verification.
* Archive structure validation.
* Security and path-safety verification.
* Project compatibility assessment.
* Recovery readiness tracking.
* Restore-test traceability.
* Audit and compliance evidence.
* Backup lifecycle accountability.

A backup must never be marked verified merely because its creation process completed successfully.

2. Directory Structure

.medorbits-local-agent/
└── backups/
    └── projects/
        └── medorbits/
            └── verified/
                ├── README.md
                ├── .gitkeep
                └── verified-record.schema.json

File responsibilities

File	Responsibility
README.md	Verification governance and operational documentation
.gitkeep	Preserves the directory in Git
verified-record.schema.json	Validates verified backup records

Generated verified records are runtime artifacts and should not be committed to the repository.

3. Verification Record Standard

Every generated verified record must conform to:

verified-record.schema.json

Schema version: 3.0.0

Schema dialect: JSON Schema Draft 2020-12

The record must contain:

* Schema version and record type.
* Unique verification ID.
* Backup ID.
* Manifest ID.
* Verification timestamp.
* Verified status.
* Project and source information.
* Backup metadata.
* Integrity results.
* Verification results.
* Security assessment.
* Compatibility information.
* Recovery information.
* Retention information.
* Ownership and authorization.
* Audit references.
* Evidence references.
* Classification and metadata.

Unknown values must not be represented as successful verification results.

4. Verified Backup Acceptance Criteria

A backup may enter the verified collection only after the mandatory checks below have passed.

Verification area	Required result
Schema validation	Passed
Archive validation	Passed
Checksum validation	Passed
Metadata consistency	Passed
Inventory validation	Passed
Path-safety validation	Passed
Encryption-policy validation	Passed
Archive readability	Confirmed
Archive structure	Valid
File and size consistency	Confirmed
Tampering detection	No tampering detected
Security review	Passed
Secret exposure scan	Completed without exposure

A failed or inconclusive mandatory check disqualifies the backup from verified status.

A failed backup may remain in the general backup or history records with its actual failure status.

5. Verification Record Naming

Use UTC timestamps and unique verification identifiers.

Recommended filename:

verified-medorbits-backup_<YYYYMMDDTHHMMSSZ>_<VERIFICATION-ID>.json

Example:

verified-medorbits-backup_20261223T120000Z_VER-000001.json

Requirements:

* Use UTC timestamps.
* Use unique verification IDs.
* Preserve the original backup ID.
* Preserve the associated manifest ID.
* Avoid spaces and ambiguous filename characters.
* Do not overwrite unrelated verification records.
* Do not reuse finalized identifiers.

6. Backup Identity and Project Traceability

Each verified record must identify the exact backup being verified.

Record:

* Backup ID.
* Manifest ID.
* Verification ID.
* Project ID and name.
* Actual project version.
* Repository provider and reference.
* Source branch.
* Commit ID.
* Source revision.
* Source environment.
* Source platform.

The project version must describe the actual backed-up source.

The current documented project version is 4.2.0, but historical backups must retain their actual source versions rather than being rewritten to the latest version.

7. Backup Inventory Validation

The backup inventory must be complete and reconciled against the actual backup.

Capture:

* Backup type.
* Backup classification.
* Filename and format.
* Compressed size.
* Uncompressed size, where applicable.
* File count.
* Directory count.
* Backup creation timestamp.
* Backup completion timestamp.
* Storage reference.
* Backup scope reference.
* Parent backup ID for dependent backups.

Verification must establish that the recorded inventory corresponds to the actual backup content.

Do not assume that a backup is complete simply because an archive exists.

8. Checksum and Integrity Verification

SHA-256 is the default integrity algorithm.

SHA-384 and SHA-512 may be used when approved.

Required integrity evidence:

* Algorithm.
* Checksum value.
* Checksum encoding.
* Checksum scope.
* Checksum calculation result.
* Independent checksum comparison.
* Archive readability.
* Archive structure validity.
* Inventory consistency.
* File count consistency.
* Size consistency.
* Tampering assessment.
* Verification timestamp.

The checksum must be calculated from the actual backup payload or clearly identified checksum scope.

A checksum copied from an earlier manifest without independent recalculation is insufficient.

9. Encryption and Security Verification

The backup must comply with the approved security policy.

Required security checks:

* Path-safety validation.
* Symbolic-link policy validation.
* External-path policy validation.
* Sensitive-data scanning.
* Secret-exposure assessment.
* Access-policy verification.
* Encryption-policy verification.

For encrypted backups:

* Confirm the encryption algorithm.
* Confirm the approved key reference.
* Validate encryption and authentication.
* Do not store key material in the record.

For backups approved to remain unencrypted:

* Record the actual plaintext status.
* Validate that the backup is permitted to use that mode.
* Confirm that no silent encryption fallback occurred.
* Record the policy evidence.

Never store:

* Passwords.
* Access tokens.
* Private keys.
* Encryption key material.
* Database credentials.
* Confidential environment-variable values.

10. Compatibility Assessment

Verification should assess whether the backup is compatible with its intended project environment.

Record:

* Source project version.
* Target project version, where known.
* Backup format compatibility.
* Schema compatibility.
* Migration requirement.
* Compatibility status.
* Compatibility evidence reference.
* Assessment timestamp.

Compatibility is separate from integrity.

A backup may be structurally intact but require a migration before restoration.

11. Recovery Readiness and Restore Testing

Recovery readiness must be recorded independently from integrity verification.

Supported readiness states:

* ready
* ready_with_constraints
* not_tested
* blocked

Restore-test states:

* passed
* not_tested
* not_applicable

Record recovery information including:

* Recovery support.
* Recovery readiness.
* Restore-test status.
* Recovery manifest ID.
* Recovery record ID.
* Last restore-test timestamp.
* Rollback support.
* Recovery evidence reference.

Important: A verified backup is not necessarily a restore-tested backup.

Only record restore_test_status: passed after a real restoration test has completed successfully.

12. Retention and Archival

Every verified backup remains subject to the approved retention policy.

Record:

* Retention policy reference.
* Retention period.
* Expiration timestamp.
* Legal-hold status.
* Archival status.
* Deletion eligibility.
* Retention review timestamp.

Verification status does not grant permanent retention or automatic deletion rights.

Deletion must follow the applicable authorization, legal-hold and recovery-point requirements.

13. Ownership and Authorization

Verification must be performed by an identifiable authorized actor.

Record:

* Backup creator.
* Verifier identity.
* Approval status.
* Approver identity, where required.
* Authorization reference.

Verification permissions must be enforced by the operational service.

The presence of a verifier ID in a JSON record is not proof that the verifier was authorized.

14. Evidence Management

Each verified record should reference evidence supporting its claims.

Supported evidence types include:

* Checksum result.
* Archive validation.
* Inventory report.
* Schema validation.
* Security scan.
* Compatibility report.
* Restore test.
* Audit event.
* Other approved evidence.

Evidence references must be traceable and protected.

Do not embed confidential source data, credentials or private backup payloads inside verification records.

15. Audit and Traceability

Every verification operation should be linked to an audit event.

Capture:

* Operation ID.
* Correlation ID.
* Request ID.
* Audit reference.
* Verification event status.
* Previous history record ID, where applicable.

Verification records should be associated with their corresponding backup manifest and history records.

The identifiers must refer to actual records.

16. Append-Only and Record Integrity Policy

Verified records are operational evidence.

Apply these rules:

* Do not silently modify finalized verification records.
* Do not convert failed verification records into successful records by editing them.
* Create a new verification event for a later verification attempt.
* Preserve the original verification ID.
* Reference earlier records when appropriate.
* Restrict modification and deletion permissions.
* Maintain audit evidence for record corrections.

For stronger tamper resistance, use signed records or protected, independently maintained audit storage.

17. Security and Filesystem Permissions

Protect the verified collection against unauthorized modification and disclosure.

Requirements:

* Restrict access to authorized users and services.
* Apply least-privilege permissions.
* Reject path traversal.
* Reject unauthorized symbolic links.
* Validate record filenames.
* Enforce record-size limits.
* Redact sensitive diagnostic information.
* Protect evidence references.
* Keep private backup storage references out of public repository data.

Recommended POSIX permissions:

Resource	Permission
Directory	0700
Verified record files	0600

Windows deployments must apply equivalent restrictive ACLs.

18. Validation Requirements

Every generated record must pass JSON Schema validation before acceptance.

Validation requirements:

1. Parse JSON successfully.
2. Validate against verified-record.schema.json.
3. Use Draft 2020-12.
4. Enable format checking.
5. Verify required identifiers.
6. Verify all mandatory verification flags.
7. Confirm checksum evidence.
8. Confirm encryption-policy consistency.
9. Confirm project and backup references.
10. Confirm that evidence references are available.
11. Check timestamp ordering.
12. Check record classification and redaction.

Example schema syntax check:

python -m json.tool \
  .medorbits-local-agent/backups/projects/medorbits/verified/verified-record.schema.json

Install the validator:

pip install jsonschema

Example validation script:

import json
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker
directory = Path(
    “.medorbits-local-agent/backups/projects/medorbits/verified”
)
schema_path = directory / “verified-record.schema.json”
record_path = Path(“path/to/generated-verified-record.json”)
schema = json.loads(schema_path.read_text(encoding=“utf-8”))
record = json.loads(record_path.read_text(encoding=“utf-8”))
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(
    schema,
    format_checker=FormatChecker()
)
errors = sorted(
    validator.iter_errors(record),
    key=lambda error: list(error.absolute_path)
)
if errors:
    for error in errors:
        location = “.”.join(str(part) for part in error.absolute_path)
        print(f”ERROR [{location or ‘<root>’}]: {error.message}”)
    raise SystemExit(1)
print(“Verified backup record validation passed.”)

Schema validation does not independently prove checksum correctness, source authenticity, authorization, evidence availability or successful recovery. These must be verified by application logic.

19. Git and Repository Policy

Track only the approved source-controlled files:

* README.md
* .gitkeep
* verified-record.schema.json

Do not commit:

* Confidential production verification records.
* Backup archives.
* Encryption keys.
* Credentials.
* Unredacted security findings.
* Private storage references.
* Sensitive operational evidence.

Generated records must be covered by the appropriate ignore rules.

20. Operational Responsibilities

Responsibility	Owner
Backup creation	Backup service
Verification execution	Backup integrity service
Schema validation	Validation service
Security assessment	Security component
Compatibility assessment	Project validation service
Recovery testing	Authorized recovery operator
Evidence preservation	Audit and backup services
Retention enforcement	Backup management service
Policy maintenance	Project maintainer

21. Implementation Verification Checklist

* [ ]	Directory exists.
* [ ]	README is tracked.
* [ ]	.gitkeep is tracked.
* [ ]	Verified record schema exists.
* [ ]	Schema validates under Draft 2020-12.
* [ ]	Format checking is enabled.
* [ ]	Verification IDs are unique.
* [ ]	Backup and manifest references are valid.
* [ ]	Project version is actual source version.
* [ ]	Inventory is complete.
* [ ]	Checksums are independently verified.
* [ ]	Archive structure is valid.
* [ ]	Path-safety checks passed.
* [ ]	Sensitive-data scanning completed.
* [ ]	Encryption policy passed.
* [ ]	Compatibility assessment recorded.
* [ ]	Restore-test status is accurate.
* [ ]	Evidence references are traceable.
* [ ]	Audit event is recorded.
* [ ]	Retention rules are respected.
* [ ]	Generated records are excluded from Git.

22. Implementation Status

This directory establishes the documentation and validation contract for verified project backups.

The presence of the README, marker and schema does not prove that verification automation, checksum calculation, security scanning, encryption validation, recovery testing, audit protection or retention enforcement is implemented.

Each capability must be implemented and independently tested by the corresponding MedOrbits Local Agent service.

⸻

End of Document

Policy: MO-LOCAL-AGENT-BACKUP-001
Document Version: 3.0.0
Project Version: 4.2.0