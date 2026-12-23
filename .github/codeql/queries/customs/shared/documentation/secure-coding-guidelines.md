# MedOrbits Global — Secure Coding Guidelines

**File:** `.github/codeql/queries/customs/shared/documentation/secure-coding-guidelines.md`  
**Version:** 1.0.0  
**Policy:** MO-SECURE-CODING-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This document establishes mandatory secure coding principles for software developed, maintained or integrated into MedOrbits Global.

It defines requirements for:

- Secure application architecture.
- Input validation.
- Output encoding.
- Authentication.
- Authorization.
- Session management.
- Cryptographic operations.
- Database security.
- Injection prevention.
- File handling.
- API security.
- Frontend security.
- Backend security.
- Payment security.
- Personal information protection.
- Dependency management.
- CI/CD security.
- Logging and error handling.
- Security testing.

The objective is to reduce vulnerabilities throughout the software development lifecycle and establish consistent security practices across application components.

These guidelines define engineering requirements. They do not establish that the existing application has been audited or that every requirement is currently implemented.

—

## 02. Scope

These guidelines apply to:

- MedOrbits frontend applications.
- Backend services.
- APIs.
- Database integrations.
- Authentication and authorization systems.
- File and document services.
- Payment integrations.
- Background jobs.
- Administrative interfaces.
- Deployment automation.
- GitHub Actions workflows.
- Third-party integrations.
- Supporting development and testing tools.

### 2.1 Technology coverage

| Technology | Security scope |
|—|—|
| JavaScript | Application and backend logic |
| TypeScript | Typed application and service code |
| React | Frontend rendering and state management |
| Node.js | Backend runtime and process security |
| Express 4 | API and request-handling security |
| PostgreSQL | Database and data-access security |
| GitHub Actions | CI/CD workflow security |
| Vite | Frontend build and configuration security |
| Python | Supporting services and automation |

Use the actual installed framework and library versions when applying implementation guidance.

—

## 03. Secure Coding Principles

All application code must follow these principles:

1. Secure by design.
2. Defense in depth.
3. Least privilege.
4. Fail securely.
5. Explicit trust boundaries.
6. Safe defaults.
7. Data minimization.
8. Strong authentication.
9. Server-side authorization.
10. Context-aware output encoding.
11. Parameterized database access.
12. Secure dependency management.
13. Complete security logging without secret exposure.
14. Reproducible testing.
15. Continuous security review.

Security must be considered during design, implementation, testing, deployment and maintenance.

—

## 04. Trust Boundaries and Data Classification

### 4.1 Trust boundaries

Treat data as untrusted when it originates from:

- Browser input.
- Mobile applications.
- HTTP requests.
- Uploaded documents.
- External APIs.
- Webhooks.
- Third-party integrations.
- Database records that originated from untrusted users.
- Message queues.
- Environment configuration not controlled by the application.
- GitHub Actions event payloads.

Data must not become trusted merely because it has passed through an internal application component.

### 4.2 Data classification

Use the following organizational classification.

| Classification | Examples | Protection |
|—|—|—|
| Public | Published course information | Integrity and availability |
| Internal | Non-public operational information | Controlled access |
| Confidential | Business records and restricted documents | Strong access control |
| Restricted | Authentication secrets and highly sensitive personal information | Strict access, encryption and auditability |

Classification must be determined according to actual data sensitivity and applicable legal requirements.

### 4.3 Data minimization

- Collect only necessary information.
- Avoid unnecessary copies.
- Limit retention.
- Restrict access.
- Remove information when retention is no longer justified.
- Avoid exposing sensitive information in URLs.

—

## 05. Input Validation

### 5.1 General requirements

All externally controlled input must be validated at the appropriate trust boundary.

Validation must include, where applicable:

- Data type.
- Length.
- Format.
- Allowed values.
- Numeric range.
- Encoding.
- Structural validity.
- Business rules.
- Resource limits.

### 5.2 Allowlist validation

Prefer explicit allowlists over broad denylist filtering.

Examples:

- Allowed course identifiers.
- Supported application statuses.
- Valid document types.
- Permitted workflow operations.
- Accepted payment states.

### 5.3 Server-side validation

Frontend validation improves usability but must never replace backend validation.

