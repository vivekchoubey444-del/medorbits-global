# MedOrbits Global — Mobile Security Architecture

**Document ID:** MO-MOBILE-SEC-001  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Classification:** Internal Engineering  
**Status:** Security architecture specification

—

## 1. Purpose

This document defines the security architecture, implementation requirements and security controls for the MedOrbits Global mobile application.

The application may process sensitive information, including:

- Student identity and contact information.
- Academic qualifications.
- Entrance examination information.
- Admission applications.
- Identity and academic documents.
- Counselling records.
- Payment-related information.
- Employment and recruitment information.

The security architecture protects this information against unauthorized access, disclosure, modification, loss and misuse.

This document applies to:

- Mobile application source code.
- Android and iOS native projects.
- API communication.
- Authentication and authorization.
- Document management.
- Local storage.
- Network communication.
- Third-party integrations.
- Application builds and releases.

## 2. Security Principles

MedOrbits Global follows these security principles:

1. Backend-authoritative authorization.
2. Least-privilege access.
3. Defense in depth.
4. Secure-by-default configuration.
5. Data minimization.
6. Encryption in transit.
7. Protected credential storage.
8. Secure document handling.
9. Auditable sensitive operations.
10. Continuous security testing.

The mobile application must be treated as an untrusted client.

No client-side check can replace backend authentication, authorization or resource ownership verification.

## 3. Security Architecture

```text
┌──────────────────────────────────────────────┐
│              MOBILE APPLICATION              │
│                                              │
│  ┌────────────────────────────────────────┐  │
│  │            PRESENTATION LAYER           │  │
│  │                                        │  │
│  │  Accessible UI | Forms | Navigation     │  │
│  └────────────────────────────────────────┘  │
│                      │                       │
│                      ▼                       │
│  ┌────────────────────────────────────────┐  │
│  │            APPLICATION LAYER            │  │
│  │                                        │  │
│  │  Session State | Validation | Services  │  │
│  └────────────────────────────────────────┘  │
│                      │                       │
│                      ▼                       │
│  ┌────────────────────────────────────────┐  │
│  │            SECURITY CONTROLS            │  │
│  │                                        │  │
│  │ Secure Storage | URL Validation         │  │
│  │ Redaction | Input Validation            │  │
│  └────────────────────────────────────────┘  │
│                      │                       │
│                      ▼                       │
│  ┌────────────────────────────────────────┐  │
│  │           NETWORK INFRASTRUCTURE        │  │
│  │                                        │  │
│  │ HTTPS | API Client | Request Controls   │  │
│  └────────────────────────────────────────┘  │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│                BACKEND SECURITY               │
│                                              │
│ Authentication | Authorization | Validation  │
│ Rate Limiting | Audit Logging | Sessions     │
│                                              │
│ Database | Protected File Storage | Scanning │
└──────────────────────────────────────────────┘
```

## 4. Security Standards and References

Use the following as engineering references:

- OWASP Mobile Application Security Verification Standard (MASVS).
- OWASP Mobile Application Security Testing Guide (MASTG).
- OWASP API Security Top 10.
- OWASP Application Security Verification Standard (ASVS).
- Android application security guidance.
- Apple platform security guidance.
- W3C secure web application guidance.
- Applicable Indian data protection and information security requirements.

These references guide security design and testing. Their inclusion does not establish certification or compliance.

## 5. Data Classification

All application data must be classified according to sensitivity.

| Classification | Examples | Protection |
|—|—|—|
| Public | Published courses, public notices | Integrity and availability |
| Internal | Non-public operational information | Access control |
| Confidential | Student profiles, applications | Authentication and authorization |
| Restricted | Identity documents, credentials, financial records | Strong access controls and protected storage |

### Restricted data

The following information requires particularly strong protection:

- Authentication credentials.
- Access and refresh tokens.
- Identity documents.
- Academic certificates.
- Private application records.
- Financial information.
- Private document download credentials.

Do not place restricted information in analytics, ordinary diagnostic logs or public URLs.

## 6. Threat Model

### 6.1 Threat actors

Potential threats include:

- Unauthorized application users.
- Malicious applications on user devices.
- Phishing attackers.
- Compromised devices.
- Malicious network intermediaries.
- Unauthorized insiders.
- Compromised third-party services.
- Attackers exploiting backend vulnerabilities.

