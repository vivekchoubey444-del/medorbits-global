# MedOrbits Global — API Integration Guide

**Document ID:** MO-MOBILE-API-001  
**Application:** MedOrbits Global  
**Version:** 3.2.2  
**Platform:** Android / iOS  
**Framework:** Capacitor 7  
**Status:** Engineering Reference

—

## 1. Purpose

This document defines the standards for communication between the MedOrbits Global mobile application and its backend services.

It establishes:

- Centralized API communication.
- Environment-specific API configuration.
- Authentication and session management.
- Secure request and response handling.
- Standardized error processing.
- Document and media uploads.
- Network monitoring.
- Request cancellation and timeout handling.
- Backend authorization requirements.
- API testing and operational diagnostics.

The mobile application must communicate with backend services through approved API endpoints rather than accessing the database directly.

—

## 2. API Architecture

### 2.1 Communication architecture

```text
┌──────────────────────────────────┐
│       MedOrbits Mobile App       │
│                                  │
│  Android / iOS / Web             │
└────────────────┬─────────────────┘
                 │
                 ▼
┌──────────────────────────────────┐
│         Application UI           │
│                                  │
│  Screens / Components / Forms    │
└────────────────┬─────────────────┘
                 │
                 ▼
┌──────────────────────────────────┐
│       Application Services       │
│                                  │
│ Auth / Admissions / Documents    │
│ Courses / Colleges / Careers     │
└────────────────┬─────────────────┘
                 │
                 ▼
┌──────────────────────────────────┐
│        Central API Client        │
│                                  │
│ Headers / Timeout / Serialization│
│ Error Handling / Cancellation    │
└────────────────┬─────────────────┘
                 │
                 ▼
┌──────────────────────────────────┐
│       HTTPS REST API             │
│                                  │
│       medorbits.in/api           │
└────────────────┬─────────────────┘
                 │
                 ▼
┌──────────────────────────────────┐
│       Backend Middleware         │
│                                  │
│ Authentication / Authorization   │
│ Validation / Rate Limiting       │
│ Audit Logging                    │
└────────────────┬─────────────────┘
                 │
                 ▼
┌──────────────────────────────────┐
│       Backend Services           │
│                                  │
│ Business Logic / Repositories    │
└────────────────┬─────────────────┘
                 │
                 ▼
┌──────────────────────────────────┐
│       Database and Storage       │
└──────────────────────────────────┘
```

### 2.2 Architectural principles

1. All API requests must use the centralized API client.
2. UI components must not contain database credentials.
3. Business rules must be enforced by the backend.
4. Authentication and authorization must be validated server-side.
5. Sensitive documents must use protected backend endpoints.
6. HTTPS is mandatory in production.
7. API errors must be normalized before reaching the UI.
8. API responses must be validated before being used in critical workflows.

—

## 3. Environment Configuration

### 3.1 API endpoints

| Environment | Base URL |
|—|—|
| Development | Configurable development API |
| Staging | Configurable staging API |
| Production | `https://medorbits.in/api` |

Do not assume that a development or staging server is available until its endpoint has been configured and verified.

### 3.2 Environment variables

The mobile application may use the following public configuration:

```dotenv
APP_NAME=MedOrbits Global
APP_VERSION=3.2.2
APP_ENV=development

API_BASE_URL=https://medorbits.in/api
API_TIMEOUT_MS=30000

ENABLE_LOGGING=false
ENABLE_ANALYTICS=false
ENABLE_NOTIFICATIONS=true
```

Important:

- Capacitor does not automatically load `.env` files.
- Environment values must be explicitly supplied by the build system or application configuration.
- Never embed backend secrets in frontend environment variables.
- Public API URLs and feature flags are not secrets.
- Production configuration must use HTTPS.

### 3.3 Configuration ownership

| File | Responsibility |
|—|—|
| `src/config.js` | Runtime application configuration |
| `src/api-client.js` | Centralized HTTP communication |
| `capacitor.config.ts` | Native Capacitor configuration |
| `.env.example` | Environment variable template |
| `manifest.json` | Project metadata |
| `package.json` | Dependencies and commands |

`package.json` and `capacitor.config.ts` remain authoritative for their respective configurations.

—

