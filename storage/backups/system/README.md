# MedOrbits Global — System Backup Storage

**Project:** MedOrbits Global  
**Directory:** `/storage/backups/system/`  
**Document Version:** 2.0.0  
**Policy:** `MO-BACKUP-SYSTEM-README-002`  
**Classification:** Restricted — System Backup Documentation  
**Status:** Active Documentation  
**Owner:** MedOrbits Global Engineering

—

## 1. Purpose

The `/storage/backups/system/` directory is designated for approved system-level backup artifacts associated with MedOrbits Global infrastructure, application deployment and operational recovery.

It provides controlled storage for backup resources required to restore supported system configurations and operational components.

System backups may include:

- Application system configuration.
- Approved infrastructure configuration.
- Deployment configuration.
- Service configuration.
- Reverse proxy configuration.
- Web server configuration.
- Runtime configuration metadata.
- System integration configuration.
- Operational recovery metadata.
- Approved infrastructure manifests.
- Recovery-critical system resources.

Only authorized system backup resources may be stored here.

**Important:** This directory is not intended for general application uploads, temporary processing files, user documents or unrestricted database backups.

This document defines storage governance. It does not independently implement backup creation, encryption, access control or restoration.

—

## 2. Directory Structure

The system backup directory is intended for a flat storage layout.

All system backup artifacts must be stored directly inside this directory.

```text
system/
├── README.md
├── .gitkeep
├── SYSTEM-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.archive
├── SYSTEM-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest
├── SYSTEM-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum
└── SYSTEM-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.signature
```

### 2.1 Directory rules

- Store approved system backup files directly inside this directory.
- Do not create category-based subdirectories.
- Do not create per-job directories.
- Use server-generated filenames.
- Prevent filename collisions.
- Keep temporary processing artifacts in `/storage/backups/temporary/`.
- Keep database-specific backups in their designated backup locations.
- Do not expose system backups through public web access.

The flat-directory rule applies to this directory’s storage organization. It does not replace file-level security controls.

—

## 3. Backup Classification

System backup artifacts inherit the classification of their source configuration and resources.

| Classification | Description | Required protection |
|—|—|—|
| Public | Approved public system resources | Controlled access |
| Internal | Internal operational configuration | Restricted access |
| Confidential | Sensitive application and infrastructure configuration | Encryption and authorization |
| Restricted | Security-critical system configuration and recovery material | Enhanced isolation and access control |

System configuration may contain sensitive information even when it does not contain application user records.

Treat each artifact according to its actual contents.

—

## 4. System Backup Scope

### 4.1 Application configuration

Approved backup resources may include:

- Non-secret application configuration.
- Service configuration templates.
- Feature configuration.
- Application integration settings.
- Deployment configuration.
- Runtime configuration metadata.

Do not include plaintext credentials, tokens or passwords unnecessarily.

### 4.2 Infrastructure configuration

Where applicable, system backups may include:

- Reverse proxy configuration.
- Web server configuration.
- Service definitions.
- Approved infrastructure manifests.
- Network configuration templates.
- Deployment automation configuration.
- Operational monitoring configuration.

Do not assume that all infrastructure resources are suitable for file-based backup.

### 4.3 Recovery resources

Approved recovery resources may include:

- System dependency manifests.
- Configuration version references.
- Recovery instructions.
- Service dependency metadata.
- Restoration verification records.

Keep encryption keys and other high-value secrets in their approved external key-management systems.

—

## 5. Backup Filename Convention

Use unique, server-generated filenames.

Recommended format:

```text
SYSTEM-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.<EXTENSION>
```

Examples:

```text
SYSTEM-BACKUP-20261222T120000Z-8f32a91c.archive
SYSTEM-BACKUP-20261222T120000Z-8f32a91c.manifest
SYSTEM-BACKUP-20261222T120000Z-8f32a91c.checksum
SYSTEM-BACKUP-20261222T120000Z-8f32a91c.signature
```

