# MedOrbits Production Operations Guide

**Project:** MedOrbits  
**Document:** Production Deployment and Operations  
**Version:** 1.0.0  
**Status:** Production operations reference  
**Audience:** System administrators, developers, DevOps engineers, and authorized maintainers

—

## 1. Purpose

This document defines the operational standards for deploying, securing, monitoring, and maintaining MedOrbits in a production environment.

It covers:

- Production architecture.
- Deployment prerequisites.
- Runtime and dependency management.
- Environment configuration.
- Database provisioning.
- Application deployment.
- Frontend hosting.
- API security.
- File and document storage.
- Payment integrations.
- Logging and monitoring.
- Backup and disaster recovery.
- Incident response.
- Rollback procedures.
- Production verification.

This guide describes the intended production operating model. Deployment commands, infrastructure requirements, and configuration must be reconciled with the actual repository and hosting provider.

**Important:** Production readiness must be demonstrated through implementation, configuration, testing, and operational verification. Documentation alone does not establish that a system is secure or production-ready.

## 2. Production objectives

The production environment should provide:

1. Secure access to public and authenticated services.
2. Reliable API and frontend availability.
3. Protection of personal and confidential information.
4. Consistent database integrity.
5. Secure document storage and retrieval.
6. Reliable payment processing.
7. Controlled deployment and rollback.
8. Operational monitoring and incident visibility.
9. Recoverable backups.
10. Auditable administrative operations.

Production changes must be reviewed and authorized.

## 3. Production architecture

The following is a reference architecture, not confirmation of deployed infrastructure.

```text
                    Internet
                       |
                       v
                 DNS / HTTPS
                       |
                       v
                CDN / WAF Layer
                       |
             +———+———+
             |                   |
             v                   v
       Frontend Hosting     API Hosting
             |                   |
             |                   v
             |             Express API
             |                   |
             |          +———+———+
             |          |        |        |
             |          v        v        v
             |       Database  Storage  External APIs
             |          |
             |          v
             |      Backups
             |
             v
        Browser Clients

             Monitoring / Logging
                    |
                    v
              Operations Team
```

### 3.1 Production components

| Component | Responsibility |
|—|—|
| DNS | Domain resolution |
| HTTPS | Encrypted communication |
| CDN | Static content delivery |
| WAF | Web application protection |
| Frontend hosting | Web application delivery |
| API hosting | Backend execution |
| Database | Persistent application records |
| Object storage | Private documents and uploads |
| Payment provider | Payment processing |
| Email provider | Transactional communication |
| Monitoring | Application and infrastructure visibility |
| Backup storage | Recovery and retention |

Select infrastructure based on the actual application architecture and operating requirements.

## 4. Production readiness requirements

Do not deploy until the following areas have been reviewed.

### 4.1 Application readiness

- [ ] Application starts using the production configuration.
- [ ] Frontend build completes successfully.
- [ ] API routes are registered correctly.
- [ ] Error middleware is configured.
- [ ] Authentication and authorization are tested.
- [ ] Input validation is enforced.
- [ ] Database connectivity is verified.
- [ ] Required migrations are available.
- [ ] File storage permissions are configured.
- [ ] Payment integrations use approved production configuration.
- [ ] Health and readiness endpoints behave correctly.
- [ ] Secrets are not committed or exposed.
- [ ] Production logging is configured.

### 4.2 Security readiness

- [ ] HTTPS is enforced.
- [ ] Secure cookie settings are configured where applicable.
- [ ] CORS allows only approved origins.
- [ ] Authentication endpoints are rate-limited.
- [ ] Administrative routes require appropriate permissions.
- [ ] Resource ownership is enforced.
- [ ] Sensitive fields are excluded from public responses.
- [ ] Private documents are protected.
- [ ] Webhook signatures are verified.
- [ ] Database credentials have restricted permissions.
- [ ] Production error responses do not disclose internal details.

### 4.3 Operational readiness

