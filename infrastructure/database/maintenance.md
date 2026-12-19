# MedOrbits Global — Database Maintenance Runbook

**File:** `infrastructure/database/maintenance.md`  
**Version:** 1.0.0  
**Database Engine:** MySQL / InnoDB  
**Classification:** Internal Infrastructure Documentation  
**Status:** Operational baseline

—

## 1. Purpose

This document defines the maintenance procedures for MedOrbits Global database infrastructure.

The objectives are to:

- Maintain database availability.
- Preserve data integrity.
- Prevent performance degradation.
- Control storage consumption.
- Maintain index efficiency.
- Monitor database health.
- Reduce operational risks.
- Verify backup integrity.
- Support disaster recovery.
- Maintain database security.

All maintenance activities must be documented and performed according to the environment’s risk level.

## 2. Scope

This runbook covers the following database workloads:

| Module | Maintenance focus |
|—|—|
| Authentication | Account and session consistency |
| Users | Profile integrity |
| Admissions | Application consistency |
| Counselling | Allocation integrity |
| Documents | Metadata and access records |
| Payments | Transaction consistency |
| Recruitment | Candidate and employer records |
| Jobs | Listing and application records |
| Notifications | Delivery and cleanup |
| Analytics | Aggregation and retention |
| Administration | Audit and operational records |

The procedures apply to development, staging, and production environments.

Production maintenance requires additional approval and change control.

## 3. Maintenance Principles

1. Back up before high-risk changes.
2. Test database changes in staging.
3. Avoid unnecessary production downtime.
4. Use least-privilege database accounts.
5. Preserve transactional consistency.
6. Monitor resource consumption.
7. Avoid destructive SQL without approval.
8. Record every production maintenance activity.
9. Verify results after each operation.
10. Maintain a tested recovery procedure.

## 4. Maintenance Schedule

| Activity | Frequency | Environment |
|—|—|—|
| Database availability check | Daily | All |
| Backup verification | Daily | All persistent environments |
| Connection review | Weekly | Staging / Production |
| Slow query review | Weekly | Staging / Production |
| Storage review | Weekly | All |
| Index review | Monthly | Staging / Production |
| Table health review | Monthly or as needed | Staging / Production |
| User privilege review | Monthly | All |
| Restore drill | Monthly | Isolated environment |
| Capacity review | Monthly | Production |
| Major version review | Quarterly | All |
| Disaster recovery review | Quarterly | Production |

Adjust the schedule according to actual workload, provider capabilities, and operational requirements.

## 5. Daily Maintenance

### 5.1 Database availability

Verify database availability using the configured MySQL client.

```bash
mysqladmin ping \
  —host=“${DB_HOST}” \
  —port=“${DB_PORT:-3306}” \
  —user=“${DB_USER}” \
  —connect-timeout=10
```

Supply credentials through a secure mechanism such as a protected MySQL option file or approved secret manager.

Do not put passwords directly into command-line arguments.

### 5.2 Connection health

Check connection utilization:

```sql
SHOW GLOBAL STATUS LIKE ‘Threads_connected’;

SHOW GLOBAL STATUS LIKE ‘Threads_running’;

SHOW GLOBAL VARIABLES LIKE ‘max_connections’;
```

Review:

- Active connections.
- Running threads.
- Connection exhaustion.
- Connection acquisition timeouts.
- Unexpected connection spikes.

### 5.3 Backup verification

Confirm that the latest scheduled backup completed successfully.

Verify:

- Backup file exists.
- File size is plausible.
- Compression integrity passes.
- Checksum matches.
- Backup timestamp is recent.
- Backup is stored in an approved location.

Example:

```bash
gzip -t /path/to/backup.sql.gz

sha256sum -c /path/to/backup.sql.gz.sha256
```

Use the actual checksum filename produced by the backup process.

A successful compression test does not prove that the SQL dump can be restored. Restore testing remains necessary.

## 6. Weekly Maintenance

### 6.1 Slow query review

Review slow query logs and identify:

- Repeated expensive queries.
- Full table scans.
- Missing indexes.
- Inefficient joins.
- Unbounded queries.
- Large sorting operations.
- Excessive temporary table creation.

Prioritize queries by cumulative execution time, frequency, and business impact.

### 6.2 Query execution plans

Use:

```sql
EXPLAIN
SELECT id, status, created_at
FROM applications
WHERE status = ‘pending’
ORDER BY created_at DESC
LIMIT 50;
```

