# MedOrbits Global — Backup Storage Architecture

**Project:** MedOrbits Global  
**Directory:** `/storage/backups/`  
**Document Version:** 3.0.0  
**Policy:** `MO-STORAGE-BACKUPS-003`  
**Classification:** Restricted — Backup and Recovery Documentation  
**Status:** Active Documentation  
**Owner:** MedOrbits Global Engineering

—

## 1. Purpose

The `/storage/backups/` directory defines the organization and governance requirements for application backup and recovery artifacts.

It provides a centralized framework for protecting:

- Database records.
- Student and applicant information.
- Application documents and attachments.
- Academic and identity records.
- Generated certificates and receipts.
- Application configuration required for recovery.
- Storage metadata and indexes.
- Operational recovery manifests.
- Approved system-level backup artifacts.

The backup architecture is intended to support data integrity, business continuity, disaster recovery and controlled restoration.

**Important:** This document defines backup architecture and governance. It does not independently execute backups, encrypt files, schedule jobs, replicate data or guarantee successful restoration.

—

## 2. Backup Architecture Principles

All backup implementations must follow these principles:

1. **Confidentiality:** Protect backup contents from unauthorized access.
2. **Integrity:** Verify backup artifacts using cryptographic checksums.
3. **Recoverability:** Test restoration rather than relying only on successful backup creation.
4. **Consistency:** Coordinate database records with referenced application files.
5. **Isolation:** Separate backup access from ordinary application access.
6. **Encryption:** Protect sensitive backups at rest and in transit.
7. **Retention:** Apply documented and approved retention schedules.
8. **Traceability:** Record backup creation, verification and restoration events.
9. **Least privilege:** Restrict backup operations to authorized services and operators.
10. **Resilience:** Maintain recovery copies independent of the primary storage environment.

—

## 3. Recommended Directory Structure

```text
backups/
├── README.md
├── .gitkeep
│
├── postgresql/
│   ├── README.md
│   ├── .gitignore
│   ├── .gitkeep
│   ├── dumps/
│   ├── wal/
│   ├── manifests/
│   ├── checksums/
│   ├── restore-tests/
│   ├── logs/
│   └── temporary/
│
├── mysql/
│   ├── README.md
│   ├── .gitkeep
│   ├── dumps/
│   ├── manifests/
│   ├── checksums/
│   ├── restore-tests/
│   ├── logs/
│   └── temporary/
│
├── mongodb/
│   ├── README.md
│   ├── .gitkeep
│   ├── dumps/
│   ├── manifests/
│   ├── checksums/
│   ├── restore-tests/
│   ├── logs/
│   └── temporary/
│
├── application/
│   ├── README.md
│   ├── .gitkeep
│   ├── configuration/
│   ├── metadata/
│   └── manifests/
│
├── files/
│   ├── README.md
│   ├── .gitkeep
│   ├── uploads/
│   ├── private/
│   ├── generated/
│   └── metadata/
│
├── system/
│   ├── README.md
│   └── .gitkeep
│
├── manifests/
│   ├── README.md
│   └── .gitkeep
│
├── checksums/
│   ├── README.md
│   └── .gitkeep
│
├── restore-tests/
│   ├── README.md
│   └── .gitkeep
│
├── logs/
│   ├── README.md
│   └── .gitkeep
│
└── temporary/
    ├── README.md
    └── .gitkeep
```

This structure is a logical recommendation, not a requirement to create every directory.

Create database-specific directories only when the corresponding database engine is deployed.

The actual backup implementation may use local persistent storage, encrypted object storage, a dedicated backup service or another approved backend.

—

## 4. Backup Categories

### 4.1 Database backups

Database backups protect application records, including:

- User accounts.
- Student profiles.
- Applicant information.
- Application records.
- Admission and counselling records.
- Payment and transaction references.
- Document metadata.
- Notification records.
- Administrative configuration.
- Audit records.

Database backups must follow database-specific consistency and recovery procedures.

### 4.2 File backups

File backups protect application-managed files, including:

- Uploaded student documents.
- Academic certificates.
- Identity documents.
- Admission attachments.
- Private administrative records.
- Generated certificates.
- Payment receipts.
- Application exports.

Database metadata and associated files must be recoverable as a consistent application state.

### 4.3 Application backups