- [ ] Backups are configured.
- [ ] Backup restoration has been tested.
- [ ] Monitoring is available.
- [ ] Deployment rollback is documented.
- [ ] Logs are retained appropriately.
- [ ] Incident contacts and responsibilities are established.
- [ ] Database migration procedures are documented.

## 5. Runtime and dependencies

Use the runtime versions declared by the actual root package configuration and deployment environment.

The recent MedOrbits development baseline has referenced:

| Component | Baseline |
|—|—|
| Node.js | 22.19.0 |
| npm | 10.9.0 |
| Python | 3.12, where required |

These values must remain synchronized with:

- `package.json`
- `package-lock.json`
- `.nvmrc`
- CI workflows
- Hosting configuration

### 5.1 Production dependency installation

For a Node.js application:

```bash
npm ci —omit=dev
```

Use this only when the deployment architecture does not require development dependencies during its build or startup process.

For a frontend build, install the dependencies required by the build process before generating the production assets.

Do not remove build dependencies before the frontend has been compiled.

### 5.2 Dependency security

Review dependencies before release:

```bash
npm audit
```

Inspect outdated packages:

```bash
npm outdated
```

Do not automatically execute:

```bash
npm audit fix —force
```

Review major-version changes, breaking changes, and dependency compatibility before upgrading.

Keep the lockfile under version control.

## 6. Environment configuration

Production configuration must be supplied through the hosting provider’s secure environment-variable mechanism or an approved secrets manager.

Never commit production `.env` files.

### 6.1 Example environment variables

The following is an illustrative configuration template:

```dotenv
NODE_ENV=production
PORT=3000

DATABASE_URL=

SESSION_SECRET=

AI_API_KEY=

LOG_LEVEL=info
```

Only configure variables supported by the actual application.

### 6.2 Environment separation

Maintain separate configurations for:

| Environment | Purpose |
|—|—|
| Development | Local development |
| Test | Automated testing |
| Staging | Production-like validation |
| Production | Live application |

Never reuse production database credentials in development or test environments.

### 6.3 Secret management

Production secrets may include:

- Database credentials.
- Session signing secrets.
- JWT signing keys.
- AI provider credentials.
- Payment gateway credentials.
- Webhook signing secrets.
- Email provider credentials.
- Storage access keys.

Requirements:

1. Generate strong, unique secrets.
2. Restrict access by service and role.
3. Avoid printing secret values in logs.
4. Rotate credentials according to the security policy.
5. Revoke compromised credentials immediately.
6. Do not place secrets in frontend bundles.
7. Do not expose secrets through health endpoints.

## 7. Database production configuration

The active database engine must be confirmed from the application’s actual implementation.

MedOrbits development history has referenced PostgreSQL, MySQL, and MongoDB-related tooling. Do not assume these systems are interchangeable.

### 7.1 Database verification

Before production deployment, verify:

- Database engine and version.
- Active database driver.
- Connection configuration.
- Schema and migrations.
- Required extensions.
- Connection pooling.
- Backup support.
- Restore procedure.
- Access-control model.

### 7.2 Database security

Use a dedicated application database account.

The application account should have only the permissions required to perform its operations.

Avoid granting unrestricted administrative privileges to the runtime application.

Apply:

- Network restrictions.
- Encrypted connections where supported.
- Strong authentication.
- Restricted database access.
- Query parameterization.
- Appropriate indexes.
- Auditing for sensitive operations.

### 7.3 Database migrations

Before applying a migration:

1. Review the migration.
2. Confirm compatibility with the deployed application version.
3. Back up relevant data.
4. Test the migration in staging.
5. Evaluate locking and downtime implications.
6. Confirm rollback or forward-recovery procedures.
7. Apply the approved migration.
8. Verify schema and application behavior.

Never execute an unreviewed destructive migration against production.

## 8. Backend deployment

The backend should separate Express application initialization from HTTP server startup.

Reference structure:

```text
src/
├── app.js
└── server.js
```