This is an illustrative query. Verify that the table and columns exist before using it.

Review:

- Access type.
- Selected indexes.
- Estimated rows.
- Join order.
- Temporary table usage.
- Sorting behavior.

Use `EXPLAIN ANALYZE` only when supported by the deployed MySQL version and when executing the query is safe.

### 6.3 Storage review

Identify large tables:

```sql
SELECT
    TABLE_SCHEMA,
    TABLE_NAME,
    ENGINE,
    TABLE_ROWS,
    ROUND(DATA_LENGTH / 1024 / 1024, 2) AS DATA_MB,
    ROUND(INDEX_LENGTH / 1024 / 1024, 2) AS INDEX_MB,
    ROUND(
        (DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024,
        2
    ) AS TOTAL_MB
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
ORDER BY DATA_LENGTH + INDEX_LENGTH DESC;
```

Note that `TABLE_ROWS` may be an estimate for InnoDB tables.

Investigate unexpected storage growth before deleting records.

## 7. Monthly Maintenance

### 7.1 Index review

Review:

- Missing indexes.
- Duplicate indexes.
- Redundant composite indexes.
- Unused indexes.
- Index size.
- Query performance before and after changes.

Do not remove indexes solely because they appear unused in a short monitoring window.

Some indexes may support infrequent but critical operations.

### 7.2 Table health

Inspect table definitions:

```sql
SHOW TABLE STATUS;
```

For an individual table:

```sql
SHOW TABLE STATUS LIKE ‘applications’;
```

Use `CHECK TABLE` selectively when investigating suspected table problems or when recommended by the database provider.

```sql
CHECK TABLE applications;
```

Important:

- Confirm the table exists.
- Check the engine and provider limitations.
- Avoid unnecessary checks on large production tables.
- Do not assume `CHECK TABLE` is a complete InnoDB integrity verification process.

### 7.3 Database user review

Inspect database accounts and privileges using an authorized administrative account.

```sql
SELECT
    User,
    Host
FROM mysql.user
ORDER BY User, Host;
```

Review:

- Unused accounts.
- Excessive privileges.
- Old credentials.
- Unexpected hosts.
- Application accounts with administrative privileges.

Restrict access according to least privilege.

Do not expose account metadata to application users.

### 7.4 Database growth review

Compare:

- Current database size.
- Previous month’s size.
- Table growth.
- Index growth.
- Binary log usage.
- Backup storage.
- Available disk capacity.

Update:

`infrastructure/database/capacity-planning.md`

## 8. Index Maintenance

Indexes should be maintained based on query evidence.

### Recommended procedure

1. Identify a slow query.
2. Capture its execution plan.
3. Review existing indexes.
4. Design the smallest suitable index.
5. Estimate write and storage overhead.
6. Apply the change in staging.
7. Run representative tests.
8. Schedule production deployment.
9. Measure performance after deployment.

Example:

```sql
CREATE INDEX idx_applications_status_created
ON applications (status, created_at);
```

Only apply this if the table and columns exist and the index is justified by real queries.

### Index removal

Before removing an index:

- Confirm it is not required by critical queries.
- Check constraints and foreign-key dependencies.
- Review production query history.
- Test the change in staging.
- Prepare a rollback migration.

Never remove primary keys or required unique indexes as routine cleanup.

## 9. Table Optimization

`OPTIMIZE TABLE` may rebuild or reorganize tables depending on the storage engine and MySQL version.

Do not run it automatically against every production table.

Potential use cases:

- Significant table fragmentation.
- Large deletion operations.
- Verified storage reclamation requirements.
- Provider-recommended maintenance.

Example:

```sql
OPTIMIZE TABLE applications;
```

Before execution:

- Confirm the table exists.
- Review table size.
- Check available disk space.
- Review locking and online DDL behavior.
- Confirm provider support.
- Assess replication impact.
- Schedule an appropriate maintenance window.

Do not use optimization as a substitute for fixing poor query design.

## 10. Transaction and Lock Maintenance

Monitor transaction activity and locking issues.

Useful commands:

```sql
SHOW ENGINE INNODB STATUS;
```

Inspect active transactions:

```sql
SELECT
    trx_id,
    trx_state,
    trx_started,
    trx_mysql_thread_id,
    trx_query
FROM information_schema.innodb_trx
ORDER BY trx_started;
```

Investigate:

- Long-running transactions.
- Deadlocks.
- Lock waits.
- Unexpected transaction growth.
- Idle transactions.
- Excessive row locking.

Do not terminate database sessions without understanding their transaction and business impact.

For payment, counselling, and application workflows, verify whether an operation is safe to retry before intervening.

## 11. Database Cleanup and Retention

Cleanup must follow approved retention policies.

Potential cleanup candidates:

- Expired temporary records.
- Obsolete application sessions.
- Expired temporary tokens.
- Old transient notification records.
- Temporary processing metadata.
- Eligible technical logs.

Before deleting records:

1. Confirm retention requirements.
2. Confirm legal and operational obligations.
3. Check foreign-key relationships.
4. Check audit requirements.
5. Confirm backup availability.
6. Estimate affected rows.
7. Use bounded batches.
8. Record the operation.
9. Verify the result.

### Example: bounded deletion

```sql
DELETE FROM temporary_sessions
WHERE expires_at < UTC_TIMESTAMP()
LIMIT 1000;
```

This is an example only. Confirm the table and column exist and verify that the records are eligible for deletion.

For large cleanup operations, use a controlled batch process with monitoring and appropriate transaction boundaries.

### Protected records

Never apply generic cleanup rules to:

- Payment transactions.
- Financial reconciliation records.
- Admission decisions.
- Counselling allocations.
- Identity verification evidence.
- Required audit trails.
- Records under legal or administrative hold.

Follow the approved data retention and deletion policies.

## 12. Backup and Recovery Maintenance

The backup workflow is documented under:

```text
infrastructure/backup/
├── README.md
├── mysql-backup.sh
├── restore-mysql.sh
└── restore-drill.md
```

### Backup maintenance

- Verify scheduled execution.
- Review backup errors.
- Monitor backup size.
- Verify checksums.
- Protect backup permissions.
- Review retention cleanup.
- Confirm backup destination availability.

### Restore maintenance

Perform restore drills in an isolated environment.

Validate:

- SQL import completion.
- Table availability.
- Critical record counts.
- Application connectivity.
- Referential consistency.
- Essential business workflows.
- Measured recovery time.

Do not use production as the target for routine restore drills.

The existing restore workflow has limitations regarding alternate-database restoration. Follow the restore runbook and do not assume that it safely redirects a dump containing an embedded database name.

## 13. Security Maintenance

### 13.1 Credential management

- Rotate credentials according to policy.
- Use separate application and administrative accounts.
- Avoid shared database accounts.
- Store secrets outside source control.
- Restrict access to production credentials.
- Revoke compromised credentials promptly.

### 13.2 Network access

- Restrict database exposure.
- Use private networking where available.
- Allow only authorized application hosts.
- Require encrypted connections where supported.
- Review firewall and security-group rules.

### 13.3 Database permissions

Application accounts should receive only the permissions required for their workloads.

Avoid granting:

- Global administrative privileges.
- Unnecessary schema modification privileges.
- Unrestricted user-management permissions.
- Access to unrelated databases.

Separate migration permissions from ordinary runtime permissions where practical.

### 13.4 Sensitive information

Never log:

- Passwords.
- Authentication tokens.
- Full payment credentials.
- Private identity documents.
- Unnecessary personal information.
- Database connection strings.

## 14. Database Version Maintenance

Before upgrading MySQL:

1. Identify the current version.
2. Review the target version’s compatibility.
3. Review deprecated features.
4. Review driver compatibility.
5. Review SQL mode changes.
6. Test migrations.
7. Validate backup recovery.
8. Test application behavior.
9. Schedule deployment.
10. Monitor after upgrade.

Check the current version:

```sql
SELECT VERSION();
```

Do not upgrade production directly without a tested compatibility and recovery plan.

## 15. Maintenance Windows

Production maintenance should use a documented change process.

Every planned maintenance event should include:

- Change description.
- Business justification.
- Affected services.
- Risk assessment.
- Backup confirmation.
- Expected downtime.
- Responsible operator.
- Start and end time.
- Validation steps.
- Rollback plan.

Avoid performing disruptive maintenance during important admission, counselling, payment, or application deadlines unless required for urgent remediation.

## 16. Maintenance Automation

Automation may be used for:

- Database health checks.
- Backup verification.
- Storage monitoring.
- Connection monitoring.
- Slow query collection.
- Retention checks.
- Alert generation.

Automated jobs must:

- Use dedicated credentials.
- Have limited privileges.
- Produce auditable logs.
- Fail visibly.
- Avoid destructive defaults.
- Prevent overlapping executions.
- Support safe interruption.

