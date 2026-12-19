# Contributing to MedOrbits

<p align=“center”>
  <strong>🔐 Permission First · 🛡️ Security Always · ✅ Approval Required</strong>
</p>

Welcome to **MedOrbits**, an education, medical admissions, career guidance and global opportunities platform.

MedOrbits values responsible collaboration, engineering quality, transparency, security and repository integrity.

All contributions must comply with the authorization, security, review and governance requirements established in this document.

> [!IMPORTANT]
> **STRICT CONTRIBUTION POLICY: NO PERMISSION, NO CONTRIBUTION.**
>
> No individual, bot, automation, integration or external service may make an unauthorized contribution to MedOrbits.
>
> Explicit written authorization from the repository owner or an appropriately delegated maintainer is required before undertaking work intended for submission to this repository.
>
> Public repository visibility, technical access or the ability to submit a pull request does not constitute authorization.

—

## Table of Contents

1. [Contribution Authorization](#1-contribution-authorization)
2. [Who May Contribute](#2-who-may-contribute)
3. [Permission Request Procedure](#3-permission-request-procedure)
4. [Prohibited Activities](#4-prohibited-activities)
5. [Pull Request Requirements](#5-pull-request-requirements)
6. [Dependabot and Automated Contributions](#6-dependabot-and-automated-contributions)
7. [Security and Repository Integrity](#7-security-and-repository-integrity)
8. [Review and Merge Policy](#8-review-and-merge-policy)
9. [Reporting Unauthorized Changes](#9-reporting-unauthorized-changes)
10. [Enforcement](#10-enforcement)
11. [Contributor Checklist](#11-contributor-checklist)
12. [Contact and Governance](#12-contact-and-governance)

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

**No response means no authorization.**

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

—

## 2. Who May Contribute

Contributions are limited to the following categories, subject to the applicable authorization and repository permission requirements.

| Contributor | Authorization requirement |
|—|—|
| Repository Owner | May manage the repository subject to applicable security and organizational controls. |
| Designated Maintainer | Must possess appropriate delegated authority for the proposed change. |
| External Contributor | Must obtain prior authorization for the intended contribution. |
| Dependabot | May submit dependency-update pull requests only within explicitly configured automation policies. |
| Other Bots and Integrations | Must be specifically authorized and restricted to their approved scope. |
| Unknown or Unauthorized Accounts | Must not receive write access or modify protected project branches. |

### 2.1 Separate Permission Levels

The following permissions must be treated independently:

- **Repository access:** Permission to access repository resources.
- **Contribution authorization:** Permission to undertake a specified contribution.
- **Review authority:** Permission to review and approve changes.
- **Merge authority:** Permission to merge changes.
- **Administrative authority:** Permission to manage repository settings, access and security controls.

Permission to submit a pull request does not automatically grant permission to merge it.

Repository access, contribution authorization, review authority and merge authority are separate privileges.

—

## 3. Permission Request Procedure

Before beginning an authorized contribution, follow this procedure:

1. Open an issue or use an official project communication channel.
2. Describe the problem, proposed solution, affected files and intended outcome.
3. Identify relevant security, dependency, database, API or deployment implications.
4. Request explicit written authorization.
5. Wait for approval before undertaking repository modifications.
6. Complete only the approved scope.
7. Run the applicable validation checks.
8. Submit the changes through the approved contribution process.

Do not begin repository modifications on the assumption that approval will be granted later.

### 3.1 Scope Changes

If the requested scope changes materially, obtain additional authorization before proceeding.

If additional defects or improvement opportunities are discovered:

- Document the finding separately.
- Avoid making unrelated modifications.
- Request approval for the additional work.
- Keep the original contribution within its approved scope.

—

## 4. Prohibited Activities

Without explicit authorization, the following activities are prohibited:

### 4.1 Repository Modification

- Direct pushes to protected branches.
- Unauthorized pull requests or repository modifications.
- Unauthorized merges, rebases, cherry-picks or history rewrites.
- Force-pushing or deleting branches and tags.
- Deleting, replacing, renaming or moving project files.
- Introducing unrelated changes outside the approved scope.

### 4.2 Repository Administration

- Modifying repository permissions, collaborators, teams or rulesets.
- Changing branch protection or repository security settings.
- Changing GitHub Actions workflows or deployment settings.
- Disabling required reviews, status checks or security controls.
- Changing repository ownership or administrative configuration.

### 4.3 Security and Configuration

- Introducing unapproved dependencies, scripts, binaries or executable artifacts.
- Modifying environment variables, credentials, secrets or access tokens.
- Changing authentication, authorization or security middleware.
- Modifying database schemas, API contracts or production configuration.
- Using another person’s account, token, credentials or identity.
- Circumventing authorization through bots, integrations, forks or alternate branches.

### 4.4 Operational Misuse

- Disabling tests or security scans to bypass review requirements.
- Running destructive database operations without authorization.
- Modifying production data without explicit approval.
- Deploying unapproved changes.
- Circumventing required approvals or repository security controls.

A technically successful operation is not evidence of authorization.

—

## 5. Pull Request Requirements

Every authorized pull request must satisfy the applicable requirements below.

### 5.1 General Requirements

A pull request must:

- Reference the relevant issue or written authorization.
- Describe the proposed changes and explain their purpose.
- Identify affected files, components, APIs and workflows.
- Include appropriate tests or validation evidence.
- Pass all applicable required automated checks.
- Address relevant security and dependency concerns.
- Avoid unrelated changes and unexplained file deletions.
- Preserve existing functionality unless a change is explicitly approved.
- Receive the required maintainer review and merge approval.

### 5.2 Restricted Changes

Changes involving the following areas require explicit, specific authorization:

| Restricted area | Examples |
|—|—|
| `.github/workflows/` | CI/CD, release and automation workflows |
| Authentication and Authorization | Login, sessions, permissions and access control |
| Security Middleware | Security headers, validation, rate limiting and request protection |
| Dependency Manifests | `package.json`, `package-lock.json`, `requirements.txt` and lockfiles |
| Deployment Configuration | Hosting, deployment pipelines and production settings |
| API Contracts | Endpoint definitions, request schemas and response formats |
| Database | Schema changes, migrations and data imports |
| Repository Governance | `LICENSE`, `SECURITY.md` and governance documents |
| Repository Security | Branch protection, rulesets and security settings |
| Application Configuration | Environment templates and runtime configuration |

Authorization to modify one restricted area does not grant permission to modify another.

### 5.3 Change Scope

Contributors must keep pull requests focused on the approved task.

Each pull request should:

1. Contain only relevant changes.
2. Identify potentially breaking behavior.
3. Document required migration or configuration changes.
4. Include relevant validation results.
5. Explain known limitations.
6. Avoid unexplained generated files or binary artifacts.

Additional changes require separate authorization when they materially expand the approved scope.

—

## 6. Dependabot and Automated Contributions

MedOrbits may permit Dependabot to submit dependency updates under a restricted, auditable automation policy.

Automated contributions remain subject to repository permissions, configured review requirements and applicable validation controls.

### 6.1 Dependabot Requirements

1. Pull requests must originate from the expected Dependabot identity.
2. Updates must remain within the approved dependency-update scope.
3. Required dependency, compatibility and security checks must pass.
4. Required review and merge controls must remain enabled.
5. Unexpected workflow changes, lockfile manipulation or unrelated modifications must be investigated.
6. Failed, suspicious or out-of-scope updates must not be merged automatically.
7. Major dependency upgrades must receive appropriate compatibility review.

### 6.2 Automation Authorization

A Dependabot identity is not a substitute for authorization.

Automated contributions must operate within explicitly configured policies and the minimum permissions necessary for their approved purpose.

Do not grant Dependabot unrestricted write access or credentials merely to simplify dependency updates.

### 6.3 Other Automated Systems

Other bots, integrations and external services must:

- Have an identified owner.
- Operate under approved repository permissions.
- Have a clearly defined purpose and scope.
- Use appropriately restricted credentials.
- Preserve auditable activity records where available.
- Follow the same applicable validation and review requirements.

Automation must not independently bypass authorization, approval or security controls.

—

## 7. Security and Repository Integrity

All contributors and maintainers must protect the confidentiality, integrity and availability of MedOrbits.

### 7.1 Required Security Practices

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

### 7.2 Database and Production Safety

Database-related contributions require explicit database-specific authorization.

Such contributions must:

- Document schema and migration implications.
- Include appropriate validation and rollback considerations.
- Avoid unapproved production data modifications.
- Protect database credentials and connection strings.
- Preserve data integrity and access-control requirements.
- Document backup and recovery considerations where applicable.

### 7.3 Suspicious Activity and Security Incidents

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

## 8. Review and Merge Policy

A pull request may be merged only when all applicable requirements have been satisfied.

### 8.1 Merge Approval Checklist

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

Passing CI does not authorize a merge.

Approval does not override a failed required security check.

### 8.2 Branch Protection

Where supported, enforce the contribution and merge requirements through GitHub branch protection or repository rulesets.

Recommended controls include:

- Required pull requests.
- Required approving reviews.
- Required status checks.
- Restrictions on direct pushes.
- Restrictions on force pushes and branch deletion.
- Required conversation resolution.
- Appropriate administrative access restrictions.

Written policy should be supported by technical controls wherever practical.

### 8.3 Merge Authority

Only an account with appropriate repository permissions and required approvals may merge a pull request.

Contributors must not merge their own changes unless the repository owner has explicitly authorized that arrangement and the repository’s controls permit it.

—

## 9. Reporting Unauthorized Changes

Report unauthorized commits, unexpected deletions, suspicious workflow modifications and unfamiliar repository access through an authorized project communication channel.

Where applicable:

- Record the commit SHA and affected branch.
- Preserve the changed-file list and relevant logs.
- Record relevant timestamps and available activity references.
- Avoid merging, force-pushing or deleting evidence.
- Notify an authorized repository maintainer.
- Follow `SECURITY.md` if a vulnerability or credential exposure is involved.

Do not publish secret values, personal information or sensitive vulnerability details in public issues.

### 9.1 Evidence Preservation

Do not destroy or modify relevant evidence before an authorized review.

Any recovery or rollback operation must be performed by an appropriately authorized person after considering the integrity of the repository and the possibility of additional compromise.

—

## 10. Enforcement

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

## 11. Contributor Checklist

Use this checklist before starting work, submitting a pull request and requesting a merge.

### 11.1 Before Starting Work

- [ ] I have obtained explicit written permission.
- [ ] I understand the approved task and scope.
- [ ] I have identified the permitted repository and target branch.
- [ ] I have reviewed the relevant project documentation.
- [ ] I understand the applicable security requirements.
- [ ] I will not expose credentials or sensitive information.
- [ ] I will request additional approval before expanding the scope.

### 11.2 Before Submitting Changes

- [ ] My changes are limited to the approved task.
- [ ] I have run the applicable validation checks.
- [ ] I have reviewed the complete changed-file list.
- [ ] I have documented relevant risks and limitations.
- [ ] I have included the authorization reference.
- [ ] I have not included unrelated changes or unapproved generated artifacts.
- [ ] I have reviewed dependency and configuration changes.

### 11.3 Before Merging

- [ ] Required automated checks have passed.
- [ ] Required review approvals are present.
- [ ] No unauthorized or unexplained changes remain.
- [ ] Restricted changes have received specific approval.
- [ ] Required migration and compatibility instructions are documented.
- [ ] The merger is authorized to perform the operation.

—

## 12. Contact and Governance

For contribution authorization, use the repository’s official issue tracker or another communication channel designated by the repository owner.

For security concerns, follow the instructions in `SECURITY.md`, where available.

### 12.1 Policy Summary

| Governance item | Requirement |
|—|—|
| Contribution Authorization | Explicit written permission required |
| Scope | Limited to the approved task |
| External Contributions | Prior authorization required |
| Automated Contributions | Explicitly configured and restricted |
| Pull Request Review | Required where applicable |
| Merge Authority | Limited to authorized accounts |
| Security Requirements | Mandatory |
| Repository Integrity | Must be preserved |
| Default Authorization Decision | Deny until approved |

### 12.2 Final Governance Principle

**Protect the codebase. Preserve the history. Verify every change. Authorize every contribution. Merge only what is approved.**

—

<p align=“center”>
  <strong>🔐 Permission First · 🛡️ Security Always · 🚀 Responsible Development</strong>
  <br><br>
  <strong>MedOrbits</strong>
  <br>
  Building trusted digital opportunities through accountable collaboration.
  <br><br>
  <em>Study · Work · Grow</em>
</p>