Every sensitive backend operation must independently validate relevant input.

### 5.4 Schema validation

Use explicit schemas for structured request bodies and configuration.

Reject unexpected or invalid structures.

### 5.5 Validation limitations

Validation is not a universal replacement for:

- Parameterized SQL.
- Output encoding.
- Authorization.
- Safe process execution.
- Secure file handling.

Use the security control appropriate to the destination and operation.

—

## 06. Output Encoding and Rendering

### 6.1 General requirements

Encode untrusted output according to its destination context.

Relevant contexts include:

- HTML body.
- HTML attributes.
- JavaScript.
- CSS.
- URLs.
- JSON.
- SQL parameters.

### 6.2 React requirements

- Prefer standard React rendering.
- Avoid unsafe HTML rendering.
- Do not pass untrusted content directly into `dangerouslySetInnerHTML`.
- Sanitize HTML when user-provided HTML is an explicitly supported requirement.
- Validate navigation destinations.
- Avoid generating executable content from user-controlled values.

### 6.3 Content Security Policy

Where supported by the deployment architecture, implement an appropriate Content Security Policy.

Review:

- `script-src`.
- `object-src`.
- `base-uri`.
- `frame-ancestors`.
- `connect-src`.
- Other directives relevant to the application.

Avoid unnecessarily broad policies.

Do not treat CSP as a substitute for secure rendering.

—

## 07. SQL Injection Prevention

### 7.1 Requirements

All database queries must use safe parameter handling.

- Use parameterized queries.
- Use prepared statements where appropriate.
- Avoid dynamic SQL construction from untrusted values.
- Validate dynamic identifiers separately.
- Restrict database account privileges.
- Review query-builder behavior.

### 7.2 PostgreSQL example

Unsafe:

```javascript
const sql = `SELECT * FROM users WHERE id = ${userId}`;
```

Safe:

```javascript
const result = await pool.query(
  ‘SELECT * FROM users WHERE id = $1’,
  [userId]
);
```

### 7.3 Dynamic identifiers

Database identifiers such as table and column names may not support ordinary parameter binding.

Use fixed mappings or strict allowlists rather than concatenating arbitrary user input.

### 7.4 Database privileges

Application database accounts must have only the privileges required for their responsibilities.

Do not use unrestricted administrative database credentials for routine application operations.

—

## 08. Command Injection Prevention

### 8.1 Requirements

Avoid shell execution involving untrusted data.

Prefer process APIs that pass executable arguments separately.

### 8.2 Node.js example

```javascript
import { execFile } from ‘node:child_process’;

execFile(
  ‘/usr/bin/example-tool’,
  [‘—input’, validatedInput],
  { shell: false },
  (error, stdout, stderr) => {
    if (error) {
      // Handle failure without exposing sensitive details.
      return;
    }

    // Process expected output.
  }
);
```

### 8.3 Additional controls

- Validate executable paths.
- Validate arguments.
- Avoid dynamic shell command construction.
- Restrict process privileges.
- Apply timeouts and resource limits.
- Avoid executing user-uploaded scripts.

—

## 09. Authentication Security

### 9.1 Authentication mechanisms

Use established authentication mechanisms.

Do not implement custom cryptographic authentication protocols without a documented security requirement and specialist review.

### 9.2 Password storage

- Never store plaintext passwords.
- Use a modern password-hashing algorithm.
- Use appropriate work factors.
- Use unique salts through the selected password-hashing implementation.
- Protect password reset tokens.
- Avoid exposing credentials in logs.

### 9.3 Token validation

Validate:

- Signature.
- Issuer.
- Audience.
- Expiration.
- Not-before claims.
- Supported algorithm.
- Expected token type.

Do not trust token claims before successful verification.

### 9.4 Session management

Use secure cookie settings where cookie-based sessions are implemented.

Review:

- `HttpOnly`.
- `Secure`.
- `SameSite`.
- Expiration.
- Session rotation.
- Logout invalidation.
- Session revocation.

### 9.5 Authentication abuse prevention

Apply suitable controls for:

- Repeated failed login attempts.
- Password reset abuse.
- Credential stuffing.
- Brute-force attempts.
- Account enumeration.

Rate limiting must be appropriate to the operation and threat model.

—

