<!—
===============================================================================
MEDORBITS | SECURITY POLICY & VULNERABILITY DISCLOSURE STANDARD
===============================================================================

File:              /SECURITY.md
Project:           MedOrbits
Website:           https://medorbits.in
Repository:        https://github.com/vivekchoubey444-del/MedOrbits

Policy ID:         MEDORBITS-POL-SECURITY-001
Policy Version:    3.0.0
Policy Status:     Maintainer publication and configuration required
Effective Date:    08 December 2026
Last Updated:      11 December 2026
Policy Owner:      MedOrbits Maintainers
Classification:    Public
Review Cycle:      At least annually and after material security incidents

SECURITY NOTICE:
This document describes the intended security framework. It does not
certify that the listed controls, reporting facilities, or operational
procedures have already been configured.

Do not conduct security testing against production systems without
explicit authorization from the relevant system owner.

===============================================================================
—>

# MedOrbits — Security Policy

**Project:** MedOrbits  
**Website:** https://medorbits.in  
**Repository:** https://github.com/vivekchoubey444-del/MedOrbits  
**Policy ID:** `MEDORBITS-POL-SECURITY-001`  
**Policy Version:** `3.0.0`  
**Policy Status:** Maintainer publication and configuration required  
**Effective Date:** 8 December 2026  
**Last Updated:** 11 December 2026  
**Policy Owner:** MedOrbits Maintainers  
**Review Cycle:** At least annually

—

## 1. Purpose and Security Commitment

MedOrbits is committed to protecting the confidentiality, integrity, and availability of its platform, users, information, applications, and infrastructure.

This policy establishes the security requirements and operational expectations for:

- Reporting suspected security vulnerabilities.
- Conducting authorized security research.
- Investigating and classifying security findings.
- Coordinating remediation and responsible disclosure.
- Protecting user information and submitted documents.
- Managing credentials, dependencies, source code, and deployment systems.
- Responding to confirmed or suspected security incidents.
- Maintaining appropriate repository and infrastructure security controls.

Security is a continuous responsibility shared by maintainers, contributors, authorized researchers, and relevant service providers.

This policy is intended to support responsible security practices. It is not a certification, warranty, or guarantee that every component of MedOrbits is free from vulnerabilities.

### 1.1 Security objectives

MedOrbits aims to maintain the following security objectives:

| Objective | Requirement |
|—|—|
| Confidentiality | Prevent unauthorized disclosure of protected information |
| Integrity | Prevent unauthorized modification or destruction of data |
| Availability | Protect services against unauthorized disruption |
| Authentication | Verify the identity of users and services |
| Authorization | Restrict actions to appropriately authorized identities |
| Accountability | Maintain appropriate records of security-sensitive activities |
| Resilience | Support containment, recovery, and continuity after incidents |
| Privacy | Minimize unnecessary collection and exposure of personal information |

### 1.2 Protected assets

The security scope includes, where operated or controlled by MedOrbits:

- User accounts, authentication credentials, and sessions.
- Personal information and uploaded documents.
- Educational records and admission-related information.
- Applications, enquiries, and student records.
- Payment-related application data and transaction references.
- Databases, storage systems, and backups.
- APIs, application services, and administrative interfaces.
- Website availability and infrastructure.
- Source code and repository configuration.
- CI/CD workflows and deployment configurations.
- Third-party integration credentials used by MedOrbits.
- Security logs, audit records, and operational configuration.

Actual scope depends on ownership, control, deployment status, and explicit authorization.

## 2. Scope and Authorization

### 2.1 Potentially in-scope systems

Security reports may concern MedOrbits-owned or controlled systems, including:

- The official MedOrbits website.
- The MedOrbits GitHub repository.
- Application APIs and backend services.
- Authentication and authorization functionality.
- Database and file-storage integrations.
- Official deployment configurations.
- CI/CD workflows and repository automation.
- MedOrbits-operated administrative interfaces.
- Application-level integrations developed and maintained by MedOrbits.

A component is not automatically in scope merely because it is linked from the MedOrbits website or repository.

### 2.2 Scope verification

Before conducting any security testing, the researcher must verify:

1. The identity of the system owner.
2. The exact system or component being tested.
3. Whether the relevant owner has authorized the activity.
4. The permitted testing methods.
5. Any restrictions on test accounts, data, or environments.
6. The authorized testing period.
7. The procedure for stopping or reporting an issue.

If any of these matters is unclear, testing must not proceed until written clarification is obtained.

### 2.3 Out-of-scope systems

Unless the relevant owner provides explicit authorization, this policy does not authorize testing of:

- Third-party hosting infrastructure.
- Payment gateway infrastructure.
- External identity providers.
- Cloud provider infrastructure.
- University, college, government, or examination portals.
- External email, messaging, and analytics services.
- Systems belonging to other organizations or individuals.
- Third-party packages and services outside MedOrbits’ administrative control.
- Personal accounts or devices belonging to other individuals.

