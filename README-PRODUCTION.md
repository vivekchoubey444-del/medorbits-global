# MEDORBITS GLOBAL
# Production Deployment and Operations Guide

**File:** `README-PRODUCTION.md`  
**Project:** MedOrbits Global  
**Document Type:** Production Deployment and Operations Runbook  
**Document Version:** 2.0.0  
**Project Version Reference:** 3.2.2  
**API Contract Reference:** v1  
**Runtime Baseline:** Node.js >=22.19.0  
**Package Manager:** npm >=10.9.0  
**Module System:** ECMAScript Modules (ESM)  
**Backend Framework Reference:** Express 4  
**Database Architecture Reference:** PostgreSQL  
**Status:** Operational Guidance - Implementation Must Be Verified  
**Owner:** MedOrbits Maintainers  
**Last Updated:** 2026-12-22  
**Review Frequency:** Before major releases and whenever production architecture changes

—

## Table of Contents

1. Purpose and Scope
2. Production Readiness Principles
3. Architecture and Deployment Topology
4. Repository and Deployment Structure
5. Environment Strategy
6. Production Readiness Gate
7. Runtime and Configuration Management
8. Secrets and Credential Management
9. Source Code and Build Verification
10. Release Engineering and Artifact Management
11. Deployment Workflow
12. Hosting and Platform Configuration
13. Docker and Container Operations
14. Database Operations and Migrations
15. Private Documents and Storage
16. Authentication and Application Security
17. Payment and Financial Operations
18. Background Workers and Scheduled Jobs
19. Monitoring and Observability
20. Logging and Audit Operations
21. Backup and Disaster Recovery
22. Rollback and Recovery
23. Incident Response
24. Capacity and Performance Management
25. Frontend, Accessibility and SEO
26. Production Smoke Tests
27. Change Management and Release Records
28. Operational Ownership and Access Management
29. Business Continuity
30. Production Approval and Release Gate
31. Routine Operations and Maintenance
32. Troubleshooting and Operational Diagnostics
33. Related Repository Documents
34. Limitations and Operational Disclaimer
35. Document Control

—

## 1. Purpose and Scope

This document defines the recommended process for preparing, building, deploying, validating, monitoring, recovering and maintaining a production deployment of MedOrbits Global.

MedOrbits is intended to support:

- Education guidance and admissions.
- Medical and other educational course information.
- Study-abroad services.
- Student accounts and applications.
- Private document management.
- Career development and recruitment.
- Job and internship services.
- Payments and subscriptions, where enabled.
- Consultancy and student support services.
- Administrative and publishing operations.

### 1.1 Operational Objectives

The objectives are to establish:

1. Controlled and repeatable releases.
2. Secure application, database and storage configuration.
3. Verified authentication and authorization controls.
4. Reliable database migration procedures.
5. Protected backups and tested restoration.
6. Observable application health and operational failures.
7. Controlled deployment and rollback.
8. Clear operational ownership.
9. Protection of sensitive user information.
10. Evidence-based production approval.

### 1.2 Implementation Disclaimer

This guide describes intended operational controls.

It does not establish that a listed route, script, service, workflow, security control, infrastructure component or automation has been implemented or verified.

Validate each requirement against:

- The actual repository.
- Runtime configuration.
- Hosting configuration.
- Database implementation.
- Deployment workflows.
- Deployed application behavior.
- Available operational evidence.

### 1.3 Production Readiness Definition

A production deployment is considered ready only when its critical functionality, security controls, operational dependencies, recovery arrangements and release procedures have been verified.

A successful build, running process or green health check alone does not establish production readiness.

—

## 2. Production Readiness Principles

Every production release must follow these principles.

### 2.1 Security Before Exposure

Protect accounts, private records, uploaded documents, credentials and administrative functions before enabling public access.

### 2.2 Reproducible Deployment

Deploy a reviewed release using:

- A committed dependency lockfile.
- A known runtime version.
- A controlled build process.
- A traceable artifact.
- An approved deployment procedure.

### 2.3 Controlled Database Changes

Review migrations separately from application deployment and understand their compatibility and recovery implications.

### 2.4 Fail Safely

Failed authentication, authorization, payment verification or required dependency checks must not produce false success.

### 2.5 Operational Visibility

Monitor:

- Application health.
- HTTP errors.
- Latency.
- Database capacity.
- Storage.
- Background jobs.
- Payment integrations.
- Critical user workflows.

### 2.6 Deliberate Recovery

Maintain backups, tested restoration procedures and a compatible rollback artifact.

### 2.7 User Privacy

Minimize data collection, redact sensitive logs and restrict access to private information.

### 2.8 Evidence-Based Readiness

A directory, configuration file, successful build or automated scan does not independently prove production readiness.

### 2.9 Controlled Change

Production changes must follow the approved contribution, review and release authorization process.

—

## 3. Architecture and Deployment Topology

### 3.1 Architecture Verification

Before deployment, identify the actual production architecture.

The repository may use a separate public gateway and API application. If so, document their responsibilities, versions, startup commands, ports and communication path.

Possible entry points include:

| Entry point | Possible responsibility |
|—|—|
| `server.js` | Main Express application or public gateway |
| `api/app.js` | Separate API application |
| `src/app.js` | Application entry point, if actively used |
| `index.html` | Frontend entry point |
| Background worker | Queue and asynchronous processing |
| Scheduler | Scheduled maintenance and recurring tasks |

These are possible responsibilities, not confirmation that all listed services are active.

### 3.2 Required Architecture Questions

Confirm:

- Which service accepts public HTTP traffic?
- Which service handles `/api/*` requests?
- Does the gateway proxy requests or mount API routes directly?
- Which process owns database connections?
- Which service serves static assets?
- Which service owns health and readiness endpoints?
- Which service processes background jobs?
- Which service handles scheduled tasks?
- Which service owns private file storage?
- Are internal service ports isolated from public ingress?
- Are frontend and backend deployed together or separately?

### 3.3 Logical Deployment Topology

The following illustrates a possible architecture, not a verified deployment.

```text
                         Internet
                            |
                            v
                    DNS / HTTPS Ingress
                            |
                            v
                    Reverse Proxy / CDN
                            |
                 +-———+-———+
                 |                     |
                 v                     v
            Frontend              API Gateway
                 |                     |
                 |                     v
                 |              Application Services
                 |                     |
                 |          +-———+-———+
                 |          |          |          |
                 |          v          v          v
                 |       Database   Storage    Integrations
                 |          |
                 |          v
                 |      PostgreSQL
                 |
                 +——————————+

                 Background Workers
                         |
                         v
                  Queue / Scheduler
```

