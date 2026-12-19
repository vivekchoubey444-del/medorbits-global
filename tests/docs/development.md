# MedOrbits Development Guide

**Document:** Development Standards and Workflow  
**Project:** MedOrbits  
**Document version:** 1.0.0  
**Status:** Development reference  
**Audience:** Developers, maintainers, QA engineers, and authorized contributors

—

## 1. Purpose

This document defines the development workflow and engineering standards for the MedOrbits platform.

It establishes consistent practices for:

- Local development environment setup.
- Repository structure and module organization.
- Backend and frontend development.
- API implementation and integration.
- Database access and migrations.
- Automated testing and quality assurance.
- Security and privacy.
- Error handling and logging.
- Documentation and change management.
- Deployment preparation.

The purpose is to maintain a secure, maintainable, testable, and scalable application.

**Source of truth:** The actual repository, package configuration, implemented application modules, database schema, and approved technical decisions take precedence over illustrative examples in this document.

## 2. Project overview

MedOrbits is a medical education, admissions, student services, and career guidance platform.

Its intended service areas include:

- Medical and allied healthcare education information.
- College and university discovery.
- Course and admission guidance.
- Entrance examination information.
- Admission application assistance.
- Student documentation services.
- Scholarships and education opportunities.
- Internship and employment opportunities.
- Career guidance and recruitment services.
- Public notices, updates, and educational resources.

Features must be implemented according to approved requirements, applicable regulations, and verified source information.

Do not publish unverified admission dates, fee structures, seat availability, eligibility criteria, or institutional claims as confirmed information.

## 3. Development principles

All development work should follow these principles.

### 3.1 Maintainability

- Use clear module boundaries.
- Keep business logic out of route definitions.
- Avoid unnecessary duplication.
- Prefer small, focused functions.
- Use consistent naming conventions.
- Document non-obvious implementation decisions.

### 3.2 Security by design

- Validate all untrusted input.
- Enforce authorization on the server.
- Apply resource ownership checks.
- Protect personal and financial information.
- Keep secrets outside version control.
- Use secure defaults for network and storage operations.

### 3.3 Data integrity

- Validate data before persistence.
- Use database constraints where appropriate.
- Avoid trusting client-supplied ownership or approval fields.
- Use transactions for operations that must succeed or fail together.
- Maintain audit records for sensitive operations.

### 3.4 Testability

- Separate application initialization from server startup.
- Make dependencies injectable where practical.
- Use deterministic fixtures.
- Isolate test databases and external services.
- Test both successful and unsuccessful operations.

### 3.5 Evidence-based development

- Do not claim an endpoint exists until it has been verified.
- Do not describe a feature as complete based only on its UI.
- Do not treat a passing structural test as proof of security.
- Do not publish sample data as verified institutional information.

## 4. Development environment

### 4.1 Runtime requirements

Use the versions declared by the repository’s root `package.json`, lockfile, CI configuration, and deployment environment.

The current project configuration has referenced:

- Node.js 22.19.0 as the development baseline.
- npm 10.9.0 as the package manager baseline.
- Python 3.12 for Python tooling.
- Git for version control.

Check the actual runtime requirements before upgrading dependencies.

Verify the environment:

```bash
node —version
npm —version
python —version
git —version
```

If `.nvmrc` is present:

```bash
nvm install
nvm use
```

### 4.2 Install dependencies

From the repository root:

```bash
npm install
```

For a reproducible CI installation:

```bash
npm ci
```

Use `npm ci` when the lockfile is present and synchronized with `package.json`.

Do not delete or regenerate the lockfile merely to suppress dependency installation errors.

### 4.3 Python development dependencies

If the repository includes Python tooling:

```bash
python -m venv .venv
```

Activate the environment.

Linux/macOS:

```bash
source .venv/bin/activate
```

Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

Install the development requirements:

```bash
python -m pip install —upgrade pip
pip install -r requirements-dev.txt
```

Install runtime requirements separately when required:

```bash
pip install -r requirements.txt
```

