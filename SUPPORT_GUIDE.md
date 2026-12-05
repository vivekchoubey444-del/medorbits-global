
# MEDORBITS — SUPPORT & TROUBLESHOOTING GUIDE

**Project:** MedOrbits  
**Version:** 3.0  
**Document:** Support Guide  
**Last updated:** 6 December 2026  
**Repository:** MedOrbits  
**Website:** https://medorbits.in

—

## 1. Purpose

This guide establishes a consistent process for installing, operating, troubleshooting, and maintaining the MedOrbits platform.

It is intended for:

- Repository maintainers
- Developers
- System administrators
- Deployment engineers
- Database administrators
- Security reviewers
- Content administrators
- Customer support personnel

The objectives are to:

1. Maintain platform availability.
2. Protect student and applicant information.
3. Prevent unauthorized repository changes.
4. Standardize troubleshooting.
5. Ensure reliable deployment and recovery.
6. Maintain auditable operational procedures.

—

## 2. Support Principles

All support and maintenance activities must follow these principles.

| Principle | Requirement |
|—|—|
| Security first | Never expose credentials or private records |
| Least privilege | Grant only the permissions required |
| Controlled execution | Do not execute unapproved scripts |
| Backups | Back up data before destructive operations |
| Traceability | Record significant operational changes |
| Validation | Validate changes before deployment |
| Recovery | Maintain a documented rollback procedure |
| Privacy | Limit access to student and applicant information |

### Default operating policy

The default repository state is read-only.

No support process should automatically:

- Install dependencies.
- Run arbitrary Python scripts.
- Execute shell scripts.
- Change database schemas.
- Modify environment variables.
- Deploy to production.
- Push changes to GitHub.
- Delete application data.
- Change user permissions.

These actions require explicit authorization and appropriate review.

—

## 3. Platform Overview

MedOrbits is intended to provide medical education and career guidance services.

Expected platform modules include:

| Module | Purpose |
|—|—|
| Authentication | Registration, login and session management |
| Student dashboard | Student profile and application tracking |
| College directory | College and institution information |
| Course directory | Medical and allied education courses |
| Admission guidance | Admission processes and eligibility |
| Application management | Student application submissions |
| Document management | Secure document uploads and access |
| Payment management | Payment processing and transaction records |
| Career support | Career guidance and job assistance |
| Recruitment | Employer and candidate services |
| Administration | Platform configuration and management |
| Notifications | Email and application status updates |
| AI assistance | Guidance and information support |

Actual module availability must be verified against the deployed application and repository implementation.

Do not assume a module is production-ready merely because its directory or interface exists.

—

## 4. System Requirements

### 4.1 Development environment

Recommended baseline:

| Component | Requirement |
|—|—|
| Node.js | 22 or newer |
| npm | 10.8.0 or newer |
| Python | 3.10 or newer for maintenance utilities |
| Git | Current supported version |
| Browser | Current Chrome, Firefox, Safari or Edge |
| Operating system | Linux, macOS or Windows |

Use the versions declared in `package.json`, lockfiles, and deployment configuration as the authoritative project requirements.

### 4.2 Verify installed versions

```bash
node —version
npm —version
python —version
git —version
```

If the required runtime is unavailable, install an approved version before continuing.

Do not upgrade production runtimes without compatibility testing.

—

## 5. Repository Installation

### 5.1 Obtain the repository

Use the authorized repository URL.

```bash
git clone YOUR_AUTHORIZED_REPOSITORY_URL
cd MedOrbits
```

Do not paste access tokens or private repository credentials into terminal screenshots, issue reports, or support messages.

### 5.2 Inspect repository status

```bash
git status —short
```

Review existing changes before running any maintenance utility.

### 5.3 Inspect package files

Confirm the existence of:

```text
package.json
package-lock.json
```

The package manifest and lockfile must agree.

### 5.4 Validate the package lock

```bash
node tools/repair-package-lock.js
```

This performs a read-only consistency check.

If regeneration is required, review the proposed operation and explicitly authorize:

```bash
node tools/repair-package-lock.js —fix
```

This operation may contact the configured npm registry and modify the lockfile. Review its backup and Git diff afterward.

### 5.5 Install dependencies

For an approved installation:

```bash
npm ci —ignore-scripts
```

This installs dependencies from the lockfile while disabling dependency lifecycle scripts.

If a dependency requires an installation script, investigate the package and its source before authorizing scripts.

Do not use `npm install` as an automatic solution for every dependency error.

