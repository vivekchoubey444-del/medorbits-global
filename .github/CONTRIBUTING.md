MEDORBITS

CONTRIBUTOR HANDBOOK & DEVELOPMENT POLICY

Document ID: MO-ENG-CONTRIBUTING-001
Version: 3.0.0
Status: Active
Effective Date: 8 December 2026
Last Updated: 12 December 2026
Policy Owner: MedOrbits Engineering
Technical Authority: Authorized Repository Maintainers
Applies To: Developers, contributors, reviewers, testers, documentation authors, maintainers and project collaborators
Repository: https://github.com/vivekchoubey444-del/MedOrbits
Website: https://medorbits.in
Supersedes: Version 2.0.0

Copyright © 2026 MedOrbits. All rights reserved.

⸻

DOCUMENT CONTROL

Attribute	Details
Document classification	Engineering Standards and Contributor Governance
Document identifier	MO-ENG-CONTRIBUTING-001
Current version	3.0.0
Policy owner	MedOrbits Engineering
Enforcement authority	Authorized Maintainers
Review frequency	Annual or when materially required
Primary file	/CONTRIBUTING.md
Contribution method	Git and GitHub Pull Requests
Runtime baseline	Node.js 22 or later
Package manager	npm
Module system	ECMAScript Modules, where configured
Source control	Git

VERSION HISTORY

Version	Status	Description
1.0.0	Superseded	Initial contributor guidance
2.0.0	Superseded	Expanded development and engineering policy
3.0.0	Current	Strengthened engineering governance, security, testing and review standards

⸻

1. INTRODUCTION AND PURPOSE

Welcome to MedOrbits.

MedOrbits is a technology and guidance platform focused on education, admissions, career development, recruitment and related digital services.

This handbook establishes the engineering standards, contribution procedures, development requirements and governance expectations applicable to work submitted to the MedOrbits repository.

It provides a consistent framework for:

1. Software development.
2. Technical documentation.
3. Frontend and backend engineering.
4. Database design and data integrity.
5. Security and privacy.
6. Educational and admissions information management.
7. AI-assisted services and integrations.
8. Career and recruitment functionality.
9. Quality assurance and automated testing.
10. Infrastructure, CI/CD and deployment.
11. Community collaboration and technical review.

1.1 Engineering objectives

Every contribution should support one or more of the following objectives:

* Security and privacy by design.
* Maintainable software architecture.
* Reliable and testable functionality.
* Consistent engineering conventions.
* Accessible and responsive user experiences.
* Accurate and traceable educational information.
* Responsible use of AI and automation.
* Sustainable dependency management.
* Transparent development practices.
* Operational reliability.

1.2 Contribution philosophy

MedOrbits welcomes constructive contributions from individuals with different technical backgrounds and experience levels.

However, all contributions must meet the project’s applicable quality, security, licensing and governance requirements.

Submission of a contribution does not guarantee acceptance, approval, merging, release or deployment.

⸻

2. GOVERNING POLICIES AND DOCUMENT HIERARCHY

All contributors MUST comply with applicable repository policies.

Policy	Governing area
CODE_OF_CONDUCT.md	Community conduct and behavior
SECURITY.md	Vulnerability reporting and security
GOVERNANCE.md	Project governance and authority
LICENSE	Copyright and licensing
VERSION	Project version information, where maintained
CONTRIBUTING.md	Contribution and engineering requirements
SUPPORT.md	Support and assistance
.github/pull_request_template.md	Pull request submission requirements

Additional technical requirements may be established through:

* Architecture documentation.
* API specifications.
* Database migration procedures.
* CI/CD workflows.
* Deployment instructions.
* Repository configuration.
* Approved engineering decisions.

2.1 Policy interpretation

Contributors must not use informal instructions to bypass mandatory security, licensing, access-control or repository protection requirements.

Where documents overlap, they should be interpreted together.

Specialized policies govern their respective subject areas. For example, security vulnerability disclosure must follow SECURITY.md, while contribution acceptance follows the applicable review and governance process.

2.2 Repository configuration takes precedence for executable requirements

This handbook describes the intended development baseline.

The actual repository configuration determines which commands, scripts, dependencies, tools and services are available.

Contributors must inspect the relevant configuration before executing or documenting a development procedure.

⸻

3. CONTRIBUTION ELIGIBILITY AND RESPONSIBILITY

Anyone may propose a contribution through an accepted project channel, subject to applicable repository and platform rules.

Contributors are responsible for ensuring that submitted work is:

1. Original or appropriately licensed.
2. Relevant to the stated objective.
3. Technically accurate.
4. Properly tested to the extent claimed.
5. Secure by design.
6. Documented where necessary.
7. Free from unauthorized personal information.
8. Compatible with the supported environment.
9. Consistent with project architecture.
10. Submitted through the approved review process.

