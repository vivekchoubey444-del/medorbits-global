# MedOrbits — Test Suite Documentation

**Directory:** `tests/`  
**Project:** MedOrbits — Medical Education, Admissions, Student Services and Career Guidance Platform  
**Runtime:** Node.js 22.19+  
**Primary test runner:** Node.js built-in test runner (`node:test`)  
**Additional runner:** Jest, where explicitly configured  
**Module format:** ES Modules by default  
**Documentation status:** Testing architecture and execution policy

—

## 1. Overview

The MedOrbits test suite provides automated quality assurance for application behavior, API contracts, database integrity, authentication, authorization, payment processing, accessibility, document management, and critical user workflows.

The testing architecture is designed to support:

- Unit and business-rule validation.
- API and HTTP contract testing.
- Database and repository integrity.
- Authentication and authorization testing.
- Payment lifecycle and webhook security.
- Document upload and download protection.
- Accessibility and keyboard navigation.
- Integration and end-to-end workflows.
- Continuous integration and release validation.

**Important:** The presence of a test file does not prove that its tests pass or that the associated application feature is implemented. Repository inventory, test configuration, required infrastructure, and actual execution results must be checked before claiming coverage.

### 1.1 Testing principles

| Principle | Requirement |
|—|—|
| Isolation | Tests must not modify production data. |
| Determinism | Repeated executions should produce consistent results. |
| Security | Credentials and sensitive information must remain protected. |
| Traceability | Test files must be associated with their implementation and requirements. |
| Compatibility | Each test must use a compatible test runner. |
| Integrity | Failed assertions must not be silently ignored. |
| Maintainability | Fixtures, helpers, and setup must be reusable. |
| Evidence | Passing status must come from actual test execution. |

—

## 2. Test execution policy

MedOrbits uses an explicit test-suite allowlist.

The configuration file is:

```text
tests/ci-suite.json
```

The allowlist identifies test files approved for the standard CI suite.

### 2.1 Standard CI suite

The standard suite uses Node.js’s built-in test runner.

Its intended behavior is:

- Read the approved file list from `tests/ci-suite.json`.
- Execute only approved test files.
- Reject missing files.
- Reject duplicate entries.
- Fail when an approved test fails.
- Keep unapproved test files outside the standard suite.
- Report actual execution results.

The standard test command must be implemented through the project’s configured npm script.

### 2.2 Pending tests

Other test files may be incomplete scaffolds or depend on unavailable endpoints, databases, services, or modules.

They are tracked separately through:

```bash
npm run test:pending
```

Pending tests must not silently enter the verified execution suite.

### 2.3 Important distinction

| Term | Meaning |
|—|—|
| Listed | File appears in a configuration or inventory. |
| Approved | File is authorized for the standard test suite. |
| Executed | Test runner actually ran the file. |
| Passed | All executed assertions passed. |
| Failed | One or more assertions or execution steps failed. |
| Pending | File is not approved for standard CI execution. |
| Skipped | Test was discovered but intentionally not executed. |

An allowlist entry alone does not prove a passing test.

A release report must distinguish approved files, executed files, passing tests, failures, and skipped tests.

—

## 3. Intended directory structure

The following structure represents the intended testing architecture, not a verified filesystem listing.

Keep only files supported by implemented modules and configured test infrastructure.

