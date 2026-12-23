# MedOrbits Global — Runtime Security Policy

**Document ID:** MO-SEC-RUN-001  
**Version:** 2.0.0  
**Status:** Proposed policy  
**Classification:** Internal Engineering & Security Policy  
**Owner:** MedOrbits Engineering & Security  
**Effective Date:** 2026-12-13  
**Review Frequency:** Quarterly and after significant security incidents  
**Supersedes:** MO-SEC-RUN-001 v1.0.0

—

## 1. Purpose

This policy establishes mandatory security requirements for executing MedOrbits applications and services across development, testing, staging, and production environments.

Its objectives are to:

- Protect applications against runtime exploitation.
- Prevent unauthorized access and privilege escalation.
- Secure HTTP requests, API endpoints, and background processes.
- Protect application memory, data, and execution resources.
- Establish consistent authentication and authorization requirements.
- Reduce the impact of application failures and security incidents.
- Ensure secure runtime configuration and production operations.
- Protect sensitive information processed by MedOrbits services.
- Establish secure deployment, monitoring, and recovery practices.

## 2. Scope

This policy applies to:

- Node.js applications and API services.
- Express.js applications and middleware.
- Frontend applications and build runtimes.
- Background workers and scheduled tasks.
- Authentication and authorization services.
- Payment and webhook endpoints.
- File uploads and document-processing services.
- PostgreSQL database connections and query execution.
- External API integrations.
- Docker containers and production processes.
- Static asset and frontend delivery infrastructure.
- CI/CD execution environments.
- Administrative interfaces and internal service endpoints.

All runtime components MUST comply with the controls applicable to their functionality and exposure.

## 3. Runtime Baseline

### 3.1 Root Node.js baseline

The MedOrbits root JavaScript application baseline is:

| Component | Requirement |
|—|—|
| Node.js | `>=22.19.0` |
| npm | `>=10.9.0` |
| Package manager | npm |
| Package manager version declaration | `npm@10.9.0` |
| Root module system | ECMAScript Modules (ESM) |
| Backend framework | Express 4 |
| Frontend workspace | React, TypeScript, and Vite |
| Production mode | `NODE_ENV=production` |
| Database | PostgreSQL |

The baseline MUST remain consistent with the approved root package manifest, `.nvmrc`, CI workflows, container configuration, and deployment environment.

### 3.2 Service-specific requirements

Independently deployable services MAY declare stricter or different compatible runtime requirements.

Requirements:

- Each service MUST declare its runtime requirement where independently configured.
- Its module system MUST follow its actual package configuration.
- Root runtime settings MUST NOT silently override service-specific requirements.
- CI MUST validate the runtime used by the relevant service.
- Container images MUST support the service’s declared runtime.
- Runtime exceptions MUST be documented and approved.

Do not assume that every MedOrbits component uses the same module system.

### 3.3 Runtime lifecycle

Production services MUST use security-maintained runtime releases.

End-of-life Node.js releases MUST NOT be used in production.

Runtime upgrades MUST be reviewed for:

- Security support.
- Dependency compatibility.
- API and module-system compatibility.
- Native dependency compatibility.
- Container compatibility.
- Deployment platform support.
- Test and build results.

## 4. Runtime Environment Isolation

Development, testing, staging, and production MUST remain logically separated.

Requirements:

- Production credentials MUST NOT be available to untrusted development processes.
- Testing MUST use synthetic or appropriately sanitized data.
- Production databases MUST NOT be used for routine testing.
- Production administrative access MUST be restricted.
- External integrations MUST use environment-specific credentials.
- Runtime configuration MUST be validated before application startup.
- Production and non-production secrets MUST be independently managed.
- Access to production configuration MUST be restricted and auditable.
- CI environments MUST NOT inherit unnecessary production privileges.

A service MUST fail safely when required security configuration is missing or invalid.

### 4.1 Configuration validation

Security-sensitive configuration MUST be validated before the application accepts traffic.

This includes, where applicable:

- Database connection configuration.
- Session and authentication secrets.
- JWT signing and verification configuration.
- Payment provider credentials.
- Webhook verification secrets.
- CORS origin configuration.
- Public application URLs.
- Cookie security settings.
- Storage configuration.
- External service credentials.
- Encryption and signing keys.

