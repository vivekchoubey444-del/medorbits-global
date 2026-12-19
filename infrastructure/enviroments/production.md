# MedOrbits Global — Production Environment

**File:** `infrastructure/enviroments/production.md`  
**Version:** 1.0.0  
**Environment:** Production  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Frontend:** Vite / TypeScript (if applicable)  
**Database:** MySQL / InnoDB  
**Hosting Platform:** Render  
**Source Control:** GitHub  
**Domain:** medorbits.in  
**Status:** Production Configuration Baseline  
**Classification:** Confidential — Internal Operations

—

## 1. Purpose

This document defines the production environment standards for MedOrbits Global.

Production is the live environment responsible for serving users and managing platform operations, including:

- Medical education information.
- College and university discovery.
- NEET UG admission guidance.
- Student registration and applications.
- Admission counselling services.
- Document submission and verification.
- Scholarships and educational services.
- Career guidance and job assistance.
- Recruitment services.
- Payment processing.
- Administrative operations.

The production environment must prioritize security, availability, data integrity, controlled releases, and operational recovery.

## 2. Production Principles

1. Protect all production data.
2. Restrict production access.
3. Never use development credentials in production.
4. Deploy only reviewed and validated releases.
5. Maintain verified backups.
6. Monitor application and infrastructure health.
7. Preserve transaction integrity.
8. Use secure communication.
9. Maintain audit records.
10. Test recovery procedures.
11. Avoid unapproved infrastructure changes.
12. Keep production configuration reproducible.

## 3. Production Architecture

```text
                  GitHub Repository
                         |
                         v
                   CI Validation
                         |
                         v
                   Render Platform
                         |
             +————+————+
             |           |           |
             v           v           v
         Backend      Frontend    Workers
         Express      Static      Background
             |           |           |
             +————+————+
                         |
                         v
                      MySQL
                         |
             +————+————+
             |           |           |
             v           v           v
          Backups    Monitoring   Integrations
                         |
                         v
                     Cloudflare
                         |
                         v
                   medorbits.in
```

This is the intended logical architecture. Actual services, providers, and integrations must be verified before production activation.

## 4. Production Environment Separation

Production must be isolated from development and staging.

| Component | Production requirement |
|—|—|
| Database | Dedicated production database |
| Credentials | Production-only secrets |
| Payment gateway | Live credentials only after approval |
| Email provider | Production sender configuration |
| SMS provider | Approved production credentials |
| File storage | Protected production storage |
| Queue infrastructure | Production-specific configuration |
| Logs | Restricted access |
| Backups | Protected independent destination |

Never point development or staging services to the production database.

## 5. Runtime Requirements

The production application requires Node.js 20 or later.

Verify the runtime:

```bash
node —version
npm —version
```

Example `package.json` configuration:

```json
{
  “engines”: {
    “node”: “>=20.0.0”
  }
}
```

Prefer a supported Node.js LTS release and validate dependency compatibility before upgrading.

Production and staging should use compatible runtime versions.

## 6. Application Configuration

Production configuration must be loaded from secure environment variables.

Example:

```dotenv
NODE_ENV=production
APP_ENV=production

PORT=<platform-assigned-port>

DATABASE_URL=<secure-production-database-url>

SESSION_SECRET=<strong-production-secret>
JWT_SECRET=<strong-production-secret>

LOG_LEVEL=info
```

Additional integrations should be configured only when implemented and approved.

Example:

```dotenv
AI_API_KEY=<protected-provider-key>
AI_API_URL=<configured-provider-endpoint>
AI_MODEL=<approved-model>

PAYMENT_SECRET_KEY=<live-payment-secret>
PAYMENT_WEBHOOK_SECRET=<live-webhook-secret>

EMAIL_PROVIDER_API_KEY=<protected-email-key>
SMS_PROVIDER_API_KEY=<protected-sms-key>
```

The actual environment variable names must match the application’s configuration loader.

### Configuration requirements

- Validate required variables at startup.
- Reject missing mandatory secrets.
- Avoid hardcoded credentials.
- Never expose backend secrets to frontend code.
- Do not print secret values in logs.
- Rotate compromised credentials.
- Maintain an approved secret inventory.

## 7. Render Production Hosting

Render is the documented hosting target.

### Backend Web Service

| Setting | Production requirement |
|—|—|
| Service type | Web Service |
| Runtime | Node.js |
| Environment | Production |
| Build command | Verified project command |
| Start command | Verified project command |
| Health path | Implemented readiness endpoint |
| Branch | Protected release branch |
| Auto deploy | Controlled by release policy |

Example commands:

```bash
npm ci
npm start
```

These commands are examples and must match the actual package scripts.

### Frontend Static Site

