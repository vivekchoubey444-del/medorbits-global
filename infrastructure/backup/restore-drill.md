# MEDORBITS GLOBAL
# MySQL Backup & Restore Drill

**File:** `infrastructure/backup/restore-drill.md`  
**Version:** 1.0.0  
**Document type:** Disaster recovery runbook  
**Status:** Operational procedure — review before production adoption  
**Database:** MySQL  
**Related scripts:**
- `infrastructure/backup/mysql-backup.sh`
- `infrastructure/backup/restore-mysql.sh`

—

## 1. Purpose

This document defines the procedure for testing the recoverability of MedOrbits MySQL database backups.

The objective is to establish that:

- Backups are generated successfully.
- Backup archives are readable and intact.
- Checksums match their corresponding backup files.
- Database restoration completes successfully.
- Restored data is structurally and functionally valid.
- Application services can operate against the restored database.
- Recovery duration and data-loss exposure are measured.
- Recovery evidence is recorded and reviewed.

A backup is not considered operationally reliable merely because a backup command exits successfully.

**A successful restore drill requires a verified restoration and documented validation.**

—

## 2. Scope

This procedure covers:

- MySQL database backup generation.
- Compressed backup verification.
- SHA-256 checksum verification.
- Isolated database restoration.
- Database structure validation.
- Critical record validation.
- Application integration testing.
- Recovery evidence.
- Recovery-time and recovery-point measurements.
- Drill reporting and corrective actions.

### Out of scope

Unless separately implemented, this procedure does not establish recovery capability for:

- Uploaded documents and media.
- Application source code.
- Environment secrets.
- Redis data.
- External object storage.
- Email delivery history.
- Third-party payment-provider records.
- External recruitment or institutional systems.

These components require separate backup and recovery procedures.

—

## 3. Recovery Objectives

Define and approve recovery objectives according to business requirements.

| Metric | Meaning | Proposed target |
|—|—|—|
| RPO | Maximum acceptable data-loss window | 24 hours |
| RTO | Maximum acceptable service restoration time | 4 hours |
| Backup frequency | Scheduled backup interval | Daily |
| Backup retention | Local backup retention period | 14 days |
| Restore verification | Frequency of restore testing | Monthly |
| Off-site backup | Separate protected backup copy | Required for production |

**Important:** These are proposed planning targets, not verified MedOrbits service guarantees. Confirm the actual backup schedule, storage architecture, business impact, and recovery capabilities before adopting them.

### Definitions

**Recovery Point Objective (RPO)**

The maximum acceptable age of recoverable data, measured backward from the incident.

**Recovery Time Objective (RTO)**

The maximum acceptable elapsed time between the beginning of recovery and restoration of the required service.

**Actual recovery time**

The measured time taken to complete the defined restoration and validation process.

—

## 4. Prerequisites

Before beginning a drill, confirm:

### Infrastructure

- [ ] MySQL server is available.
- [ ] An isolated restoration environment exists.
- [ ] Sufficient disk space is available.
- [ ] MySQL client utilities are installed.
- [ ] `gzip` and `sha256sum` are installed.
- [ ] Backup storage is accessible.
- [ ] Network access is restricted appropriately.
- [ ] No production database is selected as the drill target.

### Backup

- [ ] A recent backup exists.
- [ ] Backup file is readable.
- [ ] Matching checksum file exists.
- [ ] Backup retention has not expired.
- [ ] Backup source and timestamp are documented.

### Security

- [ ] Restoration credentials are available through an approved secret-management process.
- [ ] Credentials are not committed to Git.
- [ ] Drill data is protected.
- [ ] Access to the restoration environment is restricted.
- [ ] External integrations cannot accidentally send production notifications or transactions.

### Application

- [ ] Application version is recorded.
- [ ] Required database migrations are available.
- [ ] Application configuration is available.
- [ ] Required test accounts or synthetic records are prepared.
- [ ] Production integrations are disabled or safely isolated.

—

## 5. Environment Isolation Policy

Restore drills must use an isolated database.

Recommended naming convention:

```text
medorbits_restore_drill
```

Never use the production database as the target of a routine restore drill.

The restoration environment should:

- Be separate from production.
- Use restricted credentials.
- Have no public database exposure.
- Avoid production email and SMS delivery.
- Disable live payment processing.
- Disable production recruitment integrations.
- Prevent accidental modification of live user records.
- Use synthetic or appropriately protected test data.

Do not connect a drill environment to production services unless the integration has been explicitly reviewed and authorized.

—

## 6. Backup Selection

Select a backup according to the recovery scenario.

Example:

```bash
ls -lh backups/mysql/
```

Expected backup structure:

```text
backups/
└── mysql/
    ├── medorbits_20261219T180000Z.sql.gz
    ├── medorbits_20261219T180000Z.sql.gz.sha256
    └── .mysql-backup.lock
```

Record the following:

| Field | Value |
|—|—|
| Database | `medorbits` |
| Backup filename | Record actual filename |
| Backup timestamp | Record actual timestamp |
| Backup size | Record actual size |
| Checksum | Record SHA-256 |
| Backup location | Record actual storage location |
| Selected by | Record operator |
| Selection reason | Routine drill or recovery scenario |

Do not assume that the most recent backup is necessarily the correct recovery point.

—

## 7. Phase A — Backup Integrity Verification

Set the selected backup path:

```bash
BACKUP_FILE=“backups/mysql/medorbits_YYYYMMDDTHHMMSSZ.sql.gz”
```

Check that the backup exists:

```bash
test -f “$BACKUP_FILE” &&
test -r “$BACKUP_FILE”
```

Verify gzip integrity:

```bash
gzip -t “$BACKUP_FILE”
```

Verify SHA-256 checksum:

```bash
(
  cd “$(dirname “$BACKUP_FILE”)” &&
  sha256sum —check “$(basename “$BACKUP_FILE”).sha256”
)
```

Inspect archive size:

```bash
du -h “$BACKUP_FILE”
```

### Acceptance criteria

- [ ] Backup file exists.
- [ ] Backup is readable.
- [ ] Gzip integrity check passes.
- [ ] Checksum verification passes.
- [ ] Backup timestamp is acceptable.
- [ ] File size is plausible.
- [ ] Backup source is identified.

If verification fails, stop the drill and investigate. Do not restore a corrupted or untrusted backup.

—

## 8. Phase B — Prepare the Isolated MySQL Database

Connect to the isolated MySQL server using an authorized administrative account.

Create the test database:

```sql
CREATE DATABASE medorbits_restore_drill
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;
```

Create or assign a restricted restoration account according to the organization’s MySQL privilege policy.

Do not grant global administrative privileges to the application account.

Verify the database:

```sql
SHOW DATABASES LIKE ‘medorbits_restore_drill’;
```

### Environment variables

Configure the isolated database connection:

```bash
export DB_HOST=“127.0.0.1”
export DB_PORT=“3306”
export DB_NAME=“medorbits”
export DB_USER=“medorbits_restore_user”
export DB_PASSWORD=“REPLACE_WITH_SECRET”
```

**Important:** The current `restore-mysql.sh` restores the database named inside the dump. The dump generated by `mysql-backup.sh` uses `—databases medorbits`.

It does not automatically rename the database to `medorbits_restore_drill`.

Therefore, do not execute the restore command below with the current scripts until a dedicated, reviewed restore-to-alternate-database procedure has been implemented.

—

## 9. Phase C — Restore Execution

### Current script behavior

The current restore script:

- Verifies gzip integrity.
- Verifies the checksum when available.
- Extracts the SQL archive.
- Checks database connectivity.
- Requires explicit confirmation.
- Executes the SQL dump.
- Uses the database name embedded in the dump.

It does not rewrite database names or create a replacement database.

### Required drill procedure

Before running the restoration:

1. Confirm the target database is isolated.
2. Confirm the SQL dump’s database selection.
3. Confirm that the restore command will not select production.
4. Confirm that the database account has the required privileges.
5. Record the start time.
6. Obtain operator approval.
7. Execute the approved restore procedure.

Example command for a backup whose embedded database name is already the isolated target:

```bash
RESTORE_CONFIRM=YES \
bash infrastructure/backup/restore-mysql.sh \
  “$BACKUP_FILE”
```

If the embedded database name is `medorbits`, the command must not be run against a server where `medorbits` is the live production database.

### Record restoration

| Field | Value |
|—|—|
| Start time | Record actual time |
| End time | Record actual time |
| Operator | Record name or ID |
| Target host | Record isolated host |
| Target database | Record actual target |
| Result | Pass / Fail |
| Error details | Record if applicable |

—

## 10. Phase D — Database Validation

After restoration, validate database structure and data.

### 10.1 Database availability

```sql
SELECT
    DATABASE() AS current_database,
    NOW() AS database_time,
    VERSION() AS mysql_version;
```

### 10.2 Table inventory

```sql
SELECT
    TABLE_NAME,
    TABLE_TYPE,
    ENGINE,
    TABLE_ROWS
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
ORDER BY TABLE_NAME;
```

### 10.3 Table count

```sql
SELECT COUNT(*) AS total_tables
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
AND TABLE_TYPE = ‘BASE TABLE’;
```

### 10.4 Views

