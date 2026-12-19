# MedOrbits Global — Mobile State Management Architecture

**Document ID:** MO-MOBILE-STATE-001  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the state management architecture for the MedOrbits Global mobile application.

It establishes standards for managing:

- Authentication and user sessions.
- Student profiles.
- Admission enquiries.
- Applications and application status.
- Courses and colleges.
- Document workflows.
- Counselling assistance.
- Career and internship services.
- Notifications.
- Network connectivity.
- Application settings.
- UI and navigation state.

The objective is to maintain predictable, secure and consistent application behavior across Android and iOS.

## 2. State Management Principles

The mobile application must follow these principles:

1. Maintain a single authoritative source for each state domain.
2. Separate server state from temporary UI state.
3. Keep sensitive information out of unnecessary local storage.
4. Make state transitions predictable.
5. Avoid duplicated and conflicting data.
6. Validate external API responses.
7. Clear user-specific state on logout.
8. Handle network failures and stale data.
9. Prevent race conditions during asynchronous operations.
10. Keep backend business rules authoritative.

## 3. State Management Architecture

```text
┌─────────────────────────────────────────────┐
│               PRESENTATION                  │
│                                             │
│  Screens | Components | Forms | Navigation │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│             APPLICATION STATE                │
│                                             │
│  Authentication | Student | UI | Navigation │
│  Admissions | Documents | Notifications     │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│             DOMAIN SERVICES                  │
│                                             │
│  Auth | Admissions | Courses | Documents    │
│  Careers | Counselling | Notifications      │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│             INFRASTRUCTURE                   │
│                                             │
│  API Client | Network | Config | Storage    │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│              MEDORBITS BACKEND               │
│                                             │
│  Authentication | Authorization | Database  │
│  Applications | Documents | Notifications   │
└─────────────────────────────────────────────┘
```

This is the intended logical design. It does not imply that a dedicated state management library or every state module has already been implemented.

## 4. State Categories

State should be separated according to ownership, lifetime and sensitivity.

| State category | Examples | Recommended lifetime |
|—|—|—|
| Server state | Applications, courses, colleges | Until invalidated or refreshed |
| Authentication state | Session and authentication status | Session lifetime |
| User state | Student profile | Authenticated session |
| Form state | Admission form inputs | Current workflow |
| UI state | Dialogs, loading, tabs | Current screen |
| Network state | Online/offline status | Current connectivity |
| Navigation state | Current route and history | Navigation lifetime |
| Persistent preferences | Language, appearance | Across sessions |
| Sensitive local state | Credentials and private drafts | Only when required and protected |

## 5. Recommended Directory Structure

```text
mobile/
└── src/
    ├── state/
    │   ├── README.md
    │   ├── index.js
    │   ├── store.js
    │   ├── state.constants.js
    │   ├── state.helpers.js
    │   │
    │   ├── auth/
    │   │   ├── auth.state.js
    │   │   └── auth.selectors.js
    │   │
    │   ├── student/
    │   │   ├── student.state.js
    │   │   └── student.selectors.js
    │   │
    │   ├── admissions/
    │   │   ├── admissions.state.js
    │   │   └── admissions.selectors.js
    │   │
    │   ├── applications/
    │   │   ├── applications.state.js
    │   │   └── applications.selectors.js
    │   │
    │   ├── documents/
    │   │   ├── documents.state.js
    │   │   └── documents.selectors.js
    │   │
    │   ├── notifications/
    │   │   ├── notifications.state.js
    │   │   └── notifications.selectors.js
    │   │
    │   ├── network/
    │   │   └── network.state.js
    │   │
    │   └── preferences/
    │       └── preferences.state.js
    │
    ├── services/
    ├── api-client.js
    └── config.js
```

This is a proposed organization. Modules should be introduced as their corresponding workflows are implemented.

## 6. State Ownership

Each state domain must have a clear owner.

| Domain | State owner | Authoritative source |
|—|—|—|
| Authentication | Auth state module | Backend |
| Student profile | Student state module | Backend |
| Programmes | Admissions/course state | Backend |
| Applications | Applications state | Backend |
| Documents | Documents state | Backend |
| Counselling | Counselling service/state | Backend |
| Notifications | Notifications state | Backend |
| Network connectivity | Network state module | Device/network |
| UI preferences | Preferences state | Local application settings |
| Form input | Form component/workflow | Current user interaction |

