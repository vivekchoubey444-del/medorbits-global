Configuration Backup Templates

Project: MedOrbits Global
Directory: .medorbits-local-agent/backups/configurations/templates/
Document Version: 4.0.0
Policy ID: MO-LOCAL-AGENT-CONFIGURATION-TEMPLATE-001
Project Version: 4.2.0
Schema Standard: JSON Schema Draft 2020-12
Classification: Internal Operational Documentation
Status: Active Governance Specification
Last Updated: 2026-12-23

⸻

1. Purpose

This directory contains reusable templates for defining configuration backup operations within the MedOrbits Local Agent.

Templates standardize:

* Configuration identification.
* Backup classification.
* Source-path selection.
* Inclusion and exclusion rules.
* Secret exclusion and redaction.
* Backup artifact naming.
* Storage requirements.
* Encryption requirements.
* Checksum requirements.
* Verification procedures.
* Retention policies.
* Recovery requirements.
* Ownership and authorization.
* Operational metadata.

Templates are definitions, not completed backup records.

No template in this directory independently authorizes backup execution, restoration, overwrite or deletion.

2. Directory Structure

templates/
├── README.md
├── .gitkeep
├── configuration-backup.template.json
└── configuration-backup-template.schema.json

3. File Responsibilities

File	Responsibility
README.md	Template governance and usage instructions
.gitkeep	Directory marker and policy reference
configuration-backup.template.json	Reusable configuration backup template
configuration-backup-template.schema.json	JSON Schema validation contract

The JSON template must be validated against its corresponding schema before it is used as a template definition.

4. Template Identity

Every template must contain:

* Unique template_id.
* template_version.
* schema_version.
* template_type.
* status.
* Project identity.
* Configuration definition.
* Backup definition.
* Security requirements.
* Verification requirements.
* Retention requirements.
* Recovery requirements.
* Ownership information.
* Metadata.

Templates must use stable identifiers.

Recommended identifier convention:

MEDORBITS-CONFIG-BACKUP-001

Template identifiers must not be reused for unrelated configuration backup definitions.

5. Template Lifecycle

Supported template statuses:

* draft
* approved
* deprecated
* archived

Draft

A newly created or modified template awaiting review.

Draft templates must not be treated as approved operational definitions.

Approved

A reviewed template authorized for use under the applicable operational policy.

Approval must identify the approver and authorization reference.

Deprecated

A template no longer recommended for new operations.

Existing operational records must remain traceable to the template version originally used.

Archived

A template retained for historical or audit purposes.

Archived templates must not be used for new backup operations unless explicitly reauthorized.

6. Configuration Categories

Supported configuration categories include:

* application
* agent
* database
* security
* environment
* deployment
* logging
* monitoring
* network
* backup
* retention
* validation
* integration
* automation
* other

Each template must identify the configuration category and approved source paths.

Configuration definitions should include:

* Configuration ID.
* Name.
* Description.
* Format.
* Classification.
* Source paths.
* Include patterns.
* Exclude patterns.
* Secret-handling requirements.
* Configuration version.
* Dependencies.

7. Configuration Source Paths

All source paths must be relative to an explicitly approved source root.

Absolute paths and path traversal are prohibited.

Templates must not include unrestricted filesystem paths.

Runtime implementations must:

1. Resolve paths against the approved source root.
2. Reject path traversal.
3. Reject unsafe symbolic links.
4. Verify actual filesystem targets.
5. Prevent access outside the approved root.
6. Validate file types and permissions.

Schema path validation is supplementary. Runtime path validation is mandatory.

8. Inclusion and Exclusion Rules

Templates must explicitly define the configuration files and directories included in a backup.

Typical inclusion patterns may cover:

* JSON configuration.
* YAML configuration.
* TOML configuration.
* INI configuration.
* Redacted environment templates.
* Approved application settings.

Typical exclusion patterns should cover:

* Private keys.
* Credential files.
* Secret files.
* Runtime logs.
* Temporary files.
* Cache directories.
* Dependency directories.
* Version-control metadata.
* User-uploaded documents.
* Existing backup artifacts.

Exclusion patterns must be reviewed for effectiveness.

A broad inclusion pattern must never override mandatory secret exclusions.

9. Secret Handling

Mandatory security restriction

Configuration backup templates must not authorize storage of raw secrets.

Prohibited content includes:

* Passwords.
* API keys.
* Access tokens.
* Refresh tokens.
* Database credentials.
* Session secrets.
* Private keys.
* TLS private keys.
* Encryption keys.
* Recovery codes.
* Unredacted sensitive environment variables.

Secret handling requirements

Every template must enforce:

* secrets_allowed: false
* secret_scan_required: true
* private_key_exclusion: true
* credential_exclusion: true

Redaction must be applied where configuration metadata or non-secret configuration representations could expose sensitive values.

Secret-manager references may be used only as non-secret identifiers.

Never place actual secret values in template placeholders.

10. Backup Definition

The backup section defines the expected backup operation.

It must identify:

* Backup type.
* Backup classification.
* Artifact format.
* Filename pattern.
* Storage type.
* Storage reference placeholder.
* Backup scope.
* Inventory requirements.
* Overwrite policy.
* Automatic execution policy.
* Compression settings.
* Artifact-size limits.
* File-count limits.

Supported backup types include:

* full
* incremental
* differential
* snapshot
* export
* manual
* other

Overwrite policy

Templates must prohibit overwriting existing backup artifacts.

Every generated backup must use a unique filename and backup ID.

An existing artifact must not be replaced without a separately authorized lifecycle procedure.

11. Backup Inventory

Every operational backup must produce an inventory.

Inventory information should include:

* Included files.
* Included directories.
* Excluded files.
* Excluded directories.
* Exclusion reasons.
* File counts.
* Directory counts.
* Artifact size.
* Source configuration identifiers.

An incomplete inventory must prevent acceptance as a fully verified backup.

12. Integrity Requirements

Templates must require checksum verification.

Supported algorithms:

* SHA-256.
* SHA-384.
* SHA-512.

The default template uses SHA-256.

Requirements:

1. Calculate a checksum after backup creation.
2. Store the checksum in the operational manifest.
3. Recalculate the checksum independently.
4. Compare the recorded and calculated values.
5. Verify integrity before restoration.
6. Fail verification when a mismatch occurs.

A checksum field in a template does not represent an actual checksum.

13. Encryption Requirements

Encryption requirements must be explicit.

Approved algorithm identifiers may include:

* AES-256-GCM.
* AES-128-GCM.
* ChaCha20-Poly1305.
* Other approved authenticated encryption.

Encryption keys must be managed independently through an approved key-management system.

Templates must never contain:

* Raw encryption keys.
* Private key material.
* Secret-manager credentials.
* Key recovery secrets.

Plaintext fallback

Plaintext fallback is prohibited.

If encryption is not required for a specific approved configuration class, the exception must be documented and authorized under the applicable security policy.

The template must not silently downgrade encryption.

14. Verification Requirements

Every template must define the checks required before a backup is accepted.

Mandatory verification areas:

* Schema validation.
* Inventory validation.
* Integrity validation.
* Security validation.
* Path-safety validation.
* Compatibility validation.

Additional checks should include:

* Artifact existence.
* Artifact readability.
* Manifest validity.
* Checksum validity.
* Encryption validity.
* Authentication validity.
* Secret-scan success.
* Restore-test success, when required.

A backup must not be marked verified solely because the backup command completed successfully.

15. Retention Requirements

Templates must specify a retention policy.

Retention settings should include:

* Policy ID.
* Retention duration.
* Archival threshold.
* Review interval.
* Deletion grace period.
* Legal-hold support.
* Deletion authorization requirement.

The reusable example template provides illustrative defaults:

Setting	Example value
Retention period	30 days
Archival threshold	14 days
Review interval	7 days
Deletion grace period	7 days

These values are template defaults, not universally approved retention rules.

Deletion restrictions

* Automatic deletion must remain disabled.
* Legal holds must take precedence.
* Deletion requires explicit authorization.
* Deletion approval and actual deletion must be recorded separately.
* Expiration alone does not authorize deletion.

16. Recovery and Restoration

Templates must define whether restoration is supported and under which conditions.

Required controls:

* Explicit restoration authorization.
* Pre-restore verification.
* Compatibility validation.
* Rollback plan.
* Defined target environment.
* Recovery procedure.

A restore test must be recorded separately from ordinary backup verification.

Never restore configuration values into a production environment without appropriate authorization and a rollback procedure.

17. Ownership and Approval

Every operationally approved template must identify:

* Configuration backup owner.
* Maintainer.
* Responsible team.
* Security reviewer, where applicable.
* Approval requirement.
* Approval reference.
* Approver.
* Approval timestamp.

Placeholders must be replaced with approved organizational identities before operational use.

A template in draft status is not an authorization to execute a backup.

18. Template Placeholder Convention

Use uppercase double-brace placeholders.

Examples:

{{CONFIGURATION_BACKUP_OWNER}}
{{CONFIGURATION_BACKUP_MAINTAINER}}
{{RESPONSIBLE_TEAM}}
{{SECURITY_REVIEWER}}
{{SECRET_MANAGER_REFERENCE}}
{{ENCRYPTION_KEY_REFERENCE}}
{{SECURE_BACKUP_STORAGE_REFERENCE}}
{{TIMESTAMP}}
{{BACKUP_ID}}

Placeholder requirements:

* Use descriptive names.
* Do not insert real credentials.
* Do not leave mandatory placeholders unresolved when approving a template.
* Validate substituted values against the applicable schema.
* Preserve a traceable record of template version and approved changes.

19. Template Approval Process

Before approving a template:

1. Confirm configuration ownership.
2. Review source paths.
3. Review include and exclude patterns.
4. Confirm secret exclusion.
5. Confirm encryption requirements.
6. Confirm backup storage.
7. Confirm integrity checks.
8. Confirm verification requirements.
9. Confirm retention settings.
10. Confirm recovery and rollback requirements.
11. Complete security review.
12. Validate against the JSON Schema.
13. Record approval reference.
14. Assign approved template version.