```text
tests/
├── README.md
├── .gitignore
├── ci-suite.json
├── setup.js
├── node-test-config.js
├── mocks.js
├── helpers.js
├── codeowners.test.js
│
├── accessibility/
│   ├── README.md
│   ├── color-contrast.test.js
│   ├── forms.accessibility.test.js
│   ├── homepage.accessibility.test.js
│   ├── keyboard-navigation.test.js
│   ├── navigation.accessibility.test.js
│   └── screen-reader.test.js
│
├── api/
│   ├── README.md
│   ├── applications.api.test.js
│   ├── auth.api.test.js
│   ├── colleges.api.test.js
│   ├── courses.api.test.js
│   ├── documents.api.test.js
│   ├── error-responses.api.test.js
│   ├── health.api.test.js
│   ├── jobs.api.test.js
│   ├── payments.api.test.js
│   ├── universities.api.test.js
│   └── user.api.test.js
│
├── database/
│   ├── README.md
│   ├── connection.test.js
│   ├── constraints.test.js
│   ├── indexes.test.js
│   ├── migrations.test.js
│   ├── repositories.test.js
│   ├── setup.js
│   └── transactions.test.js
│
├── e2e/
│   ├── README.md
│   ├── admin-workflow.e2e.test.js
│   ├── application-submission.e2e.test.js
│   ├── authentication.e2e.test.js
│   ├── document-upload.e2e.test.js
│   └── payment-checkout.e2e.test.js
│
├── fixtures/
│   ├── README.md
│   ├── applications.js
│   ├── candidates.js
│   ├── courses.js
│   ├── documents.js
│   ├── employers.js
│   ├── payments.js
│   ├── subscriptions.js
│   └── users.js
│
├── integration/
│   ├── README.md
│   ├── application.integration.test.js
│   ├── auth.integration.test.js
│   ├── controllers.integration.test.js
│   ├── database-constraints.integration.test.js
│   ├── notification.integration.test.js
│   ├── payments.integration.test.js
│   ├── repositories.integration.test.js
│   └── payments/
│       ├── README.md
│       ├── concurrent-refunds.integration.test.js
│       ├── duplicate-events.integration.test.js
│       └── webhook.integration.test.js
│
├── security/
│   ├── README.md
│   ├── authentication.security.test.js
│   ├── authorization.security.test.js
│   ├── idor.security.test.js
│   ├── input-validation.security.test.js
│   ├── mass-assignment.security.test.js
│   ├── payment-webhook.security.test.js
│   ├── privilege-escalation.security.test.js
│   ├── rate-limit.security.test.js
│   ├── sensitive-data.security.test.js
│   └── unauthorized-downloads.security.test.js
│
└── unit/
    ├── README.md
    ├── validators.test.js
    ├── policies/
    │   └── policy-utils.test.js
    └── services/
        ├── README.md
        ├── application.service.test.js
        ├── audit.service.test.js
        ├── auth.service.test.js
        ├── document.service.test.js
        ├── payment.service.test.js
        └── subscription.service.test.js
```

Additional tests may exist under other repository locations, including:

```text
openai/tests/
src/tests/
```

These are separate test locations and must be included in discovery, execution, and reporting only through explicit configuration.

—

## 4. Test responsibilities

### 4.1 Unit tests

**Directory:** `tests/unit/`

Unit tests verify isolated functions, utilities, validators, policies, and business rules.

Responsibilities:

- Required fields, types, and formats.
- String and numeric boundaries.
- Email and identifier validation.
- Missing and malformed values.
- Unsupported and oversized input.
- Consistent validation errors.
- Service business rules.
- Policy decisions for permitted and denied operations.
- Error handling and edge cases.

Unit tests should exercise actual application functions.

A standalone assertion that does not import the relevant implementation is illustrative testing, not proof that the application enforces the tested rule.

### 4.2 API tests

**Directory:** `tests/api/`

| File | Responsibilities |
|—|—|
| `applications.api.test.js` | Submission, retrieval, ownership, validation, and access control |
| `auth.api.test.js` | Registration, login, authentication, and authorization errors |
| `colleges.api.test.js` | Catalog, search, filtering, pagination, and details |
| `courses.api.test.js` | Course catalog, details, query validation, and access |
| `documents.api.test.js` | Uploads, downloads, ownership, and storage protection |
| `error-responses.api.test.js` | Error contracts and information leakage |
| `health.api.test.js` | Health, liveness, readiness, and information exposure |
| `jobs.api.test.js` | Job listing, filtering, search, and protected fields |
| `payments.api.test.js` | Payment authorization, initiation, and state integrity |
| `universities.api.test.js` | University catalog, search, and pagination |
| `user.api.test.js` | Profiles, updates, ownership, and sensitive-data protection |

API tests must follow actual route definitions, authentication middleware, request schemas, and response contracts.

### 4.3 Integration tests

**Directory:** `tests/integration/`

| File | Responsibilities |
|—|—|
| `application.integration.test.js` | Application workflow across connected components |
| `auth.integration.test.js` | Authentication services and persistence |
| `controllers.integration.test.js` | Controllers, services, repositories, and middleware |
| `database-constraints.integration.test.js` | Real database constraints |
| `notification.integration.test.js` | Notification dispatch and failure handling |
| `payments.integration.test.js` | Payment lifecycle integration |
| `repositories.integration.test.js` | Repository operations against configured persistence |

Integration tests should use isolated infrastructure and deterministic test data.

Mock only dependencies outside the integration boundary being tested.

### 4.4 Database tests

**Directory:** `tests/database/`

