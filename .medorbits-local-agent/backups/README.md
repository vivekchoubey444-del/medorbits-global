MEDORBITS LOCAL AGENT — BACKUP AND RECOVERY POLICY

Directory: .medorbits-local-agent/backups/
Document: Backup and Recovery Governance Policy
Version: 3.0.0
Policy ID: MO-BACKUP-GOVERNANCE-001
Classification: Internal
Status: Pending implementation and approval
Scope: Local development, project configuration protection and agent-generated recovery artifacts
Maintained by: MedOrbits Project Maintainers
Review frequency: Every 90 days and after material security or architecture changes

⸻

1. Purpose

The MedOrbits Local Agent backup system provides controlled protection against accidental or unintended loss, corruption and modification of development files.

Its objectives are to:

* Preserve original files before destructive or potentially risky modifications.
* Maintain recoverable versions of selected project configurations.
* Protect against failed automated code generation and maintenance operations.
* Detect corruption through cryptographic integrity verification.
* Preserve evidence of backup and restoration operations.
* Prevent accidental exposure of sensitive information.
* Support controlled recovery after interrupted or failed operations.
* Maintain traceability between original files, backup artifacts and recovery results.

This directory is a local development recovery facility.

It is not, by itself, a production backup service, disaster recovery platform, archival system or guarantee of data durability.

2. Governance and policy hierarchy

Backup operations must follow the applicable project policies and configuration controls.

Policy file	Responsibility
file-backup-rules.json	Backup selection and processing rules
file-backup.config.json	Backup engine configuration
file-exclusion-rules.json	File and directory exclusion controls
file-integrity.config.json	Integrity verification requirements
file-permissions.config.json	Filesystem permission controls
file-restoration.config.json	Restoration authorization and safety
file-retention.config.json	Retention and lifecycle controls
file-verification.config.json	Verification procedures and evidence
file-inventory.schema.json	Inventory record validation
file-manifest.schema.json	Manifest record validation

Policy precedence

When policies conflict:

1. Applicable legal and regulatory requirements take precedence.
2. Security and secret-protection requirements take precedence over convenience.
3. Explicit legal holds take precedence over ordinary retention expiration.
4. Integrity failures prevent promotion or restoration.
5. Explicit authorization is required for destructive operations.
6. The most restrictive applicable rule takes precedence.

No configuration file independently authorizes an operation.

3. Directory architecture

Recommended directory structure:

.medorbits-local-agent/
└── backups/
    ├── .gitignore
    ├── README.md
    ├── files/
    │   ├── README.md
    │   ├── file-backup-rules.json
    │   ├── file-backup.config.json
    │   ├── file-exclusion-rules.json
    │   ├── file-integrity.config.json
    │   ├── file-inventory.schema.json
    │   ├── file-manifest.schema.json
    │   ├── file-manifest.template.json
    │   ├── file-permissions.config.json
    │   ├── file-restoration.config.json
    │   ├── file-retention.config.json
    │   └── file-verification.config.json
    ├── projects/
    │   ├── medorbits/
    │   ├── career-setu/
    │   └── shared/
    ├── configurations/
    │   ├── templates/
    │   └── history/
    ├── manifests/
    ├── recovery/
    │   ├── verified/
    │   ├── manifests/
    │   └── history/
    └── temporary/
        ├── staging/
        └── recovery/

Directories should be created only when needed.

Directory	Purpose	Tracking policy
files/	File backup policy and schema definitions	Approved policy files only
projects/	Selected project recovery artifacts	No backup payloads
configurations/	Configuration backup governance and approved templates	No sensitive runtime copies
manifests/	Manifest templates and policy definitions	No generated manifests
recovery/	Recovery coordination and documentation	No recovery payloads
temporary/	Temporary operation workspace	No runtime contents

Actual backup payloads should preferably reside in a separately controlled local storage location rather than inside the Git working tree.

4. Backup classification

Every backup operation must have an explicit purpose and classification.

Classification	Description	Minimum protection
Public	Approved public project material	Integrity verification
Internal	Internal source code and documentation	Restricted access and integrity checks
Confidential	Sensitive project or operational information	Encryption and restricted access
Restricted	Credentials, private keys or highly sensitive information	Dedicated approved secure storage and key management

Credentials and private keys should not be copied into ordinary development backup storage. If protection is necessary, use an approved secrets-management or key-management system.

Classification must not be inferred solely from filename extensions.

5. Backup eligibility

Before selecting a file, the backup engine must:

1. Identify the canonical repository root.
2. Resolve and validate the source path.
3. Confirm that the source belongs to an approved scope.
4. Evaluate exclusion rules.
5. Identify the file type.
6. Reject unsupported filesystem objects.
7. Detect sensitive content according to implemented scanning rules.
8. Verify available storage capacity.
9. Confirm the applicable policy versions.
10. Confirm that the operation is authorized.