The actual production entry point must be confirmed from the root package configuration and deployment scripts.

### 8.1 Backend requirements

The production server should:

- Load validated configuration.
- Initialize required infrastructure.
- Register the application.
- Bind to the hosting provider’s assigned port.
- Handle graceful shutdown.
- Close database connections.
- Stop background workers safely.
- Avoid exposing internal exceptions.

### 8.2 Example startup command

```bash
node src/server.js
```

This command is illustrative. Use the actual configured entry point.

### 8.3 Graceful shutdown

The server should respond correctly to process termination signals.

A shutdown procedure should:

1. Stop accepting new requests.
2. Allow active requests to complete within a controlled timeout.
3. Stop background workers.
4. Close database connections.
5. Flush critical logs.
6. Exit with an appropriate process status.

Avoid terminating active payment or database operations abruptly.

## 9. Frontend production deployment

The frontend build should be generated using the actual framework and build scripts.

For a Vite application, a typical command is:

```bash
npm run build
```

The generated output directory depends on the Vite configuration.

### 9.1 Frontend requirements

- Use production API URLs.
- Avoid development-only debug output.
- Do not expose backend secrets.
- Configure HTTPS.
- Verify browser security headers.
- Check static asset caching.
- Verify frontend routing and fallback behavior.
- Test mobile and desktop layouts.
- Confirm API connectivity.

### 9.2 Frontend environment variables

Variables exposed to browser code are public.

For example:

```dotenv
VITE_API_BASE_URL=https://api.example.com
```

This is an illustrative variable, not a confirmed MedOrbits configuration key.

Never expose database URLs, private signing keys, payment secrets, or backend authentication secrets through frontend environment variables.

## 10. Domain, DNS, and HTTPS

The MedOrbits project has used the domain:

```text
medorbits.in
```

Confirm the active DNS records and hosting configuration before changing production settings.

### 10.1 DNS requirements

Verify:

- Root domain records.
- `www` configuration.
- API subdomain records, if used.
- Frontend hosting records.
- DNS propagation.
- Certificate validation records.

Do not modify DNS without confirming the destination infrastructure.

### 10.2 HTTPS requirements

- Enforce HTTPS.
- Redirect HTTP to HTTPS.
- Use valid certificates.
- Renew certificates automatically where supported.
- Configure secure cookies.
- Enable HSTS only after verifying HTTPS coverage and subdomain requirements.

### 10.3 Security headers

Configure appropriate security headers, including:

- Strict-Transport-Security.
- X-Content-Type-Options.
- Referrer-Policy.
- Content-Security-Policy.
- Frame protection through CSP or an appropriate equivalent.

Review third-party integrations before enforcing a restrictive Content Security Policy.

## 11. API security

All public and protected API endpoints must be reviewed before release.

### 11.1 Authentication

- Validate credentials server-side.
- Use secure password hashing.
- Validate token signatures and expiry.
- Protect session cookies.
- Rate-limit authentication attempts.
- Avoid revealing unnecessary account-existence information.

### 11.2 Authorization

- Enforce permissions at the server.
- Verify resource ownership.
- Protect administrative operations.
- Prevent horizontal privilege escalation.
- Prevent vertical privilege escalation.
- Do not trust client-supplied role fields.

### 11.3 Input validation

Validate:

- Request body.
- Query parameters.
- Route identifiers.
- File uploads.
- Content types.
- Pagination values.
- Nested objects.

Reject invalid and unexpected privileged fields.

### 11.4 Error responses

Production responses must not reveal:

- Stack traces.
- Database connection strings.
- Filesystem paths.
- Internal package names.
- Environment variables.
- Authentication secrets.
- Payment provider secrets.

Keep detailed diagnostic information in appropriately protected server logs.

## 12. File and document storage

MedOrbits may process:

- Admission documents.
- Student identity documents.
- Application attachments.
- Educational brochures.
- Public notices.
- Other uploaded materials.

Public and private storage must be separated.

