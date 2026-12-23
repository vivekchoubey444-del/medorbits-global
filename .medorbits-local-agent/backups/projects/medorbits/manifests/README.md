MEDORBITS GLOBAL

Local Agent — MedOrbits Project Backup Manifests

Property	Value
Component	MedOrbits Local Agent
Directory	.medorbits-local-agent/backups/projects/medorbits/manifests/
Document	README.md
Version	3.0.0
Project version	4.2.0
Manifest version	3.0.0
Schema standard	JSON Schema Draft 2020-12
Policy	MO-LOCAL-AGENT-BACKUP-001
Classification	Internal / Confidential
Timestamp standard	UTC / ISO 8601
Integrity standard	SHA-256 or stronger

⸻

1. Purpose

This directory manages structured manifests for MedOrbits project backups.

A manifest provides a machine-readable record of the backup identity, source project, resource inventory, storage reference, integrity information, encryption metadata, verification outcome, retention requirements, and recovery references.

Manifests support:

* Backup identification and traceability.
* Project version tracking.
* Resource inventory management.
* Integrity verification.
* Encryption and key-reference tracking.
* Backup validation.
* Recovery planning.
* Retention governance.
* Audit accountability.

A manifest describes a backup operation and its associated artifact. It is not the backup payload and does not independently perform backup or recovery operations.

2. Directory structure

.medorbits-local-agent/
└── backups/
    └── projects/
        └── medorbits/
            └── manifests/
                ├── README.md
                ├── manifest.json
                └── manifest.schema.json

File responsibilities

File	Responsibility
README.md	Manifest governance and operational documentation
manifest.json	Manifest template and reference structure
manifest.schema.json	JSON Schema validation rules

Keep the three essential files in this directory.

Generated backup-specific manifests should use unique filenames and follow the configured runtime storage policy. Do not overwrite the template with production records.

3. Manifest format and standards

The manifest format uses:

* JSON for structured metadata.
* JSON Schema Draft 2020-12 for structural validation.
* UTC timestamps using ISO 8601.
* SHA-256 or a stronger approved checksum algorithm.
* Explicit status values.
* Null values for information that is unknown or not yet populated.

The schema version and manifest version must remain synchronized.

Current manifest version: 3.0.0.

4. Manifest identity

Every generated manifest should have a unique identity.

Required identifiers:

* manifest_id
* backup_id
* source.project_id
* audit.operation_id, where applicable
* execution.attempt_id, where applicable

Identifiers must remain stable after finalization.

Do not reuse identifiers for different backup operations.

The template may contain null identifiers until the backup manager generates actual values.

5. Source project metadata

The source section identifies the MedOrbits project represented by the backup.

It records:

* Application identity.
* Local Agent version.
* Project identifier and name.
* Project version.
* Repository provider and reference.
* Branch and commit information.
* Source type and location.
* Execution environment.
* Platform and architecture.
* Timezone.

Source metadata must reflect the actual backup operation.

Do not assume that the documented project version is the version currently present in the source repository. Capture the actual version at backup time.

6. Backup metadata

The backup section describes the backup artifact.

It includes:

* Backup type.
* Classification.
* Filename and format.
* Media type.
* Compression configuration.
* Compressed and uncompressed sizes.
* File and directory counts.
* Creation and completion timestamps.
* Storage references.
* Resource scope.
* Inventory information.
* Dependency information.

The backup filename must identify the actual stored artifact.

Storage references must not expose credentials, access tokens, or private infrastructure secrets.

7. Resource scope and inventory

The backup.scope section defines the resources included and excluded.

Requirements:

* Use approved relative resource paths.
* Maintain explicit inclusion and exclusion lists.
* Apply configured allowlists and denylists.
* Prevent unauthorized external paths.
* Reject path traversal.
* Reject unauthorized symbolic links.
* Record whether inventory generation completed.
* Record whether sensitive-data scanning was performed.

The backup.inventory section should identify the inventory artifact and its checksum where applicable.

Inventory metadata must accurately represent the backup contents.

8. Integrity management

The integrity section records actual backup integrity information.

Required controls:

