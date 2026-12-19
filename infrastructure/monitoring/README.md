# MedOrbits Global — Monitoring Infrastructure

**Directory:** `/infrastructure/monitoring/`  
**Version:** 1.0.0  
**Classification:** Internal Infrastructure Documentation  
**Status:** Monitoring Architecture Baseline  
**Review Frequency:** Monthly

—

## 1. Overview

The MedOrbits Global Monitoring Infrastructure provides centralized visibility into application availability, performance, infrastructure health, background processing, database operations, security events, and external service dependencies.

The monitoring architecture is intended to:

- Detect service outages.
- Identify performance degradation.
- Monitor API availability.
- Track database health.
- Observe background workers and queues.
- Monitor infrastructure resource utilization.
- Detect security-related anomalies.
- Verify backup and recovery operations.
- Generate actionable alerts.
- Support incident investigation.
- Measure service reliability.

Monitoring must provide actionable operational information without exposing sensitive application or user data.

**Important:** This directory defines the monitoring architecture and operational standards. It does not confirm that a monitoring provider, dashboards, agents, or alert integrations have already been deployed.

## 2. Directory Structure

```text
infrastructure/
└── monitoring/
    ├── README.md
    ├── alerting.md
    ├── health-checks.md
    ├── metrics.md
    ├── dashboards.md
    ├── logging.md
    ├── tracing.md
    ├── incident-response.md
    ├── synthetic-monitoring.md
    ├── sla-slo.md
    ├── retention-policy.md
    ├── runbooks/
    │   └── README.md
    └── reports/
        └── README.md
```

The additional documents and directories are recommended extensions. Create them when their corresponding policies or implementations are ready.

## 3. Monitoring Architecture

### Logical architecture

```text
                 MEDORBITS GLOBAL
                         |
                         v
                 Application Services
                         |
          +—————+—————+
          |              |              |
          v              v              v
       Backend        Frontend        Workers
          |              |              |
          +—————+—————+
                         |
                         v
                 Telemetry Collection
                         |
          +—————+—————+
          |              |              |
          v              v              v
        Metrics         Logs          Traces
          |              |              |
          +—————+—————+
                         |
                         v
                 Monitoring Platform
                         |
          +—————+—————+
          |              |              |
          v              v              v
      Dashboards       Alerts       Reports
                         |
                         v
                 Incident Management
```

This is a logical architecture. The telemetry collector and monitoring provider must be selected and configured separately.

## 4. Monitoring Scope

| Component | Monitoring responsibility |
|—|—|
| Frontend | Availability and performance |
| Backend API | Requests, latency, errors |
| Authentication | Login and access failures |
| MySQL | Connections, queries, storage |
| Redis, if deployed | Availability and memory |
| Workers | Process health and job execution |
| Queues | Backlog, retries, failures |
| Documents | Storage and processing |
| Payments | Transaction processing |
| Recruitment | Application processing |
| Notifications | Delivery and provider failures |
| Cloudflare | Edge errors and traffic |
| Backup infrastructure | Backup and recovery status |
| External APIs | Availability and response times |
| Hosting infrastructure | CPU, memory, disk, network |

Monitoring coverage should be based on actual deployed services.

## 5. Core Observability Pillars

### 5.1 Metrics

Metrics provide numerical measurements of application and infrastructure behavior.

Examples:

- Request count.
- Request latency.
- HTTP error rate.
- Database connection utilization.
- Queue depth.
- Worker availability.
- CPU utilization.
- Memory usage.
- Storage consumption.
- Backup age.

### 5.2 Logging

Logs provide contextual records of application and infrastructure events.

Examples:

- Application errors.
- Authentication failures.
- Database connection failures.
- Payment processing events.
- Background job failures.
- Deployment events.
- Security events.

Logs must not contain credentials, tokens, or unnecessary personal information.

### 5.3 Distributed tracing

Tracing helps identify performance bottlenecks across multiple services.

Examples:

- API request processing.
- Database query execution.
- External API calls.
- Queue job execution.
- Document processing.
- Payment provider requests.

Use correlation IDs and trace IDs to connect related operations.

## 6. Health Checks

Health checks determine whether services are functioning and ready to receive traffic.

Recommended endpoints:

| Endpoint | Purpose |
|—|—|
| `/health` | Basic health |
| `/health/live` | Process liveness |
| `/health/ready` | Traffic readiness |
| `/health/dependencies` | Dependency summary |
| `/health/deep` | Restricted diagnostics |

Liveness and readiness must remain separate.

A temporary database outage should not automatically cause repeated restarts of an otherwise functioning application process.

Reference:

`health-checks.md`

## 7. Metrics Collection

Metrics should be collected from:

- Application processes.
- API endpoints.
- Database infrastructure.
- Background workers.
- Queue systems.
- Hosting environments.
- Cloudflare services.
- Backup processes.
- External integrations.

### Core metric categories

| Category | Example metrics |
|—|—|
| Application | Request count, error rate |
| Performance | p50, p95, p99 latency |
| Database | Connections, slow queries |
| Workers | Active workers, job duration |
| Queues | Pending jobs, oldest job age |
| Infrastructure | CPU, RAM, disk |
| Security | Failed logins, suspicious activity |
| Backup | Last successful backup, duration |
| Integrations | Timeout rate, provider errors |

Metrics should use consistent names, labels, units, and timestamps.

Avoid high-cardinality labels containing user IDs, email addresses, document IDs, or unrestricted request values.

## 8. Alerting

Alerting converts significant monitoring conditions into operational notifications.

Severity levels:

| Severity | Description |
|—|—|
| SEV-1 | Critical outage or major security incident |
| SEV-2 | Major service degradation |
| SEV-3 | Significant operational issue |
| SEV-4 | Warning or maintenance requirement |
| INFO | Informational event |

Alerting requirements:

- Actionable conditions.
- Defined thresholds.
- Evaluation windows.
- Deduplication.
- Notification ownership.
- Escalation procedures.
- Recovery notifications.
- Alert history.

Reference:

`alerting.md`

## 9. Database Monitoring

Monitor MySQL performance and availability.

### Database metrics

- Active connections.
- Connection utilization.
- Queries per second.
- Transaction throughput.
- Slow query count.
- Deadlocks.
- Lock waits.
- Buffer pool utilization.
- Storage consumption.
- Replication lag, if applicable.
- Backup freshness.

### Initial alert recommendations

| Condition | Warning | Critical |
|—|—:|—:|
| CPU utilization | Above 70% | Above 90% |
| Connection usage | Above 70% | Above 90% |
| Free storage | Below 30% | Below 10% |
| Backup age | Above 24 hours | Above 48 hours |
| Query latency | Above workload target | Sustained severe breach |

These thresholds are provisional and must be calibrated against actual infrastructure.

Related documentation:

```text
infrastructure/database/
├── README.md
├── capacity-planning.md
└── maintenance.md
```

## 10. Worker and Queue Monitoring

MedOrbits background processing may include:

- Admissions.
- Notifications.
- Documents.
- Payments.
- Recruitment.
- Analytics.
- Integrations.
- Maintenance.

Monitor:

- Worker availability.
- Worker heartbeat.
- Active jobs.
- Completed jobs.
- Failed jobs.
- Retry counts.
- Queue depth.
- Oldest pending job age.
- Dead-letter messages.
- Processing duration.

Do not automatically replay failed payment jobs without verifying provider transaction state and idempotency.

Related documentation:

```text
infrastructure/queues/
├── README.md
├── retry-policy.md
├── dead-letter-policy.md
└── worker-scaling.md
```

## 11. Cloudflare Monitoring

Where Cloudflare services are deployed, monitor:

- Worker request volume.
- Worker exceptions.
- HTTP 5xx responses.
- CPU execution limits.
- DNS resolution.
- TLS validity.
- WAF events.
- Rate-limit events.
- Origin connectivity.
- Deployment failures.

Monitoring coverage depends on the selected Cloudflare services and account capabilities.

Cloudflare monitoring must be integrated with application monitoring where useful.

Reference:

`infrastructure/cloudflare/README.md`

## 12. Logging Standards

All application services should follow a consistent structured logging format.

Recommended fields:

```json
{
  “timestamp”: “2026-12-19T00:00:00.000Z”,
  “level”: “error”,
  “service”: “medorbits-api”,
  “environment”: “production”,
  “event”: “database_connection_failed”,
  “correlationId”: “example-correlation-id”,
  “traceId”: “example-trace-id”
}
```

The values above are illustrative.

### Logging requirements

