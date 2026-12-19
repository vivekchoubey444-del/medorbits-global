# MedOrbits Troubleshooting Guide

**Project:** MedOrbits  
**Document:** Development and Operations Troubleshooting  
**Version:** 1.0.0  
**Status:** Technical reference  
**Audience:** Developers, maintainers, QA engineers, and DevOps engineers

—

## 1. Purpose

This guide provides systematic troubleshooting procedures for common MedOrbits development, testing, deployment, and operational problems.

It covers:

- Installation and dependency failures.
- Node.js and npm errors.
- CommonJS and ES module compatibility.
- Backend startup failures.
- Express routing errors.
- Database connection problems.
- API request and response failures.
- Authentication and authorization errors.
- File and document storage issues.
- Frontend build and runtime failures.
- Jest and Supertest failures.
- Node.js built-in test failures.
- Python tooling problems.
- Git and GitHub Actions failures.
- Render and Cloudflare deployment issues.
- Security and production incidents.

**Important:** Diagnose the underlying cause before changing configuration, deleting files, reinstalling dependencies, or modifying production infrastructure.

Do not hide errors by weakening tests, disabling security middleware, or accepting arbitrary HTTP status codes.

## 2. Troubleshooting workflow

Use the following workflow for all technical incidents.

### Step 1: Identify the failure

Record:

- Error message.
- Affected file or module.
- Command that produced the error.
- Runtime version.
- Environment.
- Recent code or configuration changes.
- Whether the issue occurs locally, in CI, or in production.

### Step 2: Reproduce the problem

Run the smallest command that reproduces the issue.

Avoid changing multiple files before identifying the failing component.

### Step 3: Inspect the source

Review:

- Relevant implementation.
- Package configuration.
- Environment variables.
- Module imports.
- Route registration.
- Database configuration.
- Test setup.
- Deployment logs.

### Step 4: Apply a targeted correction

Make the smallest safe change that addresses the root cause.

### Step 5: Verify the correction

Run the affected test or command again.

### Step 6: Check for regressions

Run related tests and inspect the final changes.

### Step 7: Document the resolution

Record the cause, correction, verification, and any remaining limitations.

## 3. Basic diagnostic commands

Run these commands from the repository root.

### 3.1 Runtime information

```bash
node —version
npm —version
python —version
git —version
```

### 3.2 Repository status

```bash
git status
git branch —show-current
git diff —check
```

### 3.3 Package scripts

```bash
npm run
```

### 3.4 Dependency information

```bash
npm ls —depth=0
```

### 3.5 Dependency security

```bash
npm audit
```

Review the audit output before upgrading packages.

### 3.6 Inspect application configuration

```bash
cat package.json
```

On Windows PowerShell:

```powershell
Get-Content package.json
```

### 3.7 Search for configuration references

```bash
git grep -n “DATABASE_URL”
git grep -n “NODE_ENV”
git grep -n “process.env”
```

Do not print actual secret values when investigating environment configuration.

—

## 4. Node.js and npm problems

### 4.1 Node.js version mismatch

**Symptoms:**

- Unsupported engine warnings.
- Syntax errors for unsupported language features.
- Dependency installation failures.
- Runtime incompatibility.

**Diagnosis:**

```bash
node —version
npm —version
```

Check:

```text
.nvmrc
package.json
package-lock.json
```

**Resolution:**

Use the Node.js version required by the repository.

If `.nvmrc` is present:

```bash
nvm install
nvm use
```

Do not change the project runtime version merely to bypass an installation warning.

### 4.2 `node: command not found`

**Cause:**

Node.js is not installed or its executable directory is missing from PATH.

**Resolution:**

1. Install a supported Node.js version.
2. Verify the installation.
3. Restart the terminal.
4. Run `node —version`.

### 4.3 `npm: command not found`

**Cause:**

npm is unavailable or incorrectly configured.

**Resolution:**

Reinstall or repair the Node.js installation and verify:

```bash
node —version
npm —version
```

### 4.4 `npm ci` fails

**Possible causes:**

- Lockfile mismatch.
- Invalid package configuration.
- Unsupported Node.js version.
- Registry connectivity problems.
- Conflicting peer dependencies.

**Diagnosis:**

```bash
npm ci
```

