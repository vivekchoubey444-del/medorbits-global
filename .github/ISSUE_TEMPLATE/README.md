MedOrbits — Issue Reporting & Governance

Directory: .github/ISSUE_TEMPLATE/
Project: MedOrbits Global
Repository: MedOrbits
Website: https://medorbits.in
Document ID: MO-GOV-ISSUE-001
Document Version: 4.0.0
Status: Maintained documentation — implementation verification required
Classification: Public Repository Documentation
Purpose: Standardized issue reporting, classification, security disclosure, triage, review, validation, resolution and governance.

⸻

1. Overview

MedOrbits maintains a structured GitHub Issue Reporting System to support communication between users, contributors, developers, maintainers and project administrators.

The system establishes consistent procedures for reporting defects, requesting enhancements, correcting admission information, identifying accessibility barriers, proposing integrations and raising operational concerns.

Its primary objectives are to:

* Improve issue quality and completeness.
* Standardize reporting and classification.
* Reduce duplicate and misclassified submissions.
* Support reproducible technical investigations.
* Protect confidential information and personal data.
* Maintain admission-information accuracy.
* Establish consistent triage and resolution procedures.
* Improve software reliability and maintainability.
* Support accessibility and inclusive development.
* Maintain an auditable record of decisions and changes.
* Establish appropriate security disclosure procedures.
* Improve collaboration between maintainers and contributors.

All submissions must be factual, relevant, respectful and actionable.

1.1 Governance principles

Principle	Requirement
Accuracy	Distinguish verified information from assumptions.
Reproducibility	Provide repeatable steps wherever applicable.
Security	Use approved private disclosure channels.
Privacy	Collect only information necessary for investigation.
Verification	Validate admission information against authoritative sources.
Accountability	Maintain traceable decisions and ownership.
Accessibility	Consider inclusive access and WCAG requirements.
Maintainability	Keep templates and policies consistent.
Transparency	Explain relevant decisions and status changes.
Proportionality	Request only information appropriate to the issue.
Integrity	Preserve evidence authenticity and traceability.
Reliability	Validate proposed fixes before closure.

1.2 Scope

This policy applies to:

* Repository source code and configuration.
* Website functionality and user experience.
* Backend services and APIs.
* Database architecture and operations.
* Educational and admission information.
* Course, college and university datasets.
* Documentation and developer experience.
* Accessibility and performance.
* Supported integrations and external services.
* CI/CD and automated workflows.
* Repository governance and maintenance.
* Security and privacy concerns.
* Testing, deployment and operational reliability.

Reports concerning unrelated third-party services may be redirected to the responsible provider.

1.3 Documentation versus implementation

This document establishes intended governance requirements.

It does not independently confirm that a particular GitHub feature, workflow, template, label, integration or security control is operational.

Implementation must be verified against the actual repository configuration.

The following distinctions apply:

Status	Meaning
Documented	Defined in this policy.
Configured	Present in repository settings or files.
Validated	Successfully checked using applicable validation procedures.
Operational	Confirmed to work in the intended environment.

No feature should be described as operational solely because its documentation exists.

1.4 Governance hierarchy

Where requirements conflict, apply the following order:

1. Applicable laws and regulatory requirements.
2. Official GitHub platform security and disclosure requirements.
3. MedOrbits security and privacy policies.
4. Repository contribution and conduct policies.
5. This issue-reporting governance document.
6. Individual issue-template instructions.

Security-sensitive matters must always follow the more restrictive applicable disclosure requirements.

⸻

2. Available Issue Templates

MedOrbits uses GitHub Issue Forms to standardize incoming reports.

Template	File	Purpose
Bug Report	bug_report.yml	Software defects and unexpected behaviour.
Feature Request	feature_request.yml	New functionality and improvements.
Security Report	security_report.yml	General security reporting instructions.
Security Vulnerability	security_vulnerability.yml	Directs reporters to private vulnerability disclosure.
Accessibility Issue	accessibility_issue.yml	Accessibility barriers and WCAG-related problems.
Admission Data Correction	admission_data_correction.yml	Incorrect or outdated admission information.
Documentation	documentation.yml	Documentation defects and missing guidance.
Integration Request	integration_request.yml	External services and integration proposals.
Performance Issue	performance_issue.yml	Performance and scalability concerns.
Question	question.yml	General technical and project-related questions.

