<!—
===============================================================================
MEDORBITS
INFORMATION SECURITY & VULNERABILITY DISCLOSURE POLICY
===============================================================================

DOCUMENT CONTROL
-——————————————————————————
Document ID          : MEDORBITS-POL-SECURITY-001
Document Version     : 4.0.0
Document Status      : PROPOSED — MAINTAINER APPROVAL REQUIRED
Document Owner       : MedOrbits Maintainers
Policy Classification: PUBLIC
Effective Date       : Upon formal approval
Review Frequency     : Annual and following material security incidents
Next Review          : 12 December 2027 (subject to approval date)

ORGANIZATION
-——————————————————————————
Project              : MedOrbits
Website              : https://medorbits.in
Source Repository    : https://github.com/vivekchoubey444-del/MedOrbits
Policy Location      : /SECURITY.md

GOVERNANCE NOTICE
-——————————————————————————
This document defines the intended security governance framework for
MedOrbits. Publication does not certify that every control, security
process, reporting facility, or operational capability described herein
has been implemented or independently verified.

All security testing requires appropriate authorization from the
relevant system owner.

===============================================================================
END OF DOCUMENT CONTROL
===============================================================================
—>

# MEDORBITS

## Information Security & Vulnerability Disclosure Policy

**SECURITY GOVERNANCE | RISK MANAGEMENT | RESPONSIBLE DISCLOSURE**

| Document attribute | Controlled information |
|—|—|
| Document ID | `MEDORBITS-POL-SECURITY-001` |
| Version | `4.0.0` |
| Classification | Public |
| Status | Proposed — maintainer approval required |
| Document owner | MedOrbits Maintainers |
| Effective date | Upon formal approval |
| Review frequency | Annual and following material security incidents |
| Policy location | `/SECURITY.md` |

**Official website:** https://medorbits.in  
**Source repository:** https://github.com/vivekchoubey444-del/MedOrbits

—

## DOCUMENT GOVERNANCE

### Document purpose

This policy establishes the information security principles, vulnerability disclosure requirements, security responsibilities, and incident management expectations applicable to MedOrbits systems and repository assets.

It is intended to provide a consistent framework for protecting platform users, application information, educational records, infrastructure, software components, and operational systems.

### Policy authority

This document is maintained under the authority of MedOrbits Maintainers.

Changes to the policy must be reviewed and approved by an authorized maintainer before being represented as an approved organizational policy.

### Policy status interpretation

| Status | Meaning |
|—|—|
| Proposed | Awaiting maintainer approval |
| Approved | Formally approved by an authorized maintainer |
| Published | Available through the official repository |
| Under review | Being evaluated for revision |
| Superseded | Replaced by a subsequent approved version |

**Current status:** Proposed — maintainer approval required.

Publication of this document does not, by itself, establish that all operational controls described in it are active.

—

# 01. EXECUTIVE SECURITY STATEMENT

MedOrbits recognizes information security, privacy, and operational resilience as essential requirements for the responsible development and operation of its platform.

The organization aims to protect the confidentiality, integrity, and availability of information and systems under its ownership or control.

This policy establishes a common security framework for:

- Secure software engineering.
- Identity and access management.
- Protection of personal and educational information.
- Vulnerability identification and disclosure.
- Security incident management.
- Infrastructure and deployment security.
- Third-party integration governance.
- Dependency and software supply-chain security.
- Repository and source-code protection.
- Security review and continuous improvement.

Security is a shared responsibility involving maintainers, contributors, authorized researchers, service providers, and other parties with legitimate access to MedOrbits systems.

This policy is a governance document. It is not a security certification, independent audit report, or guarantee that the platform is free from vulnerabilities.

## 1.1 Security principles

| Principle | Organizational expectation |
|—|—|
| Confidentiality | Information must be accessible only to authorized identities. |
| Integrity | Information and systems must be protected against unauthorized modification. |
| Availability | Services should remain resilient against disruption. |
| Least privilege | Access must be limited to the minimum necessary permissions. |
| Defense in depth | Multiple complementary safeguards should protect critical assets. |
| Accountability | Security-sensitive actions should be attributable where practical. |
| Privacy | Personal information must be handled responsibly and proportionately. |
| Resilience | Systems should support containment, recovery, and continuity. |

## 1.2 Security objectives

MedOrbits aims to:

1. Reduce exposure to preventable security weaknesses.
2. Establish consistent vulnerability reporting procedures.
3. Protect sensitive user and application information.
4. Maintain appropriate repository and infrastructure controls.
5. Respond to security incidents in a structured manner.
6. Review security risks throughout the software lifecycle.
7. Improve security practices through investigation and lessons learned.

—

# 02. SCOPE AND APPLICABILITY

## 2.1 Organizational scope

This policy applies to MedOrbits systems, services, source code, and operational assets to the extent that they are owned, operated, administered, or controlled by MedOrbits.

It also establishes expectations for individuals who have authorized access to those assets.

## 2.2 Protected information and assets

The policy covers, where applicable:

**Identity and account information**
- User accounts.
- Authentication credentials.
- Session identifiers.
- Account recovery information.
- Administrative identities.

**Educational and application information**
- Student records.
- Admission enquiries.
- Application information.
- Academic records.
- Submitted certificates and documents.
- Communication records.

**Financial and transaction-related information**
- Payment references.
- Billing records.
- Subscription information.
- Transaction status information.
- Payment integration credentials.

**Technical assets**
- Application source code.
- Backend services.
- APIs.
- Databases.
- Storage systems.
- Infrastructure.
- Deployment configuration.
- CI/CD workflows.
- Software dependencies.
- Security logs and audit records.

## 2.3 System scope

Potentially relevant systems include:

- `https://medorbits.in`
- The official MedOrbits GitHub repository.
- MedOrbits-operated application services.
- Backend APIs and integrations.
- Authentication and authorization components.
- Database and storage integrations.
- Administrative interfaces.
- Deployment environments.
- Repository automation and CI/CD workflows.

A system is not automatically within scope merely because it is linked from the website or repository.

## 2.4 Third-party exclusions

Unless the relevant system owner provides explicit authorization, this policy does not authorize testing against:

- Hosting provider infrastructure.
- Payment provider infrastructure.
- External identity services.
- University or college systems.
- Government portals.
- Examination systems.
- External cloud services.
- Third-party email and communication systems.
- Personal accounts or devices.
- Other organizations’ networks and applications.

Testing must be separately authorized by the appropriate system owner.

## 2.5 Authorization requirement

Nothing in this policy constitutes blanket authorization to conduct penetration testing, vulnerability scanning, exploitation, or other security assessments.

Before testing, the researcher must establish:

1. The identity of the system owner.
2. The precise systems and components authorized for testing.
3. The permitted testing techniques.
4. The applicable restrictions.
5. The approved testing period.
6. The emergency stop procedure.
7. The appropriate reporting channel.

Where authorization is unclear, testing must not proceed until written clarification is obtained.

—

# 03. SUPPORTED RELEASES

Security maintenance is prioritized for actively maintained production releases.

| Release category | Support position |
|—|—|
| Current production release | Primary security support target |
| Previous production release | Reviewed where feasible |
| Development release | Best-effort review |
| Pre-release build | Best-effort review |
| Unsupported historical release | No guaranteed security maintenance |

## 3.1 Version identification

Security reports should identify, where available:

- Application release.
- Git commit or revision.
- Affected component.
- Deployment environment.
- Relevant configuration.
- Reproduction conditions.

## 3.2 Historical vulnerabilities

A finding affecting an unsupported release may still be investigated when it reveals a weakness in a currently supported component or creates a material risk to current users.

MedOrbits does not guarantee separate security patches for every historical version.

—

# 04. SECURITY VULNERABILITY REPORTING

## 4.1 Reporting principle

Suspected security vulnerabilities must be reported privately.

Do not publish vulnerability details through:

- Public GitHub issues.
- Public pull requests.
- Public discussions.
- Social media.
- Public forums.
- Unapproved support channels.

## 4.2 Preferred reporting channel

**GitHub Private Vulnerability Reporting**

Repository:

https://github.com/vivekchoubey444-del/MedOrbits

When the facility is enabled:

1. Open the MedOrbits repository.
2. Navigate to the repository’s Security section.
3. Open the vulnerability reporting facility.
4. Submit the report privately.
5. Include the minimum technical evidence necessary.
6. Avoid including live credentials or unnecessary personal information.

**Operational dependency:** GitHub Private Vulnerability Reporting is a separate repository setting. The presence of this policy does not automatically enable the reporting facility.

## 4.3 Alternative reporting channel

If private vulnerability reporting is unavailable, researchers should use a security contact explicitly published on the official MedOrbits website.

