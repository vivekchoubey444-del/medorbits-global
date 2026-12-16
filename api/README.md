# MedOrbits API — Documentation

**Directory:** `api/`  
**Project:** MedOrbits Global  
**Category:** API Architecture and Integration  
**Purpose:** Define API standards, endpoint conventions, authentication, validation, security, error handling and integration contracts for the MedOrbits platform.

—

## 1. API Architecture

MedOrbits uses a modular, versioned REST API architecture.

The API provides services for:

- User authentication and authorization.
- User profiles and account management.
- Educational courses and programmes.
- Colleges and universities.
- Medical admissions and counselling.
- NEET UG information and datasets.
- Applications and application workflows.
- Document management and verification.
- Payments and transactions.
- Scholarships and financial assistance.
- Career guidance and recruitment.
- Notifications and communications.
- Analytics and reporting.
- Administrative operations.
- Platform configuration and system health.

The API must remain independent of individual frontend implementations.

## 2. Recommended Directory Structure

```text
api/
├── README.md
├── openapi/
│   ├── openapi.yaml
│   ├── schemas/
│   │   └── .gitkeep
│   ├── paths/
│   │   └── .gitkeep
│   └── examples/
│       └── .gitkeep
├── contracts/
│   └── .gitkeep
├── postman/
│   └── .gitkeep
├── collections/
│   └── .gitkeep
├── environments/
│   └── .gitkeep
├── mocks/
│   └── .gitkeep
└── changelog/
    └── .gitkeep
```

This directory contains API documentation and integration artifacts. Runtime route handlers, controllers, services and repositories remain in their designated application directories.

## 3. API Versioning

All public API endpoints should use explicit versioning.

Base path:

```text
/api/v1
```

Example:

```text
GET    /api/v1/courses
GET    /api/v1/colleges
GET    /api/v1/universities
POST   /api/v1/applications
GET    /api/v1/applications/:id
PATCH  /api/v1/applications/:id
GET    /api/v1/users/me
```

Versioning rules:

- Avoid breaking changes within an existing API version.
- Introduce a new version for incompatible changes.
- Maintain documented deprecation periods.
- Keep version-specific contracts available.
- Do not expose internal database structure through API responses.

## 4. API Response Standards

Use consistent JSON response structures.

### Successful response

```json
{
  “success”: true,
  “message”: “Request completed successfully.”,
  “data”: {},
  “meta”: {
    “timestamp”: “2026-12-16T12:00:00.000Z”,
    “requestId”: “request-id”
  }
}
```

### Collection response

```json
{
  “success”: true,
  “message”: “Records retrieved successfully.”,
  “data”: [],
  “pagination”: {
    “page”: 1,
    “limit”: 20,
    “total”: 0,
    “totalPages”: 0,
    “hasNextPage”: false,
    “hasPreviousPage”: false
  },
  “meta”: {
    “timestamp”: “2026-12-16T12:00:00.000Z”,
    “requestId”: “request-id”
  }
}
```

### Error response

```json
{
  “success”: false,
  “message”: “The request could not be processed.”,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “details”: []
  },
  “meta”: {
    “timestamp”: “2026-12-16T12:00:00.000Z”,
    “requestId”: “request-id”
  }
}
```

Never expose stack traces, database errors, SQL statements, credentials or internal filesystem paths in production responses.

## 5. HTTP Status Codes

| Status | Meaning | Typical use |
|—|—|—|
| `200` | OK | Successful retrieval or update |
| `201` | Created | Resource created |
| `202` | Accepted | Asynchronous operation accepted |
| `204` | No Content | Successful operation without response body |
| `400` | Bad Request | Malformed request |
| `401` | Unauthorized | Missing or invalid authentication |
| `403` | Forbidden | Insufficient permissions |
| `404` | Not Found | Resource unavailable |
| `405` | Method Not Allowed | Unsupported HTTP method |
| `409` | Conflict | Duplicate or conflicting operation |
| `413` | Content Too Large | Upload exceeds configured limits |
| `415` | Unsupported Media Type | Unsupported content format |
| `422` | Unprocessable Content | Validation failure |
| `429` | Too Many Requests | Rate limit exceeded |
| `500` | Internal Server Error | Unexpected server failure |
| `502` | Bad Gateway | Upstream service failure |
| `503` | Service Unavailable | Temporary service outage |
| `504` | Gateway Timeout | Upstream timeout |

