Shared Verified Project Backup Records

File: .medorbits-local-agent/backups/projects/shared/verified/README.md
Document Version: 4.0.0
Policy ID: MO-LOCAL-AGENT-BACKUP-VERIFIED-001
Project: MedOrbits Global
Project ID: medorbits
Project Version: 4.2.0
Schema: verified-record.schema.json
Schema Version: 4.0.0
Standard: JSON Schema Draft 2020-12
Status: Active governance specification

⸻

1. Purpose

This directory defines shared governance requirements for verified project backup records managed by the MedOrbits Local Agent.

A verified backup record provides structured evidence that a backup artifact has passed its mandatory verification and security acceptance checks.

The record establishes traceability between:

* Source project.
* Backup artifact.
* Backup manifest.
* Integrity verification.
* Encryption policy.
* Security review.
* Compatibility assessment.
* Recovery readiness.
* Retention requirements.
* Ownership and authorization.
* Audit history.
* Verification evidence.

A verified record must represent an actual successful verification operation.

A planned, incomplete, failed, or partially verified backup must never be represented as verified.

2. Directory Structure

Expected structure:

.medorbits-local-agent/backups/projects/shared/
└── verified/
    ├── README.md
    ├── .gitkeep
    └── verified-record.schema.json

File	Responsibility
README.md	Shared verified-backup governance and acceptance requirements.
.gitkeep	Directory-preservation and governance marker.
verified-record.schema.json	JSON Schema definition for verified backup records.

Generated operational verification records should be stored in approved protected storage rather than committed to the source repository.

3. Version Alignment

Component	Version
Shared verified README	4.0.0
Shared verified schema	4.0.0
Shared directory marker	4.0.0
MedOrbits project	4.2.0

The document version, schema version, marker version, and application version identify different components.

They must not be substituted for one another.

4. Verified Record Principles

Every verified record must follow these principles:

1. One record represents one identifiable verification operation.
2. Verification IDs must be unique.
3. Backup IDs must match the referenced backup.
4. Manifest IDs must match the corresponding manifest.
5. Project identity must be traceable.
6. Verification timestamps must use UTC.
7. Verification claims must be supported by evidence.
8. Integrity checks must pass.
9. Security checks must pass.
10. Encryption-policy compliance must be established.
11. Compatibility must be assessed.
12. Historical verification records must remain traceable.
13. Restore testing must remain separate from backup verification.
14. Failed checks must never be concealed.

5. Verified Record Identity

Every record must include:

* schema_version
* record_type
* verification_id
* backup_id
* manifest_id
* verified_at
* status

Required values:

Property	Required value
schema_version	4.0.0
record_type	verified_project_backup
status	verified

Recommended verification ID format:

<PROJECT-ID>-VERIFIED-<UTC-TIMESTAMP>-<UNIQUE-ID>

Example:

MEDORBIT-VERIFIED-20261223T120000Z-VRF001

The example is illustrative. Operational records must use actual identifiers.

6. Project Traceability

Every verified record must identify its source project.

Required information:

* Project ID.
* Project name.
* Actual project version.
* Repository identifier or URL, where applicable.
* Source revision.
* Branch, where applicable.
* Source environment.

For MedOrbits Global:

{
  “project_id”: “medorbits”,
  “project_name”: “MedOrbits Global”,
  “project_version”: “4.2.0”
}

The actual source version must be recorded at backup creation time.

Do not assume that the current project version matches an older backup.

Do not include repository access tokens, passwords, private keys, or other credentials.

7. Backup Artifact Requirements

The verified record must identify the actual backup artifact.

Required metadata includes:

* Backup type.
* Classification.
* Filename.
* Format.
* Actual artifact size.
* File count.
* Directory count.
* Creation timestamp.
* Completion timestamp.
* Storage type.
* Approved storage location.
* Backup scope.
* Inventory information.

The inventory must be complete.

Its file count, directory count, and total size must correspond to the actual artifact and declared inventory methodology.

A schema-valid inventory is not proof of inventory accuracy; runtime verification is required.

8. Mandatory Verification Acceptance

A backup may receive verified status only when all mandatory checks have passed.

8.1 Metadata and schema

* Manifest reference exists.
* Record identifiers are valid.
* Project identity is correct.
* Source version is recorded.
* Metadata is internally consistent.
* Applicable JSON schemas validate.

8.2 Archive validation

* Archive is readable.
* Archive structure is valid.
* Required files are present.
* Inventory is complete.
* File counts are consistent.
* Directory counts are consistent.
* Backup size is consistent.

8.3 Integrity validation

* Checksum is present.
* Checksum algorithm is supported.
* Calculated checksum matches the trusted reference.
* Archive readability is confirmed.
* Archive structure is confirmed.
* Inventory is verified.
* No tampering is detected.

8.4 Path safety

* Backup storage path is approved.
* Path traversal is rejected.
* Symbolic-link behavior is reviewed.
* External paths are controlled.
* Storage boundaries are enforced.
* Unapproved path escapes are rejected.

8.5 Security validation

