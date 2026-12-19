# MedOrbits Global — Deployment Rollback Policy

**File:** `infrastructure/deployment/rollback.md`  
**Version:** 1.0.0  
**Platform:** Render  
**Backend:** Node.js / Express  
**Frontend:** Vite / Static Site (if applicable)  
**Database:** MySQL / InnoDB  
**Source Control:** GitHub  
**Status:** Operational Policy Baseline  
**Classification:** Internal

—

## 1. Purpose

This document defines the procedures for safely reversing an unsuccessful or unstable MedOrbits Global deployment.

Rollback may be required when a release introduces:

- Application startup failures.
- API failures.
- Frontend rendering errors.
- Authentication problems.
- Database connectivity failures.
- Incorrect application configuration.
- Background worker failures.
- Performance degradation.
- Security vulnerabilities.
- Broken admission or application workflows.
- Payment processing defects.
- Document processing failures.

The primary objective is to restore the last known healthy application release while protecting user data and transaction integrity.

## 2. Scope

This policy covers:

| Component | Rollback scope |
|—|—|
| Backend API | Application release |
| Frontend | Static site release |
| Background workers | Worker release |
| Scheduled jobs | Job deployment |
| Configuration | Environment configuration |
| Database | Compatible schema recovery |
| Integrations | Application integration configuration |
| Cloudflare | Routing and cache configuration |

Database rollback is treated separately from application rollback.

A Render deployment rollback does not automatically reverse database migrations or restore deleted records.

## 3. Rollback Principles

All rollback operations must follow these principles:

1. Preserve customer and student data.
2. Prefer the last known healthy application version.
3. Avoid unnecessary database restoration.
4. Never reverse financial transactions blindly.
5. Preserve audit logs and deployment evidence.
6. Validate application compatibility with the current database.
7. Avoid introducing a second failure during recovery.
8. Record all production rollback operations.
9. Restrict production rollback permissions.
10. Verify recovery before closing the incident.

## 4. Rollback Severity

| Severity | Condition | Response |
|—|—|—|
| SEV-1 | Critical outage, security incident, or financial integrity risk | Immediate response |
| SEV-2 | Major application functionality unavailable | Priority response |
| SEV-3 | Limited module failure or degradation | Scheduled urgent correction |
| SEV-4 | Minor defect with workaround | Normal release planning |

Severity should reflect actual user impact, data risk, and service availability.

## 5. Rollback Triggers

### 5.1 Application failures

Initiate rollback assessment when:

- The application repeatedly crashes.
- The API cannot serve critical requests.
- Authentication or authorization is broken.
- Critical routes return unexpected errors.
- Startup or dependency initialization fails.

### 5.2 Database failures

Consider rollback when:

- A migration introduces incompatible schema changes.
- Queries fail because of a release.
- Database load increases substantially.
- Application writes become inconsistent.

Do not assume application rollback will repair a database problem.

### 5.3 Business workflow failures

Review rollback when any critical workflow becomes unreliable:

- NEET UG admission applications.
- Student registration.
- College and course discovery.
- Document uploads and verification.
- Counselling and admission workflows.
- Payments and reconciliation.
- Recruitment and job applications.
- Administrative operations.

### 5.4 Security failures

Immediately assess containment and rollback when a deployment:

- Exposes confidential information.
- Weakens authorization.
- Leaks secrets.
- Introduces an exploitable vulnerability.
- Bypasses access controls.

Rollback alone does not remediate an exposed credential or compromised system.

## 6. Pre-Deployment Requirements

Every production release should preserve:

- Previous healthy Git commit SHA.
- Current deployment identifier.
- Application version.
- Database migration version.
- Frontend release identifier.
- Worker release identifier.
- Deployment timestamp.
- Environment configuration reference.

### Release metadata template

```text
Application:
Environment:
Release version:
Git commit SHA:
Previous healthy SHA:

Backend deployment ID:
Frontend deployment ID:
Worker deployment ID:

Database migration version:
Deployment timestamp:
Deployment operator:
Approval reference:

Health-check result:
Smoke-test result:
Release status:
```

Do not store secrets or complete connection strings in release records.

## 7. Rollback Decision Process

```text
New Deployment
      |
      v
Health and Smoke Tests
      |
      v
Is the release healthy?
      |
   +—+—+
   |     |
  Yes    No
   |     |
   v     v
Monitor  Assess Impact
release      |
             v
       Can issue be fixed
       safely in place?
             |
          +—+—+
          |     |
         Yes    No
          |     |
          v     v
       Correct  Approve
       release  rollback
                   |
                   v
             Select last
             healthy release
                   |
                   v
             Check database
             compatibility
                   |
                   v
             Restore application
                   |
                   v
             Run validation
                   |
                   v
             Record outcome
```