## 4. API Client

### 4.1 Source module

Primary implementation:

```text
/mobile/src/api-client.js
```

Expected exports:

- `ApiError`
- `createApiClient()`
- `apiClient`

All application services should reuse the shared API client.

### 4.2 Basic usage

```javascript
import apiClient from ‘./api-client.js’;

export async function getCourses(params = {}) {
  return apiClient.get(‘/courses’, {
    params,
  });
}

export async function getCourseById(courseId) {
  if (!courseId) {
    throw new Error(‘Course ID is required.’);
  }

  return apiClient.get(
    `/courses/${encodeURIComponent(courseId)}`,
  );
}
```

Use relative API paths whenever possible.

### 4.3 HTTP methods

| Method | Purpose |
|—|—|
| GET | Retrieve resources |
| POST | Create resources or submit actions |
| PUT | Replace resources |
| PATCH | Partially update resources |
| DELETE | Delete resources where permitted |

Example:

```javascript
const courses = await apiClient.get(‘/courses’);

const application = await apiClient.post(
  ‘/applications’,
  {
    courseId: ‘COURSE-001’,
  },
);

const updatedProfile = await apiClient.patch(
  ‘/users/profile’,
  {
    city: ‘Noida’,
  },
);
```

These examples describe the expected request contract. Actual endpoint paths and request fields must match the backend implementation.

—

## 5. API Endpoint Registry

The following is a proposed logical endpoint registry. Confirm actual routes, permissions, request schemas and response schemas against the deployed backend before enabling each integration.

### 5.1 Authentication

| Method | Proposed endpoint | Purpose |
|—|—|—|
| POST | `/auth/login` | Authenticate user |
| POST | `/auth/register` | Register user |
| POST | `/auth/refresh` | Refresh session |
| POST | `/auth/logout` | End session |
| POST | `/auth/forgot-password` | Request password reset |
| POST | `/auth/reset-password` | Reset password |
| GET | `/auth/me` | Retrieve authenticated user |

Authentication requirements:

- Use HTTPS.
- Never log passwords or authentication tokens.
- Do not store access tokens in browser local storage.
- Prefer short-lived access tokens and appropriately protected refresh tokens.
- Use platform-secure storage for native credentials.
- Invalidate sessions server-side on logout where supported.
- Handle expired and revoked sessions consistently.

### 5.2 Student and user profiles

| Method | Proposed endpoint | Purpose |
|—|—|—|
| GET | `/users/profile` | Retrieve profile |
| PATCH | `/users/profile` | Update profile |
| GET | `/users/dashboard` | Student dashboard |
| GET | `/users/notifications` | Retrieve notifications |
| PATCH | `/users/notifications/:id` | Update notification state |

### 5.3 Courses and colleges

| Method | Proposed endpoint | Purpose |
|—|—|—|
| GET | `/courses` | Course discovery |
| GET | `/courses/:id` | Course details |
| GET | `/colleges` | College discovery |
| GET | `/colleges/:id` | College details |
| GET | `/universities` | University discovery |
| GET | `/universities/:id` | University details |

Suggested query parameters:

```text
?page=1
&limit=20
&search=medical
&category=medical
&state=Assam
&sort=name
&order=asc
```

Validate pagination limits and filter values on the backend.

### 5.4 Admissions and applications

| Method | Proposed endpoint | Purpose |
|—|—|—|
| GET | `/admissions` | Admission opportunities |
| GET | `/admissions/:id` | Admission details |
| GET | `/applications` | User applications |
| POST | `/applications` | Submit application |
| GET | `/applications/:id` | Application details |
| PATCH | `/applications/:id` | Update permitted fields |
| GET | `/applications/:id/status` | Application status |

Application access must be restricted to the authenticated user or an explicitly authorized administrative role.

### 5.5 Documents

| Method | Proposed endpoint | Purpose |
|—|—|—|
| GET | `/documents` | List authorized documents |
| POST | `/documents/upload` | Upload document |
| GET | `/documents/:id` | Retrieve document metadata |
| GET | `/documents/:id/download` | Download authorized document |
| DELETE | `/documents/:id` | Delete where permitted |

Document endpoints require strict ownership checks, file validation, malware scanning and access logging.

