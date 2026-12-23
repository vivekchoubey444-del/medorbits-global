Configuration Backup History

Project: MedOrbits Global
Directory: .medorbits-local-agent/backups/configurations/history/
Document Version: 4.0.0
Policy ID: MO-LOCAL-AGENT-CONFIGURATION-HISTORY-001
Project Version: 4.2.0
Schema: configuration-history.schema.json
Schema Draft: JSON Schema Draft 2020-12
Classification: Internal Operational Documentation
Status: Active Governance Specification
Last Updated: 2026-12-23

⸻

1. Purpose

This directory defines the history-management requirements for configuration backup operations performed by the MedOrbits Local Agent.

It provides an auditable record of configuration backup lifecycle events, including:

* Backup planning and execution.
* Configuration backup creation.
* Backup integrity verification.
* Security and encryption checks.
* Metadata updates.
* Archival and retention reviews.
* Configuration restoration.
* Restore testing.
* Recovery failures.
* Quarantine.
* Expiration and deletion authorization.
* Authorized backup deletion.
* Operational failures and cancellation.

History records provide traceability and operational evidence. They do not independently execute backup, verification, recovery or deletion operations.

2. Directory Structure

history/
├── README.md
├── .gitkeep
├── configuration-history.schema.json
└── records/
    └── .gitkeep

The records/ directory is the recommended runtime destination for generated history records when it is created by the operational implementation.

Generated records should be stored in protected operational storage and excluded from source control.

3. File Responsibilities

File or directory	Responsibility
README.md	History governance and operational policy
.gitkeep	Directory marker and policy reminder
configuration-history.schema.json	JSON Schema Draft 2020-12 validation
records/	Runtime-generated configuration history records

The schema is a validation contract. It is not an operational history database or backup storage engine.

4. Record Identity

Every history record must contain:

* history_id: Unique history event identifier.
* backup_id: Identifier of the associated backup.
* manifest_id: Associated manifest identifier, when available.
* previous_history_id: Previous related history record, when available.
* recorded_at: UTC timestamp.
* event_type: Lifecycle event classification.
* status: Event outcome.

Identifiers must remain stable and unique within their applicable scope.

A history record must not be reused for a different backup or operation.

5. Supported Event Types

The schema supports the following events:

Event type	Purpose
configuration_backup_planned	Backup operation planned
configuration_backup_started	Backup operation started
configuration_backup_created	Backup artifact created
configuration_backup_verified	Backup verification succeeded
configuration_backup_verification_failed	Verification failed
configuration_backup_metadata_updated	Backup metadata changed
configuration_backup_archived	Backup archived
configuration_backup_restored	Backup restored
configuration_backup_restore_tested	Restore test completed
configuration_backup_restore_failed	Restore test or operation failed
configuration_backup_retention_reviewed	Retention policy reviewed
configuration_backup_expired	Retention period expired
configuration_backup_deletion_approved	Deletion authorized
configuration_backup_deleted	Backup deleted
configuration_backup_quarantined	Backup isolated for investigation
configuration_backup_recovered	Backup recovered
configuration_backup_recovery_failed	Recovery failed
configuration_backup_operation_failed	General operation failure
configuration_backup_cancelled	Operation cancelled
other	Approved additional event

An event must describe an operation that actually occurred. Do not record a successful event merely because an operation was requested or scheduled.

6. Status Classification

Supported statuses:

* planned
* in_progress
* completed
* verified
* failed
* partial
* quarantined
* archived
* restored
* expired
* deletion_approved
* deleted
* cancelled
* recorded

Status must accurately reflect the event result.

A partial operation must not be represented as completed or verified.

A failed operation must include at least one error entry.

7. Configuration Metadata

Every record must identify the configuration being backed up.

Required configuration information:

* Configuration ID.
* Category.
* Configuration name.
* Relative source path.
* Configuration format.
* Security classification.
* Configuration version.

Optional traceability fields include:

* Source revision.
* Deployment environment.
* Configuration owner.
* Description.
* Related configuration IDs.

Supported configuration categories include application, agent, database, security, environment, deployment, logging, monitoring, network, backup, retention, validation, integration and automation.

Sensitive configuration restrictions

Configuration history must never contain raw secrets.

Prohibited content includes:

* Passwords.
* API keys.
* Access tokens.
* Session secrets.
* Database credentials.
* Private keys.
* Encryption key material.
* Recovery codes.
* Unredacted sensitive environment variables.

Sensitive configuration values must be excluded or securely redacted before backup processing.

The secret-excluded classification does not authorize storing secret values. It indicates that sensitive material is excluded from the record or artifact under an approved policy.

8. Backup Artifact Metadata

Each record must identify the associated backup artifact.

Required fields include:

* Artifact filename.
* Artifact format.
* Artifact size.
* Storage type.
* Storage reference.
* Creation timestamp.
* Completion timestamp.
* Inventory completeness.

Where available, records should also capture:

* File count.
* Directory count.
* Included paths.
* Excluded paths.
* Exclusion reasons.
* Compression method.
* Parent backup ID for incremental or related backups.

