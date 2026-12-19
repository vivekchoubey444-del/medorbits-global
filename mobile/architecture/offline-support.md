# MedOrbits Global — Mobile Offline Support Architecture

**Document ID:** MO-MOBILE-ARCH-011  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Architecture:** Offline-First Read Strategy with Controlled Synchronization  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the offline support architecture for the MedOrbits Global mobile application.

It establishes how the application behaves when internet connectivity is unavailable, unreliable or interrupted.

The architecture covers:

- Network availability detection.
- Offline application behavior.
- Public content caching.
- Local preferences.
- Temporary form drafts.
- Synchronization.
- Conflict resolution.
- Retry policies.
- Offline error handling.
- Secure data handling.
- Storage limits.
- Recovery after connectivity returns.

The initial implementation strategy prioritizes safe read-only offline access. Sensitive student records and transactional operations must remain backend-controlled.

## 2. Objectives

1. Keep the application responsive during network interruptions.
2. Detect connectivity changes.
3. Provide clear offline status.
4. Cache approved public information.
5. Preserve non-sensitive user preferences.
6. Protect application and student records.
7. Prevent duplicate submissions.
8. Avoid unauthorized local document storage.
9. Synchronize safely when connectivity returns.
10. Handle interrupted uploads and requests.
11. Provide predictable conflict resolution.
12. Maintain backend authority over important records.

## 3. Offline Architecture Principles

- Offline capability must be explicitly enabled by feature.
- Backend data remains authoritative.
- Public content may be cached under controlled policies.
- Sensitive records must not be cached by default.
- Authentication credentials must use native secure storage.
- Offline form drafts must be classified before persistence.
- State-changing operations must not be replayed automatically without an approved idempotency strategy.
- Document uploads must not be silently queued.
- Cached content must have a defined expiry policy.
- Users must be informed when information may be stale.
- Synchronization must be observable and recoverable.
- Offline failures must not result in false success messages.

## 4. Offline Architecture Overview

```text
┌──────────────────────────────────────────────┐
│               MEDORBITS MOBILE APP            │
│                                              │
│ Screens | Features | Application State        │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│              OFFLINE MANAGER                  │
│                                              │
│ Connectivity | Cache Policy | Sync State      │
│ Storage Limits | Conflict Handling            │
└──────────────┬───────────────────┬───────────┘
               │                   │
               ▼                   ▼
┌────────────────────────┐ ┌───────────────────┐
│ LOCAL STORAGE          │ │ NETWORK LAYER     │
│                        │ │                   │
│ Public Cache           │ │ API Client        │
│ Preferences            │ │ Network Monitor   │
│ Approved Drafts        │ │ Retry Policy      │
└────────────┬───────────┘ └─────────┬─────────┘
             │                       │
             └───────────┬───────────┘
                         ▼
┌──────────────────────────────────────────────┐
│                MEDORBITS BACKEND              │
│                                              │
│ Authentication | Student Records              │
│ Applications | Documents | Notifications      │
│ Authoritative Data | Synchronization           │
└──────────────────────────────────────────────┘
```

This diagram describes the target architecture, not an implemented offline synchronization system.

## 5. Offline Operating Modes

| Mode | Behavior |
|—|—|
| Online | Normal backend communication |
| Degraded | Network available but requests unreliable |
| Offline | No usable network connection |
| Reconnecting | Connectivity has returned |
| Synchronizing | Approved data is being synchronized |
| Sync failed | Synchronization requires retry or user action |

### 5.1 Online Mode

- Fetch current backend data.
- Validate authentication.
- Retrieve notification and application updates.
- Submit approved transactions.
- Refresh eligible caches.

### 5.2 Degraded Mode

- Show request loading and retry states.
- Avoid repeated unnecessary requests.
- Preserve safe user input.
- Distinguish timeout from offline status.
- Avoid duplicate submissions.

### 5.3 Offline Mode

- Display approved cached public content.
- Show locally stored preferences.
- Preserve approved non-sensitive drafts.
- Disable unsupported online operations.
- Clearly identify stale information.

