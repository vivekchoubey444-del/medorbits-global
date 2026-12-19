# MedOrbits Global — Production Deployment Runbook

**File:** `infrastructure/deployment/production.md`  
**Version:** 1.0.0  
**Environment:** Production  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Database:** MySQL / InnoDB  
**Deployment Platform:** Render (existing deployment target; verify current configuration)  
**Domain:** `medorbits.in`  
**Status:** Production Deployment Baseline  
**Classification:** Internal

—

## 1. Purpose

This document defines the controlled deployment procedure for releasing MedOrbits Global into production.

The objectives are to:

- Deploy stable application releases.
- Protect production data.
- Prevent configuration errors.
- Validate application compatibility.
- Execute database migrations safely.
- Maintain service availability.
- Verify deployment health.
- Support rollback and recovery.
- Maintain release audit records.

All production deployments must follow this runbook.

## 2. Deployment Scope

The deployment process may include:

| Component | Deployment responsibility |
|—|—|
| Backend API | Node.js / Express application |
| Frontend | Web application |
| Database | MySQL schema and migrations |
| Background workers | Asynchronous processing |
| Scheduled jobs | Recurring operations |
| Cloudflare | DNS, routing, edge configuration |
| Storage | Document and asset services |
| Integrations | Payment, email, SMS, AI |
| Monitoring | Logs, metrics, alerts |

Deploy only components that are actually configured and included in the release.

## 3. Production Architecture

```text
                       Users
                         |
                         v
                  Cloudflare DNS/CDN
                         |
                         v
                  Production Domain
                         |
              +-———+-———+
              |                     |
              v                     v
         Frontend Hosting       Backend API
                                    |
                                    v
                              Express Server
                                    |
                 +——————+——————+
                 |                  |                  |
                 v                  v                  v
               MySQL              Workers          Integrations
                 |                  |                  |
                 v                  v                  v
              Backups             Queues            Providers
                                    |
                                    v
                               Monitoring
```

This is the intended logical architecture. Actual traffic routing and hosting must be verified before deployment.

A Cloudflare Worker is not automatically required for the existing Express backend. Use the Cloudflare configuration only if the Worker runtime and entry point have been implemented and tested.

## 4. Production Deployment Principles

1. Deploy only reviewed code.
2. Protect production credentials.
3. Validate changes in staging.
4. Back up before risky database changes.
5. Use controlled database migrations.
6. Maintain release traceability.
7. Avoid destructive operations during deployment.
8. Verify critical application workflows.
9. Maintain a tested rollback procedure.
10. Record deployment outcomes.

## 5. Production Environment

Recommended environment identifier:

```text
production
```

Production must use:

- Production database credentials.
- Production authentication secrets.
- Production payment credentials.
- Production provider configurations.
- Production domain origins.
- Restricted administrative access.
- Production monitoring.
- Approved backup destinations.

Never reuse development or staging credentials.

## 6. Pre-Deployment Checklist

### 6.1 Source code

- [ ] Release branch reviewed.
- [ ] Changes merged through approved pull requests.
- [ ] No unresolved critical defects.
- [ ] No accidental debug code.
- [ ] No committed credentials.
- [ ] Dependencies reviewed.
- [ ] Git working tree and release commit verified.

### 6.2 Application validation

- [ ] Node.js compatibility verified.
- [ ] Dependencies install successfully.
- [ ] Lint checks pass.
- [ ] Unit tests pass.
- [ ] Integration tests pass.
- [ ] Build succeeds.
- [ ] API startup verified.
- [ ] Frontend build verified.

### 6.3 Database validation

- [ ] MySQL connectivity verified.
- [ ] Database backup verified.
- [ ] Migration scripts reviewed.
- [ ] Migration compatibility checked.
- [ ] Destructive migrations approved.
- [ ] Rollback or recovery plan available.

### 6.4 Infrastructure validation

- [ ] Hosting provider status checked.
- [ ] Domain configuration verified.
- [ ] TLS configuration verified.
- [ ] Production secrets configured.
- [ ] Storage access verified.
- [ ] Monitoring available.
- [ ] Alert notifications tested.

## 7. Release Versioning

Use a consistent versioning strategy.

Recommended format:

```text
MAJOR.MINOR.PATCH
```

Examples:

```text
3.2.0
3.2.1
3.3.0
4.0.0
```

Each production release should record:

- Release version.
- Git commit SHA.
- Deployment timestamp.
- Environment.
- Deployment operator.
- Database migration version.
- Deployment result.

Do not use an unverified Git commit as a production release identifier.

