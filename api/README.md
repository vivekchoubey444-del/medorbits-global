#MedOrbits API — Architecture, Standards and Integration Documentation

**Directory** api/
**Project** MedOrbits Global
**Category** API Architecture and Integration
**Document Version** 2.0.0
**Status** Engineering Standard
**API Style** REST
**Payload Format** JSON
**Documentation Standard** OpenAPI 3.x
**Versioning Strategy** URL-based
**Maintenance Owner** Backend Engineering

⸻

1. API Architecture

MedOrbits uses a modular, versioned REST API architecture designed to provide secure, consistent and scalable communication between platform services and independent frontend applications.

The API acts as the application integration layer and must remain independent of individual frontend implementations.

1.1 Core API Responsibilities

The API provides services for:

* User authentication and authorization.
* User profiles and account management.
* Educational courses and programmes.
* Colleges and universities.
* Medical admissions and counselling.
* NEET UG information and datasets.
* Applications and application workflows.
* Document management and verification.
* Payments and transactions.
* Scholarships and financial assistance.
* Career guidance and recruitment.
* Notifications and communications.
* Analytics and reporting.
* Administrative operations.
* Platform configuration and system health.
* External service integrations.

1.2 Architectural Principles

The API architecture should follow:

* Separation of concerns.
* Modular route organization.
* Reusable service-layer business logic.
* Repository-based data access where applicable.
* Centralized validation and error handling.
* Consistent response contracts.
* Explicit authentication and authorization policies.
* Database independence at the API contract level.
* Backward-compatible changes within a version.
* Automated contract and integration testing.

1.3 Request Lifecycle

Recommended request-processing sequence:

1. Receive HTTP request.
2. Apply request-size and content-type restrictions.
3. Assign or validate request correlation ID.
4. Apply security middleware and rate limits.
5. Authenticate the request where required.
6. Authorize the requested operation.
7. Validate parameters, headers and payload.
8. Execute controller and service logic.
9. Access repositories and external dependencies.
10. Normalize the response.
11. Record appropriate operational and audit events.
12. Return the HTTP response.

The actual middleware sequence must follow application security requirements and must not allow untrusted requests to bypass authorization or validation.

2. Recommended Directory Structure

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

2.1 Directory Responsibilities

Directory	Responsibility
openapi/	OpenAPI specifications and reusable documentation
openapi/schemas/	Request, response and data schemas
openapi/paths/	Endpoint path definitions
openapi/examples/	Example payloads and API responses
contracts/	Integration and service contracts
postman/	Postman collection documentation
collections/	Versioned API test collections
environments/	Non-secret environment templates
mocks/	Mock responses and development fixtures
changelog/	API version and change history

This directory contains API documentation and integration artifacts.

Runtime route handlers, controllers, services, repositories, validators and database models remain in their designated application directories.

Do not duplicate runtime application code inside api/.

3. API Versioning

All public API endpoints should use explicit URL-based versioning.

Standard base path:

/api/v1

3.1 Endpoint Examples

GET    /api/v1/courses
GET    /api/v1/colleges
GET    /api/v1/universities
POST   /api/v1/applications
GET    /api/v1/applications/:id
PATCH  /api/v1/applications/:id
GET    /api/v1/users/me
PATCH  /api/v1/users/me

3.2 Versioning Rules

* Avoid breaking changes within an existing API version.
* Introduce a new version for incompatible changes.
* Maintain documented deprecation periods.
* Keep version-specific contracts available.
* Do not expose internal database structures.
* Do not use version numbers for routine non-breaking changes.
* Maintain migration documentation for deprecated endpoints.
* Document compatibility expectations for external integrations.

3.3 Breaking and Non-Breaking Changes

Change	Classification
Adding an optional response field	Generally non-breaking
Adding a new endpoint	Non-breaking
Adding an optional query parameter	Generally non-breaking
Removing an existing response field	Breaking
Renaming a response field	Breaking
Changing a field’s data type	Breaking
Making an optional field mandatory	Breaking
Changing authentication requirements	Potentially breaking
Changing established business behavior	Potentially breaking