### 3.4 Architecture Isolation

- Do not expose internal API ports publicly unless explicitly required.
- Restrict database access to authorized application services.
- Restrict administrative interfaces.
- Separate production and non-production resources.
- Avoid sharing privileged service credentials.
- Apply network restrictions where supported.

### 3.5 Architecture Record

Maintain an access-controlled deployment record.

| Item | Required information |
|—|—|
| Hosting provider | Actual production platform |
| Application services | Service names and responsibilities |
| Runtime | Node.js version |
| Startup command | Verified command per service |
| Public domain | Canonical production URL |
| API endpoint | Verified API base URL |
| Database | Engine and version |
| Storage | Provider and private storage location |
| Background jobs | Worker and scheduler configuration |
| Health checks | Actual endpoint paths |
| Release artifact | Commit hash and build identifier |
| Deployment owner | Authorized operator |

Do not publish infrastructure secrets, private endpoints or sensitive network details in public documentation.

—

## 4. Repository and Deployment Structure

The following table describes intended repository responsibilities. Confirm actual paths before relying on them operationally.

| Component | Intended responsibility |
|—|—|
| `index.html`, `pages/`, `education/`, `career/`, `account/`, `admin/`, `legal/` | Frontend pages and interfaces |
| `assets/css/`, `assets/js/`, `assets/data/`, `assets/images/`, `assets/icons/`, `assets/fonts/` | Frontend resources |
| `server.js`, `src/`, `api/` | Application startup, API, routes, middleware and services |
| `database/` | Database schema, migrations and fixtures |
| `storage/` | Runtime files, private documents and temporary files |
| `infrastructure/` | Deployment, backup, monitoring and recovery |
| `scripts/` | Validation and operational utilities |
| `tests/` | Automated test suites |
| `docs/` | Architecture, API, database, security and operations |
| `.github/workflows/` | CI, automation and approved deployment workflows |
| `Dockerfile` | Container image construction, if used |
| `docker-compose.yml` | Service orchestration, if used |
| `.env.example` | Environment-variable template |
| `.nvmrc` | Runtime version declaration |
| `package.json` | Application metadata and scripts |
| `package-lock.json` | Locked npm dependency tree |

### 4.1 Repository Safety

Production deployment must not include:

- Local `.env` files.
- Database dumps.
- Private user documents.
- Local development logs.
- Temporary files.
- Unreviewed generated artifacts.
- Unnecessary test fixtures containing personal data.
- Local credentials.
- Unapproved administrative exports.

### 4.2 Active Application Identification

Before building, establish which files are actually used by production.

Do not assume every directory is deployed or every package script is operational.

Document:

- Active entry points.
- Active route modules.
- Active frontend build directory.
- Runtime dependencies.
- Database migration directory.
- Background worker entry points.
- Static asset directories.
- Private storage directories.

—

## 5. Environment Strategy

Maintain separate environments for development, testing, staging and production.

### 5.1 Development

Used for local implementation and debugging.

Requirements:

- Synthetic or approved test data.
- Development-only credentials.
- Local or isolated services.
- No uncontrolled access to production data.

### 5.2 Testing and CI

Used for automated verification.

Requirements:

- Isolated test databases.
- Controlled fixtures.
- Repeatable test execution.
- Mocked or sandboxed external services.
- No production secrets exposed to untrusted jobs.

### 5.3 Staging

Used for production-like verification.

Requirements:

- Production-compatible configuration.
- Non-production credentials.
- Non-production data.
- Migration rehearsal.
- End-to-end testing.
- Release approval.
- Recovery rehearsal where appropriate.

### 5.4 Production

Production requires:

- Restricted credentials.
- HTTPS.
- Private storage.
- Least-privilege database access.
- Monitoring.
- Backups.
- Controlled deployment.
- Authorized operators.
- Tested recovery procedures.

### 5.5 Environment Isolation

Each environment should independently manage:

- Application configuration.
- Database credentials.
- Database instances.
- Session and authentication secrets.
- Payment credentials.
- Email credentials.
- External API credentials.
- Storage locations.
- Logging destinations.
- Monitoring configuration.
- Backup and retention policies.

Never assume development configuration is suitable for production.

—

## 6. Production Readiness Gate

Complete the following checks before the first production release.

### 6.1 Application and Runtime

- [ ] Confirm the production entry point and startup command.
- [ ] Confirm Node.js version across runtime configuration, package metadata, Docker and hosting.
- [ ] Confirm npm compatibility.
- [ ] Install dependencies from the committed lockfile.
- [ ] Confirm required runtime dependencies are production dependencies.
- [ ] Validate required environment variables at startup.
- [ ] Confirm health and readiness endpoints.
- [ ] Verify graceful shutdown.
- [ ] Confirm production build excludes secrets and test data.
- [ ] Verify gateway and API startup independently where applicable.
- [ ] Verify background workers and scheduled jobs where applicable.

### 6.2 Infrastructure

- [ ] Configure production domain and HTTPS.
- [ ] Configure trusted reverse proxy or hosting ingress.
- [ ] Restrict database and Redis access.
- [ ] Confirm storage persistence and permissions.
- [ ] Configure log rotation.
- [ ] Configure monitoring and alerting.
- [ ] Confirm restart behavior and resource limits.
- [ ] Establish database and file-storage backup procedures.
- [ ] Verify DNS and certificate renewal.
- [ ] Confirm production capacity and scaling behavior.

### 6.3 Security and Privacy

- [ ] Test authentication and session handling.
- [ ] Verify server-side authorization.
- [ ] Test administrative restrictions.
- [ ] Verify private document access.
- [ ] Verify payment webhooks where enabled.
- [ ] Review CORS and CSRF protections where applicable.
- [ ] Review security headers and rate limits.
- [ ] Confirm sensitive log redaction.
- [ ] Review dependency vulnerabilities.
- [ ] Verify security reporting procedures.
- [ ] Confirm secrets are absent from frontend bundles and public artifacts.

### 6.4 Operations

- [ ] Test migrations on staging.
- [ ] Confirm a recent successful backup.
- [ ] Test restoration.
- [ ] Identify a known-good rollback artifact.
- [ ] Run critical smoke tests.
- [ ] Confirm monitoring alerts reach a responsible operator.
- [ ] Document release authorization.
- [ ] Confirm incident ownership.
- [ ] Confirm recovery documentation is available to authorized operators.

Do not proceed when a critical security control, data recovery requirement or essential user workflow remains unverified.

—

## 7. Runtime and Configuration Management

### 7.1 Runtime Baseline

The documented project baseline is:

```text
Node.js >=22.19.0
npm >=10.9.0
ECMAScript Modules
```