Website:

https://medorbits.in

A general admissions, recruitment, marketing, or customer-support contact must not be assumed to be an approved security reporting channel.

No unverified email address is designated by this policy.

## 4.4 Reporting readiness

Before treating the reporting process as fully operational, maintainers must:

- Enable private vulnerability reporting or publish an approved alternative.
- Verify that the reporting channel is monitored.
- Assign responsibility for vulnerability triage.
- Restrict access to sensitive reports.
- Establish evidence-handling procedures.
- Define escalation responsibilities.
- Establish coordinated disclosure procedures.

Until verified, reporting availability remains a pending operational requirement.

## 4.5 Emergency disclosure

Reports involving suspected active exploitation, compromised credentials, or ongoing exposure of sensitive information should clearly identify the immediate risk.

Researchers should stop unnecessary testing and submit the finding through an approved private channel.

—

# 05. VULNERABILITY REPORT REQUIREMENTS

A report should contain sufficient information to allow safe investigation.

| Field | Expected information |
|—|—|
| Title | Concise vulnerability description |
| Affected asset | Component, endpoint, or release |
| Technical description | Nature of the weakness |
| Reproduction | Controlled reproduction steps |
| Expected behavior | Intended system behavior |
| Actual behavior | Observed behavior |
| Security impact | Potential confidentiality, integrity, or availability impact |
| Evidence | Sanitized technical evidence |
| Severity | Suggested severity, if known |
| Researcher contact | Contact for clarification |
| Remediation | Suggested corrective measure, if known |

## 5.1 Evidence standards

Evidence must be proportionate to the finding.

Researchers should:

- Use synthetic data.
- Use authorized test accounts.
- Sanitize request and response examples.
- Redact identifiers and credentials.
- Avoid downloading confidential records.
- Avoid accessing other users’ information.
- Avoid retaining unnecessary evidence.

## 5.2 Prohibited evidence collection

Do not submit:

- Live passwords.
- Authentication tokens.
- Private keys.
- Production database exports.
- Unredacted identification documents.
- Actual student application files.
- Payment card information.
- Unnecessary personal information.

A report should demonstrate the issue without collecting more information than necessary.

## 5.3 Example vulnerability report

**Finding:** Potential broken object-level authorization.

**Component:** Application document service.

**Description:** A controlled test indicates that an authenticated user may be able to request a document belonging to another test account.

**Potential impact:** Unauthorized disclosure of application information.

**Evidence:** Sanitized request and response using synthetic documents and authorized test accounts.

**Suggested remediation:** Enforce server-side authorization against the authenticated identity and requested document ownership on every relevant operation.

This example is illustrative and does not assert that such a vulnerability exists in MedOrbits.

—

# 06. VULNERABILITY CLASSIFICATION

MedOrbits may use the Common Vulnerability Scoring System (CVSS) as a technical reference, together with actual business impact, exploitability, exposure, and information sensitivity.

## 6.1 Severity matrix

| Severity | General classification | Response priority |
|—|—|—|
| Critical | Severe compromise, widespread account compromise, or major sensitive-data exposure | Emergency |
| High | Significant authentication bypass, privilege escalation, or unauthorized data access | Urgent |
| Medium | Exploitable weakness with limited or conditional impact | Elevated |
| Low | Limited security weakness with low practical impact | Normal |
| Informational | Hardening recommendation without demonstrated vulnerability | Advisory |

## 6.2 Assessment criteria

Severity assessment may consider:

- Attack complexity.
- Authentication requirements.
- User interaction.
- Scope of affected systems.
- Confidentiality impact.
- Integrity impact.
- Availability impact.
- Number of potentially affected users.
- Sensitivity of exposed information.
- Available mitigations.
- Practical exploitability.

## 6.3 Business impact

Technical scores should not be considered in isolation.

For example, a weakness affecting a document service may require additional attention because of the sensitive nature of educational or personal records.

## 6.4 Severity changes

Classification may be revised when new evidence, technical findings, exposure information, or mitigation details become available.

Material reclassification should be documented and communicated where appropriate.

—

# 07. RESPONSIBLE SECURITY RESEARCH

MedOrbits welcomes good-faith security research performed within explicitly authorized boundaries.

Researchers must:

1. Obtain appropriate authorization.
2. Follow the defined scope.
3. Prefer non-production environments.
4. Use synthetic data and test accounts.
5. Minimize testing activity.
6. Avoid unnecessary access to sensitive information.
7. Avoid modifying or deleting production data.
8. Stop testing when a material risk is discovered.
9. Report findings privately.
10. Respect reasonable requests to stop testing.

