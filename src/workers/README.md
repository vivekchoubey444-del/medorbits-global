# MedOrbits Global — Background Workers

**Package:** `@medorbits/core`  
**Version:** `3.2.3`  
**Directory:** `src/workers/`  
**Module System:** ES Modules  
**Runtime:** Node.js 22+

—

## 1. Overview

The workers directory contains background processing modules for asynchronous MedOrbits Global operations.

Responsibilities include:

- Document validation and processing.
- Email delivery.
- Image optimization and transformation.
- Multi-channel notifications.
- Scheduled reminders.
- Report generation and exports.
- Temporary file and cache cleanup.
- Shared worker execution and lifecycle management.

Workers are designed to operate independently of HTTP request lifecycles.

They use dependency injection to connect processing logic with repositories, services, storage systems and external providers.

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
| `cleanup.worker.js` | Remove expired temporary files and configured artifacts |
| `document.worker.js` | Validate and process uploaded documents |
| `email.worker.js` | Process asynchronous email delivery |
| `image.worker.js` | Validate, optimize and transform images |
| `notifications.worker.js` | Deliver multi-channel notifications |
| `reminders.worker.js` | Process scheduled reminders |
| `report.worker.js` | Generate CSV and JSON reports |
| `worker-runtime.js` | Provide shared in-process worker lifecycle and job execution |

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
Worker Registration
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
    +-——————+
    |                   |
    v                   v
Repository          External Provider
    |                   |
    +———+———+
              |
              v
        Job Status Update
              |
              v
        Monitoring / Logs
```

### Architectural principles

1. Keep workers independent of HTTP request handling.
2. Inject repositories and services rather than hardcoding database connections.
3. Keep job payloads small.
4. Store large documents and images in private storage.
5. Use durable job storage for production workloads.
6. Make processing operations idempotent.
7. Separate job execution from job scheduling.
8. Use centralized logging and monitoring.

## 5. Worker Contract

Every worker should:

1. Validate incoming job data.
2. Verify required dependencies.
3. Enforce processing constraints.
4. Execute the assigned operation.
5. Return a structured result.
6. Record operational failures.
7. Re-throw failures when queue-level retry handling is responsible.
8. Avoid exposing sensitive information.
9. Support safe shutdown.
10. Avoid starting automatically when imported.

### Standard ESM example

```javascript
export async function processJob(job, services = {}) {
  if (!job || typeof job.id !== ‘string’ || !job.id.trim()) {
    throw new TypeError(‘Valid job ID is required.’);
  }

  if (typeof services.execute !== ‘function’) {
    throw new TypeError(‘Execution service is required.’);
  }

  return services.execute(job);
}

export default processJob;
```

## 6. Worker Runtime

`worker-runtime.js` provides an in-process execution runtime.

Current capabilities:

- Worker lifecycle states.
- Configurable concurrency.
- Job submission.
- Job validation callbacks.
- Retry attempts.
- Retry delays.
- Graceful shutdown.
- Runtime statistics.

### Runtime configuration

| Option | Default | Description |
|—|—:|—|
| `name` | `medorbits-worker` | Worker identifier |
| `concurrency` | `1` | Maximum concurrent jobs |
| `maxRetries` | `2` | Maximum retry attempts |
| `retryDelayMs` | `1000` | Base retry delay |
| `shutdownTimeoutMs` | `15000` | Shutdown waiting period |
| `enabled` | `true` | Enable or disable worker |

### Runtime example

```javascript
import { createWorkerRuntime } from ‘./worker-runtime.js’;

const worker = createWorkerRuntime({
  config: {
    name: ‘example-worker’,
    concurrency: 3,
    maxRetries: 2
  },

  validateJob(job) {
    if (!job || typeof job.id !== ‘string’) {
      throw new TypeError(‘Invalid job.’);
    }

    return job;
  },

  async processor(job, context) {
    return {
      jobId: context.jobId,
      processed: true
    };
  }
});

worker.start();

const result = await worker.submit({
  id: ‘JOB-1001’
});

console.log(result);

