# PostgreSQL Backup Management

**Policy ID:** MO-POSTGRESQL-BACKUP-README-001  
**Version:** 2.0.0  
**Classification:** Internal  
**Scope:** Database Backup, Integrity and Recovery

## 1. Purpose

Defines the storage structure and operational requirements for PostgreSQL database backups, WAL archives, integrity records, and restoration evidence.

## 2. Directory Structure

| Directory | Responsibility |
|—|—|
| `dumps/` | Finalized database backup artifacts |
| `wal/` | Archived Write-Ahead Log segments |
| `temporary/` | Temporary backup-processing files |
| `checksums/` | SHA-256 integrity records |
| `manifests/` | Backup metadata and recovery references |
| `logs/` | Backup and recovery operation logs |
| `restore-tests/` | Restoration test evidence |

## 3. Backup Requirements

- Generate backups through the approved PostgreSQL backup service.
- Use unique identifiers and UTC timestamps.
- Store only finalized and validated backup artifacts.
- Generate SHA-256 checksums and corresponding manifests.
- Preserve required WAL segments for point-in-time recovery.
- Verify backup integrity before restoration.

## 4. Security

- Encrypt backup artifacts at rest and during transfer.
- Apply least-privilege filesystem permissions.
- Restrict access to authorized services and personnel.
- Never store credentials, tokens, or private keys in backup directories.
- Protect backup artifacts and metadata against unauthorized modification or deletion.

## 5. Retention and Recovery

- Follow approved backup and WAL retention schedules.
- Preserve dependencies required for point-in-time recovery.
- Monitor backup failures and storage capacity.
- Conduct periodic restoration tests in isolated environments.
- Retain genuine restoration evidence for audit purposes.

## 6. Git Policy

Only documentation and directory markers may be tracked.

Production backups, WAL archives, checksum records, manifests, logs, temporary files, and restoration evidence must remain outside version control.

## 7. Implementation Responsibility

The PostgreSQL backup service is responsible for:

- Backup generation and scheduling.
- Compression and encryption.
- WAL archiving.
- Checksum and manifest generation.
- Integrity verification.
- Retention and cleanup.
- Restoration and recovery testing.
- Operational monitoring and logging.

## 8. Compliance

All PostgreSQL backup operations must comply with this policy and applicable security, retention, and disaster recovery requirements.

**Recovery principle:** A backup is not considered recovery-ready until its integrity, required WAL dependencies, and restoration capability have been verified.
