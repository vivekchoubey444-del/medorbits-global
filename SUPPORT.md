
# MedOrbits Support Guide

**Project:** MedOrbits  
**Website:** https://medorbits.in  
**Repository:** https://github.com/vivekchoubey366-dot/MedOrbits-global  
**Document:** `/SUPPORT.md`  
**Document Version:** 1.0.0  
**Project Version:** 3.0.0  
**Status:** Development  
**Last Updated:** 2026-11-29

—

## 1. Purpose

This document defines the support procedures for MedOrbits.

It provides guidance for reporting problems, requesting assistance,
resolving technical issues, reporting security concerns, and escalating
unresolved incidents.

MedOrbits supports activities relating to:

- Education and academic guidance.
- College and university information.
- Admission and application assistance.
- Entrance examination guidance.
- Career guidance and recruitment support.
- Student and applicant services.
- Document and application workflows.
- Website and account assistance.
- Developer and repository support.

This document describes intended support procedures. It does not
guarantee that every support channel or service is currently active.

—

## 2. Support Categories

### 2.1 Student and Applicant Support

Use this category for:

- Admission-related questions.
- College and university information.
- Course eligibility.
- Application procedures.
- Document requirements.
- Counselling guidance.
- Application status enquiries.
- Fee and payment-related enquiries.
- Student profile assistance.

Provide only the information necessary to investigate the enquiry.

### 2.2 Website and Account Support

Use this category for:

- Registration problems.
- Login failures.
- Password reset problems.
- Profile updates.
- Account verification.
- Dashboard errors.
- Website navigation problems.
- Broken links and inaccessible pages.

Never send passwords, OTPs, session cookies, or authentication tokens
to support personnel.

### 2.3 Application and Document Support

Use this category for:

- Application submission failures.
- Document upload problems.
- Invalid file format errors.
- Missing application records.
- Document review enquiries.
- Application workflow errors.
- Incorrect application information.

Do not submit unnecessary identity documents or sensitive records
through public issue trackers.

### 2.4 Payment Support

Use this category for:

- Failed transactions.
- Duplicate payment concerns.
- Payment confirmation delays.
- Receipt or invoice enquiries.
- Refund requests.
- Subscription-related problems.

Provide a transaction reference only through an approved private
support channel. Never disclose full card numbers, CVV, banking
passwords, or OTPs.

### 2.5 Technical and Developer Support

Use this category for:

- Website errors.
- API failures.
- Server issues.
- Database connectivity.
- Deployment problems.
- JavaScript and Python errors.
- Configuration problems.
- Build and dependency failures.
- Repository tooling issues.

Include reproducible steps, relevant error messages, and environment
details. Remove secrets and personal information before sharing logs.

### 2.6 Recruitment and Career Support

Use this category for:

- Career guidance enquiries.
- Recruitment assistance.
- Job application support.
- Candidate profile problems.
- Employer enquiries.
- Recruitment service information.

Never assume that submitting a profile guarantees employment,
interviews, placement, or selection.

—

## 3. Official Support Channels

Use only support channels that have been published and verified
by the MedOrbits project.

Website:

    https://medorbits.in

Repository:

    https://github.com/vivekchoubey366-dot/MedOrbits-global

For website-related assistance, use the contact or support facility
available on the official website, if active.

For repository-related technical issues, use the repository’s
issue-tracking facility, if enabled.

### Support Contact Configuration

The following details must be confirmed before publication:

- Official support email.
- Official support telephone number, if provided.
- Support operating hours.
- Expected response time.
- Escalation contact.
- Privacy or data-protection contact.
- Security reporting contact.

Do not publish placeholder contact details as real support channels.

—

## 4. How to Submit a Support Request

A useful support request should contain:

1. A clear subject.
2. The relevant support category.
3. A short description of the problem.
4. The page or service where the problem occurred.
5. The approximate date and time.
6. Steps to reproduce the problem.
7. The expected result.
8. The actual result.
9. Relevant error messages.
10. Browser, device, and operating system details.

For application-related enquiries, include the application reference
only through an approved private channel.

### Support Request Template

    Subject:
    Category:

    Description:

    Affected page or service:

    Date and time:

    Steps to reproduce:

    Expected result:

    Actual result:

    Error message:

    Browser and device:

    Application reference (if applicable):

    Attachments (if required):

Do not include passwords, OTPs, private keys, access tokens,
payment credentials, or unnecessary personal information.

