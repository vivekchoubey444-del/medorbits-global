# Central Backup Checksum Management

**Policy ID:** MO-BACKUP-CHECKSUM-README-001  
**Version:** 1.0.0  
**Classification:** Internal  
**Scope:** Database, System and File Backup Integrity

## 1. Purpose

Stores centralized checksum records for finalized PostgreSQL, MySQL, MongoDB, system, and application file backups to support integrity verification and corruption detection.

## 2. Checksum Requirements

- Use SHA-256 as the mandatory digest algorithm.
- Generate checksums after backup finalization.
- Maintain one checksum record per backup artifact.
- Use unique backup identifiers and UTC timestamps.
- Record the exact artifact filename, digest, file size, and creation timestamp.
- Maintain consistency with corresponding backup manifests.
- Validate checksum metadata before acceptance.

## 3. Naming Convention

`<SOURCE>-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum`

Examples:

- `POSTGRESQL-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum`
- `MYSQL-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum`
- `MONGODB-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum`
- `FILES-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum`

## 4. Verification

Before restoration:

1. Confirm the referenced backup artifact exists.
2. Validate its checksum metadata.
3. Recalculate the SHA-256 digest.
4. Compare the calculated and recorded digests.
5. Confirm the backup file size.
6. Reject the artifact if verification fails.

## 5. Security

- Restrict access to authorized backup services.
- Protect checksum records against unauthorized modification or deletion.
- Never store credentials, tokens, or private keys.
- Use digital signatures or independently protected integrity records when authenticity is required.

A checksum alone does not establish backup authenticity or restorability.

## 6. Git Policy

Track only:

- `README.md`
- `.gitkeep`

Exclude all production checksum records from version control.

## 7. Implementation Responsibility

The backup management service is responsible for checksum generation, metadata validation, integrity verification, and reporting.

**Acceptance requirement:** Only successfully verified backup artifacts may proceed to the restoration workflow.