Inspect the first meaningful error in the output.

**Resolution:**

If `package.json` changed intentionally, update the lockfile:

```bash
npm install
```

Review the resulting changes:

```bash
git diff — package.json package-lock.json
```

Then verify a clean installation:

```bash
npm ci
```

Do not delete `package-lock.json` as a routine troubleshooting step.

### 4.5 `ERESOLVE unable to resolve dependency tree`

**Cause:**

Conflicting package or peer dependency requirements.

**Resolution:**

1. Identify the conflicting packages.
2. Check their supported versions.
3. Select compatible versions.
4. Update `package.json`.
5. Regenerate the lockfile intentionally.
6. Run installation and tests.

Avoid using `—force` or `—legacy-peer-deps` without reviewing the consequences.

### 4.6 `npm audit` reports vulnerabilities

**Diagnosis:**

```bash
npm audit
```

**Resolution:**

- Identify the affected package.
- Determine whether it is a direct or transitive dependency.
- Review the vulnerability severity.
- Check available patched versions.
- Evaluate breaking changes.
- Run relevant tests after upgrading.

Do not blindly execute:

```bash
npm audit fix —force
```

Major dependency upgrades can break the application.

—

## 5. CommonJS and ES module problems

The root MedOrbits project has used:

```json
{
  “type”: “module”
}
```

This makes `.js` files ES modules by default unless a nested package configuration establishes another module boundary.

### 5.1 `require is not defined in ES module scope`

**Cause:**

A CommonJS `require()` call is being executed in an ES module.

**Incorrect example:**

```javascript
const express = require(‘express’);
```

**ES module correction:**

```javascript
import express from ‘express’;
```

Alternatively, use `.cjs` or a nested CommonJS package boundary when CommonJS is intentionally required.

### 5.2 `Cannot use import statement outside a module`

**Cause:**

An ES module is being loaded under CommonJS execution rules.

**Resolution:**

Check:

- Root `package.json`.
- Nested `package.json`.
- File extension.
- Jest configuration.
- Runtime command.

Use a consistent module format.

### 5.3 `ERR_REQUIRE_ESM`

**Cause:**

CommonJS code is attempting to load an ES module through an incompatible loading mechanism.

**Resolution:**

Use an appropriate ESM import strategy or asynchronous dynamic import where necessary.

Do not assume that `require()` can synchronously load every ES module.

### 5.4 CommonJS API tests fail

The intended API test standard is Jest with CommonJS test files.

If using `.js` test files under an ESM root, inspect:

```text
tests/api/package.json
```

Example:

```json
{
  “private”: true,
  “type”: “commonjs”
}
```

Also verify that the application entry point can be imported using the selected Jest configuration.

A CommonJS test boundary does not automatically convert the application source into CommonJS.

—

## 6. Backend startup problems

### 6.1 Application exits immediately

**Possible causes:**

- Missing environment variables.
- Database connection failure.
- Invalid configuration.
- Module import failure.
- Unhandled promise rejection.
- Route registration error.

**Diagnosis:**

Inspect the complete startup logs.

Run the actual configured startup command.

Example only:

```bash
node server.js
```

Do not assume this is the correct entry point without checking `package.json`.

### 6.2 Port already in use

**Typical error:**

```text
EADDRINUSE: address already in use
```

**Linux/macOS:**

```bash
lsof -i :3000
```

**Windows PowerShell:**

```powershell
netstat -ano | findstr :3000
```

**Resolution:**

- Identify the conflicting process.
- Confirm whether it is another development instance.
- Stop only the intended process.
- Use the configured alternative port if appropriate.

Do not terminate unrelated system processes.

### 6.3 `Cannot find module`

**Possible causes:**

- Incorrect import path.
- Missing dependency.
- Incorrect filename casing.
- Incorrect file extension.
- Module format mismatch.

**Diagnosis:**

Check the exact path:

```bash
git status
git ls-files
```

Verify the module’s actual export format.

On case-sensitive systems, filename capitalization must match exactly.

### 6.4 Application starts during test import

**Cause:**

The application module starts an HTTP listener when imported.

**Resolution:**

Separate Express application initialization from the server lifecycle.

Recommended architecture:

```text
src/
├── app.js
└── server.js
```

