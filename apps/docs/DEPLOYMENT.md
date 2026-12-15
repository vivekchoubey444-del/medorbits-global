# MEDORBITS GLOBAL
# PRODUCTION DEPLOYMENT & OPERATIONS POLICY

**Document:** `apps/docs/DEPLOYMENT.md`  
**Policy:** MO-DEPLOY-001  
**Version:** 3.0.0  
**Status:** Development  
**Runtime:** Node.js >=22.13.0  
**Package Manager:** npm >=10.8.0  
**Module System:** ECMAScript Modules (ESM)  
**Database:** PostgreSQL  
**Deployment Architecture:** Serverless API  
**Repository:** medorbits-global  
**Domain:** https://medorbits.in

—

# 1. PURPOSE

This document establishes the deployment, configuration,
release, verification, monitoring, and rollback requirements
for MedOrbits Global API services.

The deployment process must ensure:

- Reliable application delivery.
- Secure environment configuration.
- Consistent dependency installation.
- Database connectivity.
- API availability.
- Payment integration integrity.
- Document storage security.
- Automated quality validation.
- Production monitoring.
- Controlled deployment rollback.

Production deployments must not bypass mandatory
security and quality checks.

—

# 2. DEPLOYMENT ARCHITECTURE

MedOrbits Global uses a modular application architecture.

```text
                    MEDORBITS GLOBAL
                           |
                           |
                    GitHub Repository
                           |
                           |
                    GitHub Actions CI
                           |
             +-————+-————+
             |             |             |
          Linting        Tests       Security Audit
             |             |             |
             +-————+-————+
                           |
                    Build Validation
                           |
                           |
                   Deployment Provider
                           |
             +-————+-————+
             |             |             |
          API Runtime   PostgreSQL    File Storage
             |             |             |
             +-————+-————+
                           |
                     medorbits.in
                           |
                    Production Users
```

This architecture describes the intended deployment
workflow. Actual provider integrations must be configured
and verified independently.

—

# 3. REPOSITORY STRUCTURE

The deployment package is maintained under:

`apps/`

Expected structure:

```text
apps/
│
├── api/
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
│   ├── contact/
│   │   └── index.js
│   ├── lead/
│   │   └── index.js
│   ├── payment/
│   │   └── index.js
│   └── download/
│       └── index.js
│
├── docs/
│   ├── API.md
│   ├── DEPLOYMENT.md
│   └── SECURITY.md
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

Do not assume that every listed directory or module
is already implemented.

Verify the repository before deployment.

—

# 4. RUNTIME REQUIREMENTS

## 4.1 Node.js

Minimum supported runtime:

`Node.js >=22.13.0`

Recommended production runtime:

A supported Node.js 22 LTS or newer compatible LTS release.

The hosting provider must use a compatible runtime.

## 4.2 npm

Minimum supported version:

`npm >=10.8.0`

## 4.3 Module System

The package uses ECMAScript Modules.

The package manifest must declare:

```json
{
  “type”: “module”
}
```

Application source files must follow compatible
ECMAScript module conventions.

## 4.4 Dependency Installation

Use the committed lockfile.

Production or CI installation:

```bash
npm ci
```

Do not use an uncontrolled dependency installation
during production deployment.

—

# 5. DEPLOYMENT ENVIRONMENTS

MedOrbits should maintain separate deployment environments.

| Environment | Purpose |
|—|—|
| Development | Local development |
| Testing | Automated validation |
| Staging | Pre-production verification |
| Production | Public application |

## 5.1 Development

Purpose:

- Feature development.
- Local debugging.
- Unit testing.
- API experimentation.

## 5.2 Testing

Purpose:

- Automated integration tests.
- Database testing.
- Security validation.
- Regression testing.

Use synthetic data and isolated infrastructure.

## 5.3 Staging

Purpose:

- Production-like configuration.
- Deployment verification.
- Payment sandbox testing.
- End-to-end testing.

## 5.4 Production

Purpose:

- Live API services.
- Real student enquiries.
- Verified payment processing.
- Authorized document access.

Production credentials must never be reused in
development or automated testing.

—

# 6. ENVIRONMENT CONFIGURATION

Environment variables must be configured through
the hosting provider’s secure environment settings.

Example configuration:

```dotenv
NODE_ENV=production

DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE

APP_BASE_URL=https://medorbits.in

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

The above is an example only.

Actual variable requirements depend on the implemented
application modules.

