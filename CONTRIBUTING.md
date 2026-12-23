# Contributing to MedOrbits

<p align=“center”>
  <strong>🔐 Permission First | 🛡️ Security Always | ✅ Approval Required</strong>
</p>

Welcome to **MedOrbits Global**, an education, medical admissions, career guidance, recruitment and global opportunities platform.

MedOrbits values responsible collaboration, engineering quality, transparency, security, accountability and repository integrity.

All contributions must comply with the authorization, security, review and governance requirements established in this document.

> [!IMPORTANT]
> **STRICT CONTRIBUTION POLICY: NO PERMISSION, NO CONTRIBUTION.**
>
> No individual, bot, automation, integration or external service may undertake an unauthorized contribution to MedOrbits.
>
> Explicit written authorization from the repository owner or an appropriately delegated maintainer is required before undertaking work intended for submission to this repository.
>
> Public repository visibility, technical access, the ability to fork the repository or the ability to submit a pull request does not constitute authorization.
>
> **No response means no authorization.**

—

## Table of Contents

1. [Contribution Authorization](#1-contribution-authorization)
2. [Who May Contribute](#2-who-may-contribute)
3. [Permission Request Procedure](#3-permission-request-procedure)
4. [Prohibited Activities](#4-prohibited-activities)
5. [Development Environment](#5-development-environment)
6. [Code Quality and Engineering Standards](#6-code-quality-and-engineering-standards)
7. [Pull Request Requirements](#7-pull-request-requirements)
8. [Dependabot and Automated Contributions](#8-dependabot-and-automated-contributions)
9. [Security and Repository Integrity](#9-security-and-repository-integrity)
10. [Testing and Validation](#10-testing-and-validation)
11. [Review and Merge Policy](#11-review-and-merge-policy)
12. [Reporting Unauthorized Changes](#12-reporting-unauthorized-changes)
13. [Enforcement](#13-enforcement)
14. [Contributor Checklist](#14-contributor-checklist)
15. [Contact and Governance](#15-contact-and-governance)

—

## 1. Contribution Authorization

Prior authorization is mandatory.

Before undertaking work intended for submission to MedOrbits, a contributor must obtain explicit written permission from the repository owner or a maintainer with delegated authority for the relevant category of work.

Authorization must identify, at minimum:

1. The individual, account or automation authorized to contribute.
2. The repository and intended target branch.
3. The approved task and scope of modification.
4. The files, directories or components that may be affected.
5. Applicable deadlines, restrictions and validation requirements.
6. Whether a pull request, dependency update, workflow modification or other submission is permitted.
7. Whether the contributor is permitted to access restricted resources.
8. Any applicable security, privacy or confidentiality requirements.

Approval for one task does not constitute blanket authorization for unrelated work.

### 1.1 What Constitutes Authorization?

Acceptable authorization must be explicit, attributable and recorded in an appropriate project communication channel, issue or pull request.

The following do not constitute authorization:

- A publicly accessible repository.
- The ability to clone, fork, push or open a pull request.
- A previous contribution or approval.
- An automated bot opening a pull request.
- A successful CI run or security scan.
- An assumption that a proposed change would benefit the project.
- Silence, inactivity or the absence of an explicit rejection.
- A general invitation to participate without a defined scope.
- Approval granted for a different repository or component.

Authorization must be granted by an account with appropriate authority.

### 1.2 Authorization Boundaries

Authorization is limited to the approved task, scope, repository and applicable permissions.

Contributors must request additional approval before:

- Expanding the approved scope.
- Modifying additional components.
- Changing restricted configuration.
- Introducing new dependencies.
- Altering database schemas or API contracts.
- Modifying CI/CD or deployment workflows.
- Performing destructive repository operations.
- Accessing production systems or personal data.
- Changing repository permissions or security settings.

### 1.3 Authorization Expiration and Revocation

Authorization may be restricted, suspended or revoked by the repository owner or an appropriately delegated maintainer.

When authorization is revoked:

- Stop the affected work.
- Do not initiate additional repository operations.
- Preserve existing work and relevant records.
- Do not delete or conceal evidence.
- Follow instructions from the authorized project representative.

Previously granted authorization must not be treated as permanent access.

—

## 2. Who May Contribute

Contributions are limited to the following categories, subject to applicable authorization and repository permission requirements.

| Contributor | Authorization requirement |
|—|—|
| Repository Owner | May manage the repository subject to applicable security and organizational controls |
| Designated Maintainer | Must possess appropriate delegated authority for the proposed change |
| External Contributor | Must obtain prior authorization for the intended contribution |
| Dependabot | May submit dependency-update pull requests within explicitly configured automation policies |
| Other Bots and Integrations | Must be specifically authorized and restricted to their approved scope |
| Unknown or Unauthorized Accounts | Must not receive write access or modify protected project branches |

### 2.1 Separate Permission Levels

The following permissions must be treated independently:

- **Repository access:** Permission to access repository resources.
- **Contribution authorization:** Permission to undertake a specified contribution.
- **Review authority:** Permission to review and approve changes.
- **Merge authority:** Permission to merge changes.
- **Administrative authority:** Permission to manage repository settings, access and security controls.
- **Deployment authority:** Permission to initiate or approve deployments.
- **Data access authority:** Permission to access or modify restricted application or database data.

Permission to submit a pull request does not automatically grant permission to merge it.

Repository access, contribution authorization, review authority, merge authority and deployment authority are separate privileges.

### 2.2 Delegated Authority

A maintainer may authorize work only within the authority delegated to that maintainer.

Delegation must identify the permitted responsibilities and restrictions.

A maintainer must not grant administrative, production or security permissions beyond their own authority.

—

## 3. Permission Request Procedure

Before beginning an authorized contribution, follow this procedure:

1. Open an issue or use an official project communication channel.
2. Describe the problem and proposed solution.
3. Identify affected files, components and workflows.
4. Explain the intended outcome and scope.
5. Identify security, dependency, database, API or deployment implications.
6. Request explicit written authorization.
7. Wait for approval before undertaking repository modifications.
8. Complete only the approved scope.
9. Run applicable validation checks.
10. Submit the changes through the approved contribution process.

Do not begin repository modifications on the assumption that approval will be granted later.

### 3.1 Scope Changes

If the requested scope changes materially, obtain additional authorization before proceeding.

If additional defects or improvement opportunities are discovered:

- Document the finding separately.
- Avoid making unrelated modifications.
- Request approval for additional work.
- Keep the original contribution within its approved scope.
- Do not introduce additional dependencies or architectural changes without approval.

### 3.2 Permission Record

Where appropriate, retain the following information in the associated issue or authorization record:

| Field | Description |
|—|—|
| Authorization Reference | Issue, approval record or communication identifier |
| Authorized Account | Contributor or automation identity |
| Repository | Approved repository |
| Target Branch | Approved target branch |
| Task | Description of approved work |
| Scope | Permitted files, directories or components |
| Restrictions | Prohibited operations or modifications |
| Validation | Required checks and tests |
| Expiration | Deadline or authorization end condition, if applicable |
| Approver | Authorized repository owner or delegated maintainer |

Do not publish private communication or confidential authorization details unnecessarily.

—

## 4. Prohibited Activities

Without explicit authorization, the following activities are prohibited.

### 4.1 Repository Modification

- Direct pushes to protected branches.
- Unauthorized pull requests or repository modifications.
- Unauthorized merges, rebases or cherry-picks.
- Force-pushing or deleting branches and tags.
- Deleting, replacing, renaming or moving project files.
- Introducing unrelated changes outside the approved scope.
- Rewriting Git history.
- Replacing existing release artifacts without approval.
- Changing repository metadata or release information.

### 4.2 Repository Administration

- Modifying repository permissions, collaborators or teams.
- Changing branch protection or repository rulesets.
- Changing GitHub Actions workflows or deployment settings.
- Disabling required reviews or status checks.
- Changing repository ownership or administrative configuration.
- Creating or modifying access tokens and application permissions.
- Changing webhook, integration or organization settings.

### 4.3 Security and Configuration

- Introducing unapproved dependencies, scripts, binaries or executable artifacts.
- Modifying environment variables, credentials, secrets or access tokens.
- Changing authentication, authorization or security middleware.
- Modifying database schemas, API contracts or production configuration.
- Using another person’s account, token, credentials or identity.
- Circumventing authorization through bots, integrations, forks or alternate branches.
- Weakening security validation to make a change pass.
- Disabling audit logging or security monitoring.

### 4.4 Operational Misuse

- Disabling tests or security scans to bypass review requirements.
- Running destructive database operations without authorization.
- Modifying production data without explicit approval.
- Deploying unapproved changes.
- Circumventing required approvals or repository security controls.
- Executing unapproved scripts against production systems.
- Changing backup or retention policies without approval.

A technically successful operation is not evidence of authorization.

—

## 5. Development Environment

Contributors must use a development environment appropriate for the approved task.

The following standards apply where relevant to the component being modified.

### 5.1 Runtime Requirements

| Technology | Requirement |
|—|—|
| Node.js | Follow the root `package.json` engines and applicable workspace requirements |
| npm | Follow the repository package-manager requirement |
| Python | Follow the applicable project runtime specification |
| Database | Use an explicitly authorized development or test environment |
| Frontend | Follow the existing Vite and React application configuration |
| Backend | Follow the existing Express application architecture |
| Version Control | Use Git and preserve the approved branch workflow |

Do not independently change the supported runtime versions to accommodate an unapproved local environment.

### 5.2 Dependency Installation

- Use the package manager specified by the repository.
- Preserve existing lockfiles.
- Do not introduce dependencies without authorization.
- Avoid installing unreviewed packages or executing untrusted installation scripts.
- Review package lifecycle scripts and dependency provenance where appropriate.
- Do not commit local environment files or credentials.
- Document dependency changes in the relevant pull request.

For npm-based projects, use the repository’s documented installation process. In CI environments, use the appropriate reproducible lockfile installation command.

### 5.3 Local Configuration

Use documented environment templates where available.

Never commit:

- `.env` files containing real credentials.
- Database passwords.
- Private certificates or private keys.
- Personal access tokens.
- Production connection strings.
- Private applicant or user records.

Use safe, clearly fictional test data.

### 5.4 Git Workflow

The approved workflow should be:

1. Confirm authorization.
2. Review the target branch.
3. Create an appropriately named working branch.
4. Make only approved changes.
5. Review the complete diff.
6. Run applicable validation.
7. Commit changes using an informative message.
8. Submit an authorized pull request.
9. Address review feedback.
10. Wait for required merge approval.

Branch naming and commit-message conventions must follow the applicable repository policy.

—

## 6. Code Quality and Engineering Standards

Contributions must follow the established architecture, language conventions, security requirements and coding practices of the affected component.

### 6.1 General Engineering Requirements

- Prefer clear, maintainable and testable implementations.
- Preserve existing behavior unless an approved change requires otherwise.
- Avoid unnecessary duplication and tightly coupled components.
- Use explicit validation at trust boundaries.
- Handle errors safely and consistently.
- Avoid exposing internal errors, credentials or personal data.
- Document non-obvious behavior and material design decisions.
- Keep functions and modules appropriately scoped.
- Avoid introducing unused dependencies and dead code.
- Preserve backward compatibility where required.
- Do not silently suppress failures or warnings.

### 6.2 JavaScript and TypeScript

Where applicable:

- Follow the existing ESM or CommonJS module convention.
- Use the established project linting and formatting configuration.
- Avoid unsafe dynamic execution.
- Validate untrusted input.
- Handle asynchronous operations and rejected promises.
- Avoid exposing secrets through logs or error messages.
- Maintain appropriate type safety.
- Preserve existing API and workspace contracts.

### 6.3 Python

Where applicable:

- Follow the project’s supported Python version.
- Use consistent formatting and linting.
- Maintain appropriate type annotations.
- Validate external input.
- Handle file operations and exceptions safely.
- Avoid unsafe deserialization and dynamic execution.
- Preserve encoding and newline conventions where relevant.

### 6.4 Frontend

Frontend contributions must consider:

- Responsive behavior.
- Semantic HTML.
- Keyboard accessibility.
- Accessible labels and form errors.
- Focus management.
- Input validation.
- Loading, empty and error states.
- Browser compatibility.
- Safe rendering of user-supplied content.
- Consistency with the established design system.

### 6.5 Backend

Backend contributions must consider:

- Authentication and authorization.
- Input validation.
- Database transaction safety.
- Secure error handling.
- Rate limiting where applicable.
- Request and response consistency.
- Logging and audit requirements.
- File upload and download security.
- Resource cleanup and timeout behavior.

### 6.6 Documentation

Documentation contributions must:

- Use accurate technical terminology.
- Match actual repository behavior.
- Avoid unsupported release, security or compliance claims.
- Include valid links and references.
- Identify prerequisites and limitations.
- Avoid exposing credentials or private information.
- Follow the project’s Markdown conventions.

—

## 7. Pull Request Requirements

Every authorized pull request must satisfy the applicable requirements below.

### 7.1 General Requirements

A pull request must:

- Reference the relevant issue or written authorization.
- Describe the proposed changes and explain their purpose.
- Identify affected files, components, APIs and workflows.
- Include appropriate tests or validation evidence.
- Pass applicable required automated checks.
- Address relevant security and dependency concerns.
- Avoid unrelated changes and unexplained file deletions.
- Preserve existing functionality unless a change is explicitly approved.
- Receive the required maintainer review and merge approval.

### 7.2 Restricted Changes

Changes involving the following areas require explicit, specific authorization.

| Restricted area | Examples |
|—|—|
| `.github/workflows/` | CI/CD, release and automation workflows |
| Authentication and Authorization | Login, sessions, permissions and access control |
| Security Middleware | Security headers, validation, rate limiting and request protection |
| Dependency Manifests | `package.json`, `package-lock.json`, Python dependency manifests and lockfiles |
| Deployment Configuration | Hosting, deployment pipelines and production settings |
| API Contracts | Endpoint definitions, request schemas and response formats |
| Database | Schema changes, migrations and data imports |
| Repository Governance | `LICENSE`, `SECURITY.md` and governance documents |
| Repository Security | Branch protection, rulesets and security settings |
| Application Configuration | Environment templates and runtime configuration |
| Secrets and Credentials | Secret stores, credentials and token configuration |
| Release Management | Release workflows, version tags and publication configuration |

Authorization to modify one restricted area does not grant permission to modify another.

### 7.3 Change Scope

Contributors must keep pull requests focused on the approved task.

Each pull request should:

1. Contain only relevant changes.
2. Identify potentially breaking behavior.
3. Document required migration or configuration changes.
4. Include relevant validation results.
5. Explain known limitations.
6. Avoid unexplained generated files or binary artifacts.
7. Identify new or changed dependencies.
8. Identify affected deployment or operational processes.

Additional changes require separate authorization when they materially expand the approved scope.

### 7.4 Pull Request Description Template

```markdown
## Summary

Describe the approved change and its purpose.

## Authorization

- Authorization reference:
- Approver:
- Approved scope:

## Affected Components

- [ ] Frontend
- [ ] Backend
- [ ] API
- [ ] Database
- [ ] Documentation
- [ ] CI/CD
- [ ] Security
- [ ] Dependencies
- [ ] Other

## Implementation

Describe the implementation and relevant design decisions.

## Validation

List the commands and checks actually executed.

## Security and Privacy

Describe relevant security or privacy implications.

## Compatibility

Identify breaking changes or compatibility considerations.

## Migration

Document required migration or configuration actions.

## Known Limitations

Identify unresolved issues and limitations.

## Checklist

- [ ] Changes remain within the authorized scope.
- [ ] Relevant tests have been executed.
- [ ] No secrets or sensitive records are included.
- [ ] Dependencies and configuration changes are documented.
- [ ] The complete diff has been reviewed.
- [ ] Required approvals have been obtained.
```

—

## 8. Dependabot and Automated Contributions

MedOrbits may permit Dependabot to submit dependency updates under a restricted, auditable automation policy.

Automated contributions remain subject to repository permissions, configured review requirements and applicable validation controls.

### 8.1 Dependabot Requirements

1. Pull requests must originate from the expected Dependabot identity.
2. Updates must remain within the approved dependency-update scope.
3. Required dependency, compatibility and security checks must pass.
4. Required review and merge controls must remain enabled.
5. Unexpected workflow changes, lockfile manipulation or unrelated modifications must be investigated.
6. Failed, suspicious or out-of-scope updates must not be merged automatically.
7. Major dependency upgrades must receive appropriate compatibility review.
8. The final dependency resolution must be inspected.
9. Relevant security advisories must be evaluated.
10. Lockfile consistency must be verified.

### 8.2 Automation Authorization

A Dependabot identity is not a substitute for authorization.

Automated contributions must operate within explicitly configured policies and the minimum permissions necessary for their approved purpose.

Do not grant Dependabot unrestricted write access or credentials merely to simplify dependency updates.

### 8.3 Other Automated Systems

Other bots, integrations and external services must:

- Have an identified owner.
- Operate under approved repository permissions.
- Have a clearly defined purpose and scope.
- Use appropriately restricted credentials.
- Preserve auditable activity records where available.
- Follow the same applicable validation and review requirements.
- Avoid unauthorized access to production systems.
- Avoid bypassing required reviews or branch protections.

Automation must not independently bypass authorization, approval or security controls.

### 8.4 CI/CD Automation

Changes to automated workflows require specific authorization.

Workflow contributions must be reviewed for:

- Token permissions.
- Third-party action references.
- Commit SHA pinning where required by policy.
- Secret exposure.
- Untrusted pull request execution.
- Artifact integrity.
- Dependency installation behavior.
- Branch and environment protection.
- Deployment permissions.
- Workflow trigger security.

A passing workflow run does not establish that the workflow is secure.

—

## 9. Security and Repository Integrity

All contributors and maintainers must protect the confidentiality, integrity and availability of MedOrbits.

### 9.1 Required Security Practices

- Never commit passwords, API keys, private keys, access tokens or other secrets.
- Apply least-privilege permissions to users, bots and integrations.
- Preserve commit history and investigate unexplained changes.
- Keep required security checks and branch protections enabled.
- Review dependency changes before approval.
- Use reproducible builds and committed lockfiles where applicable.
- Protect production credentials and deployment environments.
- Maintain appropriate backups and recovery mechanisms before risky operations.
- Review destructive commands before execution.
- Validate changes before deployment.
- Avoid exposing personal, student, applicant or other sensitive information in test data.
- Never include real production records in public issues, pull requests or test fixtures.
- Do not disable security monitoring without appropriate authorization.

### 9.2 Database and Production Safety

Database-related contributions require explicit database-specific authorization.

Such contributions must:

- Document schema and migration implications.
- Include appropriate validation and rollback considerations.
- Avoid unapproved production data modifications.
- Protect database credentials and connection strings.
- Preserve data integrity and access-control requirements.
- Document backup and recovery considerations where applicable.
- Use authorized development or test environments.
- Avoid exposing applicant or user information in logs.

### 9.3 File and Document Security

Contributions involving uploaded documents or file processing must consider:

- File type and content validation.
- File size restrictions.
- Safe file naming.
- Storage access restrictions.
- Authorization checks for downloads.
- Protection against path traversal.
- Safe handling of untrusted file contents.
- Malware scanning where applicable.
- Retention and deletion requirements.
- Auditability of sensitive document operations.

### 9.4 Suspicious Activity and Security Incidents

If suspicious repository activity is detected:

1. Stop the affected workflow or deployment when safe to do so.
2. Preserve commit hashes, timestamps, logs and changed-file lists.
3. Secure potentially compromised accounts and credentials.
4. Review repository access, tokens, authorized applications and automation.
5. Revoke exposed or compromised credentials where appropriate.
6. Restore files only after identifying a trustworthy recovery point.
7. Document the incident and corrective actions.
8. Follow the project’s security reporting procedure.

Do not accuse a contributor of malicious activity solely because a commit, username or automated action is unfamiliar.

—

## 10. Testing and Validation

Contributions must be validated using checks appropriate to the modified components.

### 10.1 Validation Principles

- Run relevant tests before submitting a pull request.
- Report commands and results accurately.
- Identify tests that were not executed.
- Do not hide or suppress failing checks.
- Do not claim complete coverage based on partial test execution.
- Investigate unexpected warnings and errors.
- Use appropriate test data.
- Avoid executing destructive tests against production resources.

### 10.2 Recommended Validation Categories

| Validation area | Expected purpose |
|—|—|
| Syntax Validation | Identify invalid source code and configuration |
| Linting | Detect code-quality issues |
| Formatting | Maintain consistent source formatting |
| Type Checking | Identify type inconsistencies |
| Unit Tests | Validate isolated functionality |
| Integration Tests | Validate component interactions |
| Database Tests | Validate persistence and migration behavior |
| API Tests | Validate endpoint contracts and authorization |
| Security Checks | Identify applicable security risks |
| Dependency Audits | Review dependency vulnerabilities |
| Build Checks | Verify applicable build configurations |
| End-to-End Tests | Validate important user workflows |
| Accessibility Tests | Identify relevant accessibility defects |
| Documentation Checks | Validate Markdown and documentation structure |

### 10.3 MedOrbits Validation Commands

Use only commands supported by the current repository scripts.

Examples include:

```bash
npm run lint
npm run typecheck
npm test
npm run test:node
npm run test:db
npm run test:vitest:ci
npm run test:e2e
npm run test:coverage
```

Do not assume that every command is available in every workspace or development environment.

Check the relevant `package.json` before executing scripts.

### 10.4 Test Evidence

Where practical, record:

- Command executed.
- Runtime and relevant environment.
- Test suite or component.
- Execution result.
- Failed or skipped tests.
- Known limitations.
- Relevant CI run or report reference.

Never claim that tests passed unless the corresponding execution evidence exists.

—

## 11. Review and Merge Policy

A pull request may be merged only when all applicable requirements have been satisfied.

### 11.1 Merge Approval Checklist

- [ ] Explicit authorization is recorded.
- [ ] The change remains within the approved scope.
- [ ] Required status checks have passed.
- [ ] Required review approvals have been obtained.
- [ ] Security and dependency findings have been addressed.
- [ ] No unresolved blocking review comments remain.
- [ ] No unexplained destructive changes are present.
- [ ] The merger has the necessary repository permissions.
- [ ] Restricted changes have received their specific approval.
- [ ] The final changed-file list has been reviewed.
- [ ] Required migration and compatibility instructions are documented.
- [ ] Relevant release documentation has been updated where required.

Passing CI does not authorize a merge.

Approval does not override a failed required security check.

### 11.2 Branch Protection

Where supported, enforce the contribution and merge requirements through GitHub branch protection or repository rulesets.

Recommended controls include:

- Required pull requests.
- Required approving reviews.
- Required status checks.
- Restrictions on direct pushes.
- Restrictions on force pushes and branch deletion.
- Required conversation resolution.
- Appropriate administrative access restrictions.
- Restrictions on bypassing required checks.
- Protected deployment environments where applicable.

Written policy should be supported by technical controls wherever practical.

### 11.3 Merge Authority

Only an account with appropriate repository permissions and required approvals may merge a pull request.

Contributors must not merge their own changes unless the repository owner has explicitly authorized that arrangement and repository controls permit it.

### 11.4 Release Authority

Permission to contribute code does not automatically authorize:

- Creating official release tags.
- Publishing GitHub releases.
- Publishing packages.
- Deploying to staging or production.
- Changing production configuration.
- Executing database migrations in production.

These operations require their own applicable authorization.

—

## 12. Reporting Unauthorized Changes

Report unauthorized commits, unexpected deletions, suspicious workflow modifications and unfamiliar repository access through an authorized project communication channel.

Where applicable:

- Record the commit SHA and affected branch.
- Preserve the changed-file list and relevant logs.
- Record relevant timestamps and available activity references.
- Avoid merging, force-pushing or deleting evidence.
- Notify an authorized repository maintainer.
- Follow `SECURITY.md` if a vulnerability or credential exposure is involved.

Do not publish secret values, personal information or sensitive vulnerability details in public issues.

### 12.1 Evidence Preservation

Do not destroy or modify relevant evidence before an authorized review.

Any recovery or rollback operation must be performed by an appropriately authorized person after considering the integrity of the repository and the possibility of additional compromise.

### 12.2 Reporting Confidential Information

If a report contains credentials, personal information or a security vulnerability:

- Do not include the sensitive information in a public issue.
- Use an approved private reporting channel.
- Share only the minimum necessary information.
- Follow the relevant security and privacy procedures.

—

## 13. Enforcement

Violations of this policy may result in proportionate corrective action, including:

- Rejection or closure of unauthorized pull requests.
- Suspension or revocation of repository access.
- Disabling or restricting affected automation.
- Reverting unauthorized changes after preserving evidence and reviewing recovery options.
- Credential rotation and account-security measures.
- Further incident response when unauthorized access or security compromise is suspected.

Any enforcement action must:

- Be performed by a person with appropriate authority.
- Be proportionate to the circumstances.
- Preserve relevant evidence where appropriate.
- Follow applicable laws and platform rules.
- Avoid unnecessary disclosure of personal or confidential information.

This policy does not replace GitHub access controls, applicable licenses, legal obligations or organizational security requirements.

—

## 14. Contributor Checklist

Use this checklist before starting work, submitting a pull request and requesting a merge.

### 14.1 Before Starting Work

- [ ] I have obtained explicit written permission.
- [ ] I understand the approved task and scope.
- [ ] I have identified the permitted repository and target branch.
- [ ] I have reviewed the relevant project documentation.
- [ ] I understand the applicable security requirements.
- [ ] I will not expose credentials or sensitive information.
- [ ] I will request additional approval before expanding the scope.
- [ ] I understand any restrictions on production or database access.

### 14.2 Before Submitting Changes

- [ ] My changes are limited to the approved task.
- [ ] I have run applicable validation checks.
- [ ] I have reviewed the complete changed-file list.
- [ ] I have documented relevant risks and limitations.
- [ ] I have included the authorization reference.
- [ ] I have not included secrets or sensitive records.
- [ ] I have not included unrelated changes or unapproved generated artifacts.
- [ ] I have reviewed dependency and configuration changes.
- [ ] I have documented breaking changes and migration requirements where applicable.

### 14.3 Before Merging

- [ ] Required automated checks have passed.
- [ ] Required review approvals are present.
- [ ] No unauthorized or unexplained changes remain.
- [ ] Restricted changes have received specific approval.
- [ ] Required migration and compatibility instructions are documented.
- [ ] The merger is authorized to perform the operation.
- [ ] Release and deployment permissions have been checked separately where relevant.

—

## 15. Contact and Governance

For contribution authorization, use the repository’s official issue tracker or another communication channel designated by the repository owner.

For security concerns, follow the instructions in `SECURITY.md`, where available.

### 15.1 Governance Summary

| Governance item | Requirement |
|—|—|
| Contribution Authorization | Explicit written permission required |
| Scope | Limited to the approved task |
| External Contributions | Prior authorization required |
| Automated Contributions | Explicitly configured and restricted |
| Pull Request Review | Required where applicable |
| Merge Authority | Limited to authorized accounts |
| Deployment Authority | Separately authorized |
| Production Data Access | Explicitly restricted |
| Security Requirements | Mandatory |
| Repository Integrity | Must be preserved |
| Default Authorization Decision | Deny until approved |

### 15.2 Policy Maintenance

This document should be reviewed when:

- Repository ownership or delegated authority changes.
- Contribution or branch protection rules change.
- New automation systems are introduced.
- Security or privacy requirements materially change.
- Development architecture changes.
- New deployment or production access processes are introduced.
- Material policy inconsistencies are identified.

Policy revisions must be approved by the repository owner or an appropriately authorized representative.

### 15.3 Final Governance Principle

**Protect the codebase. Preserve the history. Verify every change. Authorize every contribution. Merge only what is approved.**

—

<p align=“center”>
  <strong>🔐 Permission First | 🛡️ Security Always | 🚀 Responsible Development</strong>
  <br><br>
  <strong>MedOrbits Global</strong>
  <br>
  Building trusted digital opportunities through accountable collaboration.
  <br><br>
  <em>Study | Work | Grow</em>
</p>
