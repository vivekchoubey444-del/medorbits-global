
# MedOrbits Security Policy

**Project:** MedOrbits  
**Website:** https://medorbits.in  
**Repository:** https://github.com/vivekchoubey444-del/MedOrbits  
**Policy Version:** 1.0.0  
**Last Updated:** 30 November 2026

—

## 1. Our Security Commitment

MedOrbits takes the security, privacy, integrity, and availability of its platform seriously.

We aim to protect:

- User accounts and authentication credentials.
- Personal information and submitted documents.
- Educational and admission-related information.
- Application and enquiry records.
- Database systems and application infrastructure.
- APIs and third-party integrations.
- Website availability and service reliability.
- Source code, deployment configurations, and secrets.

We appreciate responsible security research that helps us identify and resolve vulnerabilities.

—

## 2. Supported Versions

Security fixes are prioritized for the actively maintained production version.

| Version | Security support |
|—|—|
| Current production release | Supported |
| Previous release | Reviewed where feasible |
| Unsupported releases | Not guaranteed |

Security fixes may require users to upgrade to a newer supported release.

—

## 3. Reporting a Security Vulnerability

**Do not report security vulnerabilities through public GitHub issues, public pull requests, discussions, or social media.**

Use GitHub’s private vulnerability reporting facility if it is enabled for this repository.

### Preferred reporting method

1. Open the MedOrbits GitHub repository.
2. Navigate to the Security tab.
3. Select the private vulnerability reporting option.
4. Submit a detailed report.
5. Avoid including unnecessary personal or confidential information.

Repository:

https://github.com/vivekchoubey444-del/MedOrbits

### Alternative reporting method

If private vulnerability reporting is unavailable, contact the project maintainers through an officially published security contact on:

https://medorbits.in

Do not assume that a general support or admissions enquiry channel is a secure vulnerability-reporting channel.

**Maintainer action required:** Configure GitHub private vulnerability reporting and publish a monitored security contact before announcing this policy as fully operational.

—

## 4. Information to Include in a Report

A useful vulnerability report should contain:

- A concise vulnerability title.
- Affected component, page, API, or service.
- A description of the security issue.
- Steps to reproduce the issue.
- Expected and actual behavior.
- Potential security impact.
- Relevant request or response examples with sensitive values removed.
- A suggested remediation, if known.
- Any relevant screenshots or proof-of-concept material.

### Example report

**Title:** Broken access control in application document endpoint

**Affected component:** Application document API

**Description:**  
A user may be able to access an application document belonging to another account.

**Potential impact:**  
Unauthorized disclosure of confidential application information.

**Reproduction:**  
Provide a controlled, minimal reproduction using test accounts and non-production data.

**Suggested remediation:**  
Enforce server-side authorization checks against the authenticated user’s permissions and the requested document’s ownership.

Never include actual passwords, access tokens, private keys, or real users’ personal documents in a report unless absolutely necessary for secure investigation.

—

## 5. Vulnerability Categories

We welcome responsible reports involving the following areas.

### Authentication and account security

- Authentication bypass.
- Weak session management.
- Account takeover.
- Password-reset vulnerabilities.
- Multi-factor authentication weaknesses.
- Insecure token handling.

### Authorization and access control

- Broken object-level authorization.
- Privilege escalation.
- Insecure direct object references.
- Unauthorized administrative access.
- Improper role-based access control.

### API and backend security

- Injection vulnerabilities.
- Insecure API endpoints.
- Server-side request forgery.
- Improper input validation.
- Information disclosure.
- Insecure error handling.
- Rate-limit bypass.

### Database and storage security

- SQL injection.
- Unauthorized database access.
- Insecure file storage.
- Sensitive data exposure.
- Inadequate access restrictions.
- Unsafe database configuration.

### Frontend and browser security

- Cross-site scripting (XSS).
- Cross-site request forgery (CSRF).
- Content security policy weaknesses.
- Clickjacking.
- Insecure client-side storage.
- Exposure of confidential application data.

### Infrastructure and deployment

- Exposed secrets or credentials.
- Insecure server configuration.
- Publicly exposed administrative services.
- Insecure deployment workflows.
- Vulnerable third-party dependencies.
- Misconfigured cloud storage.
- Inadequate transport security.

### Privacy and document security

- Unauthorized access to uploaded documents.
- Exposure of personal information.
- Improper document permissions.
- Insecure file uploads.
- Unintended disclosure through logs or error messages.

—

## 6. Responsible Disclosure Rules

Security researchers must:

- Obtain authorization before testing any system.
- Use non-production environments wherever possible.
- Use test accounts and synthetic data.
- Avoid accessing other users’ accounts or documents.
- Avoid changing, deleting, or modifying production data.
- Avoid disrupting services.
- Stop testing when sensitive information is exposed.
- Report findings privately.
- Give maintainers reasonable time to investigate and remediate.

Security researchers must not:

- Conduct denial-of-service attacks.
- Perform destructive testing.
- Exfiltrate personal or confidential information.
- Use social engineering against employees or users.
- Install malware or persistent backdoors.
- Attempt unauthorized access to third-party systems.
- Exploit a vulnerability beyond what is necessary to demonstrate its existence.
- Publicly disclose an unresolved vulnerability without coordinating with maintainers.

—

## 7. Safe Harbor

MedOrbits appreciates good-faith security research conducted within the boundaries of this policy.

Where permitted by applicable law, we will not pursue legal action against researchers solely for security testing that:

1. Is conducted in good faith.
2. Follows this policy.
3. Avoids accessing or exposing other users’ information.
4. Does not disrupt services.
5. Is reported promptly and privately.

This safe-harbor statement does not authorize activity against third-party services, systems, accounts, or infrastructure that MedOrbits does not control.

