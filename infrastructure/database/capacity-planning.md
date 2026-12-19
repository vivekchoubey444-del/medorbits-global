# MedOrbits Global — Database Capacity Planning

**File:** `infrastructure/database/capacity-planning.md`  
**Document Version:** 1.0.0  
**Database:** MySQL  
**Status:** Planning baseline  
**Review Frequency:** Monthly and before major releases

—

## 1. Purpose

This document defines the capacity-planning framework for the MedOrbits Global database infrastructure.

Its objectives are to:

- Estimate database resource requirements.
- Plan for application and user growth.
- Prevent connection exhaustion.
- Maintain acceptable query performance.
- Forecast storage requirements.
- Establish scaling thresholds.
- Protect database availability.
- Support backup and recovery operations.
- Provide measurable capacity indicators.

All initial values in this document are planning recommendations, not measured production requirements.

Actual capacity must be established through workload monitoring and load testing.

## 2. Database Scope

The database may support the following MedOrbits modules:

| Module | Expected database workload |
|—|—|
| Authentication | Reads and writes |
| User management | Reads and writes |
| Student profiles | Reads and writes |
| Admissions | High transactional activity |
| Applications | High transactional activity |
| Document management | Metadata and access records |
| College directory | Read-heavy |
| Course directory | Read-heavy |
| Counselling | Read and write |
| Payments | Transaction-critical |
| Recruitment | Reads and writes |
| Jobs and internships | Read-heavy |
| Notifications | Frequent writes |
| Analytics | Aggregation and reporting |
| Administration | Mixed workload |
| Audit logs | Append-heavy |

Document binaries should normally be stored in dedicated object storage rather than directly in relational database tables, unless a specific requirement justifies database storage.

## 3. Capacity Planning Principles

The database should be designed around:

1. Availability.
2. Transaction consistency.
3. Predictable query latency.
4. Controlled connection usage.
5. Storage growth.
6. Backup and restore capacity.
7. Security and access isolation.
8. Horizontal application scalability.
9. Measured resource utilization.
10. Recoverability.

Avoid scaling based solely on registered user count.

Capacity depends on concurrent users, request frequency, transaction complexity, query patterns, background jobs, and reporting workloads.

## 4. Initial Infrastructure Profiles

The following profiles provide an initial sizing framework.

They are illustrative starting points, not guaranteed production configurations.

| Profile | vCPU | RAM | Initial storage |
|—|—:|—:|—:|
| Development | 1–2 | 2–4 GB | 20–40 GB |
| Staging | 2 | 4–8 GB | 50–100 GB |
| Small production | 2–4 | 8 GB | 100 GB |
| Medium production | 4–8 | 16–32 GB | 250 GB |
| Large production | 8–16 | 32–64 GB | 500 GB+ |

### Selection criteria

Choose an initial profile based on:

- Actual database size.
- Peak concurrent connections.
- Query execution time.
- Transaction throughput.
- Buffer pool requirements.
- Storage IOPS.
- Backup duration.
- Replication requirements, if applicable.

Do not deploy a larger profile merely because the application has many registered users.

## 5. Workload Classification

### 5.1 Read-heavy workloads

Examples:

- College searches.
- Course listings.
- University information.
- Admission guidance.
- Public FAQs.
- Job listings.
- Static reference data.

Optimization:

- Appropriate indexes.
- Pagination.
- Query caching where safe.
- Read replicas when justified.
- Avoiding unnecessary joins.

### 5.2 Write-heavy workloads

Examples:

- Application submissions.
- User registration.
- Payment records.
- Document metadata.
- Notification records.
- Audit events.

Optimization:

- Short transactions.
- Proper indexes.
- Batched background operations.
- Idempotent write operations.
- Controlled connection concurrency.

### 5.3 Mixed workloads

Examples:

- Student dashboards.
- Administrative dashboards.
- Application tracking.
- Counselling management.
- Recruitment management.

Optimization:

- Query profiling.
- Efficient pagination.
- Selective aggregation.
- Separate reporting workloads where justified.

## 6. Connection Capacity Planning

Connection exhaustion can prevent the application from serving legitimate requests.

The database connection budget must account for:

- Web application instances.
- Background workers.
- Scheduled jobs.
- Administrative access.
- Monitoring tools.
- Migration processes.
- Backup and maintenance operations.

### 6.1 Connection budget

Use this planning formula:

```text
Total expected connections =
    Web instances × connections per instance
  + Worker instances × connections per worker
  + Scheduled job connections
  + Administrative connections
  + Monitoring connections
  + Maintenance reserve
```

Example planning calculation:

| Consumer | Instances | Connections each | Total |
|—|—:|—:|—:|
| API application | 3 | 10 | 30 |
| Admission workers | 2 | 3 | 6 |
| Notification workers | 2 | 2 | 4 |
| Document workers | 1 | 2 | 2 |
| Scheduled jobs | 1 | 2 | 2 |
| Administration | — | — | 5 |
| Monitoring | — | — | 2 |
| Maintenance reserve | — | — | 9 |
| **Total** | | | **60** |

This example assumes a database limit sufficient to support the planned connection budget.

It is not a statement about the current MedOrbits deployment.

### 6.2 Connection management requirements

- Use connection pooling.
- Set a maximum pool size per application instance.
- Configure connection acquisition timeouts.
- Configure idle connection expiration.
- Avoid creating a new connection for every request.
- Close connections during graceful shutdown.
- Monitor active and idle connections.
- Reserve capacity for maintenance.
- Avoid unlimited worker concurrency.

### 6.3 Pool configuration example

Illustrative configuration:

```javascript
const databasePoolConfig = {
  connectionLimit: 10,
  waitForConnections: true,
  queueLimit: 100,
  connectTimeout: 10000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
};

module.exports = databasePoolConfig;
```

Adjust the configuration to the actual MySQL driver and application architecture.

The pool size must be coordinated across all deployed application and worker instances.

## 7. Storage Capacity Planning

Database storage includes more than table data.

Account for:

- Table data.
- Indexes.
- Transaction logs.
- Binary logs.
- Temporary tables.
- Undo and redo logs.
- Replication overhead.
- Backup staging space.
- Operational reserve.

### 7.1 Storage calculation

```text
Required storage =
    Current database data
  + Current indexes
  + Projected data growth
  + Index growth
  + Operational overhead
  + Safety reserve
```

Recommended planning approach:

Maintain at least 25–30% free database storage capacity where practical.

The exact reserve should reflect provider storage expansion behavior, backup requirements, and peak write volume.

### 7.2 Illustrative growth forecast

Assume the following hypothetical baseline:

- Initial database footprint: 20 GB.
- Monthly growth: 8%.
- Forecast period: 12 months.

Formula:

```text
Future storage = Initial storage × (1 + monthly growth)^months
```

Example:

```text
20 × (1.08)^12 ≈ 50.36 GB
```

This estimates the future database footprint before additional operational reserve.

It is an example only. Replace the assumptions with measured database growth.

### 7.3 Storage monitoring

Track:

- Total allocated storage.
- Used storage.
- Free storage.
- Daily growth.
- Monthly growth.
- Table size.
- Index size.
- Binary log size.
- Temporary disk usage.

Alert when:

| Condition | Suggested severity |
|—|—|
| Free space below 30% | Warning |
| Free space below 20% | High |
| Free space below 10% | Critical |
| Unexpected growth spike | Investigate |

## 8. MySQL Buffer Pool Planning

For MySQL using InnoDB, the buffer pool is a major memory allocation.

It caches frequently accessed table and index pages.

For a dedicated database server, an initial planning range may be:

```text
60–75% of available RAM
```

This is not a universal setting.

Leave adequate memory for:

- Operating system.
- MySQL connection buffers.
- Per-query memory.
- Temporary operations.
- Replication.
- Monitoring.
- Backup processes.

For shared hosting or managed database services, follow provider-specific recommendations.

Monitor:

- Buffer pool utilization.
- Read requests.
- Physical reads.
- Buffer pool hit rate.
- Dirty pages.
- Eviction activity.

A high cache hit ratio is useful, but it should not replace query analysis.

## 9. Query Performance Capacity

Database performance should be measured using actual query behavior.

### 9.1 Query optimization requirements

- Index frequently filtered columns.
- Index foreign-key relationships appropriately.
- Avoid unnecessary `SELECT *`.
- Use bounded pagination.
- Avoid unbounded result sets.
- Avoid N+1 query patterns.
- Review expensive joins.
- Avoid functions on indexed columns in filtering conditions when they prevent index usage.
- Use transactions only for necessary operations.
- Avoid long-running transactions.
- Analyze query execution plans.

### 9.2 Query latency targets

Initial service objectives for planning:

| Query category | Target p95 latency |
|—|—:|
| Simple indexed lookup | Below 50 ms |
| Standard application query | Below 150 ms |
| Multi-table query | Below 300 ms |
| Complex administrative report | Below 1 second |

These are application-level planning targets, not guarantees.

Measure database execution time separately from total HTTP request latency.

### 9.3 Slow query monitoring

Use MySQL slow query logging where supported.

Example configuration concept:

```ini
slow_query_log = ON
long_query_time = 1
log_queries_not_using_indexes = OFF
```

Do not enable aggressive logging without considering log volume and disk usage.