### 5.6 Careers and recruitment

| Method | Proposed endpoint | Purpose |
|—|—|—|
| GET | `/careers` | Career opportunities |
| GET | `/jobs` | Job listings |
| GET | `/internships` | Internship listings |
| POST | `/job-applications` | Apply for a job |
| GET | `/recruitment` | Recruitment services |

These routes are proposed integration contracts, not confirmation that every route exists in the current backend.

—

## 6. Authentication and Authorization

### 6.1 Authentication flow

```text
User
 │
 ▼
Login Screen
 │
 ▼
POST /auth/login
 │
 ▼
Backend Credential Validation
 │
 ├── Invalid credentials
 │       └── Return authentication error
 │
 └── Valid credentials
         │
         ▼
     Issue Session
         │
         ▼
     Secure Token Storage
         │
         ▼
     Authenticated API Requests
```

### 6.2 Authorization rules

The backend must enforce:

- User identity verification.
- Role-based access control.
- Resource ownership.
- Administrative permissions.
- Document access restrictions.
- Application access restrictions.
- Session expiration.
- Account suspension and revocation.

A hidden UI button is not an authorization control.

### 6.3 Token handling

Recommended native implementation:

- Use iOS Keychain.
- Use Android Keystore-backed secure storage.
- Avoid storing tokens in ordinary local storage.
- Never print tokens in logs.
- Clear local credentials after logout.
- Handle token refresh failures by returning the user to authentication.

The current package must include an approved secure-storage implementation before native token persistence is considered complete.

—

## 7. Request Headers

Standard request headers:

```http
Accept: application/json
Content-Type: application/json
```

Authenticated requests may include:

```http
Authorization: Bearer ACCESS_TOKEN
```

Additional headers may include:

```http
X-Request-ID: unique-request-id
X-App-Version: 3.2.2
X-Platform: android
```

Only send headers supported by the backend contract.

Do not manually set `Content-Type: application/json` for `FormData` uploads. The browser or native fetch implementation must generate the multipart boundary.

—

## 8. Response Format

### 8.1 Recommended success response

```json
{
  “success”: true,
  “data”: {
    “id”: “COURSE-001”,
    “name”: “MBBS”,
    “status”: “active”
  },
  “meta”: {
    “requestId”: “request-id”,
    “timestamp”: “2026-12-18T10:00:00.000Z”
  }
}
```

### 8.2 Recommended error response

```json
{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “The submitted information is invalid.”,
    “details”: {
      “field”: “email”
    }
  },
  “meta”: {
    “requestId”: “request-id”
  }
}
```

The backend may use a different response structure. The client must normalize the actual backend contract rather than assume these examples are already implemented.

—

## 9. HTTP Status Codes

| Status | Meaning | Recommended handling |
|—|—|—|
| 200 | Successful request | Process response |
| 201 | Resource created | Process created resource |
| 204 | No content | Return empty result |
| 400 | Bad request | Show validation feedback |
| 401 | Unauthenticated | Refresh session or request login |
| 403 | Forbidden | Show access denied |
| 404 | Resource missing | Show not found |
| 409 | Conflict | Resolve conflicting state |
| 413 | Payload too large | Explain file-size restriction |
| 415 | Unsupported media | Explain accepted file types |
| 422 | Validation failure | Show field-level errors |
| 429 | Rate limited | Respect retry instructions |
| 500 | Server error | Show safe error message |
| 502 | Bad gateway | Offer retry when appropriate |
| 503 | Service unavailable | Show service unavailable |
| 504 | Gateway timeout | Explain request timeout |

Do not automatically retry non-idempotent operations such as application submissions or payments.

—

## 10. Error Handling

The shared API client should normalize errors using `ApiError`.

Example:

```javascript
import { ApiError } from ‘./api-client.js’;

export function handleApiError(error) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401:
        return ‘Please sign in again.’;

      case 403:
        return ‘You do not have permission to perform this action.’;

      case 404:
        return ‘The requested resource was not found.’;

      case 422:
        return ‘Please check the submitted information.’;

      case 429:
        return ‘Too many requests. Please try again later.’;

      default:
        return error.message || ‘The request could not be completed.’;
    }
  }

  if (error?.name === ‘AbortError’) {
    return ‘The request was cancelled.’;
  }

  return ‘Unable to connect. Check your internet connection.’;
}
```