| File | Responsibilities |
|—|—|
| `connection.test.js` | Connection establishment, failure handling, and cleanup |
| `constraints.test.js` | Foreign keys, uniqueness, and nullability |
| `indexes.test.js` | Required indexes and query behavior |
| `migrations.test.js` | Migration ordering and schema state |
| `repositories.test.js` | Repository operations |
| `transactions.test.js` | Commit, rollback, and transaction isolation |
| `setup.js` | Test database initialization and shared helpers |

Use the database driver, schema, and migration system actually configured by the application.

Do not assume PostgreSQL or MySQL without inspecting the repository configuration.

### 4.5 Security tests

**Directory:** `tests/security/`

| File | Responsibilities |
|—|—|
| `authentication.security.test.js` | Missing, invalid, expired, and malformed credentials |
| `authorization.security.test.js` | Role and resource-level authorization |
| `idor.security.test.js` | Unauthorized access to another user’s resources |
| `input-validation.security.test.js` | Malformed input and injection attempts |
| `mass-assignment.security.test.js` | Unauthorized protected-field modification |
| `payment-webhook.security.test.js` | Webhook authenticity and payment-state integrity |
| `privilege-escalation.security.test.js` | Unauthorized roles and permissions |
| `rate-limit.security.test.js` | Configured request limits |
| `sensitive-data.security.test.js` | Sensitive information leakage |
| `unauthorized-downloads.security.test.js` | Download authorization and path traversal |

Where applicable, verify both the authorization decision and that denied operations do not modify persistent state.

### 4.6 Accessibility tests

**Directory:** `tests/accessibility/`

| File | Responsibilities |
|—|—|
| `color-contrast.test.js` | Text and interface contrast |
| `forms.accessibility.test.js` | Labels, instructions, validation, and feedback |
| `homepage.accessibility.test.js` | Homepage structure and primary interactions |
| `keyboard-navigation.test.js` | Keyboard access, focus order, and focus traps |
| `navigation.accessibility.test.js` | Navigation landmarks, menus, and links |
| `screen-reader.test.js` | Semantic HTML, accessible names, and announcements |

Target WCAG 2.2 Level AA.

Automated checks must be supplemented by manual keyboard and assistive-technology testing.

### 4.7 End-to-end tests

**Directory:** `tests/e2e/`

| File | Responsibilities |
|—|—|
| `admin-workflow.e2e.test.js` | Administrative workflows and protected operations |
| `application-submission.e2e.test.js` | Form completion and application submission |
| `authentication.e2e.test.js` | Registration, login, logout, and authentication |
| `document-upload.e2e.test.js` | File selection, upload, validation, and completion |
| `payment-checkout.e2e.test.js` | Checkout, payment initiation, and result handling |

Use the E2E runner configured by the repository.

Do not assume browser automation dependencies are installed.

—

## 5. Fixture conventions

**Directory:** `tests/fixtures/`

Fixtures must use synthetic, deterministic data.

| File | Responsibilities |
|—|—|
| `applications.js` | Application records and payloads |
| `candidates.js` | Candidate profiles |
| `courses.js` | Course records |
| `documents.js` | Document metadata and upload scenarios |
| `employers.js` | Employer and organization records |
| `payments.js` | Payment records and lifecycle scenarios |
| `subscriptions.js` | Subscription lifecycle scenarios |
| `users.js` | User profiles and role scenarios |
| `README.md` | Fixture structure and maintenance |

Requirements:

- Never use real customer data or production credentials.
- Use stable identifiers and explicit ownership relationships.
- Keep fixture definitions separate from database insertion and cleanup.
- Match the application’s actual model and validation schemas.
- Clean up records created by mutation tests.
- Ensure fixture exports match their consumers.

### 5.1 Fixture example

For ES modules:

```javascript
export const mockUser = {
  id: ‘TEST-USER-001’,
  email: ‘test.user@example.test’,
  role: ‘student’,
  status: ‘active’,
};
```

Import using:

```javascript
import { mockUser } from ‘../fixtures/users.js’;
```

For CommonJS modules, use the corresponding `require()` and `module.exports` convention.

Do not mix module systems without an explicit compatibility boundary.

—

## 6. Shared test utilities

The root test directory contains shared helpers and configuration.

| File | Responsibility |
|—|—|
| `setup.js` | Shared test environment initialization |
| `node-test-config.js` | Centralized test configuration data |
| `mocks.js` | Reusable mock responses and synthetic fixtures |
| `helpers.js` | Mock factories and testing utilities |
| `ci-suite.json` | Explicit standard CI test allowlist |
| `codeowners.test.js` | Structural validation of repository ownership rules |