Implementation requirement: Each listed YAML file must exist, pass syntax validation and conform to GitHub Issue Forms requirements.

2.1 Template selection

* Bug Report: Existing functionality is broken.
* Feature Request: New functionality or enhancement is required.
* Security Report: General security reporting instructions are needed.
* Security Vulnerability: Private vulnerability disclosure instructions are required.
* Accessibility Issue: An accessibility barrier exists.
* Admission Data Correction: Published admission information requires verification.
* Documentation: Written guidance is inaccurate or incomplete.
* Integration Request: An external integration is proposed.
* Performance Issue: Measurable performance degradation is observed.
* Question: General clarification is required.

2.2 Security-related template distinction

security_report.yml and security_vulnerability.yml are public Issue Form entry points, not private vulnerability reporting systems.

They must not collect sensitive vulnerability details.

Private vulnerability reporting must use GitHub’s dedicated security advisory functionality where enabled.

2.3 Blank issues

Blank issue creation is governed by:

.github/ISSUE_TEMPLATE/config.yml

The configuration should explicitly define whether blank issues are enabled.

If disabled, reporters should select an appropriate template.

If enabled, all security, privacy and reporting requirements continue to apply.

⸻

3. Before Creating an Issue

Reporters should:

1. Search existing open and closed issues.
2. Review relevant repository documentation.
3. Check for previously reported problems.
4. Select the correct template.
5. Write a descriptive title.
6. Explain the problem or proposed improvement.
7. Include relevant reproduction steps.
8. Provide sanitized evidence where appropriate.
9. Remove credentials and confidential information.
10. Confirm the report belongs to MedOrbits.
11. Identify the applicable software version or academic session.
12. Distinguish observed behaviour from assumptions.
13. Include authoritative references where factual verification is required.
14. Use private disclosure for security vulnerabilities.
15. Confirm that uploaded evidence is safe to publish.

3.1 Recommended title conventions

Prefix	Example
BUG:	BUG: Admission search returns incorrect results
FEATURE:	FEATURE: Add college comparison functionality
ACCESSIBILITY:	ACCESSIBILITY: Keyboard focus is not visible
DATA:	DATA: Incorrect MBBS fee information for 2026-27
DOCS:	DOCS: Update local development instructions
INTEGRATION:	INTEGRATION: Add supported payment gateway
PERFORMANCE:	PERFORMANCE: College listing page loads slowly
QUESTION:	QUESTION: How does admission verification work?

These prefixes are recommendations rather than mandatory GitHub syntax.

3.2 Title restrictions

Titles must not:

* Contain passwords, tokens or credentials.
* Reveal private applicant information.
* Expose confidential vulnerability details.
* Present unverified claims as established facts.
* Exaggerate impact without evidence.
* Contain harassment or discriminatory language.

For security reports, use a neutral title without exploit details or sensitive technical information.

⸻

4. Issue Reporting Standards

Every issue should meet the following standards.

4.1 Accuracy

Reporters should:

* Describe the actual observed problem.
* Distinguish facts from assumptions.
* Identify the affected component or service.
* Include exact error messages where relevant.
* Specify the expected and actual behaviour.
* Identify the affected environment.
* State whether the issue is reproducible.
* Avoid unsupported conclusions.

4.2 Reproducibility

Technical reports should include, where applicable:

* Steps to reproduce.
* Expected result.
* Actual result.
* Operating system.
* Browser and version.
* Runtime and framework versions.
* Application version or commit reference.
* Relevant sanitized logs.
* Frequency of occurrence.
* Testing conditions.
* Known workarounds.

Reports should contain sufficient information for another contributor to investigate independently.

4.3 Evidence requirements

Acceptable evidence may include:

* Screenshots.
* Screen recordings.
* Sanitized error logs.
* API response examples.
* Relevant source documentation.
* Performance measurements.
* Accessibility testing results.
* Official admission notifications.
* Database execution plans with sensitive information removed.
* CI/CD workflow results.
* Relevant test reports.

4.4 Evidence integrity

Evidence must:

* Be relevant to the reported issue.
* Be accurately described.
* Identify its source where appropriate.
* Avoid unnecessary personal information.
* Avoid exposing internal credentials.
* Distinguish original evidence from annotated material.
* Avoid misleading alteration or selective presentation.

4.5 Respectful communication

All participants must:

* Communicate professionally.
* Avoid harassment and discriminatory language.
* Respect maintainers and contributors.
* Keep discussions relevant.
* Provide constructive feedback.
* Follow the Code of Conduct.
* Respect reasonable information requests.
* Avoid unsupported demands for immediate resolution.

⸻

5. Security and Privacy Requirements

Security notice: Never publish sensitive vulnerability details in a public GitHub issue.

5.1 Restricted information

The following information must not be publicly disclosed:

* Passwords and authentication credentials.
* API keys and access tokens.
* Private keys and certificates.
* Session cookies.
* Database connection strings.
* Exploit payloads and weaponized proof-of-concept material.
* Private student and applicant information.
* Government identity documents.
* Medical records.
* Confidential admission or financial documents.
* Internal infrastructure secrets.
* Unredacted production logs.
* Sensitive security configurations.
* Information enabling unauthorized access.

5.2 Private vulnerability reporting

Use GitHub’s private vulnerability reporting facility when enabled:

Report a vulnerability privately

Official guidance:

* SECURITY.md
* GitHub Private Vulnerability Reporting

Repository maintainers must verify that private vulnerability reporting is enabled in repository security settings.

Availability limitation: The reporting URL may be unavailable if the feature is disabled or the reporter does not have the required access.

If unavailable, follow the alternative private contact instructions in SECURITY.md.

Never use a public issue as a workaround for confidential vulnerability disclosure.

5.3 Public security forms

Public security-related forms must not request:

* Exploit payloads.
* Credentials.
* Private keys.
* Sensitive proof-of-concept files.
* Detailed exploit reproduction instructions.
* Confidential target information.
* Production secrets.

They may provide disclosure instructions and a private reporting link.

5.4 Privacy principles

All issue reporting must follow:

1. Data minimization.
2. Purpose limitation.
3. Confidentiality.
4. Access restriction.
5. Secure evidence handling.
6. Appropriate retention.
7. Responsible disclosure.

Collect only information necessary to investigate the reported issue.

5.5 Security incident escalation

Reports involving active exploitation, credential compromise, unauthorized access or material data exposure must be escalated through the applicable incident-response procedure.

Maintainers should:

1. Avoid repeating sensitive information publicly.
2. Direct the reporter to private disclosure.
3. Restrict access to confidential evidence.
4. Assess whether credentials require rotation.
5. Evaluate potential data exposure.
6. Coordinate investigation and remediation privately.
7. Preserve appropriate incident records.
8. Follow applicable notification and disclosure obligations.

5.6 Public issue cleanup

If sensitive information is accidentally published:

* Stop further disclosure.
* Avoid quoting or reproducing the material.
* Follow applicable GitHub and repository procedures.
* Assess whether removal, redaction or credential rotation is required.
* Record the handling decision without exposing the information.

Removing an issue or comment does not guarantee that previously exposed information has been removed from notifications, copies, logs or other locations.

⸻

6. Admission Data Correction Policy

Admission information requires enhanced verification because inaccuracies can affect educational and financial decisions.

This policy covers:

* NEET UG and NEET PG.
* MBBS, BDS, BAMS, BHMS, BUMS and other courses.
* Colleges and universities.
* Seat matrices and counselling rounds.
* Tuition fees and additional charges.
* Eligibility requirements.
* Cutoffs and qualifying criteria.
* Reservation policies.
* Domicile requirements.
* Application deadlines.
* Counselling procedures.
* Scholarships and financial assistance.
* Admission documents.
* Application and registration procedures.

6.1 Authoritative sources

Prefer primary official sources:

1. National Medical Commission (NMC).
2. National Testing Agency (NTA).
3. Medical Counselling Committee (MCC).
4. Relevant state counselling authorities.
5. State government departments.
6. Official universities and colleges.
7. Official admission prospectuses and notifications.

Secondary websites may help identify discrepancies but must not replace authoritative verification.

6.2 Required correction information

Where applicable, include:

* Institution or authority.
* Course.
* Academic session.
* Applicable quota or category.
* Counselling round.
* Current published value.
* Proposed corrected value.
* Official source URL.
* Notification or publication date.
* Relevant document and page reference.
* Date of source access.
* Reason for correction.
* Any superseding notification.

6.3 Source hierarchy

When sources conflict, reviewers should evaluate:

1. Latest applicable official notification.
2. Official correction or clarification.
3. Applicable prospectus or counselling document.
4. Official institutional publication.
5. Secondary sources for supporting context.

The newest publication is not automatically controlling if it concerns a different course, session, quota or authority.

6.4 Verification workflow

Admission-data corrections must follow:

1. Initial issue review.
2. Source authenticity verification.
3. Academic-session validation.
4. Course and quota applicability review.
5. Comparison with existing published information.
6. Data consistency review.
7. Maintainer approval.
8. Auditable implementation.
9. Post-change verification.

Submitting a correction does not automatically authorize production data changes.

6.5 Publication restrictions

Unverified admission information must not be represented as confirmed.

Corrections must preserve:

* Source traceability.
* Academic-session applicability.
* Relevant publication dates.
* Approval history.
* Change history.
* Verification evidence.

6.6 Admission information disclaimer

An admission-data correction is a request for review, not an official admission decision.

MedOrbits issue review does not replace the instructions, notifications or decisions of the responsible examination, counselling, university or government authority.

⸻

7. Issue Labels and Classification

Labels help maintainers organize issues and identify the required work.

7.1 Recommended labels

Label	Meaning
bug	Confirmed or suspected software defect.
enhancement	Feature or functionality improvement.
security	Security-related report classification.
accessibility	Accessibility-related work.
admission-data	Admission dataset or factual information.
verification-required	Requires source verification.
documentation	Documentation-related work.
integration	External integration proposal.
performance	Performance-related work.
question	General question or clarification.
needs-triage	Awaiting initial maintainer review.
needs-information	Additional information is required.
duplicate	Already reported elsewhere.
invalid	Not actionable or outside repository scope.
wontfix	Reviewed but not planned for implementation.
good first issue	Suitable for a new contributor.
help wanted	Additional contributor assistance is welcome.

7.2 Label governance

Labels are organizational metadata.

They do not independently establish:

* Severity.
* Priority.
* Approval.
* Implementation status.
* Completion.
* Security validation.

The repository must contain applicable labels or intentionally manage them through configured workflows.

7.3 Label consistency

Maintainers should:

* Use consistent naming and capitalization.
* Avoid unnecessary duplicate labels.
* Remove obsolete labels where appropriate.
* Maintain meaningful descriptions.
* Avoid using priority labels as a substitute for severity assessment.
* Avoid publicly labeling sensitive vulnerability details.
* Ensure automated label assignment uses existing labels.

7.4 Label verification

Any workflow that automatically applies labels must verify that the target label exists.

Missing labels should produce a visible validation failure or warning according to the workflow’s defined policy.

⸻

8. Priority and Severity Guidelines

Priority and severity must be assessed separately.

8.1 Suggested priority levels

Priority	Description
P0 — Critical	Immediate risk to core service operation, security or data integrity.
P1 — High	Major functionality affected or significant user impact.
P2 — Medium	Important issue with a reasonable workaround.
P3 — Low	Minor defect or limited improvement.
P4 — Backlog	Optional enhancement or future consideration.

8.2 Suggested severity levels

Severity	Description
Critical	Severe security, integrity or availability impact.
High	Major functionality unavailable or materially incorrect.
Medium	Partial functionality affected.
Low	Minor inconvenience or cosmetic defect.
Informational	Question, suggestion or non-defect observation.

8.3 Assessment requirements

Maintainers determine final priority and severity after reviewing available evidence.

Assessments should consider:

* Impacted users and systems.
* Scope and reproducibility.
* Security implications.
* Data integrity and privacy.
* Availability and service continuity.
* Availability of a workaround.
* Operational dependencies.
* Applicable admission or academic-session deadlines.
* Potential legal or regulatory consequences.

8.4 Priority assignment

Priority is a planning decision.

Severity is an assessment of impact.

A high-severity issue does not automatically establish an implementation deadline, and a reporter’s proposed priority is not an implementation commitment.

8.5 Security severity

Security vulnerability severity must follow the applicable private security assessment process.