Do not silently substitute insecure defaults for missing production secrets.

## 5. Process Execution and Privileges

Applications MUST run with the minimum privileges necessary.

Requirements:

1. Production application processes SHOULD run as non-root users.
2. Unnecessary operating-system capabilities MUST be removed.
3. Unneeded shell access MUST be restricted.
4. Runtime processes MUST NOT have unrestricted filesystem permissions.
5. Privileged operations MUST be isolated behind authorized service boundaries.
6. Child-process execution MUST be avoided unless necessary.
7. User-controlled input MUST NEVER be passed directly to shell commands.
8. Runtime permissions MUST be reviewed during deployment changes.
9. Processes MUST NOT inherit unnecessary credentials or environment variables.
10. Administrative operations MUST be separated from ordinary user operations.

### 5.1 Child-process execution

Where child processes are necessary:

- Use fixed executable paths.
- Pass arguments separately rather than constructing shell commands.
- Avoid shell interpretation of untrusted input.
- Validate arguments against strict allowlists.
- Apply execution timeouts and resource limits.
- Restrict the process environment.
- Capture output safely.
- Avoid inheriting privileged credentials.
- Terminate child processes safely when the parent service shuts down.

Use `execFile` or `spawn` with an explicit executable and argument array where appropriate.

Child-process permissions MUST be limited to the required operation.

## 6. HTTP and API Security

All public HTTP endpoints MUST implement appropriate security controls.

### 6.1 Transport security

Production services MUST:

- Use HTTPS.
- Redirect HTTP to HTTPS where applicable.
- Use secure transport configurations.
- Avoid exposing internal service ports publicly.
- Protect sensitive headers and cookies.
- Use appropriate proxy trust settings.
- Prevent accidental disclosure of internal network addresses.
- Apply appropriate TLS configuration at the application or trusted reverse-proxy boundary.

Applications behind reverse proxies MUST configure proxy trust explicitly according to their infrastructure.

Do not blindly trust forwarded IP, protocol, or host headers from untrusted clients.

### 6.2 Security headers

Use established security middleware such as Helmet where appropriate.

Configure and test security headers according to application requirements, including:

- Content-Security-Policy.
- Strict-Transport-Security.
- X-Content-Type-Options.
- Referrer-Policy.
- Frame protection.
- Permissions-Policy.

Security headers MUST be tested against required application functionality.

Do not enable a permissive Content Security Policy solely to suppress browser errors.

### 6.3 CORS

CORS MUST use explicitly approved origins.

Requirements:

- Do not use unrestricted wildcard origins with credentials.
- Validate origin values against an allowlist.
- Restrict allowed methods and headers.
- Avoid exposing unnecessary response headers.
- Handle preflight requests correctly.
- Reject unauthorized cross-origin requests where appropriate.
- Validate configured origins during startup.

CORS MUST NOT be treated as an authentication or authorization mechanism.

### 6.4 HTTP method and route controls

Public routes MUST expose only the methods required by their functionality.

Requirements:

- Restrict administrative endpoints.
- Avoid exposing internal diagnostics publicly.
- Apply authorization to protected API routes.
- Reject unsupported methods where appropriate.
- Prevent unintended route exposure during deployment.
- Review new public routes before production release.

Health and readiness endpoints MUST disclose only information necessary for operational monitoring.

## 7. Request Validation and Input Handling

All untrusted input MUST be validated before application processing.

This includes:

- URL parameters.
- Query parameters.
- Request headers.
- Request bodies.
- Cookies.
- Uploaded files.
- Webhook payloads.
- External service responses.
- User-provided search and filter expressions.
- User-supplied URLs.
- Background job payloads.

Requirements:

1. Validate inputs using explicit schemas.
2. Reject malformed or unsupported data.
3. Enforce maximum request sizes.
4. Normalize data where appropriate.
5. Use parameterized database queries.
6. Prevent mass-assignment vulnerabilities.
7. Avoid trusting client-provided roles or permissions.
8. Sanitize output according to its destination context.
9. Enforce field-level validation and business rules.
10. Avoid unsafe deserialization of untrusted data.