## 8. Node.js Runtime Validation

The project requires Node.js 20 or later.

Verify runtime:

```bash
node —version
npm —version
```

Check the project engine configuration:

```json
{
  “engines”: {
    “node”: “>=20.0.0”
  }
}
```

The hosting provider’s actual runtime must be compatible with the application dependencies.

Prefer a supported Node.js LTS release for production and test the exact runtime before deployment.

## 9. Dependency Installation

Use the committed lockfile.

For npm:

```bash
npm ci
```

Do not replace deterministic installation with an uncontrolled dependency update during production deployment.

Run:

```bash
npm audit
```

Review vulnerabilities before release.

Do not blindly execute:

```bash
npm audit fix —force
```

Major dependency upgrades require compatibility testing.

## 10. Build and Test

Execute the project’s configured scripts.

Example:

```bash
npm run lint
npm test
npm run build
```

These commands must match scripts actually defined in the relevant `package.json`.

For a monorepo, execute the appropriate workspace commands rather than assuming every package shares the root scripts.

### Required validation

- Backend startup.
- Frontend build.
- API route registration.
- Database repository compatibility.
- Authentication.
- Authorization.
- File upload validation.
- Payment integration sandbox tests.
- Critical admission workflows.
- Health endpoints.

## 11. Environment Variables and Secrets

Production secrets must be configured in the hosting provider’s protected environment settings.

Example variable names:

```text
NODE_ENV=production
PORT=<platform-assigned-port>
DATABASE_URL=<production-database-url>
SESSION_SECRET=<strong-random-secret>
JWT_SECRET=<strong-random-secret>
AI_API_KEY=<protected-provider-key>
PAYMENT_SECRET_KEY=<protected-payment-key>
```

These are illustrative names. Use only variables required by the actual application.

### Security requirements

- Never commit `.env` files.
- Never print secrets in logs.
- Never expose server credentials to frontend code.
- Do not use placeholder secrets in production.
- Restrict who can view and modify environment variables.
- Rotate credentials after suspected exposure.
- Use separate credentials for each environment.

The application must validate required environment variables during startup.

Do not silently fall back to development credentials.

## 12. Database Pre-Deployment Procedure

Before deploying database changes:

1. Confirm the target database.
2. Verify current schema version.
3. Confirm backup completion.
4. Review migration SQL.
5. Check migration locking behavior.
6. Test migration in staging.
7. Estimate execution time.
8. Confirm available storage.
9. Obtain production approval.

### Backup verification

The documented backup implementation is located at:

```text
infrastructure/backup/mysql-backup.sh
```

Verify the latest backup and its checksum before high-risk migrations.

### Migration requirements

- Use version-controlled migrations.
- Avoid manual schema changes.
- Prefer backward-compatible changes.
- Avoid long-running table locks.
- Separate schema changes from large data backfills.
- Record migration results.

### Expand-and-contract migration pattern

For risky schema changes:

1. Add the new schema structure.
2. Deploy code compatible with both structures.
3. Migrate existing data.
4. Verify data consistency.
5. Switch application reads and writes.
6. Remove obsolete structures in a later release.

Never assume that rolling back application code automatically reverses a database migration.

## 13. Production Deployment — Render

Render is the documented deployment target in the current project context. Verify the actual service configuration before using these steps.

### Pre-deployment

Confirm:

- Correct GitHub repository.
- Correct production branch.
- Correct service root directory.
- Correct build command.
- Correct start command.
- Correct Node.js version.
- Correct environment variables.
- Correct health-check path.

### Typical Node.js commands

Build command:

```bash
npm ci
```

Start command:

```bash
npm start
```

Use the commands configured in the actual Render service and project package scripts.

### Deployment sequence

1. Merge the approved release.
2. Verify the target commit.
3. Start deployment through the approved Render workflow.
4. Review build logs.
5. Review startup logs.
6. Confirm the service binds to the platform-provided port.
7. Confirm the health check succeeds.
8. Run production smoke tests.
9. Record the release.

The application should bind to the platform-provided port and an appropriate network interface.

## 14. Frontend Deployment

The frontend must be built and deployed independently where the architecture uses separate hosting.

Example build:

```bash
npm ci
npm run build
```

Verify:

- Production API base URL.
- Asset paths.
- SPA routing fallback.
- HTTPS.
- CORS compatibility.
- Browser console errors.
- Mobile responsiveness.
- Authentication redirects.
- Static asset caching.

Never include server-side secrets in frontend build variables.

## 15. Cloudflare Deployment and DNS

Where Cloudflare manages the production domain, verify:

- DNS records.
- Proxy settings.
- TLS mode.
- Certificate status.
- API hostname.
- Origin connectivity.
- WAF configuration.
- Rate limiting.
- Cache rules.

Expected domains:

```text
medorbits.in
www.medorbits.in
api.medorbits.in
```

Verify that each record points to the actual hosting provider configuration.

Do not invent origin IP addresses or hostnames.

### Wrangler deployment

Only if a compatible Worker is implemented:

```bash
npx wrangler deploy —env production
```

Do not use this command as a substitute for deploying the existing Express application.

## 16. Background Worker Deployment

Where workers are implemented, deploy them using their dedicated service configuration.

Verify:

- Correct queue provider.
- Correct environment.
- Database connectivity.
- Worker concurrency.
- Retry configuration.
- Dead-letter handling.
- Graceful shutdown.
- Monitoring and heartbeat.

Do not start multiple worker processes unintentionally through both the API process and a separate worker service.

Payment workers must verify transaction state before retrying ambiguous operations.

## 17. Post-Deployment Health Checks

After deployment, verify:

### Application

- [ ] Homepage loads.
- [ ] API responds.
- [ ] Health endpoint returns success.
- [ ] Readiness endpoint returns success.
- [ ] No startup errors.
- [ ] No unexpected restart loops.

### Authentication

- [ ] Login works.
- [ ] Session handling works.
- [ ] Authorization rules work.
- [ ] Password reset flow works where configured.

### Database

- [ ] MySQL connectivity works.
- [ ] Critical queries succeed.
- [ ] Migrations completed.
- [ ] No unexpected connection errors.

### Business workflows

- [ ] Course and college search.
- [ ] Admission guidance.
- [ ] Application submission.
- [ ] Document upload.
- [ ] Payment sandbox or approved test.
- [ ] Job listing and application.
- [ ] Administrative dashboard.

### Infrastructure

- [ ] DNS resolves correctly.
- [ ] HTTPS works.
- [ ] CORS works.
- [ ] Storage access works.
- [ ] Workers are healthy.
- [ ] Monitoring receives telemetry.

Do not create real customer payments or applications during routine smoke tests.

## 18. Production Monitoring

Monitor the release closely after deployment.

Recommended observation areas:

| Metric | What to verify |
|—|—|
| HTTP 5xx rate | No unexpected increase |
| API latency | Within established baseline |
| CPU utilization | No sustained saturation |
| Memory utilization | No abnormal growth |
| Database connections | Within connection budget |
| Slow queries | No new critical queries |
| Queue depth | No unexpected backlog |
| Worker failures | No sustained increase |
| Authentication | No unusual failure spike |
| Payment processing | No reconciliation anomalies |

Related documentation:

```text
infrastructure/monitoring/
├── README.md
├── alerting.md
└── health-checks.md
```

## 19. Deployment Rollback

Rollback should be initiated when a release causes significant service degradation or business-critical failures.

### Rollback conditions

- Application cannot start.
- Critical API routes fail.
- Authentication is broken.
- Database connection failures persist.
- Major workflow regression occurs.
- Unexpected payment processing behavior appears.
- Severe security vulnerability is introduced.

### Rollback procedure

1. Declare the deployment incident.
2. Identify the last known-good release.
3. Confirm the affected components.
4. Stop further rollout.
5. Roll back the application using the hosting provider’s supported deployment mechanism.
6. Restore compatible configuration if necessary.
7. Validate service health.
8. Verify critical workflows.
9. Notify stakeholders.
10. Record the incident.

### Database rollback

Database rollback requires separate consideration.

- Do not blindly reverse successful migrations.
- Confirm whether the previous application version supports the current schema.
- Restore data only through an approved recovery procedure.
- Verify data integrity after recovery.
- Preserve transaction and audit records.

A deployment rollback is not automatically a database restore.

## 20. Emergency Deployment

Emergency releases may be required for:

- Critical security vulnerabilities.
- Data integrity issues.
- Production outages.
- Payment processing defects.
- Authentication failures.

Emergency process:

1. Record the incident.
2. Identify the minimum required fix.
3. Obtain authorized approval.
4. Review the code change.
5. Run essential tests.
6. Back up before risky database changes.
7. Deploy using the controlled production workflow.
8. Verify recovery.
9. Complete a post-incident review.

Emergency deployment must not bypass security controls or authorization.

## 21. Deployment Audit Record

Maintain a release record for every production deployment.