Compatibility must be evaluated against actual client usage and documented contracts.

4. API Response Standards

All JSON API responses should follow a consistent structure.

4.1 Successful Response

{
  “success”: true,
  “message”: “Request completed successfully.”,
  “data”: {},
  “meta”: {
    “timestamp”: “2026-12-16T12:00:00.000Z”,
    “requestId”: “request-id”
  }
}

4.2 Collection Response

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

4.3 Error Response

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

4.4 Response Rules

* Use the same response conventions across API modules.
* Return appropriate HTTP status codes.
* Use stable machine-readable error codes.
* Include request correlation identifiers.
* Use ISO 8601 UTC timestamps.
* Return only fields authorized for the requesting user.
* Avoid unnecessary personal or internal data.
* Do not expose stack traces or internal exception messages.
* Do not expose database errors, SQL statements, credentials or filesystem paths in production.

A 204 No Content response must not contain a response body.

The response envelope must be applied consistently, except where an explicitly documented protocol or integration contract requires another format.

5. HTTP Status Codes

Status	Meaning	Typical use
200	OK	Successful retrieval or update
201	Created	Resource successfully created
202	Accepted	Asynchronous operation accepted
204	No Content	Successful operation without body
400	Bad Request	Malformed request
401	Unauthorized	Missing or invalid authentication
403	Forbidden	Insufficient permissions
404	Not Found	Resource unavailable
405	Method Not Allowed	Unsupported HTTP method
409	Conflict	Duplicate or conflicting operation
413	Content Too Large	Upload exceeds configured limits
415	Unsupported Media Type	Unsupported content format
422	Unprocessable Content	Semantically invalid input
429	Too Many Requests	Rate limit exceeded
500	Internal Server Error	Unexpected server failure
502	Bad Gateway	Upstream service failure
503	Service Unavailable	Temporary service outage
504	Gateway Timeout	Upstream timeout

Do not use HTTP status codes as substitutes for application-specific error codes.

6. HTTP Method Conventions

Method	Operation	Expected behavior
GET	Retrieve	Read resources without mutation
POST	Create	Create a resource or initiate an operation
PUT	Replace	Replace a resource representation
PATCH	Update	Partially update a resource
DELETE	Delete	Delete or deactivate a resource

6.1 Method Requirements

* GET requests must not perform resource mutations.
* POST should be used for resource creation and explicit operations.
* PUT should represent replacement semantics.
* PATCH must validate permitted update fields.
* DELETE must enforce authorization and ownership checks.
* Idempotent behavior should be implemented where appropriate.
* Operations with external side effects must be documented.
* Payment and other critical operations should use idempotency controls where supported.

6.2 Idempotency

For operations that may be retried, especially payment initiation and external service requests, support an idempotency key where appropriate.

Example:

POST /api/v1/payments
Idempotency-Key: unique-operation-key

The server must define the key’s scope, retention period and behavior when the same key is reused with different request data.

7. Authentication and Authorization

Protected endpoints must use the authentication mechanism configured by the application.

7.1 Authentication Requirements

* Validate credentials on protected routes.
* Use secure password hashing.
* Enforce appropriate password policies.
* Use short-lived access tokens where applicable.
* Secure refresh-token handling.
* Revoke sessions when necessary.
* Protect password reset and account recovery flows.
* Apply rate limits to authentication endpoints.
* Never store plaintext passwords or tokens.
* Never place secrets in query parameters.

7.2 Authorization Requirements

* Enforce role-based access control.
* Validate resource ownership.
* Apply least-privilege permissions.
* Restrict administrative operations.
* Check authorization on every protected request.
* Enforce access rules at the service or policy layer.
* Prevent horizontal and vertical privilege escalation.

Frontend route protection is not a substitute for backend authorization.

7.3 Suggested Application Roles

Role	Responsibility
guest	Access public resources
student	Manage personal account and applications
counsellor	Handle assigned counselling workflows
institution	Manage authorized institutional information
recruiter	Access permitted recruitment features
reviewer	Review assigned records
admin	Manage authorized platform operations
super_admin	Perform restricted platform administration