`app.js` should export the configured Express instance.

`server.js` should start the listener.

Tests should import the application without unintentionally binding a production network port.

—

## 7. Express and routing problems

### 7.1 `Route.get() requires a callback function`

**Cause:**

An Express route received an undefined or invalid callback.

**Example:**

```javascript
router.get(‘/‘, controller.list);
```

If `controller.list` is undefined, route registration fails.

**Diagnosis:**

Check:

1. Controller exports.
2. Controller imports.
3. Export names.
4. Module format.
5. Function names.
6. Route registration.

For CommonJS:

```javascript
module.exports = {
  list,
};
```

For ESM:

```javascript
export {
  list,
};
```

The import style must match the export format.

### 7.2 `Missing parameter name` from `path-to-regexp`

**Cause:**

An invalid wildcard or route pattern is being used.

For example:

```javascript
app.all(‘*’, handler);
```

Depending on the Express and `path-to-regexp` versions, this may be invalid.

**Resolution:**

Use route syntax supported by the installed Express version.

Check the actual dependency versions before changing route patterns.

Do not copy route syntax from a different major Express version without verification.

### 7.3 Route returns 404 unexpectedly

Check:

- Router import.
- Router export.
- Mount path.
- HTTP method.
- Route parameter.
- Prefix configuration.
- Middleware order.
- Whether the endpoint is actually implemented.

Example:

```javascript
app.use(‘/api/colleges’, collegesRouter);
```

A router mounted under `/api/colleges` should not be tested as `/colleges` unless another prefix is added.

### 7.4 Route returns 500

Inspect protected server logs for:

- Controller exceptions.
- Database failures.
- Invalid data.
- Undefined values.
- Missing configuration.
- Service integration failures.

Do not expose raw stack traces to public clients.

### 7.5 Request body is undefined

Check whether JSON parsing middleware is registered before the affected route.

Example:

```javascript
app.use(express.json());
app.use(‘/api’, router);
```

If a route requires raw webhook bytes, configure its body parsing separately and in the correct order.

—

## 8. Database problems

### 8.1 Database connection refused

**Possible causes:**

- Database service is stopped.
- Incorrect host or port.
- Incorrect connection URL.
- Network restrictions.
- Firewall rules.
- Database is not listening on the expected interface.

**Diagnosis:**

Verify the database service and connection configuration.

Do not print passwords or full connection URLs into shared logs.

### 8.2 Authentication failure

**Possible causes:**

- Incorrect username.
- Incorrect password.
- Missing database privileges.
- Wrong authentication configuration.
- Wrong environment loaded.

**Resolution:**

Check the dedicated development or test database account.

Do not solve authentication errors by granting unrestricted database permissions.

### 8.3 Database engine mismatch

MedOrbits development history has referenced PostgreSQL, MySQL, and MongoDB-related components.

Do not assume that a connection URL can be changed from one engine to another without modifying the application.

Verify:

- Installed driver.
- Database configuration module.
- Repository implementation.
- ORM or query library.
- Migration format.
- Database schema.

### 8.4 Missing database table or collection

**Possible causes:**

- Migrations not applied.
- Wrong database selected.
- Incorrect schema.
- Missing seed data.
- Deployment started before database initialization.

**Resolution:**

1. Verify the active database.
2. Confirm the connection target.
3. Inspect migration status.
4. Apply approved migrations.
5. Load required fixtures.
6. Rerun the affected tests.

Never run destructive schema initialization against production as a troubleshooting shortcut.

### 8.5 Tests are modifying production data

Stop the test execution immediately.

Check:

- `NODE_ENV`.
- Test database URL.
- Database initialization.
- Migration scripts.
- Test fixture setup.

Use a dedicated test database and a restricted test database account.

Do not assume that `NODE_ENV=test` alone guarantees database isolation.

—

## 9. API problems

### 9.1 Unexpected 400 response

Check:

- Required fields.
- JSON structure.
- Validation rules.
- Content type.
- Data types.
- Request size.
- Nested objects.

### 9.2 Unexpected 401 response

Check:

- Missing credentials.
- Invalid token.
- Expired token.
- Incorrect authorization header.
- Authentication middleware.

### 9.3 Unexpected 403 response