Artifact names must be safe basenames. Storage references must not expose credentials or signed access URLs.

9. Integrity and Checksum Policy

Supported checksum algorithms:

* SHA-256.
* SHA-384.
* SHA-512.

Integrity metadata must identify:

* Checksum algorithm.
* Digest.
* Checksum status.
* Whether independent checksum verification passed.
* Artifact readability.
* Manifest consistency.
* Whether tampering was detected.
* Verification timestamp.

The checksum must be calculated from the actual backup artifact.

A checksum must be independently recomputed before a backup is considered verified.

Failure conditions

Verification must fail when:

* The checksum is missing when required.
* The digest does not match the artifact.
* The artifact cannot be read.
* The manifest does not match the artifact.
* Tampering is detected.
* Required inventory information is incomplete.

A schema-valid checksum string does not establish that the checksum is correct.

10. Encryption and Security

Backup encryption must follow the approved security policy.

Supported encryption identifiers include:

* AES-256-GCM.
* AES-128-GCM.
* ChaCha20-Poly1305.
* Other explicitly approved implementations.

Security records must identify:

* Encryption status.
* Encryption algorithm.
* Non-secret key reference.
* Authentication verification.
* Secret scan status.
* Secret exposure status.
* Access-control review.

Raw encryption keys must never appear in records.

Plaintext exception

Unencrypted backups require an explicitly approved plaintext exception containing:

* Approval status.
* Reason.
* Authorization reference.
* Approver.
* Expiration timestamp.

A plaintext exception must not be used to bypass an encryption requirement.

If secret exposure is detected, the backup must not be marked verified. The incident must be handled through the applicable security response procedure.

11. Verification Policy

A successful verification event requires:

1. Manifest validation.
2. Schema validation.
3. Inventory validation.
4. Integrity validation.
5. Security validation.
6. Path-safety validation.
7. Compatibility validation.
8. Successful verification result.
9. Verification timestamp.
10. Responsible verifier or service identity.

Verification must be based on actual checks.

A backup creation event and a verification event must remain distinct.

12. Recovery and Restoration

Recovery metadata must distinguish:

* Recovery readiness.
* Actual restoration.
* Restore testing.
* Restoration authorization.
* Recovery outcome.

A successful restore test must record its timestamp and result.

A failed restoration or restore test must be recorded as a failure and include error information.

A verified backup is not automatically restore-tested.

Restoration must not overwrite existing configuration without explicit authorization and an approved recovery procedure.

Before restoration, verify:

* Target environment.
* Configuration compatibility.
* Backup integrity.
* Encryption and key availability.
* Required permissions.
* Rollback requirements.
* Restoration authorization.

13. Retention and Deletion

Every configuration backup must have an applicable retention policy.

Record:

* Retention policy ID.
* Retention duration.
* Retention start timestamp.
* Expiration timestamp.
* Retention status.
* Legal-hold status.
* Deletion eligibility.
* Deletion authorization.
* Authorized person.
* Deletion timestamp.

Deletion controls

Deletion must be prohibited when:

* A legal hold is active.
* Retention requirements have not been satisfied.
* Authorization is missing.
* The backup is required for an ongoing investigation.
* The deletion target cannot be positively identified.

Deletion approval and actual deletion are separate events.

A deletion-approved record does not prove that the artifact was deleted.

14. Actor and Authorization

Each history record must identify the actor responsible for the operation.

Supported actor types:

* user
* administrator
* service
* system
* automation
* unknown

Authorization status must be explicit.

Privileged operations, especially restoration and deletion, must require the applicable authorization.

Do not infer authorization from the existence of an authenticated session alone.

15. Audit Integrity

History records should be append-only.

Audit metadata includes:

* Event ID.
* Correlation ID.
* Event source.
* Immutable-record indicator.
* Previous record hash.
* Current record hash.
* History reference.

Where hash chaining is implemented, the record hash must be calculated from a canonical serialization of the record, with the hash field excluded from its own calculation.

The implementation must define canonicalization, hash algorithm and chain-validation behavior.

Do not claim tamper-proof storage merely because a record contains a hash.

16. Evidence Management

Evidence may include:

* Checksum reports.
* Schema-validation reports.
* Security scan results.
* Encryption reports.
* Inventory reports.
* Restore-test reports.
* Authorization records.
* Audit logs.
* Operation logs.

Each evidence entry must identify:

* Evidence ID.
* Evidence type.
* Description.
* Reference.
* Recorded timestamp.
* SHA-256 digest.

Evidence references must point to protected operational evidence.

Do not embed secret-bearing logs or confidential configuration contents into history records.

17. Naming Convention

Use unique IDs and UTC timestamps.

Recommended filename:

configuration-history_<YYYYMMDDTHHMMSSZ>_<HISTORY-ID>.json

Example:

configuration-history_20261223T120000Z_CFGHIST-000001.json

The example is illustrative only.

Never overwrite an existing history record to reuse its filename.

18. JSON Schema Validation

Validate every generated record against:

configuration-history.schema.json

