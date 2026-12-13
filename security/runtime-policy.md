MedOrbits — Runtime Security Policy

Document ID: MO-SEC-RUN-001
Version: 1.0.0
Status: Proposed policy
Owner: MedOrbits Engineering & Security
Effective Date: 2026-12-13
Review Frequency: Quarterly and after significant security incidents

⸻

1. Purpose

This policy defines security requirements for executing MedOrbits applications and services across development, testing, staging, and production environments.

Its objectives are to:

* Protect applications against runtime exploitation.
* Prevent unauthorized access and privilege escalation.
* Secure HTTP requests, API endpoints, and background processes.
* Protect application memory, data, and execution resources.
* Establish consistent authentication and authorization requirements.
* Reduce the impact of application failures and security incidents.
* Ensure secure runtime configuration and production operations.

2. Scope

This policy applies to:

* Node.js applications and API services.
* Express.js applications and middleware.
* Background workers and scheduled tasks.
* Authentication and authorization services.
* Payment and webhook endpoints.
* File uploads and document processing.
* Database connections and query execution.
* External API integrations.
* Docker containers and production processes.
* Server-side rendering and application runtimes.
* CI/CD execution environments.

All runtime components MUST comply with the controls applicable to their functionality.

3. Runtime Baseline

MedOrbits Node.js applications MUST use supported, security-maintained runtime versions.

The root application baseline is:

Component	Requirement
Node.js	>=22.13.0
npm	>=10.8.0
Application module system	ESM at root
API module system	CommonJS where declared by /api/package.json
Production mode	NODE_ENV=production

Service-specific manifests MAY establish stricter compatible requirements.

Runtime versions MUST remain consistent across:

* package.json.
* .nvmrc.
* CI workflows.
* Docker images.
* Hosting configuration.
* Development documentation.

End-of-life runtime releases MUST NOT be used in production.

4. Runtime Environment Isolation

Development, testing, staging, and production MUST remain logically separated.

Requirements:

* Production credentials MUST NOT be available to untrusted development processes.
* Testing MUST use synthetic or appropriately sanitized data.
* Production databases MUST NOT be used for routine testing.
* Production administrative access MUST be restricted.
* External integrations MUST use environment-specific credentials.
* Runtime configuration MUST be validated before application startup.

A service MUST fail safely when required security configuration is missing or invalid.

5. Process Execution and Privileges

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

Where child processes are necessary:

* Use fixed executable paths.
* Pass arguments separately rather than constructing shell commands.
* Validate arguments against strict allowlists.
* Apply timeouts and resource limits.
* Restrict the process environment.
* Capture output safely.
* Avoid inheriting privileged credentials.

6. HTTP and API Security

All public HTTP endpoints MUST implement appropriate security controls.

6.1 Transport security

Production services MUST:

* Use HTTPS.
* Redirect HTTP to HTTPS where applicable.
* Use secure transport configurations.
* Avoid exposing internal service ports publicly.
* Protect sensitive headers and cookies.
* Use appropriate proxy trust settings.

Applications behind reverse proxies MUST configure proxy trust explicitly according to their infrastructure.

Do not blindly trust forwarded IP or protocol headers from untrusted clients.

6.2 Security headers

Use an established security middleware such as Helmet where appropriate.

Configure headers based on application requirements, including:

* Content-Security-Policy.
* Strict-Transport-Security.
* X-Content-Type-Options.
* Referrer-Policy.
* Frame protection.
* Permissions-Policy.

Security headers MUST be tested against required application functionality.

6.3 CORS

CORS MUST use explicitly approved origins.

Requirements:

* Do not use unrestricted wildcard origins with credentials.
* Validate origin values against an allowlist.
* Restrict allowed methods and headers.
* Avoid exposing unnecessary response headers.
* Handle preflight requests correctly.
* Reject unauthorized cross-origin requests where appropriate.

CORS MUST NOT be treated as an authentication or authorization mechanism.

7. Request Validation and Input Handling

All untrusted input MUST be validated before application processing.

This includes:

* URL parameters.
* Query parameters.
* Request headers.
* Request bodies.
* Cookies.
* Uploaded files.
* Webhook payloads.
* External service responses.
* User-provided search and filter expressions.

Requirements:

1. Validate inputs using explicit schemas.
2. Reject malformed or unsupported data.
3. Enforce maximum request sizes.
4. Normalize data where appropriate.
5. Use parameterized database queries.
6. Prevent mass-assignment vulnerabilities.
7. Avoid trusting client-provided roles or permissions.
8. Sanitize output according to its destination context.

Validation MUST occur on the server even when equivalent browser-side validation exists.

8. Authentication and Authorization

All protected resources MUST require appropriate authentication.

Authentication requirements:

* Use established password-hashing algorithms such as Argon2id or bcrypt with appropriately configured parameters.
* Never store plaintext passwords.
* Use secure session or token management.
* Protect authentication credentials during transmission.
* Apply rate limits to login and account recovery endpoints.
* Implement appropriate session expiration.
* Revoke sessions or tokens when necessary.
* Protect password-reset and account-verification flows.