## 8. Rollback Authorization

Production rollback must be performed by an authorized operator.

Recommended responsibilities:

| Role | Responsibility |
|—|—|
| Release Manager | Coordinates rollback |
| Backend Engineer | Validates API recovery |
| Frontend Engineer | Validates frontend recovery |
| Database Administrator | Reviews schema and data risks |
| Security Lead | Handles security-related incidents |
| Operations Lead | Confirms service restoration |

During an urgent incident, the designated incident commander may authorize immediate containment and rollback according to organizational policy.

All actions must be documented afterward.

## 9. Render Application Rollback

Render provides deployment history and service-specific deployment controls. The exact available rollback functionality depends on the service and deployment configuration.

### Procedure

1. Open the Render dashboard.
2. Select the affected MedOrbits service.
3. Open the deployment history.
4. Identify the last known healthy deployment.
5. Confirm the associated commit SHA.
6. Review changes introduced by the failed release.
7. Verify database compatibility.
8. Select the supported rollback or redeployment action.
9. Monitor deployment logs.
10. Verify the service starts successfully.
11. Run health checks and smoke tests.
12. Record the rollback result.

Do not select a previous deployment solely because it is older. Confirm that it is compatible with the current database and configuration.

### Rollback validation

```text
[ ] Correct Render service selected
[ ] Previous healthy deployment identified
[ ] Commit SHA verified
[ ] Database compatibility reviewed
[ ] Rollback authorized
[ ] Deployment completed
[ ] Startup logs reviewed
[ ] Health checks passed
[ ] Critical workflows validated
[ ] Incident record updated
```

## 10. Git-Based Recovery

When a previous healthy release must be redeployed, identify its exact Git commit.

Inspect history:

```bash
git log —oneline —decorate -20
```

Inspect a specific commit:

```bash
git show —stat <COMMIT_SHA>
```

Check the current branch:

```bash
git status
git branch —show-current
```

### Preferred recovery method

Use the hosting platform’s supported redeployment workflow to deploy the known-good commit or artifact.

Avoid rewriting protected production branch history.

### Revert a faulty commit

If the release must be corrected through Git:

```bash
git revert <FAULTY_COMMIT_SHA>
```

For multiple commits:

```bash
git revert <OLDEST_FAULTY_SHA>^..<NEWEST_FAULTY_SHA>
```

Review the resulting changes before committing and pushing.

Example:

```bash
git status
git diff
git log —oneline -10
```

Push only through the approved release process.

Do not use `git reset —hard` or force-push to recover a shared production branch unless an explicitly approved recovery procedure requires it.

## 11. Frontend Rollback

Frontend rollback may be necessary when:

- The website fails to load.
- Critical routes return errors.
- API integration is broken.
- Authentication flows fail.
- Assets are missing.
- A frontend release introduces serious usability problems.

### Procedure

1. Identify the previous healthy frontend deployment.
2. Confirm its commit or immutable build artifact.
3. Verify compatibility with the current API.
4. Redeploy the previous release using the supported Render workflow.
5. Verify the production domain.
6. Check browser console errors.
7. Test critical navigation and forms.
8. Confirm authentication and API requests.

### Frontend compatibility

Do not deploy an old frontend blindly if it depends on API fields or endpoints removed by a newer backend release.

Use backward-compatible API changes wherever possible.

## 12. Background Worker Rollback

Workers may continue processing jobs while the API is being rolled back.

Before changing worker versions:

1. Identify active workers.
2. Review in-progress jobs.
3. Stop new job acquisition where supported.
4. Allow safe jobs to complete.
5. Preserve jobs that must be retried.
6. Deploy a compatible worker release.
7. Verify queue connectivity.
8. Inspect failed and retried jobs.
9. Confirm duplicate processing is prevented.

### Sensitive workloads

Special controls are required for:

- Payments.
- Admission applications.
- Document verification.
- Recruitment submissions.
- Notifications.

Never replay a financial job without checking idempotency and provider-side transaction status.

## 13. Database Rollback Policy

Database rollback is a separate controlled operation.

An application rollback does not automatically reverse database changes.

### Preferred migration strategy

Use backward-compatible database migrations:

1. Add new nullable columns or tables.
2. Deploy code that supports old and new structures.
3. Backfill data safely.
4. Validate the new application behavior.
5. Remove obsolete structures only in a later approved release.

This reduces the risk of requiring database restoration.

### Database rollback assessment

Before changing the database, identify:

- Migration identifier.
- Tables affected.
- Columns affected.
- Index changes.
- Data transformations.
- Foreign key changes.
- Application compatibility.
- Backup availability.
- Potential data loss.

### Prohibited actions

Do not:

- Drop tables as an emergency shortcut.
- Delete migration history manually.
- Restore production data without approval.
- Reverse payment records without reconciliation.
- Run destructive migrations without a verified recovery plan.
- Assume a backup is valid without verification.

## 14. Database Recovery

Use the dedicated backup and restore procedures.

Related files:

```text
../backup/README.md
../backup/mysql-backup.sh
../backup/restore-mysql.sh
../backup/restore-drill.md
```

### Recovery procedure

1. Stop or isolate affected write operations if required.
2. Identify the recovery point.
3. Verify backup integrity.
4. Determine the required recovery scope.
5. Confirm the target database.
6. Obtain database recovery authorization.
7. Restore into an isolated environment first.
8. Validate schema and critical records.
9. Reconcile transactions and recent changes.
10. Approve production recovery separately.
11. Record recovery evidence.

### Important restore-script limitation

The currently documented restore script does not safely redirect a dump created with an embedded database name into an arbitrary alternate database.

Do not use it as an arbitrary alternate-database restore tool.

Do not run an unverified restore against production.

## 15. Payment and Financial Integrity

Payment-related rollback requires additional controls.

Before restoring payment functionality:

- Verify payment provider status.
- Check transaction references.
- Review webhook delivery.
- Identify pending transactions.
- Check idempotency records.
- Reconcile successful and failed payments.
- Verify refund and reversal status.
- Preserve financial audit records.

Never assume a failed application response means the payment itself failed.

Do not automatically retry payments simply because an earlier application deployment failed.

## 16. Cloudflare and Domain Recovery

If the failure involves domain routing or edge configuration:

1. Identify the last known valid DNS and routing configuration.
2. Review recent DNS and Cloudflare changes.
3. Verify Render origin availability.
4. Restore the approved previous configuration.
5. Verify TLS and origin connectivity.
6. Check redirects and cache behavior.
7. Confirm API and frontend routing.

Do not change DNS records using guessed IP addresses or unverified Render targets.

Review cached frontend assets and API responses when investigating inconsistent behavior.

## 17. Environment Variable Recovery

If a release fails because of incorrect configuration:

1. Identify the affected variable.
2. Confirm the last known valid value from the approved secret source.
3. Verify the target environment.
4. Restore the correct value through Render’s environment settings.
5. Restart or redeploy as required.
6. Validate service behavior.

Never copy production secrets into staging.

Do not expose secret values in logs or incident reports.

## 18. Post-Rollback Verification

A successful deployment does not automatically mean the application is fully recovered.

### API validation

- [ ] Application starts.
- [ ] Readiness endpoint succeeds.
- [ ] Authentication works.
- [ ] Authorization checks work.
- [ ] Critical API routes respond.
- [ ] Database queries succeed.

### Frontend validation

- [ ] Homepage loads.
- [ ] Navigation works.
- [ ] Login works.
- [ ] Forms submit correctly.
- [ ] API integration works.
- [ ] No critical JavaScript errors.

### Business workflow validation

- [ ] Student registration.
- [ ] Course and college discovery.
- [ ] Admission application.
- [ ] Document upload.
- [ ] Document verification.
- [ ] Payment status retrieval.
- [ ] Recruitment workflows.
- [ ] Administrative access.

### Infrastructure validation

- [ ] Workers are healthy.
- [ ] Queue backlog is controlled.
- [ ] Database connections are stable.
- [ ] Domains resolve.
- [ ] HTTPS works.
- [ ] Monitoring is active.
- [ ] No repeated deployment failures.

Use non-destructive test accounts and payment sandbox environments wherever possible.

## 19. Monitoring After Rollback

Continue monitoring after recovery.

Recommended observation periods:

| Period | Focus |
|—|—|
| First 15 minutes | Startup, health, errors |
| First hour | API stability, database, workers |
| First 4 hours | User workflows, queue behavior |
| First 24 hours | Performance and delayed failures |

These are initial operational recommendations, not guaranteed service-level commitments.

Monitor:

- HTTP 5xx rate.
- Request latency.
- CPU and memory.
- Database connection utilization.
- Database query errors.
- Queue backlog.
- Failed jobs.
- Payment reconciliation.
- Authentication errors.

## 20. Rollback Incident Record

