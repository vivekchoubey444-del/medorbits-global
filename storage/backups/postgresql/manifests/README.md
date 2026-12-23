# PostgreSQL Backup Manifests

**Policy ID:** MO-POSTGRESQL-MANIFEST-README-001  
**Version:** 1.0.0  
**Classification:** Internal

## 1. Purpose

Stores PostgreSQL backup manifest records describing backup artifacts, metadata, integrity references, and recovery requirements.

## 2. Manifest Requirements

Each manifest must identify:

- Unique backup identifier.
- Exact backup filename and format.
- Backup creation timestamp in UTC.
- Backup file size in bytes.
- Database and backup type.
- SHA-256 checksum reference.
- Backup completion status.
- Associated WAL or recovery references, where applicable.

## 3. Naming Convention

`POSTGRESQL-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest`

Manifest identifiers must match their corresponding backup and integrity records.

## 4. Validation and Integrity

- Generate manifests only after backup finalization.
- Validate required fields and data types.
- Confirm referenced backup artifacts exist.
- Verify consistency with associated checksum records.
- Reject incomplete, inconsistent, or invalid manifests.
- Never fabricate metadata or verification results.

## 5. Security

- Restrict access to authorized backup services.
- Protect manifests against unauthorized modification or deletion.
- Never store credentials, access tokens, or private keys.
- Apply approved retention and audit requirements.

## 6. Git Policy

Track only:

- `README.md`
- `.gitkeep`

Never commit production manifest records to Git.

## 7. Implementation Responsibility

The PostgreSQL backup service is responsible for manifest generation, validation, integrity association, recovery metadata management, and retention.

**Acceptance requirement:** A manifest must accurately describe an existing, finalized backup artifact and its associated integrity records.