Keep runtime and development dependencies appropriately separated.

## 5. Repository structure

The following is an architectural reference. It is not a guarantee that every directory or file currently exists.

```text
MedOrbits/
├── apps/
│   └── web/
├── src/
│   ├── app.js
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── repositories/
│   ├── routes/
│   ├── services/
│   ├── validators/
│   ├── utils/
│   └── workers/
├── routes/
├── data/
│   ├── education/
│   ├── admissions/
│   ├── reference/
│   └── staging/
├── assets/
│   ├── images/
│   ├── documents/
│   └── fonts/
├── public/
├── tests/
│   ├── api/
│   ├── accessibility/
│   ├── database/
│   ├── integration/
│   ├── security/
│   ├── unit/
│   └── docs/
├── docs/
├── scripts/
├── python/
│   └── scripts/
├── .github/
├── package.json
├── package-lock.json
├── requirements.txt
├── requirements-dev.txt
├── .env.example
├── .gitignore
└── README.md
```

### 5.1 Directory responsibilities

| Directory | Responsibility |
|—|—|
| `apps/web/` | Frontend application |
| `src/config/` | Application configuration and environment handling |
| `src/controllers/` | HTTP request handling and response coordination |
| `src/middleware/` | Authentication, authorization, validation, and request processing |
| `src/models/` | Data models and persistence-related definitions |
| `src/repositories/` | Database and data-access operations |
| `src/routes/` | API route registration |
| `src/services/` | Business logic and external service integrations |
| `src/validators/` | Request and data validation |
| `src/utils/` | Shared utility functions |
| `src/workers/` | Background processing |
| `routes/` | Existing route modules, subject to architectural consolidation |
| `data/` | Structured reference and educational datasets |
| `assets/` | Static images, documents, and fonts |
| `tests/` | Automated tests and test documentation |
| `docs/` | Technical and operational documentation |
| `scripts/` | Repository maintenance and automation |
| `python/` | Python-based utilities and data processing |

Avoid creating duplicate implementations across legacy and newer directory structures.

Before adding a module, determine whether an existing module already provides the required functionality.

## 6. Application architecture

### 6.1 Application entry point

The Express application should be separated from the HTTP server lifecycle.

Recommended separation:

```text
src/
├── app.js
└── server.js
```

Responsibilities:

**`app.js`**

- Create the Express application.
- Configure middleware.
- Register routers.
- Register error handling.
- Export the configured application.
- Avoid starting a network listener during import.

**`server.js`**

- Load runtime configuration.
- Initialize required infrastructure.
- Start the HTTP listener.
- Handle graceful shutdown.
- Coordinate process-level failures.

This separation allows tests to import the application without unintentionally starting a production server.

### 6.2 Request lifecycle

A typical API request should follow this sequence:

```text
Incoming Request
       |
       v
Security Middleware
       |
       v
Request Parsing
       |
       v
Authentication
       |
       v
Authorization
       |
       v
Input Validation
       |
       v
Controller
       |
       v
Service Layer
       |
       v
Repository Layer
       |
       v
Database / External Service
       |
       v
Response Middleware
       |
       v
HTTP Response
```

The actual middleware order must match the application’s requirements.

For example, payment webhook routes may need raw-body processing before ordinary JSON parsing.

### 6.3 Layer responsibilities

**Routes**

- Define HTTP methods and endpoint paths.
- Apply appropriate middleware.
- Connect routes to controller functions.
- Avoid embedding business logic.

**Controllers**

- Read validated request data.
- Invoke service functions.
- Coordinate HTTP status codes and responses.
- Avoid direct database queries where a repository layer is established.

**Services**

- Implement business rules.
- Coordinate multiple repositories.
- Manage transactions through approved data-access abstractions.
- Integrate with external systems.

**Repositories**

- Encapsulate database operations.
- Apply parameterized queries or safe ORM operations.
- Avoid accepting unvalidated raw SQL from request data.

**Validators**

- Validate request bodies, query parameters, and identifiers.
- Reject unsupported fields where appropriate.
- Provide consistent validation errors.

