# MedOrbits Global — Security and System Troubleshooting Guide

**Document:** `docs/security/troubleshooting.md`  
**Project:** MedOrbits Global  
**Version:** 1.0.0  
**Classification:** Internal Technical Documentation  
**Status:** Operational reference — implementation verification required  
**Owner:** Platform / Security Operations Team

—

## 1. Purpose

This document provides a systematic approach to diagnosing and resolving common technical and security-related problems affecting MedOrbits Global.

It covers:

- Application startup failures.
- API and routing errors.
- Authentication and authorization problems.
- Database connectivity.
- File uploads and downloads.
- Frontend and browser issues.
- Environment configuration.
- Dependency and build failures.
- Deployment and infrastructure problems.
- Security alerts.
- Backup and recovery issues.

The purpose is to reduce troubleshooting time while protecting application data, user accounts, and production infrastructure.

**Important:** Troubleshooting procedures must be adapted to the actual deployment environment. Commands and examples are illustrative unless verified against the deployed application.

## 2. Troubleshooting Principles

Follow these principles before changing application code or infrastructure:

1. Identify the affected component.
2. Reproduce the problem when safe.
3. Capture the exact error message.
4. Check relevant logs.
5. Identify recent code or configuration changes.
6. Determine whether the issue affects development, staging, or production.
7. Check dependencies and external services.
8. Apply the smallest safe correction.
9. Verify the result.
10. Document the root cause and resolution.

### 2.1 Production Safety

Never troubleshoot production by:

- Deleting production records without authorization.
- Disabling authentication or authorization.
- Publishing environment secrets.
- Exposing private applicant documents.
- Running destructive database commands without a verified recovery plan.
- Disabling security middleware as a permanent workaround.
- Deploying unreviewed code directly to production.

## 3. Troubleshooting Workflow

```mermaid
flowchart TD
    A[“Problem Reported”] —> B[“Identify Affected Component”]
    B —> C[“Collect Error and Logs”]
    C —> D[“Check Recent Changes”]
    D —> E[“Identify Root Cause”]
    E —> F{“Security or Data Risk?”}
    F —>|Yes| G[“Contain and Escalate”]
    F —>|No| H[“Apply Safe Correction”]
    G —> I[“Investigate and Recover”]
    H —> J[“Run Validation Tests”]
    I —> J
    J —> K{“Issue Resolved?”}
    K —>|No| E
    K —>|Yes| L[“Document Resolution”]
```

## 4. Severity Classification

| Severity | Meaning | Response |
|—|—|—|
| Critical | Production outage, data compromise, active security threat | Immediate escalation |
| High | Major functionality unavailable or privileged access affected | Prioritized investigation |
| Medium | Limited functionality or isolated service failure | Scheduled technical resolution |
| Low | Cosmetic, documentation, or minor usability issue | Normal maintenance |

Any suspected compromise of credentials, private documents, or production data must be handled using the incident response process.

Reference: `docs/security/incident-response.md`.

## 5. Application Startup Problems

### 5.1 Application Does Not Start

**Possible symptoms:**

- Server exits immediately.
- Port binding fails.
- Module cannot be found.
- Syntax error appears.
- Environment variables are missing.

**Diagnostic commands:**

```bash
node —version
npm —version
npm install
npm run
```

Run the appropriate project-defined startup command after checking `package.json`.

**Investigation:**

1. Read the complete startup error.
2. Verify the Node.js version.
3. Check `package.json`.
4. Check the entry-point file.
5. Verify installed dependencies.
6. Inspect recent changes.
7. Confirm required environment variables exist.

**Common causes:**

- Incorrect entry-point path.
- Missing dependency.
- Invalid JavaScript syntax.
- Incorrect module configuration.
- Unsupported Node.js version.
- Missing environment variable.

Do not create placeholder credentials to make startup succeed.

### 5.2 Module Not Found

Example:

```text
Error: Cannot find module ‘example-package’
```

Check:

```bash
npm ls example-package
```

If the dependency is missing, verify that it is declared in the correct dependency section before installing it.

For a clean dependency installation:

```bash
npm ci
```

Use `npm ci` when a valid `package-lock.json` exists and matches `package.json`.

### 5.3 ES Module and CommonJS Errors

Common symptoms:

```text
require is not defined in ES module scope
```

```text
Cannot use import statement outside a module
```

Check:

- `package.json` `type` field.
- File extensions (`.js`, `.cjs`, `.mjs`).
- Import and export syntax.
- Runtime configuration.
- Module compatibility of dependencies.

