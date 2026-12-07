MEDORBITS

CONTRIBUTOR HANDBOOK & DEVELOPMENT POLICY

Document ID: MO-ENG-CONTRIBUTING-001
Version: 2.0.0
Status: Active
Effective Date: 8 December 2026
Policy Owner: MedOrbits Engineering
Repository: https://github.com/vivekchoubey444-del/MedOrbits
Website: https://medorbits.in

Copyright © 2026 MedOrbits. All rights reserved.

⸻

1. INTRODUCTION

Thank you for your interest in contributing to MedOrbits.

MedOrbits is a technology and guidance platform focused on education, admissions, career development, recruitment and related digital services.

This handbook establishes the standards, procedures and technical requirements governing contributions to the MedOrbits repository.

It applies to all contributors, including developers, reviewers, documentation authors, testers and other project collaborators.

Our objective is to maintain a codebase that is:

* Secure and maintainable.
* Technically consistent.
* Reliable and testable.
* Accessible and responsive.
* Accurate in its educational content.
* Transparent in its development practices.
* Sustainable as the project evolves.

Contributions are welcome when they align with the project’s objectives and comply with its applicable policies.

2. GOVERNING POLICIES

All contributors MUST comply with the following repository policies:

Policy	Document
Community behavior	CODE_OF_CONDUCT.md
Security reporting	SECURITY.md
Project governance	GOVERNANCE.md
Project licensing	LICENSE
Version management	VERSION

Where applicable, these policies take precedence over informal contribution instructions.

Contributors must not bypass mandatory security controls, repository protection rules or authorized review procedures.

3. CONTRIBUTION ELIGIBILITY AND RESPONSIBILITY

Contributors are responsible for ensuring that submitted work is:

1. Original or appropriately licensed.
2. Relevant to the proposed change.
3. Technically accurate.
4. Properly tested.
5. Secure by design.
6. Documented where necessary.
7. Free from unauthorized personal or confidential information.
8. Compatible with the project’s supported environment.

Submitting a contribution does not guarantee acceptance, approval, merging or deployment.

4. CONTRIBUTION AREAS

MedOrbits accepts contributions across several project domains.

4.1 Application engineering

* Frontend development and responsive interfaces.
* Backend services and REST APIs.
* Authentication and authorization.
* Database architecture and migrations.
* Application performance.
* Accessibility and usability.
* Error handling and application reliability.

4.2 Education and admissions

* College and university information.
* Course catalogues.
* Admission procedures.
* Eligibility requirements.
* Fee structures.
* Scholarships and entrance examinations.
* Academic documentation.
* Counselling and application resources.

4.3 AI and intelligent services

* AI-assisted guidance functionality.
* Data processing and retrieval.
* Search and recommendation services.
* Model integration.
* Prompt and response validation.
* Automation and intelligent workflows.

4.4 Career and recruitment services

* Career guidance resources.
* Employment information.
* Recruitment workflows.
* Job assistance functionality.
* Professional development resources.
* Career-related data and integrations.

4.5 Engineering operations

* Testing and quality assurance.
* CI/CD automation.
* Infrastructure and deployment.
* Security improvements.
* Dependency maintenance.
* Technical documentation.
* Localization and accessibility.

5. PRE-CONTRIBUTION REVIEW

Before implementing a change:

1. Search existing issues and pull requests.
2. Check whether the functionality already exists.
3. Review the relevant project documentation.
4. Identify affected modules and dependencies.
5. Determine whether the change introduces security or data risks.
6. Open an issue or discussion for substantial changes.
7. Obtain maintainer feedback when approval is required.

Major architectural modifications, database restructuring, authentication changes and external service integrations should be discussed before implementation.

Avoid duplicating existing functionality or introducing changes that conflict with the approved project architecture.

6. DEVELOPMENT ENVIRONMENT

6.1 Supported baseline

The project’s intended runtime baseline is:

Component	Requirement
Node.js	22.0.0 or later
npm	10.8.0 or later
Module system	ECMAScript Modules
Source control	Git
Package manager	npm
Database	Follow the configured project database
Operating environment	Compatible development environment