## 6.1 Required Configuration

| Variable | Purpose |
|—|—|
| NODE_ENV | Runtime environment |
| DATABASE_URL | PostgreSQL connection |
| APP_BASE_URL | Canonical application URL |

## 6.2 Payment Configuration

| Variable | Purpose |
|—|—|
| RAZORPAY_KEY_ID | Razorpay public identifier |
| RAZORPAY_KEY_SECRET | Razorpay secret |
| RAZORPAY_WEBHOOK_SECRET | Webhook verification |
| STRIPE_SECRET_KEY | Stripe API authentication |
| STRIPE_WEBHOOK_SECRET | Stripe webhook verification |

Only configure providers that are actually integrated.

## 6.3 Secret Management Rules

- Never commit `.env` files.
- Never expose secrets to frontend code.
- Never print secrets in CI logs.
- Never store payment credentials in manifest files.
- Restrict production secret access.
- Rotate compromised credentials immediately.
- Use separate credentials for each environment.

—

# 7. DATABASE DEPLOYMENT

Database engine:

PostgreSQL

Node.js package:

`pg`

## 7.1 Database Requirements

Production PostgreSQL must support:

- Secure network connectivity.
- Connection pooling.
- Restricted database permissions.
- Encrypted connections where supported.
- Automated backups.
- Controlled migrations.
- Monitoring.
- Recovery procedures.

## 7.2 Database Deployment Sequence

1. Provision the production database.
2. Create a dedicated application database role.
3. Configure restricted permissions.
4. Configure DATABASE_URL.
5. Validate database connectivity.
6. Apply reviewed migrations.
7. Verify database schema.
8. Perform read/write health checks.
9. Verify application connectivity.

## 7.3 Database Security

The application must not use a PostgreSQL superuser
for ordinary application operations.

Use parameterized queries.

Never execute destructive schema changes automatically
without a reviewed migration and recovery plan.

## 7.4 Database Backups

Production backup policy should include:

- Automated scheduled backups.
- Point-in-time recovery where supported.
- Retention policies.
- Encrypted backup storage.
- Periodic restoration tests.
- Documented recovery procedures.

A backup is not considered reliable until restoration
has been tested.

—

# 8. SERVERLESS API DEPLOYMENT

The API package is located at:

`apps/`

Expected API entry points:

| Function | Entry |
|—|—|
| Health | `api/health/index.js` |
| Contact | `api/contact/index.js` |
| Lead | `api/lead/index.js` |
| Payment | `api/payment/index.js` |
| Download | `api/download/index.js` |

## 8.1 Routing Configuration

The deployment provider must map API paths correctly.

Intended public routes:

```text
GET  /api/health
POST /api/contact
POST /api/lead
POST /api/payment
GET  /api/download
```

The exact route mapping depends on the deployment
platform and its serverless function conventions.

A directory structure alone does not create an operational
serverless endpoint.

## 8.2 Runtime Compatibility

Verify:

- Node.js runtime support.
- ESM compatibility.
- Function entry-point conventions.
- Dependency resolution.
- Request and response handling.
- Function timeout limits.
- Request body limits.
- Deployment filesystem restrictions.

## 8.3 Serverless Considerations

Serverless functions may run in independent instances.

Therefore:

- Do not rely on persistent in-memory state.
- Use shared storage for distributed rate limiting.
- Use a managed database connection strategy.
- Implement idempotent payment processing.
- Avoid assuming local filesystem persistence.
- Keep functions stateless where practical.

—

# 9. GITHUB ACTIONS INTEGRATION

GitHub Actions should validate application changes
before production deployment.

Recommended CI sequence:

```text
Repository Checkout
        |
Runtime Setup
        |
Dependency Installation
        |
Syntax Validation
        |
ESLint
        |
Unit Tests
        |
Integration Tests
        |
Security Audit
        |
Production Build Validation
        |
Deployment Approval
        |
Production Deployment
        |
Post-Deployment Verification
```

## 9.1 CI Requirements

The workflow should:

- Use supported Node.js versions.
- Use npm ci.
- Validate package manifests.
- Run syntax checks.
- Run ESLint.
- Execute automated tests.
- Run dependency auditing.
- Validate deployment configuration.
- Preserve build artifacts where necessary.

## 9.2 Production Deployment Protection

Production deployment should require:

- Successful CI.
- Protected production branch.
- Required reviews.
- Approved deployment environment.
- Valid production secrets.
- Successful pre-deployment checks.

