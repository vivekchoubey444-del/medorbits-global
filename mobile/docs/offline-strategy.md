# MedOrbits Global — Offline Strategy

**Document ID:** MO-MOBILE-OFFLINE-001  
**Application:** MedOrbits Global  
**Version:** 3.2.2  
**Framework:** Capacitor 7  
**Platforms:** Android / iOS  
**Status:** Architecture Specification  
**Offline Mode:** Disabled pending implementation

—

## 1. Purpose

This document defines how MedOrbits Global should behave when users have limited, intermittent or no internet connectivity.

The objective is to provide reliable access to approved application information while protecting sensitive student records and preventing inconsistent backend data.

Offline functionality must not bypass authentication, authorization, document protection or backend business rules.

### 1.1 Objectives

- Detect network connectivity changes.
- Provide clear offline status indicators.
- Cache approved non-sensitive information.
- Support controlled offline reading.
- Preserve eligible user input temporarily.
- Synchronize approved changes when connectivity returns.
- Prevent duplicate submissions.
- Resolve data conflicts safely.
- Protect locally stored information.
- Provide recovery from interrupted synchronization.

—

## 2. Offline Architecture

The offline architecture uses a controlled local cache and an explicit synchronization mechanism.

```text
┌─────────────────────────────────────────┐
│           MEDORBITS MOBILE              │
│                                         │
│  Screens / Components / Application    │
└───────────────────┬─────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│            NETWORK MANAGER              │
│                                         │
│  Online / Offline / API Reachability    │
└───────────────────┬─────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│             DATA SERVICES               │
│                                         │
│  API Requests / Cache / Data Validation │
└──────────────┬───────────────┬──────────┘
               │               │
               ▼               ▼
┌──────────────────────┐  ┌──────────────────────┐
│    REMOTE API        │  │    LOCAL STORAGE     │
│                      │  │                      │
│  Authoritative Data  │  │  Approved Cache      │
│  Backend Validation  │  │  Temporary Drafts    │
└──────────┬───────────┘  └──────────┬───────────┘
           │                         │
           └────────────┬────────────┘
                        │
                        ▼
             ┌──────────────────────┐
             │  SYNC COORDINATOR    │
             │                      │
             │  Queue / Retry       │
             │  Conflict Handling  │
             │  Reconciliation     │
             └──────────────────────┘
```

The backend remains the authoritative source of record.

—

## 3. Offline Capability Levels

Offline support should be introduced in stages.

| Level | Capability | Initial policy |
|—|—|—|
| 0 | Offline detection | Required |
| 1 | Read-only public content cache | Planned |
| 2 | Temporary non-sensitive drafts | Planned |
| 3 | Authenticated read-only cache | Restricted |
| 4 | Queued write operations | Disabled |
| 5 | Full offline synchronization | Future capability |

The application must not claim full offline support until the required storage, synchronization and conflict-resolution components have been implemented and tested.

—

## 4. Network Detection

Primary module:

```text
src/network.js
```

The network manager should distinguish:

1. Device connectivity.
2. Internet reachability.
3. Backend API availability.
4. Authentication availability.
5. Individual request success.

These states are not equivalent.

### 4.1 Network states

```text
ONLINE
OFFLINE
CONNECTION_UNSTABLE
API_UNAVAILABLE
AUTHENTICATION_REQUIRED
UNKNOWN
```

### 4.2 Network monitoring

Use the Capacitor Network plugin for native connectivity information.

Example:

```javascript
import { Network } from ‘@capacitor/network’;

export async function getCurrentNetworkStatus() {
  return Network.getStatus();
}

export async function observeNetworkChanges(callback) {
  const listener = await Network.addListener(
    ‘networkStatusChange’,
    callback,
  );

  return () => listener.remove();
}
```

The application should also verify backend reachability using a lightweight health endpoint where supported.

A connected Wi-Fi or cellular network does not guarantee access to the MedOrbits API.

—

## 5. Local Data Storage Policy

Local storage must be selected according to the sensitivity and purpose of the data.

| Data type | Offline policy |
|—|—|
| Public course catalogue | Cache permitted |
| Public college information | Cache permitted |
| Public admission guidance | Cache permitted |
| Public educational content | Cache permitted |
| UI preferences | Local persistence permitted |
| Temporary non-sensitive drafts | Controlled persistence |
| User profile | Restricted cache |
| Application records | Restricted, encrypted cache only after review |
| Authentication tokens | Secure native storage only |
| Identity documents | No general offline caching |
| Academic certificates | No general offline caching |
| Payment credentials | Never cache |
| Sensitive medical information | No offline caching without a separate approved design |

