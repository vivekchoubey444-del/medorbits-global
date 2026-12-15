# MedOrbits Global — Integration Testing

**Version:** 3.0.0  
**Policy:** MO-TEST-INT-001  
**Runtime:** Node.js >=22  
**Test Framework:** Node.js Built-in Test Runner  
**Database:** PostgreSQL

—

## 1. Purpose

This directory contains integration tests for the MedOrbits API.

The tests validate:

- HTTP endpoint behaviour.
- PostgreSQL persistence and queries.
- Authentication and authorization.
- Request validation and error handling.
- Payment checkout integration.
- Document access and download security.
- Health checks and database readiness.
- Privacy and security response requirements.

Integration tests must run against isolated test infrastructure, never production.

## 2. Directory Structure

```text
apps/tests/integration/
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

## 3. Requirements

| Requirement | Version |
|—|—|
| Node.js | >=22.0.0 |
| npm | >=10.8.0 |
| PostgreSQL | Supported project version |
| Test runner | Node.js `node:test` |
| Database driver | `pg` |

Install dependencies:

```bash
npm install
```

## 4. Environment Configuration

Create a dedicated test environment file.

Example `.env.test`:

```dotenv
NODE_ENV=test

TEST_API_BASE_URL=http://localhost:3000
TEST_DATABASE_URL=postgresql://localhost:5432/medorbits_test

TEST_TIMEOUT_MS=15000
TEST_DB_POOL_MAX=5

TEST_AUTH_TOKEN=YOUR_TEST_ACCESS_TOKEN
TEST_PAYMENT_AUTH_TOKEN=YOUR_TEST_PAYMENT_TOKEN

