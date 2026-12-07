MedOrbits Security Policy

Project: MedOrbits
Website: https://medorbits.in
Repository: https://github.com/vivekchoubey444-del/MedOrbits
Policy Version: 2.0.0
Policy Status: Maintainer publication and configuration required
Effective Date: 8 December 2026
Last Updated: 8 December 2026
Policy Owner: MedOrbits Maintainers

⸻

1. Purpose and Security Commitment

MedOrbits is committed to protecting the confidentiality, integrity, and availability of its platform, users, information, applications, and infrastructure.

This policy establishes the requirements for:

* Reporting suspected security vulnerabilities.
* Conducting authorized security research.
* Investigating and classifying security findings.
* Coordinating remediation and responsible disclosure.
* Protecting user information and submitted documents.
* Managing credentials, dependencies, source code, and deployment systems.
* Responding to confirmed security incidents.

Security is a continuous responsibility shared by maintainers, contributors, service providers, and authorized security researchers.

1.1 Protected assets

The security scope includes, where operated or controlled by MedOrbits:

* User accounts, authentication credentials, and sessions.
* Personal information and uploaded documents.
* Educational records and admission-related information.
* Applications, enquiries, and student records.
* Payment-related application data and transaction references.
* Databases, storage systems, and backups.
* APIs, application services, and administrative interfaces.
* Website availability and infrastructure.
* Source code, CI/CD workflows, and deployment configurations.
* Third-party integrations and credentials used by MedOrbits.

⸻

2. Scope and Authorization

2.1 In-scope systems

Security reports may concern MedOrbits-owned or controlled systems, including:

* The official MedOrbits website.
* The MedOrbits GitHub repository.
* Application APIs and backend services.
* Authentication and authorization functionality.
* Database and file-storage integrations.
* Official deployment configurations.
* CI/CD workflows and repository automation.
* MedOrbits-operated administrative interfaces.

A component is not automatically in scope merely because it is linked from the MedOrbits website or repository.

2.2 Out-of-scope systems

Unless explicit written authorization has been provided by the relevant owner, this policy does not authorize testing of:

* Third-party hosting infrastructure.
* Payment gateway infrastructure.
* External identity providers.
* Cloud provider infrastructure.
* University, college, government, or examination portals.
* External email, messaging, or analytics services.
* Systems belonging to other organizations or individuals.

Researchers must obtain authorization from the relevant system owner before testing those systems.

2.3 Authorization requirement

Publication of this policy is not blanket authorization to conduct penetration testing against production infrastructure.

Testing must remain within the scope, methods, and limitations expressly authorized by the system owner.

⸻

3. Supported Versions

Security fixes are prioritized for actively maintained production releases.

Release	Security support
Current production release	Supported
Previous production release	Reviewed where feasible
Development and pre-release builds	Best-effort support
Unsupported releases	No guaranteed security support

A vulnerability affecting an unsupported release may still be investigated when it affects current users or reveals a security weakness in a supported component.

Security fixes may require upgrading to a newer supported release.

⸻

4. Reporting a Security Vulnerability

Do not disclose suspected vulnerabilities through public GitHub issues, public pull requests, public discussions, social media, or other public channels.

4.1 Preferred reporting method

Use GitHub Private Vulnerability Reporting if it has been enabled for the repository.

Repository:

https://github.com/vivekchoubey444-del/MedOrbits

Reporting procedure:

1. Open the MedOrbits repository.
2. Navigate to the Security tab.
3. Locate the private vulnerability reporting option.
4. Submit the vulnerability report privately.
5. Include sufficient technical information for investigation.
6. Remove unnecessary personal information, credentials, and confidential data.

4.2 Alternative reporting method

If private vulnerability reporting is unavailable, use a security contact officially published on:

https://medorbits.in

Do not assume that a general admissions, sales, or customer-support channel is an approved secure reporting channel.

4.3 Publication prerequisite

Before announcing this policy as fully operational, maintainers must:

* Enable GitHub Private Vulnerability Reporting, if available.
* Publish a monitored security contact.
* Assign responsibility for receiving and investigating reports.
* Establish a secure process for retaining vulnerability evidence.
* Restrict access to sensitive reports to authorized personnel.