Researchers must obtain authorization from the appropriate system owner before testing those systems.

### 2.4 Authorization requirement

Publication of this policy is not blanket authorization to conduct penetration testing against production infrastructure.

Testing must remain within the exact scope, methods, and limitations expressly authorized by the system owner.

The existence of a vulnerability reporting channel does not independently grant permission to:

- Access production user accounts.
- Retrieve confidential documents.
- Modify production data.
- Perform destructive testing.
- Conduct automated scanning that may disrupt services.
- Bypass access controls beyond what has been expressly authorized.

### 2.5 Production testing

Production testing should be avoided unless specifically authorized.

Where testing is approved, the authorization should identify:

- Approved systems and endpoints.
- Permitted testing methods.
- Test accounts and synthetic data.
- Testing dates and time window.
- Rate and request limitations.
- Emergency stop procedure.
- Responsible contact person.

Researchers must immediately stop if testing exposes sensitive information, affects service availability, or exceeds the authorized scope.

## 3. Supported Versions

Security fixes are prioritized for actively maintained production releases.

| Release category | Security support |
|—|—|
| Current production release | Supported |
| Previous production release | Reviewed where feasible |
| Development builds | Best-effort |
| Pre-release builds | Best-effort |
| Unsupported releases | No guaranteed security support |

### 3.1 Version identification

Where practical, vulnerability reports should identify:

- Release version.
- Git commit or revision.
- Affected component.
- Deployment environment.
- Relevant configuration.
- Whether the issue also affects the current production release.

### 3.2 Unsupported releases

A vulnerability affecting an unsupported release may still be investigated when it affects current users or reveals a security weakness in a supported component.

Security fixes may require upgrading to a newer supported release.

MedOrbits does not guarantee that every historical version will receive an independent security patch.

## 4. Reporting a Security Vulnerability

Do not disclose suspected vulnerabilities through:

- Public GitHub issues.
- Public pull requests.
- Public GitHub Discussions.
- Social media.
- Public forums.
- Unapproved support channels.

### 4.1 Preferred reporting method

Use GitHub Private Vulnerability Reporting when it has been enabled for the MedOrbits repository.

Repository:

https://github.com/vivekchoubey444-del/MedOrbits

Reporting procedure:

1. Open the MedOrbits repository.
2. Navigate to the repository Security section.
3. Locate the private vulnerability reporting facility.
4. Submit the vulnerability report privately.
5. Include sufficient technical information for investigation.
6. Remove unnecessary personal information, credentials, and confidential data.

The reporting facility must be verified as enabled before it is advertised as operational.

### 4.2 Alternative reporting method

If private vulnerability reporting is unavailable, use a security contact explicitly published on:

https://medorbits.in

Do not assume that a general admissions, sales, customer-support, or recruitment channel is an approved secure reporting channel.

No unpublished or unverified email address should be treated as an official security contact.

### 4.3 Reporting availability requirement

Before announcing this policy as fully operational, maintainers must:

- Enable GitHub Private Vulnerability Reporting, if available.
- Publish a monitored security contact.
- Assign responsibility for receiving and investigating reports.
- Establish secure handling of vulnerability evidence.
- Restrict access to sensitive reports.
- Establish an escalation and remediation process.

Until these actions are completed, reporting arrangements must be treated as pending configuration.

### 4.4 Emergency reports

If a researcher believes a vulnerability is actively being exploited, the report should clearly identify the suspected active exploitation and immediate risk.

Do not publish exploit details publicly.

Use the approved private reporting channel and avoid further testing that could expose information or disrupt services.

## 5. Required Vulnerability Report Information

A useful report should include, where applicable:

1. Vulnerability title.
2. Affected system, component, endpoint, or release.
3. Technical description.
4. Reproduction steps.
5. Expected and actual behavior.
6. Security impact.
7. Potential attack scenario.
8. Minimal proof of concept.
9. Relevant sanitized request and response examples.
10. Suggested remediation, if known.
11. Researcher contact information for follow-up.
12. Testing authorization or scope reference, where applicable.

### 5.1 Example report

**Title:** Broken access control in application document endpoint

**Affected component:** Application document API

**Description:**

An authenticated user may be able to access an application document associated with another account.

**Potential impact:**

Unauthorized disclosure of confidential application information.

**Reproduction:**

Provide a controlled reproduction using authorized test accounts and synthetic documents in an approved environment.

**Suggested remediation:**

Enforce server-side authorization against the authenticated user’s permissions and the requested document’s ownership on every relevant operation.

### 5.2 Evidence handling

Do not submit:

- Real passwords or authentication tokens.
- Private keys or live API credentials.
- Unredacted personal identification documents.
- Actual student application files.
- Payment card information.
- Unnecessary personal or confidential records.
- Unredacted production database exports.

