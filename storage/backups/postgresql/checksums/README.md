# PostgreSQL Backup Checksum Management

**Policy ID:** MO-POSTGRESQL-CHECKSUM-README-001  
**Version:** 2.0.0  
**Classification:** Internal  
**Scope:** PostgreSQL Backup Integrity and Verification  
**Directory:** `storage/backups/postgresql/checksums/`

## 1. Purpose

This directory stores checksum records associated with PostgreSQL backup artifacts. Its purpose is to support backup integrity verification, detect accidental corruption, and identify unauthorized or unexpected modifications before restoration.

## 2. Directory Governance

The following requirements apply:

- Maintain a flat directory structure.
- Do not create nested directories.
- Generate checksum records only after backup artifacts are finalized.
- Use SHA-256 as the mandatory digest algorithm.
- Maintain one checksum record per backup artifact.
- Ensure backup and checksum identifiers match.
- Never overwrite an existing checksum record without an approved regeneration process.

## 3. Naming Convention

Use the following naming format:

`POSTGRESQL-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum`

Requirements:

- Timestamp must use UTC.
- Unique identifiers must not be reused.
- The checksum filename must correspond to its target backup artifact.

## 4. Checksum Record Requirements

Each record must contain:

| Field | Requirement |
|—|—|
| `backup_id` | Unique backup identifier |
| `target_filename` | Exact backup filename |
| `algorithm` | `SHA-256` |
| `digest` | Complete SHA-256 hexadecimal digest |
| `size_bytes` | Backup file size in bytes |
| `created_at` | UTC timestamp in ISO 8601 format |
| `verification_status` | Current verification outcome |

Checksum records must use a consistent, machine-readable format and pass schema validation before acceptance.

## 5. Integrity Verification

Checksum verification is mandatory before a backup is approved for restoration.

Verification procedure:

1. Confirm that the referenced backup artifact exists.
2. Validate the checksum record and required fields.
3. Confirm that the algorithm is SHA-256.
4. Recalculate the digest from the backup artifact.
5. Compare the calculated digest with the recorded digest.
6. Verify the backup file size.
7. Reject the artifact if any verification step fails.

Example:

```bash
sha256sum POSTGRESQL-BACKUP-<UTC-TIMESTAMP>-<UNIQUE-ID>.archive
```

A failed verification must prevent the backup from entering the restoration workflow until the issue is investigated and resolved.

## 6. Security Requirements

- Apply least-privilege filesystem permissions.
- Restrict checksum creation and modification to authorized backup processes.
- Prevent unauthorized deletion or replacement of checksum records.
- Never store credentials, access tokens, encryption keys, or private signing keys in this directory.
- Protect checksum records through appropriate access controls and backup retention policies.
- Use digital signatures or independently protected integrity records when authenticity and tamper evidence are required.

**Security limitation:** A checksum verifies data consistency against a trusted digest. It does not independently establish backup authenticity, source identity, or restoration capability.

## 7. Version Control Policy

The following files may be tracked:

- `README.md`
- `.gitkeep`

Production checksum records must remain outside version control.

Ensure repository ignore rules prevent accidental commits of operational checksum records.

## 8. Validation

Run the following checks from the repository root:

```bash
git diff —check

git status —short storage/backups/postgresql/checksums/

find storage/backups/postgresql/checksums \
  -mindepth 1 -maxdepth 1 -type d -print
```

The directory validation must return no nested directories.

## 9. Implementation Responsibility

This directory defines checksum storage, naming, governance, and verification requirements.

The PostgreSQL backup service is responsible for:

- Generating SHA-256 digests.
- Creating checksum records.
- Validating record structure.
- Verifying backup integrity.
- Recording verification outcomes.
- Preventing unverified artifacts from entering restoration workflows.

Checksum generation and verification must be performed against actual backup files. Placeholder digests or manually fabricated verification results must never be treated as valid integrity evidence.

## 10. Compliance

All PostgreSQL backup processes using this directory must comply with this policy.

Any integrity verification failure must be logged, investigated, and resolved before the affected backup is considered eligible for restoration.
