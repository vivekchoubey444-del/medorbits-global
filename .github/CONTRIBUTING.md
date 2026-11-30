
# Contributing to MedOrbits

Thank you for your interest in contributing to **MedOrbits**.

MedOrbits aims to make education, admissions, career guidance, and related services more accessible through reliable information and useful digital tools. Every contribution helps improve the platform.

This document explains how to report issues, propose changes, submit code, and participate in project development.

—

## 1. Code of Conduct

All contributors are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

By participating in this project, you agree to:
- Treat contributors and users respectfully.
- Communicate professionally and constructively.
- Provide accurate information and verifiable claims.
- Avoid harassment, discrimination, spam, and abusive behavior.
- Respect privacy and confidentiality.
- Follow maintainer decisions and repository policies.

—

## 2. Before You Contribute

Before starting work:

1. Check existing issues and pull requests.
2. Search for duplicate bug reports or feature requests.
3. Read the project documentation.
4. Identify the relevant application area.
5. For substantial changes, open an issue or discussion first.
6. Wait for maintainer feedback when a proposal requires approval.

Do not spend significant time implementing a feature that conflicts with the project’s direction without first discussing it.

—

## 3. Ways to Contribute

You can contribute in several ways.

### Development
- Frontend development and responsive layouts.
- Backend APIs and server-side functionality.
- Database schemas, migrations, and data validation.
- Authentication and authorization.
- Performance and accessibility improvements.
- Automated testing and CI/CD improvements.

### Education and admissions
- College and university information.
- Course and admission-process data.
- Fee structures and eligibility information.
- Scholarship and entrance-examination information.
- Admission documentation and FAQs.

### Career services
- Employment and recruitment resources.
- Career guidance information.
- Job assistance features.
- Professional development resources.

### Documentation and quality
- Fix documentation errors.
- Improve installation instructions.
- Report bugs and usability problems.
- Add test cases.
- Improve translations and accessibility.

—

## 4. Reporting Bugs

When reporting a bug, include:

- A clear and descriptive title.
- The affected page, feature, or API.
- Steps to reproduce the issue.
- Expected behavior.
- Actual behavior.
- Browser, operating system, or runtime version where relevant.
- Relevant error messages or sanitized logs.
- Screenshots or recordings, if useful.

### Bug-report example

**Title:** Admission search returns incorrect course results

**Description:**  
The admission search displays results that do not match the selected course.

**Steps to reproduce:**
1. Open the admission search page.
2. Select the required course.
3. Submit the search.
4. Review the returned results.

**Expected result:**  
Only relevant course results should be displayed.

**Actual result:**  
Unrelated results are displayed.

Never include passwords, access tokens, private keys, personal documents, or sensitive user information in an issue.

—

## 5. Proposing Features

Feature requests should explain:

- The problem being addressed.
- The intended users.
- The proposed functionality.
- Expected benefits.
- Possible technical implications.
- Any relevant screenshots, references, or examples.

For major architectural changes, database changes, authentication changes, or new external integrations, obtain maintainer feedback before implementation.

—

## 6. Development Environment

### Prerequisites

Check the repository’s current configuration before installing dependencies.

Typical requirements include:

- Git
- Node.js 20 or later, subject to `package.json` requirements
- npm
- A supported code editor
- Access to required development services, if applicable

### Clone the repository

```bash
git clone https://github.com/vivekchoubey444-del/MedOrbits.git

cd MedOrbits
```

### Install dependencies

```bash
npm ci
```

If the repository does not contain a `package-lock.json`, use the package manager and installation instructions documented by the project.

### Configure environment variables

If the application requires environment variables:

1. Check the project’s `.env.example`.
2. Create a local `.env` file.
3. Configure the required development values.
4. Keep credentials and secrets out of Git.

Never commit a real `.env` file.

### Run the application

Use the scripts defined in `package.json`.

For example:

```bash
npm run dev
```

The actual available commands depend on the current project configuration.

—

## 7. Branching Strategy

Use descriptive branch names.

| Purpose | Branch prefix | Example |
|—|—|—|
| New feature | `feature/` | `feature/admission-search` |
| Bug fix | `fix/` | `fix/login-validation` |
| Documentation | `docs/` | `docs/api-guide` |
| Refactoring | `refactor/` | `refactor/property-service` |
| Security | `security/` | `security/session-validation` |
| Performance | `perf/` | `perf/image-loading` |
| Tests | `test/` | `test/admission-api` |
| Maintenance | `chore/` | `chore/dependency-update` |

Create your branch from the appropriate maintained base branch.

```bash
git checkout main
git pull origin main

git checkout -b feature/your-feature-name
```

Do not work directly on the protected production branch.