* Sensitive-data review passes.
* Secret-exposure review passes.
* Access policy review passes.
* Encryption policy is validated.
* No unauthorized modification is detected.

Any failed mandatory check prevents verified acceptance.

9. Integrity and Checksum Policy

Supported checksum algorithms:

* SHA-256.
* SHA-384.
* SHA-512.

Each verified record must contain the actual checksum and verification result.

The checksum must be calculated from the actual backup artifact.

A checksum mismatch must result in verification failure.

The record must not be manually marked successful to bypass a checksum failure.

A checksum proves consistency against a trusted reference. It does not independently establish authenticity if both the archive and reference can be modified by the same unauthorized actor.

10. Encryption Policy

The verified record must describe the actual encryption state.

Encrypted backups

Required:

* Approved encryption algorithm.
* Non-empty key reference.
* Successful encryption verification.
* Successful authentication verification.
* No exposed key material.

Approved plaintext exceptions

A plaintext backup may be accepted only when the applicable policy explicitly permits it and authorization evidence exists.

Required exception information:

* Approval status.
* Reason.
* Authorization reference.
* Approver.
* Expiry timestamp.

A plaintext exception must not be represented as successful encryption.

The encryption_policy_validated field means the encryption policy was evaluated and satisfied. It does not mean that an unencrypted artifact was encrypted.

Raw encryption keys must never appear in verification records.

11. Security Review

Every verified backup must pass the required security review.

Required security checks:

Check	Acceptance requirement
Path safety	Passed
Symbolic-link review	Passed
External path review	Passed
Sensitive-data review	Passed
Secret exposure	Not detected
Access policy review	Passed
Security review	Passed

The review must identify:

* Review timestamp.
* Reviewer identity.
* Review evidence or reference.
* Relevant findings.

The verified-record schema requires an empty findings array for successful acceptance.

Any unresolved security finding must prevent verified status.

12. Compatibility Assessment

Every verified record must contain a compatibility assessment.

Supported statuses:

* compatible
* compatible_with_migration

Compatible

Use this status when:

* Backup format is compatible.
* Backup schema is compatible.
* No migration is required.

Compatible with migration

Use this status when:

* A migration is necessary.
* Migration requirements are documented.
* A valid migration reference is provided.

Do not use a successful compatibility status when compatibility has not been assessed.

Compatibility with migration does not mean that migration has already been executed successfully.

13. Recovery and Restore Testing

Backup verification and restoration testing are separate controls.

A backup may be verified without having undergone a restore test.

Maintain distinct information for:

* Recovery readiness.
* Restore-test status.
* Restore-test timestamp.
* Last restore result.
* Target environment.
* Restore-test evidence.

Supported restore-test statuses:

Status	Meaning
not_tested	No restore test has been performed.
pending	Restore testing is scheduled or in progress.
passed	Restore test completed successfully.
failed	Restore test failed.
not_applicable	Restore testing is not applicable under the approved policy.

A successful restore test must include a timestamp, successful result, and evidence reference.

Production restoration requires separate authorization.

14. Retention and Legal Hold

Every verified backup must reference an applicable retention policy.

Required information:

* Retention policy ID.
* Retention duration.
* Retention start timestamp.
* Expiration timestamp.
* Legal-hold status.
* Deletion eligibility.
* Deletion authorization.
* Archival status.

Legal-hold requirements:

* A backup under legal hold must not be deletion-eligible.
* Deletion authorization must be false while legal hold is active.
* Expiration does not override a legal hold.
* Legal-hold release must be authorized and auditable.

Verified status does not grant deletion permission.

15. Ownership and Authorization

Every verified record must identify:

* Backup owner.
* Verification operator.
* Verification authority.

Use authorized user or service identities.

Deletion authorization and restore authorization must remain separate from verification authority.

No individual or automated service should receive unrestricted backup, verification, restoration, and deletion privileges without an approved operational justification.

16. Evidence Requirements

Every verified record must contain at least one evidence entry.

Evidence should support the actual verification operation.

Supported evidence categories include:

* Checksum report.
* Archive validation.
* Inventory report.
* Schema validation.
* Security review.
* Encryption validation.
* Compatibility assessment.
* Restore test.
* Access review.
* Audit record.
* Other approved evidence.

Every evidence item must identify:

* Unique evidence ID.
* Evidence type.
* Description.
* Reference.
* Recording timestamp.
* SHA-256 digest.

Evidence references must resolve to protected, accessible records.

A syntactically valid reference does not prove that evidence exists or is authentic. Runtime checks must verify evidence availability and integrity.

Avoid placing confidential evidence payloads directly into public or source-controlled records.

17. Audit and Historical Traceability

Every verified record must contain:

* Verification event ID.
* Manifest reference.
* At least one history reference.
* Immutable record policy declaration.

Verification records should be append-only wherever feasible.

Do not silently overwrite an earlier verification record.

If a backup is reverified, create a new verification record with a new verification ID and a reference to the earlier record where applicable.

A failed re-verification must not be concealed by retaining only an older successful result.

18. Naming Convention

Recommended generated filename:

verified-project-backup_<YYYYMMDDTHHMMSSZ>_<VERIFICATION-ID>.json

