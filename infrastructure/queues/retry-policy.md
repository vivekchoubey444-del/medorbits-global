# MEDORBITS GLOBAL
# Queue Retry Policy

**File:** `infrastructure/queues/retry-policy.md`  
**Version:** 1.0.0  
**Category:** Infrastructure / Queue Management  
**Status:** Implementation policy  
**Applies to:** Background workers, asynchronous jobs, scheduled tasks, and message consumers

—

## 1. Purpose

This document defines how MedOrbits handles failed asynchronous jobs and message-processing operations.

The objectives are to:

- Recover automatically from temporary failures.
- Prevent infinite retry loops.
- Avoid duplicate business operations.
- Protect databases and external providers.
- Distinguish transient failures from permanent failures.
- Preserve failed messages for investigation.
- Integrate with dead-letter queue procedures.
- Maintain predictable processing behavior.
- Support reliable application workflows.

Retry behavior must be bounded, observable, and appropriate to the operation being performed.

A retry is not automatically safe simply because an operation failed.

—

## 2. Scope

This policy applies to asynchronous processing across MedOrbits.

| Domain | Example operations |
|—|—|
| Admissions | Application status synchronization |
| Student services | Profile updates and workflow processing |
| Notifications | Email, SMS, and in-app delivery |
| Documents | Document verification and processing |
| Career services | Job alerts and internship updates |
| Recruitment | Candidate and employer workflow events |
| Payments | Payment status synchronization and reconciliation |
| Analytics | Report generation and aggregation |
| Integrations | Third-party API requests |
| Administration | Scheduled maintenance and cleanup |

The policy applies to Redis queues, database-backed queues, RabbitMQ, and other supported messaging systems.

Actual retry behavior must be implemented by the selected queue adapter and worker framework.

—

## 3. Core Retry Principles

Every retry implementation must follow these principles:

1. **Bounded attempts:** Every job has a defined maximum attempt count.
2. **Error classification:** Errors are classified before retrying.
3. **Exponential backoff:** Retry delays increase progressively.
4. **Jitter:** Randomized delays reduce synchronized retry bursts.
5. **Idempotency:** Repeated execution must not create unintended duplicate effects.
6. **Rate-limit awareness:** External provider limits must be respected.
7. **Failure visibility:** Every failed attempt must be observable.
8. **Dead-letter integration:** Exhausted messages must enter the appropriate DLQ.
9. **Business-state validation:** Retry decisions must consider current business state.
10. **Security:** Credentials and sensitive payloads must not leak into retry logs.

—

## 4. Retry Lifecycle

```mermaid
flowchart TD
    A[Job Received] —> B[Validate Message]
    B —> C{Valid?}
    C —>|No| D[Permanent Failure]
    C —>|Yes| E[Execute Job]
    E —> F{Success?}
    F —>|Yes| G[Mark Completed]
    F —>|No| H[Classify Error]
    H —> I{Retryable?}
    I —>|No| D
    I —>|Yes| J{Attempts Remaining?}
    J —>|Yes| K[Calculate Backoff]
    K —> L[Schedule Retry]
    L —> E
    J —>|No| M[Move to DLQ]
    D —> M
```

### Lifecycle requirements

- Validate messages before processing.
- Do not retry permanently invalid messages.
- Record failed attempts.
- Apply backoff before another attempt.
- Preserve message identity across retries.
- Move exhausted messages to the DLQ.
- Record final processing status.

—

## 5. Default Retry Configuration

The following values are proposed starting defaults.

| Setting | Default |
|—|—:|
| Maximum attempts | 5 |
| Initial delay | 5 seconds |
| Backoff multiplier | 2 |
| Maximum delay | 5 minutes |
| Jitter | Enabled |
| Automatic DLQ replay | Disabled |
| Maximum automatic replay attempts | 0 |
| Retry on validation failure | No |
| Retry on authentication failure | No |

The initial attempt is not counted as a retry.

Therefore, five maximum attempts means five total processing attempts unless a specific queue framework defines this setting differently.

