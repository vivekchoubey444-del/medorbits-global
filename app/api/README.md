MedOrbits API

Directory: /app/api/
Framework: Next.js App Router
Runtime: Node.js
Primary database: PostgreSQL
Project: MedOrbits
Purpose: Central documentation for API architecture, endpoints, validation, integrations, security, testing, and deployment.

⸻

1. Overview

The /app/api/ directory contains server-side API endpoints used by the MedOrbits website and its associated services.

The API is designed to support:

* Contact form submissions
* Student and admission enquiries
* Course and consultancy leads
* Payment initiation and verification
* Secure document downloads
* Application and student services
* Health and service availability checks
* Future college, course, and recruitment integrations

Every endpoint must validate incoming requests, enforce appropriate access controls, handle errors safely, and return consistent HTTP responses.

Implementation principle: Documentation describes intended architecture and verified behavior. An endpoint or security feature must not be considered operational until its implementation and tests have been checked.

2. Directory structure

The intended API structure is:

app/api/
├── README.md
│
├── contact/
│   ├── route.js
│   └── README.md
│
├── download/
│   ├── route.js
│   └── README.md
│
├── health/
│   ├── route.js
│   ├── route.test.js
│   └── README.md
│
├── lead/
│   ├── route.js
│   ├── route.test.js
│   └── README.md
│
└── payment/
    ├── route.js
    ├── route.test.js
    └── README.md

This is the intended structure, not a guarantee that every file exists or is operational.

Next.js routing convention

Next.js App Router recognizes route.js as the route-handler filename.

Example:

app/api/health/route.js

A file named routes.js, index.js, or controller.js does not automatically register a Next.js API endpoint.

Use standard Web Request and Response APIs or NextResponse in Next.js route handlers.

Do not mix Express routers and Next.js route handlers in the same route implementation without an explicit integration layer.

3. Endpoint inventory

Endpoint	Purpose	Expected method
/api/health	Application and service health	GET
/api/contact	Contact enquiry submission	POST
/api/lead	Course and admission enquiry submission	POST
/api/payment	Payment initiation	POST
/api/download	Approved file retrieval	GET

The inventory describes the intended API interface. Confirm the actual exported handlers before treating an endpoint as available.

Payment verification, provider webhooks, payment status, and administrative endpoints must be documented separately when implemented.

4. Common response conventions

Return JSON for API requests unless the endpoint intentionally returns a file or another content type.

Successful response

{
  “success”: true,
  “message”: “Request completed successfully.”
}

Validation error

{
  “success”: false,
  “error”: “Invalid request.”
}

Response requirements

* Use consistent JSON field names.
* Return appropriate HTTP status codes.
* Avoid exposing stack traces and internal exception messages.
* Never expose database credentials, provider secrets, or internal filesystem paths.
* Do not return unnecessary personal information.
* Use Cache-Control: no-store for sensitive or non-cacheable responses where appropriate.

Recommended HTTP status codes

Status	Usage
200	Request completed successfully
201	Resource created
400	Invalid request
401	Authentication required
403	Request not permitted
404	Resource not found
405	HTTP method not supported
409	Resource conflict
413	Request body or file too large
415	Unsupported media type
422	Valid syntax but invalid data
429	Rate limit exceeded
500	Unexpected server error
503	Required service unavailable

Use only status codes appropriate to the actual route behavior.

5. Environment configuration

API routes may depend on PostgreSQL, payment providers, file storage, and trusted website origins.

Example .env.example entries:

NODE_ENV=development
DATABASE_URL=
ALLOWED_ORIGINS=http://localhost:3000
DOWNLOAD_ROOT=private-downloads
DOWNLOAD_ALLOWLIST=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
STRIPE_SECRET_KEY=
STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=

Payment variables are required only when the corresponding payment integration is enabled.

Download variables are required only when the download implementation uses these settings.

Configuration requirements

* Keep credentials in environment variables or a secret manager.
* Never commit real .env files.
* Validate required configuration during startup or before using the relevant service.
* Use separate development, testing, and production credentials.
* Apply secure database connection settings in production.
* Document the expected format and purpose of each environment variable.
* Do not assume that a configured variable means its associated service is operational.

6. Database conventions

MedOrbits uses PostgreSQL for persistent application data where configured.

Required practices

* Use parameterized SQL queries.
* Maintain version-controlled database migrations.
* Apply appropriate indexes and uniqueness constraints.
* Validate data before database insertion.
* Use transactions for related operations that must succeed or fail together.
* Configure connection and query timeouts.
* Reuse a managed database connection pool.
* Handle database failures without exposing internal details.
* Restrict database permissions according to application responsibilities.

Database integrity

Database constraints should enforce important business rules wherever practical.

Examples include:

* Unique account email addresses.
* Valid application ownership.
* Valid payment references.
* Permitted payment status transitions.
* Consistent document-to-application relationships.
* Appropriate foreign-key relationships.

Do not assume that CREATE TABLE IF NOT EXISTS updates an existing database schema. Use explicit migrations for schema changes.

7. Request validation

Every API endpoint must validate untrusted input on the server.

Validation should cover:

* HTTP method
* Content type
* Request body size
* JSON syntax
* Expected object structure
* Required fields
* Data types
* String length and format
* Numeric ranges
* UUIDs and other identifiers
* Allowed values
* Resource ownership
* Business rules and state transitions

Validation principles

* Never rely exclusively on browser-side validation.
* Reject unexpected fields where appropriate.
* Normalize input only when the intended transformation is clear.
* Do not silently convert invalid input into valid-looking data.
* Use consistent validation errors.
* Avoid returning submitted sensitive data in error responses.