### 6.2 Threat categories

| Threat | Potential impact | Primary control |
|—|—|—|
| Credential theft | Account compromise | Secure credential storage |
| Token exposure | Unauthorized access | Token protection and rotation |
| API manipulation | Unauthorized operations | Backend authorization |
| Insecure document access | Student data exposure | Ownership checks |
| Network interception | Data disclosure | HTTPS and TLS validation |
| Malicious file upload | Malware or exploitation | Server-side scanning |
| Deep-link abuse | Unauthorized navigation | Input validation |
| Sensitive logging | Personal data exposure | Redaction |
| Reverse engineering | Exposure of embedded secrets | No client-side secrets |
| Session misuse | Unauthorized account access | Session expiration and revocation |
| Dependency compromise | Application compromise | Dependency security checks |

### 6.3 Security boundaries

Important trust boundaries:

1. Mobile UI to application logic.
2. Application logic to native plugins.
3. Mobile application to backend API.
4. Backend API to database.
5. Backend API to file storage.
6. Application to external websites.
7. Application to third-party SDKs.

Every boundary requires explicit security controls.

## 7. Authentication Security

Authentication must be performed by the backend.

### Requirements

- Use backend-issued credentials.
- Enforce secure transport.
- Validate token expiration.
- Support session revocation.
- Protect refresh-token operations.
- Prevent credential exposure.
- Clear credentials on logout.
- Rate-limit authentication attempts.
- Apply appropriate account recovery controls.

### Authentication flow

```text
User
 |
 ▼
Login Screen
 |
 ▼
Input Validation
 |
 ▼
HTTPS Authentication Request
 |
 ▼
Backend Credential Verification
 |
 ▼
Token Issuance
 |
 ▼
Secure Native Storage
 |
 ▼
Authenticated Application
```

### Token handling

Access and refresh tokens must not be stored in:

- `localStorage`.
- `sessionStorage`.
- Plain JSON files.
- Unencrypted databases.
- Application logs.
- Analytics events.
- URL query parameters.

Use an approved native secure-storage implementation backed by:

- iOS Keychain.
- Android Keystore-backed encryption.

The actual storage plugin and lifecycle integration must be reviewed before production use.

## 8. Authorization Security

The backend is responsible for authorization.

Every protected resource request must verify:

- Authenticated identity.
- User role.
- Resource ownership.
- Requested operation.
- Resource state.
- Applicable business rules.

### Example

A student requesting:

```http
GET /api/admissions/applications/APP-2026-0001
```

must only receive the application if the backend verifies that the student owns the application or has explicitly authorized administrative access.

Hiding an application ID or disabling a frontend button is not an authorization control.

### Role-based access

Recommended role categories:

```text
STUDENT
COUNSELLOR
ADMISSION_OFFICER
RECRUITER
ADMIN
SUPER_ADMIN
```

These are proposed roles. The backend must define the actual roles and permissions.

Administrative access must follow least-privilege principles.

## 9. API Security

The centralized API client is:

```text
src/api-client.js
```

### Requirements

- Use HTTPS in production.
- Validate API destinations.
- Apply request timeouts.
- Support request cancellation.
- Normalize errors.
- Validate response structures.
- Avoid leaking authorization headers.
- Prevent arbitrary privileged cross-origin requests.
- Avoid logging sensitive request data.
- Use idempotency for supported state-changing operations.

### Request headers

Recommended:

```http
Accept: application/json
Content-Type: application/json
Authorization: Bearer ACCESS_TOKEN
X-App-Version: 3.2.2
X-Request-ID: UNIQUE_REQUEST_ID
```

Do not include authentication headers on unrelated external requests.

### Request validation

Validate:

- Request parameters.
- Data types.
- Required fields.
- String lengths.
- File metadata.
- Supported operations.

Backend validation remains mandatory.

## 10. Network Security

Production communication must use HTTPS.

### Requirements

- Require valid TLS certificates.
- Reject invalid certificates.
- Disable cleartext HTTP for production.
- Avoid mixed content.
- Do not disable certificate validation.
- Do not expose sensitive information in URLs.
- Use secure external navigation.

### Certificate pinning

Certificate pinning is not enabled by default in the current architecture.

If introduced, it requires:

- A documented threat model.
- Certificate rotation planning.
- Backup pin strategy.
- Expiration monitoring.
- Recovery procedures.
- Testing against certificate renewal.