Document framework-specific semantics to avoid off-by-one errors.

—

## 6. Error Classification

### 6.1 Transient errors

Transient errors may recover without changing the underlying message.

Examples:

- Temporary network failure.
- Database connection timeout.
- DNS resolution failure.
- Temporary external API outage.
- HTTP 429 rate limiting.
- HTTP 502, 503, or 504 responses.
- Temporary broker interruption.
- Temporary storage unavailability.

Action:

- Retry within the configured limit.
- Apply exponential backoff and jitter.
- Preserve the original message ID.
- Record the error category.
- Respect provider retry instructions.

### 6.2 Permanent errors

Permanent errors generally require correction before another attempt.

Examples:

- Invalid message schema.
- Missing mandatory fields.
- Unsupported event type.
- Invalid business identifier.
- Invalid request parameters.
- Unsupported document format.
- Expired business operation.
- Invalid workflow transition.

Action:

- Do not retry automatically.
- Record a machine-readable failure code.
- Move the message to the appropriate DLQ or terminal failure state.
- Notify the responsible owner when necessary.

### 6.3 Authentication and authorization errors

Examples:

- Invalid credentials.
- Expired access token.
- Insufficient permissions.
- Invalid message signature.
- Unauthorized resource access.

Action:

- Do not repeatedly retry.
- Quarantine security-sensitive failures.
- Correct credentials or permissions through an approved process.
- Replay only after the cause has been resolved.

### 6.4 Business-state errors

Examples:

- Payment already completed.
- Application already submitted.
- Job listing closed.
- Document already verified.
- Record archived.
- Operation no longer permitted.

Action:

- Check authoritative business state.
- Mark safely completed operations as resolved where appropriate.
- Avoid duplicate execution.
- Quarantine ambiguous outcomes for investigation.

—

## 7. HTTP Error Classification

For HTTP-based integrations, use the following as a starting policy.

| HTTP status | Default treatment |
|—|—|
| 400 | Permanent failure |
| 401 | Stop and investigate authentication |
| 403 | Permanent authorization failure |
| 404 | Permanent unless eventual consistency is documented |
| 408 | Retryable |
| 409 | Reconcile business state before retry |
| 422 | Permanent validation failure |
| 425 | Retryable where supported |
| 429 | Retry after provider-specified delay |
| 500 | Retryable with bounded backoff |
| 502 | Retryable |
| 503 | Retryable |
| 504 | Retryable |

Important exceptions:

- A 401 response may be recoverable after an approved token refresh.
- A 404 response may be transient for eventually consistent services.
- A 409 response may indicate that an operation already succeeded.
- A 500 response does not prove that the remote operation had no side effect.
- A timeout does not establish that a payment or external transaction failed.

Use provider-specific documentation and business semantics when classifying errors.

—

## 8. Exponential Backoff

Use exponential backoff to progressively increase the delay between attempts.

Formula:

\[
D_n = \min(D_{\max}, D_0 \times B^{n-1})
\]

Where:

- \(D_n\): Delay for retry attempt \(n\).
- \(D_0\): Initial delay.
- \(B\): Backoff multiplier.
- \(D_{\max}\): Maximum delay.

### Example

Using:

- Initial delay: 5 seconds.
- Multiplier: 2.
- Maximum delay: 300 seconds.

| Retry attempt | Delay before jitter |
|—|—:|
| 1 | 5 seconds |
| 2 | 10 seconds |
| 3 | 20 seconds |
| 4 | 40 seconds |
| 5 | 80 seconds |

These are illustrative delays. Actual retry timing depends on the configured attempt semantics, jitter, and provider requirements.

### Jitter

Add random variation to retry delays.

A full-jitter approach:

\[
D_{\text{actual}} = U(0,D_n)
\]

Where \(U\) is a uniform random distribution.

Jitter reduces the risk of many workers retrying simultaneously after a shared outage.

—

## 9. Queue-Specific Retry Profiles

The following are proposed initial profiles.