## 7. Module format standards

The root project has used:

```json
{
  “type”: “module”
}
```

This means `.js` files are treated as ES modules unless a nested package configuration establishes a different module boundary.

### 7.1 ES module example

```javascript
import express from ‘express’;

const app = express();

export default app;
```

### 7.2 CommonJS example

```javascript
‘use strict’;

const express = require(‘express’);

const app = express();

module.exports = app;
```

### 7.3 Module compatibility rules

- Do not mix `require()` and `import` without a deliberate interoperability strategy.
- Use `.cjs` for CommonJS files outside an explicitly configured CommonJS package boundary.
- Use `.mjs` for ES modules when an explicit extension is useful.
- Keep package-level module declarations consistent.
- Verify module compatibility before moving files between directories.

The API test directory may use CommonJS through a local `package.json` declaring:

```json
{
  “private”: true,
  “type”: “commonjs”
}
```

This does not automatically convert application source files to CommonJS.

## 8. Frontend development

The frontend should be developed independently from backend server initialization.

Recommended practices:

- Keep reusable UI components separate from page-level components.
- Keep API communication in dedicated client modules.
- Centralize API base URL configuration.
- Validate user input before submission.
- Handle loading, empty, error, and success states.
- Avoid embedding credentials in frontend source code.
- Keep sensitive operations server-side.
- Ensure keyboard navigation and accessible labels.
- Test responsive layouts across supported screen sizes.

### 8.1 API communication

Frontend code must not assume that an HTTP request succeeded simply because a request was initiated.

Check:

- HTTP status.
- Response content type.
- Response structure.
- Application-level success indicators.
- Validation errors.
- Network failures.

Never rely on client-side role checks as a replacement for server-side authorization.

### 8.2 Design consistency

Use centralized design tokens for:

- Colors.
- Typography.
- Spacing.
- Borders.
- Shadows.
- Breakpoints.
- Component states.

Maintain sufficient contrast and avoid layouts that cause horizontal overflow or clipped content.

## 9. API development standards

### 9.1 Endpoint naming

Use consistent resource-oriented endpoint paths.

Illustrative examples:

```text
GET    /api/colleges
GET    /api/colleges/:id
GET    /api/universities
GET    /api/courses
GET    /api/jobs
POST   /api/applications
GET    /api/applications/:id
POST   /api/enquiry
```

These examples describe possible API contracts, not confirmation that every endpoint is implemented.

### 9.2 HTTP methods

Use methods according to their intended semantics:

| Method | Purpose |
|—|—|
| GET | Retrieve resources |
| POST | Create resources or initiate an operation |
| PUT | Replace a resource |
| PATCH | Partially update a resource |
| DELETE | Delete a resource |

Do not expose mutation endpoints as public operations unless the authorization policy explicitly permits them.

### 9.3 Response contracts

Follow the response envelope established by the actual controller and response middleware.

Illustrative success response:

```json
{
  “success”: true,
  “data”: {
    “id”: “example-id”
  }
}
```

Illustrative error response:

```json
{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “Request could not be processed.”
  }
}
```

Do not introduce a new response envelope in one endpoint without considering existing clients and API compatibility.

### 9.4 Validation

Validate:

- Required fields.
- Data types.
- String lengths.
- Email addresses.
- Phone numbers.
- Identifiers.
- Pagination parameters.
- File metadata.
- Content types.
- Enumerated values.
- Nested request objects.

Reject unexpected privileged fields rather than trusting client input.

## 10. Database development

The application must use the database driver and connection configuration actually implemented by the repository.

Do not assume PostgreSQL or MySQL without checking the active configuration.

### 10.1 Database rules

- Use parameterized queries.
- Define appropriate constraints and indexes.
- Use transactions for related mutations.
- Avoid storing credentials in source files.
- Separate production and test databases.
- Use migrations for schema changes.
- Avoid manual production schema modifications.
- Keep database credentials out of logs.

### 10.2 Environment configuration

Example placeholder configuration:

```dotenv
NODE_ENV=development
PORT=3000
DATABASE_URL=
SESSION_SECRET=
AI_API_KEY=
```

This file is illustrative. Use only variables supported by the actual application.

Maintain `.env.example` with placeholder values.

Never commit real environment files containing credentials.

### 10.3 Database migration workflow

Before changing a schema:

1. Inspect the existing schema.
2. Identify dependent repositories and services.
3. Prepare a migration.
4. Review backward compatibility.
5. Test migration application.
6. Test rollback where supported.
7. Update fixtures and database tests.
8. Document deployment requirements.

Never run destructive migration commands against production as part of ordinary development testing.

## 11. Data and content management

MedOrbits uses structured educational and admission-related information.

Potential dataset categories include:

- Countries.
- Universities.
- Colleges.
- Courses.
- Scholarships.
- Hostels.
- Fees.
- Admission processes.
- Entrance examinations.
- Documents.
- Career options.
- Jobs.
- FAQs.
- Notifications.
- Testimonials.
- Services.

### 11.1 Data quality

Each dataset should have a clearly defined schema.

Where appropriate, include:

- Stable record identifier.
- Display name.
- Category.
- Country or jurisdiction.
- Publication status.
- Source reference.
- Verification status.
- Last reviewed date.
- Effective date.
- Expiry or review date.

### 11.2 Verification status

Use explicit data verification states where the application supports them.

For example:

```text
verified
content_reviewed
not_verified
```

Do not label a record `verified` merely because it has been entered into the database.

### 11.3 Data publication

Separate staging information from publicly published information.

Before publishing:

1. Validate the dataset structure.
2. Check source references.
3. Review dates and eligibility criteria.
4. Confirm publication authorization.
5. Check for personal or confidential information.
6. Run relevant data integrity tests.

Private enquiries, application records, uploaded identity documents, and payment information must never be placed in publicly served data directories.

## 12. Security requirements

Security controls must be implemented in the application, not merely documented in tests.

### 12.1 Authentication

- Use established authentication mechanisms.
- Store password hashes using an appropriate password-hashing algorithm.
- Validate token signatures and expiration.
- Protect session cookies.
- Rate-limit sensitive authentication operations.
- Never log passwords or authentication tokens.

### 12.2 Authorization

- Enforce authorization on the server.
- Verify resource ownership.
- Apply role-based permissions where appropriate.
- Do not trust user IDs or roles submitted by clients.
- Test horizontal and vertical privilege escalation.

### 12.3 Mass assignment

Never allow arbitrary client fields to update privileged properties.

Sensitive fields may include:

```text
role
isAdmin
ownerId
paymentStatus
isVerified
approvalStatus
permissions
```

Use explicit writable-field allowlists and verify persisted state after attempted unauthorized updates.

### 12.4 File security

- Validate uploaded file types and sizes.
- Generate server-controlled storage names.
- Avoid trusting original filenames as storage paths.
- Store private documents outside public web roots.
- Check authorization before downloads.
- Prevent directory traversal.
- Apply appropriate storage permissions.
- Scan uploaded files where required by the threat model.

### 12.5 Payment security

- Verify payment webhooks using provider-specific signing rules.
- Preserve raw request bytes when required for signature verification.
- Validate amount and currency against server-side records.
- Implement webhook idempotency.
- Prevent duplicate payment effects.
- Never trust a client-supplied payment-success status.
- Use sandbox credentials in automated tests.

### 12.6 Error handling

Production responses must not expose:

- Stack traces.
- Database connection strings.
- Environment variables.
- Private filesystem paths.
- Password hashes.
- API keys.
- Webhook secrets.
- Internal infrastructure details.

Return controlled error responses and retain appropriate diagnostic details in protected server logs.

## 13. Testing standards

Automated tests must validate actual behavior.

### 13.1 Test categories

