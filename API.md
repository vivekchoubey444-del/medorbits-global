# MedOrbits API Documentation

**Document:** API.md  
**Document Version:** 3.2.2  
**API Contract Version:** v1  
**Project:** MedOrbits Global  
**Runtime:** Node.js >=22.19.0  
**Package Manager:** npm >=10.9.0  
**Module System:** ECMAScript Modules (ESM)  
**Framework:** Express 4  
**Database:** PostgreSQL  
**Status:** Professional API specification — implementation verification required.

—

## 1. Overview

MedOrbits is a medical education, admissions, student services, and career guidance platform.

The API is designed to support:

- User registration and authentication.
- Student profiles and account management.
- Educational courses and admissions.
- College and university discovery.
- Applications and admission workflows.
- Document management.
- Payments and subscriptions.
- Shopping cart and wishlist functionality.
- Career guidance and recruitment services.
- Administrative operations.
- Notifications and support.
- Publishing and content management.

This document defines the intended API contract.

An endpoint documented here must not be considered operational until its route, controller, middleware, validation, database integration, authorization, and automated tests have been verified.

### 1.1 Documentation principles

1. Documented endpoints are not automatically implemented endpoints.
2. Authentication and authorization must be enforced server-side.
3. Client-submitted prices and privileges must never be trusted.
4. Sensitive data must not be exposed through public endpoints.
5. API responses must follow the implemented response contract.
6. Payment and webhook operations must be independently verified.
7. Production endpoints must use HTTPS.

—

## 2. Project and Runtime Configuration

| Property | Configuration |
|—|—|
| Application | MedOrbits |
| Application version | 3.2.2 |
| API version | v1 |
| Node.js | >=22.19.0 |
| npm | >=10.9.0 |
| Module system | ESM |
| Framework | Express 4 |
| Database | PostgreSQL |
| Payment provider | Razorpay integration intended |
| Content type | JSON |
| Character encoding | UTF-8 |

The application version must remain synchronized with:

- `/package.json`
- `/manifest.json`
- `/server.js`
- Deployment metadata
- Release documentation

—

## 3. Base URLs

### 3.1 Production

The production API hostname must be confirmed through deployment configuration.

Proposed production URL:

```text
https://api.medorbits.in/api/v1
```

This hostname is a proposed deployment convention, not a verified production endpoint.

### 3.2 Local development

```text
http://localhost:3000/api/v1
```

### 3.3 API prefix

The current server mounts API routes using:

```javascript
app.use(‘/api’, router);
```

The server also invokes:

```javascript
apiVersion(‘v1’);
```

The exact external URL structure depends on the implementation of the API version middleware and route definitions.

Before publishing `/api/v1` as the final contract, verify that the version middleware actually implements this prefix or that the route modules declare their versioned paths.

### 3.4 Example

```http
GET /api/v1/auth/me
```

—

## 4. HTTP Standards

Supported HTTP methods:

| Method | Purpose |
|—|—|
| GET | Retrieve resources |
| POST | Create resources or execute operations |
| PUT | Replace a resource |
| PATCH | Partially update a resource |
| DELETE | Remove a resource |
| OPTIONS | CORS preflight requests |

### 4.1 Request headers

```http
Accept: application/json
Content-Type: application/json
```

Authenticated requests:

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 4.2 Content types

Standard JSON:

```http
Content-Type: application/json
```

JSON-based document or structured payloads:

```http
Content-Type: application/*+json
```

File uploads:

```http
Content-Type: multipart/form-data
```

The actual supported media types depend on the mounted route and its middleware.

### 4.3 Character encoding

JSON request and response bodies must use UTF-8.

—

## 5. Authentication and Authorization

Authenticated endpoints are intended to require a valid access token.

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 5.1 Authentication requirements