Do not automate production table rebuilding or broad deletion without explicit operational approval.

## 17. Incident Response

### 17.1 Database unavailable

1. Confirm the database provider’s service status.
2. Check network connectivity.
3. Check credentials and authentication.
4. Inspect database service health.
5. Review recent configuration changes.
6. Check storage exhaustion.
7. Escalate to the database provider when required.
8. Verify application recovery.

### 17.2 Connection exhaustion

1. Inspect active connections.
2. Identify connection consumers.
3. Review application pool configuration.
4. Check for connection leaks.
5. Review worker concurrency.
6. Reduce unnecessary background workload.
7. Restore service using controlled changes.
8. Verify connection recovery.

Do not increase `max_connections` without reviewing memory and server capacity.

### 17.3 Slow database performance

1. Review CPU, memory, and storage.
2. Inspect active queries.
3. Review slow query logs.
4. Check lock waits and deadlocks.
5. Inspect execution plans.
6. Identify recent workload changes.
7. Apply tested optimization.
8. Monitor performance after remediation.

### 17.4 Storage exhaustion

1. Confirm available storage.
2. Identify large tables and logs.
3. Check backup staging files.
4. Review binary log retention.
5. Expand storage where necessary.
6. Perform only approved cleanup.
7. Verify database health.

Do not delete database files manually to recover space.

### 17.5 Suspected data corruption

1. Stop unsafe write operations if necessary.
2. Preserve diagnostic evidence.
3. Notify the responsible operator.
4. Check provider health information.
5. Verify available backups.
6. Follow the recovery plan.
7. Validate restored data.
8. Document the incident.

Never attempt ad hoc file-level repair of a production InnoDB database.

## 18. Maintenance Execution Log

Record each production maintenance activity.

```text
MEDORBITS GLOBAL
DATABASE MAINTENANCE LOG

Maintenance ID:
Date:
Environment:
Database:
Operator:
Approver:

Activity:
Reason:
Affected tables:
Affected services:

Backup reference:
Start time:
End time:

Pre-maintenance status:
Execution result:
Post-maintenance validation:

Issues:
Rollback required:
Rollback result:

Approval reference:
Evidence location:
Follow-up actions:
```

Do not include passwords, tokens, or unnecessary personal information in maintenance logs.

## 19. Production Maintenance Checklist

### Before maintenance

- [ ] Change approved.
- [ ] Scope documented.
- [ ] Database health checked.
- [ ] Backup verified.
- [ ] Recovery procedure available.
- [ ] Application impact assessed.
- [ ] Maintenance window confirmed.
- [ ] Monitoring available.

### During maintenance

- [ ] Commands reviewed.
- [ ] Correct environment verified.
- [ ] Database impact monitored.
- [ ] Errors recorded.
- [ ] Destructive operations approved.
- [ ] Rollback conditions monitored.

### After maintenance

- [ ] Database connectivity verified.
- [ ] Critical tables checked.
- [ ] Application health verified.
- [ ] Query performance reviewed.
- [ ] Backup status confirmed.
- [ ] Monitoring reviewed.
- [ ] Maintenance log completed.
- [ ] Follow-up actions assigned.

## 20. Related Documentation

| Document | Purpose |
|—|—|
| `capacity-planning.md` | Database sizing and scaling |
| `../backup/README.md` | Backup architecture |
| `../backup/mysql-backup.sh` | MySQL backup script |
| `../backup/restore-mysql.sh` | MySQL restore script |
| `../backup/restore-drill.md` | Recovery testing |
| `../queues/retry-policy.md` | Background job retry policy |
| `../queues/worker-scaling.md` | Worker concurrency and scaling |
| `../../docs/ERROR_CODES.md` | Application error references |

## 21. Implementation Status

This document defines maintenance procedures and recommended operational controls.

It does not confirm that:

- All maintenance tasks are automated.
- Database monitoring is active.
- Index optimization has been performed.
- Production cleanup jobs exist.
- MySQL upgrades are scheduled.
- All retention policies are implemented.
- Restore drills have passed.
- Production recovery objectives have been achieved.

Mark a control as implemented only after verifying the corresponding infrastructure or operational evidence.

—

**Owner:** MedOrbits Global Engineering  
**Database Engine:** MySQL / InnoDB  
**Review Frequency:** Monthly  
**Document Classification:** Internal