—

## 6. Environment Configuration

### 6.1 Environment files

Typical environment files may include:

```text
.env
.env.example
.env.development
.env.production
```

Only approved example files should be committed.

Never commit:

- Database passwords
- JWT secrets
- Payment gateway secrets
- Email passwords
- Cloud credentials
- Private API keys
- Production access tokens

### 6.2 Example configuration

The following is an illustrative configuration. Replace placeholders using the actual variable names supported by the application.

```dotenv
NODE_ENV=development
PORT=3000

DATABASE_URL=REPLACE_WITH_APPROVED_DATABASE_URL

SESSION_SECRET=REPLACE_WITH_LONG_RANDOM_SECRET
JWT_SECRET=REPLACE_WITH_LONG_RANDOM_SECRET

RAZORPAY_KEY_ID=REPLACE_WITH_TEST_KEY_ID
RAZORPAY_KEY_SECRET=REPLACE_WITH_TEST_SECRET

EMAIL_HOST=REPLACE_WITH_SMTP_HOST
EMAIL_PORT=587
EMAIL_USER=REPLACE_WITH_EMAIL_USERNAME
EMAIL_PASSWORD=REPLACE_WITH_EMAIL_PASSWORD

AI_API_KEY=REPLACE_WITH_APPROVED_AI_KEY
AI_API_URL=REPLACE_WITH_APPROVED_API_URL
AI_MODEL=REPLACE_WITH_SUPPORTED_MODEL
```

**Important:** These names are examples, not confirmation that every variable is currently consumed by the MedOrbits application. Verify the actual configuration in the server, services, and deployment files.

### 6.3 Secret management

- Use separate credentials for development, staging, and production.
- Use a secret manager or protected deployment environment.
- Rotate credentials after suspected exposure.
- Never log full tokens or passwords.
- Avoid sharing `.env` files with support personnel.
- Do not use production credentials in development.

—

## 7. Database Support

### 7.1 Database architecture

The database adapter must be confirmed from the actual application implementation.

The repository has referenced different database technologies in earlier configurations. Do not assume that PostgreSQL, MySQL, or MongoDB is active simply because a dependency, environment variable, or schema file exists.

Before performing database operations, verify:

1. The active database driver.
2. The configured connection string.
3. The database initialization module.
4. The migration mechanism.
5. The production database provider.
6. The backup and restore procedure.

### 7.2 Database safety

Never run migrations directly against production without:

- An approved change request.
- A verified backup.
- A reviewed migration.
- A rollback or recovery plan.
- A controlled execution window.

### 7.3 Common database issues

| Symptom | Possible cause | Recommended action |
|—|—|—|
| Connection refused | Database unavailable | Check provider status and connection settings |
| Authentication failed | Invalid credentials | Verify secret configuration |
| Database not found | Incorrect database name | Confirm configured database |
| Migration failure | Schema mismatch | Inspect migration logs |
| Timeout | Network or query issue | Check connectivity and query performance |
| Duplicate records | Missing uniqueness constraints | Review data model and constraints |

Never resolve a database problem by deleting production tables or resetting the database without explicit authorization.

—

## 8. Authentication and Account Support

### 8.1 Registration problems

Check:

- Required fields are supplied.
- Email format is valid.
- Account does not already exist.
- Password requirements are met.
- Registration endpoint is available.
- Database connection is healthy.

### 8.2 Login problems

Check:

- Correct email or username.
- Correct password.
- Account status.
- Authentication endpoint response.
- Token expiration.
- Session and cookie configuration.
- Browser cookie restrictions.

### 8.3 Password recovery

Password recovery must use a secure, time-limited process.

Requirements:

- Do not reveal whether an email address is registered.
- Use short-lived reset tokens.
- Store reset tokens securely.
- Invalidate tokens after successful use.
- Rate-limit recovery requests.
- Never request a user’s existing password.

### 8.4 Account security

Support personnel must not:

- Ask users to share passwords.
- Request OTPs.
- Ask users to share authentication cookies.
- Reuse another person’s session.
- Disable authentication protections to solve a login issue.

—

## 9. Payment Support

MedOrbits may use Razorpay or another authorized payment provider.

Payment processing must be verified against the active integration.

### 9.1 Payment failure checklist

Check:

1. Payment provider status.
2. Merchant configuration.
3. API key environment.
4. Order creation response.
5. Payment callback or webhook.
6. Signature verification.
7. Transaction record.
8. Refund status, where applicable.