### 12.1 Storage requirements

Private documents should be stored outside publicly served directories or in private object storage.

Use:

- Server-generated storage identifiers.
- Restricted filesystem permissions.
- File-size limits.
- MIME-type validation.
- File-signature inspection.
- Authorization checks.
- Secure download mechanisms.
- Retention policies.
- Malware scanning where required.

### 12.2 Download security

Before returning a private file:

1. Authenticate the requester.
2. Verify authorization.
3. Confirm ownership or an approved access policy.
4. Resolve the server-controlled storage path.
5. Verify the resolved path remains within the permitted storage root.
6. Return the file using a safe response header.

Never trust user-provided paths or filenames.

### 12.3 Enquiry and application records

Personal enquiry data and application records must not be stored in publicly accessible directories.

Protect:

- Names.
- Email addresses.
- Phone numbers.
- Academic records.
- Identity documents.
- Payment references.
- Private correspondence.

Apply access controls, retention limits, and appropriate deletion procedures.

## 13. Payment production configuration

Payment integrations require additional controls.

### 13.1 Production requirements

- Use approved production gateway credentials.
- Store credentials in a secrets manager.
- Verify webhook signatures.
- Preserve raw webhook bytes where required.
- Validate amount and currency.
- Verify payment references against server-side records.
- Implement idempotent event processing.
- Record payment state transitions.
- Protect refund and administrative operations.

### 13.2 Payment integrity

Never trust client-submitted values such as:

```text
paymentStatus = “paid”
isPaid = true
amount = 1
```

The final payment state must be established through trusted server-side verification.

### 13.3 Payment release checklist

- [ ] Production gateway account verified.
- [ ] Live credentials securely configured.
- [ ] Webhook endpoint configured.
- [ ] Webhook signature verification tested.
- [ ] Duplicate event handling tested.
- [ ] Amount and currency validation tested.
- [ ] Refund authorization tested.
- [ ] Payment reconciliation process documented.
- [ ] Failure and timeout handling tested.

Never use live payment credentials in automated test suites.

## 14. Email and external services

External integrations may include:

- Transactional email.
- AI services.
- Payment gateways.
- File storage.
- Analytics.
- Notification providers.

For every integration:

1. Confirm the production account.
2. Configure credentials securely.
3. Set request timeouts.
4. Handle service failures.
5. Implement retries where appropriate.
6. Avoid logging sensitive request data.
7. Monitor service usage and costs.
8. Define fallback behavior.

Do not allow an optional external integration to prevent basic application startup unless it is explicitly a required dependency.

## 15. Logging and monitoring

Production monitoring should provide visibility without exposing sensitive information.

### 15.1 Application logging

Log appropriate operational events:

- Application startup.
- Shutdown.
- Request failures.
- Authentication failures.
- Authorization failures.
- Database connectivity failures.
- Payment processing outcomes.
- Background worker failures.
- External service failures.
- Administrative actions.

### 15.2 Never log

- Plaintext passwords.
- Access tokens.
- Refresh tokens.
- Private keys.
- Full payment credentials.
- Database passwords.
- Session secrets.
- Sensitive document contents.
- Unnecessary personal information.

### 15.3 Monitoring indicators

Monitor:

| Area | Indicator |
|—|—|
| Availability | HTTP availability and uptime |
| API | Request rate and error rate |
| Performance | Response latency |
| Database | Connection failures and query latency |
| Storage | Capacity and failed operations |
| Payments | Verification failures and processing errors |
| Security | Suspicious authentication and authorization activity |
| Workers | Queue depth and failed jobs |
| Infrastructure | CPU, memory, disk, and network usage |

### 15.4 Health endpoints

Typical endpoints may include:

```text
GET /health
GET /health/live
GET /health/ready
```

A liveness endpoint should indicate whether the process can respond.

A readiness endpoint should indicate whether required dependencies are sufficiently available to serve traffic.

Do not expose detailed infrastructure diagnostics publicly.

