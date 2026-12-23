# MedOrbits Global - API Documentation

**Document:** `API.md`  
**Document Version:** 4.0.0  
**API Contract Version:** v1  
**Project:** MedOrbits Global  
**Website:** https://medorbits.in  
**Runtime:** Node.js >=22.19.0  
**Package Manager:** npm >=10.9.0  
**Module System:** ECMAScript Modules (ESM)  
**Backend Framework:** Express 4  
**Database:** PostgreSQL  
**API Format:** REST over HTTP  
**Primary Media Type:** application/json  
**Documentation Status:** Advanced API specification  
**Implementation Status:** Requires endpoint-by-endpoint verification  
**Production Status:** Not certified by this document  

—

## Table of Contents

1. [Introduction and Scope](#1-introduction-and-scope)
2. [API Governance and Contract Standards](#2-api-governance-and-contract-standards)
3. [Runtime and Architecture](#3-runtime-and-architecture)
4. [Base URLs and Routing](#4-base-urls-and-routing)
5. [HTTP and Request Standards](#5-http-and-request-standards)
6. [Standard Response Contract](#6-standard-response-contract)
7. [Error Handling](#7-error-handling)
8. [Authentication and Session Management](#8-authentication-and-session-management)
9. [Authorization and Access Control](#9-authorization-and-access-control)
10. [User and Account Management](#10-user-and-account-management)
11. [Educational Courses and Institutions](#11-educational-courses-and-institutions)
12. [Admissions and Applications](#12-admissions-and-applications)
13. [Document Management](#13-document-management)
14. [Payments and Financial Operations](#14-payments-and-financial-operations)
15. [Subscriptions and Billing](#15-subscriptions-and-billing)
16. [Shopping Cart and Wishlist](#16-shopping-cart-and-wishlist)
17. [Career and Recruitment Services](#17-career-and-recruitment-services)
18. [Notifications and Support](#18-notifications-and-support)
19. [Content Management and Publishing](#19-content-management-and-publishing)
20. [Webhooks and Event Processing](#20-webhooks-and-event-processing)
21. [Pagination, Filtering and Sorting](#21-pagination-filtering-and-sorting)
22. [Rate Limiting and Abuse Protection](#22-rate-limiting-and-abuse-protection)
23. [Database and Transaction Requirements](#23-database-and-transaction-requirements)
24. [Security Architecture](#24-security-architecture)
25. [CORS and HTTP Security Headers](#25-cors-and-http-security-headers)
26. [Health, Liveness and Readiness](#26-health-liveness-and-readiness)
27. [Environment Configuration](#27-environment-configuration)
28. [API Route Inventory](#28-api-route-inventory)
29. [Observability and Audit Logging](#29-observability-and-audit-logging)
30. [API Versioning and Compatibility](#30-api-versioning-and-compatibility)
31. [Testing and Contract Verification](#31-testing-and-contract-verification)
32. [Deployment and Operational Requirements](#32-deployment-and-operational-requirements)
33. [OpenAPI and API Client Documentation](#33-openapi-and-api-client-documentation)
34. [Implementation Status Registry](#34-implementation-status-registry)
35. [Production Readiness and Release Gate](#35-production-readiness-and-release-gate)
36. [Support and Governance](#36-support-and-governance)
37. [Document Control](#37-document-control)

—

## 1. Introduction and Scope

MedOrbits Global is an education, medical admissions, student services, career guidance, recruitment and global opportunities platform.

The API provides the intended application interface for communication between frontend applications, backend services, administrative interfaces, authorized integrations and external service providers.

### 1.1 Functional Domains

The API specification covers the following domains:

| Domain | Intended functionality |
|—|—|
| Authentication | Registration, login, logout, sessions and password recovery |
| User Management | Account information and profile management |
| Education | Courses, institutions and educational resources |
| Admissions | Applications, counselling and admission workflows |
| Documents | Secure upload, retrieval and document management |
| Payments | Payment orders, verification and transaction history |
| Subscriptions | Plans, billing and subscription lifecycle |
| Commerce | Shopping cart and wishlist |
| Careers | Career guidance, jobs and internships |
| Recruitment | Candidate and employer workflows |
| Notifications | User notifications and communication |
| Support | Support tickets and assistance |
| Publishing | Content creation and publication |
| Administration | Restricted platform management |
| Integrations | External providers and event-driven communication |

### 1.2 Intended Consumers

- MedOrbits frontend applications.
- Authorized administrative applications.
- Student and applicant interfaces.
- Counselling and support interfaces.
- Recruitment and employer interfaces.
- Approved external integrations.
- Authorized automated services.

### 1.3 Documentation Principles

1. Documented endpoints are not automatically implemented endpoints.
2. Server-side authorization is mandatory for protected resources.
3. Client-submitted prices, permissions and account roles must never be trusted.
4. Sensitive personal and applicant information must not be exposed through public endpoints.
5. All response structures must match the actual implementation.
6. Payment operations must be verified independently.
7. Webhook authenticity must be verified before processing.
8. Production endpoints must use HTTPS.
9. Database access must follow controlled query and transaction practices.
10. Security controls must be enforced server-side.
11. All material API changes must be reviewed for compatibility.
12. Production readiness requires appropriate implementation and verification evidence.

### 1.4 Normative Language

The terms below have the following meanings:

| Term | Meaning |
|—|—|
| MUST | Mandatory requirement |
| MUST NOT | Prohibited behavior |
| SHOULD | Recommended requirement unless a documented reason justifies an exception |
| SHOULD NOT | Discouraged behavior |
| MAY | Optional capability |

These terms define the intended contract and governance requirements. They do not prove that the corresponding implementation exists.

—

## 2. API Governance and Contract Standards

### 2.1 Contract Authority

This document describes the intended API contract.

The actual runtime behavior is determined by the deployed route definitions, controllers, middleware, validation schemas, database operations and integration configuration.

When implementation and documentation disagree:

1. Record the discrepancy.
2. Identify the intended behavior.
3. Review compatibility and security implications.
4. Approve the required implementation or documentation change.
5. Update the contract and verification evidence.

Do not silently document an unimplemented behavior as operational.

### 2.2 API Contract Ownership

API changes must follow the project’s contribution and review policies.

Changes affecting authentication, authorization, payments, document access, database schemas, API compatibility or deployment require the relevant additional authorization.

### 2.3 Endpoint Status

Every endpoint should be assigned an implementation status.

| Status | Definition |
|—|—|
| Proposed | Designed but not implemented |
| In Development | Implementation in progress |
| Implemented | Route and required implementation exist |
| Tested | Relevant tests have been executed |
| Verified | Contract and security behavior have been checked |
| Released | Included in a verified release |
| Deployed | Available in an identified environment |
| Deprecated | Scheduled for retirement |
| Removed | No longer supported |

An endpoint must not be marked production-ready based only on the existence of a route file.

### 2.4 Contract Change Management

Every material API change should document:

- Affected endpoint.
- Previous behavior.
- Updated behavior.
- Request and response changes.
- Authentication and authorization implications.
- Database implications.
- Client compatibility.
- Migration requirements.
- Test evidence.
- Release association.

—

## 3. Runtime and Architecture

### 3.1 Project Configuration

| Property | Configuration |
|—|—|
| Application | MedOrbits Global |
| Document Version | 4.0.0 |
| API Version | v1 |
| Runtime | Node.js >=22.19.0 |
| Package Manager | npm >=10.9.0 |
| Module System | ECMAScript Modules |
| Framework | Express 4 |
| Database | PostgreSQL |
| API Architecture | REST |
| Data Format | JSON |
| Character Encoding | UTF-8 |
| Payment Integration | Razorpay intended |
| Production Hostname | Requires deployment verification |

### 3.2 Architectural Responsibilities

The API should separate the following responsibilities:

| Layer | Responsibility |
|—|—|
| Route Layer | HTTP methods, paths and middleware composition |
| Middleware Layer | Authentication, authorization, rate limits and request processing |
| Validation Layer | Request and parameter validation |
| Controller Layer | HTTP request and response handling |
| Service Layer | Application business rules |
| Repository/Data Layer | Database interaction |
| Integration Layer | External providers and APIs |
| Error Layer | Centralized error classification and response generation |
| Observability Layer | Logging, metrics and request tracing |

Controllers should not independently bypass the application’s authorization or validation policies.

### 3.3 Architecture Requirements

- Validate external input before business operations.
- Keep database access outside unrelated HTTP presentation logic.
- Use centralized error handling.
- Use explicit transaction boundaries.
- Avoid circular module dependencies.
- Avoid exposing database implementation details.
- Separate optional integrations from core application availability.
- Keep route mounting consistent with the API versioning policy.

—

## 4. Base URLs and Routing

### 4.1 Proposed Production Base URL

```text
https://api.medorbits.in/api/v1
```

This is a proposed deployment convention.

The hostname and path must be confirmed against DNS, hosting, reverse proxy and deployment configuration before publication as an operational endpoint.

### 4.2 Local Development Base URL

```text
http://localhost:3000/api/v1
```

The actual port must match the server configuration.

### 4.3 API Prefix

The intended versioned API prefix is:

```text
/api/v1
```

The application must implement this prefix consistently.

For example, if a router is mounted as:

```javascript
app.use(‘/api/v1/auth’, authRouter);
```

then the endpoint:

```javascript
authRouter.get(‘/me’, controller);
```

is externally available as:

```http
GET /api/v1/auth/me
```

If the server instead mounts:

```javascript
app.use(‘/api’, apiRouter);
```

the final path depends on the paths declared inside `apiRouter`.

The versioning middleware alone does not establish the external URL prefix unless it explicitly modifies routing behavior.

### 4.4 Route Construction Rules

- Use lowercase resource names.
- Use plural nouns for collection resources.
- Use path parameters for resource identifiers.
- Use query parameters for filtering and pagination.
- Use POST for operations that create resources or perform defined actions.
- Use PATCH for partial resource modifications.
- Avoid ambiguous overlapping routes.
- Keep route definitions consistent with the documented API prefix.

### 4.5 Example

```http
GET /api/v1/auth/me
```

—

## 5. HTTP and Request Standards

### 5.1 Supported Methods

| Method | Purpose |
|—|—|
| GET | Retrieve resources |
| POST | Create resources or execute operations |
| PUT | Replace a resource |
| PATCH | Partially update a resource |
| DELETE | Remove a resource |
| OPTIONS | CORS preflight |

### 5.2 Request Headers

Standard JSON request:

```http
Accept: application/json
Content-Type: application/json
```

Authenticated request:

```http
Authorization: Bearer ACCESS_TOKEN
```

Request correlation:

```http
X-Request-ID: client-generated-correlation-id
```

The server should validate externally supplied correlation identifiers and generate its own trusted request identifier when necessary.

### 5.3 Content Types

| Content type | Intended use |
|—|—|
| `application/json` | Standard JSON requests and responses |
| `application/*+json` | Supported structured JSON media types |
| `multipart/form-data` | File upload requests |
| `application/octet-stream` | Binary downloads where supported |

The actual supported media types depend on route middleware and implementation.

### 5.4 Character Encoding

JSON requests and responses MUST use UTF-8.

### 5.5 Request Size Limits

Request size limits must be defined independently for:

- JSON request bodies.
- URL-encoded bodies.
- Multipart requests.
- Individual uploaded files.
- Total uploaded content.
- Webhook request bodies.

Oversized requests must be rejected before expensive processing.

### 5.6 Input Validation

All externally supplied input must be treated as untrusted.

Validation should cover:

- Request body.
- Path parameters.
- Query parameters.
- Headers where applicable.
- Uploaded file metadata.
- External provider payloads.
- Webhook events.

Validation errors must not expose internal implementation details.

### 5.7 Idempotency

Operations involving financial transactions or other non-repeatable side effects SHOULD support idempotency.

Recommended request header:

```http
Idempotency-Key: unique-client-generated-key
```

The server should:

1. Validate the key.
2. Associate it with the authenticated principal and operation.
3. Persist the operation result or processing state.
4. Return the original result for a valid repeated request.
5. Reject reuse of the same key with materially different request data.
6. Apply a documented retention period.
7. Handle concurrent requests safely.

Idempotency support must be verified before clients depend on it.

—

## 6. Standard Response Contract

The following response structure is the proposed common application contract.

The actual implementation must be checked against the response formatter and error middleware.

### 6.1 Success Response

```json
{
  “success”: true,
  “data”: {
    “message”: “Request completed successfully”
  },
  “meta”: {
    “requestId”: “req_example_001”,
    “timestamp”: “2026-12-18T10:00:00.000Z”
  }
}
```

### 6.2 Resource Response

```json
{
  “success”: true,
  “data”: {
    “id”: “usr_example_001”,
    “email”: “student@example.com”
  },
  “meta”: {
    “requestId”: “req_example_002”,
    “timestamp”: “2026-12-18T10:00:00.000Z”
  }
}
```

### 6.3 Collection Response

```json
{
  “success”: true,
  “data”: {
    “items”: [],
    “pagination”: {
      “page”: 1,
      “limit”: 10,
      “total”: 0,
      “pages”: 0
    }
  },
  “meta”: {
    “requestId”: “req_example_003”,
    “timestamp”: “2026-12-18T10:00:00.000Z”
  }
}
```

### 6.4 Response Requirements

- Return appropriate HTTP status codes.
- Use consistent field names.
- Use consistent error codes.
- Do not expose stack traces in production.
- Do not expose SQL queries or database credentials.
- Never return passwords or password hashes.
- Do not expose internal secrets.
- Include a request identifier when available.
- Use ISO 8601 timestamps.
- Avoid returning unnecessary personal information.
- Apply consistent serialization rules to dates and monetary values.

### 6.5 Monetary Values

Monetary values must be represented using a clearly documented unit and currency.

For payment APIs, integer minor units are preferred where supported by the provider.

Example:

```json
{
  “amount”: 99900,
  “currency”: “INR”
}
```

This represents ₹999.00 when the amount is specified in paise.

Never use floating-point arithmetic as the authoritative basis for financial calculations.

—

## 7. Error Handling

### 7.1 Standard Error Response

```json
{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “The submitted information is invalid”,
    “details”: [
      {
        “field”: “email”,
        “code”: “INVALID_FORMAT”,
        “message”: “Enter a valid email address”
      }
    ]
  },
  “meta”: {
    “requestId”: “req_example_004”,
    “timestamp”: “2026-12-18T10:00:00.000Z”
  }
}
```

The `details` array is optional.

### 7.2 Error Handling Rules

- Return safe, actionable error messages.
- Do not expose stack traces in production.
- Do not expose SQL statements.
- Do not reveal filesystem paths.
- Do not reveal internal environment variables.
- Do not expose authentication secrets.
- Log detailed diagnostics only in appropriately protected server-side logs.
- Use stable machine-readable error codes.
- Preserve the original request identifier through error handling.

### 7.3 Error Catalogue

| Error code | HTTP status | Meaning |
|—|—:|—|
| BAD_REQUEST | 400 | Malformed request |
| VALIDATION_ERROR | 400 | Invalid input |
| UNAUTHORIZED | 401 | Authentication required or invalid |
| FORBIDDEN | 403 | Insufficient permissions |
| CORS_ORIGIN_DENIED | 403 | Origin not permitted |
| NOT_FOUND | 404 | Resource not found |
| ROUTE_NOT_FOUND | 404 | Route not found |
| METHOD_NOT_ALLOWED | 405 | Unsupported method |
| CONFLICT | 409 | Resource conflict |
| IDEMPOTENCY_CONFLICT | 409 | Idempotency key reused inconsistently |
| PRECONDITION_FAILED | 412 | Request precondition failed |
| PAYLOAD_TOO_LARGE | 413 | Request exceeds size limit |
| UNSUPPORTED_MEDIA_TYPE | 415 | Unsupported content type |
| RATE_LIMIT_EXCEEDED | 429 | Too many requests |
| INTERNAL_SERVER_ERROR | 500 | Internal application error |
| BAD_GATEWAY | 502 | Upstream provider failure |
| SERVICE_UNAVAILABLE | 503 | Service temporarily unavailable |
| GATEWAY_TIMEOUT | 504 | Upstream operation timed out |

Payment business failures should use the appropriate HTTP status based on the actual operation and error semantics. Do not use HTTP 402 indiscriminately for every failed payment.

### 7.4 Error Classification

The application should distinguish:

- Client validation errors.
- Authentication failures.
- Authorization failures.
- Resource conflicts.
- Business-rule failures.
- Database failures.
- External provider failures.
- Infrastructure failures.
- Unexpected application exceptions.

—

## 8. Authentication and Session Management

**Implementation status:** Requires route, controller, token and middleware verification.

### 8.1 Authentication Header

```http
Authorization: Bearer ACCESS_TOKEN
```

Authenticated routes must validate:

- Token signature.
- Token expiration.
- Issuer and audience where configured.
- Required claims.
- Account status.
- Token revocation state where supported.

### 8.2 Registration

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

Expected status: `201 Created`

Illustrative response:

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

- Validate email and phone formats.
- Enforce password policy.
- Prevent duplicate account creation.
- Assign roles server-side.
- Apply registration rate limits.
- Follow the configured verification process.
- Never return the password or password hash.
- Prevent account enumeration where appropriate.

### 8.3 Login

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

Expected status: `200 OK`

Illustrative response:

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

Token delivery and storage must match the actual authentication architecture.

### 8.4 Logout

```http
POST /auth/logout
Authorization: Bearer ACCESS_TOKEN
```

Expected status: `200 OK`

The implementation must invalidate the applicable session or refresh-token family.

### 8.5 Current User

```http
GET /auth/me
Authorization: Bearer ACCESS_TOKEN
```

Returns the authenticated account’s permitted profile information.

### 8.6 Refresh Token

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
- Enforce expiration.
- Detect token reuse where supported.
- Revoke compromised token families.
- Bind tokens to the appropriate session.
- Protect token storage.
- Avoid logging tokens.

For browser authentication, secure HttpOnly cookies SHOULD be considered where supported by the architecture.

Cookie-based authentication must also account for CSRF protection, cookie scope and appropriate SameSite settings.

### 8.7 Forgot Password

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

The response must not reveal whether an account exists.

### 8.8 Reset Password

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

Reset tokens must:

- Be securely generated.
- Be stored in a protected form.
- Expire after a defined period.
- Be single-use.
- Be invalidated after successful use.
- Be protected against brute-force attempts.

### 8.9 Change Password

```http
POST /users/change-password
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “currentPassword”: “CurrentExamplePassword123!”,
  “newPassword”: “NewExamplePassword123!”
}
```

The current password must be verified before the password is changed.

—

## 9. Authorization and Access Control

### 9.1 Proposed Application Roles

| Role | Intended access |
|—|—|
| guest | Public resources |
| user | Basic authenticated services |
| student | Student and admission services |
| counselor | Assigned counselling workflows |
| recruiter | Authorized recruitment operations |
| content_manager | Content management |
| support | Authorized support operations |
| admin | Administrative operations |
| super_admin | Restricted platform administration |

These are proposed role definitions.

The actual role names and permissions must match the implemented authorization system.

### 9.2 Authorization Requirements

- Assign privileged roles only through trusted administrative workflows.
- Never accept an administrator role from public registration.
- Verify resource ownership before accessing personal records.
- Apply role-based and resource-based access control.
- Restrict sensitive administrative operations.
- Recheck permissions for every protected operation.
- Do not trust client-supplied user IDs as proof of ownership.
- Apply server-side account status restrictions.

### 9.3 Resource Ownership

An authenticated user may access only resources permitted by their role and ownership relationship.

For example:

- A student must not retrieve another student’s application.
- A user must not download another user’s private document.
- A candidate must not modify another candidate’s recruitment record.
- A recruiter must not access unrelated applicant information.
- Support personnel must access only records permitted by their assigned duties.

### 9.4 Administrative Access

Administrative endpoints should require:

- Valid authentication.
- Explicit administrative authorization.
- Appropriate resource-level permissions.
- Additional verification for high-impact operations where applicable.
- Audit logging.

### 9.5 Sensitive Operations

Consider additional verification for:

- Changing account email.
- Changing passwords.
- Modifying payment details.
- Changing privileged roles.
- Deleting sensitive records.
- Exporting personal information.
- Managing production settings.

—

## 10. User and Account Management

**Implementation status:** Requires route and controller verification.

### 10.1 Get Current Profile

```http
GET /users/me
Authorization: Bearer ACCESS_TOKEN
```

### 10.2 Update Current Profile

```http
PATCH /users/me
Authorization: Bearer ACCESS_TOKEN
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

The server must allowlist editable fields.

Fields such as account role, account status, internal permissions and administrative flags must not be modified through the general profile endpoint.

### 10.3 Account Settings

Proposed endpoints:

```http
GET   /users/me/settings
PATCH /users/me/settings
```

### 10.4 Account Deactivation

Proposed endpoint:

```http
POST /users/me/deactivation-request
```

### 10.5 Account Data Export

Proposed endpoint:

```http
POST /users/me/data-export
GET  /users/me/data-export/{exportId}
```

Data export must verify account ownership and apply appropriate privacy and access controls.

These endpoints are proposed and require implementation verification.

—

## 11. Educational Courses and Institutions

**Implementation status:** Requires route verification.

### 11.1 List Courses

```http
GET /courses?page=1&limit=10&category=medical
```

### 11.2 Get Course

```http
GET /courses/{courseId}
```

### 11.3 Search Colleges

```http
GET /colleges?state=West%20Bengal&course=MBBS
```

### 11.4 Get College Details

```http
GET /colleges/{collegeId}
```

### 11.5 Search Universities

```http
GET /universities?state=Assam
```

### 11.6 Get University Details

```http
GET /universities/{universityId}
```

### 11.7 Suggested Information Fields

- Institution name.
- Institution type.
- Location and state.
- Affiliation.
- Available courses.
- Admission eligibility.
- Published fee information.
- Official website.
- Recognition and accreditation information.
- Relevant academic year.
- Source and verification date.

### 11.8 Education Data Integrity

Admissions, examination, eligibility, fee and counselling information must be checked against authoritative sources.

Where appropriate, educational data should record:

- Source authority.
- Source publication date.
- Verification date.
- Effective academic year.
- Data status.
- Last reviewed date.

Do not present unverified information as an official institutional announcement.

—

## 12. Admissions and Applications

**Implementation status:** Requires application route, controller, validation and database verification.

### 12.1 Submit Application

```http
POST /applications
Authorization: Bearer ACCESS_TOKEN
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

Expected status: `201 Created`.

### 12.2 List My Applications

```http
GET /applications
Authorization: Bearer ACCESS_TOKEN
```

### 12.3 Get Application

```http
GET /applications/{applicationId}
Authorization: Bearer ACCESS_TOKEN
```

### 12.4 Update Application

```http
PATCH /applications/{applicationId}
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json
```

### 12.5 Submit Application

Where a draft and submission process are separate:

```http
POST /applications/{applicationId}/submit
Authorization: Bearer ACCESS_TOKEN
```

Submission must enforce required fields, document requirements and valid state transitions.

### 12.6 Application Status

| Status | Meaning |
|—|—|
| draft | Application not submitted |
| submitted | Application submitted |
| under_review | Awaiting review |
| documents_required | Additional documents required |
| approved | Application approved |
| rejected | Application rejected |
| withdrawn | Application withdrawn |

### 12.7 Application State Management

Status transitions must be controlled by server-side business rules.

The client must not directly assign privileged statuses.

The system should record:

- Previous status.
- New status.
- Authorized actor.
- Transition timestamp.
- Applicable reason.
- Relevant audit reference.

### 12.8 Application Security

- Verify applicant ownership.
- Restrict counsellor access to assigned applicants.
- Restrict administrative decisions to authorized personnel.
- Protect application documents.
- Prevent unauthorized status changes.
- Validate academic year and institution references.
- Maintain appropriate audit records.

—

## 13. Document Management

Documents may contain sensitive personal, educational and financial information.

**Implementation status:** Requires document route, storage, access-control and malware-scanning verification.

### 13.1 Upload Document

```http
POST /documents
Authorization: Bearer ACCESS_TOKEN
Content-Type: multipart/form-data
```

Form fields:

```text
applicationId
documentType
file
```

### 13.2 List Documents

```http
GET /documents
Authorization: Bearer ACCESS_TOKEN
```

### 13.3 Get Document Metadata

```http
GET /documents/{documentId}
Authorization: Bearer ACCESS_TOKEN
```

### 13.4 Download Document

```http
GET /documents/{documentId}/download
Authorization: Bearer ACCESS_TOKEN
```

### 13.5 Delete Document

```http
DELETE /documents/{documentId}
Authorization: Bearer ACCESS_TOKEN
```

### 13.6 Document Security Requirements

- Validate actual file content, not only extensions.
- Enforce upload-size limits.
- Generate server-side storage names.
- Store private documents outside public static directories.
- Scan uploaded files for malware where available.
- Verify document ownership before retrieval.
- Avoid exposing internal storage paths.
- Maintain document access audit logs.
- Enforce retention and deletion policies.
- Protect downloads from unauthorized sharing.
- Prevent path traversal and unsafe file resolution.
- Restrict access to document previews and thumbnails.

### 13.7 Document States

Proposed document states:

| State | Meaning |
|—|—|
| uploaded | File received |
| pending_scan | Security scanning pending |
| available | Approved for authorized access |
| rejected | File rejected |
| quarantined | File isolated for investigation |
| deleted | File removed or marked for deletion |

The actual states must match the document-processing implementation.

### 13.8 Temporary Download Links

If temporary download links are supported:

- They must expire.
- They must be restricted to the intended resource.
- They must not expose permanent storage credentials.
- They must not bypass required authorization.
- Their creation and use should be auditable where appropriate.

—

## 14. Payments and Financial Operations

**Payment provider:** Razorpay integration intended.

**Implementation status:** Requires payment route, controller, provider configuration, database transaction and webhook verification.

### 14.1 Create Payment Order

```http
POST /payments/create-order
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json
Idempotency-Key: unique-operation-key
```

Request:

```json
{
  “productId”: “product_example_001”,
  “quantity”: 1
}
```

The server must calculate the payable amount using trusted records.

A client-submitted amount must never be treated as authoritative.

### 14.2 Illustrative Order Response

```json
{
  “success”: true,
  “data”: {
    “orderId”: “order_example_001”,
    “amount”: 99900,
    “currency”: “INR”,
    “status”: “created”
  }
}
```

### 14.3 Payment Verification

```http
POST /payments/verify
Authorization: Bearer ACCESS_TOKEN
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

- Verify the provider signature using the official provider procedure.
- Match payment to the original order.
- Verify amount and currency.
- Verify payment status.
- Prevent duplicate processing.
- Maintain an auditable transaction record.
- Do not activate services based only on a browser callback.
- Handle concurrent verification attempts safely.

### 14.4 Payment History

```http
GET /payments/history?page=1&limit=10
Authorization: Bearer ACCESS_TOKEN
```

Users may access only their own payment records unless an authorized administrative workflow permits broader access.

### 14.5 Payment Status

Proposed internal states:

| State | Meaning |
|—|—|
| created | Order created |
| pending | Payment awaiting completion |
| authorized | Payment authorized by provider |
| captured | Payment captured |
| failed | Payment failed |
| cancelled | Order cancelled |
| refunded | Refund completed |
| partially_refunded | Partial refund completed |

The provider’s actual state model and internal mapping must be verified.

### 14.6 Financial Integrity

- Use integer minor units.
- Validate currency.
- Retrieve product and subscription prices from trusted records.
- Store provider transaction identifiers.
- Use database constraints for duplicate prevention.
- Apply idempotency.
- Use database transactions for local state changes.
- Reconcile provider events.
- Never trust browser-submitted payment success.
- Keep financial audit records.
- Avoid logging full payment credentials or sensitive payloads.

### 14.7 Refunds

Proposed endpoint:

```http
POST /payments/{paymentId}/refunds
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json
```

Refund operations must require appropriate administrative authorization and must verify the original transaction and provider state.

—

## 15. Subscriptions and Billing

**Implementation status:** Requires subscription module verification.

### 15.1 Available Plans

```http
GET /subscriptions/plans
```

### 15.2 My Subscription

```http
GET /subscriptions/my-subscription
Authorization: Bearer ACCESS_TOKEN
```

### 15.3 Create Subscription

```http
POST /subscriptions/create
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json
```

Request:

```json
{
  “planId”: “premium_annual”
}
```

The server must retrieve pricing and billing rules from trusted records.

### 15.4 Cancel Subscription

```http
POST /subscriptions/{subscriptionId}/cancel
Authorization: Bearer ACCESS_TOKEN
```

### 15.5 Subscription Lifecycle

Suggested internal states:

| Status | Meaning |
|—|—|
| pending | Awaiting activation |
| active | Currently active |
| past_due | Payment overdue |
| paused | Temporarily suspended |
| cancelled | Cancellation completed |
| expired | Subscription term ended |

### 15.6 Subscription Security

- Verify ownership.
- Validate current subscription status.
- Apply provider cancellation rules.
- Record subscription lifecycle events.
- Prevent duplicate billing operations.
- Verify payment before activation.
- Reconcile provider notifications.
- Do not trust client-submitted pricing.

Illustrative subscription prices must not be treated as confirmed commercial prices.

—

## 16. Shopping Cart and Wishlist

**Implementation status:** Requires route verification.

### 16.1 Add Cart Item

```http
POST /cart/items
Authorization: Bearer ACCESS_TOKEN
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

### 16.2 Get Cart

```http
GET /cart
Authorization: Bearer ACCESS_TOKEN
```

### 16.3 Update Cart Item

```http
PATCH /cart/items/{itemId}
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json
```

### 16.4 Remove Cart Item

```http
DELETE /cart/items/{itemId}
Authorization: Bearer ACCESS_TOKEN
```

### 16.5 Wishlist

Proposed endpoints:

```http
GET    /wishlist
POST   /wishlist/items
DELETE /wishlist/items/{itemId}
```

### 16.6 Commerce Requirements

- Validate item availability.
- Recalculate totals server-side.
- Enforce quantity limits.
- Verify ownership.
- Validate discounts and taxes using trusted records.
- Prevent duplicate cart operations where appropriate.
- Revalidate prices before checkout.
- Never rely on the client for final payable totals.

—

## 17. Career and Recruitment Services

**Implementation status:** Requires route verification.

### 17.1 Career Discovery

```http
GET /careers
GET /careers/{careerId}
```

### 17.2 Job Discovery

```http
GET /jobs
GET /jobs/{jobId}
```

### 17.3 Job Application

```http
POST /jobs/{jobId}/applications
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json
```

### 17.4 My Job Applications

```http
GET /jobs/applications
Authorization: Bearer ACCESS_TOKEN
```

### 17.5 Employer Services

Proposed endpoints:

```http
POST  /employers
GET   /employers/me
PATCH /employers/me
POST  /employers/jobs
GET   /employers/jobs
PATCH /employers/jobs/{jobId}
```

Employer operations must require verified and authorized employer access.

### 17.6 Candidate Information

Candidate records may contain sensitive information.

The API must:

- Verify candidate ownership.
- Restrict recruiter access.
- Apply appropriate consent and disclosure controls.
- Protect resumes and uploaded documents.
- Avoid exposing private candidate details through public listings.
- Maintain access records for sensitive operations.

—

## 18. Notifications and Support

**Implementation status:** Requires route verification.

### 18.1 Notifications

Proposed endpoints:

```http
GET   /notifications
GET   /notifications/unread-count
PATCH /notifications/{notificationId}/read
POST  /notifications/read-all
```

### 18.2 Support Tickets

```http
POST /support/tickets
GET  /support/tickets
GET  /support/tickets/{ticketId}
POST /support/tickets/{ticketId}/messages
```

### 18.3 Support Requirements

- Verify ticket ownership.
- Restrict internal support notes.
- Restrict access to authorized support personnel.
- Validate attachments.
- Prevent unauthorized ticket reassignment.
- Apply rate limits.
- Preserve relevant audit records.

### 18.4 Notification Security

Notifications must not disclose sensitive application, document or account information to unauthorized recipients.

—

## 19. Content Management and Publishing

**Implementation status:** Requires publishing route and authorization verification.

Proposed endpoints:

```http
GET    /publishing/articles
GET    /publishing/articles/{articleId}
POST   /publishing/articles
PATCH  /publishing/articles/{articleId}
DELETE /publishing/articles/{articleId}
POST   /publishing/articles/{articleId}/publish
```

### 19.1 Publishing Permissions

- Public users may retrieve published public content.
- Content managers may create and edit permitted content.
- Publication operations require appropriate authorization.
- Administrative actions must be audited.
- Draft and unpublished content must not be publicly accessible.

### 19.2 Educational Content Verification

Content involving admissions, fees, eligibility, counselling, examinations and institutions should include appropriate source verification.

Recommended metadata:

```json
{
  “sourceName”: “Official issuing authority”,
  “sourceUrl”: “https://example.org/“,
  “verifiedAt”: “2026-12-18T10:00:00.000Z”,
  “academicYear”: “2026-2027”,
  “verificationStatus”: “confirmed”
}
```

The example is illustrative. Do not use placeholder sources as authoritative records.

—

## 20. Webhooks and Event Processing

Webhooks are server-to-server integrations and must not depend on browser authentication.

**Implementation status:** Requires webhook route and provider-specific verification.

### 20.1 Payment Webhook

Proposed endpoint:

```http
POST /webhooks/payment
Content-Type: application/json
X-Razorpay-Signature: REDACTED_EXAMPLE_SIGNATURE
```

The actual signature header, event payload and event names must follow the configured provider’s official specification.

### 20.2 Webhook Verification

1. Obtain the raw request body where required.
2. Verify the provider signature.
3. Reject invalid signatures.
4. Validate the event structure.
5. Verify provider event identity.
6. Detect replay and duplicate events.
7. Persist event processing state.
8. Process events idempotently.
9. Reconcile payments with original orders.
10. Avoid activating subscriptions from unverified events.
11. Return appropriate HTTP responses.
12. Record processing failures for safe retry.

### 20.3 Webhook Processing States

Suggested states:

| State | Meaning |
|—|—|
| received | Event received |
| verified | Signature and structure verified |
| processing | Processing started |
| processed | Processing completed |
| failed | Processing failed |
| ignored | Event intentionally not processed |

### 20.4 Event Reliability

Webhook handling should account for:

- Duplicate delivery.
- Out-of-order delivery.
- Temporary provider failures.
- Application restarts.
- Database transaction failures.
- Concurrent event processing.
- Retry behavior.

Do not assume that a webhook is delivered exactly once or in chronological order.

### 20.5 Webhook Secrets

Webhook secrets must be stored in protected environment configuration.

They must never appear in:

- Public documentation.
- Source code.
- Client-side JavaScript.
- Application logs.
- Error responses.
- Test fixtures containing real credentials.

—

## 21. Pagination, Filtering and Sorting

### 21.1 Offset Pagination

Example:

```http
GET /payments/history?page=1&limit=10
```

Suggested parameters:

| Parameter | Default | Maximum |
|—|—:|—:|
| page | 1 | Implementation-defined |
| limit | 10 | 100 |

The maximum is a proposed policy and must be enforced by the implementation.

### 21.2 Pagination Response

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

### 21.3 Cursor Pagination

For large or frequently changing collections, cursor pagination may be preferable.

Example:

```http
GET /notifications?limit=20&cursor=opaque_cursor_value
```

A cursor must not expose sensitive internal database information.

### 21.4 Pagination Validation

- Page numbers must be positive integers.
- Limits must be positive integers.
- Maximum limits must be enforced.
- Invalid pagination values must return validation errors.
- Metadata must reflect the filtered result set.
- Ordering must be deterministic.
- Cursor values must be validated.

### 21.5 Filtering

Example:

```http
GET /payments/history?status=completed&month=2026-12
```

### 21.6 Sorting

Example:

```http
GET /payments/history?sortBy=createdAt&sortOrder=desc
```

Requirements:

- Use allowlists for sortable fields.
- Validate filter values.
- Parameterize database operations.
- Never concatenate untrusted values into SQL.
- Apply authorization before returning filtered records.
- Apply reasonable query complexity limits.

—

## 22. Rate Limiting and Abuse Protection

Rate limits must be applied according to endpoint sensitivity and operational risk.

### 22.1 Suggested Initial Policy

| Endpoint category | Suggested limit |
|—|—|
| Login | 5 attempts per minute per IP/account combination |
| Registration | 5 requests per hour per IP |
| Password Reset | 5 requests per hour per IP/account combination |
| General Unauthenticated API | 100 requests per 15 minutes per IP |
| General Authenticated API | 1,000 requests per 15 minutes per user |
| Payment Operations | Separate restrictive limits |
| Document Uploads | Separate size and frequency limits |
| Webhooks | Provider-aware controls and event deduplication |

These are recommendations, not verified server settings.

### 22.2 Rate Limit Responses

Example:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 60
```

### 22.3 Rate Limit Requirements

- Apply authentication-specific limits.
- Apply endpoint-specific limits.
- Use shared storage for distributed instances.
- Avoid relying exclusively on in-memory counters in multi-instance production.
- Consider account and IP dimensions.
- Avoid creating easy account-lockout denial-of-service conditions.
- Monitor unusual request patterns.

### 22.4 Trusted Proxy Configuration

If the application is behind a reverse proxy, configure Express proxy trust explicitly.

Do not blindly trust client-supplied forwarded IP headers.

—

## 23. Database and Transaction Requirements

**Database:** PostgreSQL.

The server’s database adapter is expected at:

```text
config/database.js
```

The actual implementation and export contract must be inspected before treating the example below as authoritative.

### 23.1 Database Adapter Responsibilities

The database layer should provide appropriate functions for:

- Connection initialization.
- Connection health.
- Query execution.
- Transaction handling.
- Graceful disconnection.
- Error classification.

### 23.2 Illustrative Adapter Interface

```javascript
export default {
  dialect: “postgres”,

  async connect() {
    // Establish the PostgreSQL connection.
  },

  async disconnect() {
    // Close the PostgreSQL connection.
  },

  getStatus() {
    // Return current connection status.
  }
};
```

This illustrates an interface only. It is not a complete database implementation.

### 23.3 Database Security

- Use parameterized queries.
- Validate input before database operations.
- Use transactions for multi-step financial operations.
- Enforce unique constraints where appropriate.
- Protect sensitive records.
- Avoid exposing database errors to clients.
- Use migrations for controlled schema changes.
- Back up production data securely.
- Use least-privilege database accounts.
- Separate migration permissions from ordinary application permissions where practical.

### 23.4 Transaction Requirements

Transactions should be considered for:

- Payment state changes.
- Subscription activation.
- Application submission.
- Document metadata updates.
- Financial ledger operations.
- Multi-record administrative changes.

### 23.5 Concurrency

Where concurrent updates are possible, consider:

- Database constraints.
- Row-level locking.
- Optimistic concurrency.
- Version columns.
- Idempotency keys.
- Unique provider event identifiers.

### 23.6 Migration Governance

Database migrations must:

1. Have unique identifiers.
2. Be version controlled.
3. Be executed in a defined order.
4. Be tested against representative data.
5. Document destructive operations.
6. Include appropriate backup considerations.
7. Document rollback limitations.
8. Be executed only in authorized environments.

—

## 24. Security Architecture

Security must be implemented across all API layers.

### 24.1 Authentication Security

- Use suitable password hashing.
- Protect session and refresh-token material.
- Validate token claims.
- Apply authentication rate limits.
- Support secure logout and revocation.
- Avoid account enumeration.
- Protect password recovery.

### 24.2 Authorization Security

- Enforce permissions on the server.
- Verify resource ownership.
- Restrict privileged operations.
- Apply least privilege.
- Avoid trusting client role claims without server verification.
- Protect administrative routes.

### 24.3 Input Security

- Validate all request data.
- Use parameterized SQL.
- Prevent unsafe object property assignment.
- Restrict upload types and sizes.
- Prevent path traversal.
- Sanitize user-generated content according to its output context.
- Avoid unsafe dynamic code execution.

### 24.4 Sensitive Data

Sensitive data may include:

- Password-related material.
- Authentication tokens.
- Applicant documents.
- Identity information.
- Contact information.
- Payment records.
- Candidate information.
- Private support communications.

The API must apply appropriate access controls, data minimization, retention and secure deletion practices.

### 24.5 Security Testing

Security testing should consider:

- Broken access control.
- Authentication weaknesses.
- Injection vulnerabilities.
- Sensitive data exposure.
- Server-side request forgery.
- Cross-site scripting.
- Cross-site request forgery.
- Insecure file handling.
- Rate-limit bypass.
- Business logic abuse.
- Webhook replay.
- Privilege escalation.

The applicable test scope depends on the endpoint and architecture.

—

## 25. CORS and HTTP Security Headers

The server references dedicated security modules:

```text
modules/security/helmet.js
modules/security/cors.js
modules/security/rateLimiter.js
```

The existence of these paths must be verified against the repository.

### 25.1 CORS Requirements

CORS configuration must:

- Use explicit trusted origins.
- Avoid wildcard origins when credentials are enabled.
- Restrict allowed methods.
- Restrict allowed headers.
- Handle preflight requests.
- Support configured frontend origins.
- Avoid treating CORS as an authentication mechanism.

### 25.2 Security Headers

Appropriate headers may include:

- Content-Security-Policy.
- Strict-Transport-Security.
- X-Content-Type-Options.
- Referrer-Policy.
- Frame protection.
- Cross-Origin-Resource-Policy.
- Cross-Origin-Opener-Policy.

The exact policy must be reviewed against frontend resources, browser behavior and deployment requirements.

### 25.3 HTTPS

Production API traffic must use HTTPS.

Sensitive cookies must use appropriate Secure settings.

HTTP-to-HTTPS behavior must be handled by the approved deployment architecture.

—

## 26. Health, Liveness and Readiness

The application server defines or is intended to define the following operational endpoints.

Their actual implementation must be verified.

### 26.1 Liveness

```http
GET /health/live
```

Purpose:

Indicate whether the application process is running.

Illustrative response:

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

### 26.2 Readiness

```http
GET /health/ready
```

Purpose:

Indicate whether the application is ready to serve requests.

Relevant checks may include:

- Startup completion.
- PostgreSQL connectivity.
- Shutdown state.
- Required dependency availability.
- Required initialization completion.

Optional integrations should not automatically make the entire application unavailable unless they are necessary for the relevant readiness definition.

### 26.3 General Health

```http
GET /health
```

Purpose:

Provide an overall health summary appropriate for operational monitoring.

### 26.4 Expected Status Codes

| Endpoint | Expected status |
|—|—|
| `/health/live` | 200 when the process is running |
| `/health/ready` | 200 when ready; otherwise 503 |
| `/health` | 200 when healthy; otherwise 503 |

### 26.5 Health Security

Health endpoints must not reveal:

- Database credentials.
- Internal filesystem paths.
- Environment secrets.
- Stack traces.
- Private user information.
- Sensitive integration configuration.

Detailed diagnostic information must remain in appropriately protected operational systems.

—

## 27. Environment Configuration

The following is an illustrative environment template.

It is not a verified list of every variable required by the application.

```dotenv
NODE_ENV=development

HOST=127.0.0.1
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

### 27.1 Configuration Requirements

- Store real credentials in a secure environment manager.
- Never commit production `.env` files.
- Validate required variables during startup.
- Never expose server secrets to frontend code.
- Use separate credentials for development, staging and production.
- Ensure variable names match actual configuration modules.
- Avoid hardcoded production secrets.
- Avoid logging sensitive environment values.

### 27.2 Configuration Validation

Application startup should fail safely when critical configuration is missing or invalid.

Configuration errors should identify the missing setting without exposing secret values.

### 27.3 Runtime Configuration

Runtime requirements must be synchronized with:

- Root `package.json`.
- Lockfile metadata.
- Deployment configuration.
- CI workflows.
- Runtime validation scripts.
- Relevant workspace package manifests.

—

## 28. API Route Inventory

The current server configuration references the following route modules.

This inventory must be rechecked against the actual `server.js` and route files before publication as a definitive route map.

### 28.1 Required Routes

| Mount path | Module |
|—|—|
| `/api` | `routes/chat.js` |
| `/api` | `routes/documents.js` |
| `/api` | `routes/enquiry.js` |
| `/api/publishing` | `modules/publishing/routes.js` |

These paths represent the documented server configuration. Their individual endpoint definitions require inspection.

### 28.2 Optional Routes

| Mount path | Module |
|—|—|
| `/api/auth` | `modules/auth/routes.js` |
| `/api/payments` | `modules/payment/routes.js` |
| `/api/subscriptions` | `modules/subscription/routes.js` |
| `/api/cart` | `modules/cart/routes.js` |
| `/api/wishlist` | `modules/wishlist/routes.js` |
| `/api/referral` | `modules/referral/routes.js` |
| `/api/notifications` | `modules/notifications/routes.js` |

Optional routes may be skipped when unavailable, according to the server’s startup policy.

Their absence must be observable and must not be misrepresented as a working API feature.

### 28.3 Route Verification Requirements

For every route module, verify:

1. File exists.
2. Module loads successfully.
3. Export is compatible with the mounting mechanism.
4. Controller functions are defined.
5. Required middleware is mounted.
6. Input validation is implemented.
7. Database operations are implemented.
8. Authentication is enforced where required.
9. Authorization is enforced.
10. Resource ownership is checked.
11. Error responses follow the actual API contract.
12. Relevant tests exist and pass.

### 28.4 Route Registry

A machine-readable endpoint registry SHOULD be maintained where practical.

Suggested fields:

```json
{
  “method”: “GET”,
  “path”: “/api/v1/auth/me”,
  “module”: “modules/auth/routes.js”,
  “authentication”: “required”,
  “authorization”: [“authenticated-user”],
  “status”: “requires-verification”
}
```

This is an illustrative registry entry, not evidence that the endpoint exists.

—

## 29. Observability and Audit Logging

Operational observability must support troubleshooting without exposing sensitive information.

### 29.1 Request Logging

Where appropriate, record:

- Request identifier.
- HTTP method.
- Route template.
- Response status.
- Processing duration.
- Timestamp.
- Environment.
- Relevant non-sensitive error classification.

Avoid recording full request bodies by default.

### 29.2 Sensitive Information Exclusion

Do not log:

- Passwords.
- Access tokens.
- Refresh tokens.
- Private keys.
- Database connection strings.
- Payment credentials.
- Webhook secrets.
- Complete sensitive applicant documents.
- Unnecessary personal information.

### 29.3 Audit Events

Sensitive operations should generate appropriate audit records.

Examples include:

- Authentication events.
- Role changes.
- Administrative operations.
- Application status changes.
- Document access.
- Payment state changes.
- Refund operations.
- Subscription cancellation.
- Account deactivation.
- Data export.

### 29.4 Audit Record Fields

A suitable audit record may include:

```json
{
  “eventId”: “audit_example_001”,
  “eventType”: “application.status_changed”,
  “actorId”: “usr_example_001”,
  “resourceType”: “application”,
  “resourceId”: “app_example_001”,
  “timestamp”: “2026-12-18T10:00:00.000Z”,
  “requestId”: “req_example_005”
}
```

Audit records must not be treated as a substitute for authorization enforcement.

### 29.5 Monitoring

Production monitoring should consider:

- Request volume.
- Error rates.
- Latency.
- Database availability.
- Connection pool utilization.
- Payment provider failures.
- Webhook processing failures.
- Upload processing failures.
- Authentication anomalies.
- Rate-limit activity.

—

## 30. API Versioning and Compatibility

### 30.1 Current Documented Version

```text
v1
```

### 30.2 Proposed Future Versions

```text
v2
v3
```

These are naming conventions, not commitments to future releases.

### 30.3 Breaking Changes

Breaking changes may include:

- Removing an endpoint.
- Changing request requirements.
- Changing response field types.
- Changing authentication requirements.
- Changing authorization behavior.
- Changing resource ownership rules.
- Changing data formats.
- Changing mandatory configuration.
- Changing error response contracts.

### 30.4 Non-Breaking Changes

Potentially non-breaking changes include:

- Adding optional response fields.
- Adding new independent endpoints.
- Adding supported filter options.
- Adding new resource capabilities.

Compatibility must be evaluated against actual clients and documented contracts.

### 30.5 Deprecation

Deprecated endpoints should include:

- Deprecation status.
- Replacement endpoint, where available.
- Migration instructions.
- Expected retirement date, only when approved.
- Relevant compatibility notes.

A deprecated endpoint must not be removed without following the applicable release and compatibility policy.

### 30.6 Version Consistency

Versioning must remain consistent between:

- API middleware.
- Route definitions.
- Frontend API clients.
- OpenAPI specifications.
- Integration tests.
- Deployment configuration.
- Release documentation.

—

## 31. Testing and Contract Verification

An endpoint must not be declared production-ready solely because its route file exists.

### 31.1 Required Verification

For each endpoint, verify:

- HTTP method and path.
- Request validation.
- Response schema.
- Authentication.
- Authorization.
- Resource ownership.
- Rate limiting.
- Error handling.
- Database behavior.
- Transaction behavior where applicable.
- Payment verification where applicable.
- Webhook signature verification where applicable.
- File access controls where applicable.
- Integration tests.
- Compatibility.

### 31.2 Test Categories

| Test category | Purpose |
|—|—|
| Unit | Validate individual business functions |
| Route | Validate route behavior and middleware |
| Integration | Validate interaction between components |
| Database | Validate persistence and transaction behavior |
| Authorization | Validate access boundaries |
| Security | Identify relevant security weaknesses |
| Contract | Verify documented request and response schemas |
| Webhook | Verify signature and event processing |
| Payment | Verify financial state transitions |
| End-to-End | Validate important application workflows |
| Performance | Evaluate behavior under defined load |
| Regression | Detect unintended behavior changes |

### 31.3 Repository Checks

The following commands are examples of repository validation scripts.

Use only commands that actually exist in the applicable `package.json`.

```bash
npm run check:runtime
npm run check:syntax
npm run check:typescript
npm run check:data
npm run check:migrations
npm run lint
npm test
```

### 31.4 Existing Test Commands

Where configured, the following project commands may be used:

```bash
npm run test:node
npm run test:db
npm run test:vitest:ci
npm run test:e2e
npm run test:coverage
```

### 31.5 API Checker

If `API-CHECK.sh` exists and supports the relevant commands:

```bash
bash API-CHECK.sh check
bash API-CHECK.sh routes
bash API-CHECK.sh schemas
bash API-CHECK.sh all
```

Live checks, where supported:

```bash
API_BASE_URL=http://127.0.0.1:3000 \
API_HEALTH_PATH=/health \
API_PREFIX=/api \
bash API-CHECK.sh live
```

These commands must be verified against the actual script interface before use.

### 31.6 Test Evidence

Record:

- Command executed.
- Runtime version.
- Environment.
- Test suite.
- Result.
- Failed or skipped tests.
- Known limitations.
- CI run or report reference.

Never claim that tests passed unless execution evidence exists.

—

## 32. Deployment and Operational Requirements

Production deployment must provide the controls appropriate to the application architecture.

### 32.1 Deployment Requirements

- HTTPS termination.
- Valid PostgreSQL connectivity.
- Correct CORS configuration.
- Secure environment variables.
- Correct proxy trust configuration.
- Health and readiness monitoring.
- Graceful shutdown handling.
- Private document storage.
- Centralized application logging.
- Database backup and recovery.
- Error monitoring.
- Appropriate resource and request limits.
- Controlled release procedures.

### 32.2 Deployment Safety

- Use authorized deployment credentials.
- Separate development, staging and production.
- Restrict production access.
- Avoid deploying unreviewed changes.
- Validate migrations before production execution.
- Maintain recovery procedures.
- Record release and deployment identifiers.
- Monitor application health after deployment.

### 32.3 Static File Exposure

The application must not expose private uploads, credentials, backups, logs, environment files or database files through public static hosting.

### 32.4 Graceful Shutdown

The application should:

1. Stop accepting new requests.
2. Complete or safely terminate in-flight operations.
3. Close database connections.
4. Stop background processing where appropriate.
5. Exit within the configured shutdown period.

Financial and document operations must not be left in an inconsistent state during shutdown.

—

## 33. OpenAPI and API Client Documentation

### 33.1 OpenAPI Specification

The project SHOULD maintain a machine-readable OpenAPI specification.

Suggested location:

```text
docs/api/openapi.yaml
```

The actual location may differ according to repository architecture.

### 33.2 OpenAPI Requirements

The specification should describe:

- API title and version.
- Base server URLs.
- Authentication schemes.
- Endpoint paths.
- HTTP methods.
- Request parameters.
- Request bodies.
- Response schemas.
- Error responses.
- Security requirements.
- Pagination.
- Webhook interfaces.
- Deprecation information.

### 33.3 Contract Consistency

The OpenAPI specification, this document and actual route implementations must remain consistent.

Where automated contract validation is available, it should be included in CI.

### 33.4 Client Generation

Generated API clients must use the verified OpenAPI specification.

Generated code must not be treated as authoritative when the specification is outdated or unverified.

—

## 34. Implementation Status Registry

The following registry describes the documentation status of the functional areas.

It does not certify that the endpoints exist.

| Domain | Documentation status | Verification required |
|—|—|—|
| Authentication | Specified | Routes, tokens and security |
| User Management | Specified | Routes and ownership |
| Courses | Specified | Data and routes |
| Colleges | Specified | Data and routes |
| Universities | Specified | Data and routes |
| Applications | Specified | Workflow and database |
| Documents | Specified | Storage and access control |
| Payments | Specified | Provider and financial integrity |
| Subscriptions | Specified | Billing and lifecycle |
| Cart | Specified | Commerce logic |
| Wishlist | Specified | Ownership and persistence |
| Careers | Specified | Route and data verification |
| Recruitment | Specified | Candidate and employer authorization |
| Notifications | Specified | Delivery and ownership |
| Support | Specified | Ticket access controls |
| Publishing | Specified | Publication permissions |
| Webhooks | Specified | Signature and event verification |
| Health | Referenced | Actual server implementation |

### 34.1 Verification Evidence

For each verified endpoint, maintain an internal record containing:

| Field | Description |
|—|—|
| Endpoint ID | Unique endpoint identifier |
| Method | HTTP method |
| Path | Full versioned route |
| Module | Source route module |
| Controller | Relevant controller |
| Middleware | Authentication, authorization and validation |
| Database | Relevant data operations |
| Tests | Relevant test references |
| Security Review | Review status |
| Environment | Verified environment |
| Release | Verified release association |

### 34.2 Status Restrictions

Do not mark an endpoint as:

- Tested without test evidence.
- Secure without an appropriate security review.
- Released without release evidence.
- Deployed without deployment evidence.
- Production-ready without satisfying the applicable release gate.

—

## 35. Production Readiness and Release Gate

An endpoint may be considered production-ready only when the applicable requirements have been satisfied.

### 35.1 Implementation

- [ ] Route exists and is mounted.
- [ ] Controller exists.
- [ ] Business logic is implemented.
- [ ] Database operations are implemented where required.
- [ ] Error handling is implemented.
- [ ] Required middleware is configured.

### 35.2 Validation and Contract

- [ ] Request validation is implemented.
- [ ] Response schema is verified.
- [ ] HTTP status codes are verified.
- [ ] Error codes match the documented contract.
- [ ] Pagination and filtering are validated.
- [ ] API documentation matches actual behavior.

### 35.3 Security

- [ ] Authentication is enforced where required.
- [ ] Authorization and ownership checks are enforced.
- [ ] Rate limiting is configured where applicable.
- [ ] Sensitive data is protected.
- [ ] Secrets are not exposed.
- [ ] Input validation is enforced.
- [ ] Relevant security tests have been executed.

### 35.4 Data and Integrations

- [ ] Database behavior is verified.
- [ ] Transactions are handled where required.
- [ ] Migration requirements are documented.
- [ ] External provider behavior is verified.
- [ ] Webhook signatures are verified where applicable.
- [ ] Idempotency is implemented where required.
- [ ] File access controls are verified where applicable.

### 35.5 Operational Readiness

- [ ] Relevant integration tests pass.
- [ ] Deployment configuration is verified.
- [ ] Health checks are verified.
- [ ] Logging and monitoring are configured.
- [ ] Backup and recovery requirements are documented.
- [ ] Operational limitations are recorded.
- [ ] Release approval is obtained.

### 35.6 Final Release Gate

Production readiness requires evidence for the applicable implementation, validation, security and operational requirements.

The presence of this checklist does not establish that any item has been completed.

—

## 36. Support and Governance

**Project:** MedOrbits Global  
**Website:** https://medorbits.in

Support email addresses, API status-page URLs and external developer portal URLs must be confirmed before publication.

Do not publish unverified contact addresses or service URLs.

### 36.1 Governance Requirements

API changes must comply with:

- Repository contribution authorization.
- Code review requirements.
- Security policies.
- Database migration governance.
- Release management.
- Privacy and data protection requirements.
- Deployment authorization.
- Compatibility requirements.

### 36.2 API Change Approval

The following changes require specific review:

- Authentication and authorization changes.
- Payment and subscription changes.
- Document access changes.
- Personal-data handling changes.
- Database schema changes.
- API version changes.
- External integration changes.
- Production configuration changes.
- Removal or deprecation of public endpoints.

### 36.3 Documentation Maintenance

Update this document when:

- An endpoint is introduced or removed.
- Request or response contracts change.
- Authentication requirements change.
- Permissions change.
- Database behavior materially changes.
- An integration is introduced or retired.
- A breaking change is approved.
- A release changes the supported API contract.

—

## 37. Document Control

| Property | Value |
|—|—|
| Project | MedOrbits Global |
| Document | API.md |
| Document Version | 4.0.0 |
| API Contract Version | v1 |
| Runtime Baseline | Node.js >=22.19.0 |
| Package Manager | npm >=10.9.0 |
| Module System | ESM |
| Backend Framework | Express 4 |
| Database | PostgreSQL |
| API Architecture | REST |
| Primary Media Type | application/json |
| Payment Provider | Razorpay integration intended |
| Documentation Status | Advanced specification |
| Implementation Verification | Pending |
| Production Approval | Pending |

### Final Documentation Requirement

Before publishing this document as the authoritative API contract, verify it against:

1. Actual `server.js` route mounting.
2. Every route module and controller.
3. Authentication and authorization middleware.
4. Validation schemas.
5. Database adapters and migrations.
6. Payment and webhook integrations.
7. Error-handling middleware.
8. Environment configuration.
9. Automated tests.
10. Deployment configuration.

Remove or revise proposed endpoints that are not part of the approved implementation.

Do not represent planned functionality as deployed functionality.

Every published endpoint must accurately describe its implemented method, path, request, response, security requirements and operational behavior.

—

**MedOrbits Global**

*Education | Admissions | Student Services | Careers | Recruitment*

**Study | Work | Grow**

*End of Document*