* Calculate the checksum from actual backup content.
* Use SHA-256 or a stronger approved algorithm.
* Record checksum scope and encoding.
* Validate archive readability.
* Validate archive structure.
* Reconcile the inventory.
* Verify resource counts and sizes.
* Record verification timestamps and references.
* Detect unexpected modifications.

The checksum must correspond to the declared checksum_scope.

A checksum of the manifest itself must not be confused with a checksum of the backup payload.

A checksum value alone does not prove that the backup is complete, safe, authorized, or restorable.

9. Encryption management

The encryption section records backup encryption information.

Where encryption is enabled, record:

* Encryption algorithm.
* Encryption mode.
* Secure key reference.
* Key version.
* Key storage method.
* Encryption verification outcome.
* Authentication verification outcome.

Security requirements:

* Never embed encryption key material.
* Never store passwords or tokens.
* Keep encryption keys separate from backup artifacts.
* Do not permit silent plaintext fallback.
* Verify authenticated encryption where applicable.
* Record the actual encryption state.

If encryption is disabled, record the actual state and apply the approved unencrypted-backup policy.

An unencrypted backup must not be represented as encrypted or encryption-verified.

10. Verification management

The verification section records the validation outcome.

It covers:

* Schema validation.
* Archive validation.
* Checksum validation.
* Metadata consistency.
* Inventory validation.
* Path safety.
* Encryption validation.
* Compatibility validation.
* Restoration testing.
* Verification evidence.
* Errors and warnings.

Verification statuses

Status	Meaning
not_checked	Verification has not started
in_progress	Verification is running
passed	Mandatory verification checks passed
partial	Some checks passed, but verification is incomplete
failed	Mandatory verification failed
inconclusive	Evidence is insufficient

The top-level manifest status and verification status are separate fields and must be kept consistent by the application.

A manifest may be marked verified only when the required verification conditions have actually passed.

11. Retention management

The retention section defines the backup lifecycle.

It records:

* Retention policy reference.
* Data classification.
* Retention duration.
* Expiration timestamp.
* Legal-hold state.
* Archival status.
* Deletion eligibility.
* Last retention review.

Mandatory requirements:

* Respect legal holds.
* Prevent deletion during active recovery operations.
* Follow approved retention policies.
* Record archival and deletion operations.
* Preserve audit traceability.
* Never treat an expiration timestamp alone as authorization to delete.

When legal_hold is true, deletion_eligible must remain false.

12. Restoration and recovery metadata

The restoration section records recovery-readiness and restoration information.

It includes:

* Restorability assessment.
* Restore-readiness status.
* Previous restore-test timestamps.
* Last restore status.
* Target project and version.
* Compatibility outcome.
* Migration requirements.
* Rollback support.
* Restoration evidence.

The recovery section maintains references to associated recovery operations and recovery records.

A backup marked verified is not automatically proven restorable.

Actual restoration testing must use an approved and isolated target environment where appropriate.

13. Ownership and authorization

The ownership section identifies the creator and approval information.

It records:

* Creator identity.
* Creator type.
* Approver identity.
* Approval status.
* Approval reference.
* Authorization reference.

Authorization must be independently enforced by the backup service.

The presence of an approval reference in a manifest is not sufficient proof of authorization.

14. Audit and execution traceability

The audit section connects the manifest to operational audit records.

Where applicable, record:

* Operation ID.
* Correlation ID.
* Request ID.
* Log reference.
* Audit reference.
* Creation event.
* Verification event.
* Modification event.
* Retention event.
* Restoration event.

The execution section records:

* Start and completion timestamps.
* Duration.
* Exit code.
* Process identifier.
* Host reference.
* Retry count.
* Attempt identifier.
* Failure stage.
* Interruption status.

Never expose sensitive runtime information through public logs or manifest metadata.

15. Error and warning management

Errors and warnings must be structured and traceable.

Each diagnostic should identify:

* Error or warning code.
* Sanitized message.
* Severity.
* Timestamp.
* Evidence or reference.

Do not store:

* Authentication tokens.
* Passwords.
* Private keys.
* Full environment dumps.
* Unredacted confidential configuration values.
* Unnecessary personal information.

A failed backup must retain its actual failure status.

16. Validation requirements

