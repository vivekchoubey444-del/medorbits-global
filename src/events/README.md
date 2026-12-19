# MedOrbits Events

**Module:** `src/events`  
**Purpose:** Centralized application and domain event management.

## 1. Overview

The events module provides an event-driven communication layer for MedOrbits services.

It allows independent modules to publish and subscribe to application events without creating unnecessary direct dependencies.

## 2. Directory Structure

```text
src/events/
├── README.md
├── event-bus.js
├── admission.events.js
├── application.events.js
├── notification.events.js
├── payment.events.js
└── user.events.js
```

## 3. Event Modules

| Module | Responsibility |
|—|—|
| `event-bus.js` | General application event communication |
| `admission.events.js` | Admission lifecycle events |
| `application.events.js` | Application processing events |
| `notification.events.js` | Notification delivery events |
| `payment.events.js` | Payment lifecycle events |
| `user.events.js` | User account and profile events |

## 4. Usage

### Publish an event

```js
import {
  USER_EVENTS,
  publishUserEvent,
} from ‘./user.events.js’;

publishUserEvent(USER_EVENTS.CREATED, {
  userId: ‘USR-1001’,
  createdAt: new Date().toISOString(),
});
```

### Subscribe to an event

```js
import {
  USER_EVENTS,
  subscribeUserEvent,
} from ‘./user.events.js’;

const unsubscribe = subscribeUserEvent(
  USER_EVENTS.CREATED,
  (payload) => {
    // Handle the event.
    console.info(‘User created:’, payload.userId);
  },
);

// Remove the listener when no longer required.
unsubscribe();
```

## 5. Event Naming Convention

Use the following naming pattern:

```text
domain:action
```

Examples:

```text
user:created
admission:submitted
application:approved
payment:captured
notification:sent
```

Event names should be:
- Lowercase.
- Domain-specific.
- Consistent across modules.
- Descriptive of completed or requested actions.

## 6. Payload Standards

Event payloads should:

- Include the minimum information required by subscribers.
- Prefer stable record identifiers over complete database records.
- Use ISO 8601 timestamps.
- Avoid exposing internal implementation details.
- Never contain passwords, authentication tokens, CVV, session cookies, or payment credentials.
- Avoid unnecessary personal or sensitive student information.

Example:

```js
{
  userId: ‘USR-1001’,
  action: ‘profile-updated’,
  occurredAt: new Date().toISOString()
}
```

## 7. Architecture Guidelines

1. Keep event definitions inside their respective domain modules.
2. Publish events after successful business operations.
3. Keep event handlers focused on a single responsibility.
4. Unsubscribe listeners when their lifecycle ends.
5. Avoid circular dependencies between event modules and services.
6. Validate event payloads at domain boundaries.
7. Do not use events as a replacement for required synchronous business logic.

## 8. Reliability and Scalability

The current `EventEmitter` implementation provides in-process communication only.

It does not guarantee:
- Persistent event storage.
- Delivery after application restarts.
- Cross-process communication.
- Automatic retries.
- Guaranteed event ordering across distributed services.

For critical workflows, implement a durable message queue or transactional outbox pattern.

Recommended future integrations:

- Redis Streams
- RabbitMQ
- Apache Kafka
- BullMQ

Payment, admission, application, and notification workflows should use durable processing where event loss could affect business operations.

## 9. Error Handling

Event publishers and subscribers should follow explicit error-handling policies.

- Handle synchronous listener errors.
- Handle rejected asynchronous operations explicitly.
- Log failures without exposing sensitive payloads.
- Use retries only for operations that are safe to retry.
- Make critical handlers idempotent.

Node.js `EventEmitter` does not automatically await asynchronous listeners.

## 10. Security

- Enforce authorization in business services, not event listeners alone.
- Never trust externally supplied event payloads.
- Verify payment webhooks before publishing payment events.
- Restrict access to sensitive event streams.
- Avoid logging confidential user or payment data.
- Use audit logging for security-sensitive actions.

## 11. Testing

Each event module should be tested for:

- Valid event publication.
- Rejection of unsupported event names.
- Payload validation.
- Listener execution.
- Listener unsubscription.
- Error handling.
- Sensitive data exclusion.

## 12. Implementation Status

| Capability | Status |
|—|—|
| In-process event communication | Available |
| Domain-specific event definitions | Available |
| Event subscription and unsubscription | Available |
| Payload validation | Basic |
| Durable event storage | Not implemented |
| Distributed event delivery | Not implemented |
| Automatic retries | Not implemented |
| Dead-letter processing | Not implemented |

## 13. Design Principle

Events communicate that something happened or that an action was requested. Domain services remain responsible for business rules, authorization, validation, database transactions, and final state changes.