| Queue | Maximum attempts | Initial delay | Maximum delay |
|—|—:|—:|—:|
| Admissions | 5 | 5 seconds | 5 minutes |
| Notifications | 5 | 10 seconds | 10 minutes |
| Documents | 3 | 15 seconds | 5 minutes |
| Payments | 5 | 15 seconds | 10 minutes |
| Recruitment | 5 | 10 seconds | 5 minutes |
| Analytics | 3 | 30 seconds | 15 minutes |
| Integrations | 5 | 15 seconds | 10 minutes |
| Maintenance | 3 | 60 seconds | 15 minutes |

These values are starting points, not measured service guarantees.

Tune each profile based on:

- Job duration.
- Provider rate limits.
- Business priority.
- Failure frequency.
- Database capacity.
- Message expiration.
- Downstream service availability.

A queue must not inherit a generic retry policy if its business operations require stricter handling.

—

## 10. Idempotency Requirements

Retries can execute the same operation more than once.

Every job that produces an external or persistent business effect must implement appropriate duplicate protection.

### Recommended idempotency key

```text
<domain>:<operation>:<business-identifier>
```

Illustrative examples:

```text
admission:application-submit:APP-001
notification:send:NOTIFY-001
payment:reconcile:TXN-001
document:verify:DOC-001
recruitment:application-create:JOBAPP-001
```

### Requirements

- Generate stable idempotency keys.
- Preserve keys across retries.
- Store processing outcomes where required.
- Check whether the operation already completed.
- Prevent duplicate payments and refunds.
- Prevent duplicate application submissions.
- Prevent duplicate notification effects where applicable.
- Define how concurrent duplicate requests are handled.

A unique key alone is not sufficient unless the processing implementation enforces it atomically.

—

## 11. Database Transaction Handling

Database operations must be designed for safe retries.

Requirements:

- Use transactions for related database changes.
- Commit only after the intended operation succeeds.
- Roll back failed transactions.
- Avoid external API calls inside long-running database transactions.
- Use an outbox pattern when reliable event publication is required.
- Enforce database uniqueness constraints for critical idempotency operations.
- Detect uncertain transaction outcomes before retrying.

### Important

A worker timeout does not necessarily mean the database transaction failed.

Before repeating a business operation, check its authoritative state.

—

## 12. External Provider Retry Handling

### Email and SMS

- Respect provider rate limits.
- Retry temporary network and server errors.
- Avoid repeated delivery attempts for permanent recipient failures.
- Record provider message identifiers.
- Avoid logging message contents unnecessarily.
- Follow provider-specific retry guidance.

### Payments

Payment retries require additional controls.

- Use provider transaction identifiers.
- Verify the authoritative payment status.
- Use idempotency keys.
- Reconcile uncertain outcomes.
- Avoid duplicate capture and refund requests.
- Require controlled replay for ambiguous transactions.
- Preserve financial audit records.

**Never assume a payment failed because a worker timed out.**

### Document services

- Validate document references.
- Avoid retrying permanently invalid files.
- Use controlled processing attempts.
- Prevent duplicate verification decisions.
- Protect original documents and metadata.

### External APIs

- Respect `Retry-After`.
- Apply provider-specific rate limits.
- Use circuit breakers where appropriate.
- Avoid retry storms.
- Stop retrying when credentials or permissions are invalid.

—

## 13. Retry Budgets and Timeouts

Each queue should define:

- Maximum attempts.
- Per-attempt timeout.
- Overall job deadline.
- Maximum retry delay.
- Message expiration.
- Provider request timeout.
- Worker shutdown grace period.

A retry policy must not extend beyond the business usefulness of a message.

For example, an expired notification should not continue retrying after its relevance period has passed.

### Deadline behavior

Before scheduling another attempt:

1. Check remaining job lifetime.
2. Check maximum attempt count.
3. Check provider retry instructions.
4. Check business-state validity.
5. Check whether the operation may already have succeeded.
6. Determine whether sufficient time remains to complete safely.