If the frontend is independently deployed:

- Use the verified frontend build command.
- Confirm the publish directory.
- Configure the production API URL.
- Prevent private secrets from entering browser bundles.
- Verify SPA routing.
- Configure the production custom domain.

### Background Workers

Deploy separate worker services only for implemented workloads.

Requirements:

- Controlled concurrency.
- Graceful shutdown.
- Queue isolation.
- Idempotent job handling.
- Retry policy.
- Dead-letter handling.
- Worker health monitoring.

Reference:

`../queues/README.md`

## 8. Production Database

The documented production database target is MySQL / InnoDB.

Provision the database through an approved managed database provider.

### Database requirements

- Dedicated production instance.
- Restricted network access.
- Encrypted connectivity where supported.
- Strong credentials.
- Connection pooling.
- Query timeouts.
- Automated backups.
- Migration management.
- Monitoring.
- Recovery testing.

### Database safety

- Never expose unrestricted database access.
- Never use development credentials.
- Never run unreviewed destructive SQL.
- Never import arbitrary development data.
- Review migrations before deployment.
- Preserve transaction and audit records.

Reference:

```text
../database/README.md
../database/maintenance.md
../database/capacity-planning.md
```

## 9. Database Migration Policy

Production migrations must be reviewed and approved before execution.

### Required procedure

1. Review the migration.
2. Identify affected tables and columns.
3. Assess backward compatibility.
4. Verify the backup status.
5. Test against staging.
6. Estimate locking and execution impact.
7. Approve the production migration.
8. Execute using the approved migration process.
9. Validate the schema.
10. Verify application functionality.

### Preferred migration strategy

Use expand-and-contract migrations:

- Add new schema structures.
- Deploy compatible application code.
- Backfill data safely.
- Verify application behavior.
- Remove obsolete structures in a later release.

Do not assume application rollback reverses database migrations.

## 10. Security Configuration

Production security controls must include:

### Application security

- Authentication.
- Role-based authorization.
- Input validation.
- Parameterized database queries.
- CSRF protection where applicable.
- Secure session handling.
- Rate limiting.
- Secure file upload validation.
- Error response sanitization.

### Infrastructure security

- Restricted hosting access.
- Secure environment variables.
- Database network restrictions.
- HTTPS.
- Dependency vulnerability reviews.
- Protected deployment permissions.
- Audit logging.

### Sensitive information

Protect:

- Student records.
- Application documents.
- Identity information.
- Contact information.
- Payment references.
- Administrative credentials.
- Private business records.

Collect and retain only information necessary for the service.

## 11. Authentication and Access Management

Production administrative access must be restricted.

Recommended access categories:

| Role | Access scope |
|—|—|
| Super Administrator | Approved platform-wide administration |
| Administrator | Authorized operational functions |
| Admission Team | Admission-related workflows |
| Document Verification Team | Document review |
| Recruitment Team | Recruitment operations |
| Finance Team | Approved payment operations |
| Support Team | Authorized customer support |
| Developer | Controlled technical access |

Apply least-privilege access.

Review permissions periodically and immediately revoke access when no longer authorized.

Never share administrator accounts.

## 12. Frontend Production Requirements

The production frontend must:

- Use the production API URL.
- Serve over HTTPS.
- Support responsive layouts.
- Validate forms.
- Handle API failures safely.
- Protect authenticated routes.
- Avoid exposing private credentials.
- Load required assets correctly.
- Support accessible navigation.
- Use consistent error and loading states.

### Design baseline

| Design token | Value |
|—|—|
| Forest green | `#162D25` |
| Deep green | `#203B30` |
| Champagne gold | `#D6B779` |
| Warm cream | `#F5EBD8` |
| Warm sand | `#E8DDC9` |

Maintain readable contrast and use warm-tinted backgrounds rather than pure-white or transparent website sections.

## 13. Domain and Cloudflare

Intended domain structure:

```text
medorbits.in
www.medorbits.in
api.medorbits.in
```

Additional staging hostnames must remain separate from production.

### Requirements

- Correct DNS records.
- Verified Render origin.
- Valid TLS certificate.
- HTTPS redirection.
- Correct API routing.
- CORS validation.
- Appropriate caching.
- Secure administrative endpoints.

Never guess DNS targets or origin IP addresses.

Reference:

`../cloudflare/README.md`

## 14. File Storage and Documents

Production documents must be stored using an approved persistent and protected storage solution.

Potential document categories:

- Student applications.
- Educational certificates.
- Identity documents.
- Admission records.
- Verification documents.
- Recruitment documents.

### Storage requirements

- Private storage by default.
- Authorized access only.
- File type validation.
- File size limits.
- Malware scanning where available.
- Secure download authorization.
- Access auditing.
- Retention controls.
- Backup and recovery.

