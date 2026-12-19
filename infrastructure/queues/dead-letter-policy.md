# MEDORBITS GLOBAL
# Dead-Letter Queue (DLQ) Policy

**File:** `infrastructure/queues/dead-letter-policy.md`  
**Version:** 1.0.0  
**Category:** Infrastructure / Queue Management  
**Status:** Implementation policy  
**Applies to:** Asynchronous jobs, background workers, event processing, and message consumers

—

## 1. Purpose

This policy defines how MedOrbits handles messages and jobs that cannot be processed successfully after the permitted retry attempts.

The Dead-Letter Queue (DLQ) acts as a controlled quarantine mechanism for failed messages.

Its objectives are to:

- Prevent repeated processing of permanently failing messages.
- Protect workers from infinite retry loops.
- Preserve diagnostic information.
- Prevent message loss during processing failures.
- Support authorized investigation and recovery.
- Protect personal and confidential information.
- Maintain traceability of failed and replayed messages.
- Improve reliability of asynchronous application workflows.

A DLQ must not be treated as permanent message storage or as a substitute for application-level error handling.

—

## 2. Scope

This policy applies to asynchronous processing across MedOrbits, including:

| Domain | Example jobs |
|—|—|
| Admissions | Application processing and counselling updates |
| Student services | Profile synchronization and document processing |
| Notifications | Email, SMS, and in-app notifications |
| Career services | Job alerts and candidate workflow events |
| Recruitment | Employer and candidate notifications |
| Document services | Document verification and processing |
| Payments | Payment status synchronization and reconciliation |
| Analytics | Background aggregation and reporting |
| Integrations | External API synchronization |
| Administration | Scheduled maintenance and operational jobs |

The policy applies regardless of whether the underlying queue implementation uses Redis, a database-backed queue, RabbitMQ, or another message broker.

Implementation-specific behavior must be documented separately.

—

## 3. Core Principles

All queue and DLQ implementations must follow these principles:

1. **Bounded retries:** Every retry policy must have a defined maximum.
2. **Failure classification:** Transient and permanent errors must be handled differently.
3. **Message preservation:** Failed messages must remain traceable.
4. **Idempotency:** Reprocessing must not unintentionally duplicate business operations.
5. **Controlled replay:** Only authorized operators or approved recovery processes may replay quarantined messages.
6. **Data minimization:** DLQ records must not unnecessarily retain sensitive information.
7. **Observability:** Failures, retries, and replays must be measurable.
8. **Auditability:** Important DLQ actions must be recorded.
9. **Operational ownership:** Every DLQ must have a responsible owner.
10. **Recovery verification:** Replayed messages must be validated after processing.

—

## 4. Terminology

| Term | Definition |
|—|—|
| Message | A unit of data submitted for asynchronous processing. |
| Job | A scheduled or queued unit of executable work. |
| Worker | A process that consumes and executes queued work. |
| Retry | Another attempt to process a failed message. |
| Backoff | A delay applied before a retry. |
| DLQ | A queue or quarantine store for messages that exceed retry limits or meet quarantine conditions. |
| Replay | Controlled resubmission of a quarantined message. |
| Poison message | A message that repeatedly fails because of malformed data or an incompatible processing condition. |
| Idempotency key | A stable identifier used to prevent duplicate business effects. |
| Failure classification | Categorization of an error to determine the next action. |

—

## 5. Standard Processing Lifecycle

```mermaid
flowchart TD
    A[Message Published] —> B[Queue]
    B —> C[Worker Consumes Message]
    C —> D{Processing Successful?}
    D —>|Yes| E[Mark Completed]
    D —>|No| F[Classify Failure]
    F —> G{Retryable?}
    G —>|Yes| H{Retry Limit Reached?}
    H —>|No| I[Apply Backoff]
    I —> B
    H —>|Yes| J[Move to DLQ]
    G —>|No| J
    J —> K[Record Failure Metadata]
    K —> L[Alert and Investigate]
    L —> M{Approved for Replay?}
    M —>|Yes| N[Validate and Replay]
    N —> B
    M —>|No| O[Retain or Dispose Under Policy]
```