## 10. Authorization Security

Authentication establishes identity; authorization determines access.

### 10.1 Mandatory requirements

- Enforce authorization on the server.
- Apply least privilege.
- Verify access to individual resources.
- Validate ownership and delegated permissions.
- Prevent privilege escalation.
- Protect administrative operations.
- Avoid trusting client-controlled roles.

### 10.2 Object-level authorization

Every request involving a protected resource must verify that the authenticated principal has permission to access that specific resource.

Do not rely solely on a resource identifier supplied by the client.

### 10.3 Administrative access

Administrative interfaces must use explicit authorization controls.

Sensitive administrative actions should be logged with appropriate actor and operation information.

### 10.4 Authorization testing

Test:

- Authorized access.
- Unauthorized access.
- Cross-user access.
- Cross-organization access where applicable.
- Privilege escalation.
- Expired sessions.
- Revoked access.

—

## 11. Cross-Site Request Forgery

For cookie-authenticated state-changing operations:

- Apply suitable CSRF protection.
- Validate request origin where appropriate.
- Use appropriate cookie settings.
- Avoid state changes through GET requests.
- Validate sensitive operations server-side.

CORS is not a replacement for CSRF protection.

—

## 12. Server-Side Request Forgery

When an application performs server-side requests based on external input:

- Use destination allowlists.
- Restrict URL schemes.
- Validate resolved IP addresses.
- Consider IPv4 and IPv6.
- Block unauthorized internal destinations.
- Revalidate redirect destinations.
- Apply outbound network restrictions.
- Protect cloud metadata endpoints.
- Consider DNS rebinding risks.

Do not trust a URL solely because its hostname appears acceptable.

—

## 13. File and Document Security

MedOrbits may process educational documents, applications, identity records and other uploaded files.

These components require strict controls.

### 13.1 Upload validation

Validate:

- File size.
- Actual file format.
- Allowed file types.
- Content signature where appropriate.
- Filename.
- User authorization.
- Upload quotas.

Do not rely exclusively on filename extensions or client-supplied MIME types.

### 13.2 Storage

- Generate server-controlled filenames.
- Store files outside executable web roots where appropriate.
- Restrict file permissions.
- Prevent unauthorized overwrite.
- Restrict direct access.
- Avoid predictable public file URLs.
- Apply retention policies.

### 13.3 Download security

- Verify resource authorization.
- Use safe content-disposition headers.
- Avoid exposing internal filesystem paths.
- Prevent path traversal.
- Restrict cross-user document access.

### 13.4 Document processing

- Apply resource limits.
- Avoid unsafe document deserialization.
- Use isolated processing where appropriate.
- Consider malware scanning.
- Avoid executing uploaded content.

—

## 14. API Security

### 14.1 Request handling

- Validate HTTP methods.
- Validate request bodies.
- Enforce content-type expectations.
- Apply request-size limits.
- Apply appropriate rate limits.
- Use consistent error handling.

### 14.2 CORS

Configure explicit trusted origins.

Avoid wildcard origins when credentialed access is required.

Do not use CORS as an authorization mechanism.

### 14.3 API authorization

- Protect sensitive routes.
- Verify resource-level access.
- Restrict administrative endpoints.
- Enforce role and permission checks on the server.
- Protect sensitive state-changing operations.

### 14.4 Error responses

Avoid exposing:

- Stack traces.
- SQL statements.
- Database connection details.
- Internal file paths.
- Secrets.
- Authentication implementation details.

Use consistent error responses while preserving secure internal diagnostics.

—

## 15. Node.js and Express 4 Security

### 15.1 Runtime security

- Use supported Node.js releases.
- Keep dependencies maintained.
- Avoid unnecessary runtime privileges.
- Avoid unsafe dynamic evaluation.
- Restrict filesystem and process access.
- Protect environment configuration.

### 15.2 Express configuration

- Configure appropriate security headers.
- Validate request bodies.
- Restrict request sizes.
- Apply suitable rate limiting.
- Configure CORS explicitly.
- Protect sensitive routes.
- Use consistent error-handling middleware.

### 15.3 Express 4 asynchronous errors

The application uses Express 4.

Asynchronous route-handler failures must be passed to error-handling middleware through an appropriate wrapper or explicit error handling.

