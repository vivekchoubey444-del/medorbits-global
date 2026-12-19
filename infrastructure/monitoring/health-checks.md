# MedOrbits Global — Health Checks and Service Readiness

**File:** `infrastructure/monitoring/health-checks.md`  
**Version:** 1.0.0  
**Classification:** Internal Infrastructure Documentation  
**Status:** Operational Baseline  
**Review Frequency:** Monthly

—

## 1. Purpose

This document defines the health-check architecture and operational requirements for MedOrbits Global.

Health checks provide a consistent mechanism to determine whether application services and infrastructure components are functioning correctly.

Objectives:

- Detect service failures.
- Monitor application availability.
- Verify critical dependencies.
- Identify database connectivity issues.
- Monitor background worker availability.
- Detect queue processing failures.
- Support deployment validation.
- Enable automated service recovery where appropriate.
- Provide reliable monitoring signals.
- Reduce unnecessary service interruptions.

## 2. Scope

Health checks cover:

| Component | Health-check responsibility |
|—|—|
| Frontend | Website availability |
| Backend API | Request handling |
| Authentication | Authentication service availability |
| MySQL | Database connectivity |
| Redis, if deployed | Cache or broker availability |
| Background workers | Worker process health |
| Queues | Job processing health |
| Document storage | Storage accessibility |
| Payment integrations | Provider connectivity |
| Email services | Notification delivery capability |
| SMS services | Provider connectivity |
| AI integrations | Provider availability |
| Cloudflare Workers | Edge execution |
| Backup system | Backup freshness and integrity |
| Scheduled jobs | Execution status |

The checks must reflect actual deployed components. Optional services should not cause failures when they are not configured or required.

## 3. Health-Check Types

MedOrbits should distinguish between four types of checks.

### 3.1 Liveness

Determines whether a process is running and capable of continuing execution.

Example:

```text
GET /health/live
```

A liveness check should be fast and should not depend on database availability.

Use cases:

- Process monitoring.
- Container restart decisions.
- Worker process supervision.
- Runtime failure detection.

### 3.2 Readiness

Determines whether a service is ready to receive traffic.

Example:

```text
GET /health/ready
```

A readiness check may verify required dependencies.

Use cases:

- Load balancer routing.
- Deployment validation.
- Traffic admission.
- Graceful startup and shutdown.

### 3.3 Dependency health

Determines whether critical external or internal dependencies are available.

Example:

```text
GET /health/dependencies
```

Possible dependencies:

- MySQL.
- Redis, if configured.
- Object storage.
- Critical internal APIs.

Do not expose sensitive dependency information publicly.

### 3.4 Deep diagnostics

Provides more detailed operational information for authorized monitoring systems.

Example:

```text
GET /health/deep
```

This endpoint may inspect:

- Database connectivity.
- Storage accessibility.
- Worker state.
- Queue backlog.
- Dependency latency.
- Application resource conditions.

Restrict access to trusted monitoring systems.

## 4. Health-Check Architecture

```text
                 Monitoring System
                         |
                         v
                  Health Endpoints
                         |
             +————+————+
             |           |           |
             v           v           v
          Liveness    Readiness   Diagnostics
             |           |           |
             v           v           v
          Process    Dependencies  Operational
           State       Status        Metrics
                         |
          +—————+—————+
          |              |              |
          v              v              v
       MySQL          Workers        Storage
          |              |              |
          v              v              v
      Connection       Queue         Provider
        Status         Status         Status
```

Health checks should be lightweight, predictable, and safe to execute repeatedly.

## 5. Endpoint Standards

Recommended endpoint structure:

| Endpoint | Purpose | Access |
|—|—|—|
| `/health` | Basic application health | Public or internal |
| `/health/live` | Liveness | Internal |
| `/health/ready` | Readiness | Internal |
| `/health/dependencies` | Dependency summary | Restricted |
| `/health/deep` | Detailed diagnostics | Authorized only |

