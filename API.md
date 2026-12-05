# MedOrbits API Documentation

**Document Version:** 3.0.0  
**API Contract Version:** v1  
**Project:** MedOrbits  
**Runtime:** Node.js >=22  
**Status:** API specification — implementation must be verified against the deployed backend.

—

## 1. Overview

MedOrbits provides API services for:

- User registration and authentication
- Student profiles and account management
- Educational courses and admissions
- College and university information
- Applications and document management
- Payments and subscriptions
- Shopping cart functionality
- Career guidance and recruitment services
- Administrative operations
- Notifications and support

This document describes the intended API contract. An endpoint listed here must not be considered operational until its implementation, authorization, validation, and integration tests have been verified.

## 2. Base URLs

| Environment | Base URL |
|—|—|
| Production API | `https://api.medorbits.in/v1` |
| Local development | `http://localhost:3000/api/v1` |

**Important:** Configure the actual production hostname through deployment configuration. Do not assume the API hostname is identical to the website hostname.

All endpoint paths in this document are relative to the applicable base URL.

Example:

```text
GET https://api.medorbits.in/v1/auth/me
```

## 3. HTTP Standards

Supported methods:

| Method | Purpose |
|—|—|
| GET | Retrieve resources |
| POST | Create resources or perform operations |
| PUT | Replace or update resources |
| PATCH | Partially update resources |
| DELETE | Remove resources |

Supported content types:

```http
Content-Type: application/json
Accept: application/json
```

API responses should use UTF-8 encoded JSON.

## 4. Authentication

Authenticated endpoints require a valid access token.

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### Authentication requirements

1. Passwords must be securely hashed on the server.
2. Access tokens must have a limited lifetime.
3. Refresh tokens must be rotated securely.
4. Refresh tokens must be revocable.
5. Password reset tokens must be single-use and expire.
6. Authentication errors must not reveal whether an email address exists.
7. Sensitive authentication operations must be rate-limited.
8. Tokens, passwords, and secrets must never appear in application logs.

Never include a real token in documentation, source control, screenshots, or test fixtures.

## 5. Standard Response Format

### 5.1 Success response

```json
{
  “success”: true,
  “data”: {
    “message”: “Request completed successfully”
  },
  “timestamp”: “2026-12-05T10:00:00.000Z”
}
```

### 5.2 Error response

```json
{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “The submitted information is invalid”,
    “field”: “email”
  },
  “timestamp”: “2026-12-05T10:00:00.000Z”
}
```

The `field` property is optional.

Error messages must not expose database queries, stack traces, internal filesystem paths, secrets, or authentication details.

## 6. Authentication Endpoints

### 6.1 Register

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
  },
  “timestamp”: “2026-12-05T10:00:00.000Z”
}
```

Requirements:

- Validate email and phone number.
- Enforce password policy.
- Prevent duplicate account registration.
- Assign roles server-side.
- Never accept privileged roles directly from registration input.
- Apply registration rate limits.
- Return authentication tokens only according to the implemented verification policy.

### 6.2 Login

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
  },
  “timestamp”: “2026-12-05T10:00:00.000Z”
}
```

Refresh tokens should preferably be stored in secure, HttpOnly, SameSite cookies when the browser-based authentication architecture supports them.

### 6.3 Logout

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

The server must revoke the applicable refresh-token session. Access-token revocation behavior must be explicitly defined by the implementation.

### 6.4 Get Current User

```http
GET /auth/me
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: {
    “id”: “usr_example_001”,
    “email”: “student@example.com”,
    “firstName”: “Rahul”,
    “lastName”: “Sharma”,
    “phone”: “9876543210”,
    “role”: “user”,
    “status”: “active”,
    “createdAt”: “2026-12-01T10:00:00.000Z”
  }
}
```

