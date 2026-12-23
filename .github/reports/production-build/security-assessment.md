# MEDORBITS GLOBAL
# Production Security Assessment

**File:** `.github/reports/production-build/security-assessment.md`  
**Document Version:** 1.0.0  
**Project Version:** 3.2.3  
**Classification:** Internal Security Documentation  
**Assessment Type:** Application, Infrastructure and CI/CD Security  
**Assessment Status:** NOT VERIFIED  
**Last Updated:** 2026-12-22

—

## 1. Executive Summary

This document establishes the security assessment framework for MedOrbits Global.

The assessment covers:

- Application security.
- Authentication and authorization.
- API and input validation.
- Database security.
- File and document handling.
- Payment integration.
- Session and credential management.
- Dependency and supply-chain security.
- GitHub Actions and repository security.
- Container security.
- Logging, monitoring and incident response.
- Backup and recovery controls.
- Privacy and sensitive data protection.

This document defines security requirements and verification procedures. It does not represent a completed penetration test, independent security audit, compliance certification, or verified production security assessment.

**Current assessment result: NOT VERIFIED.**

## 2. Project Security Context

| Component | Technology |
|—|—|
| Backend | Node.js and Express 4 |
| Frontend | React 19 |
| Frontend build | Vite |
| Frontend routing | React Router 7 |
| Database | PostgreSQL |
| Module system | ESM |
| Package manager | npm |
| CI/CD | GitHub Actions |
| Container registry | GitHub Container Registry |
| Production domain | `https://medorbits.in` |
| Backend entry point | `server.js` |
| Frontend workspace | `apps/web` |
| Core source directory | `src` |

Security controls must be verified against the actual deployed configuration, not just source code or documentation.

## 3. Assessment Status Definitions

| Status | Meaning |
|—|—|
| NOT ASSESSED | Assessment has not started. |
| NOT VERIFIED | No sufficient evidence is available. |
| PASS | Control was tested and met its acceptance criteria. |
| FAIL | Control failed its acceptance criteria. |
| PARTIAL | Control exists but has incomplete coverage. |
| BLOCKED | Assessment could not be completed. |
| NOT APPLICABLE | Control does not apply, with documented justification. |
| ACCEPTED RISK | Authorized risk acceptance has been recorded. |

A configured security feature must not be treated as effective until its behavior has been verified.

## 4. Risk Classification

| Rating | Description | Required response |
|—|—|—|
| CRITICAL | Severe compromise, credential exposure, unauthorized access, or major data breach risk | Immediate containment; block release |
| HIGH | Significant vulnerability affecting security or data integrity | Remediate before release |
| MEDIUM | Meaningful security weakness with limited impact or compensating controls | Remediate or formally approve exception |
| LOW | Limited exposure or defense-in-depth improvement | Track and schedule |
| INFO | Security observation or recommendation | Review as appropriate |

Risk priority should consider exploitability, exposure, affected data, privileges required, and potential business impact. Scanner severity alone is insufficient.

—

## 5. Security Governance and Ownership

Security responsibilities must be assigned before production release.

| Responsibility | Expected owner |
|—|—|
| Security policy | Engineering leadership |
| Application security | Backend/frontend engineering |
| Authentication and authorization | Application engineering |
| Database security | Database administrator or designated engineer |
| Infrastructure security | Infrastructure administrator |
| CI/CD security | DevOps engineering |
| Dependency security | Repository maintainers |
| Incident response | Designated security owner |
| Privacy and data handling | Authorized privacy/compliance owner |

No security exception should be approved solely by the person responsible for introducing the risk when independent approval is required by organizational policy.

## 6. Authentication Security

### 6.1 Required controls

- Secure account registration and login.
- Passwords stored using an approved adaptive password-hashing algorithm.
- No plaintext password storage.
- No reversible password encryption as a substitute for password hashing.
- Login rate limiting.
- Protection against credential stuffing.
- Secure password reset tokens.
- Expiring and single-use password reset links.
- Email or other verification where required.
- Account enumeration resistance.
- Secure logout and session invalidation.
- Multi-factor authentication for privileged accounts where supported.
- Reauthentication for sensitive account operations where appropriate.

