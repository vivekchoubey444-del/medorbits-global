# MedOrbits Global — Staging Environment

**File:** `infrastructure/enviroments/staging.md`  
**Version:** 1.0.0  
**Environment:** Staging  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Frontend:** Vite / TypeScript (if applicable)  
**Database:** MySQL / InnoDB  
**Hosting Platform:** Render  
**Source Control:** GitHub  
**Status:** Staging Configuration Baseline  
**Classification:** Internal

—

## 1. Purpose

This document defines the staging environment standards for MedOrbits Global.

Staging is the pre-production environment used to validate application releases before production deployment.

It provides a controlled environment for testing:

- Backend API changes.
- Frontend releases.
- Database migrations.
- Authentication and authorization.
- Admission workflows.
- Student applications.
- Document uploads and verification.
- Payment integrations.
- Job assistance and recruitment services.
- Background workers.
- External integrations.
- Deployment and rollback procedures.

Staging should reproduce production behavior as closely as practical without exposing production data or credentials.

## 2. Staging Principles

1. Keep staging isolated from production.
2. Use production-compatible runtime versions.
3. Use synthetic or appropriately anonymized test data.
4. Never use production credentials.
5. Use payment sandbox credentials.
6. Validate database migrations before production.
7. Test critical business workflows.
8. Record release and test results.
9. Verify rollback procedures.
10. Promote only validated releases.

## 3. Environment Architecture

```text
                  GitHub Repository
                         |
                         v
                   CI Validation
                         |
                         v
                   Render Platform
                         |
              +-———+-———+
              |          |          |
              v          v          v
          Backend     Frontend   Workers
          Express     Static     Background
              |          |          |
              +-———+-———+
                         |
                         v
                  Staging MySQL
                         |
              +-———+-———+
              |          |          |
              v          v          v
          Test Data   Sandbox    Test Logs
                      Services
```

This is the intended logical architecture, not confirmation that every service has been provisioned.

## 4. Environment Separation

Staging must be isolated from development and production.

| Component | Staging requirement |
|—|—|
| Backend | Dedicated staging service |
| Frontend | Dedicated staging deployment |
| Database | Separate staging MySQL database |
| Credentials | Staging-only secrets |
| Payment gateway | Sandbox mode |
| Email | Test or restricted delivery |
| SMS | Sandbox or restricted delivery |
| File storage | Staging-specific storage |
| Queue | Separate staging queue |
| Logs | Staging-specific records |

Never connect staging application services to the production database.

## 5. Runtime Requirements

Use a runtime compatible with production.

Recommended baseline:

| Component | Requirement |
|—|—|
| Node.js | >=20 |
| npm | Compatible with lockfile |
| Database | MySQL / InnoDB |
| Backend | Express |
| Frontend | Verified project build tool |

Verify runtime:

```bash
node —version
npm —version
```

Example package requirement:

```json
{
  “engines”: {
    “node”: “>=20.0.0”
  }
}
```

Prefer the same supported Node.js LTS version in staging and production.

## 6. Render Staging Configuration

Render is the documented hosting target.

### Backend service

| Setting | Recommended configuration |
|—|—|
| Service type | Web Service |
| Runtime | Node.js |
| Environment | Staging |
| Build command | Verified project command |
| Start command | Verified project command |
| Health path | Implemented readiness endpoint |
| Branch | Staging or approved release branch |
| Auto deploy | Controlled |

Example commands:

```bash
npm ci
npm start
```

Use the actual scripts defined by the backend package manifest.

### Frontend service

If the frontend is independently deployed:

- Use a separate staging Static Site.
- Configure the staging API URL.
- Verify the build output directory.
- Keep secrets out of frontend variables.
- Enable HTTPS.
- Verify SPA routing.

### Worker services

Deploy staging workers only when required for testing.

Use separate staging queue credentials and ensure workers cannot consume production jobs.

See:

`../deployment/render.md`

## 7. Staging Domain Configuration

Suggested hostname structure:

```text
staging.medorbits.in
staging-api.medorbits.in
```

These are proposed hostnames and must be verified before configuration.

### Domain requirements

- Configure DNS using verified Render targets.
- Enable HTTPS.
- Verify origin routing.
- Configure staging CORS.
- Prevent accidental production API requests.
- Restrict access where appropriate.
- Avoid indexing private staging content.

Never guess DNS targets or IP addresses.

## 8. Environment Variables

Configure staging variables through the hosting platform.

Example:

```dotenv
NODE_ENV=production
APP_ENV=staging

PORT=<platform-assigned-port>

DATABASE_URL=<staging-mysql-connection>

SESSION_SECRET=<staging-secret>
JWT_SECRET=<staging-secret>

LOG_LEVEL=debug
```

`NODE_ENV=production` may be appropriate for production-mode application behavior while `APP_ENV=staging` distinguishes the deployment environment. Use the actual configuration conventions supported by the application.

### Optional integration configuration

```dotenv
AI_API_KEY=<staging-provider-key>
AI_API_URL=<configured-provider-endpoint>
AI_MODEL=<approved-test-model>

PAYMENT_SECRET_KEY=<sandbox-payment-secret>
PAYMENT_WEBHOOK_SECRET=<sandbox-webhook-secret>

EMAIL_PROVIDER_API_KEY=<staging-email-key>
SMS_PROVIDER_API_KEY=<staging-sms-key>
```

Only configure integrations that are implemented and approved.

### Configuration rules

- Never reuse production secrets.
- Never commit `.env` files.
- Do not expose backend secrets to browser code.
- Validate required variables.
- Restrict environment access.
- Rotate exposed credentials.
- Avoid logging secret values.

## 9. Staging Database

Use a separate MySQL database.

Example database:

```text
medorbits_staging
```

### Requirements

- Separate database credentials.
- Restricted access.
- Production-compatible schema.
- Migration validation.
- Synthetic test data.
- Backup and recovery procedures.
- Query and connection monitoring.

### Database testing

Validate:

- Table creation.
- Indexes.
- Foreign keys.
- Constraints.
- Transactions.
- Query performance.
- Migration compatibility.
- Data integrity.

Do not run destructive staging tests against production.

## 10. Test Data Management

Staging should use synthetic or appropriately anonymized data.

Suggested datasets:

- Colleges.
- Universities.
- Courses.
- NEET UG admission sessions.
- Counselling information.
- Student test accounts.
- Sample applications.
- Sample documents.
- Scholarships.
- Job listings.
- Recruitment applications.
- Payment sandbox transactions.

### Data safety

- Do not copy unnecessary personal information.
- Mask sensitive fields if approved datasets are used.
- Never import production credentials.
- Restrict test account access.
- Remove expired test data according to policy.
- Keep test documents separate from production storage.

## 11. Backend Validation

Validate the Express API before release promotion.

### API tests

- [ ] Application starts.
- [ ] Routes mount correctly.
- [ ] Request validation works.
- [ ] Authentication works.
- [ ] Authorization works.
- [ ] Database operations succeed.
- [ ] Error responses are correct.
- [ ] Rate limiting behaves correctly.
- [ ] Health endpoints respond.
- [ ] No critical runtime errors.

### Backend code quality

- Controller and repository contracts verified.
- No undefined route callbacks.
- No missing required exports.
- Database queries use parameters.
- Transactions are correctly managed.
- Errors are logged without leaking sensitive data.

## 12. Frontend Validation

Validate the frontend in the staging environment.

### Requirements

- Homepage loads.
- Navigation works.
- Authentication works.
- API requests use the staging API.
- Forms validate correctly.
- Responsive layouts work.
- Error and loading states render correctly.
- Assets load successfully.
- No private credentials are exposed.

### Design consistency

Follow the MedOrbits design baseline:

| Token | Color |
|—|—|
| Forest green | `#162D25` |
| Deep green | `#203B30` |
| Champagne gold | `#D6B779` |
| Warm cream | `#F5EBD8` |
| Warm sand | `#E8DDC9` |

Maintain readable contrast and avoid pure-white or transparent website sections.

## 13. Business Workflow Testing

Staging must validate the platform’s critical user journeys.

### Education and admissions

- [ ] Course discovery.
- [ ] College search.
- [ ] University information.
- [ ] NEET UG information.
- [ ] Counselling workflow.
- [ ] Admission application.
- [ ] Application status.

### Student services

- [ ] Student registration.
- [ ] Profile updates.
- [ ] Document upload.
- [ ] Document verification.
- [ ] Scholarship information.
- [ ] Support requests.

### Payments

- [ ] Sandbox checkout.
- [ ] Payment status retrieval.
- [ ] Webhook signature verification.
- [ ] Duplicate transaction protection.
- [ ] Refund workflow testing where supported.

### Careers and recruitment

