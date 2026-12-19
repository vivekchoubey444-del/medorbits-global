# MedOrbits Global — Mobile Notifications Architecture

**Document ID:** MO-MOBILE-ARCH-009  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Architecture:** Centralized Notification Management  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the notification architecture for the MedOrbits Global mobile application.

It establishes how notifications are created, delivered, received, displayed, stored, synchronized and managed across Android and iOS.

The architecture covers:

- In-app notifications.
- Push notifications.
- Admission updates.
- Application status notifications.
- Document verification notifications.
- Counselling reminders.
- Career and internship updates.
- Recruitment notifications.
- Account and security alerts.
- Notification preferences.
- Read and unread status.
- Deep-link navigation.
- Notification delivery tracking.

## 2. Architecture Objectives

1. Provide reliable notification delivery.
2. Support Android and iOS.
3. Centralize notification management.
4. Protect confidential student information.
5. Support in-app and push notifications.
6. Allow users to manage notification preferences.
7. Integrate notifications with application workflows.
8. Support notification history.
9. Prevent duplicate notification processing.
10. Provide delivery and failure diagnostics.
11. Respect user permissions and privacy.
12. Maintain backend authority over notification events.

## 3. Notification Architecture Principles

- The backend is the authoritative notification source.
- Notifications must be associated with the correct user.
- Push notifications must not contain unnecessary sensitive information.
- Device notification permission must be respected.
- Notification payloads must be validated.
- Notification destinations must pass deep-link validation.
- Read status must synchronize with the backend.
- Delivery failures must not silently discard important events.
- Duplicate events must be handled safely.
- Users must be able to manage supported notification preferences.
- Notifications must not imply that an application or payment operation succeeded without backend confirmation.

## 4. Notification Architecture Overview

```text
┌──────────────────────────────────────────────┐
│               MEDORBITS BACKEND              │
│                                              │
│ Admission Events | Application Events        │
│ Document Events | Counselling Events          │
│ Career Events | Account Events                │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│             NOTIFICATION SERVICE              │
│                                              │
│ Event Processing | Template Management        │
│ User Preferences | Notification Creation     │
│ Deduplication | Delivery Scheduling           │
└──────────────┬───────────────────┬───────────┘
               │                   │
               ▼                   ▼
┌────────────────────────┐ ┌───────────────────┐
│ IN-APP NOTIFICATIONS   │ │ PUSH PROVIDERS    │
│                        │ │                   │
│ Notification API       │ │ FCM               │
│ Notification Database  │ │ APNs              │
└────────────┬───────────┘ └─────────┬─────────┘
             │                       │
             ▼                       ▼
┌──────────────────────────────────────────────┐
│              MEDORBITS MOBILE APP             │
│                                              │
│ Notification Inbox | Push Listener            │
│ Notification Preferences | Deep Links         │
│ Read Status | Notification State              │
└──────────────────────────────────────────────┘
```

The diagram describes the intended architecture. It does not indicate that push infrastructure is currently operational.

## 5. Notification Channels

### 5.1 In-App Notifications

In-app notifications are displayed inside the application.

Examples:

- Application status updates.
- Document verification results.
- Admission announcements.
- Counselling updates.
- Support responses.
- Account activity notifications.

Characteristics:

- Retrieved from the backend.
- Available through the notification inbox.
- Support read and unread status.
- Can be synchronized across authenticated devices.
- Do not require operating-system push permission.

### 5.2 Push Notifications

Push notifications are delivered through platform notification services.

| Platform | Provider |
|—|—|
| Android | Firebase Cloud Messaging (FCM) |
| iOS | Apple Push Notification service (APNs) |

Push notifications require:

- Native configuration.
- Provider credentials.
- Device registration.
- User permission where required.
- Backend delivery integration.
- Token lifecycle management.
- Privacy review.
- Device testing.

Push notifications remain disabled until these requirements are implemented and verified.

