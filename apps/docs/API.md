# MEDORBITS GLOBAL
# API ARCHITECTURE & DEVELOPER DOCUMENTATION

**Document:** `apps/docs/API.md`  
**Policy:** MO-API-001  
**Version:** 3.0.0  
**Status:** Development  
**Runtime:** Node.js >=22.13.0  
**Package Manager:** npm >=10.8.0  
**Module System:** ECMAScript Modules (ESM)  
**Database:** PostgreSQL  
**Architecture:** Modular Serverless API  

—

## 1. PURPOSE

This document defines the API architecture and implementation
standards for MedOrbits Global.

The API layer provides secure communication between the
MedOrbits frontend, application services, database,
payment providers, and external integrations.

Primary responsibilities:

- Student admission enquiries.
- Contact form processing.
- Application management.
- Payment processing.
- Payment verification.
- Secure document delivery.
- Health monitoring.
- Database connectivity.
- Authentication and authorization.
- Input validation.
- Error handling.
- Operational monitoring.

All API operations must follow centralized security,
validation, and response-handling standards.

—

## 2. ARCHITECTURE

The API follows a modular architecture.

```text
apps/
│
├── api/
│   │
│   ├── _lib/
│   │   ├── http.js
│   │   ├── db.js
│   │   ├── auth.js
│   │   ├── validation.js
│   │   ├── errors.js
│   │   └── security.js
│   │
│   ├── health/
│   │   └── index.js
│   │
│   ├── contact/
│   │   └── index.js
│   │
│   ├── lead/
│   │   └── index.js
│   │
│   ├── payment/
│   │   └── index.js
│   │
│   └── download/
│       └── index.js
│
├── docs/
│   ├── API.md
│   ├── SECURITY.md
│   └── DEPLOYMENT.md
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── security/
│
├── manifest.json
├── package.json
├── package-lock.json
└── eslint.config.js
```

This is the target architecture. Actual endpoint availability
must be verified against the deployed source files.

—

## 3. API DESIGN PRINCIPLES

All API endpoints must follow these principles:

1. REST-oriented endpoint design.
2. Consistent HTTP methods.
3. Strict request validation.
4. Server-side authorization.
5. Parameterized database queries.
6. Controlled error responses.
7. Secure credential management.
8. Payment signature verification.
9. Resource ownership enforcement.
10. Appropriate rate limiting.
11. Structured operational logging.
12. Backward-compatible API evolution.

### API Base Path

Production:

`https://medorbits.in/api`

Development:

`http://localhost:3000/api`

The actual deployment routing configuration must map these
paths to the corresponding serverless functions.

—

## 4. ENDPOINT REGISTRY

The following endpoints describe the intended API contract.

| Method | Endpoint | Purpose |
|—|—|—|
| GET | `/health` | Application health |
| POST | `/contact` | Contact enquiries |
| POST | `/lead` | Admission enquiries |
| POST | `/payment` | Payment operations |
| GET | `/download` | Secure document delivery |

Additional routes may be introduced through controlled
architecture updates.

### 4.1 Health Endpoint

**Endpoint:** `GET /api/health`

Purpose:

- Verify API availability.
- Check application runtime.
- Report operational status.
- Support deployment health checks.

Example response:

```json
{
  “success”: true,
  “status”: “healthy”,
  “service”: “medorbits-api”,
  “version”: “3.0.0”
}
```

Security:

- Do not expose database credentials.
- Do not expose environment variables.
- Do not expose internal stack traces.
- Keep public health information minimal.

Detailed database readiness checks should use a restricted
health endpoint or internal monitoring mechanism.

### 4.2 Contact Endpoint

**Endpoint:** `POST /api/contact`

Purpose:

Receive and process general enquiries.

Example request:

```json
{
  “name”: “Student Name”,
  “email”: “student@example.com”,
  “phone”: “+919876543210”,
  “subject”: “Admission Enquiry”,
  “message”: “I need information about MBBS admission.”
}
```

Validation requirements:

- Name is required.
- Email must be valid.
- Phone must satisfy the configured format.
- Subject must not be empty.
- Message length must be restricted.
- Request payload size must be limited.

Example response:

```json
{
  “success”: true,
  “message”: “Your enquiry has been received.”
}
```

Do not expose internal contact records in the response.

### 4.3 Lead Endpoint