- [ ] Job discovery.
- [ ] Job application.
- [ ] Recruitment listing.
- [ ] Candidate submission.
- [ ] Application status.
- [ ] Career support workflow.

### Administration

- [ ] Role-based access.
- [ ] User management.
- [ ] Application management.
- [ ] Document review.
- [ ] Audit logging.
- [ ] Reporting.

## 14. Payment Sandbox Policy

Staging must not process live customer payments.

Requirements:

- Sandbox credentials only.
- Test payment methods only.
- Sandbox webhook endpoints.
- Test transaction records.
- Idempotency validation.
- Reconciliation tests.
- No real financial settlement.

Never use production payment credentials in staging.

Do not assume a payment is successful based only on the frontend response.

## 15. Email and SMS Testing

External communications should be restricted in staging.

Recommended practices:

- Use test inboxes.
- Restrict recipient domains where possible.
- Use provider sandbox modes.
- Use test phone numbers.
- Avoid sending unsolicited messages.
- Verify templates and links.
- Test failure and retry behavior.

Staging must not accidentally send production admission, payment, or recruitment notifications.

## 16. File Upload and Document Testing

Validate:

- File type restrictions.
- File size limits.
- MIME validation.
- File access permissions.
- Unauthorized download prevention.
- Upload error handling.
- Malware scanning integration, where available.
- Storage persistence.
- Document deletion controls.

Use synthetic test documents.

Do not upload real identity or student documents unless an approved test procedure explicitly requires them.

## 17. Background Worker Testing

Validate background processing independently.

Potential workloads:

- Admissions.
- Notifications.
- Documents.
- Payments.
- Recruitment.
- Analytics.
- Integrations.

### Worker checklist

- [ ] Worker starts.
- [ ] Correct staging queue connected.
- [ ] Jobs are processed.
- [ ] Retry limits work.
- [ ] Dead-letter handling works.
- [ ] Idempotency is enforced.
- [ ] Graceful shutdown works.
- [ ] Production jobs cannot be consumed.

Do not enable workers that are not implemented.

## 18. Database Migration Testing

Every production-bound migration should first be validated in staging.

### Procedure

1. Identify the target migration.
2. Review affected tables.
3. Check backward compatibility.
4. Confirm staging backup status.
5. Apply migration.
6. Validate schema.
7. Test application workflows.
8. Inspect query performance.
9. Record results.
10. Approve or reject the migration.

Prefer expand-and-contract migrations.

Avoid destructive migrations that cannot be safely recovered.

## 19. Performance Testing

Staging may be used for controlled performance validation.

Measure:

- API response latency.
- Frontend load time.
- Database query performance.
- Connection pool usage.
- Memory utilization.
- CPU utilization.
- Queue processing time.
- External provider response times.

Use representative test loads.

Do not assume staging resource capacity equals production capacity.

Avoid load tests that could affect shared providers or production systems.

## 20. Security Testing

Validate:

- Authentication.
- Authorization.
- Session security.
- Input validation.
- SQL injection protections.
- Cross-site scripting protections.
- CSRF protections where applicable.
- Rate limiting.
- File upload controls.
- CORS.
- Secret exposure.
- Access logging.

Restrict public access to staging where practical.

Do not use staging as an unrestricted public testing environment.

## 21. Health Checks and Monitoring

Recommended endpoints:

```text
/health
/health/live
/health/ready
/health/dependencies
```

Configure only implemented endpoints.

Monitor:

- Service availability.
- HTTP errors.
- Request latency.
- Database connectivity.
- Worker status.
- Queue backlog.
- Build and deployment failures.
- Memory and CPU usage.
- Integration failures.

References:

```text
../monitoring/README.md
../monitoring/health-checks.md
../monitoring/alerting.md
```

## 22. Staging Release Workflow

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
Merge or Approved Release Commit
      |
      v
Staging Deployment
      |
      v
Smoke Tests
      |
      v
Integration Tests
      |
      v
Acceptance Testing
      |
      v
Release Approval
      |
      v
