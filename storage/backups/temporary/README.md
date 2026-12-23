# MedOrbits Global — Temporary Backup Storage

**Project:** MedOrbits Global  
**Directory:** `/storage/backups/temporary/`  
**Document Version:** 4.0.0  
**Policy:** `MO-BACKUP-TEMPORARY-README-004`  
**Classification:** Restricted — Backup Processing Documentation  
**Status:** Active Documentation  
**Owner:** MedOrbits Global Engineering

—

## 1. Purpose

The `/storage/backups/temporary/` directory is a flat, restricted storage location for short-lived intermediate artifacts created during backup, verification, encryption, compression and recovery preparation operations.

It provides a controlled workspace for backup processes before artifacts are validated and promoted to their approved permanent backup destinations.

Typical temporary resources include:

- Incomplete database dumps.
- Intermediate database backup files.
- Temporary file archives.
- Compression intermediates.
- Encryption and decryption processing artifacts.
- Temporary checksum calculation files.
- Backup manifests awaiting validation.
- Temporary recovery preparation files.
- Interrupted backup artifacts.
- Backup verification intermediates.
- Temporary staging artifacts.
- Processing metadata that does not contain secrets.

**Important:** This directory is not a permanent backup repository. Files stored here must not automatically be treated as completed, verified or recoverable backups.

This document defines storage governance. It does not independently implement backup creation, encryption, validation, cleanup or access control.

—

## 2. Directory Structure

The `/storage/backups/temporary/` directory is a flat storage location. All temporary backup artifacts must be stored directly inside this directory.

```text
temporary/
├── README.md
├── .gitkeep
├── TMP-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.partial
├── TMP-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.tmp
├── TMP-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.archive
├── TMP-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest
└── TMP-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum
```

### 2.1 Directory rules

- Store all temporary backup files directly inside this directory.
- Do not create category-based subdirectories.
- Use unique, server-generated filenames.
- Keep processing metadata separate from secrets.
- Prevent filename collisions between concurrent jobs.
- Do not store permanent backups here.
- Do not expose temporary files through public web access.
- Remove expired artifacts through controlled cleanup procedures.

All temporary backup file types share the same directory-level access controls, while individual files retain the security classification of their source data.

### 2.2 Flat storage enforcement

The storage implementation must preserve the flat-directory design.

Requirements:

- Do not create nested directories for individual backup types.
- Do not create per-job directories.
- Do not create temporary category directories.
- Use filenames to identify artifact types and processing states.
- Validate destination paths before writing.
- Reject attempts to write outside the configured temporary storage root.
- Prevent symbolic-link and path-traversal attacks.
- Ensure cleanup operations target files belonging to this directory only.

The flat layout is a storage organization rule. It does not replace file-level authorization, encryption or process isolation.

—

## 3. Storage Classification

Temporary backup artifacts inherit the classification of their source data.

| Classification | Description | Required protection |
|—|—|—|
| Public | Approved public resources | Controlled access |
| Internal | Non-sensitive operational resources | Restricted operational access |
| Confidential | Application records and private documents | Encryption and authorization |
| Restricted | Highly sensitive records and security evidence | Enhanced isolation and access control |

A backup does not become less sensitive because it is incomplete, compressed, encrypted or awaiting verification.

Apply protection based on the data contained in the artifact, not its processing state.

—

## 4. Temporary Backup Lifecycle

Recommended processing lifecycle:

```text
BACKUP OPERATION REQUEST
          |
          v
AUTHORIZED JOB INITIALIZATION
          |
          v
TEMPORARY FILE ALLOCATION
          |
          v
SOURCE DATA CAPTURE
          |
          v
INTERMEDIATE ARTIFACT CREATION
          |
          v
COMPLETION CHECK
          |
          v
COMPRESSION (IF REQUIRED)
          |
          v
ENCRYPTION (IF REQUIRED)
          |
          v
INTEGRITY VERIFICATION
          |
          v
MANIFEST VALIDATION
          |
          v
FINAL ARTIFACT VALIDATION
          |
          v
ATOMIC PROMOTION
          |
          v
APPROVED BACKUP STORAGE
          |
          v
TEMPORARY FILE CLEANUP
```

A temporary artifact must not be promoted merely because its file exists.

All lifecycle stages must operate on files located directly inside the temporary directory.

—

## 5. Temporary File Naming Convention

Use unique, server-generated identifiers.

Recommended format:

```text
TMP-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.<EXTENSION>
```

Examples:

```text
TMP-BACKUP-20261222T120000Z-001.partial
TMP-BACKUP-20261222T120500Z-002.tmp
TMP-BACKUP-20261222T121000Z-003.archive
TMP-BACKUP-20261222T121500Z-004.manifest
TMP-BACKUP-20261222T122000Z-005.checksum
```

### 5.1 Naming requirements

- Use UTC timestamps.
- Use collision-resistant identifiers.
- Avoid personally identifiable information.
- Avoid credentials and secrets.
- Avoid client-controlled filesystem paths.
- Keep temporary identifiers independent of authorization.
- Use extensions that reflect actual processing state.
- Do not reuse identifiers across unrelated backup jobs.
- Ensure filenames remain within supported filesystem limits.

Temporary names must not expose sensitive database names, usernames or personal information unnecessarily.

### 5.2 File extensions

| Extension | Intended purpose |
|—|—|
| `.partial` | Incomplete backup artifact |
| `.tmp` | General temporary processing artifact |
| `.archive` | Intermediate archive |
| `.manifest` | Temporary backup metadata |
| `.checksum` | Integrity verification information |

Extensions are naming conventions, not proof of file content or validity. Validate file contents before processing or promotion.

—

## 6. Workspace Isolation

Each backup operation should use an isolated temporary file allocation.

Recommended requirements:

- Assign a unique backup job identifier.
- Use unique temporary filenames.
- Restrict file access to the relevant backup worker.
- Prevent unrelated workers from modifying artifacts.
- Avoid shared temporary filenames.
- Keep temporary artifacts outside public web roots.
- Use dedicated service identities where practical.
- Clean up abandoned files safely.
- Prevent unauthorized file replacement.
- Apply appropriate file permissions.

### 6.1 Worker isolation

Backup workers should have only the permissions required for their assigned operations.

Where supported, use:

- Dedicated service accounts.
- Restricted file access.
- Filesystem permission restrictions.
- Processing timeouts.
- Resource limits.
- Controlled job ownership.
- Restricted network access.
- Unique artifact identifiers.

A compromised application user should not automatically gain access to backup-processing files.

### 6.2 Concurrent operations

Concurrent workers must not overwrite, replace or delete files owned by another active backup job.

Use:

- Unique filenames.
- Exclusive file creation where supported.
- Job ownership metadata.
- Controlled state transitions.
- Cleanup coordination.
- Safe file locking where necessary.

—

## 7. Temporary Artifact Validation

Before an artifact is promoted to permanent backup storage, verify its required properties.

Validation should include:

1. Expected source and backup job identity.
2. Operation completion status.
3. Expected file size where applicable.
4. File readability.
5. Backup format validity.
6. Checksum calculation.
7. Encryption status where required.
8. Manifest consistency.
9. Required recovery dependencies.
10. Destination storage readiness.

### 7.1 Integrity verification

SHA-256 is recommended for file-integrity verification.

A checksum mismatch must result in a failed validation state.

A checksum verifies consistency against a trusted reference. It does not independently establish the authenticity or safety of the source data.

### 7.2 Failed validation

When validation fails:

- Do not promote the artifact.
- Mark the associated processing operation as failed.
- Preserve diagnostic information where required.
- Restrict access to the artifact.
- Investigate the cause.
- Retry only through an approved recovery procedure.
- Clean up the artifact after dependency and retention checks.

### 7.3 Validation boundaries

Do not trust:

- File extensions alone.
- Client-supplied filenames.
- File size alone.
- Unverified manifests.
- Untrusted checksum files.
- Existing file presence.
- Previously recorded processing states without verification.

—

## 8. Compression and Encryption

Temporary backup processing may include compression and encryption.

### 8.1 Compression requirements

- Use approved compression formats.
- Verify successful completion.
- Prevent incomplete archives from being promoted.
- Validate archive integrity.
- Apply resource limits.
- Avoid uncontrolled extraction.
- Protect temporary uncompressed files.
- Prevent archive extraction outside approved locations.

### 8.2 Encryption requirements

Confidential and restricted backup artifacts must receive appropriate protection.

Requirements:

- Use approved encryption mechanisms.
- Protect temporary encrypted artifacts.
- Keep encryption keys separate.
- Restrict access to decryption operations.
- Prevent secrets from appearing in logs.
- Secure temporary plaintext artifacts.
- Record encryption status in protected metadata.

Temporary decrypted data must receive the same protection as the original source.

### 8.3 Key management

Encryption keys must not be stored in:

- Temporary backup filenames.
- Backup archives.
- Ordinary manifests.
- Application logs.
- Git repositories.
- Unprotected temporary files.