These are logical role examples. Actual role names, permissions and access policies must match the application’s authorization configuration.

8. Input Validation

Every incoming request must be validated on the server.

8.1 Validation Scope

Validate:

* Request body.
* URL parameters.
* Query parameters.
* Headers where relevant.
* Uploaded files.
* Content types.
* Data lengths.
* Numeric ranges.
* Enumerated values.
* Date and time formats.
* Resource ownership.
* Cross-field business rules.
* State transitions.
* Writable fields.

8.2 Validation Requirements

* Use centralized validation schemas where practical.
* Reject unexpected writable fields.
* Prevent mass assignment.
* Validate identifiers before database operations.
* Normalize and sanitize input where appropriate.
* Validate file content independently of its extension.
* Enforce business rules in the backend.
* Never trust frontend validation alone.
* Return consistent validation error codes.

8.3 Security Requirements

* Use parameterized database queries.
* Prevent SQL injection.
* Prevent cross-site scripting.
* Prevent insecure direct object references.
* Prevent unauthorized property modification.
* Validate all external integration payloads.
* Avoid unsafe deserialization.
* Enforce strict data-type validation.

9. Pagination, Filtering and Sorting

Collection endpoints should support bounded pagination.

9.1 Pagination Example

GET /api/v1/applications?page=1&limit=20

9.2 Filtering Example

GET /api/v1/applications?status=under_review

9.3 Search Example

GET /api/v1/colleges?search=medical

9.4 Sorting Example

GET /api/v1/courses?sortBy=name&sortOrder=ASC

9.5 Requirements

* Define a default page size.
* Enforce a maximum page size.
* Validate page numbers and offsets.
* Allowlist sortable fields.
* Allowlist filterable fields.
* Use stable ordering.
* Avoid unbounded collection responses.
* Define behavior for empty result sets.
* Document supported filters and sort fields.
* Avoid exposing internal database column names.

For large or frequently changing datasets, cursor-based pagination may be preferable to offset-based pagination.

10. Core API Modules

Recommended endpoint groups:

Module	Base endpoint	Responsibility
Authentication	/auth	Login, registration, sessions
Users	/users	Account and profile management
Courses	/courses	Course catalogue
Colleges	/colleges	College directory
Universities	/universities	University directory
Admissions	/admissions	Admission information and workflows
Applications	/applications	Application lifecycle
Documents	/documents	Document submission and verification
Counselling	/counselling	Counselling processes
Scholarships	/scholarships	Scholarship information
Payments	/payments	Payment operations
Notifications	/notifications	User notifications
Careers	/careers	Career guidance and job services
Recruitment	/recruitment	Recruitment workflows
Analytics	/analytics	Reports and platform metrics
Admin	/admin	Administrative operations
Health	/health	Service availability

All endpoint groups are architectural recommendations.

Implement and document only modules backed by actual application routes and services.

10.1 Module Boundaries

Each API module should have clearly defined responsibilities.

* Routes define HTTP methods and endpoint mappings.
* Controllers handle HTTP-level request and response processing.
* Services implement business logic.
* Repositories handle data access where applicable.
* Validators define input constraints.
* Middleware handles cross-cutting concerns.
* Policies or authorization services enforce permissions.

Avoid placing database queries and complex business logic directly in route handlers.

11. Security Requirements

All production APIs must follow these security principles.

11.1 Transport and Network Security

* HTTPS-only production access.
* Secure CORS allowlists.
* Appropriate security headers.
* Request-size limits.
* Safe HTTP method configuration.
* Rate limiting.
* Controlled upstream access.
* Appropriate proxy and forwarded-header configuration.

11.2 Application Security

* Authentication and authorization.
* Secure session management.
* CSRF protection where cookie-based authentication requires it.
* Centralized error handling.
* Input validation.
* Output encoding.
* Protection against brute-force attacks.
* Protection against unauthorized document access.
* Audit logging for sensitive operations.
* Dependency and vulnerability monitoring.

11.3 Secret Management