```text
MEDORBITS GLOBAL
ROLLBACK INCIDENT REPORT

Incident ID:
Environment:
Affected service:
Incident severity:

Failed release:
Failed commit SHA:
Previous healthy release:
Previous healthy commit SHA:

Deployment timestamp:
Rollback timestamp:
Operator:
Approver:

Failure description:
User impact:
Root cause:

Database migration impact:
Data integrity assessment:
Payment reconciliation status:

Rollback method:
Render deployment ID:
Git commit SHA:

API verification:
Frontend verification:
Worker verification:
Database verification:
Domain verification:

Monitoring status:
Outstanding issues:

Follow-up actions:
Incident closure timestamp:
```

Do not include credentials, passwords, tokens, or personal student information.

## 21. Rollback Testing

Perform controlled rollback exercises in staging before relying on the process in production.

Test scenarios:

- Failed API startup.
- Incorrect environment variable.
- Broken frontend build.
- Incompatible API release.
- Worker startup failure.
- Database migration incompatibility.
- Failed health check.
- Cloudflare routing error.

For each test:

1. Record the starting release.
2. Deploy the test release.
3. Observe the expected failure.
4. Execute rollback.
5. Verify service recovery.
6. Check data integrity.
7. Record elapsed recovery time.
8. Document improvements.

Never intentionally introduce a destructive failure into production for rollback testing.

## 22. Rollback Metrics

Track the following operational metrics:

| Metric | Description |
|—|—|
| Rollback frequency | Number of rollback events |
| Rollback success rate | Successful rollback operations |
| Detection time | Time from failure to detection |
| Decision time | Time to authorize recovery |
| Recovery time | Time until service restoration |
| Data integrity incidents | Data issues during recovery |
| Repeat failure rate | Recurrence after rollback |

Use actual incident data to establish targets.

Do not report estimated recovery metrics as measured results.

## 23. Prevention Strategy

Reduce rollback frequency through:

- Automated CI validation.
- Dependency auditing.
- Code review.
- Staging deployment.
- Database migration review.
- Backward-compatible API design.
- Automated health checks.
- Smoke testing.
- Controlled release approvals.
- Monitoring and alerting.
- Immutable release artifacts.
- Documented recovery procedures.

## 24. Production Rollback Checklist

### Before rollback

- [ ] Incident identified.
- [ ] Impact assessed.
- [ ] Rollback decision documented.
- [ ] Authorized operator assigned.
- [ ] Last healthy release identified.
- [ ] Database compatibility checked.
- [ ] Payment and data risks assessed.

### During rollback

- [ ] Correct service selected.
- [ ] Previous release verified.
- [ ] Rollback executed.
- [ ] Deployment logs reviewed.
- [ ] Workers handled safely.
- [ ] Database state preserved.

### After rollback

- [ ] API healthy.
- [ ] Frontend healthy.
- [ ] Database connectivity verified.
- [ ] Critical workflows tested.
- [ ] Payments reconciled where applicable.
- [ ] Monitoring reviewed.
- [ ] Incident record completed.
- [ ] Follow-up actions assigned.

## 25. Related Documentation

| Document | Purpose |
|—|—|
| `README.md` | Deployment overview |
| `render.md` | Render deployment |
| `staging.md` | Staging deployment |
| `production.md` | Production deployment |
| `../backup/README.md` | Backup procedures |
| `../backup/restore-drill.md` | Restore testing |
| `../database/maintenance.md` | Database maintenance |
| `../monitoring/alerting.md` | Alerting policy |
| `../monitoring/health-checks.md` | Health checks |
| `../queues/retry-policy.md` | Job retry policy |
| `../queues/dead-letter-policy.md` | Dead-letter handling |

## 26. Implementation Status

This document establishes the rollback policy.

It does not confirm that:

- Automated rollback is configured.
- Every Render service has a previous healthy deployment.
- Database migrations support automatic reversal.
- Point-in-time recovery is available.
- Worker rollback has been tested.
- Cloudflare configuration history is backed up.
- Production recovery has been successfully exercised.

Verify these capabilities before treating rollback as production-ready.

## 27. Recommended Implementation Order

1. Maintain release and commit records.
2. Verify Render deployment history.
3. Establish a known-good release process.
4. Implement backward-compatible database migrations.
5. Test backend rollback in staging.
6. Test frontend rollback in staging.
7. Test worker recovery.
8. Validate database restore procedures separately.
9. Test payment reconciliation procedures.
10. Conduct a documented production recovery review.

—

**Maintainer:** MedOrbits Global Engineering  
**Platform:** Render  
**Runtime:** Node.js >=20  
**Database:** MySQL / InnoDB  
**Source Control:** GitHub  
**Review Frequency:** Before major releases and after every production rollback