Use an approved external key-management mechanism.

—

## 9. Atomic Promotion to Permanent Storage

Validated temporary artifacts should be promoted into their approved backup destinations through a controlled operation.

Recommended sequence:

1. Confirm the backup job has completed.
2. Verify artifact integrity.
3. Verify encryption requirements.
4. Validate the backup manifest.
5. Confirm destination availability.
6. Confirm no conflicting destination identifier exists.
7. Promote the artifact using an atomic operation where supported.
8. Verify the destination artifact.
9. Persist the final backup manifest.
10. Record promotion success.
11. Clean up redundant temporary artifacts.

### 9.1 Promotion requirements

- Do not overwrite existing verified backups without an authorized replacement procedure.
- Prevent partial destination-file visibility.
- Verify the final destination after promotion.
- Handle interrupted promotion operations.
- Record promotion failures.
- Reconcile database metadata and physical storage state.

Filesystem operations and database transactions may not share one atomic transaction. Use explicit processing states and compensating operations.

### 9.2 Promotion and flat storage

The flat-directory requirement applies to the temporary storage directory only.

Permanent backup destinations may use their own approved directory architecture.

Promotion must not create permanent backup files inside the temporary directory.

—

## 10. Temporary Backup State Management

Recommended lifecycle states:

| State | Meaning |
|—|—|
| `created` | Temporary file allocated |
| `writing` | Artifact generation in progress |
| `written` | Intermediate artifact written |
| `compressing` | Compression in progress |
| `encrypting` | Encryption in progress |
| `verifying` | Integrity verification in progress |
| `validated` | Required validation passed |
| `promoting` | Promotion to permanent storage in progress |
| `promoted` | Permanent destination verified |
| `failed` | Processing failed |
| `cleanup_pending` | Cleanup required |
| `cleaned` | Temporary artifact removed |

State transitions must be defined by the backup implementation.

A `written` state does not mean the backup is recoverable.

A `validated` state does not mean the final destination has been verified.

State information should be maintained in protected metadata or an approved job-tracking system. Do not assume that every temporary file requires a separate metadata file.

—

## 11. Cleanup and Expiration

Temporary backup artifacts must have an approved lifecycle and expiration policy.

Cleanup operations should:

- Identify expired artifacts.
- Check whether the associated job is active.
- Check whether recovery depends on the artifact.
- Respect legal holds and incident-preservation requirements.
- Verify the exact cleanup target.
- Prevent path traversal.
- Avoid following unintended symbolic links.
- Record deletion outcomes.
- Report cleanup failures.
- Avoid deleting permanent backup artifacts.
- Operate only within the configured temporary storage root.

### 11.1 Cleanup safeguards

Before deleting an artifact:

1. Resolve its location against the configured temporary storage root.
2. Confirm that it is a direct child file of the temporary directory.
3. Confirm that no active operation references it.
4. Confirm that no recovery or investigation requires it.
5. Confirm that its deletion is permitted by retention policy.
6. Verify that the target is not a symbolic link or unexpected filesystem object.
7. Execute the deletion.
8. Verify the result.
9. Record the outcome.

### 11.2 Cleanup scheduling

Cleanup frequency should be determined by:

- Backup volume.
- Artifact size.
- Processing duration.
- Recovery requirements.
- Storage capacity.
- Operational risk.

Do not apply arbitrary deletion intervals without considering active operations and recovery dependencies.

### 11.3 Dry-run support

Where practical, cleanup jobs should support a dry-run mode that reports:

- Candidate files.
- Calculated expiration.
- Active-job references.
- Excluded recovery dependencies.
- Unexpected filesystem objects.
- Expected cleanup actions.

A dry-run must not modify or delete data.

### 11.4 Directory preservation

Cleanup operations must not delete:

- `README.md`.
- `.gitkeep`.
- Other approved permanent documentation files.

The cleanup service must distinguish operational artifacts from repository documentation.

—

## 12. Interrupted and Failed Operations

Interrupted operations may leave incomplete backup artifacts.

The recovery process should:

1. Identify the associated backup job.
2. Determine whether the operation is still active.
3. Inspect artifact state.
4. Check the last completed processing stage.
5. Preserve required diagnostic evidence.
6. Retry safely where supported.
7. Remove abandoned artifacts only after dependency checks.
8. Record the final processing outcome.

### 12.1 Failure scenarios

Handle:

- Process termination.
- Worker crashes.
- Network interruption.
- Storage unavailability.
- Disk-space exhaustion.
- Compression failure.
- Encryption failure.
- Checksum mismatch.
- Manifest persistence failure.
- Destination promotion failure.
- Database connection failure.
- File permission failure.
- Concurrent file modification.
- Cleanup interruption.

An incomplete backup must never silently become a verified backup.

### 12.2 Retry requirements

Retry operations should:

- Use stable job identifiers.
- Prevent duplicate final backup creation.
- Verify existing artifacts before resuming.
- Avoid overwriting verified backups.
- Preserve required recovery dependencies.
- Record retry attempts and outcomes.
- Allocate new filenames when required.

—

## 13. Concurrency and Resource Management

Temporary backup operations must account for concurrent workers.

Recommended controls:

- Unique job identifiers.
- Unique temporary filenames.
- Explicit processing ownership.
- Storage capacity checks.
- Disk-space monitoring.
- Configurable concurrency limits.
- Processing timeouts.
- Safe cancellation.
- Collision-resistant identifiers.
- Controlled cleanup coordination.

Workers must not modify another active job’s temporary artifacts.

### 13.1 Resource limits

Define limits for:

- Maximum temporary artifact size.
- Maximum concurrent backup jobs.
- Maximum processing duration.
- Available disk capacity.
- Compression resource consumption.
- Encryption resource consumption.
- Total temporary file count.

Actual limits must be configured according to deployment capacity.

### 13.2 Storage exhaustion

When available storage falls below an approved threshold:

- Reject or defer new backup operations where necessary.
- Avoid deleting active backup artifacts.
- Alert the responsible operators.
- Identify safe cleanup candidates.
- Preserve recovery dependencies.
- Record the storage incident.

—

## 14. Monitoring and Auditing

Monitor:

- Temporary storage utilization.
- Active backup operations.
- Abandoned temporary files.
- Cleanup failures.
- Incomplete backup artifacts.
- Integrity verification failures.
- Encryption failures.
- Disk-space exhaustion.
- Promotion failures.
- Unexpected access attempts.
- Long-running processing jobs.
- Failed recovery preparation operations.
- Unexpected nested directories.

### 14.1 Audit metadata

Record appropriate operational information:

- Backup job identifier.
- Temporary artifact identifier.
- Processing state.
- Creation timestamp.
- Last activity timestamp.
- Cleanup timestamp.
- Operation result.
- Error category.
- Service or operator reference.

Never log passwords, encryption keys, access tokens or backup contents.

### 14.2 Alert conditions

Configure alerts for:

- Critical temporary storage utilization.
- Excessive abandoned artifacts.
- Repeated cleanup failures.
- Unexpected artifact growth.
- Integrity verification failures.
- Encryption failures.
- Failed promotion.
- Unauthorized access.
- Processing jobs exceeding configured limits.
- Unexpected nested directories.

—

## 15. Filesystem Permissions

Temporary backup storage must have restrictive permissions.

Example Linux configuration:

```bash
chmod 750 storage/backups/temporary
```

Example ownership configuration:

```bash
chown -R medorbits:medorbits storage/backups/temporary
```

Replace the example account and group with verified deployment identities.

Do not apply recursive ownership or permission changes without reviewing the target and deployment requirements.

Temporary backup artifacts must not be accessible through public static-file serving.

### 15.1 File permissions

Directory-level permissions are not a substitute for appropriate file-level permissions.

Recommended controls:

- Restrict read access to authorized backup workers.
- Restrict write access to designated processing services.
- Restrict deletion permissions.
- Protect confidential temporary files.
- Protect decrypted intermediate files.
- Prevent unauthorized file replacement.
- Review permissions after file creation and promotion.

—

## 16. Git Version-Control Policy

The following may be tracked:

- `README.md`.
- `.gitkeep`.
- Approved non-sensitive documentation.

The following must remain excluded:

- Temporary database dumps.
- Incomplete backup archives.
- Temporary decrypted files.
- Compression intermediates.
- Encryption processing artifacts.
- Backup fragments.
- Sensitive temporary manifests.
- Recovery files containing production information.
- Runtime processing logs.
- Temporary checksum artifacts associated with confidential backups.

Git ignore rules do not remove previously tracked files and do not provide encryption or access control.

### 16.1 Validation commands

Run from the repository root:

```bash
git diff —check
git status —short storage/backups/temporary/
```

Verify temporary artifact exclusions:

```bash
git check-ignore -v storage/backups/temporary/example.partial
git check-ignore -v storage/backups/temporary/example.tmp
git check-ignore -v storage/backups/temporary/example.dump
git check-ignore -v storage/backups/temporary/example.archive
git check-ignore -v storage/backups/temporary/example.manifest
git check-ignore -v storage/backups/temporary/example.checksum
```