### 5.1 Naming requirements

- Use UTC timestamps.
- Use collision-resistant identifiers.
- Generate filenames on the server.
- Avoid personal information.
- Never include credentials or secrets.
- Prevent accidental overwriting.
- Use extensions that reflect actual file formats.
- Keep associated artifact identifiers consistent.

The example extensions are conventions and do not independently establish file format or validity.

—

## 6. Backup Lifecycle

Recommended system backup lifecycle:

```text
AUTHORIZED BACKUP REQUEST
          |
          v
SYSTEM RESOURCE IDENTIFICATION
          |
          v
BACKUP SCOPE VALIDATION
          |
          v
CONFIGURATION CAPTURE
          |
          v
BACKUP ARTIFACT GENERATION
          |
          v
COMPLETION VERIFICATION
          |
          v
COMPRESSION (IF REQUIRED)
          |
          v
ENCRYPTION (IF REQUIRED)
          |
          v
CHECKSUM GENERATION
          |
          v
MANIFEST VALIDATION
          |
          v
BACKUP INTEGRITY VERIFICATION
          |
          v
APPROVED SYSTEM BACKUP STORAGE
          |
          v
AUDIT RECORDING
```

A system backup must not be marked successful merely because an archive file exists.

—

## 7. Backup Creation Requirements

System backup creation must be controlled by an authorized backup process.

Requirements:

- Validate the backup request.
- Identify approved source resources.
- Verify source access permissions.
- Generate a unique backup identifier.
- Capture only approved resources.
- Avoid unnecessary secret collection.
- Handle file access errors.
- Handle storage failures.
- Complete archive generation.
- Verify the output.
- Record the operation result.

Where source files may change during backup, use a consistent capture strategy appropriate to the resource.

—

## 8. Configuration and Secret Protection

System backups may contain security-sensitive configuration.

### 8.1 Secret handling

Do not include plaintext versions of:

- Database passwords.
- API keys.
- Access tokens.
- Session secrets.
- Private signing keys.
- TLS private keys.
- Cloud credentials.
- Encryption keys.
- Recovery credentials.

Where restoration requires secrets, use approved secret-management and key-management services.

### 8.2 Configuration sanitization

Before backup:

- Identify secret-bearing configuration.
- Exclude unnecessary secret material.
- Replace sensitive values with approved references where practical.
- Validate sanitized output.
- Prevent secrets from entering manifests and logs.
- Preserve required configuration relationships.

Sanitization must not silently make a backup unusable for its intended recovery purpose.

—

## 9. Compression and Encryption

System backup artifacts may require compression and encryption.

### 9.1 Compression

- Use approved compression formats.
- Verify successful completion.
- Apply resource limits.
- Validate archive integrity.
- Prevent incomplete archives from being promoted.
- Avoid uncontrolled extraction.

### 9.2 Encryption

Confidential and restricted system backups must receive appropriate protection.

Requirements:

- Use approved encryption mechanisms.
- Keep encryption keys separate from backup archives.
- Restrict encryption and decryption permissions.
- Protect temporary plaintext data.
- Record encryption status in protected metadata.
- Verify encryption before promotion.

An encrypted backup is not automatically safe or recoverable.

—

## 10. Integrity Verification

System backups must be verified before being accepted as successful.

Recommended integrity mechanism:

**SHA-256**

Verify:

1. Backup job identity.
2. Archive completion.
3. Archive readability.
4. Archive format.
5. Expected source resources.
6. File size.
7. Checksum consistency.
8. Manifest consistency.
9. Encryption status.
10. Destination storage readiness.

A checksum mismatch must result in validation failure.

A checksum alone does not prove authenticity. Where required, use authenticated signatures with separately protected signing keys.

—

## 11. Manifest Requirements

Each approved system backup should have a corresponding manifest where required by the backup implementation.

Recommended metadata:

| Field | Description |
|—|—|
| `backup_id` | Unique system backup identifier |
| `backup_type` | System backup category |
| `created_at` | UTC creation timestamp |
| `source_reference` | Approved source reference |
| `artifact_filename` | Backup archive filename |
| `artifact_size_bytes` | Archive size |
| `checksum_algorithm` | Integrity algorithm |
| `checksum` | Artifact digest or protected checksum reference |
| `encryption_status` | Encryption state |
| `verification_status` | Integrity verification result |
| `backup_status` | Overall processing result |

Manifest metadata must not expose secrets or unnecessary infrastructure details.

—

## 12. Backup Processing States

Recommended states:

| State | Meaning |
|—|—|
| `created` | Backup job initialized |
| `capturing` | System resources being captured |
| `writing` | Backup artifact being written |
| `written` | Artifact generation completed |
| `compressing` | Compression in progress |
| `encrypting` | Encryption in progress |
| `verifying` | Integrity verification in progress |
| `validated` | Backup validation successful |
| `completed` | Backup accepted |
| `failed` | Backup operation failed |
| `cleanup_pending` | Temporary cleanup required |

The backup service must enforce valid state transitions.

A `completed` state should be recorded only after required validation and destination checks succeed.

—

## 13. Access Control

System backup access must follow least-privilege principles.

Recommended controls:

- Dedicated backup service identity.
- Restricted read permissions.
- Restricted write permissions.
- Controlled deletion permissions.
- Authorized restoration operators.
- Administrative approval where required.
- Access logging.
- Separation of backup and restoration responsibilities where practical.

Application users must not receive direct access to system backup artifacts.

Do not serve system backups through public static-file middleware.

—

## 14. Restoration Governance

System restoration must be performed through an authorized recovery procedure.

### 14.1 Pre-restoration checks

Before restoration:

1. Identify the required backup.
2. Verify backup integrity.
3. Verify authenticity where required.
4. Confirm compatibility with the target system.
5. Review service dependencies.
6. Confirm restoration authorization.
7. Assess potential data loss.
8. Preserve the current state where necessary.
9. Confirm recovery resources are available.

### 14.2 Restoration execution

- Use approved recovery procedures.
- Restrict restoration permissions.
- Avoid uncontrolled overwriting.
- Restore resources in dependency order.
- Record each restoration stage.
- Validate restored configuration.
- Verify service availability.
- Perform post-restoration security checks.

### 14.3 Restoration testing

Test restoration procedures periodically in an isolated environment.

A successful backup creation operation does not prove that system restoration will succeed.

—

## 15. Retention and Cleanup

System backup retention must follow approved operational, security and legal requirements.

Cleanup operations should:

- Identify eligible expired backups.
- Respect legal holds.
- Check recovery dependencies.
- Preserve required recovery points.
- Verify the exact deletion target.
- Prevent path traversal.
- Record deletion results.
- Report cleanup failures.

Do not delete the only available recovery copy without explicit authorization.

Do not use arbitrary deletion intervals without considering disaster recovery requirements.

—

## 16. Monitoring and Auditing

Monitor:

- System backup creation failures.
- Backup verification failures.
- Storage utilization.
- Unexpected file changes.
- Unauthorized access attempts.
- Encryption failures.
- Restoration failures.
- Retention and cleanup failures.
- Long-running backup operations.
- Unexpected backup size changes.

### 16.1 Audit metadata

Record:

- Backup identifier.
- Backup job identifier.
- Artifact filename.
- Creation timestamp.
- Backup type.
- Processing state.
- Verification result.
- Restoration result where applicable.
- Service or operator identity.
- Failure category.

Never log credentials, private keys, access tokens or backup contents.

### 16.2 Alert conditions

Configure alerts for:

- Failed system backups.
- Integrity verification failures.
- Unauthorized access.
- Unexpected artifact modifications.
- Encryption failures.
- Critical storage utilization.
- Failed restoration.
- Retention policy violations.

