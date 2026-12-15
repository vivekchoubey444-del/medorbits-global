# MedOrbits Global — Security Test Suite

**Directory:** `/apps/tests/security/`  
**Policy:** MO-SEC-TEST-001  
**Version:** 1.0.0  
**Runtime:** Node.js >=22.13.0  
**Test Framework:** Node.js built-in test runner  
**Classification:** Internal Engineering Documentation

—

## 1. Purpose

The security test suite validates the security controls protecting the MedOrbits Global platform.

It is designed to identify vulnerabilities involving:

- Authentication and authorization bypasses.
- Cross-tenant data exposure.
- Session fixation and hijacking.
- Cross-site scripting (XSS).
- SQL and NoSQL injection.
- Cross-site request forgery (CSRF).
- Insecure direct object references (IDOR).
- Payment webhook forgery.
- Rate-limit bypasses.
- Insecure file uploads.
- Sensitive information disclosure.
- HTTP security-header misconfiguration.
- Input validation weaknesses.

Security tests must complement unit, integration, dependency, static-analysis, and deployment validation.

Passing a test suite does not establish that the entire application is secure.

—

## 2. Directory Structure

```text
apps/
└── tests/
    └── security/
        ├── README.md
        │
        ├── auth.security.test.js
        ├── authorization.security.test.js
        ├── cors.security.test.js
        ├── data-exposure.security.test.js
        ├── file-upload.security.test.js
        ├── headers.security.test.js
        ├── injection.security.test.js
        ├── input-validation.security.test.js
        ├── payment-webhook.security.test.js
        ├── rate-limit.security.test.js
        ├── session.security.test.js
        └── tenant-isolation.security.test.js
```

Additional test suites may be introduced when new security-sensitive features are implemented.

Examples:

- API key security.
- Password-reset security.
- OAuth security.
- Account recovery.
- Encryption and key management.
- Audit-log integrity.
- Storage authorization.
- Webhook replay protection.
- Database row-level security.

—

## 3. Security Test Inventory

| Test suite | Primary responsibility |
|—|—|
| `auth.security.test.js` | Authentication and token validation |
| `authorization.security.test.js` | Roles, permissions, and ownership |
| `cors.security.test.js` | Cross-origin access controls |
| `data-exposure.security.test.js` | Sensitive information disclosure |
| `file-upload.security.test.js` | Upload validation and path traversal |
| `headers.security.test.js` | HTTP security headers |
| `injection.security.test.js` | SQL, NoSQL, XSS, and command injection |
| `input-validation.security.test.js` | Request and schema validation |
| `payment-webhook.security.test.js` | Payment signature and replay protection |
| `rate-limit.security.test.js` | Abuse prevention and request throttling |
| `session.security.test.js` | Session lifecycle and CSRF protection |
| `tenant-isolation.security.test.js` | Multi-tenant authorization and data isolation |

—

## 4. Runtime Requirements

The security test environment must use:

- Node.js >=22.13.0.
- npm >=10.8.0.
- ES modules.
- The committed package lockfile.
- Isolated test configuration.
- Non-production database credentials.
- Synthetic test identities and records.

Verify the runtime:

```bash
node —version
npm —version
```

Install dependencies from the lockfile:

```bash
npm ci
```

Never run destructive security tests against production systems.

—

## 5. Execute Security Tests

### Run every security test

From the repository root:

```bash
node —test apps/tests/security/*.security.test.js
```

### Run an individual suite

```bash
node —test apps/tests/security/auth.security.test.js
```

```bash
node —test apps/tests/security/authorization.security.test.js
```

```bash
node —test apps/tests/security/cors.security.test.js
```

```bash
node —test apps/tests/security/data-exposure.security.test.js
```

```bash
node —test apps/tests/security/file-upload.security.test.js
```

```bash
node —test apps/tests/security/headers.security.test.js
```

```bash
node —test apps/tests/security/injection.security.test.js
```

```bash
node —test apps/tests/security/input-validation.security.test.js
```

```bash
node —test apps/tests/security/payment-webhook.security.test.js
```

```bash
node —test apps/tests/security/rate-limit.security.test.js
```

```bash
node —test apps/tests/security/session.security.test.js
```