## 7.1 Prohibited activities

Researchers must not:

- Conduct denial-of-service attacks.
- Perform destructive testing.
- Exfiltrate confidential information.
- Access other users’ accounts or documents without authorization.
- Conduct phishing or credential harvesting.
- Use social engineering against users or personnel.
- Install malware or persistent access mechanisms.
- Attempt unauthorized access to third-party systems.
- Continue after authorization is withdrawn.
- Conceal unauthorized activity.
- Publish unresolved exploit details without appropriate coordination.

## 7.2 Production testing

Production testing should be avoided unless expressly authorized.

Where approved, authorization should document:

- Systems and endpoints.
- Permitted methods.
- Approved test accounts.
- Synthetic data requirements.
- Testing period.
- Request and rate limitations.
- Emergency contact.
- Stop-testing procedure.

Testing must stop immediately if it exposes confidential information, disrupts service, or exceeds the approved scope.

—

# 08. RESPONSIBLE DISCLOSURE AND SAFE HARBOR

## 8.1 Coordinated disclosure

MedOrbits supports responsible and coordinated vulnerability disclosure.

Researchers and maintainers should work together to:

- Validate findings.
- Understand potential impact.
- Identify affected versions.
- Develop and test remediation.
- Coordinate communication.
- Protect users before public disclosure.

## 8.2 Safe-harbor principles

To the extent permitted by applicable law, MedOrbits does not intend to pursue legal action solely because a researcher has conducted security testing that:

- Is performed in good faith.
- Is expressly authorized.
- Remains within the approved scope.
- Complies with this policy.
- Avoids unnecessary access to confidential information.
- Does not disrupt services.
- Is reported privately and promptly.

This statement does not:

- Authorize testing outside the approved scope.
- Extend authorization to third-party systems.
- Override applicable law.
- Override contractual restrictions.
- Guarantee immunity from claims by other parties.
- Excuse destructive or unlawful activity.
- Establish a financial reward entitlement.

Where uncertainty exists, researchers must stop and obtain written clarification.

## 8.3 Public disclosure

Unresolved vulnerability details should not be disclosed publicly without appropriate coordination.

Disclosure planning should consider:

- Remediation status.
- User exposure.
- Affected releases.
- Availability of mitigations.
- Third-party dependencies.
- Applicable legal obligations.

—

# 09. RESPONSE AND REMEDIATION STANDARDS

MedOrbits aims to acknowledge, assess, and investigate valid vulnerability reports within reasonable operational timeframes.

## 9.1 Response targets

| Activity | Target |
|—|—|
| Initial acknowledgment | Within 3 business days |
| Initial assessment | Within 7 business days |
| Severity classification | As soon as reasonably possible |
| Remediation planning | Based on risk and exposure |
| Researcher updates | At reasonable intervals |
| Disclosure coordination | By mutual agreement where feasible |

These are operational targets, not guaranteed service-level agreements.

They become meaningful only when a monitored reporting channel and responsible personnel are in place.

## 9.2 Business-day convention

Unless otherwise agreed:

- Monday through Friday are business days.
- India Standard Time (IST) is the reference timezone.
- Public holidays and operational closures are excluded.
- Response periods begin when a report reaches an officially monitored channel.

## 9.3 Investigation lifecycle

A valid report should follow a controlled process:

1. Secure receipt.
2. Scope verification.
3. Initial acknowledgment.
4. Technical reproduction.
5. Impact assessment.
6. Severity classification.
7. Remediation planning.
8. Security fix development.
9. Regression and security testing.
10. Controlled deployment.
11. Remediation verification.
12. Researcher communication.
13. Closure and record retention.

## 9.4 Emergency containment

For critical findings, maintainers may prioritize containment before the normal release schedule.

Possible measures include:

- Disabling an affected feature.
- Restricting endpoint access.
- Revoking compromised credentials.
- Suspending an affected integration.
- Applying an emergency patch.
- Restricting administrative access.
- Temporarily disabling vulnerable functionality.

Emergency actions should be documented and reviewed after containment.

## 9.5 Remediation verification

A merged code change is not, by itself, proof that a production vulnerability has been resolved.

Where applicable, verification should cover:

- The original attack path.
- Authorization checks.
- Regression tests.
- Relevant automated security checks.
- Affected releases.
- Deployment status.
- Unintended impact on legitimate users.

—

# 10. INFORMATION PROTECTION AND PRIVACY

MedOrbits aims to apply responsible information-handling practices to personal, educational, application, and transaction-related information.

## 10.1 Protected information

Examples include:

- Names and contact information.
- Identification documents.
- Academic records.
- Admission applications.
- Uploaded certificates.
- Account credentials.
- Payment references.
- Confidential communications.
- Internal administrative records.

## 10.2 Data-handling standards

Where applicable, systems and personnel should apply:

- Data minimization.
- Purpose limitation.
- Least-privilege access.
- Secure transmission.
- Appropriate encryption.
- Controlled retention.
- Access logging.
- Secure deletion.
- Restricted administrative access.

## 10.3 Document security

Systems handling uploaded documents should be reviewed for:

- Upload authorization.
- File-type validation.
- File-size restrictions.
- Safe file processing.
- Storage access restrictions.
- Document ownership verification.
- Download authorization.
- Path traversal protection.
- Malware scanning where appropriate.
- Retention and deletion controls.

## 10.4 Logging and privacy

Security logs should support investigation without unnecessarily recording sensitive information.

Passwords, authentication tokens, private keys, and unnecessary personal records must not be exposed through ordinary application logs.

## 10.5 Policy limitation

This document does not replace a privacy notice, data-retention schedule, data-processing agreement, or other legal documentation that may be required for the platform.

—

# 11. IDENTITY, ACCESS AND CREDENTIAL GOVERNANCE

Access to MedOrbits systems should be restricted according to role, operational responsibility, and legitimate business need.

## 11.1 Access principles

- Unique user identities should be used where practical.
- Shared administrative accounts should be avoided.
- Privileged access should be limited.
- Authentication mechanisms should be appropriately protected.
- Access should be reviewed periodically.
- Unused accounts should be disabled or removed.
- Access should be revoked when no longer authorized.

## 11.2 Credential protection

The following must not be committed in usable form:

- Database passwords.
- API secrets.
- JWT signing secrets.
- Session secrets.
- Private certificates.
- SSH private keys.
- Cloud credentials.
- Payment gateway secrets.
- SMTP credentials.
- Production environment files.
- Backup encryption keys.
- Deployment tokens.
- Personal access tokens.

Approved secret-management facilities should be used.

## 11.3 Credential exposure response

If a credential is exposed:

1. Revoke or rotate the affected credential.
2. Identify affected systems.
3. Review relevant activity logs.
4. Investigate potential unauthorized access.
5. Replace the credential in approved configuration.
6. Review affected deployments.
7. Address repository history exposure where appropriate.
8. Record corrective actions.

**Credential deletion is not credential revocation.** Removing a secret from a commit does not make the exposed credential safe.

—

# 12. SOFTWARE SUPPLY-CHAIN SECURITY

MedOrbits may use external libraries, frameworks, packages, build tools, and deployment services.

Dependency security should be considered throughout development and release management.

## 12.1 Dependency standards

Contributors and maintainers should:

- Prefer maintained dependencies.
- Review package changes.
- Keep package manifests and lockfiles consistent.
- Investigate security advisories.
- Avoid unnecessary dependencies.
- Review lifecycle scripts and package permissions.
- Use supported runtime versions.
- Avoid unverified or suspicious packages.
- Review dependency provenance where practical.

## 12.2 Potential security tooling

Depending on repository configuration, security reviews may use:

| Tool or control | Intended purpose |
|—|—|
| Dependabot | Dependency vulnerability alerts and updates |
| Renovate | Dependency update automation |
| CodeQL | Static code security analysis |
| Secret scanning | Detection of exposed credentials |
| Dependency review | Review of dependency changes |
| npm audit | npm dependency vulnerability assessment |
| Container scanning | Image vulnerability assessment |
| SAST tools | Static application security testing |
| DAST tools | Authorized dynamic application testing |

The presence of a tool in this table does not mean that it is installed, enabled, or actively monitored.

## 12.3 Dependency remediation

Updates should be prioritized according to:

- Advisory severity.
- Affected version range.
- Exploitability.
- Application exposure.
- Patched version availability.
- Compatibility.
- Regression risk.

Automated tools supplement, but do not replace, engineering review.

—

# 13. REPOSITORY AND CI/CD SECURITY