Do not mix module systems without a deliberate compatibility strategy.

## 6. Express and API Routing Errors

### 6.1 Missing Route Parameter Name

Example:

```text
PathError [TypeError]: Missing parameter name
```

**Possible cause:**

An invalid wildcard route pattern or a route declaration incompatible with the installed `path-to-regexp` version.

Review route definitions and compare them with the installed Express and routing-library versions.

For Express 5, a wildcard route may require a named wildcard parameter.

Example:

```js
app.get(‘/*splat’, handler);
```

For matching the root path as well, use an appropriate optional wildcard syntax supported by the installed version.

Do not blindly replace all route patterns without reviewing their intended behavior.

### 6.2 Route Callback Is Undefined

Example:

```text
Route.get() requires a callback function
but got a [object Undefined]
```

**Possible causes:**

- Incorrect controller import.
- Incorrect exported function name.
- Misspelled handler.
- Circular dependency.
- Incorrect destructuring.
- Incorrect route module export.

Check the route:

```js
const controller = require(‘../controllers/example.controller’);

console.log(typeof controller.list);

router.get(‘/‘, controller.list);
```

Expected output:

```text
function
```

Check the controller export:

```js
module.exports = {
  list,
};
```

Verify that every registered route handler is a function before mounting the router.

### 6.3 Route Callback Is an Object

Example:

```text
Route.get() requires a callback function
but got a [object Object]
```

Check whether the controller exports an object instead of the expected function.

Incorrect:

```js
router.get(‘/‘, controller);
```

Expected:

```js
router.get(‘/‘, controller.list);
```

The correct solution depends on the actual controller export structure.

### 6.4 API Returns 404

Check:

- API base path.
- Router mounting.
- HTTP method.
- Route registration order.
- URL spelling.
- Deployment rewrite rules.
- Frontend API base URL.

Example:

```js
app.use(‘/api/users’, userRouter);
```

The actual route path depends on both the mount path and the router’s internal path.

Do not create duplicate routes to hide an incorrect base URL.

### 6.5 API Returns 405

A 405 response indicates that the resource does not support the requested HTTP method.

Verify:

- Supported methods.
- Frontend request method.
- Route declarations.
- CORS preflight handling.
- `Allow` response header.

### 6.6 API Returns 500

Investigate:

1. Application error logs.
2. Controller execution.
3. Service dependencies.
4. Repository operations.
5. Database connectivity.
6. External provider responses.
7. Unhandled promise rejections.

Return a safe error response to clients. Do not expose stack traces, SQL statements, credentials, or internal filesystem paths in production responses.

## 7. Database Troubleshooting

### 7.1 Database Connection Failure

Possible symptoms:

```text
ECONNREFUSED
```

```text
Access denied for user
```

```text
Connection timed out
```

Check:

- Database service availability.
- Hostname and port.
- Database name.
- Username and password.
- Network access rules.
- TLS requirements.
- Connection pool settings.
- Environment variable names.

Do not assume the production database engine. Verify whether the deployment uses MySQL, PostgreSQL, or another supported database.

### 7.2 Database Authentication Failure

Verify that:

- Credentials are correct.
- The account exists.
- The account has the required privileges.
- The password has not expired or been rotated.
- The application uses the expected environment.

Do not print database passwords in logs.

### 7.3 Database Migration Failure

Possible causes:

- Migration order is incorrect.
- Existing schema differs from expectations.
- Duplicate columns or indexes.
- Invalid SQL.
- Missing permissions.
- Incompatible database engine version.

Recommended procedure:

1. Stop further migration attempts.
2. Inspect the failed migration.
3. Check the actual database schema.
4. Verify the latest backup.
5. Reproduce the migration in a non-production environment.
6. Prepare a reviewed correction.
7. Execute through the approved migration process.
8. Validate affected tables and application workflows.

Never assume that rerunning a failed migration is safe.

### 7.4 Slow Database Queries

Check:

- Query execution time.
- Missing indexes.
- Excessive joins.
- Large result sets.
- N+1 query patterns.
- Connection pool saturation.
- Lock contention.
- Database resource limits.

Use database-native query analysis tools before changing indexes or query structure.

## 8. Authentication and Authorization

### 8.1 Login Failure

Possible causes:

- Incorrect credentials.
- Account disabled.
- Invalid password hash.
- Session configuration problem.
- Expired token.
- Authentication service unavailable.
- Cookie or browser configuration issue.

