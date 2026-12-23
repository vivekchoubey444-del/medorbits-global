# MongoDB Backup Checksums

**Policy ID:** MO-MONGODB-CHECKSUM-README-001  
**Version:** 1.0.0  
**Classification:** Internal

## 1. Purpose

Stores checksum records for finalized MongoDB backup artifacts to support integrity verification and corruption detection.

## 2. Checksum Requirements

- Use SHA-256 as the mandatory digest algorithm.
- Generate checksums after backup finalization.
- Maintain one checksum record per backup artifact.
- Use matching backup identifiers and UTC timestamps.
- Record the exact backup filename, digest, file size, and creation timestamp.
- Validate checksum metadata before acceptance.

## 3. Naming Convention

`MONGODB-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum`

## 4. Verification

Before restoration:

1. Confirm the backup artifact exists.
2. Validate its checksum record.
3. Recalculate the SHA-256 digest.
4. Compare the calculated and recorded digests.
5. Confirm the backup file size.
6. Reject the backup if verification fails.

## 5. Security

- Restrict access to authorized backup services.
- Protect checksum records against unauthorized modification.
- Never store credentials, tokens, or private keys.
- Use digital signatures or independently protected integrity records when authenticity is required.

A checksum alone does not prove backup authenticity or restorability.

## 6. Git Policy

Track only:

- `README.md`
- `.gitkeep`

Exclude all production checksum records from version control.

## 7. Implementation Responsibility

The MongoDB backup service is responsible for checksum generation, metadata validation, integrity verification, and reporting.

Only successfully verified backups may proceed to the restoration workflow.