—

## 8. Coding Standards

Contributions should follow the existing architecture and conventions of the repository.

### General principles

- Write clear, maintainable, readable code.
- Prefer small, focused changes.
- Avoid unnecessary dependencies.
- Reuse existing utilities and components.
- Avoid duplicated business logic.
- Use meaningful names for variables, functions, classes, and files.
- Handle errors explicitly.
- Validate untrusted input.
- Avoid hardcoded credentials and environment-specific secrets.
- Keep changes compatible with supported runtime versions.

### JavaScript and Node.js

- Use the project’s established module system.
- Prefer `const` where reassignment is unnecessary.
- Use `let` when reassignment is required.
- Avoid unnecessary global variables.
- Handle asynchronous operations correctly.
- Validate request parameters and payloads.
- Return consistent API responses.
- Avoid exposing stack traces or internal errors to clients.

### HTML and CSS

- Use semantic HTML.
- Keep layouts responsive.
- Maintain readable typography and spacing.
- Ensure sufficient text contrast.
- Support keyboard navigation where applicable.
- Add accessible labels to interactive elements.
- Avoid unnecessary inline styles.
- Test layouts on mobile and desktop.

### Backend and APIs

- Validate all incoming data.
- Apply authentication and authorization where required.
- Use appropriate HTTP status codes.
- Apply rate limiting to sensitive endpoints.
- Avoid leaking private or internal information.
- Keep database access separate from route handling where the architecture supports it.
- Use parameterized database queries.
- Document important API behavior.

### Database changes

- Use migration files for schema modifications.
- Avoid destructive changes without an approved migration plan.
- Preserve existing data wherever possible.
- Include rollback considerations.
- Test migrations against a development database.
- Never commit production database credentials or dumps containing personal data.

—

## 9. Education and Admissions Data Standards

MedOrbits publishes information related to educational institutions, admissions, courses, eligibility, fees, and career opportunities.

Accuracy is essential.

Contributors submitting education or admissions information must:

1. Prefer official government, regulatory, university, and institutional sources.
2. Provide a source URL wherever practical.
3. Include the applicable academic year.
4. Record the date the information was checked.
5. Clearly distinguish confirmed information from estimates.
6. Avoid presenting historical cutoffs as current cutoffs.
7. Avoid guaranteeing admission, scholarships, employment, or eligibility.
8. Correct outdated information when official updates become available.

### Important admission-data requirements

Do not publish unverified claims concerning:

- Management or donor quota seats.
- Institutional or trust seats.
- Reservation categories.
- Domicile requirements.
- Eligibility relaxations.
- Admission cutoffs.
- Fee structures.
- Counselling procedures.
- Seat availability.
- Regulatory approvals.

Where information is uncertain, explicitly mark it as unverified and request review before publication.

Never fabricate official notices, admission letters, regulatory approvals, or institutional endorsements.

—

## 10. Commit Message Convention

Use concise, descriptive commit messages.

Recommended format:

```text
type(scope): short description
```

Examples:

```text
feat(admissions): add college search filters

fix(auth): correct session validation

docs(api): update endpoint documentation

refactor(database): simplify query handling

test(admissions): add eligibility validation tests

chore(dependencies): update npm packages

security(api): strengthen request validation
```

Recommended commit types:

| Type | Purpose |
|—|—|
| `feat` | New functionality |
| `fix` | Bug fixes |
| `docs` | Documentation |
| `style` | Formatting or styling |
| `refactor` | Code restructuring |
| `perf` | Performance improvements |
| `test` | Tests |
| `build` | Build and dependency changes |
| `ci` | CI/CD changes |
| `security` | Security improvements |
| `chore` | Maintenance |

Avoid vague messages such as `update`, `changes`, or `final fix`.

—

## 11. Pull Request Process

Submit changes through a pull request.

Before opening a PR:

- Ensure your branch is based on the correct target branch.
- Review your own changes.
- Remove debugging statements and temporary files.
- Check for accidental credentials or sensitive information.
- Run relevant tests and validation commands.
- Update documentation where necessary.
- Include screenshots for significant UI changes.

### Pull request checklist

- [ ] The change addresses the stated issue or requirement.
- [ ] The implementation follows the existing project architecture.
- [ ] Relevant tests have been added or updated.
- [ ] Existing tests and checks have been reviewed.
- [ ] Documentation has been updated where necessary.
- [ ] No credentials, secrets, or private data are included.
- [ ] No unrelated files or generated artifacts are included.
- [ ] Database changes include appropriate migration considerations.
- [ ] UI changes have been checked on mobile and desktop.
- [ ] Education and admission claims have reliable sources.
- [ ] The PR description explains the change and its impact.

