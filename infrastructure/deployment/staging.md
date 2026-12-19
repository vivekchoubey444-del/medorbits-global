# MedOrbits Global — Staging Deployment Runbook

**File:** `infrastructure/deployment/staging.md`  
**Version:** 1.0.0  
**Environment:** Staging  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Database:** MySQL / InnoDB  
**Deployment Platform:** Render (subject to configuration verification)  
**Domain:** `staging.medorbits.in`  
**Status:** Deployment Baseline  
**Classification:** Internal

—

## 1. Purpose

This document defines the staging deployment and validation procedures for MedOrbits Global.

Staging provides a controlled environment for validating application releases before production deployment.

Objectives:

- Validate new application releases.
- Test database migrations.
- Verify API functionality.
- Test frontend integration.
- Validate authentication and authorization.
- Test background workers.
- Verify third-party integrations.
- Detect deployment regressions.
- Validate production configuration compatibility.
- Reduce production deployment risk.

Staging should resemble production architecture while remaining isolated from production data and credentials.

## 2. Staging Environment Principles

1. Maintain isolation from production.
2. Use independent credentials.
3. Use test or synthetic data.
4. Validate changes before production.
5. Reproduce production configuration where practical.
6. Avoid real customer transactions.
7. Validate database migrations.
8. Test deployment and rollback.
9. Monitor application health.
10. Document test results.

## 3. Staging Architecture

```text
                    Development
                         |
                         v
                    GitHub Repo
                         |
                         v
                    Pull Request
                         |
                         v
                  Automated CI Tests
                         |
                         v
                   Staging Release
                         |
             +————+————+
             |           |           |
             v           v           v
          Frontend     Express      Workers
                        API
                         |
                         v
                    Staging MySQL
                         |
             +————+————+
             |           |           |
             v           v           v
          Test Data   Test Storage  Monitoring
                         |
                         v
                 Release Validation
                         |
                         v
                 Production Approval
```

This is the intended logical architecture. Actual deployment components must be verified.

## 4. Staging Environment Configuration

Recommended environment identifier:

```text
staging
```

Suggested endpoints:

| Component | Address |
|—|—|
| Website | `https://staging.medorbits.in` |
| API | `https://staging-api.medorbits.in` |
| Health | `/health` |
| Liveness | `/health/live` |
| Readiness | `/health/ready` |

Create DNS records only after confirming the actual hosting provider and deployment target.

Do not assume these hostnames are already active.

## 5. Environment Isolation

Staging must not share production credentials or writable resources.

| Resource | Staging requirement |
|—|—|
| Database | Separate database |
| Database credentials | Staging-specific |
| Authentication secrets | Staging-specific |
| Payment gateway | Sandbox credentials |
| Email provider | Test configuration |
| SMS provider | Test configuration |
| AI provider | Restricted test credentials |
| Document storage | Staging bucket or isolated namespace |
| Queue infrastructure | Staging queues |
| Monitoring | Staging environment labels |

Never connect staging to the production database for routine testing.

Do not use production payment credentials in staging.

## 6. Source Code Preparation

Before deploying:

- [ ] Changes reviewed.
- [ ] Pull request approved.
- [ ] Target commit identified.
- [ ] No unresolved merge conflicts.
- [ ] No committed credentials.
- [ ] Dependency changes reviewed.
- [ ] Database migrations included.
- [ ] Release notes prepared.

Recommended release branch strategy:

```text
main
  |
  +— feature/*
  |
  +— release/*
  |
  +— hotfix/*
```

The actual branching strategy should match the repository’s Git workflow.

## 7. Runtime Validation

The application requires Node.js 20 or later.

Verify:

```bash
node —version
npm —version
```

Confirm the project engine configuration:

```json
{
  “engines”: {
    “node”: “>=20.0.0”
  }
}
```

Prefer a supported Node.js LTS version for staging and production.

Test the exact runtime selected by the hosting platform.

## 8. Dependency Installation

Use the committed package lockfile.

```bash
npm ci
```

Do not update dependency versions during routine deployment.

Review dependencies:

```bash
npm audit
```

Resolve security findings according to their severity and compatibility impact.

