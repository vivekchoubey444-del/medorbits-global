# MEDORBITS
# ENGINEERING CONTRIBUTOR HANDBOOK
## SOFTWARE DEVELOPMENT & CONTRIBUTION GOVERNANCE STANDARD

| Document attribute | Controlled information |
|—|—|
| Document ID | `MO-ENG-CONTRIBUTING-001` |
| Version | `5.0.0` |
| Classification | Internal — Engineering Governance |
| Status | Proposed — Pending Authorized Maintainer Approval |
| Policy owner | MedOrbits Engineering |
| Technical authority | Authorized Repository Maintainers |
| Applies to | Contributors, developers, reviewers, testers, documentation authors and maintainers |
| Primary file | `/CONTRIBUTING.md` |
| Contribution method | Git and GitHub pull requests |
| Source control | Git |
| Package manager | npm, where configured |
| Runtime baseline | Authoritative package and runtime configuration |
| Module system | ECMAScript Modules, where configured |
| Review frequency | Annual and following material changes |
| Last updated | 22 December 2026 |
| Effective date | Upon formal approval and publication |

**Project:** MedOrbits  
**Official website:** https://medorbits.in  
**Official repository:** https://github.com/vivekchoubey444-del/MedOrbits

**Supersedes:** Version 4.0.0 upon approval.

Copyright © 2026 MedOrbits. All rights reserved.

—

# DOCUMENT GOVERNANCE

## Policy purpose

This handbook establishes engineering standards, contribution procedures, development requirements, quality expectations and governance responsibilities applicable to work submitted to the MedOrbits repository.

It provides a consistent framework for software development, technical documentation, architecture, security, data management, testing, deployment and professional collaboration.

## Policy authority

This document is maintained under the authority of MedOrbits Engineering and administered by authorized repository maintainers.

Material amendments must follow the repository’s approved change-management and review process.

## Document interpretation

This handbook describes the intended engineering baseline. Actual technical requirements must be verified against current repository configuration.

A documented command, tool, workflow or security control must not be represented as operational until its configuration and availability have been verified.

## Version history

| Version | Description | Status |
|—|—|—|
| 3.0.0 | Previous engineering contribution standard | Superseded |
| 4.0.0 | Expanded engineering handbook and governance requirements | Previous version |
| 5.0.0 | Architecture alignment, security engineering, testing, data governance and release accountability revision | Proposed |

—

# 01. INTRODUCTION AND ENGINEERING MANDATE

Welcome to MedOrbits.

MedOrbits is a technology and guidance platform focused on education, admissions, career development, recruitment and related digital services.

This handbook establishes a disciplined and consistent approach to engineering contributions across the project.

It applies to:

- Software development.
- Frontend and backend engineering.
- API development and integrations.
- Database architecture and data integrity.
- Security and privacy.
- Educational and admissions information management.
- AI-assisted services and automation.
- Career and recruitment functionality.
- Quality assurance and automated testing.
- Infrastructure, CI/CD and deployment.
- Technical documentation.
- Repository and community governance.

## 1.1 Engineering mission

Every accepted contribution should improve at least one of the following:

| Engineering objective | Expected outcome |
|—|—|
| Security | Reduced exposure to preventable vulnerabilities |
| Reliability | Predictable and resilient application behavior |
| Maintainability | Understandable and manageable code |
| Scalability | Architecture capable of supporting growth |
| Accessibility | Usable experiences for diverse users |
| Data integrity | Accurate and consistent information |
| Performance | Efficient resource and request handling |
| Interoperability | Consistent integration with external systems |
| Accountability | Traceable changes and review decisions |
| Sustainability | Maintainable dependencies and technical practices |

## 1.2 Contribution philosophy

MedOrbits welcomes constructive contributions from individuals with different technical backgrounds and experience levels.

All contributions remain subject to applicable engineering standards, security requirements, licensing conditions, repository policies, technical review and approval requirements.

Submission does not guarantee acceptance, approval, merging, release or deployment.

—

# 02. GOVERNING POLICIES AND DOCUMENT HIERARCHY

Contributors must comply with applicable repository policies.

| Policy or document | Governing responsibility |
|—|—|
| `CODE_OF_CONDUCT.md` | Community conduct and professional behavior |
| `SECURITY.md` | Vulnerability disclosure and security requirements |
| `GOVERNANCE.md` | Project governance, where published |
| `LICENSE` | Copyright and licensing conditions |
| `CONTRIBUTING.md` | Development and contribution requirements |
| `SUPPORT.md` | Support and assistance procedures |
| `PRIVACY.md` | Privacy requirements, where published |
| `.github/CODEOWNERS` | File ownership and review responsibility |
| Pull request template | Pull request submission requirements |
| CI/CD workflows | Automated validation and release controls |

Additional technical requirements may be established through architecture documentation, API specifications, database migration procedures, deployment instructions and approved engineering decisions.

## 2.1 Policy interpretation

Specialized policies govern their respective subject areas.

- Security vulnerability reporting follows `SECURITY.md`.
- Community conduct follows `CODE_OF_CONDUCT.md`.
- File ownership follows `.github/CODEOWNERS`.
- Contribution acceptance follows the applicable review process.
- Licensing follows the repository’s `LICENSE`.
- Personal information handling follows applicable privacy requirements.

Informal instructions must not be used to bypass mandatory security, licensing, access-control or repository protection requirements.

## 2.2 Executable configuration authority

The actual repository configuration determines which tools, scripts, dependencies and services are available.

Before executing or documenting a development procedure, contributors must inspect:

- Root `package.json`.
- Nested package manifests.
- `package-lock.json`.
- Runtime configuration.
- CI workflows.
- Docker configuration.
- Environment examples.
- Database configuration.
- Deployment definitions.

Where this handbook and executable configuration differ, do not silently change either one. Raise the discrepancy for maintainer review.

—

# 03. CONTRIBUTION ELIGIBILITY AND ACCOUNTABILITY

Anyone may propose a contribution through an accepted project channel, subject to applicable repository and platform rules.

## 3.1 Contributor responsibilities

Contributors are responsible for ensuring submitted work is:

1. Original or appropriately licensed.
2. Relevant to the stated objective.
3. Technically accurate.
4. Tested to the extent claimed.
5. Secure by design.
6. Documented where necessary.
7. Free from unauthorized personal information.
8. Compatible with supported project environments.
9. Consistent with established architecture.
10. Submitted through the applicable review process.

## 3.2 Contributor accountability

Contributors must:

- Provide accurate descriptions of changes.
- Disclose known limitations.
- Report failures honestly.
- Identify breaking changes.
- Avoid concealing security or operational risks.
- Respond professionally to review feedback.
- Correct material defects identified during review.
- Respect intellectual property and licensing requirements.
- Avoid claiming that unexecuted checks have passed.

## 3.3 No guaranteed acceptance

Authorized maintainers may accept, reject, defer or request modifications based on technical suitability, security, project priorities, compatibility, available resources, architectural consistency and governance requirements.

—

# 04. APPROVED CONTRIBUTION DOMAINS

MedOrbits accepts contributions across the following engineering and product domains.

## 4.1 Application engineering

- Frontend development.
- Backend services.
- REST APIs.
- Authentication and authorization.
- Database architecture.
- Application performance.
- Accessibility and usability.
- Error handling.
- Application reliability.
- Integration testing.

## 4.2 Education and admissions

- College and university information.
- Course catalogues.
- Admission procedures.
- Eligibility requirements.
- Fee structures.
- Scholarships.
- Entrance examinations.
- Academic documentation.
- Counselling resources.
- Application workflows.

Educational information must satisfy the verification requirements in Section 12.

## 4.3 AI and intelligent services

- AI-assisted guidance.
- Search and retrieval.
- Recommendation systems.
- Model integration.
- Prompt and response validation.
- Automation.
- Data processing.
- Intelligent workflows.
- AI output evaluation.

## 4.4 Career and recruitment services

- Career guidance.
- Employment information.
- Recruitment workflows.
- Job assistance.
- Professional development.
- Career resources.
- Recruitment data integrations.
- Application tracking.

## 4.5 Engineering operations

- Automated testing.
- CI/CD.
- Infrastructure.
- Deployment.
- Security improvements.
- Dependency maintenance.
- Technical documentation.
- Localization.
- Accessibility.
- Repository governance.

## 4.6 Contribution exclusions

Contributions may be rejected if they introduce unauthorized access, malicious functionality, licensing violations, private information exposure, unsupported regulatory claims, review circumvention or material architectural conflicts without justification.

—

# 05. PRE-CONTRIBUTION PLANNING AND CHANGE APPROVAL

Contributors should perform an initial technical assessment before implementing a change.

## 5.1 Preliminary assessment

1. Search existing issues and pull requests.
2. Review relevant project documentation.
3. Check whether equivalent functionality already exists.
4. Identify affected files, modules and services.
5. Understand existing architecture and conventions.
6. Identify external dependencies.
7. Evaluate security and privacy implications.
8. Consider compatibility and migration requirements.
9. Identify appropriate tests.
10. Determine whether maintainer feedback is required.

## 5.2 Changes requiring prior discussion

Substantial changes should be discussed before implementation.

Examples include:

- Major architectural modifications.
- Database restructuring.
- Authentication or authorization changes.
- Payment and financial integrations.
- New third-party services.
- Changes to sensitive student or applicant data.
- Major API contract changes.
- Deployment infrastructure changes.
- Removal of established functionality.
- Repository governance changes.
- Changes to security controls.

Use an existing issue or approved discussion channel where available.

## 5.3 Implementation discipline

Avoid introducing duplicate functionality, unnecessary abstractions, redundant dependencies, unrelated refactoring, unapproved architectural changes or undocumented configuration requirements.

Every material change should have a clear technical purpose.

—

# 06. DEVELOPMENT ENVIRONMENT AND SUPPORTED BASELINE

## 6.1 Runtime and tooling baseline

The following reflects the documented project runtime baseline. The root manifest, nested manifests and lockfiles remain authoritative.

| Component | Development requirement |
|—|—|
| Node.js | `^22.19.0 || ^24.0.0 || >=26.0.0` |
| npm | `>=10.9.0` |
| Module system | ECMAScript Modules, where configured |
| Source control | Git |
| Package manager | npm, where configured |
| Backend | Node.js and Express |
| Frontend | React and Vite workspace |
| Database | Configured project database |
| Python | Python 3.12 or later where required |
| Container tooling | As required by project configuration |

Nested applications may define additional runtime requirements.

## 6.2 Authoritative runtime configuration

Check:

- Root `package.json`.
- Nested `package.json` files.
- `package-lock.json`.
- `.nvmrc`, if present.
- `.node-version`, if present.
- CI workflow runtime configuration.
- Docker configuration.
- Deployment configuration.

Do not change runtime requirements merely to make a local environment work without assessing compatibility.

## 6.3 Clone the repository

```bash
git clone https://github.com/vivekchoubey444-del/MedOrbits.git

cd MedOrbits
```

