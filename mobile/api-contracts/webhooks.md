Server-to-Server Webhook Contract

Project: MedOrbits Global
Status: Proposed
Version: 1.0.0
Scope: Backend integrations only

1. Purpose

Webhooks enable trusted external services to notify MedOrbits about events such as payment updates, transaction outcomes, and other integration events.

They are intended exclusively for server-to-server communication and must not replace authenticated mobile API endpoints.

Implement webhook integrations only when required by an approved provider or business workflow.

2. Endpoint Design

Use a dedicated endpoint for each provider:

POST /api/v1/webhooks/{provider}

Requirements:

* Use HTTPS exclusively.
* Register provider routes separately from mobile API routes.
* Follow the provider’s official endpoint and payload requirements.
* Do not assume a provider supports a particular HTTP method, signature header, or event format.
* Do not expose webhook endpoints through mobile application configuration.

The actual route and authentication mechanism must be confirmed against the provider’s official documentation before implementation.

3. Signature Verification

Every webhook must be authenticated using the provider’s documented verification mechanism.

Required controls:

* Verify the provider signature using its official algorithm.
* Use the raw request body when required by the provider.
* Validate timestamps and replay protections where supported.
* Keep signing secrets in server-side secret management.
* Never expose webhook secrets to mobile clients, frontend bundles, logs, or public repositories.
* Reject invalid signatures before processing business changes.
* Use constant-time signature comparison where applicable.
* Do not rely on IP allowlisting alone unless required as an additional security control.

Never invent or assume a signature scheme.

4. Idempotency and Event Ordering

Webhook processing must be idempotent.

Requirements:

* Persist the provider event ID or another stable deduplication key.
* Enforce uniqueness at the database level.
* Prevent duplicate deliveries from repeating financial or application state transitions.
* Handle provider retries safely.
* Account for events arriving out of order.
* Validate current provider state before applying irreversible transitions when necessary.
* Maintain a processing status for each accepted event.

Suggested processing states:

* received
* verified
* queued
* processing
* processed
* failed
* ignored

These are proposed internal states, not provider-defined values.

5. Response Behavior

Return a successful HTTP response only after the event has been safely accepted or durably queued according to the integration design.

Requirements:

* Follow provider-specific response and retry guidance.
* Avoid acknowledging events that have not been durably accepted.
* Return appropriate non-success responses for invalid or rejected requests.
* Do not expose internal exception details.
* Do not disclose database information, secrets, stack traces, or internal service names.

A successful acknowledgement must not imply that every downstream business operation has completed unless the integration explicitly guarantees synchronous processing.

6. Audit and Observability

Record sufficient information to investigate delivery and processing failures.

Recommended audit fields:

* Internal webhook record ID.
* Provider identifier.
* Provider event ID.
* Event type.
* Received timestamp.
* Signature verification outcome.
* Processing outcome.
* Processing attempt count.
* Safe correlation identifiers.
* Completion timestamp, where applicable.

Never log:

* Signing secrets.
* Authorization headers.
* Full payment credentials.
* Unnecessary personal information.
* Sensitive document contents.
* Unredacted request bodies containing confidential data.

Protect webhook audit records against unauthorized modification and access.

7. Retry and Failure Handling

Webhook processing must tolerate transient failures.

Requirements:

* Use bounded retry policies.
* Apply backoff according to the provider’s documented guidance.
* Avoid retrying permanently invalid events.
* Preserve failed event records for investigation.
* Prevent concurrent workers from processing the same event simultaneously.
* Provide a controlled recovery mechanism for eligible failed events.
* Alert operators about persistent processing failures.

Do not automatically replay financial or application state transitions without checking the current business and provider state.

8. Testing Requirements

Before production deployment, test:

1. Valid provider signatures.
2. Invalid signatures.
3. Missing signature headers.
4. Stale timestamps, where supported.
5. Duplicate event deliveries.
6. Out-of-order events.
7. Replay attempts.
8. Transient database or queue failures.
9. Provider retry behavior.
10. Concurrent event processing.
11. Malformed payloads.
12. Unauthorized access attempts.
13. Safe logging and sensitive-data redaction.
14. Recovery of failed events.

Use provider-approved test environments and test credentials.

9. Deployment Requirements

Before enabling a webhook integration:

* Confirm the provider’s official webhook documentation.
* Confirm the production callback URL.
* Configure server-side secrets.
* Configure raw-body handling where required.
* Register the callback URL with the provider.
* Configure database uniqueness constraints.
* Configure durable processing and monitoring.
* Verify TLS and production domain configuration.
* Complete security and integration tests.
* Document the provider’s retry and failure policies.

10. Implementation Boundary

This document defines a proposed integration contract.

It does not establish that:

* A webhook route currently exists.
* A payment provider has been selected.
* A signature algorithm has been configured.
* A queue or background worker has been implemented.
* Database event-deduplication constraints exist.
* Any provider integration is production-ready.

All implementation details must be verified against the actual backend architecture and the selected provider’s official documentation.