- Hash passwords using a suitable password-hashing algorithm.
- Use short-lived access tokens.
- Rotate refresh tokens securely.
- Support refresh-token revocation.
- Use single-use password-reset tokens.
- Prevent account enumeration.
- Apply authentication-specific rate limits.
- Never log passwords, tokens, or authentication secrets.
- Enforce account status and role restrictions.

### 5.2 Authorization model

Proposed application roles:

| Role | Intended access |
|—|—|
| guest | Public resources |
| user | Basic authenticated services |
| student | Student and admission services |
| counselor | Assigned student and counselling workflows |
| recruiter | Authorized recruitment operations |
| content_manager | Content management |
| support | Authorized support operations |
| admin | Administrative operations |
| super_admin | Restricted platform administration |

These are proposed role definitions. The actual role names and permissions must match the authorization implementation.

### 5.3 Security requirements

- Assign privileged roles exclusively through trusted administrative workflows.
- Never accept an administrator role from public registration.
- Verify resource ownership before reading or modifying personal records.
- Protect administrative endpoints with role-based access control.
- Apply additional verification to sensitive account operations.

—

## 6. Standard Response Contract

The following is the proposed API response contract. The actual response structure must be verified against the configured response formatter and error handler.

### 6.1 Success response

```json
{
  “success”: true,
  “data”: {
    “message”: “Request completed successfully”
  },
  “requestId”: “request-example-001”,
  “timestamp”: “2026-12-18T10:00:00.000Z”
}
```

### 6.2 Error response

```json
{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “The submitted information is invalid”,
    “field”: “email”
  },
  “requestId”: “request-example-001”,
  “timestamp”: “2026-12-18T10:00:00.000Z”
}
```

The `field` and `requestId` properties may be optional depending on the error handler.

### 6.3 Response requirements

- Return appropriate HTTP status codes.
- Use consistent error codes.
- Do not expose stack traces in production.
- Do not expose database queries or filesystem paths.
- Never return passwords or password hashes.
- Do not expose internal secrets.
- Include a request identifier when available.
- Use ISO 8601 timestamps.

—

## 7. Authentication Endpoints

**Implementation status:** Requires route and controller verification.

### 7.1 Register

```http
POST /auth/register
Content-Type: application/json
```

Request:

```json
{
  “email”: “student@example.com”,
  “password”: “ExamplePassword123!”,
  “firstName”: “Rahul”,
  “lastName”: “Sharma”,
  “phone”: “9876543210”
}
```

Expected response: `201 Created`

```json
{
  “success”: true,
  “data”: {
    “user”: {
      “id”: “usr_example_001”,
      “email”: “student@example.com”,
      “firstName”: “Rahul”,
      “lastName”: “Sharma”,
      “role”: “user”,
      “status”: “pending_verification”
    }
  }
}
```

Requirements:

- Validate email and phone number.
- Enforce password requirements.
- Prevent duplicate account registration.
- Assign roles server-side.
- Apply registration rate limits.
- Follow the configured account-verification policy.

### 7.2 Login

```http
POST /auth/login
Content-Type: application/json
```

Request:

```json
{
  “email”: “student@example.com”,
  “password”: “ExamplePassword123!”
}
```

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: {
    “user”: {
      “id”: “usr_example_001”,
      “email”: “student@example.com”,
      “role”: “user”
    },
    “accessToken”: “REDACTED_EXAMPLE_TOKEN”,
    “expiresIn”: 900
  }
}
```

### 7.3 Logout

```http
POST /auth/logout
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: {
    “message”: “Logged out successfully”
  }
}
```

The implementation must revoke the relevant refresh-token session.

### 7.4 Current User

```http
GET /auth/me
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 7.5 Refresh Token

```http
POST /auth/refresh
Content-Type: application/json
```

Request:

```json
{
  “refreshToken”: “REDACTED_EXAMPLE_REFRESH_TOKEN”
}
```

Requirements:

- Rotate refresh tokens.
- Detect token reuse.
- Revoke compromised token families.
- Enforce expiration.
- Protect refresh-token storage.

