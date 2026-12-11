<!—
============================================================
MEDORBITS — GITHUB ISSUE TEMPLATE GOVERNANCE
File: /.github/ISSUE_TEMPLATE/README.md

Purpose:
  Document the official issue-reporting workflow, template
  selection rules, triage responsibilities, and contribution
  standards for the MedOrbits repository.

Governance:
  - Structured issue reporting
  - Security-first disclosure
  - Verified admission information
  - Reproducible technical reports
  - Privacy-conscious communication
  - Consistent issue triage

Important:
  This document is repository guidance. GitHub Issue Forms
  are configured separately in this directory.

============================================================
—>

# MedOrbits — Issue Reporting & Governance

**Directory:** `/.github/ISSUE_TEMPLATE/`  
**Project:** MedOrbits  
**Repository:** [MedOrbits](https://github.com/vivekchoubey366-dot/MedOrbits)  
**Website:** [https://medorbits.in](https://medorbits.in)  
**Purpose:** Structured issue reporting, review, triage, and resolution.

—

## 1. Overview

MedOrbits uses GitHub Issue Forms to standardize communication between users, contributors, maintainers, and project administrators.

The issue-reporting system is designed to:

- Improve the quality and completeness of submitted reports.
- Reduce duplicate, incomplete, and misclassified issues.
- Support reproducible technical debugging.
- Protect confidential information and sensitive user data.
- Maintain the accuracy of admission-related information.
- Improve accessibility, performance, reliability, and security.
- Establish a consistent issue lifecycle.
- Make project maintenance and prioritization more transparent.

All submissions should be factual, relevant, respectful, and actionable.

—

## 2. Available Issue Templates

Select the template that most closely matches the subject of your report.

| Template | File | Purpose |
|—|—|—|
| Bug Report | `bug_report.yml` | Report software defects, errors, and unexpected behaviour. |
| Feature Request | `feature_request.yml` | Propose new functionality or improvements. |
| Security Report | `security_report.yml` | Direct reporters to approved private vulnerability disclosure channels. |
| Accessibility Issue | `accessibility_issue.yml` | Report accessibility barriers and WCAG-related problems. |
| Admission Data Correction | `admission_data_correction.yml` | Report inaccurate, outdated, or incomplete admission information. |
| Documentation | `documentation.yml` | Report documentation errors, missing instructions, or unclear content. |
| Integration Request | `integration_request.yml` | Propose external services, APIs, or platform integrations. |
| Performance Issue | `performance_issue.yml` | Report slow pages, API latency, resource usage, or scalability problems. |
| Question | `question.yml` | Ask general technical, operational, or project-related questions. |

### Template selection guidance

- Use **Bug Report** for existing functionality that is broken.
- Use **Feature Request** for functionality that does not currently exist.
- Use **Accessibility Issue** for keyboard, screen-reader, visual, or interaction barriers.
- Use **Admission Data Correction** for factual changes to admission-related datasets.
- Use **Documentation** for errors or omissions in written project guidance.
- Use **Integration Request** for proposed third-party or external-service integrations.
- Use **Performance Issue** for measurable performance degradation.
- Use **Question** when you need clarification or guidance.
- Use the **Security Report** template only for general security-reporting guidance. Do not disclose vulnerability details publicly.

—

## 3. Before Creating an Issue

Before submitting a new issue:

1. Search existing open and closed issues.
2. Check whether the problem has already been reported.
3. Review relevant repository documentation.
4. Select the most appropriate issue template.
5. Provide a descriptive and specific title.
6. Include relevant steps, evidence, and context.
7. Remove credentials and confidential information.
8. Verify that the report is submitted to the correct repository.

### Recommended title conventions

Use clear prefixes where appropriate:

| Prefix | Example |
|—|—|
| `BUG:` | `BUG: Admission search returns incorrect results` |
| `FEATURE:` | `FEATURE: Add college comparison functionality` |
| `ACCESSIBILITY:` | `ACCESSIBILITY: Keyboard focus is not visible` |
| `DATA:` | `DATA: Incorrect MBBS fee information for 2026–27` |
| `DOCS:` | `DOCS: Update local development instructions` |
| `INTEGRATION:` | `INTEGRATION: Add supported payment gateway` |
| `PERFORMANCE:` | `PERFORMANCE: College listing page loads slowly` |
| `QUESTION:` | `QUESTION: How does admission data verification work?` |

These prefixes are recommendations, not mandatory GitHub syntax.

—

## 4. Issue Reporting Standards

Every issue should follow these standards.

### 4.1 Accuracy

- Describe the actual problem or proposed improvement.
- Do not present assumptions as verified facts.
- Include the affected page, component, endpoint, or dataset when known.
- Provide exact error messages where relevant.
- Distinguish observed behaviour from expected behaviour.

### 4.2 Reproducibility

For technical reports, include:

- Steps to reproduce.
- Expected result.
- Actual result.
- Browser or runtime environment.
- Operating system, where relevant.
- Application version or commit reference, where available.
- Relevant sanitized logs.

### 4.3 Evidence

Useful evidence may include:

- Screenshots.
- Screen recordings.
- Sanitized error logs.
- API response examples.
- Relevant source documentation.
- Performance measurements.
- Accessibility testing results.

Do not upload confidential documents or personal information.

### 4.4 Respectful communication

All participants must:

- Communicate professionally.
- Avoid harassment, threats, or discriminatory language.
- Respect maintainers and contributors.
- Keep discussions focused on the issue.
- Provide constructive feedback.

—

## 5. Security and Privacy Requirements

Security issues require special handling.

**Never publish sensitive vulnerability details in a public GitHub issue.**

Examples of information that must not be publicly disclosed include:

- Passwords or authentication credentials.
- API keys, access tokens, and private keys.
- Session cookies.
- Database connection strings.
- Exploit instructions or weaponized proof-of-concept material.
- Private student or applicant information.
- Government identity documents.
- Medical records.
- Confidential admission or financial documents.
- Internal infrastructure secrets.

### Private vulnerability reporting

Use GitHub’s private vulnerability reporting facility:

[Report a vulnerability privately](https://github.com/vivekchoubey366-dot/MedOrbits/security/advisories/new)

For additional guidance, consult:

- [`SECURITY.md`](../../SECURITY.md)
- [GitHub Private Vulnerability Reporting documentation](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/configuring-private-vulnerability-reporting-for-a-repository)

The repository owner should enable private vulnerability reporting in the repository settings.

### Privacy principle

Only collect and share the minimum information necessary to investigate an issue.

Never publish personally identifiable information belonging to students, applicants, employees, customers, or other individuals.

—

## 6. Admission Data Correction Policy

Admission-related information requires additional verification because incorrect information may affect educational decisions.

This includes information about:

- NEET UG and NEET PG.
- MBBS, BDS, BAMS, BHMS, BUMS, and other courses.
- College and university details.
- Seat matrices and counselling rounds.
- Tuition fees and additional charges.
- Eligibility criteria.
- Cutoffs and qualifying requirements.
- Reservation policies.
- Domicile requirements.
- Application deadlines.
- Counselling procedures.
- Scholarships and financial assistance.

### Acceptable supporting sources

Prefer primary and official sources, such as:

1. National Medical Commission (NMC).
2. National Testing Agency (NTA).
3. Medical Counselling Committee (MCC).
4. Relevant state counselling authorities.
5. Official state government departments.
6. Official university and college websites.
7. Official admission prospectuses and notifications.

Secondary websites may help identify a discrepancy but should not replace authoritative verification.

### Data correction requirements

Where possible, provide:

- Institution or authority name.
- Course and academic session.
- Current published value.
- Proposed corrected value.
- Official source URL.
- Publication or notification date.
- Relevant document or page reference.
- Reason for the proposed correction.

### Publication restrictions

Submitting an admission-data correction does not automatically change production data.

All proposed changes must undergo:

1. Initial issue review.
2. Source authenticity verification.
3. Academic-session validation.
4. Data consistency review.
5. Maintainer approval.
6. Auditable implementation.

Unverified admission information must not be represented as confirmed.

—

## 7. Issue Labels and Classification

Labels help maintainers organize issues and identify the required work.

Recommended labels include:

| Label | Meaning |
|—|—|
| `bug` | Confirmed or suspected software defect. |
| `enhancement` | Feature or functionality improvement. |
| `security` | Security-related report classification. |
| `accessibility` | Accessibility-related work. |
| `admission-data` | Admission dataset or factual information. |
| `verification-required` | Requires source verification. |
| `documentation` | Documentation-related work. |
| `integration` | External integration proposal. |
| `performance` | Performance-related work. |
| `question` | General question or clarification. |
| `needs-triage` | Awaiting initial maintainer review. |
| `duplicate` | Already reported elsewhere. |
| `invalid` | Not actionable or outside repository scope. |
| `wontfix` | Reviewed but not planned for implementation. |
| `good first issue` | Suitable for a new contributor. |
| `help wanted` | Additional contributor assistance is welcome. |

Labels are organizational metadata. They do not independently establish severity, approval, or completion.

—

## 8. Priority and Severity Guidelines

Priority and severity should be assessed separately.

### Suggested priority levels

| Priority | Description |
|—|—|
| `P0 — Critical` | Immediate risk to core service operation, security, or data integrity. |
| `P1 — High` | Major functionality affected or significant user impact. |
| `P2 — Medium` | Important issue with a reasonable workaround. |
| `P3 — Low` | Minor defect or limited improvement. |
| `P4 — Backlog` | Optional enhancement or future consideration. |

### Suggested severity levels

| Severity | Description |
|—|—|
| Critical | Severe security, integrity, or availability impact. |
| High | Major functionality unavailable or materially incorrect. |
| Medium | Partial functionality affected. |
| Low | Minor inconvenience or cosmetic defect. |
| Informational | Question, suggestion, or non-defect observation. |

Maintainers determine final priority and severity after reviewing the available evidence.

—

## 9. Issue Lifecycle

Issues should move through a consistent review process.

```text
SUBMITTED
    |
    v
INITIAL REVIEW
    |
    v
TRIAGE
    |
    +-———————+
    |                      |
    v                      v
NEEDS INFORMATION      ACCEPTED
    |                      |
    v                      v
REPORTER RESPONSE      ASSIGNED / PLANNED
    |                      |
    +-———+————+
               |
               v
          IN PROGRESS
               |
               v
          IMPLEMENTED
               |
               v
          VALIDATION
               |
          +-—+-—+
          |         |
          v         v
       PASSED     FAILED
          |         |
          v         v
        CLOSED   REOPENED
```

### Lifecycle definitions

| State | Meaning |
|—|—|
| Submitted | A new issue has been created. |
| Initial Review | A maintainer checks completeness and relevance. |
| Triage | The issue is categorized and prioritized. |
| Needs Information | Additional evidence or clarification is required. |
| Accepted | The issue is considered valid and actionable. |
| Assigned / Planned | Ownership or implementation planning is established. |
| In Progress | Work has started. |
| Implemented | A proposed solution has been developed. |
| Validation | The solution is being tested or reviewed. |
| Closed | The issue is resolved or otherwise appropriately concluded. |
| Reopened | The reported problem persists or has returned. |

These are process descriptions. Actual GitHub issue states and project-board statuses depend on repository configuration.

—

## 10. Maintainer Responsibilities

Maintainers are responsible for:

- Reviewing incoming issues.
- Applying appropriate labels.
- Identifying duplicate reports.
- Requesting missing information.
- Assessing severity and priority.
- Assigning ownership where appropriate.
- Protecting confidential information.
- Verifying admission-related evidence.
- Coordinating implementation and testing.
- Closing resolved or out-of-scope issues.
- Keeping issue discussions professional.

Maintainers should not mark an issue as resolved solely because a proposed change has been committed. Appropriate validation is required.

—

## 11. Contributor Responsibilities

Contributors should:

- Read the repository contribution guidelines.
- Use the correct issue template.
- Avoid submitting duplicate reports.
- Provide accurate information.
- Follow project coding and testing standards.
- Keep pull requests linked to their corresponding issues.
- Respect review feedback.
- Update issue discussions when relevant progress occurs.

Before beginning substantial implementation work, contributors should seek maintainer confirmation to avoid duplicated effort or incompatible changes.

Relevant guidance:

- [`CONTRIBUTING.md`](../../CONTRIBUTING.md)
- [`CODE_OF_CONDUCT.md`](../../CODE_OF_CONDUCT.md)
- [`SECURITY.md`](../../SECURITY.md)

—

## 12. Issue Quality Checklist

Before submitting, verify the following:

- [ ] The correct issue template has been selected.
- [ ] The title clearly describes the issue.
- [ ] The issue is not an existing duplicate.
- [ ] The description is factual and understandable.
- [ ] Relevant environment details are included.
- [ ] Reproduction steps are included where applicable.
- [ ] Evidence is relevant and sanitized.
- [ ] No credentials or confidential information are exposed.
- [ ] Admission claims include authoritative sources where applicable.
- [ ] The proposed change is within the scope of MedOrbits.

—

## 13. Out-of-Scope Reports

Issues may be closed or redirected when they:

- Are unrelated to MedOrbits.
- Duplicate an existing issue.
- Contain spam or promotional content.
- Lack sufficient information after reasonable follow-up.
- Request prohibited or unlawful functionality.
- Expose sensitive information publicly.
- Are better handled through an external provider’s support channel.
- Are requests for individualized admission guarantees or unsupported promises.

A closure should include a brief explanation whenever practical.

—

## 14. Recommended Repository Structure

The issue template directory should follow this structure:

```text
.github/
└── ISSUE_TEMPLATE/
    ├── README.md
    ├── config.yml
    ├── bug_report.yml
    ├── feature_request.yml
    ├── security_report.yml
    ├── accessibility_issue.yml
    ├── admission_data_correction.yml
    ├── documentation.yml
    ├── integration_request.yml
    ├── performance_issue.yml
    └── question.yml
```

Every YAML template should be maintained independently and validated against GitHub’s supported Issue Forms syntax.

The README documents the workflow; it does not replace GitHub’s template configuration.

—

## 15. Validation and Maintenance

Before merging changes to this directory, maintainers should verify:

- YAML syntax is valid.
- GitHub Issue Forms fields use supported properties.
- Template names and descriptions are clear.
- Labels exist in the repository or are intentionally managed.
- Contact links point to valid destinations.
- Security reporting remains private.
- No secrets or personal data are included.
- All documented templates actually exist.
- Links to repository policies resolve correctly.

### Recommended maintenance checks

| Check | Recommended timing |
|—|—|
| YAML validation | Every pull request |
| Template link validation | Every pull request |
| Security guidance review | Periodically and after security-policy changes |
| Admission-data guidance review | Each admission cycle |
| Template completeness review | Quarterly |
| Label consistency review | Quarterly |
| Documentation review | When templates change |

—

## 16. Official References

- [GitHub Issue Forms](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms)
- [GitHub Issue Templates](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests)
- [GitHub Labels](https://docs.github.com/en/issues/using-labels-and-milestones-to-track-work/managing-labels)
- [GitHub Security Advisories](https://docs.github.com/en/code-security/security-advisories)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [National Medical Commission](https://www.nmc.org.in/)
- [National Testing Agency](https://nta.ac.in/)
- [Medical Counselling Committee](https://mcc.nic.in/)

—

## 17. Final Governance Statement

The MedOrbits issue-reporting system exists to support a reliable, secure, accessible, and maintainable platform.

Every issue should contribute to one or more of the following objectives:

- Technical correctness.
- Information accuracy.
- User safety and privacy.
- Accessibility and usability.
- Platform performance.
- Operational reliability.
- Maintainable software architecture.
- Transparent project governance.

All issues remain subject to maintainer review, project scope, security requirements, and applicable laws and policies.

—

**Maintained by:** MedOrbits Repository Maintainers  
**Document:** Issue Reporting & Governance  
**Location:** `/.github/ISSUE_TEMPLATE/README.md`  
**Status:** Repository documentation