```sql
SELECT COUNT(*) AS total_views
FROM information_schema.VIEWS
WHERE TABLE_SCHEMA = DATABASE();
```

### 10.5 Stored routines

```sql
SELECT
    ROUTINE_TYPE,
    ROUTINE_NAME
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;
```

### 10.6 Triggers

```sql
SELECT
    TRIGGER_NAME,
    EVENT_OBJECT_TABLE,
    ACTION_TIMING,
    EVENT_MANIPULATION
FROM information_schema.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE();
```

### 10.7 Events

```sql
SELECT
    EVENT_NAME,
    STATUS
FROM information_schema.EVENTS
WHERE EVENT_SCHEMA = DATABASE();
```

### Acceptance criteria

- [ ] Expected tables exist.
- [ ] Expected views exist.
- [ ] Required routines exist.
- [ ] Required triggers exist.
- [ ] Required events exist.
- [ ] No unexpected restoration errors occurred.
- [ ] Critical relationships are intact.
- [ ] Required indexes exist.

Do not rely exclusively on `information_schema.TABLES.TABLE_ROWS` for exact row counts. InnoDB row counts can be estimates.

—

## 11. Phase E — Application-Level Validation

Connect the application to the isolated restored database.

Use a dedicated drill configuration.

Do not overwrite production environment variables or production connection settings.

Validate relevant MedOrbits workflows.

### Education and admissions

- [ ] Course records are available.
- [ ] Institution records are available.
- [ ] Admission records are accessible.
- [ ] Counselling information is accessible.
- [ ] Application records are accessible.
- [ ] Relevant document metadata is available.

### Student and user services

- [ ] User records are accessible.
- [ ] Profile records are accessible.
- [ ] Authentication records are structurally valid.
- [ ] Role and permission relationships are intact.
- [ ] Relevant application history is available.

### Career and recruitment

- [ ] Job records are accessible.
- [ ] Employer records are accessible.
- [ ] Internship records are accessible.
- [ ] Candidate application records are accessible.
- [ ] Recruitment relationships are intact.

### Financial and operational data

- [ ] Payment references are accessible.
- [ ] Transaction records are accessible.
- [ ] Refund records are accessible.
- [ ] Subscription records are accessible, if applicable.
- [ ] Audit records are accessible.

Never initiate live payments, send real notifications, or contact actual candidates during a restore drill.

### Application acceptance criteria

- [ ] Application starts successfully.
- [ ] Database connection succeeds.
- [ ] Read operations work.
- [ ] Approved isolated write tests work.
- [ ] Critical API endpoints respond correctly.
- [ ] No production integrations are triggered.
- [ ] Application logs contain no unresolved database errors.

—

## 12. Phase F — Recovery Measurements

Record actual recovery metrics.

### Recovery Time Objective measurement

Measure from the start of the defined recovery operation until the required application service has passed validation.

```text
Actual RTO =
Recovery completion timestamp - Recovery start timestamp
```

Include the activities that belong to the approved recovery scope.

### Recovery Point Objective measurement

Compare the latest recoverable database transaction or verified data timestamp with the incident reference time.

```text
Actual RPO =
Incident reference timestamp - Latest recoverable data timestamp
```

Do not use the backup file’s modification time as proof of the latest recoverable transaction.

### Recovery report

| Metric | Target | Actual |
|—|—:|—:|
| RTO | 4 hours | Record result |
| RPO | 24 hours | Record result |
| Backup verification | Pass | Record result |
| Restore execution | Pass | Record result |
| Database validation | Pass | Record result |
| Application validation | Pass | Record result |

Targets must be approved by the business and infrastructure owners.

—

## 13. Phase G — Evidence Collection

Store drill evidence in a restricted operational location.

Suggested structure:

```text
infrastructure/
└── backup/
    └── evidence/
        └── YYYY-MM/
            ├── drill-summary.md
            ├── backup-integrity.txt
            ├── restore-result.txt
            ├── database-validation.txt
            ├── application-validation.txt
            └── corrective-actions.md
```

Do not commit sensitive production data, credentials, personal information, or full SQL dumps to Git.

Evidence should contain:

- Drill date.
- Environment.
- Backup identifier.
- Backup checksum.
- Operator.
- Restoration start and end times.
- Database validation result.
- Application validation result.
- Actual RTO.
- Actual RPO.
- Errors and corrective actions.
- Approval record.

Redact credentials, tokens, connection strings, and personal information from all evidence.

—

## 14. Phase H — Cleanup

After validation:

1. Stop the isolated application.
2. Confirm that no test process is using the restored database.
3. Preserve approved drill evidence.
4. Remove temporary SQL extraction files.
5. Remove temporary credentials.
6. Retain or destroy the isolated database according to the approved test-data policy.
7. Confirm that production services remain unaffected.

