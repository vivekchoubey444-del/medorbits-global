
# MedOrbits Security Policy

**Project:** MedOrbits  
**Release:** 3.0.4  
**Scope:** Education · Admissions · Careers · Recruitment  
**Policy status:** Draft — maintainer verification required  
**Document version:** 2.1.0

—

## 1. Purpose

MedOrbits takes the security of its website, application services, user accounts, uploaded documents, and associated information seriously.

This document explains:

- Which software versions are eligible for security updates.
- How to report suspected security vulnerabilities.
- What information should be included in a vulnerability report.
- How maintainers should investigate and remediate security issues.
- How security fixes and disclosures should be coordinated.

**Publication requirement:** This policy must be reviewed and approved by the project maintainers before being presented as an active security commitment.

## 2. Supported Versions

Security support must be confirmed by the maintainers before publication.

| Version | Security support |
|—|—|
| 3.x | Intended release line; support status requires confirmation |
| 2.x | Support status requires confirmation |
| 1.x | Support status requires confirmation |
| Earlier versions | Support status requires confirmation |

A version being listed here does not guarantee that security patches are available.

Maintainers must update this table whenever a release line enters or leaves security support.

## 3. Reporting a Vulnerability

**Do not disclose suspected security vulnerabilities through public GitHub issues, pull requests, discussions, or social media.**

Use a private reporting channel approved by the MedOrbits maintainers.

### Preferred reporting procedure

1. Open the repository’s **Security** tab on GitHub.
2. Look for **Report a vulnerability** or the configured private vulnerability reporting option.
3. Submit the report privately if that option is available.
4. Include sufficient technical information to reproduce and assess the issue safely.
5. Retain any private report reference provided by GitHub.

If private vulnerability reporting is unavailable, contact a repository maintainer through a verified channel and request an approved private reporting method.

Do not send exploit details, credentials, or personal information through an unverified address or public channel.

**Maintainer action required:** Enable and test GitHub private vulnerability reporting, or publish a verified alternative contact method before declaring this reporting process operational.

## 4. What to Include in a Report

Where applicable, a vulnerability report should include:

| Field | Description |
|—|—|
| Summary | Concise description of the suspected vulnerability |
| Affected component | Page, endpoint, service, workflow, dependency, or configuration |
| Affected version | Release, branch, or commit where the issue was observed |
| Impact | Potential effect on confidentiality, integrity, availability, or privacy |
| Reproduction steps | Minimal, non-destructive steps demonstrating the issue |
| Evidence | Sanitized logs, screenshots, request examples, or proof-of-concept code |
| Environment | Relevant browser, operating system, runtime, or deployment details |
| Suggested mitigation | Optional recommended fix or mitigation |

Do not include:

- Real user records.
- Passwords or session cookies.
- API keys, private keys, or access tokens.
- Payment credentials.
- Unnecessary identity or academic documents.
- Unredacted personal information.

A safely handled artifact should only be submitted when a verified secure process specifically requires it.

## 5. Scope

Potentially relevant security vulnerabilities include:

### Application security

- Authentication and authorization bypasses.
- Unauthorized access to another user’s account or records.
- Privilege escalation.
- Insecure administrative access.
- Session management weaknesses.
- Cross-site scripting (XSS).
- Cross-site request forgery (CSRF), where applicable.
- Server-side request forgery (SSRF).
- Injection vulnerabilities, including SQL and command injection.

### Data and document security

- Exposure of application forms.
- Unauthorized access to identity documents.
- Exposure of academic or recruitment records.
- Insecure file uploads or downloads.
- Insecure document storage or permissions.
- Sensitive information disclosed through logs or error messages.

### Infrastructure and dependencies

- Exposed credentials or sensitive configuration.
- Vulnerable dependencies with demonstrable project impact.
- Production security misconfiguration.
- Insecure deployment configuration.
- GitHub Actions permission weaknesses.
- Inadequate access controls.

### Payments and subscriptions

- Payment workflow manipulation.
- Unauthorized subscription changes.
- Payment verification bypasses.
- Unauthorized access to transaction information.

Reports should demonstrate actual or reasonably reproducible security impact.

An automated scanner alert alone does not necessarily establish an exploitable vulnerability.

### Generally out of scope

Unless meaningful security impact is demonstrated, the following are generally insufficient by themselves:

- Missing security headers without a demonstrated consequence.
- Generic automated scanner output without reproducible evidence.
- Self-inflicted issues that do not affect other users.
- Vulnerabilities in unrelated third-party services.
- Unsupported software versions or configurations not used by the project.
- Social engineering, phishing, or physical attacks.
- Denial-of-service testing that risks disrupting production services.

Maintainers may reconsider an out-of-scope report when credible evidence establishes material impact.

## 6. Responsible Security Research

Researchers are expected to:

1. Act in good faith and avoid harming users or services.
2. Test only systems they own or are explicitly authorized to assess.
3. Avoid accessing, modifying, downloading, or disclosing other users’ data.
4. Avoid destructive testing, persistence, service disruption, and unnecessary data collection.
5. Stop testing when sensitive information or unauthorized access is encountered.
6. Report findings privately.
7. Allow maintainers a reasonable opportunity to investigate.
8. Follow applicable laws and the terms governing the systems tested.