The active deployment must use a runtime supported by the actual dependency tree and application.

### 7.2 Runtime Consistency

Synchronize runtime requirements across:

- Root `package.json`.
- Workspace package manifests.
- `.nvmrc`, if used.
- Docker base image.
- CI workflows.
- Hosting runtime configuration.
- Runtime validation scripts.
- Deployment documentation.

### 7.3 Startup Configuration

The actual startup command must be verified from package scripts and the hosting configuration.

Example commands:

```bash
npm start
```

For a service with a verified direct entry point:

```bash
node server.js
```

Do not assume either command is correct without checking the active application configuration.

### 7.4 Configuration Validation

Application startup should validate:

- Required variables.
- URL formats.
- Numeric limits.
- Boolean values.
- Database connection configuration.
- Authentication secrets.
- Provider credentials.
- Storage configuration.
- Runtime mode.

Critical configuration failures should prevent unsafe startup.

Error messages must not reveal secret values.

—

## 8. Secrets and Credential Management

Use `.env.example` as documentation, not as a production secrets file.

Production credentials must be configured through the hosting provider’s secret manager or another approved mechanism.

### 8.1 Protected Material

Examples include:

- Database credentials.
- JWT secrets.
- Session secrets.
- OAuth credentials.
- Payment provider keys.
- Webhook secrets.
- Cloud credentials.
- Storage access keys.
- SSH keys.
- Signing keys.
- CI/CD tokens.

### 8.2 Requirements

1. Use different credentials for each environment.
2. Apply least privilege.
3. Rotate exposed or suspected compromised credentials.
4. Never place server secrets in frontend code.
5. Never commit populated production environment files.
6. Restrict secret access.
7. Avoid logging credentials.
8. Revoke obsolete credentials.
9. Review secret access periodically.
10. Protect secret backups and recovery mechanisms.

### 8.3 Illustrative Environment Template

The following names must be reconciled with the actual application configuration.

```dotenv
NODE_ENV=production
HOST=0.0.0.0
PORT=3000

DATABASE_URL=

CORS_ORIGINS=https://medorbits.in

TRUST_PROXY=false

SESSION_SECRET=
JWT_SECRET=

JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

APP_BASE_URL=https://medorbits.in
API_BASE_URL=

REDIS_URL=

STORAGE_BUCKET=
STORAGE_ACCESS_KEY=
STORAGE_SECRET_KEY=

ERROR_REPORTING_DSN=
```

Do not commit populated production configuration.

### 8.4 Secret Exposure Response

If a credential is exposed:

1. Identify the affected credential.
2. Restrict further exposure.
3. Revoke or rotate it.
4. Review affected services and permissions.
5. Inspect available audit logs.
6. Remove it from active files.
7. Check Git history and build artifacts.
8. Review logs and backups for additional copies.
9. Document the incident.
10. Verify that the replacement credential works.

Deleting a secret from the latest commit does not revoke it or remove historical copies.

—

## 9. Source Code and Build Verification

### 9.1 Verify Repository State

Run from the repository root:

```bash
git status —short
git diff —check
git diff
```

Review staged changes:

```bash
git diff —cached —check
git diff —cached
```

Confirm no sensitive or unrelated files are included.

### 9.2 Runtime Verification

```bash
node —version
npm —version
```

Confirm both versions satisfy repository requirements.

### 9.3 Dependency Installation

```bash
npm ci
```

Use the committed lockfile for reproducible installation.

Do not run uncontrolled dependency updates during production deployment.

### 9.4 Quality Checks

Inspect `package.json` before running scripts.

Where configured:

```bash
npm run lint
npm run typecheck
npm test
```

Additional checks may include:

```bash
npm run check:runtime
npm run check:syntax
npm run check:typescript
npm run check:data
npm run check:migrations
```

Only execute scripts that actually exist.

### 9.5 Test Categories

Production candidates should receive appropriate:

- Unit testing.
- API testing.
- Integration testing.
- Database testing.
- Authorization testing.
- Security testing.
- End-to-end testing.
- Regression testing.
- Performance testing.

### 9.6 Dependency Review

Review:

- Direct dependencies.
- Transitive dependencies.
- Lockfile consistency.
- Runtime compatibility.
- Vulnerability reports.
- Breaking changes.
- License and attribution requirements.

A passing dependency installation does not establish application security.

—

## 10. Release Engineering and Artifact Management

### 10.1 Release Identity

Every production release must have a traceable identity.

Recommended information:

- Application version.
- Git commit SHA.
- Build identifier.
- Artifact digest where available.
- Build timestamp.
- Runtime version.
- Dependency lockfile revision.
- CI verification reference.

### 10.2 Build Reproducibility

Builds should use:

- A controlled runtime.
- Committed lockfiles.
- Reviewed source code.
- Defined build scripts.
- Controlled build-time environment variables.
- No production credentials in the build process.

### 10.3 Artifact Integrity

Where supported:

- Record artifact hashes.
- Verify artifact provenance.
- Restrict artifact publication.
- Protect release credentials.
- Preserve known-good release artifacts.
- Deploy the reviewed artifact rather than rebuilding from an unverified source.

### 10.4 Artifact Retention

Retain release artifacts according to operational and security requirements.

Do not retain unnecessary sensitive build outputs.

### 10.5 Release Approval

A release must not be deployed solely because a CI workflow completed.

The approved release owner must review the relevant evidence and authorize deployment.

—

## 11. Deployment Workflow

Use the following workflow for every production release.

### 11.1 Phase A - Prepare

1. Review the intended changes.
2. Confirm required CI checks.
3. Review security-sensitive modifications.
4. Update changelog and documentation.
5. Verify dependencies and lockfile.
6. Build the release artifact.
7. Review required environment changes.
8. Review database migrations.
9. Identify the commit and artifact.
10. Confirm release authorization.
11. Assign release and rollback owners.

### 11.2 Phase B - Staging

1. Deploy the candidate artifact.
2. Use non-production credentials and data.
3. Apply approved migrations.
4. Verify health and readiness.
5. Test critical workflows.
6. Review logs and resource utilization.
7. Test relevant integrations.
8. Confirm rollback compatibility.
9. Record test evidence.
10. Obtain release approval.

### 11.3 Phase C - Production Preparation

Immediately before deployment:

1. Confirm the approved release identifier.
2. Verify the latest backup.
3. Confirm the restore process.
4. Confirm the rollback artifact.
5. Review database compatibility.
6. Confirm monitoring and alerting.
7. Confirm the operator has the required permissions.
8. Confirm the maintenance or communication plan where necessary.

### 11.4 Phase D - Production Deployment

