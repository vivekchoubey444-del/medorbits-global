# MedOrbits Background Jobs

**Module:** `src/jobs`  
**Purpose:** Scheduled background processing, maintenance, notifications, reminders, and financial reconciliation.

## 1. Overview

The jobs module contains independent background workers responsible for recurring and asynchronous operations across the MedOrbits platform.

Jobs must remain separate from HTTP request handlers and business controllers.

## 2. Directory Structure

```text
src/jobs/
├── README.md
├── application-reminders.job.js
├── cleanup-expired-sessions.job.js
├── cleanup.job.js
├── expire-subscriptions.job.js
├── notifications.job.js
├── payment-reconciliation.job.js
├── process-email-queue.job.js
├── process-notifications.job.js
└── reminders.job.js
```

## 3. Job Responsibilities

| Job | Responsibility |
|—|—|
| `application-reminders.job.js` | Application deadline reminders |
| `cleanup-expired-sessions.job.js` | Remove expired sessions |
| `cleanup.job.js` | Coordinate general cleanup tasks |
| `expire-subscriptions.job.js` | Expire subscriptions past their validity |
| `notifications.job.js` | Process notification delivery |
| `payment-reconciliation.job.js` | Reconcile gateway and database payments |
| `process-email-queue.job.js` | Process queued email messages |
| `process-notifications.job.js` | Process pending notifications |
| `reminders.job.js` | Process scheduled reminders |

## 4. Job Design Standards

Every job should:

1. Export a standalone execution function.
2. Export a scheduler/start function where recurring execution is required.
3. Validate dependencies and configuration.
4. Prevent overlapping executions within its process.
5. Support graceful shutdown.
6. Log execution results and failures.
7. Use bounded batch processing.
8. Implement retry policies where appropriate.
9. Avoid exposing sensitive information in logs.
10. Remain independent of HTTP request and response objects.

## 5. Dependency Injection

Jobs should receive repositories, services, and loggers through dependency injection.

Example:

```js
import {
  startRemindersJob,
} from ‘./reminders.job.js’;

const reminderJob = startRemindersJob({
  reminderRepository,
  notificationService,
  logger,
});

export default reminderJob;
```

Do not instantiate database connections, email providers, or payment gateways independently inside job modules.

## 6. Configuration

Recommended configuration:

| Setting | Default | Purpose |
|—|—:|—|
| `enabled` | `true` | Enable or disable a job |
| `intervalMs` | Job-specific | Execution interval |
| `batchSize` | Job-specific | Maximum records per batch |
| `retryAttempts` | `3` | Maximum operation attempts |
| `retryDelayMs` | Job-specific | Delay between attempts |

Production configuration should be managed through validated environment settings or centralized application configuration.

## 7. Scheduling Strategy

Use a centralized job bootstrap to start and stop background jobs.

Recommended structure:

```text
src/
├── jobs/
│   ├── README.md
│   └── *.job.js
├── workers/
│   ├── job-runner.js
│   └── worker-bootstrap.js
└── config/
    └── jobs.config.js
```

Responsibilities:

- `job-runner.js`: Job registration and execution coordination.
- `worker-bootstrap.js`: Worker startup and shutdown.
- `jobs.config.js`: Centralized scheduling configuration.
- Individual job files: Business-specific processing.

Do not start recurring jobs automatically when importing their modules.

## 8. Reliability and Concurrency

In-process execution locks prevent overlapping runs only within one Node.js process.

For multiple application instances, implement:

- Distributed job locks.
- Atomic database record claiming.
- Processing leases with expiry.
- Idempotency keys.
- Retry limits and exponential backoff.
- Dead-letter handling.
- Transactional outbox patterns where required.

Use a durable queue for critical workflows rather than relying exclusively on `setTimeout` or `EventEmitter`.

## 9. Payment Reconciliation

Payment reconciliation requires additional controls:

- Verify gateway responses and webhook signatures.
- Match transaction references, amounts, and currencies.
- Prevent duplicate reconciliation.
- Never initiate refunds or captures as a side effect of reconciliation.
- Route discrepancies to manual review.
- Maintain an auditable reconciliation history.

## 10. Notification and Email Processing

Notification workers should:

- Claim pending records atomically.
- Respect recipient preferences and consent.
- Validate delivery channels.
- Use provider-level idempotency where supported.
- Record delivery status.
- Retry transient failures only.
- Avoid logging message bodies and confidential recipient information.

## 11. Session and Subscription Maintenance

Session cleanup must remove only expired or invalidated sessions.

Subscription expiration must:

- Use authoritative subscription expiry dates.
- Perform atomic status transitions.
- Preserve billing and audit history.
- Avoid changing subscriptions with unresolved payment states.
- Trigger related notifications only after successful state changes.

## 12. Error Handling and Observability

Each job should expose useful execution metrics:

- Execution count.
- Successful executions.
- Failed executions.
- Processing duration.
- Records processed.
- Records skipped.
- Retry count.
- Last successful execution.
- Last execution error.

Logs should include job names, timestamps, execution identifiers, and safe record references.

Never log passwords, access tokens, payment credentials, or unnecessary personal information.

## 13. Graceful Shutdown

During application shutdown:

1. Stop scheduling new executions.
2. Allow active operations to finish within a configured timeout.
3. Release distributed locks and processing leases.
4. Preserve unfinished records for retry.
5. Close database and queue connections.

A forced shutdown must not silently mark unfinished work as successful.

## 14. Testing Standards

Every job should have tests covering:

- Successful execution.
- Disabled configuration.
- Invalid dependencies.
- Empty batches.
- Batch-size limits.
- Retry behavior.
- Repository failures.
- Duplicate execution prevention.
- Graceful shutdown.
- Idempotency.
- Concurrent worker execution.

Use mocked repositories and service providers for unit tests. Add integration tests against the actual queue and database adapters.

## 15. Implementation Status

| Capability | Status |
|—|—|
| Individual job modules | Defined |
| Dependency injection contracts | Defined |
| In-process scheduling | Available in individual modules |
| Distributed scheduling | Not implemented |
| Persistent job queue | Not implemented |
| Distributed locking | Not implemented |
| Centralized job registry | Planned |
| Dead-letter processing | Planned |
| Job execution dashboard | Planned |

## 16. Production Architecture

Recommended production execution flow:

```text
Application Bootstrap
        |
        v
Worker Bootstrap
        |
        v
Central Job Runner
        |
        v
Scheduled Job
        |
        v
Repository / Service
        |
        v
Database / Queue / Provider
        |
        v
Execution Logs and Metrics
```

## 17. Architectural Principle

Background jobs must be idempotent, observable, recoverable, and safe to execute more than once.

Critical business state changes must be protected by database transactions and durable processing mechanisms.