### Processing requirements

- A successful message must not be placed in the DLQ.
- A failed message must not be silently discarded.
- A retry must be recorded or observable.
- Exhausted messages must be quarantined.
- Replay must preserve traceability to the original message.
- Permanently invalid messages must not enter an unlimited retry cycle.

—

## 6. Retry Policy

### 6.1 Default retry configuration

The following values are proposed defaults.

| Setting | Default |
|—|—:|
| Maximum attempts | 5 |
| Initial retry delay | 5 seconds |
| Backoff multiplier | 2 |
| Maximum retry delay | 5 minutes |
| Backoff jitter | Enabled |
| Automatic retry after DLQ entry | Disabled |
| Automatic replay | Disabled |

These values must be configurable per queue and workload.

### 6.2 Exponential backoff

A recommended retry delay is:

\[
D_n = \min(D_{\max}, D_0 \times 2^{n-1})
\]

Where:

- \(D_n\): Delay for retry attempt \(n\).
- \(D_0\): Initial retry delay.
- \(D_{\max}\): Maximum retry delay.

Add random jitter to avoid synchronized retry bursts.

### 6.3 Retry rules

- Do not retry permanent validation failures.
- Retry transient network failures within the configured limit.
- Respect external provider rate limits.
- Respect `Retry-After` headers where applicable.
- Do not retry an operation that may already have completed without checking its idempotency status.
- Do not retry authentication failures indefinitely.
- Do not retry invalid message schemas without correction.

—

## 7. Failure Classification

### 7.1 Transient failures

Examples:

- Temporary network interruption.
- Database connection timeout.
- Temporary service unavailability.
- External API rate limiting.
- Temporary DNS failure.
- Broker connectivity interruption.

Action:

- Apply bounded retry.
- Use exponential backoff and jitter.
- Preserve the original message identifier.
- Record each failure attempt.

### 7.2 Permanent failures

Examples:

- Invalid message structure.
- Missing mandatory fields.
- Unsupported event type.
- Invalid business identifier.
- Failed schema validation.
- Unsupported message version.
- Invalid or expired business operation.

Action:

- Do not repeatedly retry.
- Quarantine the message.
- Record the validation or processing failure.
- Notify the responsible owner where appropriate.

### 7.3 Security-related failures

Examples:

- Unauthorized processing request.
- Invalid message signature.
- Unexpected tenant or account ownership.
- Suspected tampering.
- Invalid authorization context.

Action:

- Quarantine the message.
- Preserve relevant security metadata.
- Avoid automatic replay.
- Escalate to the security owner.
- Do not expose sensitive diagnostic details in ordinary logs.

### 7.4 Business-state failures

Examples:

- Payment already completed.
- Application no longer eligible for an operation.
- Job listing closed.
- Document already verified.
- Entity deleted or archived.

Action:

- Evaluate current business state.
- Mark the operation as safely resolved where appropriate.
- Quarantine only if further investigation is necessary.
- Prevent duplicate business effects.

—

## 8. DLQ Message Metadata

Each quarantined message should retain enough information for safe investigation and recovery.

### Recommended metadata

| Field | Purpose |
|—|—|
| `messageId` | Unique message identifier. |
| `originalMessageId` | Original message identifier if the message was transformed or replayed. |
| `queueName` | Source queue. |
| `eventType` | Event or job type. |
| `schemaVersion` | Message schema version. |
| `correlationId` | Related workflow identifier. |
| `traceId` | Distributed tracing identifier. |
| `idempotencyKey` | Duplicate-processing protection. |
| `createdAt` | Original message creation timestamp. |
| `failedAt` | Timestamp of DLQ entry. |
| `attemptCount` | Number of processing attempts. |
| `failureCode` | Machine-readable failure category. |
| `failureMessage` | Sanitized diagnostic description. |
| `workerName` | Worker that processed the message. |
| `replayCount` | Number of authorized replay operations. |
| `lastReplayedAt` | Most recent replay timestamp. |
| `status` | Current quarantine lifecycle status. |