```bash
node —test apps/tests/security/tenant-isolation.security.test.js
```

### Generate a test report

```bash
node —test \
  —test-reporter=spec \
  apps/tests/security/*.security.test.js
```

For machine-readable CI output:

```bash
node —test \
  —test-reporter=tap \
  apps/tests/security/*.security.test.js
```

—

## 6. Authentication Security

Authentication tests must verify:

1. Missing authorization credentials are rejected.
2. Invalid bearer tokens are rejected.
3. Expired tokens are rejected.
4. Unsupported signing algorithms are rejected.
5. Invalid issuer and audience claims are rejected.
6. Inactive and suspended accounts are rejected.
7. Authentication failures do not disclose secrets.
8. User identity is obtained from verified token claims.
9. Client-supplied identity fields cannot override authenticated identity.
10. Authentication middleware fails closed.

Production authentication must use an established cryptographic verification library or trusted identity provider.

Do not implement production JWT verification using unverified token decoding.

—

## 7. Authorization Security

Authorization tests must verify:

- Role-based access control.
- Permission-based access control.
- Resource ownership.
- Tenant membership.
- Administrative privilege boundaries.
- Inactive account restrictions.
- Unauthorized resource modification.
- Privilege escalation prevention.
- Deny-by-default behavior.

Authentication establishes identity. Authorization determines what that identity may access.

These controls must remain separate.

—

## 8. Multi-Tenant Isolation

Every tenant-owned record must be isolated.

The following data categories require tenant-aware authorization:

- Student profiles.
- Applications.
- Leads.
- Contact submissions.
- Payments.
- Documents.
- Institutions.
- Counsellor records.
- Recruitment records.
- Reports and exports.
- Notifications.
- Audit records.

### Mandatory controls

1. Derive tenant identity from trusted authentication context.
2. Never trust `tenantId` supplied only through request headers, query parameters, or request bodies.
3. Include tenant predicates in database queries.
4. Enforce tenant ownership on reads, updates, and deletes.
5. Include tenant identifiers in cache keys.
6. Apply tenant-aware storage authorization.
7. Propagate tenant context into background jobs.
8. Protect exports and downloadable documents.
9. Restrict platform-administrator access explicitly.
10. Audit privileged cross-tenant operations.

### PostgreSQL Row-Level Security

Where appropriate, enforce tenant isolation at the database layer.

Illustrative policy:

```sql
ALTER TABLE tenant_resources ENABLE ROW LEVEL SECURITY;

ALTER TABLE tenant_resources FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_resource_isolation
ON tenant_resources
USING (
  tenant_id = current_setting(‘app.tenant_id’, true)
)
WITH CHECK (
  tenant_id = current_setting(‘app.tenant_id’, true)
);
```

Production implementation requirements:

- Set tenant context transaction-locally.
- Use parameterized SQL.
- Ensure the application role does not bypass RLS.
- Test pooled-connection context cleanup.
- Test both reads and writes.
- Test missing tenant context.
- Test privileged database roles separately.

The SQL above is illustrative. It must be adapted to the actual database schema and connection-management strategy.

—

## 9. Session Security

Session tests must verify:

- Cryptographically random session identifiers.
- Session rotation after authentication.
- Session rotation after privilege changes.
- Secure cookie configuration.
- Server-side session expiration.
- Idle timeout.
- Logout invalidation.
- Password-reset session revocation.
- CSRF protection.
- Concurrent-session isolation.
- Session ownership validation.

Production cookie requirements should include:

```text
HttpOnly
Secure
SameSite=Lax or Strict
Path=/
```

For a `__Host-` cookie, also require:

- `Secure`.
- `Path=/`.
- No `Domain` attribute.

Session revocation must be enforced by the actual shared session store, not only by client-side cookie deletion.

—

## 10. Injection and Input Validation

The application must reject or safely handle:

- SQL injection payloads.
- NoSQL operator injection.
- Prototype-pollution keys.
- Reflected and stored XSS payloads.
- Command injection payloads.
- Path traversal.
- Malformed JSON.
- Invalid identifiers.
- Unexpected object structures.
- Excessively large request bodies.
- Invalid numeric values.
- Invalid dates.
- Unexpected fields in privileged request schemas.

### Required engineering practices

