# PostgreSQL Write-Ahead Log (WAL) Archives

**Policy ID:** MO-POSTGRESQL-WAL-README-001  
**Version:** 1.0.0  
**Classification:** Internal

## 1. Purpose

Stores archived PostgreSQL Write-Ahead Log (WAL) segments required for point-in-time recovery (PITR), database restoration, and disaster recovery.

## 2. Storage Requirements

- Preserve original PostgreSQL WAL filenames.
- Store only successfully archived WAL segments.
- Maintain WAL sequence and timeline integrity.
- Prevent unauthorized modification or deletion.
- Keep archive operations independent of application deployments.

## 3. Integrity and Recovery

- Verify archived WAL files before recovery use.
- Maintain required WAL segments for each supported recovery point.
- Monitor archive failures and storage capacity.
- Test WAL availability through periodic recovery exercises.
- Never assume a base backup is recoverable without its required WAL history.

## 4. Security

- Restrict access to authorized backup and recovery services.
- Encrypt WAL archives at rest and during transfer.
- Protect archive files against unauthorized alteration.
- Never store credentials, tokens, or private keys here.

## 5. Retention and Deletion

- Follow the approved PostgreSQL retention policy.
- Preserve WAL segments required by retained base backups.
- Delete segments only after dependency and recovery requirements are verified.
- Record and audit authorized cleanup operations.

## 6. Git Policy

Track only:

- `README.md`
- `.gitkeep`

Never commit production WAL segments or operational archive data to Git.

## 7. Implementation Responsibility

The PostgreSQL backup service is responsible for WAL archiving, monitoring, integrity verification, retention, and recovery coordination.

**Recovery requirement:** WAL archives must remain available and consistent with the corresponding base backup for successful point-in-time recovery.