Use synthetic data and sanitized evidence wherever possible.

### 5.3 Evidence minimization

A vulnerability report should demonstrate the security issue without collecting more information than necessary.

Researchers should:

- Capture the minimum evidence needed.
- Redact personal identifiers.
- Avoid downloading entire records or databases.
- Avoid retaining copies of confidential information.
- Securely dispose of temporary evidence when no longer required.

## 6. Vulnerability Categories

MedOrbits welcomes good-faith reports involving demonstrable security weaknesses in authorized, in-scope systems.

### 6.1 Authentication and account security

Examples include:

- Authentication bypass.
- Account takeover.
- Weak password-reset mechanisms.
- Insecure session management.
- Multi-factor authentication weaknesses.
- Insecure token generation, validation, or storage.
- Session fixation.
- Improper session invalidation.
- Inadequate authentication enforcement.

### 6.2 Authorization and access control

Examples include:

- Broken object-level authorization.
- Broken function-level authorization.
- Privilege escalation.
- Insecure direct object references.
- Unauthorized administrative access.
- Improper role-based access control.
- Cross-account data access.
- Missing server-side ownership checks.

### 6.3 Application and API security

Examples include:

- SQL injection.
- Command injection.
- Cross-site scripting.
- Server-side request forgery.
- Insecure deserialization.
- Improper input validation.
- Sensitive information disclosure.
- Insecure error handling.
- Authentication and authorization weaknesses.
- Security-relevant rate-limit bypass.

### 6.4 Database and storage security

Examples include:

- Unauthorized database access.
- SQL injection.
- Insecure database configuration.
- Publicly accessible private storage.
- Inadequate access restrictions.
- Unprotected sensitive information.
- Improper backup access controls.
- Inadequate separation between user records.

### 6.5 Frontend and browser security

Examples include:

- Cross-site scripting.
- Cross-site request forgery.
- Clickjacking.
- Insecure client-side storage.
- Content Security Policy weaknesses.
- Exposure of confidential data in browser responses.
- Unsafe handling of untrusted content.
- Insecure cross-origin configuration.

### 6.6 Infrastructure and deployment security

Examples include:

- Exposed secrets or credentials.
- Insecure server configuration.
- Publicly exposed administrative services.
- Insecure CI/CD workflows.
- Excessive workflow permissions.
- Misconfigured cloud storage.
- Vulnerable dependencies.
- Inadequate transport security.
- Unauthorized deployment access.
- Insecure environment configuration.

### 6.7 Privacy and document security

Examples include:

- Unauthorized access to uploaded documents.
- Disclosure of personal or educational information.
- Improper document ownership checks.
- Insecure file-upload handling.
- Unsafe file processing.
- Sensitive information exposed through logs.
- Inadequate retention or deletion controls.
- Insecure document download permissions.

### 6.8 Supply-chain and repository security

Examples include:

- Compromised dependencies.
- Malicious package introduction.
- Exposed repository secrets.
- Insecure GitHub Actions permissions.
- Untrusted workflow execution.
- Unauthorized repository modifications.
- Insecure release and deployment processes.
- Inadequate protection of release artifacts.

## 7. Findings That May Not Qualify

The following are not automatically considered valid vulnerabilities:

- Missing security headers without a demonstrated security impact.
- Version disclosure without a demonstrated exploitable weakness.
- Generic scanner findings without evidence.
- Self-XSS requiring a user to execute their own injected content.
- Reports based solely on theoretical concerns.
- Public information that is intentionally accessible.
- Rate-limit observations without a meaningful security impact.
- Vulnerabilities affecting only unauthorized third-party systems.
- Issues that require access the reporter was never authorized to obtain.

This section does not prevent maintainers from reviewing useful security-hardening recommendations.

A finding’s validity depends on its actual impact, exploitability, and affected system.

## 8. Responsible Research Requirements

Researchers must:

- Obtain appropriate authorization before testing.
- Follow the declared testing scope.
- Prefer non-production environments.
- Use test accounts and synthetic information.
- Minimize the number of requests and actions needed to demonstrate a finding.
- Avoid accessing other users’ accounts or documents.
- Avoid modifying, deleting, or corrupting production data.
- Stop testing immediately if sensitive information is exposed.
- Report findings privately.
- Preserve only the minimum evidence required.
- Cooperate reasonably with investigation and disclosure coordination.
- Respect any authorization restrictions and stop requests.

Researchers must not:

- Conduct denial-of-service or resource-exhaustion attacks.
- Perform destructive testing.
- Exfiltrate personal, educational, financial, or confidential information.
- Use social engineering against employees, students, applicants, or users.
- Install malware, backdoors, or persistent access mechanisms.
- Attempt unauthorized access to third-party systems.
- Exploit vulnerabilities beyond the minimum necessary to demonstrate impact.
- Conduct phishing, credential harvesting, or impersonation.
- Publicly disclose an unresolved vulnerability without appropriate coordination.
- Continue testing after authorization has been withdrawn or a stop request has been issued.
- Attempt to evade security monitoring or conceal unauthorized activity.

## 9. Safe Harbor

MedOrbits values good-faith security research that follows this policy.

To the extent permitted by applicable law, MedOrbits does not intend to pursue legal action solely because a researcher has conducted security testing that:

1. Is performed in good faith.
2. Is limited to systems and activities expressly authorized.
3. Complies with this policy.
4. Avoids unnecessary access to personal or confidential information.
5. Does not disrupt or degrade services.
6. Is reported privately and promptly.

This statement:

- Does not provide authorization to test systems outside the approved scope.
- Does not extend to third-party systems or infrastructure.
- Does not excuse unlawful conduct.
- Does not override contractual obligations or third-party terms.
- Does not guarantee immunity from legal action by other parties.
- Does not create a financial reward or bug-bounty entitlement.
- Does not prevent MedOrbits from taking appropriate action when research exceeds the authorized scope.

Where a researcher is uncertain whether an activity is authorized, they must stop and request written clarification before proceeding.

This section is a statement of intended policy and should not be interpreted as a legal guarantee or blanket waiver of rights.

## 10. Acknowledgment and Response Targets

MedOrbits aims to handle valid reports consistently and communicate meaningful progress.

| Activity | Target |
|—|—|
| Initial acknowledgment | Within 3 business days |
| Initial assessment | Within 7 business days |
| Severity classification | As soon as reasonably possible |
| Remediation planning | Based on severity and exposure |
| Researcher updates | At reasonable intervals |
| Disclosure coordination | By agreement where feasible |

These are operational targets, not guaranteed service-level agreements.

Response times may be affected by:

- Report quality.
- Severity.
- Investigation complexity.
- Third-party dependencies.
- Holidays.
- Maintainer availability.
- Available operational resources.

If a report is incomplete, maintainers may request additional information before completing the assessment.

### 10.1 Business-day definition

Unless a separate written agreement provides otherwise:

- Business days are Monday through Friday.
- The reference timezone is India Standard Time (IST).
- Public holidays and operational closures are excluded.
- A response period begins when a report reaches an officially monitored security channel.

An unmonitored channel must not be represented as an active reporting facility.

### 10.2 Acknowledgment versus resolution

Acknowledgment confirms receipt.

It does not mean:

- The finding has been verified.
- The finding has been accepted.
- A vulnerability has been confirmed.
- A remediation deadline has been agreed.
- A security patch has been released.

## 11. Severity Classification and Prioritization

MedOrbits may use the Common Vulnerability Scoring System (CVSS) as a reference framework alongside business impact, exploitability, exposure, and the sensitivity of affected information.

The following classification is an operational guideline.

| Severity | Typical examples | Response priority |
|—|—|—|
| Critical | Severe remote compromise, widespread account compromise, large-scale sensitive data exposure | Emergency |
| High | Authentication bypass, significant privilege escalation, serious authorization failure | Urgent |
| Medium | Limited unauthorized access or exploitable security weakness | Elevated |
| Low | Limited-impact information disclosure or minor security weakness | Normal |
| Informational | Hardening recommendations without a demonstrated vulnerability | Advisory |

### 11.1 Severity assessment criteria

Maintainers may consider:

- Exploitability and attack complexity.
- Authentication requirements.
- Required user interaction.
- Scope of affected systems.
- Confidentiality impact.
- Integrity impact.
- Availability impact.
- Number and type of potentially affected users.
- Exposure of sensitive educational or personal information.
- Existing mitigations and compensating controls.

### 11.2 Severity limitations

A technical severity score is not necessarily equivalent to operational risk.

For example, a weakness affecting a sensitive application-document service may require additional attention because of the nature of the exposed information.

Final severity classification remains subject to technical investigation.

### 11.3 Reclassification

Maintainers may revise severity when:

- New evidence becomes available.
- Exploitability changes.
- The affected system is identified more accurately.
- The actual exposure is different from the initial report.
- A mitigation changes the practical impact.

Where appropriate, the reason for material reclassification should be communicated to the researcher.

## 12. Investigation and Remediation Process

For a valid vulnerability report, maintainers should:

1. Record the report securely.
2. Confirm that the affected system is within scope.
3. Acknowledge receipt.
4. Reproduce the issue safely.
5. Identify affected components and versions.
6. Assess exploitability and potential impact.
7. Assign a severity classification.
8. Determine remediation and containment measures.
9. Develop and test the security fix.
10. Deploy the fix through an approved release process.
11. Verify remediation.
12. Coordinate researcher communication and disclosure.
13. Record the outcome without retaining unnecessary sensitive information.