Do not assume Express 5 automatically forwards rejected asynchronous route handlers.

### 15.4 Static file handling

Expose only intentionally public directories.

Do not expose:

- Environment files.
- Database backups.
- Private uploads.
- Internal configuration.
- Source-control metadata.
- Application secrets.
- Private operational reports.

—

## 16. Frontend Security

### 16.1 React application

- Use safe rendering APIs.
- Avoid unsafe HTML injection.
- Validate external URLs.
- Avoid embedding credentials.
- Protect sensitive state.
- Avoid trusting browser-side authorization.
- Keep dependencies updated.

### 16.2 Vite configuration

- Do not expose private secrets through frontend environment variables.
- Treat variables exposed through the build as public.
- Review build-time configuration.
- Protect source maps according to the deployment policy.
- Validate production build outputs.

### 16.3 Browser storage

Do not store highly sensitive credentials or personal information in browser storage without an explicitly reviewed security design.

Review the risks of:

- Local storage.
- Session storage.
- IndexedDB.
- Cookies.

### 16.4 Navigation

Validate redirect destinations and external links.

Avoid open redirects and untrusted URL construction.

—

## 17. Database Security

### 17.1 Connection security

- Protect database credentials.
- Use encrypted connections where required.
- Restrict database network access.
- Validate TLS configuration.
- Avoid exposing connection strings.

### 17.2 Transactions

- Use transactions for operations requiring atomicity.
- Handle rollback failures.
- Prevent inconsistent multi-step updates.
- Review concurrency behavior.
- Apply appropriate isolation where required.

### 17.3 Database migrations

- Review schema changes.
- Validate migration compatibility.
- Protect existing data.
- Test rollback or forward-recovery procedures.
- Avoid destructive production migrations without approval.

### 17.4 Backups

- Protect backup access.
- Encrypt backups where required.
- Verify backup integrity.
- Test restoration.
- Apply retention requirements.
- Protect backup credentials.

A backup that has not been restored and tested must not be described as recovery-verified.

—

## 18. Cryptography

### 18.1 General requirements

Use established, maintained cryptographic libraries.

Do not invent cryptographic algorithms.

### 18.2 Key management

- Protect private keys.
- Use appropriate secret-management systems.
- Rotate keys according to policy.
- Restrict key access.
- Avoid storing keys in source control.
- Separate keys across environments where appropriate.

### 18.3 Randomness

Use cryptographically secure random number generation for:

- Session identifiers.
- Reset tokens.
- Security-sensitive nonces.
- Other authentication-related values.

Do not use ordinary non-cryptographic randomness for security tokens.

### 18.4 Encryption

Use authenticated encryption where appropriate.

Document:

- Algorithm.
- Key management.
- Nonce or IV requirements.
- Rotation process.
- Recovery considerations.

—

## 19. Payment Security

Payment-related application components must follow the payment provider’s official integration requirements.

### 19.1 Payment verification

- Verify provider signatures.
- Validate transaction identifiers.
- Verify transaction amount and currency.
- Verify payment state server-side.
- Do not trust frontend payment success messages.
- Protect webhook endpoints.

### 19.2 Webhooks

- Verify authenticity.
- Handle duplicate delivery safely.
- Apply idempotency.
- Validate event type.
- Record processing results.
- Avoid logging sensitive payload information.

### 19.3 Transaction consistency

- Prevent duplicate payment processing.
- Maintain consistent payment states.
- Reconcile provider and application records.
- Preserve transaction auditability.

### 19.4 Sensitive payment data

Avoid storing payment credentials or other sensitive payment data unless the architecture and applicable compliance requirements explicitly permit it.

Use provider-hosted or tokenized payment mechanisms where appropriate.

—

## 20. Personal Information Protection

### 20.1 Collection

Collect only information required for a defined business purpose.

### 20.2 Processing

- Restrict access.
- Validate processing authorization.
- Protect information in transit and at rest.
- Apply retention controls.
- Avoid unnecessary duplication.

### 20.3 Logging

Never log passwords, access tokens or private keys.

Redact or minimize sensitive personal information in operational logs.

### 20.4 Document confidentiality

Application documents must be accessible only to authorized users and personnel.