For browser authentication, secure HttpOnly cookies are preferred where supported by the architecture.

### 7.6 Forgot Password

```http
POST /auth/forgot-password
Content-Type: application/json
```

Request:

```json
{
  “email”: “student@example.com”
}
```

Expected response: `200 OK`

The response must not reveal whether an account exists.

### 7.7 Reset Password

```http
POST /auth/reset-password
Content-Type: application/json
```

Request:

```json
{
  “token”: “REDACTED_RESET_TOKEN”,
  “newPassword”: “NewExamplePassword123!”
}
```

Reset tokens must be single-use and expire after a defined period.

—

## 8. User and Profile Endpoints

**Implementation status:** Requires route verification.

### 8.1 Get Profile

```http
GET /users/me
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 8.2 Update Profile

```http
PATCH /users/me
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “firstName”: “Rahul”,
  “lastName”: “Sharma”,
  “phone”: “9876543210”
}
```

### 8.3 Change Password

```http
POST /users/change-password
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “currentPassword”: “CurrentExamplePassword123!”,
  “newPassword”: “NewExamplePassword123!”
}
```

The current password must be verified before updating the password.

—

## 9. Educational Courses and Colleges

**Implementation status:** Requires route verification.

### 9.1 List Courses

```http
GET /courses
```

Suggested query parameters:

```text
?page=1&limit=10&category=medical
```

### 9.2 Get Course

```http
GET /courses/{courseId}
```

### 9.3 Search Colleges

```http
GET /colleges?state=West%20Bengal&course=MBBS
```

### 9.4 Get College Details

```http
GET /colleges/{collegeId}
```

### 9.5 Search Universities

```http
GET /universities?state=Assam
```

### 9.6 Get University Details

```http
GET /universities/{universityId}
```

Suggested information fields:

- College or university name.
- Institution type.
- State and location.
- Affiliation.
- Available courses.
- Admission eligibility.
- Fee information.
- Official website.
- Recognition and accreditation information.

Published admission, fee, and counselling information must be checked against authoritative sources before being presented as current.

—

## 10. Payments

**Payment provider:** Razorpay integration intended.

**Implementation status:** Requires payment route, controller, provider configuration, and webhook verification.

### 10.1 Create Payment Order

```http
POST /payments/create-order
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “amount”: 99900,
  “currency”: “INR”,
  “description”: “Premium Subscription”
}
```

Amount is expressed in the smallest currency unit.

For INR, `99900` represents ₹999.00.

The server must calculate the payable amount from trusted database records rather than accepting a client-submitted price.

### 10.2 Verify Payment

```http
POST /payments/verify
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “paymentId”: “provider_payment_example”,
  “orderId”: “provider_order_example”,
  “signature”: “REDACTED_EXAMPLE_SIGNATURE”
}
```

Requirements:

- Verify the provider signature.
- Match the payment to the original order.
- Verify amount and currency.
- Prevent duplicate payment processing.
- Maintain an auditable transaction record.
- Do not activate services using only a browser callback.

### 10.3 Payment History

```http
GET /payments/history?page=1&limit=10
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Users must only access their own payment records unless an authorized administrative workflow permits broader access.

—

## 11. Subscriptions

**Implementation status:** Requires subscription module verification.

### 11.1 Available Plans

```http
GET /subscriptions/plans
```

### 11.2 My Subscription

```http
GET /subscriptions/my-subscription
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 11.3 Create Subscription

```http
POST /subscriptions/create
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “planId”: “premium_annual”
}
```

The server must retrieve plan pricing from trusted records.

### 11.4 Cancel Subscription

```http
POST /subscriptions/{subscriptionId}/cancel
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Requirements:

- Verify ownership.
- Validate subscription status.
- Apply the provider’s cancellation policy.
- Record cancellation events.
- Prevent unauthorized subscription changes.