### 12.1 Emergency remediation

For critical vulnerabilities, maintainers may prioritize immediate containment over normal release scheduling.

Possible measures include:

- Disabling an affected endpoint or feature.
- Revoking compromised credentials.
- Restricting access to an affected service.
- Blocking a known attack path.
- Applying an emergency security patch.
- Temporarily suspending a vulnerable integration.
- Restricting administrative access.

Emergency actions must be documented and reviewed after containment.

### 12.2 Verification requirements

A security fix should be evaluated for:

- Confirmation of the original finding, where safely possible.
- Confirmation that the original attack path is no longer exploitable.
- Regression testing.
- Authorization and access-control coverage.
- Relevant automated security checks.
- Unintended effects on legitimate users.
- Compatibility with supported application versions.

A merged code change alone is not proof that a production vulnerability has been resolved.

### 12.3 Remediation limitations

Remediation may depend on:

- Third-party providers.
- External infrastructure.
- Release availability.
- Compatibility requirements.
- Data migration.
- Operational risk.
- Maintainer capacity.

Where a complete fix is not immediately available, maintainers may apply a temporary mitigation.

## 13. Data Protection and Privacy

All maintainers and contributors must protect personal, educational, application, and payment-related information.

Examples include:

- Names and contact information.
- Identification documents.
- Academic records and certificates.
- Admission applications.
- Uploaded documents.
- Authentication credentials.
- Payment-related records and transaction references.
- Confidential support communications.

Sensitive information must not be placed in:

- Public GitHub issues or pull requests.
- Commit messages.
- Public test fixtures.
- Unprotected application logs.
- Public screenshots or recordings.
- Unrestricted storage locations.
- Source code or configuration files.
- Public documentation or example datasets.

### 13.1 Data-handling principles

MedOrbits should apply:

- Data minimization.
- Least-privilege access.
- Purpose limitation.
- Appropriate encryption.
- Secure transmission.
- Controlled retention.
- Restricted administrative access.
- Secure deletion where applicable.
- Synthetic test data instead of real user records.

### 13.2 Sensitive document protection

Where document handling is implemented, maintainers should review:

- Upload authorization.
- File ownership verification.
- Download authorization.
- File type and size validation.
- Safe storage locations.
- Malware scanning where appropriate.
- Access logging.
- Retention and deletion procedures.
- Protection against unauthorized document enumeration.

### 13.3 Internal handling

Authorized personnel should:

- Restrict access to information on a need-to-know basis.
- Avoid copying personal information into public issue discussions.
- Use sanitized logs when investigating defects.
- Avoid unnecessary downloads or local copies of confidential records.
- Use approved storage and communication systems.
- Follow applicable retention and deletion procedures.
- Escalate suspected data exposure through the appropriate incident process.

This policy does not itself establish a complete privacy notice, retention schedule, or legal basis for processing personal information.

## 14. Secrets and Credential Management

The following must never be committed to the repository in live or usable form:

- Database passwords.
- API keys.
- JWT signing secrets.
- Session secrets.
- Private certificates and keys.
- SSH private keys.
- Cloud provider credentials.
- Payment gateway secrets.
- SMTP credentials.
- Production environment files.
- Backup encryption keys.
- Deployment tokens.
- Personal access tokens.

Use approved secret-management facilities, such as GitHub Actions Secrets and protected environment variables provided by the deployment platform.

### 14.1 Secret management requirements

Maintainers should:

1. Use separate credentials for development, staging, and production.
2. Apply least-privilege permissions.
3. Restrict secret access to approved workflows and personnel.
4. Rotate credentials according to risk and operational requirements.
5. Remove unused credentials.
6. Review secret access periodically.
7. Avoid printing secrets in CI logs.
8. Prevent secrets from being exposed to untrusted pull-request code.

### 14.2 Secret exposure response

If a secret is exposed:

1. Revoke or rotate the credential immediately.
2. Identify the systems and services that use it.
3. Review relevant access logs and activity.
4. Investigate possible unauthorized use.
5. Replace the credential in authorized configuration.
6. Remove exposed material from repository history where appropriate.
7. Review affected deployments and integrations.
8. Record the incident and corrective actions.

**Critical reminder:** Deleting a secret from a commit, branch, or repository history does not invalidate the credential. Rotation or revocation is essential.

Never paste live credentials into security reports, support messages, or public discussions.

## 15. Dependency and Supply-Chain Security

MedOrbits may use automated dependency-management and security-analysis tools where configured.

Contributors must:

- Prefer maintained and reputable dependencies.
- Review dependency changes before merging.
- Keep package manifests and lockfiles synchronized.
- Investigate security advisories.
- Avoid unnecessary dependencies.
- Review package lifecycle scripts and permissions.
- Use supported runtime versions.
- Avoid unverified packages and suspicious installation instructions.
- Review dependency provenance where practical.