TRUST_PROXY_IP=false
```

Never commit real credentials, payment secrets, production tokens, or personal information.

The database name should contain `test`.

## 5. Database Preparation

Create the integration database:

```sql
CREATE DATABASE medorbits_test;
```

Apply the required application migrations before running tests.

Required tables include:

- `contact_messages`
- `leads`
- `documents`
- `document_download_audit`
- `payment_products`
- `payment_orders`

Verify database connectivity:

```bash
psql “$TEST_DATABASE_URL” -c “SELECT 1;”
```

## 6. Starting the API

Start the API server using the test environment.

```bash
NODE_ENV=test npm run start
```

Confirm that the server is reachable:

```bash
curl http://localhost:3000/api/health
```

The API should be available before running endpoint integration tests.

## 7. Test Files

### Authentication

`auth.test.js`

Validates:

- Missing and malformed bearer tokens.
- Token expiration.
- Issuer and audience validation.
- Invalid cryptographic signatures.
- Inactive and deleted accounts.
- Role-based access control.
- Permission checks.
- Tenant isolation.
- Optional authentication.

### Contact

`contact.test.js`

Validates:

- Contact form submissions.
- Email and phone validation.
- Required fields.
- Message length restrictions.
- PostgreSQL persistence.
- Optional fields.
- Unsupported methods.
- Response privacy.

### Download

`download.test.js`

Validates:

- Authentication requirements.
- Document ownership.
- Tenant isolation.
- Signed download URL generation.
- File access restrictions.
- Audit logging.
- Invalid and unavailable documents.

### Health

`health.test.js`

Validates:

- Application liveness.
- Database readiness.
- HTTP status codes.
- Response headers.
- Request identifiers.
- Timeout behaviour.
- Information disclosure prevention.

### Lead

`lead.test.js`

Validates:

- Lead creation.
- Consent enforcement.
- Input validation.
- Database persistence.
- Email normalization.
- Unique references.
- Personal data protection.

### Payment

`payment.test.js`

Validates:

- Stripe checkout creation.
- Razorpay checkout creation.
- Product pricing.
- Idempotency.
- Invalid payment requests.
- Payment persistence.
- Provider response validation.
- Secret protection.

## 8. Running Tests

Run an individual test:

```bash
node —test apps/tests/integration/auth.test.js
```

Run all integration tests:

```bash
node —test apps/tests/integration/*.test.js
```

Run with test environment variables:

```bash
NODE_ENV=test \
TEST_DATABASE_URL=“postgresql://localhost:5432/medorbits_test” \
TEST_API_BASE_URL=“http://localhost:3000” \
node —test apps/tests/integration/*.test.js
```

For tests requiring authentication:

```bash
TEST_AUTH_TOKEN=“YOUR_TEST_TOKEN” \
TEST_PAYMENT_AUTH_TOKEN=“YOUR_PAYMENT_TEST_TOKEN” \
node —test apps/tests/integration/*.test.js
```

## 9. Test Lifecycle

The shared infrastructure provides:

| Function | Responsibility |
|—|—|
| `initializeTestDatabase()` | Initialize PostgreSQL |
| `getTestPool()` | Retrieve the test connection pool |
| `queryTestDatabase()` | Execute test queries |
| `closeTestDatabase()` | Close database connections |
| `createTestId()` | Generate unique test identifiers |
| `createTestEmail()` | Generate unique test emails |
| `createTestContact()` | Create contact fixtures |
| `createTestLead()` | Create lead fixtures |
| `createTestPayment()` | Create payment fixtures |
| `createTestDocument()` | Create document fixtures |
| `apiRequest()` | Execute API requests |
| `registerCleanup()` | Register fixture cleanup |
| `cleanupTestRecords()` | Remove registered records |
| `teardownIntegrationTests()` | Execute teardown lifecycle |

Import shared utilities from `setup.js`.

## 10. Security Requirements

All integration tests must follow these requirements:

1. Never connect to production databases.
2. Never use production payment credentials.
3. Never use real customer documents.
4. Never expose passwords or access tokens in test output.
5. Use unique identifiers for test fixtures.
6. Use parameterized SQL queries.
7. Verify authorization at the server boundary.
8. Verify tenant isolation.
9. Test invalid and malicious inputs.
10. Clean up test data after execution.

Payment tests must use Stripe and Razorpay test environments or deterministic mocks.

Document tests must use test-only storage adapters.

## 11. Test Isolation and Parallel Execution

Tests may execute concurrently under Node.js.

Therefore:

- Use unique fixture identifiers.
- Avoid shared mutable records.
- Avoid deleting records created by other tests.
- Do not run global cleanup from individual concurrent test files.
- Use isolated databases or schemas for parallel workers.
- Use sequential execution where tests share infrastructure.

Recommended initial execution:

```bash
node —test —test-concurrency=1 apps/tests/integration/*.test.js
```

The shared `setup.js` and `teardown.js` modules are utilities, not an automatic global lifecycle manager. A centralized runner should own database initialization and shutdown when multiple test files share a database.

## 12. CI/CD Integration

Recommended GitHub Actions execution:

```yaml
- name: Run API integration tests
  working-directory: apps
  env:
    NODE_ENV: test
    TEST_API_BASE_URL: http://localhost:3000
    TEST_DATABASE_URL: ${{ secrets.TEST_DATABASE_URL }}
    TEST_AUTH_TOKEN: ${{ secrets.TEST_AUTH_TOKEN }}
    TEST_PAYMENT_AUTH_TOKEN: ${{ secrets.TEST_PAYMENT_AUTH_TOKEN }}
  run: node —test —test-concurrency=1 tests/integration/*.test.js
```

The workflow must start the API and PostgreSQL test service, apply migrations, and configure test-only adapters before executing tests.

## 13. Troubleshooting

### Database connection failure

Check:

```bash
psql “$TEST_DATABASE_URL” -c “SELECT 1;”
```

### API connection failure

Check:

```bash
curl http://localhost:3000/api/health
```

### Missing database table

Apply the relevant migration before running tests.

### Authentication failures

Verify token expiration, issuer, audience, signature configuration, and test principal records.

### Payment failures

Verify provider test-mode configuration and checkout adapter availability.

### Cleanup failures

Check foreign-key dependencies, registered fixtures, and database permissions.

## 14. Completion Criteria

Integration testing is considered successful when:

- All required tests pass.
- No test connects to production.
- Database fixtures are cleaned up.
- Authentication and authorization checks work.
- Payment test adapters return valid responses.
- Document access controls are enforced.
- No secrets or sensitive personal data appear in responses.
- The test process exits without leaked database connections.

## 15. Maintenance Policy

**Policy:** MO-TEST-INT-001

Changes to API contracts, database schemas, authentication, payment providers, or document storage must include corresponding integration-test updates.

Review this directory whenever a production API endpoint or security policy changes.

—

**MedOrbits Global**  
Engineering · Quality Assurance · API Reliability