- Use parameterized database queries.
- Validate inputs at API boundaries.
- Apply output encoding appropriate to the rendering context.
- Avoid constructing shell commands from user input.
- Reject unexpected privileged fields.
- Validate uploaded file names and content.
- Do not rely on input sanitization as a substitute for output encoding.

—

## 11. File Upload Security

File-upload tests should cover:

- File-size limits.
- MIME-type validation.
- File-signature inspection.
- Filename validation.
- Path traversal prevention.
- Storage-root containment.
- Randomized storage keys.
- Authorization before upload and download.
- Private storage by default.
- Malware scanning where appropriate.
- Safe content disposition.
- Signed download URL expiration.

File extensions and client-provided MIME types must not be treated as proof of file content.

PDF, image, and document uploads must be validated according to the actual supported formats.

—

## 12. Payment Webhook Security

Payment webhooks must be verified before processing payment state changes.

Supported provider integrations may include:

- Razorpay.
- Stripe.

### Mandatory controls

1. Verify signatures using the official provider SDK or documented cryptographic mechanism.
2. Preserve the exact raw request body.
3. Reject invalid signatures.
4. Validate the event structure.
5. Prevent replay attacks.
6. Implement durable event idempotency.
7. Verify payment amount and currency.
8. Validate the payment-order relationship.
9. Prevent duplicate payment fulfillment.
10. Maintain an auditable transaction history.

Never mark an order as paid solely because a client reports a successful payment.

The production webhook handler must use provider-verified event data.

—

## 13. Rate-Limit Security

Rate-limit tests should cover sensitive operations:

- Login.
- OTP generation.
- Password reset.
- Account recovery.
- Contact submissions.
- Lead submissions.
- Payment creation.
- Document downloads.
- Public search endpoints.

Production rate limiting must:

- Use shared storage in multi-instance deployments.
- Apply atomic counters.
- Support configurable thresholds.
- Return appropriate HTTP 429 responses.
- Avoid trusting arbitrary forwarded IP headers.
- Use multiple throttling dimensions where appropriate.
- Avoid exposing sensitive account information through rate-limit responses.

An in-memory limiter alone is not sufficient for distributed production deployment.

—

## 14. HTTP Security Headers and CORS

The application must validate:

- Content-Security-Policy.
- Strict-Transport-Security.
- X-Content-Type-Options.
- X-Frame-Options or CSP frame-ancestors.
- Referrer-Policy.
- Permissions-Policy.
- Cache-Control for sensitive responses.
- CORS allowlist behavior.
- Preflight request handling.
- Credentialed cross-origin access.

CORS is not authentication or authorization.

Production origins must be explicitly configured. Do not use unrestricted wildcard origins with credentialed requests.

—

## 15. Sensitive Data Protection

Tests must verify that responses and logs do not expose:

- Passwords.
- Password hashes.
- Session identifiers.
- Access tokens.
- Refresh tokens.
- API keys.
- Database credentials.
- Payment secrets.
- Private document URLs.
- Personal information not required by the response.

Use structured logging and centralized redaction.

Never log raw authentication cookies, authorization headers, or payment signatures.

—

## 16. Test Design Standards

Every security test should follow these principles.

### 16.1 Deterministic execution

Tests must:

- Use controlled synthetic fixtures.
- Avoid production services.
- Avoid dependence on current wall-clock time where practical.
- Avoid shared mutable state.
- Clean up temporary resources.
- Avoid nondeterministic network calls.

### 16.2 Negative testing

Every security-sensitive feature should include both:

- Authorized behavior tests.
- Unauthorized behavior tests.

A successful authorized request alone is not sufficient security coverage.

### 16.3 Fail-closed behavior

Missing, invalid, expired, or ambiguous security context must not grant access.

### 16.4 Real implementation coverage

Reference models and helper-function tests are useful for policy verification, but they do not prove that production middleware or database queries enforce the same policy.

Integration tests must exercise the actual API and storage layers.

### 16.5 No security theater

Do not treat the following as sufficient evidence of security:

- A test that only checks a local helper function.
- A mock that always returns an authorized result.
- A hardcoded expected security value.
- An in-memory simulation of distributed behavior.
- A test that never reaches the actual protected endpoint.

—

## 17. Test Environment and Secrets