Do not depend on temporary application filesystem storage for persistent user documents.

## 15. Payment Processing

Live payment processing requires explicit production approval.

### Requirements

- Approved payment provider.
- Live credentials stored securely.
- Webhook signature validation.
- Idempotency controls.
- Transaction logging.
- Payment reconciliation.
- Refund controls.
- Error monitoring.
- Restricted finance permissions.

### Payment safety

- Never log complete payment credentials.
- Never trust browser payment status alone.
- Verify transactions with the provider.
- Prevent duplicate payment processing.
- Reconcile uncertain transactions before retrying.
- Preserve financial audit records.

Use sandbox credentials in development and staging.

## 16. Background Processing

Production background workers must have controlled resource limits.

Potential workloads:

- Admission processing.
- Notifications.
- Document verification.
- Payment reconciliation.
- Recruitment workflows.
- Analytics.
- External integrations.

### Requirements

- Independent worker configuration.
- Idempotent operations.
- Controlled concurrency.
- Retry limits.
- Dead-letter handling.
- Job monitoring.
- Graceful shutdown.
- Database connection budgeting.

Do not enable unimplemented workers or assume a queue provider is already configured.

## 17. Health Checks

Recommended endpoints:

```text
/health
/health/live
/health/ready
/health/dependencies
```

Configure hosting health checks only for implemented endpoints.

### Production health requirements

- Liveness reports process availability.
- Readiness reports service readiness.
- Dependency checks use short timeouts.
- Sensitive details are not exposed.
- Temporary downstream failures do not cause restart loops.

Reference:

`../monitoring/health-checks.md`

## 18. Logging and Monitoring

Production monitoring should cover:

| Area | Monitoring |
|—|—|
| API | Availability, latency, errors |
| Database | Connections, query performance |
| Frontend | Availability and asset failures |
| Workers | Job failures and queue backlog |
| Payments | Reconciliation and webhook errors |
| Security | Authentication and access events |
| Backups | Freshness and integrity |
| Hosting | CPU, memory, restarts |

### Logging requirements

- Use structured logs.
- Include request correlation identifiers where appropriate.
- Avoid logging secrets.
- Restrict access to sensitive logs.
- Define retention periods.
- Preserve security and financial audit records.

References:

```text
../monitoring/README.md
../monitoring/alerting.md
```

## 19. Backup and Recovery

Production database backups must be protected and independently recoverable.

### Initial planning targets

| Metric | Proposed target |
|—|—:|
| RPO | 24 hours |
| RTO | 4 hours |
| Backup frequency | Daily |
| Local retention | 14 days |
| Restore drill | Monthly |

These are proposed targets, not measured production capabilities or contractual guarantees.

### Backup requirements

- Automated backups.
- Integrity verification.
- Protected storage.
- Restricted access.
- Recovery documentation.
- Isolated restore testing.
- Recovery audit records.

References:

```text
../backup/README.md
../backup/restore-drill.md
../deployment/rollback.md
```

Do not run an unverified restore against production.

## 20. Release Management

Production releases must follow a controlled workflow.

```text
Feature Branch
      |
      v
Pull Request
      |
      v
CI Validation
      |
      v
Code Review
      |
      v
Staging Deployment
      |
      v
Acceptance Testing
      |
      v
Release Approval
      |
      v
Production Deployment
      |
      v
Health Verification
      |
      v
Monitoring
```

### Release requirements

- Reviewed code.
- Passing required CI checks.
- Staging validation.
- Approved migrations.
- Verified backup status.
- Release commit SHA.
- Deployment record.
- Rollback plan.

Prefer deploying the same immutable artifact or exact commit that passed staging.

## 21. Production Deployment Checklist

### Before deployment

- [ ] Release approved.
- [ ] Git commit SHA verified.
- [ ] CI checks passed.
- [ ] Staging tests passed.
- [ ] Environment variables verified.
- [ ] Database migration reviewed.
- [ ] Backup status checked.
- [ ] Rollback plan prepared.

### During deployment

- [ ] Correct Render service selected.
- [ ] Deployment logs reviewed.
- [ ] Application starts.
- [ ] Database connectivity succeeds.
- [ ] Health checks pass.
- [ ] Frontend loads.
- [ ] Workers operate correctly, if deployed.

### After deployment

- [ ] Authentication verified.
- [ ] Critical workflows tested.
- [ ] Payment integration checked safely.
- [ ] Document operations verified.
- [ ] Monitoring reviewed.
- [ ] No critical errors detected.
- [ ] Deployment record completed.

## 22. Incident Response

When a production incident occurs:

1. Identify the affected service.
2. Assess business and user impact.
3. Assign an incident owner.
4. Preserve logs and evidence.
5. Contain security or data exposure.
6. Decide whether rollback is necessary.
7. Restore service using the approved runbook.
8. Validate data integrity.
9. Communicate operational status.
10. Document root cause and corrective actions.

Do not perform destructive database recovery without authorization.

## 23. Rollback Policy

Rollback must restore a compatible known-good application release.

Requirements:

- Verify previous healthy release.
- Verify database compatibility.
- Preserve production data.
- Check worker behavior.
- Reconcile payment transactions.
- Validate application health.
- Record the rollback.

Application rollback and database recovery are separate procedures.

Reference:

`../deployment/rollback.md`

## 24. Production Performance

Monitor actual workloads before changing service resources.

Measure:

- Request latency.
- API error rates.
- CPU usage.
- Memory usage.
- Database connection utilization.
- Slow queries.
- Queue processing time.
- Storage usage.
- External integration latency.

Do not treat example capacity recommendations as guaranteed production limits.

## 25. Production Data Retention

Production data retention must follow the approved organizational and legal retention policies.

Requirements:

- Define retention periods by data category.
- Restrict access to personal records.
- Support authorized deletion requests.
- Preserve legally required records.
- Maintain deletion audit records.
- Securely remove expired data.
- Review backup retention separately.

Do not invent legal retention periods without confirming applicable requirements.

## 26. Production Change Management

All high-impact production changes should be recorded.

Examples:

- Database schema changes.
- Authentication changes.
- Payment configuration.
- Domain and DNS changes.
- Environment variable changes.
- Hosting resource changes.
- Worker concurrency changes.
- Storage configuration changes.

### Change record

```text
MEDORBITS GLOBAL
PRODUCTION CHANGE RECORD

Change ID:
Environment: production

Description:
Reason:
Affected services:

Previous configuration:
New configuration:

Git commit SHA:
Deployment identifier:

Risk assessment:
Approval reference:

Operator:
Timestamp:

Validation result:
Rollback plan:
Outcome:
```

Never include secrets or personal student data.

## 27. Production Readiness Checklist

### Application

- [ ] Backend deployment verified.
- [ ] Frontend deployment verified.
- [ ] Runtime supported.
- [ ] API routes verified.
- [ ] Authentication verified.
- [ ] Authorization verified.

### Database

- [ ] Production MySQL provisioned.
- [ ] Network access restricted.
- [ ] Credentials protected.
- [ ] Migrations validated.
- [ ] Backups verified.
- [ ] Restore procedure reviewed.

### Infrastructure

- [ ] Render configuration verified.
- [ ] Cloudflare DNS verified.
- [ ] HTTPS verified.
- [ ] Health checks implemented.
- [ ] Monitoring configured.
- [ ] Alerting reviewed.

### Operations

- [ ] Release approval process defined.
- [ ] Rollback procedure available.
- [ ] Incident ownership assigned.
- [ ] Access permissions reviewed.
- [ ] Recovery procedures documented.

## 28. Related Documentation

| Document | Purpose |
|—|—|
| `development.md` | Local development environment |
| `staging.md` | Staging environment |
| `../deployment/README.md` | Deployment infrastructure |
| `../deployment/render.md` | Render hosting |
| `../deployment/production.md` | Production deployment procedure |
| `../deployment/rollback.md` | Rollback and recovery |
| `../database/README.md` | Database infrastructure |
| `../backup/README.md` | Backup and recovery |
| `../monitoring/README.md` | Monitoring and observability |
| `../cloudflare/README.md` | Domain and edge configuration |
| `../queues/README.md` | Background processing |

## 29. Implementation Status

This document defines the production environment baseline.

It does not confirm that:

- Production hosting is active.
- The production database is provisioned.
- All secrets are configured.
- Payment processing is live.
- Document storage is operational.
- Background workers are deployed.
- Monitoring integrations are active.
- Backup restoration has been tested.
- Production recovery targets have been achieved.

Update this section only after verifying the actual production infrastructure.

## 30. Recommended Implementation Order

1. Verify production repository and release branch.
2. Provision production hosting.
3. Provision the production MySQL database.
4. Configure production environment variables.
5. Configure domain and HTTPS.
6. Deploy backend and frontend.
7. Implement and verify health checks.
8. Configure approved workers and integrations.
9. Enable monitoring and alerting.
10. Verify backups and recovery.
11. Test rollback procedures in staging.
12. Complete production readiness approval.

—

**Maintainer:** MedOrbits Global Engineering  
**Environment:** Production  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Hosting:** Render (documented target; verify actual deployment)  
**Review Frequency:** Monthly and before major releases