## 6.4 Verify installed tools

```bash
node —version
npm —version
git —version
```

Confirm that the installed versions satisfy the relevant package requirements.

## 6.5 Install dependencies

For a package with a valid compatible `package-lock.json`:

```bash
npm ci
```

Use `npm ci` for reproducible dependency installation.

Do not delete or manually rewrite lockfiles merely to resolve dependency conflicts.

If the repository contains multiple independently managed npm packages, install dependencies in the appropriate package directory.

## 6.6 Environment configuration

Where environment variables are required:

1. Inspect `.env.example` or applicable configuration documentation.
2. Create a local development environment file.
3. Use development-only credentials.
4. Configure required local services.
5. Verify database and external integration requirements.
6. Keep secrets outside version control.

Never copy production credentials into local development configuration.

Never commit secret-bearing environment files, database passwords, private keys, API tokens, session secrets, production certificates or confidential user records.

## 6.7 Start the application

Use scripts declared in the relevant `package.json`.

Examples:

```bash
npm run dev
npm run build
npm run preview
```

The command must exist in the applicable package scripts before it is used.

Inspect available scripts with:

```bash
npm run
```

Do not assume optional services, databases, development servers or test frameworks are installed or configured.

—

# 07. REPOSITORY STRUCTURE AND ARCHITECTURE GOVERNANCE

## 7.1 Architecture preservation

Contributors must respect established directory structures and module boundaries.

Before creating a new directory or module:

- Inspect the existing architecture.
- Identify the responsible application layer.
- Check for reusable components.
- Follow naming conventions.
- Avoid duplicate service implementations.
- Document material architectural changes.

## 7.2 Separation of responsibilities

Where supported by the existing architecture, maintain appropriate separation between:

- Presentation and interface logic.
- Request handling.
- Business logic.
- Data access.
- Validation.
- Configuration.
- Authentication and authorization.
- External integrations.
- Background processing.
- Logging and monitoring.

Do not introduce unnecessary architectural layers solely for appearance.

## 7.3 Configuration management

Configuration should be centralized where practical, environment-aware, validated where appropriate, free of hardcoded production secrets, documented and compatible with the existing configuration architecture.

## 7.4 Module boundaries

New modules should have clear responsibilities.

Avoid:

- Circular dependencies.
- Excessive coupling.
- Unnecessary global state.
- Duplicate business rules.
- Uncontrolled cross-module imports.
- Hidden side effects.
- Unnecessary singleton state.

## 7.5 Architectural deviations

Significant deviations require technical justification and appropriate maintainer review.

## 7.6 Workspace boundaries

Where npm workspaces are configured, contributors must:

- Preserve the workspace manifest.
- Use the appropriate package directory.
- Avoid duplicating dependency declarations unnecessarily.
- Maintain compatible lockfile state.
- Verify root and workspace scripts independently.
- Avoid changing workspace package names without approval.

The root backend and `apps/web` frontend must be treated according to their actual package configurations rather than assumed to be a single application.

—

# 08. BRANCH MANAGEMENT AND SOURCE CONTROL

Normal development work must take place on dedicated branches.

Direct commits to protected production or release branches are prohibited unless an authorized emergency procedure explicitly permits them.

## 8.1 Branch naming convention

| Category | Prefix | Example |
|—|—|—|
| Feature | `feature/` | `feature/college-search` |
| Bug fix | `fix/` | `fix/session-validation` |
| Documentation | `docs/` | `docs/api-reference` |
| Refactoring | `refactor/` | `refactor/auth-service` |
| Security | `security/` | `security/token-validation` |
| Performance | `perf/` | `perf/search-optimization` |
| Testing | `test/` | `test/admission-validation` |
| Maintenance | `chore/` | `chore/dependency-update` |
| Release | `release/` | `release/3.0.0` |
| Hotfix | `hotfix/` | `hotfix/critical-auth-fix` |

Use lowercase names and hyphen-separated descriptions.

Follow existing repository conventions where they differ.

## 8.2 Create a development branch

```bash
git checkout main
git pull —ff-only origin main
git checkout -b feature/your-feature-name
```

If the repository uses another approved base branch, use that branch instead.

## 8.3 Branch discipline

Contributors must:

- Keep branches focused.
- Avoid unrelated modifications.
- Synchronize with the target branch appropriately.
- Resolve merge conflicts carefully.
- Avoid force-pushing to protected branches.
- Preserve release history.
- Avoid modifying another contributor’s branch without authorization.
- Review the complete diff before submission.

## 8.4 Git safety

Before committing:

```bash
git status
git diff —check
git diff
```

Review staged changes:

```bash
git diff —cached
```

Never commit unreviewed generated files, secrets or temporary development artifacts.

—

# 09. ENGINEERING AND CODING STANDARDS

All contributions must follow existing project conventions.

## 9.1 General standards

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
14. Avoid undocumented side effects.

## 9.2 JavaScript and Node.js

Where JavaScript or Node.js is used:

- Follow the repository’s ESM configuration.
- Use `const` by default.
- Use `let` when reassignment is necessary.
- Avoid unnecessary global state.
- Handle promises and asynchronous operations correctly.
- Validate external input.
- Use appropriate error handling.
- Avoid exposing internal stack traces to clients.
- Keep API response formats consistent.
- Prevent unhandled promise rejections.
- Avoid unsafe dynamic code execution.
- Use appropriate resource cleanup.
- Avoid blocking the event loop unnecessarily.

## 9.3 Frontend engineering

Frontend contributions should:

- Use semantic HTML.
- Maintain responsive layouts.
- Provide accessible form labels.
- Support keyboard navigation.
- Maintain sufficient text contrast.
- Provide loading and error states.
- Avoid unnecessary inline styles.
- Prevent unsafe rendering of untrusted content.
- Respect reduced-motion preferences.
- Test mobile and desktop layouts.
- Preserve navigation consistency.
- Avoid unintended layout overflow.

## 9.4 Backend engineering

Backend contributions should:

- Apply authentication and authorization where required.
- Validate request bodies, parameters and query strings.
- Use appropriate HTTP status codes.
- Apply rate limiting to sensitive endpoints.
- Avoid exposing internal system information.
- Use parameterized database queries.
- Separate business logic from request handling where supported.
- Apply consistent logging and error-handling conventions.
- Validate external service responses.
- Handle timeouts and service failures.
- Apply reasonable resource limits.
- Avoid trusting client-provided roles or permissions.

## 9.5 API engineering

API changes should consider:

- Consistent request and response structures.
- Input validation.
- Authentication requirements.
- Authorization requirements.
- Error response conventions.
- Pagination.
- Rate limiting.
- Versioning and compatibility.
- Idempotency where relevant.
- Documentation.
- Automated tests.

Do not expose sensitive internal data through API responses.

## 9.6 Express backend considerations

The current backend uses Express 4.

Contributors must follow the installed Express version’s error-handling behavior.

In particular:

- Asynchronous route errors must be forwarded to the applicable error-handling middleware.
- Do not assume Express 5 automatic promise rejection forwarding.
- Validate route parameters and request bodies.
- Avoid wildcard route patterns that are incompatible with the installed router dependencies.
- Maintain centralized error handling.
- Avoid leaking stack traces or database errors to clients.

A future Express major-version upgrade requires a separate compatibility review.

## 9.7 Code quality

Avoid:

- Unnecessary complexity.
- Dead code.
- Unused dependencies.
- Unhandled asynchronous operations.
- Hardcoded environment-specific values.
- Duplicate validation logic.
- Insecure defaults.
- Unnecessary broad exception handling.
- Silent failure behavior.
- Misleading comments.
- Test-only production shortcuts.

—

# 10. DATABASE ENGINEERING AND DATA INTEGRITY

Database changes require careful review because they can affect existing user data and production operations.

## 10.1 Mandatory principles

Contributors must:

1. Use version-controlled migrations where supported.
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

## 10.2 Migration requirements

A migration should document:

- Purpose.
- Affected tables or collections.
- Schema changes.
- Execution order.
- Data transformation requirements.
- Compatibility implications.
- Rollback or recovery approach.
- Operational risks.

## 10.3 Destructive changes

Changes involving table deletion, column removal, irreversible transformations or bulk data modification require explicit maintainer review before merging.

Where practical, prefer staged migrations that preserve compatibility between application versions.

## 10.4 Query safety

Contributors should:

- Use parameterized queries.
- Validate query inputs.
- Avoid unsafe dynamic SQL.
- Review transaction behavior.
- Consider concurrent updates.
- Avoid exposing sensitive query results.
- Use appropriate indexes.
- Consider query execution cost.

## 10.5 Database credentials

Never commit production database connection strings, passwords, private certificates or database backups containing personal information.

## 10.6 Database recovery

Application rollback does not automatically reverse database changes.

Changes involving data transformation must identify recovery implications, backup dependencies and any irreversible operations.

Production restoration must follow authorized operational procedures.

—

# 11. TESTING, QUALITY ASSURANCE AND VALIDATION

Testing is a required engineering responsibility.

The extent of testing must be appropriate to the risk and scope of the change.

## 11.1 Test categories

| Test category | Objective |
|—|—|
| Unit tests | Verify isolated functions and components |
| Integration tests | Verify interactions between modules |
| API tests | Verify request and response behavior |
| Database tests | Verify queries, migrations and integrity |
| End-to-end tests | Verify complete user workflows |
| Regression tests | Detect unintended behavior changes |
| Security tests | Identify relevant security weaknesses |
| Accessibility tests | Verify accessible interaction |
| Performance tests | Evaluate resource usage and responsiveness |

## 11.2 Project test commands

The following commands correspond to documented root package scripts. Confirm that the relevant dependencies and test environments are available before execution.

| Command | Purpose |
|—|—|
| `npm test` | Central CI test runner |
| `npm run test:ci` | CI test runner |
| `npm run test:node` | Node.js test suite |
| `npm run test:watch` | Watch-mode Node.js tests |
| `npm run test:db` | Database test suite |
| `npm run test:vitest` | Vitest test suite |
| `npm run test:vitest:ci` | CI Vitest test run |
| `npm run test:coverage` | Coverage execution |
| `npm run test:e2e` | Playwright end-to-end tests |

## 11.3 Validation commands

Use scripts declared in the applicable package manifest.

Examples:

```bash
npm test
npm run test:node
npm run test:vitest:ci
npm run test:db
npm run test:e2e
npm run test:coverage
```

Database and end-to-end tests may require configured services and environment variables.

Do not assume these commands will succeed without their required infrastructure.

## 11.4 Required testing considerations

Depending on the affected component, verify:

- Expected functionality.
- Invalid input.
- Missing required fields.
- Authentication and authorization.
- Error handling.
- Database behavior.
- API response correctness.
- Regression risks.
- Performance implications.
- Accessibility.
- Browser compatibility.
- External service failure behavior.

## 11.5 Test integrity

Contributors must not:

- Delete tests merely to make CI pass.
- Weaken assertions without justification.
- Disable mandatory security checks without authorization.
- Falsely report successful tests.
- Hide known failures.
- Use production user data in test fixtures without appropriate authorization and safeguards.

## 11.6 Failed and skipped checks

If a check cannot be executed, document:

- The unavailable check.
- The reason it was skipped.
- The potential impact.
- Any alternative validation performed.

A successful build does not establish that software is secure or production-ready.

—

# 12. EDUCATIONAL DATA, ADMISSIONS AND CONTENT INTEGRITY

MedOrbits may publish or process educational, admissions, academic, institutional and career-related information.

Such information must be accurate, traceable and appropriately qualified.

## 12.1 Preferred sources

Contributors should prioritize:

1. Official government publications.
2. Official regulatory authority publications.
3. Official university and institutional notices.
4. Official counselling authority publications.
5. Official examination authority information.
6. Verified institutional documentation.

Secondary sources may be used as supporting references but should not replace authoritative sources where those sources are available.

## 12.2 Verification requirements

Educational and admissions information should:

- Identify the applicable academic year.
- Include source references.
- Record verification dates where practical.
- Distinguish confirmed information from estimates.
- Identify historical information.
- Be corrected when authoritative updates become available.
- Avoid unsupported conclusions.
- Preserve relevant context and qualifications.

## 12.3 Restricted claims

Do not publish unsupported claims regarding:

- Admission guarantees.
- Donor, trust or management quota availability.
- Institutional seat allocation.
- Reservation eligibility.
- Domicile requirements.
- Admission cutoffs.
- Counselling rules.
- Fee structures.
- Regulatory approvals.
- Scholarship eligibility.
- Recruitment or employment guarantees.
- Institutional partnerships.

Unverified information must not be presented as official or confirmed.

## 12.4 Data provenance

Where the repository’s data schema supports it, educational records should identify source, academic year, verification date and verification status.

Illustrative JSON:

```json
{
  “source_url”: “”,
  “source_name”: “”,
  “academic_year”: “”,
  “verified_at”: “”,
  “verification_status”: “pending”
}
```

This example is not a mandatory schema replacement.

Contributors must follow the actual data structure defined by the project.

## 12.5 Content corrections

Corrections should identify:

- The affected record.
- The incorrect information.
- The corrected information.
- The supporting source.
- The applicable academic year.
- The verification date.

Never fabricate official notices, admission letters, institutional approvals or regulatory endorsements.

—

# 13. AI, AUTOMATION AND EXTERNAL SERVICE INTEGRATIONS

AI-assisted features and external integrations must be developed with appropriate controls.

## 13.1 AI output reliability

Contributors should consider:

- Accuracy.
- Source attribution.
- Hallucination risk.
- Input validation.
- Output validation.
- Sensitive information exposure.
- Prompt injection.
- Unauthorized tool access.
- Model limitations.
- Human review for consequential outputs.

AI-generated information must not automatically be treated as authoritative admissions, legal, financial or institutional guidance.

## 13.2 AI service integration

New integrations should document:

- Service purpose.
- Provider and model requirements.
- Configuration requirements.
- Authentication method.
- Data transmitted.
- Expected output format.
- Timeout behavior.
- Failure handling.
- Cost and usage implications.
- Privacy and security implications.

## 13.3 External integrations

Integrations must:

- Use authorized credentials.
- Apply appropriate access restrictions.
- Validate external responses.
- Handle service unavailability.
- Avoid unnecessary personal-data transmission.
- Respect applicable service terms.
- Document dependencies.
- Avoid hardcoded production endpoints where configuration is required.

## 13.4 Automation safety

Automated operations must not perform destructive or sensitive actions without appropriate authorization and safeguards.

Examples include account modification, document processing, application status changes, database updates, payment-related actions, recruitment decisions and administrative permission changes.

—

# 14. COMMIT MESSAGE AND CHANGE MANAGEMENT STANDARD

Use descriptive and consistent commit messages.

## 14.1 Recommended format

```text
type(scope): short description
```

Examples:

```text
feat(admissions): add college search filters
fix(auth): correct session validation
docs(api): update endpoint reference
refactor(database): simplify query handling
test(admissions): add eligibility tests
chore(dependencies): update npm packages
security(api): strengthen request validation
```

## 14.2 Supported categories

| Type | Purpose |
|—|—|
| `feat` | New functionality |
| `fix` | Bug correction |
| `docs` | Documentation |
| `style` | Formatting and styling |
| `refactor` | Code restructuring |
| `perf` | Performance improvement |
| `test` | Test changes |
| `build` | Build and dependency changes |
| `ci` | CI/CD changes |
| `security` | Security improvements |
| `chore` | Maintenance |
| `revert` | Reverting previous changes |

## 14.3 Commit requirements

Commit messages should:

- Describe the actual change.
- Use an appropriate scope.
- Avoid misleading statements.
- Avoid vague terms such as update, changes or final.
- Identify security-sensitive changes where appropriate.

If the repository enforces a particular commit convention, that convention takes precedence.

—

# 15. PULL REQUEST SUBMISSION REQUIREMENTS

All ordinary contributions should be submitted through a pull request.

The repository’s configured contribution and emergency procedures determine any exceptions.

## 15.1 Pre-submission review

Before creating a pull request:

```bash
git status
git diff —check
git diff
git diff —cached
```

Confirm that:

- Only intended files are changed.
- Temporary files are removed.
- Debugging statements are removed.
- No secrets are included.
- Tests are updated.
- Documentation is updated where necessary.
- Database changes are reviewed.
- Security implications are documented.
- Relevant validation commands have been executed.