await worker.shutdown();
```

**Important:** The current runtime is in-memory. It does not implement persistent queues, distributed locking, database leases or dead-letter queues.

## 7. Individual Worker Interfaces

### 7.1 Cleanup Worker

File: `cleanup.worker.js`

Primary export:

```javascript
import { runCleanup } from ‘./cleanup.worker.js’;
```

Responsibilities:

- Scan configured cleanup directories.
- Apply file-retention policies.
- Skip symbolic links.
- Enforce file-count limits.
- Support dry-run execution.
- Report deletion and failure statistics.

The cleanup worker does not automatically remove empty directories or database records.

### 7.2 Document Worker

File: `document.worker.js`

Primary exports:

```javascript
import {
  processDocument,
  processDocumentWithRetry
} from ‘./document.worker.js’;
```

Responsibilities:

- Validate document metadata.
- Check supported file formats.
- Verify file signatures.
- Enforce file-size limits.
- Delegate document processing.
- Report processing results.

OCR, antivirus scanning, PDF parsing and archival storage require separate integrations.

### 7.3 Email Worker

File: `email.worker.js`

Primary export:

```javascript
import { createEmailWorker } from ‘./email.worker.js’;
```

Responsibilities:

- Validate email jobs.
- Process multiple recipients.
- Manage concurrent delivery.
- Retry failed delivery attempts.
- Track delivery results.
- Support graceful shutdown.

An SMTP or transactional email provider must be injected.

### 7.4 Image Worker

File: `image.worker.js`

Primary export:

```javascript
import { processImage } from ‘./image.worker.js’;
```

Responsibilities:

- Validate image signatures.
- Enforce image-size limits.
- Restrict supported image formats.
- Resize and transform images.
- Generate optimized image outputs.
- Support JPEG, PNG and WebP output.

A compatible image processor, such as Sharp, must be installed and injected.

### 7.5 Notifications Worker

File: `notifications.worker.js`

Primary export:

```javascript
import {
  createNotificationsWorker
} from ‘./notifications.worker.js’;
```

Supported channels:

- In-app.
- Email.
- SMS.
- WhatsApp.
- Push notifications.

Responsibilities:

- Validate notification payloads.
- Route jobs to channel-specific providers.
- Process recipients.
- Retry failed deliveries.
- Track notification outcomes.

Provider integrations, consent management and persistent notification storage are separate requirements.

### 7.6 Reminders Worker

File: `reminders.worker.js`

Primary export:

```javascript
import {
  createRemindersWorker
} from ‘./reminders.worker.js’;
```

Responsibilities:

- Retrieve due reminders.
- Process scheduled notifications.
- Handle expired reminders.
- Record delivery attempts.
- Update reminder statuses.
- Support periodic polling and shutdown.

The repository must implement atomic reminder claiming to prevent duplicate delivery across application instances.

### 7.7 Report Worker

File: `report.worker.js`

Primary export:

```javascript
import { generateReport } from ‘./report.worker.js’;
```

Supported report types:

- Applications.
- Admissions.
- Students.
- Payments.
- Operations.

Supported formats:

- CSV.
- JSON.

Responsibilities:

- Validate report requests.
- Apply date filters.
- Enforce record limits.
- Generate report content.
- Write output files.
- Return structured report metadata.

PDF and XLSX generation require additional export integrations.

## 8. Reliability Requirements

Production deployment should provide:

- Durable job storage.
- Atomic job claiming.
- Configurable retry policies.
- Exponential backoff.
- Job leases and visibility timeouts.
- Dead-letter queues.
- Idempotency keys.
- Graceful shutdown.
- Stale-job recovery.
- Execution timeouts.
- Distributed concurrency control.
- Queue monitoring.

### Retry classification

| Failure | Recommended handling |
|—|—|
| Invalid job payload | Permanent failure |
| Authorization failure | Permanent failure |
| Missing document | Permanent failure |
| Temporary database outage | Retry |
| Network timeout | Retry with idempotency |
| Provider rate limit | Retry according to provider guidance |
| Unsupported format | Permanent failure |
| Internal processing error | Classify before retry |

Do not retry permanent failures indefinitely.

## 9. Security Requirements

- Validate every job payload.
- Enforce authorization in the service layer.
- Verify ownership using trusted database records.
- Never trust user-supplied ownership identifiers.
- Never log passwords, tokens or payment credentials.
- Store admission documents in private storage.
- Restrict report access to authorized users.
- Validate image content before processing.
- Restrict filesystem operations to approved directories.
- Verify payment and webhook events server-side.
- Enforce notification consent and suppression policies.
- Apply rate limits to external delivery providers.

## 10. Logging and Monitoring

Use the centralized application logger.

Recommended structured fields:

| Field | Purpose |
|—|—|
| `workerName` | Identifies the worker |
| `jobId` | Identifies the job |
| `operation` | Identifies the operation |
| `status` | Execution status |
| `durationMs` | Processing duration |
| `attempt` | Retry attempt |
| `errorCode` | Failure classification |

Recommended monitoring metrics:

- Queue depth.
- Jobs processed.
- Jobs failed.
- Retry frequency.
- Processing latency.
- Provider response time.
- Worker availability.
- Stale processing jobs.
- Dead-letter queue size.

Never log full document contents, authentication secrets or sensitive student records.

## 11. Graceful Shutdown

Worker shutdown should:

1. Stop accepting new jobs.
2. Stop scheduling additional polling cycles.
3. Allow active jobs to finish within a configured timeout.
4. Cancel or safely recover unfinished work.
5. Release database connections and provider resources.
6. Report final worker statistics.

Do not assume that an `AbortSignal` can forcibly terminate an operation. Injected processors and providers must cooperate with cancellation.

## 12. Testing

Recommended test structure:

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

Test cases should cover:

- Successful job execution.
- Invalid job payloads.
- Missing dependencies.
- Invalid file formats.
- File-size restrictions.
- Provider failures.
- Database failures.
- Retry limits.
- Duplicate job submissions.
- Partial notification delivery.
- Concurrent job execution.
- Shutdown during active processing.
- Filesystem access restrictions.

## 13. Operational Guidelines

- Keep workers independent of HTTP request lifecycles.
- Use dependency injection for repositories and services.
- Avoid synchronous filesystem and CPU-heavy operations.
- Limit batch sizes and concurrent processing.
- Use graceful shutdown during deployment.
- Monitor queue depth and processing latency.
- Keep job payloads small.
- Store large files in private object storage.
- Use database transactions for critical state changes.
- Separate production and test queues.
- Use process supervision for long-running workers.

## 14. Implementation Status

| Capability | Current status |
|—|—|
| Worker modules | Defined |
| Job validation | Implemented in individual workers |
| In-memory concurrency | Implemented in applicable workers |
| Basic retries | Implemented in applicable workers |
| Cleanup processing | Implemented |
| Document processing adapter | Implemented |
| Email provider adapter | Implemented |
| Image processing adapter | Implemented |
| Notification provider adapter | Implemented |
| Reminder repository adapter | Implemented |
| CSV and JSON reports | Implemented |
| Durable queue | Requires integration |
| Distributed locking | Requires integration |
| Dead-letter queue | Requires integration |
| Persistent retry scheduling | Requires integration |
| Central worker registration | Requires integration |
| Production monitoring | Requires integration |

The existence of a worker module does not establish that its external provider, repository or production infrastructure has been configured.

## 15. Validation

Run syntax checks from the repository root:

```bash
node —check src/workers/cleanup.worker.js
node —check src/workers/document.worker.js
node —check src/workers/email.worker.js
node —check src/workers/image.worker.js
node —check src/workers/notifications.worker.js
node —check src/workers/reminders.worker.js
node —check src/workers/report.worker.js
node —check src/workers/worker-runtime.js
```

Run the project test suite:

```bash
npm test
```

—

**Maintainer:** MedOrbits Global  
**Package Version:** 3.2.3  
**Module System:** ESM  
**License:** UNLICENSED (verify root package metadata)