```text
MEDORBITS GLOBAL
PRODUCTION DEPLOYMENT RECORD

Release version:
Git commit SHA:
Environment:
Deployment platform:

Deployment operator:
Approval reference:

Deployment start:
Deployment completion:

Application version:
Node.js version:
Database migration version:

Build result:
Deployment result:
Health-check result:

Smoke-test result:
Monitoring status:

Rollback required:
Rollback result:

Known issues:
Follow-up actions:
```

Never include credentials or secrets in deployment records.

## 22. Production Deployment Checklist

### Release preparation

- [ ] Release approved.
- [ ] Source code reviewed.
- [ ] Dependencies validated.
- [ ] Tests passed.
- [ ] Build passed.
- [ ] Runtime verified.
- [ ] Secrets reviewed.

### Database

- [ ] Backup verified.
- [ ] Migrations reviewed.
- [ ] Staging migration passed.
- [ ] Production target confirmed.
- [ ] Recovery procedure available.

### Infrastructure

- [ ] Hosting configuration verified.
- [ ] DNS verified.
- [ ] TLS verified.
- [ ] Storage verified.
- [ ] Worker configuration verified.
- [ ] Monitoring available.

### Release verification

- [ ] Application started.
- [ ] Health checks passed.
- [ ] API smoke tests passed.
- [ ] Frontend validated.
- [ ] Authentication validated.
- [ ] Critical business workflows tested.
- [ ] Error rates reviewed.

### Closure

- [ ] Release record completed.
- [ ] Deployment owner notified.
- [ ] Monitoring reviewed.
- [ ] Known issues documented.
- [ ] Rollback readiness confirmed.

## 23. Deployment Failure Handling

| Failure | Recommended action |
|—|—|
| Dependency installation failure | Review lockfile and runtime |
| Build failure | Review source and build logs |
| Application startup failure | Review configuration and logs |
| Database connection failure | Verify credentials and network |
| Migration failure | Stop rollout and assess database state |
| Health-check failure | Inspect application and dependencies |
| DNS failure | Verify DNS records and provider configuration |
| Worker failure | Review worker configuration and queue access |
| High error rate | Investigate and roll back if required |

Never repeatedly redeploy a failing release without identifying the failure cause.

## 24. Production Security Requirements

- Restrict deployment permissions.
- Use protected production secrets.
- Require reviewed changes.
- Protect the main production branch.
- Avoid direct database modifications.
- Maintain audit records.
- Restrict administrative interfaces.
- Apply dependency security updates.
- Review exposed endpoints.
- Monitor authentication and authorization failures.

Production deployments should use dedicated deployment credentials with the minimum required permissions.

## 25. Deployment Frequency and Review

Recommended operational review:

| Activity | Frequency |
|—|—|
| Deployment health review | Every release |
| Error trend review | Daily after release |
| Dependency review | Weekly |
| Security review | Monthly |
| Deployment process review | Monthly |
| Rollback procedure review | Quarterly |
| Disaster recovery exercise | Quarterly |

Deployment frequency should be based on release quality and operational readiness, not an arbitrary target.

## 26. Related Documentation

| Document | Purpose |
|—|—|
| `../monitoring/README.md` | Monitoring infrastructure |
| `../monitoring/alerting.md` | Alerting policy |
| `../monitoring/health-checks.md` | Health and readiness |
| `../database/README.md` | Database architecture |
| `../database/capacity-planning.md` | Database capacity |
| `../database/maintenance.md` | Database maintenance |
| `../backup/README.md` | Backup infrastructure |
| `../backup/restore-drill.md` | Recovery testing |
| `../cloudflare/README.md` | Cloudflare configuration |
| `../queues/README.md` | Background processing |

## 27. Implementation Status

This document establishes the intended production deployment process.

It does not confirm that:

- Every release uses this workflow.
- Production CI/CD approval is configured.
- Render settings match the examples.
- Cloudflare routes are active.
- Database migrations are automated.
- Worker deployments are configured.
- Monitoring alerts are operational.
- Rollback has been tested successfully.

Update the implementation status only after verifying the actual repository and hosting configuration.

## 28. Recommended Implementation Order

1. Verify the production hosting service and deployment branch.
2. Standardize production environment variables.
3. Establish staging-to-production release controls.
4. Validate database migration procedures.
5. Configure deployment health checks.
6. Integrate post-deployment smoke tests.
7. Protect production deployment permissions.
8. Test application rollback.
9. Validate database recovery independently.
10. Maintain release audit records.

—

**Maintainer:** MedOrbits Global Engineering  
**Deployment Environment:** Production  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Review Frequency:** Before major releases and monthly