### 6.2 Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| AUTH-001 | Password hashing | Inspect implementation and stored hashes | CRITICAL |
| AUTH-002 | Login validation | Test invalid and valid credentials | HIGH |
| AUTH-003 | Login throttling | Repeated authentication attempts | HIGH |
| AUTH-004 | Password reset | Expiry and single-use tests | HIGH |
| AUTH-005 | Session invalidation | Logout and session reuse tests | HIGH |
| AUTH-006 | MFA for privileged users | Configuration and login tests | HIGH |
| AUTH-007 | Account enumeration | Response comparison | MEDIUM |
| AUTH-008 | Brute-force protection | Controlled security testing | HIGH |
| AUTH-009 | Credential exposure | Logs and repository inspection | CRITICAL |

### 6.3 Acceptance criteria

Authentication must fail closed. Invalid, expired, revoked, or improperly signed credentials must not grant access.

## 7. Authorization and Access Control

### Required controls

- Enforce authorization on the server.
- Deny access by default.
- Verify permissions for every protected resource.
- Enforce ownership checks on user-specific records.
- Separate student, applicant, counselor, recruiter, administrator, and other applicable roles.
- Restrict privileged administrative actions.
- Prevent privilege escalation.
- Protect internal APIs from direct unauthorized access.
- Do not rely on frontend route guards as the primary security control.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| RBAC-001 | Server-side role enforcement | Role-based API tests | CRITICAL |
| RBAC-002 | Resource ownership | Cross-account access tests | CRITICAL |
| RBAC-003 | Administrative access | Privilege boundary tests | CRITICAL |
| RBAC-004 | Default-deny behavior | Unauthenticated and unauthorized tests | CRITICAL |
| RBAC-005 | Role modification | Privilege escalation tests | CRITICAL |
| RBAC-006 | API permission checks | Direct endpoint tests | HIGH |
| RBAC-007 | Sensitive action authorization | Transaction and account tests | HIGH |

### Acceptance criteria

A user must never access or modify another user’s private application, documents, payments, profile, or account records without explicit authorization.

## 8. API and Input Security

### Required controls

- Validate all untrusted input on the server.
- Apply schema-based request validation where appropriate.
- Reject unexpected fields in sensitive operations.
- Apply request body size limits.
- Use parameterized database queries.
- Avoid dynamic SQL construction from user input.
- Encode output according to its destination context.
- Prevent SQL injection.
- Prevent cross-site scripting.
- Prevent server-side request forgery where external URLs are accepted.
- Validate pagination, sorting, filtering, and search parameters.
- Apply API rate limits.
- Use safe and consistent error responses.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| API-SEC-001 | Request schema validation | Invalid payload tests | HIGH |
| API-SEC-002 | SQL injection protection | Controlled injection tests | CRITICAL |
| API-SEC-003 | XSS prevention | Input/output security tests | HIGH |
| API-SEC-004 | SSRF protection | URL input and outbound request tests | HIGH |
| API-SEC-005 | Request size limits | Oversized request tests | MEDIUM |
| API-SEC-006 | API rate limiting | Controlled request tests | HIGH |
| API-SEC-007 | Error disclosure | Error response inspection | MEDIUM |
| API-SEC-008 | HTTP method restrictions | Unsupported method tests | MEDIUM |
| API-SEC-009 | Pagination limits | Boundary-value tests | MEDIUM |
| API-SEC-010 | Content-type enforcement | Invalid content-type tests | MEDIUM |

### Acceptance criteria

Malformed or malicious input must not cause unauthorized data access, arbitrary command execution, database compromise, or uncontrolled resource consumption.

## 9. Web Application Security

### Required controls

- HTTPS for all production application traffic.
- Secure HTTP security headers.
- Appropriate Content Security Policy.
- Secure cookie configuration where cookies are used.
- CSRF protection where cookie-based authentication and cross-site request risks apply.
- Safe frontend rendering.
- No secrets embedded in frontend bundles.
- Restricted CORS origins.
- Secure redirect handling.
- Safe handling of external links.
- Dependency and asset integrity controls where applicable.

### Security header review

Review the following headers and configure policies appropriate to the deployed application:

| Header | Purpose |
|—|—|
| `Strict-Transport-Security` | Enforce HTTPS |
| `Content-Security-Policy` | Restrict content execution and loading |
| `X-Content-Type-Options` | Prevent MIME sniffing |
| `Referrer-Policy` | Control referrer information |
| `Permissions-Policy` | Restrict browser capabilities |
| `frame-ancestors` in CSP | Control framing and clickjacking exposure |

Do not blindly copy a restrictive CSP without testing the application’s required scripts, styles, payment integrations, and external resources.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| WEB-SEC-001 | HTTPS enforcement | HTTP-to-HTTPS behavior | HIGH |
| WEB-SEC-002 | Security headers | Response inspection | HIGH |
| WEB-SEC-003 | CSP | Browser security testing | HIGH |
| WEB-SEC-004 | CSRF protection | Cross-site request tests | HIGH |
| WEB-SEC-005 | XSS prevention | Browser security tests | HIGH |
| WEB-SEC-006 | Clickjacking protection | Framing tests | MEDIUM |
| WEB-SEC-007 | Frontend secret exposure | Production bundle inspection | CRITICAL |
| WEB-SEC-008 | CORS policy | Origin testing | HIGH |

## 10. Database Security

### Required controls

- PostgreSQL access restricted to authorized application services.
- Separate database roles for application, migration, and administrative operations.
- Least-privilege database permissions.
- Strong database authentication.
- TLS for remote database connections where supported and required.
- Parameterized SQL queries.
- Protected connection strings.
- Safe database error handling.
- Controlled schema migrations.
- Verified backup and restoration procedures.
- Database audit logging appropriate to risk.
- Protection of sensitive records at rest and in transit.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| DB-SEC-001 | Database credentials | Secret storage review | CRITICAL |
| DB-SEC-002 | Role permissions | PostgreSQL privilege inspection | CRITICAL |
| DB-SEC-003 | SQL injection resistance | Application security tests | CRITICAL |
| DB-SEC-004 | TLS configuration | Connection inspection | HIGH |
| DB-SEC-005 | Backup protection | Backup access review | HIGH |
| DB-SEC-006 | Restore verification | Isolated restore exercise | CRITICAL |
| DB-SEC-007 | Migration permissions | Migration execution review | HIGH |
| DB-SEC-008 | Sensitive data exposure | Query and log inspection | HIGH |
| DB-SEC-009 | Connection pool limits | Load and resource tests | MEDIUM |

### Acceptance criteria

- No production database credentials in source control.
- Application database roles cannot perform unnecessary administrative operations.
- Database backups are protected against unauthorized access.
- Restoration has been tested.
- Sensitive database information is not exposed through public APIs.

## 11. File and Document Security

MedOrbits may process educational records, identity documents, application attachments, and other sensitive files. These require strict access controls.

### Required controls

- Validate file size.
- Validate permitted file extensions.
- Inspect actual file content and file signatures.
- Do not trust client-supplied MIME types.
- Generate server-side storage names.
- Store uploads outside publicly executable directories.
- Prevent path traversal.
- Enforce ownership and authorization on downloads.
- Restrict file access using short-lived authorized links where applicable.
- Scan uploaded files for malware where suitable scanning infrastructure exists.
- Prevent executable file uploads unless explicitly required and securely isolated.
- Apply retention and deletion policies.
- Record sensitive file access where appropriate.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| FILE-001 | File size limits | Oversized upload tests | HIGH |
| FILE-002 | File type validation | Extension and signature tests | HIGH |
| FILE-003 | Path traversal prevention | Malicious path tests | CRITICAL |
| FILE-004 | File ownership | Cross-user download tests | CRITICAL |
| FILE-005 | Public storage restrictions | Direct URL access tests | CRITICAL |
| FILE-006 | Malware scanning | Scanner integration tests | HIGH |
| FILE-007 | Filename handling | Malicious filename tests | HIGH |
| FILE-008 | File retention | Retention job review | MEDIUM |
| FILE-009 | Download authorization | Direct download endpoint tests | CRITICAL |

### Acceptance criteria

Private documents must not be accessible through predictable public URLs or unauthorized direct requests.

## 12. Payment Security

Payment processing must use the approved payment provider’s hosted or tokenized integration wherever appropriate.