Check authentication logs without recording passwords or raw tokens.

### 8.2 Session Expires Unexpectedly

Verify:

- Session lifetime.
- Cookie expiration.
- Secure cookie configuration.
- SameSite policy.
- HTTPS deployment.
- Session storage availability.
- Session secret consistency across instances.

If a session signing secret is compromised, rotate it using the approved security procedure.

### 8.3 401 Unauthorized

Check:

- Whether authentication credentials were supplied.
- Token validity and expiration.
- Authorization header format.
- Session validity.
- Authentication middleware.
- API endpoint requirements.

### 8.4 403 Forbidden

A 403 generally indicates that the request was understood but access was not permitted.

Check:

- User role.
- Resource ownership.
- Permission configuration.
- Administrative access rules.
- Record-level authorization.
- Policy middleware.

Do not resolve a 403 by disabling authorization middleware.

### 8.5 Privilege Escalation or Suspicious Account Activity

Treat suspected unauthorized privilege changes as a security incident.

Reference: `docs/security/incident-response.md`.

## 9. File Upload and Download Problems

### 9.1 Upload Fails

Possible causes:

- File exceeds configured size limit.
- Unsupported MIME type.
- Invalid file extension.
- Storage unavailable.
- Permission failure.
- Reverse-proxy request-size limit.
- Multipart parsing failure.

Check:

- Upload middleware.
- Maximum file size.
- Allowed file types.
- Storage permissions.
- Available disk space.
- Reverse-proxy limits.
- File validation results.

### 9.2 Download Returns 404

Verify:

- File identifier.
- Database metadata.
- Storage object existence.
- Correct storage path.
- Access-control checks.
- Download route.
- Expired signed URL.

Do not expose private storage paths as a workaround.

### 9.3 File Is Uploaded but Cannot Be Retrieved

Check:

1. Whether storage completed successfully.
2. Whether metadata was saved.
3. Whether the file identifier matches.
4. Whether the storage provider is available.
5. Whether access permissions are correct.
6. Whether the file is quarantined or unavailable.

### 9.4 Suspicious File Upload

If malware or unauthorized content is suspected:

- Quarantine the affected file.
- Restrict access.
- Preserve relevant metadata.
- Record the incident.
- Scan using approved security tools.
- Do not execute or preview the suspicious file on production infrastructure.

## 10. Frontend Troubleshooting

### 10.1 Blank Page

Check:

- Browser console.
- Network requests.
- JavaScript exceptions.
- Build output.
- Asset paths.
- HTML entry point.
- Frontend environment variables.
- API availability.

### 10.2 API Requests Fail from Browser

Possible causes:

- Incorrect API URL.
- CORS configuration.
- Mixed HTTP and HTTPS content.
- Authentication cookies not sent.
- Preflight request failure.
- Network or DNS issue.

Check the browser Network panel and server logs.

Do not use unrestricted wildcard CORS as a permanent solution for authenticated APIs.

### 10.3 CSS or Images Do Not Load

Verify:

- File existence.
- Correct relative paths.
- Case-sensitive filenames.
- Build asset configuration.
- Static file routing.
- CDN or cache behavior.

### 10.4 Mobile Navigation Does Not Work

Check:

- JavaScript loading.
- Menu toggle selector.
- Navigation selector.
- `aria-expanded` updates.
- CSS responsive breakpoints.
- Event listener errors.

For the Study in India section, verify that the selectors in the page match:

```text
.menu-toggle
.nav-links
[data-year]
[data-filter-search]
[data-search-item]
[data-search-status]
```

## 11. Environment Configuration

### 11.1 Missing Environment Variables

Check the relevant environment template and application configuration.

Potential variables include:

```text
NODE_ENV
PORT
DATABASE_URL
SESSION_SECRET
API_KEY
```

These are illustrative names. Confirm the actual variables used by the project before configuring deployment.

### 11.2 Environment Variables Not Updating

Possible causes:

- Incorrect deployment environment.
- Variable configured in the wrong service.
- Application not restarted.
- Secret rotation not completed.
- Configuration loaded before environment initialization.

After changing a production secret, verify dependent services and restart or redeploy according to the approved procedure.

### 11.3 Secret Accidentally Committed

1. Revoke or rotate the exposed secret.
2. Identify affected services.
3. Review repository access history.
4. Inspect build and deployment logs.
5. Remove the secret from source history where appropriate.
6. Add secret-scanning controls.
7. Record the incident if exposure may have occurred.