Check:

- User role.
- Permission policy.
- Resource ownership.
- Administrative access requirements.

A valid login does not automatically grant permission to every resource.

### 9.4 Unexpected 404 response

Check:

- Route registration.
- Endpoint prefix.
- Resource identifier.
- Router mounting.
- Whether the requested resource exists.

Some applications intentionally return 404 instead of 403 to conceal protected resources. Test against the actual policy.

### 9.5 Unexpected 422 response

Check request validation and schema requirements.

Do not weaken validation merely to make a test pass.

### 9.6 Unexpected 429 response

Check rate-limiting configuration and test request frequency.

Automated tests should use controlled rate-limit settings where appropriate, without disabling production protections.

### 9.7 Unexpected 500 response

Inspect protected application logs.

Check:

- Database availability.
- Controller errors.
- Invalid assumptions about request data.
- External service failures.
- Unhandled asynchronous errors.

### 9.8 Incorrect response envelope

Compare the test with the actual response middleware and controller.

For example, the application may return:

```json
{
  “success”: true,
  “data”: {
    “colleges”: []
  }
}
```

while another endpoint may return a different structure.

Do not assume every API endpoint has the same response shape unless the application contract defines it.

—

## 10. Authentication and authorization problems

### 10.1 Login succeeds but protected requests fail

Check:

- Token generation.
- Token signing key.
- Token expiration.
- Authorization header format.
- Authentication middleware.
- Role mapping.

### 10.2 Users can access another user’s records

Treat this as a security incident.

Check:

- Resource ownership validation.
- Repository query conditions.
- Controller authorization.
- User identity source.
- Administrative exceptions.

Never rely only on a resource ID supplied by the client.

### 10.3 Mass assignment vulnerability

If client input changes privileged fields:

1. Stop the affected operation.
2. Identify impacted records.
3. Review writable-field allowlists.
4. Validate request schemas.
5. Restrict privileged updates to authorized server-side operations.
6. Review audit records.
7. Add regression tests.

### 10.4 Sensitive information appears in responses

Inspect:

- Serializer functions.
- Database model serialization.
- Controller response objects.
- Nested related records.
- Error middleware.

Remove unnecessary sensitive fields before sending responses.

—

## 11. File and document storage problems

### 11.1 Upload fails

Check:

- Request content type.
- Upload size limits.
- Multipart middleware.
- Storage permissions.
- Available disk space.
- File validation rules.

### 11.2 Download returns 404

Check:

- Stored document identifier.
- Actual storage location.
- File existence.
- Authorization.
- File metadata.
- Storage configuration.

### 11.3 Path traversal vulnerability

Treat any unauthorized access outside the permitted storage root as a security incident.

Check:

- Path normalization.
- Resolved absolute path.
- Storage-root containment.
- User-controlled filenames.
- URL decoding.
- Symbolic links.
- Static file exposure.

Never concatenate untrusted filenames directly into filesystem paths.

### 11.4 Private documents are publicly accessible

Immediately restrict public access.

Then:

1. Identify exposed files.
2. Review access logs.
3. Determine exposure duration.
4. Assess affected users.
5. Preserve relevant evidence.
6. Apply corrective controls.
7. Follow the applicable incident notification process.

### 11.5 Enquiry storage fails

For JSONL-based enquiry storage, check:

- `MEDORBITS_ENQUIRY_DIR`.
- Directory existence.
- Directory write permissions.
- Available disk space.
- File locking or concurrent-write behavior.
- Whether the hosting filesystem is persistent.

Do not assume temporary application storage survives a restart or deployment.

For production, use durable, access-controlled storage.

—

## 12. Payment integration problems

### 12.1 Webhook signature verification fails

Check:

- Correct provider secret.
- Correct webhook endpoint.
- Raw request-body preservation.
- Signature header.
- Signing algorithm.
- Timestamp tolerance.
- Environment configuration.

Do not disable signature verification to make webhook requests succeed.

### 12.2 Duplicate payment processing

Check:

- Event identifier storage.
- Idempotency constraints.
- Transaction boundaries.
- Duplicate delivery handling.
- Payment state transitions.

A repeated webhook must not create duplicate payment effects.

### 12.3 Payment amount mismatch

Compare:

- Server-side order amount.
- Gateway transaction amount.
- Currency.
- Payment reference.
- Verified transaction status.

Never trust the amount supplied only by the browser.

### 12.4 Payment is successful at gateway but not in MedOrbits

Check:

1. Webhook delivery.
2. Signature verification.
3. Event processing logs.
4. Database transaction.
5. Payment reference matching.
6. Idempotency behavior.
7. Retry mechanism.

Use the provider’s reconciliation process rather than manually setting a payment status without verification.

—

## 13. Frontend problems

### 13.1 Frontend does not start

Check:

```bash
npm run
```

Then inspect:

- Frontend `package.json`.
- Dependencies.
- Vite configuration.
- TypeScript configuration.
- Environment variables.

Do not assume that `apps/web` has its own independent package installation if the project uses npm workspaces.

### 13.2 Blank page

Check:

- Browser console.
- JavaScript exceptions.
- Frontend entry point.
- Router configuration.
- Build output.
- Asset paths.

### 13.3 API request fails from browser

Check:

- API base URL.
- Backend availability.
- CORS.
- HTTPS mixed-content restrictions.
- Authentication credentials.
- Browser network tab.
- Reverse proxy rules.

### 13.4 Environment variable is undefined

For Vite, browser-visible environment variables generally require the `VITE_` prefix.

Example:

```dotenv
VITE_API_BASE_URL=https://api.example.com
```

Do not expose backend secrets using frontend environment variables.

### 13.5 Frontend build fails

Run the configured build command:

```bash
npm run build
```

Inspect:

- TypeScript errors.
- Missing modules.
- Invalid imports.
- Incorrect environment variables.
- Asset path configuration.
- Dependency versions.

### 13.6 Layout overflow

Check:

- Fixed widths.
- Grid definitions.
- Flex wrapping.
- Long unbroken text.
- Image dimensions.
- Responsive breakpoints.
- Horizontal scrolling.

Test at mobile, tablet, and desktop viewport sizes.

—

## 14. Jest and Supertest problems

### 14.1 Jest command not found

Install the development dependency if missing:

```bash
npm install —save-dev jest supertest
```

Run:

```bash
npx jest —version
```

### 14.2 Jest cannot find a test file

Check:

- Exact filename.
- File extension.
- Case sensitivity.
- `testMatch`.
- Test directory.
- Current working directory.

Example:

```bash
npx jest tests/api/health.api.test.js —runInBand
```

### 14.3 `Cannot find module ‘../../src/app’`

Verify that the application file exists at the expected path.

Check whether the actual application entry point is elsewhere.

### 14.4 `require is not defined`

The test file may be loading as an ES module.

Check:

```text
package.json
tests/api/package.json
jest.config.cjs
```

Ensure the test’s module format matches its configured execution environment.

### 14.5 `Received promise resolved instead of rejected`

The test expected an error but the implementation completed successfully.

Inspect the actual behavior and revise either the implementation or the test contract.

Do not change the assertion without confirming the intended behavior.

### 14.6 Tests fail intermittently

Possible causes:

- Shared mutable fixtures.
- Concurrent database writes.
- Uncontrolled time dependencies.
- Race conditions.
- Unawaited promises.
- Shared temporary directories.
- Rate limiting.
- External service dependencies.

Use unique test data and isolated storage.

Run serially while shared resources remain unsafe:

```bash
npx jest tests/api —runInBand
```

### 14.7 Tests time out

Check:

- Database connection.
- Open HTTP connections.
- Unclosed timers.
- Unresolved promises.
- External API calls.
- Missing cleanup hooks.

Use explicit request and test timeouts where appropriate.

Do not increase all test timeouts to hide a slow or stuck operation.

### 14.8 Jest reports open handles

Run:

```bash
npx jest —detectOpenHandles —runInBand
```

Check for:

- HTTP servers.
- Database pools.
- Timers.
- Background workers.
- WebSocket connections.
- Unclosed streams.

Close resources in the appropriate teardown hooks.

### 14.9 Supertest receives unexpected status codes

Check:

- Router mounting.
- Request method.
- Authentication.
- Middleware order.
- Validation.
- Response middleware.
- Test fixtures.

Do not accept unrelated status codes simply to make the test pass.