| Test category | Purpose |
|—|—|
| Unit | Individual functions and business rules |
| API | HTTP endpoint contracts and behavior |
| Integration | Interaction between application modules |
| Database | Persistence and transaction behavior |
| Security | Authentication, authorization, and data protection |
| Accessibility | Keyboard, semantics, forms, and contrast |
| End-to-end | Complete user workflows |

### 13.2 API testing

The intended API test standard is:

- Jest.
- Supertest.
- CommonJS test modules.
- Dedicated test configuration.
- Dedicated test database when required.

Example:

```javascript
‘use strict’;

const request = require(‘supertest’);
const app = require(‘../../src/app’);

describe(‘Health API’, () => {
  test(‘returns a successful response’, async () => {
    const response = await request(app)
      .get(‘/health’);

    expect(response.status).toBe(200);
  });
});
```

The application must be importable without starting a production server.

### 13.3 Test isolation

- Use dedicated test databases.
- Use temporary directories for file-storage tests.
- Create deterministic fixtures.
- Avoid dependencies on test execution order.
- Restore environment variables after tests.
- Clean up temporary files.
- Mock external payment and messaging services.
- Prevent tests from accessing production resources.

### 13.4 Test execution

Run the API suite:

```bash
npx jest tests/api —runInBand
```

Run a single test:

```bash
npx jest tests/api/health.api.test.js —runInBand
```

Run the Node.js built-in test suite when configured:

```bash
node —test
```

Do not assume Jest tests and `node:test` tests use the same configuration or execution command.

Check the repository’s test scripts and CI allowlist before relying on either command.

### 13.5 Test quality

A passing test must provide meaningful assertions.

Avoid:

- Accepting arbitrary status-code ranges.
- Silently skipping required fixtures.
- Treating a missing route as successful authorization.
- Asserting only that a request did not return 500.
- Using production credentials.
- Ignoring failed cleanup.
- Claiming security coverage without verifying actual state changes.

## 14. Code quality and conventions

### 14.1 Naming

Use descriptive names.

Examples:

```text
college.controller.js
college.repository.js
college.service.js
college.validator.js
college.routes.js
```

Use consistent naming across related modules.

### 14.2 Functions

- Prefer single-purpose functions.
- Validate function inputs.
- Keep side effects explicit.
- Avoid deeply nested conditional logic.
- Use async/await consistently.
- Handle rejected promises.
- Avoid unnecessary global state.

### 14.3 Error handling

Use consistent application error types and centralized error middleware where supported.

Do not swallow unexpected exceptions.

Do not return raw internal exception messages to public clients.

### 14.4 Dependencies

Before adding a dependency:

1. Check whether an existing package already provides the capability.
2. Review package maintenance and security history.
3. Confirm compatibility with the project runtime.
4. Check license requirements.
5. Add the dependency to the appropriate dependency group.
6. Update the lockfile.
7. Test the resulting application.

Do not run `npm audit fix —force` without reviewing its impact on dependency compatibility.

## 15. Git and contribution workflow

Follow the repository’s actual contribution policy and branch-protection configuration.

A typical development workflow is:

```bash
git status
git pull —ff-only
git switch -c feature/short-description
```

Make focused changes and inspect the result:

```bash
git diff —check
git diff
git status
```

Run relevant tests before preparing a commit.

Example commit:

```bash
git add .
git commit -m “feat: add college catalog filtering”
```

Do not push, merge, publish releases, or modify protected repository settings without the required authorization.

Do not assume that documentation policies automatically enforce GitHub permissions or branch protection.

## 16. Continuous integration

CI should validate the repository before changes are merged.

Recommended checks:

1. Runtime version.
2. Dependency installation.
3. Lockfile consistency.
4. JavaScript syntax.
5. TypeScript checks where applicable.
6. Linting.
7. Unit tests.
8. API tests.
9. Python checks.
10. Security checks.
11. Accessibility checks.
12. Build verification.

### 16.1 CI principles

- Use test-only credentials.
- Never expose secrets in logs.
- Avoid production database connections.
- Use deterministic fixtures.
- Fail when required test files are missing.
- Distinguish verified tests from pending tests.
- Publish test reports where configured.
- Do not treat skipped tests as passed coverage.