—

## 5. Priority and Severity

Support requests should be classified according to their impact.

| Priority | Description | Examples |
|-———|-————|-———|
| P1 - Critical | Major service outage or serious security incident | Website unavailable, suspected data exposure |
| P2 - High | Important functionality unavailable | Login system failure, application submission failure |
| P3 - Normal | Limited functionality or individual user issue | Document upload error, incorrect display |
| P4 - Low | General enquiry or minor issue | Content correction, usability suggestion |

Priority classification does not guarantee a particular resolution time.

Security incidents should be handled through the restricted
security-reporting process rather than a public issue tracker.

—

## 6. Expected Support Workflow

The intended support workflow is:

1. Request submitted.
2. Request received and recorded.
3. Initial review.
4. Category and priority assigned.
5. Investigation or clarification.
6. Resolution or escalation.
7. User notified of the outcome.
8. Request closed after appropriate confirmation.

A support request should not be considered resolved solely because
an automated acknowledgement was generated.

### Suggested Status Values

- Open
- Acknowledged
- Under Review
- Waiting for Information
- In Progress
- Escalated
- Resolved
- Closed
- Reopened

These statuses should be used only where supported by the actual
support system.

—

## 7. Technical Troubleshooting

### 7.1 Website Does Not Load

Try:

1. Confirm your internet connection.
2. Open the website in a private browser window.
3. Clear the relevant browser cache.
4. Try another browser or device.
5. Check whether the issue affects other website pages.

Website:

    https://medorbits.in

If the problem continues, submit a technical support request.

### 7.2 Login Problems

Try:

1. Check the email address or username.
2. Confirm that the account is registered.
3. Use the official password-reset process.
4. Check whether account verification is required.
5. Avoid repeated login attempts if the account is locked.

Never send your password or OTP to anyone.

### 7.3 Document Upload Problems

Check:

- Permitted file formats.
- Maximum upload size.
- File extension.
- File readability.
- Internet connection.
- Whether the upload session has expired.

Do not rename a file extension to disguise an unsupported format.

### 7.4 Application Submission Problems

Before retrying:

1. Check whether the application was already submitted.
2. Check the application dashboard, if available.
3. Record the displayed error.
4. Avoid creating duplicate applications.
5. Contact support with the application reference through
   an approved private channel.

### 7.5 Payment Problems

If a payment fails:

1. Check the payment provider’s transaction status.
2. Check the application or account status.
3. Preserve the transaction receipt.
4. Avoid repeated payments until the first transaction is checked.
5. Contact support through an approved private channel.

Payment status must be confirmed against the payment provider
or verified transaction records.

—

## 8. Developer Support

### 8.1 Project Runtime Baseline

The intended MedOrbits project baseline is:

| Component | Intended requirement |
|————|-———————|
| Node.js | 22.0.0 or later |
| Python | 3.12 or later |
| Package manager | npm |
| Database direction | MySQL |
| Shell utilities | Bash-compatible environment |

Actual compatibility must be checked against:

- `package.json`
- `package-lock.json`
- Python project metadata
- Database configuration
- Deployment configuration
- Installed dependencies

### 8.2 Basic Repository Diagnostics

Run these commands from the verified repository root:

    git rev-parse —show-toplevel
    git remote -v
    git status —short
    node —version
    npm —version
    python —version

Install dependencies only after reviewing the repository’s
package manifests and lockfile:

    npm ci

Run only scripts that exist in `package.json`.

For example:

    npm run validate
    npm test

Repository utilities, when present:

    bash VERIFY.sh
    bash SCHEMA-CHECK.sh
    bash SECURITY.sh

A missing script must be reported as unavailable, not successful.

### 8.3 Technical Issue Report

Include:

- Operating system.
- Node.js version.
- npm version.
- Python version, if relevant.
- Database type and version, if relevant.
- Deployment environment.
- Affected file or module.
- Reproduction steps.
- Error output.
- Expected and actual behaviour.

Remove environment variables, credentials, tokens, personal records,
and private connection strings from diagnostic output.

—

## 9. Security Incident Reporting

Security concerns must not be disclosed through public issue trackers.

Examples include:

- Suspected unauthorized access.
- Account takeover.
- Exposed credentials.
- Insecure document access.
- Personal data exposure.
- Authentication or authorization bypass.
- Payment security concerns.
- Remote code execution.
- SQL injection.
- Cross-site scripting.
- Vulnerable file uploads.