The authoritative requirements are those defined by the current repository configuration, particularly package.json, lockfiles and deployment configuration.

Do not assume that an optional service or development command exists unless it is configured in the repository.

6.2 Clone the repository

git clone https://github.com/vivekchoubey444-del/MedOrbits.git
cd MedOrbits

6.3 Verify the runtime

node —version
npm —version
git —version

Confirm that the installed versions satisfy the project’s requirements.

6.4 Install dependencies

npm ci

Use npm ci when a valid package-lock.json is present.

Do not manually modify the lockfile to resolve dependency conflicts.

6.5 Environment configuration

If environment variables are required:

1. Review .env.example.
2. Create a local .env file.
3. Configure development-only credentials.
4. Verify required services and database settings.
5. Keep secrets outside version control.

Never commit production credentials, private keys, access tokens or real user records.

6.6 Start the application

Use the scripts declared in package.json.

For example:

npm run dev

The actual command must exist in the repository before it is used.

7. BRANCH MANAGEMENT

All changes should be developed on dedicated branches.

Do not commit directly to protected production branches.

7.1 Branch naming convention

Category	Prefix	Example
Feature	feature/	feature/college-search
Bug fix	fix/	fix/session-validation
Documentation	docs/	docs/api-reference
Refactoring	refactor/	refactor/auth-service
Security	security/	security/token-validation
Performance	perf/	perf/search-optimization
Testing	test/	test/admission-validation
Maintenance	chore/	chore/dependency-update

Use lowercase names and hyphen-separated descriptions.

7.2 Create a development branch

git checkout main
git pull —ff-only origin main
git checkout -b feature/your-feature-name

If the repository uses a different approved base branch, follow its branch protection and contribution instructions.

7.3 Branch discipline

* Keep branches focused on one logical change.
* Avoid unrelated modifications.
* Synchronize with the target branch before submitting.
* Resolve conflicts carefully.
* Do not force-push to protected branches.
* Do not rewrite published release history.

8. ENGINEERING AND CODING STANDARDS

All contributions must follow the existing project architecture and established conventions.

8.1 General engineering requirements

* Write readable and maintainable code.
* Use meaningful names.
* Prefer small, focused modules.
* Avoid unnecessary dependencies.
* Avoid duplicated business logic.
* Validate untrusted input.
* Handle errors explicitly.
* Avoid hardcoded secrets.
* Keep configuration environment-aware.
* Preserve backward compatibility where required.
* Document non-obvious behavior.
* Avoid unrelated refactoring.

8.2 JavaScript and Node.js

* Follow the repository’s ESM configuration.
* Use const by default.
* Use let only when reassignment is required.
* Avoid unnecessary global state.
* Handle promises and asynchronous operations correctly.
* Validate external input.
* Use appropriate error handling.
* Avoid exposing internal stack traces to clients.
* Keep API response formats consistent.
* Do not introduce unhandled promise rejections.

8.3 Frontend engineering

* Use semantic HTML.
* Maintain responsive layouts.
* Provide accessible form labels.
* Support keyboard navigation.
* Maintain sufficient color contrast.
* Provide meaningful error and loading states.
* Avoid unnecessary inline styles.
* Prevent unsafe rendering of untrusted content.
* Respect reduced-motion preferences.
* Test mobile and desktop layouts.

8.4 Backend engineering

* Apply authentication and authorization where required.
* Validate request bodies, parameters and query strings.
* Use appropriate HTTP status codes.
* Apply rate limiting to sensitive endpoints.
* Avoid exposing internal system information.
* Use parameterized database queries.
* Separate business logic from request handling where the architecture supports it.
* Apply consistent logging and error-handling conventions.

8.5 Database engineering

Database modifications require particular care.

Contributors MUST:

1. Use version-controlled migrations.
2. Review schema compatibility.
3. Avoid unnecessary destructive operations.
4. Consider existing production data.
5. Document migration dependencies.
6. Test migrations against a development database.
7. Provide rollback or recovery considerations.
8. Avoid committing production database dumps.

Database changes that may cause data loss require explicit maintainer review before merging.

9. EDUCATIONAL DATA INTEGRITY