3.1 Contributor accountability

Contributors must:

* Provide accurate descriptions of their changes.
* Disclose known limitations.
* Report test failures honestly.
* Identify breaking changes.
* Avoid concealing security or operational risks.
* Respond professionally to review feedback.
* Correct material defects identified during review.
* Respect intellectual property and licensing requirements.

3.2 No guaranteed acceptance

Maintainers may accept, reject, defer or request modifications to any contribution based on technical suitability, security, project priorities, available resources and governance requirements.

⸻

4. APPROVED CONTRIBUTION AREAS

MedOrbits accepts contributions across the following areas.

4.1 Application engineering

* Frontend development.
* Backend services.
* REST APIs.
* Authentication and authorization.
* Database architecture.
* Application performance.
* Accessibility and usability.
* Error handling.
* Application reliability.
* Integration testing.

4.2 Education and admissions

* College and university information.
* Course catalogues.
* Admission procedures.
* Eligibility requirements.
* Fee structures.
* Scholarships.
* Entrance examinations.
* Academic documentation.
* Counselling resources.
* Application workflows.

Educational information must comply with the verification requirements in Section 12.

4.3 AI and intelligent services

* AI-assisted guidance.
* Search and retrieval.
* Recommendation systems.
* Model integration.
* Prompt and response validation.
* Automation.
* Data processing.
* Intelligent workflows.
* AI output evaluation.

4.4 Career and recruitment services

* Career guidance.
* Employment information.
* Recruitment workflows.
* Job assistance.
* Professional development.
* Career resources.
* Recruitment data integrations.
* Application tracking.

4.5 Engineering operations

* Automated testing.
* CI/CD.
* Infrastructure.
* Deployment.
* Security improvements.
* Dependency maintenance.
* Technical documentation.
* Localization.
* Accessibility.
* Repository governance.

4.6 Contribution exclusions

Contributions may be rejected when they:

* Introduce unauthorized access.
* Contain malicious or deceptive functionality.
* Violate applicable licenses.
* Expose private information.
* Introduce unsupported institutional or regulatory claims.
* Circumvent required review procedures.
* Materially conflict with approved project architecture without justification.

⸻

5. PRE-CONTRIBUTION PLANNING AND APPROVAL

Before implementing a change, contributors should perform an initial technical assessment.

5.1 Required preliminary checks

1. Search existing issues and pull requests.
2. Review the relevant project documentation.
3. Check whether equivalent functionality already exists.
4. Identify affected files, modules and services.
5. Understand existing architecture and conventions.
6. Identify external dependencies.
7. Evaluate security and privacy implications.
8. Consider compatibility and migration requirements.
9. Identify appropriate tests.
10. Determine whether maintainer feedback is required.

5.2 Changes requiring prior discussion

Substantial changes should be discussed before implementation.

Examples include:

* Major architectural modifications.
* Database restructuring.
* Authentication or authorization changes.
* New payment or financial integrations.
* New third-party services.
* Changes to sensitive student or applicant data.
* Major API contract changes.
* Changes to deployment infrastructure.
* Removal of established functionality.
* Changes to repository governance or security controls.

Use an existing issue or an approved discussion channel where available.

5.3 Avoid unnecessary implementation

Do not introduce duplicate functionality, unnecessary abstractions, redundant dependencies or architectural changes without a clear technical reason.

⸻

6. DEVELOPMENT ENVIRONMENT AND SUPPORTED BASELINE

6.1 Runtime requirements

The intended development baseline is:

Component	Requirement
Node.js	22.0.0 or later
npm	10.8.0 or later, subject to lockfile compatibility
Module system	ECMAScript Modules where configured
Source control	Git
Package manager	npm
Database	Follow the configured project database
Operating system	Compatible development environment

The authoritative requirements must be checked against:

* Root package.json.
* Any nested package.json.
* package-lock.json.
* .nvmrc, if present.
* .node-version, if present.
* CI workflow runtime configuration.
* Docker configuration.
* Deployment configuration.

A nested application may have additional runtime requirements.

6.2 Node.js version consistency

Contributors should use the supported Node.js baseline consistently across local development and CI.

Where applicable, runtime requirements should be declared in package.json using the engines field.

Example:

{
  “engines”: {
    “node”: “>=22.0.0”,
    “npm”: “>=10.8.0”
  }
}

This is an example declaration, not a replacement for the existing package manifest. Preserve existing package metadata and scripts when adding or updating the requirement.

6.3 Clone the repository

git clone https://github.com/vivekchoubey444-del/MedOrbits.git
cd MedOrbits

6.4 Verify installed tools

node —version
npm —version
git —version

Confirm that installed versions satisfy the requirements declared by the relevant project package.

6.5 Install dependencies

For a package containing a valid package-lock.json:

npm ci

Use npm ci for reproducible installation.

Do not delete or manually rewrite lockfiles merely to resolve dependency conflicts.

If the repository contains multiple independently managed npm packages, install dependencies in the appropriate package directory.

6.6 Environment configuration

Where environment variables are required:

1. Inspect .env.example or the applicable environment documentation.
2. Create a local development environment file.
3. Use development-only credentials.
4. Configure required local services.
5. Verify the required database and external integrations.
6. Keep secrets outside version control.

Never copy production credentials into local development configuration.

Never commit:

* .env files containing secrets.
* Database passwords.
* Private keys.
* API tokens.
* Session secrets.
* Production certificates.
* Confidential user records.

6.7 Start the application

Use scripts declared in the relevant package.json.

Example:

npm run dev

The command must exist in the package’s configured scripts before it is used.

Do not assume that optional services, database servers, development servers or test frameworks are installed or configured.

⸻

7. REPOSITORY STRUCTURE AND ARCHITECTURE GOVERNANCE

7.1 Architecture preservation

Contributors must respect the repository’s established directory structure and module boundaries.

Before creating a new directory or module:

* Inspect the existing architecture.
* Identify the responsible application layer.
* Check for existing reusable components.
* Follow naming conventions.
* Avoid duplicate service implementations.
* Document architectural changes.

7.2 Separation of responsibilities

Where the existing architecture supports it, maintain appropriate separation between:

* Presentation and interface logic.
* Request handling.
* Business logic.
* Data access.
* Validation.
* Configuration.
* Authentication and authorization.
* External service integrations.
* Background processing.
* Logging and monitoring.

Do not introduce unnecessary layers merely for architectural appearance.

7.3 Configuration management

Configuration should be:

* Centralized where practical.
* Environment-aware.
* Validated at startup where appropriate.
* Free of hardcoded production secrets.
* Documented.
* Compatible with the existing configuration architecture.

7.4 Module boundaries

New modules should have a clear purpose and responsibility.

Avoid:

* Circular dependencies.
* Excessive coupling.
* Unnecessary global state.
* Duplicate business rules.
* Uncontrolled cross-module imports.
* Hidden side effects.
* Unnecessary singleton state.

7.5 Architectural deviations

Significant deviations from the established architecture require a technical explanation and appropriate maintainer review.

⸻

8. BRANCH MANAGEMENT AND SOURCE CONTROL

All normal development work should take place on dedicated branches.

Direct commits to protected production or release branches are prohibited unless an authorized emergency procedure explicitly permits them.

8.1 Branch naming convention

Category	Prefix	Example
Feature	feature/	feature/college-search
Bug fix	fix/	fix/session-validation
Documentation	docs/	docs/api-reference
Refactoring	refactor/	refactor/auth-service
Security	security/	security/token-validation
Performance	perf/	perf/search-optimization
Testing	test/	test/admission-validation
Maintenance	chore/	chore/dependency-update
Release	release/	release/3.0.0
Hotfix	hotfix/	hotfix/critical-auth-fix

Use lowercase names and hyphen-separated descriptions.

Follow existing repository conventions if a different approved naming scheme is configured.

8.2 Create a development branch

git checkout main
git pull —ff-only origin main
git checkout -b feature/your-feature-name

If the repository uses another approved base branch, use that branch instead.

8.3 Branch discipline

Contributors MUST:

* Keep branches focused.
* Avoid unrelated modifications.
* Synchronize with the target branch appropriately.
* Resolve merge conflicts carefully.
* Avoid force-pushing to protected branches.
* Preserve release history.
* Avoid modifying another contributor’s branch without authorization.
* Review the complete diff before submitting a pull request.

8.4 Git safety

Before committing:

git status
git diff —check
git diff

Review staged changes as well:

git diff —cached

Never commit unreviewed generated files, secrets or temporary development artifacts.

⸻

9. ENGINEERING AND CODING STANDARDS

All contributions must follow existing project conventions.

9.1 General engineering standards

Contributors should:

1. Write readable and maintainable code.
2. Use meaningful names.
3. Prefer focused modules.
4. Avoid unnecessary dependencies.
5. Avoid duplicated business logic.
6. Validate untrusted input.
7. Handle errors explicitly.
8. Avoid hardcoded secrets.
9. Keep configuration environment-aware.
10. Preserve backward compatibility where required.
11. Document non-obvious behavior.
12. Avoid unrelated refactoring.
13. Consider failure conditions.
14. Avoid introducing undocumented side effects.

9.2 JavaScript and Node.js

Where JavaScript or Node.js is used:

* Follow the repository’s ESM configuration.
* Use const by default.
* Use let only when reassignment is required.
* Avoid unnecessary global state.
* Handle promises and asynchronous operations correctly.
* Validate external input.
* Use appropriate error handling.
* Avoid exposing internal stack traces to clients.
* Keep API response formats consistent.
* Prevent unhandled promise rejections.
* Avoid unsafe dynamic code execution.
* Use appropriate resource cleanup.
* Avoid blocking the event loop unnecessarily.

9.3 Frontend engineering

Frontend contributions should:

* Use semantic HTML.
* Maintain responsive layouts.
* Provide accessible form labels.
* Support keyboard navigation.
* Maintain sufficient text contrast.
* Provide loading and error states.
* Avoid unnecessary inline styles.
* Prevent unsafe rendering of untrusted content.
* Respect reduced-motion preferences.
* Test mobile and desktop layouts.
* Preserve navigation consistency.
* Avoid unintended layout overflow.

9.4 Backend engineering

Backend contributions should:

* Apply authentication and authorization where required.
* Validate request bodies, parameters and query strings.
* Use appropriate HTTP status codes.
* Apply rate limiting to sensitive endpoints.
* Avoid exposing internal system information.
* Use parameterized database queries.
* Separate business logic from request handling where supported.
* Apply consistent logging and error-handling conventions.
* Validate external service responses.
* Handle timeouts and service failures.
* Apply reasonable resource limits.
* Avoid trusting client-provided roles or permissions.

9.5 API engineering

API changes should consider:

* Consistent request and response structures.
* Input validation.
* Authentication requirements.
* Authorization requirements.
* Error response conventions.
* Pagination.
* Rate limiting.
* Versioning and compatibility.
* Idempotency where relevant.
* Documentation.
* Automated tests.

Do not expose sensitive internal data through API responses.

9.6 Code quality

Avoid:

* Unnecessary complexity.
* Dead code.
* Unused dependencies.
* Unhandled asynchronous operations.
* Hardcoded environment-specific values.
* Duplicate validation logic.
* Insecure defaults.
* Unnecessary broad exception handling.
* Silent failure behavior.
* Misleading comments.
* Test-only production shortcuts.

⸻

10. DATABASE ENGINEERING AND DATA INTEGRITY

Database changes require careful review because they can affect existing user data and production operations.

10.1 Mandatory principles

Contributors MUST:

1. Use version-controlled migrations where the project supports them.
2. Review schema compatibility.
3. Avoid unnecessary destructive operations.
4. Consider existing production data.
5. Document migration dependencies.
6. Test migrations in an appropriate non-production environment.
7. Provide rollback or recovery considerations.
8. Avoid committing production database dumps.
9. Preserve referential integrity.
10. Consider transaction boundaries.
11. Review indexes and constraints.
12. Protect sensitive stored information.

10.2 Migration requirements

A migration should document:

* Purpose.
* Affected tables or collections.
* Schema changes.
* Execution order.
* Data transformation requirements.
* Compatibility implications.
* Rollback or recovery approach.
* Operational risks.

10.3 Destructive changes

Changes involving table deletion, column removal, irreversible transformations or bulk data modification require explicit maintainer review before merging.

Where practical, prefer staged migrations that preserve compatibility between application versions.

10.4 Query safety

Contributors should:

* Use parameterized queries.
* Validate query inputs.
* Avoid unsafe dynamic SQL.
* Review transaction behavior.
* Consider concurrent updates.
* Avoid exposing sensitive query results.
* Use appropriate indexes.
* Consider query execution cost.

10.5 Database credentials

Never commit production database connection strings, passwords, private certificates or database backups containing personal information.

⸻

11. TESTING, QUALITY ASSURANCE AND VALIDATION

Testing is a required engineering responsibility.

The extent of testing must be appropriate to the risk and scope of the change.

11.1 Test categories

Where applicable, contributors should consider:

Test category	Objective
Unit tests	Verify isolated functions and components
Integration tests	Verify interactions between modules
API tests	Verify request and response behavior
Database tests	Verify queries, migrations and integrity
End-to-end tests	Verify complete user workflows
Regression tests	Detect unintended behavior changes
Security tests	Identify relevant security weaknesses
Accessibility tests	Verify accessible interaction
Performance tests	Evaluate resource usage and responsiveness

11.2 Common validation commands

Commands must be taken from the actual package configuration.

Examples:

npm test
npm run lint
npm run build

Do not assume these scripts exist.

Inspect the available scripts with:

npm run

11.3 Required testing considerations

Depending on the affected component, verify:

* Expected functionality.
* Invalid input.
* Missing required fields.
* Authentication and authorization.
* Error handling.
* Database behavior.
* API response correctness.
* Regression risks.
* Performance implications.
* Accessibility.
* Browser compatibility.
* External service failure behavior.

11.4 Test integrity

Contributors MUST NOT:

* Delete tests merely to make CI pass.
* Weaken assertions without justification.
* Disable mandatory security checks without authorization.
* Falsely report successful tests.
* Hide known failures.
* Use production user data in test fixtures without appropriate authorization and safeguards.

11.5 Failed and skipped checks

If a check cannot be executed, document:

* The unavailable check.
* The reason it was skipped.
* The potential impact.
* Any alternative validation performed.

A successful build does not establish that the software is secure or production-ready.

⸻

12. EDUCATIONAL DATA, ADMISSIONS AND CONTENT INTEGRITY

MedOrbits may publish or process educational, admissions, academic, institutional and career-related information.

Such information must be accurate, traceable and appropriately qualified.

12.1 Preferred sources

Contributors should prioritize:

1. Official government publications.
2. Official regulatory authority publications.
3. Official university and institutional notices.
4. Official counselling authority publications.
5. Official examination authority information.
6. Verified institutional documentation.

Secondary sources may be used as supporting references but should not replace authoritative sources where those sources are available.

12.2 Verification requirements

Educational and admissions information should:

* Identify the applicable academic year.
* Include source references.
* Record verification dates where practical.
* Distinguish confirmed information from estimates.
* Identify historical information.
* Be corrected when authoritative updates become available.
* Avoid unsupported conclusions.
* Preserve relevant context and qualifications.

12.3 Restricted claims

Do not publish unsupported claims regarding:

* Admission guarantees.
* Donor, trust or management quota availability.
* Institutional seat allocation.
* Reservation eligibility.
* Domicile requirements.
* Admission cutoffs.
* Counselling rules.
* Fee structures.
* Regulatory approvals.
* Scholarship eligibility.
* Recruitment or employment guarantees.
* Institutional partnerships.

Unverified information must not be presented as official or confirmed.

12.4 Data provenance

Where the repository’s data schema supports it, educational records should identify:

{
  “source_url”: “”,
  “source_name”: “”,
  “academic_year”: “”,
  “verified_at”: “”,
  “verification_status”: “”
}

This is an illustrative example, not a mandatory schema replacement.

Contributors must follow the actual data structure defined by the project.

12.5 Content corrections

Corrections should identify:

* The affected record.
* The incorrect information.
* The corrected information.
* The supporting source.
* The applicable academic year.
* The verification date.

Never fabricate official notices, admission letters, institutional approvals or regulatory endorsements.

⸻

13. AI, AUTOMATION AND EXTERNAL SERVICE INTEGRATIONS

AI-assisted features and external integrations must be developed with appropriate controls.

13.1 AI output reliability

Contributors should consider:

* Accuracy.
* Source attribution.
* Hallucination risk.
* Input validation.
* Output validation.
* Sensitive information exposure.
* Prompt injection.
* Unauthorized tool access.
* Model limitations.
* Human review for consequential outputs.

AI-generated information must not automatically be treated as authoritative admissions, legal, financial or institutional guidance.

13.2 AI service integration

New integrations should document:

* Service purpose.
* Provider and model requirements.
* Configuration requirements.
* Authentication method.
* Data transmitted.
* Expected output format.
* Timeout behavior.
* Failure handling.
* Cost and usage implications.
* Privacy and security implications.

13.3 External integrations

Integrations must:

* Use authorized credentials.
* Apply appropriate access restrictions.
* Validate external responses.
* Handle service unavailability.
* Avoid unnecessary personal-data transmission.
* Respect applicable service terms.
* Document dependencies.
* Avoid hardcoded production endpoints where configuration is required.

13.4 Automation safety

Automated operations must not perform destructive or sensitive actions without appropriate authorization and safeguards.

Examples include:

* Account modification.
* Document processing.
* Application status changes.
* Database updates.
* Payment-related actions.
* Recruitment decisions.
* Administrative permission changes.

⸻

14. COMMIT MESSAGE AND CHANGE MANAGEMENT STANDARD

Use descriptive and consistent commit messages.

14.1 Recommended format

type(scope): short description

Examples:

feat(admissions): add college search filters
fix(auth): correct session validation
docs(api): update endpoint reference
refactor(database): simplify query handling
test(admissions): add eligibility tests
chore(dependencies): update npm packages
security(api): strengthen request validation

14.2 Supported categories

Type	Purpose
feat	New functionality
fix	Bug correction
docs	Documentation
style	Formatting and styling
refactor	Code restructuring
perf	Performance improvement
test	Test changes
build	Build and dependency changes
ci	CI/CD changes
security	Security improvements
chore	Maintenance
revert	Reverting previous changes

14.3 Commit requirements

Commit messages should:

* Describe the actual change.
* Use an appropriate scope.
* Avoid misleading statements.
* Avoid vague terms such as update, changes or final.
* Identify security-sensitive changes where appropriate.

If the repository enforces a particular commit convention, that convention takes precedence.

⸻