Until these actions are completed, the reporting arrangements must be treated as pending configuration.

⸻

5. Required Vulnerability Report Information

A useful report should include:

1. Vulnerability title.
2. Affected system, component, endpoint, or release.
3. Technical description.
4. Reproduction steps.
5. Expected and actual behavior.
6. Security impact and potential attack scenario.
7. Minimal proof of concept, where appropriate.
8. Relevant sanitized request and response examples.
9. Suggested remediation, if known.
10. Researcher contact information for follow-up.

5.1 Example report

Title: Broken access control in application document endpoint

Affected component: Application document API

Description:
An authenticated user may be able to access an application document associated with another account.

Potential impact:
Unauthorized disclosure of confidential application information.

Reproduction:
Provide a controlled reproduction using test accounts and synthetic documents in an authorized environment.

Suggested remediation:
Enforce server-side authorization against the authenticated user’s permissions and the requested document’s ownership on every relevant operation.

5.2 Evidence handling

Do not submit:

* Real passwords or authentication tokens.
* Private keys or live API credentials.
* Unredacted personal identification documents.
* Actual student application files.
* Payment card information.
* Unnecessary personal or confidential records.

Use synthetic data and sanitized evidence wherever possible.

⸻

6. Vulnerability Categories

MedOrbits welcomes good-faith reports involving demonstrable security weaknesses.

6.1 Authentication and account security

* Authentication bypass.
* Account takeover.
* Weak password-reset mechanisms.
* Insecure session management.
* Multi-factor authentication weaknesses.
* Insecure token generation, validation, or storage.
* Session fixation and improper session invalidation.

6.2 Authorization and access control

* Broken object-level authorization.
* Broken function-level authorization.
* Privilege escalation.
* Insecure direct object references.
* Unauthorized administrative access.
* Improper role-based access control.
* Cross-account data access.

6.3 Application and API security

* SQL and command injection.
* Cross-site scripting.
* Server-side request forgery.
* Insecure deserialization.
* Improper input validation.
* Sensitive information disclosure.
* Insecure error handling.
* Authentication and authorization weaknesses.
* Security-relevant rate-limit bypass.

6.4 Database and storage security

* Unauthorized database access.
* SQL injection.
* Insecure database configuration.
* Publicly accessible private storage.
* Inadequate access restrictions.
* Unencrypted sensitive information where protection is required.
* Improper backup access controls.

6.5 Frontend and browser security

* Cross-site scripting (XSS).
* Cross-site request forgery (CSRF).
* Clickjacking.
* Insecure client-side storage.
* Content Security Policy weaknesses.
* Exposure of confidential data in browser responses.
* Unsafe handling of untrusted content.

6.6 Infrastructure and deployment security

* Exposed secrets or credentials.
* Insecure server configuration.
* Publicly exposed administrative services.
* Insecure CI/CD workflows.
* Excessive workflow permissions.
* Misconfigured cloud storage.
* Vulnerable dependencies.
* Inadequate transport security.
* Unauthorized deployment access.

6.7 Privacy and document security

* Unauthorized access to uploaded documents.
* Disclosure of personal or educational information.
* Improper document ownership checks.
* Insecure file-upload handling.
* Unsafe file processing.
* Sensitive information exposed through logs.
* Inadequate retention or deletion controls.

⸻

7. Responsible Research Requirements

Researchers must:

* Obtain appropriate authorization before testing.
* Follow the declared testing scope.
* Prefer non-production environments.
* Use test accounts and synthetic information.
* Minimize the number of requests and actions needed to demonstrate a finding.
* Avoid accessing other users’ accounts or documents.
* Avoid modifying, deleting, or corrupting production data.
* Stop testing immediately if sensitive information is exposed.
* Report findings privately.
* Preserve only the minimum evidence required.
* Cooperate reasonably with investigation and disclosure coordination.

Researchers must not:

* Conduct denial-of-service or resource-exhaustion attacks.
* Perform destructive testing.
* Exfiltrate personal, educational, financial, or confidential information.
* Use social engineering against employees, students, applicants, or users.
* Install malware, backdoors, or persistent access mechanisms.
* Attempt unauthorized access to third-party systems.
* Exploit vulnerabilities beyond the minimum necessary to demonstrate impact.
* Conduct phishing, credential harvesting, or impersonation.
* Publicly disclose an unresolved vulnerability without appropriate coordination.
* Continue testing after authorization has been withdrawn or a stop request has been issued.

⸻

8. Safe Harbor

MedOrbits values good-faith security research that follows this policy.

To the extent permitted by applicable law, MedOrbits does not intend to pursue legal action solely because a researcher has conducted security testing that:

1. Is performed in good faith.
2. Is limited to systems and activities expressly authorized.
3. Complies with this policy.
4. Avoids unnecessary access to personal or confidential information.
5. Does not disrupt or degrade services.
6. Is reported privately and promptly.

This statement:

* Does not provide authorization to test systems outside the approved scope.
* Does not extend to third-party systems or infrastructure.
* Does not excuse unlawful conduct.
* Does not override contractual obligations or third-party terms.
* Does not guarantee immunity from legal action by other parties.
* Does not create a financial reward or bug-bounty entitlement.

Where a researcher is uncertain whether an activity is authorized, they should stop and request written clarification before proceeding.

⸻

9. Acknowledgment and Response Targets

MedOrbits aims to handle valid reports consistently and communicate meaningful progress.

Activity	Target
Initial acknowledgment	Within 3 business days
Initial assessment	Within 7 business days
Severity classification	As soon as reasonably possible
Remediation planning	Based on severity and exposure
Researcher updates	At reasonable intervals
Disclosure coordination	By mutual agreement where feasible

These are operational targets, not guaranteed service-level agreements.

Response times may be affected by report quality, severity, investigation complexity, third-party dependencies, holidays, and available maintainer resources.

If a report is incomplete, maintainers may request additional information before completing the assessment.

⸻

10. Severity Classification and Prioritization

MedOrbits may use CVSS as a reference framework alongside business impact, exploitability, exposure, and the sensitivity of affected information.

Severity	Typical examples	Response priority
Critical	Remote code execution, widespread account compromise, large-scale sensitive data exposure	Emergency
High	Authentication bypass, significant privilege escalation, serious authorization failure	Urgent
Medium	Limited unauthorized access or exploitable security weakness	Elevated
Low	Limited-impact information disclosure or minor security weakness	Normal
Informational	Hardening recommendations without a demonstrated vulnerability	Advisory

Severity is not determined solely by a vulnerability’s technical label.

Maintainers may consider:

* Exploitability and attack complexity.
* Authentication requirements.
* Required user interaction.
* Scope of affected systems.
* Confidentiality, integrity, and availability impact.
* Number and type of potentially affected users.
* Exposure of sensitive educational or personal information.
* Existing mitigations and compensating controls.

Final severity classification remains subject to technical investigation.

⸻

11. Investigation and Remediation Process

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

11.1 Emergency remediation

For critical vulnerabilities, maintainers may prioritize immediate containment over normal release scheduling.

Possible measures include:

* Disabling an affected endpoint or feature.
* Revoking compromised credentials.
* Restricting access to an affected service.
* Blocking a known attack path.
* Applying an emergency security patch.
* Temporarily suspending a vulnerable integration.

Emergency actions must be documented and reviewed after containment.

11.2 Verification

A fix should be evaluated for:

* Successful reproduction before remediation, where safely possible.
* Confirmation that the original attack path is no longer exploitable.
* Regression testing.
* Authorization and access-control coverage.
* Relevant automated security checks.
* Unintended effects on legitimate users.

A merged code change alone is not proof that a production vulnerability has been resolved.

⸻

12. Data Protection and Privacy

All maintainers and contributors must protect personal, educational, application, and payment-related information.

Examples include:

* Names and contact information.
* Identification documents.
* Academic records and certificates.
* Admission applications.
* Uploaded documents.
* Authentication credentials.
* Payment-related records and transaction references.

Sensitive information must not be placed in:

* Public GitHub issues or pull requests.
* Commit messages.
* Public test fixtures.
* Unprotected application logs.
* Public screenshots or recordings.
* Unrestricted storage locations.
* Source code or configuration files.