—

## 17. Filesystem Permissions

Apply restrictive filesystem permissions.

Example Linux configuration:

```bash
chmod 750 storage/backups/system
```

Example ownership configuration:

```bash
chown -R medorbits:medorbits storage/backups/system
```

Replace the example account and group with verified deployment identities.

Review permissions before applying recursive ownership or permission changes.

Backup artifacts must not be accessible through public web roots.

—

## 18. Git Version-Control Policy

The following may be tracked:

- `README.md`.
- `.gitkeep`.
- Approved non-sensitive documentation.

The following must not be committed:

- Production system backups.
- Sensitive configuration archives.
- Database credentials.
- Private keys.
- Access tokens.
- Session secrets.
- Cloud credentials.
- Encryption key material.
- Confidential infrastructure metadata.

Git is not a production backup repository.

Git ignore rules do not remove previously tracked files and do not provide encryption or access control.

—

## 19. Operational Readiness Checklist

### Backup creation

- [ ] Backup scope is documented.
- [ ] Authorized backup service is configured.
- [ ] Unique filenames are generated.
- [ ] Backup completion is verified.
- [ ] Source consistency is considered.
- [ ] Backup failures are recorded.

### Security

- [ ] Backup access is restricted.
- [ ] Sensitive configuration is protected.
- [ ] Plaintext secrets are excluded where possible.
- [ ] Encryption requirements are implemented.
- [ ] Keys are stored separately.
- [ ] Public access is prevented.

### Integrity and recovery

- [ ] Checksum verification is implemented.
- [ ] Manifest validation is implemented.
- [ ] Backup format is validated.
- [ ] Restoration procedures are documented.
- [ ] Restoration testing is scheduled.
- [ ] Recovery dependencies are identified.

### Operations

- [ ] Retention policy is configured.
- [ ] Monitoring is enabled.
- [ ] Alerts are configured.
- [ ] Cleanup is controlled.
- [ ] Audit records are protected.

### Repository hygiene

- [ ] Runtime backup artifacts are excluded from Git.
- [ ] Documentation remains tracked.
- [ ] Flat-directory architecture is maintained.
- [ ] No sensitive production data is committed.

—

## 20. Related Documentation

| File | Responsibility |
|—|—|
| `/storage/README.md` | Central storage architecture |
| `/storage/.gitignore` | Storage Git exclusion policy |
| `/storage/backups/README.md` | Backup governance |
| `/storage/backups/system/.gitkeep` | System backup directory governance |
| `/storage/backups/temporary/README.md` | Temporary backup storage governance |
| `/storage/backups/temporary/` | Intermediate backup processing |

—

## 21. Limitations and Governance

This document defines the architecture and operational requirements for system backup storage.

It does not independently implement:

- System backup scheduling.
- Configuration capture.
- Archive generation.
- Encryption.
- Integrity verification.
- Access control.
- Retention enforcement.
- Restoration.
- Disaster recovery.
- Monitoring.

These capabilities must be implemented and tested by the relevant backup services and deployment infrastructure.

### 21.1 Change management

Changes to system backup architecture must:

1. Identify affected system resources.
2. Assess confidentiality and integrity risks.
3. Review backup scope.
4. Review secret-handling requirements.
5. Review encryption and key-management arrangements.
6. Review retention and recovery requirements.
7. Update operational procedures.
8. Add or update automated tests.
9. Obtain appropriate approval before production deployment.

### 21.2 Documentation maintenance

Review this document whenever:

- System architecture changes.
- Deployment configuration changes.
- New infrastructure components are introduced.
- Backup formats change.
- Encryption requirements change.
- Restoration procedures change.
- Retention policies change.

—

**Maintained by:** MedOrbits Global Project Maintainers  
**Directory:** `/storage/backups/system/`  
**Document Version:** 2.0.0  
**Policy:** `MO-BACKUP-SYSTEM-README-002`  
**End of Document**
