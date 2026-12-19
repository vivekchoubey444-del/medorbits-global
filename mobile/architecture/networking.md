# MedOrbits Global — Mobile Networking Architecture

**Document ID:** MO-MOBILE-ARCH-008  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Architecture:** Secure API and Network Communication  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the networking architecture for the MedOrbits Global mobile application.

It establishes how the application communicates with backend APIs, monitors network connectivity, transfers documents, handles failures and protects data during transmission.

The architecture covers:

- HTTP and HTTPS communication.
- Centralized API client.
- Authentication headers.
- Request and response processing.
- Network connectivity monitoring.
- Request timeouts.
- Retry policies.
- File uploads and downloads.
- API error handling.
- Request cancellation.
- Network security.
- Performance monitoring.
- Offline behavior.

## 2. Architecture Objectives

1. Centralize all backend communication.
2. Enforce HTTPS for production.
3. Standardize API requests and responses.
4. Protect authentication credentials.
5. Handle network failures consistently.
6. Prevent duplicate operations.
7. Support secure document transfers.
8. Minimize unnecessary network requests.
9. Support Android and iOS networking behavior.
10. Provide privacy-aware diagnostics.
11. Keep backend business logic authoritative.
12. Maintain reliable application workflows.

## 3. Networking Architecture

```text
┌─────────────────────────────────────────────┐
│             PRESENTATION LAYER              │
│                                             │
│ Dashboard | Admissions | Documents | Careers│
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│             APPLICATION SERVICES            │
│                                             │
│ Auth | Admissions | Applications | Profile  │
│ Documents | Notifications | Support          │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│               NETWORKING CORE                │
│                                             │
│ API Client | Request Builder                 │
│ Authentication | Response Parser             │
│ Timeout | Retry | Error Normalization        │
│ Upload | Download | Cancellation             │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│                 HTTPS TRANSPORT              │
│                                             │
│ TLS | Certificate Validation | DNS          │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│                MEDORBITS BACKEND              │
│                                             │
│ API Gateway | Middleware | Routes             │
│ Controllers | Services | Repositories        │
│ Database | Protected File Storage            │
└─────────────────────────────────────────────┘
```

## 4. Networking Principles

- Use a centralized API client.
- Use HTTPS for production communication.
- Validate server certificates.
- Avoid hardcoded secrets.
- Keep authentication tokens in native secure storage.
- Apply request timeouts.
- Handle cancellation.
- Validate API response structures.
- Use controlled retries.
- Avoid duplicate submissions.
- Protect sensitive request and response data.
- Keep business logic on the backend.

## 5. API Base URL

Production API:

```text
https://medorbits.in/api
```

Recommended environment separation:

| Environment | API endpoint |
|—|—|
| Development | Development API endpoint |
| Staging | Staging API endpoint |
| Production | `https://medorbits.in/api` |
| Automated testing | Isolated test API endpoint |

Development and staging URLs must be explicitly configured and verified.

Do not silently fall back from a failed production endpoint to an untrusted server.

## 6. Existing Networking Modules

The current source foundation includes:

```text
mobile/src/
├── api-client.js
├── config.js
├── network.js
├── mobile-bridge.js
└── external-navigation.js
```

### api-client.js

Responsibilities:

- HTTP requests.
- JSON serialization.
- Response parsing.
- Request timeouts.
- Request cancellation.
- HTTP error normalization.
- Custom headers.
- Query parameters.

### config.js

Responsibilities:

- Application configuration.
- API base URL.
- Environment selection.
- Request timeout settings.
- Feature configuration.
- Configuration validation.

### network.js

Responsibilities:

- Network connectivity detection.
- Online and offline status.
- Network information.
- Connectivity listeners.
- API connectivity checks.

These modules provide an initial foundation. Production integration and native-device testing remain necessary.

## 7. HTTP Client Architecture

All backend requests should pass through the centralized API client.

Recommended request flow:

```text
Feature Service
      |
      ▼
API Client
      |
      ▼
Request Validation
      |
      ▼
Authentication Header
      |
      ▼
HTTPS Request
      |
      ▼
Backend API
      |
      ▼
Response Parsing
      |
      ▼
Error Normalization
      |
      ▼
Feature Service
```

Do not create independent `fetch()` implementations inside every feature module.

Exceptions should be limited to documented cases such as third-party payment-provider integrations or approved external file transfers.

## 8. Request Standards

### HTTP Methods

| Method | Purpose |
|—|—|
| GET | Retrieve information |
| POST | Create or initiate an operation |
| PUT | Replace a resource |
| PATCH | Partially update a resource |
| DELETE | Delete a resource where permitted |
| HEAD | Retrieve response metadata |

Use HTTP methods according to backend route definitions.

### Request headers

Recommended headers:

```http
Accept: application/json
Content-Type: application/json
Authorization: Bearer <ACCESS_TOKEN>
X-Request-ID: <REQUEST_ID>
```

The `Content-Type` header should not be manually set for `FormData` requests because the browser must generate the multipart boundary.

The request ID is a correlation identifier, not an authentication credential.

## 9. Authentication and Networking

Authentication must use backend-issued credentials.

Recommended flow:

```text
User Login
    |
    ▼
Backend Authentication
    |
    ▼
Credential Received
    |
    ▼
Native Secure Storage
    |
    ▼
API Request
    |
    ▼
Authorization Header
    |
    ▼
Backend Verification
    |
    ▼
Authorized Response
```

Requirements:

- Retrieve credentials from approved secure storage.
- Never hardcode tokens.
- Never store tokens in localStorage.
- Never place tokens in query parameters.
- Never log authorization headers.
- Handle session expiration.
- Handle revoked sessions.
- Refresh credentials only when supported by the backend.

## 10. API Response Architecture

Recommended response envelope:

```json
{
  “success”: true,
  “data”: {},
  “message”: “Request completed successfully.”,
  “requestId”: “REQUEST-EXAMPLE-001”
}
```

Recommended error envelope:

```json
{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_FAILED”,
    “message”: “The submitted information is invalid.”
  },
  “requestId”: “REQUEST-EXAMPLE-002”
}
```

These are proposed response contracts. The mobile application must follow the actual backend response format.

### Response handling requirements

- Validate response content types.
- Handle empty responses.
- Handle malformed JSON.
- Preserve HTTP status.
- Normalize error codes.
- Capture correlation identifiers.
- Avoid exposing raw backend exceptions.
- Handle unexpected response structures.

## 11. Request Timeouts

Every network request must have an explicit timeout policy.

Recommended initial values:

| Operation | Suggested timeout |
|—|—:|
| Standard API request | 15 seconds |
| Authentication | 20 seconds |
| Search | 15 seconds |
| Document upload | 60 seconds |
| Document download | 60 seconds |
| Large transfer | Based on file size and network conditions |

These are initial engineering defaults, not guaranteed service-level limits.

Timeout values should be configurable and reviewed using real performance measurements.

## 12. Request Cancellation

Requests should be cancelled when they are no longer required.

Examples:

- User leaves a search screen.
- User changes search terms.
- Screen is destroyed.
- A newer request replaces an older request.
- User explicitly cancels an operation.

Use `AbortController` where supported.

Do not interpret cancellation as a successful backend operation.

For non-idempotent requests, cancellation does not guarantee that the backend did not process the request.

## 13. Retry Architecture

Retries must be limited and operation-aware.

### Suitable retry candidates

- GET requests.
- HEAD requests.
- Safe metadata requests.
- Idempotent requests with backend support.

### Operations requiring special protection

- Admission submissions.
- Payment operations.
- Document uploads.
- Account creation.
- Enquiry creation.
- Application withdrawal.
- Other state-changing operations.