1. Deploy the approved artifact.
2. Apply migrations through the designated migration process.
3. Verify application startup.
4. Wait for readiness.
5. Run production smoke tests.
6. Monitor error rates and latency.
7. Verify database connectivity.
8. Verify storage access.
9. Verify critical external integrations.
10. Record deployment results.

### 11.5 Phase E - Closeout

1. Confirm release stability.
2. Record outstanding issues.
3. Confirm monitoring ownership.
4. Update release documentation.
5. Record the final deployment status.
6. Retain evidence.
7. Close the release only after the required checks are complete.

—

## 12. Hosting and Platform Configuration

The hosting platform must be identified and documented before deployment.

Possible platforms include managed application hosting, container hosting, virtual machines or separately hosted static frontends.

Do not assume a particular provider is active solely because configuration examples exist in the repository.

### 12.1 Required Platform Information

Document:

- Platform and service identifiers.
- Build command.
- Startup command.
- Runtime version.
- Public hostname.
- API routing.
- Health-check path.
- Environment variables.
- Database attachment.
- Storage attachment.
- Scaling configuration.
- Deployment strategy.
- Rollback procedure.

### 12.2 Reverse Proxy

Where a reverse proxy is used:

- Configure trusted proxy behavior.
- Preserve correct request scheme and host.
- Apply request-size limits.
- Configure appropriate timeouts.
- Protect internal ports.
- Ensure HTTPS termination is correct.
- Prevent spoofed forwarded headers from being trusted.

### 12.3 DNS and TLS

Verify:

- DNS records.
- Domain ownership.
- HTTPS certificates.
- Certificate renewal.
- Canonical host redirects.
- API subdomain routing where used.
- Appropriate security headers.

### 12.4 Platform Failure

Document the process for:

- Application service failure.
- Platform outage.
- Database connectivity failure.
- Storage failure.
- DNS failure.
- Certificate expiration.
- Provider integration outage.

—

## 13. Docker and Container Operations

If Docker is used, verify the actual `Dockerfile` and Compose configuration.

### 13.1 Container Security

- Use maintained base images.
- Use supported Node.js versions.
- Prefer reviewed, reproducible image references.
- Run as a non-root user.
- Keep secrets outside the image.
- Restrict published ports.
- Apply resource limits.
- Configure graceful shutdown.
- Review image contents.
- Scan images for known vulnerabilities.
- Record release image digests.

### 13.2 Container Storage

- Use appropriate persistent volumes.
- Keep private files outside public static directories.
- Verify file permissions.
- Protect volume backups.
- Avoid mounting unnecessary host paths.
- Document restoration procedures.

### 13.3 Compose Validation

If Compose is configured:

```bash
docker compose config -q
docker compose build
docker compose up -d
docker compose ps
docker compose logs —tail=200
```

These commands apply only to an actual Docker Compose deployment.

### 13.4 Health Checks

Verify:

- Container health.
- Application readiness.
- Database connectivity.
- Storage access.
- Restart behavior.
- Graceful termination.
- Resource usage.

A running container is not proof that its application is ready.

—

## 14. Database Operations and Migrations

### 14.1 Active Database Architecture

The documented architecture identifies PostgreSQL as the intended database.

The actual production engine, driver, version, migration directory and database configuration must be verified.

The previously referenced architecture uses:

- PostgreSQL.
- `pg`.
- `DATABASE_URL`.
- `database/postgresql/migrations/`.

These must be confirmed against the active repository.

If legacy MySQL artifacts exist, they must be classified and excluded from the active PostgreSQL deployment process unless a separately approved migration plan requires them.

### 14.2 Database Requirements

- Use a dedicated production database.
- Apply least-privilege credentials.
- Restrict database network access.
- Use encrypted connections where supported.
- Apply version-controlled migrations.
- Separate migrations from seed data.
- Monitor query performance.
- Monitor connection-pool utilization.
- Monitor storage capacity.
- Protect database backups.
- Avoid untracked manual schema modifications.

### 14.3 Migration Review

Before deployment:

1. Inspect migration SQL.
2. Identify affected tables and columns.
3. Review constraints and indexes.
4. Assess lock duration.
5. Assess data transformation.
6. Review application compatibility.
7. Test against staging.
8. Confirm backup and recovery.
9. Identify rollback limitations.
10. Record migration ownership.

### 14.4 Migration Execution

Migrations should be executed through a controlled migration job or authorized operator.

Prevent unsafe concurrent migration execution.

Do not run migrations automatically in every application instance unless the migration system explicitly supports coordinated execution.

### 14.5 Expand-and-Contract Strategy

For high-risk schema changes:

**Expand phase**
- Add compatible schema structures.
- Preserve existing application behavior.
- Deploy code that supports the transition.

**Migration phase**
- Backfill or transform data safely.
- Verify data consistency.

**Contract phase**
- Remove obsolete structures only after compatibility has been established.

### 14.6 Migration Recovery

A rollback may not be possible after destructive schema or data changes.

Recovery may require:

- A forward-fix migration.
- Data restoration.
- Application compatibility changes.
- Controlled service interruption.

Never blindly execute reverse migrations against production.

### 14.7 Database Integrity

Verify:

- Referential integrity.
- Unique constraints.
- Transaction behavior.
- Data consistency.
- Connection limits.
- Migration history.
- Backup recoverability.

—

## 15. Private Documents and Storage

Treat application records, identity documents, academic certificates and uploaded files as private unless an approved public-use case exists.

### 15.1 Upload Requirements

- Validate actual file content.
- Enforce size limits.
- Use file-type allowlists.
- Generate server-side filenames.
- Prevent path traversal.
- Avoid trusting client-supplied storage paths.
- Apply malware scanning where available.
- Quarantine suspicious files.
- Prevent unsafe automatic execution.

### 15.2 Storage Requirements

- Store private documents outside the public web root.
- Use private object storage where appropriate.
- Restrict storage credentials.
- Encrypt sensitive storage where appropriate.
- Apply retention rules.
- Protect backup copies.
- Avoid public directory listing.

### 15.3 Download Authorization

Every protected document retrieval must verify access.

A private directory alone does not enforce application-level ownership checks.

### 15.4 Temporary Links

Where temporary download links are used:

- Apply expiration.
- Restrict resource scope.
- Avoid permanent public access.
- Avoid exposing permanent credentials.
- Record sensitive access where appropriate.

### 15.5 Storage Recovery

Document:

- Storage provider.
- Region.
- Bucket or volume.
- Encryption configuration.
- Access policy.
- Backup frequency.
- Retention.
- Restore procedure.
- Integrity verification.

Database metadata and file storage must be restored consistently.

—

## 16. Authentication and Application Security