## 15.2 Pull request title

Use the project’s approved naming convention.

Example:

```text
feat(admissions): introduce searchable college directory
```

## 15.3 Pull request description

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

## 15.4 Pull request template

Use the repository’s configured pull request template.

The author must accurately complete relevant sections and must not claim that checks passed unless they were actually executed.

—

# 16. REVIEW, APPROVAL AND MERGE GOVERNANCE

Pull requests are subject to technical and policy review.

## 16.1 Review criteria

Reviews may assess:

- Functional correctness.
- Security.
- Architecture.
- Maintainability.
- Performance.
- Accessibility.
- Data integrity.
- Documentation.
- Dependency risk.
- Compatibility.
- Operational impact.

## 16.2 Required approval considerations

A pull request may be merged only when applicable repository requirements are satisfied.

These may include:

1. Required maintainer approval.
2. Code-owner approval, where configured.
3. Successful mandatory CI checks.
4. Resolution of blocking review comments.
5. Security validation, where required.
6. Database migration review, where required.
7. Compliance with repository protection rules.

## 16.3 Review independence

Where a reviewer has a material conflict of interest, the conflict should be disclosed and an alternative reviewer considered where practical.

## 16.4 Review decisions

A reviewer may:

- Approve.
- Request changes.
- Reject.
- Defer review.
- Request additional testing.
- Request additional security or architecture review.

## 16.5 Merge restrictions

Contributors must not bypass required approvals, CI checks or branch protection controls.

GitHub repository settings and rulesets determine which requirements are technically enforced.

Approval does not independently authorize production deployment or data migration.

—

# 17. SECURITY AND RESPONSIBLE DISCLOSURE

Security is a mandatory engineering requirement.

## 17.1 Prohibited actions

Contributors must not:

- Commit credentials or private keys.
- Access systems without authorization.
- Test against production without permission.
- Introduce malicious code.
- Circumvent authentication controls.
- Expose confidential information.
- Conceal vulnerabilities.
- Bypass mandatory security workflows.
- Modify access controls without authorization.
- Use project infrastructure for unauthorized purposes.

## 17.2 Secure development requirements

Where applicable, contributors should consider:

- Authentication.
- Authorization.
- Input validation.
- Output encoding.
- SQL injection.
- Cross-site scripting.
- Cross-site request forgery.
- Server-side request forgery.
- File-upload security.
- Session management.
- Rate limiting.
- Secret management.
- Dependency vulnerabilities.
- Logging and information disclosure.
- Privilege escalation.

## 17.3 Vulnerability disclosure

Suspected vulnerabilities must be reported privately using the procedure in `SECURITY.md`.

Do not publish exploitable vulnerability details through public issues or pull requests before authorized disclosure.

## 17.4 Security-sensitive changes

Changes to authentication, authorization, secrets management, file access, payment processing, deployment infrastructure or sensitive data handling require appropriate additional review.

## 17.5 CodeQL and static analysis

Where CodeQL is configured, contributors should:

- Preserve query-pack manifests and dependency declarations.
- Validate custom query changes against the installed CodeQL CLI.
- Include relevant regression tests.
- Review SARIF findings.
- Avoid suppressing findings without documented justification.
- Distinguish query compilation from successful security analysis.
- Avoid claiming that a query detects vulnerability classes beyond its implemented logic.

GitHub Actions workflow analysis and JavaScript or TypeScript source analysis must use their appropriate CodeQL language extractors and query libraries.

## 17.6 Security exceptions

A security exception must be documented, justified, approved by an authorized reviewer and subject to an appropriate review or expiry date.

A contributor must not unilaterally waive a mandatory security requirement.

—

# 18. DEPENDENCY AND THIRD-PARTY MANAGEMENT

Every dependency introduces security, licensing and maintenance considerations.

## 18.1 Dependency introduction

Before introducing a new dependency:

1. Verify that it is necessary.
2. Review maintenance activity.
3. Check licensing compatibility.
4. Review known vulnerabilities.
5. Consider performance and bundle-size impact.
6. Check runtime compatibility.
7. Consider existing alternatives.
8. Review transitive dependencies.
9. Document its purpose where appropriate.

## 18.2 Lockfile integrity

Lockfiles must be updated using the project’s package manager.

Do not manually edit dependency resolution entries to bypass conflicts.

## 18.3 Dependency updates

Dependency updates should be reviewed for:

- Breaking changes.
- Security advisories.
- Runtime compatibility.
- License changes.
- API changes.
- Build implications.
- Test coverage.

## 18.4 Dependency automation

Where Dependabot or Renovate is configured, contributors should review automated updates rather than assuming they are safe because they were generated automatically.

Automerge must not be assumed to be enabled.

Security updates should receive timely review even where ordinary dependency updates are subject to release-age or scheduling controls.

## 18.5 External services

External service integrations must document their purpose, required permissions, configuration, failure behavior and relevant privacy implications.

—

# 19. ACCESSIBILITY AND USER EXPERIENCE STANDARDS

Accessibility must be considered throughout development.

Contributors should:

- Use semantic page structure.
- Provide meaningful alternative text.
- Maintain keyboard accessibility.
- Label interactive controls.
- Provide understandable validation messages.
- Maintain adequate contrast.
- Avoid color-only status indicators.
- Support reduced-motion preferences.
- Ensure responsive layouts.
- Avoid obstructive interaction patterns.
- Consider screen-reader behavior.
- Preserve clear navigation.

