Shared Project Backup Manifests

File: .medorbits-local-agent/backups/projects/shared/manifests/README.md
Document Version: 3.0.0
Policy ID: MO-LOCAL-AGENT-BACKUP-MANIFEST-001
Project: MedOrbits Global
Project ID: medorbits
Project Version: 4.2.0
Schema Standard: JSON Schema Draft 2020-12
Status: Governance specification

⸻

1. Purpose

This directory defines the shared manifest governance requirements for backups created by the MedOrbits Local Agent.

A backup manifest is a structured metadata record describing an individual backup operation and its resulting backup artifact.

It provides a consistent way to identify, classify, locate, validate, and manage backups across supported projects.

A manifest must describe the actual backup and must not claim that an operation succeeded unless its outcome has been established.

2. Directory Structure

Expected directory structure:

.medorbits-local-agent/backups/projects/shared/
├── README.md
├── .gitkeep
└── manifests/
    ├── README.md
    ├── manifest.schema.json
    └── manifest.json

Responsibilities:

File	Responsibility
README.md	Shared manifest governance and operational requirements.
manifest.schema.json	JSON Schema definition for manifest validation.
manifest.json	Approved template or example manifest, not an automatically generated operational record.

If a project requires a different manifest schema, it must document its schema version and compatibility with shared requirements.

3. Manifest Design Principles

Every manifest must follow these principles:

1. One manifest describes one identifiable backup artifact or backup operation.
2. Manifest identifiers must be unique.
3. Backup identifiers must remain stable.
4. Timestamps must use UTC and an unambiguous format.
5. Source-project information must be traceable.
6. Backup scope must be explicit.
7. Integrity information must be evidence-based.
8. Encryption status must reflect actual implementation.
9. Verification status must not be inferred from backup creation.
10. Sensitive information must not be embedded in metadata.
11. Operational records must be protected against unauthorized modification.
12. Schema versions must be explicitly declared.

4. Manifest Identity

Each manifest must include:

* schema_version
* record_type
* manifest_id
* backup_id
* status
* created_at
* updated_at

Recommended values:

{
  “schema_version”: “3.0.0”,
  “record_type”: “backup_manifest”,
  “manifest_id”: “unique-manifest-id”,
  “backup_id”: “unique-backup-id”,
  “status”: “created”,
  “created_at”: “2026-12-23T12:00:00Z”,
  “updated_at”: “2026-12-23T12:00:00Z”
}

These values are illustrative. Runtime records must use actual identifiers and timestamps.

A manifest ID must not be reused for another backup.

5. Backup Status

A manifest should use a controlled status vocabulary.

Recommended statuses:

Status	Meaning
planned	Backup operation has been defined but not started.
in_progress	Backup creation is running.
created	Backup artifact has been created.
verified	Required verification checks have passed.
failed	Backup operation failed.
partial	Backup completed with documented omissions or failures.
quarantined	Backup is isolated pending investigation.
archived	Backup has been moved to approved archival storage.
expired	Retention period has elapsed.
deleted	Authorized deletion has been completed.

A schema may define a narrower lifecycle, but status transitions must be documented.

A backup must not be marked verified solely because the archive was created successfully.

6. Source Project Information

Every manifest must identify the source project.

Recommended source fields:

* Project ID.
* Project name.
* Actual project version.
* Repository URL or repository identifier, where applicable.
* Source branch, where applicable.
* Source commit or revision identifier, where applicable.
* Source environment.
* Backup tool name.
* Backup tool version.

Example:

{
  “source”: {
    “project_id”: “medorbits”,
    “project_name”: “MedOrbits Global”,
    “project_version”: “4.2.0”,
    “repository”: “https://github.com/organization/repository”,
    “revision”: null,
    “branch”: null,
    “environment”: “production”
  }
}

The repository and revision values must be replaced with verified source information.

Do not place repository credentials, access tokens, or private keys in source metadata.

7. Backup Classification

The manifest must identify the backup type and classification.

Recommended classifications:

* full
* incremental
* differential
* application
* database
* configuration
* documents
* release
* recovery

The classification must accurately represent the contents.

For incremental and differential backups, the manifest should identify the required parent or base backup.

A dependency must not be treated as optional if the backup cannot be restored without it.

8. Backup Artifact Information

The manifest must describe the actual artifact.

Recommended fields:

* Artifact filename.
* Relative storage path or approved storage reference.
* Archive format.
* Compression method.
* Backup size.
* File count.
* Directory count.
* Creation timestamp.
* Completion timestamp.
* Storage location type.
* Inventory completeness.

Storage paths must be validated at runtime.