The backend is authoritative for all persisted student and admission records.

## 7. State Lifecycle

Recommended lifecycle:

```text
Application Launch
       |
       ▼
Initialize Configuration
       |
       ▼
Initialize Platform Services
       |
       ▼
Check Authentication Session
       |
       ├── Authenticated
       │       |
       │       ▼
       │   Load Student Profile
       │       |
       │       ▼
       │   Load Required Server State
       │       |
       │       ▼
       │   Dashboard
       │
       └── Unauthenticated
               |
               ▼
           Public Application
               |
               ▼
           Login / Registration
```

### Lifecycle rules

- Initialize configuration before API services.
- Do not fetch protected resources without an authenticated session.
- Clear private state when a session becomes invalid.
- Refresh server state when necessary.
- Avoid blocking the entire application on nonessential requests.
- Handle application resume and connectivity changes.

## 8. Authentication State

Authentication state should contain only the minimum information required by the UI and application workflow.

Recommended model:

```javascript
{
  status: ‘unauthenticated’,
  isAuthenticated: false,
  user: null,
  expiresAt: null,
  error: null
}
```

Recommended statuses:

```text
INITIALIZING
AUTHENTICATED
UNAUTHENTICATED
AUTHENTICATING
SESSION_EXPIRED
ERROR
```

### Authentication rules

- Credentials must not be stored in ordinary application state longer than necessary.
- Access tokens must not be exposed to UI components.
- Store credentials using an approved secure storage implementation.
- The backend must validate every protected request.
- Clear private application state after logout.
- Do not treat a locally stored user profile as proof of authentication.

## 9. Student Profile State

Recommended model:

```javascript
{
  status: ‘idle’,
  profile: null,
  lastUpdatedAt: null,
  error: null
}
```

Profile information may include:

- Student identifier.
- Display name.
- Contact information.
- Academic qualification summary.
- Preferred language.
- Profile completion information.

Do not store identity documents, passwords or unnecessary sensitive information in general-purpose state.

## 10. Admissions State

Admissions state manages programme discovery and preliminary eligibility workflows.

Recommended model:

```javascript
{
  status: ‘idle’,
  programmes: [],
  selectedProgrammeId: null,
  eligibilityAssessment: null,
  filters: {
    category: null,
    level: null,
    state: null,
    search: ‘’
  },
  pagination: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0
  },
  error: null
}
```

### Rules

- Programme information comes from the backend or an approved content source.
- Filters should be separated from returned server records.
- Eligibility assessments must include the academic session.
- Preliminary eligibility results must not be represented as official admission approval.
- Clear stale results when the selected programme or session changes.

## 11. Application State

Applications represent sensitive, server-owned student records.

Recommended model:

```javascript
{
  status: ‘idle’,
  items: [],
  selectedApplicationId: null,
  selectedApplication: null,
  pagination: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0
  },
  error: null
}
```

### Application states

```text
IDLE
LOADING
READY
SUBMITTING
ERROR
```

Application business statuses must be maintained separately:

```text
DRAFT
SUBMITTED
UNDER_REVIEW
DOCUMENTS_REQUIRED
VERIFICATION_PENDING
ELIGIBLE
INELIGIBLE
SHORTLISTED
OFFERED
ADMITTED
REJECTED
WITHDRAWN
CANCELLED
```

The backend defines the authoritative statuses and valid transitions.

### Important rules

- Never locally change an application to `SUBMITTED` before backend confirmation.
- Prevent duplicate submissions.
- Handle uncertain submission outcomes by retrieving the server status.
- Refresh application details after successful updates.
- Clear application data when the authenticated user changes.

## 12. Form State

Forms should use local workflow state wherever possible.

Example:

```javascript
{
  values: {},
  errors: {},
  touched: {},
  isDirty: false,
  isValid: false,
  isSubmitting: false,
  submitError: null
}
```

### Form requirements

- Validate input before submission.
- Validate again on the backend.
- Preserve user input after recoverable errors.
- Prevent duplicate submission.
- Distinguish field errors from server errors.
- Avoid storing sensitive form information indefinitely.
- Clear form data after successful submission where appropriate.