Application backups may include approved recovery-critical resources:

- Deployment configuration.
- Non-secret application configuration.
- Required migration metadata.
- Storage metadata.
- Application release identifiers.
- Approved service configuration.

Do not copy secrets, credentials or encryption keys into ordinary application backup archives.

### 4.4 System backups

System backups may include approved infrastructure recovery artifacts.

They should be maintained separately from application-level backups and protected according to infrastructure security requirements.

—

## 5. Backup Classification

Backup artifacts inherit the classification of the most sensitive data they contain.

| Classification | Example | Protection |
|—|—|—|
| Public | Approved public assets | Controlled access |
| Internal | Non-sensitive operational configuration | Restricted operational access |
| Confidential | Application and student records | Encryption and authorization |
| Restricted | Identity records, credentials and security evidence | Enhanced isolation and access control |

A backup containing confidential or restricted records must never be treated as public merely because it is stored in a backup directory.

—

## 6. Database Backup Strategy

Database-specific backup strategies must be documented separately.

### 6.1 PostgreSQL

Recommended location:

```text
backups/postgresql/
```

PostgreSQL backup planning should consider:

- Logical backups using appropriate PostgreSQL tools.
- Physical backups where required.
- WAL archiving.
- Point-in-time recovery.
- Backup consistency.
- Database version compatibility.
- Role and permission recovery.
- Extension compatibility.
- Restoration testing.

Related documentation:

```text
backups/postgresql/README.md
```

### 6.2 MySQL and MariaDB

Recommended location:

```text
backups/mysql/
```

Backup planning should consider:

- Logical database exports.
- Transaction consistency.
- InnoDB backup requirements.
- Binary log retention where required.
- Character sets and collations.
- Database users and privileges.
- Restoration compatibility.

### 6.3 MongoDB

Recommended location:

```text
backups/mongodb/
```

Backup planning should consider:

- Logical backups.
- Replica-set consistency.
- Oplog recovery where applicable.
- Database and collection restoration.
- Index restoration.
- Authentication and authorization configuration.

### 6.4 Database engine policy

Do not run backup procedures for database engines that are not deployed.

The directory structure must not be interpreted as evidence that PostgreSQL, MySQL or MongoDB is active.

—

## 7. Backup Types

### 7.1 Full backup

Captures the complete defined backup scope.

Advantages:

- Straightforward restoration.
- Complete recovery baseline.
- Useful for periodic recovery points.

Considerations:

- Larger storage requirements.
- Longer backup duration.
- Greater data-transfer requirements.

### 7.2 Incremental backup

Captures changes since the applicable previous backup.

Advantages:

- Reduced storage consumption.
- Reduced backup transfer volume.

Considerations:

- Restoration may depend on multiple backup artifacts.
- Backup chain integrity must be verified.
- Missing intermediate artifacts can prevent recovery.

### 7.3 Differential backup

Captures changes relative to a full backup.

Advantages:

- Fewer restoration dependencies than a long incremental chain.
- Useful for selected database backup strategies.

Considerations:

- Backup size can grow between full backups.
- The correct full backup must remain available.

### 7.4 Transaction-log backup

Where supported, transaction-log backups provide more granular recovery points.

Examples include:

- PostgreSQL WAL.
- MySQL binary logs.
- MongoDB oplog-based recovery.

These artifacts require database-specific handling and must not be treated as interchangeable file archives.

—

## 8. Backup Naming Convention

Use unique, machine-generated backup identifiers.

Recommended format:

```text
<ENGINE>-<BACKUP-TYPE>-<UTC-TIMESTAMP>-<IDENTIFIER>
```

Examples:

```text
POSTGRESQL-FULL-20261222T120000Z-001.dump
MYSQL-FULL-20261222T120000Z-001.sql.gz
MONGODB-FULL-20261222T120000Z-001.archive.gz
```

### 8.1 Naming requirements

- Use UTC timestamps.
- Use unique identifiers.
- Include the backup engine.
- Include the backup type.
- Avoid personal information.
- Avoid credentials and secrets.
- Avoid ambiguous backup generations.
- Keep filenames independent of authorization.

The actual extension must reflect the format produced by the backup tool.

A filename extension is not proof that an artifact is valid or recoverable.

—

## 9. Backup Metadata and Manifests

