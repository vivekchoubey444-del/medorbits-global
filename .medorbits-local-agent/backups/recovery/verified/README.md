MEDORBITS GLOBAL

Local Agent — Verified Recovery Records

Property	Value
Component	MedOrbits Local Agent
Directory	.medorbits-local-agent/backups/recovery/verified/
Document	README.md
Version	2.0.0
Policy	MO-LOCAL-AGENT-BACKUP-001
Classification	Internal / Confidential
Project version	4.2.0
Format	JSON
Timestamp standard	UTC / ISO 8601

⸻

1. Purpose

This directory stores records of recovery operations that have completed the required verification process.

A recovery operation must not be classified as verified merely because a restore command completed successfully.

Verification requires evidence that the restored content, target state, integrity, and applicable application-level checks meet the approved recovery criteria.

2. Scope

Verified recovery records may cover:

* Configuration restoration.
* Agent state restoration.
* Checkpoint recovery.
* Backup restoration.
* Recovery after interrupted operations.
* Recovery following data integrity failures.
* Approved rollback operations.
* Post-restoration application validation.

Only completed and verified recovery operations qualify for this directory.

3. Record naming convention

Use a unique UTC-based filename:

verified-recovery_<YYYYMMDDTHHMMSSZ>_<unique-id>.json

Example:

verified-recovery_20261223T120000Z_VR-000001.json

Requirements:

* Use UTC timestamps.
* Assign a unique recovery verification identifier.
* Prevent accidental overwriting.
* Use filesystem-safe filenames.
* Do not include confidential information in filenames.

4. Verification requirements

A recovery record may be classified as verified only after the applicable checks pass.

4.1 Source verification

* Confirm the original backup identifier.
* Confirm the backup source is accessible.
* Verify the backup checksum.
* Confirm the backup format.
* Check schema compatibility.
* Confirm that the source is authorized for recovery.

4.2 Restoration verification

* Confirm the intended target.
* Verify that the restoration operation completed.
* Confirm that restored files or state are accessible.
* Check expected file counts and sizes where applicable.
* Verify ownership and permissions.
* Confirm that no unauthorized destination was modified.

4.3 Post-recovery verification

* Run applicable schema validation.
* Check application configuration.
* Verify required state records.
* Run relevant service health checks.
* Confirm that dependent components operate correctly.
* Record failed, skipped, and unavailable checks accurately.

5. Required record information

Each verified recovery record should include:

Field	Description
verification_id	Unique verification identifier
recovery_id	Associated recovery operation
backup_id	Original backup identifier
verified_at	UTC verification timestamp
source_integrity	Source backup integrity result
target_component	Restored component
restoration_status	Actual restoration outcome
validation_status	Post-recovery validation outcome
checks	Individual verification results
verified_by	Authorized service or operator identity
evidence	Approved evidence references
warnings	Non-blocking findings
errors	Verification failures, if any
final_status	Overall verification classification

Never fabricate missing verification evidence.

6. Verification status classification

Use explicit statuses:

* verified: all mandatory verification checks passed.
* partially_verified: some checks passed, but required verification remains incomplete.
* failed: one or more mandatory checks failed.
* inconclusive: insufficient evidence to establish the result.
* not_verified: verification was not performed.

Only verified records belong in this directory.

Other statuses should remain in the appropriate recovery history or failure-recording location.

7. Integrity and evidence protection

* Record the checksum algorithm and verified checksum where applicable.
* Preserve verification timestamps.
* Protect records against unauthorized modification.
* Use append-only or otherwise controlled audit mechanisms where supported.
* Store references to evidence rather than unnecessary copies of sensitive data.
* Never claim checksum validation without checking the actual content.
* Preserve the relationship between the recovery record, manifest, backup, and verification result.

8. Security and privacy

* Apply least-privilege access.
* Restrict write access to authorized recovery services.
* Redact credentials, tokens, private keys, and personal information.
* Do not store complete environment dumps.
* Do not expose private filesystem paths unnecessarily.
* Do not use a verified record as an authorization token.
* Record operator or service identities without exposing authentication secrets.

9. Retention policy

* Retain verified records according to the approved backup and audit retention policy.
* Preserve records subject to legal, security, or incident holds.
* Do not automatically remove records associated with unresolved incidents.
* Maintain traceability when backup artifacts expire.
* Record approved deletion or archival actions.
* Do not silently alter historical verification outcomes.

10. Git repository policy

* Track this README and required directory markers.
* Do not commit generated production verification records.
* Do not commit confidential recovery evidence.
* Keep runtime JSON records excluded from source control.
* Review ignore rules before adding recovery artifacts.

11. Operational responsibilities

Component	Responsibility
Recovery manager	Coordinates restoration
Integrity service	Verifies backup content
Restore manager	Executes authorized restoration
Validation service	Runs post-recovery checks
Health monitor	Checks service availability
Audit service	Records verification evidence
Security service	Enforces access and redaction

12. Verification checklist

* [ ]	Recovery operation completed.
* [ ]	Source backup identified.
* [ ]	Source integrity verified.
* [ ]	Target identity confirmed.
* [ ]	Restoration outcome confirmed.
* [ ]	Mandatory post-recovery checks passed.
* [ ]	Schema compatibility confirmed.
* [ ]	Security and permissions checked.
* [ ]	Evidence references recorded.
* [ ]	Sensitive information redacted.
* [ ]	Final status is verified.
* [ ]	Recovery record is protected.

13. Implementation status

This README defines the storage and verification policy. It does not independently verify backups, execute recovery, validate records, or enforce filesystem permissions.

Those controls must be implemented and tested by the recovery, integrity, validation, and authorization services.

14. Change control

Version 1.0.0

* Initial verified recovery documentation.

Version 2.0.0

* Added explicit verification criteria.
* Defined recovery status classifications.
* Strengthened integrity and evidence requirements.
* Added security, retention, and Git policies.
* Clarified the distinction between restoration and verified recovery.

⸻

MEDORBITS GLOBAL — Local Agent

Policy: MO-LOCAL-AGENT-BACKUP-001
Document version: 2.0.0
Classification: Internal / Confidential