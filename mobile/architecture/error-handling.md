# MedOrbits Global — Mobile Error Handling Architecture

**Document ID:** MO-MOBILE-ARCH-004  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Status:** Architecture specification

—

## 1. Purpose

This document defines a consistent error-handling strategy for the MedOrbits Global mobile application.

It establishes how errors are detected, classified, normalized, reported, presented to users and investigated.

The architecture covers:

- Application errors.
- API and HTTP errors.
- Authentication errors.
- Authorization errors.
- Validation errors.
- Network failures.
- Timeout errors.
- File upload and download errors.
- Native plugin errors.
- Navigation errors.
- Storage errors.
- Application lifecycle errors.
- Unexpected runtime exceptions.

The objective is to provide predictable recovery behavior without exposing sensitive information.

## 2. Error Handling Principles

1. Handle errors at the appropriate application layer.
2. Normalize errors into a consistent structure.
3. Display understandable messages to users.
4. Preserve technical details for authorized diagnostics.
5. Never expose stack traces in production UI.
6. Never log passwords, tokens or private documents.
7. Avoid retrying unsafe operations automatically.
8. Distinguish recoverable errors from fatal errors.
9. Preserve user input where safe.
10. Ensure failed operations never appear successful.
11. Use backend error codes consistently.
12. Provide correlation identifiers for troubleshooting where available.

## 3. Error Handling Architecture

```text
┌─────────────────────────────────────────────┐
│             PRESENTATION LAYER              │
│                                             │
│ Error Messages | Retry UI | Empty States    │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│             APPLICATION LAYER               │
│                                             │
│ Workflow Recovery | Form Recovery           │
│ Authentication Recovery | Navigation       │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│              ERROR HANDLING LAYER            │
│                                             │
│ Error Classification | Normalization        │
│ Mapping | Redaction | Recovery Policy       │
└──────────────┬──────────────────┬───────────┘
               │                  │
               ▼                  ▼
┌──────────────────────┐  ┌───────────────────┐
│ INFRASTRUCTURE       │  │ DOMAIN SERVICES   │
│                      │  │                   │
│ API Client           │  │ Admissions        │
│ Network              │  │ Applications      │
│ Storage              │  │ Documents         │
│ Native Plugins       │  │ Careers           │
└──────────────┬───────┘  └─────────┬─────────┘
               │                    │
               └─────────┬──────────┘
                         ▼
                 SAFE DIAGNOSTICS
```

## 4. Error Classification

### 4.1 Application Errors

Errors caused by application logic or unexpected runtime behavior.

Examples:

- Invalid application state.
- Missing required configuration.
- Unexpected navigation state.
- Failed module initialization.
- Unhandled promise rejection.

### 4.2 API Errors

Errors returned by the backend or encountered during HTTP communication.

Examples:

- HTTP 400 — Bad Request.
- HTTP 401 — Unauthorized.
- HTTP 403 — Forbidden.
- HTTP 404 — Not Found.
- HTTP 409 — Conflict.
- HTTP 422 — Unprocessable Entity.
- HTTP 429 — Too Many Requests.
- HTTP 500 — Internal Server Error.
- HTTP 502 — Bad Gateway.
- HTTP 503 — Service Unavailable.
- HTTP 504 — Gateway Timeout.

### 4.3 Network Errors

Examples:

- Device offline.
- DNS resolution failure.
- Connection refused.
- Connection reset.
- TLS failure.
- Request timeout.
- Interrupted connection.

### 4.4 Authentication Errors

Examples:

- Invalid credentials.
- Expired access token.
- Revoked session.
- Invalid refresh token.
- Authentication provider unavailable.

### 4.5 Authorization Errors

Examples:

- Insufficient permissions.
- Access to another student’s record.
- Unauthorized document access.
- Restricted administrative operation.

### 4.6 Validation Errors

Examples:

- Missing required fields.
- Invalid email address.
- Invalid mobile number.
- Unsupported document type.
- File exceeds permitted size.
- Invalid admission form data.

### 4.7 Native Platform Errors

Examples:

- Secure storage unavailable.
- Camera permission denied.
- File picker failure.
- Native plugin initialization failure.
- Notification registration failure.
- Native lifecycle event failure.

## 5. Standard Error Structure

Application errors should use a normalized structure.

Recommended representation:

```json
{
  “name”: “AppError”,
  “code”: “NETWORK_TIMEOUT”,
  “message”: “The request timed out.”,
  “userMessage”: “The service is taking too long to respond. Please try again.”,
  “status”: 0,
  “category”: “NETWORK”,
  “retryable”: true,
  “requestId”: null,
  “details”: null,
  “timestamp”: “2026-12-18T00:00:00.000Z”
}
```

This is an illustrative internal error representation, not a required backend response format.

### Field definitions

| Field | Purpose |
|—|—|
| name | Error class name |
| code | Stable application error code |
| message | Technical summary |
| userMessage | Safe message for the interface |
| status | HTTP status, if available |
| category | Error classification |
| retryable | Recovery recommendation |
| requestId | Backend correlation identifier |
| details | Sanitized diagnostic details |
| timestamp | Error occurrence time |

Never expose internal stack traces, database details or sensitive response bodies through `userMessage`.

## 6. Error Code Registry

Use stable, machine-readable error codes.

### 6.1 General

| Code | Meaning |
|—|—|
| APP_UNKNOWN | Unexpected application error |
| APP_INITIALIZATION_FAILED | Application initialization failed |
| APP_INVALID_STATE | Invalid application state |
| APP_CONFIGURATION_INVALID | Invalid configuration |
| APP_OPERATION_CANCELLED | Operation cancelled |

### 6.2 Network

| Code | Meaning |
|—|—|
| NETWORK_OFFLINE | Device has no network connection |
| NETWORK_TIMEOUT | Request timed out |
| NETWORK_CONNECTION_FAILED | Connection could not be established |
| NETWORK_DNS_FAILED | DNS resolution failed |
| NETWORK_TLS_FAILED | Secure connection failed |
| NETWORK_REQUEST_ABORTED | Request was cancelled |

### 6.3 Authentication

| Code | Meaning |
|—|—|
| AUTH_INVALID_CREDENTIALS | Login credentials are invalid |
| AUTH_SESSION_EXPIRED | Session expired |
| AUTH_SESSION_REVOKED | Session revoked |
| AUTH_TOKEN_INVALID | Invalid authentication token |
| AUTH_REFRESH_FAILED | Session renewal failed |
| AUTH_REQUIRED | Authentication is required |

### 6.4 Authorization

| Code | Meaning |
|—|—|
| ACCESS_FORBIDDEN | Access denied |
| ACCESS_RESOURCE_NOT_OWNED | Resource ownership verification failed |
| ACCESS_PERMISSION_REQUIRED | Required permission missing |

### 6.5 Validation

| Code | Meaning |
|—|—|
| VALIDATION_FAILED | Input validation failed |
| VALIDATION_REQUIRED_FIELD | Required field missing |
| VALIDATION_INVALID_FORMAT | Invalid input format |
| VALIDATION_FILE_TYPE | Unsupported file type |
| VALIDATION_FILE_SIZE | File exceeds permitted size |

### 6.6 Documents

| Code | Meaning |
|—|—|
| DOCUMENT_UPLOAD_FAILED | Upload failed |
| DOCUMENT_DOWNLOAD_FAILED | Download failed |
| DOCUMENT_NOT_FOUND | Document not found |
| DOCUMENT_REJECTED | Document rejected |
| DOCUMENT_PROCESSING_FAILED | Document processing failed |

### 6.7 Server

| Code | Meaning |
|—|—|
| SERVER_INTERNAL_ERROR | Unexpected backend failure |
| SERVER_UNAVAILABLE | Backend unavailable |
| SERVER_RATE_LIMITED | Request rate limit exceeded |
| SERVER_INVALID_RESPONSE | Unexpected backend response |

The backend and mobile application should share a documented error-code registry. Codes must not be assumed to exist on the backend until confirmed.

## 7. HTTP Status Mapping

| HTTP status | Category | Recommended behavior |
|—|—|—|
| 400 | Validation/request | Explain invalid request |
| 401 | Authentication | Reauthenticate when appropriate |
| 403 | Authorization | Show access denied |
| 404 | Resource | Show unavailable resource |
| 409 | Conflict | Refresh state or resolve conflict |
| 413 | Upload | Explain file size restriction |
| 415 | Upload | Explain unsupported format |
| 422 | Validation | Display field-level errors |
| 429 | Rate limit | Respect retry guidance |
| 500 | Server | Show generic failure |
| 502 | Server | Allow controlled retry |
| 503 | Availability | Show temporary unavailability |
| 504 | Timeout | Offer safe retry |