Do not accept arbitrary absolute paths, traversal sequences, unapproved remote locations, or symbolic-link escapes.

Do not expose internal storage credentials in the manifest.

9. Scope and Inventory

The manifest must document backup scope.

Recommended inventory information:

* Included paths.
* Excluded paths.
* Included components.
* Excluded components.
* File count.
* Directory count.
* Total size.
* Inventory generation timestamp.
* Inventory completeness status.

Inventory completeness must be based on an actual comparison with the resulting archive.

An empty exclusion list does not automatically prove that every required project file was included.

Project-specific policies must define which files and directories are essential for recovery.

10. Integrity Information

Integrity metadata should include:

* Checksum algorithm.
* Expected checksum.
* Verification result.
* Verification timestamp.
* Verification method.
* Verifier identity.

Supported algorithms should include:

* SHA-256.
* SHA-384.
* SHA-512.

Example:

{
  “integrity”: {
    “algorithm”: “sha256”,
    “checksum”: “actual-calculated-checksum”,
    “checksum_verified”: false,
    “tampering_detected”: false
  }
}

The example is illustrative. A checksum placeholder is not a valid operational checksum.

The calculated checksum must be compared with a trusted reference.

A checksum mismatch must prevent successful integrity acceptance.

11. Encryption Metadata

Encryption metadata must represent the actual protection applied to the backup.

Recommended fields:

* Whether encryption is enabled.
* Encryption algorithm.
* Key reference.
* Encryption verification status.
* Authentication verification status.
* Key-management reference.
* Plaintext exception authorization, where applicable.

Requirements:

* Never store raw encryption keys in a manifest.
* Never expose key-management credentials.
* Do not report encryption as successful when encryption was not performed.
* Do not allow silent plaintext fallback.
* Record approved plaintext exceptions separately.
* Keep encryption verification distinct from general policy validation.

A manifest that records encrypted: false must not imply that encryption verification succeeded.

12. Verification Metadata

Verification information should identify the checks performed and their outcomes.

Recommended checks:

* Schema validation.
* Archive readability.
* Archive structure.
* Checksum verification.
* Metadata consistency.
* Inventory completeness.
* File count consistency.
* Size consistency.
* Path safety.
* Encryption-policy compliance.
* Sensitive-data review.
* Tampering checks.

Verification records should include:

* Verification status.
* Verification timestamp.
* Verifier identity.
* Verification method.
* Duration.
* Evidence references.
* Errors and warnings.

A failed mandatory check must prevent verified acceptance.

13. Retention Metadata

Retention metadata should identify:

* Retention policy.
* Retention start date.
* Expiration date.
* Archive status.
* Legal-hold status.
* Deletion eligibility.
* Review date.
* Deletion authorization reference.

Retention must be evaluated against applicable legal, contractual, operational, and project requirements.

Expiration alone does not authorize deletion.

14. Restoration Metadata

Restoration information should distinguish readiness from completed recovery.

Recommended fields:

* Recovery readiness.
* Restore-test status.
* Restore-test timestamp.
* Target environment.
* Recovery operator.
* Restoration outcome.
* Evidence reference.

A verified backup is not automatically a restore-tested backup.

Production restoration must require appropriate authorization.

15. Ownership and Audit Metadata

Manifests should identify the responsible project or operational owner.

Audit metadata should record:

* Creation actor.
* Last modification actor.
* Creation timestamp.
* Modification timestamp.
* Operation identifier.
* Related history record references.
* Evidence references.

Use stable service identities where backup operations are automated.

Avoid recording unnecessary personal information.

16. JSON Schema Validation

Manifest schemas must use JSON Schema Draft 2020-12.

Recommended validation requirements:

* Valid JSON syntax.
* Correct $schema declaration.
* Correct schema version.
* Correct record type.
* Required properties.
* Correct property types.
* Controlled enumerations.
* Timestamp format validation.
* Identifier validation.
* Conditional status requirements.
* Strict additional-property handling.

Example validation:

python -m json.tool \
  .medorbits-local-agent/backups/projects/shared/manifests/manifest.schema.json \
  >/dev/null
python -m json.tool \
  .medorbits-local-agent/backups/projects/shared/manifests/manifest.json \
  >/dev/null

For Draft 2020-12 schema validation, use an appropriate validator:

import json
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker
schema_path = Path(
    “.medorbits-local-agent/backups/projects/shared/manifests/“
    “manifest.schema.json”
)
instance_path = Path(
    “.medorbits-local-agent/backups/projects/shared/manifests/“
    “manifest.json”
)
schema = json.loads(schema_path.read_text(encoding=“utf-8”))
instance = json.loads(instance_path.read_text(encoding=“utf-8”))
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(
    schema,
    format_checker=FormatChecker(),
)
errors = sorted(
    validator.iter_errors(instance),
    key=lambda error: list(error.absolute_path),
)
for error in errors:
    print(
        f”{‘/‘.join(map(str, error.absolute_path)) or ‘<root>’}: “
        f”{error.message}”
    )
if errors:
    raise SystemExit(1)
print(“Manifest validation passed.”)

This example assumes the jsonschema Python package is installed.

If the instance references a schema through a relative $schema URI, the validator must resolve that URI correctly or load the schema explicitly.

17. Runtime Validation Requirements

JSON Schema validation is necessary but insufficient.

The backup service must additionally verify:

* The referenced artifact exists.
* The artifact is inside an approved storage boundary.
* The archive is readable.
* The checksum matches the trusted reference.
* Inventory values match the actual archive.
* Encryption claims match the actual encryption process.
* Referenced source revisions are valid.
* Related manifest and history identifiers exist where required.
* Retention rules are consistent.
* Restore operations are authorized.

Cross-field rules, filesystem safety, checksum correctness, and actual recovery success require runtime enforcement.

18. Manifest Storage and Protection

Generated operational manifests should be stored with the backup or in an approved metadata repository.

Recommended controls:

* Restrict write access.
* Protect against unauthorized modification.
* Preserve historical records.
* Maintain secure copies of critical metadata.
* Avoid storing secrets in metadata.
* Apply appropriate encryption where sensitive metadata requires it.
* Maintain access and modification audit trails.

A generated manifest must not be silently overwritten to conceal an earlier operation failure.

Corrections should be traceable.

19. Naming Convention

Recommended generated filename:

medorbits-backup-manifest_<YYYYMMDDTHHMMSSZ>_<BACKUP-ID>.json

Example:

medorbits-backup-manifest_20261223T120000Z_MEDORBIT-BKP001.json

Use the actual project ID for other projects.

The filename timestamp must be consistent with the recorded backup operation.

Do not reuse a generated manifest filename for a different backup.

20. Git and Repository Policy

The shared manifest directory should contain approved schema definitions, documentation, and non-sensitive templates only.

Generated operational manifests may contain sensitive infrastructure and storage metadata and should normally remain outside version control.

Do not commit:

* Private backup locations.
* Credentials.
* Encryption keys.
* Database connection details.
* Sensitive inventory information.
* Confidential evidence.
* Generated private backup records.

Repository ignore rules must be reviewed to prevent accidental inclusion.

21. Failure Handling

When manifest generation or validation fails:

1. Record the failure.
2. Preserve diagnostic information.
3. Do not mark the backup verified.
4. Do not silently substitute missing values.
5. Do not overwrite an existing valid manifest without authorization.
6. Quarantine inconsistent artifacts where appropriate.
7. Notify the responsible operator.
8. Retry only under an approved retry policy.

A partial manifest must be explicitly identified as partial or incomplete.

22. Compliance Checklist

* [ ]	Manifest identity is unique.
* [ ]	Schema version is declared.
* [ ]	Project identity is correct.
* [ ]	Actual source version is recorded.
* [ ]	Backup classification is accurate.
* [ ]	Artifact metadata is complete.
* [ ]	Scope and inventory are documented.
* [ ]	Checksum information is recorded.
* [ ]	Encryption status is truthful.
* [ ]	Verification checks are recorded.
* [ ]	Retention requirements are defined.
* [ ]	Recovery information is documented.
* [ ]	Ownership and audit information are traceable.
* [ ]	Sensitive information is excluded.
* [ ]	Schema validation succeeds.
* [ ]	Runtime validation is implemented.

23. Implementation Boundary

This README defines shared manifest requirements.

It does not itself:

* Generate backup manifests.
* Create backup archives.
* Calculate checksums.
* Encrypt backup artifacts.
* Verify backup contents.
* Enforce storage permissions.
* Enforce retention.
* Authorize deletion.
* Perform recovery.
* Guarantee schema compatibility.
* Guarantee backup authenticity.

These responsibilities belong to the backup implementation and its supporting validation and security controls.

24. Change Control

Changes to the shared manifest specification must be reviewed against:

* Parent shared backup governance.
* Project-specific manifest policies.
* Existing manifest schemas.
* Backup creation services.
* Verification services.
* History and verified-record formats.
* Recovery and retention workflows.

Schema changes must be versioned and tested against representative valid and invalid manifest records.

Breaking changes must not silently invalidate existing operational records.

End of document.