—

## 15. Node.js built-in test problems

Some repository tests may use `node:test` instead of Jest.

Run a specific test:

```bash
node —test tests/api/example.test.js
```

### 15.1 `describe is not defined`

Check whether the file imports the required functions:

```javascript
const {
  describe,
  test,
  before,
  after,
  beforeEach,
  afterEach,
} = require(‘node:test’);
```

### 15.2 Assertion failures

Use:

```javascript
const assert = require(‘node:assert/strict’);
```

Compare actual and expected values.

Do not suppress failed assertions.

### 15.3 Test runner mismatch

Jest and `node:test` are different test runners.

Do not assume that:

- Jest globals exist in Node’s test runner.
- Node’s test hooks behave exactly like Jest hooks.
- Jest configuration controls `node —test`.
- A test passing under one runner proves compatibility with the other.

Keep runner-specific configuration explicit.

—

## 16. Python tooling problems

### 16.1 Python command not found

Verify installation:

```bash
python —version
```

Some environments use:

```bash
python3 —version
```

### 16.2 Virtual environment activation fails

Recreate the environment if necessary:

```bash
python -m venv .venv
```

Activate it using the correct shell command.

### 16.3 Missing Python dependency

Install the declared requirements:

```bash
pip install -r requirements-dev.txt
```

Verify:

```bash
pip check
```

### 16.4 Pytest cannot discover tests

Run:

```bash
python -m pytest —collect-only
```

Check:

- Test filename conventions.
- Python package imports.
- Test configuration.
- Required fixtures.
- Environment variables.

### 16.5 JSON validation fails

Check:

- JSON syntax.
- Encoding.
- Required keys.
- Data types.
- Duplicate identifiers.
- Dataset schema.

Use the repository’s validation scripts rather than manually changing values to satisfy a test.

—

## 17. Git and GitHub Actions problems

### 17.1 Working tree contains unexpected changes

Run:

```bash
git status
git diff
```

Review changes before staging.

Do not run destructive Git commands against unreviewed work.

### 17.2 Merge conflict

Inspect conflicted files:

```bash
git status
```

Resolve conflicts carefully and verify that both intended changes are preserved.

Then:

```bash
git diff —check
```

### 17.3 CI dependency installation fails

Check:

- Node.js version.
- npm version.
- Lockfile synchronization.
- Package registry availability.
- Peer dependencies.
- Workflow permissions.

### 17.4 CI test file missing

Check the exact path and filename.

Case differences matter on Linux runners.

If a CI allowlist is used, verify that it contains the correct path.

### 17.5 CI reports failing tests

Inspect the earliest meaningful failure, not only the final summary.

Check:

- Missing environment variables.
- Missing database services.
- Incorrect test order.
- File path casing.
- Test fixtures.
- Runtime compatibility.
- Module format.

### 17.6 CI reports skipped tests

A skipped test is not a passed test.

Document why it was skipped and whether the missing dependency or implementation is required before release.

### 17.7 Workflow permission errors

Review:

- Workflow token permissions.
- Branch protection.
- Repository settings.
- Required checks.
- Secret availability.

Do not grant broad repository permissions merely to bypass a failed workflow.

—

## 18. Render deployment problems

Render has been referenced in MedOrbits development history. Verify that the current service is still hosted there before applying provider-specific changes.

### 18.1 Build fails

Check:

- Build command.
- Node.js version.
- npm version.
- Dependency installation.
- Lockfile.
- Build-time environment variables.
- Frontend and backend build separation.

### 18.2 Application exits after deployment

Inspect:

- Start command.
- Runtime entry point.
- Environment variables.
- Database connectivity.
- Port binding.
- Startup exceptions.

The application must use the port supplied by the hosting environment where required.

### 18.3 Health check fails

Check:

- Health route implementation.
- Health check path.
- Application startup time.
- Readiness dependencies.
- HTTP status code.
- Hosting provider health check configuration.

Do not make readiness always return 200 if required services are unavailable.

### 18.4 Files disappear after restart

The application may be using ephemeral filesystem storage.

Use persistent storage or an external database/object storage service for important records.

Do not rely on temporary local files for production enquiries or application documents.

### 18.5 Environment variable changes do not take effect