Do not introduce pinning without a safe operational plan.

## 11. Secure Local Storage

Local storage must be selected according to data sensitivity.

| Data | Storage approach |
|—|—|
| Authentication tokens | Native secure storage |
| Public preferences | Ordinary local preference storage |
| Public cached content | Controlled application cache |
| Student profile | Prefer backend retrieval |
| Admission applications | Backend authoritative |
| Private documents | Protected backend storage |
| Sensitive temporary files | Protected temporary storage with cleanup |

### Local storage rules

- Minimize persisted information.
- Avoid unnecessary copies.
- Encrypt sensitive local data where persistence is required.
- Define expiration periods.
- Delete temporary files after use.
- Clear user-specific records on logout.
- Prevent backups of sensitive data where required.

## 12. Document Security

Document management is a high-priority security area.

MedOrbits may process:

- Identity documents.
- Academic marksheets.
- Entrance examination records.
- Certificates.
- Admission supporting documents.

### Upload architecture

```text
User Selects File
       |
       ▼
Client-Side Validation
       |
       ▼
Authenticated HTTPS Upload
       |
       ▼
Backend Authentication
       |
       ▼
Ownership Verification
       |
       ▼
File Content Validation
       |
       ▼
Malware Scanning
       |
       ▼
Protected File Storage
       |
       ▼
Document Metadata Record
```

### Upload requirements

- Validate actual file content.
- Enforce file size limits.
- Restrict supported formats.
- Generate server-controlled storage names.
- Scan files for malware.
- Reject malicious or invalid content.
- Restrict storage access.
- Audit upload operations.

### Download requirements

- Verify document ownership.
- Require authorization.
- Use short-lived signed URLs where appropriate.
- Avoid public storage buckets.
- Prevent URL leakage.
- Record sensitive download events.
- Apply expiration and revocation policies.

### Important

Client-side MIME-type and file-extension checks are not sufficient security controls.

## 13. Input and Output Security

All untrusted input must be treated as potentially malicious.

### Input security

- Validate fields.
- Restrict input length.
- Normalize supported values.
- Reject malformed identifiers.
- Validate external URLs.
- Prevent unsafe file paths.
- Avoid dynamic code execution.
- Use server-side schema validation.

### Output security

- Escape untrusted HTML.
- Avoid unsafe DOM insertion.
- Sanitize rich text where HTML is required.
- Prevent script injection.
- Avoid rendering backend-provided HTML without validation.
- Use safe URL handling.

Never use `eval()` or dynamically constructed executable code to process API data.

## 14. External Navigation and Deep Links

Source:

```text
src/external-navigation.js
```

### Requirements

- Allow only approved URL schemes.
- Require HTTPS for external websites.
- Reject URL credentials.
- Validate allowed domains.
- Avoid open redirects.
- Do not pass sensitive tokens in URLs.
- Validate deep-link parameters.
- Verify authorization after deep-link navigation.

Approved MedOrbits website domains should be configured centrally.

External navigation must not automatically inherit privileged API headers.

## 15. Native Platform Security

### 15.1 Android

Requirements:

- Restrict unnecessary permissions.
- Disable production WebView debugging.
- Disable mixed content.
- Require secure network communication.
- Protect exported components.
- Validate intent and deep-link inputs.
- Secure sensitive local files.
- Protect signing credentials.
- Review backup behavior.
- Audit third-party plugins.

### 15.2 iOS

Requirements:

- Use Keychain for sensitive credentials.
- Apply appropriate App Transport Security settings.
- Restrict unnecessary permissions.
- Validate URL handling.
- Protect sensitive files.
- Review backup and file protection behavior.
- Protect signing certificates and provisioning profiles.
- Audit third-party SDKs.

Native configuration must be checked against the generated Android and Xcode projects.

## 16. Capacitor Plugin Security

Only install plugins required by implemented features.

Before introducing a plugin, review:

- Publisher and maintenance history.
- Package integrity.
- Permissions requested.
- Native capabilities.
- Data collection.
- Security advisories.
- Platform compatibility.
- Dependency tree.
- Update policy.

Do not assume that a plugin is secure because it is listed in Capacitor documentation.

Maintain an inventory of native plugins and their security implications.

## 17. Logging and Monitoring