### Responsible Disclosure

1. Stop testing if further activity could affect real users or data.
2. Do not access, download, or modify information that does not
   belong to you.
3. Preserve minimal evidence necessary to explain the issue.
4. Remove sensitive information from screenshots and logs.
5. Use a verified private security-reporting channel.
6. Provide reproducible details without exposing live secrets.
7. Allow the project team to investigate and coordinate remediation.

Do not publish exploit details or private user information before
responsible disclosure and appropriate coordination.

A security report does not constitute authorization to test
production systems.

—

## 10. Privacy and Personal Information

Support requests may contain personal or educational information.

The following principles apply:

- Collect only information necessary to investigate a request.
- Restrict access to authorized support personnel.
- Do not share private application records publicly.
- Do not request passwords or OTPs.
- Avoid including full identity documents in general enquiries.
- Use approved private channels for sensitive records.
- Protect diagnostic logs and attachments.
- Follow applicable privacy and data-protection requirements.
- Retain support records only according to the applicable retention
  policy.

Do not assume that a public issue tracker is a secure document
submission channel.

—

## 11. Escalation

Escalate unresolved requests according to their nature.

| Issue | Escalation |
|-——|————|
| Admission or academic enquiry | Admissions support |
| Account or login issue | Technical support |
| Application or document issue | Application support |
| Payment dispute | Payment support |
| Website outage | Technical operations |
| Security incident | Restricted security contact |
| Privacy concern | Privacy or data-protection contact |
| Recruitment enquiry | Career and recruitment support |

Escalation contacts must be verified and configured before
the support process is published as operational.

—

## 12. Support Service Limitations

MedOrbits support does not automatically guarantee:

- Admission to any institution.
- A particular counselling outcome.
- Employment or recruitment selection.
- Scholarship approval.
- Visa approval.
- Loan approval.
- Payment-provider refunds.
- Resolution within an unconfirmed timeframe.

Admission decisions, eligibility, fees, counselling rules, and
institutional requirements remain subject to the relevant official
authorities and institutions.

Users should independently verify time-sensitive admission and
regulatory information through official sources.

—

## 13. Frequently Asked Questions

### How do I contact MedOrbits?

Visit https://medorbits.in and use the official contact or support
facility if available.

### What should I include in a support request?

Include the issue description, affected service, reproduction steps,
relevant error messages, and necessary reference information.

### Can I send my password to support?

No. Never send passwords, OTPs, session cookies, or authentication
tokens.

### What should I do if a payment is deducted but the application
shows unpaid?

Preserve the transaction reference and receipt. Contact support
through a verified private channel. Avoid paying again until the
original transaction is checked.

### Can I submit private documents through GitHub issues?

No. Public issue trackers must not be used for private documents,
identity records, financial information, or student records.

### Does MedOrbits guarantee admission or employment?

No. Admission and recruitment outcomes depend on the relevant
institutions, authorities, employers, and applicable eligibility
requirements.

—

## 14. Internal Support Configuration Checklist

Before enabling a formal support service, verify:

[ ] Official support email configured.
[ ] Official contact details verified.
[ ] Support request form implemented.
[ ] Request validation implemented.
[ ] Support ticket identifiers generated.
[ ] Request status tracking implemented.
[ ] Role-based support access configured.
[ ] Sensitive attachments protected.
[ ] File upload validation implemented.
[ ] Rate limiting enabled.
[ ] Audit logging configured.
[ ] Email notifications tested.
[ ] Escalation workflow configured.
[ ] Privacy policy published.
[ ] Data retention policy documented.
[ ] Security reporting channel verified.
[ ] Backup and recovery procedures reviewed.
[ ] Support workflow tested before publication.

A checklist item must not be marked complete until the corresponding
functionality has been implemented and verified.

—

## 15. Document Maintenance

The project maintainers should review this document when:

- Support channels change.
- New services are introduced.
- Support workflows are modified.
- Security procedures change.
- Privacy requirements change.
- Repository architecture changes.
- Deployment or runtime requirements change.

Update the document revision when making material changes.

Keep the project version separate from the document version.

—

## 16. Disclaimer

This document describes the intended support structure for MedOrbits.

It does not establish that every support channel, workflow,
service-level commitment, or escalation facility is operational.

Verify all contact details, implemented features, support processes,
privacy controls, and technical requirements before publishing
this document as an active service policy.

—

**End of MedOrbits Support Guide**