Repository access, workflow execution, release management, and deployment configuration are security-sensitive functions.

## 13.1 Repository governance

Where supported, maintainers should configure:

- Protected default branches.
- Pull-request review requirements.
- Required code-owner reviews.
- Required status checks.
- Restricted force pushes.
- Restricted branch deletion.
- Controlled release permissions.
- Protected production environments.
- Appropriate repository audit logging.

## 13.2 GitHub Actions security

Workflows should follow least-privilege principles.

Maintainers should:

- Use the minimum required workflow permissions.
- Pin third-party actions to verified commit SHAs where practical.
- Avoid exposing secrets to untrusted pull-request code.
- Review workflow changes.
- Protect deployment environments.
- Validate untrusted input.
- Avoid unnecessary write access.
- Protect release artifacts and credentials.

## 13.3 Deployment security

Production deployments should use approved credentials, controlled environments, and appropriate release procedures.

Development, staging, and production credentials should be separated where practical.

A successful CI workflow does not independently establish that the deployed application is secure.

—

# 14. APPLICATION SECURITY ENGINEERING

Security should be considered throughout the application development lifecycle.

## 14.1 Authentication

Application components should use:

- Secure password handling.
- Appropriate session expiration.
- Safe account recovery.
- Server-side authentication checks.
- Secure token validation.
- Appropriate session invalidation.

## 14.2 Authorization

Protected operations should enforce:

- Server-side permission checks.
- Role-based authorization where appropriate.
- Resource ownership verification.
- Privilege separation.
- Access restrictions for administrative functionality.

Client-side visibility controls must not replace server-side authorization.

## 14.3 Input and output security

Application components should consider:

- Input validation.
- Output encoding.
- Safe query construction.
- Secure error handling.
- Injection prevention.
- Safe file processing.
- Untrusted-content handling.

## 14.4 API security

APIs should be reviewed for:

- Authentication requirements.
- Server-side authorization.
- Request validation.
- Rate limiting where justified.
- Safe error responses.
- Secure cross-origin configuration.
- Sensitive-data exposure.
- Appropriate monitoring.

## 14.5 File-upload security

Where uploads are supported, controls should address:

- Allowed file types.
- Content validation.
- Size restrictions.
- Safe storage.
- Download authorization.
- Path traversal.
- Execution prevention.
- Malware scanning where appropriate.

These requirements describe the intended engineering standard, not a declaration that all controls have already been implemented.

—

# 15. SECURITY INCIDENT MANAGEMENT

A suspected or confirmed security incident should be handled through a structured response process.

## 15.1 Incident response lifecycle

| Phase | Responsibility |
|—|—|
| Detection | Identify suspicious activity or exposure |
| Triage | Establish affected systems and severity |
| Containment | Limit further exposure or disruption |
| Investigation | Determine cause and potential impact |
| Eradication | Remove the vulnerability or unauthorized access |
| Recovery | Restore secure operations |
| Notification | Assess and perform required notifications |
| Review | Record lessons and corrective actions |

## 15.2 Incident categories

Examples include:

- Unauthorized account access.
- Credential exposure.
- Sensitive information disclosure.
- Database compromise.
- Malicious code execution.
- Service disruption.
- Unauthorized administrative activity.
- Compromised dependencies.
- Insecure deployment.
- Unauthorized document access.

## 15.3 Incident records

Where appropriate, incident records should include:

- Incident reference.
- Detection timestamp.
- Reporting timestamp.
- Affected systems.
- Severity classification.
- Impact assessment.
- Containment measures.
- Remediation status.
- Notification decisions.
- Lessons learned.

Records must be protected against unauthorized access.

## 15.4 Evidence preservation

Evidence should be handled proportionately and securely.

Maintainers should:

- Restrict access.
- Preserve relevant timestamps.
- Avoid unnecessary modification.
- Sanitize investigation copies.
- Document handling where appropriate.
- Follow applicable retention requirements.

## 15.5 Post-incident review

Material incidents should be reviewed to identify:

- Root cause.
- Contributing factors.
- Control failures.
- Remediation effectiveness.
- Required policy changes.
- Preventive engineering improvements.

—

# 16. THIRD-PARTY AND SERVICE PROVIDER SECURITY

MedOrbits may depend on external service providers for hosting, payment processing, identity services, email, databases, storage, analytics, and software dependencies.

## 16.1 Third-party responsibilities