Do not automatically retry these operations without an appropriate idempotency mechanism or operation-status verification.

### Recommended retry policy

| Attempt | Delay |
|—|—:|
| Initial request | Immediate |
| First retry | 1 second |
| Second retry | 2 seconds |
| Third retry | 4 seconds |

Use exponential backoff, random jitter and a maximum total retry budget.

Respect the `Retry-After` header where applicable.

Do not retry indefinitely.

## 14. Network Connectivity Monitoring

The network helper should provide:

- Current connectivity status.
- Online and offline state.
- Connection type where supported.
- Connectivity change events.
- Optional backend reachability checks.

Important distinction:

**Internet connectivity does not guarantee backend availability.**

A device may report an active network connection while the MedOrbits API is unavailable.

The application should distinguish:

- Device offline.
- Internet unavailable.
- API unavailable.
- Request timeout.
- Authentication failure.
- Server failure.

## 15. Offline Networking Strategy

Offline mode remains disabled initially.

When the device is offline:

- Display a connectivity indicator.
- Avoid unnecessary API requests.
- Preserve safe user input.
- Allow users to retry when online.
- Do not claim that an operation was submitted.
- Revalidate data when connectivity returns.

Future offline functionality may support public content caching and approved non-sensitive drafts.

Sensitive applications and document uploads must not be queued without an approved secure synchronization architecture.

## 16. Document Upload Networking

Document transfers require special handling.

### Upload flow

```text
Document Selection
       |
       ▼
Client File Validation
       |
       ▼
Authentication
       |
       ▼
Multipart Upload
       |
       ▼
Backend Authorization
       |
       ▼
File Validation
       |
       ▼
Protected Storage
       |
       ▼
Backend Confirmation
```

### Upload requirements

- Validate file size.
- Validate allowed formats.
- Verify file content on the backend.
- Use HTTPS.
- Avoid logging document content.
- Support progress reporting.
- Handle cancellation.
- Prevent duplicate uploads.
- Verify backend confirmation.
- Clean up temporary files.

### Upload progress

The interface may display:

- Preparing.
- Uploading.
- Processing.
- Completed.
- Failed.
- Cancelled.

Do not show completion until the backend confirms successful processing or storage according to the API contract.

## 17. Document Download Networking

Downloads must be authorized by the backend.

Requirements:

- Verify user permissions.
- Use short-lived authorized download access.
- Avoid permanent public document links.
- Validate the returned file.
- Protect temporary local files.
- Handle interrupted transfers.
- Clean up incomplete files.
- Avoid storing private documents in public directories.

## 18. Network Security

### Transport security

- Enforce HTTPS in production.
- Require valid TLS certificates.
- Reject invalid certificates.
- Disable cleartext traffic.
- Do not bypass certificate validation.
- Review supported TLS configurations.
- Protect sensitive information in transit.

### Request security

- Validate outgoing parameters.
- Avoid sensitive query parameters.
- Use approved authentication headers.
- Avoid arbitrary external API destinations.
- Prevent credential leakage across origins.
- Apply appropriate rate limiting on the backend.

### Response security

- Validate response structures.
- Sanitize display content.
- Avoid executing server-provided scripts.
- Restrict HTML rendering.
- Protect private file responses.

## 19. Third-Party API Integrations

Third-party services may include:

- Payment providers.
- Push notification services.
- Analytics platforms.
- Crash monitoring.
- External educational data providers.

Integration requirements:

- Use approved domains.
- Review provider security.
- Document data sharing.
- Avoid sharing unnecessary student information.
- Store provider credentials on the backend.
- Validate callback authenticity.
- Document service availability dependencies.

## 20. API Domain Boundaries

Feature services should access only the APIs required for their responsibilities.