Default-deny selection

Files must not be backed up merely because they exist inside the repository.

Exclude by default:

* Environment files and secrets.
* Private keys and certificates containing private material.
* Authentication tokens and credentials.
* Database exports and production data dumps.
* Temporary application files.
* Build outputs and generated dependencies.
* Runtime logs containing sensitive information.
* Existing backup payloads.
* Symbolic links, special files and unsafe filesystem objects.
* Files outside approved source roots.

Explicit allowlisting must never override mandatory security exclusions.

6. Backup naming convention

Use UTC timestamps and unique identifiers.

Recommended filename:

<original-name>.<timestamp>.<operation-id>.bak

Example:

server.js.20261223T120000Z.OP-000001.bak
package.json.20261223T120000Z.OP-000002.bak
vite.config.ts.20261223T120000Z.OP-000003.bak

Timestamp format:

YYYYMMDDTHHmmssZ

Operation identifiers must be unique and generated by the backup engine.

Avoid ambiguous filenames:

backup-final.zip
latest-backup.zip
server-old.js
new-backup-final-2.zip

Never reuse an existing backup identifier.

7. Backup metadata and manifest requirements

Every completed backup operation must produce an auditable record.

Required metadata:

* Backup identifier.
* Operation identifier.
* Project identifier.
* Original relative path.
* Backup artifact reference.
* Creation timestamp.
* Original file size.
* Backup file size.
* Checksum algorithm.
* Original checksum.
* Backup checksum.
* File classification.
* Backup reason.
* Applicable policy versions.
* Backup status.
* Verification status.
* Authorization reference.
* Runtime version.

Illustrative metadata:

{
  “backup_id”: “BACKUP-20261223-0001”,
  “operation_id”: “OP-20261223-0001”,
  “original_path”: “server.js”,
  “backup_path”: “files/server.js.20261223T120000Z.OP-000001.bak”,
  “created_at”: “2026-12-23T12:00:00Z”,
  “checksum_algorithm”: “sha256”,
  “original_checksum”: “REPLACE_WITH_ACTUAL_SHA256”,
  “backup_checksum”: “REPLACE_WITH_ACTUAL_SHA256”,
  “reason”: “Before application server modification”,
  “classification”: “internal”,
  “status”: “completed”,
  “verification_status”: “pending”
}

This is an illustrative record. Placeholder checksums must never be treated as real verification evidence.

Manifest integrity

Manifest and inventory records must:

* Use their respective JSON schemas.
* Reference the correct backup and operation identifiers.
* Contain consistent file counts and sizes.
* Reference the actual backup artifacts.
* Record applicable schema and policy versions.
* Avoid embedding credentials or secret material.
* Be signed or otherwise protected against unauthorized modification when required by the verification policy.

Use a defined canonicalization process before signing or hashing structured records. Exclude self-referential checksum fields from their own checksum calculation.

8. Backup creation lifecycle

The backup engine must implement the following sequence:

1. Request: Receive an explicit backup request.
2. Authorization: Validate the requested operation and scope.
3. Source validation: Verify repository root, file identity and source accessibility.
4. Policy evaluation: Apply backup and exclusion rules.
5. Preflight: Check storage capacity, permissions and required dependencies.
6. Staging: Create an isolated staging location.
7. Copy: Preserve the original file without modifying it.
8. Integrity: Calculate SHA-256 checksums.
9. Verification: Compare original and copied contents.
10. Metadata: Generate inventory and manifest records.
11. Consistency: Validate identifiers, file counts and references.
12. Promotion: Atomically promote the verified artifact where supported.
13. Audit: Record the operation and final status.
14. Completion: Report success only after all mandatory checks pass.

Destination collision policy

If a destination already exists:

* Do not overwrite it automatically.
* Generate a unique destination or stop.
* Preserve the existing artifact.
* Record the collision.
* Require separate authorization for any destructive replacement.

Source mutation

If a source file changes during backup:

* Detect the change through file identity and metadata revalidation.
* Reject the inconsistent backup.
* Do not mark the backup verified.
* Record the failure.
* Require a fresh backup operation.

9. Cryptographic integrity verification

SHA-256 is the default checksum algorithm.

Verification must cover:

* Original source files.
* Backup files.
* Archive containers.
* Manifest records.
* Inventory records.
* Restored files.

Linux

sha256sum server.js
sha256sum path/to/server.js.backup

macOS

shasum -a 256 server.js
shasum -a 256 path/to/server.js.backup

Windows PowerShell