### 5.4 Reconnecting Mode

- Verify backend reachability.
- Refresh authentication state where necessary.
- Check pending synchronization records.
- Process approved synchronization tasks.
- Refresh relevant data.

A network connection does not guarantee backend availability.

## 6. Data Classification and Offline Policy

Offline storage must follow data classification.

| Data category | Offline policy |
|—|—|
| Public courses | Cache permitted |
| Public college information | Cache permitted |
| Public university information | Cache permitted |
| Public admission guidance | Cache with expiry |
| Public FAQs | Cache permitted |
| Language preferences | Local storage permitted |
| Theme preferences | Local storage permitted |
| Student profile | No persistent cache by default |
| Application records | No persistent cache by default |
| Identity documents | No local cache by default |
| Private documents | No local cache by default |
| Payment credentials | Never store |
| Authentication tokens | Native secure storage only |
| Sensitive medical information | Do not cache |

Any exception requires documented security review and an approved retention policy.

## 7. Recommended Storage Architecture

### 7.1 Public Content Cache

Suitable for:

- Course catalogues.
- Public college information.
- Public university information.
- Approved admission guides.
- Public FAQs.
- Static reference data.

Requirements:

- Explicit cache eligibility.
- Version metadata.
- Last-updated timestamp.
- Expiration time.
- Size limits.
- Cache invalidation.
- Integrity validation where appropriate.

### 7.2 Application Preferences

Suitable for:

- Selected language.
- Theme preference.
- Accessibility preferences.
- Non-sensitive UI settings.

Use platform-appropriate storage.

### 7.3 Draft Storage

Drafts may be stored locally only after data classification.

Examples of potentially eligible drafts:

- Non-sensitive enquiry text.
- General support message drafts.
- Non-sensitive search filters.

Drafts containing identity information, academic records, private documents or other confidential data must not be persisted without an approved encrypted storage design.

### 7.4 Secure Credential Storage

Authentication credentials must use native secure storage backed by:

- Android Keystore.
- iOS Keychain.

Do not store credentials in:

- `localStorage`.
- `sessionStorage`.
- Plain JSON files.
- Browser cookies without an approved security design.
- Application logs.

## 8. Cache Architecture

Recommended cache record:

```json
{
  “key”: “public-courses”,
  “version”: 1,
  “data”: [],
  “fetchedAt”: “2026-12-18T10:00:00.000Z”,
  “expiresAt”: “2026-12-19T10:00:00.000Z”,
  “classification”: “public”
}
```

This is an illustrative schema.

### Cache metadata

| Field | Purpose |
|—|—|
| key | Unique cache identifier |
| version | Cache schema version |
| data | Cached public data |
| fetchedAt | Last successful retrieval |
| expiresAt | Expiration timestamp |
| classification | Data sensitivity classification |

### Recommended initial cache policy

| Content | Suggested TTL |
|—|—|
| Public course catalogue | 24 hours |
| Public college catalogue | 24 hours |
| Public university catalogue | 24 hours |
| Public FAQs | 24 hours |
| Admission guidance | 6 hours |
| Static reference data | 7 days |
| User preferences | Until changed |

These are starting values. Official admission dates, seat matrices, eligibility rules and counselling schedules require stronger freshness controls and explicit source timestamps.

Expired official information must not be presented as current.

## 9. Cache Retrieval Strategy

Recommended sequence:

```text
User Opens Screen
       |
       ▼
Check Network State
       |
       ▼
Check Cache
       |
       ├── Valid Cache Available
       │       |
       │       ▼
       │   Display Cached Data
       │       |
       │       ▼
       │   Refresh When Online
       │
       └── No Valid Cache
               |
               ▼
        Check Backend Access
               |
               ├── Online → Fetch Data
               |
               └── Offline → Show
                            Unavailable State
```

For official and time-sensitive information, display the source date and freshness status.

## 10. Cache Invalidation

Caches must be invalidated when:

- Content expires.
- A newer version is available.
- The backend marks content as updated.
- The cache schema changes.
- The user logs out where data is account-specific.
- Storage integrity validation fails.
- An administrator withdraws or corrects public information.