| Feature | API responsibility |
|—|—|
| Authentication | Login and session operations |
| Dashboard | Student overview |
| Education | Courses, colleges and universities |
| Admissions | Admission guidance and enquiries |
| Eligibility | Eligibility assessment requests |
| Applications | Application workflows |
| Documents | Upload and download workflows |
| Counselling | Counselling information and requests |
| Careers | Career information |
| Internships | Internship listings |
| Recruitment | Recruitment workflows |
| Notifications | Notification retrieval and updates |
| Payments | Payment initiation and verification |
| Support | Help and support requests |

The routes listed above are domain responsibilities, not confirmation that corresponding backend endpoints currently exist.

## 21. API Versioning

Use a documented API versioning strategy.

Possible approach:

```text
/api/v1/
/api/v2/
```

Requirements:

- Maintain backward compatibility where practical.
- Document breaking changes.
- Coordinate mobile and backend releases.
- Avoid silently changing response structures.
- Support a defined migration period.
- Keep deprecated endpoints documented.

Do not introduce version prefixes until they are supported by the actual backend.

## 22. Pagination and Large Responses

Large datasets should use server-side pagination.

Recommended response:

```json
{
  “data”: [],
  “pagination”: {
    “page”: 1,
    “limit”: 20,
    “total”: 100,
    “hasNextPage”: true
  }
}
```

Possible strategies:

- Offset pagination.
- Cursor pagination.
- Server-side filtering.
- Server-side sorting.

The backend should define the pagination contract.

The mobile application should avoid downloading large datasets unnecessarily.

## 23. Networking Performance

Performance requirements:

- Minimize redundant API requests.
- Use pagination.
- Cancel obsolete requests.
- Optimize image delivery.
- Compress appropriate payloads.
- Avoid excessive polling.
- Use caching only where approved.
- Monitor API response latency.
- Handle large file transfers efficiently.

Use real device measurements before defining performance service-level targets.

## 24. API Diagnostics and Logging

Recommended diagnostic information:

- Request correlation ID.
- HTTP status.
- Request duration.
- Error code.
- Application version.
- Platform version.
- Operation category.
- Network state.

Never log:

- Passwords.
- Access tokens.
- Refresh tokens.
- Authorization headers.
- Full identity numbers.
- Private documents.
- Payment credentials.
- Sensitive request bodies.
- Sensitive response bodies.

Production logs must follow the privacy and security architecture.

## 25. Networking Error Handling

| Error | Application behavior |
|—|—|
| Offline | Display offline status |
| Timeout | Offer controlled retry |
| HTTP 400 | Explain invalid request |
| HTTP 401 | Handle session recovery |
| HTTP 403 | Display access denied |
| HTTP 404 | Display unavailable resource |
| HTTP 409 | Refresh or resolve conflict |
| HTTP 422 | Show validation errors |
| HTTP 429 | Respect rate limits |
| HTTP 500 | Display generic server error |
| HTTP 502 | Allow controlled retry |
| HTTP 503 | Display temporary unavailability |
| HTTP 504 | Handle timeout recovery |
| TLS failure | Reject connection and report safely |

Detailed behavior is defined in:

```text
architecture/error-handling.md
```

## 26. Recommended Networking Configuration

```json
{
  “networking”: {
    “apiBaseUrl”: “https://medorbits.in/api”,
    “requireHttps”: true,
    “requestTimeoutMs”: 15000,
    “uploadTimeoutMs”: 60000,
    “downloadTimeoutMs”: 60000,
    “retry”: {
      “enabled”: true,
      “maxAttempts”: 3,
      “baseDelayMs”: 1000,
      “maxDelayMs”: 4000,
      “retrySafeMethodsOnly”: true,
      “respectRetryAfter”: true
    },
    “connectivity”: {
      “monitorEnabled”: true,
      “apiHealthCheckEnabled”: false
    },
    “offline”: {
      “enabled”: false,
      “queueRequests”: false,
      “cachePrivateData”: false
    },
    “diagnostics”: {
      “enabled”: true,
      “includeRequestBodies”: false,
      “includeResponseBodies”: false,
      “includeAuthorizationHeaders”: false
    }
  }
}
```