12.1 Data-handling principles

MedOrbits should apply:

* Data minimization.
* Least-privilege access.
* Purpose limitation.
* Appropriate encryption.
* Secure transmission.
* Controlled retention.
* Restricted administrative access.
* Secure deletion where applicable.
* Synthetic test data instead of real user records.

Access to sensitive records must be limited to authorized personnel with a legitimate operational requirement.

⸻

13. Secrets and Credential Management

The following must never be committed to the repository in live or usable form:

* Database passwords.
* API keys.
* JWT signing secrets.
* Session secrets.
* Private certificates and keys.
* SSH private keys.
* Cloud provider credentials.
* Payment gateway secrets.
* SMTP credentials.
* Production environment files.
* Backup encryption keys.

Use approved secret-management facilities, such as GitHub Actions Secrets and the deployment provider’s protected environment variables.

13.1 Secret exposure response

If a secret is exposed:

1. Revoke or rotate the credential immediately.
2. Identify the systems and services that use it.
3. Review relevant access logs and activity.
4. Investigate possible unauthorized use.
5. Replace the credential in authorized configuration.
6. Remove exposed material from repository history where appropriate.
7. Review affected deployments and integrations.
8. Record the incident and corrective actions.

Important: Deleting a secret from a commit, branch, or repository history does not invalidate the credential. Rotation or revocation is essential.

Never paste live credentials into security reports, support messages, or public discussions.

⸻

14. Dependency and Supply-Chain Security

MedOrbits may use automated dependency-management and security-analysis tools where configured.

Contributors must:

* Prefer maintained and reputable dependencies.
* Review dependency changes before merging.
* Keep package manifests and lockfiles synchronized.
* Investigate security advisories.
* Avoid unnecessary dependencies.
* Review package lifecycle scripts and permissions.
* Use supported runtime versions.
* Avoid unverified packages and suspicious installation instructions.

Potential tools include:

* GitHub Dependabot.
* Renovate.
* GitHub CodeQL.
* GitHub Actions security checks.
* npm audit.
* Software composition analysis tools.

Automated scanners are supplementary controls. They do not guarantee that an application is secure or replace code review and runtime testing.

⸻

15. Repository and CI/CD Security

Repository and deployment changes must follow least-privilege principles.

Maintainers should:

* Restrict GitHub Actions permissions to the minimum required.
* Pin third-party GitHub Actions to verified commit SHAs where practical.
* Protect production deployment environments.
* Require appropriate pull-request reviews.
* Enable branch protection or repository rulesets.
* Require relevant CI checks before merging.
* Restrict direct and force pushes to protected branches.
* Avoid exposing production secrets to untrusted pull-request code.
* Review changes to workflows, permissions, and deployment scripts.
* Audit repository access and credentials periodically.
* Separate development, staging, and production credentials.

Security-sensitive changes should receive additional review wherever independent reviewers are available.

⸻

16. Security Incident Response

A confirmed or suspected security incident must be handled through a controlled response process.

16.1 Incident response stages

Stage 1 — Detection

Identify suspicious activity, exposed credentials, unauthorized access, or a confirmed vulnerability.

Stage 2 — Triage

Determine the affected services, severity, scope, and immediate risks.

Stage 3 — Containment

Restrict affected access, isolate vulnerable components, or disable compromised integrations where necessary.

Stage 4 — Investigation

Preserve relevant evidence and investigate the likely cause and extent of exposure.

Stage 5 — Eradication

Remove the vulnerability, unauthorized access mechanism, or compromised configuration.

Stage 6 — Recovery

Restore secure service operation and verify affected systems.

Stage 7 — Notification

Notify affected parties when required by applicable law or justified by operational risk.

Stage 8 — Post-incident review

Document root causes, corrective measures, and preventive actions.

16.2 Incident records

Incident records should include, where applicable:

* Incident reference.
* Detection and reporting timestamps.
* Affected systems.
* Severity.
* Impact assessment.
* Containment actions.
* Remediation status.
* Notification decisions.
* Lessons learned.

Incident records must not contain unnecessary passwords, tokens, private keys, or personal documents.