Review slow queries regularly and prioritize those with high frequency or high cumulative execution time.

## 10. Transaction Capacity

Transactions are especially important for:

- Application submissions.
- Payment processing.
- Counselling allocations.
- Document verification.
- User account changes.
- Administrative operations.

Requirements:

- Use InnoDB for transactional tables.
- Keep transactions short.
- Avoid external API calls inside open transactions.
- Apply appropriate isolation levels.
- Use unique constraints for critical identifiers.
- Implement idempotency for retryable operations.
- Handle deadlocks with controlled retry logic.
- Preserve payment and application audit trails.

### Payment transaction safety

Payment processing must not depend on blindly repeating a database write.

Use:

1. Unique payment references.
2. Idempotency keys.
3. Provider transaction verification.
4. Transactional state updates.
5. Reconciliation for ambiguous outcomes.
6. Audit records.

Do not retry an uncertain payment operation without first checking the provider’s transaction state.

## 11. Index Capacity Planning

Indexes improve read performance but consume storage and increase write costs.

Index planning should consider:

- Query frequency.
- Filtering columns.
- Sorting columns.
- Join columns.
- Uniqueness requirements.
- Data distribution.
- Composite index order.
- Write overhead.

Example:

```sql
CREATE INDEX idx_applications_status_created
ON applications (status, created_at);
```

The example assumes that these columns exist and that the index supports an observed query pattern.

Do not add indexes solely because a column appears important.

Before adding or removing indexes:

1. Review query execution plans.
2. Check existing indexes.
3. Estimate storage impact.
4. Test write performance.
5. Validate in staging.
6. Record the migration.

## 12. Backup and Recovery Capacity

Database capacity planning must include backup operations.

The MedOrbits backup directory currently has a documented MySQL backup and restore workflow.

Plan for:

- Backup file storage.
- Temporary compression space.
- Checksum files.
- Backup retention.
- Restore staging space.
- Database import time.
- Recovery validation.
- Off-site backup storage.

### Backup capacity formula

```text
Required backup storage =
    Average compressed backup size
  × Number of retained backups
  + Temporary backup space
  + Restore workspace
```

The actual compression ratio depends on database content.

### Recovery objectives

Proposed planning targets:

| Metric | Proposed target |
|—|—|
| Recovery Point Objective | 24 hours |
| Recovery Time Objective | 4 hours |
| Backup frequency | Daily |
| Local retention | 14 days |
| Restore drill | Monthly |

These are proposed operational objectives, not verified recovery capabilities.

A daily backup alone does not guarantee a 24-hour RPO under every failure scenario.

Point-in-time recovery requires suitable binary log retention and a tested recovery process.

## 13. Replication and Read Scaling

Read replicas may be considered when:

- Read traffic consistently exceeds primary capacity.
- Reporting workloads affect transactional queries.
- The application can tolerate replication lag.
- The database provider supports reliable replication.

Potential read replica workloads:

- College directory searches.
- Course listings.
- Public information.
- Analytics queries.
- Administrative reports.

Do not send consistency-sensitive reads to replicas without accounting for replication lag.

Keep these operations on the primary database when immediate consistency is required:

- Payment confirmation.
- Application submission confirmation.
- Counselling allocation.
- Critical authorization decisions.
- Immediate read-after-write operations.

Replication introduces additional operational complexity and must be monitored.

## 14. Background Worker Database Load

MedOrbits includes planned asynchronous workloads for:

- Admissions.
- Notifications.
- Documents.
- Payments.
- Recruitment.
- Analytics.
- Integrations.
- Maintenance.

Workers must not consume unlimited database connections.

Requirements:

- Set per-worker connection limits.
- Control job concurrency.
- Batch bulk operations.
- Avoid unnecessary polling.
- Use backpressure.
- Release connections promptly.
- Apply idempotent job handling.
- Separate heavy analytics workloads where appropriate.

Worker concurrency must be included in the total database connection budget.

## 15. Database Scaling Strategy

Use the following progression.

### Stage 1 — Optimize

- Identify slow queries.
- Add justified indexes.
- Reduce unnecessary queries.
- Tune connection pools.
- Optimize pagination.
- Review transaction duration.

### Stage 2 — Increase resources

- Increase CPU.
- Increase RAM.
- Expand storage.
- Improve storage IOPS.
- Review provider limits.

### Stage 3 — Separate workloads

- Move reporting workloads to dedicated infrastructure.
- Introduce read replicas.
- Separate background processing.
- Review caching opportunities.

### Stage 4 — Advanced architecture

Consider only when justified by measured demand:

- Database sharding.
- Partitioning.
- Multi-region replication.
- Dedicated analytics infrastructure.
- Specialized data stores.

Do not introduce sharding or distributed database complexity prematurely.