### 5.3 Local Notifications

Local notifications are scheduled directly by the application on the device.

Potential uses:

- User-configured reminders.
- Non-sensitive appointment reminders.
- Approved study reminders.

Local notifications must not independently claim changes to backend application status or official admission decisions.

## 6. Notification Categories

| Category | Examples | Priority |
|—|—|—|
| Account | Login alerts, security changes | High |
| Admissions | Official announcements, deadlines | High |
| Applications | Submission and status updates | High |
| Documents | Upload and verification results | High |
| Counselling | Session and appointment updates | Normal |
| Education | Course and college information | Normal |
| Careers | Career guidance updates | Normal |
| Internships | Relevant internship opportunities | Normal |
| Recruitment | Job and recruitment updates | Normal |
| Support | Support ticket responses | Normal |
| General | Product announcements | Low |

Priority must be assigned by business policy and platform capabilities. It must not be used to bypass user preferences or operating-system controls.

## 7. Notification Lifecycle

```text
Business Event
      |
      ▼
Backend Event Validation
      |
      ▼
Notification Generation
      |
      ▼
User Preference Evaluation
      |
      ▼
Notification Persistence
      |
      ├─────────────────┐
      ▼                 ▼
In-App Inbox        Push Delivery
      |                 |
      ▼                 ▼
Mobile API          FCM / APNs
      |                 |
      └────────┬────────┘
               ▼
       Mobile Application
               |
               ▼
       Payload Validation
               |
               ▼
       Notification Display
               |
               ▼
       User Interaction
               |
               ▼
       Read / Open Event
               |
               ▼
       Backend Synchronization
```

Notification persistence should occur independently of successful push delivery wherever the business workflow requires a durable notification record.

## 8. Notification Data Model

Recommended notification record:

```json
{
  “id”: “NOTIF-EXAMPLE-001”,
  “type”: “APPLICATION_STATUS”,
  “category”: “applications”,
  “title”: “Application status updated”,
  “body”: “There is an update to your application.”,
  “route”: “/app/applications/APP-001/status”,
  “read”: false,
  “createdAt”: “2026-12-18T10:30:00.000Z”,
  “expiresAt”: null
}
```

This is an illustrative data structure, not a confirmed backend schema.

### Recommended fields

| Field | Purpose |
|—|—|
| id | Unique notification identifier |
| type | Machine-readable notification type |
| category | Notification category |
| title | Display title |
| body | Display message |
| route | Validated internal destination |
| read | Read status |
| createdAt | Creation timestamp |
| expiresAt | Optional expiration timestamp |

Additional backend fields may include:

- User ID.
- Delivery status.
- Provider message reference.
- Deduplication key.
- Template version.
- Locale.
- Priority.
- Audit metadata.

Sensitive information should not be copied into push payloads unnecessarily.

## 9. Notification Event Types

Recommended event identifiers:

```text
ACCOUNT_LOGIN_ALERT
ACCOUNT_SECURITY_UPDATE
ADMISSION_ANNOUNCEMENT
ADMISSION_DEADLINE_REMINDER
APPLICATION_CREATED
APPLICATION_SUBMITTED
APPLICATION_STATUS_CHANGED
APPLICATION_ACTION_REQUIRED
DOCUMENT_UPLOADED
DOCUMENT_VERIFICATION_COMPLETED
DOCUMENT_REJECTED
COUNSELLING_SESSION_UPDATED
COUNSELLING_REMINDER
INTERNSHIP_MATCHED
JOB_OPPORTUNITY_AVAILABLE
RECRUITMENT_STATUS_CHANGED
SUPPORT_REPLY_RECEIVED
PAYMENT_STATUS_UPDATED
```

These are proposed event types. Each must be mapped to an actual backend business event before implementation.

## 10. Notification Payload Structure

A push payload should contain only the information required to identify and process the notification.

Example:

```json
{
  “notificationId”: “NOTIF-EXAMPLE-001”,
  “type”: “APPLICATION_STATUS_CHANGED”,
  “category”: “applications”,
  “title”: “Application update”,
  “body”: “Your application has an update.”,
  “route”: “/app/applications/APP-001/status”,
  “schemaVersion”: 1
}
```

### Payload requirements

- Validate every field.
- Enforce maximum payload size.
- Reject unsupported schema versions.
- Avoid private student information.
- Never include authentication tokens.
- Never include permanent private document URLs.
- Never include payment credentials.
- Treat all notification content as untrusted input.

The application must retrieve sensitive details through authenticated backend APIs.

## 11. Device Registration Architecture

Push delivery requires registering a device with the backend.

Recommended registration flow:

```text
Application Starts
       |
       ▼
Check Notification Settings
       |
       ▼
Request Permission When Appropriate
       |
       ▼
Register Device With Push Provider
       |
       ▼
Receive Push Token
       |
       ▼
Send Token to Backend
       |
       ▼
Associate With Authenticated Account
       |
       ▼
Enable Approved Push Delivery
```

### Device registration requirements

- Associate tokens with authenticated users.
- Identify platform type.
- Record application version.
- Support token refresh.
- Support device logout.
- Support account switching.
- Remove invalid or expired tokens.
- Avoid duplicate device registrations.
- Never expose provider credentials in the mobile application.

Push tokens must be treated as sensitive device identifiers.

## 12. Push Permission Strategy

Do not request notification permission immediately on application launch without context.

Recommended sequence:

1. Explain the notification benefit.
2. Allow the user to understand the purpose.
3. Request permission at an appropriate point.
4. Respect the user’s decision.
5. Provide notification settings guidance.
6. Continue supporting the in-app notification inbox.

Permission denial must not prevent users from accessing core application functionality.

## 13. Android Notification Architecture

Android push notification integration should use Firebase Cloud Messaging.

Requirements:

- Configure the correct Firebase project.
- Register the Android application ID.
- Add the required Firebase configuration file.
- Configure notification channels.
- Handle foreground messages.
- Handle background messages.
- Handle notification taps.
- Handle token refresh.
- Verify notification permissions on supported Android versions.

### Recommended notification channels

| Channel | Purpose |
|—|—|
| Account | Security and account alerts |
| Admissions | Admission announcements |
| Applications | Application status updates |
| Documents | Document verification |
| Counselling | Counselling reminders |
| Careers | Career and internship updates |
| General | General application updates |

Users must be able to control notification channels through Android settings.

Channel importance must reflect the actual importance of the notification category.

## 14. iOS Notification Architecture

iOS push notification integration should use APNs.

Requirements:

- Enable Push Notifications capability.
- Configure the appropriate APNs environment.
- Configure signing and provisioning.
- Request notification authorization appropriately.
- Register for remote notifications.
- Handle foreground notification presentation.
- Handle notification taps.
- Handle registration errors.
- Maintain token lifecycle management.

The backend must use approved APNs credentials and securely manage provider authentication.

## 15. Capacitor Integration

The Capacitor Push Notifications plugin can provide cross-platform push integration.

Install the compatible Capacitor 7 plugin from the mobile project root:

```bash
npm install @capacitor/push-notifications@^7.0.0
npx cap sync
```

The plugin must also be declared in `/mobile/package.json` and the resulting lockfile.

Example listener contract:

```javascript
import { PushNotifications } from ‘@capacitor/push-notifications’;

export async function registerPushListeners(handlers = {}) {
  const registration = await PushNotifications.addListener(
    ‘registration’,
    token => {
      handlers.onRegistration?.(token.value);
    }
  );

  const registrationError = await PushNotifications.addListener(
    ‘registrationError’,
    error => {
      handlers.onRegistrationError?.(error);
    }
  );

  const received = await PushNotifications.addListener(
    ‘pushNotificationReceived’,
    notification => {
      handlers.onReceived?.(notification);
    }
  );

  const action = await PushNotifications.addListener(
    ‘pushNotificationActionPerformed’,
    event => {
      handlers.onAction?.(event);
    }
  );

  return async () => {
    await Promise.all([
      registration.remove(),
      registrationError.remove(),
      received.remove(),
      action.remove()
    ]);
  };
}
```