## 16. Backup and disaster recovery

Production data must be recoverable.

### 16.1 Backup scope

Back up the required components:

- Database records.
- Private document storage.
- Application configuration references.
- Important operational metadata.
- Required encryption-key recovery material through approved secure procedures.

Do not place secrets in ordinary unencrypted backup archives.

### 16.2 Backup policy

Define:

- Backup frequency.
- Retention duration.
- Encryption requirements.
- Storage location.
- Geographic separation where required.
- Access permissions.
- Recovery point objective (RPO).
- Recovery time objective (RTO).

RPO and RTO must be established from business requirements rather than assumed.

### 16.3 Backup verification

A successful backup command does not prove that the backup is recoverable.

Regularly:

1. Verify backup completion.
2. Check backup integrity.
3. Test restoration in an isolated environment.
4. Validate restored database records.
5. Validate restored document access.
6. Record restoration duration.
7. Document recovery failures.

## 17. Deployment procedure

Use a controlled release process.

### Step 1: Review changes

Confirm:

- Changes are authorized.
- Code review is complete.
- Dependencies are reviewed.
- Secrets are not included.
- Database migrations are reviewed.
- Documentation is updated.

### Step 2: Run CI

Execute the required quality checks:

- Linting.
- Type checking.
- Unit tests.
- API tests.
- Integration tests.
- Security checks.
- Accessibility checks.
- Frontend build.

### Step 3: Prepare the deployment

- Confirm the target environment.
- Verify environment variables.
- Confirm database availability.
- Confirm storage permissions.
- Confirm backup status.
- Review deployment notes.

### Step 4: Apply database changes

Apply only reviewed and approved migrations.

### Step 5: Deploy the application

Deploy using the approved hosting provider and release process.

### Step 6: Verify health

Check:

- Application startup.
- Liveness.
- Readiness.
- Database connectivity.
- API endpoints.
- Frontend availability.
- Authentication.
- Document access.
- Payment integration configuration.

### Step 7: Run smoke tests

Perform essential production checks without creating unnecessary real customer transactions or modifying customer records.

### Step 8: Monitor the release

Review error rates, response times, database health, and service logs.

### Step 9: Confirm release status

Record the deployed version, deployment time, responsible operator, and verification outcome.

## 18. Deployment hosting considerations

MedOrbits development history has referenced Render, Cloudflare, and GoDaddy.

These are historical project references, not confirmation that the current production environment uses all three.

Verify the actual deployment configuration before performing infrastructure changes.

### 18.1 Hosting platform

Confirm:

- Service type.
- Build command.
- Start command.
- Runtime version.
- Environment variables.
- Health check path.
- Persistent storage requirements.
- Deployment region.
- Scaling configuration.
- Log access.
- Rollback capability.

### 18.2 Persistent storage

Do not assume that a hosting platform’s application filesystem is persistent.

For enquiry records, uploaded documents, and other important data, use a persistent database or approved durable storage service.

### 18.3 Reverse proxy and CDN

Verify:

- Origin configuration.
- TLS settings.
- Cache rules.
- API cache exclusions.
- Upload limits.
- Security rules.
- Forwarded headers.
- Rate limiting.

Do not cache private or authenticated API responses as public content.

## 19. Rollback procedure

Rollback must be planned before deployment.

### 19.1 Application rollback

If a release causes critical failures:

1. Confirm the incident.
2. Stop further deployment activity.
3. Identify the last known good release.
4. Restore the previous application version.
5. Verify application startup.
6. Verify database connectivity.
7. Run smoke tests.
8. Monitor error rates.
9. Record the incident and recovery actions.

### 19.2 Database rollback

Database rollback must be assessed separately from application rollback.

Do not automatically reverse migrations if doing so could destroy data or make the previous application incompatible.

Prefer backward-compatible migrations and documented forward-recovery procedures.

### 19.3 Rollback restrictions