* Store secrets in environment configuration or an approved secret manager.
* Never commit production credentials.
* Never return secrets through API responses.
* Rotate credentials according to security policy.
* Use separate credentials for development, testing and production.
* Avoid exposing secrets in error messages and logs.

Sensitive information must not be written to application logs.

12. File Upload API Standards

Document and image uploads must follow strict validation and access-control requirements.

12.1 Upload Validation

* Enforce maximum upload size.
* Validate MIME type and file signature.
* Generate server-controlled filenames.
* Prevent path traversal.
* Reject executable content.
* Restrict permitted extensions and formats.
* Scan files where scanning is available.
* Prevent duplicate or unsafe file processing.
* Store files outside publicly executable directories.

12.2 File Access

* Use controlled upload and download endpoints.
* Verify ownership and permissions before serving files.
* Record upload, access and verification events where required.
* Apply appropriate retention and deletion policies.
* Use short-lived signed URLs only where appropriate.
* Prevent unrestricted public access to private documents.

Never expose private application documents through unrestricted public URLs.

12.3 Document Verification

Document verification workflows should record, where applicable:

* Document identifier.
* Associated application or user.
* Document category.
* Submission timestamp.
* Verification status.
* Reviewer identifier.
* Review timestamp.
* Rejection reason or review notes.
* Audit event reference.

Actual fields and status values must follow the implemented document-management schema.

13. API Documentation

OpenAPI documentation should describe the API contract independently of frontend implementation.

Recommended specification:

api/openapi/openapi.yaml

13.1 Required Documentation

Document:

* API title and version.
* Base server URLs.
* Authentication schemes.
* Endpoint paths.
* HTTP methods.
* Request parameters.
* Request schemas.
* Response schemas.
* Error responses.
* Pagination behavior.
* Rate limits.
* Deprecation information.
* Example requests and responses.
* Required permissions where relevant.

13.2 OpenAPI Requirements

* Use OpenAPI 3.x.
* Reuse common schemas where practical.
* Define authentication schemes centrally.
* Document required and optional fields.
* Include response examples.
* Document expected HTTP status codes.
* Reference reusable error schemas.
* Validate specification syntax in CI.
* Keep the specification synchronized with implemented routes.

Do not document hypothetical endpoints as implemented functionality.

14. Testing Standards

API testing should cover functional correctness, security, reliability and contract compatibility.

14.1 Test Categories

* Unit tests for business logic.
* Integration tests for repositories and services.
* Endpoint contract tests.
* Authentication tests.
* Authorization tests.
* Input validation tests.
* Error handling tests.
* Rate-limit tests.
* File upload tests.
* Database transaction tests.
* Regression tests.
* Security tests.
* External integration tests.

14.2 Test Requirements

* Use isolated test databases or test schemas.
* Use controlled test fixtures.
* Avoid production credentials.
* Do not modify production records.
* Test both successful and unsuccessful requests.
* Verify response status and response structure.
* Verify authorization boundaries.
* Test pagination limits and invalid filters.
* Test duplicate submissions and retry behavior.
* Include regression tests for fixed defects.

14.3 Contract Testing

API contracts should be checked against OpenAPI specifications.

Where practical, automated tests should detect:

* Missing documented endpoints.
* Undocumented response fields.
* Incorrect status codes.
* Request-schema mismatches.
* Response-schema mismatches.
* Breaking contract changes.

15. Monitoring and Observability

API operations should be observable without exposing sensitive information.

15.1 Operational Information

Record appropriate metadata such as:

* Request ID.
* HTTP method.
* Route template.
* Response status.
* Request duration.
* Error category.
* Service availability.
* Dependency health.
* Environment identifier.

15.2 Structured Logging

Use structured logs with consistent field names.

Example:

{
  “level”: “info”,
  “message”: “API request completed”,
  “requestId”: “request-id”,
  “method”: “GET”,
  “route”: “/api/v1/courses”,
  “statusCode”: 200,
  “durationMs”: 42,
  “timestamp”: “2026-12-16T12:00:00.000Z”
}