Use a dedicated test environment.

Recommended environment variables:

```dotenv
NODE_ENV=test

DATABASE_URL=

SESSION_SECRET=

SESSION_COOKIE_NAME=__Host-medorbits_session

SESSION_TTL=1800000

CORS_ALLOWED_ORIGINS=http://localhost:3000

TRUST_PROXY_IP=false
```

These are example settings, not a production `.env` file.

Rules:

- Never commit real credentials.
- Never use production payment secrets.
- Never expose database credentials in CI logs.
- Never share session secrets between test and production.
- Use isolated databases for destructive tests.
- Use provider sandbox credentials for payment integration tests.

—

## 18. CI/CD Integration

Security suites should run as part of the repository CI workflow.

Recommended execution order:

1. Dependency installation.
2. Static analysis.
3. Formatting and lint validation.
4. Unit tests.
5. Security tests.
6. Integration tests.
7. Build validation.
8. Dependency vulnerability scanning.
9. Secret scanning.
10. Deployment approval.

Example GitHub Actions step:

```yaml
- name: Run security regression tests
  run: |
    node —test \
      —test-reporter=spec \
      apps/tests/security/*.security.test.js
```

The workflow must fail when a security test fails.

Do not mark security tests as optional or use `continue-on-error: true` for mandatory security checks.

—

## 19. Additional Security Scanning

The Node.js test runner does not replace dedicated security scanning.

Recommended checks include:

### Dependency auditing

```bash
npm audit —audit-level=high
```

### Dependency inventory

```bash
npm ls —all
```

### Secret scanning

Use an approved secret-scanning tool in the repository and CI workflow.

### Static application security testing

Use an approved SAST tool to inspect:

- Authentication paths.
- Authorization checks.
- Database access.
- File handling.
- Cryptographic operations.
- Request parsing.
- External integrations.

### Dynamic application security testing

Run authorized DAST scans against a dedicated staging environment.

Do not run intrusive scans against production without explicit authorization and an approved test window.

—

## 20. Security Severity Classification

| Severity | Description | Response |
|—|—|—|
| Critical | Authentication bypass, cross-tenant data compromise, payment compromise | Block release and investigate immediately |
| High | Privilege escalation, sensitive data exposure, exploitable injection | Block release until resolved |
| Medium | Security-control weakness with limited exploitability | Fix before release or document approved exception |
| Low | Limited-impact security issue | Track and remediate |
| Informational | Hardening or defense-in-depth improvement | Review and prioritize |

Severity must be determined using exploitability, impact, exposure, and affected assets.

—

## 21. Release Acceptance Criteria

A release must not be considered security-approved solely because the test runner exits successfully.

Required release checks:

- [ ] All mandatory security tests execute.
- [ ] No unexplained test failures.
- [ ] No unresolved critical security vulnerabilities.
- [ ] No unresolved high-severity release blockers.
- [ ] Authentication and authorization integration tests pass.
- [ ] Tenant isolation is verified against actual database operations.
- [ ] Session lifecycle is verified against the actual session store.
- [ ] Payment webhook signatures are verified using provider-supported mechanisms.
- [ ] Rate limiting works across deployed instances.
- [ ] Security headers and CORS policies are validated.
- [ ] Dependency and secret scans are reviewed.
- [ ] Production environment secrets are protected.
- [ ] Security-sensitive changes receive code review.

—

## 22. Maintenance Policy

Every new security-sensitive feature must include corresponding regression tests.

When changing authentication, authorization, database access, session management, payments, or storage:

1. Review the affected security suites.
2. Add tests for new attack paths.
3. Update integration tests.
4. Verify behavior against actual production adapters.
5. Update this README if coverage or execution requirements change.
6. Document known limitations.

Test suites must be reviewed whenever the relevant API contract changes.

—

## 23. Security Engineering Principle

**Never trust client-supplied identity, authorization, tenant ownership, payment status, file metadata, or session state.**

All security-sensitive decisions must be enforced server-side using verified identity, explicit authorization, validated input, and trusted persistent state.

—

**Document:** MedOrbits Global Security Test Suite  
**Policy:** MO-SEC-TEST-001  
**Owner:** MedOrbits Engineering  
**Status:** Security testing documentation