### 6.5 Refresh Token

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

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: {
    “accessToken”: “REDACTED_NEW_ACCESS_TOKEN”,
    “expiresIn”: 900
  }
}
```

Requirements:

- Rotate refresh tokens.
- Detect reuse of previously rotated tokens.
- Revoke compromised token families.
- Enforce token expiration.
- Do not expose token values in logs.

### 6.6 Forgot Password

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

```json
{
  “success”: true,
  “data”: {
    “message”: “If the account exists, password reset instructions will be sent.”
  }
}
```

Use a generic response to prevent account enumeration.

### 6.7 Reset Password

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

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: {
    “message”: “Password reset successfully”
  }
}
```

Reset tokens must be single-use, time-limited, and securely generated.

—

## 7. User and Profile Endpoints

### 7.1 Get Profile

```http
GET /users/me
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 7.2 Update Profile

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

### 7.3 Change Password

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

The server must verify the current password before changing it.

—

## 8. Payments

MedOrbits payment operations must be performed through a trusted server-side payment integration.

The examples below describe an intended Razorpay integration. Actual behavior must match the configured payment provider and backend implementation.

### 8.1 Create Payment Order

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

Amount is expressed in the smallest currency unit. For INR, `99900` represents ₹999.00.

Expected response: `201 Created`

```json
{
  “success”: true,
  “data”: {
    “id”: “ord_example_001”,
    “orderId”: “provider_order_example”,
    “amount”: 99900,
    “currency”: “INR”,
    “status”: “created”
  }
}
```

Requirements:

- Calculate payable amounts on the server.
- Validate the product or subscription price against trusted database records.
- Do not trust client-submitted prices.
- Associate orders with the authenticated user.
- Use idempotency protection where supported.
- Do not expose payment-provider secret keys.

### 8.2 Verify Payment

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

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: {
    “id”: “pay_example_001”,
    “status”: “verified”,
    “amount”: 99900,
    “currency”: “INR”
  }
}
```

Security requirements:

- Verify the payment signature on the server.
- Match the payment to the original order.
- Verify the amount and currency.
- Prevent duplicate payment processing.
- Maintain an auditable transaction record.
- Never activate a subscription based only on a browser success callback.

### 8.3 Payment History

```http
GET /payments/history?page=1&limit=10
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: {
    “payments”: [],
    “pagination”: {
      “total”: 0,
      “page”: 1,
      “limit”: 10,
      “pages”: 0
    }
  }
}
```

Users must only be able to retrieve their own payment records unless an authorized administrative role is used.

—

## 9. Subscriptions

### 9.1 Get Available Plans

```http
GET /subscriptions/plans
```

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: [
    {
      “id”: “basic_monthly”,
      “name”: “Basic”,
      “price”: 29900,
      “currency”: “INR”,
      “billingCycle”: “monthly”,
      “features”: []
    },
    {
      “id”: “premium_annual”,
      “name”: “Premium”,
      “price”: 999900,
      “currency”: “INR”,
      “billingCycle”: “yearly”,
      “features”: []
    }
  ]
}
```

These are illustrative plan records, not confirmed commercial prices.

### 9.2 Get My Subscription

```http
GET /subscriptions/my-subscription
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 9.3 Create Subscription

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

The server must retrieve the price and plan details from trusted records.

Expected response: `201 Created`

```json
{
  “success”: true,
  “data”: {
    “id”: “sub_example_001”,
    “status”: “pending_payment”
  }
}
```

A subscription must not become active until the required payment confirmation has been verified.

### 9.4 Cancel Subscription

```http
POST /subscriptions/{subscriptionId}/cancel
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Expected response: `200 OK`

```json
{
  “success”: true,
  “data”: {
    “id”: “sub_example_001”,
    “status”: “cancelled”
  }
}
```

Cancellation must verify ownership and apply the actual billing provider’s cancellation policy.

—

## 10. Cart

### 10.1 Add Item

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

### 10.2 Get Cart

```http
GET /cart
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 10.3 Update Cart Item

```http
PATCH /cart/items/{itemId}
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “quantity”: 2
}
```

### 10.4 Remove Cart Item