These files must be imported using paths and module formats compatible with the consuming test.

Shared fixtures should be immutable where possible. Tests that require modifications should use isolated copies.

—

## 7. E2E filename conventions

The intended E2E inventory uses:

- `authentication.e2e.test.js`
- `payment-checkout.e2e.test.js`

Do not assume that older filenames such as `login.e2e.test.js`, `payment.e2e.test.js`, or `registration.e2e.test.js` exist.

Before removing or renaming older tests:

1. Inspect the actual repository inventory.
2. Identify scenarios unique to the existing tests.
3. Confirm those scenarios have been migrated.
4. Update imports and runner configuration.
5. Execute the replacement tests.

Registration coverage must remain explicitly tested within the authentication journey or a dedicated registration test.

—

## 8. Payment integration testing

**Directory:** `tests/integration/payments/`

| File | Responsibilities |
|—|—|
| `concurrent-refunds.integration.test.js` | Prevent duplicate or conflicting effects from concurrent refunds |
| `duplicate-events.integration.test.js` | Idempotent handling of repeated gateway events |
| `webhook.integration.test.js` | Signed event processing and payment-state transitions |
| `README.md` | Setup, provider simulation, and execution |

Verify:

- Valid signatures are accepted.
- Invalid signatures are rejected.
- Duplicate events do not duplicate financial effects.
- State transitions are atomic or otherwise concurrency-safe.
- Amounts and currencies are validated.
- Refunds cannot exceed refundable amounts.
- Failures do not leave inconsistent payment state.
- Payment status is determined by trusted server-side verification.

Use provider mocks or official test-mode credentials.

Never initiate live charges or refunds in automated tests.

—

## 9. Runtime and test runner compatibility

The project root uses ES modules.

The preferred runtime baseline is Node.js 22.19.0 or newer, aligned with the repository runtime configuration.

### 9.1 Node.js built-in test runner

Use `node:test` for files written for the built-in runner.

Example:

```javascript
import test from ‘node:test’;
import assert from ‘node:assert/strict’;

test(‘example validation’, () => {
  assert.equal(2 + 2, 4);
});
```

### 9.2 Jest

Use Jest only for files configured for Jest.

Example:

```javascript
import { describe, expect, test } from ‘@jest/globals’;

describe(‘Example validation’, () => {
  test(‘calculates correctly’, () => {
    expect(2 + 2).toBe(4);
  });
});
```

Jest ESM support and configuration must be verified before using this pattern.

### 9.3 Runner compatibility rules

- Do not execute Jest-specific tests through `node —test`.
- Do not execute Node built-in runner tests through Jest unless explicitly supported.
- Keep runner-specific setup separate.
- Do not assume a test file passes merely because it loads.
- Verify asynchronous cleanup and process termination.
- Keep the CI allowlist limited to compatible test files.

—

## 10. Test environment and database safety

Tests must use isolated infrastructure.

Illustrative environment configuration:

```dotenv
NODE_ENV=test
DATABASE_URL=postgresql://test_user:test_password@127.0.0.1:5432/medorbits_test
```

This is an example only. Configure the actual database engine, driver, connection variable, and database name used by the application.

Before database tests run:

1. Verify that the target is a dedicated test database.
2. Apply required migrations.
3. Load required fixtures.
4. Verify test-only credentials.
5. Mock or disable live payment operations.
6. Ensure setup and cleanup are safe and repeatable.
7. Close all database connections after execution.

Test setup must fail closed if the database target cannot be verified as a test environment.

Never run destructive test setup against production data.

—

## 11. Authentication and authorization helpers

Authentication tests should use valid credentials issued through the application’s real test authentication mechanism.

An illustrative helper result:

```javascript
{
  token: ‘test-issued-access-token’,
  userId: ‘TEST-USER-001’,
}
```

This illustrates an interface only. The token is not valid.

Requirements:

- Create test users through trusted setup.
- Assign roles through server-side logic.
- Do not trust client-supplied role fields.
- Verify resource ownership.
- Test missing, invalid, and expired credentials.
- Verify authorization failures do not modify protected state.

An unimplemented helper must be completed before its associated tests are considered runnable.

—

## 12. API response contracts

Test the response envelope implemented by MedOrbits.

The following are illustrative examples, not mandatory contracts.

Success:

```json
{
  “success”: true,
  “data”: []
}
```

Error:

```json
{
  “success”: false,
  “message”: “Request could not be processed.”
}
```