### 16.1 Authentication

- Enforce authentication on private endpoints.
- Use appropriate password hashing.
- Protect session material.
- Enforce token expiration.
- Support revocation where implemented.
- Apply login rate limits.
- Protect password recovery.
- Avoid account enumeration.

### 16.2 Authorization

- Verify resource ownership.
- Apply server-side role checks.
- Restrict administrative operations.
- Prevent privilege escalation.
- Protect data exports.
- Do not trust client-supplied roles or ownership identifiers.

### 16.3 Browser Security

Where applicable:

- Configure secure cookies.
- Apply CSRF protection.
- Restrict CORS origins.
- Configure Content Security Policy.
- Apply appropriate security headers.
- Use HTTPS.
- Apply contextual output encoding.

### 16.4 API Security

- Validate request bodies.
- Validate path and query parameters.
- Use parameterized database queries.
- Apply request-size limits.
- Apply rate limits.
- Return safe errors.
- Avoid exposing internal implementation details.

### 16.5 Administrative Access

- Use individual accounts.
- Apply least privilege.
- Use stronger authentication.
- Review privileged access.
- Record security-relevant administrative actions.
- Revoke obsolete access.

—

## 17. Payment and Financial Operations

Payment operations are sensitive and must be independently verified.

### 17.1 Payment Integrity

Where enabled:

- Calculate amounts server-side.
- Retrieve pricing from trusted records.
- Use integer minor currency units.
- Validate currency.
- Verify provider signatures.
- Match payments to original orders.
- Prevent duplicate processing.
- Record financial state transitions.
- Reconcile provider events.

### 17.2 Browser Callbacks

A browser callback or redirect must not independently establish payment success.

### 17.3 Webhooks

- Verify the provider signature.
- Use the required raw request body.
- Reject invalid signatures.
- Deduplicate event identifiers.
- Handle retries safely.
- Handle out-of-order events.
- Reconcile provider state.
- Protect webhook secrets.

### 17.4 Financial Reconciliation

Where payment functionality is enabled, establish a controlled process to compare:

- Internal payment orders.
- Provider transactions.
- Captures.
- Refunds.
- Subscription states.
- Failed or pending transactions.

### 17.5 Financial Incident Handling

If unauthorized or inconsistent financial activity is suspected:

1. Restrict affected access.
2. Preserve transaction evidence.
3. Review provider records.
4. Identify affected transactions.
5. Prevent duplicate processing.
6. Coordinate with the payment provider where necessary.
7. Reconcile local records.
8. Document remediation.

—

## 18. Background Workers and Scheduled Jobs

If MedOrbits uses asynchronous workers or scheduled tasks, treat them as production services.

### 18.1 Worker Responsibilities

Possible operations include:

- Email delivery.
- Document processing.
- Notification delivery.
- Application processing.
- Scheduled maintenance.
- Payment reconciliation.
- Data synchronization.
- Report generation.

Only document services actually implemented.

### 18.2 Worker Requirements

- Use controlled service credentials.
- Apply job timeouts.
- Limit retries.
- Prevent duplicate processing.
- Record failed jobs.
- Monitor queue depth.
- Protect sensitive payloads.
- Handle graceful shutdown.
- Ensure restart safety.

### 18.3 Idempotency

A retry must not unintentionally:

- Send duplicate payments.
- Activate duplicate subscriptions.
- Create duplicate applications.
- Repeat destructive operations.
- Duplicate financial records.

### 18.4 Dead-Letter Handling

Where supported, failed jobs should be isolated for review.

Reprocessing must be authorized and should not blindly repeat irreversible operations.

### 18.5 Scheduled Tasks

Scheduled tasks must:

- Have a defined owner.
- Use appropriate execution permissions.
- Avoid overlapping runs where unsafe.
- Record execution results.
- Support controlled interruption.
- Be monitored for repeated failures.

—

## 19. Monitoring and Observability

Monitoring must cover technical health and critical business workflows.

| Area | Monitor |
|—|—|
| Availability | Health failures and restart loops |
| Application | HTTP 5xx rate and latency |
| Authentication | Repeated failures and suspicious activity |
| Database | Availability, connections and slow queries |
| Storage | Capacity and failed uploads |
| Email | Delivery failures |
| Payments | Webhook failures and reconciliation mismatches |
| Queues | Backlog, retries and failed jobs |
| Backups | Backup failures and age |
| Infrastructure | CPU, memory, disk and network |
| Frontend | Client-side errors and asset failures |

### 19.1 Alerting

Every critical alert should have:

- A defined condition.
- A severity.
- An owner.
- An escalation path.
- A response procedure.
- A resolution record.

### 19.2 Health Endpoints

Where implemented, verify:

```http
GET /health/live
GET /health/ready
GET /health
```

**Liveness** indicates whether the process is running.

**Readiness** indicates whether the service is prepared to accept traffic.

The exact endpoint behavior must be verified.

### 19.3 Monitoring Security

Do not expose credentials, internal paths, sensitive records or detailed infrastructure information through public health endpoints.

### 19.4 Monitoring Limitations

A dashboard without actionable alerts and responsible ownership is insufficient.

An absence of alerts does not prove the absence of a security incident.

—

## 20. Logging and Audit Operations

### 20.1 Application Logging

Logs should be:

- Structured.
- Searchable.
- Access-controlled.
- Appropriately retained.
- Protected from unauthorized modification.
- Redacted where necessary.

### 20.2 Sensitive Information

Never log:

- Passwords.
- Access tokens.
- Refresh tokens.
- Session cookies.
- Private keys.
- Database credentials.
- Payment secrets.
- Webhook secrets.
- Complete private documents.
- Unnecessary personal information.

### 20.3 Audit Events

Where appropriate, record:

- Authentication events.
- Role changes.
- Administrative actions.
- Application status changes.
- Document access.
- Payment state changes.
- Refund operations.
- Subscription cancellation.
- Data exports.
- Account deactivation.

### 20.4 Audit Record Integrity

Audit records must be protected against unauthorized alteration or deletion.

### 20.5 Log Retention

Define:

- Retention duration.
- Access permissions.
- Rotation.
- Storage capacity.
- Sensitive-data handling.
- Secure deletion.
- Backup treatment.

Do not retain personal information in logs longer than necessary.

—

## 21. Backup and Disaster Recovery

Define recovery requirements before launch.

### 21.1 Recovery Objectives

**Recovery Point Objective (RPO):** Maximum acceptable data loss expressed as a time interval.

**Recovery Time Objective (RTO):** Target time to restore service after an incident.

Targets must be established based on business impact and actual recovery capabilities.

### 21.2 Backup Scope

Consider:

- PostgreSQL database.
- Private document storage.
- Application configuration.
- Required operational metadata.
- Approved infrastructure configuration.
- Relevant release artifacts.

Do not back up unnecessary temporary files or uncontrolled secret copies.

### 21.3 Backup Requirements

1. Monitor backup jobs.
2. Alert on backup failure.
3. Restrict backup access.
4. Encrypt backup data where appropriate.
5. Keep copies separate from the primary failure domain where feasible.
6. Protect against unauthorized deletion.
7. Test restoration.
8. Record restoration evidence.
9. Verify restored data.
10. Review retention.

### 21.4 Restoration Procedure

1. Obtain recovery authorization.
2. Identify the selected backup.
3. Confirm backup integrity.
4. Prepare an isolated recovery environment.
5. Restore the database.
6. Restore private storage.
7. Restore required configuration.
8. Validate application compatibility.
9. Test critical workflows.
10. Verify access controls.
11. Record actual recovery time.
12. Obtain approval before restoring public traffic.

### 21.5 Recovery Test Record

| Field | Description |
|—|—|
| Test date | Restoration test date |
| Environment | Recovery environment |
| Backup identifier | Source backup |
| Database restoration | Result |
| File restoration | Result |
| Application validation | Test results |
| Actual recovery time | Measured duration |
| Data recovery point | Restored data timestamp |
| Issues | Failures and corrective actions |
| Approval | Responsible operator |

A successful backup job does not prove recoverability. A tested restore is required.

—

## 22. Rollback and Recovery

### 22.1 Rollback Preparation

Before deployment, identify:

- Previous application artifact.
- Previous runtime configuration.
- Database migration state.
- Storage compatibility.
- External integration compatibility.
- Rollback authorization.
- Recovery owner.

### 22.2 Application Rollback

If a release fails:

1. Assess the impact.
2. Stop further rollout.
3. Follow the approved platform procedure.
4. Restore the previous application artifact if compatible.
5. Verify application startup.
6. Verify database connectivity.
7. Run smoke tests.
8. Monitor error rates.
9. Record the rollback.

### 22.3 Database Rollback

Do not blindly reverse destructive migrations.

If the previous application is incompatible with the current schema, consider:

- A forward-fix release.
- A compatibility patch.
- Controlled restoration.
- A separately approved recovery plan.

### 22.4 Data Restoration

Before restoring a backup, assess:

- Data loss.
- Financial consequences.
- User impact.
- Document consistency.
- Audit record continuity.
- Recovery point.

Restoration requires explicit authorization.

### 22.5 Rollback Completion

A rollback is not complete until:

- Service health is verified.
- Critical workflows work.
- Data consistency is checked.
- Monitoring is active.
- The incident is recorded.

—

## 23. Incident Response

### 23.1 Incident Categories

Examples include:

- Application outage.
- Database outage.
- Storage failure.
- Credential compromise.
- Unauthorized account access.
- Private document exposure.
- Payment processing incident.
- Malicious deployment.
- Dependency compromise.
- Data corruption.

### 23.2 Incident Lifecycle

| Phase | Action |
|—|—|
| Preparation | Maintain procedures and access controls |
| Identification | Detect and validate incidents |
| Containment | Restrict ongoing impact |
| Eradication | Remove the underlying cause |
| Recovery | Restore trusted operation |
| Verification | Confirm service integrity |
| Review | Document lessons and corrective actions |

### 23.3 Incident Documentation

Record:

- Incident identifier.
- Detection time.
- Affected services.
- Severity.
- Impact.
- Responsible owner.
- Timeline.
- Containment.
- Remediation.
- Recovery.
- Communication.
- Follow-up actions.

### 23.4 Evidence Preservation

Preserve relevant logs, audit records, deployment history and system information where practical.

Do not unnecessarily copy private user records into incident documentation.

### 23.5 Security Incidents

Follow `SECURITY.md` and the approved vulnerability-handling process.

Assess applicable legal and contractual notification obligations when personal information may be affected.

—

## 24. Capacity and Performance Management

Production capacity must be monitored and reviewed.

### 24.1 Application Capacity

Monitor:

- CPU.
- Memory.
- Process count.
- Event-loop delay where available.
- Request volume.
- Latency.
- Error rates.
- Restart frequency.

### 24.2 Database Capacity

Monitor:

- Connection pool utilization.
- Query latency.
- Lock contention.
- Storage utilization.
- Index health.
- Slow queries.
- Transaction failures.

### 24.3 Storage Capacity

Monitor:

- Total storage.
- Available storage.
- Upload volume.
- File-processing backlog.
- Temporary storage.
- Backup storage.

### 24.4 Scaling

Scaling changes must consider:

- Database connection limits.
- Session storage.
- Rate-limit storage.
- Background job concurrency.
- Shared file storage.
- Idempotency.
- Deployment compatibility.

Do not assume that adding application instances automatically improves reliability.

### 24.5 Resource Limits

Set appropriate:

- Request timeouts.
- Request-body limits.
- Upload limits.
- Worker concurrency.
- Database pool sizes.
- Memory limits.
- CPU limits.
- Queue retry limits.

Values must be determined from actual workload and infrastructure capacity.

—

## 25. Frontend, Accessibility and SEO

Before release, verify:

- [ ] Canonical domain and allowed origins are correct.
- [ ] HTTPS and certificate renewal work.
- [ ] `robots.txt` is accurate.
- [ ] `sitemap.xml` is accurate where present.
- [ ] Staging is not unintentionally indexed.
- [ ] Page titles and descriptions are appropriate.
- [ ] CSS and JavaScript load from intended paths.
- [ ] Images and fonts load correctly.
- [ ] Mobile navigation works.
- [ ] Forms provide accessible labels.
- [ ] Validation messages are understandable.
- [ ] Keyboard navigation works.
- [ ] Focus indicators are visible.
- [ ] Text and controls have appropriate contrast.
- [ ] Reduced-motion preferences are respected where applicable.
- [ ] Error and offline pages work where supported.
- [ ] Public JSON does not expose private data.
- [ ] Browser console errors have been reviewed.
- [ ] Source maps do not expose secrets or sensitive information.

Automated accessibility checks should be supplemented with manual testing.

### 25.1 Public Data Review

Public educational datasets must be checked for:

- Accuracy.
- Source attribution.
- Academic-year relevance.
- Verification date.
- Sensitive information.
- Licensing restrictions.

—

## 26. Production Smoke Tests

Run smoke tests after every release.

### 26.1 Public Pages