```http
DELETE /cart/items/{itemId}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Requirements:

- Validate item availability.
- Calculate totals server-side.
- Validate quantity limits.
- Recalculate taxes and discounts on the server.
- Prevent users from accessing another user’s cart.

—

## 11. Applications and Admissions

These endpoints describe the intended student application workflow.

### 11.1 Submit Application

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

### 11.2 List My Applications

```http
GET /applications
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 11.3 Get Application Details

```http
GET /applications/{applicationId}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 11.4 Update Application

```http
PATCH /applications/{applicationId}
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json
```

### 11.5 Application Status

Suggested status values:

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

## 12. Document Management

Documents may contain sensitive personal information.

### 12.1 Upload Document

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

### 12.2 List Documents

```http
GET /documents
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 12.3 Download Document

```http
GET /documents/{documentId}/download
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### 12.4 Delete Document

```http
DELETE /documents/{documentId}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Security requirements:

- Validate actual file type, not just filename extension.
- Enforce file size limits.
- Generate server-side storage names.
- Store uploads outside publicly accessible directories.
- Apply malware scanning where available.
- Restrict downloads to authorized users.
- Avoid exposing storage paths.
- Maintain document access audit logs.
- Apply applicable privacy and data-retention requirements.

—

## 13. Webhooks

Webhooks are server-to-server events. They must not rely on browser authentication.

### 13.1 Payment Webhook

```http
POST /webhooks/payment
Content-Type: application/json
X-Razorpay-Signature: REDACTED_EXAMPLE_SIGNATURE
```

Illustrative payload:

```json
{
  “event”: “payment.captured”,
  “payload”: {
    “payment”: {
      “entity”: {
        “id”: “provider_payment_example”,
        “status”: “captured”,
        “amount”: 99900,
        “currency”: “INR”
      }
    }
  }
}
```

### 13.2 Subscription Webhook

```http
POST /webhooks/subscription
Content-Type: application/json
```

The exact webhook event names and payload structure must follow the selected provider’s official specification.

Webhook security requirements:

1. Verify signatures using the provider’s webhook secret.
2. Verify the raw request body when required by the provider.
3. Reject invalid signatures.
4. Prevent replay and duplicate event processing.
5. Store provider event identifiers.
6. Process events idempotently.
7. Avoid trusting unverified payloads.
8. Never expose webhook secrets.

Webhook handlers must be tested against the actual payment provider.

—

## 14. Rate Limiting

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

These are proposed defaults, not verified production settings.

Rate limits should be configurable and enforced using a shared store when the application runs across multiple instances.

Suggested response headers:

```http
RateLimit-Limit: 100
RateLimit-Remaining: 95
RateLimit-Reset: 1234567890
```

Do not assume these headers are returned until implemented.

—

## 15. Pagination

Supported parameters:

| Parameter | Default | Maximum |
|—|—:|—:|
| page | 1 | Implementation-defined |
| limit | 10 | 100 |

Example:

```http
GET /payments/history?page=1&limit=10
```

Response:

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
- Maximum limits must be enforced server-side.
- Invalid pagination values must return a validation error.
- Pagination metadata must reflect the filtered result set.

—

## 16. Filtering and Sorting

Example:

```http
GET /payments/history?status=completed&month=2026-12
```

Sorting example:

```http
GET /payments/history?sortBy=createdAt&sortOrder=desc
```

Requirements:

- Use allowlists for sortable fields.
- Validate filter values.
- Parameterize database queries.
- Never concatenate untrusted user input into SQL or database query expressions.
- Apply authorization before returning filtered records.

—

## 17. Error Codes

| Error code | HTTP status | Description |
|—|—:|—|
| VALIDATION_ERROR | 400 | Invalid input |
| UNAUTHORIZED | 401 | Authentication required |
| FORBIDDEN | 403 | Insufficient permissions |
| NOT_FOUND | 404 | Resource not found |
| CONFLICT | 409 | Resource conflict |
| RATE_LIMIT_EXCEEDED | 429 | Too many requests |
| PAYMENT_FAILED | 402 | Payment operation failed |
| PAYLOAD_TOO_LARGE | 413 | Request exceeds size limit |
| UNSUPPORTED_MEDIA_TYPE | 415 | Unsupported content type |
| INTERNAL_ERROR | 500 | Internal server error |
| SERVICE_UNAVAILABLE | 503 | Service temporarily unavailable |