### Required controls

- Never store raw card numbers or CVV values.
- Keep payment secrets exclusively on the server.
- Verify payment provider signatures.
- Verify transaction status server-side.
- Use idempotency controls for payment operations where supported.
- Prevent duplicate order or payment processing.
- Validate transaction amount and currency.
- Associate payment records with authorized users and applications.
- Protect webhook endpoints.
- Record transaction references without logging sensitive payment credentials.
- Reconcile payment state with the provider.
- Handle failed, pending, refunded, and disputed transactions.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| PAY-001 | Payment secret protection | Repository and deployment inspection | CRITICAL |
| PAY-002 | Signature verification | Invalid signature tests | CRITICAL |
| PAY-003 | Server-side verification | Transaction reconciliation | CRITICAL |
| PAY-004 | Amount validation | Modified amount tests | CRITICAL |
| PAY-005 | Duplicate payment prevention | Replay and idempotency tests | HIGH |
| PAY-006 | Webhook authentication | Unauthorized webhook tests | CRITICAL |
| PAY-007 | Refund authorization | Permission tests | HIGH |
| PAY-008 | Payment data logging | Log inspection | HIGH |

### Acceptance criteria

Frontend payment success messages must never be accepted as proof of payment. Payment status must be verified through trusted server-side provider responses.

## 13. Privacy and Sensitive Data Protection

### Data categories

Review the handling of:

- Student and applicant information.
- Contact information.
- Educational records.
- Identity documents.
- Application details.
- Payment references.
- Employment and recruitment information.
- Authentication and session information.
- Support communications.

### Required controls

- Collect only information necessary for defined services.
- Document the purpose of data collection.
- Restrict access based on role and business need.
- Protect sensitive information in storage and transit.
- Avoid unnecessary duplication of identity documents.
- Define retention and deletion rules.
- Restrict access to production data.
- Redact sensitive information from logs.
- Provide appropriate privacy notices and consent mechanisms.
- Maintain procedures for data access, correction, and deletion where applicable.
- Review third-party processors and integrations.
- Establish incident notification procedures.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| PRIV-001 | Data minimization | Form and schema review | MEDIUM |
| PRIV-002 | Access restrictions | Authorization tests | CRITICAL |
| PRIV-003 | Data retention | Policy and scheduled-job review | HIGH |
| PRIV-004 | Sensitive logging | Log inspection | HIGH |
| PRIV-005 | Privacy notices | Website and form review | HIGH |
| PRIV-006 | Third-party sharing | Integration review | HIGH |
| PRIV-007 | Data deletion | Controlled deletion tests | HIGH |
| PRIV-008 | Backup data protection | Backup access review | HIGH |

Applicable privacy and data-protection obligations must be determined by qualified legal/compliance personnel. This document does not certify regulatory compliance.

## 14. Dependency and Software Supply-Chain Security

### Required controls

- Use lockfile-based dependency installation.
- Review direct and transitive dependencies.
- Monitor vulnerable dependencies.
- Review dependency ownership and maintenance.
- Avoid unnecessary packages.
- Review package lifecycle scripts.
- Use trusted package registries.
- Protect dependency update workflows.
- Pin GitHub Actions to reviewed versions or immutable commit SHAs according to repository policy.
- Generate an SBOM for release artifacts where configured.
- Retain release provenance where supported.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| SUP-001 | npm dependency audit | `npm audit` | HIGH |
| SUP-002 | Production dependency audit | `npm audit —omit=dev` | HIGH |
| SUP-003 | Lockfile integrity | `npm ci` | HIGH |
| SUP-004 | Dependency review | GitHub Dependency Review | HIGH |
| SUP-005 | Secret scanning | GitHub or equivalent scanner | CRITICAL |
| SUP-006 | Static analysis | CodeQL or equivalent | HIGH |
| SUP-007 | SBOM | Artifact inspection | MEDIUM |
| SUP-008 | Build provenance | Attestation inspection | HIGH |
| SUP-009 | GitHub Actions pinning | Workflow review | HIGH |
| SUP-010 | Vulnerability remediation | Issue and retest review | HIGH |

### Suggested commands