### 5.1 Storage principles

- Store only data needed for an explicit offline feature.
- Apply expiration to cached records.
- Avoid duplicating sensitive backend data.
- Clear user-specific cache on logout.
- Separate public and authenticated cache namespaces.
- Protect persistent sensitive data using platform security mechanisms.
- Do not treat local storage as an authorization boundary.

### 5.2 Recommended storage layers

```text
src/
├── storage/
│   ├── cache.adapter.js
│   ├── cache.repository.js
│   ├── storage.policy.js
│   └── storage.constants.js
│
├── offline/
│   ├── offline.manager.js
│   ├── sync.manager.js
│   ├── sync.queue.js
│   ├── conflict.resolver.js
│   └── offline.types.js
```

These are proposed modules, not confirmed existing implementations.

—

## 6. Cache Strategy

### 6.1 Cache categories

**Public cache**

Suitable for:

- Course lists.
- College details.
- University information.
- Public admission guides.
- Public eligibility information.
- Public FAQs.

**Private cache**

Suitable only after security review:

- Selected user preferences.
- Non-sensitive dashboard summaries.
- Approved application progress metadata.

**Prohibited general cache**

- Passwords.
- Refresh tokens.
- Payment credentials.
- Identity document files.
- Academic certificate files.
- Private document download URLs.
- Sensitive medical information.

### 6.2 Cache metadata

Each cached record should include:

```json
{
  “cacheKey”: “courses:medical”,
  “schemaVersion”: 1,
  “createdAt”: “2026-12-18T10:00:00.000Z”,
  “updatedAt”: “2026-12-18T10:00:00.000Z”,
  “expiresAt”: “2026-12-19T10:00:00.000Z”,
  “source”: “remote”,
  “isStale”: false
}
```

This is an illustrative cache envelope.

### 6.3 Cache expiration

Initial recommended policy:

| Content | Suggested TTL |
|—|—|
| Course catalogue | 24 hours |
| College directory | 24 hours |
| University directory | 24 hours |
| Public FAQs | 24 hours |
| Admission guidance | 6 hours |
| Admission deadlines | 1 hour |
| UI preferences | Until changed |

TTL values are starting defaults, not authoritative freshness guarantees.

Time-sensitive information such as admission deadlines must be refreshed before being presented as current.

### 6.4 Stale content

When cached data is older than its TTL:

- Mark it as stale.
- Show an appropriate last-updated timestamp.
- Attempt refresh when connectivity is available.
- Avoid presenting expired deadlines as confirmed current information.
- Allow the user to distinguish cached content from live content.

—

## 7. Offline User Experience

The application should clearly communicate its connectivity state.

### 7.1 Offline banner

Suggested message:

```text
You are offline.
Showing previously saved information.
```

### 7.2 API unavailable banner

Suggested message:

```text
The MedOrbits service is temporarily unavailable.
Please try again later.
```

### 7.3 Stale content indicator

Suggested message:

```text
Last updated: 18 December 2026.
This information may have changed.
```

### 7.4 UI behavior

| User action | Offline behavior |
|—|—|
| Open public cached course | Display cached version |
| Search cached college list | Search available cache |
| Open uncached resource | Show connectivity message |
| Submit application | Require connection |
| Upload document | Require connection |
| Download protected document | Require connection |
| Login | Require connection unless a reviewed session policy allows otherwise |
| Open settings | Allow approved local settings |
| View stale admission deadline | Display freshness warning |

Never silently queue a sensitive action without informing the user.

—

## 8. Offline Draft Handling

Temporary drafts may be supported for selected forms.

Initial candidates:

- Non-sensitive guidance enquiry.
- General support message.
- Non-sensitive profile editing.

Do not enable offline draft persistence for identity documents, payment details or other sensitive records without an approved storage design.

### 8.1 Draft metadata

```json
{
  “draftId”: “DRAFT-001”,
  “formType”: “guidance-enquiry”,
  “schemaVersion”: 1,
  “status”: “local-draft”,
  “createdAt”: “2026-12-18T10:00:00.000Z”,
  “updatedAt”: “2026-12-18T10:10:00.000Z”,
  “requiresUserReview”: true,
  “syncStatus”: “not-queued”
}
```

### 8.2 Draft rules

- Drafts must be clearly marked as local.
- Users must explicitly submit drafts.
- Validate again before submission.
- Recheck authentication.
- Confirm the server response before marking a draft as submitted.
- Preserve a safe recovery path after interrupted requests.
- Remove drafts according to retention policy.