Authorization requirements:

* Enforce permissions on the server.
* Apply role-based or policy-based access control.
* Deny access by default.
* Verify ownership and tenant boundaries for protected records.
* Prevent insecure direct object references.
* Require additional authorization for administrative actions.
* Log security-relevant authorization failures.

A valid authenticated session MUST NOT automatically grant access to every resource.

9. Session and Cookie Security

Session cookies MUST use appropriate security attributes.

Production session cookies SHOULD include:

* Secure
* HttpOnly
* Appropriate SameSite configuration.
* Restricted path and domain settings where appropriate.

Additional requirements:

* Use cryptographically secure session identifiers.
* Regenerate session identifiers after authentication or privilege changes.
* Expire inactive sessions according to the application’s risk profile.
* Invalidate sessions on logout.
* Protect against session fixation and CSRF.
* Store session data securely.
* Do not expose session identifiers in URLs or logs.

Session secrets MUST be obtained from protected environment configuration.

10. Database Runtime Security

Database operations MUST follow secure access and query practices.

Requirements:

* Use dedicated application database accounts.
* Apply least-privilege permissions.
* Use parameterized queries or safe query-builder methods.
* Avoid string concatenation for SQL statements.
* Restrict database network access.
* Use encrypted connections where supported.
* Apply connection limits and query timeouts.
* Handle connection failures safely.
* Avoid returning internal database errors to clients.
* Keep database credentials outside source code.

Production schema migrations MUST be version-controlled and executed through an approved deployment process.

Applications MUST NOT perform unrestricted schema changes during ordinary request handling.

11. File Upload and Document Processing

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

Document-processing workers SHOULD operate with restricted permissions and isolated storage access.

Sensitive documents MUST NOT be exposed through predictable public URLs.

12. Payment and Webhook Runtime Security

Payment operations MUST be performed and verified server-side.

Requirements:

* Verify provider webhook signatures.
* Use raw request bodies where the provider’s signature-verification protocol requires them.
* Validate event types and required fields.
* Implement idempotency.
* Prevent replay and duplicate processing.
* Verify payment status with the payment provider where necessary.
* Never trust browser-supplied payment success indicators.
* Avoid logging secret keys or sensitive payment data.
* Restrict payment administration endpoints.

Webhook processing SHOULD acknowledge valid events promptly and use durable asynchronous processing for longer-running tasks.

Failed webhook processing MUST be recoverable without creating duplicate financial operations.

13. Background Workers and Scheduled Jobs

Workers MUST be secured independently from public HTTP services.

Requirements:

* Use dedicated service credentials.
* Restrict database permissions.
* Validate job payloads.
* Enforce job timeouts.
* Limit concurrency and resource consumption.
* Implement bounded retries.
* Use durable job state.
* Handle duplicate delivery safely.
* Recover abandoned jobs.
* Prevent untrusted job types from selecting arbitrary handlers.
* Support graceful shutdown.
* Avoid exposing worker administration endpoints publicly.

Jobs that perform external actions MUST use idempotency controls wherever possible.

Worker lease and heartbeat mechanisms MUST be designed to prevent multiple workers from simultaneously processing the same leased job.

14. Rate Limiting and Resource Protection

Public endpoints MUST use appropriate resource controls.

Apply limits to:

* Authentication attempts.
* Password recovery.
* Registration.
* Search requests.
* File uploads.
* Payment operations.
* Public API endpoints.
* Expensive report generation.
* AI-powered functionality.
* Webhook processing where appropriate.

Resource controls SHOULD include:

* Request rate limits.
* Request body limits.
* Connection limits.
* Database query timeouts.
* Worker concurrency limits.
* Execution timeouts.
* Memory constraints.
* Queue depth limits.

Rate-limit policies MUST account for legitimate users, proxies, and shared network addresses.

Do not rely exclusively on in-memory rate limiting when multiple application instances require a shared enforcement mechanism.

15. Error Handling

Runtime errors MUST be handled without exposing sensitive internal details.

Production responses MUST NOT disclose:

* Stack traces.
* Database connection strings.
* Internal filesystem paths.
* Secret values.
* Access tokens.
* Session identifiers.
* Internal infrastructure details.
* Unnecessary dependency or framework information.

Requirements:

* Use centralized error-handling middleware.
* Assign appropriate HTTP status codes.
* Return consistent error response structures.
* Include correlation identifiers where appropriate.
* Record useful diagnostic information securely.
* Handle asynchronous errors.
* Prevent unhandled promise rejections.
* Avoid swallowing critical exceptions silently.

Unexpected fatal errors MUST trigger controlled process termination and supervised restart where appropriate.

A process MUST NOT continue operating in an unknown or corrupted security state.

16. Logging and Runtime Monitoring

Runtime logging MUST support operational and security monitoring.

Logs SHOULD capture:

* Timestamp.
* Service and environment.
* Severity level.
* Request or correlation ID.
* Relevant operation.
* Outcome.
* Error category.
* Security-relevant actor identifier where appropriate.