If the operation has expired, transition it to the appropriate terminal state or DLQ.

—

## 14. Dead-Letter Queue Integration

Messages must be moved to a DLQ when:

- Maximum retry attempts are exhausted.
- A permanent error occurs.
- A security-related failure requires quarantine.
- An ambiguous business outcome requires investigation.
- A message cannot safely be processed automatically.

The DLQ must retain relevant metadata, including:

- Original message ID.
- Queue name.
- Event type.
- Attempt count.
- Failure code.
- Failure timestamp.
- Correlation ID.
- Idempotency key.
- Sanitized diagnostic details.

Refer to:

`infrastructure/queues/dead-letter-policy.md`

for quarantine, retention, replay, authorization, and incident-handling requirements.

—

## 15. Retry Observability

Record metrics for every queue.

### Recommended metrics

| Metric | Description |
|—|—|
| `queue_retry_total` | Total retry attempts |
| `queue_retry_scheduled_total` | Total scheduled retries |
| `queue_retry_exhausted_total` | Messages exhausting retry limits |
| `queue_retry_delay_seconds` | Applied retry delay |
| `queue_failure_total` | Processing failures |
| `queue_success_total` | Successful processing operations |
| `queue_dlq_total` | Messages sent to DLQ |
| `queue_job_duration_seconds` | Job processing duration |

### Recommended log fields

```json
{
  “messageId”: “msg_example_001”,
  “queueName”: “notifications”,
  “attempt”: 3,
  “maxAttempts”: 5,
  “failureCode”: “PROVIDER_UNAVAILABLE”,
  “retryable”: true,
  “retryDelayMs”: 20000,
  “correlationId”: “workflow_example_001”
}
```

This is an illustrative log structure.

Never log passwords, tokens, full payment-card information, or unnecessary personal information.

Avoid high-cardinality metric labels such as email addresses, user IDs, and document IDs.

—

## 16. Alerting

Recommended alerts:

| Condition | Suggested severity |
|—|—|
| Retry rate suddenly increases | High |
| Retry exhaustion increases | High |
| Payment retries increase | Critical |
| Authentication failures repeat | High |
| Provider returns repeated 429 responses | Medium |
| DLQ receives critical messages | High |
| Job deadline exceeded | Medium |
| Worker retry loop detected | High |
| Database connection failures increase | High |

Alert thresholds must be established using actual workload baselines.

—

## 17. Circuit Breaker Integration

Use circuit breakers for external services that repeatedly fail.

Recommended states:

| State | Behavior |
|—|—|
| Closed | Requests are allowed. |
| Open | Requests are temporarily rejected or deferred. |
| Half-open | Limited requests test service recovery. |

Requirements:

- Configure failure thresholds.
- Configure recovery windows.
- Limit half-open requests.
- Avoid repeated requests during known outages.
- Resume traffic gradually.
- Record circuit-breaker transitions.

Circuit breakers complement retries; they do not replace retry limits or DLQ handling.

—

## 18. Retry Testing Requirements

Implement automated tests for:

### Transient failures

- [ ] Temporary network failures retry.
- [ ] Database timeouts retry where safe.
- [ ] HTTP 429 respects provider delay instructions.
- [ ] HTTP 503 uses bounded backoff.
- [ ] Jitter is applied.

### Permanent failures

- [ ] Invalid payloads do not retry indefinitely.
- [ ] Unsupported event types are quarantined.
- [ ] Authorization failures stop automatic retries.
- [ ] Expired business operations are not replayed automatically.

### Idempotency

- [ ] Duplicate messages do not duplicate business effects.
- [ ] Payment reconciliation is idempotent.
- [ ] Application submission is idempotent.
- [ ] Notification retries are traceable.
- [ ] Concurrent duplicate processing is controlled.

### DLQ behavior

- [ ] Exhausted messages enter the correct DLQ.
- [ ] Failure metadata is preserved.
- [ ] Sensitive values are redacted.
- [ ] Replay authorization is enforced.
- [ ] Replay results are audited.

### Operational behavior