### 9.2 Payment security

- Never store raw card details.
- Never expose payment secrets in frontend code.
- Verify payment signatures on the server.
- Verify webhook authenticity.
- Prevent duplicate payment processing.
- Use idempotency controls where supported.
- Maintain transaction audit records.

### 9.3 Payment status definitions

| Status | Meaning |
|—|—|
| Created | Payment order generated |
| Pending | Payment outcome not confirmed |
| Authorized | Payment authorization received |
| Captured | Payment successfully captured |
| Failed | Payment unsuccessful |
| Refunded | Refund processed |
| Partially refunded | Partial amount refunded |

Do not mark an application as paid based solely on a frontend success message.

Use verified server-side transaction records.

—

## 10. Document Management Support

The platform may handle:

- Academic certificates
- Identity documents
- Admission documents
- Application forms
- Supporting PDFs
- Payment receipts

### 10.1 Upload validation

Validate:

- File extension.
- Actual file content and MIME type.
- File size.
- File signature.
- Malware scanning status.
- User authorization.
- Storage destination.

### 10.2 Storage security

Documents should:

- Be stored outside publicly served directories.
- Use non-predictable storage identifiers.
- Require authenticated access.
- Enforce ownership and role-based permissions.
- Be protected against path traversal.
- Have retention and deletion policies.

Never expose student documents through predictable public URLs.

### 10.3 Document access problems

Check:

- User authentication.
- Document ownership.
- Application permissions.
- Storage service availability.
- File metadata.
- Access-control rules.
- Signed URL expiration, if used.

—

## 11. Website and API Troubleshooting

### 11.1 Website unavailable

Check:

1. Hosting provider status.
2. Deployment status.
3. Application process.
4. DNS configuration.
5. TLS certificate.
6. Server logs.
7. Health endpoint.

Do not repeatedly restart production services without identifying the failure.

### 11.2 HTTP status codes

| Code | Meaning | Investigation |
|—|—|—|
| 200 | Successful request | No action normally required |
| 201 | Resource created | Verify returned resource |
| 400 | Invalid request | Inspect validation response |
| 401 | Unauthorized | Verify authentication |
| 403 | Forbidden | Verify permissions |
| 404 | Resource not found | Check route and resource |
| 409 | Conflict | Check duplicate or conflicting operation |
| 422 | Validation failure | Review submitted fields |
| 429 | Rate limited | Check request frequency |
| 500 | Internal server error | Inspect server logs |
| 502 | Bad gateway | Check upstream service |
| 503 | Service unavailable | Check availability and dependencies |
| 504 | Gateway timeout | Investigate upstream latency |

### 11.3 API troubleshooting

For an API issue, collect:

- Endpoint path.
- HTTP method.
- Response status.
- Timestamp and timezone.
- Request correlation ID, if available.
- Sanitized response body.
- Relevant server log entries.

Do not share:

- Authorization headers.
- Cookies.
- API keys.
- Passwords.
- Full student records.
- Unredacted personal documents.

—

## 12. Common Development Errors

### 12.1 Missing package

Example:

```text
Error [ERR_MODULE_NOT_FOUND]
```

Actions:

1. Confirm the package is declared in `package.json`.
2. Confirm the lockfile contains the dependency.
3. Check whether the import name is correct.
4. Check the installed dependency tree.
5. Reinstall dependencies only after authorization.

### 12.2 Express route callback error

Example:

```text
Route.get() requires a callback function
```

Investigate:

- Controller export.
- Controller import.
- Named versus default exports.
- Route handler spelling.
- Circular imports.
- Middleware return values.

Do not solve this by removing authentication or validation middleware.

### 12.3 Path-to-regexp error

Example:

```text
Missing parameter name
```

Investigate wildcard route syntax and compatibility between Express and its router dependencies.

Review the actual route definition before changing it.

### 12.4 ESM import error

Example:

```text
Cannot use import statement outside a module
```

Check:

- `package.json` module type.
- File extension.
- Import/export syntax.
- Runtime version.
- Whether CommonJS and ESM modules are being mixed.

### 12.5 Port already in use

Example:

```text
EADDRINUSE
```

Check whether another application instance is using the configured port.

Do not terminate unrelated processes without identifying them.

—

## 13. Repository Maintenance

### 13.1 Before changing files

1. Review the current Git status.
2. Confirm the target file.
3. Inspect the current implementation.
4. Review the proposed replacement.
5. Confirm whether the change is reversible.
6. Back up important files.
7. Record the change.