Accessibility improvements should not introduce unnecessary visual or functional regressions.

—

# 20. DOCUMENTATION AND MAINTAINABILITY

Documentation is part of the implementation, not an optional afterthought.

## 20.1 Documentation requirements

Update relevant documentation when a change affects:

- Installation.
- Configuration.
- Runtime requirements.
- API behavior.
- Database schemas.
- Environment variables.
- Deployment.
- Security.
- User workflows.
- Architecture.
- Operational procedures.

## 20.2 Code comments

Comments should explain non-obvious behavior, constraints or decisions.

Avoid redundant comments, outdated explanations, misleading documentation, unnecessary commented-out code and undocumented configuration requirements.

## 20.3 Examples

Examples must be accurate, safe and consistent with the actual implementation.

Never include real credentials, confidential data or private production records in documentation.

## 20.4 Documentation accuracy

A documented feature, command or workflow must be identified as implemented, planned or illustrative where that distinction is material.

Do not describe a proposed control as active without evidence of implementation.

—

# 21. LICENSING AND INTELLECTUAL PROPERTY

Contributors must have the right to submit their work.

By submitting a contribution, the contributor confirms that:

- The work was created by them or is authorized for contribution.
- Third-party material is appropriately identified.
- Applicable licenses are respected.
- Confidential or proprietary material is not submitted without authorization.
- The contribution is compatible with the repository’s licensing terms.

Do not submit unauthorized proprietary code, copyrighted datasets or confidential institutional material.

The actual repository `LICENSE` file governs the applicable licensing terms.

This handbook does not independently grant additional intellectual property rights.

—

# 22. MAINTAINER RESPONSIBILITIES AND TECHNICAL AUTHORITY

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

## 22.1 Limits of authority

Maintainer privileges must be exercised for legitimate project purposes.

Maintainers must not:

- Retaliate against contributors.
- Conceal material security risks.
- Falsify review outcomes.
- Bypass required security procedures.
- Misuse access privileges.
- Suppress legitimate technical criticism.

Maintainer decisions remain subject to `CODE_OF_CONDUCT.md` and applicable project governance requirements.

## 22.2 Ownership and review

CODEOWNERS identifies requested reviewers for matching files.

It does not independently guarantee independent review or enforce approval requirements.

Repository rulesets or branch protection must be configured separately.

—

# 23. SUPPORT, COMMUNICATION AND ISSUE MANAGEMENT

Before requesting assistance, contributors should:

1. Review relevant documentation.
2. Search existing issues.
3. Check whether the problem is reproducible.
4. Prepare sanitized error messages.
5. Identify the affected module or feature.
6. Include relevant environment information.
7. Explain what has already been tested.

## 23.1 Public communication

Do not share credentials, private records or confidential information in public issues, discussions or pull requests.

## 23.2 Issue quality

Bug reports should preferably include:

- Expected behavior.
- Actual behavior.
- Reproduction steps.
- Relevant logs.
- Environment information.
- Impact.
- Supporting screenshots, where appropriate.

Screenshots and logs must be sanitized.

## 23.3 Security issues

Security issues must follow the private reporting procedure in `SECURITY.md`.

**Official repository:**  
https://github.com/vivekchoubey444-del/MedOrbits

**Official website:**  
https://medorbits.in

—

# 24. RELEASE, DEPLOYMENT AND POST-MERGE RESPONSIBILITIES

Merging a pull request and deploying a change are separate operations.

## 24.1 Release readiness

Before a release, relevant changes should be reviewed for:

- Functional correctness.
- Compatibility.
- Security.
- Dependency status.
- Database migrations.
- Configuration changes.
- Documentation.
- Rollback readiness.
- Required release notes.

## 24.2 Deployment authorization

Contributors must not independently deploy to production unless they have the required authorization under the project’s deployment procedures.

## 24.3 Post-deployment verification

Where applicable, deployment owners should verify:

- Application health.
- API availability.
- Database connectivity.
- Migration success.
- Critical user workflows.
- Error rates.
- Logging and monitoring.
- Security-sensitive functionality.

The backend’s documented health endpoints include:

- `/health/live`
- `/health/ready`
- `/health`

Do not substitute undocumented health endpoints without verifying the actual implementation.

## 24.4 Rollback

Changes with material operational impact should have an appropriate rollback or recovery strategy.

Database rollback must consider data integrity and whether a migration is reversible.

Application rollback does not automatically reverse database changes or external financial transactions.

—

# 25. CONTRIBUTOR ETHICS AND COMMUNITY STANDARDS

Technical competence does not replace professional responsibility.

All contributors must comply with `CODE_OF_CONDUCT.md`.

Participants are expected to:

- Communicate respectfully.
- Provide accurate technical information.
- Respect other contributors.
- Avoid harassment and intimidation.
- Protect confidential information.
- Disclose conflicts of interest.
- Accept reasonable review feedback.
- Avoid retaliation.
- Respect intellectual property.
- Cooperate with legitimate governance processes.

Technical disagreement is acceptable. Personal hostility and deliberate disruption are not.

—

# 26. CONTRIBUTOR SUBMISSION CHECKLIST

Review this checklist before submitting a pull request.

## Planning

- [ ] Existing issues and pull requests reviewed.
- [ ] Relevant documentation reviewed.
- [ ] Scope and implementation approach identified.
- [ ] Material architectural changes discussed where appropriate.

## Development

- [ ] Changes follow project architecture.
- [ ] Naming conventions are consistent.
- [ ] Unnecessary dependencies avoided.
- [ ] Input validation implemented where required.
- [ ] Error handling considered.
- [ ] No unauthorized secrets or personal data included.