Do not expose deployment credentials to untrusted
pull-request workflows.

## 9.3 Deployment Concurrency

Prevent overlapping production deployments.

Use deployment concurrency controls and avoid running
multiple release operations against the same environment
simultaneously.

—

# 10. BUILD AND VALIDATION COMMANDS

Execute from the apps directory.

Install dependencies:

```bash
npm ci
```

Validate package dependencies:

```bash
npm run check:dependencies
```

Validate syntax:

```bash
npm run check:syntax
```

Run lint:

```bash
npm run lint
```

Run tests:

```bash
npm test
```

Run dependency audit:

```bash
npm audit
```

Run the configured validation workflow:

```bash
npm run validate
```

Only execute commands that exist in the actual
`apps/package.json`.

The root repository may have additional checks
that must also pass.

—

# 11. PAYMENT PROVIDER DEPLOYMENT

Payment providers:

- Razorpay.
- Stripe.

## 11.1 Test Mode

Before production activation:

1. Configure sandbox credentials.
2. Test order creation.
3. Test successful payment.
4. Test failed payment.
5. Test signature verification.
6. Test webhook delivery.
7. Test duplicate webhook handling.
8. Test database payment records.
9. Test reconciliation.

## 11.2 Production Activation

Production activation requires:

- Verified provider account.
- Correct production credentials.
- Correct webhook URLs.
- Correct webhook secrets.
- Valid TLS configuration.
- Successful signature verification.
- Verified payment amount calculation.
- Tested idempotency.
- Reconciliation procedures.

## 11.3 Webhook Security

Webhook processing must:

- Verify provider signatures.
- Validate event identifiers.
- Reject invalid signatures.
- Prevent duplicate processing.
- Record event status.
- Avoid trusting browser callbacks.

Do not activate live payment collection until
the full payment lifecycle has been tested.

—

# 12. DOCUMENT STORAGE DEPLOYMENT

Private application documents may contain sensitive
student information.

Production storage must provide:

- Private object storage.
- Access control.
- Secure upload validation.
- Safe download mechanisms.
- File size restrictions.
- File type verification.
- Malware scanning where available.
- Access logging.
- Retention and deletion policies.

Do not rely on ephemeral serverless filesystem storage
for permanent student document retention.

The database should store document metadata and secure
storage references.

—

# 13. DOMAIN AND HTTPS CONFIGURATION

Primary domain:

`medorbits.in`

Deployment must verify:

- Correct DNS records.
- Valid TLS certificate.
- HTTPS availability.
- Canonical hostname.
- Correct API routing.
- Secure HTTP headers.
- Correct CORS configuration.

Do not use wildcard CORS policies for authenticated
production APIs unless explicitly justified.

Allow only trusted application origins.

—

# 14. POST-DEPLOYMENT VERIFICATION

After deployment, verify every critical service.

## 14.1 API Health

```bash
curl -i https://medorbits.in/api/health
```

Expected behavior:

- Successful HTTP response.
- Valid JSON response.
- Correct service identification.
- No exposed secrets.

## 14.2 Contact API

Verify:

- Valid enquiry submission.
- Invalid email rejection.
- Missing field rejection.
- Rate limiting.
- Database persistence.

## 14.3 Lead API

Verify:

- Valid admission enquiry.
- Course validation.
- Admission year validation.
- Duplicate submission handling.
- Database persistence.

## 14.4 Payment API

Verify:

- Order creation.
- Signature validation.
- Webhook processing.
- Duplicate event rejection.
- Payment state consistency.

Use sandbox mode until production approval.

## 14.5 Download API

Verify:

- Authorized document access.
- Unauthorized request rejection.
- Ownership enforcement.
- Invalid document rejection.
- Path traversal protection.

—

# 15. PRODUCTION RELEASE CHECKLIST

## Repository

- [ ] Correct release branch.
- [ ] No uncommitted changes.
- [ ] Required reviews completed.
- [ ] CI checks passed.
- [ ] Package lockfile synchronized.

## Runtime

- [ ] Supported Node.js runtime.
- [ ] Compatible npm version.
- [ ] ESM configuration verified.
- [ ] Dependencies installed successfully.

## Database

- [ ] PostgreSQL connectivity verified.
- [ ] Migrations reviewed.
- [ ] Database permissions restricted.
- [ ] Backups verified.
- [ ] Restoration procedure tested.

## Security