### 13.2 Repository audit

Run the approved audit utility:

```bash
python tools/repair_repository.py
```

This utility is designed for read-only inspection by default.

### 13.3 JSON formatting repair

Preview:

```bash
python tools/repair_repository.py \
  —fix-json config/settings.json \
  —dry-run
```

Apply only after reviewing the preview:

```bash
python tools/repair_repository.py \
  —fix-json config/settings.json \
  —apply
```

The utility does not repair invalid JSON syntax automatically.

### 13.4 Git review

```bash
git status —short
git diff —check
git diff
```

Do not commit generated reports, backups, or temporary files unless they are intentionally part of the change.

—

## 14. Security Incident Response

Treat the following as potential security incidents:

- Exposed API key.
- Unauthorized account access.
- Unexpected administrator account.
- Suspicious payment activity.
- Unauthorized document access.
- Malware detection.
- Unexpected source-code modification.
- Database exposure.
- Abnormal authentication traffic.

### 14.1 Immediate actions

1. Record the incident time.
2. Preserve relevant logs.
3. Restrict affected access where authorized.
4. Rotate exposed credentials.
5. Notify the responsible administrator.
6. Identify affected services and records.
7. Preserve evidence for investigation.
8. Follow applicable legal and regulatory obligations.

Do not delete evidence or conceal incidents.

### 14.2 Credential exposure

If a secret is exposed:

- Revoke or rotate it immediately.
- Check access logs.
- Review recent deployments.
- Remove the secret from active configuration.
- Assess Git history exposure.
- Review affected integrations.

Deleting a secret from the latest file does not remove it from Git history.

—

## 15. Backup and Recovery

### 15.1 Backup requirements

Maintain backups for:

- Application database.
- Uploaded documents.
- Critical configuration.
- Deployment configuration.
- Required repository assets.

Backups must be protected with access controls and encryption appropriate to their contents.

### 15.2 Recovery process

1. Identify the failure.
2. Select a verified backup.
3. Confirm backup integrity.
4. Confirm the target environment.
5. Obtain recovery authorization.
6. Restore using the approved procedure.
7. Verify application functionality.
8. Record the recovery operation.

### 15.3 Recovery restrictions

Never:

- Restore a production database into an unprotected development environment.
- Overwrite a healthy database without authorization.
- Delete newer records to force a rollback.
- Assume a backup is valid without testing it.

—

## 16. Deployment Support

The deployment environment must be verified against the actual deployment configuration.

For a Render deployment, review:

- Service health.
- Build logs.
- Start command.
- Node.js runtime.
- Environment variables.
- Database connectivity.
- Health-check configuration.
- Deployment commit.
- Rollback availability.

### Deployment checklist

Before production deployment:

- [ ] Changes reviewed.
- [ ] Dependencies reviewed.
- [ ] Lockfile consistent.
- [ ] Tests passed.
- [ ] Security checks completed.
- [ ] Environment variables verified.
- [ ] Database backup verified.
- [ ] Migrations reviewed.
- [ ] Health endpoint checked.
- [ ] Rollback procedure available.
- [ ] Deployment approved.

Do not deploy directly from an unreviewed working copy.

—

## 17. Monitoring and Logging

Monitor:

- Application uptime.
- API error rate.
- Response latency.
- Database availability.
- Payment failures.
- Authentication failures.
- Upload failures.
- Background job failures.
- Disk and memory utilization.

### Logging requirements

Logs should contain enough information to investigate errors without exposing sensitive data.

Avoid logging:

- Passwords.
- OTPs.
- Authentication tokens.
- Payment secrets.
- Full identity documents.
- Unnecessary personal information.

Use request IDs or correlation IDs to connect related events.

—

## 18. Student and Customer Support

### 18.1 Admission guidance enquiries

For admission-related support, collect only the information needed to answer the enquiry.

Possible details:

- Course.
- Entrance examination.
- Academic year.
- State or counselling authority.
- Relevant application status.
- Official notice or document reference.

Admission eligibility, counselling schedules, fees, cutoffs, and seat availability must be verified against current official sources.

Do not guarantee admission, seat allocation, scholarships, or employment.

### 18.2 Application status enquiries

Verify the user’s identity and application access permissions before disclosing application details.

Use the application’s recorded status rather than an informal assumption.

### 18.3 Refund enquiries

Check:

- Transaction reference.
- Payment status.
- Refund request.
- Provider response.
- Applicable refund policy.