- [ ] Homepage loads over HTTPS.
- [ ] Navigation works.
- [ ] Footer works.
- [ ] Responsive layouts work.
- [ ] Education pages load where implemented.
- [ ] Admissions pages load where implemented.
- [ ] Career and recruitment pages load where implemented.
- [ ] Search and filters work.

### 26.2 Authentication

- [ ] Registration works where implemented.
- [ ] Login works.
- [ ] Logout works.
- [ ] Account verification works where enabled.
- [ ] Password recovery works.
- [ ] Protected endpoints enforce authentication.
- [ ] Administrative routes enforce authorization.

### 26.3 Applications and Documents

- [ ] Application forms validate input.
- [ ] Application submission works.
- [ ] Application ownership is enforced.
- [ ] Private upload works.
- [ ] Private download works.
- [ ] Unauthorized document access is denied.

### 26.4 Integrations

- [ ] Email works where enabled.
- [ ] Payment operations work where enabled.
- [ ] Webhooks are verified where enabled.
- [ ] Subscription state is consistent where enabled.
- [ ] Background jobs process correctly where enabled.

### 26.5 Operations

- [ ] Database reads and writes work.
- [ ] Health endpoints return expected results.
- [ ] Logs are available.
- [ ] Monitoring alerts work.
- [ ] No unexpected service restarts occur.
- [ ] Critical errors have been reviewed.

Do not perform destructive tests against real users or live payment transactions without an approved procedure.

### 26.6 Post-Deployment Monitoring

After deployment:

1. Monitor application errors.
2. Verify database stability.
3. Check storage access.
4. Review external-service failures.
5. Verify critical workflows.
6. Check alert delivery.
7. Review service restarts.
8. Record final deployment status.

The monitoring period must be appropriate to the release risk.

—

## 27. Change Management and Release Records

Each production release should have:

- Reviewed source changes.
- Required CI evidence.
- Commit hash.
- Build identifier.
- Database migration plan.
- Staging verification.
- Release authorization.
- Backup verification.
- Rollback artifact.
- Post-deployment smoke-test results.
- Outstanding risk assessment.

### 27.1 Emergency Changes

Emergency changes must be:

- Authorized.
- Limited to the necessary scope.
- Recorded.
- Tested as safely as circumstances permit.
- Reviewed after immediate incident containment.

Emergency status does not automatically authorize unrelated changes.

### 27.2 Release Record Template

| Field | Value |
|—|—|
| Release version | |
| Release date | |
| Commit hash | |
| Build identifier | |
| Artifact digest | |
| Environment | Production |
| Release owner | |
| Migration identifier | |
| CI verification | |
| Staging approval | |
| Backup verification | |
| Smoke-test result | |
| Rollback artifact | |
| Outstanding risks | |
| Final status | |

### 27.3 Release Status

Use clear release states:

| Status | Meaning |
|—|—|
| Prepared | Candidate identified |
| Validated | Required checks completed |
| Approved | Authorized for deployment |
| Deploying | Deployment in progress |
| Deployed | Artifact released to environment |
| Verified | Post-deployment checks completed |
| Rolled back | Previous artifact restored |
| Failed | Deployment unsuccessful |

Do not mark a release verified merely because deployment completed.

—

## 28. Operational Ownership and Access Management

Assign responsible owners for critical operational functions.

| Function | Responsibility |
|—|—|
| Application releases | Approval, deployment and rollback |
| Database | Migrations, capacity and recovery |
| Security | Vulnerability and incident handling |
| Storage | Private files and retention |
| Payments | Reconciliation and provider incidents |
| Monitoring | Alerting and escalation |
| Privacy and support | Data requests and communication |
| Infrastructure | Hosting, networking and scaling |
| Background processing | Queues and scheduled tasks |

### 28.1 Production Access

- Grant access only to authorized personnel.
- Use individual accounts where possible.
- Apply least privilege.
- Require stronger authentication for privileged access.
- Review access periodically.
- Revoke obsolete access.
- Record sensitive administrative operations.
- Protect emergency access procedures.

### 28.2 Ownership Records

Maintain an access-controlled operations record with:

- Service owner.
- Backup owner.
- Incident escalation owner.
- Release approver.
- Database operator.
- Infrastructure operator.
- Recovery authority.

Do not publish private personal contact information unnecessarily.

—

## 29. Business Continuity

### 29.1 Critical Services

Identify critical business functions, such as:

- Account authentication.
- Student application submission.
- Document access.
- Payment processing.
- Support communication.
- Essential educational information.

### 29.2 Service Dependency Review

For each critical function, identify:

- Required application service.
- Database dependency.
- Storage dependency.
- External provider.
- Recovery priority.
- Failure mode.
- Alternative process.

### 29.3 Degraded Operation

Where possible, define safe degraded behavior.

Examples may include:

- Read-only access during a controlled maintenance window.
- Temporarily disabling non-essential integrations.
- Queuing non-critical notifications.
- Displaying clear service-unavailable messages.

Never degrade by bypassing authorization, payment verification or privacy controls.

### 29.4 Continuity Testing

Recovery exercises should verify:

- Operator access.
- Recovery documentation.
- Backup availability.
- Service restoration.
- Data consistency.
- Communication procedures.

—

## 30. Production Approval and Release Gate

Use this checklist before declaring MedOrbits production-ready.

### 30.1 Application

- [ ] Production entry points are verified.
- [ ] Runtime requirements are consistent.
- [ ] Production build is reproducible.
- [ ] Required tests pass.
- [ ] Required application services start correctly.
- [ ] Critical workflows are verified.

### 30.2 Security

- [ ] Authentication is verified.
- [ ] Authorization is verified.
- [ ] Private document access is verified.
- [ ] Secrets are protected.
- [ ] CORS and security headers are reviewed.
- [ ] Rate limits are reviewed.
- [ ] Sensitive logs are redacted.
- [ ] Dependency findings are assessed.
- [ ] Administrative access is restricted.

### 30.3 Data and Recovery

- [ ] Database engine and configuration are confirmed.
- [ ] Migrations are reviewed.
- [ ] Backup has completed.
- [ ] Restoration has been tested.
- [ ] Private storage recovery is documented.
- [ ] Rollback compatibility is assessed.
- [ ] Data retention requirements are reviewed.

### 30.4 Operations

- [ ] Health checks work.
- [ ] Monitoring is active.
- [ ] Alerts reach a responsible operator.
- [ ] Resource limits are configured.
- [ ] Background processing is verified where applicable.
- [ ] Incident ownership is assigned.
- [ ] Recovery documentation is available.

### 30.5 Release

- [ ] Commit and artifact are identified.
- [ ] CI evidence is retained.
- [ ] Staging approval is recorded.
- [ ] Production deployment is authorized.
- [ ] Smoke tests pass.
- [ ] Outstanding risks are documented.
- [ ] Final release status is recorded.