Deleting the visible secret from the latest commit does not make the credential safe again.

## 12. Dependency and Build Problems

### 12.1 Dependency Installation Failure

Check:

```bash
node —version
npm —version
npm ls
```

Review:

- `package.json`.
- `package-lock.json`.
- Node.js compatibility.
- Registry availability.
- Package version conflicts.
- Network and proxy configuration.

### 12.2 Build Failure

Run the project’s actual build script:

```bash
npm run build
```

Check:

- TypeScript errors.
- JavaScript syntax errors.
- Missing modules.
- Invalid import paths.
- Asset references.
- Environment-dependent build configuration.

### 12.3 Dependency Vulnerabilities

Run:

```bash
npm audit
```

Review the affected package, vulnerability severity, exploitability, and available patched versions.

Avoid running:

```bash
npm audit fix —force
```

without reviewing the dependency changes and potential breaking upgrades.

### 12.4 TypeScript Errors

Check:

- `tsconfig.json`.
- Import paths.
- Module resolution.
- Type declarations.
- Package type definitions.
- Runtime versus compile-time assumptions.

A successful TypeScript compilation does not prove that the runtime API or deployment configuration is correct.

## 13. Deployment Troubleshooting

### 13.1 Deployment Fails

Check:

- Build command.
- Start command.
- Runtime version.
- Dependency installation.
- Environment variables.
- Application entry point.
- Hosting provider logs.
- Health-check configuration.

### 13.2 Application Deploys but Returns 502

Possible causes:

- Application process exited.
- Port binding is incorrect.
- Reverse proxy cannot reach the service.
- Startup timeout.
- Upstream service failure.
- Health-check failure.

Verify that the application listens on the port supplied by the hosting environment where required.

### 13.3 Application Deploys but Returns 503

Possible causes:

- Service unavailable.
- Instance not ready.
- Database unavailable.
- Health check failing.
- Application overloaded.
- Hosting platform maintenance.

Review the hosting provider’s status and service logs.

### 13.4 Application Works Locally but Fails in Production

Compare:

- Node.js versions.
- Environment variables.
- Build process.
- Operating system.
- File permissions.
- Case-sensitive paths.
- Database schema.
- Network restrictions.
- Dependency lockfile.

Do not copy local production credentials into development to reproduce an issue.

## 14. Security Troubleshooting

### 14.1 Suspicious API Requests

Check:

- Request frequency.
- Authentication failures.
- Repeated invalid identifiers.
- Unexpected HTTP methods.
- Unusual request patterns.
- Access to restricted endpoints.

Apply approved rate limiting and access restrictions.

### 14.2 Unexpected Administrative Access

Immediately:

1. Verify the administrative account.
2. Review recent login events.
3. Revoke suspicious sessions.
4. Restrict compromised credentials.
5. Review administrative actions.
6. Escalate to the security owner.

### 14.3 Unexpected Public Access to Private Data

Treat as a high-priority security incident.

- Restrict the affected resource.
- Preserve access logs.
- Determine the scope.
- Identify affected records.
- Review authorization controls.
- Complete the privacy impact assessment.

### 14.4 Unexpected Changes to Production Data

- Restrict suspicious access.
- Preserve database logs.
- Identify affected records.
- Stop unsafe automated processes.
- Check recent deployments.
- Verify available recovery points.
- Escalate to the incident commander.

### 14.5 Malware or Ransomware Indicators

- Isolate affected systems where appropriate.
- Restrict compromised credentials.
- Preserve evidence.
- Protect unaffected backup copies.
- Avoid restoring unverified backups.
- Activate the incident response plan.

## 15. Backup and Recovery Troubleshooting

### 15.1 Backup Job Fails

Check:

- Storage availability.
- Database permissions.
- Backup credentials.
- Storage capacity.
- Network connectivity.
- Encryption configuration.
- Backup schedule.
- Provider error messages.

### 15.2 Backup Exists but Cannot Be Restored

Possible causes:

- Corrupted archive.
- Incompatible database version.
- Missing recovery logs.
- Incorrect encryption key.
- Incomplete backup.
- Incorrect restoration procedure.

Test restoration in an isolated environment and preserve the original backup.

### 15.3 Restored Database Does Not Match Documents

Check:

- Backup timestamps.
- Document metadata.
- Storage versioning.
- File identifiers.
- Upload transaction history.
- Missing or duplicated files.

Database and document restoration must be coordinated.

Reference: `docs/security/backup-recovery.md`.

## 16. Logging and Diagnostics

