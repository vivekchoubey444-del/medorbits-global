<!—
===============================================================================
MEDORBITS — GITHUB ISSUE TEMPLATE GOVERNANCE
===============================================================================

File             : .github/ISSUE_TEMPLATE/README.md
Document ID      : MO-GOV-ISSUE-001
Version          : 3.0.0
Status           : MAINTAINED DOCUMENTATION - IMPLEMENTATION VERIFICATION REQUIRED
Classification   : PUBLIC REPOSITORY DOCUMENTATION
Policy Owner     : MedOrbits Repository Maintainers
Project          : MedOrbits
Repository       : https://github.com/vivekchoubey366-dot/MedOrbits
Website          : https://medorbits.in
Last Updated     : 2026-12-22
Review Cycle     : Annual and following material changes

PURPOSE
-——————————————————————————
Define the official issue-reporting workflow, template selection rules,
triage responsibilities, contributor expectations and governance standards.

GOVERNANCE
-——————————————————————————
- Structured issue reporting
- Security-first vulnerability disclosure
- Verified admission information
- Reproducible technical reports
- Privacy-conscious communication
- Consistent issue triage
- Transparent issue lifecycle
- Maintainable repository documentation
- Traceable issue resolution
- Appropriate maintainer authorization

IMPORTANT
-——————————————————————————
This document provides repository guidance.

GitHub Issue Forms are configured independently through YAML files in this
directory. Documentation does not prove that a listed form exists, is valid,
or is enabled in the repository.

===============================================================================
END OF DOCUMENT CONTROL
===============================================================================
—>

# MedOrbits — Issue Reporting & Governance