Logs must support diagnostics without exposing private information.

### Never log

- Passwords.
- Access tokens.
- Refresh tokens.
- Private keys.
- Full identity numbers.
- Complete document contents.
- Payment credentials.
- Sensitive personal records.

### Recommended log fields

```json
{
  “timestamp”: “2026-12-18T10:00:00.000Z”,
  “level”: “error”,
  “event”: “ADMISSION_REQUEST_FAILED”,
  “requestId”: “req_test_001”,
  “appVersion”: “3.2.2”,
  “errorCode”: “NETWORK_ERROR”
}
```

Use synthetic identifiers in test examples.

### Monitoring requirements

- Detect repeated authentication failures.
- Monitor unexpected API errors.
- Monitor application crashes.
- Track security-relevant events.
- Restrict monitoring dashboard access.
- Apply retention policies.
- Redact sensitive event data.

## 18. Privacy and Data Protection

The mobile application must collect and process only information necessary for its declared functions.

Requirements:

- Provide an accessible privacy policy.
- Obtain appropriate consent.
- Explain document processing.
- Limit personal data collection.
- Restrict staff access.
- Define retention periods.
- Support applicable data subject rights.
- Secure data transfers.
- Review third-party SDK data collection.
- Implement account deletion workflows where required.

Review applicable Indian data protection law and other relevant jurisdictional requirements before release.

This document does not constitute a legal compliance assessment.

## 19. Payment Security

Payment functionality must be implemented through an approved payment provider and backend-controlled transaction flow.

Requirements:

- Never store card security codes.
- Never embed payment secrets in the application.
- Verify payment results on the backend.
- Validate provider signatures or equivalent verification mechanisms.
- Use server-generated transaction references.
- Handle duplicate payment requests.
- Maintain transaction audit records.
- Do not treat client-side success screens as proof of payment.

Payment functionality remains disabled until the integration is implemented and reviewed.

## 20. Offline Security

Offline functionality must remain disabled until its security model is implemented.

If enabled in the future:

- Encrypt sensitive local records.
- Protect local credentials.
- Define cache expiration.
- Prevent unauthorized cross-account access.
- Clear sensitive cache on logout.
- Validate synchronization operations.
- Handle conflicts.
- Protect queued requests.
- Avoid exposing documents through shared storage.

Do not queue sensitive operations without an approved synchronization and authorization model.

## 21. Dependency Security

All mobile dependencies must be reviewed and maintained.

### Requirements

- Commit the dependency lockfile.
- Use deterministic installation.
- Monitor security advisories.
- Remove unused packages.
- Review dependency updates.
- Avoid unmaintained native plugins.
- Audit transitive dependencies.
- Restrict dependency permissions.
- Document security exceptions.

Recommended checks:

```bash
npm audit
npm outdated
```

Do not automatically apply `npm audit fix —force` without reviewing breaking changes.

## 22. Build and Release Security

Release artifacts must be produced through controlled build processes.

### Requirements

- Protect Android signing keys.
- Protect Apple certificates.
- Store signing credentials in secure CI secrets.
- Never commit private signing material.
- Review build dependencies.
- Separate development and production configuration.
- Disable debugging in production.
- Verify application identifiers.
- Record release artifacts.
- Restrict release permissions.

### Production build checklist

- [ ] Production API URL verified.
- [ ] HTTPS enforced.
- [ ] Debugging disabled.
- [ ] Secrets absent from bundles.
- [ ] Secure storage integrated.
- [ ] Permissions reviewed.
- [ ] Document security verified.
- [ ] Dependencies audited.
- [ ] Native configurations reviewed.
- [ ] Signing credentials protected.
- [ ] Release approval recorded.

## 23. Security Testing

Security testing must include automated and manual verification.

### Authentication

- [ ] Invalid credentials rejected.
- [ ] Expired tokens rejected.
- [ ] Revoked tokens rejected.
- [ ] Session cleanup verified.
- [ ] Unauthorized requests rejected.

### Authorization

- [ ] Student cannot access another student’s application.
- [ ] Student cannot access another student’s documents.
- [ ] Staff permissions are restricted.
- [ ] Administrative operations are audited.
- [ ] Backend ownership checks are enforced.

### API

- [ ] Invalid input rejected.
- [ ] Rate limits enforced.
- [ ] HTTPS verified.
- [ ] Sensitive headers protected.
- [ ] Error responses do not expose internals.