Illustrative subscription prices must not be treated as confirmed commercial prices.

—

## 12. Shopping Cart and Wishlist

**Implementation status:** Optional route modules are referenced by the server.

### 12.1 Add Cart Item

```http
POST /cart/items
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “itemId”: “course_example_001”,
  “quantity”: 1,
  “type”: “course”
}
```

### 12.2 Get Cart

```http
GET /cart
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 12.3 Update Cart Item

```http
PATCH /cart/items/{itemId}
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

### 12.4 Remove Cart Item

```http
DELETE /cart/items/{itemId}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 12.5 Wishlist

Proposed endpoints:

```http
GET    /wishlist
POST   /wishlist/items
DELETE /wishlist/items/{itemId}
```

Requirements:

- Validate item availability.
- Recalculate totals server-side.
- Enforce quantity limits.
- Verify ownership.
- Validate discounts and taxes using trusted records.

—

## 13. Applications and Admissions

**Implementation status:** Requires application route and database verification.

### 13.1 Submit Application

```http
POST /applications
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “courseId”: “course_example_001”,
  “collegeId”: “college_example_001”,
  “academicYear”: “2026-2027”
}
```

### 13.2 List My Applications

```http
GET /applications
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 13.3 Get Application

```http
GET /applications/{applicationId}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 13.4 Update Application

```http
PATCH /applications/{applicationId}
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

### 13.5 Application Status

| Status | Meaning |
|—|—|
| draft | Application not submitted |
| submitted | Application submitted |
| under_review | Awaiting review |
| documents_required | Additional documents required |
| approved | Application approved |
| rejected | Application rejected |
| withdrawn | Application withdrawn |

Status transitions must be controlled by server-side business rules and role-based permissions.

—

## 14. Document Management

Documents may contain sensitive personal information.

**Implementation status:** Requires document route, storage, access-control, and malware-scanning verification.

### 14.1 Upload Document

```http
POST /documents
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: multipart/form-data
```

Form fields:

```text
applicationId
documentType
file
```

### 14.2 List Documents

```http
GET /documents
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 14.3 Download Document

```http
GET /documents/{documentId}/download
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 14.4 Delete Document