Example:

verified-project-backup_20261223T120000Z_MEDORBIT-VERIFIED-VRF001.json

The filename must correspond to the actual verification record.

Do not reuse a verification filename for another operation.

19. Schema Validation

The authoritative schema is:

.medorbits-local-agent/backups/projects/shared/verified/verified-record.schema.json

The schema uses JSON Schema Draft 2020-12.

Validation requirements:

* Correct schema version.
* Correct record type.
* Required fields.
* Correct property types.
* Controlled enumerations.
* Valid timestamps.
* Valid checksum lengths.
* Valid identifier formats.
* Conditional encryption requirements.
* Mandatory evidence.
* Security acceptance conditions.
* Retention and legal-hold conditions.
* Strict additional-property handling.

Run JSON syntax validation:

python -m json.tool \
  .medorbits-local-agent/backups/projects/shared/verified/verified-record.schema.json \
  >/dev/null

Run Draft 2020-12 schema validation:

python - <<‘PY’
import json
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker
path = Path(
    “.medorbits-local-agent/backups/projects/shared/verified/“
    “verified-record.schema.json”
)
schema = json.loads(path.read_text(encoding=“utf-8”))
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(
    schema,
    format_checker=FormatChecker()
)
print(“Verified-record schema is structurally valid.”)
print(“Format checker initialized.”)
PY

The jsonschema Python package must be installed.

20. Runtime Validation Requirements

JSON Schema validation alone cannot prove:

* Checksum correctness.
* Archive authenticity.
* Actual archive readability.
* Inventory completeness.
* Filesystem path containment.
* Symlink safety.
* Encryption effectiveness.
* Key authorization.
* Evidence authenticity.
* Timestamp chronology.
* Source revision authenticity.
* Successful restoration.

These requirements must be enforced by runtime verification services and supported by actual evidence.

21. Storage and Security

Generated verified records should be stored in approved protected storage.

Recommended controls:

* Restrict write permissions.
* Separate verification and deletion permissions.
* Protect verification evidence.
* Keep encryption keys outside backup records.
* Prevent unauthorized modification.
* Preserve audit history.
* Avoid exposing confidential storage metadata.
* Maintain protected copies of critical verification evidence.

Recommended POSIX permissions:

chmod 700 /path/to/verified-directory
chmod 600 /path/to/verified-record.json

These are operational examples, not automatic controls provided by this README.

22. Git and Repository Policy

The source repository may contain:

* This README.
* The verified-record JSON Schema.
* The .gitkeep marker.
* Approved non-sensitive documentation.

Do not commit:

* Confidential verification records.
* Backup archives.
* Database dumps.
* Private evidence payloads.
* Credentials.
* Encryption keys.
* Sensitive storage references.
* Personal or regulated data.

Use repository ignore rules to prevent accidental tracking of generated operational records.

23. Failure Handling

If a mandatory verification check fails:

1. Do not create a successful verified record.
2. Record the failed check.
3. Preserve relevant diagnostic evidence.
4. Mark the verification operation as failed in the applicable history record.
5. Quarantine the backup where appropriate.
6. Notify the responsible operator.
7. Prevent unauthorized restoration.
8. Retry only under an approved procedure.

A failed verification must not be converted into verified status through manual metadata editing.

24. Compliance Checklist

* [ ]	Verification ID is unique.
* [ ]	Backup and manifest references are correct.
* [ ]	Project identity is traceable.
* [ ]	Actual source version is recorded.
* [ ]	Backup artifact metadata is complete.
* [ ]	Inventory is complete.
* [ ]	Checksum verification passed.
* [ ]	Archive readability passed.
* [ ]	Archive structure validation passed.
* [ ]	Path safety review passed.
* [ ]	Encryption policy is satisfied.
* [ ]	Sensitive-data review passed.
* [ ]	No secret exposure was detected.
* [ ]	Compatibility assessment is complete.
* [ ]	Recovery information is recorded.
* [ ]	Retention requirements are recorded.
* [ ]	Legal-hold restrictions are respected.
* [ ]	Ownership and authority are identified.
* [ ]	Evidence references are present.
* [ ]	Audit references are present.
* [ ]	JSON Schema validation passed.
* [ ]	Runtime verification passed.

25. Implementation Boundary

This README defines governance and acceptance requirements.

It does not independently:

* Verify backup archives.
* Calculate checksums.
* Encrypt backup files.
* Manage encryption keys.
* Scan for secrets.
* Verify evidence authenticity.
* Enforce retention.
* Authorize deletion.
* Perform restoration.
* Guarantee disaster recovery.
* Guarantee immutable audit storage.

These capabilities must be implemented in the actual backup, verification, security, and recovery services.

26. Change Control

Changes must be reviewed against:

* Shared backup governance.
* Shared manifest schema.
* Shared history-record schema.
* Project-specific backup policies.
* Backup generation services.
* Verification services.
* Recovery workflows.
* Retention and deletion procedures.

Any schema-breaking change requires a new schema version and an explicit compatibility assessment.

Historical verified records must remain interpretable under the schema version with which they were created.

End of document.