8. Security requirements

8.1 General API security

* Enforce HTTPS in production.
* Use least-privilege database credentials.
* Validate all untrusted input.
* Use parameterized database queries.
* Apply rate limiting to public endpoints.
* Require authentication for private operations.
* Enforce resource-level authorization.
* Protect against brute-force and automated abuse.
* Use secure session and token handling.
* Avoid exposing personal information in logs.
* Maintain audit records for sensitive operations where appropriate.

8.2 Cross-origin requests

Use a strict origin allowlist when cross-origin browser access is required.

CORS and Origin header validation are not authentication mechanisms.

Non-browser clients can make HTTP requests without browser cross-origin restrictions. Private operations must independently enforce authentication and authorization.

8.3 File downloads

* Keep private files outside the public web directory.
* Resolve requested files within an approved storage directory.
* Reject path traversal attempts.
* Reject symbolic-link escapes.
* Apply filename and extension restrictions.
* Enforce maximum file sizes.
* Use an explicit allowlist where practical.
* Require authentication or signed access for private documents.
* Return safe content types and Content-Disposition headers.
* Never treat an unpredictable filename as a substitute for authorization.

8.4 Payment security

* Calculate payment amounts on the server.
* Never trust client-submitted prices or payment statuses.
* Verify payment signatures through the provider.
* Validate webhook signatures against the raw request body.
* Verify transaction references, amounts, and currencies.
* Handle duplicate webhook events idempotently.
* Use controlled payment status transitions.
* Keep provider credentials out of client-side code.
* Never store CVVs, PINs, or raw payment-card credentials.

9. Privacy and data retention

Contact forms, admission enquiries, applications, and document submissions may contain personal information.

The API should:

* Collect only information required for the stated purpose.
* Display appropriate privacy notices and consent language.
* Restrict access to student and applicant records.
* Enforce ownership checks for private resources.
* Define retention and deletion procedures.
* Protect production backups and logs.
* Avoid unnecessary third-party sharing.
* Maintain appropriate audit records.
* Apply suitable access controls to administrative operations.

Never expose student documents or application information through public endpoints without an appropriate access-control mechanism.

10. Testing

Run the test commands configured in the root package.json.

Common commands, when configured:

npm test
npm run lint
npm run build

For individual Node.js test files using the built-in test runner:

node —test app/api/health/route.test.js

Route testing requirements

Test:

* Valid requests
* Missing and malformed fields
* Unsupported HTTP methods
* Invalid content types
* Oversized request bodies
* Unauthorized requests
* Insufficient permissions
* Database failures
* Third-party provider failures
* Unexpected exceptions
* Duplicate submissions
* Invalid resource ownership
* Appropriate response status codes
* Security-related edge cases

Use mocked dependencies for isolated unit tests and a dedicated test database for integration tests.

Never execute destructive integration tests against production data.

A passing smoke test does not establish complete security or production readiness.

11. Local development

Run commands from the repository root.

Install dependencies

npm install

Configure environment

Create a local .env file using .env.example as a reference.

Configure only the services needed for the routes being tested.

Start development server

npm run dev

Test health endpoint

curl -i http://localhost:3000/api/health

Test download endpoint

curl -i \
  “http://localhost:3000/api/download?file=admission-guide.pdf”

The download request succeeds only when the file exists, the file type is permitted, and the configured access rules allow the request.

Consult individual route README files for additional request examples.

12. Deployment checklist

Before deploying API changes:

* [ ]	Required route handlers exist.
* [ ]	Next.js route filenames follow App Router conventions.
* [ ]	No conflicting Express and Next.js route implementations exist.
* [ ]	Environment variables are configured.
* [ ]	Production secrets are not committed.
* [ ]	Database migrations are applied.
* [ ]	Database permissions are restricted.
* [ ]	Public endpoints have suitable rate limiting.
* [ ]	Private operations enforce authentication.
* [ ]	Resource ownership checks are implemented.
* [ ]	Payment verification is implemented where required.
* [ ]	Download access controls are implemented where required.
* [ ]	Unit and integration tests pass.
* [ ]	ESLint checks pass.
* [ ]	Production build succeeds.
* [ ]	Deployment health checks are configured.
* [ ]	Logging and monitoring are configured.
* [ ]	API documentation matches the deployed implementation.

13. Monitoring and maintenance

Monitor:

* API request volume
* HTTP error rates
* Response times
* Database connectivity
* Failed authentication attempts
* Rate-limit events
* Payment verification failures
* Webhook processing failures
* Download access failures
* Unexpected application exceptions

Use structured logs and request identifiers where practical.

Never log:

* Passwords
* Authentication tokens
* API secrets
* Payment credentials
* CVVs or PINs
* Unnecessary personal information
* Private document contents

Review dependencies and security advisories regularly.

Keep route documentation, tests, database migrations, environment templates, and this README synchronized with the actual implementation.

14. Contribution rules

When adding or modifying an API endpoint:

1. Create the endpoint in the appropriate directory.
2. Use the Next.js App Router route.js convention.
3. Implement server-side request validation.
4. Add authentication and authorization where required.
5. Use parameterized database queries.
6. Implement safe error handling.
7. Add unit or integration tests.
8. Document request and response formats.
9. Update the endpoint inventory in this README.
10. Update .env.example when introducing new configuration.
11. Run available lint, test, and build checks.
12. Verify that documentation reflects the actual implementation.

Maintenance principle

Documentation must describe actual or explicitly intended behavior accurately.

Do not claim that an endpoint, integration, security control, database migration, or test exists until its implementation has been confirmed.

MedOrbits API — Secure, validated, maintainable, and documented server-side services.