MEDORBITS GLOBAL

Local Agent — Recovery Manifests

Property	Value
Component	MedOrbits Local Agent
Directory	.medorbits-local-agent/backups/recovery/manifests/
Document	README.md
Version	2.0.0
Policy	MO-LOCAL-AGENT-BACKUP-001
Classification	Internal / Confidential
Project version	4.2.0
Format	JSON
Timestamp standard	UTC / ISO 8601
Schema standard	JSON Schema Draft 2020-12

⸻

1. Purpose

This directory maintains manifests associated with approved recovery operations.

A recovery manifest describes the recovery source, backup identity, integrity information, target mapping, compatibility requirements, validation results, and restoration status.

It provides structured traceability between backup artifacts and recovery operations.

A manifest is metadata. It is not the backup itself and does not independently perform restoration.

2. Manifest scope

Recovery manifests may describe:

* Configuration backup recovery.
* Application state recovery.
* Checkpoint restoration.
* Backup integrity verification.
* Recovery source selection.
* Restoration target mapping.
* Recovery validation.
* Rollback information.
* Recovery completion or failure.

Only manifests required by actual recovery operations should be generated.

3. Manifest naming convention

Use a unique, UTC-based filename:

recovery-manifest_<YYYYMMDDTHHMMSSZ>_<unique-id>.json

Example:

recovery-manifest_20261223T120000Z_RM-000001.json

Requirements:

* Use UTC timestamps.
* Assign unique manifest identifiers.
* Use filesystem-safe filenames.
* Prevent accidental overwriting.
* Do not include secrets or personal information in filenames.
* Preserve finalized manifest identity.

4. Mandatory manifest metadata

Where applicable, a recovery manifest should contain:

Field	Purpose
manifest_id	Unique manifest identifier
manifest_version	Manifest format version
created_at	UTC creation timestamp
recovery_id	Associated recovery operation
backup_id	Selected backup identifier
source	Recovery source information
target	Intended restoration target
integrity	Backup checksum information
compatibility	Version and schema compatibility
authorization	Recovery authorization outcome
validation	Pre- and post-recovery validation
status	Actual manifest/recovery status
metadata	Approved non-sensitive metadata

Do not fabricate unavailable values. Use explicit unknown or unavailable states according to the applicable schema.

5. Source and target identification

The manifest must identify the intended recovery source and target accurately.

Source metadata should identify:

* Backup identifier.
* Backup category.
* Original configuration or state identity.
* Source schema version.
* Backup creation timestamp.
* Storage location reference.
* Integrity metadata.

Target metadata should identify:

* Target component.
* Approved destination reference.
* Expected format.
* Compatibility requirements.
* Existing-state handling policy.

Do not store unrestricted filesystem paths or confidential storage details unless explicitly approved.

6. Integrity requirements

Where configured, manifests must record:

* Checksum algorithm.
* Expected checksum.
* Actual verification result.
* Verification timestamp.
* Source integrity status.
* Backup size.
* Backup format.

SHA-256 or a stronger approved algorithm should be used.

A manifest must not claim that a backup is verified merely because a checksum value exists.

Checksum verification must be performed against the actual backup content.

7. Compatibility requirements

Before restoration:

* Confirm the backup format.
* Identify the original schema version.
* Check target compatibility.
* Verify required migration availability.
* Check configuration or state dependencies.
* Reject unsupported recovery sources.
* Record compatibility failures.

A newer Local Agent version must not silently reinterpret older backup data.

8. Authorization and security

Recovery manifests must be protected because they describe sensitive backup and restoration operations.

Mandatory requirements:

* Record the actual authorization outcome.
* Restrict manifest access to authorized processes.
* Apply least-privilege filesystem permissions.
* Redact credentials and sensitive values.
* Do not embed authentication tokens or private keys.
* Prevent unauthorized manifest modification.
* Reject unsafe paths and unauthorized symbolic links.
* Do not treat manifest metadata as proof of authorization.

The recovery engine must independently enforce authorization before performing restoration.

9. Manifest validation

Before accepting a manifest:

1. Validate JSON syntax.
2. Validate the applicable manifest schema.
3. Confirm required identifiers.
4. Check timestamp formats.
5. Verify source and target references.
6. Validate integrity metadata.
7. Check compatibility information.
8. Confirm authorization metadata.
9. Verify consistency with the associated recovery record.

Manifest validation and backup integrity verification are separate operations.

10. Lifecycle and retention

* Create manifests as part of authorized recovery workflows.
* Preserve finalized manifests for the configured retention period.
* Do not silently rewrite finalized recovery records.
* Record manifest updates where updates are permitted.
* Preserve manifests subject to audit or incident holds.
* Remove expired manifests only through approved retention procedures.
* Do not delete manifests while recovery operations are active.
* Keep recovery manifests distinguishable from backup manifests.

11. Git repository policy

* Track this README and approved directory markers.
* Do not commit generated runtime manifests.
* Do not commit confidential backup metadata.
* Do not commit production paths, secrets, or private recovery information.
* Keep generated manifest artifacts outside source-controlled documentation.
* Review ignore rules to ensure runtime artifacts remain excluded.

12. Operational responsibilities

Component	Responsibility
Recovery manager	Coordinates recovery workflows
Manifest generator	Creates structured recovery manifests
Schema validator	Validates manifest structure
Backup manager	Identifies backup sources
Integrity service	Verifies source content
Authorization service	Enforces recovery permissions
Restore manager	Executes approved restoration
Audit service	Records recovery lifecycle events

This document defines policy and does not implement these services.

13. Verification checklist

* [ ]	Manifest identifier is unique.
* [ ]	Recovery operation is identified.
* [ ]	Backup source is identified.
* [ ]	Target mapping is valid.
* [ ]	Schema validation passed.
* [ ]	Timestamp information is valid.
* [ ]	Checksum verification is accurately represented.
* [ ]	Compatibility is checked.
* [ ]	Authorization is independently enforced.
* [ ]	Sensitive metadata is protected.
* [ ]	Recovery outcome is traceable.
* [ ]	Retention requirements are applied.

14. Change control

Version 1.0.0

* Initial recovery manifest documentation.

Version 2.0.0

* Added manifest identity and lifecycle governance.
* Strengthened source and target traceability.
* Added integrity and compatibility requirements.
* Added authorization and validation controls.
* Defined retention and Git repository policies.

⸻

MEDORBITS GLOBAL — Local Agent

Policy: MO-LOCAL-AGENT-BACKUP-001
Document version: 2.0.0
Classification: Internal / Confidential