Do not promise a refund date without confirmation from the payment provider or responsible administrator.

—

## 19. Support Request Template

Use this template when reporting a technical problem.

### Issue information

```text
Project: MedOrbits

Issue title:

Environment:
[ ] Local
[ ] Staging
[ ] Production

Affected module:

Date and time:

Timezone:

Steps to reproduce:

Expected behaviour:

Actual behaviour:

HTTP status / error message:

Relevant sanitized logs:

Recent code or configuration changes:

Business impact:

Urgency:
[ ] Low
[ ] Medium
[ ] High
[ ] Critical
```

### Privacy reminder

Remove passwords, API keys, tokens, payment credentials, personal identity numbers, and private student information before sharing logs or screenshots.

—

## 20. Incident Priority

| Priority | Description | Response |
|—|—|—|
| P0 — Critical | Security breach, major data exposure, platform-wide outage | Immediate escalation |
| P1 — High | Major service unavailable or payment processing disrupted | Urgent investigation |
| P2 — Medium | Important module malfunction with workaround | Scheduled investigation |
| P3 — Low | Cosmetic issue or minor defect | Normal maintenance queue |

These are internal severity categories, not guaranteed response-time commitments.

—

## 21. Support Escalation

Escalate issues to the responsible owner.

| Issue | Responsible team |
|—|—|
| Website unavailable | Infrastructure / DevOps |
| API failure | Backend development |
| UI issue | Frontend development |
| Database failure | Database administrator |
| Payment issue | Payment operations |
| Login issue | Authentication maintainer |
| Document access issue | Security / Backend |
| Security incident | Security administrator |
| Admission information | Admissions content team |
| Student application | Application support |

Do not invent escalation contacts. Maintain verified contact details in the organization’s internal support directory.

—

## 22. Working Copy on iOS

For repository maintenance using Working Copy:

1. Open the correct repository.
2. Confirm the current branch.
3. Open the intended file.
4. Review the complete replacement code.
5. Replace the file contents.
6. Save the file.
7. Review the Git diff.
8. Check for accidental deletions.
9. Commit only after review.
10. Push only when explicitly authorized.

Working Copy is suitable for editing and Git review, but many repository maintenance scripts require a Python or Node.js runtime in a separate execution environment.

Do not assume that a script can run inside the Working Copy editor.

—

## 23. Operational Change Record

Record important changes using this format:

```text
Change ID:

Date:

Requested by:

Approved by:

Affected files:

Affected modules:

Reason for change:

Backup location:

Validation performed:

Result:

Rollback plan:

Final status:
```

Never record actual passwords, API keys, or other secrets in change records.

—

## 24. Maintenance Schedule

Suggested operational cadence:

| Frequency | Activity |
|—|—|
| Daily | Check service availability and critical errors |
| Weekly | Review deployment and application logs |
| Weekly | Review dependency and security alerts |
| Monthly | Review access permissions |
| Monthly | Verify backup integrity |
| Monthly | Review payment reconciliation |
| Quarterly | Test recovery procedures |
| Quarterly | Review security controls |
| Before release | Run approved validation and regression tests |

Adjust the cadence according to actual service criticality and operational requirements.

—

## 25. Important Restrictions

The support guide does not authorize:

- Production deployment.
- Database migration.
- Destructive database operations.
- Arbitrary script execution.
- Dependency installation.
- Automatic source-code rewriting.
- Secret disclosure.
- Unapproved Git pushes.
- Unauthorized access to student records.

All such actions remain subject to the repository’s execution policy and the responsible administrator’s approval.

—

## 26. Official References

Use official documentation for technical and regulatory verification.

- Node.js: https://nodejs.org/docs/
- npm: https://docs.npmjs.com/
- Express: https://expressjs.com/
- MongoDB: https://www.mongodb.com/docs/
- PostgreSQL: https://www.postgresql.org/docs/
- MySQL: https://dev.mysql.com/doc/
- Razorpay: https://razorpay.com/docs/
- Render: https://render.com/docs
- GitHub: https://docs.github.com/
- OWASP: https://owasp.org/

Use only the documentation relevant to the actual technology deployed by MedOrbits.

—

## 27. Final Support Policy

MedOrbits support and maintenance must remain:

- Secure.
- Auditable.
- Reversible where possible.
- Privacy-conscious.
- Explicitly authorized.
- Tested before production release.

**The governing rule is simple: identify the problem, verify the evidence, review the proposed change, obtain authorization, apply the smallest safe correction, and validate the result.**