**Endpoint:** `POST /api/lead`

Purpose:

Register prospective student admission enquiries.

Supported enquiry categories may include:

- MBBS
- BDS
- BAMS
- BHMS
- BUMS
- Nursing
- Paramedical
- Allied Health Sciences
- Undergraduate programmes
- Postgraduate programmes

Example request:

```json
{
  “studentName”: “Student Name”,
  “email”: “student@example.com”,
  “phone”: “+919876543210”,
  “course”: “MBBS”,
  “state”: “West Bengal”,
  “admissionYear”: 2027,
  “source”: “website”
}
```

Validation:

- Verify mandatory fields.
- Validate course identifiers.
- Validate admission year.
- Sanitize user-provided strings.
- Apply duplicate-submission controls.
- Apply rate limiting.

Admission leads must not automatically be treated
as confirmed admissions.

### 4.4 Payment Endpoint

**Endpoint:** `POST /api/payment`

Purpose:

Manage payment-related operations.

Supported payment providers:

- Razorpay
- Stripe

Payment operations may include:

- Create payment order.
- Retrieve payment status.
- Verify payment.
- Process payment callbacks.
- Handle provider webhook events.

Example conceptual request:

```json
{
  “action”: “create”,
  “provider”: “razorpay”,
  “applicationId”: “APP-2027-0001”,
  “amount”: 2500,
  “currency”: “INR”
}
```

Important:

The server must determine the payable amount from trusted
application or pricing records.

The browser-supplied amount must never be trusted.

Payment verification requirements:

1. Validate the request.
2. Authenticate the operation where required.
3. Retrieve the trusted payment order.
4. Verify the provider signature.
5. Confirm the amount and currency.
6. Confirm the payment order association.
7. Prevent duplicate processing.
8. Record the payment state.
9. Return a controlled response.

Webhook requirements:

- Verify the original request signature.
- Preserve the raw request body when required by the provider.
- Validate event identifiers.
- Implement idempotent processing.
- Handle duplicate webhook delivery.
- Record event-processing status.
- Never mark a payment successful merely because
  the browser reports success.

Payment states should be managed consistently.

Recommended states:

- CREATED
- PENDING
- AUTHORIZED
- CAPTURED
- FAILED
- REFUNDED
- CANCELLED

Allowed state transitions must be enforced server-side.

### 4.5 Download Endpoint

**Endpoint:** `GET /api/download`

Purpose:

Provide authorized access to stored documents.

Potential document categories:

- Educational certificates.
- Identity documents.
- Admission application files.
- Supporting certificates.
- Payment receipts.
- Official brochures.
- Other authorized attachments.

Security requirements:

- Authenticate private-document requests.
- Verify resource ownership.
- Verify document permissions.
- Validate document identifiers.
- Use safe storage identifiers.
- Prevent path traversal.
- Avoid exposing physical storage paths.
- Apply download rate limits.
- Record security-relevant access events.

Private documents must never be exposed through unrestricted
public URLs.

The download endpoint must not accept arbitrary filesystem
paths from clients.

—

## 5. HTTP METHODS

| Method | Intended operation |
|—|—|
| GET | Retrieve information |
| POST | Create or process resources |
| PUT | Replace a resource |
| PATCH | Partially update a resource |
| DELETE | Remove an authorized resource |

Only methods explicitly implemented by an endpoint
should be accepted.

Unsupported methods should return:

`405 Method Not Allowed`

—

## 6. RESPONSE STANDARDS

All JSON endpoints should follow a consistent response
structure.

### Successful Response

```json
{
  “success”: true,
  “message”: “Request completed successfully.”,
  “data”: {}
}
```

### Validation Error

```json
{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “Please check the submitted information.”
  }
}
```

### Authentication Error

```json
{
  “success”: false,
  “error”: {
    “code”: “UNAUTHORIZED”,
    “message”: “Authentication is required.”
  }
}
```

### Authorization Error

```json
{
  “success”: false,
  “error”: {
    “code”: “FORBIDDEN”,
    “message”: “You do not have permission to perform this action.”
  }
}
```

### Server Error

```json
{
  “success”: false,
  “error”: {
    “code”: “INTERNAL_SERVER_ERROR”,
    “message”: “An unexpected error occurred.”
  }
}
```

### HTTP Status Codes