—

## 9. Synchronization Architecture

Synchronization should be introduced only after data ownership, authorization, idempotency and conflict handling are defined.

### 9.1 Synchronization states

```text
LOCAL_DRAFT
READY_FOR_REVIEW
QUEUED
SYNCING
SYNCED
FAILED
CONFLICT
CANCELLED
```

### 9.2 Synchronization lifecycle

```text
Local Draft
    |
    v
User Reviews Data
    |
    v
Authentication Check
    |
    v
Network Check
    |
    v
Server Submission
    |
    +—— Failure
    |          |
    |          v
    |       Preserve Draft
    |          |
    |          v
    |       Retry Review
    |
    v
Server Confirms Success
    |
    v
Mark as Synced
```

### 9.3 Synchronization rules

1. Do not sync without valid authentication.
2. Do not sync sensitive data automatically.
3. Use server-supported idempotency keys for eligible write operations.
4. Preserve operation identifiers.
5. Validate payloads before transmission.
6. Handle expired sessions.
7. Record successful server confirmation.
8. Never assume a timeout means the operation failed.
9. Do not delete the local draft before successful reconciliation.
10. Respect backend rate limits.

—

## 10. Conflict Resolution

Conflicts can occur when a record changes on the backend while the user is offline.

The backend must remain authoritative for sensitive records.

### 10.1 Conflict categories

| Conflict | Resolution |
|—|—|
| Public catalogue changed | Refresh from backend |
| User preference changed | Apply documented preference policy |
| Profile changed remotely | Ask user to review differences |
| Application status changed | Accept server status |
| Application submission duplicated | Reconcile using operation ID |
| Document metadata changed | Refresh authorized metadata |
| Permission revoked | Deny access |

### 10.2 Version-based reconciliation

Where supported, use:

- Resource version.
- Updated timestamp.
- ETag.
- `If-Match` request headers.
- Idempotency key.

Do not use last-write-wins for sensitive application records or administrative decisions.

### 10.3 Manual conflict resolution

When automatic resolution is unsafe:

1. Retrieve the current server record.
2. Compare it with the local draft.
3. Display the differences.
4. Ask the user to review.
5. Submit an approved update.
6. Record the server-confirmed result.

—

## 11. Retry Strategy

Automatic retry must be conservative.

### Retry candidates

- Idempotent GET requests.
- Temporary connectivity failures.
- Requests with server-supported idempotency protection.

### Do not automatically retry

- Payment operations.
- Application submissions without idempotency protection.
- Account registration.
- Document uploads without safe operation tracking.
- Any request whose server outcome is unknown.

Respect:

- Retry-After headers.
- Server rate limits.
- Exponential backoff.
- Maximum retry counts.
- User cancellation.

Initial retry policy:

```text
Maximum attempts: 3
Initial delay: 2 seconds
Backoff: Exponential
Jitter: Enabled
```

These are proposed defaults. Actual retry rules must be configured per operation.

—

## 12. Document Handling While Offline

Document operations are particularly sensitive.

### Offline policy

| Operation | Offline support |
|—|—|
| Select local file | Allowed |
| Validate file locally | Allowed |
| Upload document | Not allowed |
| Download protected document | Not allowed |
| View previously downloaded sensitive document | Disabled by default |
| Delete server document | Not allowed |
| View document metadata | Only if approved and safely cached |

### Security requirements

- Never place sensitive documents in general web cache.
- Avoid persistent temporary document copies.
- Clear temporary files after completion.
- Protect native file access.
- Recheck backend authorization when online.
- Prevent unauthorized sharing.
- Follow document retention and deletion policies.

—

## 13. Authentication During Offline Use

Offline mode must not bypass authentication.

Recommended policy:

- New login requires network access.
- Session validity must be checked with the backend.
- Cached user information must not be treated as proof of current authorization.
- Expired sessions must not submit operations.
- Logout must clear user-specific local state.
- Revoked permissions must take effect after reconnection.

Offline authentication, if introduced, requires a separate security review and explicit product approval.

—

## 14. Cache Invalidation

Cached records must be invalidated when:

- The user logs out.
- The user account changes.
- Authorization is revoked.
- The data expires.
- A newer server version is received.
- A security incident requires cache removal.
- The application schema changes incompatibly.

Use cache schema versioning to support future migrations.

Never allow an incompatible cached record to be silently interpreted as current data.

—

## 15. Storage Quotas and Cleanup

The application must manage local storage responsibly.

Recommended policies:

- Set a maximum cache size.
- Remove expired public cache entries.
- Remove orphaned temporary files.
- Avoid unlimited draft accumulation.
- Protect storage from untrusted file input.
- Preserve only approved records.
- Report storage failures safely.

A cleanup operation must not remove data belonging to another authenticated user or an active transaction.

—

## 16. Background Synchronization

Background synchronization is a future capability.

It must not be assumed to run continuously.

Platform constraints include:

- Android background execution limits.
- iOS background task scheduling.
- Battery optimization.
- Network availability.
- Application lifecycle.
- User permission and system policy.

When implemented, background synchronization should process only explicitly approved operations.

Critical application submissions must not depend on guaranteed background execution.

—

## 17. Offline Security Checklist

- [ ] Public and private cache separated.
- [ ] Sensitive data excluded from general cache.
- [ ] Authentication tokens stored securely.
- [ ] User-specific cache cleared on logout.
- [ ] Cache expiration configured.
- [ ] Stale information visibly marked.
- [ ] Draft retention policy defined.
- [ ] Synchronization requires authentication.
- [ ] Idempotency supported for eligible operations.
- [ ] Conflicts reconciled with backend state.
- [ ] Sensitive document caching disabled.
- [ ] Offline logs contain no private records.
- [ ] Local storage limits configured.
- [ ] Data deletion behavior tested.

—

## 18. Testing Strategy

### Network testing

- [ ] Online startup.
- [ ] Offline startup.
- [ ] Wi-Fi disconnection.
- [ ] Mobile data disconnection.
- [ ] Network transition.
- [ ] DNS failure.
- [ ] API outage.
- [ ] Slow response.
- [ ] Interrupted request.
- [ ] Reconnection.

### Cache testing

- [ ] Cache hit.
- [ ] Cache miss.
- [ ] Cache expiration.
- [ ] Stale content.
- [ ] Cache invalidation.
- [ ] Storage quota.
- [ ] Schema migration.
- [ ] Logout cleanup.

### Synchronization testing

- [ ] Authentication expiration.
- [ ] Duplicate operation.
- [ ] Server conflict.
- [ ] Retry limit.
- [ ] Interrupted synchronization.
- [ ] Server rejection.
- [ ] Idempotency handling.
- [ ] Recovery after application restart.

### Security testing

- [ ] Sensitive cache inspection.
- [ ] Token exposure checks.
- [ ] Unauthorized offline access.
- [ ] User-switch cache isolation.
- [ ] Document protection.
- [ ] Secure cleanup.
- [ ] Log sanitization.

—

## 19. Implementation Roadmap

### Phase 1 — Network awareness

- Implement reliable network state monitoring.
- Add offline and API-unavailable indicators.
- Handle request failures.
- Provide manual retry actions.

### Phase 2 — Public content caching

- Cache public course information.
- Cache college information.
- Cache approved admission guides.
- Add TTL and stale indicators.
- Implement cache cleanup.

### Phase 3 — Controlled drafts

- Identify eligible non-sensitive forms.
- Define draft schemas.
- Implement safe local persistence.
- Add explicit user review before submission.

### Phase 4 — Synchronization

- Define operation identifiers.
- Implement authenticated synchronization.
- Add idempotency support.
- Implement conflict handling.
- Add recovery after interruption.

### Phase 5 — Advanced offline capabilities

- Evaluate approved background synchronization.
- Evaluate secure private data caching.
- Review offline document requirements.
- Conduct platform security assessments.

Each phase requires testing and approval before enabling the next.

—

## 20. Current Project Configuration

The project manifest currently declares:

```json
{
  “offline_mode”: false
}
```

This remains the correct release posture until offline functionality is implemented and verified.

The following source module currently provides basic connectivity utilities:

```text
src/network.js
```

A network helper alone does not provide:

- Persistent caching.
- Offline database storage.
- Draft persistence.
- Synchronization queues.
- Conflict resolution.
- Background synchronization.

Those capabilities require separate implementation.

—

## 21. Final Engineering Rules

1. The backend remains the authoritative data source.
2. Offline availability must be explicit.
3. Cache only approved data.
4. Never bypass authentication.
5. Never assume cached authorization remains valid.
6. Mark stale information clearly.
7. Do not automatically submit sensitive operations.
8. Use idempotency for eligible writes.
9. Resolve conflicts against server state.
10. Protect local data and temporary files.
11. Clear user-specific cache on logout.
12. Do not claim full offline support before implementation and testing.

—

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 3.2.2  
**Status:** Offline Architecture Specification  
**Review Cycle:** Changes to caching, storage, synchronization or privacy requirements