15. PULL REQUEST SUBMISSION REQUIREMENTS

All ordinary contributions should be submitted through a pull request.

The repository’s configured contribution and emergency procedures determine any exceptions.

15.1 Pre-submission review

Before creating a pull request:

git status
git diff —check
git diff
git diff —cached

Confirm that:

* Only intended files are changed.
* Temporary files are removed.
* Debugging statements are removed.
* No secrets are included.
* Tests are updated.
* Documentation is updated where necessary.
* Database changes are reviewed.
* Security implications are documented.
* Relevant validation commands have been executed.

15.2 Pull request title

Use the project’s approved naming convention.

Example:

feat(admissions): introduce searchable college directory

15.3 Pull request description

Substantial pull requests should explain:

1. Purpose and summary.
2. Related issue or requirement.
3. Problem being addressed.
4. Implementation approach.
5. Files and modules affected.
6. Tests performed.
7. Security and data implications.
8. Screenshots or API examples, where relevant.
9. Known limitations.
10. Breaking changes.
11. Deployment and migration requirements.
12. Follow-up work.

15.4 Pull request template

Use the repository’s configured pull request template.

The author must accurately complete the relevant sections and must not claim that checks passed unless they were executed.

⸻

16. REVIEW, APPROVAL AND MERGE GOVERNANCE

Pull requests are subject to technical and policy review.

16.1 Review criteria

Reviews may assess:

* Functional correctness.
* Security.
* Architecture.
* Maintainability.
* Performance.
* Accessibility.
* Data integrity.
* Documentation.
* Dependency risk.
* Compatibility.
* Operational impact.

16.2 Required approval considerations

A pull request may be merged only when applicable repository requirements are satisfied.

These may include:

1. Required maintainer approval.
2. Code-owner approval, where configured.
3. Successful mandatory CI checks.
4. Resolution of blocking review comments.
5. Security validation, where required.
6. Database migration review, where required.
7. Compliance with repository protection rules.

16.3 Review independence

Where a reviewer has a material conflict of interest, the conflict should be disclosed and an alternative reviewer should be considered where practical.

16.4 Review decisions

A reviewer may:

* Approve.
* Request changes.
* Reject.
* Defer review.
* Request additional testing.
* Request additional security or architecture review.

16.5 Merge restrictions

Contributors must not bypass required approval, CI or branch protection controls.

GitHub repository settings and rulesets determine which requirements are technically enforced.

Approval does not independently authorize production deployment or data migration.

⸻

17. SECURITY AND RESPONSIBLE DISCLOSURE

Security is a mandatory engineering requirement.

17.1 Prohibited actions

Contributors MUST NOT:

* Commit credentials or private keys.
* Access systems without authorization.
* Test against production without permission.
* Introduce malicious code.
* Circumvent authentication controls.
* Expose confidential information.
* Conceal vulnerabilities.
* Bypass mandatory security workflows.
* Modify access controls without authorization.
* Use project infrastructure for unauthorized purposes.

17.2 Secure development requirements

Where applicable, contributors should consider:

* Authentication.
* Authorization.
* Input validation.
* Output encoding.
* SQL injection.
* Cross-site scripting.
* Cross-site request forgery.
* Server-side request forgery.
* File upload security.
* Session management.
* Rate limiting.
* Secret management.
* Dependency vulnerabilities.
* Logging and information disclosure.
* Privilege escalation.

17.3 Vulnerability disclosure

Suspected vulnerabilities MUST be reported privately using the procedure in SECURITY.md.

Do not publish exploitable vulnerability details through public issues or pull requests before authorized disclosure.

17.4 Security-sensitive changes

Changes to authentication, authorization, secrets management, file access, payment processing, deployment infrastructure or sensitive data handling require appropriate additional review.

⸻

18. DEPENDENCY AND THIRD-PARTY MANAGEMENT

Every dependency introduces security, licensing and maintenance considerations.

Before introducing a new dependency:

1. Verify that it is necessary.
2. Review maintenance activity.
3. Check licensing compatibility.
4. Review known vulnerabilities.
5. Consider performance and bundle-size impact.
6. Check runtime compatibility.
7. Consider existing alternatives.
8. Review transitive dependencies.
9. Document the purpose where appropriate.

18.1 Lockfile integrity

Lockfiles must be updated using the project’s package manager.

Do not manually edit dependency resolution entries to bypass conflicts.

18.2 Dependency updates

Dependency updates should be reviewed for:

* Breaking changes.
* Security advisories.
* Runtime compatibility.
* License changes.
* API changes.
* Build implications.
* Test coverage.

18.3 External services

External service integrations must document their purpose, required permissions, configuration, failure behavior and relevant privacy implications.

⸻

19. ACCESSIBILITY AND USER EXPERIENCE STANDARDS