```bash
npm ci
npm audit
npm audit —omit=dev
npm ls —depth=0
```

Do not automatically apply `npm audit fix —force` in a production release workflow without reviewing the resulting breaking changes.

## 15. GitHub Repository and CI/CD Security

### Required controls

- Enable appropriate repository visibility and access restrictions.
- Use protected release branches.
- Require reviews for sensitive changes where organizational policy requires them.
- Apply least-privilege workflow permissions.
- Avoid untrusted pull-request code receiving privileged secrets.
- Protect deployment environments.
- Require approval for sensitive production deployments where appropriate.
- Protect release tags.
- Restrict secret access.
- Avoid printing secrets in workflow logs.
- Review third-party GitHub Actions.
- Record generated release metadata.
- Prevent unauthorized artifact publication.
- Retain auditable workflow execution history.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| GH-001 | Repository access | Collaborator and team review | CRITICAL |
| GH-002 | Branch protection | Repository settings review | HIGH |
| GH-003 | Workflow permissions | YAML inspection | CRITICAL |
| GH-004 | Secret exposure | Workflow and log inspection | CRITICAL |
| GH-005 | Pull-request security | Event and permission review | CRITICAL |
| GH-006 | Release protection | Tag and release settings | HIGH |
| GH-007 | Environment approvals | Deployment settings | HIGH |
| GH-008 | Third-party actions | Action source and version review | HIGH |
| GH-009 | Artifact integrity | Digest and provenance review | HIGH |
| GH-010 | Audit history | GitHub activity review | MEDIUM |

### CI/CD security policy

Automation must not bypass:

- Repository access controls.
- Branch protection.
- Required reviews.
- Deployment environment approvals.
- Secret access restrictions.
- Required security checks.

Write permissions should be granted only to jobs that require them.

## 16. Container Security

### Required controls

- Use trusted base images.
- Keep base images updated.
- Avoid unnecessary packages and tools.
- Run as a non-root user where supported.
- Avoid embedding credentials in image layers.
- Use explicit image tags and record immutable digests.
- Scan images for vulnerabilities.
- Generate SBOM and provenance where configured.
- Limit container privileges.
- Restrict mounted volumes and host access.
- Configure health checks.
- Protect registry credentials.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| CONT-001 | Base image trust | Dockerfile review | HIGH |
| CONT-002 | Non-root execution | Runtime inspection | HIGH |
| CONT-003 | Secret handling | Image layer inspection | CRITICAL |
| CONT-004 | Image vulnerability scan | Container scanner | HIGH |
| CONT-005 | Runtime privileges | Container inspection | HIGH |
| CONT-006 | Image digest | Registry inspection | HIGH |
| CONT-007 | SBOM and provenance | Artifact inspection | MEDIUM |
| CONT-008 | Registry permissions | GHCR settings review | HIGH |

## 17. Logging and Monitoring Security

### Required controls

- Use structured application logs.
- Avoid logging passwords, tokens, session identifiers, or payment credentials.
- Redact sensitive personal information.
- Restrict access to logs.
- Protect log transport and storage.
- Record authentication and authorization failures.
- Record sensitive administrative operations.
- Monitor unusual access patterns.
- Establish alerting for critical failures.
- Apply log retention policies.
- Protect audit records against unauthorized modification.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| LOG-001 | Credential redaction | Log inspection | CRITICAL |
| LOG-002 | Personal data redaction | Log inspection | HIGH |
| LOG-003 | Access restrictions | Logging platform review | HIGH |
| LOG-004 | Authentication events | Event inspection | MEDIUM |
| LOG-005 | Administrative audit trail | Controlled action tests | HIGH |
| LOG-006 | Retention policy | Configuration review | MEDIUM |
| LOG-007 | Alerting | Controlled failure simulation | HIGH |

## 18. Infrastructure and Network Security

### Required controls