This is a listener example, not a complete push implementation.

Production integration must additionally handle permission requests, token registration, authentication, application lifecycle and platform-specific provider configuration.

## 16. In-App Notification Inbox

The application should provide a centralized notification inbox.

Recommended features:

- Notification listing.
- Read and unread indicators.
- Category filters.
- Date grouping.
- Mark as read.
- Mark all as read.
- Notification details.
- Relevant navigation.
- Empty state.
- Loading state.
- Error state.
- Refresh action.

### Suggested screens

```text
Notifications
    |
    ├── All
    ├── Unread
    ├── Admissions
    ├── Applications
    ├── Documents
    ├── Counselling
    ├── Careers
    └── Account
```

The backend should remain the authoritative source for notification history and read status.

## 17. Notification Navigation

Notifications may navigate users to relevant application screens.

Examples:

| Notification | Destination |
|—|—|
| Admission announcement | Admission details |
| Application update | Application status |
| Document verification | Document centre |
| Counselling reminder | Counselling details |
| Support response | Support request |
| Career update | Career information |

Navigation flow:

```text
Notification Tap
       |
       ▼
Payload Validation
       |
       ▼
Route Validation
       |
       ▼
Authentication Check
       |
       ▼
Backend Authorization
       |
       ▼
Navigate to Target Screen
```

See:

```text
architecture/deep-links.md
architecture/navigation.md
```

A notification payload must never bypass authentication or authorization.

## 18. Notification Preferences

Users should be able to manage supported notification categories.

Recommended preference structure:

```json
{
  “notifications”: {
    “enabled”: true,
    “inApp”: true,
    “push”: false,
    “categories”: {
      “account”: true,
      “admissions”: true,
      “applications”: true,
      “documents”: true,
      “counselling”: true,
      “education”: true,
      “careers”: true,
      “internships”: true,
      “recruitment”: true,
      “support”: true,
      “general”: false
    }
  }
}
```

This is a proposed configuration example.

### Preference requirements

- Respect operating-system permission settings.
- Provide category controls where supported.
- Synchronize preferences with the backend when appropriate.
- Distinguish transactional from promotional communications.
- Respect applicable legal and consent requirements.
- Do not override operating-system permission denial.

Security-critical account alerts may require separate product and legal policy review.

## 19. Notification Read Status

Recommended lifecycle:

```text
Unread
   |
   ▼
Opened
   |
   ▼
Read
   |
   ▼
Archived / Expired
```

The actual status model should be defined by the backend.

Requirements:

- Use backend timestamps.
- Synchronize read status.
- Handle multiple devices.
- Handle concurrent updates.
- Avoid marking a notification read merely because it was delivered.
- Support idempotent read operations where appropriate.

## 20. Duplicate Notification Prevention

Duplicate events can occur because of retries, provider behavior or multiple delivery paths.

Recommended controls:

- Unique notification identifiers.
- Backend deduplication keys.
- Idempotent notification creation.
- Duplicate event detection.
- Safe client-side display handling.
- Controlled delivery retries.

Do not rely exclusively on client-side deduplication.

## 21. Notification Delivery Status

Recommended delivery states:

| Status | Meaning |
|—|—|
| CREATED | Notification record created |
| QUEUED | Awaiting delivery |
| SENT | Sent to provider |
| ACCEPTED | Provider accepted request |
| DELIVERED | Delivery confirmed where supported |
| OPENED | User opened notification |
| FAILED | Delivery attempt failed |
| EXPIRED | Notification expired |