Validation MUST occur on the server even when equivalent browser-side validation exists.

### 7.1 Request limits

Set appropriate limits for:

- JSON request bodies.
- URL-encoded request bodies.
- Multipart uploads.
- Header sizes.
- Query parameter complexity.
- Request processing time.
- Concurrent requests.

Request limits MUST be appropriate to the endpoint and must not create unnecessary denial-of-service exposure.

## 8. Authentication and Authorization

All protected resources MUST require appropriate authentication.

### 8.1 Authentication

Authentication requirements:

- Use established password-hashing algorithms such as Argon2id or bcrypt with appropriately configured parameters.
- Never store plaintext passwords.
- Use secure session or token management.
- Protect authentication credentials during transmission.
- Apply rate limits to login and account recovery endpoints.
- Implement appropriate session expiration.
- Revoke sessions or tokens when necessary.
- Protect password-reset and account-verification flows.
- Avoid revealing whether an account exists through unnecessary response differences.
- Protect multi-factor authentication and recovery mechanisms where implemented.

Authentication secrets MUST be stored outside source code.

### 8.2 Authorization

Authorization requirements:

- Enforce permissions on the server.
- Apply role-based or policy-based access control.
- Deny access by default.
- Verify ownership and tenant boundaries for protected records.
- Prevent insecure direct object references.
- Require additional authorization for administrative actions.
- Log security-relevant authorization failures.
- Validate permissions on every protected operation.
- Restrict sensitive actions to the minimum required roles.

A valid authenticated session MUST NOT automatically grant access to every resource.

### 8.3 Administrative access

Administrative operations MUST use stronger access controls than ordinary user operations.

Where appropriate:

- Require additional authentication.
- Restrict access by role and permission.
- Apply stricter rate limits.
- Record administrative activity.
- Require explicit authorization for sensitive changes.
- Protect account recovery and privilege escalation paths.

## 9. Session and Cookie Security

Session cookies MUST use appropriate security attributes.

Production session cookies SHOULD include:

- `Secure`.
- `HttpOnly`.
- Appropriate `SameSite` configuration.
- Restricted path and domain settings where appropriate.

Additional requirements:

- Use cryptographically secure session identifiers.
- Regenerate session identifiers after authentication or privilege changes.
- Expire inactive sessions according to the application’s risk profile.
- Invalidate sessions on logout.
- Protect against session fixation and CSRF.
- Store session data securely.
- Do not expose session identifiers in URLs or logs.
- Restrict session access to the intended application scope.
- Rotate session secrets according to an approved procedure.

Session secrets MUST be obtained from protected environment configuration.

### 9.1 Cross-site request forgery

State-changing browser requests authenticated through cookies MUST have appropriate CSRF protection.

Controls MAY include:

- CSRF tokens.
- SameSite cookie restrictions.
- Origin and Referer validation.
- Strict request-method handling.

CORS alone MUST NOT be considered sufficient CSRF protection.

## 10. Database Runtime Security

Database operations MUST follow secure access and query practices.

MedOrbits production database services MUST use PostgreSQL or another explicitly approved service-specific database configuration.

Requirements:

- Use dedicated application database accounts.
- Apply least-privilege permissions.
- Use parameterized queries or safe query-builder methods.
- Avoid string concatenation for SQL statements.
- Restrict database network access.
- Use encrypted connections where supported.
- Apply connection limits and query timeouts.
- Handle connection failures safely.
- Avoid returning internal database errors to clients.
- Keep database credentials outside source code.
- Avoid logging sensitive query parameters.
- Separate migration privileges from ordinary application privileges where practical.

### 10.1 Database availability and failure handling

Applications MUST:

- Handle connection failures safely.
- Avoid uncontrolled reconnection loops.
- Apply bounded connection retry behavior.
- Configure connection-pool limits.
- Close database connections during graceful shutdown.
- Avoid exposing database availability details to unauthorized users.
- Prevent failed transactions from being reported as successful operations.

Production schema migrations MUST be version-controlled and executed through an approved deployment process.