An approved template must not be silently changed.

Changes to an approved template require review and a new template version where the change affects its behavior or contract.

20. Operational Template Instantiation

The template must be instantiated before operational use.

The instantiation process must:

1. Read the approved template.
2. Confirm the template is not deprecated or archived.
3. Validate the template.
4. Replace applicable placeholders.
5. Resolve configuration source paths.
6. Apply secret exclusions.
7. Validate backup scope.
8. Confirm storage configuration.
9. Confirm encryption and key-management availability.
10. Confirm retention policy.
11. Confirm authorization.
12. Generate a unique operational backup ID.
13. Produce a separate operational manifest.

Operational records must be validated against their own manifest schema, not against this template schema.

21. Relationship with Other Backup Components

Component	Responsibility
backups/configurations/README.md	Configuration backup governance
backups/configurations/manifests/	Operational backup manifests
backups/configurations/history/	Lifecycle history records
backups/configurations/verified/	Verified backup records
backups/configurations/templates/	Reusable backup definitions

Templates, manifests, history records and verification records are separate data contracts.

Do not use a template as proof of backup creation, verification or recovery.

22. JSON Schema Validation

Applicable schema:

configuration-backup-template.schema.json

Schema version:

4.0.0

Standard:

JSON Schema Draft 2020-12.

Validate the template before use.

Example with AJV:

npm install —save-dev ajv ajv-formats

Example validator:

import fs from ‘node:fs’;
import Ajv2020 from ‘ajv/dist/2020.js’;
import addFormats from ‘ajv-formats’;
const schemaPath =
  ‘.medorbits-local-agent/backups/configurations/templates/configuration-backup-template.schema.json’;
const templatePath =
  ‘.medorbits-local-agent/backups/configurations/templates/configuration-backup.template.json’;
const schema = JSON.parse(fs.readFileSync(schemaPath, ‘utf8’));
const template = JSON.parse(fs.readFileSync(templatePath, ‘utf8’));
const ajv = new Ajv2020({
  allErrors: true,
  strict: true
});
addFormats(ajv);
const validate = ajv.compile(schema);
if (!validate(template)) {
  console.error(‘Configuration backup template validation failed.’);
  for (const error of validate.errors ?? []) {
    console.error(
      `${error.instancePath || ‘/‘}: ${error.message}`
    );
  }
  process.exit(1);
}
console.log(‘Configuration backup template is valid.’);

Validation requires a compatible Draft 2020-12 implementation with appropriate format checking.

23. Git and Repository Policy

Git may track:

* README.md
* .gitkeep
* configuration-backup.template.json
* configuration-backup-template.schema.json

Git must not track generated confidential backup artifacts or secret-bearing operational records in this directory.

Templates must contain safe placeholders and non-secret metadata only.

Recommended ignore policy should exclude generated backup payloads from their operational storage locations rather than excluding reusable source templates.

24. Failure Handling

Template validation or approval must fail when:

* Required fields are missing.
* Unknown properties are present.
* Placeholder syntax is invalid.
* Secret inclusion is permitted.
* Unsafe source paths are configured.
* Encryption policy is inconsistent.
* Overwrite is enabled.
* Automatic deletion is enabled.
* Required verification controls are disabled.
* Retention settings violate policy.
* Required approval is absent.

Failures must be reported with sanitized error details.

25. Compliance Checklist

Before approving a configuration backup template:

* [ ]	Template ID is unique.
* [ ]	Template version is valid.
* [ ]	Project identity is correct.
* [ ]	Configuration category is defined.
* [ ]	Source paths are approved.
* [ ]	Inclusion patterns are reviewed.
* [ ]	Exclusion patterns are reviewed.
* [ ]	Raw secrets are prohibited.
* [ ]	Secret scanning is required.
* [ ]	Backup scope is defined.
* [ ]	Inventory is mandatory.
* [ ]	Overwrite is disabled.
* [ ]	Encryption requirements are explicit.
* [ ]	Checksum verification is mandatory.
* [ ]	Security validation is mandatory.
* [ ]	Retention policy is approved.
* [ ]	Legal-hold handling is defined.
* [ ]	Restoration authorization is required.
* [ ]	Rollback requirements are defined.
* [ ]	Ownership is assigned.
* [ ]	Approval is documented.
* [ ]	JSON Schema validation succeeds.

26. Implementation Boundary

This directory defines reusable configuration backup templates and their governance.

It does not itself implement:

* Backup execution.
* Configuration redaction.
* Secret scanning.
* Encryption.
* Checksum calculation.
* Storage access control.
* Retention scheduling.
* Restoration.
* Deletion authorization.
* Audit-record generation.

These controls must be implemented and tested by the relevant MedOrbits Local Agent services.

27. Change Control

Changes must:

1. Preserve template identity and version traceability.
2. Maintain schema compatibility where possible.
3. Update the schema when the template contract changes.
4. Update this README when policy requirements change.
5. Review security implications.
6. Review source and exclusion paths.
7. Preserve historical operational references.
8. Require approval for material security or retention changes.

End of Document