Provider acceptance does not necessarily prove that a notification appeared on the device.

Use provider-specific delivery semantics when reporting delivery statistics.

## 22. Scheduling and Reminders

Scheduled notifications may be used for:

- Admission deadlines.
- Counselling appointments.
- User-configured reminders.
- Application action reminders.

Requirements:

- Use authoritative event dates.
- Preserve the official timezone.
- Revalidate schedules when source information changes.
- Avoid duplicate reminders.
- Respect user preferences.
- Cancel obsolete reminders.
- Avoid misleading deadline information.

Official admission deadlines must be sourced from verified information and should not be generated from assumptions.

## 23. Notification Localization

Notification titles and messages should support the user’s selected language.

Requirements:

- Use approved translation dictionaries.
- Support language fallback.
- Support regional formats.
- Preserve official terminology.
- Handle RTL scripts.
- Avoid truncating important information.

For backend-generated notifications, the backend should use the user’s approved locale preference or provide language-neutral structured content for client-side localization.

See:

```text
architecture/localization.md
```

## 24. Notification Privacy and Security

### Privacy requirements

- Minimize information in push payloads.
- Avoid displaying sensitive student information on lock screens.
- Allow users to manage notification previews where supported.
- Avoid unnecessary tracking.
- Document third-party notification providers.
- Respect communication consent.
- Apply retention policies to notification history.

### Security requirements

- Validate all incoming payloads.
- Authenticate protected destinations.
- Verify resource ownership on the backend.
- Protect device registration tokens.
- Remove invalid tokens.
- Restrict provider credentials to backend infrastructure.
- Avoid trusting notification delivery as proof of an operation.
- Prevent arbitrary external navigation.
- Redact sensitive diagnostic information.

## 25. Notification Error Handling

| Error | Recommended behavior |
|—|—|
| Permission denied | Continue with in-app notifications |
| Push registration failed | Record safe diagnostic event |
| Invalid push token | Re-register or remove invalid token |
| Provider unavailable | Retry through backend delivery policy |
| Malformed payload | Reject and log sanitized event |
| Unsupported notification type | Ignore safely |
| Expired destination | Show unavailable-content message |
| Authentication expired | Require login before protected navigation |
| Backend unavailable | Preserve local UI state and retry safely |

Push delivery failures must not prevent the backend from retaining important notification records.

## 26. Notification Logging and Monitoring

Recommended metrics:

- Notifications created.
- Notifications queued.
- Provider acceptance rate.
- Delivery failures.
- Invalid device tokens.
- Open rate where appropriately measured.
- Notification preference changes.
- Registration failures.
- Deep-link navigation failures.

Do not log:

- Access tokens.
- Refresh tokens.
- Full student records.
- Identity document numbers.
- Private document URLs.
- Sensitive notification content.
- Provider credentials.

Analytics must comply with the application’s privacy policy and applicable consent requirements.

## 27. Backend Integration Requirements

The backend should provide controlled interfaces for:

- Notification retrieval.
- Unread notification count.
- Mark as read.
- Mark all as read.
- Preference management.
- Device token registration.
- Device token removal.
- Notification delivery management.

Possible endpoint structure:

```text
GET     /notifications
GET     /notifications/unread-count
PATCH   /notifications/:notificationId/read
PATCH   /notifications/read-all
GET     /notifications/preferences
PUT     /notifications/preferences
POST    /notifications/devices
DELETE  /notifications/devices/:deviceId
```

These are proposed endpoints. They must be reconciled with the actual backend routes, controllers, validators and authorization rules before integration.

## 28. Testing Requirements

### Unit tests

- Payload validation.
- Notification type mapping.
- Notification category mapping.
- Localization.
- Duplicate detection.
- Read-state handling.
- Preference handling.
- Route validation.

### Integration tests