Draft persistence should be introduced only with an approved storage and privacy design.

## 13. Document State

Document state should contain metadata and workflow status, not document contents.

Recommended model:

```javascript
{
  status: ‘idle’,
  documents: [],
  activeUpload: null,
  uploadProgress: 0,
  error: null
}
```

Example document metadata:

```javascript
{
  documentId: ‘DOC-TEST-001’,
  documentType: ‘CLASS_10_MARKSHEET’,
  status: ‘UPLOADED’,
  uploadedAt: ‘2026-12-18T10:00:00.000Z’
}
```

### Security requirements

- Do not store private document contents in general application state.
- Do not store permanent public document URLs.
- Verify document ownership through the backend.
- Keep upload progress separate from server verification status.
- Clear local file references after workflow completion.
- Do not expose private document metadata to unauthorized screens.

## 14. Notifications State

Recommended model:

```javascript
{
  status: ‘idle’,
  items: [],
  unreadCount: 0,
  lastFetchedAt: null,
  error: null
}
```

Rules:

- Notifications must be scoped to the authenticated user.
- The backend determines notification ownership.
- Mark-as-read operations must be confirmed by the backend.
- Avoid sensitive personal data in push notification payloads.
- Refresh notification counts after relevant operations.

## 15. Network State

Network state should describe device connectivity.

Recommended model:

```javascript
{
  status: ‘unknown’,
  isOnline: false,
  connectionType: ‘unknown’,
  lastChangedAt: null
}
```

Recommended statuses:

```text
UNKNOWN
ONLINE
OFFLINE
```

Network connectivity is not equivalent to API availability.

The application should handle:

- Network changes.
- Request timeouts.
- API outages.
- DNS failures.
- Server errors.
- Request cancellation.

The existing network helper is:

```text
src/network.js
```

## 16. Preferences State

Preferences are suitable for limited local persistence.

Examples:

```javascript
{
  language: ‘en’,
  appearance: ‘system’,
  notificationsEnabled: true,
  accessibility: {
    reducedMotion: false
  }
}
```

Preferences must not contain authentication credentials or private admission records.

Changes affecting notifications, analytics or optional data collection must respect user consent.

## 17. Server State and Cache Management

Server state should be treated as a temporary representation of backend records.

### Recommended cache metadata

```javascript
{
  fetchedAt: null,
  staleAt: null,
  isLoading: false,
  error: null
}
```

### Cache rules

- Cache only data that is appropriate for its sensitivity.
- Define expiration policies.
- Invalidate records after successful mutations.
- Refresh stale data.
- Avoid duplicating the same server record across unrelated stores.
- Do not assume cached application status is current.
- Do not cache private documents in public storage.

Public programme and course information may be cached after an explicit cache policy is implemented.

Private student data requires stronger storage, expiration and deletion controls.

## 18. State Transitions

State transitions must be explicit and predictable.

Example:

```text
IDLE
  |
  ▼
LOADING
  |
  ├── Success ──> READY
  |
  └── Failure ──> ERROR
                     |
                     ▼
                   RETRY
                     |
                     ▼
                   LOADING
```

For application submission:

```text
DRAFT
  |
  ▼
SUBMITTING
  |
  ├── Backend confirms success
  │          |
  │          ▼
  │       SUBMITTED
  │
  ├── Validation failure
  │          |
  │          ▼
  │         DRAFT
  │
  └── Network outcome uncertain
             |
             ▼
      FETCH SERVER STATUS
```

Never assume a network timeout means a state-changing backend operation failed.

## 19. State Synchronization

State synchronization must respect backend authority.

Recommended process:

1. Perform a user action.
2. Validate local input.
3. Send the operation through the domain service.
4. Receive and validate the backend response.
5. Update application state.
6. Invalidate stale cached records.
7. Refresh dependent views when required.

Do not optimistically update sensitive or irreversible operations unless rollback and reconciliation are explicitly designed.

## 20. Logout and User Switching

On logout or account switching:

- Clear authentication state.
- Clear private student profile data.
- Clear application records.
- Clear document metadata.
- Clear private notification records.
- Cancel user-specific pending requests.
- Remove temporary sensitive files.
- Clear user-specific cache entries.
- Revoke the session through the backend where supported.

Public content and non-sensitive application preferences may remain if the retention policy permits.