Do not automatically convert every HTTP 401 into a logout. Handle token renewal and session revocation according to the backend authentication contract.

## 8. Error Handling by Application Layer

### 8.1 Presentation Layer

Responsibilities:

- Display understandable error messages.
- Highlight invalid form fields.
- Show loading and retry states.
- Preserve safe form input.
- Prevent duplicate submissions.
- Provide accessible announcements.
- Avoid exposing technical details.

### 8.2 Application Layer

Responsibilities:

- Coordinate recovery workflows.
- Restore safe navigation state.
- Handle session expiration.
- Manage retry decisions.
- Prevent duplicate operations.
- Recover or discard temporary form state safely.

### 8.3 Domain Layer

Responsibilities:

- Translate backend errors into domain-specific outcomes.
- Apply feature-specific recovery behavior.
- Validate business workflow state.
- Preserve consistent domain semantics.

### 8.4 Infrastructure Layer

Responsibilities:

- Detect transport failures.
- Normalize HTTP errors.
- Enforce timeouts.
- Handle cancellation.
- Redact diagnostic information.
- Preserve request correlation identifiers.

## 9. API Client Error Handling

The centralized API client is:

```text
src/api-client.js
```

It provides:

- `ApiError`.
- `createApiClient()`.
- HTTP request methods.
- Timeout handling.
- Response parsing.
- Network error normalization.

Recommended usage:

```javascript
import { apiClient, ApiError } from ‘./api-client.js’;

export async function loadCourses() {
  try {
    return await apiClient.get(‘/courses’);
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) {
        throw error;
      }

      if (error.status === 429) {
        throw error;
      }
    }

    throw error;
  }
}
```

The example deliberately leaves session recovery and retry decisions to the application or authentication layer.

### API error requirements

- Parse backend errors safely.
- Preserve HTTP status.
- Preserve stable error codes.
- Capture request IDs where provided.
- Do not log full request or response bodies.
- Do not expose authorization headers.
- Handle malformed JSON responses.
- Distinguish aborted requests from timeouts.

## 10. Retry Strategy

Retries must be controlled and operation-aware.

### 10.1 Retryable Operations

Potentially retryable operations:

- GET requests.
- HEAD requests.
- Safe metadata retrieval.
- Idempotent requests with a supported idempotency mechanism.

### 10.2 Operations Requiring Special Handling

Do not automatically retry:

- Application submissions.
- Payment operations.
- Document uploads.
- Account creation.
- Enquiry submissions.
- Withdrawals.
- Any operation that may create duplicate records.

These operations require backend-supported idempotency or an explicit operation-status check.

### 10.3 Suggested Retry Policy

| Attempt | Delay |
|—|—|
| First retry | 1 second |
| Second retry | 2 seconds |
| Third retry | 4 seconds |

Use exponential backoff with random jitter, a maximum retry count and a total time budget.

Respect the backend’s `Retry-After` response header when available.

Do not retry indefinitely.

## 11. Network Error Recovery

### Offline

When the device is offline:

- Show an offline indicator.
- Avoid unnecessary API requests.
- Preserve safe user input.
- Explain that server-side submission has not been confirmed.
- Allow retry when connectivity returns.

### Timeout

When a request times out:

- Stop the request.
- Display a clear message.
- Preserve safe form input.
- Check operation status before repeating non-idempotent actions.

### Connection Failure

When the backend cannot be reached:

- Display a temporary service error.
- Avoid exposing infrastructure details.
- Offer retry where safe.
- Record a sanitized diagnostic event.

## 12. Authentication Error Recovery

Recommended flow:

```text
Authenticated Request
        |
        ▼
Receive Authentication Error
        |
        ▼
Check Session State
        |
        ├── Refresh Supported
        │       |
        │       ▼
        │   Refresh Session
        │       |
        │       ▼
        │   Retry Once if Safe
        │
        └── Refresh Not Supported
                |
                ▼
          Clear Session
                |
                ▼
          Redirect to Login
```

Requirements:

- Refresh only when the backend supports it.
- Prevent simultaneous refresh storms.
- Do not retry indefinitely.
- Clear credentials after confirmed session invalidation.
- Preserve only safe internal navigation destinations.
- Never reveal tokens in errors.

## 13. Form Validation Errors

Forms should provide field-specific feedback.

Example:

```json
{
  “code”: “VALIDATION_FAILED”,
  “errors”: {
    “email”: “Enter a valid email address.”,
    “mobile”: “Enter a valid mobile number.”,
    “course”: “Select a course.”
  }
}
```

