# Central Backup Manifests

**Policy ID:** MO-BACKUP-MANIFEST-README-001  
**Version:** 1.0.0  
**Classification:** Internal  
**Scope:** Centralized Backup Metadata Management

## 1. Purpose

Stores centralized manifests describing finalized PostgreSQL, MySQL, MongoDB, and system backup artifacts, including their metadata and integrity references.

## 2. Manifest Requirements

Each manifest must identify:

- Unique backup identifier.
- Source database or system.
- Exact backup filename and format.
- Backup creation timestamp in UTC.
- Backup file size in bytes.
- SHA-256 checksum reference.
- Backup completion and verification status.
- Associated recovery references, where applicable.

## 3. Naming Convention

`<SOURCE>-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest`

Examples:

- `POSTGRESQL-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest`
- `MYSQL-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest`
- `MONGODB-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest`

## 4. Validation and Integrity

- Generate manifests only after backup finalization.
- Validate required fields and data types.
- Confirm referenced backup artifacts exist.
- Verify consistency with associated checksum records.
- Reject incomplete or inconsistent manifests.
- Never fabricate metadata or verification results.

## 5. Security

- Restrict access to authorized backup services.
- Protect manifests against unauthorized modification or deletion.
- Never store credentials, tokens, or private keys.
- Apply approved retention and audit requirements.

## 6. Git Policy

Track only:

- `README.md`
- `.gitkeep`

Never commit production manifest records to Git.

## 7. Implementation Responsibility

The backup management service is responsible for centralized manifest generation, validation, integrity association, metadata management, and retention.

**Acceptance requirement:** Every manifest must accurately describe an existing, finalized backup artifact and its associated integrity records.