### Documents

- [ ] Invalid files rejected.
- [ ] Oversized files rejected.
- [ ] Malware scanning verified.
- [ ] Unauthorized downloads rejected.
- [ ] Private storage verified.

### Native security

- [ ] Android permissions reviewed.
- [ ] iOS permissions reviewed.
- [ ] Deep links validated.
- [ ] Secure storage tested.
- [ ] WebView settings reviewed.
- [ ] Native plugin inventory reviewed.

## 24. Security Incident Response

Every confirmed or suspected security incident must follow a documented response process.

### Response stages

```text
Detection
   |
   ▼
Triage
   |
   ▼
Containment
   |
   ▼
Investigation
   |
   ▼
Remediation
   |
   ▼
Recovery
   |
   ▼
Post-Incident Review
```

### Required actions

1. Record the incident.
2. Assess the affected data and systems.
3. Restrict compromised access.
4. Revoke affected sessions or credentials.
5. Preserve relevant evidence.
6. Identify the root cause.
7. Apply corrective controls.
8. Assess applicable notification obligations.
9. Document recovery.
10. Review prevention measures.

Incident handling must be coordinated with backend, infrastructure, security and legal owners.

## 25. Security Risk Register

| Risk | Priority | Required mitigation |
|—|—|—|
| Token exposure | Critical | Native secure storage |
| Broken object-level authorization | Critical | Backend ownership checks |
| Private document exposure | Critical | Protected storage and download authorization |
| Malicious file uploads | High | Server validation and malware scanning |
| Insecure network communication | High | HTTPS and TLS validation |
| Sensitive logging | High | Redaction and log review |
| Dependency compromise | High | Dependency auditing |
| Deep-link abuse | Medium | Strict URL and parameter validation |
| Insecure local caching | High | Minimize and encrypt sensitive data |
| Weak session revocation | High | Backend session controls |

Risk ratings must be reviewed against actual implementation and testing evidence.

## 26. Security Review Checklist

### Application

- [ ] No embedded secrets.
- [ ] Secure configuration.
- [ ] Safe external navigation.
- [ ] Input validation.
- [ ] Output encoding.
- [ ] Sensitive logging disabled.

### Authentication

- [ ] Secure token storage.
- [ ] Token expiration.
- [ ] Session revocation.
- [ ] Logout cleanup.
- [ ] Backend authorization.

### Data

- [ ] Data classification.
- [ ] Minimal collection.
- [ ] Protected local storage.
- [ ] Document ownership checks.
- [ ] Retention and deletion rules.

### Native

- [ ] Android manifest reviewed.
- [ ] iOS Info.plist reviewed.
- [ ] Native permissions minimized.
- [ ] Plugin inventory reviewed.
- [ ] Signing credentials protected.

### Operations

- [ ] Dependency audit.
- [ ] Security testing.
- [ ] Incident response process.
- [ ] Release approval.
- [ ] Monitoring access restricted.

## 27. Implementation Status

| Security capability | Status |
|—|—|
| Security architecture | Defined |
| Centralized API client | Source module defined |
| API error normalization | Source module defined |
| External URL validation | Source module defined |
| HTTPS production configuration | Defined; requires verification |
| Secure token storage | Requires native integration |
| Backend authorization | Requires backend verification |
| Document malware scanning | Requires backend verification |
| Protected document storage | Requires backend verification |
| Sensitive log redaction | Requires implementation verification |
| Certificate pinning | Not enabled |
| Offline sensitive storage | Disabled |
| Payment integration | Disabled |
| Security testing | Requires execution |
| Incident response process | Requires operational adoption |

This status table describes the documented architecture and known implementation requirements. It is not a security certification or penetration-test result.

## 28. Security Governance

Security changes must be reviewed when:

- Authentication mechanisms change.
- New API endpoints are introduced.
- Document workflows change.
- Native plugins are installed.
- New personal data is collected.
- Payment functionality is introduced.
- Offline functionality is enabled.
- Third-party SDKs are added.
- Production release settings change.

Critical security findings must be resolved before enabling the affected production functionality.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Security Architecture  
**Version:** 3.2.2  
**Classification:** Internal Engineering  
**Platforms:** Android and iOS  
**Status:** Security architecture specification