### Example message envelope

```json
{
  “messageId”: “msg_example_001”,
  “originalMessageId”: “msg_example_001”,
  “queueName”: “notifications”,
  “eventType”: “notification.send”,
  “schemaVersion”: “1.0”,
  “correlationId”: “workflow_example_001”,
  “traceId”: “trace_example_001”,
  “idempotencyKey”: “notification_example_001”,
  “createdAt”: “2026-12-19T10:00:00.000Z”,
  “failedAt”: “2026-12-19T10:05:00.000Z”,
  “attemptCount”: 5,
  “failureCode”: “PROVIDER_UNAVAILABLE”,
  “failureMessage”: “Notification provider temporarily unavailable.”,
  “workerName”: “notification-worker”,
  “replayCount”: 0,
  “lastReplayedAt”: null,
  “status”: “quarantined”
}
```

This is an illustrative metadata structure, not a claim that the current MedOrbits queue implementation already supports these fields.

—

## 9. Sensitive Data Protection

DLQs may contain personal and confidential information.

Examples include:

- Student details.
- Candidate profiles.
- Employer information.
- Contact information.
- Application identifiers.
- Payment references.
- Document metadata.
- External integration responses.

### Requirements

- Store only information required for investigation and recovery.
- Avoid storing passwords, authentication tokens, session cookies, and API secrets.
- Do not store full payment-card details.
- Avoid retaining complete document contents unless explicitly required and approved.
- Prefer references to protected source records over duplicated personal data.
- Encrypt sensitive DLQ storage where supported.
- Restrict access to authorized personnel.
- Redact sensitive fields from logs and monitoring.
- Apply retention and deletion procedures.

Never use a DLQ as an unrestricted archive of user records.

—

## 10. DLQ Storage and Isolation

Every queue implementation must define:

- Source queue.
- DLQ destination.
- Maximum message size.
- Retention period.
- Access permissions.
- Encryption requirements.
- Monitoring configuration.
- Replay procedure.
- Failure escalation owner.

### Naming convention

Recommended names:

```text
medorbits.notifications
medorbits.notifications.dlq

medorbits.admissions
medorbits.admissions.dlq

medorbits.documents
medorbits.documents.dlq

medorbits.payments
medorbits.payments.dlq

medorbits.recruitment
medorbits.recruitment.dlq
```

These names are conventions, not confirmed existing queue resources.

—

## 11. Retention Policy

Proposed initial retention values:

| Message category | Proposed retention |
|—|—:|
| General processing failures | 14 days |
| Notification failures | 14 days |
| Admission processing failures | 30 days |
| Document processing failures | 30 days |
| Payment-related failures | 90 days |
| Security-related failures | According to approved incident-retention policy |

These values are planning defaults, not legal retention requirements.

Actual retention must account for:

- Applicable laws.
- Contractual requirements.
- Data minimization.
- Investigation needs.
- Payment reconciliation obligations.
- Security incident requirements.
- Storage costs.

Expired messages must be disposed of securely and in accordance with applicable retention obligations.

—

## 12. Replay Policy

Replay means submitting a quarantined message for another processing attempt.

Replay must be controlled and auditable.

### 12.1 Replay eligibility

A message may be replayed only when:

- Its failure cause is understood.
- The underlying problem has been corrected or is known to be transient.
- Its schema remains supported.
- Its business operation is still valid.
- Idempotency controls are available.
- The destination queue is healthy.
- The replay has an authorized owner.

### 12.2 Replay restrictions

Do not automatically replay:

- Security-related failures.
- Messages with invalid signatures.
- Messages containing malformed or untrusted payloads.
- Expired business operations.
- Payment messages with uncertain transaction outcomes.
- Messages that could produce duplicate financial or notification effects.

