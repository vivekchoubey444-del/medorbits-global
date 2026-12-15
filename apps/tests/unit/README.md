# MedOrbits Global — Unit Testing Framework

**File:** `/apps/tests/unit/README.md`  
**Policy:** `MO-TEST-UNIT-001`  
**Version:** `1.0.0`  
**Status:** Active  
**Runtime:** Node.js >=22.13.0  
**Test Framework:** Node.js Built-in Test Runner  
**Module System:** ECMAScript Modules (ESM)

—

## 1. Purpose

The MedOrbits Global unit testing framework provides automated verification of application modules, business logic, security controls, data validation, and shared infrastructure.

The framework is designed to:

- Detect regressions before deployment.
- Validate application behavior independently of external services.
- Verify security-sensitive operations.
- Detect invalid input handling.
- Protect payment processing workflows.
- Validate database adapter behavior using controlled mocks.
- Maintain consistent API contracts.
- Support continuous integration through GitHub Actions.

Unit tests must be deterministic, isolated, repeatable, and independent of production infrastructure.

—

## 2. Directory Structure

```text
apps/
└── tests/
    ├── unit/
    │   ├── README.md
    │   ├── auth.test.js
    │   ├── db.test.js
    │   ├── errors.test.js
    │   ├── http.test.js
    │   ├── payment.test.js
    │   ├── security.test.js
    │   └── validation.test.js
    │
    └── integration/
        ├── README.md
        ├── setup.js
        ├── teardown.js
        ├── auth.test.js
        ├── contact.test.js
        ├── download.test.js
        ├── health.test.js
        ├── lead.test.js
        └── payment.test.js
```

### Unit test ownership

| Test file | Module under test |
|—|—|
| `auth.test.js` | Authentication and authorization |
| `db.test.js` | PostgreSQL database adapter |
| `errors.test.js` | Centralized error handling |
| `http.test.js` | HTTP utilities and CORS |
| `payment.test.js` | Payment processing security and logic |
| `security.test.js` | Cryptographic and security utilities |
| `validation.test.js` | Input and schema validation |

Each unit test file should focus on one primary module or closely related functionality.

—

## 3. Technology Requirements

| Component | Requirement |
|—|—|
| Node.js | >=22.13.0 |
| npm | >=10.8.0 |
| Module system | ESM |
| Test runner | `node:test` |
| Assertions | `node:assert/strict` |
| Mocking | Native test utilities and controlled fixtures |
| Database tests | Mock PostgreSQL Pool |
| Payment tests | Mock payment providers |
| Network access | Not required |
| Production credentials | Prohibited |

No additional testing dependency should be introduced without a documented justification.

—

## 4. Running Unit Tests

### Run all unit tests

From the repository root:

```bash
node —test apps/tests/unit/*.test.js
```

### Run an individual test

```bash
node —test apps/tests/unit/auth.test.js
```

```bash
node —test apps/tests/unit/db.test.js
```

```bash
node —test apps/tests/unit/errors.test.js
```

```bash
node —test apps/tests/unit/http.test.js
```

```bash
node —test apps/tests/unit/payment.test.js
```

```bash
node —test apps/tests/unit/security.test.js
```

```bash
node —test apps/tests/unit/validation.test.js
```

### Run with detailed test output

```bash
node —test —test-reporter=spec apps/tests/unit/*.test.js
```

### Run with test name filtering

```bash
node —test —test-name-pattern=“webhook” apps/tests/unit/*.test.js
```

### Run with coverage

```bash
node —experimental-test-coverage \
  —test \
  apps/tests/unit/*.test.js
```

Coverage support and reporter output should be checked against the repository’s supported Node.js version.

—

## 5. Unit Testing Standards

All unit tests must follow these principles.

### 5.1 Isolation

A unit test must not depend on:

- Another test executing first.
- Production database records.
- External payment provider availability.
- User-specific application data.
- Previously generated test files.
- Production environment variables.
- Uncontrolled network responses.

Each test must establish its own fixtures and restore modified global state.

### 5.2 Determinism

Tests must produce consistent results under repeated execution.

Avoid:

- Random assertions without controlled expectations.
- Unbounded timers.
- Uncontrolled external APIs.
- Real payment transactions.
- Production database writes.
- Assertions that depend on execution order.

Random identifiers may be used for test fixture isolation, but their values must not be hardcoded into expected outcomes.

### 5.3 Assertions

Use strict assertions:

```javascript
import assert from ‘node:assert/strict’;

assert.equal(actual, expected);
assert.deepEqual(actual, expected);
assert.throws(() => operation());
assert.rejects(() => asyncOperation());
```

Avoid assertions that only establish that a value exists when a specific contract can be verified.

### 5.4 Test naming

Use descriptive test names:

```javascript
it(‘rejects expired access tokens’, () => {
  // Test implementation
});
```

Avoid vague names:

```javascript
it(‘works’, () => {});
```

### 5.5 Cleanup

Restore:

- Environment variables.
- Mock implementations.
- Database connections.
- Event listeners.
- Temporary resources.
- Global objects.
- Console overrides.