The actual routes must be integrated into the existing application routing architecture.

Do not expose internal infrastructure details through public endpoints.

## 6. Response Format

Health endpoints should return consistent JSON.

### Healthy response

```json
{
  “status”: “healthy”,
  “service”: “medorbits-api”,
  “environment”: “production”,
  “timestamp”: “2026-12-19T00:00:00.000Z”
}
```

### Unhealthy response

```json
{
  “status”: “unhealthy”,
  “service”: “medorbits-api”,
  “environment”: “production”,
  “timestamp”: “2026-12-19T00:00:00.000Z”
}
```

### Dependency summary

```json
{
  “status”: “degraded”,
  “service”: “medorbits-api”,
  “dependencies”: {
    “database”: “healthy”,
    “storage”: “degraded”,
    “queue”: “healthy”
  }
}
```

These are response examples. Production responses must not reveal credentials, connection strings, internal hostnames, stack traces, or sensitive provider details.

## 7. HTTP Status Codes

Recommended status codes:

| Status | Meaning |
|—|—|
| 200 | Healthy |
| 204 | Healthy with no response body, if explicitly supported |
| 429 | Health endpoint rate limited |
| 503 | Service not ready or dependency unavailable |
| 500 | Unexpected health-check execution failure |

Liveness should generally return success while the process is functioning, even if a downstream dependency is temporarily unavailable.

Readiness should return an appropriate failure when a required dependency prevents the service from handling traffic safely.

## 8. Application Health Checks

Monitor:

- Process availability.
- Event loop responsiveness.
- Memory usage.
- CPU utilization.
- Request processing.
- HTTP error rate.
- Request latency.
- Startup completion.
- Graceful shutdown state.

### Suggested conditions

| Condition | Expected status |
|—|—|
| Application process running | Healthy |
| Startup incomplete | Not ready |
| Graceful shutdown started | Not ready |
| Required configuration missing | Not ready |
| Unrecoverable application initialization failure | Unhealthy |
| Temporary downstream failure | Degraded or not ready, depending on dependency |

Avoid making liveness depend on every downstream service.

## 9. Database Health Checks

Database health checks should verify that the application can connect to MySQL.

Recommended checks:

- Connection availability.
- Connection acquisition latency.
- Lightweight query execution.
- Connection timeout.
- Database error rate.

Example SQL:

```sql
SELECT 1;
```

### Database health states

| State | Meaning |
|—|—|
| Healthy | Connection and lightweight query succeed |
| Degraded | Connection works but latency or resource issues exist |
| Unhealthy | Required database connection fails |

Do not execute expensive queries during routine health checks.

### Database safety requirements

- Use a dedicated restricted monitoring account where practical.
- Apply short connection and query timeouts.
- Avoid returning database credentials.
- Avoid opening a new connection for every monitoring request.
- Prevent health-check traffic from exhausting the pool.

A failed optional reporting database should not necessarily make the primary API unready.

## 10. Redis and Cache Health Checks

Redis is an optional dependency unless explicitly selected for the deployed architecture.

Where Redis is deployed, monitor:

- Connection availability.
- Ping response.
- Response latency.
- Memory utilization.
- Eviction behavior.
- Connection errors.

A cache failure should not automatically cause application liveness failure.

Determine readiness impact based on whether Redis is required for the service’s core functionality.

Do not assume Redis is the selected queue provider.

## 11. Worker Health Checks

Background workers should expose process and workload health.

Monitor:

- Worker process availability.
- Worker startup status.
- Last successful job.
- Last failed job.
- Active jobs.
- Job processing latency.
- Worker heartbeat.
- Graceful shutdown status.

### Worker health states

| State | Meaning |
|—|—|
| Healthy | Worker active and processing normally |
| Degraded | Worker active but experiencing failures |
| Unhealthy | Worker stopped or unable to process required jobs |

A worker that is idle because no jobs are available should not be marked unhealthy solely for having no recent successful job.