- Notification retrieval.
- Read-status synchronization.
- Device registration.
- Device token refresh.
- Preference synchronization.
- Backend delivery.
- Notification expiration.
- Multiple-device behavior.

### Android tests

- Permission handling.
- FCM registration.
- Foreground notification.
- Background notification.
- Notification tap.
- Notification channels.
- Token refresh.
- Application restart.

### iOS tests

- Permission handling.
- APNs registration.
- Foreground notification.
- Background notification.
- Notification tap.
- Badge behavior.
- Token refresh.
- Application restart.

### Security tests

- Forged notification payload.
- Unauthorized resource navigation.
- Token exposure.
- Sensitive lock-screen content.
- Duplicate delivery.
- Malicious URLs.
- Invalid device registration.

## 29. Implementation Roadmap

### Phase 1 — In-App Notifications

- Define notification data model.
- Align backend notification APIs.
- Implement notification inbox.
- Implement read and unread status.
- Add localization.

### Phase 2 — Device Registration

- Select notification provider configuration.
- Install Capacitor push plugin.
- Configure Android and iOS.
- Implement permission handling.
- Register device tokens with backend.

### Phase 3 — Push Delivery

- Implement backend FCM integration.
- Implement backend APNs integration.
- Add notification templates.
- Add delivery status tracking.
- Implement deduplication.

### Phase 4 — Navigation and Preferences

- Integrate deep links.
- Implement notification preferences.
- Implement category controls.
- Add scheduling where required.
- Verify account switching.

### Phase 5 — Production Readiness

- Complete privacy review.
- Complete security testing.
- Verify provider credentials.
- Test Android and iOS devices.
- Configure monitoring.
- Approve production release.

## 30. Notification Checklist

### Foundation

- [ ] Notification data model approved.
- [ ] Event types defined.
- [ ] Backend contracts verified.
- [ ] In-app notification service implemented.
- [ ] Notification inbox implemented.

### Push Infrastructure

- [ ] FCM configured.
- [ ] APNs configured.
- [ ] Capacitor push plugin installed.
- [ ] Android permissions reviewed.
- [ ] iOS permissions reviewed.
- [ ] Device registration implemented.
- [ ] Token refresh implemented.

### Application

- [ ] Notification listeners implemented.
- [ ] Foreground handling implemented.
- [ ] Background handling tested.
- [ ] Notification navigation implemented.
- [ ] Read status synchronized.
- [ ] Preferences implemented.

### Security and Privacy

- [ ] Payload validation implemented.
- [ ] Private content minimized.
- [ ] Device tokens protected.
- [ ] Backend authorization verified.
- [ ] Lock-screen privacy reviewed.
- [ ] Consent requirements reviewed.

### Quality

- [ ] Android device testing completed.
- [ ] iOS device testing completed.
- [ ] Delivery failures tested.
- [ ] Duplicate notifications tested.
- [ ] Localization tested.
- [ ] Monitoring configured.

## 31. Current Implementation Status

| Capability | Status |
|—|—|
| Notification architecture | Defined |
| In-app notification model | Proposed |
| Notification inbox | Pending |
| Notification API integration | Requires backend verification |
| Read/unread synchronization | Pending |
| Notification preferences | Proposed |
| Capacitor push plugin | Not included in current dependencies |
| FCM integration | Pending |
| APNs integration | Pending |
| Device registration | Pending |
| Push delivery service | Pending |
| Deep-link integration | Architecture defined |
| Notification localization | Architecture defined |
| Delivery monitoring | Pending |
| Push notifications | Disabled |

## 32. Governance

All notification changes must:

1. Follow the approved notification data contract.
2. Preserve backend authority.
3. Minimize sensitive payload content.
4. Respect user preferences and permissions.
5. Validate notification destinations.
6. Prevent duplicate notification creation.
7. Maintain delivery diagnostics.
8. Follow localization requirements.
9. Include Android and iOS tests.
10. Receive privacy and security review before production release.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Notifications Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