## 16. Capacity Alert Thresholds

Initial alert recommendations:

| Metric | Warning | Critical |
|—|—:|—:|
| CPU utilization | Above 70% sustained | Above 90% sustained |
| RAM utilization | Above 75% | Above 90% |
| Connection usage | Above 70% | Above 90% |
| Storage usage | Above 70% | Above 85% |
| Query p95 latency | Above target | Sustained severe breach |
| Deadlocks | Unexpected increase | Repeated transaction failures |
| Replication lag | Above 5 seconds | Above 30 seconds |
| Backup age | Above 24 hours | Above 48 hours |

These thresholds are starting points and must be calibrated to the database provider and workload.

Alert on sustained conditions rather than isolated short-lived spikes.

## 17. Monitoring Metrics

Collect the following metrics.

### Resource metrics

- CPU utilization.
- RAM utilization.
- Disk utilization.
- Disk IOPS.
- Disk throughput.
- Network throughput.

### MySQL metrics

- Active connections.
- Threads running.
- Queries per second.
- Transactions per second.
- Slow queries.
- Deadlocks.
- Lock waits.
- Buffer pool utilization.
- Temporary tables.
- InnoDB row operations.

### Operational metrics

- Backup success rate.
- Backup duration.
- Restore duration.
- Database growth.
- Replication lag.
- Connection acquisition timeout.
- Application database errors.

## 18. Capacity Review Schedule

| Activity | Frequency |
|—|—|
| Connection review | Weekly |
| Slow query review | Weekly |
| Storage growth review | Weekly |
| Backup verification | Daily |
| Capacity forecast | Monthly |
| Index review | Monthly |
| Load testing | Before major releases |
| Restore drill | Monthly |
| Infrastructure review | Quarterly |

Record significant changes and capacity decisions.

## 19. Capacity Planning Report Template

Use this template for each monthly review.

```text
MEDORBITS GLOBAL
DATABASE CAPACITY REPORT

Reporting period:
Environment:
Database provider:
MySQL version:

1. DATABASE SIZE
Current database size:
Previous database size:
Monthly growth:
Free storage:

2. CONNECTIONS
Maximum configured connections:
Peak active connections:
Average active connections:
Connection timeouts:

3. PERFORMANCE
Average query latency:
p95 query latency:
Slow query count:
Deadlocks:
Lock wait incidents:

4. RESOURCES
CPU utilization:
RAM utilization:
Disk utilization:
Disk IOPS:

5. BACKUP
Latest successful backup:
Backup size:
Backup duration:
Latest restore drill:
Restore duration:

6. RISKS
Current bottlenecks:
Capacity risks:
Required actions:

7. DECISIONS
Scaling recommendation:
Responsible owner:
Target completion date:
Review date:
```

## 20. Production Readiness Checklist

### Database infrastructure

- [ ] MySQL version documented.
- [ ] Database size measured.
- [ ] Storage capacity verified.
- [ ] Connection limit verified.
- [ ] Connection pools configured.
- [ ] Buffer pool reviewed.
- [ ] Database monitoring enabled.

### Application performance

- [ ] Slow queries reviewed.
- [ ] Indexes validated.
- [ ] Pagination enforced.
- [ ] Transaction boundaries reviewed.
- [ ] Worker concurrency controlled.
- [ ] Database timeouts configured.

### Recovery

- [ ] Automated backups operational.
- [ ] Backup integrity verified.
- [ ] Restore process tested.
- [ ] Recovery objectives measured.
- [ ] Off-site backup strategy reviewed.

### Security

- [ ] Database not publicly exposed unnecessarily.
- [ ] Credentials stored securely.
- [ ] Least-privilege access configured.
- [ ] TLS enabled where supported.
- [ ] Sensitive data excluded from logs.
- [ ] Administrative access restricted.

## 21. Implementation Status

This document defines the database capacity-planning framework.

It does not establish that:

- A production database has a particular CPU or RAM allocation.
- The application has a measured number of concurrent users.
- Connection pool settings are deployed.
- Read replicas are configured.
- Storage thresholds are monitored.
- Performance objectives have been achieved.
- Disaster recovery targets have been tested.

Update the capacity report using actual infrastructure and workload measurements.

## 22. Recommended Next Steps

1. Confirm the production MySQL provider and version.
2. Record the current database size and storage allocation.
3. Measure peak application and worker connections.
4. Establish baseline query latency.
5. Configure database monitoring.
6. Perform representative load testing.
7. Validate backup and restore duration.
8. Review capacity monthly.

—

**Owner:** MedOrbits Global Engineering  
**Document:** Database Capacity Planning  
**Review:** Monthly  
**Classification:** Internal Infrastructure Documentation