Get-FileHash server.js -Algorithm SHA256
Get-FileHash path\to\server.js.backup -Algorithm SHA256

For an exact file copy, the original and backup SHA-256 digests must match.

Verification acceptance criteria

A backup can receive a verified status only when:

* Every required file is accounted for.
* All required checksums match.
* Manifest validation succeeds.
* Inventory validation succeeds.
* Archive safety checks succeed where applicable.
* Encryption requirements are satisfied.
* Required permissions are verified.
* Authorization evidence is valid.
* Audit evidence is recorded.
* No mandatory verification step has failed.

Partial verification must not be represented as complete verification.

10. Secure storage and permissions

Backup storage must use restricted filesystem permissions.

Recommended POSIX permissions:

Resource	Permission
Private backup directories	0700
Private backup files	0600
Approved public documentation	0644

Use restrictive process umask settings where supported.

umask 077

Requirements:

* Avoid running the backup agent as root unless explicitly required and separately approved.
* Do not follow symbolic links during sensitive filesystem operations.
* Prevent path traversal outside approved roots.
* Validate destination containment before writing.
* Prevent unauthorized ownership and permission changes.
* Apply Windows ACLs on Windows systems.
* Do not assume POSIX permissions prove Windows access restrictions.

11. Encryption requirements

Sensitive and confidential backup data must use approved authenticated encryption.

Permitted algorithms under the associated policy:

* AES-256-GCM.
* ChaCha20-Poly1305.

Requirements:

* Use externally managed encryption keys.
* Protect key references and access permissions.
* Validate key status before encryption and restoration.
* Prevent plaintext fallback.
* Never embed private keys or encryption key material in manifests.
* Never log secret values.
* Protect authentication tags and encryption metadata.
* Support key rotation through an approved key-management process.

If encryption cannot be verified, the backup must not be promoted as a verified sensitive-data backup.

12. Recovery and restoration procedure

Restoration is a controlled operation and requires explicit authorization.

Pre-restoration checks

1. Identify the affected project and file.
2. Confirm the intended recovery point.
3. Verify the backup identifier.
4. Verify manifest and inventory references.
5. Validate archive structure.
6. Verify checksums and signatures.
7. Verify encryption and key availability.
8. Confirm the destination is within an approved root.
9. Check destination permissions.
10. Preserve the current destination state.

Restoration execution

1. Create a unique restoration operation identifier.
2. Acquire an appropriate operation lock.
3. Create a verified pre-restoration snapshot.
4. Extract or copy into isolated staging.
5. Validate all staged paths.
6. Verify restored content and checksums.
7. Verify permissions and metadata.
8. Check for destination conflicts.
9. Obtain separate overwrite authorization where necessary.
10. Promote the restored content atomically where supported.
11. Verify the final destination.
12. Record the restoration result.

Post-restoration checks

Run applicable project checks:

git diff —check
npm run
npm test
npm run build

These commands are examples. Execute only scripts that actually exist in the project and are appropriate for the affected files.

A successful copy is not equivalent to a successful application recovery.

Rollback

If restoration fails:

* Preserve the current destination state.
* Retain the verified pre-restoration snapshot.
* Attempt rollback only when the rollback source is verified.
* Verify the rollback result.
* If rollback cannot be proven successful, mark the operation as requiring manual recovery.
* Never report successful recovery without evidence.

13. Retention and lifecycle management

Retention must follow the approved file-retention.config.json.

Retention categories:

Category	Handling
Temporary	Remove only after operation completion and approved cleanup
Pre-change	Preserve until the change is verified and accepted
Recovery	Preserve until recovery is confirmed
Configuration	Retain according to classification and policy
Security-sensitive	Retain under restricted access and approved encryption
Legal hold	Preserve until the hold is formally released

Mandatory retention controls

* Legal holds override normal expiration.
* Automatic deletion remains disabled until separately implemented and approved.
* Minimum verified recovery copies must be preserved.
* Unverified artifacts must not count as valid recovery copies.
* The last-known-good recovery point must be protected.
* Permanent deletion requires separate authorization.
* Retention decisions must be auditable.

Storage pressure must never silently trigger deletion of protected recovery points.

14. Git protection

The backup directory contains governance documents and policy templates, not ordinary backup payloads.

The local .gitignore must:

* Deny backup payloads by default.
* Exclude database exports and archives.
* Exclude credentials and private key material.
* Exclude generated manifests, inventories and runtime records.
* Preserve explicitly approved policy files.
* Preserve documentation and .gitkeep markers.

Inspect ignore behavior:

git check-ignore -v .medorbits-local-agent/backups/example.bak

Inspect already tracked files:

git ls-files .medorbits-local-agent/backups/

Check repository status:

git status —short —ignored