### 16.1 Required Diagnostic Information

Where appropriate, diagnostic logs should contain:

- Timestamp.
- Request ID.
- Service or component name.
- Error code.
- HTTP status.
- Relevant operation.
- Environment.
- Safe error message.

### 16.2 Information That Must Not Be Logged

Never log:

- Plaintext passwords.
- Session tokens.
- API secrets.
- Database passwords.
- Private encryption keys.
- Full payment credentials.
- Unnecessary identity-document contents.
- Unnecessary personal information.

### 16.3 Log Investigation

Use request IDs and timestamps to correlate events across application services.

Ensure timestamps use a consistent timezone or include timezone information.

Do not assume that the absence of an error log proves that an operation succeeded.

## 17. Diagnostic Command Reference

Run commands only in the appropriate environment and after reviewing their impact.

### Runtime

```bash
node —version
npm —version
```

### Dependencies

```bash
npm ls
npm audit
```

### Available Scripts

```bash
npm run
```

### Tests

```bash
npm test
```

Only use the test command if it exists in the project’s `package.json`.

### Build

```bash
npm run build
```

Only use the build command if configured.

### Git Status

```bash
git status —short
git log -5 —oneline
```

### Environment Variable Names

Inspect configuration files and templates rather than printing live environment values.

Do not run commands that expose secrets in terminal logs or shared screenshots.

## 18. Troubleshooting Record Template

Use the following structure when documenting a technical issue.

```markdown
# Troubleshooting Record

**Issue ID:** TECH-YYYY-NNNN
**Date:** YYYY-MM-DD
**Environment:** Development / Staging / Production
**Severity:** Critical / High / Medium / Low
**Affected Component:**

## 1. Problem Description

Describe the observed behavior.

## 2. Expected Behavior

Describe the intended result.

## 3. Error Details

Include sanitized error messages and relevant request IDs.

## 4. Investigation

Document diagnostic steps and findings.

## 5. Root Cause

Identify the confirmed cause or state that it remains unknown.

## 6. Resolution

Describe the approved correction.

## 7. Validation

List tests and verification results.

## 8. Preventive Actions

Identify improvements to prevent recurrence.

## 9. References

Include relevant incident, deployment, and change records.
```

Do not include credentials, private user data, or unrestricted production logs in troubleshooting records.

## 19. Escalation Guidelines

Escalate when:

- Production data may be compromised.
- Administrator credentials are exposed.
- Private applicant documents may be accessible.
- Database integrity is uncertain.
- Recovery objectives may be exceeded.
- A production outage affects critical workflows.
- An external provider is involved in a security incident.
- The root cause cannot be identified safely.
- A proposed fix could cause irreversible data loss.

Security incidents must follow:

`docs/security/incident-response.md`

Backup and restoration incidents must also follow:

`docs/security/backup-recovery.md`

## 20. Troubleshooting Best Practices

- Reproduce issues safely.
- Use structured logs.
- Prefer request IDs over sharing complete request payloads.
- Keep production and development environments separate.
- Use dependency lockfiles.
- Test migrations before production.
- Review security implications before changing middleware.
- Preserve backups before risky data operations.
- Validate fixes with appropriate tests.
- Document root causes instead of recording only symptoms.
- Monitor after production changes.

## 21. Related Documentation

| Document | Purpose |
|—|—|
| `docs/security/README.md` | Security documentation index |
| `docs/security/incident-response.md` | Security incident management |
| `docs/security/backup-recovery.md` | Backup and recovery |
| `docs/architecture/README.md` | Architecture documentation index |
| `docs/architecture/overview.md` | System architecture |
| `docs/architecture/data-flow.md` | Data flow |
| `docs/architecture/folder-structure.md` | Repository structure |
| `docs/api/README.md` | API documentation standards |
| `docs/api/openapi.yaml` | API contract |

## 22. Definition of Done

A troubleshooting issue is considered resolved when:

1. The affected component is identified.
2. The root cause is established or explicitly marked unknown.
3. The correction is reviewed and applied safely.
4. Relevant tests pass.
5. No new security issue is introduced.
6. The expected behavior is verified.
7. Production impact is assessed where applicable.
8. The troubleshooting record is updated.
9. Preventive actions are assigned where necessary.
10. Relevant documentation is updated.

—

**Operational principle:** Troubleshoot systematically, preserve evidence, protect sensitive data, and verify every correction. A workaround is not a permanent resolution unless its security, reliability, and operational consequences have been reviewed.