Applications MUST NOT perform unrestricted schema changes during ordinary request handling.

## 11. File Upload and Document Processing

File uploads MUST be treated as untrusted input.

Requirements:

1. Enforce upload size limits.
2. Validate allowed file types.
3. Verify file content rather than trusting extensions or MIME headers alone.
4. Generate server-controlled filenames.
5. Prevent path traversal.
6. Store private documents outside public web roots.
7. Restrict file access through authorization checks.
8. Scan files where appropriate.
9. Apply processing timeouts and resource limits.
10. Avoid executing uploaded content.
11. Restrict archive extraction and prevent archive traversal.
12. Avoid trusting client-provided storage paths.
13. Enforce storage quotas where appropriate.

Document-processing workers SHOULD operate with restricted permissions and isolated storage access.

Sensitive documents MUST NOT be exposed through predictable public URLs.

### 11.1 Document access

Private documents MUST be delivered through authorized access mechanisms.

Requirements:

- Verify the requesting user’s identity and permissions.
- Verify document ownership or authorized sharing.
- Prevent cross-user and cross-tenant access.
- Avoid public directory indexing.
- Use short-lived signed access URLs where appropriate.
- Record security-relevant document access.
- Avoid logging document contents or sensitive identifiers.

## 12. Payment and Webhook Runtime Security

Payment operations MUST be performed and verified server-side.

Requirements:

- Verify provider webhook signatures.
- Use raw request bodies where the provider’s signature-verification protocol requires them.
- Validate event types and required fields.
- Implement idempotency.
- Prevent replay and duplicate processing.
- Verify payment status with the payment provider where necessary.
- Never trust browser-supplied payment success indicators.
- Avoid logging secret keys or sensitive payment data.
- Restrict payment administration endpoints.
- Protect payment configuration and signing secrets.
- Validate transaction amounts and currency server-side.
- Maintain a reliable association between provider events and internal transactions.

Webhook processing SHOULD acknowledge valid events promptly and use durable asynchronous processing for longer-running tasks.

Failed webhook processing MUST be recoverable without creating duplicate financial operations.

### 12.1 Webhook replay and idempotency

Webhook implementations MUST:

- Validate signatures using the provider’s documented verification procedure.
- Reject invalid signatures.
- Apply timestamp or replay controls where supported by the provider.
- Record provider event identifiers.
- Prevent duplicate financial state transitions.
- Use durable processing records.
- Handle repeated and out-of-order events safely.

## 13. Background Workers and Scheduled Jobs

Workers MUST be secured independently from public HTTP services.

Requirements:

- Use dedicated service credentials.
- Restrict database permissions.
- Validate job payloads.
- Enforce job timeouts.
- Limit concurrency and resource consumption.
- Implement bounded retries.
- Use durable job state.
- Handle duplicate delivery safely.
- Recover abandoned jobs.
- Prevent untrusted job types from selecting arbitrary handlers.
- Support graceful shutdown.
- Avoid exposing worker administration endpoints publicly.
- Restrict access to queue and job-management infrastructure.

Jobs that perform external actions MUST use idempotency controls wherever possible.

### 13.1 Worker lease and heartbeat security

Worker lease and heartbeat mechanisms MUST be designed to prevent multiple workers from simultaneously processing the same leased job.

Requirements:

- Use atomic lease acquisition.
- Verify lease ownership before completing work.
- Apply lease expiration.
- Renew leases only through authorized workers.
- Recover expired leases safely.
- Prevent stale workers from overwriting newer job state.
- Handle process termination during job execution.
- Record relevant lease and retry events.

A worker MUST NOT assume that a job is exclusively owned merely because it previously received that job.

## 14. Rate Limiting and Resource Protection

Public endpoints MUST use appropriate resource controls.

Apply limits to:

- Authentication attempts.
- Password recovery.
- Registration.
- Search requests.
- File uploads.
- Payment operations.
- Public API endpoints.
- Expensive report generation.
- AI-powered functionality.
- Webhook processing where appropriate.

Resource controls SHOULD include:

- Request rate limits.
- Request body limits.
- Connection limits.
- Database query timeouts.
- Worker concurrency limits.
- Execution timeouts.
- Memory constraints.
- Queue depth limits.
- External API request limits.
- Upload and document-processing quotas.

Rate-limit policies MUST account for legitimate users, proxies, and shared network addresses.

Do not rely exclusively on in-memory rate limiting when multiple application instances require a shared enforcement mechanism.

Rate-limit storage and distributed enforcement MUST be protected against unauthorized modification.

## 15. Error Handling

Runtime errors MUST be handled without exposing sensitive internal details.

Production responses MUST NOT disclose:

- Stack traces.
- Database connection strings.
- Internal filesystem paths.
- Secret values.
- Access tokens.
- Session identifiers.
- Internal infrastructure details.
- Unnecessary dependency or framework information.
- Sensitive user or transaction information.

Requirements:

- Use centralized error-handling middleware.
- Assign appropriate HTTP status codes.
- Return consistent error response structures.
- Include correlation identifiers where appropriate.
- Record useful diagnostic information securely.
- Handle asynchronous errors.
- Prevent unhandled promise rejections.
- Avoid swallowing critical exceptions silently.
- Prevent error handlers from disclosing secrets.
- Avoid returning raw database or provider errors.

Unexpected fatal errors MUST trigger controlled process termination and supervised restart where appropriate.

A process MUST NOT continue operating in an unknown or corrupted security state.

## 16. Logging and Runtime Monitoring

Runtime logging MUST support operational and security monitoring.

Logs SHOULD capture:

- Timestamp.
- Service and environment.
- Severity level.
- Request or correlation ID.
- Relevant operation.
- Outcome.
- Error category.
- Security-relevant actor identifier where appropriate.
- Relevant service or transaction reference where safe.

Sensitive data MUST be redacted.

Do not log:

- Passwords.
- Authentication tokens.
- Session identifiers.
- Private keys.
- Registry credentials.
- Payment secrets.
- Full payment credentials.
- Unnecessary personal or medical information.
- Private document contents.

Monitoring SHOULD cover:

- Application availability.
- Error rates.
- Authentication failures.
- Authorization failures.
- Suspicious request patterns.
- Database connectivity.
- Worker health.
- Queue backlogs.
- Memory and CPU usage.
- Unusual restart activity.
- External integration failures.
- Payment and webhook processing failures.
- Storage and upload failures.

Logs and monitoring systems MUST have appropriate access controls and retention policies.

## 17. External API and Network Access

Outbound network access MUST be restricted to necessary services where infrastructure supports it.

Requirements:

- Use HTTPS for external integrations.
- Validate remote service certificates.
- Apply connection and response timeouts.
- Validate external responses.
- Avoid blindly following redirects.
- Restrict access to internal network addresses when handling user-supplied URLs.
- Prevent server-side request forgery (SSRF).
- Avoid exposing internal service metadata.
- Use bounded retries with backoff.
- Restrict outbound access where infrastructure supports egress controls.

### 17.1 SSRF protection

User-supplied URLs MUST NOT be fetched without strict validation and network restrictions.

Controls MUST consider:

- Allowed URL schemes.
- Hostname validation.
- DNS resolution.
- Private and loopback address ranges.
- Link-local and reserved addresses.
- Redirect destinations.
- DNS rebinding.
- Internal service endpoints.
- Cloud metadata endpoints.
- IPv4 and IPv6 representations.

Validation MUST be performed against the actual resolved destination, not just the original URL string.

Redirects MUST NOT bypass destination restrictions.

## 18. Cryptography

Use established cryptographic libraries and secure algorithms.

Requirements:

- Use cryptographically secure random number generation.
- Use approved password-hashing algorithms.
- Protect encryption keys separately from encrypted data.
- Avoid hardcoded cryptographic keys.
- Use authenticated encryption where appropriate.
- Do not implement custom cryptographic algorithms.
- Use secure key rotation procedures.
- Avoid obsolete algorithms and insecure protocol versions.
- Validate cryptographic configuration at startup.
- Restrict access to signing and encryption keys.

Cryptographic configuration MUST be reviewed whenever authentication, document encryption, payment functionality, or token management changes.