Document access must be independently authorized rather than inferred from knowledge of a file URL.

### 20.5 Privacy compliance

Assess applicable privacy and data-protection requirements based on the actual processing activities, jurisdictions and services.

Do not claim regulatory compliance solely because these guidelines exist.

—

## 21. Logging and Monitoring

### 21.1 Security events

Log relevant events such as:

- Authentication failures.
- Authorization failures.
- Administrative operations.
- Permission changes.
- Sensitive document access.
- Security configuration changes.
- Payment verification failures.
- Suspicious API activity.

### 21.2 Log integrity

Protect logs against unauthorized modification and deletion.

### 21.3 Log content

Include useful context without exposing secrets.

Use appropriate identifiers and timestamps.

### 21.4 Error handling

- Record internal diagnostic details securely.
- Return safe client-facing messages.
- Avoid swallowing important security failures.
- Avoid disclosing implementation details.

### 21.5 Monitoring

Establish monitoring for security-relevant events and operational failures.

Monitoring requirements must be defined according to the actual deployed architecture.

—

## 22. Dependency and Supply-Chain Security

### 22.1 Dependency management

- Maintain dependency manifests.
- Maintain lock files.
- Review direct and transitive dependencies.
- Use maintained packages.
- Remove unnecessary dependencies.
- Review package provenance where practical.

### 22.2 Vulnerability management

Run appropriate dependency audits.

Investigate findings before applying major dependency upgrades.

Do not automatically apply breaking updates to production dependencies.

### 22.3 Installation security

- Use trusted package registries.
- Protect package publishing credentials.
- Review lifecycle scripts.
- Avoid executing untrusted packages.
- Restrict CI dependency installation permissions.

### 22.4 Supply-chain traceability

Where practical, maintain:

- Software bill of materials.
- Build provenance.
- Dependency inventory.
- Release artifact checksums.
- Approved source revisions.

—

## 23. GitHub Actions and CI/CD Security

### 23.1 Workflow permissions

- Use least-privilege permissions.
- Set explicit workflow permissions.
- Restrict job-level permissions.
- Avoid unnecessary write access.

### 23.2 Action references

- Review third-party actions.
- Pin actions to immutable commit references according to policy.
- Review updates before adoption.
- Verify action provenance.

### 23.3 Untrusted workflow input

- Avoid direct interpolation of untrusted event values into shell scripts.
- Use safe argument handling.
- Validate input.
- Separate trusted and untrusted execution contexts.

### 23.4 Secrets

- Use approved secret-management mechanisms.
- Avoid printing secrets.
- Avoid storing secrets in artifacts.
- Rotate exposed credentials.
- Restrict secret access.

### 23.5 Pull request workflows

Review privileged workflow triggers carefully.

Do not allow untrusted pull request code to execute in a privileged context with access to sensitive secrets or unnecessary write permissions.

### 23.6 Release integrity

- Protect release permissions.
- Verify source revision.
- Verify build artifacts.
- Preserve release evidence.
- Restrict production deployment access.
- Require appropriate approvals.

—

## 24. Error Handling and Resilience

### 24.1 Fail securely

Security-sensitive operations must fail closed where appropriate.

Examples include:

- Authorization checks.
- Payment verification.
- Token validation.
- Access to confidential documents.
- Administrative actions.

### 24.2 Resource controls

Apply suitable limits to:

- Request size.
- Upload size.
- Execution time.
- Database connections.
- Concurrent operations.
- Background processing.
- External network calls.

### 24.3 External service failures

- Use explicit timeouts.
- Validate external responses.
- Avoid trusting malformed data.
- Handle retries safely.
- Avoid leaking credentials in failure messages.

### 24.4 Availability protection

Review denial-of-service risks, resource exhaustion and expensive unbounded operations.

—

## 25. Security Testing Requirements

Every material security-sensitive implementation must undergo appropriate testing.

### 25.1 Unit tests

Test individual validation, authorization and security-control functions.

### 25.2 Integration tests

Test security behavior across connected components.

### 25.3 Negative tests

Verify rejection of unauthorized, malformed and unsafe input.

### 25.4 Regression tests

Add regression coverage for confirmed security vulnerabilities.

### 25.5 Static analysis

Use CodeQL and other approved static-analysis tools.