### 15.1 Potential security tools

Depending on repository configuration, the project may use:

- GitHub Dependabot.
- Renovate.
- GitHub CodeQL.
- GitHub secret scanning.
- GitHub dependency review.
- npm audit.
- Software composition analysis tools.
- Container image scanning tools.
- Static application security testing.

These tools must be configured and maintained before being represented as active controls.

### 15.2 Dependency update handling

Security-related dependency updates should be reviewed according to:

- Advisory severity.
- Affected version range.
- Exploitability.
- Application exposure.
- Available patched version.
- Compatibility and regression risk.

Automated scanners are supplementary controls. They do not guarantee that an application is secure or replace code review and runtime testing.

## 16. Repository and CI/CD Security

Repository and deployment changes must follow least-privilege principles.

Maintainers should:

- Restrict GitHub Actions permissions to the minimum required.
- Pin third-party GitHub Actions to verified commit SHAs where practical.
- Protect production deployment environments.
- Require appropriate pull-request reviews.
- Enable branch protection or repository rulesets.
- Require relevant CI checks before merging.
- Restrict direct and force pushes to protected branches.
- Avoid exposing production secrets to untrusted pull-request code.
- Review changes to workflows, permissions, and deployment scripts.
- Audit repository access and credentials periodically.
- Separate development, staging, and production credentials.
- Review release and artifact integrity.

### 16.1 Workflow security

Security-sensitive workflow changes should receive additional review.

Workflows should avoid:

- Unnecessary write permissions.
- Untrusted code execution with privileged credentials.
- Unsafe use of untrusted pull-request data.
- Exposing secrets in logs or artifacts.
- Unverified external actions.
- Unnecessary access to repository contents or environments.

### 16.2 Branch and release protection

Where supported by the repository configuration, maintainers should use:

- Protected default branches.
- Required pull-request reviews.
- Required status checks.
- Restricted force pushes.
- Controlled release permissions.
- Protected production environments.
- Appropriate audit logging.

Security controls should be periodically reviewed for configuration drift.

## 17. Application Security Engineering

Security must be considered throughout the application lifecycle.

Where relevant, MedOrbits development should incorporate:

### 17.1 Secure authentication

- Secure password handling.
- Appropriate session expiration.
- Secure password-reset processes.
- Server-side authentication checks.
- Safe token storage and validation.
- Appropriate account recovery protections.

### 17.2 Authorization

- Server-side permission enforcement.
- Role-based access controls where appropriate.
- Resource ownership verification.
- Protection against privilege escalation.
- Authorization checks on every sensitive operation.

### 17.3 Input and output handling

- Input validation.
- Output encoding.
- Safe query construction.
- Secure file processing.
- Appropriate error handling.
- Protection against injection vulnerabilities.

### 17.4 API protection

- Authentication where required.
- Authorization on protected operations.
- Appropriate request validation.
- Rate limiting where justified.
- Safe error responses.
- Secure CORS configuration.
- Appropriate logging and monitoring.

### 17.5 Secure file handling

- Restrict allowed file types.
- Validate file content where appropriate.
- Apply upload-size limits.
- Prevent path traversal.
- Avoid publicly exposing confidential files.
- Enforce access checks on downloads.
- Avoid executing uploaded content.

These are engineering requirements and recommendations. Their presence in this document does not establish that every control has been implemented.

## 18. Security Incident Response

A confirmed or suspected security incident must be handled through a controlled response process.

### 18.1 Incident response stages

**Stage 1 — Detection**

Identify suspicious activity, exposed credentials, unauthorized access, or a confirmed vulnerability.

**Stage 2 — Triage**

Determine affected services, severity, scope, and immediate risks.

**Stage 3 — Containment**

Restrict affected access, isolate vulnerable components, or disable compromised integrations where necessary.

**Stage 4 — Investigation**

Preserve relevant evidence and investigate the likely cause and extent of exposure.

**Stage 5 — Eradication**

Remove the vulnerability, unauthorized access mechanism, or compromised configuration.

**Stage 6 — Recovery**

Restore secure service operation and verify affected systems.

**Stage 7 — Notification**

Notify affected parties when required by applicable law or justified by operational risk.

**Stage 8 — Post-incident review**

Document root causes, corrective measures, and preventive actions.

### 18.2 Incident records

Incident records should include, where applicable:

- Incident reference.
- Detection and reporting timestamps.
- Affected systems.
- Severity.
- Impact assessment.
- Containment actions.
- Remediation status.
- Notification decisions.
- Lessons learned.

Incident records must not contain unnecessary passwords, tokens, private keys, or personal documents.

### 18.3 Evidence preservation

Evidence should be preserved in a controlled manner where appropriate.