Never expose stack traces, internal database errors, server paths, access tokens or private infrastructure details to end users.

—

## 11. Network Management

Primary source:

```text
/mobile/src/network.js
```

Expected capabilities:

- Detect online/offline status.
- Subscribe to network changes.
- Check backend connectivity.
- Handle connection interruptions.
- Support request cancellation.
- Display appropriate offline states.

Important distinctions:

- An internet connection does not guarantee API availability.
- A successful network status does not guarantee authentication.
- An API timeout does not necessarily mean the server failed to process the request.

Do not repeat a submission merely because the client did not receive the response.

For important write operations, use server-supported idempotency keys or a status reconciliation endpoint.

—

## 12. Request Timeout and Cancellation

Recommended initial timeout:

```text
30,000 milliseconds
```

The actual timeout should be configurable by operation.

| Operation | Suggested timeout |
|—|—:|
| Simple read request | 15 seconds |
| Authentication | 30 seconds |
| Application submission | 30 seconds |
| Document upload | Configurable |
| Large document download | Configurable |

Uploads and downloads may require dedicated progress tracking and cancellation support.

Timeouts must not be treated as proof that a backend operation was rolled back.

—

## 13. Document Upload Integration

Document uploads may include:

- Class 10 and 12 certificates.
- Academic transcripts.
- Identity documents.
- Admission documents.
- Application supporting files.
- Other permitted student records.

### 13.1 Upload requirements

The application should validate:

- Maximum file size.
- Allowed file extensions.
- Actual file MIME type.
- File content signatures where practical.
- File ownership.
- Upload authorization.
- Upload completion status.

The backend must independently repeat security validation.

### 13.2 Example upload

```javascript
import apiClient from ‘./api-client.js’;

export async function uploadDocument(file, metadata = {}) {
  if (!file) {
    throw new Error(‘A document file is required.’);
  }

  const formData = new FormData();

  formData.append(‘file’, file);

  for (const [key, value] of Object.entries(metadata)) {
    if (value !== undefined && value !== null) {
      formData.append(key, String(value));
    }
  }

  return apiClient.post(‘/documents/upload’, formData);
}
```

The backend must enforce upload authorization, content validation, malware scanning and storage isolation.

### 13.3 Document downloads

- Require authenticated access.
- Verify document ownership or explicit permission.
- Use short-lived download URLs where appropriate.
- Avoid exposing permanent public storage URLs.
- Do not log document contents or sensitive metadata.
- Apply secure file naming and content-disposition headers.

—

## 14. Pagination and Search

Recommended pagination contract:

```json
{
  “success”: true,
  “data”: [],
  “meta”: {
    “page”: 1,
    “limit”: 20,
    “total”: 120,
    “totalPages”: 6
  }
}
```

Recommended controls:

- Default page size: 20.
- Backend-enforced maximum page size.
- Debounced search.
- Request cancellation when filters change.
- Stable sorting.
- Server-side filtering.
- Input validation.

The client must not download an entire dataset when server-side pagination is available.

—

## 15. File and Data Security

Mandatory security controls:

1. HTTPS in production.
2. No secrets embedded in application bundles.
3. Secure native token storage.
4. Server-side authorization.
5. Protected document endpoints.
6. Strict input validation.
7. Safe error messages.
8. Rate limiting.
9. Audit logging for sensitive operations.
10. Session expiration and revocation.
11. No sensitive student data in analytics events.
12. No private records in application debug logs.

The API client must not be treated as a security boundary. The backend remains responsible for access control.

—

## 16. Retry Policy

Automatic retries are disabled by default.

Potentially safe retry candidates:

- Idempotent GET requests.
- Requests explicitly designed for idempotency.
- Transient network failures where operation status is known.

Do not automatically retry:

- Payment creation.
- Application submission.
- Account registration.
- Document upload without an idempotency mechanism.
- Any request that may create duplicate records.

When the backend supports `Retry-After`, respect the supplied value.

—

## 17. API Testing

### 17.1 Test location

```text
/mobile/tests/api-client.test.mjs
```

### 17.2 Required test coverage