## 6. HTTP Method Conventions

| Method | Operation | Expected behavior |
|—|—|—|
| `GET` | Retrieve | Read resources without mutation |
| `POST` | Create | Create a resource or initiate an operation |
| `PUT` | Replace | Replace a resource representation |
| `PATCH` | Update | Partially update a resource |
| `DELETE` | Delete | Delete or deactivate a resource |

Use idempotent behavior where appropriate. Document operations that have external side effects.

## 7. Authentication and Authorization

Protected endpoints must use the authentication mechanism configured by the application.

Requirements:

- Validate authentication credentials on protected routes.
- Enforce authorization at the service or policy layer.
- Apply role-based access control.
- Validate resource ownership.
- Use short-lived access tokens where applicable.
- Secure refresh-token handling.
- Revoke sessions when necessary.
- Protect administrative endpoints separately.
- Never store plaintext passwords or tokens.
- Never place secrets in query parameters.

Suggested application roles:

| Role | Responsibility |
|—|—|
| `guest` | Access public resources |
| `student` | Manage personal account and applications |
| `counsellor` | Handle assigned counselling workflows |
| `institution` | Manage authorized institutional information |
| `recruiter` | Access permitted recruitment features |
| `reviewer` | Review assigned records |
| `admin` | Manage authorized platform operations |
| `super_admin` | Perform restricted platform administration |

These are logical role examples. The actual role names and permissions must match the application’s authorization configuration.

## 8. Input Validation

Every incoming request must be validated.

Validate:

- Request body.
- URL parameters.
- Query parameters.
- Headers where relevant.
- Uploaded files.
- Content types.
- Data lengths.
- Numeric ranges.
- Enumerated values.
- Date and time formats.
- Resource ownership.
- Cross-field business rules.

Security requirements:

- Use parameterized database queries.
- Prevent SQL injection.
- Prevent cross-site scripting.
- Prevent mass assignment.
- Validate uploaded file contents.
- Reject unexpected writable fields.
- Normalize and sanitize input where appropriate.
- Never trust frontend validation alone.

## 9. Pagination, Filtering and Sorting

Collection endpoints should support bounded pagination.

Example:

```text
GET /api/v1/applications?page=1&limit=20
```

Filtering example:

```text
GET /api/v1/applications?status=under_review
```

Search example:

```text
GET /api/v1/colleges?search=medical
```

Sorting example:

```text
GET /api/v1/courses?sortBy=name&sortOrder=ASC
```

Requirements:

- Define a default page size.
- Enforce a maximum page size.
- Validate page numbers and offsets.
- Allowlist sortable fields.
- Allowlist filterable fields.
- Use stable ordering.
- Avoid unbounded collection responses.

## 10. Core API Modules

Recommended endpoint groups:

| Module | Base endpoint | Responsibility |
|—|—|—|
| Authentication | `/auth` | Login, registration, sessions |
| Users | `/users` | Account and profile management |
| Courses | `/courses` | Course catalogue |
| Colleges | `/colleges` | College directory |
| Universities | `/universities` | University directory |
| Admissions | `/admissions` | Admission information and workflows |
| Applications | `/applications` | Application lifecycle |
| Documents | `/documents` | Document submission and verification |
| Counselling | `/counselling` | Counselling processes |
| Scholarships | `/scholarships` | Scholarship information |
| Payments | `/payments` | Payment operations |
| Notifications | `/notifications` | User notifications |
| Careers | `/careers` | Career guidance and job services |
| Recruitment | `/recruitment` | Recruitment workflows |
| Analytics | `/analytics` | Reports and platform metrics |
| Admin | `/admin` | Administrative operations |
| Health | `/health` | Service availability |

The endpoint groups are architectural recommendations. Implement only modules backed by actual routes and services.

## 11. Security Requirements