**Directory:** `.github/ISSUE_TEMPLATE/`  
**Project:** MedOrbits  
**Repository:** [MedOrbits](https://github.com/vivekchoubey366-dot/MedOrbits)  
**Website:** [https://medorbits.in](https://medorbits.in)  
**Document ID:** `MO-GOV-ISSUE-001`  
**Document Version:** `3.0.0`  
**Status:** Maintained documentation — implementation verification required  
**Purpose:** Structured issue reporting, review, triage and resolution.

—

## 1. Overview

MedOrbits uses GitHub Issue Forms to standardize communication between users, contributors, maintainers and project administrators.

The issue-reporting system is designed to:

- Improve the quality and completeness of submitted reports.
- Reduce duplicate, incomplete and misclassified issues.
- Support reproducible technical debugging.
- Protect confidential information and sensitive user data.
- Maintain the accuracy of admission-related information.
- Improve accessibility, performance, reliability and security.
- Establish a consistent issue lifecycle.
- Make project maintenance and prioritization more transparent.
- Improve collaboration between contributors and maintainers.
- Maintain an auditable record of reported problems and proposed changes.
- Support responsible handling of security-sensitive reports.
- Provide clear expectations for reporters and maintainers.

All submissions should be factual, relevant, respectful and actionable.

### 1.1 Governance principles

| Principle | Requirement |
|—|—|
| Accuracy | Reports must distinguish verified facts from assumptions. |
| Reproducibility | Technical problems should include repeatable steps. |
| Security | Sensitive vulnerability details must remain private. |
| Privacy | Only necessary information should be collected. |
| Verification | Admission information requires authoritative sources. |
| Accountability | Changes should be reviewable and traceable. |
| Accessibility | Reports and proposed improvements should consider inclusive access. |
| Maintainability | Issue templates and governance documentation must remain consistent. |
| Transparency | Decisions and relevant status changes should be explained. |
| Proportionality | Requests for information should be appropriate to the issue. |

### 1.2 Scope

This guidance applies to issues concerning:

- MedOrbits repository code and configuration.
- Website functionality and user experience.
- Educational and admission information published by MedOrbits.
- Documentation and developer experience.
- Accessibility and performance.
- Supported integrations and external services.
- Repository governance and maintenance.
- Security and privacy concerns.

Issues concerning unrelated third-party services may need to be directed to the responsible provider.

### 1.3 Documentation versus implementation

This README describes the intended reporting process.

The actual availability of templates, labels, private reporting features and automated triage depends on the repository configuration.

Do not treat a documented feature as operational until its implementation has been verified.

—

## 2. Available Issue Templates

Select the template that most closely matches the subject of your report.

| Template | File | Purpose |
|—|—|—|
| Bug Report | `bug_report.yml` | Report software defects, errors and unexpected behaviour. |
| Feature Request | `feature_request.yml` | Propose new functionality or improvements. |
| Security Report | `security_report.yml` | Provide general security-reporting guidance and private disclosure instructions. |
| Security Vulnerability | `security_vulnerability.yml` | Direct vulnerability reporters to approved private disclosure channels without collecting exploit details publicly. |
| Accessibility Issue | `accessibility_issue.yml` | Report accessibility barriers and WCAG-related problems. |
| Admission Data Correction | `admission_data_correction.yml` | Report inaccurate, outdated or incomplete admission information. |
| Documentation | `documentation.yml` | Report documentation errors, missing instructions or unclear content. |
| Integration Request | `integration_request.yml` | Propose external services, APIs or platform integrations. |
| Performance Issue | `performance_issue.yml` | Report slow pages, API latency, resource usage or scalability problems. |
| Question | `question.yml` | Ask general technical, operational or project-related questions. |

**Implementation status:** Verify that each listed YAML file exists and is valid before treating the corresponding template as available.

### 2.1 Template selection guidance

- Use **Bug Report** for existing functionality that is broken.
- Use **Feature Request** for functionality that does not currently exist or requires enhancement.
- Use **Accessibility Issue** for keyboard, screen-reader, visual or interaction barriers.
- Use **Admission Data Correction** for factual changes to admission-related datasets.
- Use **Documentation** for errors or omissions in written project guidance.
- Use **Integration Request** for proposed third-party or external-service integrations.
- Use **Performance Issue** for measurable performance degradation.
- Use **Question** when you need clarification or guidance.
- Use **Security Report** for general security-reporting guidance.
- Use **Security Vulnerability** only to access private vulnerability disclosure instructions.

**Security notice:** Never disclose vulnerability details, exploit instructions, credentials or sensitive security evidence in a public issue.

### 2.2 Blank issues

Blank issue creation should follow the repository’s `.github/ISSUE_TEMPLATE/config.yml` configuration.

If blank issues are disabled, users should select an appropriate template.

If blank issues are enabled, the same security, privacy and reporting requirements still apply.

—

## 3. Before Creating an Issue

Before submitting a new issue:

1. Search existing open and closed issues.
2. Check whether the problem has already been reported.
3. Review relevant repository documentation.
4. Select the most appropriate issue template.
5. Provide a descriptive and specific title.
6. Include relevant steps, evidence and context.
7. Remove credentials and confidential information.
8. Verify that the report is submitted to the correct repository.
9. Include the applicable application version or academic session where relevant.
10. Confirm that external references are accessible and authoritative.
11. Distinguish observed behaviour from assumptions.
12. Identify whether the issue is reproducible.
13. Avoid publishing information that belongs in a private security report.

### 3.1 Recommended title conventions

Use clear prefixes where appropriate.

| Prefix | Example |
|—|—|
| `BUG:` | `BUG: Admission search returns incorrect results` |
| `FEATURE:` | `FEATURE: Add college comparison functionality` |
| `ACCESSIBILITY:` | `ACCESSIBILITY: Keyboard focus is not visible` |
| `DATA:` | `DATA: Incorrect MBBS fee information for 2026-27` |
| `DOCS:` | `DOCS: Update local development instructions` |
| `INTEGRATION:` | `INTEGRATION: Add supported payment gateway` |
| `PERFORMANCE:` | `PERFORMANCE: College listing page loads slowly` |
| `QUESTION:` | `QUESTION: How does admission data verification work?` |
| `SECURITY:` | `SECURITY: General vulnerability disclosure guidance` |

These prefixes are recommendations, not mandatory GitHub syntax.

The YAML templates may define their own default title prefixes.

### 3.2 Avoid misleading titles

Issue titles should not:

- Claim a vulnerability is confirmed when it has not been verified.
- Include credentials or personal information.
- Present an unverified admission claim as established fact.
- Contain unnecessary promotional content.
- Use abusive or discriminatory language.
- Exaggerate impact without supporting evidence.

—

## 4. Issue Reporting Standards

Every issue should follow these standards.

### 4.1 Accuracy

- Describe the actual problem or proposed improvement.
- Do not present assumptions as verified facts.
- Include the affected page, component, endpoint or dataset when known.
- Provide exact error messages where relevant.
- Distinguish observed behaviour from expected behaviour.
- Identify the applicable version or academic session.
- Avoid unsupported claims and misleading descriptions.
- Identify whether the issue affects all users or a limited environment.
- State whether the problem is consistently reproducible.

### 4.2 Reproducibility

For technical reports, include:

- Steps to reproduce.
- Expected result.
- Actual result.
- Browser or runtime environment.
- Operating system, where relevant.
- Application version or commit reference, where available.
- Relevant sanitized logs.
- Testing conditions and measurements, where applicable.
- Frequency of occurrence.
- Any known workaround.

Reports should contain enough information for another contributor to understand and investigate the problem.

### 4.3 Evidence

Useful evidence may include:

- Screenshots.
- Screen recordings.
- Sanitized error logs.
- API response examples.
- Relevant source documentation.
- Performance measurements.
- Accessibility testing results.
- Official admission notifications.
- Database execution plans with sensitive information removed.
- Relevant workflow or test references.

Do not upload confidential documents or personal information.

### 4.4 Evidence integrity

Evidence must:

- Relate to the reported issue.
- Be accurately described.
- Avoid unnecessary personal information.
- Avoid exposing credentials or private system details.
- Identify its source where relevant.
- Distinguish original evidence from edited or annotated material.
- Avoid misleading cropping or alteration.

### 4.5 Respectful communication

All participants must:

- Communicate professionally.
- Avoid harassment, threats or discriminatory language.
- Respect maintainers and contributors.
- Keep discussions focused on the issue.
- Provide constructive feedback.
- Follow the repository Code of Conduct.
- Avoid repeated demands for immediate resolution.
- Respect reasonable requests for additional information.

—

## 5. Security and Privacy Requirements

Security issues require special handling.

<badge color=“danger”>Do not disclose vulnerability details publicly</badge>

**Never publish sensitive vulnerability details in a public GitHub issue.**

Examples of information that must not be publicly disclosed include:

- Passwords or authentication credentials.
- API keys, access tokens and private keys.
- Session cookies.
- Database connection strings.
- Exploit instructions or weaponized proof-of-concept material.
- Private student or applicant information.
- Government identity documents.
- Medical records.
- Confidential admission or financial documents.
- Internal infrastructure secrets.
- Private configuration files.
- Unredacted production logs.
- Details that could enable unauthorized access or exploitation.

### 5.1 Private vulnerability reporting

Use GitHub’s private vulnerability reporting facility where it is enabled:

[Report a vulnerability privately](https://github.com/vivekchoubey366-dot/MedOrbits/security/advisories/new)

For additional guidance, consult:

- [`SECURITY.md`](../../SECURITY.md)
- [GitHub Private Vulnerability Reporting documentation](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/configuring-private-vulnerability-reporting-for-a-repository)

The repository owner should enable private vulnerability reporting in repository settings.

**Availability limitation:** The private reporting URL may not work if the repository has not enabled the feature or the visitor lacks the required access.

If private reporting is unavailable, follow the alternative contact instructions published in `SECURITY.md`. Do not submit exploit details through a public issue as a workaround.

### 5.2 Privacy principle

Only collect and share the minimum information necessary to investigate an issue.

Never publish personally identifiable information belonging to students, applicants, employees, customers or other individuals.

### 5.3 Security report handling

1. Identify whether the submission contains sensitive vulnerability details.
2. Avoid reproducing sensitive information in public comments.
3. Direct the reporter to the private reporting channel.
4. Restrict access to confidential security evidence.
5. Follow the repository security policy.
6. Coordinate disclosure and remediation through the appropriate private process.
7. Avoid exposing exploit details in public labels, titles or notifications.
8. Record the issue’s disposition without disclosing restricted information.

### 5.4 Security Issue Form requirements

A public security-related Issue Form must not request:

- Exploit payloads.
- Credentials.
- Private keys.
- Live target information.
- Sensitive proof-of-concept files.
- Detailed vulnerability reproduction instructions.

A public form intended to direct users to private disclosure should collect only the minimum information needed to display instructions.

The existence of a file named `security_vulnerability.yml` does not make the form a private reporting channel.

### 5.5 Security incident escalation

If a report indicates active exploitation, credential compromise, unauthorized access or material data exposure, maintainers should follow the applicable incident-response procedures rather than treating the matter as an ordinary feature or bug request.

—

## 6. Admission Data Correction Policy

Admission-related information requires additional verification because incorrect information may affect educational decisions.

This includes information about:

- NEET UG and NEET PG.
- MBBS, BDS, BAMS, BHMS, BUMS and other courses.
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
- Admission documents and application procedures.

### 6.1 Acceptable supporting sources

Prefer primary and official sources, such as:

1. National Medical Commission (NMC).
2. National Testing Agency (NTA).
3. Medical Counselling Committee (MCC).
4. Relevant state counselling authorities.
5. Official state government departments.
6. Official university and college websites.
7. Official admission prospectuses and notifications.

Secondary websites may help identify a discrepancy but should not replace authoritative verification.

### 6.2 Data correction requirements

Where possible, provide:

- Institution or authority name.
- Course and academic session.
- Current published value.
- Proposed corrected value.
- Official source URL.
- Publication or notification date.
- Relevant document or page reference.
- Reason for the proposed correction.
- Applicable counselling round or quota, where relevant.
- Date the source was accessed.
- Any relevant correction or superseding notification.

### 6.3 Source hierarchy

When sources conflict, reviewers should consider:

1. The latest applicable official notification.
2. The issuing authority’s published correction or clarification.
3. The applicable prospectus or counselling document.
4. Official institutional publication.
5. Secondary sources for context only.

The latest publication is not automatically controlling if it applies to a different course, session, quota or counselling authority.

### 6.4 Publication restrictions

Submitting an admission-data correction does not automatically change production data.

All proposed changes must undergo:

1. Initial issue review.
2. Source authenticity verification.
3. Academic-session validation.
4. Data consistency review.
5. Maintainer approval.
6. Auditable implementation.
7. Post-change verification.

Unverified admission information must not be represented as confirmed.

Admission information must be interpreted in the context of its applicable academic session and issuing authority.

### 6.5 Admission information disclaimer

A correction submitted through GitHub is a request for review, not an official admission decision.

MedOrbits issue review does not replace the instructions, notifications or decisions of the responsible examination, counselling, university or government authority.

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
| `needs-information` | Additional information is required. |
| `duplicate` | Already reported elsewhere. |
| `invalid` | Not actionable or outside repository scope. |
| `wontfix` | Reviewed but not planned for implementation. |
| `good first issue` | Suitable for a new contributor. |
| `help wanted` | Additional contributor assistance is welcome. |

### 7.1 Label governance

Labels are organizational metadata.

They do not independently establish severity, approval, implementation status or completion.

The repository must contain the applicable labels or intentionally manage them through its configured workflows.

### 7.2 Label consistency

Maintainers should:

- Use consistent naming and capitalization.
- Avoid unnecessary duplicate labels.
- Remove obsolete labels where appropriate.
- Keep label descriptions meaningful.
- Avoid using priority labels as a substitute for severity assessment.
- Avoid publicly labeling sensitive vulnerability details.

—

## 8. Priority and Severity Guidelines

Priority and severity should be assessed separately.

### 8.1 Suggested priority levels

| Priority | Description |
|—|—|
| `P0 — Critical` | Immediate risk to core service operation, security or data integrity. |
| `P1 — High` | Major functionality affected or significant user impact. |
| `P2 — Medium` | Important issue with a reasonable workaround. |
| `P3 — Low` | Minor defect or limited improvement. |
| `P4 — Backlog` | Optional enhancement or future consideration. |

### 8.2 Suggested severity levels

| Severity | Description |
|—|—|
| Critical | Severe security, integrity or availability impact. |
| High | Major functionality unavailable or materially incorrect. |
| Medium | Partial functionality affected. |
| Low | Minor inconvenience or cosmetic defect. |
| Informational | Question, suggestion or non-defect observation. |

### 8.3 Assessment requirements

Maintainers determine final priority and severity after reviewing the available evidence.

A reporter’s suggested priority is not an automatic implementation commitment.

Assessments should consider:

- Impacted users and systems.
- Scope and reproducibility.
- Security implications.
- Data integrity and privacy.
- Availability and service continuity.
- Availability of a workaround.
- Operational dependencies.
- Applicable admission or academic-session deadlines.

### 8.4 Security severity

Security vulnerability severity must follow the applicable security assessment process.

Public issue labels should not be used to disclose restricted vulnerability details.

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
    +-————————+
    |                         |
    v                         v
NEEDS INFORMATION          ACCEPTED
    |                         |
    v                         v
REPORTER RESPONSE          ASSIGNED / PLANNED
    |                         |
    +————+————+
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
             +—+—+
             |       |
             v       v
           PASSED  FAILED
             |       |
             v       v
           CLOSED  REOPENED
```

### 9.1 Lifecycle definitions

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

These are process descriptions.

Actual GitHub issue states and project-board statuses depend on repository configuration.

An issue may also be closed as duplicate, invalid, out of scope or not planned, with an explanation where practical.

### 9.2 Closure requirements

Where practical, closure should identify:

- The reason for closure.
- The related pull request or commit, if applicable.
- The validation evidence, if resolved through implementation.
- Any remaining limitations.
- A relevant alternative support or reporting channel where appropriate.

An issue should not be marked resolved solely because a proposed change was committed.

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
- Maintaining consistency across issue templates.
- Reviewing changes to repository governance documentation.
- Escalating security and privacy concerns appropriately.
- Maintaining accurate issue status information.

Maintainers should not mark an issue as resolved solely because a proposed change has been committed.

Appropriate validation is required.

### 10.1 Triage expectations

Initial review should determine:

1. Whether the issue belongs to MedOrbits.
2. Whether the correct template was selected.
3. Whether sufficient information is available.
4. Whether sensitive information has been exposed.
5. Whether the report duplicates an existing issue.
6. Whether additional technical or factual verification is necessary.
7. Whether the issue requires escalation or private handling.
8. Whether the reported impact justifies priority escalation.
9. Whether an external authority or service provider must be involved.

### 10.2 Maintainer communication

Maintainers should:

- Provide clear requests for missing information.
- Avoid requesting unnecessary personal information.
- Explain major triage decisions where practical.
- Avoid making unsupported completion promises.
- Keep confidential security discussions private.
- Update documentation when reporting procedures materially change.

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
- Avoid making unsupported claims about completion.
- Protect confidential information.
- Avoid publishing security-sensitive material.
- Respect repository scope and maintainer decisions.

Before beginning substantial implementation work, contributors should seek maintainer confirmation to avoid duplicated effort or incompatible changes.

### 11.1 Related repository guidance

- [`CONTRIBUTING.md`](../../CONTRIBUTING.md)
- [`CODE_OF_CONDUCT.md`](../../CODE_OF_CONDUCT.md)
- [`SECURITY.md`](../../SECURITY.md)
- [`SUPPORT.md`](../../SUPPORT.md)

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
- [ ] The applicable academic session is identified where relevant.
- [ ] The proposed feature includes acceptance criteria where applicable.
- [ ] The request is within the scope of MedOrbits.
- [ ] External references are relevant and accessible.
- [ ] Security concerns are submitted through an appropriate private channel.

This checklist is guidance for reporters. It does not replace maintainer review.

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
- Request individualized admission guarantees or unsupported promises.
- Seek publication of unverified admission information as confirmed fact.
- Do not provide a reasonable basis for investigation.
- Request access to confidential records without authorization.
- Are submitted to the wrong repository.

A closure should include a brief explanation whenever practical.

Where a report contains sensitive information, maintainers should avoid repeating that information in public comments.

### 13.1 Handling personal or confidential information

If sensitive information is accidentally published:

1. Avoid quoting or reproducing it.
2. Restrict further disclosure where possible.
3. Follow the applicable repository and platform procedures.
4. Assess whether credential rotation or incident escalation is necessary.
5. Direct the reporter to an appropriate private channel.
6. Document the handling decision without exposing the information again.

Removing a public issue or comment does not guarantee that previously exposed information has been erased from all copies, notifications or logs.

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
    ├── security_vulnerability.yml
    ├── accessibility_issue.yml
    ├── admission_data_correction.yml
    ├── documentation.yml
    ├── integration_request.yml
    ├── performance_issue.yml
    └── question.yml
```

Every YAML template should be maintained independently and validated against GitHub’s supported Issue Forms syntax.

The README documents the workflow; it does not replace GitHub’s template configuration.

### 14.1 Template configuration responsibilities

| File | Responsibility |
|—|—|
| `README.md` | Documents governance and reporting procedures. |
| `config.yml` | Configures blank issues and additional contact links. |
| `bug_report.yml` | Collects software defect reports. |
| `feature_request.yml` | Collects product and technical proposals. |
| `security_report.yml` | Provides general security reporting guidance. |
| `security_vulnerability.yml` | Directs vulnerability reports to private disclosure. |
| `accessibility_issue.yml` | Collects accessibility problem reports. |
| `admission_data_correction.yml` | Collects admission data correction requests. |
| `documentation.yml` | Collects documentation improvement requests. |
| `integration_request.yml` | Collects integration proposals. |
| `performance_issue.yml` | Collects performance and scalability reports. |
| `question.yml` | Collects general questions. |

### 14.2 Issue Form implementation requirements

Each YAML form should:

- Use a supported GitHub Issue Forms structure.
- Have a descriptive `name`.
- Have a concise `description`.
- Use a unique and stable filename.
- Use unique field IDs within the form.
- Make required fields genuinely necessary.
- Avoid collecting sensitive information.
- Use meaningful dropdown options.
- Avoid excessively long forms.
- Include appropriate instructions and placeholders.
- Use valid labels where labels are configured.
- Avoid implying that a form submission is an approval.

### 14.3 Issue template configuration

The `config.yml` file may control:

- Whether blank issues are enabled.
- Additional contact links.
- Descriptions and destinations for external reporting channels.

Any configured external link must be verified before publication.

Security reporting links must not direct reporters to public channels for confidential vulnerability details.

—

## 15. Validation and Maintenance

Before merging changes to this directory, maintainers should verify:

- YAML syntax is valid.
- GitHub Issue Forms fields use supported properties.
- Template names and descriptions are clear.
- Field IDs are unique within each form.
- Required fields are appropriate.
- Dropdown options are meaningful.
- Labels exist in the repository or are intentionally managed.
- Contact links point to valid destinations.
- Security reporting remains private.
- No secrets or personal data are included.
- All documented templates actually exist.
- Links to repository policies resolve correctly.
- README instructions match the current template configuration.
- The template directory contains no obsolete or conflicting forms.

### 15.1 Recommended maintenance checks

| Check | Recommended timing |
|—|—|
| YAML validation | Every pull request |
| Template link validation | Every pull request |
| Security guidance review | Periodically and after security-policy changes |
| Admission-data guidance review | Each admission cycle |
| Template completeness review | Quarterly |
| Label consistency review | Quarterly |
| Documentation review | When templates change |
| Repository structure review | During major repository changes |

### 15.2 Validation requirements

A successful validation process should confirm both:

1. The YAML files are syntactically valid.
2. The forms conform to GitHub Issue Forms requirements.

Valid YAML alone does not guarantee that GitHub will accept every form field or configuration property.

### 15.3 Suggested local checks

From the repository root:

```bash
# Check that the directory exists.
test -d .github/ISSUE_TEMPLATE

# Check that the governance document exists.
test -s .github/ISSUE_TEMPLATE/README.md

# Check the documented template files.
for file in \
  config.yml \
  bug_report.yml \
  feature_request.yml \
  security_report.yml \
  security_vulnerability.yml \
  accessibility_issue.yml \
  admission_data_correction.yml \
  documentation.yml \
  integration_request.yml \
  performance_issue.yml \
  question.yml
do
  if [ -f “.github/ISSUE_TEMPLATE/$file” ]; then
    printf ‘FOUND   %s\n’ “$file”
  else
    printf ‘MISSING %s\n’ “$file”
  fi
done
```

The file-existence check is an inventory check, not proof of GitHub compatibility.

### 15.4 Formatting and documentation checks

```bash
npx prettier —check .github/ISSUE_TEMPLATE/README.md

npx markdownlint-cli2 .github/ISSUE_TEMPLATE/README.md

git diff —check — .github/ISSUE_TEMPLATE/README.md
```

Run YAML validation against the actual Issue Form files using the repository’s configured YAML validation tooling.

Do not silently skip a required template because its validation tool is unavailable.

—

## 16. Official References

### GitHub documentation

- [GitHub Issue Forms](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms)
- [GitHub Issue Templates](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests)
- [GitHub Labels](https://docs.github.com/en/issues/using-labels-and-milestones-to-track-work/managing-labels)
- [GitHub Security Advisories](https://docs.github.com/en/code-security/security-advisories)
- [GitHub Repository Security Settings](https://docs.github.com/en/code-security)

### Accessibility standards

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [W3C Web Accessibility Initiative](https://www.w3.org/WAI/)

### Admission and education authorities

- [National Medical Commission](https://www.nmc.org.in/)
- [National Testing Agency](https://nta.ac.in/)
- [Medical Counselling Committee](https://mcc.nic.in/)

Official admission notifications and applicable counselling-authority publications should take precedence over secondary information sources.

### 16.1 External reference handling

External references should be reviewed periodically.

A linked authority or documentation page may change its URL, content or applicability.

Maintainers should not assume that an external page remains current merely because the link resolves.

—

## 17. Final Governance Statement

The MedOrbits issue-reporting system exists to support a reliable, secure, accessible and maintainable platform.

Every issue should contribute to one or more of the following objectives:

- Technical correctness.
- Information accuracy.
- User safety and privacy.
- Accessibility and usability.
- Platform performance.
- Operational reliability.
- Maintainable software architecture.
- Transparent project governance.
- Responsible handling of admission information.
- Effective collaboration between maintainers and contributors.
- Reproducible investigation and validation.
- Appropriate security and privacy incident handling.

All issues remain subject to maintainer review, project scope, security requirements and applicable laws and policies.

The issue-reporting system must remain accessible, understandable and proportionate to the needs of users and contributors.

—

## DOCUMENT CONTROL

| Field | Value |
|—|—|
| Document | Issue Reporting & Governance |
| Document ID | `MO-GOV-ISSUE-001` |
| Location | `.github/ISSUE_TEMPLATE/README.md` |
| Version | `3.0.0` |
| Status | Maintained documentation — implementation verification required |
| Owner | MedOrbits Repository Maintainers |
| Classification | Public Repository Documentation |
| Effective date | Upon adoption |
| Last updated | 22 December 2026 |
| Review cycle | Annual and following material changes |
| Supersedes | Version 2.1.0 |

### Revision history

| Version | Date | Description |
|—|—|—|
| 2.1.0 | Previous version | Original issue reporting and governance documentation. |
| 3.0.0 | 2026-12-22 | Retained the original 17-section structure; expanded security disclosure, privacy, admission verification, template governance, triage, severity, issue lifecycle and validation requirements. |

### Approval register

| Approval role | Status | Reference |
|—|—|—|
| Repository maintainer | Pending review | <!— Approval reference —> |
| Engineering owner | Pending review | <!— Approval reference —> |
| Security reviewer, where required | Pending review | <!— Approval reference —> |

—

**Maintained by:** MedOrbits Repository Maintainers  
**Document:** Issue Reporting & Governance  
**Location:** `.github/ISSUE_TEMPLATE/README.md`  
**Version:** `3.0.0`

**MEDORBITS GLOBAL**

*Education · Admissions · Careers · Recruitment · Technology*

**END OF MEDORBITS ISSUE REPORTING & GOVERNANCE**
