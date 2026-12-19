# MedOrbits Workers

**Package:** MedOrbits Global  
**Version:** 3.2.2  
**Directory:** `src/workers/`

## 1. Overview

The workers directory contains background job processors for asynchronous MedOrbits operations.

Responsibilities include:

- Document processing and verification.
- Email delivery.
- Image optimization.
- Notifications.
- Scheduled reminders.
- Report generation.
- System cleanup.

## 2. Directory Structure

```text
workers/
├── README.md
├── cleanup.worker.js
├── document.worker.js
├── email.worker.js
├── image.worker.js
├── notifications.worker.js
├── reminders.worker.js
├── report.worker.js
└── worker-runtime.js
```

## 3. Worker Responsibilities

| Worker | Responsibility |
|—|—|
| `cleanup.worker.js` | Remove expired sessions, tokens and temporary data |
| `document.worker.js` | Verify, process and archive documents |
| `email.worker.js` | Process queued email delivery |
| `image.worker.js` | Optimize images and generate thumbnails |
| `notifications.worker.js` | Deliver email, SMS, push and in-app notifications |
| `reminders.worker.js` | Process admission and application reminders |
| `report.worker.js` | Generate and export reports |
| `worker-runtime.js` | Shared background worker execution runtime |

## 4. Architecture

```text
Application
    |
    v
Job Producer
    |
    v
Durable Job Queue
    |
    v
Worker Runtime
    |
    v
Worker Handler
    |
    v
Service Layer
    |
    v
Repository / External Provider
    |
    v
Job Status Update
```

Workers should delegate business logic to services instead of directly implementing database operations.

## 5. Worker Contract

Each worker should:

1. Validate incoming job data.
2. Verify required dependencies.
3. Execute the assigned operation.
4. Return a structured result.
5. Log operational failures.
6. Re-throw errors for queue retry handling.
7. Avoid exposing sensitive information.

Example:

```javascript
async function processJob(job, services = {}) {
  if (!job?.id) {
    throw new Error(‘Valid job ID is required.’);
  }

  if (typeof services.execute !== ‘function’) {
    throw new Error(‘Execution service is required.’);
  }

  return services.execute(job);
}

module.exports = { processJob };
```

## 6. Runtime Configuration

The shared runtime accepts:

| Option | Default | Description |
|—|—:|—|
| `name` | `medorbits-worker` | Worker identifier |
| `handler` | Required | Job processing function |
| `queue` | Required | Queue adapter |
| `intervalMs` | `5000` | Polling interval |
| `batchSize` | `10` | Maximum jobs claimed per batch |

The queue adapter must implement:

- `claim(options)`
- `complete(job, result)`
- `fail(job, error)`

Job claiming must be atomic to prevent multiple workers from processing the same job.

## 7. Reliability Requirements

Production workers must support:

- Durable job storage.
- Atomic job claiming.
- Retry limits.
- Exponential backoff.
- Job leases and visibility timeouts.
- Dead-letter queues.
- Idempotency keys.
- Graceful shutdown.
- Failure recovery.
- Execution timeouts.
- Distributed concurrency control.

The current runtime is a basic polling implementation. It does not independently provide distributed locking, durable storage, retry scheduling or dead-letter handling.

## 8. Security

- Validate all job payloads.
- Enforce authorization in the service layer.
- Never trust user-supplied ownership identifiers.
- Never log passwords, tokens or payment credentials.
- Use private storage for admission documents.
- Restrict report access to authorized users.
- Validate image content before processing.
- Prevent arbitrary filesystem access.
- Verify payment and webhook events server-side.

## 9. Error Handling

Workers should distinguish between:

- Validation errors.
- Temporary infrastructure failures.
- External provider failures.
- Permanent processing failures.
- Authorization failures.

Retry temporary failures only. Permanent failures should be recorded for investigation rather than retried indefinitely.

## 10. Logging

Use the centralized application logger.

Recommended fields:

- Worker name.
- Job ID.
- Operation.
- Execution status.
- Duration.
- Retry count.
- Error code.

Never log full document contents, authentication secrets or sensitive student records.

## 11. Testing

Recommended tests:

```text
tests/
└── workers/
    ├── cleanup.worker.test.js
    ├── document.worker.test.js
    ├── email.worker.test.js
    ├── image.worker.test.js
    ├── notifications.worker.test.js
    ├── reminders.worker.test.js
    ├── report.worker.test.js
    └── worker-runtime.test.js
```

Test successful execution, invalid payloads, missing dependencies, service failures, retries, duplicate jobs and shutdown behavior.

## 12. Operational Guidelines

- Keep workers independent of HTTP request lifecycles.
- Use dependency injection for services and repositories.
- Avoid long-running synchronous operations.
- Limit batch sizes and concurrent processing.
- Use graceful shutdown during deployment.
- Monitor queue depth and processing latency.
- Keep job payloads small; store large files in private object storage.
- Use database transactions for critical state changes.

## 13. Implementation Status

The worker modules and basic runtime are defined in this directory.

A production deployment still requires a configured queue adapter, durable job storage, retry policies, worker registration, monitoring and process supervision.

—

**Maintainer:** MedOrbits Global  
**Version:** 3.2.2  
**License:** MIT