Verify documentation and directory markers:

```bash
git check-ignore -v —no-index storage/backups/temporary/README.md
git check-ignore -v —no-index storage/backups/temporary/.gitkeep
```

### 16.2 Flat-directory validation

Inspect direct children:

```bash
find storage/backups/temporary -mindepth 1 -maxdepth 1 -type d -print
```

The command should return no category-based subdirectories.

Review all entries:

```bash
find storage/backups/temporary -mindepth 1 -maxdepth 1 -print
```

Investigate unexpected filesystem objects before deployment.

—

## 17. Operational Readiness Checklist

### 17.1 Workspace security

- [ ] Temporary storage root is configured.
- [ ] Directory permissions are restricted.
- [ ] Temporary filenames are server-generated.
- [ ] Backup workers use controlled identities.
- [ ] Active operations are tracked.
- [ ] Temporary artifacts are isolated.
- [ ] Public access is prevented.
- [ ] No category-based subdirectories are created.
- [ ] Path traversal is prevented.

### 17.2 Processing integrity

- [ ] Artifact completion is verified.
- [ ] Backup format is validated.
- [ ] Integrity checks are implemented.
- [ ] Encryption is applied where required.
- [ ] Manifest consistency is checked.
- [ ] Atomic promotion is implemented where supported.
- [ ] Failed operations are distinguishable.
- [ ] Concurrent file modification is controlled.

### 17.3 Cleanup and recovery

- [ ] Cleanup expiration is configured.
- [ ] Active recovery dependencies are protected.
- [ ] Interrupted operations are handled.
- [ ] Cleanup supports safe target validation.
- [ ] Cleanup failures are recorded.
- [ ] Storage capacity is monitored.
- [ ] Recovery preparation is controlled.
- [ ] Documentation files are preserved.
- [ ] Cleanup does not create nested directories.

### 17.4 Repository hygiene

- [ ] Temporary backup artifacts are excluded from Git.
- [ ] Documentation remains tracked.
- [ ] Directory placeholders are preserved.
- [ ] No production credentials are committed.
- [ ] Existing tracked temporary artifacts have been reviewed.
- [ ] Flat-directory structure is maintained.

—

## 18. Related Documentation

| File | Responsibility |
|—|—|
| `/storage/README.md` | Central storage architecture |
| `/storage/.gitignore` | Storage Git exclusion policy |
| `/storage/backups/README.md` | Backup governance |
| `/storage/backups/.gitkeep` | Backup directory governance |
| `/storage/backups/temporary/README.md` | Temporary backup storage governance |
| `/storage/backups/temporary/.gitkeep` | Temporary backup directory marker |

—

## 19. Limitations and Governance

This document defines the architecture and operational requirements for temporary backup storage.

It does not independently implement:

- Backup creation.
- Temporary file allocation.
- Encryption.
- Checksum verification.
- Atomic promotion.
- Cleanup scheduling.
- Recovery orchestration.
- Monitoring.
- Access control.
- Storage capacity management.
- Flat-directory enforcement.

These capabilities must be implemented and tested by the application, backup service and deployment infrastructure.

### 19.1 Change management

Changes to temporary backup processing must:

1. Identify affected backup workflows.
2. Assess confidentiality and integrity risks.
3. Review workspace isolation.
4. Review cleanup and retention implications.
5. Review recovery dependencies.
6. Confirm flat-directory compatibility.
7. Update application configuration.
8. Update operational documentation.
9. Add or update automated tests.
10. Obtain appropriate approval before production deployment.

### 19.2 Documentation maintenance

Review this document whenever:

- Backup processing changes.
- A new compression or encryption mechanism is introduced.
- Temporary storage architecture changes.
- Cleanup policies change.
- Backup providers change.
- Recovery procedures change.
- Storage capacity requirements change.
- File naming conventions change.

### 19.3 Directory architecture rule

The `/storage/backups/temporary/` directory must remain flat.

All temporary artifacts must be direct child files of the directory.

No nested folders, category directories, per-job directories or processing subdirectories are permitted.

This rule applies to application-generated temporary artifacts and operational backup processing.

—

**Maintained by:** MedOrbits Global Project Maintainers  
**Directory:** `/storage/backups/temporary/`  
**Document Version:** 4.0.0  
**Policy:** `MO-BACKUP-TEMPORARY-README-004`  
**End of Document**