## 21. Error State Management

Use a consistent error model:

```javascript
{
  code: ‘NETWORK_ERROR’,
  message: ‘Unable to connect. Please try again.’,
  retryable: true,
  requestId: null
}
```

Recommended error categories:

```text
NETWORK_ERROR
REQUEST_TIMEOUT
REQUEST_ABORTED
AUTHENTICATION_REQUIRED
ACCESS_DENIED
VALIDATION_ERROR
RESOURCE_NOT_FOUND
RESOURCE_CONFLICT
UPLOAD_FAILED
SERVER_ERROR
UNKNOWN_ERROR
```

Do not expose internal backend messages directly to users.

## 22. Concurrency and Race Conditions

Asynchronous state updates must be protected against stale responses.

Recommended techniques:

- Abort obsolete requests.
- Track request identifiers.
- Ignore responses from previous user sessions.
- Prevent duplicate submissions.
- Serialize conflicting mutations.
- Use server versioning or conflict detection where supported.
- Avoid updating state after a component or workflow is no longer active.

Example request tracking:

```javascript
{
  requestId: ‘REQ-TEST-001’,
  startedAt: ‘2026-12-18T10:00:00.000Z’,
  status: ‘pending’
}
```

Request identifiers are diagnostic metadata, not authentication credentials.

## 23. Persistence Strategy

| Data | Persistence recommendation |
|—|—|
| Authentication tokens | Native secure storage |
| Student profile | Fetch from backend |
| Application records | Backend authoritative |
| Private documents | Protected backend storage |
| Public course content | Optional cache |
| UI preferences | Local preference storage |
| Temporary form input | Memory by default |
| Sensitive drafts | Protected storage only after review |
| Notification history | Backend authoritative |

Do not introduce a general-purpose persistent state store for sensitive records without a privacy and security review.

## 24. Testing Requirements

State management tests should verify:

### Authentication

- [ ] Initial state.
- [ ] Successful authentication.
- [ ] Failed authentication.
- [ ] Session expiration.
- [ ] Logout cleanup.
- [ ] Account switching.

### Admissions

- [ ] Programme loading.
- [ ] Filter changes.
- [ ] Eligibility assessment.
- [ ] Stale result handling.
- [ ] Pagination.

### Applications

- [ ] Initial application state.
- [ ] Application retrieval.
- [ ] Draft updates.
- [ ] Submission success.
- [ ] Submission failure.
- [ ] Timeout reconciliation.
- [ ] Unauthorized state cleanup.

### Documents

- [ ] Upload progress.
- [ ] Upload failure.
- [ ] Verification status.
- [ ] Document removal.
- [ ] Private metadata cleanup.

### Network and UI

- [ ] Online transition.
- [ ] Offline transition.
- [ ] Retry behavior.
- [ ] Loading state.
- [ ] Error state.
- [ ] Stale response protection.

## 25. Implementation Standards

All state modules should:

- Export clearly named actions and selectors.
- Use immutable updates.
- Avoid hidden global mutations.
- Validate incoming data.
- Separate domain state from presentation state.
- Document persistence behavior.
- Define error behavior.
- Include automated tests.
- Avoid unnecessary dependencies.

A state management library may be introduced when the application’s UI framework and complexity justify it.

Do not introduce Redux, Zustand, Pinia or another library solely because it appears in this architecture document.

## 26. Implementation Status

| Capability | Status |
|—|—|
| State architecture | Defined |
| Authentication state module | Requires implementation |
| Student state module | Requires implementation |
| Admissions state module | Requires implementation |
| Applications state module | Requires implementation |
| Document state module | Requires implementation |
| Notifications state module | Requires implementation |
| Network state module | Requires integration |
| Preferences state module | Requires implementation |
| Persistent state strategy | Defined at design level |
| Secure storage | Requires native integration |
| State synchronization | Requires implementation |
| State unit tests | Requires implementation |

## 27. Maintenance

Update this document when:

- A new state domain is introduced.
- A state management library is adopted.
- Authentication architecture changes.
- Local persistence behavior changes.
- Offline functionality is enabled.
- API response models change.
- Sensitive information handling changes.

All state management changes involving authentication, student records or private documents must receive security review.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile State Management Architecture  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Status:** Architecture specification