## Testing

- [ ] Relevant tests added or updated.
- [ ] Applicable tests executed.
- [ ] Linting checked where configured.
- [ ] Build checked where configured.
- [ ] Failed or skipped checks documented.
- [ ] Known limitations disclosed.

## Security and privacy

- [ ] Authentication and authorization considered.
- [ ] Sensitive information protected.
- [ ] Dependencies reviewed where applicable.
- [ ] Security implications documented.
- [ ] Vulnerabilities reported privately.

## Documentation

- [ ] Relevant documentation updated.
- [ ] Configuration requirements documented.
- [ ] API documentation updated where required.
- [ ] Migration instructions added where required.
- [ ] Examples are accurate and safe.

## Submission

- [ ] Branch naming convention followed.
- [ ] Commit messages are descriptive.
- [ ] Pull request template completed.
- [ ] Related issues referenced.
- [ ] Breaking changes identified.
- [ ] Deployment impact documented.
- [ ] Final diff reviewed.

—

# 27. ENFORCEMENT AND NON-COMPLIANCE

Contributions that fail to meet applicable requirements may be:

- Returned for revision.
- Deferred pending additional evidence.
- Rejected.
- Closed.
- Reverted after acceptance.
- Restricted pending security review.

Serious misconduct or deliberate security violations may result in additional action under:

- `CODE_OF_CONDUCT.md`
- `SECURITY.md`
- `GOVERNANCE.md`, where published
- Applicable repository access procedures

Enforcement must be proportionate and consistent with applicable policies.

—

# 28. POLICY ADMINISTRATION AND AMENDMENTS

| Governance attribute | Record |
|—|—|
| Policy owner | MedOrbits Engineering |
| Document ID | `MO-ENG-CONTRIBUTING-001` |
| Current version | `5.0.0` |
| Superseded version | `4.0.0` |
| Review authority | Authorized Repository Maintainers |
| Review frequency | Annual or when materially required |

This handbook may be reviewed and amended to reflect:

- Changes in project architecture.
- New engineering standards.
- Runtime and dependency changes.
- Security requirements.
- Database and infrastructure changes.
- Changes in repository governance.
- Applicable legal or platform requirements.

Material amendments should be submitted through the repository’s normal change-management process.

The latest approved version published in the official repository supersedes earlier versions.

Unmerged changes and unofficial copies do not supersede the approved document.

—

# 29. IMPLEMENTATION AND ENFORCEMENT REQUIREMENTS

This handbook establishes intended contributor requirements. It does not independently configure:

- Node.js runtime enforcement.
- GitHub branch protection.
- Required pull request approvals.
- Code-owner reviews.
- CI/CD workflows.
- Secret scanning.
- Dependency scanning.
- Database access controls.
- Production deployment permissions.
- Repository access restrictions.

Those controls must be implemented separately through the relevant package manifests, GitHub repository settings, workflows and infrastructure.

Contributors must not assume that a documented control is technically enforced until its actual configuration has been verified.

## 29.1 Operational verification

Where a control is represented as active, maintainers should be able to identify its configuration or supporting evidence.

Examples include:

- A configured GitHub ruleset.
- An enabled repository security feature.
- An executable CI workflow.
- A validated runtime requirement.
- An implemented database access restriction.
- A protected deployment environment.

Documentation alone is not proof of implementation.

## 29.2 Verification evidence

Material validation claims should identify:

- The command or procedure executed.
- The relevant environment.
- The date of execution.
- The outcome.
- Any failure or limitation.
- The associated build or commit where applicable.

Never fabricate validation records.

—

# 30. FINAL CONTRIBUTOR DECLARATION

Every contribution should improve the reliability, security, accessibility, maintainability or usefulness of MedOrbits.

Contributors are expected to work with:

- Technical discipline.
- Professional integrity.
- Security awareness.
- Respect for users and community members.
- Accountability for submitted work.
- Commitment to accurate information.
- Responsible engineering practices.

By submitting a contribution, the contributor acknowledges that the work is subject to applicable repository policies, technical review and approval requirements.

Thank you for contributing to MedOrbits.

—

# DOCUMENT APPROVAL AND REVISION REGISTER

## Approval record

| Attribute | Record |
|—|—|
| Document owner | MedOrbits Engineering |
| Technical authority | Authorized Repository Maintainers |
| Approval status | Pending maintainer confirmation |
| Approval date | To be recorded |
| Publication date | To be recorded |
| Effective date | Upon approval and publication |
| Next review | 12 months after approval |

## Version history

| Version | Status | Description |
|—|—|—|
| 1.0.0 | Superseded | Initial contributor guidance |
| 2.0.0 | Superseded | Expanded development and engineering policy |
| 3.0.0 | Superseded | Strengthened engineering governance, security, testing and review standards |
| 4.0.0 | Previous version | Expanded engineering handbook and governance |
| 5.0.0 | Proposed | Architecture alignment, security engineering, testing, data governance and release accountability |

—

**MEDORBITS ENGINEERING**

*Education · Admissions · Careers · Recruitment · Technology*

**Engineering responsibly. Building reliably. Contributing transparently.**

Document ID: `MO-ENG-CONTRIBUTING-001`  
Version: `5.0.0`  
Classification: Internal — Engineering Governance

Official website: https://medorbits.in

Official repository: https://github.com/vivekchoubey444-del/MedOrbits

*Copyright © 2026 MedOrbits. All rights reserved.*

**END OF CONTROLLED DOCUMENT**