### Pull request description

Include:

1. Summary of the changes.
2. Related issue number, if applicable.
3. Reason for the change.
4. Implementation details.
5. Testing performed.
6. Screenshots or API examples, where relevant.
7. Known limitations or follow-up work.

Use a descriptive title, for example:

```text
feat(admissions): introduce searchable college directory
```

—

## 12. Testing and Validation

Run the checks supported by the repository.

Typical commands include:

```bash
npm test
npm run lint
npm run build
```

These commands are examples. Check `package.json` before running them.

For changes involving APIs, validate:

- Successful requests.
- Invalid input.
- Missing required fields.
- Unauthorized access.
- Forbidden access.
- Not-found resources.
- Server errors.
- Rate-limit behavior, where applicable.

For frontend changes, validate:

- Desktop layout.
- Mobile layout.
- Navigation.
- Forms and validation.
- Loading and error states.
- Keyboard accessibility.
- Browser console errors.

Do not claim that a test passed unless it was actually executed successfully.

—

## 13. Security Requirements

Security-sensitive contributions require particular care.

Never commit:

- API keys.
- Database passwords.
- Authentication secrets.
- Private certificates.
- Access tokens.
- Session identifiers.
- Production environment files.
- Personal documents or confidential user data.

Security vulnerabilities should be reported privately through the reporting mechanism described in [SECURITY.md](SECURITY.md), rather than disclosed publicly before a fix is available.

Contributors must not:

- Access accounts or systems without authorization.
- Test against production systems without permission.
- Introduce malicious code or hidden functionality.
- Bypass authentication or authorization controls.
- Collect or expose private user data.
- Publish exploit details that create unnecessary risk.

—

## 14. Dependencies and Third-Party Services

Before adding a dependency:

- Confirm that it is necessary.
- Review its maintenance status.
- Check its license.
- Review known vulnerabilities.
- Consider its effect on bundle size and performance.
- Prefer established packages with active maintenance.
- Avoid unnecessary duplicate libraries.

For third-party services, document:

- The service’s purpose.
- Required environment variables.
- API usage and permissions.
- Failure behavior.
- Relevant privacy implications.

—

## 15. Accessibility and User Experience

Contributors should consider accessibility in every user-facing change.

Recommended practices:

- Use semantic page structure.
- Provide alternative text for meaningful images.
- Maintain keyboard-accessible controls.
- Use clear form labels.
- Provide understandable error messages.
- Maintain sufficient contrast.
- Avoid relying only on color to communicate information.
- Respect reduced-motion preferences.
- Ensure responsive behavior across screen sizes.

—

## 16. Review and Approval

Pull requests may be reviewed for:

- Correctness.
- Security.
- Maintainability.
- Performance.
- Accessibility.
- Documentation quality.
- Compatibility.
- Data accuracy.
- Compliance with project policies.

Maintainers may request changes, additional tests, documentation, or clarification.

A pull request may be merged when:

1. Required checks pass.
2. Required reviews are completed.
3. Requested changes are addressed.
4. No unresolved blocking concerns remain.
5. The contribution meets repository policies.

Submitting a pull request does not guarantee acceptance or immediate merging.

—

## 17. Licensing and Ownership

By submitting a contribution, you confirm that:

- You have the right to submit the contribution.
- Your contribution does not knowingly violate third-party rights.
- You have identified relevant third-party material and licensing obligations.
- You agree that the contribution will be distributed under the repository’s applicable license.

Do not submit copied proprietary code, unauthorized datasets, copyrighted material without appropriate rights, or confidential information.

—

## 18. Maintainer Responsibilities

Maintainers are responsible for:

- Reviewing contributions.
- Maintaining repository standards.
- Managing issues and pull requests.
- Protecting project security.
- Maintaining documentation.
- Ensuring that published admission information is appropriately reviewed.
- Communicating decisions clearly.
- Enforcing the Code of Conduct.

Maintainers may close contributions that are unsafe, inaccurate, unrelated, incomplete, or inconsistent with project requirements.

—

## 19. Getting Help

For project questions:

- Review the repository documentation.
- Search existing GitHub issues.
- Open a new issue when appropriate.
- Include sufficient technical details to explain the problem.

Repository:

https://github.com/vivekchoubey444-del/MedOrbits

Website:

https://medorbits.in

For security concerns, follow the private reporting instructions in `SECURITY.md`.

—

## 20. Final Note

Every contribution should make MedOrbits more reliable, secure, accessible, and useful.

We value thoughtful development, accurate educational information, transparent communication, and responsible collaboration.

Thank you for helping improve MedOrbits.

**MedOrbits — Education, Admissions & Career Guidance.**