### 25.6 Dynamic testing

Where appropriate, use controlled security testing against non-production environments.

### 25.7 Test data

Avoid real production secrets and unnecessary personal information in test fixtures.

—

## 26. Code Review Checklist

### Input and output

- [ ] External input is validated.
- [ ] Output encoding is context-aware.
- [ ] Unsafe dynamic execution is avoided.
- [ ] SQL uses safe parameter handling.
- [ ] File paths are safely constrained.
- [ ] External URLs are validated.

### Identity and access

- [ ] Authentication is implemented securely.
- [ ] Authorization is server-side.
- [ ] Resource-level access is checked.
- [ ] Session handling is secure.
- [ ] Administrative access is restricted.

### Data protection

- [ ] Secrets are not hardcoded.
- [ ] Sensitive data is protected.
- [ ] Logs do not expose credentials.
- [ ] File access is authorized.
- [ ] Retention is considered.

### Infrastructure

- [ ] Dependencies are reviewed.
- [ ] Workflow permissions are restricted.
- [ ] External actions are reviewed.
- [ ] Database access is restricted.
- [ ] Error handling is secure.

### Verification

- [ ] Relevant tests exist.
- [ ] Security regression tests pass.
- [ ] Static analysis has been reviewed.
- [ ] Findings are documented.
- [ ] Required approvals are recorded.

—

## 27. Secure Coding Violation Management

When a secure coding violation is identified:

1. Record the finding.
2. Identify the affected component.
3. Assess severity and impact.
4. Determine root cause.
5. Assign an owner.
6. Define the remediation.
7. Implement the correction.
8. Run relevant tests.
9. Repeat applicable security analysis.
10. Review the result.
11. Preserve evidence.
12. Close or formally accept the residual risk.

A finding must not be closed merely because the corresponding CodeQL query was disabled or suppressed.

—

## 28. Security Exception Management

Exceptions must be documented and approved.

Each exception must include:

- Finding or requirement reference.
- Technical justification.
- Business justification.
- Residual risk.
- Compensating controls.
- Responsible owner.
- Approval authority.
- Review date.
- Expiry or reassessment condition.

Exceptions must be reviewed periodically.

Do not use an exception to conceal an unresolved critical security defect.

—

## 29. Security Evidence

Recommended evidence includes:

- Code review records.
- Security test results.
- CodeQL findings.
- SARIF reports.
- Dependency audit results.
- Configuration reviews.
- Remediation records.
- Risk acceptance records.
- Release approvals.

Evidence must be:

- Traceable.
- Reproducible.
- Protected.
- Associated with a source revision.
- Free from unnecessary secrets and personal information.

—

## 30. Maintenance

Review these guidelines when:

- The application architecture changes.
- Runtime versions change.
- Frameworks or dependencies change.
- New security vulnerabilities are identified.
- Authentication architecture changes.
- Payment integrations change.
- New data-processing activities are introduced.
- CodeQL coverage changes.
- Legal or regulatory requirements change.

Updates must be reviewed by the responsible security owner.

—

## 31. References

Use official documentation and recognized security standards.

### Application security

- OWASP Cheat Sheet Series: https://cheatsheetseries.owasp.org/
- OWASP Top 10: https://owasp.org/www-project-top-ten/
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/

### Secure development

- NIST Secure Software Development Framework: https://csrc.nist.gov/Projects/ssdf
- CWE: https://cwe.mitre.org/
- CodeQL documentation: https://codeql.github.com/docs/

### Technology documentation

- Node.js security: https://nodejs.org/en/learn/getting-started/security-best-practices
- Express security best practices: https://expressjs.com/en/advanced/best-practice-security.html
- React documentation: https://react.dev/
- PostgreSQL documentation: https://www.postgresql.org/docs/

### CI/CD security

- GitHub Actions security hardening: https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions

Use the documentation corresponding to the actual installed versions.

—

## 32. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-SECURE-CODING-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All MedOrbits Global development teams and approved contributors must follow these secure coding guidelines within their applicable responsibilities.

Security requirements must be incorporated into design, development, review, testing and release processes.

Compliance must be established through actual implementation evidence and appropriate security verification, not through documentation alone.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Build securely. Validate continuously. Protect every trust boundary.*