Do not attempt to demonstrate impact by extracting private documents, exploiting real users, or disrupting production services.

This policy does not grant permission to test systems outside the researcher’s existing authorization.

## 7. Maintainer Vulnerability Handling

Maintainers should follow a controlled vulnerability-management process.

| Stage | Required action |
|—|—|
| 1. Receive | Acknowledge receipt through the reporting channel, where practical |
| 2. Triage | Determine whether the report is in scope and reproducible |
| 3. Assess | Evaluate severity, exploitability, affected versions, and impact |
| 4. Contain | Apply proportionate mitigation where necessary |
| 5. Remediate | Develop, test, and review an appropriate fix |
| 6. Coordinate | Agree on disclosure timing with the reporter where practical |
| 7. Release | Publish a fix or mitigation through the release process |
| 8. Disclose | Publish an appropriate security advisory |

Access to vulnerability reports and evidence must be limited to people who need the information for investigation and remediation.

Do not copy sensitive report content into:

- Public GitHub issues.
- Public pull requests.
- Build artifacts.
- General application logs.
- Public commit messages.
- Unrestricted project documentation.

## 8. Response Times and Coordinated Disclosure

This policy does not establish an acknowledgement deadline, remediation deadline, or service-level agreement.

Maintainers should publish response targets only after confirming that the project has sufficient resources and processes to meet them.

Coordinated disclosure should consider:

- Severity and exploitability.
- Whether the vulnerability is actively exploited.
- Availability of a safe mitigation or fix.
- Time required to deploy and verify the remediation.
- Potential harm from premature disclosure.

Researchers and maintainers should avoid publishing details that unnecessarily enable exploitation while affected users remain at risk.

## 9. Exposed Credentials and Secrets

If a credential or secret is exposed, maintainers should:

1. Restrict further exposure where possible.
2. Revoke or rotate the affected credential.
3. Identify affected services and access permissions.
4. Review available audit logs for suspicious activity.
5. Remove the secret from active files and configurations.
6. Check Git history, build logs, artifacts, and backups for additional copies.
7. Document the incident and required follow-up actions.

Deleting a secret from the latest commit does not remove it from Git history or external copies.

History rewriting must be coordinated carefully and must never replace credential revocation.

Never publish live credentials in a security advisory, issue, or remediation commit.

## 10. Dependencies and Automated Security Checks

MedOrbits maintainers should review relevant security findings before releases.

Recommended checks include:

- Dependency vulnerability auditing.
- Secret scanning.
- Static security analysis.
- GitHub Actions permission review.
- Authentication and authorization testing.
- Input validation testing.
- File-upload and document-access testing.
- Production environment-variable review.
- Git-tracked sensitive-file checks.
- Rate-limiting and error-handling review.
- Logging and monitoring review.

Automated tools provide supporting evidence. A passing scan does not prove that an application is secure.

Security tooling must not automatically:

- Apply breaking dependency upgrades.
- Rewrite Git history.
- Modify production credentials.
- Run database migrations.
- Deploy changes to production.

Such actions require an authorized review and execution process.

## 11. Privacy and Sensitive Information

Depending on the services actually deployed, MedOrbits may handle:

- Education and admission information.
- Career and recruitment information.
- User account details.
- Application records.
- Payment-related information.
- Uploaded documents.

Security reports should minimize personal data and avoid unnecessary copies of sensitive records.

Access to private information must be limited to authorized users and systems.

Retention, disclosure, correction, and deletion must follow applicable law and the published privacy policy.

If a report indicates a possible personal-data breach, maintainers should follow relevant incident-response and legal notification requirements.

## 12. Security Updates and Advisories

When a security fix is released, maintainers should communicate information appropriate to the risk and disclosure stage.

A security advisory may describe:

- Affected component and versions.
- Security impact.
- Fixed version or mitigation.
- Upgrade or configuration instructions.
- Relevant workarounds.
- Reporter acknowledgement, where appropriate and authorized.

Do not disclose personal information or operational details that would unnecessarily increase security risk.

## 13. Publication and Maintainer Checklist

Before marking this policy active, maintainers must verify the following:

- [ ] Enable and test private vulnerability reporting in GitHub, or verify an alternative private channel.
- [ ] Confirm repository and organization ownership of the reporting channel.
- [ ] Confirm which release lines receive security fixes.
- [ ] Establish responsibility for vulnerability triage and remediation.
- [ ] Define internal severity assessment and incident-escalation procedures.
- [ ] Verify the privacy policy and applicable legal requirements.
- [ ] Determine whether response targets can be reliably met.
- [ ] Confirm the security advisory and coordinated disclosure process.
- [ ] Review this policy after significant changes to the application or hosting environment.
- [ ] Obtain maintainer approval before publishing the policy as active.

### Publication record

| Field | Status |
|—|—|
| Policy owner | Pending confirmation |
| Last reviewed | Pending verification |
| Private reporting channel | Pending verification |
| Supported release lines | Pending confirmation |
| Response targets | Not established |
| Publication approval | Pending maintainer review |

**Do not represent pending details as confirmed capabilities or service commitments.**

—

**MedOrbits**  
Education · Admissions · Careers · Recruitment

*Study · Work · Grow*