Use `beforeEach`, `afterEach`, `before`, and `after` where appropriate.

—

## 6. Module-Specific Test Requirements

### 6.1 Authentication — `auth.test.js`

Required coverage:

- Bearer token extraction.
- Missing authorization headers.
- Malformed tokens.
- Expired tokens.
- Invalid token signatures.
- Issuer and audience validation.
- Principal loading.
- Inactive accounts.
- Role-based access control.
- Permission-based access control.
- Tenant isolation.
- Optional authentication.
- Sensitive identity data protection.

Security requirements:

- Never trust client-supplied roles.
- Never trust client-supplied user IDs.
- Never expose access tokens.
- Reject invalid authentication claims.
- Enforce tenant boundaries.

### 6.2 Database — `db.test.js`

Required coverage:

- Lazy pool initialization.
- Pool reuse.
- Parameterized SQL.
- Query results.
- Database failures.
- Transaction execution.
- Transaction rollback.
- Client release.
- Connection acquisition failures.
- Database health checks.
- Pool statistics.
- Graceful shutdown.

Security requirements:

- No SQL string interpolation using untrusted values.
- No database credentials in logs.
- No production database access during unit testing.
- Transactions must roll back on callback failures.

Use an injected mock PostgreSQL Pool.

### 6.3 Error handling — `errors.test.js`

Required coverage:

- `AppError`.
- Specialized HTTP errors.
- Error normalization.
- Request IDs.
- HTTP status codes.
- Production-safe error responses.
- Stack trace suppression.
- Asynchronous error forwarding.
- Successful API responses.

Security requirements:

- No stack traces in production responses.
- No database credentials in error responses.
- No access tokens in logs.
- No internal metadata disclosure.

### 6.4 HTTP utilities — `http.test.js`

Required coverage:

- CORS allowlisting.
- Security headers.
- Preflight handling.
- HTTP method validation.
- JSON parsing.
- Request size limits.
- Request ID handling.
- Success responses.
- Failure responses.
- Request preparation.

Security requirements:

- No wildcard CORS for credentialed application requests.
- No arbitrary origin reflection.
- Exact origin validation.
- Strict HTTP method restrictions.
- JSON payload size limits.
- Raw webhook bodies must remain available for signature verification.

### 6.5 Payment — `payment.test.js`

Required coverage:

- Provider selection.
- Checkout creation.
- Amount integrity.
- Idempotency.
- Provider failures.
- Checkout URL validation.
- Webhook signatures.
- Payment state transitions.
- Database payment records.
- Secret protection.

Security requirements:

- Never trust client-supplied prices.
- Never trust client-supplied payment status.
- Never trust client-supplied provider payment IDs.
- Verify webhook signatures.
- Use raw webhook payloads.
- Use official Stripe and Razorpay SDK verification mechanisms.
- Do not expose provider secrets.
- Do not mark payments successful before verified confirmation.

No real payment transactions are permitted in unit tests.

### 6.6 Security — `security.test.js`

Required coverage:

- Secure token generation.
- UUID generation.
- SHA-256.
- HMAC signatures.
- Constant-time comparisons.
- Razorpay webhook verification.
- Stripe webhook verification.
- Origin allowlisting.
- Redirect validation.
- Text sanitization.
- Email sanitization.
- Unsafe object key detection.
- Sensitive data redaction.
- HTTP security headers.

Security requirements:

- Use Node.js cryptographic primitives.
- Avoid insecure random number generation.
- Reject unsafe redirect schemes.
- Prevent prototype pollution.
- Redact nested sensitive values.
- Keep production secrets outside test fixtures.

Stripe production verification must use the official Stripe SDK.

### 6.7 Validation — `validation.test.js`

Required coverage:

- Primitive types.
- Strings.
- Email addresses.
- Indian phone numbers.
- Numbers and integers.
- Booleans.
- Enumerations.
- UUIDs.
- Dates.
- Pagination.
- Object schemas.
- Request bodies.
- Query parameters.
- Route parameters.
- Validation middleware.

Security requirements:

- Reject unexpected fields by default.
- Prevent mass assignment.
- Reject unsafe nested object keys.
- Enforce numeric boundaries.
- Reject invalid calendar dates.
- Handle optional null and undefined values safely.

—

## 7. Mocking Policy

Unit tests must isolate external dependencies.

### PostgreSQL

Use an injected mock Pool:

```javascript
class MockPool {
  async query(sql, values = []) {
    return {
      rows: [],
      rowCount: 0,
    };
  }

  async connect() {
    return {
      query: async () => ({
        rows: [],
        rowCount: 0,
      }),

      release() {},
    };
  }

  async end() {}
}
```

The production adapter must provide an explicit test-only injection mechanism.

### Payment providers

Use mock adapters:

```javascript
const mockPaymentProvider = {
  async createCheckout(payload) {
    return {
      providerPaymentId: ‘test-payment-001’,
      checkoutUrl: ‘https://checkout.example.test/session’,
    };
  },
};
```

Never call production payment endpoints.

### Authentication

Use deterministic test token fixtures and injected verification functions.