Each completed backup should have an associated manifest.

Recommended fields:

| Field | Description |
|—|—|
| `backup_id` | Unique backup identifier |
| `backup_type` | Full, incremental, differential or log |
| `source_system` | Source system identifier |
| `database_engine` | Database engine where applicable |
| `created_at` | Backup creation timestamp |
| `completed_at` | Backup completion timestamp |
| `status` | Backup lifecycle status |
| `storage_key` | Internal backup location |
| `size_bytes` | Backup artifact size |
| `checksum_algorithm` | Checksum algorithm |
| `checksum` | Calculated checksum |
| `encrypted` | Encryption status |
| `encryption_key_reference` | External key reference, not the key |
| `application_version` | Related application release |
| `database_version` | Database version |
| `retention_until` | Planned retention boundary |
| `verified_at` | Last integrity verification |
| `restore_tested_at` | Last successful restoration test |

This is a suggested metadata model, not a declaration that a matching database table already exists.

### 9.1 Manifest security

Manifests must not contain:

- Database passwords.
- Encryption keys.
- Access tokens.
- Private credentials.
- Unnecessary personal information.
- Secret connection strings.

### 9.2 Manifest integrity

- Validate required fields.
- Associate manifests with exact backup identifiers.
- Verify checksums against the corresponding artifacts.
- Prevent unauthorized manifest modification.
- Record verification results.
- Preserve relevant recovery dependencies.

—

## 10. Backup Integrity Verification

Integrity verification is mandatory for backup artifacts before restoration.

Recommended checks:

1. Confirm the artifact exists.
2. Verify the expected file size.
3. Calculate the checksum.
4. Compare it with the trusted manifest.
5. Confirm encryption metadata.
6. Validate the backup format.
7. Check required recovery dependencies.
8. Record the verification result.

### 10.1 Checksum policy

SHA-256 is recommended for file-integrity verification.

A checksum mismatch must result in a failed verification state.

Do not restore an artifact with an unresolved integrity failure.

A checksum establishes consistency with a previously recorded value. It does not prove the artifact is authentic if the manifest and artifact have both been modified.

Where appropriate, protect manifests through signed records or an independently controlled integrity system.

—

## 11. Encryption and Backup Security

All confidential and restricted backups must receive appropriate protection.

Recommended controls:

- Encryption at rest.
- TLS for network transfers.
- Restricted backup service accounts.
- Secure key management.
- Key rotation procedures.
- Separate key recovery procedures.
- Access auditing.
- Backup isolation.
- Restricted restoration permissions.
- Secure temporary-file handling.

### 11.1 Encryption-key management

Encryption keys must be stored separately from the backup artifacts they protect.

Define:

- Key generation.
- Key storage.
- Key access.
- Key rotation.
- Key revocation.
- Key recovery.
- Emergency access.
- Audit requirements.

Do not hardcode encryption keys in source code or commit them to Git.

### 11.2 Backup isolation

Backup storage should be protected from compromise of the primary application environment.

Consider:

- Separate storage credentials.
- Separate backup service identities.
- Restricted network access.
- Independent backup copies.
- Immutable or protected backup retention where supported.
- Off-site recovery copies.
- Independent administrative access.

—

## 12. Backup Scheduling

Backup schedules must be defined according to business requirements and approved recovery objectives.

A recommended planning model:

| Backup category | Scheduling approach |
|—|—|
| Critical database | Frequent backups and transaction-log protection where supported |
| Application files | Scheduled backups with change-aware synchronization |
| Generated documents | Scheduled or event-driven backups |
| Configuration | Backup after approved configuration changes |
| Operational metadata | Scheduled backups |
| System recovery | Infrastructure-specific backup schedule |

The actual frequency must be configured based on:

- Data criticality.
- Acceptable data loss.
- Storage capacity.
- Database capabilities.
- Application transaction volume.
- Backup duration.
- Recovery requirements.

Do not treat this table as an active schedule.

—

## 13. Retention Policy

Backup retention must be documented and approved.

Retention should consider:

- Business requirements.
- Applicable legal obligations.
- Contractual obligations.
- Data classification.
- Backup storage capacity.
- Recovery objectives.
- Security incident requirements.

### 13.1 Retention lifecycle

Recommended backup states:

| State | Meaning |
|—|—|
| `scheduled` | Backup job planned |
| `running` | Backup operation in progress |
| `completed` | Backup creation completed |
| `verifying` | Integrity verification in progress |
| `verified` | Integrity checks passed |
| `failed` | Backup operation failed |
| `restore_testing` | Restoration test in progress |
| `restore_tested` | Restoration test completed successfully |
| `expired` | Retention period ended |
| `deletion_pending` | Authorized deletion pending |
| `deleted` | Artifact deleted |

### 13.2 Retention requirements

- Do not delete the only verified recovery copy.
- Do not remove required incremental-chain dependencies.
- Do not delete transaction logs needed for point-in-time recovery.
- Respect legal holds.
- Verify replacement recovery points before deleting older artifacts.
- Record deletion operations.
- Account for off-site and replicated copies.

### 13.3 Retention register

Maintain an approved retention schedule identifying:

- Backup category.
- Data owner.
- Retention period.
- Recovery requirements.
- Deletion authority.
- Legal-hold requirements.
- Archive location.
- Verification requirements.

Do not invent retention periods without approval.

—

## 14. Backup and Application File Consistency

MedOrbits application records may reference documents stored outside the database.

Therefore, database and file backups must be coordinated.

### 14.1 Consistency requirements

A recovery operation must avoid:

- Restoring metadata that points to missing documents.
- Restoring documents without corresponding metadata.
- Restoring mismatched document versions.
- Mixing incompatible backup generations.
- Reintroducing records that were deleted before the recovery point.

### 14.2 Recommended coordination

Use a documented backup coordination strategy that identifies:

- Database recovery point.
- File-storage recovery point.
- Metadata recovery point.
- Application release identifier.
- Backup manifest references.
- Required transaction-log dependencies.

### 14.3 Recovery validation

After restoration, verify:

- Referenced files exist.
- Document metadata matches stored artifacts.
- Checksums match trusted values.
- Tenant and ownership relationships remain valid.
- Required application services can retrieve authorized documents.

—

## 15. Restore Testing

A backup is not considered operationally reliable solely because the backup command completed successfully.

Restoration testing must be performed in an isolated environment.

### 15.1 Restore test procedure

1. Select an approved backup.
2. Verify its manifest.
3. Verify its checksum.
4. Confirm encryption and key availability.
5. Prepare an isolated recovery environment.
6. Restore using the appropriate database or storage tool.
7. Validate database integrity.
8. Validate file integrity.
9. Validate application-level relationships.
10. Measure recovery duration.
11. Record test results.
12. Clean up the test environment securely.

### 15.2 Restore test results

Recommended result fields:

- Test identifier.
- Backup identifier.
- Test environment.
- Operator reference.
- Started timestamp.
- Completed timestamp.
- Integrity result.
- Database validation result.
- File validation result.
- Application validation result.
- Actual recovery duration.
- Failure details.
- Approval status.

### 15.3 Failed restoration

A failed restore test must:

- Be recorded.
- Be investigated.
- Identify missing dependencies.
- Identify encryption or compatibility failures.
- Trigger remediation.
- Prevent the artifact from being treated as verified for recovery until resolved.

—

## 16. Disaster Recovery

A production recovery plan should include:

1. Identify the affected system.
2. Contain unauthorized access where applicable.
3. Preserve security incident evidence.
4. Identify the most recent verified recovery point.
5. Verify the selected backup.
6. Confirm encryption-key availability.
7. Restore into an isolated environment.
8. Validate database and file consistency.
9. Verify application functionality.
10. Confirm access controls and tenant isolation.
11. Obtain production restoration authorization.
12. Document the recovery operation.

### 16.1 Recovery objectives

| Metric | Description |
|—|—|
| RPO | Maximum acceptable data loss measured in time |
| RTO | Target time to restore service |
| Recovery point | Selected backup state |
| Recovery scope | Database, files, metadata or complete application |
| Recovery owner | Authorized recovery operator |

Actual RPO and RTO values must be approved by the project and operations owners.

### 16.2 Recovery scenarios

Plan for:

- Database corruption.
- Accidental deletion.
- Storage-volume failure.
- Application deployment failure.
- Ransomware or destructive compromise.
- Cloud storage outage.
- Credential compromise.
- Regional infrastructure failure.
- Inconsistent database and file restoration.