### 12.3 Replay audit record

Record:

- Original message ID.
- Replay operation ID.
- Operator or authorized automation identity.
- Replay timestamp.
- Replay reason.
- Previous failure category.
- Destination queue.
- Replay outcome.
- Related incident or change reference.

### 12.4 Replay safeguards

- Require authorization.
- Preserve original identifiers.
- Use idempotency protection.
- Limit replay attempts.
- Avoid unrestricted bulk replay.
- Monitor replay outcomes.
- Return failed replays to quarantine when appropriate.

—

## 13. Queue Ownership

Assign an accountable owner to each queue.

| Queue domain | Suggested owner |
|—|—|
| Admissions | Education operations |
| Notifications | Platform engineering |
| Documents | Document services |
| Payments | Finance operations and engineering |
| Recruitment | Career services engineering |
| Analytics | Data engineering |
| Integrations | Platform engineering |
| Security events | Security operations |

Replace suggested ownership with actual approved responsibilities.

Every DLQ must have:

- A named operational owner.
- A technical owner.
- An escalation route.
- A monitoring process.
- A documented recovery procedure.

—

## 14. Monitoring and Alerting

Monitor queue and DLQ health continuously where the infrastructure supports it.

### Recommended metrics

| Metric | Description |
|—|—|
| `queue_messages_pending` | Messages waiting for processing. |
| `queue_messages_processing` | Messages currently being processed. |
| `queue_processing_duration_seconds` | Message processing duration. |
| `queue_retry_total` | Total retry attempts. |
| `queue_failure_total` | Processing failures. |
| `dlq_messages_total` | Messages currently quarantined. |
| `dlq_messages_created_total` | Total messages moved into DLQs. |
| `dlq_replay_total` | Total replay operations. |
| `dlq_oldest_message_age_seconds` | Age of the oldest quarantined message. |
| `queue_worker_unavailable_total` | Worker availability failures. |

### Alert conditions

| Condition | Suggested severity |
|—|—|
| Sudden DLQ growth | High |
| Payment-related DLQ entry | High |
| Security-related quarantine | Critical |
| Oldest DLQ message exceeds threshold | High |
| Worker unavailable | High |
| Repeated schema validation failures | Medium |
| Replay failure | High |
| DLQ storage capacity warning | High |

Alert thresholds must be configured according to actual queue volume and service criticality.

Do not assume a metric exists until instrumentation has been implemented.

—

## 15. Incident Handling

When a DLQ incident occurs:

1. Identify the affected queue.
2. Record the incident timestamp.
3. Assess the number and type of failed messages.
4. Determine whether the failure is transient, permanent, security-related, or business-state-related.
5. Identify affected workflows.
6. Check whether duplicate processing is possible.
7. Assess personal-data exposure.
8. Correct the underlying issue.
9. Obtain replay authorization where required.
10. Replay eligible messages in controlled batches.
11. Verify downstream processing.
12. Record corrective actions.

### Incident severity

| Severity | Example |
|—|—|
| Critical | Suspected message tampering or unsafe financial processing. |
| High | Large-scale failures affecting admissions, payments, or notifications. |
| Medium | Repeated failures affecting a limited workflow. |
| Low | Isolated non-critical job failure. |

Security incidents must follow the organization’s security incident response procedure.

—

## 16. Payment Queue Special Controls

Payment-related queue messages require additional safeguards.

- Use provider transaction identifiers.
- Verify transaction status with the authoritative payment provider.
- Do not assume a timeout means payment failure.
- Reconcile uncertain transaction outcomes before replay.
- Preserve idempotency keys.
- Prevent duplicate capture, refund, or settlement operations.
- Restrict replay authorization.
- Record financial reconciliation results.

A payment message must never be replayed merely because its original worker reported a timeout.

—

## 17. Document and Admission Queue Controls

### Document processing