Use heartbeat and queue activity together.

## 12. Queue Health Checks

Monitor:

- Queue availability.
- Pending job count.
- Active job count.
- Oldest pending job age.
- Failed jobs.
- Retry activity.
- Dead-letter queue count.
- Worker consumption rate.

Suggested health interpretation:

| Condition | Health |
|—|—|
| Normal queue depth | Healthy |
| Increasing backlog | Degraded |
| Oldest job exceeds service target | Degraded |
| No workers available for required queue | Unhealthy |
| Critical payment jobs repeatedly failing | Unhealthy / incident |

Queue thresholds must be specific to workload and business importance.

Do not replay dead-letter jobs automatically without checking idempotency and business state.

## 13. Storage Health Checks

Storage checks should verify that required storage resources are accessible.

Potential resources:

- Local temporary storage.
- Object storage.
- Document storage.
- Backup destinations.
- Static asset storage.

Monitor:

- Provider connectivity.
- Read access.
- Write access where appropriate.
- Available capacity.
- Request failures.
- Response latency.

Do not perform repeated production writes merely to test storage health.

Where write validation is necessary, use a dedicated health-check object with controlled cleanup.

## 14. Payment Provider Health Checks

Payment integrations require careful handling.

Health checks should verify provider availability through supported status or lightweight connectivity mechanisms.

Monitor:

- Provider connectivity.
- Authentication validity.
- API response latency.
- Rate-limit responses.
- Callback endpoint availability.
- Reconciliation backlog.

Do not initiate real payments or refunds as part of a routine health check.

A payment provider outage should degrade payment functionality without necessarily taking the entire MedOrbits platform offline.

## 15. Email and SMS Health Checks

Monitor:

- Provider connectivity.
- API authentication.
- Request failures.
- Rate limits.
- Delivery callback processing.
- Notification queue backlog.

Do not send actual messages to customers during routine health checks.

Use provider status APIs or controlled test destinations when supported.

## 16. Cloudflare Health Checks

Where Cloudflare Workers or related services are deployed, monitor:

- Worker availability.
- Execution errors.
- CPU limit exceptions.
- Route availability.
- DNS resolution.
- TLS validity.
- WAF configuration.
- Origin connectivity.

A Cloudflare Worker health endpoint must use the correct Worker entry point and runtime.

Do not assume an existing Express server is automatically compatible with the Cloudflare Workers runtime.

## 17. Backup Health Checks

Backup health should be evaluated independently from application health.

Monitor:

- Latest successful backup timestamp.
- Backup file existence.
- File size.
- Compression integrity.
- Checksum verification.
- Backup destination accessibility.
- Retention cleanup.
- Restore drill status.

Suggested status:

| Condition | Health |
|—|—|
| Recent verified backup | Healthy |
| Backup approaching freshness limit | Degraded |
| Backup older than 24 hours | Degraded |
| Backup older than 48 hours | Unhealthy |
| Checksum mismatch | Unhealthy |
| Failed restore drill | Unhealthy |

These are proposed operational thresholds.

A backup file’s existence does not prove that the database can be recovered.

## 18. External Integration Health

Monitor integrations such as:

- Education data providers.
- Document verification services.
- AI providers.
- Recruitment integrations.
- Email and SMS providers.
- Payment services.

Health checks should use:

- Provider status endpoints.
- Lightweight authentication checks.
- Connection timeouts.
- Circuit-breaker state.
- Recent failure statistics.

Avoid calling expensive external APIs on every health-check request.

Cache dependency health summaries for an appropriate short interval.

## 19. Health-Check Timeouts

Suggested initial timeout values:

| Check | Timeout |
|—|—:|
| Liveness | 1 second |
| Readiness | 3 seconds |
| Database connectivity | 2 seconds |
| Cache connectivity | 1 second |
| Storage connectivity | 3 seconds |
| External provider status | 5 seconds |
| Deep diagnostics | 10 seconds |

