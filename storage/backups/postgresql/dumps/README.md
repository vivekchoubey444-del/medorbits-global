# PostgreSQL Backup Dumps

**Policy ID:** MO-POSTGRESQL-DUMP-README-001  
**Version:** 2.0.0  
**Classification:** Internal  
**Scope:** PostgreSQL Backup and Recovery

## 1. Purpose

Stores finalized PostgreSQL database backup dump artifacts for controlled data recovery, disaster recovery, and business continuity operations.

## 2. Directory Requirements

- Maintain a flat directory structure.
- Store only completed and validated backup artifacts.
- Assign a unique identifier to every backup.
- Use UTC timestamps for backup naming.
- Apply restricted filesystem permissions.
- Enforce approved retention and secure deletion policies.

## 3. Naming Convention

`POSTGRESQL-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.dump`

Backup identifiers must be unique and consistent across associated checksum and manifest records.

## 4. Integrity and Validation

- Generate a SHA-256 checksum after backup finalization.
- Store corresponding checksum records in `../checksums/`.
- Validate backup integrity before restoration.
- Reject incomplete, corrupted, or unverified artifacts.
- Perform periodic restoration tests to confirm recoverability.

## 5. Security

- Encrypt backup artifacts at rest and during transfer.
- Restrict access to authorized backup and recovery services.
- Never store credentials, access tokens, or private keys in this directory.
- Never commit production backup artifacts to Git.
- Protect backups against unauthorized modification and deletion.

## 6. Version Control

Track only:

- `README.md`
- `.gitkeep`

Exclude all production backup dump files through repository ignore rules.

## 7. Implementation Responsibility

The PostgreSQL backup service is responsible for backup generation, validation, compression, encryption, checksum generation, retention, and restoration.

Only verified backup artifacts may be approved for restoration.

## 8. Compliance

All backup operations must follow this policy and the applicable security, retention, and disaster recovery requirements.