| Code | Meaning |
|—|—|
| 200 | Successful request |
| 201 | Resource created |
| 202 | Request accepted |
| 204 | Successful operation without response body |
| 400 | Invalid request |
| 401 | Authentication required |
| 403 | Permission denied |
| 404 | Resource not found |
| 405 | Method not allowed |
| 409 | Resource conflict |
| 413 | Payload too large |
| 415 | Unsupported media type |
| 422 | Semantic validation failure |
| 429 | Rate limit exceeded |
| 500 | Internal server error |
| 502 | External provider failure |
| 503 | Service unavailable |

—

## 7. REQUEST VALIDATION

Every externally supplied value must be treated as untrusted.

Validation must cover:

- Request body.
- Query parameters.
- Route parameters.
- Headers.
- Uploaded files.
- Webhook payloads.
- External service responses.

Validation rules:

1. Verify the expected data type.
2. Restrict string lengths.
3. Validate email addresses.
4. Validate phone numbers.
5. Restrict allowed enumeration values.
6. Validate numeric ranges.
7. Reject unexpected input where appropriate.
8. Apply request size limits.
9. Avoid unsafe type coercion.
10. Use consistent validation errors.

Validation must happen before database writes
or external payment operations.

—

## 8. DATABASE INTEGRATION

Database engine:

PostgreSQL

Node.js driver:

`pg`

Centralized database module:

`api/_lib/db.js`

Requirements:

- Use connection pooling.
- Use parameterized queries.
- Configure connection timeouts.
- Use transactions for related operations.
- Release checked-out clients.
- Handle database connection failures.
- Avoid logging sensitive query parameters.
- Restrict database permissions.

Example parameterized query:

```javascript
const result = await pool.query(
  `
    SELECT id, email
    FROM users
    WHERE id = $1
    LIMIT 1
  `,
  [userId]
);
```

Never construct SQL statements by directly concatenating
untrusted user input.

### Transactions

Payment updates and other related database operations
must use appropriate transaction boundaries.

A transaction should be rolled back if an operation fails.

—

## 9. AUTHENTICATION AND AUTHORIZATION

Private API operations must enforce authentication.

Supported user categories may include:

- Student
- Counsellor
- Recruiter
- Administrator
- Super Administrator

Authorization requirements:

- Verify the authenticated identity.
- Verify account status.
- Verify user role.
- Verify resource ownership.
- Enforce permissions server-side.
- Protect administrative operations.
- Reject unauthorized resource access.

Frontend visibility is not authorization.

Every protected API operation must independently
enforce the appropriate permissions.

—

## 10. SECURITY REQUIREMENTS

The API must follow secure implementation practices.

### Application Security

- HTTPS in production.
- Input validation.
- Output encoding where applicable.
- Secure authentication.
- Server-side authorization.
- Request size limits.
- Rate limiting.
- Safe error handling.
- Secure session management.

### Payment Security

- Verify provider signatures.
- Validate payment amounts.
- Validate currency.
- Enforce idempotency.
- Protect webhook endpoints.
- Prevent replay and duplicate processing.
- Never store card CVV or banking credentials.

### File Security

- Restrict file size.
- Validate file type and content.
- Use generated storage names.
- Prevent path traversal.
- Use private storage.
- Enforce download permissions.
- Scan uploaded files where available.

### Secret Management

Secrets must be supplied through deployment
environment configuration.

Never commit:

- DATABASE_URL credentials.
- JWT secrets.
- Session secrets.
- Razorpay secrets.
- Stripe secrets.
- SMTP passwords.
- Private API keys.

—

## 11. RATE LIMITING

Public endpoints must implement appropriate rate limits.

Recommended policy categories:

| Endpoint | Policy |
|—|—|
| Health | Lightweight availability control |
| Contact | Strict submission limit |
| Lead | Strict submission limit |
| Payment | User and operation-based limit |
| Download | User and resource-based limit |

Actual numerical limits must be configured according
to traffic, deployment infrastructure, and abuse risk.

Rate limits should use a shared store when the deployment
runs multiple independent serverless instances.

In-memory counters alone are not reliable for distributed
serverless deployments.

—

## 12. LOGGING AND MONITORING

Logs should support:

- Request correlation.
- Operational troubleshooting.
- Error investigation.
- Payment-event reconciliation.
- Security-event auditing.
- External service monitoring.

Recommended log fields:

```json
{
  “timestamp”: “2026-12-15T00:00:00.000Z”,
  “level”: “info”,
  “service”: “medorbits-api”,
  “event”: “request_completed”,
  “requestId”: “request-id”,
  “statusCode”: 200
}
```

Never log:

- Passwords.
- Authentication tokens.
- Full payment credentials.
- Secret environment variables.
- Sensitive document contents.
- Unnecessary personal information.

—

## 13. API TESTING

All API modules must have automated tests.

### Unit Tests

Verify:

- Input validation.
- Response formatting.
- Error handling.
- Authentication helpers.
- Utility functions.

### Integration Tests

Verify:

- PostgreSQL connectivity.
- Database operations.
- Contact submission.
- Lead registration.
- Payment workflow.
- Document authorization.

### Security Tests

Verify:

- Unauthorized access rejection.
- Role-based access restrictions.
- Resource ownership.
- SQL injection resistance.
- Invalid webhook signatures.
- Duplicate payment event handling.
- Path traversal prevention.
- Request size limits.
- Rate limiting.

### Test Commands

Execute from the apps directory:

```bash
npm run check
npm run lint
npm test
npm run audit
```

Run only scripts that exist in the package configuration.

Use an isolated test database and mocked payment providers.

Never execute automated payment tests against live
payment credentials.

—

## 14. DEPLOYMENT REQUIREMENTS

Before production deployment:

- Confirm the serverless routing configuration.
- Confirm Node.js runtime compatibility.
- Install dependencies from the lockfile.
- Configure environment variables.
- Verify PostgreSQL connectivity.
- Apply database migrations.
- Verify payment webhook configuration.
- Verify private document storage.
- Run automated tests.
- Run ESLint.
- Run dependency security audits.
- Verify health monitoring.
- Verify production HTTPS.

The directory structure alone does not guarantee
that the hosting provider recognizes these endpoints.

The deployment adapter must explicitly map each
endpoint to its serverless function.

—

## 15. VERSIONING AND CHANGE MANAGEMENT

API contract changes must be documented.

Changes should be classified as:

### Patch

- Documentation corrections.
- Non-breaking internal fixes.
- Compatible error-handling improvements.

### Minor

- New optional fields.
- New backward-compatible endpoints.
- Additional supported operations.

### Major

- Breaking request changes.
- Breaking response changes.
- Removed endpoints.
- Incompatible authentication changes.

Existing integrations must not be broken without
a documented migration strategy.

—

## 16. IMPLEMENTATION STATUS

The following checklist tracks the intended implementation.

| Component | Requirement |
|—|—|
| Health API | Operational health endpoint |
| Contact API | Validated enquiry processing |
| Lead API | Admission enquiry processing |
| Payment API | Secure payment lifecycle |
| Download API | Authorized document delivery |
| HTTP utilities | Centralized responses |
| Database | PostgreSQL connection pooling |
| Authentication | Server-side identity verification |
| Validation | Centralized request validation |
| Security | Shared security controls |
| Testing | Automated test coverage |

Do not mark a component operational until its source,
configuration, and tests have been verified.

—

## 17. MAINTENANCE POLICY

All changes must:

1. Preserve existing functionality.
2. Follow the repository architecture.
3. Maintain compatibility with root configuration.
4. Include appropriate validation.
5. Include relevant automated tests.
6. Protect user information.
7. Maintain database consistency.
8. Document API contract changes.
9. Avoid unnecessary dependencies.
10. Pass CI validation.

Changes to payment, authentication, document access,
and database operations require additional security review.

—

## 18. OFFICIAL REFERENCES

- Next.js Documentation:
  https://nextjs.org/docs

- Node.js Documentation:
  https://nodejs.org/docs

- PostgreSQL Documentation:
  https://www.postgresql.org/docs/

- node-postgres:
  https://node-postgres.com/

- Stripe API:
  https://docs.stripe.com/api

- Razorpay API:
  https://razorpay.com/docs/api/

- OWASP API Security:
  https://owasp.org/www-project-api-security/

—

**MEDORBITS GLOBAL**

API Architecture and Developer Documentation

Policy: MO-API-001  
Version: 3.0.0  
Document: `apps/docs/API.md`  
Runtime: Node.js >=22.13.0  
Database: PostgreSQL  
Status: Development

END OF DOCUMENT