Do not remove the source backup as part of routine drill cleanup.

Do not run broad database deletion commands without confirming the exact target.

—

## 15. Failure Handling

| Failure | Required action |
|—|—|
| Backup missing | Investigate backup scheduling and storage. |
| Gzip integrity failure | Reject the backup and select another verified copy. |
| Checksum mismatch | Reject the backup and investigate possible corruption or tampering. |
| MySQL connection failure | Verify host, port, credentials, firewall, and server status. |
| Database missing | Confirm the isolated database provisioning procedure. |
| Restore permission error | Review the required MySQL privileges. |
| Missing routines or triggers | Review dump options and database permissions. |
| Application startup failure | Review environment settings and schema compatibility. |
| Missing application records | Investigate backup freshness and dump consistency. |
| RTO or RPO exceeded | Record a recovery gap and assign corrective action. |

Every failed drill must have an owner and documented follow-up.

—

## 16. Drill Schedule

Recommended initial schedule:

| Activity | Frequency |
|—|—|
| Backup job monitoring | Daily |
| Backup integrity checks | Daily |
| Automated restore verification | Where implemented |
| Isolated restore drill | Monthly |
| Full disaster recovery exercise | Quarterly |
| Recovery objectives review | Quarterly |
| Backup retention review | Quarterly |
| Access and credential review | Quarterly |

Increase testing frequency where business criticality, regulatory requirements, or infrastructure changes justify it.

—

## 17. Drill Completion Checklist

### Before the drill

- [ ] Approved drill window.
- [ ] Isolated environment prepared.
- [ ] Backup selected.
- [ ] Checksum verified.
- [ ] Credentials secured.
- [ ] Production integrations isolated.

### During the drill

- [ ] Start time recorded.
- [ ] Restore performed against the approved target.
- [ ] Database structure validated.
- [ ] Critical data validated.
- [ ] Application validation completed.
- [ ] Errors documented.

### After the drill

- [ ] End time recorded.
- [ ] Actual RTO calculated.
- [ ] Actual RPO calculated.
- [ ] Evidence stored securely.
- [ ] Cleanup completed.
- [ ] Corrective actions assigned.
- [ ] Drill outcome reviewed.
- [ ] Approval recorded.

—

## 18. Drill Result Template

Copy this template for every exercise.

```markdown
# MedOrbits MySQL Restore Drill Report

## Drill Information

- Drill ID:
- Drill date:
- Environment:
- Operator:
- Reviewer:
- Backup filename:
- Backup timestamp:
- Backup checksum:

## Execution

- Backup integrity: PASS / FAIL
- Checksum verification: PASS / FAIL
- Database connectivity: PASS / FAIL
- Restore execution: PASS / FAIL
- Database validation: PASS / FAIL
- Application validation: PASS / FAIL
- Cleanup: PASS / FAIL

## Recovery Metrics

- Target RTO:
- Actual RTO:
- Target RPO:
- Actual RPO:

## Issues

- Issue description:
- Severity:
- Root cause:
- Corrective action:
- Assigned owner:
- Due date:

## Final Outcome

- Overall result: PASS / FAIL / PARTIAL
- Reviewer comments:
- Approval:
- Approval date:
```

—

## 19. Ownership and Approval

| Responsibility | Owner |
|—|—|
| Backup execution | Infrastructure team |
| Backup storage | Infrastructure team |
| Restore execution | Authorized database operator |
| Database validation | Database owner |
| Application validation | Application engineering |
| Security review | Authorized security owner |
| Recovery approval | Designated operational owner |

Replace team labels with actual accountable roles and approved contacts before operational adoption.

—

## 20. Important Operational Limitations

The current backup and restore scripts provide a foundation for local MySQL backup and restoration.

They do not independently provide:

- Encrypted backup archives.
- Off-site replication.
- Object-storage retention.
- Point-in-time recovery.
- Binary log archival.
- Automated restore-to-alternate-database support.
- Automated application smoke tests.
- Full infrastructure recovery.
- Disaster recovery orchestration.

These capabilities require separate implementation and testing.

### Production readiness requirement

Before declaring the MedOrbits database disaster-recovery process production-ready:

1. Implement an approved isolated restore-to-alternate-database workflow.
2. Establish encrypted off-site backup storage.
3. Define binary log retention and point-in-time recovery if required.
4. Automate backup integrity monitoring.
5. Automate restoration verification.
6. Test application recovery.
7. Approve RTO and RPO targets.
8. Document escalation and recovery ownership.
9. Complete a successful end-to-end recovery exercise.

—

**Document end — MedOrbits Global**