This is a proposed configuration example. It is not automatically loaded by the current application.

## 27. Testing Requirements

### Unit tests

- URL construction.
- Request headers.
- Query parameter encoding.
- JSON serialization.
- Response parsing.
- Error normalization.
- Timeout handling.
- Cancellation.
- Retry policy.
- Sensitive-data redaction.

### Integration tests

- Authentication requests.
- API connectivity.
- Session expiration.
- Pagination.
- Document uploads.
- Document downloads.
- Rate limiting.
- Malformed responses.
- Server failures.

### Security tests

- HTTP downgrade.
- Invalid TLS certificate.
- Credential leakage.
- Cross-origin authorization header leakage.
- Unauthorized API access.
- Malformed payloads.
- Request replay.
- Duplicate submission.
- Private document access.

### Device tests

- Android Wi-Fi.
- Android mobile data.
- iOS Wi-Fi.
- iOS mobile data.
- Network switching.
- Airplane mode.
- Interrupted uploads.
- Application backgrounding.
- Application restart during transfer.

## 28. Implementation Roadmap

### Phase 1 — Networking Foundation

- Standardize API client.
- Validate configuration.
- Confirm production API base URL.
- Establish request and response contracts.
- Add error normalization.

### Phase 2 — Authentication

- Integrate native secure storage.
- Implement authentication headers.
- Handle session expiration.
- Verify backend authorization.

### Phase 3 — Network Reliability

- Integrate connectivity monitoring.
- Implement request cancellation.
- Implement controlled retries.
- Add request correlation.

### Phase 4 — File Transfers

- Implement document upload.
- Implement protected downloads.
- Add progress reporting.
- Add temporary file cleanup.

### Phase 5 — Quality and Security

- Perform TLS testing.
- Verify cross-origin behavior.
- Run device-level tests.
- Review logging.
- Complete security assessment.

## 29. Networking Checklist

### Foundation

- [ ] Centralized API client used.
- [ ] Production API endpoint verified.
- [ ] HTTPS enforced.
- [ ] Request timeouts configured.
- [ ] Response contracts documented.

### Authentication

- [ ] Secure token storage integrated.
- [ ] Authorization headers protected.
- [ ] Session expiration handled.
- [ ] Backend authorization verified.

### Reliability

- [ ] Connectivity monitoring implemented.
- [ ] Request cancellation implemented.
- [ ] Retry policy implemented.
- [ ] Duplicate submissions prevented.
- [ ] Rate-limit handling implemented.

### Documents

- [ ] Upload validation implemented.
- [ ] Protected downloads implemented.
- [ ] Progress handling implemented.
- [ ] Temporary files cleaned up.

### Security

- [ ] TLS verification tested.
- [ ] No credential leakage.
- [ ] Sensitive logging disabled.
- [ ] External API destinations restricted.
- [ ] Security testing completed.

## 30. Current Implementation Status

| Capability | Status |
|—|—|
| Centralized API client | Source module defined |
| Production API base | Configured as proposed default |
| Request timeout | Basic support defined |
| Response parsing | Defined in API client |
| Error normalization | Basic support defined |
| Network detection | Source module defined |
| Native Network plugin | Not included in current dependencies |
| Secure token integration | Pending |
| Retry policy | Requires implementation |
| Request correlation | Requires backend alignment |
| Upload service | Pending |
| Download service | Pending |
| Offline queue | Disabled |
| TLS device testing | Pending |
| Network security testing | Pending |

## 31. Governance

All networking changes must:

1. Use the centralized API client.
2. Follow approved API contracts.
3. Enforce HTTPS in production.
4. Protect authentication credentials.
5. Use controlled timeouts and retries.
6. Prevent duplicate operations.
7. Protect private document transfers.
8. Follow error-handling policies.
9. Avoid sensitive diagnostic logging.
10. Include integration and security tests.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Networking Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