Security findings involving third-party infrastructure should be reported to the appropriate provider unless the weakness originates from MedOrbits’ own implementation or configuration.

No testing of third-party infrastructure is authorized by this document.

## 16.2 Integration standards

Where applicable, maintainers should:

- Review integration permissions.
- Protect provider credentials.
- Minimize exchanged information.
- Review provider security advisories.
- Remove unused integrations.
- Assess security implications before adopting new providers.
- Review relevant incident notifications.

## 16.3 Third-party limitations

MedOrbits cannot guarantee the security, availability, or operational performance of systems controlled by independent providers.

—

# 17. SECURITY GOVERNANCE AND ACCOUNTABILITY

## 17.1 Maintainers

Maintainers are responsible for:

- Maintaining this policy.
- Establishing approved reporting channels.
- Assigning vulnerability triage responsibility.
- Restricting access to sensitive reports.
- Reviewing security findings.
- Coordinating remediation.
- Managing security-related releases.
- Recording material incidents.
- Reviewing repository security configuration.

## 17.2 Contributors

Contributors are expected to:

- Follow secure development practices.
- Avoid hardcoded credentials.
- Protect confidential information.
- Report suspected vulnerabilities privately.
- Review security implications of their changes.
- Follow repository and deployment requirements.
- Avoid unauthorized production access.

## 17.3 Authorized researchers

Researchers are expected to:

- Obtain appropriate authorization.
- Follow approved testing scope.
- Minimize operational impact.
- Avoid unnecessary information access.
- Report findings privately.
- Respect applicable laws and stop requests.

## 17.4 Accountability limitation

This policy does not independently grant any individual production access, administrative authority, or permission to conduct security testing.

—

# 18. SECURITY ADVISORIES AND ACKNOWLEDGMENT

Where appropriate, MedOrbits may publish security advisories through GitHub or another suitable official channel.

An advisory may include:

- Vulnerability summary.
- Affected versions.
- Patched versions.
- Severity classification.
- Available mitigations.
- Remediation instructions.
- Relevant references.

Sensitive exploit details should not be published unnecessarily.

## 18.1 Researcher acknowledgment

With the researcher’s permission, MedOrbits may acknowledge valid security contributions in an advisory or release note.

No public acknowledgment should be made without appropriate permission.

## 18.2 Financial rewards

This policy does not establish a paid bug-bounty program.

No financial reward, bounty, or compensation is promised unless a separate program with published terms is formally introduced.

—

# 19. SECURITY MONITORING AND REVIEW

Where monitoring capabilities are implemented, relevant security events may include:

- Authentication failures.
- Unusual account activity.
- Administrative actions.
- Permission changes.
- Deployment events.
- Credential exposure alerts.
- Security scanner findings.
- Unexpected API activity.
- Sensitive document access.

## 19.1 Monitoring standards

Logs should:

- Avoid recording passwords and authentication tokens.
- Avoid unnecessary personal information.
- Be protected against unauthorized access.
- Have appropriate retention limits.
- Support investigation where legally and operationally appropriate.

## 19.2 Periodic security review

Security controls should be periodically evaluated for:

- Effectiveness.
- Configuration accuracy.
- Unnecessary permissions.
- Dependency exposure.
- Credential exposure.
- Administrative access.
- Unresolved vulnerabilities.
- Incident response readiness.
- Configuration drift.

A periodic review does not automatically constitute an independent penetration test, external audit, or security certification.

—

# 20. POLICY EXCEPTIONS AND LIMITATIONS

Any proposed exception to this policy should be:

1. Documented.
2. Justified by a legitimate operational requirement.
3. Reviewed by an authorized maintainer.
4. Limited in scope and duration.
5. Accompanied by appropriate compensating controls.
6. Reassessed before renewal.

This policy:

- Does not authorize unrestricted penetration testing.
- Does not authorize third-party security testing.
- Does not guarantee financial rewards.
- Does not establish a guaranteed service-level agreement.
- Does not guarantee that all reports will result in public advisories.
- Does not guarantee immunity from third-party legal action.
- Does not replace applicable privacy or cybersecurity laws.
- Does not certify the security of the platform.
- Does not guarantee that all vulnerabilities will be identified or resolved.
- Does not establish that all described controls are operational.

MedOrbits may amend this policy as its systems, architecture, and operational requirements evolve.

—

# 21. OFFICIAL SECURITY RESOURCES

