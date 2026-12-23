<!—
===============================================================================
MEDORBITS
INFORMATION SECURITY & VULNERABILITY DISCLOSURE POLICY
===============================================================================

DOCUMENT CONTROL
-——————————————————————————
Document ID           : MEDORBITS-POL-SECURITY-001
Document Version      : 5.0.0
Document Status       : PROPOSED - MAINTAINER APPROVAL REQUIRED
Document Owner        : MedOrbits Maintainers
Policy Classification : PUBLIC
Effective Date        : Upon formal approval
Last Updated          : 22 December 2026
Review Frequency      : Annual and following material security incidents
Next Review           : 22 December 2027, subject to approval date

ORGANIZATION
-——————————————————————————
Project               : MedOrbits
Website               : https://medorbits.in
Source Repository     : https://github.com/vivekchoubey444-del/MedOrbits
Policy Location       : /SECURITY.md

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
| Version | `5.0.0` |
| Classification | Public |
| Status | Proposed - maintainer approval required |
| Document owner | MedOrbits Maintainers |
| Effective date | Upon formal approval |
| Last updated | 22 December 2026 |
| Review frequency | Annual and following material security incidents |
| Policy location | `/SECURITY.md` |

**Official website:** https://medorbits.in

**Source repository:** https://github.com/vivekchoubey444-del/MedOrbits

—

# DOCUMENT GOVERNANCE

## Document purpose

This policy establishes information security principles, vulnerability disclosure requirements, security responsibilities, and incident management expectations applicable to MedOrbits systems and repository assets.

It provides a governance framework for protecting platform users, application information, educational records, infrastructure, software components, and operational systems.

## Policy authority

This document is maintained under the authority of MedOrbits Maintainers.

Changes must be reviewed and approved by an authorized maintainer before being represented as an approved organizational policy.

## Policy status interpretation

| Status | Meaning |
|—|—|
| Proposed | Awaiting maintainer approval |
| Approved | Formally approved by an authorized maintainer |
| Published | Available through the official repository |
| Under review | Being evaluated for revision |
| Superseded | Replaced by a subsequent approved version |

**Current status:** Proposed - maintainer approval required.

Publication does not establish that all operational controls described in this document are active.

—

# 01. EXECUTIVE SECURITY STATEMENT

MedOrbits recognizes information security, privacy, and operational resilience as essential requirements for responsible platform development and operation.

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
- Business continuity and recovery planning.

Security is a shared responsibility involving maintainers, contributors, authorized researchers, service providers, and other parties with legitimate access to MedOrbits systems.

This policy is a governance document. It is not a security certification, independent audit report, or guarantee that the platform is free from vulnerabilities.

## 1.1 Security principles

| Principle | Organizational expectation |
|—|—|
| Confidentiality | Information is accessible only to authorized identities. |
| Integrity | Information and systems are protected against unauthorized modification. |
| Availability | Services are designed to remain resilient against disruption. |
| Least privilege | Access is limited to the minimum necessary permissions. |
| Defense in depth | Multiple complementary safeguards protect critical assets. |
| Accountability | Security-sensitive actions are attributable where practical. |
| Privacy | Personal information is handled responsibly and proportionately. |
| Resilience | Systems support containment, recovery, and continuity. |
| Secure by design | Security is considered throughout system design and development. |
| Continuous improvement | Security controls are reviewed and improved over time. |

## 1.2 Security objectives

MedOrbits aims to:

1. Reduce exposure to preventable security weaknesses.
2. Establish consistent vulnerability reporting procedures.
3. Protect sensitive user and application information.
4. Maintain appropriate repository and infrastructure controls.
5. Respond to security incidents through structured procedures.
6. Review security risks throughout the software lifecycle.
7. Improve security practices through investigation and lessons learned.
8. Minimize unauthorized access to confidential information.
9. Improve the security of software dependencies and integrations.
10. Maintain evidence of material security decisions where appropriate.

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
- Access-control records.

**Educational and application information**

- Student records.
- Admission enquiries.
- Application information.
- Academic records.
- Submitted certificates and documents.
- Communication records.
- Counselling-related information.

**Financial and transaction-related information**