The schema uses JSON Schema Draft 2020-12.

Validation must check:

* JSON syntax.
* Required fields.
* Data types.
* Allowed event types.
* Allowed status values.
* Conditional event requirements.
* Checksum format.
* Timestamp format.
* Configuration path format.
* Retention and deletion conditions.
* Encryption requirements.
* Metadata consistency.

Example validation using AJV

Install AJV if it is not already available:

npm install —save-dev ajv ajv-formats

Example validation script:

import fs from ‘node:fs’;
import Ajv2020 from ‘ajv/dist/2020.js’;
import addFormats from ‘ajv-formats’;
const schemaPath =
  ‘.medorbits-local-agent/backups/configurations/history/configuration-history.schema.json’;
const recordPath = process.argv[2];
if (!recordPath) {
  console.error(‘Usage: node validate-configuration-history.js <record.json>’);
  process.exit(2);
}
const schema = JSON.parse(fs.readFileSync(schemaPath, ‘utf8’));
const record = JSON.parse(fs.readFileSync(recordPath, ‘utf8’));
const ajv = new Ajv2020({
  allErrors: true,
  strict: true
});
addFormats(ajv);
const validate = ajv.compile(schema);
const valid = validate(record);
if (!valid) {
  console.error(‘Configuration history validation failed.’);
  for (const error of validate.errors ?? []) {
    console.error(
      `${error.instancePath || ‘/‘}: ${error.message}`
    );
  }
  process.exit(1);
}
console.log(‘Configuration history record is valid.’);

Schema validation does not independently verify the actual backup artifact, checksum, authorization, encryption or evidence authenticity.

19. Storage and Filesystem Security

Runtime history records must be stored in access-controlled storage.

Recommended POSIX permissions:

chmod 700 .medorbits-local-agent/backups/configurations/history
chmod 700 .medorbits-local-agent/backups/configurations/history/records
chmod 600 .medorbits-local-agent/backups/configurations/history/records/*.json

Apply equivalent access restrictions on Windows.

Runtime implementations must:

* Reject path traversal.
* Resolve paths against an approved storage root.
* Reject unsafe symbolic links.
* Prevent unauthorized overwrites.
* Use atomic writes.
* Protect against concurrent record creation.
* Avoid leaking sensitive data in error messages.
* Protect history records from unauthorized modification.

20. Git and Repository Policy

The repository may track:

* README.md
* .gitkeep
* configuration-history.schema.json

The repository must not track operational history records containing private configuration metadata or sensitive operational evidence.

Recommended ignore rules:

# Configuration backup history records
.medorbits-local-agent/backups/configurations/history/records/**
!.medorbits-local-agent/backups/configurations/history/records/.gitkeep
# Generated configuration history files
configuration-history_*.json

Review ignore-rule scope before applying it to shared or differently managed directories.

21. Failure Handling

The history system must record failures for:

* Configuration source unavailable.
* Backup creation failure.
* Incomplete inventory.
* Checksum mismatch.
* Encryption failure.
* Secret exposure.
* Schema validation failure.
* Storage permission failure.
* Storage capacity exhaustion.
* Restore failure.
* Authorization failure.
* Retention-policy violation.
* Deletion failure.

Failure records must contain a safe error code, description, severity and timestamp.

Error messages must not include raw secrets or credentials.

22. Operational Compliance Checklist

Before accepting a history record:

* [ ]	Unique history ID assigned.
* [ ]	Backup ID correctly referenced.
* [ ]	Configuration identity recorded.
* [ ]	Event type accurately describes the operation.
* [ ]	Status matches the actual result.
* [ ]	UTC timestamps are valid.
* [ ]	Backup artifact metadata is accurate.
* [ ]	Checksum information is recorded where applicable.
* [ ]	Security and encryption state is accurate.
* [ ]	No raw secrets are included.
* [ ]	Verification state is supported by actual checks.
* [ ]	Recovery and restore-test states are distinguished.
* [ ]	Retention and legal-hold conditions are satisfied.
* [ ]	Actor and authorization information is recorded.
* [ ]	Audit references are traceable.
* [ ]	Evidence references are protected.
* [ ]	JSON Schema validation succeeds.
* [ ]	Record is stored in protected operational storage.

23. Implementation Boundary

This README and its associated JSON Schema define the history data contract and governance requirements.

They do not implement:

* Automatic backup execution.
* History database management.
* Cryptographic hash chaining.
* Encryption or decryption.
* Secret scanning.
* Backup restoration.
* Retention scheduling.
* Deletion authorization.
* Filesystem access enforcement.
* Audit storage immutability.

These capabilities must be implemented in the appropriate local-agent services and tested independently.

24. Change Control

Changes to this directory must:

1. Preserve existing history-record compatibility where possible.
2. Update the schema version when the data contract changes.
3. Update this README when operational requirements change.
4. Document migration requirements for existing records.
5. Preserve audit traceability.
6. Avoid weakening encryption and deletion controls.
7. Maintain compatibility with the configuration backup manifest.
8. Review any changes to the local-agent runtime before deployment.

End of Document