Verify the service configuration and restart or redeploy according to the hosting provider’s process.

Never print secret values while debugging.

—

## 19. Cloudflare and DNS problems

Cloudflare has been referenced in the MedOrbits domain setup.

Verify the current DNS and proxy configuration before making changes.

### 19.1 Domain does not resolve

Check:

- DNS records.
- Nameserver configuration.
- DNS propagation.
- Root domain.
- `www` subdomain.
- API subdomain, if used.

### 19.2 SSL certificate errors

Check:

- Origin certificate.
- Browser certificate.
- TLS mode.
- HTTPS configuration.
- Certificate validity.
- Origin server availability.

Do not weaken TLS security to bypass certificate errors.

### 19.3 API returns 403 or 429 unexpectedly

Check:

- WAF rules.
- Rate limiting.
- Bot protection.
- IP restrictions.
- Reverse proxy configuration.
- Origin logs.

Confirm whether the request was blocked by Cloudflare or the application.

### 19.4 Static content is outdated

Check:

- CDN cache rules.
- Cache-control headers.
- Build asset hashes.
- Deployment version.
- Browser cache.

Purge only the relevant cache when possible.

Do not indiscriminately disable caching across the entire site.

—

## 20. Security incidents

Treat the following as security incidents:

- Exposed credentials.
- Unauthorized document downloads.
- Cross-user resource access.
- Unauthorized administrator privileges.
- Payment verification bypass.
- Public exposure of personal records.
- Unexpected database modifications.
- Suspicious authentication activity.

### 20.1 Immediate response

1. Contain the affected functionality.
2. Protect affected accounts and data.
3. Revoke compromised credentials.
4. Preserve relevant logs.
5. Identify the affected systems.
6. Assess potential data exposure.
7. Notify authorized stakeholders.
8. Apply corrective controls.
9. Verify the fix.
10. Document the incident.

### 20.2 Do not

- Delete logs before investigation.
- Hide errors by disabling security controls.
- Share credentials in issue trackers.
- Run unreviewed database cleanup scripts.
- Restore production backups without assessing data loss.
- Assume a failed attack test means the system is secure.

Follow applicable privacy, contractual, and legal incident notification requirements.

—

## 21. Safe recovery procedures

Before performing recovery actions:

- Identify the affected environment.
- Confirm the exact target.
- Preserve relevant diagnostic evidence.
- Check backup availability.
- Assess data-loss implications.
- Obtain authorization for production changes.

Prefer reversible actions.

Do not use the following as routine troubleshooting shortcuts:

```bash
rm -rf *
git reset —hard
npm audit fix —force
```

These commands can destroy work, introduce dependency incompatibilities, or cause data loss.

Use targeted corrective actions instead.

—

## 22. Diagnostic information to collect

When reporting a technical issue, include:

| Information | Example |
|—|—|
| Component | API, frontend, database, CI |
| Environment | Local, test, staging, production |
| File path | `src/routes/college.routes.js` |
| Runtime | Node.js version |
| Command | Exact command executed |
| Error | Complete relevant error message |
| Reproduction | Steps to reproduce |
| Expected result | Intended behavior |
| Actual result | Observed behavior |
| Recent change | Related code or configuration modification |

Remove passwords, access tokens, personal information, and other secrets before sharing logs.

—

## 23. Troubleshooting completion checklist

Before closing an issue:

- [ ] Root cause identified.
- [ ] Relevant logs reviewed.
- [ ] Affected module inspected.
- [ ] Correction implemented.
- [ ] No unrelated configuration weakened.
- [ ] Relevant tests executed.
- [ ] Regression checks completed.
- [ ] Security impact assessed.
- [ ] Temporary files and resources cleaned up.
- [ ] Documentation updated where necessary.
- [ ] Remaining limitations documented.

—

## 24. Maintenance

Update this guide when:

- Runtime requirements change.
- Dependencies change.
- Database architecture changes.
- Application routes change.
- Test runner configuration changes.
- Hosting infrastructure changes.
- CI workflows change.
- New recurring production issues are identified.
- Security procedures change.

The actual repository implementation and approved operational configuration remain authoritative.

Do not treat example commands, error messages, or configuration values in this document as proof that a specific component or service exists.

—

**End of document**