Educational and admissions information must be accurate, traceable and appropriately qualified.

Contributors publishing institutional, academic or admissions data MUST:

* Prefer official government and regulatory sources.
* Use official university and institutional publications where available.
* Record the applicable academic year.
* Provide source references.
* Record the verification date.
* Distinguish confirmed information from estimates.
* Identify historical data as historical.
* Correct outdated information when authoritative updates become available.

9.1 Restricted claims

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
* Employment guarantees.

Unverified information must not be presented as official or confirmed.

9.2 Source and verification record

Where practical, educational data should include:

source_url
source_name
academic_year
verified_at
verification_status

Use the actual data schema defined by the repository. Do not introduce incompatible fields without review.

Never fabricate official notices, institutional approvals, admission letters or regulatory endorsements.

10. COMMIT MESSAGE STANDARD

Use descriptive commit messages.

Recommended format:

type(scope): short description

Examples:

feat(admissions): add college search filters
fix(auth): correct session validation
docs(api): update endpoint reference
refactor(database): simplify query handling
test(admissions): add eligibility tests
chore(dependencies): update npm packages
security(api): strengthen request validation

10.1 Supported commit categories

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

Avoid vague messages such as update, changes, final, or fixed.

11. TESTING AND QUALITY ASSURANCE

Contributors must test changes before submitting them.

Use the scripts actually configured in package.json.

Common examples:

npm test
npm run lint
npm run build

Do not assume these commands are available without checking the project scripts.

11.1 Required testing considerations

Depending on the affected component, verify:

* Expected functionality.
* Invalid and missing input.
* Error handling.
* Authentication and authorization.
* Database behavior.
* API response correctness.
* Regression risks.
* Performance implications.
* Accessibility.
* Browser compatibility.

11.2 API validation

For API changes, consider:

* Valid requests.
* Invalid payloads.
* Missing required fields.
* Unauthorized requests.
* Forbidden requests.
* Missing resources.
* Duplicate submissions.
* Rate-limit responses.
* Unexpected internal errors.

11.3 Frontend validation

For interface changes, consider:

* Desktop and mobile rendering.
* Navigation and interaction.
* Form validation.
* Loading states.
* Error states.
* Keyboard accessibility.
* Browser console errors.
* Responsive behavior.

11.4 Test integrity

* Do not delete tests merely to make CI pass.
* Do not weaken assertions without justification.
* Do not skip security checks to obtain a successful build.
* Do not claim tests passed unless they were executed.
* Document tests that could not be performed.

12. PULL REQUEST REQUIREMENTS

All changes must be submitted through a pull request unless an authorized repository procedure explicitly provides otherwise.

12.1 Before submission

Review the complete change set.

git status
git diff —check
git diff

Confirm that:

* Only intended files are changed.
* Temporary files are removed.
* Debugging statements are removed.
* No secrets are included.
* Tests and documentation are updated.
* Database changes are reviewed.
* Relevant validation commands have been executed.

12.2 Pull request title

Use the commit-message convention.

Example:

feat(admissions): introduce searchable college directory

12.3 Pull request description

Every substantial pull request should explain:

1. Purpose and summary.
2. Related issue or requirement.
3. Problem being addressed.
4. Implementation approach.
5. Files or modules affected.
6. Tests performed.
7. Security and data implications.
8. Screenshots or API examples, where relevant.
9. Known limitations.
10. Follow-up work, if any.

12.4 Pull request checklist

* [ ]	The change addresses the stated requirement.
* [ ]	The implementation follows the project architecture.
* [ ]	No unrelated changes are included.
* [ ]	Relevant tests are added or updated.
* [ ]	Applicable checks have been executed.
* [ ]	Documentation is updated where necessary.
* [ ]	No secrets or private information are included.
* [ ]	Database migrations have been considered.
* [ ]	Security implications have been reviewed.
* [ ]	UI changes have been checked on supported screen sizes.
* [ ]	Educational claims have reliable supporting sources.
* [ ]	Known limitations are documented.

13. REVIEW AND MERGE GOVERNANCE

Pull requests are subject to technical and policy review.

Reviews may assess:

* Correctness.
* Security.
* Architecture.
* Maintainability.
* Performance.
* Accessibility.
* Data integrity.
* Documentation.
* Dependency risk.
* Compatibility.

A pull request may be merged only when applicable repository requirements are satisfied.

These may include:

1. Required code-owner approval.
2. Successful mandatory CI checks.
3. Resolution of blocking review comments.
4. Required security validation.
5. Appropriate database migration review.
6. Compliance with repository policies.

GitHub branch protection and repository rulesets determine which requirements are technically enforced.

Approval does not authorize deployment or publication unless the relevant deployment procedure also permits it.

14. SECURITY AND RESPONSIBLE DISCLOSURE

Security is a mandatory engineering requirement.

Never commit:

* API keys.
* Database passwords.
* Private keys.
* Authentication tokens.
* Session secrets.
* Production environment files.
* Confidential user records.
* Private documents.

Contributors MUST NOT:

* Access systems without authorization.
* Test against production without permission.
* Introduce malicious code.
* Circumvent authentication controls.
* Expose private information.
* Conceal vulnerabilities.
* Bypass mandatory security workflows.

Report suspected vulnerabilities privately through the procedure documented in SECURITY.md.

Do not publish exploitable vulnerability details through public issues or pull requests before authorized disclosure.

15. DEPENDENCY AND THIRD-PARTY MANAGEMENT

Every new dependency introduces maintenance, security and licensing considerations.

Before adding one:

* Verify that it is necessary.
* Review maintenance activity.
* Check licensing compatibility.
* Review known vulnerabilities.
* Consider performance and bundle-size impact.
* Check runtime compatibility.
* Avoid unnecessary duplicate libraries.

For external services, document their purpose, required configuration, permissions, failure behavior and relevant privacy implications.

Lockfile changes must be generated and reviewed using the project’s package manager.

16. ACCESSIBILITY AND USER EXPERIENCE

Accessibility must be considered during implementation, not postponed until release.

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

17. LICENSING AND INTELLECTUAL PROPERTY

Contributors must have the legal right to submit their work.

By submitting a contribution, you confirm that:

* You created the work or have authorization to contribute it.
* Third-party material is appropriately identified.
* Applicable licenses are respected.
* No confidential or proprietary material is submitted without authorization.
* The contribution is compatible with the repository’s licensing terms.

Do not submit unauthorized proprietary code, copyrighted datasets or confidential material.

The repository’s actual LICENSE file governs applicable licensing terms. This handbook does not independently grant additional intellectual property rights.

18. MAINTAINER RESPONSIBILITIES

Maintainers are responsible for:

* Reviewing submitted contributions.
* Maintaining repository standards.
* Managing issues and pull requests.
* Enforcing repository policies.
* Protecting project infrastructure.
* Reviewing security-sensitive changes.
* Maintaining technical documentation.
* Ensuring appropriate review of educational information.
* Communicating review decisions professionally.

Maintainers may request revisions, reject contributions, close pull requests or revert changes that violate project requirements.

Maintainer decisions remain subject to applicable repository governance and the Code of Conduct.

19. SUPPORT AND COMMUNICATION

Before requesting assistance:

1. Review the relevant documentation.
2. Search existing issues.
3. Check whether the problem is reproducible.
4. Prepare sanitized error messages and technical details.
5. Identify the affected module or feature.

Do not share credentials, private records or confidential information in public support channels.

Official repository:
https://github.com/vivekchoubey444-del/MedOrbits

Official website:
https://medorbits.in

Security issues must follow the private reporting procedure in SECURITY.md.

20. FINAL CONTRIBUTOR DECLARATION

Every contribution should improve the reliability, security, accessibility, maintainability or usefulness of MedOrbits.

Contributors are expected to act with technical discipline, professional integrity and respect for the project’s users and community.

By submitting a contribution, you acknowledge that it is subject to the applicable repository policies, technical review and approval requirements.

Thank you for contributing to MedOrbits.

⸻

MEDORBITS ENGINEERING

Education · Admissions · Careers · Recruitment · Technology

Copyright © 2026 MedOrbits. All rights reserved.