It does not override applicable laws, contractual obligations, or third-party terms.

—

## 8. Response and Remediation Process

We aim to handle vulnerability reports through the following process.

| Stage | Target |
|—|—|
| Initial acknowledgment | Within 3 business days |
| Initial assessment | Within 7 business days |
| Severity classification | As soon as reasonably possible |
| Remediation planning | Based on severity and impact |
| Researcher updates | At reasonable intervals |
| Disclosure coordination | Agreed with the reporter where feasible |

These are response targets, not guaranteed service-level agreements.

Complex vulnerabilities, dependencies on third parties, and infrastructure incidents may require additional time.

### Severity classification

| Severity | Examples | Priority |
|—|—|—|
| Critical | Remote code execution, major account compromise, large-scale sensitive data exposure | Emergency |
| High | Privilege escalation, authentication bypass, serious authorization flaws | Urgent |
| Medium | Limited unauthorized access or exploitable security weaknesses | Elevated |
| Low | Minor information disclosure or limited-impact weaknesses | Normal |
| Informational | Hardening recommendations without a demonstrated vulnerability | Advisory |

Severity will be determined using exploitability, impact, exposure, and available mitigations.

—

## 9. Security Fixes and Disclosure

After receiving a valid report, maintainers may:

1. Reproduce the issue.
2. Assess its scope and severity.
3. Identify affected components and versions.
4. Develop and test a remediation.
5. Deploy the necessary security fix.
6. Notify affected users when appropriate.
7. Coordinate public disclosure with the researcher.

Security fixes may be released separately from normal feature releases.

Public disclosure should avoid exposing exploitable technical details before affected systems have been adequately protected.

—

## 10. Data Protection Requirements

MedOrbits contributors and maintainers must take particular care when handling personal and educational information.

Examples include:

- Names and contact information.
- Identification documents.
- Admission applications.
- Academic records.
- Uploaded certificates.
- Account credentials.
- Payment-related records.

Security-sensitive data must not be placed in:

- Public GitHub issues.
- Public pull requests.
- Commit messages.
- Unprotected logs.
- Screenshots shared publicly.
- Test fixtures containing real personal information.

Use synthetic data for development and testing.

—

## 11. Secrets and Credential Management

Never commit the following:

- `.env` files containing real credentials.
- Database passwords.
- API keys.
- JWT secrets.
- Session secrets.
- Private certificates.
- SSH private keys.
- Cloud provider credentials.
- Payment gateway secrets.

Use approved secret-management facilities such as GitHub Actions Secrets and the deployment provider’s environment-variable configuration.

If a secret is accidentally exposed:

1. Revoke or rotate it immediately.
2. Review potentially affected services.
3. Investigate unauthorized use.
4. Remove the exposed secret from the repository history where appropriate.
5. Document the incident and remediation.

Removing a secret from a Git commit does not invalidate the exposed credential.

—

## 12. Dependency and Supply-Chain Security

MedOrbits uses automated dependency maintenance and security checks where configured.

Contributors should:

- Use supported dependency versions.
- Review dependency changes before merging.
- Avoid abandoned or suspicious packages.
- Review package permissions and lifecycle scripts.
- Investigate vulnerability alerts.
- Avoid introducing unnecessary dependencies.
- Keep lockfiles synchronized with package manifests.

Automated tools may include:

- GitHub Dependabot.
- Renovate.
- GitHub CodeQL.
- GitHub Actions security checks.
- npm audit.

Automated security checks do not replace human review or runtime security testing.

—

## 13. Repository and CI/CD Security

Changes to workflows and deployment configurations should follow least-privilege principles.

Maintainers should:

- Limit GitHub Actions permissions.
- Pin third-party actions to verified commit SHAs where practical.
- Protect production deployment environments.
- Require appropriate pull-request reviews.
- Protect sensitive branches.
- Avoid exposing secrets to untrusted pull-request code.
- Review workflow changes carefully.
- Maintain secure deployment credentials.
- Audit repository access periodically.

—

## 14. Security Incident Handling

For a confirmed security incident, maintainers should:

1. Contain the affected service or vulnerability.
2. Preserve relevant logs and evidence.
3. Rotate potentially compromised credentials.
4. Determine the scope of exposure.
5. Restore secure service operation.
6. Notify affected parties when legally or operationally required.
7. Review the root cause.
8. Implement corrective and preventive measures.

Incident communications should be accurate and should not disclose sensitive information unnecessarily.

—

## 15. Third-Party Services

MedOrbits may rely on external hosting, databases, payment providers, APIs, and software packages.

Security reports involving third-party systems should be directed to the appropriate service provider unless the issue arises from MedOrbits’ own integration or configuration.

Researchers must not test third-party infrastructure without authorization.

—

## 16. Policy Limitations

This policy:

- Does not authorize penetration testing of production infrastructure.
- Does not guarantee financial rewards or bug-bounty payments.
- Does not create a contractual service-level agreement.
- Does not authorize access to third-party systems.
- Does not replace applicable privacy or cybersecurity laws.

MedOrbits reserves the right to update this policy as the platform evolves.

—

## 17. Acknowledgments

We appreciate responsible security researchers who help protect MedOrbits and its users.

With the researcher’s consent, we may acknowledge valid contributions in project security advisories or release notes.

No public acknowledgment will be made without appropriate permission.

—

## 18. Contact and Official Resources

**Project:** MedOrbits

**Website:**  
https://medorbits.in

**GitHub Repository:**  
https://github.com/vivekchoubey444-del/MedOrbits

**Private vulnerability reporting:**  
Use the repository’s GitHub Security tab when private vulnerability reporting is enabled.

**Policy owner:**  
MedOrbits maintainers

—

**MedOrbits Security Team**

Protecting users, educational information, applications, and platform infrastructure through responsible security practices.