Do not assume that an old cache remains accurate simply because it can still be displayed.

## 11. Network Monitoring

The existing helper is:

```text
src/network.js
```

It provides basic network status, connectivity listeners and API reachability checks.

Offline support should distinguish:

- Browser online status.
- Native network connection.
- Backend availability.
- DNS resolution.
- TLS failures.
- Request timeout.
- Server errors.

The Capacitor Network plugin is not currently included in the mobile dependency list. Add the Capacitor 7-compatible package before relying on native network monitoring:

```bash
npm install @capacitor/network@^7.0.0
npx cap sync
```

The dependency must also be reflected in `/mobile/package.json` and its lockfile.

## 12. Synchronization Architecture

Synchronization should be introduced gradually.

Recommended synchronization stages:

1. Detect connectivity restoration.
2. Confirm backend reachability.
3. Validate authentication.
4. Inspect approved pending records.
5. Check record expiration.
6. Verify idempotency requirements.
7. Submit eligible operations.
8. Process backend responses.
9. Update local synchronization status.
10. Refresh affected public or non-sensitive data.

Do not replay all pending operations automatically.

## 13. Synchronization Record

Recommended metadata:

```json
{
  “id”: “SYNC-EXAMPLE-001”,
  “operation”: “UPDATE_PREFERENCE”,
  “status”: “pending”,
  “createdAt”: “2026-12-18T10:00:00.000Z”,
  “attempts”: 0,
  “lastAttemptAt”: null,
  “idempotencyKey”: “example-idempotency-key”
}
```

This is a proposed synchronization record.

A real implementation must define:

- Allowed operation types.
- Payload classification.
- Storage encryption.
- Expiration.
- Retry limits.
- Idempotency.
- Conflict handling.
- Account ownership.
- Deletion rules.

Do not place sensitive payloads in a synchronization queue by default.

## 14. Retry Strategy

Only retry operations when the operation is safe to repeat.

### Recommended retry behavior

| Operation | Automatic retry |
|—|—|
| GET public data | Allowed with limits |
| HEAD | Allowed with limits |
| Search request | Allowed with limits |
| Authentication request | Controlled by authentication policy |
| Application submission | No automatic replay without idempotency |
| Payment operation | No automatic replay without transaction reconciliation |
| Document upload | No automatic replay without upload-session support |
| Delete operation | Requires explicit idempotency handling |

### Suggested backoff

```text
Attempt 1: Immediate
Attempt 2: 1 second
Attempt 3: 2 seconds
Attempt 4: 4 seconds
Then stop and require recovery policy
```

Use jitter and honor server-provided `Retry-After` headers where appropriate.

Never retry indefinitely.

## 15. Idempotency

State-changing operations must be protected against duplicate execution.

Requirements:

- Generate a unique idempotency key for an approved operation.
- Persist the key safely when persistence is permitted.
- Send it through the agreed backend contract.
- Retain it across retries.
- Require backend duplicate-request handling.
- Reconcile uncertain transaction outcomes before retrying.

A mobile-generated key alone does not provide idempotency. Backend support is required.

## 16. Conflict Resolution

Conflicts occur when local and backend data change independently.

Recommended policy:

| Data type | Resolution |
|—|—|
| Public content | Backend version wins |
| Language preference | Latest approved preference |
| Theme preference | Latest approved preference |
| Search filters | Local preference may win |
| Student profile | Backend authoritative |
| Application status | Backend authoritative |
| Document verification | Backend authoritative |
| Payment status | Backend authoritative |

Do not use a simple last-write-wins policy for official admission records, application statuses, payments or documents.

Conflicts involving important student records should require a backend decision or user review.

## 17. Form Draft Management

Draft management should distinguish between safe and sensitive information.

### Potentially safe drafts

- Search terms.
- Public course filters.
- General non-sensitive enquiry text.

### Restricted drafts

- Identity document details.
- Academic records.
- Financial information.
- Application form data containing personal information.
- Medical or other sensitive information.