- Payment references.
- Billing records.
- Subscription information.
- Transaction status information.
- Payment integration credentials.
- Financial reconciliation records.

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
- Security logs.
- Audit records.
- Backup systems.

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
- Software build and release infrastructure.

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
4. Applicable restrictions.
5. The approved testing period.
6. The emergency stop procedure.
7. The appropriate reporting channel.
8. Any applicable rate or request limitations.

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
- Relevant dependency versions.

## 3.2 Historical vulnerabilities

A finding affecting an unsupported release may still be investigated when it reveals a weakness in a currently supported component or creates material risk to current users.

MedOrbits does not guarantee separate security patches for every historical version.

## 3.3 Release security status

Release security status should not be inferred solely from the release date.

Where applicable, maintainers should document:

- Whether the release is supported.
- Whether known security fixes are included.
- Whether critical dependencies remain maintained.
- Whether deployment configuration requires migration.
- Whether a newer release is recommended.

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
- Document a process for handling duplicate reports.

Until verified, reporting availability remains a pending operational requirement.

## 4.5 Emergency disclosure

Reports involving suspected active exploitation, compromised credentials, or ongoing exposure of sensitive information should clearly identify the immediate risk.

Researchers should stop unnecessary testing and submit the finding through an approved private channel.

## 4.6 Reporting limitations

Submission of a report does not automatically establish:

- That the reported issue is a valid vulnerability.
- That the affected system is owned by MedOrbits.
- That the report is eligible for a reward.
- That a particular severity will be assigned.
- That a specific remediation deadline will apply.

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
- Provide enough technical context to reproduce the issue safely.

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

## 6.5 CVSS interpretation

Where CVSS is used, maintainers should record the applicable CVSS version and distinguish the technical score from the organization’s operational priority.

A CVSS score must not be represented as an independent assessment of total business impact.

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
11. Preserve confidentiality of security findings.
12. Avoid testing unrelated systems.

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
- Modify, delete, or corrupt production information.
- Attempt to bypass approved testing restrictions.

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
- Permitted evidence collection.
- Reporting requirements.

Testing must stop immediately if it exposes confidential information, disrupts service, or exceeds the approved scope.

## 7.3 Stop-work requirement

Researchers must stop testing when:

- A system becomes unstable.
- Sensitive information is exposed.
- An unexpected third-party system is reached.
- A test exceeds the approved scope.
- The system owner requests that testing stop.
- There is uncertainty about authorization.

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

This statement:

- Does not authorize testing outside the approved scope.
- Does not extend authorization to third-party systems.
- Does not override applicable law.
- Does not override contractual restrictions.
- Does not guarantee immunity from claims by other parties.
- Does not excuse destructive or unlawful activity.
- Does not establish a financial reward entitlement.

This policy is not a substitute for written authorization where authorization is required.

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
- The risk of exposing users to additional harm.

## 8.4 Disclosure coordination

The researcher and authorized maintainer should make reasonable efforts to coordinate:

- Technical validation.
- Remediation status.
- Public advisory wording.
- Affected release information.
- Researcher acknowledgment.
- Disclosure timing.

No guaranteed disclosure date is established by this policy.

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

## 9.6 Unresolved findings

If remediation cannot be completed immediately, maintainers should consider:

- Temporary mitigation.
- Exposure reduction.
- Feature restriction.
- Credential rotation.
- Additional monitoring.
- User notification where required.
- A documented remediation plan.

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
- Privileged operations should be attributable where practical.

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

## 11.3 Authentication controls

Where supported, privileged and sensitive accounts should use multi-factor authentication.

Authentication systems should be reviewed for:

- Password storage security.
- Session lifecycle.
- Account recovery.
- Brute-force resistance.
- Token validation.
- Credential rotation.
- Account lockout or throttling controls.
- Administrative access restrictions.

## 11.4 Credential exposure response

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

## 11.5 Access review

Access reviews should consider:

- Current role.
- Operational need.
- Privileged permissions.
- Unused accounts.
- Departed contributors.
- External integrations.
- Service accounts.
- Emergency access arrangements.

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
- Investigate unexpected package ownership or maintenance changes.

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
| Software composition analysis | Dependency inventory and risk analysis |
| SBOM generation | Software component inventory |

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