Public issue labels must not disclose restricted vulnerability information.

⸻

9. Issue Lifecycle

Issues should follow a consistent review and resolution process.

9.1 Lifecycle workflow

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
            +-—+-—+
            |         |
            v         v
          PASSED    FAILED
            |         |
            v         v
          CLOSED   REOPENED

9.2 Lifecycle definitions

State	Meaning
Submitted	A new issue has been created.
Initial Review	A maintainer checks completeness and relevance.
Triage	The issue is categorized and prioritized.
Needs Information	Additional evidence or clarification is required.
Accepted	The issue is considered valid and actionable.
Assigned / Planned	Ownership or implementation planning is established.
In Progress	Work has started.
Implemented	A proposed solution has been developed.
Validation	The solution is being tested or reviewed.
Closed	The issue is resolved or otherwise appropriately concluded.
Reopened	The reported problem persists or has returned.

These are governance workflow descriptions, not a claim that GitHub implements every state natively.

GitHub’s native open and closed issue states must be distinguished from internal project-board statuses and labels.

9.3 Closure categories

Issues may be closed as:

* Resolved.
* Duplicate.
* Invalid.
* Out of scope.
* Not planned.
* Superseded by another issue.
* Withdrawn by the reporter, where appropriate.

Maintainers should provide an explanation whenever practical.

9.4 Closure requirements

Where applicable, closure should identify:

* Reason for closure.
* Related pull request or commit.
* Validation evidence.
* Remaining limitations.
* Relevant alternative reporting channel.
* Any follow-up issue.

An issue must not be marked resolved solely because a proposed change was committed.

Appropriate validation is required.

9.5 Reopening requirements

An issue may be reopened when:

* The original defect remains reproducible.
* The proposed correction failed validation.
* A regression has reintroduced the problem.
* New evidence materially changes the original assessment.
* A supposedly completed correction is incomplete.

A new unrelated problem should normally receive a separate issue.

⸻

10. Maintainer Responsibilities

Maintainers are responsible for:

* Reviewing incoming issues.
* Applying appropriate labels.
* Identifying duplicate reports.
* Requesting missing information.
* Assessing severity and priority.
* Assigning ownership where appropriate.
* Protecting confidential information.
* Verifying admission-related evidence.
* Coordinating implementation and testing.
* Closing resolved or out-of-scope issues.
* Keeping discussions professional.
* Maintaining issue-template consistency.
* Reviewing governance documentation.
* Escalating security and privacy concerns.
* Maintaining accurate issue status information.
* Monitoring reporting-system reliability.

10.1 Triage expectations

Initial review should determine:

1. Whether the issue belongs to MedOrbits.
2. Whether the correct template was selected.
3. Whether sufficient information is available.
4. Whether sensitive information has been exposed.
5. Whether the report duplicates an existing issue.
6. Whether technical or factual verification is required.
7. Whether escalation or private handling is necessary.
8. Whether the reported impact justifies priority escalation.
9. Whether an external authority or service provider must be involved.
10. Whether the issue is suitable for community contribution.

10.2 Maintainer communication

Maintainers should:

* Provide clear requests for missing information.
* Avoid requesting unnecessary personal information.
* Explain significant triage decisions where practical.
* Avoid making unsupported completion promises.
* Keep confidential security discussions private.
* Update documentation when reporting procedures materially change.

10.3 Maintainer approval

Approval of an issue does not automatically approve:

* Production deployment.
* Database modification.
* External service integration.
* Admission-data publication.
* Security-policy changes.
* Changes to access controls.

These actions must follow their respective project governance and review procedures.

⸻

11. Contributor Responsibilities

Contributors should:

* Read repository contribution guidelines.
* Use the correct issue template.
* Avoid submitting duplicate reports.
* Provide accurate information.
* Follow project coding and testing standards.
* Link pull requests to relevant issues.
* Respect review feedback.
* Update discussions when relevant progress occurs.
* Avoid unsupported completion claims.
* Protect confidential information.
* Avoid publishing security-sensitive material.
* Respect repository scope and maintainer decisions.
* Follow applicable branch and commit policies.

11.1 Implementation coordination

Before beginning substantial implementation work, contributors should seek maintainer confirmation.