Avoid blindly applying major dependency upgrades.

## 9. Build and Test Validation

Execute the scripts configured in the actual project package files.

Example:

```bash
npm run lint
npm test
npm run build
```

For a monorepo, execute the corresponding workspace commands.

### Required validation

- JavaScript syntax.
- TypeScript checks, where applicable.
- Backend startup.
- Frontend build.
- API route registration.
- Database repository integration.
- Authentication.
- Authorization.
- Request validation.
- File upload handling.
- Error handling.
- Critical application workflows.

## 10. Staging Environment Variables

Configure variables through the staging hosting environment.

Example:

```text
NODE_ENV=staging
APP_ENV=staging
PORT=<platform-assigned-port>
DATABASE_URL=<staging-database-url>
SESSION_SECRET=<staging-secret>
JWT_SECRET=<staging-secret>
AI_API_KEY=<staging-provider-key>
PAYMENT_SECRET_KEY=<sandbox-payment-secret>
```

These are illustrative names. Only configure variables supported by the application.

### Configuration requirements

- Use staging-specific secrets.
- Use test payment credentials.
- Disable production-only integrations where appropriate.
- Restrict CORS to approved staging origins.
- Avoid exposing backend secrets in frontend builds.
- Validate required variables during startup.
- Never commit staging `.env` files.

## 11. Database Deployment

Staging database migrations must be tested before production.

### Migration procedure

1. Confirm the staging database.
2. Record the current schema version.
3. Review migration files.
4. Verify migration ordering.
5. Execute migrations using the approved migration tool.
6. Validate schema changes.
7. Run application integration tests.
8. Check database errors.
9. Record migration results.

### Migration validation

Check:

- New tables.
- Modified columns.
- Indexes.
- Foreign keys.
- Unique constraints.
- Default values.
- Data transformations.
- Rollback feasibility.

Do not run unreviewed destructive SQL against staging databases containing data that must be preserved.

### Production compatibility

Where possible, test migrations using a database version and schema configuration compatible with production.

Staging data should be synthetic or appropriately anonymized.

## 12. Render Deployment

Render is the documented deployment target in the current project context. Verify the actual service configuration before using these commands.

### Pre-deployment configuration

Confirm:

- GitHub repository.
- Staging branch or deployment commit.
- Root directory.
- Build command.
- Start command.
- Node.js version.
- Environment variables.
- Health-check path.

### Typical commands

Build:

```bash
npm ci
```

Start:

```bash
npm start
```

Use the actual scripts and settings configured in the service.

### Deployment sequence

1. Select the approved commit.
2. Start the staging deployment.
3. Review build logs.
4. Review startup logs.
5. Confirm application initialization.
6. Verify health endpoints.
7. Run automated smoke tests.
8. Perform manual acceptance tests.
9. Record the deployment result.

## 13. Frontend Staging Deployment

Verify:

- Staging API base URL.
- Asset paths.
- SPA routing.
- Authentication redirects.
- CORS configuration.
- Responsive layout.
- Browser console.
- Network requests.
- Error boundaries.
- Static asset delivery.

Example:

```bash
npm ci
npm run build
```

Never include production secrets in frontend configuration.

## 14. Cloudflare Staging Configuration

Where Cloudflare is used, verify:

- Staging DNS records.
- HTTPS.
- TLS certificate validity.
- API hostname routing.
- Origin connectivity.
- CORS.
- WAF configuration.
- Rate limiting.
- Cache rules.

Suggested origins:

```text
staging.medorbits.in
staging-api.medorbits.in
```

Configure DNS only after confirming the actual hosting destination.

### Worker deployment

If a compatible Cloudflare Worker has been implemented:

```bash
npx wrangler deploy —env staging
```

This deploys a Worker, not the existing Express application.

Do not use it as a replacement for backend deployment.

## 15. Background Worker Testing

Where background workers are configured, staging must use isolated queues and credentials.

Test:

- Worker startup.
- Queue connectivity.
- Job processing.
- Retry behavior.
- Dead-letter handling.
- Idempotency.
- Graceful shutdown.
- Database connection limits.
- Provider failures.

Relevant documentation:

```text
infrastructure/queues/
├── README.md
├── retry-policy.md
├── dead-letter-policy.md
└── worker-scaling.md
```

Use test data and sandbox integrations.

Do not allow staging workers to consume production jobs.

## 16. Functional Testing

Validate major MedOrbits workflows.

### Education

- [ ] Course directory.
- [ ] College directory.
- [ ] University information.
- [ ] Course search.
- [ ] Education guidance.

### Admissions

- [ ] Student registration.
- [ ] Application creation.
- [ ] Application status.
- [ ] Document submission.
- [ ] Document verification.
- [ ] Admission workflow.

### Student services

- [ ] Student dashboard.
- [ ] Profile management.
- [ ] Notifications.
- [ ] Support requests.

### Payments

- [ ] Payment sandbox integration.
- [ ] Transaction creation.
- [ ] Provider callback handling.
- [ ] Duplicate callback handling.
- [ ] Refund sandbox testing, if implemented.
- [ ] Reconciliation.

### Recruitment and careers

- [ ] Employer registration.
- [ ] Job listing.
- [ ] Internship listing.
- [ ] Candidate applications.
- [ ] Recruitment workflow.

### Administration

- [ ] Role permissions.
- [ ] Administrative dashboard.
- [ ] Audit records.
- [ ] Access restrictions.

Only test workflows that are implemented in the current application.

## 17. Security Testing

Staging should validate:

- Authentication enforcement.
- Authorization boundaries.
- Input validation.
- File upload restrictions.
- Rate limiting.
- CORS policies.
- Session security.
- Token expiration.
- Sensitive information handling.
- Administrative access controls.

Use approved security testing tools and test accounts.

Do not use real student identity documents or payment credentials.

## 18. Performance Testing

Conduct representative load testing before major production releases.

Measure:

- Request throughput.
- p50 latency.
- p95 latency.
- p99 latency.
- HTTP 5xx rate.
- CPU utilization.
- Memory utilization.
- Database connections.
- Slow query count.
- Queue processing time.

Do not generate uncontrolled load against production dependencies.

Staging performance results should be interpreted in light of hardware and database differences from production.

## 19. Health Checks

Required checks:

```text
GET /health
GET /health/live
GET /health/ready
```

Where implemented, also validate:

```text
GET /health/dependencies
GET /health/deep
```

Verify:

- Correct HTTP status.
- Correct response structure.
- No sensitive information leakage.
- Database connectivity.
- Worker availability.
- Graceful startup.
- Graceful shutdown.

Detailed diagnostics must be restricted.

Reference:

`../monitoring/health-checks.md`

## 20. Monitoring and Logs

Monitor:

- Application errors.
- API latency.
- Database connections.
- Worker failures.
- Queue backlog.
- Storage errors.
- External provider failures.
- Deployment restarts.

Staging alerts should be separated from production alerts.

Do not allow test failures to trigger production incident escalation.

Related documentation:

```text
infrastructure/monitoring/
├── README.md
├── alerting.md
└── health-checks.md
```

## 21. Staging Acceptance Criteria

A release may be approved for production when:

- All mandatory automated tests pass.
- Critical functional workflows pass.
- No unresolved critical security issues remain.
- Database migrations are validated.
- Health checks pass.
- No unexpected application error spike exists.
- Payment sandbox tests pass where applicable.
- Worker processing is validated.
- Deployment and rollback procedures are understood.
- Release owner approves the candidate.

Any exception must be documented and approved by the responsible owner.

## 22. Staging Rollback

Rollback should be performed when a deployment introduces:

- Application startup failures.
- Major functional regressions.
- Database connectivity problems.
- Authentication failures.
- Critical security issues.
- Unrecoverable migration failures.

### Procedure

1. Stop further deployment activity.
2. Identify the last known-good staging release.
3. Review the affected changes.
4. Roll back application deployment.
5. Check database schema compatibility.
6. Verify application health.
7. Run critical smoke tests.
8. Record the rollback.

Do not assume a code rollback reverses database migrations.

## 23. Production Promotion

Staging approval should produce a controlled production release candidate.

Before promotion:

- [ ] Approved commit SHA recorded.
- [ ] Release version assigned.
- [ ] Staging tests passed.
- [ ] Migration plan reviewed.
- [ ] Environment differences documented.
- [ ] Production secrets verified.
- [ ] Backup plan confirmed.
- [ ] Rollback strategy reviewed.
- [ ] Release owner approved.

Where possible, promote the same immutable artifact or exact Git commit that passed staging.

Avoid rebuilding different source revisions for production promotion.

Production deployment procedure:

`production.md`

## 24. Staging Deployment Record

Use this template for every staging release.

```text
MEDORBITS GLOBAL
STAGING DEPLOYMENT RECORD

Release version:
Git commit SHA:
Environment:
Deployment platform:

Deployment operator:
Deployment date:

Node.js version:
Application version:
Database version:

Build result:
Automated test result:
Migration result:
Health-check result:

Functional test result:
Security test result:
Performance test result:

Known issues:
Approval status:
Production promotion status:

Rollback required:
Rollback result:

Follow-up actions:
```

Do not include secrets or sensitive user information.

## 25. Staging Readiness Checklist

### Environment

- [ ] Separate staging database.
- [ ] Separate staging credentials.
- [ ] Test integrations configured.
- [ ] Staging domain configured.
- [ ] HTTPS verified.
- [ ] Storage isolated.
- [ ] Queues isolated.

### Deployment

- [ ] Correct Git commit selected.
- [ ] Dependencies installed.
- [ ] Build successful.
- [ ] Application started.
- [ ] Health checks passed.
- [ ] Logs available.

### Testing

- [ ] Automated tests passed.
- [ ] API tests passed.
- [ ] Frontend tests passed.
- [ ] Database migrations passed.
- [ ] Authentication tested.
- [ ] Core workflows tested.
- [ ] Payment sandbox tested.
- [ ] Worker processing tested.
- [ ] Security checks completed.

### Release approval

- [ ] Critical issues resolved.
- [ ] Release record completed.
- [ ] Production compatibility reviewed.
- [ ] Rollback plan available.
- [ ] Release approved.

## 26. Failure Handling

| Failure | Recommended action |
|—|—|
| Dependency installation failure | Review lockfile and runtime |
| Build failure | Inspect source and build logs |
| Application startup failure | Review environment and logs |
| Database connection failure | Verify credentials and network |
| Migration failure | Stop rollout and inspect schema |
| API health failure | Inspect application and dependencies |
| Frontend failure | Review API origin and build configuration |
| Worker failure | Inspect queue and worker configuration |
| Payment sandbox failure | Verify provider configuration |
| DNS failure | Review Cloudflare and hosting records |

Do not repeatedly redeploy a failing release without identifying the cause.

## 27. Related Documentation

| Document | Purpose |
|—|—|
| `production.md` | Production deployment |
| `../database/README.md` | Database architecture |
| `../database/capacity-planning.md` | Database capacity |
| `../backup/README.md` | Backup and recovery |
| `../queues/README.md` | Background processing |
| `../monitoring/README.md` | Monitoring infrastructure |
| `../monitoring/alerting.md` | Alerting policy |
| `../monitoring/health-checks.md` | Health checks |
| `../cloudflare/README.md` | Cloudflare infrastructure |

## 28. Implementation Status

This document defines the staging deployment process.

It does not confirm that:

- A staging environment is currently deployed.
- Staging DNS is configured.
- Staging database is provisioned.
- Sandbox integrations are connected.
- Automated deployment is configured.
- All functional tests exist.
- Staging monitoring is operational.
- Production promotion is automated.

Update implementation status only after verifying the actual repository and hosting configuration.

## 29. Recommended Implementation Order

1. Provision an isolated staging environment.
2. Configure staging environment variables.
3. Provision the staging MySQL database.
4. Configure staging frontend and API domains.
5. Integrate automated CI validation.
6. Implement health checks.
7. Configure isolated background workers.
8. Add functional and security tests.
9. Validate rollback.
10. Establish formal production promotion approval.

—

**Maintainer:** MedOrbits Global Engineering  
**Environment:** Staging  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Review Frequency:** Before major releases and monthly