- Do not restore old database backups without assessing data loss.
- Do not overwrite newly uploaded documents.
- Do not replay payment events without idempotency controls.
- Do not disable security controls merely to restore availability.

## 20. Incident response

Maintain an incident response procedure.

### 20.1 Incident categories

| Severity | Example |
|—|—|
| Critical | Confirmed data breach, payment compromise, or complete service outage |
| High | Major API failure, authentication failure, or significant data corruption |
| Medium | Partial service disruption or degraded performance |
| Low | Noncritical defect or isolated operational warning |

### 20.2 Initial response

1. Identify the affected service.
2. Assess the scope and impact.
3. Protect affected users and data.
4. Preserve relevant logs.
5. Restrict compromised access where necessary.
6. Notify authorized stakeholders.
7. Restore safe service.
8. Investigate the root cause.
9. Document corrective actions.

### 20.3 Credential compromise

If a secret is compromised:

- Revoke or rotate it.
- Identify affected services.
- Review relevant access logs.
- Check for unauthorized activity.
- Replace dependent configuration.
- Document the incident.

Do not leave a compromised credential active while waiting for a routine release.

## 21. Production smoke-test checklist

After deployment:

- [ ] Main frontend loads over HTTPS.
- [ ] API service responds.
- [ ] Health endpoint returns the expected response.
- [ ] Readiness check reflects dependency availability.
- [ ] Database connectivity is functional.
- [ ] Public catalog endpoints return expected data.
- [ ] Authentication works.
- [ ] Authorization restrictions are enforced.
- [ ] Private documents require authorization.
- [ ] Enquiry submission follows the intended storage policy.
- [ ] Payment webhook verification is configured.
- [ ] Error responses do not expose internal details.
- [ ] No unexpected 5xx errors are present.
- [ ] Monitoring receives application telemetry.
- [ ] Backup jobs are operational.

Avoid running destructive tests against real production users or records.

## 22. Production change management

Every production change should have:

- Change description.
- Reason for the change.
- Responsible person.
- Approval where required.
- Affected services.
- Database impact.
- Security impact.
- Test evidence.
- Deployment procedure.
- Rollback procedure.
- Post-deployment verification.

Emergency changes must still be documented after immediate service restoration.

## 23. Production security checklist

- [ ] HTTPS enforced.
- [ ] Secrets securely managed.
- [ ] Production database access restricted.
- [ ] Authentication controls enabled.
- [ ] Authorization checks enforced.
- [ ] IDOR protections tested.
- [ ] Rate limiting configured.
- [ ] Input validation enabled.
- [ ] Secure file storage configured.
- [ ] Private document downloads authorized.
- [ ] Payment signatures verified.
- [ ] Sensitive data excluded from logs.
- [ ] Security headers reviewed.
- [ ] CORS restricted.
- [ ] Dependencies reviewed.
- [ ] Backups encrypted and protected.
- [ ] Restoration tested.
- [ ] Incident response procedure documented.

## 24. Production acceptance criteria

A release may be considered operationally accepted only when:

1. The deployed application version is identified.
2. The configured runtime is supported.
3. Required services are available.
4. Database migrations are verified.
5. Authentication and authorization are operational.
6. Critical user workflows pass smoke tests.
7. Private information is protected.
8. Monitoring is active.
9. Backup and recovery arrangements are verified.
10. Rollback procedures are available.
11. Known limitations are documented.
12. Outstanding critical security issues are resolved.

A successful deployment command alone does not establish production acceptance.

## 25. Maintenance

Review this guide whenever:

- Hosting providers change.
- Database architecture changes.
- Runtime versions change.
- Authentication or payment integrations change.
- File-storage architecture changes.
- Backup policies change.
- Monitoring infrastructure changes.
- Production security requirements change.

Keep this document synchronized with the actual deployment configuration, operational runbooks, CI workflows, and application architecture.

Do not treat illustrative infrastructure diagrams, commands, endpoints, or configuration examples as proof of implemented production functionality.

—

**End of document**