### 16.3 Recovery authorization

Production restoration must have:

- A documented reason.
- An authorized operator.
- A verified recovery point.
- Confirmed backup integrity.
- An approved recovery procedure.
- A contingency or rollback plan.
- Recorded validation results.

—

## 17. Backup Access Control

Backup access must be more restrictive than ordinary application file access.

Recommended roles:

| Role | Suggested responsibility |
|—|—|
| Backup service | Automated backup creation |
| Database operator | Database backup and restoration |
| Infrastructure operator | Backup infrastructure maintenance |
| Security operator | Security review and incident handling |
| Recovery approver | Authorization of production recovery |
| Auditor | Approved read-only audit access |

### 17.1 Access requirements

- Use dedicated service identities.
- Restrict backup deletion.
- Restrict restoration permissions.
- Audit backup downloads.
- Protect backup manifests.
- Restrict encryption-key access.
- Avoid shared administrator credentials.
- Revoke unused service permissions.
- Review access periodically.

### 17.2 Separation of duties

Where practical, separate:

- Backup creation.
- Backup deletion.
- Encryption-key administration.
- Restoration approval.
- Recovery execution.

—

## 18. Monitoring and Alerting

Monitor:

- Backup job completion.
- Backup duration.
- Backup artifact size.
- Storage capacity.
- Checksum verification.
- Encryption failures.
- Missing backup artifacts.
- Retention-job failures.
- Restore-test outcomes.
- Backup dependency availability.
- Unusual backup deletion.
- Unauthorized access attempts.

### 18.1 Alert conditions

Define alerts for:

- Failed backup jobs.
- Missing expected backups.
- Unexpected backup-size changes.
- Checksum mismatches.
- Encryption failures.
- Expired recovery coverage.
- Insufficient storage capacity.
- Failed restoration tests.
- Unauthorized backup access.
- Unexpected deletion activity.

### 18.2 Logging

Record:

- Backup job identifier.
- Backup category.
- Start and completion timestamps.
- Operation status.
- Artifact identifier.
- Verification result.
- Error category.
- Operator or service reference.

Do not log backup contents, passwords, tokens or encryption keys.

—

## 19. Filesystem and Storage Permissions

Apply restrictive filesystem permissions appropriate to the deployment environment.

Example Linux configuration:

```bash
chmod 750 storage/backups
chmod 750 storage/backups/postgresql
chmod 750 storage/backups/postgresql/dumps
chmod 750 storage/backups/postgresql/manifests
```

Example ownership configuration:

```bash
chown -R medorbits:medorbits storage/backups
```

Replace the example account and group with verified deployment identities.

Do not apply recursive ownership or permission changes without reviewing the target and deployment requirements.

Backup directories must not be publicly accessible through static web-server configuration.

—

## 20. Git Protection

Backup artifacts must not be committed to Git.

The following should remain excluded:

- Database dumps.
- WAL files.
- Transaction logs.
- Backup archives.
- Backup checksums generated at runtime.
- Private backup manifests.
- Temporary backup files.
- Restore-test artifacts containing real data.
- Backup logs.
- Encryption material.
- Production recovery data.

Documentation and approved `.gitkeep` placeholders may remain tracked.

### 20.1 Validation commands

Run from the repository root:

```bash
git check-ignore -v storage/backups/postgresql/example.dump
git check-ignore -v storage/backups/mysql/example.sql.gz
git check-ignore -v storage/backups/postgresql/wal/example.wal
git check-ignore -v storage/backups/temporary/example.tmp
```

Check documentation and placeholders:

```bash
git check-ignore -v —no-index storage/backups/README.md
git check-ignore -v —no-index storage/backups/.gitkeep
```

Check repository status:

```bash
git status —short storage/backups/
git status —short —ignored storage/backups/
```

Git ignore rules do not remove files already tracked by Git.

If backup artifacts have previously been committed, review the repository history and perform appropriate remediation.

—

## 21. Production Configuration

Recommended configuration keys:

```text
BACKUP_ENABLED
BACKUP_STORAGE_DRIVER
BACKUP_STORAGE_ROOT
BACKUP_ENCRYPTION_ENABLED
BACKUP_ENCRYPTION_KEY_REFERENCE
BACKUP_RETENTION_DAYS
BACKUP_VERIFICATION_ENABLED
BACKUP_CHECKSUM_ALGORITHM
BACKUP_RESTORE_TEST_ENABLED
BACKUP_MAX_CONCURRENT_JOBS
BACKUP_TEMP_ROOT
BACKUP_LOG_LEVEL
```

