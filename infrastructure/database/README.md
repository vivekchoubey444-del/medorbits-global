# MedOrbits Global — Database Infrastructure

**Directory:** `/infrastructure/database/`  
**Version:** 1.0.0  
**Database Engine:** MySQL / InnoDB  
**Status:** Infrastructure documentation baseline  
**Classification:** Internal

—

## 1. Overview

The MedOrbits Global database infrastructure provides persistent data storage for the platform’s education, admissions, student services, recruitment, career guidance, document management, payment, and administration modules.

This directory documents database architecture, operational standards, capacity planning, maintenance, security, and reliability requirements.

The database infrastructure must prioritize:

- Data integrity.
- Transaction consistency.
- Availability.
- Security.
- Performance.
- Scalability.
- Backup and recovery.
- Auditability.
- Controlled migrations.
- Operational observability.

**Important:** This directory documents the intended database architecture and operational procedures. It does not establish that every proposed component has already been deployed.

## 2. Directory Structure

```text
infrastructure/
├── database/
│   ├── README.md
│   ├── capacity-planning.md
│   ├── maintenance.md
│   ├── architecture.md
│   ├── security.md
│   ├── performance.md
│   ├── migration-policy.md
│   ├── connection-pooling.md
│   ├── monitoring.md
│   └── scripts/
│       └── README.md
│
├── backup/
│   ├── README.md
│   ├── mysql-backup.sh
│   ├── restore-mysql.sh
│   └── restore-drill.md
│
└── queues/
    ├── README.md
    ├── retry-policy.md
    ├── dead-letter-policy.md
    └── worker-scaling.md
```

The additional database documents and directories are recommended organizational extensions. Create them when their corresponding documentation or implementation is available.

## 3. Database Technology

### Primary database

**MySQL with InnoDB** is the documented relational database target.

InnoDB provides:

- ACID transactions.
- Row-level locking.
- Foreign-key constraints.
- Crash recovery.
- Consistent reads.
- Transactional data modifications.

### Database responsibilities

The relational database should serve as the authoritative system of record for transactional application data.

Potential responsibilities include:

- User accounts.
- Student profiles.
- Admission applications.
- Counselling records.
- Document metadata.
- Payment records.
- Employer accounts.
- Job applications.
- Recruitment records.
- Administrative operations.
- Audit records.

Large document binaries and media should generally use dedicated object storage, with access-controlled metadata stored in MySQL.

## 4. Logical Architecture

```text
                    MEDORBITS GLOBAL
                           |
                           v
                    Application Layer
                           |
              +————+————+
              |            |            |
              v            v            v
          Controllers   Services    Workers
              |            |            |
              +————+————+
                           |
                           v
                    Repository Layer
                           |
                           v
                    Database Pool
                           |
                           v
                    MySQL / InnoDB
                           |
             +-————+-————+
             |             |             |
             v             v             v
         Backups       Monitoring     Recovery
```

The architecture separates application business logic from database access.

Database queries should normally be implemented through the repository or data-access layer rather than being scattered throughout controllers.

## 5. Database Module Responsibilities

| Module | Database responsibilities |
|—|—|
| Authentication | Users, credentials, sessions |
| User management | Profiles and account settings |
| Education | Courses, colleges, universities |
| Admissions | Applications and admission records |
| Counselling | Choices, allocations, status |
| Documents | Metadata and verification |
| Payments | Transactions and reconciliation |
| Recruitment | Employers and candidates |
| Jobs | Listings and applications |
| Internships | Opportunities and applications |
| Notifications | Delivery and notification records |
| Analytics | Aggregated reporting data |
| Administration | Permissions and audit records |

Use appropriate foreign keys, unique constraints, and transaction boundaries to preserve relationships.

## 6. Environment Separation

Maintain independent database environments.

| Environment | Purpose | Data policy |
|—|—|—|
| Development | Feature development | Synthetic or test data |
| Testing | Automated testing | Disposable test data |
| Staging | Release validation | Controlled test data |
| Production | Live operations | Protected operational data |