This helps prevent:

* Duplicate implementation.
* Conflicting architectural changes.
* Incompatible dependencies.
* Unnecessary scope expansion.
* Changes that violate repository standards.

11.2 Pull request relationship

Where applicable, pull requests should reference their associated issues.

Contributors should include:

* Implementation summary.
* Relevant issue reference.
* Files or components affected.
* Testing performed.
* Validation results.
* Known limitations.
* Migration or configuration requirements.

11.3 Related repository guidance

* CONTRIBUTING.md
* CODE_OF_CONDUCT.md
* SECURITY.md
* SUPPORT.md

The existence and availability of these files must be verified.

⸻

12. Issue Quality Checklist

Before submitting, verify the following:

* [ ]	The correct issue template has been selected.
* [ ]	The title clearly describes the issue.
* [ ]	The issue is not an existing duplicate.
* [ ]	The description is factual and understandable.
* [ ]	Relevant environment details are included.
* [ ]	Reproduction steps are included where applicable.
* [ ]	Evidence is relevant and sanitized.
* [ ]	No credentials or confidential information are exposed.
* [ ]	Admission claims include authoritative sources where applicable.
* [ ]	The applicable academic session is identified where relevant.
* [ ]	The proposed feature includes acceptance criteria where applicable.
* [ ]	The request is within the scope of MedOrbits.
* [ ]	External references are relevant and accessible.
* [ ]	Security concerns use an appropriate private channel.

This checklist is guidance for reporters and does not replace maintainer review.

12.1 Feature acceptance criteria

Feature requests should describe:

* The problem being addressed.
* Intended users.
* Expected functionality.
* Relevant user workflows.
* Dependencies and constraints.
* Expected outcome.
* Testable acceptance criteria.

Acceptance criteria should describe observable results rather than prescribing unnecessary implementation details.

12.2 Bug report quality

Bug reports should distinguish:

* Observed behaviour.
* Expected behaviour.
* Reproduction conditions.
* Environmental dependencies.
* Frequency.
* Potential impact.

A report should not be classified as a confirmed defect until sufficient investigation supports that conclusion.

⸻

13. Out-of-Scope Reports

Issues may be closed or redirected when they:

* Are unrelated to MedOrbits.
* Duplicate an existing issue.
* Contain spam or promotional content.
* Lack sufficient information after reasonable follow-up.
* Request prohibited or unlawful functionality.
* Expose sensitive information publicly.
* Are better handled through an external provider.
* Request individualized admission guarantees.
* Seek publication of unverified admission information as confirmed fact.
* Do not provide a reasonable basis for investigation.
* Request confidential records without authorization.
* Are submitted to the wrong repository.

A closure should include a brief explanation whenever practical.

13.1 Handling personal or confidential information

If sensitive information is accidentally published:

1. Avoid quoting or reproducing it.
2. Restrict further disclosure where possible.
3. Follow applicable repository and platform procedures.
4. Assess whether credential rotation or incident escalation is necessary.
5. Direct the reporter to an appropriate private channel.
6. Document the handling decision without exposing the information again.

Removing a public issue or comment does not guarantee that previously exposed information has been erased from all copies, notifications or logs.

13.2 Third-party responsibility

Issues concerning third-party platforms may be redirected to the responsible provider when the underlying problem is outside MedOrbits’ control.

MedOrbits may still investigate its own integration, configuration or application-level behaviour.

13.3 Abuse and misconduct

Harassment, threats, discriminatory content, malicious spam and repeated policy violations should be handled according to the repository Code of Conduct and applicable GitHub policies.

⸻

14. Recommended Repository Structure

The issue-template directory should follow this structure:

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

Every YAML template must be maintained independently and validated against GitHub’s supported Issue Forms syntax.

14.1 File responsibilities

File	Responsibility
README.md	Documents governance and reporting procedures.
config.yml	Configures blank issues and additional contact links.
bug_report.yml	Collects software defect reports.
feature_request.yml	Collects product and technical proposals.
security_report.yml	Provides general security reporting guidance.
security_vulnerability.yml	Directs vulnerability reporters to private disclosure.
accessibility_issue.yml	Collects accessibility problem reports.
admission_data_correction.yml	Collects admission-data correction requests.
documentation.yml	Collects documentation improvement requests.
integration_request.yml	Collects integration proposals.
performance_issue.yml	Collects performance and scalability reports.
question.yml	Collects general questions.