## 12.4 Lockfile integrity

Dependency lockfiles should be reviewed and committed consistently with the relevant package manifests.

Unexpected dependency changes should be investigated before merging.

## 12.5 Supply-chain incident response

Suspected malicious or compromised dependencies should be assessed for:

- Affected versions.
- Installation and execution history.
- Build and deployment exposure.
- Credential access.
- Runtime impact.
- Required dependency replacement.
- Potential credential rotation.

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
- Review reusable workflow permissions.
- Protect privileged workflows against untrusted inputs.

## 13.3 Pull-request security

Security-sensitive changes should receive appropriate review.

Reviewers should consider:

- Authentication and authorization changes.
- Secret handling.
- Database access.
- Input validation.
- File processing.
- Workflow permissions.
- Deployment behavior.
- Dependency changes.
- Logging and personal-data exposure.

## 13.4 Deployment security

Production deployments should use approved credentials, controlled environments, and appropriate release procedures.

Development, staging, and production credentials should be separated where practical.

A successful CI workflow does not independently establish that the deployed application is secure.

## 13.5 Release integrity

Where supported, release processes should protect:

- Source revision identity.
- Build configuration.
- Release artifacts.
- Deployment credentials.
- Release approvals.
- Artifact integrity records.
- Rollback procedures.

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
- Secure credential storage.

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
- Safe URL and redirect validation.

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
- Object-level authorization.
- Request-size restrictions.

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

## 14.6 Database security

Where databases are used, controls should address:

- Parameterized queries.
- Restricted database roles.
- Credential protection.
- Network access restrictions.
- Backup protection.
- Safe migration procedures.
- Appropriate audit logging.
- Secure connection configuration.

## 14.7 Frontend security

Frontend applications should consider:

- Cross-site scripting prevention.
- Safe handling of untrusted HTML.
- Secure token handling.
- Content Security Policy where appropriate.
- Safe external links.
- Third-party script review.
- Sensitive information exposure.
- Secure browser storage practices.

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
- Suspected data exfiltration.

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

## 15.6 Incident communication

External communications should be coordinated by authorized personnel.

Notifications should be accurate, proportionate, and consistent with applicable legal obligations.

Unverified incident details should not be presented as confirmed facts.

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
- Restrict integration permissions.
- Document critical external dependencies.

## 16.3 Third-party limitations

MedOrbits cannot guarantee the security, availability, or operational performance of systems controlled by independent providers.

## 16.4 Provider incident response

When a third-party incident may affect MedOrbits:

1. Identify the affected integration.
2. Review available provider notices.
3. Determine whether MedOrbits data or credentials may be affected.
4. Restrict or suspend affected integrations where justified.
5. Rotate exposed credentials where necessary.
6. Assess notification obligations.
7. Record relevant decisions and corrective actions.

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
- Reviewing operational readiness.

## 17.2 Contributors

Contributors are expected to:

- Follow secure development practices.
- Avoid hardcoded credentials.
- Protect confidential information.
- Report suspected vulnerabilities privately.
- Review security implications of their changes.
- Follow repository and deployment requirements.
- Avoid unauthorized production access.
- Protect sensitive information encountered during development.

## 17.3 Authorized researchers

Researchers are expected to:

- Obtain appropriate authorization.
- Follow approved testing scope.
- Minimize operational impact.
- Avoid unnecessary information access.
- Report findings privately.
- Respect applicable laws and stop requests.

## 17.4 Service providers

Where contractually applicable, service providers should follow agreed security requirements, protect entrusted information, and report relevant incidents through established channels.

## 17.5 Accountability limitation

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
- Disclosure information.

Sensitive exploit details should not be published unnecessarily.

## 18.1 Researcher acknowledgment

With the researcher’s permission, MedOrbits may acknowledge valid security contributions in an advisory or release note.

No public acknowledgment should be made without appropriate permission.

## 18.2 Financial rewards

This policy does not establish a paid bug-bounty program.

No financial reward, bounty, or compensation is promised unless a separate program with published terms is formally introduced.

## 18.3 Advisory accuracy

Published advisories should distinguish:

- Confirmed vulnerabilities.
- Affected releases.
- Available patches.
- Known workarounds.
- Unverified reports.
- Third-party dependencies.
- Remaining limitations.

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
- Changes to security configuration.

## 19.1 Monitoring standards

Logs should:

- Avoid recording passwords and authentication tokens.
- Avoid unnecessary personal information.
- Be protected against unauthorized access.
- Have appropriate retention limits.
- Support investigation where legally and operationally appropriate.
- Be accessible only to authorized personnel.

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
- Backup and recovery readiness.

A periodic review does not automatically constitute an independent penetration test, external audit, or security certification.

## 19.3 Security evidence

Where practical, material security reviews should retain evidence of:

- Review date.
- Scope.
- Responsible reviewer.
- Findings.
- Remediation actions.
- Outstanding risks.
- Approval decisions.

Evidence must be protected from unauthorized disclosure.

—

# 20. BACKUP, RECOVERY AND OPERATIONAL RESILIENCE

Where production data and services are maintained, appropriate backup and recovery arrangements should be considered.

## 20.1 Backup protection

Backup processes should consider:

- Access restrictions.
- Encryption where appropriate.
- Credential separation.
- Retention limits.
- Integrity verification.
- Secure storage.
- Protection against unauthorized deletion.
- Recovery documentation.

## 20.2 Recovery readiness

Recovery procedures should identify:

- Responsible personnel.
- Relevant systems.
- Recovery prerequisites.
- Backup sources.
- Restoration procedures.
- Integrity verification.
- Application validation.
- Communication responsibilities.

## 20.3 Restoration testing

Where practical, recovery procedures should be tested periodically.

The existence of a backup does not prove that the backup is complete, recoverable, or suitable for production restoration.

## 20.4 Continuity limitations

This policy does not establish specific recovery time objectives or recovery point objectives.

Such objectives should be separately documented and approved when operationally required.

—

# 21. POLICY EXCEPTIONS AND LIMITATIONS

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
- Does not independently authorize access to production systems.
- Does not replace contractual security requirements.

MedOrbits may amend this policy as its systems, architecture, and operational requirements evolve.

—

# 22. OFFICIAL SECURITY RESOURCES

| Resource | Official destination |
|—|—|
| MedOrbits website | https://medorbits.in |
| GitHub repository | https://github.com/vivekchoubey444-del/MedOrbits |
| Security policy | `/SECURITY.md` |
| Private vulnerability reporting | GitHub Security section, when enabled |
| Alternative reporting | Security contact officially published on the website |
| Contribution guidelines | `CONTRIBUTING.md` |
| Support policy | `SUPPORT.md` |
| Code of Conduct | `CODE_OF_CONDUCT.md` |

**Reporting notice:** Do not submit confidential vulnerability details through a public issue or ordinary public discussion.

—

# 23. IMPLEMENTATION AND READINESS REGISTER

The following register identifies the operational requirements that must be verified before the policy is treated as fully implemented.

## 23.1 Vulnerability disclosure readiness

- [ ] GitHub Private Vulnerability Reporting enabled, or an approved alternative published.
- [ ] Security contact officially published and verified.
- [ ] Reporting channel monitored.
- [ ] Vulnerability triage responsibility assigned.
- [ ] Restricted access to security reports established.
- [ ] Secure evidence-handling procedure documented.
- [ ] Researcher communication procedure established.
- [ ] Coordinated disclosure procedure documented.
- [ ] Duplicate-report handling procedure established.

## 23.2 Repository security readiness

- [ ] Branch protection or repository rulesets configured.
- [ ] Pull-request review requirements enabled.
- [ ] Code-owner review requirements configured where appropriate.
- [ ] Production secrets stored securely.
- [ ] GitHub Actions permissions reviewed.
- [ ] Third-party workflow actions reviewed.
- [ ] Secret scanning configured where available.
- [ ] Dependency security checks configured.
- [ ] Repository access reviewed.
- [ ] Release permissions reviewed.
- [ ] Sensitive workflow changes subject to appropriate review.

## 23.3 Application security readiness