Recommended behavior:

- Show errors beside relevant fields.
- Preserve valid input.
- Highlight invalid fields.
- Move focus to the first invalid field when appropriate.
- Provide screen-reader announcements.
- Avoid clearing the entire form after validation failure.

Client-side validation improves usability but does not replace backend validation.

## 14. Document Upload and Download Errors

### Upload failures

Handle:

- File picker cancellation.
- Unsupported file type.
- Excessive file size.
- Network interruption.
- Authentication failure.
- Backend validation failure.
- Storage failure.
- Duplicate upload conflict.

### Download failures

Handle:

- Expired download authorization.
- Missing document.
- Access denied.
- Interrupted download.
- Insufficient device storage.
- File integrity failure.

### Recovery requirements

- Preserve original files when safe.
- Do not claim successful upload without backend confirmation.
- Do not expose permanent private file URLs.
- Clean up incomplete temporary files.
- Verify document status before retrying.

## 15. Native Plugin Errors

Native operations may fail independently of the web application.

Examples:

| Capability | Possible error | Recovery |
|—|—|—|
| Secure storage | Storage unavailable | Block sensitive session persistence |
| Camera | Permission denied | Explain permission requirement |
| File picker | Selection cancelled | Return without treating as failure |
| Browser | Cannot open URL | Show safe fallback |
| Notifications | Registration failed | Keep in-app notifications available |
| Network | Plugin unavailable | Use supported browser fallback |

Native plugin failures must not silently bypass security controls.

## 16. Global Error Boundaries

The application should implement appropriate error handling for:

- Component rendering failures.
- Unhandled promise rejections.
- Unexpected JavaScript exceptions.
- Native plugin failures.
- Application startup failures.

Global handlers are a last-resort diagnostic mechanism. They must not replace local error handling.

Fatal errors should produce a safe recovery screen rather than an unresponsive interface.

## 17. User-Facing Error Messages

Messages should be concise, actionable and non-technical.

| Internal condition | Suggested message |
|—|—|
| Offline | You’re offline. Check your internet connection. |
| Timeout | The request took too long. Please try again. |
| Authentication required | Please sign in to continue. |
| Access denied | You don’t have permission to access this information. |
| Resource unavailable | This information is currently unavailable. |
| Validation failed | Please review the highlighted fields. |
| Upload failed | Your document could not be uploaded. Please try again. |
| Server unavailable | The service is temporarily unavailable. |
| Unexpected error | Something went wrong. Please try again later. |

Do not show database errors, internal hostnames, stack traces or raw server exceptions.

## 18. Error Logging and Monitoring

### 18.1 Permitted Diagnostic Fields

- Error code.
- Error category.
- Application version.
- Platform and OS version.
- Timestamp.
- Request correlation ID.
- Sanitized HTTP status.
- Non-sensitive operation name.
- Retry count.
- Network state.

### 18.2 Prohibited Diagnostic Data

Never log:

- Passwords.
- Access tokens.
- Refresh tokens.
- Authorization headers.
- Full identity numbers.
- Student documents.
- Payment credentials.
- Private application content.
- Full sensitive request bodies.
- Private response payloads.

### 18.3 Monitoring Events

Recommended event names:

```text
app_error
api_error
network_error
authentication_error
authorization_error
validation_error
document_upload_error
document_download_error
native_plugin_error
navigation_error
```

Use normalized error codes rather than raw exception messages as event identifiers.

## 19. Error Correlation

Where supported, the backend should provide a request or correlation ID.

Recommended flow:

```text
Mobile Request
      |
      ▼
Request Correlation ID
      |
      ▼
Backend Processing
      |
      ▼
Error Response
      |
      ▼
Correlation ID Captured
      |
      ▼
Sanitized Diagnostic Event
```

The user may provide a support reference without exposing private technical details.

Do not generate a correlation ID and represent it as a backend request ID unless the distinction is explicit.

## 20. Accessibility Requirements

Error presentation must be accessible.

Requirements:

- Use clear text.
- Associate validation errors with their fields.
- Announce important errors to screen readers.
- Do not rely on color alone.
- Maintain logical focus order.
- Provide keyboard access to recovery actions.
- Avoid rapidly disappearing messages.
- Support text scaling.
- Provide sufficient contrast.

Critical errors should remain visible until resolved or explicitly dismissed.

## 21. Security Requirements

