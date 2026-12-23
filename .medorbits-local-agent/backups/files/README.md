# MEDORBITS LOCAL AGENT
# File Backup Management
# Directory: .medorbits-local-agent/backups/files/
# Version: 1.0.0
# Policy: MO-FILE-BACKUP-001

## 1. Purpose

This directory defines the centralized file-level backup management
system for the MedOrbits Local Agent.

It provides standards for selecting, copying, verifying, protecting,
retaining, and restoring individual files and approved file collections.

The system is designed to support:

- Individual file backups.
- Multiple-file backup operations.
- Configuration file preservation.
- Source file recovery.
- File metadata preservation.
- File integrity verification.
- SHA-256 checksum management.
- File permission preservation.
- File restoration and rollback.
- Backup retention and cleanup.
- File inventory management.

This directory contains backup policies, configuration definitions,
schemas, and templates. Generated backup data must be stored separately
from these source-controlled definitions.

## 2. Directory Structure

```text
backups/
└── files/
    ├── README.md
    ├── .gitkeep
    ├── file-backup.config.json
    ├── file-backup-rules.json
    ├── file-inventory.schema.json
    ├── file-manifest.template.json
    ├── file-integrity.config.json
    ├── file-exclusion-rules.json
    ├── file-permissions.config.json
    ├── file-retention.config.json
    ├── file-verification.config.json
    └── file-restoration.config.json
```

## 3. File Responsibilities

| File | Responsibility |
|—|—|
| `README.md` | File backup architecture and operational policy. |
| `.gitkeep` | Preserves the directory in Git. |
| `file-backup.config.json` | Global file backup settings. |
| `file-backup-rules.json` | Source selection and backup execution rules. |
| `file-inventory.schema.json` | File inventory JSON validation schema. |
| `file-manifest.template.json` | Individual file backup metadata template. |
| `file-integrity.config.json` | Checksum and integrity configuration. |
| `file-exclusion-rules.json` | Excluded paths, extensions, and patterns. |
| `file-permissions.config.json` | File access and permission policy. |
| `file-retention.config.json` | Backup retention and cleanup policy. |
| `file-verification.config.json` | File verification requirements. |
| `file-restoration.config.json` | Restoration and rollback configuration. |

## 4. Backup Classification

Each file backup operation should have a classification.

| Classification | Description |
|—|—|
| `configuration` | Application configuration files. |
| `source_code` | Application source files. |
| `documentation` | Approved documentation files. |
| `database_schema` | Database schemas and migration definitions. |
| `deployment` | Deployment and infrastructure files. |
| `security_configuration` | Approved security configuration. |
| `static_assets` | Approved images, fonts, and static resources. |
| `project_metadata` | Project metadata and dependency definitions. |
| `manual` | Authorized manually selected files. |
| `recovery` | Files preserved for a recovery operation. |

The classification must describe the actual file contents.

## 5. Backup Source Selection

All file backup operations must use an explicit source allowlist.

The backup process must validate every source path before reading it.

Recommended source categories:

- Local agent configuration.
- Approved project source directories.
- Application configuration files.
- Package manifests.
- Dependency lockfiles.
- Database schema definitions.
- Migration files.
- Documentation.
- Deployment configuration.
- Approved static assets.

Do not automatically back up the entire repository or filesystem.

### 5.1 Source validation

Before copying a file:

1. Resolve its source path.
2. Confirm the source is within an approved root.
3. Validate file type.
4. Check read permissions.
5. Reject unsafe symbolic links.
6. Apply exclusion rules.
7. Check file size limits.
8. Confirm sufficient destination storage.
9. Record source metadata.

Reject paths that escape approved source roots.

## 6. File Metadata

Every backed-up file should have an inventory entry.

Recommended metadata:

- File ID.
- Original relative path.
- Backup filename.
- File name.
- File extension.
- MIME type, when known.
- File size in bytes.
- Modification timestamp.
- Creation timestamp, where supported.
- SHA-256 checksum.
- File permission metadata.
- File ownership metadata, where supported.
- Symbolic link status.
- Backup classification.
- Verification status.

Do not rely on filename or file size alone to establish file identity.

## 7. File Backup Naming Convention

Use unique identifiers and UTC timestamps.

Recommended format:

`<FILE_NAME>-<UTC_TIMESTAMP>-<ID>.backup`

Example:

```text
server-config-20261221T120000Z-a81f2c.backup
package-json-20261221T120000Z-b72e9a.backup
database-schema-20261221T120000Z-c83f1b.backup
```