- [ ] Authentication controls reviewed.
- [ ] Server-side authorization verified.
- [ ] Sensitive API operations reviewed.
- [ ] Document ownership checks verified.
- [ ] File-upload controls reviewed.
- [ ] Database access restrictions reviewed.
- [ ] Sensitive logging practices reviewed.
- [ ] Development and production credentials separated.
- [ ] Session security reviewed.
- [ ] Administrative access reviewed.
- [ ] Input validation and output encoding reviewed.

## 23.4 Incident response readiness

- [ ] Incident escalation procedure documented.
- [ ] Credential revocation and rotation procedure documented.
- [ ] Secure incident recordkeeping established.
- [ ] Emergency remediation process documented.
- [ ] Recovery responsibilities assigned.
- [ ] Applicable notification obligations reviewed.
- [ ] Post-incident review procedure established.
- [ ] Incident communication responsibility assigned.

## 23.5 Backup and recovery readiness

- [ ] Backup ownership assigned.
- [ ] Backup access restricted.
- [ ] Backup integrity verification documented.
- [ ] Recovery procedure documented.
- [ ] Restoration responsibilities assigned.
- [ ] Recovery testing planned or completed.
- [ ] Retention requirements reviewed.

### Readiness declaration

An unchecked item represents an outstanding implementation or verification requirement.

No control should be described as active, certified, or independently validated until supporting evidence is available.

—

# 24. POLICY APPROVAL AND REVISION CONTROL

## 24.1 Approval register

| Approval field | Record |
|—|—|
| Policy authority | MedOrbits Maintainers |
| Responsible owner | Authorized repository maintainer |
| Approval status | Pending |
| Approval date | To be recorded |
| Publication date | To be recorded |
| Effective date | Upon formal approval |
| Next review | 12 months after approval |

## 24.2 Revision history

| Version | Date | Description | Status |
|—|—|—|—|
| 3.0.0 | 11 December 2026 | Previous security policy | Previous version |
| 4.0.0 | 12 December 2026 | Expanded security governance, disclosure, incident response and readiness requirements | Superseded by proposed v5 |
| 5.0.0 | 22 December 2026 | Expanded application security, access governance, supply-chain controls, CI/CD security, backup and recovery, incident communication and operational readiness | Proposed |

## 24.3 Review requirements

This policy should be reviewed:

- At least annually.
- Following a material security incident.
- Following a major architectural change.
- Following a significant change in applicable requirements.
- When vulnerability disclosure procedures change.
- When security responsibilities change.
- When material infrastructure or deployment changes occur.

## 24.4 Document control

The authoritative version of this policy is the version maintained in the official MedOrbits repository.

Uncontrolled copies, downloaded versions, and excerpts may not reflect the current approved policy.

## 24.5 Policy consistency

This policy should be reviewed alongside:

- `SUPPORT.md`
- `CONTRIBUTING.md`
- `CODE_OF_CONDUCT.md`
- `GOVERNANCE.md`, if available
- Repository security configuration.
- Relevant deployment and incident-response documentation.

Where documents conflict, the responsible maintainers should resolve the inconsistency and publish an approved revision.

—

# 25. FINAL POLICY DECLARATION

MedOrbits recognizes the protection of users, information, software, and infrastructure as a continuing responsibility.

The organization aims to develop and maintain secure systems through responsible engineering, controlled access, vulnerability disclosure, risk-based remediation, and ongoing security improvement.

Security reports should be handled privately and responsibly. Confirmed vulnerabilities should be assessed according to their actual impact, and remediation should be prioritized according to risk.

This policy establishes the intended governance standard for these activities. Its operational effectiveness depends on implementation, verification, appropriate authorization, and continuing maintenance.

**MEDORBITS MAINTAINERS**

Information Security & Vulnerability Disclosure Governance

Official website: https://medorbits.in

Official repository: https://github.com/vivekchoubey444-del/MedOrbits

Document ID: `MEDORBITS-POL-SECURITY-001`

Version: `5.0.0`

Classification: Public

Status: Proposed - maintainer approval required.

—

**MEDORBITS ENGINEERING**

*Education | Admissions | Careers | Recruitment | Technology*

*Protecting information. Strengthening systems. Improving continuously.*

**END OF CONTROLLED DOCUMENT**