Sensitive data MUST be redacted.

Monitoring SHOULD cover:

* Application availability.
* Error rates.
* Authentication failures.
* Authorization failures.
* Suspicious request patterns.
* Database connectivity.
* Worker health.
* Queue backlogs.
* Memory and CPU usage.
* Unusual restart activity.
* External integration failures.

Logs and monitoring systems MUST have appropriate access controls and retention policies.

17. External API and Network Access

Outbound network access MUST be restricted to necessary services where infrastructure supports it.

Requirements:

* Use HTTPS for external integrations.
* Validate remote service certificates.
* Apply connection and response timeouts.
* Validate external responses.
* Avoid blindly following redirects.
* Restrict access to internal network addresses when handling user-supplied URLs.
* Prevent server-side request forgery (SSRF).
* Avoid exposing internal service metadata.
* Use bounded retries with backoff.

User-supplied URLs MUST NOT be fetched without strict validation and network restrictions.

18. Cryptography

Use established cryptographic libraries and secure algorithms.

Requirements:

* Use cryptographically secure random number generation.
* Use approved password-hashing algorithms.
* Protect encryption keys separately from encrypted data.
* Avoid hardcoded cryptographic keys.
* Use authenticated encryption where appropriate.
* Do not implement custom cryptographic algorithms.
* Use secure key rotation procedures.
* Avoid obsolete algorithms and insecure protocol versions.

Cryptographic configuration MUST be reviewed whenever authentication, document encryption, or payment functionality changes.

19. Docker and Container Runtime

Production containers SHOULD:

* Use maintained base images.
* Run as non-root users.
* Include only necessary runtime packages.
* Exclude development dependencies where appropriate.
* Avoid storing secrets in image layers.
* Use read-only filesystems where feasible.
* Apply CPU and memory limits.
* Expose only required ports.
* Include appropriate health checks.
* Receive security updates regularly.

Container health checks MUST verify meaningful application readiness, not merely that a process exists.

20. Graceful Shutdown and Recovery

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

21. Runtime Security Testing

Security controls MUST be tested during development and release validation.

Recommended tests include:

* Authentication and authorization tests.
* Input-validation tests.
* Rate-limit tests.
* Session-security tests.
* CSRF and CORS tests.
* SQL injection tests.
* File-upload validation tests.
* Webhook signature tests.
* SSRF protection tests.
* Error-response disclosure tests.
* Worker retry and duplicate-processing tests.
* Graceful-shutdown tests.
* Container security checks.

Security tests MUST use authorized test environments and synthetic data.

22. Production Release Requirements

A production deployment MUST NOT proceed when:

* Required security configuration is missing.
* Unsupported runtime versions are detected.
* Authentication or authorization controls are disabled unexpectedly.
* Critical security tests fail.
* Unapproved public endpoints are exposed.
* Required request limits are missing.
* Production secrets are exposed.
* Database access is improperly privileged.
* Payment webhook verification is disabled.
* Critical runtime vulnerabilities remain unresolved.
* Required health checks fail.

The release owner MUST verify the applicable security controls before deployment.

23. Incident Response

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

24. Roles and Responsibilities

Role	Responsibility
Developer	Implement secure runtime behavior
API maintainer	Enforce request, authentication, and data controls
Worker maintainer	Secure asynchronous processing
Infrastructure owner	Configure runtime isolation and deployment security
Security owner	Review vulnerabilities and incidents
Release owner	Verify runtime security before production deployment

Responsibilities may be combined, but accountability MUST remain documented.

25. Compliance Checklist

* [ ]	Supported Node.js runtime configured.
* [ ]	Environment separation enforced.
* [ ]	Production processes run with least privilege.
* [ ]	HTTPS and security headers configured.
* [ ]	CORS origins explicitly restricted.
* [ ]	Input validation implemented server-side.
* [ ]	Authentication and authorization enforced.
* [ ]	Session and cookie protections enabled.
* [ ]	Database queries use safe parameterization.
* [ ]	File uploads validated and access-controlled.
* [ ]	Payment webhooks cryptographically verified.
* [ ]	Background workers use durable and idempotent processing.
* [ ]	Rate limits and resource controls implemented.
* [ ]	Production error responses do not disclose internals.
* [ ]	Sensitive information is redacted from logs.
* [ ]	External network access is controlled.
* [ ]	Container security controls implemented.
* [ ]	Graceful shutdown and recovery tested.
* [ ]	Runtime security tests included in CI.
* [ ]	Production release security gates enforced.

26. Policy Maintenance

This policy MUST be reviewed quarterly and whenever significant changes occur in:

* Runtime architecture.
* Node.js versions.
* API endpoints.
* Authentication and authorization.
* Database access.
* Payment processing.
* Worker infrastructure.
* Container deployment.
* External integrations.
* Security threat models.

All amendments MUST be version-controlled and reviewed under the established MedOrbits governance process.

⸻

End of Policy

Document ID: MO-SEC-RUN-001
Classification: Internal Engineering & Security Policy
Owner: MedOrbits Engineering & Security