## 19. Docker and Container Runtime

Production containers SHOULD:

- Use maintained base images.
- Run as non-root users.
- Include only necessary runtime packages.
- Exclude development dependencies where appropriate.
- Avoid storing secrets in image layers.
- Use read-only filesystems where feasible.
- Apply CPU and memory limits.
- Expose only required ports.
- Include appropriate health checks.
- Receive security updates regularly.
- Restrict writable filesystem locations.
- Use controlled container capabilities.
- Avoid privileged container execution.
- Keep build tools out of the final production image where practical.

Container health checks MUST verify meaningful application readiness, not merely that a process exists.

### 19.1 Container secrets

Secrets MUST be supplied through approved runtime secret-management mechanisms.

Do not:

- Embed secrets in Dockerfiles.
- Copy secret files into image layers.
- Pass secrets through publicly visible build arguments.
- Commit production environment files.
- Print secret values during image construction.

## 20. Health Checks and Service Readiness

Production services MUST provide operational health and readiness checks appropriate to their architecture.

Health checks SHOULD distinguish:

- **Liveness:** Whether the process is alive and able to continue operating.
- **Readiness:** Whether the service can safely accept traffic.
- **Dependency health:** Whether required dependencies, such as the database, are available.

For the root Express service, the currently established health endpoints are:

- `/health/live`
- `/health/ready`
- `/health`

These paths MUST remain consistent with container health checks, deployment configuration, and monitoring.

Health endpoints MUST NOT expose credentials, connection strings, internal stack traces, or unnecessary infrastructure details.

A readiness failure MUST prevent traffic from being routed to a service that cannot safely process requests.

## 21. Graceful Shutdown and Recovery

Production services MUST support controlled shutdown.

Shutdown handling SHOULD:

1. Stop accepting new requests.
2. Stop accepting new background jobs.
3. Allow in-flight operations a bounded completion period.
4. Maintain necessary worker lease and heartbeat behavior until work is safely completed or released.
5. Close database connections.
6. Close network resources.
7. Flush required logs.
8. Exit with an appropriate process status.

Shutdown handlers MUST be idempotent.

A forced termination timeout MUST prevent indefinitely hanging processes.

### 21.1 Process supervision

Production services SHOULD operate under a suitable process supervisor or container orchestration platform.

Requirements:

- Restart unexpected process failures.
- Avoid uncontrolled restart loops.
- Preserve useful failure diagnostics.
- Apply startup and shutdown timeouts.
- Ensure readiness is re-established before traffic resumes.
- Avoid duplicate worker execution during recovery.

Automatic restart MUST NOT conceal recurring security or data-integrity failures.

## 22. Runtime Security Testing

Security controls MUST be tested during development and release validation.

Recommended tests include:

- Authentication and authorization tests.
- Input-validation tests.
- Rate-limit tests.
- Session-security tests.
- CSRF and CORS tests.
- SQL injection tests.
- File-upload validation tests.
- Webhook signature tests.
- Webhook replay and idempotency tests.
- SSRF protection tests.
- Error-response disclosure tests.
- Worker retry and duplicate-processing tests.
- Graceful-shutdown tests.
- Container security checks.
- Health and readiness tests.
- Access-control and tenant-isolation tests.

Security tests MUST use authorized test environments and synthetic data.

## 23. Production Release Requirements

A production deployment MUST NOT proceed when:

- Required security configuration is missing.
- Unsupported runtime versions are detected.
- Authentication or authorization controls are disabled unexpectedly.
- Critical security tests fail.
- Unapproved public endpoints are exposed.
- Required request limits are missing.
- Production secrets are exposed.
- Database access is improperly privileged.
- Payment webhook verification is disabled.
- Critical runtime vulnerabilities remain unresolved.
- Required health checks fail.
- Required database migrations cannot be verified.
- Container security requirements are violated.
- Required security monitoring is unavailable without an approved exception.

The release owner MUST verify applicable security controls before deployment.

A skipped or incomplete security check MUST NOT be reported as a successful check.

## 24. Incident Response

When runtime compromise or exploitation is suspected:

1. Identify affected services and environments.
2. Restrict access or isolate affected instances where necessary.
3. Preserve relevant logs and evidence.
4. Revoke compromised credentials.
5. Review authentication and authorization activity.
6. Assess potential data exposure.
7. Identify the vulnerable runtime or application component.
8. Apply a verified fix or mitigation.
9. Redeploy through the approved release process.
10. Verify recovery and monitor for recurrence.
11. Document the incident and corrective actions.
12. Review whether affected sessions, tokens, or external integrations require revocation.

Incident handling MUST follow applicable MedOrbits security incident response procedures.

## 25. Roles and Responsibilities

| Role | Responsibility |
|—|—|
| Developer | Implement secure runtime behavior |
| API maintainer | Enforce request, authentication, and data controls |
| Frontend maintainer | Protect browser-facing application behavior and API integration |
| Worker maintainer | Secure asynchronous processing |
| Infrastructure owner | Configure runtime isolation and deployment security |
| Database administrator | Protect database access, availability, and recovery |
| Security owner | Review vulnerabilities and incidents |
| Release owner | Verify runtime security before production deployment |

Responsibilities MAY be combined, but accountability MUST remain documented.

## 26. Compliance and Enforcement

Failure to follow this policy may result in:

- Rejection of a security-sensitive change.
- Blocking of a production release.
- Restriction or suspension of affected services.
- Removal of insecure functionality.
- Revocation of compromised credentials.
- Mandatory remediation work.
- A security incident review.
- Additional security testing before deployment.

All production-bound repositories and services MUST implement applicable controls.

## 27. Compliance Checklist

### Runtime and environment

- [ ] Supported Node.js runtime configured.
- [ ] npm runtime and package-manager requirements aligned.
- [ ] Service-specific runtime requirements documented.
- [ ] Environment separation enforced.
- [ ] Production secrets protected.
- [ ] Runtime configuration validated at startup.

### Process and HTTP security

- [ ] Production processes run with least privilege.
- [ ] Child-process execution restricted.
- [ ] HTTPS and security headers configured.
- [ ] Proxy trust explicitly configured.
- [ ] CORS origins explicitly restricted.
- [ ] Public routes and HTTP methods reviewed.
- [ ] Request sizes and execution limits enforced.

### Application security

- [ ] Input validation implemented server-side.
- [ ] Authentication and authorization enforced.
- [ ] Session and cookie protections enabled.
- [ ] CSRF protections implemented where applicable.
- [ ] Database queries use safe parameterization.
- [ ] Database access follows least privilege.
- [ ] File uploads validated and access-controlled.
- [ ] Private document access authorized.
- [ ] Payment webhooks cryptographically verified.
- [ ] Webhook idempotency and replay controls implemented.

### Workers and integrations

- [ ] Background workers use dedicated credentials.
- [ ] Worker leases and heartbeats are protected.
- [ ] Duplicate job execution is handled safely.
- [ ] Rate limits and resource controls implemented.
- [ ] External network access is controlled.
- [ ] SSRF protections implemented for URL-fetching functionality.

### Operations and deployment

- [ ] Production error responses do not disclose internals.
- [ ] Sensitive information is redacted from logs.
- [ ] Monitoring and alerting configured.
- [ ] Container security controls implemented.
- [ ] Health and readiness checks configured.
- [ ] Graceful shutdown and recovery tested.
- [ ] Runtime security tests included in CI.
- [ ] Production release security gates enforced.
- [ ] Incident response procedure documented.

## 28. Policy Maintenance

This policy MUST be reviewed quarterly and whenever significant changes occur in:

- Runtime architecture.
- Node.js or npm versions.
- API endpoints.
- Authentication and authorization.
- Database access.
- Payment processing.
- Worker infrastructure.
- Container deployment.
- External integrations.
- Security threat models.
- Applicable regulatory or contractual requirements.

All amendments MUST be version-controlled and reviewed under the established MedOrbits governance process.

—

**End of Policy**

**Document ID:** MO-SEC-RUN-001  
**Version:** 2.0.0  
**Classification:** Internal Engineering & Security Policy  
**Owner:** MedOrbits Engineering & Security