The API must not expose internal exception messages or stack traces in production.

—

## 18. Security Requirements

### Authentication and authorization

- Use strong password hashing.
- Use short-lived access tokens.
- Rotate and revoke refresh tokens.
- Apply role-based access control.
- Enforce resource ownership checks.
- Protect administrative endpoints.
- Prevent privilege escalation.

### Input and request security

- Validate request bodies, query parameters, and route parameters.
- Enforce request size limits.
- Use secure CORS allowlists.
- Apply appropriate security headers.
- Rate-limit sensitive endpoints.
- Use parameterized database operations.
- Validate uploaded files.

### Data protection

- Never return password hashes.
- Never expose private API keys.
- Never log access tokens or refresh tokens.
- Protect personal documents.
- Use HTTPS in production.
- Apply appropriate data-retention and deletion policies.

### Payment security

- Verify provider signatures.
- Reconcile orders and payments.
- Use idempotent processing.
- Keep payment credentials server-side.
- Do not trust client-side payment status.

—

## 19. API Versioning

The current documented contract is:

```text
/v1/
```

Future versions may use:

```text
/v2/
/v3/
```

Breaking changes should be introduced through a new version or an explicitly documented migration strategy.

Non-breaking additions should preserve compatibility with existing clients.

—

## 20. Health and Readiness Endpoints

Suggested operational endpoints:

### Liveness

```http
GET /health
```

Indicates whether the application process is running.

### Readiness

```http
GET /ready
```

Indicates whether the application is ready to serve requests.

Readiness checks may verify required dependencies, such as database connectivity, without exposing credentials or internal connection details.

Health endpoints must not return secrets, environment variables, stack traces, or sensitive infrastructure information.

—

## 21. Environment Configuration

Suggested server-side variables:

```dotenv
NODE_ENV=development
PORT=3000

DATABASE_URL=

JWT_SECRET=
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

APP_BASE_URL=http://localhost:3000
API_BASE_URL=http://localhost:3000/api/v1
```

This is an illustrative variable list, not a complete or verified environment contract.

Requirements:

- Keep actual values in a secure environment manager.
- Never commit production `.env` files.
- Validate required variables during application startup.
- Never expose secret variables through frontend code.
- Use different credentials for development, staging, and production.

—

## 22. Testing and Verification

Before releasing an API endpoint, verify:

- Correct HTTP method and route.
- Request validation.
- Response schema.
- Authentication requirements.
- Authorization and ownership checks.
- Error handling.
- Rate limiting.
- Database transaction behavior.
- Payment verification, where applicable.
- Webhook signature verification, where applicable.
- Integration tests against the intended environment.

Suggested repository checks:

```bash
bash API-CHECK.sh check
bash API-CHECK.sh routes
bash API-CHECK.sh schemas
bash API-CHECK.sh all
```

Live checks against a running local server:

```bash
API_BASE_URL=http://127.0.0.1:3000 \
API_HEALTH_PATH=/health \
API_PREFIX=/api \
bash API-CHECK.sh live
```

The API checker does not prove that every endpoint in this document is implemented.

—

## 23. Support

**Project:** MedOrbits

**Website:** https://medorbits.in

Support email and status-page addresses must be confirmed before publication. Do not publish unverified contact addresses or service URLs.

—

## 24. Implementation Status

This document is a proposed API contract.

Before marking an endpoint as production-ready, verify:

- Route exists.
- Controller exists.
- Middleware is mounted.
- Validation is implemented.
- Database operations are implemented.
- Authentication and authorization are enforced.
- Tests pass.
- Deployment configuration is correct.

**Documentation status:** Specification — implementation verification pending.

**End of MedOrbits API Documentation**