- GET requests.
- POST requests.
- PUT and PATCH requests.
- DELETE requests.
- Query parameter serialization.
- JSON request serialization.
- FormData uploads.
- Authorization headers.
- Timeout handling.
- Abort handling.
- HTTP error normalization.
- Invalid JSON responses.
- Network failures.
- Response parsing.
- External URL restrictions.

### 17.3 Commands

```bash
npm run test:api-client
npm test
npm run typecheck
npm run lint:check
npm run check
```

Tests must use mock responses or controlled test services. Do not send test requests to production endpoints unless an approved integration-test procedure explicitly requires it.

—

## 18. Monitoring and Diagnostics

Recommended operational data:

- Request ID.
- Endpoint category.
- HTTP method.
- Response status.
- Request duration.
- Network state.
- Application version.
- Platform.
- Sanitized error code.

Never record:

- Passwords.
- Access or refresh tokens.
- Identity document contents.
- Academic document contents.
- Payment credentials.
- Sensitive personal information.

Diagnostics must be disabled or appropriately restricted in production.

—

## 19. Backend Integration Checklist

### Backend readiness

- [ ] API base URL verified.
- [ ] HTTPS configured.
- [ ] Authentication routes verified.
- [ ] Session refresh behavior verified.
- [ ] Authorization middleware enabled.
- [ ] Request validation enabled.
- [ ] Rate limiting enabled.
- [ ] Standard error responses documented.
- [ ] Document upload security implemented.
- [ ] Document ownership checks implemented.
- [ ] Audit logging implemented.
- [ ] CORS configured for supported web origins.
- [ ] API health endpoint verified.
- [ ] API versioning strategy documented.

### Mobile readiness

- [ ] Central API client implemented.
- [ ] Environment configuration validated.
- [ ] Secure token storage integrated.
- [ ] Session lifecycle implemented.
- [ ] Network monitoring integrated.
- [ ] Error handling implemented.
- [ ] Request cancellation supported.
- [ ] Upload and download handling implemented.
- [ ] API tests passing.
- [ ] Sensitive logging disabled.
- [ ] Production HTTPS verified.

—

## 20. Implementation Status

The following table distinguishes the intended architecture from verified implementation.

| Component | Reference | Status |
|—|—|—|
| API client | `src/api-client.js` | Source module provided |
| Runtime config | `src/config.js` | Source module provided |
| Network helper | `src/network.js` | Source module provided |
| Platform detector | `src/platform.js` | Source module provided |
| Mobile bridge | `src/mobile-bridge.js` | Source module provided |
| Authentication service | `src/services/auth.service.js` | Not verified |
| Admission service | `src/services/admission.service.js` | Not verified |
| Document service | `src/services/document.service.js` | Not verified |
| Career service | `src/services/career.service.js` | Not verified |
| Secure token storage | Native secure storage integration | Not verified |
| Backend endpoint compatibility | Backend route verification | Pending |

A source file being present does not establish that its integration, tests or production behavior are complete.

—

## 21. Versioning and API Compatibility

The mobile application version is:

```text
3.2.2
```

The backend API must maintain compatibility with supported mobile application versions.

Recommended practices:

- Version breaking API changes.
- Maintain documented request and response schemas.
- Avoid silently changing required fields.
- Introduce backward-compatible changes where possible.
- Communicate deprecated endpoints.
- Test older supported mobile clients.
- Maintain a migration strategy for incompatible changes.

—

## 22. Final Engineering Rules

1. All API communication must pass through the centralized client.
2. The mobile app must never connect directly to the database.
3. Backend authorization is mandatory.
4. Sensitive files must remain protected.
5. API endpoints must be verified before production integration.
6. Never assume a proposed endpoint exists.
7. Never automatically retry sensitive write operations without idempotency protection.
8. Production requests must use HTTPS.
9. Never expose credentials or private records in logs.
10. All production integrations must pass security, privacy and compatibility review.

—

**Document owner:** MedOrbits Global Engineering  
**Document status:** Architecture and integration specification  
**Last reviewed:** 18 December 2026

**Disclaimer:** This document defines the intended API integration contract. Proposed routes and response structures must be reconciled with the actual backend controllers, validators, services and middleware before implementation.