Validate every generated manifest against manifest.schema.json.

JSON syntax validation

python -m json.tool .medorbits-local-agent/backups/projects/medorbits/manifests/manifest.json

Schema and instance validation

pip install jsonschema
import json
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker
directory = Path(
    “.medorbits-local-agent/backups/projects/medorbits/manifests”
)
schema = json.loads(
    (directory / “manifest.schema.json”).read_text(encoding=“utf-8”)
)
manifest = json.loads(
    (directory / “manifest.json”).read_text(encoding=“utf-8”)
)
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(
    schema,
    format_checker=FormatChecker()
)
errors = sorted(
    validator.iter_errors(manifest),
    key=lambda error: list(error.absolute_path)
)
if errors:
    for error in errors:
        location = “.”.join(
            str(part) for part in error.absolute_path
        ) or “<root>”
        print(f”ERROR [{location}]: {error.message}”)
    raise SystemExit(1)
print(“Manifest validation passed.”)

Application-level validation

JSON Schema alone cannot verify:

* Actual backup checksums.
* Filesystem boundaries.
* Archive contents.
* Resource inventory completeness.
* Authorization.
* Encryption key validity.
* Retention enforcement.
* Successful restoration.

These requirements must be enforced by the corresponding runtime services.

17. Versioning and compatibility

Changes to manifest structure require schema version management.

Requirements:

* Keep manifest and schema versions synchronized.
* Review backward compatibility.
* Document renamed or removed fields.
* Provide migration logic where necessary.
* Reject unsupported schema versions.
* Preserve original manifests.
* Do not silently reinterpret historical records.

Breaking changes require a major schema version increment.

18. Security and Git policy

* Track README.md, manifest.json, and manifest.schema.json.
* Keep the template free of production secrets.
* Do not commit production backup payloads.
* Do not commit generated confidential records unless explicitly approved.
* Restrict manifest modification permissions.
* Review changes before merging.
* Preserve audit references.
* Never force-add secret-bearing files.

19. Operational responsibilities

Component	Responsibility
Backup manager	Creates backup operations
Manifest generator	Generates structured manifests
Inventory service	Enumerates approved resources
Schema validator	Validates manifest structure
Integrity service	Calculates and verifies checksums
Encryption service	Manages backup encryption
Authorization service	Enforces access and approval
Retention manager	Applies lifecycle requirements
Recovery manager	Coordinates restoration
Audit service	Maintains operational traceability

20. Verification checklist

* [ ]	Manifest identifier is unique.
* [ ]	Backup identifier is unique.
* [ ]	Source project identity is correct.
* [ ]	Actual project version is recorded.
* [ ]	Backup metadata is complete.
* [ ]	Resource scope is approved.
* [ ]	Inventory matches actual backup content.
* [ ]	Checksum is calculated and verified.
* [ ]	Encryption state is accurately recorded.
* [ ]	Schema validation passes.
* [ ]	Verification status is accurate.
* [ ]	Retention policy is recorded.
* [ ]	Legal-hold restrictions are respected.
* [ ]	Restoration references are traceable.
* [ ]	Audit events are recorded.
* [ ]	Sensitive information is protected.

21. Implementation status

This document defines manifest governance and validation requirements.

It does not independently generate backup manifests, enumerate resources, calculate checksums, encrypt artifacts, validate restoration, or enforce retention.

Those controls must be implemented and tested by the corresponding MedOrbits Local Agent services.

22. Change control

Version 1.0.0

* Initial manifest documentation.

Version 2.0.0

* Added project identity and inventory governance.
* Strengthened integrity and encryption documentation.
* Added verification, retention, and recovery controls.

Version 3.0.0

* Aligned documentation with manifest and schema version 3.0.0.
* Added detailed source and repository metadata requirements.
* Expanded resource inventory and integrity governance.
* Added encryption and recovery-readiness requirements.
* Strengthened audit, retention, and application-level validation.
* Added operational validation commands and responsibilities.

⸻

MEDORBITS GLOBAL — Local Agent

Policy: MO-LOCAL-AGENT-BACKUP-001
Document version: 3.0.0
Manifest version: 3.0.0
Project version: 4.2.0
Classification: Internal / Confidential