Restricted drafts require an approved encrypted storage and retention design before local persistence.

### Draft lifecycle

```text
Draft Created
      |
      ▼
Data Classification
      |
      ▼
Storage Policy Check
      |
      ├── Approved
      │     |
      │     ▼
      │  Secure Persistence
      │
      └── Restricted
            |
            ▼
       Memory Only /
       No Persistence
```

## 18. Document Handling

Document operations require additional safeguards.

### Offline restrictions

- Do not automatically download private documents for offline use.
- Do not queue sensitive document uploads.
- Do not store permanent private document URLs.
- Do not expose document paths in logs.
- Do not claim that a document was uploaded until the backend confirms success.
- Do not assume an interrupted upload failed; reconcile its status with the backend.

### Future controlled offline document support

If offline document access becomes a requirement, implement:

- Explicit user authorization.
- Encrypted local storage.
- Secure file access.
- Expiration.
- Logout cleanup.
- Device protection policy.
- Document integrity checks.
- Access auditing.
- Secure deletion where technically supported.

## 19. Authentication and Offline Access

Offline mode must not bypass authentication or authorization.

Requirements:

- Use secure native credential storage.
- Respect token expiration.
- Do not extend authentication validity locally.
- Do not assume a previously authenticated session remains authorized.
- Require backend validation for protected operations.
- Clear account-specific local data on logout.
- Handle account switching safely.

Public cached content may remain accessible without authentication if its access policy permits it.

## 20. Offline User Experience

The application should provide clear status information.

### Recommended UI states

| State | User-facing behavior |
|—|—|
| Online | Normal application experience |
| Offline | Show offline indicator |
| Stale cache | Show last updated timestamp |
| No cached content | Show unavailable state |
| Reconnecting | Show connection recovery |
| Syncing | Show synchronization progress |
| Sync failed | Explain recovery action |
| Authentication expired | Require authentication |

### UX requirements

- Avoid blocking the entire application.
- Preserve safe user input.
- Explain which actions require internet access.
- Distinguish stale information from current information.
- Avoid false success notifications.
- Provide retry controls.
- Support screen readers.
- Use accessible status messages.

## 21. Storage Limits and Cleanup

Local storage must be bounded.

Recommended initial limits:

| Item | Proposed policy |
|—|—|
| Public cache | Maximum 50 MB |
| Cache age | Per-category TTL |
| Temporary files | Delete after use |
| Expired cache | Remove automatically |
| Account-specific cache | Disabled by default |
| Sensitive offline queue | Disabled |
| Telemetry queue | Limited and redacted |

These are proposed limits and must be adjusted using actual application usage and device storage measurements.

Cleanup should run safely without interrupting active operations.

## 22. Security Requirements

- Encrypt sensitive local data if an approved offline requirement exists.
- Use native secure storage for credentials.
- Validate cache schemas.
- Prevent cache poisoning.
- Apply file and payload size limits.
- Restrict local file access.
- Clear account-specific data on logout.
- Avoid sensitive data in logs.
- Use HTTPS for synchronization.
- Verify backend authorization.
- Apply integrity checks to cached official information where appropriate.
- Never trust locally modified application records.

## 23. Observability

Offline support should emit sanitized operational events.

Recommended events:

```text
network.offline
network.online
network.degraded
network.reconnected
cache.hit
cache.miss
cache.expired
cache.invalidated
sync.started
sync.completed
sync.failed
sync.conflict
draft.saved
draft.discarded
```

Recommended metrics:

- Offline session duration.
- Cache hit rate.
- Cache expiration rate.
- Reconnection frequency.
- Synchronization success rate.
- Synchronization failure rate.
- Retry count.
- Storage usage.
- Offline screen access frequency.

Do not record sensitive cached content or synchronization payloads.

See:

```text
architecture/observability.md
architecture/networking.md
architecture/data-storage.md
```

## 24. Testing Requirements

### Unit tests

- Network state transitions.
- Cache expiration.
- Cache invalidation.
- Storage limits.
- Retry policy.
- Idempotency metadata.
- Conflict resolution.
- Draft classification.
- Data redaction.

