# Application Backup Manifests

**Policy ID:** MO-APPLICATION-MANIFEST-README-001  
**Version:** 1.0.0  
**Classification:** Internal  
**Scope:** Application Backup Metadata and Recovery References

## 1. Purpose

Stores manifests describing finalized application backup artifacts, their metadata, integrity references, and recovery requirements.

## 2. Manifest Requirements

Each manifest must identify:

- Unique backup identifier.
- Application or source component.
- Exact backup filename and format.
- Backup creation timestamp in UTC.
- Backup file size in bytes.
- SHA-256 checksum reference.
- Backup completion and verification status.
- Associated recovery references, where applicable.

## 3. Naming Convention

`APPLICATION-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest`

Manifest identifiers must match their corresponding backup and checksum records.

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

The application backup service is responsible for manifest generation, validation, integrity association, recovery metadata management, and retention.

**Acceptance requirement:** Every manifest must accurately describe an existing, finalized application backup and its associated integrity records.