### Environment requirements

- Separate credentials.
- Separate database instances or schemas as appropriate.
- Independent backup policies.
- Restricted production access.
- Environment-specific connection pools.
- Controlled migrations.
- No accidental production data modification from development tools.

Do not copy production personal information into lower environments without an approved and protected data-handling process.

## 7. Connection Management

All application database access should use controlled connection pooling.

Requirements:

- Define maximum connections per application instance.
- Include background workers in connection budgeting.
- Configure connection acquisition timeouts.
- Release connections after operations.
- Handle database outages gracefully.
- Avoid unbounded connection creation.
- Support graceful application shutdown.

Example connection budget:

```text
Total database connections =
    API application connections
  + Worker connections
  + Scheduled job connections
  + Administrative reserve
  + Monitoring connections
  + Maintenance reserve
```

Connection limits must remain within the database server’s actual capacity.

Refer to:

`capacity-planning.md`

## 8. Data Integrity Standards

All transactional tables should follow appropriate integrity controls.

Recommended practices:

- Primary keys.
- Foreign-key constraints.
- Unique constraints.
- Appropriate nullability.
- Validated data types.
- Explicit timestamps.
- Transactional updates.
- Referential integrity.
- Idempotent critical operations.

Avoid relying exclusively on frontend validation.

Critical business rules must be enforced in the backend and, where appropriate, through database constraints.

## 9. Transaction Management

Transactions are required for operations that must succeed or fail together.

Examples:

- Application submission.
- Payment state updates.
- Counselling allocation.
- Document verification.
- Account changes.
- Administrative approval.

Transaction requirements:

1. Keep transactions short.
2. Avoid external API calls inside open transactions.
3. Use suitable isolation levels.
4. Handle deadlocks safely.
5. Apply idempotency to retryable operations.
6. Avoid unnecessary locking.
7. Verify outcomes before retrying uncertain operations.

Payment processing must reconcile external provider state before retrying ambiguous transactions.

## 10. Database Security

Database security must follow least-privilege principles.

### Access controls

- Separate runtime and administrative accounts.
- Restrict access by network and host.
- Use strong credentials.
- Rotate credentials according to policy.
- Avoid global administrative privileges for application accounts.
- Restrict schema modification permissions.
- Review database user privileges regularly.

### Data protection

- Use encrypted database connections where supported.
- Protect backup files.
- Restrict access to personal information.
- Avoid logging credentials and sensitive document content.
- Apply appropriate retention and deletion policies.
- Maintain access audit records.

### Secret management

Never commit:

- Database passwords.
- Production connection strings.
- Private keys.
- API tokens.
- Unencrypted credential files.

Store production secrets in an approved secret manager or protected deployment environment.

## 11. Backup and Recovery

Backup infrastructure is maintained separately.

```text
/infrastructure/backup/
```

Current documented files:

| File | Responsibility |
|—|—|
| `README.md` | Backup architecture |
| `mysql-backup.sh` | MySQL backup |
| `restore-mysql.sh` | MySQL restoration |
| `restore-drill.md` | Recovery testing |

### Proposed recovery objectives

| Metric | Proposed target |
|—|—|
| Recovery Point Objective | 24 hours |
| Recovery Time Objective | 4 hours |
| Backup frequency | Daily |
| Local retention | 14 days |
| Restore drill | Monthly |

These are planning targets, not verified recovery guarantees.

Point-in-time recovery requires an appropriately configured and tested binary log recovery process.

### Backup requirements

- Automated execution.
- Compression.
- Checksum verification.
- Restricted file permissions.
- Retention management.
- Recovery testing.
- Off-site storage strategy.
- Monitoring and failure alerts.

Do not consider a backup successful solely because a file exists.

## 12. Database Capacity Planning

Capacity planning must consider:

- CPU utilization.
- RAM utilization.
- Storage consumption.
- Database growth.
- Active connections.
- Query throughput.
- Query latency.
- Index size.
- Transaction volume.
- Backup overhead.
- Worker concurrency.

The capacity planning document defines proposed infrastructure profiles and alert thresholds.

Reference:

`capacity-planning.md`

All sizing assumptions must be validated using real workload measurements.

## 13. Database Maintenance

Routine maintenance includes:

- Database availability checks.
- Connection monitoring.
- Slow-query review.
- Storage analysis.
- Index review.
- Transaction and lock monitoring.
- Backup verification.
- User privilege review.
- Restore drills.
- Version compatibility reviews.

Reference:

`maintenance.md`

Production maintenance must follow a documented change and rollback procedure.

## 14. Query Performance Standards

Database queries should be designed for predictable performance.

Requirements:

- Use indexes based on observed query patterns.
- Avoid unbounded result sets.
- Implement pagination.
- Avoid unnecessary columns.
- Avoid N+1 query patterns.
- Review expensive joins.
- Monitor slow queries.
- Use query execution plans.
- Keep transactions short.

Suggested application-level p95 planning targets:

| Query type | Target |
|—|—:|
| Simple indexed lookup | Below 50 ms |
| Standard application query | Below 150 ms |
| Multi-table query | Below 300 ms |
| Complex report | Below 1 second |

These targets require workload-specific validation.

## 15. Database Migrations

All schema changes must be version-controlled.

Recommended migration requirements:

- Unique migration identifiers.
- Ordered execution.
- Reproducible changes.
- Rollback strategy where possible.
- Staging validation.
- Production approval.
- Migration logs.
- Backup before high-risk changes.

Avoid manually changing production schemas without recording the change in the migration system.

Destructive schema migrations require additional review.

## 16. Background Jobs and Database Load

Background workers may generate significant database activity.

Relevant workloads include:

- Admissions processing.
- Notification delivery.
- Document processing.
- Payment reconciliation.
- Recruitment.
- Analytics.
- External integrations.
- Maintenance tasks.

Requirements:

- Limit worker concurrency.
- Use controlled connection pools.
- Avoid excessive polling.
- Batch large operations.
- Apply backpressure.
- Release connections promptly.
- Make retryable operations idempotent.

Related documentation:

```text
/infrastructure/queues/README.md
/infrastructure/queues/retry-policy.md
/infrastructure/queues/dead-letter-policy.md
/infrastructure/queues/worker-scaling.md
```

Do not allow queue scaling to exceed the database connection or transaction capacity.

## 17. Monitoring and Alerting

Monitor database health continuously where supported.

### Core metrics

| Category | Metrics |
|—|—|
| Availability | Connection success, uptime |
| Connections | Active, idle, maximum |
| Performance | Query latency, throughput |
| Storage | Used space, free space, growth |
| Transactions | Deadlocks, lock waits |
| InnoDB | Buffer pool, row operations |
| Backups | Success, duration, age |
| Replication | Lag and synchronization status |

### Initial alert recommendations

| Condition | Suggested alert |
|—|—|
| CPU above 70% sustained | Warning |
| CPU above 90% sustained | Critical |
| Connection usage above 70% | Warning |
| Connection usage above 90% | Critical |
| Free storage below 30% | Warning |
| Free storage below 10% | Critical |
| Backup older than 24 hours | Warning |
| Backup older than 48 hours | Critical |

Thresholds must be calibrated to the actual provider and environment.

## 18. Disaster Recovery

Database recovery planning must cover:

1. Database server failure.
2. Accidental deletion.
3. Data corruption.
4. Credential compromise.
5. Storage failure.
6. Application migration failure.
7. Regional infrastructure outage.
8. Provider outage.

Each recovery procedure must identify:

- Responsible operator.
- Recovery source.
- Recovery environment.
- Required credentials.
- Expected recovery duration.
- Data validation procedure.
- Application validation procedure.
- Rollback or escalation path.