- Expose only required network services.
- Restrict administrative interfaces.
- Use HTTPS for public services.
- Protect PostgreSQL from public exposure unless explicitly required and securely restricted.
- Use firewall and hosting-provider network controls.
- Restrict outbound connections where practical.
- Secure DNS and domain administration.
- Protect TLS certificates and renewal processes.
- Review reverse proxy configuration.
- Separate staging and production resources.
- Restrict access to deployment and management interfaces.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| INF-001 | Public port exposure | Network scan | HIGH |
| INF-002 | Database exposure | Network access test | CRITICAL |
| INF-003 | TLS configuration | TLS inspection | HIGH |
| INF-004 | DNS administration | Registrar and DNS access review | HIGH |
| INF-005 | Firewall policy | Infrastructure review | HIGH |
| INF-006 | Environment separation | Deployment review | HIGH |
| INF-007 | Administrative access | Access review | CRITICAL |
| INF-008 | Certificate renewal | Expiry and renewal inspection | MEDIUM |

## 19. Backup, Recovery and Business Continuity

### Required controls

- Schedule database backups.
- Protect backup credentials.
- Encrypt backups where appropriate.
- Restrict backup access.
- Maintain documented retention periods.
- Test database restoration.
- Define recovery objectives.
- Maintain deployment rollback procedures.
- Protect backup integrity.
- Document recovery ownership.

### Validation matrix

| ID | Control | Verification | Severity |
|—|—|—|—|
| REC-001 | Backup scheduling | Configuration inspection | HIGH |
| REC-002 | Backup encryption | Storage inspection | HIGH |
| REC-003 | Backup access | Permission review | CRITICAL |
| REC-004 | Restore testing | Isolated restoration | CRITICAL |
| REC-005 | Recovery objectives | Approved operational document | MEDIUM |
| REC-006 | Application rollback | Deployment rehearsal | HIGH |
| REC-007 | Recovery documentation | Runbook review | MEDIUM |

A configured backup schedule is not evidence of a recoverable backup. Restoration must be tested.

## 20. Security Testing Plan

Security testing must be performed only against systems and environments for which the organization has authorization.

| Test category | Scope | Required evidence |
|—|—|—|
| Static application security testing | Source code | Scanner report |
| Dependency scanning | npm and applicable Python dependencies | Audit report |
| Secret scanning | Repository history and current files | Scanner report |
| Dynamic application testing | Staging application | Test report |
| API security testing | Authorized staging APIs | Endpoint results |
| Authentication testing | Staging authentication flows | Test cases |
| Authorization testing | Role and resource boundaries | Access-control results |
| File upload testing | Staging document workflows | Upload test results |
| Payment testing | Payment sandbox | Provider verification |
| Database security testing | Isolated test database | Permission and query results |
| Container scanning | Release candidate image | Image scan |
| Recovery testing | Isolated recovery environment | Restore and rollback evidence |

Do not perform destructive testing against production systems without explicit authorization, a controlled test plan, and an approved recovery procedure.

## 21. Security Incident Response

### Incident categories

- Exposed credentials.
- Unauthorized account access.
- Privilege escalation.
- Personal data exposure.
- Payment fraud or transaction manipulation.
- Malware or malicious file upload.
- Database compromise.
- CI/CD credential compromise.
- Container registry compromise.
- Service disruption.

### Response procedure

1. Identify and classify the incident.
2. Preserve relevant logs and evidence.
3. Contain affected systems or credentials.
4. Revoke or rotate compromised credentials.
5. Restrict unauthorized access.
6. Assess affected users, records, and services.
7. Remediate the underlying vulnerability.
8. Restore services through approved recovery procedures.
9. Verify security controls after remediation.
10. Document lessons learned and required follow-up.

### Incident record

| Field | Required information |
|—|—|
| Incident ID | Unique identifier |
| Detection time | Timestamp |
| Affected service | System or component |
| Severity | Critical, High, Medium, Low |
| Impact | Confirmed and potential impact |
| Containment | Actions performed |
| Remediation | Corrective changes |
| Notification | Required communication actions |
| Recovery | Restoration details |
| Closure | Approval and verification |

Applicable legal, contractual, and regulatory notification requirements must be assessed by authorized personnel.

## 22. Remediation Register

Record each discovered vulnerability or control gap.

| Field | Description |
|—|—|
| Finding ID | Unique identifier |
| Control ID | Related assessment control |
| Finding | Security issue |
| Severity | Risk classification |
| Affected component | Application, database, workflow, infrastructure |
| Evidence | Scanner, test, or audit reference |
| Remediation owner | Responsible individual or team |
| Target date | Agreed resolution date |
| Status | Open, In Progress, Resolved, Accepted Risk |
| Retest result | PASS or FAIL |
| Approval | Authorized exception approval if applicable |