| Resource | Official destination |
|—|—|
| MedOrbits website | https://medorbits.in |
| GitHub repository | https://github.com/vivekchoubey444-del/MedOrbits |
| Security policy | `/SECURITY.md` |
| Private vulnerability reporting | GitHub Security section, when enabled |
| Alternative reporting | Security contact officially published on the website |

**Reporting notice:** Do not submit confidential vulnerability details through a public issue or ordinary public discussion.

—

# 22. IMPLEMENTATION AND READINESS REGISTER

The following register identifies the operational requirements that must be verified before the policy is treated as fully implemented.

## 22.1 Vulnerability disclosure readiness

- [ ] GitHub Private Vulnerability Reporting enabled, or an approved alternative published.
- [ ] Security contact officially published and verified.
- [ ] Reporting channel monitored.
- [ ] Vulnerability triage responsibility assigned.
- [ ] Restricted access to security reports established.
- [ ] Secure evidence-handling procedure documented.
- [ ] Researcher communication procedure established.
- [ ] Coordinated disclosure procedure documented.

## 22.2 Repository security readiness

- [ ] Branch protection or repository rulesets configured.
- [ ] Pull-request review requirements enabled.
- [ ] Code-owner review requirements configured where appropriate.
- [ ] Production secrets stored securely.
- [ ] GitHub Actions permissions reviewed.
- [ ] Third-party workflow actions reviewed.
- [ ] Secret scanning configured where available.
- [ ] Dependency security checks configured.
- [ ] Repository access reviewed.

## 22.3 Application security readiness

- [ ] Authentication controls reviewed.
- [ ] Server-side authorization verified.
- [ ] Sensitive API operations reviewed.
- [ ] Document ownership checks verified.
- [ ] File-upload controls reviewed.
- [ ] Database access restrictions reviewed.
- [ ] Sensitive logging practices reviewed.
- [ ] Development and production credentials separated.

## 22.4 Incident response readiness

- [ ] Incident escalation procedure documented.
- [ ] Credential revocation and rotation procedure documented.
- [ ] Secure incident recordkeeping established.
- [ ] Emergency remediation process documented.
- [ ] Recovery responsibilities assigned.
- [ ] Applicable notification obligations reviewed.
- [ ] Post-incident review procedure established.

### Readiness declaration

An unchecked item represents an outstanding implementation or verification requirement.

No control should be described as active, certified, or independently validated until supporting evidence is available.

—

# 23. POLICY APPROVAL AND REVISION CONTROL

## 23.1 Approval register

| Approval field | Record |
|—|—|
| Policy authority | MedOrbits Maintainers |
| Responsible owner | Authorized repository maintainer |
| Approval status | Pending |
| Approval date | To be recorded |
| Publication date | To be recorded |
| Next review | 12 months after approval |

## 23.2 Revision history

| Version | Date | Description | Status |
|—|—|—|—|
| 3.0.0 | 11 Dec 2026 | Previous security policy | Superseded upon approval of v4 |
| 4.0.0 | 12 Dec 2026 | Corporate governance structure, expanded security standards, disclosure process, incident response and readiness register | Proposed |

## 23.3 Review requirements

This policy should be reviewed:

- At least annually.
- Following a material security incident.
- Following a major architectural change.
- Following a significant change in applicable requirements.
- When vulnerability disclosure procedures change.
- When security responsibilities change.

## 23.4 Document control

The authoritative version of this policy is the version maintained in the official MedOrbits repository.

Uncontrolled copies, downloaded versions, and excerpts may not reflect the current approved policy.

—

# 24. FINAL POLICY DECLARATION

MedOrbits recognizes the protection of users, information, software, and infrastructure as a continuing responsibility.

The organization aims to develop and maintain secure systems through responsible engineering, controlled access, vulnerability disclosure, risk-based remediation, and ongoing security improvement.

Security reports should be handled privately and responsibly. Confirmed vulnerabilities should be assessed according to their actual impact, and remediation should be prioritized according to risk.

This policy establishes the intended governance standard for these activities. Its operational effectiveness depends on implementation, verification, appropriate authorization, and continuing maintenance.

**MEDORBITS MAINTAINERS**

Information Security & Vulnerability Disclosure Governance

Official website: https://medorbits.in

Official repository: https://github.com/vivekchoubey444-del/MedOrbits

Document ID: `MEDORBITS-POL-SECURITY-001`

Version: `4.0.0`

**END OF CONTROLLED DOCUMENT**