### 30.6 Final Approval Rule

Do not declare production readiness until the deployed implementation has passed the required security, functional, recovery, monitoring and operational checks.

Any unresolved critical risk must have an explicit decision from the authorized release owner.

A checked box must correspond to actual verification evidence.

—

## 31. Routine Operations and Maintenance

### 31.1 Routine Review

Operational reviews should consider:

- Application errors.
- Database health.
- Storage utilization.
- Backup status.
- Dependency updates.
- Security alerts.
- Authentication anomalies.
- Failed background jobs.
- Payment reconciliation.
- Access permissions.
- Certificate validity.
- Monitoring coverage.

### 31.2 Maintenance Activities

Where applicable:

- Apply reviewed security updates.
- Review database capacity.
- Review indexes and slow queries.
- Test backup restoration.
- Review storage retention.
- Remove obsolete credentials.
- Review administrative access.
- Verify integration health.
- Update runbooks.
- Review alert thresholds.

### 31.3 Maintenance Windows

Where maintenance can affect users:

1. Assess expected impact.
2. Obtain authorization.
3. Notify relevant stakeholders where appropriate.
4. Confirm recovery readiness.
5. Execute the approved change.
6. Verify service restoration.
7. Record the result.

### 31.4 Documentation Maintenance

Keep operational documentation synchronized with the actual deployment.

Remove obsolete commands and unimplemented assumptions.

—

## 32. Troubleshooting and Operational Diagnostics

### 32.1 Application Fails to Start

Check:

- Runtime version.
- Startup command.
- Missing dependencies.
- Required environment variables.
- Database connectivity.
- Module import failures.
- Route mounting errors.
- Port conflicts.
- File permissions.

Do not expose secret values when sharing logs.

### 32.2 Database Connection Failure

Check:

- Database availability.
- Host and port configuration.
- Credentials.
- TLS configuration.
- Network restrictions.
- Connection pool limits.
- Database resource exhaustion.
- Migration state.

Avoid repeatedly restarting services without diagnosing the underlying failure.

### 32.3 Application Returns HTTP 5xx

Check:

- Application logs.
- Error classification.
- Database health.
- External integrations.
- Recent deployments.
- Resource exhaustion.
- Configuration changes.

Do not return raw internal exceptions to public users.

### 32.4 File Upload Failure

Check:

- Request size limits.
- Multipart middleware.
- File type validation.
- Storage permissions.
- Available disk or bucket capacity.
- Malware scanning.
- Database metadata operations.

Do not bypass file validation to restore upload functionality.

### 32.5 Payment Failure

Check:

- Provider status.
- Order identity.
- Payment amount.
- Currency.
- Signature verification.
- Webhook processing.
- Idempotency records.
- Internal transaction state.

Do not manually mark a payment successful without trusted provider verification and authorized reconciliation.

### 32.6 Deployment Failure

Check:

- Build artifact.
- Runtime compatibility.
- Environment configuration.
- Startup logs.
- Health checks.
- Migration results.
- Platform deployment events.

Use the approved rollback procedure when necessary.

### 32.7 Diagnostic Evidence

Retain relevant:

- Timestamp.
- Request identifier.
- Release identifier.
- Environment.
- Error code.
- Service name.
- Relevant sanitized logs.

Do not include credentials or unnecessary personal information in diagnostic reports.

—

## 33. Related Repository Documents

Where present and current, consult:

| Document | Purpose |
|—|—|
| `README.md` | Project overview and development setup |
| `CHANGELOG.md` | Release and change history |
| `CONTRIBUTING.md` | Contribution authorization and review |
| `LICENSE` | Primary software license |
| `NOTICE` | Copyright and third-party attribution |
| `SECURITY.md` | Vulnerability reporting and security policy |
| `API.md` | API contract and endpoint documentation |
| `package.json` | Runtime, dependencies and scripts |
| `package-lock.json` | Locked dependency tree |
| `.env.example` | Environment configuration template |
| `.nvmrc` | Node.js runtime declaration |
| `Dockerfile` | Container build instructions |
| `docker-compose.yml` | Container orchestration |
| Database migration documentation | Schema management |
| Backup and recovery documentation | Data protection and restoration |

The presence of a referenced document does not establish that its content is current or its requirements have been implemented.

—

## 34. Limitations and Operational Disclaimer

This document provides production deployment and operations guidance.

It is not proof of:

- A successful production deployment.
- A verified hosting configuration.
- Implemented authentication controls.
- Implemented authorization controls.
- Completed database migrations.
- Successful backup restoration.
- Active monitoring or alerting.
- Tested disaster recovery.
- Legal or regulatory compliance.
- Security certification.
- Availability or uptime guarantees.

Actual implementation, configuration, testing and operational evidence must be reviewed independently.

No production-readiness claim should be made solely on the basis of this document.

—

## 35. Document Control

| Property | Value |
|—|—|
| Project | MedOrbits Global |
| Document | `README-PRODUCTION.md` |
| Document Version | 2.0.0 |
| Project Version Reference | 3.2.2 |
| API Contract Reference | v1 |
| Runtime Baseline | Node.js >=22.19.0 |
| Package Manager | npm >=10.9.0 |
| Module System | ESM |
| Backend Framework Reference | Express 4 |
| Database Architecture Reference | PostgreSQL |
| Document Type | Production Deployment and Operations Runbook |
| Owner | MedOrbits Maintainers |
| Website | https://medorbits.in |
| Primary Software License | MIT, subject to repository verification |
| Last Updated | 2026-12-22 |
| Review Frequency | Before major releases and architecture changes |
| Operational Approval | Requires maintainer confirmation |

### Final Operational Requirement

Before using this document as the authoritative production runbook, verify it against:

1. Actual application entry points.
2. Current package scripts.
3. Runtime and deployment configuration.
4. Active database architecture.
5. Database migration tooling.
6. Authentication and authorization implementation.
7. Private document storage.
8. Payment and external integrations.
9. Background workers and scheduled jobs.
10. Health and readiness endpoints.
11. Backup and restoration procedures.
12. Production monitoring and alerting.
13. Release and rollback workflows.
14. Current repository security policies.

Remove or revise instructions that do not match the active implementation.

Do not represent proposed infrastructure, untested recovery procedures or unimplemented security controls as operational capabilities.

—

**MEDORBITS GLOBAL**

Education | Admissions | Student Services | Careers | Recruitment

**STUDY | WORK | GROW**

© 2026 MedOrbits. All rights reserved where applicable.

**END OF PRODUCTION DEPLOYMENT AND OPERATIONS GUIDE**