Important: .gitignore does not remove files already tracked or erase committed secrets from repository history.

If credentials have been committed, revoke or rotate them and assess repository exposure. Removing a file from the latest commit alone does not remove historical exposure.

15. Failure handling and incident response

Failure	Required response
Source missing	Stop and report the invalid source
Source changed	Reject the inconsistent backup
Destination collision	Stop or choose a unique destination
Copy failure	Preserve source and record failure
Checksum mismatch	Reject artifact as unverified
Invalid manifest	Block promotion
Inventory mismatch	Block promotion
Encryption failure	Block sensitive-data backup completion
Signature failure	Reject verification
Permission failure	Stop and investigate
Insufficient storage	Stop safely without deleting protected backups
Authorization failure	Deny operation and audit the event
Restoration failure	Preserve current state and initiate controlled recovery
Audit failure	Do not issue a verified success result

Security failures must not be suppressed or converted into successful results.

16. Audit and operational evidence

Each operation should produce an auditable event containing:

* Operation identifier.
* Backup or restoration identifier.
* Actor identity.
* Project identifier.
* Source and destination references.
* Start and completion timestamps.
* Policy and schema versions.
* Verification results.
* Failure and retry details.
* Authorization reference.
* Final operation status.

Audit records must be protected against unauthorized alteration.

Do not log:

* Passwords.
* API tokens.
* Private keys.
* Encryption key material.
* Sensitive document contents.
* Unnecessary personal information.

17. Status definitions

Status	Meaning
pending	Operation requested but not completed
collecting	Source files are being collected
staged	Artifact is in temporary staging
completed	Copy operation completed
verified	All required checks passed
partial	Only part of the operation completed
failed	Operation failed
rejected	Artifact rejected by policy
unverified	Verification evidence is incomplete
quarantined	Artifact isolated following a security or integrity failure

Only a fully verified artifact may be treated as a verified recovery point.

18. Operational limitations

This local backup directory:

* Is not an off-site backup service.
* Does not guarantee protection against device failure.
* Does not independently provide encryption.
* Does not independently enforce access control.
* Does not guarantee retention or deletion.
* Does not replace source control.
* Does not provide production disaster recovery.
* Does not guarantee successful restoration.
* Does not provide tamper-proof audit records without additional implementation.

Production backup systems require separate storage, access controls, encryption, monitoring, tested recovery procedures and independently protected copies.

19. Implementation and activation gates

The backup system must remain disabled until all applicable requirements are implemented and approved.

Requirement	Acceptance condition
Configuration validation	All configuration schemas pass
Path security	Traversal and unsafe links rejected
Source integrity	File identity and checksum verified
Destination security	Approved storage roots enforced
Encryption	External key management integrated
Manifest validation	Schema and reference checks pass
Inventory validation	File counts and checksums reconcile
Restoration	Staged restoration and rollback tested
Permissions	Supported platform controls verified
Audit	Tamper-evident evidence implemented
Failure handling	Failure-injection tests pass
Security review	Independent review completed
Approval	Explicit owner approval recorded

Activation must not be inferred from successful JSON validation.

20. Maintenance checklist

* [ ]	Backup policy configurations are version-controlled.
* [ ]	JSON schemas validate their corresponding configurations.
* [ ]	Backup directories use restrictive permissions.
* [ ]	Source and destination roots are explicitly approved.
* [ ]	Exclusion rules are tested.
* [ ]	Backup names are unique.
* [ ]	File identity checks are implemented.
* [ ]	SHA-256 checksums are verified.
* [ ]	Manifest and inventory records reconcile.
* [ ]	Encryption requirements are enforced.
* [ ]	Signing keys are externally managed.
* [ ]	Restore procedures are tested.
* [ ]	Rollback procedures are tested.
* [ ]	Legal holds are respected.
* [ ]	Minimum verified copies are preserved.
* [ ]	Audit evidence is protected.
* [ ]	Git tracking is reviewed.
* [ ]	Sensitive information is not committed.
* [ ]	Failed operations are documented.
* [ ]	Policy changes are reviewed and approved.

21. Policy ownership and change management

The MedOrbits Project Maintainers own this policy.

Changes must:

1. Have a documented reason.
2. Receive a version update.
3. Be reviewed for security implications.
4. Be checked against related configuration schemas.
5. Be tested against backup and recovery behavior.
6. Be recorded in the project change history.

Security-relevant changes require explicit review before activation.

⸻

Policy ID: MO-BACKUP-GOVERNANCE-001
Version: 3.0.0
Classification: Internal
Status: Pending implementation and approval
Maintained by: MedOrbits Project Maintainers
Directory: .medorbits-local-agent/backups/

END OF POLICY