```http
DELETE /documents/{documentId}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Security requirements:

- Validate actual file content, not only extensions.
- Enforce upload-size limits.
- Generate server-side storage names.
- Store private documents outside public static directories.
- Scan uploaded files for malware where available.
- Verify document ownership before downloads.
- Avoid exposing storage paths.
- Maintain document access audit logs.
- Enforce retention and deletion policies.

—

## 15. Career and Recruitment Services

**Implementation status:** Requires route verification.

Proposed endpoints:

```http
GET  /careers
GET  /careers/{careerId}
GET  /jobs
GET  /jobs/{jobId}
POST /jobs/{jobId}/applications
GET  /jobs/applications
```

Recruitment and career services may include:

- Job discovery.
- Internship listings.
- Career counselling.
- Recruitment applications.
- Candidate profiles.
- Employer services.
- Application tracking.

Candidate information and recruitment records must be protected through authorization and ownership checks.

—

## 16. Notifications and Support

**Implementation status:** Requires route verification.

Proposed notification endpoints:

```http
GET   /notifications
GET   /notifications/unread-count
PATCH /notifications/{notificationId}/read
POST  /notifications/read-all
```

Proposed support endpoints:

```http
POST /support/tickets
GET  /support/tickets
GET  /support/tickets/{ticketId}
POST /support/tickets/{ticketId}/messages
```

Support access must be restricted to the ticket owner and authorized support personnel.

—

## 17. Webhooks

Webhooks are server-to-server integrations. They must not depend on browser authentication.

**Implementation status:** Requires webhook route and provider-specific verification.

### 17.1 Payment Webhook

Proposed endpoint:

```http
POST /webhooks/payment
Content-Type: application/json
X-Razorpay-Signature: REDACTED_EXAMPLE_SIGNATURE
```

The exact webhook signature header, payload, and event names must follow the configured payment provider’s official specification.

### 17.2 Webhook Security

1. Verify signatures using the configured webhook secret.
2. Use the raw request body where required.
3. Reject invalid signatures.
4. Prevent replay attacks.
5. Store provider event identifiers.
6. Process events idempotently.
7. Reconcile payments with original orders.
8. Never activate subscriptions using unverified events.
9. Never log webhook secrets or complete sensitive payloads.

—

## 18. Rate Limiting

Suggested initial limits:

| Endpoint category | Suggested limit |
|—|—|
| Login | 5 attempts per minute per IP/account combination |
| Registration | 5 requests per hour per IP |
| Password reset | 5 requests per hour per IP/account combination |
| General unauthenticated API | 100 requests per 15 minutes per IP |
| General authenticated API | 1,000 requests per 15 minutes per user |
| Payment operations | Separate restrictive limits |
| Document uploads | Separate size and frequency limits |

These values are recommendations, not verified server settings.

Rate limiting must use a shared store when running multiple application instances.

—

## 19. Pagination

Supported parameters:

| Parameter | Default | Maximum |
|—|—:|—:|
| page | 1 | Implementation-defined |
| limit | 10 | 100 |

Example:

```http
GET /payments/history?page=1&limit=10
```

Illustrative response:

```json
{
  “success”: true,
  “data”: {
    “items”: [],
    “pagination”: {
      “total”: 250,
      “page”: 1,
      “limit”: 10,
      “pages”: 25
    }
  }
}
```

Requirements:

- Page numbers must be positive integers.
- Limits must be positive integers.
- Maximum limits must be enforced.
- Invalid pagination values must return validation errors.
- Metadata must reflect the filtered result set.

—

## 20. Filtering and Sorting

Example:

```http
GET /payments/history?status=completed&month=2026-12
```

Sorting:

```http
GET /payments/history?sortBy=createdAt&sortOrder=desc
```

Requirements:

- Use allowlists for sortable fields.
- Validate filter values.
- Parameterize database operations.
- Never concatenate untrusted values into SQL.
- Apply authorization before returning filtered records.

—

## 21. Error Codes

| Error code | HTTP status | Description |
|—|—:|—|
| VALIDATION_ERROR | 400 | Invalid input |
| BAD_REQUEST | 400 | Malformed request |
| UNAUTHORIZED | 401 | Authentication required |
| FORBIDDEN | 403 | Insufficient permissions |
| CORS_ORIGIN_DENIED | 403 | Origin not permitted |
| NOT_FOUND | 404 | Resource not found |
| ROUTE_NOT_FOUND | 404 | Route not found |
| CONFLICT | 409 | Resource conflict |
| RATE_LIMIT_EXCEEDED | 429 | Too many requests |
| PAYLOAD_TOO_LARGE | 413 | Request exceeds size limit |
| UNSUPPORTED_MEDIA_TYPE | 415 | Unsupported content type |
| PAYMENT_FAILED | 402 | Payment operation failed |
| INTERNAL_SERVER_ERROR | 500 | Internal server error |
| SERVICE_UNAVAILABLE | 503 | Service temporarily unavailable |

The final error-code catalogue must be synchronized with the actual error handler and controllers.

—

## 22. Health and Readiness Endpoints

The current `/server.js` defines the following operational endpoints.

### 22.1 Liveness

```http
GET /health/live
```

Indicates whether the application process is running.

Expected response:

```json
{
  “success”: true,
  “service”: “MedOrbits”,
  “version”: “3.2.2”,
  “status”: “alive”,
  “timestamp”: “2026-12-18T10:00:00.000Z”,
  “uptimeSeconds”: 120
}
```

### 22.2 Readiness

```http
GET /health/ready
```

Indicates whether the application is ready to serve requests.

The current server checks:

- Startup completion.
- PostgreSQL connection status.
- Shutdown state.

It also reports email readiness and the number of unavailable optional routes.

### 22.3 General Health

```http
GET /health
```

Returns an overall health status.

### 22.4 HTTP status expectations

| Endpoint | Expected status |
|—|—|
| `/health/live` | 200 when process is running |
| `/health/ready` | 200 when ready; otherwise 503 |
| `/health` | 200 when healthy; otherwise 503 |

Health endpoints must not reveal database credentials, internal filesystem paths, environment secrets, or stack traces.

—

## 23. CORS and Security Headers

The server loads dedicated security modules:

```text
modules/security/helmet.js
modules/security/cors.js
modules/security/rateLimiter.js
```

These modules are responsible for the application’s security middleware.

CORS configuration must:

- Use explicit trusted origins.
- Avoid wildcard origins when credentials are enabled.
- Restrict allowed methods.
- Restrict allowed headers.
- Handle preflight requests.
- Support the configured frontend deployment origins.

Security headers should include appropriate protections such as:

- Content Security Policy.
- Strict Transport Security in HTTPS production.
- X-Content-Type-Options.
- Referrer Policy.
- Frame protection.
- Cross-origin policies where appropriate.

The actual policies must be reviewed against the frontend’s resource requirements.

—

## 24. Database Requirements

**Database:** PostgreSQL.

The server expects the database adapter at:

```text
config/database.js
```

Required adapter contract:

```javascript
export default {
  dialect: “postgres”,

  async connect() {
    // Establish PostgreSQL connection.
  },

  async disconnect() {
    // Close PostgreSQL connection.
  },

  getStatus() {
    // Return current connection status.
  }
};
```

The example above illustrates the required interface; it is not a complete database implementation.

### Database security

- Use parameterized queries.
- Validate input before database operations.
- Apply transaction boundaries to financial workflows.
- Enforce unique constraints where appropriate.
- Protect sensitive records.
- Avoid exposing database errors to clients.
- Use migrations for controlled schema changes.
- Back up production data securely.

—

## 25. Environment Configuration

Suggested environment variables:

```dotenv
NODE_ENV=development