⸻

17. Third-Party Services and Integrations

MedOrbits may depend on external providers for hosting, databases, payments, identity, communication, storage, analytics, and software dependencies.

Security findings involving third-party infrastructure should be reported to the appropriate provider unless the weakness arises from MedOrbits’ own integration, implementation, or configuration.

Researchers must not test third-party systems without authorization.

MedOrbits maintainers should:

* Review integration permissions.
* Protect provider credentials.
* Limit exchanged data to operational requirements.
* Review provider security advisories.
* Remove unused integrations and credentials.
* Assess security implications before introducing new providers.

⸻

18. Security Governance and Responsibilities

18.1 Maintainers

Maintainers are responsible for:

* Maintaining this policy.
* Configuring approved reporting channels.
* Controlling access to vulnerability reports.
* Assessing and prioritizing findings.
* Coordinating remediation.
* Protecting sensitive investigation material.
* Managing security-related releases.
* Recording confirmed incidents and outcomes.

18.2 Contributors

Contributors are responsible for:

* Following secure development practices.
* Avoiding hardcoded credentials.
* Protecting sensitive information.
* Reporting suspected vulnerabilities privately.
* Reviewing security implications of their changes.
* Following repository and deployment requirements.

18.3 Authorized researchers

Researchers are responsible for:

* Obtaining appropriate authorization.
* Staying within the approved scope.
* Minimizing impact.
* Avoiding unnecessary data access.
* Reporting findings privately.
* Following applicable laws and this policy.

No individual role or policy statement grants access to production systems without appropriate authorization.

⸻

19. Disclosure and Researcher Acknowledgment

MedOrbits supports coordinated vulnerability disclosure.

Where appropriate, maintainers and researchers should agree on a disclosure plan that considers:

* Remediation progress.
* Affected releases and services.
* User protection.
* Third-party dependencies.
* Regulatory or legal obligations.
* Availability of a security advisory.

Public disclosure should not expose exploitable details before affected systems have had a reasonable opportunity to be protected.

With the researcher’s consent, MedOrbits may acknowledge valid contributions in security advisories or release notes.

No public acknowledgment will be made without appropriate permission.

MedOrbits does not currently promise financial rewards or bug-bounty payments under this policy.

⸻

20. Policy Limitations

This policy:

* Does not authorize unrestricted penetration testing.
* Does not authorize testing of third-party systems.
* Does not guarantee financial rewards.
* Does not create a contractual service-level agreement.
* Does not guarantee that every report will result in a security advisory.
* Does not guarantee immunity from legal action by third parties.
* Does not replace applicable privacy, cybersecurity, or data-protection laws.
* Does not certify the security of the MedOrbits platform.

MedOrbits may revise this policy as the platform, infrastructure, and operational requirements evolve.

⸻

21. Official Contact and Resources

Project: MedOrbits

Website:
https://medorbits.in

GitHub Repository:
https://github.com/vivekchoubey444-del/MedOrbits

Preferred vulnerability reporting:
GitHub Security tab → Private Vulnerability Reporting, when enabled.

Alternative security contact:
Use only a security contact officially published on the MedOrbits website.

Policy owner:
MedOrbits Maintainers

Policy file:
/SECURITY.md

⸻

22. Maintainer Publication Checklist

Before treating this policy as operational, maintainers should verify each item:

* [ ]	GitHub Private Vulnerability Reporting is enabled, or an approved alternative is published.
* [ ]	A monitored security contact is available.
* [ ]	Security reports have restricted access.
* [ ]	A designated maintainer is responsible for triage.
* [ ]	Repository branch protection or rulesets are configured.
* [ ]	Production deployment secrets are stored securely.
* [ ]	Credential rotation procedures are documented.
* [ ]	Dependency security checks are configured.
* [ ]	Incident records are maintained securely.
* [ ]	Security fixes can be deployed through an approved process.
* [ ]	Relevant privacy and data-protection obligations have been reviewed.

This checklist is a configuration requirement, not a declaration that these controls are already active.

⸻

MedOrbits Security Team
Protecting users, educational information, applications, and platform infrastructure through responsible security practices.