- Sanitize backend error messages before display.
- Redact sensitive values.
- Avoid logging exception objects without inspection.
- Do not reveal internal service topology.
- Do not expose stack traces in production.
- Do not trust client-side error codes for authorization.
- Prevent open redirects during recovery.
- Do not automatically repeat financial operations.
- Preserve backend authorization boundaries.

## 22. Testing Requirements

### Unit tests

- Error normalization.
- Error classification.
- HTTP status mapping.
- User message mapping.
- Retry policy.
- Timeout handling.
- Request cancellation.
- Diagnostic redaction.

### Integration tests

- API error responses.
- Malformed backend responses.
- Authentication expiration.
- Backend rate limiting.
- Upload failure.
- Download failure.
- Native plugin errors.
- Storage errors.

### End-to-end tests

- Login failure.
- Expired session.
- Admission form validation.
- Application submission failure.
- Document upload interruption.
- Offline recovery.
- Service unavailable.
- Account switching.

### Security tests

- Sensitive error disclosure.
- Stack trace exposure.
- Token logging.
- Open redirect.
- Unauthorized resource access.
- Duplicate submission.
- Error message injection.

## 23. Recommended Error Handling Modules

```text
src/
├── errors/
│   ├── app-error.js
│   ├── error-codes.js
│   ├── error-mapper.js
│   ├── error-messages.js
│   ├── error-reporter.js
│   ├── error-sanitizer.js
│   └── retry-policy.js
│
├── services/
│   └── error-handling.service.js
│
└── api-client.js
```

These are recommended modules. They should be introduced incrementally and must not duplicate existing API client responsibilities.

## 24. Implementation Roadmap

### Phase 1 — Foundation

- Establish standard error codes.
- Define normalized error structure.
- Align API error behavior.
- Define safe user messages.
- Add unit tests.

### Phase 2 — API Integration

- Map backend error responses.
- Capture correlation identifiers.
- Improve timeout handling.
- Add safe retry behavior.
- Handle malformed responses.

### Phase 3 — Application Recovery

- Implement authentication recovery.
- Add form recovery.
- Add upload and download recovery.
- Add accessible error presentation.

### Phase 4 — Diagnostics

- Implement redaction.
- Add approved monitoring integration.
- Add error correlation.
- Define incident escalation procedures.

### Phase 5 — Quality Assurance

- Run failure-path tests.
- Perform security testing.
- Test Android and iOS behavior.
- Verify production logging.
- Approve release readiness.

## 25. Error Handling Checklist

### Architecture

- [ ] Standard error model defined.
- [ ] Error code registry approved.
- [ ] API and domain error mapping defined.
- [ ] Recovery policies documented.

### Application

- [ ] User-friendly error messages implemented.
- [ ] Form input preservation verified.
- [ ] Authentication recovery implemented.
- [ ] Retry behavior controlled.
- [ ] Duplicate submissions prevented.

### Security

- [ ] Sensitive values redacted.
- [ ] Stack traces hidden in production.
- [ ] Authorization failures handled correctly.
- [ ] Open redirects prevented.
- [ ] Upload and download errors secured.

### Diagnostics

- [ ] Correlation identifiers supported.
- [ ] Error events normalized.
- [ ] Logging policy reviewed.
- [ ] Monitoring access restricted.

### Testing

- [ ] Unit tests passed.
- [ ] API failure tests passed.
- [ ] Native failure tests passed.
- [ ] Accessibility checks completed.
- [ ] Security review completed.

## 26. Current Implementation Status

| Capability | Status |
|—|—|
| Centralized API client | Source module defined |
| ApiError class | Defined in API client |
| HTTP status handling | Basic support defined |
| Timeout handling | Defined in API client |
| Error code registry | Proposed |
| Domain error mapping | Pending |
| User message mapping | Pending |
| Retry policy | Pending |
| Error reporting | Pending |
| Diagnostic redaction | Requires verification |
| Global error handling | Pending |
| Accessible error components | Pending |
| Native error recovery | Pending |

## 27. Governance

Any new error-handling implementation must:

1. Use stable error codes.
2. Preserve technical context without exposing sensitive information.
3. Provide actionable recovery behavior.
4. Avoid unsafe automatic retries.
5. Maintain consistent API contracts.
6. Include failure-path tests.
7. Follow accessibility requirements.
8. Follow privacy and logging policies.
9. Document backend dependencies.
10. Receive security review for sensitive workflows.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Error Handling Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