- [ ] Production secrets configured.
- [ ] Authentication verified.
- [ ] Authorization verified.
- [ ] Rate limiting configured.
- [ ] CORS restrictions applied.
- [ ] Document access secured.
- [ ] Payment signatures verified.

## Payment

- [ ] Provider production account verified.
- [ ] Webhook configuration verified.
- [ ] Idempotency tested.
- [ ] Payment reconciliation tested.

## Deployment

- [ ] API routes mapped correctly.
- [ ] Domain configured.
- [ ] HTTPS enabled.
- [ ] Health check successful.
- [ ] Logs available.
- [ ] Monitoring enabled.

## Final Approval

- [ ] Production deployment approved.
- [ ] Post-deployment tests passed.
- [ ] Release recorded.
- [ ] Rollback procedure available.

—

# 16. ROLLBACK POLICY

Rollback must restore service without introducing
additional data integrity problems.

## 16.1 Application Rollback

1. Identify the failed release.
2. Stop additional deployment operations.
3. Identify the last known good release.
4. Redeploy the previous verified application version.
5. Verify runtime configuration.
6. Run health checks.
7. Run critical API tests.
8. Record the incident.

## 16.2 Database Rollback

Database rollback requires additional care.

Never automatically reverse production migrations
without reviewing data-loss implications.

Use:

- Backups.
- Point-in-time recovery where available.
- Forward-fix migrations where safer.
- Documented database recovery procedures.

## 16.3 Payment Reconciliation

Never assume an application rollback reverses
a completed payment.

Reconcile provider transactions against database
records after payment-related incidents.

—

# 17. MONITORING AND INCIDENT MANAGEMENT

Production monitoring should cover:

- API availability.
- HTTP error rates.
- Response latency.
- Database connectivity.
- Database pool exhaustion.
- Payment failures.
- Webhook failures.
- Document download failures.
- Unexpected traffic.
- Deployment failures.

Incident severity:

| Severity | Description |
|—|—|
| SEV-1 | Critical production outage or serious security incident |
| SEV-2 | Major application functionality unavailable |
| SEV-3 | Limited service degradation |
| SEV-4 | Minor issue or documentation defect |

Security incidents must follow the applicable
security response and credential rotation procedures.

—

# 18. RELEASE MANAGEMENT

Every production release should record:

- Release version.
- Commit SHA.
- Deployment timestamp.
- Deployment environment.
- Change summary.
- CI status.
- Migration status.
- Approval record.
- Verification results.
- Rollback reference.

Recommended release naming:

`medorbits-api-v3.0.0`

Release numbers must match the actual release
and package versioning policy.

—

# 19. OPERATIONAL RESPONSIBILITIES

Deployment responsibilities should be separated.

| Responsibility | Function |
|—|—|
| Development | Application implementation |
| Code review | Change verification |
| CI | Automated validation |
| Release management | Deployment approval |
| Operations | Availability and monitoring |
| Database administration | Database integrity |
| Security | Security verification |

Production credentials and deployment permissions
must follow least-privilege access principles.

—

# 20. OFFICIAL REFERENCES

Node.js:
https://nodejs.org/docs/

npm:
https://docs.npmjs.com/

GitHub Actions:
https://docs.github.com/actions

PostgreSQL:
https://www.postgresql.org/docs/

Next.js:
https://nextjs.org/docs

Vercel Functions:
https://vercel.com/docs/functions

Render:
https://render.com/docs

Razorpay:
https://razorpay.com/docs/

Stripe:
https://docs.stripe.com/

OWASP:
https://owasp.org/

—

# 21. FINAL DEPLOYMENT POLICY

MedOrbits Global production deployments must satisfy
the following conditions:

1. Reproducible dependency installation.
2. Verified runtime compatibility.
3. Successful automated validation.
4. Secure environment configuration.
5. Controlled database changes.
6. Verified API routing.
7. Payment security verification.
8. Private document storage.
9. Production health monitoring.
10. Tested rollback procedures.

No deployment should be declared production-ready
solely because a build or deployment command succeeds.

Operational readiness requires successful verification
of the deployed application and its critical dependencies.

—

**MEDORBITS GLOBAL**

Production Deployment & Operations Policy

Policy: MO-DEPLOY-001  
Version: 3.0.0  
Document: `apps/docs/DEPLOYMENT.md`  
Runtime: Node.js >=22.13.0  
Database: PostgreSQL  
Status: Development

END OF DOCUMENT