Production Promotion
```

Prefer promoting the same immutable artifact or exact commit SHA that passed staging validation.

Do not rebuild different source code for production without repeating the required validation.

## 23. Staging Acceptance Criteria

A release is eligible for production consideration only when:

- Required CI checks pass.
- Backend starts successfully.
- Frontend builds successfully.
- Database migrations pass.
- Critical business workflows pass.
- Authentication and authorization work.
- Payment sandbox tests pass where applicable.
- Document workflows pass.
- Worker tests pass where applicable.
- No unresolved critical security issue remains.
- Rollback procedure is available.
- Release evidence is recorded.

A failed critical test blocks promotion until resolved or formally accepted through the organization’s risk process.

## 24. Rollback in Staging

If a staging deployment fails:

1. Identify the failed release.
2. Record the commit SHA.
3. Review deployment logs.
4. Identify database changes.
5. Select the last known healthy release.
6. Redeploy using the supported Render workflow.
7. Verify service health.
8. Retest critical workflows.
9. Record the rollback.

Database restoration must be handled separately.

Reference:

`../deployment/rollback.md`

## 25. Production Promotion Checklist

Before production deployment:

### Code

- [ ] Correct commit SHA identified.
- [ ] Code review completed.
- [ ] CI checks passed.
- [ ] Dependencies reviewed.

### Application

- [ ] Backend validation passed.
- [ ] Frontend validation passed.
- [ ] Critical workflows passed.
- [ ] No unresolved critical defects.

### Database

- [ ] Migration approved.
- [ ] Schema validated.
- [ ] Backup verified.
- [ ] Compatibility assessed.

### Infrastructure

- [ ] Production variables reviewed.
- [ ] Production domains verified.
- [ ] Monitoring reviewed.
- [ ] Rollback plan prepared.

### Approval

- [ ] Release manager approval.
- [ ] Required operational approvals.
- [ ] Deployment record prepared.

## 26. Staging Deployment Record

```text
MEDORBITS GLOBAL
STAGING DEPLOYMENT RECORD

Release version:
Git commit SHA:
Branch:
Environment: staging

Backend service:
Frontend service:
Worker service:

Runtime version:
Database migration:

Deployment operator:
Deployment timestamp:

Build result:
Startup result:
Health-check result:

Backend tests:
Frontend tests:
Database tests:
Integration tests:
Security tests:
Workflow tests:

Outstanding issues:
Production promotion approved:

Approver:
Approval timestamp:
```

Do not include secrets or personal student information.

## 27. Staging Readiness Checklist

### Environment

- [ ] Separate staging services.
- [ ] Separate database.
- [ ] Separate credentials.
- [ ] Correct runtime.
- [ ] Environment variables verified.

### Application

- [ ] Backend starts.
- [ ] Frontend loads.
- [ ] API connectivity works.
- [ ] Authentication works.
- [ ] Critical workflows tested.

### Integrations

- [ ] Payment sandbox configured.
- [ ] Email testing restricted.
- [ ] SMS testing restricted.
- [ ] Storage isolated.
- [ ] Queue isolation verified.

### Operations

- [ ] Health checks work.
- [ ] Monitoring active.
- [ ] Logs accessible.
- [ ] Rollback tested.
- [ ] Release record maintained.

## 28. Related Documentation

| Document | Purpose |
|—|—|
| `development.md` | Local development |
| `production.md` | Production environment |
| `../deployment/README.md` | Deployment infrastructure |
| `../deployment/render.md` | Render hosting |
| `../deployment/staging.md` | Staging deployment runbook |
| `../deployment/production.md` | Production deployment runbook |
| `../deployment/rollback.md` | Rollback and recovery |
| `../database/README.md` | Database architecture |
| `../backup/README.md` | Backup and recovery |
| `../monitoring/README.md` | Monitoring |
| `../queues/README.md` | Background job architecture |

## 29. Implementation Status

This document defines the staging environment baseline.

It does not confirm that:

- Staging Render services exist.
- Staging MySQL is provisioned.
- Staging domains are configured.
- Payment sandbox credentials are active.
- Email or SMS sandbox integrations are active.
- Background workers are deployed.
- Automated test suites are complete.
- Monitoring integrations are active.
- Staging rollback has been tested.

Update implementation status only after verifying the actual infrastructure.

## 30. Recommended Implementation Order

1. Provision isolated staging services.
2. Configure staging environment variables.
3. Provision staging MySQL.
4. Deploy the backend.
5. Deploy the frontend.
6. Configure staging domains and HTTPS.
7. Apply and validate database migrations.
8. Configure sandbox integrations.
9. Test business workflows.
10. Validate workers and scheduled tasks.
11. Configure monitoring.
12. Test staging rollback.
13. Record acceptance results.
14. Approve production promotion.

—

**Maintainer:** MedOrbits Global Engineering  
**Environment:** Staging  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Hosting:** Render (documented target; verify actual deployment)  
**Review Frequency:** Before production promotion and monthly