15.3 Information That Must Not Be Logged

Do not log:

* Passwords.
* Authentication tokens.
* Session secrets.
* Full payment credentials.
* Private document contents.
* Database connection secrets.
* Unnecessary personal information.
* Sensitive request bodies.
* Secret-bearing query parameters.

15.4 Health Monitoring

Health endpoints should distinguish between:

* Liveness: whether the service process is running.
* Readiness: whether the service can accept requests.
* Dependency health: whether required dependencies are available.

Do not expose internal infrastructure details through publicly accessible health responses.

16. API Change Management

Every meaningful API change should be documented and reviewed.

16.1 Change Categories

* Added endpoints.
* Changed request contracts.
* Changed response contracts.
* Deprecated functionality.
* Removed functionality.
* Bug fixes.
* Security changes.
* Performance improvements.

16.2 Recommended Changelog Format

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

16.3 Change Governance

* Review changes before merging.
* Update OpenAPI contracts.
* Update integration examples.
* Add or update automated tests.
* Identify affected frontend clients.
* Document migration requirements.
* Communicate deprecation timelines.
* Maintain compatibility within supported versions.

Breaking changes require versioning and migration documentation.

17. Development Checklist

Architecture and Contracts

* [ ]	Endpoint follows API versioning conventions.
* [ ]	Route is registered in the appropriate module.
* [ ]	Business logic is handled in the appropriate service.
* [ ]	Database access follows repository conventions.
* [ ]	Request and response contracts are documented.
* [ ]	OpenAPI specification is updated.

Validation and Security

* [ ]	Request validation is implemented.
* [ ]	Authentication is enforced where required.
* [ ]	Authorization and ownership checks are implemented.
* [ ]	Database queries are parameterized.
* [ ]	Mass assignment is prevented.
* [ ]	File uploads are securely validated.
* [ ]	Sensitive information is protected.
* [ ]	Rate limiting is configured.
* [ ]	CSRF protection is configured where applicable.
* [ ]	Secrets are not committed.

Reliability and Quality

* [ ]	Response format is consistent.
* [ ]	Error handling is implemented.
* [ ]	Pagination is bounded.
* [ ]	Retry and idempotency behavior is documented where needed.
* [ ]	Database transactions are used where appropriate.
* [ ]	Audit logging is implemented where required.
* [ ]	Automated tests are included.
* [ ]	Contract validation passes.
* [ ]	Production configuration is verified.

Release Readiness

* [ ]	API changelog is updated.
* [ ]	Breaking changes are identified.
* [ ]	Integration documentation is updated.
* [ ]	Security review is completed where required.
* [ ]	Monitoring and alerting are configured.
* [ ]	Deployment and rollback procedures are reviewed.

18. Engineering Ownership

Responsibility	Owner
API architecture	Backend Engineering
Endpoint implementation	Backend Engineering
Validation	Backend Engineering
Authentication	Security and Backend Engineering
Authorization	Security and Backend Engineering
API contracts	Backend Engineering
API documentation	Engineering
Integration testing	Quality Engineering
Contract testing	Quality Engineering
Security review	Security Engineering
Monitoring	DevOps / Platform Engineering
Deployment	DevOps

18.1 Engineering Governance

Changes to API architecture, authentication, authorization, response standards, database integration or external service contracts should receive appropriate engineering review.

Implementation must follow the existing repository architecture and approved application configuration.

⸻

Document Maintenance

Project: MedOrbits Global
Directory: api/
Document: README.md
Document Version: 2.0.0
API Style: REST
Payload Format: JSON
Documentation Standard: OpenAPI 3.x
Versioning Strategy: URL-based
Maintenance: Backend Engineering

This document defines the API architecture, engineering standards and integration conventions for MedOrbits Global.

Update it whenever API architecture, security requirements, response contracts, versioning policies or integration conventions change.

Implementation rule: Architectural recommendations in this document do not establish that an endpoint, middleware, service, database table, permission or integration already exists. Verify the implementation in the repository before documenting functionality as operational.

MedOrbits Global — Study · Work · Grow