## 17. Documentation requirements

Update relevant documentation when implementation changes affect:

- API routes.
- Request or response schemas.
- Database structure.
- Environment variables.
- Authentication.
- Authorization.
- File storage.
- Payment integrations.
- Frontend configuration.
- Test execution.
- Deployment procedures.

Documentation should distinguish:

- Implemented functionality.
- Planned functionality.
- Deprecated functionality.
- Unverified functionality.
- External dependencies.

Avoid documenting proposed endpoints as available production services.

## 18. Local development workflow

A typical development session should follow this sequence.

### Step 1: Inspect the repository

```bash
git status
git branch —show-current
```

Check package configuration and the relevant source files.

### Step 2: Install dependencies

```bash
npm ci
```

### Step 3: Configure the local environment

Create a local environment file from the approved example.

Use dedicated development and test credentials.

### Step 4: Start required infrastructure

Start only the database, cache, or external dependencies required by the selected task.

### Step 5: Start the application

Use the development script defined in `package.json`.

For example:

```bash
npm run dev
```

This command is available only if the repository defines it.

### Step 6: Implement the change

Follow existing module boundaries and naming conventions.

### Step 7: Run focused tests

Run the tests related to the modified modules.

### Step 8: Run broader checks

Run linting, type checks, relevant test suites, and build verification.

### Step 9: Review the changes

```bash
git diff —check
git diff
```

### Step 10: Update documentation

Update affected technical documentation and test contracts.

## 19. Definition of Done

A development task should not be considered complete until applicable requirements are satisfied.

- [ ] Requirements and expected behavior are understood.
- [ ] Existing implementation has been inspected.
- [ ] Correct module boundaries have been followed.
- [ ] Input validation is implemented.
- [ ] Authorization is implemented where required.
- [ ] Sensitive information is protected.
- [ ] Database changes are migration-controlled.
- [ ] Automated tests cover relevant behavior.
- [ ] Tests run against an isolated environment.
- [ ] Error handling is consistent.
- [ ] Documentation is updated.
- [ ] No unintended files or secrets are included.
- [ ] Changes have been reviewed.
- [ ] CI checks pass or outstanding failures are explicitly documented.

## 20. Troubleshooting

### Module import errors

Check the root `package.json`, nested package configurations, and file extensions.

Do not mix CommonJS and ES modules without an explicit compatibility strategy.

### Application starts during tests

Separate the Express application export from the server listener.

Tests should import the application without binding a network port unless a test specifically requires it.

### Database connection failures

Check the active driver, connection URL, environment, database availability, and migrations.

Confirm that the connection targets the intended development or test database.

### API returns 404

Check:

- Route registration.
- Router mounting.
- HTTP method.
- API prefix.
- Route parameter names.
- Whether the endpoint is implemented.

### Tests pass locally but fail in CI

Check:

- Runtime version.
- Environment variables.
- File path casing.
- Missing fixtures.
- Test ordering assumptions.
- Dependency lockfile.
- Operating-system differences.
- Test database initialization.

### Unexpected permission errors

Check the actual user permissions, filesystem ownership, and storage directory configuration.

Do not resolve permission issues by granting unrestricted access to sensitive directories.

## 21. Operational and production boundaries

Development and testing environments must remain separate from production.

Before production deployment:

- Verify environment configuration.
- Apply reviewed database migrations.
- Confirm storage permissions.
- Configure HTTPS.
- Verify authentication and authorization.
- Check payment webhook configuration.
- Confirm backup and recovery procedures.
- Run health and readiness checks.
- Execute deployment smoke tests.
- Verify logging and monitoring.
- Prepare a rollback procedure.

Use the production deployment runbook for deployment-specific instructions.

## 22. Maintenance

This document should be reviewed whenever the repository’s architecture, runtime, module format, test runner, database configuration, or development workflow changes.

The repository’s actual implementation remains authoritative.

Do not treat this guide as proof that a described component, endpoint, database, or integration has already been implemented.

—

**End of document**