These are initial planning values.

Timeouts should be compatible with application, infrastructure, and monitoring provider limits.

## 20. Health-Check Frequency

Suggested polling intervals:

| Check | Frequency |
|—|—|
| Liveness | 10–15 seconds |
| Readiness | 15–30 seconds |
| Database | 30–60 seconds |
| Worker heartbeat | 15–30 seconds |
| Queue health | 30–60 seconds |
| Storage | 1–5 minutes |
| External integrations | 1–5 minutes |
| Backup freshness | 5–15 minutes |
| Deep diagnostics | 5 minutes or on demand |

Avoid excessive polling that adds unnecessary load to production systems.

## 21. Deployment Readiness

Before receiving production traffic, a newly deployed application should:

1. Complete configuration loading.
2. Initialize required services.
3. Verify essential dependencies.
4. Complete mandatory startup checks.
5. Register its readiness state.
6. Accept traffic only after successful readiness validation.

During shutdown:

1. Mark the instance as not ready.
2. Stop accepting new work.
3. Allow active requests to complete within a defined grace period.
4. Close database connections.
5. Stop workers safely.
6. Exit cleanly.

Health checks should be coordinated with the actual load balancer or hosting platform.

## 22. Graceful Degradation

Optional dependency failures should not automatically disable unrelated platform functions.

Examples:

| Failure | Expected behavior |
|—|—|
| AI provider unavailable | Core admissions services remain available |
| Email provider unavailable | Queue notifications for retry |
| SMS provider unavailable | Preserve notification state |
| Analytics unavailable | Continue transactional operations |
| Search cache unavailable | Use safe fallback if implemented |
| Payment provider unavailable | Disable or defer payment operations safely |
| Primary database unavailable | Stop database-dependent operations |

Degradation must never bypass authentication, authorization, or financial controls.

## 23. Security Requirements

Health endpoints must follow strict information-disclosure controls.

Public health responses should contain only minimal service status.

Never expose:

- Database hostnames.
- Database usernames.
- Passwords.
- API tokens.
- Environment secrets.
- Internal network addresses.
- Full stack traces.
- Personal information.
- Document metadata.
- Payment details.

Detailed diagnostics should be restricted to trusted monitoring infrastructure.

Apply rate limiting to externally accessible endpoints.

## 24. Monitoring Integration

Health checks should integrate with the selected monitoring platform.

Possible monitoring responsibilities:

- Periodic endpoint probing.
- HTTP status monitoring.
- Dependency availability.
- Response-time tracking.
- Worker heartbeat monitoring.
- Health-state transitions.
- Alert generation.

Health checks complement, but do not replace:

- Metrics.
- Distributed tracing.
- Application logs.
- Synthetic user journeys.
- Business transaction monitoring.

A service can return a healthy response while important business operations are still failing.

## 25. Example Health-Check Configuration

The following YAML is an illustrative configuration format.

It is not a deployable configuration for a specific monitoring platform.

```yaml
version: “1.0”

defaults:
  interval: 30s
  timeout: 3s
  retries: 3

services:

  api:
    required: true
    endpoints:
      liveness: /health/live
      readiness: /health/ready

  database:
    required: true
    type: mysql
    query: “SELECT 1”
    timeout: 2s

  redis:
    required: false
    type: redis
    timeout: 1s

  workers:
    required: true
    heartbeat_timeout: 60s

  storage:
    required: true
    timeout: 3s

  payments:
    required: false
    monitoring: provider_status

  notifications:
    required: false
    monitoring: provider_status

  backups:
    required: true
    maximum_backup_age: 24h
```

Required status must be determined per service and environment.

An optional service should not make an unrelated application component unready.

## 26. Alerting Integration

Health-state changes should generate alerts according to:

`infrastructure/monitoring/alerting.md`

Suggested mappings:

| Health state | Alert behavior |
|—|—|
| Healthy | No alert |
| Degraded | Warning or SEV-3 |
| Unhealthy | SEV-1 or SEV-2 depending on impact |
| Recovery | Recovery notification |
| Unknown | Monitoring-system warning |

Avoid generating repeated alerts for every failed probe.

Use consecutive failures, evaluation windows, and deduplication.

## 27. Testing Requirements

Health checks must be tested in development and staging.

Recommended tests:

- Application process stopped.
- Database unavailable.
- Database connection timeout.
- Redis unavailable, if deployed.
- Worker process stopped.
- Queue backlog increased.
- Storage unavailable.
- External provider timeout.
- Startup not completed.
- Graceful shutdown initiated.
- Monitoring agent unavailable.
- Health endpoint rate limited.

Verify:

- Correct HTTP status.
- Correct response schema.
- Correct readiness state.
- Correct liveness behavior.
- No sensitive information exposure.
- Appropriate alert generation.
- Recovery notification.

Do not simulate destructive failures on production without an approved controlled exercise.

## 28. Operational Health Report

Use this template for periodic service health reviews.

```text
MEDORBITS GLOBAL
SERVICE HEALTH REPORT

Reporting date:
Environment:
Monitoring provider:

APPLICATION
Liveness:
Readiness:
Availability:
Error rate:
p95 latency:

DATABASE
Connection status:
Connection utilization:
Query latency:
Storage utilization:

WORKERS
Active workers:
Failed jobs:
Heartbeat status:

QUEUES
Pending jobs:
Oldest job age:
Dead-letter count:

STORAGE
Availability:
Capacity:
Recent errors:

INTEGRATIONS
Payment provider:
Email provider:
SMS provider:
AI provider:

BACKUPS
Last successful backup:
Integrity status:
Latest restore drill:

INCIDENTS
Active incidents:
Resolved incidents:
Outstanding risks:

RECOMMENDATIONS
Required actions:
Responsible owner:
Review date:
```

## 29. Production Readiness Checklist

### Application

- [ ] Liveness endpoint implemented.
- [ ] Readiness endpoint implemented.
- [ ] Startup checks implemented.
- [ ] Graceful shutdown supported.
- [ ] Health response schema standardized.

### Dependencies

- [ ] MySQL health check implemented.
- [ ] Optional cache health check configured.
- [ ] Storage health check implemented.
- [ ] Worker heartbeat implemented.
- [ ] Queue monitoring configured.
- [ ] External dependency checks configured.

### Security

- [ ] Public response information restricted.
- [ ] Deep diagnostics protected.
- [ ] Health endpoints rate limited where appropriate.
- [ ] Secrets excluded from responses.
- [ ] Monitoring access restricted.

### Reliability

- [ ] Probe intervals configured.
- [ ] Timeouts configured.
- [ ] Failure thresholds tested.
- [ ] Readiness integrated with traffic routing.
- [ ] Alerts connected.
- [ ] Recovery notifications tested.

## 30. Implementation Status

This document defines the recommended health-check architecture.

It does not confirm that:

- All health endpoints exist.
- Database probes are implemented.
- Worker heartbeats are active.
- Queue monitoring is connected.
- Cloudflare health checks are configured.
- Load balancer readiness checks are enabled.
- External provider status checks are operational.
- Health alerts are deployed.

Update this section after verifying actual implementation.

## 31. Recommended Next Steps

1. Implement `/health/live` and `/health/ready`.
2. Add lightweight MySQL connectivity checks.
3. Implement worker heartbeat monitoring.
4. Integrate health checks with the selected monitoring platform.
5. Restrict detailed diagnostics.
6. Test dependency failures in staging.
7. Connect health-state changes to alerting.
8. Validate deployment and graceful shutdown behavior.

—

**Maintainer:** MedOrbits Global Engineering  
**Document:** Health Checks and Service Readiness  
**Review Frequency:** Monthly  
**Classification:** Internal Infrastructure Documentation