Accessibility must be considered throughout development.

Contributors should:

* Use semantic page structure.
* Provide meaningful alternative text.
* Maintain keyboard accessibility.
* Label interactive controls.
* Provide understandable validation messages.
* Maintain adequate contrast.
* Avoid color-only status indicators.
* Support reduced-motion preferences.
* Ensure responsive layouts.
* Avoid obstructive interaction patterns.
* Consider screen-reader behavior.
* Preserve clear navigation.

Accessibility improvements should not introduce unnecessary visual or functional regressions.

⸻

20. DOCUMENTATION AND MAINTAINABILITY

Documentation is part of the implementation, not an optional afterthought.

20.1 Documentation requirements

Update relevant documentation when a change affects:

* Installation.
* Configuration.
* Runtime requirements.
* API behavior.
* Database schemas.
* Environment variables.
* Deployment.
* Security.
* User workflows.
* Architecture.
* Operational procedures.

20.2 Code comments

Comments should explain non-obvious behavior, constraints or decisions.

Avoid:

* Redundant comments.
* Outdated explanations.
* Misleading documentation.
* Unnecessary commented-out code.
* Undocumented configuration requirements.

20.3 Examples

Examples must be accurate, safe and consistent with the actual implementation.

Never include real credentials, confidential data or private production records in documentation.

⸻

21. LICENSING AND INTELLECTUAL PROPERTY

Contributors must have the right to submit their work.

By submitting a contribution, the contributor confirms that:

* The work was created by them or is authorized for contribution.
* Third-party material is appropriately identified.
* Applicable licenses are respected.
* Confidential or proprietary material is not submitted without authorization.
* The contribution is compatible with the repository’s licensing terms.

Do not submit unauthorized proprietary code, copyrighted datasets or confidential institutional material.

The actual repository LICENSE file governs the applicable licensing terms.

This handbook does not independently grant additional intellectual property rights.

⸻

22. MAINTAINER RESPONSIBILITIES AND TECHNICAL AUTHORITY

Maintainers are responsible for:

1. Reviewing submitted contributions.
2. Maintaining repository standards.
3. Managing issues and pull requests.
4. Enforcing applicable project policies.
5. Protecting project infrastructure.
6. Reviewing security-sensitive changes.
7. Maintaining technical documentation.
8. Reviewing educational information where appropriate.
9. Communicating review decisions professionally.
10. Maintaining appropriate repository access controls.

Maintainers may request revisions, reject contributions, close pull requests or revert changes that violate project requirements.

22.1 Limits of authority

Maintainer privileges must be exercised for legitimate project purposes.

Maintainers must not:

* Retaliate against contributors.
* Conceal material security risks.
* Falsify review outcomes.
* Bypass required security procedures.
* Misuse access privileges.
* Suppress legitimate technical criticism.

Maintainer decisions remain subject to CODE_OF_CONDUCT.md and applicable project governance requirements.

⸻

23. SUPPORT, COMMUNICATION AND ISSUE MANAGEMENT

Before requesting assistance, contributors should:

1. Review relevant documentation.
2. Search existing issues.
3. Check whether the problem is reproducible.
4. Prepare sanitized error messages.
5. Identify the affected module or feature.
6. Include relevant environment information.
7. Explain what has already been tested.

23.1 Public communication

Do not share credentials, private records or confidential information in public issues, discussions or pull requests.

23.2 Issue quality

Bug reports should preferably include:

* Expected behavior.
* Actual behavior.
* Reproduction steps.
* Relevant logs.
* Environment information.
* Impact.
* Supporting screenshots, where appropriate.

Screenshots and logs must be sanitized.

23.3 Security issues

Security issues must follow the private reporting procedure in SECURITY.md.

Official repository:

https://github.com/vivekchoubey444-del/MedOrbits

Official website:

https://medorbits.in

⸻

24. RELEASE, DEPLOYMENT AND POST-MERGE RESPONSIBILITIES

Merging a pull request and deploying a change are separate operations.

24.1 Release readiness

Before a release, relevant changes should be reviewed for:

* Functional correctness.
* Compatibility.
* Security.
* Dependency status.
* Database migrations.
* Configuration changes.
* Documentation.
* Rollback readiness.
* Required release notes.

24.2 Deployment authorization

Contributors must not independently deploy to production unless they have the required authorization under the project’s deployment procedures.

24.3 Post-deployment verification

Where applicable, deployment owners should verify:

* Application health.
* API availability.
* Database connectivity.
* Migration success.
* Critical user workflows.
* Error rates.
* Logging and monitoring.
* Security-sensitive functionality.

24.4 Rollback

Changes with material operational impact should have an appropriate rollback or recovery strategy.

Database rollback must consider data integrity and whether a migration is reversible.

⸻

25. CONTRIBUTOR ETHICS AND COMMUNITY STANDARDS