Use actual route and middleware behavior to determine expected status codes.

| Status | Typical meaning |
|—|—|
| `200` | Successful operation |
| `201` | Resource created |
| `204` | Successful operation without a response body |
| `400` | Invalid request |
| `401` | Missing or invalid authentication |
| `403` | Insufficient permission |
| `404` | Resource or route not found; may conceal restricted resources |
| `405` | Unsupported HTTP method |
| `409` | Conflict |
| `415` | Unsupported media type |
| `422` | Validation failure |
| `429` | Rate limit exceeded |
| `500` | Unexpected server failure |
| `503` | Service unavailable |

Prefer exact status assertions when the contract is known.

Do not accept unrelated status codes merely to make tests pass.

—

## 13. Security requirements

### 13.1 Authentication and authorization

- Protected routes reject missing and invalid credentials.
- Roles and permissions are assigned by trusted server-side logic.
- Users cannot access other users’ private resources without authorization.
- Administrative operations require the appropriate permission.
- Denied operations do not modify protected state.

### 13.2 Input handling

- Request bodies and query parameters are validated.
- Injection attempts cannot alter query structure.
- Unexpected fields cannot bypass validation.
- File paths and identifiers cannot escape permitted storage.
- Numeric inputs are checked for valid ranges and safe representations.

### 13.3 Sensitive information

Responses and logs must not expose unnecessary:

- Passwords or password hashes.
- Access or refresh tokens.
- Private keys.
- Database connection strings.
- Environment variables.
- Stack traces in public responses.
- Internal filesystem paths.
- Payment gateway secrets.
- Unnecessary personal or financial data.

### 13.4 Payment integrity

- Payment state is determined by trusted server-side verification.
- Invalid webhooks cannot mark payments successful.
- Repeated events do not duplicate financial effects.
- Refunds are protected against authorization and concurrency errors.
- Client-provided payment status is never treated as authoritative.

—

## 14. Accessibility requirements

Target WCAG 2.2 Level AA.

Verify:

- Semantic HTML and accessible names.
- Sufficient text and interface contrast.
- Keyboard accessibility and visible focus.
- Logical focus order.
- Accessible labels and validation messages.
- Heading hierarchy and navigation landmarks.
- Meaningful image alternatives.
- Screen-reader-compatible status announcements.
- Responsive layouts and zoom behavior.

Automated checks do not establish full WCAG conformance.

Manually test important journeys using a keyboard and appropriate assistive technologies.

—

## 15. Running tests

Run commands from the repository root.

Prefer existing `package.json` scripts when they correctly execute the intended suite.

### 15.1 Standard CI test suite

```bash
npm test
```

This command should execute only the files approved in `tests/ci-suite.json`.

The npm script must be configured to read and validate the allowlist. Do not replace it with unrestricted discovery if the allowlist policy is intended to remain active.

### 15.2 Pending tests

```bash
npm run test:pending
```

This command should discover pending test files separately.

Pending tests must not be accidentally executed twice or included in the standard suite without approval.

### 15.3 Individual Node.js tests

For compatible files using `node:test`:

```bash
node —test tests/unit/example.test.js
```

### 15.4 Jest tests

Only when Jest is installed and configured:

```bash
npx jest —runInBand
```

Category-specific examples:

```bash
npx jest tests/unit —runInBand
npx jest tests/integration —runInBand
npx jest tests/api —runInBand
npx jest tests/database —runInBand
npx jest tests/security —runInBand
npx jest tests/accessibility —runInBand
npx jest tests/integration/payments —runInBand
```

These commands assume the configured Jest installation discovers the relevant files and that required infrastructure is available.

### 15.5 Coverage

For a configured Jest suite:

```bash
npx jest —coverage —runInBand
```

Use the coverage mechanism configured for Node.js built-in tests separately.

Do not combine coverage reports from different runners without accounting for their instrumentation and reporting differences.

### 15.6 Inspect available scripts

```bash
npm run
```

A successful command must exit with a success status.

Review test counts, skipped tests, failures, and coverage output before declaring the suite complete.

—

## 16. Test isolation and cleanup

Every test must be deterministic and independently repeatable.

Requirements:

- Create records through test setup.
- Use stable fixtures.
- Avoid execution-order dependencies.
- Roll back or clean up database mutations.
- Mock external services when live connectivity is unnecessary.
- Prevent tests from reaching production services.
- Close database connections and browser resources.
- Configure reasonable asynchronous timeouts.
- Run shared-state tests serially until isolation is reliable.
- Restore mocks and environment changes after each test.
- Avoid swallowing unexpected exceptions.
- Do not silently skip essential authorization, persistence, or security assertions.