Maintainers should:

- Restrict access.
- Preserve relevant timestamps.
- Avoid unnecessary modification.
- Sanitize copies used for general investigation.
- Document evidence handling where necessary.
- Follow applicable retention requirements.

## 19. Third-Party Services and Integrations

MedOrbits may depend on external providers for:

- Hosting.
- Databases.
- Payments.
- Identity and authentication.
- Email and communication.
- File storage.
- Analytics.
- Software dependencies.
- Monitoring and deployment.

Security findings involving third-party infrastructure should be reported to the appropriate provider unless the weakness arises from MedOrbits’ own integration, implementation, or configuration.

Researchers must not test third-party systems without authorization.

MedOrbits maintainers should:

- Review integration permissions.
- Protect provider credentials.
- Limit exchanged data to operational requirements.
- Review provider security advisories.
- Remove unused integrations and credentials.
- Assess security implications before introducing new providers.
- Review relevant provider incident notifications.

MedOrbits cannot guarantee the security or availability of systems controlled by third parties.

## 20. Security Governance and Responsibilities

### 20.1 Maintainers

Maintainers are responsible for:

- Maintaining this policy.
- Configuring approved reporting channels.
- Controlling access to vulnerability reports.
- Assessing and prioritizing findings.
- Coordinating remediation.
- Protecting sensitive investigation material.
- Managing security-related releases.
- Recording confirmed incidents and outcomes.
- Reviewing security-related repository configuration.

### 20.2 Contributors

Contributors are responsible for:

- Following secure development practices.
- Avoiding hardcoded credentials.
- Protecting sensitive information.
- Reporting suspected vulnerabilities privately.
- Reviewing security implications of their changes.
- Following repository and deployment requirements.
- Avoiding unauthorized production access.

### 20.3 Authorized researchers

Researchers are responsible for:

- Obtaining appropriate authorization.
- Staying within the approved scope.
- Minimizing impact.
- Avoiding unnecessary data access.
- Reporting findings privately.
- Following applicable laws and this policy.
- Respecting requests to stop testing.

No individual role or policy statement grants access to production systems without appropriate authorization.

## 21. Disclosure and Researcher Acknowledgment

MedOrbits supports coordinated vulnerability disclosure.

Where appropriate, maintainers and researchers should agree on a disclosure plan that considers:

- Remediation progress.
- Affected releases and services.
- User protection.
- Third-party dependencies.
- Regulatory or legal obligations.
- Availability of a security advisory.

Public disclosure should not expose exploitable details before affected systems have had a reasonable opportunity to be protected.

### 21.1 Security advisories

Where appropriate, maintainers may publish a GitHub Security Advisory or another suitable security notification.

A public advisory may contain:

- A concise vulnerability summary.
- Affected versions.
- Patched versions.
- Severity assessment.
- Available mitigations.
- Remediation recommendations.
- Relevant references.

Sensitive exploit details should not be published unnecessarily.

### 21.2 Researcher acknowledgment

With the researcher’s consent, MedOrbits may acknowledge valid contributions in security advisories or release notes.

No public acknowledgment will be made without appropriate permission.

### 21.3 Rewards

MedOrbits does not currently promise financial rewards, bounty payments, or other compensation under this policy.

Any future reward program would require separate, published terms.

## 22. Security Monitoring and Audit

Where monitoring capabilities are implemented, maintainers should review relevant events, including:

- Authentication failures.
- Unusual account activity.
- Administrative actions.
- Permission changes.
- Deployment events.
- Credential exposure alerts.
- Security scanner findings.
- Unexpected API activity.
- Sensitive document access events.

### 22.1 Monitoring principles

Monitoring should be proportionate to operational and security needs.

Logs should:

- Avoid recording passwords and authentication tokens.
- Avoid unnecessary personal information.
- Be protected against unauthorized access.
- Have appropriate retention limits.
- Support investigation where legally and operationally appropriate.

### 22.2 Security review

Security controls should be periodically reviewed for:

- Effectiveness.
- Configuration accuracy.
- Unnecessary permissions.
- Outdated dependencies.
- Exposed credentials.
- Unprotected administrative access.
- Unresolved vulnerabilities.
- Incomplete incident procedures.

A security review does not automatically constitute an independent penetration test or formal certification.

## 23. Security Policy Limitations

This policy:

- Does not authorize unrestricted penetration testing.
- Does not authorize testing of third-party systems.
- Does not guarantee financial rewards.
- Does not create a contractual service-level agreement.
- Does not guarantee that every report will result in a security advisory.
- Does not guarantee immunity from legal action by third parties.
- Does not replace applicable privacy, cybersecurity, or data-protection laws.
- Does not certify the security of the MedOrbits platform.
- Does not guarantee that every security issue will be identified or resolved.
- Does not establish that all described controls are already operational.