- Use structured JSON logs.
- Include timestamps.
- Include service and environment.
- Include correlation identifiers.
- Use appropriate severity levels.
- Redact sensitive information.
- Avoid duplicate error logging.
- Apply log retention policies.
- Restrict access to production logs.

Never log:

- Passwords.
- Authentication tokens.
- Database credentials.
- Payment credentials.
- Full identity documents.
- Unnecessary personal information.

## 13. Distributed Tracing

Tracing should help identify slow operations across application boundaries.

Recommended trace boundaries:

```text
Incoming API Request
        |
        v
Authentication
        |
        v
Controller
        |
        v
Service Layer
        |
        +——> Repository / MySQL
        |
        +——> External API
        |
        +——> Queue Producer
                         |
                         v
                    Worker Process
                         |
                         v
                    Final Operation
```

Requirements:

- Propagate trace context.
- Use consistent correlation IDs.
- Capture operation duration.
- Record dependency failures.
- Avoid sensitive span attributes.
- Sample high-volume traffic appropriately.

Do not collect full request bodies or identity documents in traces.

## 14. Dashboard Standards

Recommended dashboard groups:

| Dashboard | Purpose |
|—|—|
| Executive overview | Overall platform health |
| Application | API and frontend performance |
| Database | MySQL health and capacity |
| Workers and queues | Background processing |
| Security | Authentication and access anomalies |
| Payments | Transaction processing health |
| Integrations | External provider availability |
| Infrastructure | Resource utilization |
| Backup and recovery | Backup and restore status |

Dashboards should display:

- Current health.
- Historical trends.
- Error rates.
- Latency.
- Active incidents.
- Relevant alert thresholds.

Do not display sensitive user records or credentials.

## 15. Synthetic Monitoring

Synthetic monitoring checks important user-facing workflows.

Recommended scenarios:

- Website homepage availability.
- Login page availability.
- API health endpoint.
- Course directory access.
- College search.
- Admission guidance access.
- Student dashboard availability.
- Document upload readiness.
- Payment page availability.

Synthetic tests must not create real applications, initiate real payments, or send actual customer notifications unless using approved test accounts and sandbox providers.

## 16. Service Reliability Objectives

Proposed initial objectives:

| Service | Planning objective |
|—|—|
| Public website | 99.9% availability |
| Core API | 99.9% availability |
| Authentication | 99.9% availability |
| Admission workflows | 99.9% availability |
| Payment processing | 99.9% availability |
| Background processing | Workload-specific completion objective |

These are proposed targets, not measured service levels or contractual guarantees.

Define service-level indicators and service-level objectives using real production measurements.

Reference:

`sla-slo.md` (recommended future document).

## 17. Incident Management

Monitoring incidents should follow a consistent lifecycle:

```text
Detection
   |
   v
Alert Triggered
   |
   v
Acknowledgement
   |
   v
Severity Assessment
   |
   v
Investigation
   |
   v
Mitigation
   |
   v
Recovery Validation
   |
   v
Incident Closure
   |
   v
Post-Incident Review
```

Incident records should include:

- Incident identifier.
- Severity.
- Affected services.
- Detection timestamp.
- Business impact.
- Timeline.
- Root cause.
- Remediation.
- Responsible owner.
- Resolution time.

Reference:

`incident-response.md` (recommended future document).

## 18. Monitoring Security

Monitoring infrastructure must follow least-privilege access.

Requirements:

- Restrict dashboard access.
- Protect monitoring credentials.
- Encrypt communication where supported.
- Apply log access controls.
- Redact personal information.
- Restrict deep diagnostics.
- Protect alert webhooks.
- Maintain audit trails.
- Review access periodically.

Monitoring data can contain sensitive operational information and must be protected accordingly.

## 19. Data Retention

Retention should be defined by data category.

| Data | Suggested planning approach |
|—|—|
| Application metrics | 30–90 days |
| Operational logs | 30–90 days |
| Security logs | According to security policy |
| Incident records | According to audit requirements |
| Distributed traces | 7–30 days |
| Backup metadata | According to backup policy |

These are proposed planning ranges, not implemented retention settings.

Retention must account for:

- Storage costs.
- Investigation requirements.
- Security obligations.
- Applicable legal requirements.
- Data minimization.
- Provider capabilities.

## 20. Monitoring Provider Selection