All production APIs must follow these security principles:

- HTTPS-only production access.
- Secure CORS allowlists.
- Request-size limits.
- Rate limiting.
- Authentication and authorization.
- Secure session management.
- CSRF protection where cookie-based authentication requires it.
- Security headers.
- Safe error handling.
- Input validation.
- Audit logging for sensitive operations.
- Secret management through environment configuration.
- Dependency and vulnerability monitoring.
- Protection against brute-force attacks.
- Protection against unauthorized document access.

Sensitive information must not be written to application logs.

## 12. File Upload API Standards

Document and image uploads must follow strict validation.

Requirements:

- Enforce maximum upload size.
- Validate MIME type and file signature.
- Generate server-controlled filenames.
- Prevent path traversal.
- Reject executable content.
- Scan files where scanning is available.
- Store files outside publicly executable directories.
- Use controlled download endpoints.
- Verify ownership and permissions before serving files.
- Record upload and verification events.

Never expose private application documents through unrestricted public URLs.

## 13. API Documentation

OpenAPI documentation should describe:

- API title and version.
- Base server URLs.
- Authentication schemes.
- Endpoint paths.
- HTTP methods.
- Request parameters.
- Request schemas.
- Response schemas.
- Error responses.
- Pagination behavior.
- Rate limits.
- Deprecation information.
- Example requests and responses.

Recommended specification:

```text
api/openapi/openapi.yaml
```

Use OpenAPI 3.x and keep the specification synchronized with implemented routes.

## 14. Testing Standards

API testing should cover:

- Unit tests for business logic.
- Integration tests for repositories and services.
- Endpoint contract tests.
- Authentication tests.
- Authorization tests.
- Input validation tests.
- Error handling tests.
- Rate-limit tests.
- File upload tests.
- Database transaction tests.
- Regression tests.
- Security tests.

Test environments must use isolated test data and must not modify production records.

## 15. Monitoring and Observability

Record operational information such as:

- Request ID.
- HTTP method.
- Route template.
- Response status.
- Request duration.
- Error category.
- Service availability.
- Dependency health.

Use structured logging.

Do not log:

- Passwords.
- Authentication tokens.
- Full payment credentials.
- Private document contents.
- Unnecessary personal information.
- Database connection secrets.

## 16. API Change Management

Every meaningful API change should be documented.

Recommended changelog format:

```markdown
# API Changelog

## [1.0.0] - YYYY-MM-DD

### Added
- New API endpoints.

### Changed
- Updated request or response contracts.

### Deprecated
- Endpoints scheduled for removal.

### Removed
- Retired API functionality.

### Fixed
- API defects and validation issues.

### Security
- Security-related changes.
```

Breaking changes require versioning and migration documentation.

## 17. Development Checklist

- [ ] Endpoint follows API versioning conventions.
- [ ] Request validation is implemented.
- [ ] Authentication is enforced where required.
- [ ] Authorization and ownership checks are implemented.
- [ ] Database queries are parameterized.
- [ ] Response format is consistent.
- [ ] Error handling is implemented.
- [ ] Pagination is bounded.
- [ ] Rate limiting is configured.
- [ ] Sensitive information is protected.
- [ ] Audit logging is implemented where required.
- [ ] OpenAPI documentation is updated.
- [ ] Automated tests are included.
- [ ] No secrets are committed.
- [ ] Production configuration is verified.

—

## 18. Engineering Ownership

| Responsibility | Owner |
|—|—|
| API architecture | Backend Engineering |
| Endpoint implementation | Backend Engineering |
| Validation | Backend Engineering |
| Authentication | Security and Backend Engineering |
| API contracts | Backend Engineering |
| API documentation | Engineering |
| Integration testing | Quality Engineering |
| Security review | Security Engineering |
| Deployment | DevOps |

**Project:** MedOrbits Global  
**Directory:** `api/`  
**API style:** REST  
**Payload format:** JSON  
**Documentation standard:** OpenAPI 3.x  
**Versioning strategy:** URL-based  
**Maintenance:** Update this document whenever API architecture, standards or integration conventions change.