14.2 Issue Form implementation requirements

Each YAML form should:

* Use supported GitHub Issue Forms syntax.
* Have a descriptive name.
* Have a concise description.
* Use a unique and stable filename.
* Use unique field IDs within the form.
* Make required fields genuinely necessary.
* Avoid collecting sensitive information.
* Use meaningful dropdown options.
* Avoid excessively long forms.
* Include appropriate instructions and placeholders.
* Use valid labels where labels are configured.
* Avoid implying that submission represents approval.
* Include relevant privacy and security instructions.
* Provide appropriate validation constraints where supported.
* Avoid unnecessary mandatory personal information.

14.3 Configuration requirements

The config.yml file may control:

* Whether blank issues are enabled.
* Additional contact links.
* Descriptions for external reporting channels.
* Destinations for approved support channels.

Every configured external link must be verified before publication.

Security reporting links must not direct reporters to public channels for confidential vulnerability details.

14.4 Template naming and consistency

Template filenames should:

* Use lowercase characters.
* Use underscores between words where appropriate.
* End in .yml.
* Have stable names.
* Avoid unnecessary abbreviations.
* Remain consistent with the documented inventory.

Renaming an existing template requires updating its documentation and all references.

⸻

15. Validation and Maintenance

Changes to the issue-template directory must be validated before merging.

15.1 Validation requirements

Maintainers should verify:

* YAML syntax.
* GitHub Issue Forms compatibility.
* Template names and descriptions.
* Unique field IDs.
* Required field appropriateness.
* Dropdown option validity.
* Label existence.
* Contact link validity.
* Security disclosure instructions.
* Privacy and data-minimization requirements.
* Existence of all documented templates.
* Internal policy links.
* README and configuration consistency.
* Obsolete or conflicting forms.
* Markdown formatting.
* Repository policy consistency.

Valid YAML alone does not guarantee that GitHub accepts every Issue Form property.

15.2 Recommended maintenance schedule

Check	Recommended timing
YAML validation	Every pull request
Template inventory	Every pull request
Markdown validation	Every pull request
Internal link validation	Every pull request
Security guidance review	Periodically and after security-policy changes
Admission-data guidance review	Each admission cycle
Template completeness review	Quarterly
Label consistency review	Quarterly
Documentation review	When templates change
Repository structure review	During major repository changes
Governance approval review	Annually or following material changes

15.3 Local validation commands

Run the following commands from the repository root.

# Verify that the issue-template directory exists.
test -d .github/ISSUE_TEMPLATE
# Verify that the governance document exists.
test -s .github/ISSUE_TEMPLATE/README.md
# Verify the documented YAML template inventory.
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

15.4 Markdown validation

# Check Markdown formatting.
npx prettier —check .github/ISSUE_TEMPLATE/README.md
# Run Markdown linting.
npx markdownlint-cli2 .github/ISSUE_TEMPLATE/README.md
# Check whitespace errors.
git diff —check — .github/ISSUE_TEMPLATE/README.md

15.5 YAML validation

If the repository has PyYAML installed:

python - <<‘PY’
from pathlib import Path
import yaml
directory = Path(“.github/ISSUE_TEMPLATE”)
files = sorted(directory.glob(“*.yml”))
if not files:
    raise SystemExit(“ERROR: No YAML files found.”)
failed = False
for file in files:
    try:
        with file.open(encoding=“utf-8”) as stream:
            yaml.safe_load(stream)
        print(f”VALID   {file}”)
    except yaml.YAMLError as error:
        failed = True
        print(f”INVALID {file}: {error}”)
if failed:
    raise SystemExit(1)
PY

This validates YAML syntax only. It does not establish full GitHub Issue Forms compatibility.

15.6 GitHub compatibility validation

Maintainers should separately verify:

* Supported top-level properties.
* Supported field types.
* Required field configuration.
* Dropdown and textarea configuration.
* Field identifiers.
* Label assignment.
* Template rendering in GitHub.
* Blank issue configuration.
* Security reporting destinations.

15.7 Failure handling

Validation failures must not be silently ignored.

A required validation failure should block approval until:

1. The cause is identified.
2. The affected configuration is corrected.
3. Validation is rerun.
4. Successful results are recorded.

Warnings may be accepted only when their impact is understood and documented.

15.8 Continuous integration

The repository should consider an automated workflow to validate:

* Issue Form YAML syntax.
* Required template inventory.
* Markdown formatting.
* Internal documentation links.
* Template naming conventions.
* Duplicate field IDs.
* Required governance files.

Workflow implementation must remain consistent with the repository’s central testing and CI/CD architecture.

⸻

16. Official References

16.1 GitHub documentation

* GitHub Issue Forms
* GitHub Issue Templates
* GitHub Labels
* GitHub Security Advisories
* GitHub Repository Security Settings

16.2 Accessibility standards

* WCAG 2.2
* W3C Web Accessibility Initiative

16.3 Admission and education authorities

* National Medical Commission
* National Testing Agency
* Medical Counselling Committee

Official admission notifications and applicable counselling-authority publications should take precedence over secondary information sources.

16.4 Repository policies

* CONTRIBUTING.md
* CODE_OF_CONDUCT.md
* SECURITY.md
* SUPPORT.md

These references must be verified against the actual repository before the documentation is approved.

16.5 External reference handling

External references should be reviewed periodically.

A linked authority or documentation page may change its URL, content or applicability.

Maintainers must not assume that an external page remains current merely because the link resolves.

⸻

17. Final Governance Statement

The MedOrbits Issue Reporting System exists to support a reliable, secure, accessible and maintainable platform.

Every issue should contribute to one or more of the following objectives:

* Technical correctness.
* Information accuracy.
* User safety and privacy.
* Accessibility and usability.
* Platform performance.
* Operational reliability.
* Maintainable software architecture.
* Transparent project governance.
* Responsible handling of admission information.
* Effective collaboration between maintainers and contributors.
* Reproducible investigation and validation.
* Appropriate security and privacy incident handling.
* Consistent repository standards.
* Traceable implementation and review.

All issues remain subject to maintainer review, project scope, security requirements and applicable laws and policies.

Documentation does not independently authorize production changes, security exceptions or publication of unverified information.

The issue-reporting system must remain accessible, understandable, proportionate and consistent with the wider MedOrbits repository architecture.

⸻

DOCUMENT CONTROL

Field	Value
Document	Issue Reporting & Governance
Document ID	MO-GOV-ISSUE-001
Location	.github/ISSUE_TEMPLATE/README.md
Version	4.0.0
Status	Maintained documentation — implementation verification required
Owner	MedOrbits Repository Maintainers
Classification	Public Repository Documentation
Effective date	Upon approval and adoption
Last updated	28 December 2026
Review cycle	Annual and following material changes
Supersedes	Version 3.0.0

Revision history

Version	Date	Description
2.1.0	Previous version	Original issue reporting and governance documentation.
3.0.0	2026-12-22	Expanded security disclosure, privacy, admission verification, template governance, triage, severity, lifecycle and validation requirements.
4.0.0	2026-12-28	Strengthened governance hierarchy, implementation status controls, security incident escalation, privacy handling, admission-data verification, lifecycle definitions, label governance, contributor requirements, validation procedures and CI integration requirements.

Approval register

Approval role	Status	Reference
Repository Maintainer	Pending review	Not assigned
Engineering Owner	Pending review	Not assigned
Security Reviewer, where required	Pending review	Not assigned
Documentation Reviewer	Pending review	Not assigned

Change control

Changes to this document must:

1. Be submitted through an appropriate pull request.
2. Identify the reason for the modification.
3. Preserve the document ID.
4. Follow repository Markdown conventions.
5. Update the version and revision history.
6. Be reviewed by an authorized maintainer.
7. Pass applicable documentation validation.
8. Maintain consistency with the actual repository implementation.

Major policy changes require appropriate maintainer review before adoption.

⸻

Maintained by: MedOrbits Repository Maintainers
Document: Issue Reporting & Governance
Location: .github/ISSUE_TEMPLATE/README.md
Version: 4.0.0

MEDORBITS GLOBAL

Education · Admissions · Careers · Recruitment · Technology

END OF MEDORBITS ISSUE REPORTING & GOVERNANCE