Select a monitoring platform based on:

- Node.js and browser support.
- MySQL monitoring.
- Infrastructure metrics.
- Log ingestion.
- Distributed tracing.
- Alerting integrations.
- Dashboard capabilities.
- Data retention controls.
- Security and access controls.
- Cost and usage limits.

Possible categories include:

- Application Performance Monitoring.
- OpenTelemetry-compatible observability.
- Metrics and dashboard platforms.
- Log aggregation services.
- Uptime monitoring platforms.
- Incident management systems.

Do not assume a specific provider is already selected.

## 21. Environment Separation

Monitoring should distinguish between:

| Environment | Monitoring purpose |
|—|—|
| Development | Debugging and local diagnostics |
| Testing | Test execution and failures |
| Staging | Release validation |
| Production | Availability and operational reliability |

Production alerting should not be overwhelmed by development or staging events.

Use environment-specific dashboards and alert routing.

## 22. Operational Review Schedule

| Activity | Frequency |
|—|—|
| Production health review | Daily |
| Critical alert review | Daily |
| Error trend analysis | Weekly |
| Slow query review | Weekly |
| Alert noise review | Weekly |
| Dashboard review | Monthly |
| Threshold calibration | Monthly |
| Capacity review | Monthly |
| Access review | Quarterly |
| Monitoring architecture review | Quarterly |

## 23. Production Readiness Checklist

### Monitoring foundation

- [ ] Monitoring provider selected.
- [ ] Metric collection configured.
- [ ] Structured logging implemented.
- [ ] Correlation IDs implemented.
- [ ] Distributed tracing reviewed.
- [ ] Environment separation configured.

### Application monitoring

- [ ] Health endpoints implemented.
- [ ] API availability monitored.
- [ ] Request latency monitored.
- [ ] HTTP error rates monitored.
- [ ] Frontend availability monitored.

### Infrastructure monitoring

- [ ] MySQL monitoring configured.
- [ ] Worker monitoring configured.
- [ ] Queue monitoring configured.
- [ ] Storage monitoring configured.
- [ ] Cloudflare monitoring reviewed.
- [ ] Backup monitoring configured.

### Alerting

- [ ] Severity levels configured.
- [ ] Notification channels connected.
- [ ] On-call ownership assigned.
- [ ] Deduplication enabled.
- [ ] Escalation tested.
- [ ] Recovery notifications tested.

### Security and reliability

- [ ] Dashboard access restricted.
- [ ] Sensitive information redacted.
- [ ] Log retention configured.
- [ ] Monitoring system health monitored.
- [ ] Incident procedures documented.
- [ ] Recovery tests completed.

## 24. Related Documentation

| Document | Purpose |
|—|—|
| `alerting.md` | Alert severity and notification policy |
| `health-checks.md` | Liveness, readiness and dependency checks |
| `metrics.md` | Metric naming and collection standards |
| `dashboards.md` | Dashboard organization |
| `logging.md` | Structured logging standards |
| `tracing.md` | Distributed tracing |
| `incident-response.md` | Incident management |
| `synthetic-monitoring.md` | User journey monitoring |
| `sla-slo.md` | Reliability objectives |
| `retention-policy.md` | Monitoring data retention |

Some documents in this table are recommended future additions and should not be considered implemented until created and reviewed.

## 25. Implementation Status

This README establishes the intended monitoring infrastructure structure.

It does not confirm that:

- A monitoring platform has been deployed.
- Metrics are being collected.
- Dashboards are operational.
- Alert notifications are connected.
- Distributed tracing is enabled.
- Database monitoring is active.
- Worker metrics are available.
- Production SLOs are achieved.
- Incident response automation exists.

Update the implementation status as components are verified.

## 26. Recommended Implementation Order

1. Implement application liveness and readiness endpoints.
2. Establish structured application logging.
3. Add API latency and error metrics.
4. Integrate MySQL monitoring.
5. Add worker and queue observability.
6. Configure production dashboards.
7. Implement actionable alerts.
8. Add external dependency monitoring.
9. Introduce distributed tracing.
10. Validate incident response and recovery procedures.

—

**Maintainer:** MedOrbits Global Engineering  
**Infrastructure Area:** Monitoring and Observability  
**Review Frequency:** Monthly  
**Classification:** Internal Infrastructure Documentation