- Verify document references and ownership.
- Avoid copying full document contents into the DLQ.
- Validate supported document formats.
- Preserve document-processing trace identifiers.
- Prevent repeated processing of the same verification operation.
- Require review for uncertain verification outcomes.

### Admissions

- Validate application and counselling identifiers.
- Confirm the current application state.
- Prevent duplicate application submissions.
- Verify that the relevant admission workflow remains active.
- Record the source event and resulting state transition.

Do not use stale queued messages to overwrite newer application decisions.

—

## 18. Testing Requirements

The queue implementation should include tests for:

### Retry behavior

- [ ] Transient errors trigger retries.
- [ ] Retry limits are enforced.
- [ ] Backoff increases as configured.
- [ ] Jitter prevents synchronized retry bursts.
- [ ] Permanent errors do not enter endless retry loops.

### DLQ behavior

- [ ] Exhausted messages enter the correct DLQ.
- [ ] Original identifiers are preserved.
- [ ] Failure metadata is recorded.
- [ ] Sensitive fields are redacted.
- [ ] Duplicate messages are handled safely.

### Replay behavior

- [ ] Unauthorized replay is rejected.
- [ ] Authorized replay is audited.
- [ ] Idempotency prevents duplicate business effects.
- [ ] Failed replay returns to an appropriate failure state.
- [ ] Payment messages require additional validation.

### Operational behavior

- [ ] DLQ metrics are available.
- [ ] Alerts are generated when thresholds are exceeded.
- [ ] Retention cleanup works.
- [ ] Worker shutdown does not silently lose messages.
- [ ] Broker failures are handled safely.

—

## 19. Operational Checklist

### Before deployment

- [ ] Queue implementation identified.
- [ ] Retry configuration documented.
- [ ] DLQ destination configured.
- [ ] Message schema versioning implemented.
- [ ] Idempotency controls implemented.
- [ ] Access control configured.
- [ ] Sensitive-data handling reviewed.
- [ ] Monitoring configured.
- [ ] Replay authorization defined.
- [ ] Retention policy approved.

### During operation

- [ ] Queue depth monitored.
- [ ] Retry volume monitored.
- [ ] DLQ growth monitored.
- [ ] Oldest message age monitored.
- [ ] Worker health monitored.
- [ ] Critical failures escalated.
- [ ] Replay activity audited.

### After an incident

- [ ] Failure cause documented.
- [ ] Affected workflows identified.
- [ ] Replay eligibility reviewed.
- [ ] Recovery verified.
- [ ] Sensitive data exposure assessed.
- [ ] Corrective action assigned.
- [ ] Incident record updated.

—

## 20. Implementation Requirements

This document defines policy expectations. It does not prove that the corresponding queue infrastructure is already implemented.

Before declaring DLQ support production-ready, implement and verify:

1. Queue-specific retry configuration.
2. Failure classification.
3. Durable DLQ storage.
4. Message schema validation.
5. Idempotency enforcement.
6. Controlled replay tooling.
7. Role-based replay authorization.
8. Retention and deletion jobs.
9. Metrics and alerting.
10. Audit records.
11. Queue-specific integration tests.
12. Operational dashboards and runbooks.

The selected queue provider must be documented separately, including delivery guarantees, acknowledgement semantics, visibility timeouts, and dead-letter routing behavior.

—

## 21. Maintenance

Review this policy when:

- Queue infrastructure changes.
- New asynchronous workflows are introduced.
- Retry behavior changes.
- Message schemas change.
- Payment integrations change.
- Data-retention requirements change.
- Security requirements change.
- Incident reviews identify control gaps.

Policy changes must be reviewed by the infrastructure owner and relevant application or security owners.

—

## 22. Approval

| Role | Approval |
|—|—|
| Infrastructure owner | Pending |
| Application engineering owner | Pending |
| Security owner | Pending |
| Business operations owner | Pending |

Do not treat this document as evidence that all DLQ controls have been deployed.

—

**End of document — MedOrbits Global**