For files that require encryption, use an appropriate encrypted
container or format and record the actual format in the manifest.

Do not expose credentials or sensitive information through filenames.

## 8. File Backup Workflow

Recommended backup process:

1. Receive an authorized backup request.
2. Identify the source file or file collection.
3. Validate source paths.
4. Apply allowlist and exclusion rules.
5. Inspect file type and size.
6. Calculate the source SHA-256 checksum.
7. Create a temporary backup copy.
8. Preserve supported file metadata.
9. Calculate the backup copy checksum.
10. Compare source and backup checksums.
11. Apply encryption when required.
12. Generate the file manifest.
13. Validate manifest structure.
14. Verify backup integrity.
15. Promote the verified backup to permanent storage.
16. Record the operation outcome.

Do not mark a backup successful until the required checks pass.

## 9. File Integrity Verification

SHA-256 is the required baseline integrity algorithm.

Example:

```bash
sha256sum server.js
sha256sum server.js.backup
```

The source and backup checksums should match when the backup
is intended to be an exact copy.

Verification should include:

- Source file existence.
- Backup file existence.
- File size comparison.
- SHA-256 checksum comparison.
- File readability.
- File type validation.
- Metadata consistency.
- Permission validation where applicable.
- Manifest consistency.

A checksum match proves content consistency with the calculated digest.
It does not independently prove source authenticity or restoration safety.

## 10. File Inventory Management

Every multi-file backup operation should maintain an inventory.

The inventory should identify:

- Backup operation ID.
- File ID.
- Original relative path.
- Backup relative path.
- File size.
- SHA-256 checksum.
- Backup classification.
- Verification status.

Inventory requirements:

- Use valid UTF-8 JSON.
- Validate against `file-inventory.schema.json`.
- Use relative paths.
- Reject duplicate file IDs within one backup operation.
- Reject path traversal entries.
- Avoid recording secret values.
- Verify inventory entries against actual files.

For large file collections, inventory generation should be streamed
or processed in bounded batches.

## 11. Exclusion Policy

The exclusion rules defined in `file-exclusion-rules.json`
must be applied before backup creation.

Common exclusions include:

- `node_modules/`
- `.git/`
- Runtime logs.
- Temporary files.
- Cache directories.
- PID files.
- Lock files.
- Build artifacts.
- Test coverage output.
- Operating-system temporary files.
- Unapproved local databases.
- User session data.
- Unencrypted credentials.
- Private keys.

Exclusions must not silently remove files required for an approved
recovery operation.

Any exception must be explicitly authorized and documented.

## 12. File Permissions and Ownership

File permissions should be preserved where the operating system
and backup format support them.

Recommended security permissions:

| Item | Suggested permission |
|—|—|
| Sensitive backup directory | `0700` |
| Sensitive backup file | `0600` |
| Encryption key | Managed separately |
| Sanitized documentation | Normal repository permissions |

Do not blindly restore ownership or executable permissions from
an untrusted archive.

Validate the target operating system and restoration privileges
before applying file metadata.

## 13. Encryption and Sensitive Files

Sensitive files require additional protection.

Requirements:

- Identify sensitive files before backup.
- Encrypt sensitive backup contents.
- Store encryption keys separately.
- Restrict access to authorized processes.
- Avoid logging file contents.
- Avoid embedding secret values in manifests.
- Validate encryption metadata.
- Verify decryption through an authorized restoration procedure.

Never place plaintext passwords, API tokens, private keys,
database credentials, or encryption keys in ordinary backup manifests.

## 14. File Restoration

Restoration must be explicitly authorized.

### 14.1 Pre-restoration checks

- Identify the requested backup ID.
- Confirm the original file path.
- Verify backup checksum.
- Verify backup readability.
- Validate the manifest.
- Check file type and size.
- Confirm target directory permissions.
- Confirm target path is inside an approved root.
- Create a backup of the current target file.
- Confirm sufficient disk space.

### 14.2 Restoration workflow

1. Load the approved backup manifest.
2. Verify the backup file.
3. Decrypt it when required.
4. Copy it to a temporary restoration workspace.
5. Validate the restored file.
6. Compare the restored checksum with the expected checksum.
7. Check file permissions and ownership requirements.
8. Obtain authorization before replacing the target.
9. Replace the target using an atomic operation where supported.
10. Verify the restored file.
11. Record the restoration outcome.

Never overwrite an active file before the replacement is validated.

### 14.3 Rollback

If restoration fails:

- Preserve the original target backup.
- Stop further replacement operations.
- Restore the previous target when safe.
- Verify the rollback result.
- Record the failure.
- Retain diagnostic evidence without exposing secrets.

## 15. File Retention

The `file-retention.config.json` file defines the retention policy.

Suggested starting policy:

| File backup category | Suggested retention |
|—|—|
| Latest verified configuration | Keep until replaced by a verified backup |
| Source-code snapshots | 14 days |
| Daily file backups | 14 days |
| Weekly file backups | 8 weeks |
| Monthly file backups | 12 months |
| Pre-upgrade file backups | Until upgrade validation completes |
| Incident recovery files | According to incident requirements |

These are recommendations and must be adjusted to storage,
legal, contractual, and operational requirements.

Never automatically delete the only verified recovery copy.

Cleanup must verify replacement availability before deleting
an older backup.

## 16. Failure Handling

| Failure | Required response |
|—|—|
| Source file missing | Abort the file operation. |
| Source path outside allowlist | Reject the request. |
| Unsafe symbolic link | Reject the file. |
| Read permission denied | Record failure and stop processing that file. |
| Insufficient storage | Stop before promotion. |
| Copy failure | Mark the operation failed. |
| Checksum mismatch | Reject the backup copy. |
| Manifest invalid | Reject promotion. |
| Encryption failure | Do not store as verified. |
| Restoration validation failure | Preserve original target. |
| Permission restoration failure | Record and report the failure. |

For multi-file operations, record per-file results and the overall
operation status. Do not report complete success if required files fail.

## 17. Security and Privacy

File backups can contain confidential business data and personal
information.

Required safeguards:

- Enforce path allowlists.
- Reject path traversal.
- Restrict access to backup storage.
- Encrypt sensitive files.
- Avoid logging file contents.
- Sanitize diagnostic messages.
- Protect manifests and inventories.
- Prevent unauthorized replacement or deletion.
- Restrict HTTP exposure.
- Apply retention and deletion policies.

Do not back up personal documents or production user data unless
the operation is explicitly authorized and protected by an
appropriate data-handling policy.

## 18. Git Policy

Track only approved documentation, schemas, and sanitized templates.

Recommended tracked files:

- `README.md`
- `.gitkeep`
- `file-backup.config.json`
- `file-backup-rules.json`
- `file-inventory.schema.json`
- `file-manifest.template.json`
- `file-integrity.config.json`
- `file-exclusion-rules.json`
- `file-permissions.config.json`
- `file-retention.config.json`
- `file-verification.config.json`
- `file-restoration.config.json`

Do not commit generated file backup archives, sensitive inventories,
operational manifests, credentials, or private keys.

## 19. Implementation Components

A complete file backup implementation may require:

- File source resolver.
- File allowlist manager.
- File exclusion engine.
- File metadata collector.
- File inventory generator.
- File backup manager.
- Checksum generator and verifier.
- Encryption service.
- Manifest generator.
- Manifest validator.
- Permission manager.
- File restoration service.
- Rollback manager.
- Retention and cleanup manager.
- Audit logger.

Each component must be implemented and tested before automated
file backup operations are considered operational.

## 20. Operational Checklist

Before accepting a file backup:

- [ ] Backup operation authorized.
- [ ] Source path validated.
- [ ] Source file exists.
- [ ] File is within an approved root.
- [ ] Allowlist applied.
- [ ] Exclusion rules applied.
- [ ] File metadata captured.
- [ ] Source checksum generated.
- [ ] Backup copy created.
- [ ] Backup checksum verified.
- [ ] Encryption applied where required.
- [ ] Manifest generated and validated.
- [ ] File inventory verified.
- [ ] Permissions checked.
- [ ] Backup promoted to permanent storage.
- [ ] Operation history recorded.

## 21. Current Implementation Limitation

This directory defines file backup architecture and operating policy.

The presence of configuration files, schemas, and templates does not
automatically provide file backup or restoration functionality.

Actual operations require implemented and tested file-management,
integrity, encryption, authorization, and restoration services.

Until those components are available, use an approved and independently
verified backup procedure.

## 22. Maintenance

Review this policy whenever:

- Backup source directories change.
- File types or formats change.
- Exclusion rules change.
- Encryption standards change.
- File permission requirements change.
- Restoration behavior changes.
- Retention requirements change.
- Security or privacy requirements change.

Maintain consistency between all file backup configuration files,
schemas, templates, and the actual implementation.

—

**END OF DOCUMENT**