MedOrbits may revise this policy as the platform, infrastructure, and operational requirements evolve.

## 24. Official Contact and Resources

**Project:** MedOrbits

**Website:**

https://medorbits.in

**GitHub Repository:**

https://github.com/vivekchoubey444-del/MedOrbits

**Preferred vulnerability reporting:**

GitHub Security section → Private Vulnerability Reporting, when enabled.

**Alternative security contact:**

Use only a security contact officially published on the MedOrbits website.

**Policy owner:**

MedOrbits Maintainers

**Policy file:**

`/SECURITY.md`

Do not assume that a general customer-support or admissions contact is an approved security-reporting channel.

## 25. Maintainer Publication Checklist

Before treating this policy as operational, maintainers should verify each item.

### 25.1 Vulnerability reporting

- [ ] GitHub Private Vulnerability Reporting is enabled, or an approved alternative is published.
- [ ] A monitored security contact is available.
- [ ] Security reports have restricted access.
- [ ] A designated maintainer is responsible for triage.
- [ ] A secure evidence-handling process is documented.
- [ ] Researcher communication procedures are established.
- [ ] Disclosure coordination procedures are documented.

### 25.2 Repository security

- [ ] Branch protection or repository rulesets are configured.
- [ ] Appropriate pull-request review requirements are active.
- [ ] Production deployment secrets are stored securely.
- [ ] GitHub Actions permissions follow least privilege.
- [ ] Third-party workflow actions are reviewed and pinned appropriately.
- [ ] Secret scanning is configured where available.
- [ ] Dependency security checks are configured.
- [ ] Repository access is reviewed periodically.

### 25.3 Application security

- [ ] Authentication and authorization controls are reviewed.
- [ ] Sensitive API operations enforce server-side authorization.
- [ ] Document ownership and download permissions are verified.
- [ ] File-upload controls are reviewed.
- [ ] Database access follows least privilege.
- [ ] Sensitive application logs are protected.
- [ ] Development and production credentials are separated.

### 25.4 Incident response

- [ ] Incident escalation procedures are documented.
- [ ] Credential rotation procedures are documented.
- [ ] Security incident records are maintained securely.
- [ ] Security fixes can be deployed through an approved process.
- [ ] Relevant privacy and data-protection obligations have been reviewed.
- [ ] Post-incident review responsibilities are assigned.

**Readiness rule:** An unchecked item represents an outstanding operational requirement. Do not claim that the corresponding control is active until it has been verified.

## 26. Policy Validation Requirements

The following checks should be completed before publication.

| Validation area | Acceptance requirement |
|—|—|
| File location | Root-level `SECURITY.md` |
| Markdown | Valid headings, lists and tables |
| Metadata | Version, dates, owner and policy ID present |
| Repository links | Links point to the intended MedOrbits repository |
| Reporting channel | Private reporting or approved alternative verified |
| Scope | Ownership and authorization boundaries are explicit |
| Supported versions | Release-support expectations are documented |
| Severity | Classification considers technical and operational impact |
| Safe harbor | No blanket authorization or unsupported legal guarantee |
| Evidence | Sensitive information is minimized |
| Credentials | Rotation and revocation requirements are documented |
| Incident response | Containment, investigation and recovery are addressed |
| Dependencies | Supply-chain security responsibilities are addressed |
| CI/CD | Least-privilege and workflow protection requirements are addressed |
| Privacy | Sensitive records are excluded from public reporting |
| Disclosure | Coordinated disclosure process is documented |
| Readiness | Outstanding controls are not represented as configured |

### 26.1 Release acceptance criteria

Before treating this document as a published operational policy:

1. Confirm that the repository is correct.
2. Confirm that the reporting facility is enabled or an alternative is published.
3. Verify the monitored security contact.
4. Confirm that responsible maintainers are assigned.
5. Review the policy against actual infrastructure and application architecture.
6. Verify consistency with the privacy notice and incident procedures.
7. Review authorization and safe-harbor wording.
8. Confirm that the document renders correctly.
9. Record the approved policy version and effective date.

This checklist is a validation standard. It is not evidence that validation has already been performed.

—

## 27. Final Security Statement

MedOrbits considers security, privacy, and responsible information handling essential to the trust and reliability of its platform.

We welcome responsible security research, constructive vulnerability reports, and collaboration that helps protect users, educational information, applications, and infrastructure.

Security findings should be reported privately, investigated responsibly, and addressed according to their actual impact and the resources available.

**MedOrbits Security Team**

*Protecting users, educational information, applications, and platform infrastructure through responsible security practices.*

Website: https://medorbits.in

Repository: https://github.com/vivekchoubey444-del/MedOrbits

Policy: `SECURITY.md`

—

**Document End — MEDORBITS-POL-SECURITY-001 — Version 3.0.0**