Tests that depend on a real database or browser must document prerequisites and fail clearly when required infrastructure is unavailable.

—

## 17. CI integration

Recommended CI sequence:

1. Install dependencies using the lockfile.
2. Validate the required runtime.
3. Validate test environment variables.
4. Validate the CI suite allowlist.
5. Run the standard approved test suite.
6. Start isolated database services where required.
7. Apply migrations and load fixtures.
8. Run separately configured integration and database tests.
9. Run API and security tests.
10. Run accessibility tests.
11. Run E2E tests using the configured runner.
12. Publish test and coverage reports.
13. Fail the pipeline when required checks fail.

CI must use test-only credentials and services.

Never print secrets in logs.

Tests must not connect to production databases, production payment accounts, or live customer services.

### 17.1 Test reporting

CI reports should distinguish:

- Approved test files.
- Executed test files.
- Passing tests.
- Failed tests.
- Skipped tests.
- Pending test files.
- Missing test files.
- Infrastructure failures.
- Test execution duration.

A test suite that did not execute because infrastructure was unavailable must not be reported as passed.

—

## 18. Troubleshooting

### Module not found

Check:

- Dependency installation.
- Filename casing.
- Relative imports.
- ES module versus CommonJS boundaries.
- Actual file existence.

### Database connection failure

Check:

- Test database availability.
- Connection URL.
- Database permissions.
- Migrations.
- Required environment variables.

### Authentication failure

Check:

- Test token issuance.
- Token expiration.
- Test user status.
- Role assignment.
- Resource ownership.

### Unexpected HTTP status

Compare the assertion with actual route, middleware, controller, and documented contract behavior.

### E2E failure

Verify:

- Configured test runner.
- Application startup.
- Browser installation.
- Base URL.
- Selectors.
- Asynchronous behavior.

### Inconsistent results

Investigate:

- Shared mutable fixtures.
- Parallel execution.
- Missing cleanup.
- External dependencies.
- Uncontrolled time or randomness.

### Unexpected skipped tests

Determine why the test was skipped.

Essential security and business-rule tests must not remain skipped in required CI jobs.

### Runner mismatch

Check whether the file uses `node:test` or Jest APIs and invoke it with the compatible runner.

—

## 19. Definition of done

Before release, verify:

- [ ] Directory inventory matches the actual repository.
- [ ] Required test dependencies and runners are configured.
- [ ] CI allowlist validation succeeds.
- [ ] Standard approved tests pass.
- [ ] Pending tests are tracked separately.
- [ ] Unit tests pass.
- [ ] Integration and database tests pass against isolated infrastructure.
- [ ] API response contracts are verified.
- [ ] Authentication and authorization tests pass.
- [ ] Payment webhook and idempotency tests pass.
- [ ] Security tests cover the intended threat model.
- [ ] Accessibility checks and manual reviews are completed.
- [ ] Critical E2E workflows pass.
- [ ] Fixtures are deterministic and cleanup is reliable.
- [ ] Removed files are not referenced by active configuration.
- [ ] CI uses test-only credentials and services.
- [ ] Skipped tests have been reviewed.
- [ ] Required checks pass before deployment.

—

## 20. Maintenance policy

Update this document whenever:

- Test files are added, renamed, or removed.
- Fixture names or exports change.
- The test runner or dependencies change.
- API contracts or authentication mechanisms change.
- Database setup or migrations change.
- E2E workflows or accessibility tooling change.
- CI execution commands change.
- The verified test allowlist changes.

Changes to the standard CI suite should require:

1. Implementation availability.
2. Compatible test runner configuration.
3. Successful local execution.
4. Successful CI execution.
5. Review of test isolation and cleanup.
6. Explicit approval for allowlist changes.

The actual implementation, route contracts, database schema, test configuration, and execution results remain the authoritative sources of truth.

—

## 21. Documentation status

This document defines the intended MedOrbits testing architecture and operating policy.

It does not independently establish that:

- Every listed directory or file exists.
- Every application feature is implemented.
- Every dependency is installed.
- Every test is compatible with the configured runner.
- Every approved test currently passes.
- Database or browser infrastructure is available.
- Security or accessibility compliance has been independently certified.

**Verification status:** Must be established through repository inspection and recorded test execution.

**Maintenance:** Update this document alongside changes to test configuration, infrastructure, and implementation.