Recovery drills must be performed in an isolated environment.

## 19. Operational Scripts

Recommended future structure:

```text
infrastructure/database/scripts/
├── README.md
├── health-check.sh
├── connection-report.sh
├── storage-report.sh
├── slow-query-report.sh
├── backup-verification.sh
└── migration-check.sh
```

These scripts are proposed additions and should be created only when their implementation is ready.

Operational scripts must:

- Validate required environment variables.
- Fail safely.
- Avoid printing secrets.
- Use explicit database targets.
- Prevent accidental production operations.
- Provide meaningful exit codes.
- Support audit logging.

Destructive scripts must require explicit authorization.

## 20. Recommended Database Standards

| Area | Standard |
|—|—|
| Storage engine | InnoDB |
| Character set | utf8mb4 |
| Collation | Explicitly selected and consistent |
| Time handling | UTC storage convention |
| Primary keys | Explicit and stable |
| Indexes | Query-driven |
| Migrations | Version-controlled |
| Access | Least privilege |
| Backups | Automated and verified |
| Transactions | Short and controlled |
| Connections | Bounded pooling |
| Monitoring | Continuous where supported |

Database defaults must be verified against the actual MySQL version and hosting provider.

## 21. Production Readiness Checklist

### Infrastructure

- [ ] MySQL version documented.
- [ ] Database environment separated.
- [ ] Storage capacity verified.
- [ ] Connection capacity verified.
- [ ] Network restrictions configured.
- [ ] TLS configuration reviewed.

### Application integration

- [ ] Connection pooling configured.
- [ ] Repository access standardized.
- [ ] Query timeouts configured.
- [ ] Transaction boundaries reviewed.
- [ ] Error handling implemented.
- [ ] Migration workflow documented.

### Reliability

- [ ] Backup automation verified.
- [ ] Checksums validated.
- [ ] Restore process tested.
- [ ] Recovery objectives measured.
- [ ] Monitoring configured.
- [ ] Alerting tested.

### Security

- [ ] Application database account restricted.
- [ ] Administrative access restricted.
- [ ] Credentials stored securely.
- [ ] Sensitive information excluded from logs.
- [ ] Retention policies reviewed.
- [ ] Audit requirements documented.

## 22. Related Documentation

| Document | Description |
|—|—|
| `capacity-planning.md` | Resource sizing and growth forecasting |
| `maintenance.md` | Routine database maintenance |
| `../backup/README.md` | Backup and recovery architecture |
| `../backup/mysql-backup.sh` | MySQL backup implementation |
| `../backup/restore-mysql.sh` | MySQL restore implementation |
| `../backup/restore-drill.md` | Recovery testing procedure |
| `../queues/README.md` | Background processing architecture |
| `../queues/worker-scaling.md` | Worker concurrency planning |
| `../queues/retry-policy.md` | Retry behavior |
| `../queues/dead-letter-policy.md` | Failed-job handling |

## 23. Implementation Status

The database infrastructure documentation establishes the intended operational baseline.

It does not independently confirm that:

- Production MySQL is configured.
- All application modules use the documented repository architecture.
- Connection pooling is fully implemented.
- Monitoring and alerting are operational.
- Database migrations are automated.
- Read replicas are configured.
- Off-site backups are active.
- Recovery targets have been achieved.

Update implementation status only after verification against the actual repository and deployed infrastructure.

## 24. Recommended Implementation Order

1. Verify the actual MySQL version and provider.
2. Review the existing database schema.
3. Standardize connection pooling.
4. Establish migration management.
5. Implement database health monitoring.
6. Verify backup and restore procedures.
7. Establish baseline performance metrics.
8. Perform load testing.
9. Validate recovery procedures.
10. Review capacity monthly.

—

**Maintainer:** MedOrbits Global Engineering  
**Database:** MySQL / InnoDB  
**Review Frequency:** Monthly  
**Document Classification:** Internal Infrastructure Documentation