Technical competence does not replace professional responsibility.

All contributors MUST comply with CODE_OF_CONDUCT.md.

Participants are expected to:

* Communicate respectfully.
* Provide accurate technical information.
* Respect other contributors.
* Avoid harassment and intimidation.
* Protect confidential information.
* Disclose conflicts of interest.
* Accept reasonable review feedback.
* Avoid retaliation.
* Respect intellectual property.
* Cooperate with legitimate governance processes.

Technical disagreement is acceptable. Personal hostility and deliberate disruption are not.

⸻

26. CONTRIBUTOR SUBMISSION CHECKLIST

Before submitting a pull request, review the following checklist.

Planning

* [ ]	Existing issues and pull requests reviewed.
* [ ]	Relevant documentation reviewed.
* [ ]	Scope and implementation approach identified.
* [ ]	Material architectural changes discussed where appropriate.

Development

* [ ]	Changes follow project architecture.
* [ ]	Naming conventions are consistent.
* [ ]	Unnecessary dependencies avoided.
* [ ]	Input validation implemented where required.
* [ ]	Error handling considered.
* [ ]	No unauthorized secrets or personal data included.

Testing

* [ ]	Relevant tests added or updated.
* [ ]	Applicable tests executed.
* [ ]	Linting checked where configured.
* [ ]	Build checked where configured.
* [ ]	Failed or skipped checks documented.
* [ ]	Known limitations disclosed.

Security and privacy

* [ ]	Authentication and authorization considered.
* [ ]	Sensitive information protected.
* [ ]	Dependencies reviewed where applicable.
* [ ]	Security implications documented.
* [ ]	Vulnerabilities reported privately.

Documentation

* [ ]	Relevant documentation updated.
* [ ]	Configuration requirements documented.
* [ ]	API documentation updated where required.
* [ ]	Migration instructions added where required.
* [ ]	Examples are accurate and safe.

Submission

* [ ]	Branch naming convention followed.
* [ ]	Commit messages are descriptive.
* [ ]	Pull request template completed.
* [ ]	Related issues referenced.
* [ ]	Breaking changes identified.
* [ ]	Deployment impact documented.
* [ ]	Final diff reviewed.

⸻

27. ENFORCEMENT AND NON-COMPLIANCE

Contributions that fail to meet applicable requirements may be:

* Returned for revision.
* Deferred pending additional evidence.
* Rejected.
* Closed.
* Reverted after acceptance.
* Restricted pending security review.

Serious misconduct or deliberate security violations may result in additional action under:

* CODE_OF_CONDUCT.md
* SECURITY.md
* GOVERNANCE.md
* Applicable repository access procedures.

Enforcement must be proportionate and consistent with the applicable policies.

⸻

28. POLICY ADMINISTRATION AND AMENDMENTS

Policy Owner: MedOrbits Engineering
Document ID: MO-ENG-CONTRIBUTING-001
Current Version: 3.0.0

This handbook may be reviewed and amended to reflect:

* Changes in project architecture.
* New engineering standards.
* Runtime and dependency changes.
* Security requirements.
* Database and infrastructure changes.
* Changes in repository governance.
* Applicable legal or platform requirements.

Material amendments should be submitted through the repository’s normal change-management process.

The latest approved version published in the official repository supersedes earlier versions.

Unmerged changes and unofficial copies do not supersede the approved document.

⸻

29. IMPORTANT IMPLEMENTATION NOTES

This handbook establishes intended contributor requirements. It does not independently configure:

* Node.js runtime enforcement.
* GitHub branch protection.
* Required pull request approvals.
* Code-owner reviews.
* CI/CD workflows.
* Secret scanning.
* Dependency scanning.
* Database access controls.
* Production deployment permissions.

Those controls must be implemented separately in the relevant package manifests, GitHub repository settings, workflows and infrastructure.

Contributors should not assume that a documented control is technically enforced until its actual configuration has been verified.

⸻

30. FINAL CONTRIBUTOR DECLARATION

Every contribution should improve the reliability, security, accessibility, maintainability or usefulness of MedOrbits.

Contributors are expected to work with:

* Technical discipline.
* Professional integrity.
* Security awareness.
* Respect for users and community members.
* Accountability for submitted work.
* Commitment to accurate information.
* Responsible engineering practices.

By submitting a contribution, the contributor acknowledges that the work is subject to applicable repository policies, technical review and approval requirements.

Thank you for contributing to MedOrbits.

⸻

MEDORBITS ENGINEERING

Education · Admissions · Careers · Recruitment · Technology

Engineering responsibly. Building reliably. Contributing transparently.

Document ID: MO-ENG-CONTRIBUTING-001
Version: 3.0.0
Status: Active
Copyright © 2026 MedOrbits. All rights reserved.