These are suggested configuration names, not active settings.

### 21.1 Configuration requirements

Production configuration must:

- Validate required values.
- Restrict access to backup locations.
- Validate storage availability.
- Validate encryption configuration.
- Define backup retention.
- Define concurrency limits.
- Configure monitoring.
- Define failure-handling behavior.

Do not store encryption keys or database credentials in the repository.

### 21.2 Failure policy

Backup services must not silently report success when:

- The artifact is incomplete.
- Checksum verification fails.
- Encryption fails.
- Required transaction logs are missing.
- Required storage is unavailable.
- Manifest persistence fails.
- Required consistency checks fail.

—

## 22. Operational Readiness Checklist

### 22.1 Backup creation

- [ ] Backup scope is documented.
- [ ] Database-specific procedures are defined.
- [ ] Backup schedules are approved.
- [ ] Backup service accounts are configured.
- [ ] Backup artifacts use unique identifiers.
- [ ] Backup manifests are generated.
- [ ] Backup failures are recorded.

### 22.2 Security

- [ ] Confidential backups are encrypted.
- [ ] Encryption keys are managed separately.
- [ ] Backup access is restricted.
- [ ] Backup deletion is controlled.
- [ ] Backup downloads are audited.
- [ ] Backup storage is not publicly exposed.
- [ ] Off-site copies are protected.

### 22.3 Integrity and recovery

- [ ] Checksums are generated.
- [ ] Checksums are verified.
- [ ] Backup dependencies are recorded.
- [ ] Restoration is tested.
- [ ] Database and file consistency is checked.
- [ ] RPO is documented.
- [ ] RTO is documented.
- [ ] Recovery approval is defined.

### 22.4 Operations

- [ ] Retention policy is approved.
- [ ] Storage capacity is monitored.
- [ ] Backup alerts are configured.
- [ ] Failed jobs have escalation procedures.
- [ ] Recovery operators are assigned.
- [ ] Restore-test results are retained.
- [ ] Backup documentation is maintained.

### 22.5 Repository hygiene

- [ ] Backup artifacts are excluded from Git.
- [ ] Backup credentials are not committed.
- [ ] Documentation is version-controlled.
- [ ] Directory placeholders are preserved.
- [ ] Existing tracked backup artifacts have been reviewed.

—

## 23. Related Documentation

| File | Responsibility |
|—|—|
| `/storage/README.md` | Central storage architecture |
| `/storage/.gitignore` | Storage Git exclusion policy |
| `/storage/backups/.gitkeep` | Backup directory preservation |
| `/storage/backups/postgresql/README.md` | PostgreSQL backup and recovery |
| `/storage/backups/postgresql/.gitignore` | PostgreSQL backup artifact exclusions |

—

## 24. Limitations and Governance

This document defines backup architecture and operational requirements.

It does not independently implement:

- Database backup commands.
- Backup scheduling.
- Backup encryption.
- Encryption-key management.
- File replication.
- Database transaction-log archiving.
- Checksum verification.
- Retention automation.
- Restoration automation.
- Disaster recovery execution.
- Monitoring and alerting.

Each capability must be implemented, configured and tested independently.

### 24.1 Change management

Changes to backup architecture must:

1. Identify affected backup categories.
2. Assess confidentiality and integrity risks.
3. Review backup compatibility.
4. Review retention implications.
5. Review recovery dependencies.
6. Update related documentation.
7. Update operational configuration.
8. Add or update automated tests.
9. Obtain appropriate approval before production deployment.

### 24.2 Documentation maintenance

Review this document whenever:

- A database engine changes.
- A backup provider changes.
- Backup frequency changes.
- Retention requirements change.
- Encryption architecture changes.
- Recovery procedures change.
- New application storage categories are introduced.
- Disaster recovery objectives change.

—

**Maintained by:** MedOrbits Global Project Maintainers  
**Directory:** `/storage/backups/`  
**Document Version:** 3.0.0  
**Policy:** `MO-STORAGE-BACKUPS-003`  
**End of Document**