- [ ] Retry scheduling survives worker restarts.
- [ ] Graceful shutdown does not lose messages.
- [ ] Queue backpressure is respected.
- [ ] Metrics and alerts work.
- [ ] Circuit breakers prevent retry storms.

—

## 19. Operational Incident Procedure

When retry failures increase:

1. Identify the affected queue.
2. Review retry and failure metrics.
3. Inspect representative sanitized errors.
4. Identify the failing dependency.
5. Check database and provider availability.
6. Determine whether the operation may already have succeeded.
7. Pause or throttle affected workloads if necessary.
8. Correct the underlying problem.
9. Resume processing gradually.
10. Review DLQ entries.
11. Authorize safe replay where appropriate.
12. Verify business outcomes.
13. Record the incident and corrective actions.

Do not increase retry limits simply to suppress visible failures.

—

## 20. Configuration Management

Retry settings must be configurable per queue.

Recommended logical configuration:

```json
{
  “default”: {
    “maxAttempts”: 5,
    “initialDelayMs”: 5000,
    “backoffMultiplier”: 2,
    “maxDelayMs”: 300000,
    “jitter”: true
  },
  “queues”: {
    “notifications”: {
      “maxAttempts”: 5,
      “initialDelayMs”: 10000,
      “maxDelayMs”: 600000
    },
    “payments”: {
      “maxAttempts”: 5,
      “initialDelayMs”: 15000,
      “maxDelayMs”: 600000
    },
    “documents”: {
      “maxAttempts”: 3,
      “initialDelayMs”: 15000,
      “maxDelayMs”: 300000
    }
  }
}
```

This is an illustrative configuration structure, not a declaration of an existing configuration file.

Validate all settings at application startup.

Reject:

- Negative attempt counts.
- Negative delays.
- Invalid multipliers.
- Maximum delay below initial delay.
- Missing queue identifiers.
- Unsupported retry modes.

—

## 21. Operational Checklist

### Before deployment

- [ ] Retry limits configured.
- [ ] Error classification implemented.
- [ ] Backoff and jitter configured.
- [ ] Job deadlines configured.
- [ ] Idempotency implemented.
- [ ] Provider rate limits configured.
- [ ] DLQ routing configured.
- [ ] Retry metrics exposed.
- [ ] Alerts configured.
- [ ] Retry behavior tested.

### During operation

- [ ] Retry rate monitored.
- [ ] Exhausted attempts monitored.
- [ ] Provider failures monitored.
- [ ] Queue age monitored.
- [ ] DLQ growth monitored.
- [ ] Duplicate business effects monitored.
- [ ] Circuit-breaker state monitored.

### After an incident

- [ ] Root cause identified.
- [ ] Retry configuration reviewed.
- [ ] Business outcomes reconciled.
- [ ] DLQ entries reviewed.
- [ ] Safe replay authorized.
- [ ] Corrective actions documented.

—

## 22. Implementation Status

This document defines retry policy expectations. It does not confirm that the current MedOrbits queue infrastructure enforces these controls.

Production implementation requires:

1. A queue-specific retry adapter.
2. Standardized error classification.
3. Configurable retry profiles.
4. Exponential backoff and jitter.
5. Job deadline enforcement.
6. Idempotency controls.
7. Provider-specific retry handling.
8. DLQ integration.
9. Retry metrics and alerting.
10. Automated failure and recovery tests.

The selected queue provider must document its retry semantics, acknowledgement behavior, visibility timeout, persistence guarantees, and dead-letter routing.

—

## 23. Ownership and Review

| Responsibility | Suggested owner |
|—|—|
| Retry architecture | Platform engineering |
| Queue implementation | Infrastructure engineering |
| Business-state validation | Application engineering |
| Payment retry controls | Finance engineering |
| External provider limits | Integration owner |
| DLQ review | Queue operations |
| Security review | Security owner |

Review this policy when queue infrastructure, external providers, business workflows, or recovery requirements change.

—

**End of document — MedOrbits Global**