### Integration tests

- Offline startup.
- Public cache retrieval.
- Reconnection.
- Backend refresh.
- Authentication expiration.
- Synchronization failure.
- Duplicate submission protection.
- Logout cleanup.

### Android tests

- Airplane mode.
- Wi-Fi disconnection.
- Cellular network switching.
- Application background and resume.
- Process termination.
- Storage pressure.
- Interrupted requests.

### iOS tests

- Airplane mode.
- Wi-Fi disconnection.
- Cellular network switching.
- Application suspension.
- Application termination.
- Storage pressure.
- Interrupted requests.

### Security tests

- Local data exposure.
- Unauthorized cache access.
- Account switching.
- Expired authentication.
- Cache tampering.
- Sensitive draft persistence.
- Duplicate transaction replay.

## 25. Implementation Roadmap

### Phase 1 — Connectivity Foundation

- Integrate native network monitoring.
- Define online and offline states.
- Add application-level connectivity status.
- Implement accessible offline indicators.

### Phase 2 — Public Content Cache

- Define cache schema.
- Implement public content cache.
- Add expiration rules.
- Add invalidation.
- Display content freshness.

### Phase 3 — Safe Draft Support

- Define data classification.
- Implement approved draft storage.
- Add storage limits.
- Implement cleanup.
- Add account isolation.

### Phase 4 — Controlled Synchronization

- Define synchronization contract.
- Implement idempotency support.
- Add bounded retries.
- Implement conflict handling.
- Add synchronization observability.

### Phase 5 — Production Hardening

- Complete security review.
- Test Android and iOS behavior.
- Validate storage policies.
- Test account switching.
- Verify backend synchronization.
- Approve release.

## 26. Implementation Checklist

### Connectivity

- [ ] Native network plugin installed.
- [ ] Network state monitoring implemented.
- [ ] Backend reachability checked separately.
- [ ] Offline status UI implemented.
- [ ] Reconnection behavior tested.

### Caching

- [ ] Cache schema approved.
- [ ] Public content allowlist defined.
- [ ] Cache expiration implemented.
- [ ] Cache invalidation implemented.
- [ ] Storage limits enforced.
- [ ] Stale information labeled.

### Synchronization

- [ ] Synchronization contract approved.
- [ ] Idempotency implemented on backend.
- [ ] Retry policy implemented.
- [ ] Conflict handling implemented.
- [ ] Duplicate operations tested.
- [ ] Sync failures recoverable.

### Security

- [ ] Sensitive data excluded by default.
- [ ] Credentials stored securely.
- [ ] Logout cleanup implemented.
- [ ] Account isolation tested.
- [ ] Local storage reviewed.
- [ ] Document handling reviewed.

### Quality

- [ ] Android offline tests completed.
- [ ] iOS offline tests completed.
- [ ] Interrupted request tests completed.
- [ ] Storage pressure tests completed.
- [ ] Accessibility reviewed.
- [ ] Observability integrated.

## 27. Current Implementation Status

| Capability | Status |
|—|—|
| Offline architecture | Defined |
| Basic network helper | Source module defined |
| Native network monitoring | Requires plugin integration |
| Offline status UI | Pending |
| Public content caching | Pending |
| Cache invalidation | Pending |
| Draft persistence | Pending |
| Secure offline storage | Pending |
| Synchronization engine | Pending |
| Idempotency support | Requires backend verification |
| Conflict resolution | Pending |
| Offline document access | Disabled |
| Sensitive transaction queue | Disabled |
| Offline telemetry buffering | Pending |
| Production offline mode | Not enabled |

## 28. Governance

All offline functionality must:

1. Follow the approved data classification policy.
2. Preserve backend authority.
3. Protect authentication credentials.
4. Prevent unauthorized local data access.
5. Use bounded cache and storage policies.
6. Prevent duplicate transactional operations.
7. Handle conflicts explicitly.
8. Display stale information accurately.
9. Include Android and iOS testing.
10. Receive security approval before production release.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Offline Support Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