HOST=0.0.0.0
PORT=3000

DATABASE_URL=

CORS_ORIGINS=http://localhost:3000,http://localhost:5173

TRUST_PROXY=false

JSON_BODY_LIMIT=2mb
URLENCODED_BODY_LIMIT=1mb

SHUTDOWN_TIMEOUT_MS=30000

JWT_SECRET=
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

APP_BASE_URL=http://localhost:3000
API_BASE_URL=http://localhost:3000/api/v1
```

This is an illustrative environment configuration, not a complete verified application configuration.

Requirements:

- Store real credentials in a secure environment manager.
- Never commit production `.env` files.
- Validate required variables during startup.
- Never expose server secrets to frontend code.
- Use separate credentials for development, staging, and production.
- Ensure variable names match the actual configuration modules.

—

## 26. API Route Inventory

The current server configuration references the following route modules.

### 26.1 Required routes

| Mount path | Module |
|—|—|
| `/api` | `routes/chat.js` |
| `/api` | `routes/documents.js` |
| `/api` | `routes/enquiry.js` |
| `/api/publishing` | `modules/publishing/routes.js` |

These are required by the current server startup sequence. Their individual endpoint definitions still require inspection.

### 26.2 Optional routes

| Mount path | Module |
|—|—|
| `/api/auth` | `modules/auth/routes.js` |
| `/api/payments` | `modules/payment/routes.js` |
| `/api/subscriptions` | `modules/subscription/routes.js` |
| `/api/cart` | `modules/cart/routes.js` |
| `/api/wishlist` | `modules/wishlist/routes.js` |
| `/api/referral` | `modules/referral/routes.js` |
| `/api/notifications` | `modules/notifications/routes.js` |

Optional routes are skipped when unavailable, with startup warnings.

### 26.3 Route verification rules

For each route module, verify:

1. File exists.
2. Default export is an Express Router.
3. Controller functions are defined.
4. Required middleware is mounted.
5. Input validation is implemented.
6. Database operations are implemented.
7. Authorization is enforced.
8. Error responses follow the API contract.
9. Integration tests pass.

The route inventory is based on the server configuration, not a complete inspection of the route source files.

—

## 27. Testing and Verification

An endpoint must not be declared production-ready solely because its route file exists.

### 27.1 Required verification

- HTTP method and route.
- Request validation.
- Response schema.
- Authentication.
- Authorization.
- Resource ownership.
- Rate limiting.
- Error handling.
- Database transaction behavior.
- Payment verification, where applicable.
- Webhook signature verification, where applicable.
- File access controls, where applicable.
- Integration tests.

### 27.2 Repository checks

The following checks are proposed for the MedOrbits repository:

```bash
npm run check:runtime
npm run check:syntax
npm run check:typescript
npm run check:data
npm run check:migrations
npm run lint
npm test
```

### 27.3 API checker

If `API-CHECK.sh` exists and supports these commands:

```bash
bash API-CHECK.sh check
bash API-CHECK.sh routes
bash API-CHECK.sh schemas
bash API-CHECK.sh all
```

Live checks:

```bash
API_BASE_URL=http://127.0.0.1:3000 \
API_HEALTH_PATH=/health \
API_PREFIX=/api \
bash API-CHECK.sh live
```

These commands must be checked against the actual script interface before use.

The checker does not establish that every endpoint documented here is implemented.

—

## 28. Deployment Requirements

Production deployment must provide:

- HTTPS termination.
- Valid PostgreSQL connectivity.
- Correct CORS configuration.
- Secure environment variables.
- Proper proxy trust configuration.
- Health and readiness monitoring.
- Graceful shutdown handling.
- Persistent private document storage.
- Centralized application logging.
- Database backups.
- Error monitoring.
- Appropriate resource and request limits.

The application must not expose private uploads, credentials, backups, logs, or database files through static hosting.

—

## 29. API Versioning Policy

Current documented contract:

```text
v1
```

Proposed future versions:

```text
v2
v3
```

Breaking changes must be introduced through a new version or a documented migration strategy.

Non-breaking additions should preserve existing client compatibility.

Versioning behavior must remain consistent between:

- API middleware.
- Route definitions.
- Frontend API clients.
- OpenAPI specifications.
- Integration tests.
- Deployment configuration.

—

## 30. Support

**Project:** MedOrbits Global  
**Website:** https://medorbits.in

Support email and status-page URLs must be confirmed before publication.

Do not publish unverified contact addresses or service URLs.

—

## 31. Implementation Status and Release Gate

This document defines the intended MedOrbits API contract.

It does not certify that every endpoint is implemented or deployed.

### Production readiness requirements

An endpoint may be marked production-ready only after verifying:

- [ ] Route exists and is mounted.
- [ ] Controller exists.
- [ ] Request validation is implemented.
- [ ] Response schema is verified.
- [ ] Authentication is enforced where required.
- [ ] Authorization and ownership checks are enforced.
- [ ] Database operations are implemented.
- [ ] Error handling is consistent.
- [ ] Rate limiting is configured.
- [ ] Security tests pass.
- [ ] Integration tests pass.
- [ ] Deployment configuration is verified.
- [ ] API documentation matches actual behavior.

### Documentation metadata

| Property | Value |
|—|—|
| Document | API.md |
| Document version | 3.2.2 |
| API contract | v1 |
| Project version | 3.2.2 |
| Runtime baseline | Node.js >=22.19.0 |
| Database | PostgreSQL |
| Framework | Express 4 |
| Documentation status | Specification |
| Implementation verification | Pending |
| Production approval | Pending |

**End of MedOrbits API Documentation**