Do not use real customer tokens or production signing secrets.

### Network requests

Mock network dependencies. Unit tests should not require live internet access.

—

## 8. Environment Configuration

Unit tests should run without production environment configuration.

Recommended test environment:

```dotenv
NODE_ENV=test

APP_ENV=test

LOG_LEVEL=error

DATABASE_URL=

TEST_DATABASE_URL=

STRIPE_SECRET_KEY=

STRIPE_WEBHOOK_SECRET=

RAZORPAY_KEY_SECRET=

RAZORPAY_WEBHOOK_SECRET=

CORS_ALLOWED_ORIGINS=https://medorbits.in
```

These values are placeholders or intentionally empty.

Do not copy production credentials into `.env.test`.

If a test requires a secret, generate a test-only secret within the test fixture.

—

## 9. Coverage Policy

Coverage must evaluate meaningful execution paths rather than simply maximize percentages.

Recommended targets:

| Coverage metric | Target |
|—|—:|
| Statements | >=90% |
| Branches | >=85% |
| Functions | >=90% |
| Lines | >=90% |

Security-critical modules should receive additional boundary and negative-path tests.

Priority modules:

1. Authentication.
2. Payment.
3. Security.
4. Validation.
5. Database.
6. HTTP.
7. Error handling.

Coverage targets are quality objectives, not evidence that a module is secure or correct.

—

## 10. CI Integration

Unit tests should execute as part of the repository’s GitHub Actions CI workflow.

Example step:

```yaml
- name: Run unit tests
  run: node —test —test-reporter=spec apps/tests/unit/*.test.js
```

Example coverage step:

```yaml
- name: Run unit test coverage
  run: |
    node —experimental-test-coverage \
      —test \
      apps/tests/unit/*.test.js
```

CI requirements:

- Install dependencies from the committed lockfile.
- Use a supported Node.js version.
- Execute unit tests before deployment.
- Fail the workflow on test failures.
- Preserve test output for diagnostics.
- Never expose environment secrets in logs.

Unit tests should run independently of integration tests.

—

## 11. Test Failure Classification

| Classification | Meaning | Required action |
|—|—|—|
| Functional failure | Expected behavior is incorrect | Fix implementation |
| Security failure | Security requirement is violated | Block release and investigate |
| Compatibility failure | Test contract differs from module API | Reconcile implementation and test contract |
| Environment failure | Required test configuration is missing | Correct test environment |
| Mock failure | Mock does not represent dependency behavior | Correct test fixture |
| Regression failure | Previously passing behavior has broken | Investigate code changes |

Do not remove a meaningful security assertion merely to make CI green.

—

## 12. Test Development Workflow

Recommended workflow:

1. Identify the module being tested.
2. Review its exported functions and actual signatures.
3. Identify dependencies and side effects.
4. Build isolated test fixtures.
5. Write successful-path tests.
6. Write invalid-input tests.
7. Write failure-path tests.
8. Add security regression tests.
9. Run the individual test file.
10. Run the complete unit suite.
11. Review coverage and untested branches.
12. Update documentation when contracts change.

Tests must reflect the real production module API.

Do not assume an export, callback signature, configuration hook, or response structure exists without verifying it.

—

## 13. Release Gate

A release candidate must satisfy the following checklist:

- [ ] All unit test files execute successfully.
- [ ] No unhandled test rejections.
- [ ] No production credentials in test fixtures.
- [ ] No production database access.
- [ ] No real payment transactions.
- [ ] Authentication tests cover negative cases.
- [ ] Payment tests cover webhook verification.
- [ ] Validation tests cover malicious input.
- [ ] Security tests cover secret redaction.
- [ ] Database tests cover rollback and cleanup.
- [ ] HTTP tests cover CORS and request limits.
- [ ] Environment state is restored after tests.
- [ ] Coverage reports are reviewed.
- [ ] CI workflow blocks deployment on failure.

—

## 14. Contribution Guidelines

When adding a new unit test:

1. Use the `.test.js` extension.
2. Use ECMAScript modules.
3. Use `node:test`.
4. Use `node:assert/strict`.
5. Keep test scope focused.
6. Avoid external service dependencies.
7. Include negative and security tests.
8. Restore modified environment state.
9. Document any required test injection hooks.
10. Update this README when adding a new test category.

Suggested naming convention:

```text
<module>.test.js
```

Examples:

```text
auth.test.js
db.test.js
security.test.js
validation.test.js
```

—

## 15. Final Policy

**Policy ID:** `MO-TEST-UNIT-001`

Unit tests are mandatory for application modules that contain business logic, security-sensitive operations, authentication, payment processing, data validation, or infrastructure behavior.

No production deployment should rely solely on manual testing.

Unit tests are one layer of the MedOrbits quality assurance framework. They complement, but do not replace:

- Integration tests.
- End-to-end tests.
- Database migration tests.
- Security testing.
- Dependency audits.
- Deployment verification.
- Production monitoring.

**Maintained by:** MedOrbits Global Engineering  
**Repository:** `medorbits-global`  
**Directory:** `/apps/tests/unit/`