### Remediation rules

- Critical findings require immediate containment.
- High findings must be resolved before production release.
- Medium findings require a documented decision.
- Accepted risks require an owner and review date.
- Resolved findings require verification.
- Reopened findings must retain their original history.

## 23. Production Security Release Gates

Production release must be blocked if any of these conditions exists:

1. A known critical exploitable vulnerability remains unresolved.
2. A production credential is exposed.
3. Authentication or authorization can be bypassed.
4. Sensitive documents are accessible without authorization.
5. Payment verification can be forged or bypassed.
6. Production database access is improperly exposed.
7. Required security validation has failed.
8. Critical security evidence is missing.
9. A required deployment approval has not been obtained.
10. A recovery procedure is unavailable for a release with material data or infrastructure risk.

Non-blocking findings must still be documented and assigned.

## 24. Security Assessment Execution Record

Complete this section during an actual security assessment.

| Field | Recorded value |
|—|—|
| Project | MedOrbits Global |
| Project version | 3.2.3 |
| Assessment version | 1.0.0 |
| Assessment date | Pending |
| Assessor | Pending |
| Git branch | Pending |
| Commit SHA | Pending |
| CI run ID | Pending |
| Environment | Pending |
| Application URL | Pending |
| Database environment | Pending |
| SAST result | NOT VERIFIED |
| Dependency audit | NOT VERIFIED |
| Secret scan | NOT VERIFIED |
| API security tests | NOT VERIFIED |
| Authentication tests | NOT VERIFIED |
| Authorization tests | NOT VERIFIED |
| Container scan | NOT VERIFIED |
| Recovery verification | NOT VERIFIED |
| Final risk rating | NOT VERIFIED |

## 25. Security Control Summary

| Domain | Status | Evidence |
|—|—|—|
| Authentication | NOT VERIFIED | Pending |
| Authorization | NOT VERIFIED | Pending |
| API security | NOT VERIFIED | Pending |
| Web application security | NOT VERIFIED | Pending |
| Database security | NOT VERIFIED | Pending |
| File and document security | NOT VERIFIED | Pending |
| Payment security | NOT VERIFIED | Pending |
| Privacy controls | NOT VERIFIED | Pending |
| Dependency security | NOT VERIFIED | Pending |
| GitHub repository security | NOT VERIFIED | Pending |
| CI/CD security | NOT VERIFIED | Pending |
| Container security | NOT VERIFIED | Pending |
| Logging and monitoring | NOT VERIFIED | Pending |
| Infrastructure security | NOT VERIFIED | Pending |
| Backup and recovery | NOT VERIFIED | Pending |
| Incident response | NOT VERIFIED | Pending |

## 26. Final Security Assessment

### Assessment outcomes

**SECURE FOR RELEASE**

All mandatory controls have been tested, critical and high findings have been resolved, and required approvals are documented.

**SECURE WITH APPROVED EXCEPTIONS**

Mandatory release controls passed, and remaining risks have been formally accepted by authorized personnel.

**NOT SECURE FOR RELEASE**

One or more critical or high-risk findings remain unresolved, or mandatory controls have failed.

**NOT VERIFIED**

Insufficient assessment evidence exists to determine the security posture.

### Current assessment

**NOT VERIFIED**

No claim is made that MedOrbits Global has completed a penetration test, passed a security audit, achieved regulatory compliance, or satisfied every control in this document.

—

## 27. Document Maintenance

Review this document whenever:

- Authentication or authorization architecture changes.
- New user roles or privileged workflows are introduced.
- Payment or document-processing integrations change.
- Database schemas or access policies change.
- New external services are introduced.
- CI/CD permissions or deployment architecture change.
- Container base images or runtime versions change.
- A security incident reveals a control gap.
- Applicable legal or regulatory requirements change.

All changes should be traceable through version control.

—

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 1.0.0  
**Project Version:** 3.2.3  
**Assessment Status:** NOT VERIFIED  
**Production Security Approval:** Pending evidence and review
