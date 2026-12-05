
# MedOrbits — Repository Hardening Standard

| Field | Value |
|—|—|
| Project | MedOrbits |
| Document type | Repository security and integrity standard |
| Document version | 2.0.0 |
| Status | Implementation checklist |
| Priority | High |
| Scope | Git integrity, source code, dependencies, CI/CD, secrets, configuration, database and deployment |
| Verification status | Not yet audited |

—

## 1. Purpose

This document defines the security and integrity requirements for maintaining the MedOrbits repository.

Its objectives are to:

- Protect existing source files and newly created files.
- Prevent accidental data loss.
- Reduce exposure of credentials and personal information.
- Improve dependency and application security.
- Maintain reliable builds and deployments.
- Establish repeatable repository recovery procedures.
- Record security findings and accepted risks.

This document is an implementation standard, not a security certification.

All potentially destructive operations must be reviewed before execution.

## 2. Core Security Principles

1. **Preserve first:** Create and verify a backup before destructive changes.
2. **Least privilege:** Give workflows, tokens, database accounts and deployment credentials only the permissions they require.
3. **No exposed secrets:** Never commit passwords, private keys, access tokens, API keys or production credentials.
4. **Review before modifying:** Inspect diffs, untracked files and conflict markers before merging or restoring.
5. **Automate validation:** Run appropriate checks before merging changes.
6. **Fail safely:** Stop deployments when mandatory validation fails.
7. **Document exceptions:** Record accepted risks, owners and remediation dates.
8. **Verify recovery:** Periodically test backup restoration in an isolated environment.
9. **Protect personal data:** Restrict access to student records, identity documents and application information.
10. **Maintain traceability:** Associate audit results with a commit hash and execution date.

## 3. Repository Integrity

### 3.1 Before making changes

- [ ] Confirm the repository root.
- [ ] Confirm the current branch.
- [ ] Record the current commit hash.
- [ ] Review `git status —short —branch`.
- [ ] Inspect staged and unstaged changes.
- [ ] Identify untracked files that must be preserved.
- [ ] Identify ignored files that must be preserved.
- [ ] Check for unresolved merge conflicts.
- [ ] Create an external backup when changes are risky.
- [ ] Verify backup archive integrity.
- [ ] Verify the backup can be extracted in an isolated test location when performing a recovery audit.

Read-only inspection commands:

```bash
git rev-parse —show-toplevel
git branch —show-current
git rev-parse HEAD
git status —short —branch
git diff —stat
git diff —cached —stat
git diff —name-only —diff-filter=U
git ls-files —others —exclude-standard
git ls-files —others —ignored —exclude-standard
```

Do not routinely execute:

```bash
git reset —hard
git clean -fd
git clean -fdx
```

These commands can permanently discard work or remove files that are not tracked by Git.

### 3.2 Conflict resolution

For every conflicted file:

1. Identify the base, incoming and current changes.
2. Compare both sides before editing.
3. Preserve valid additions from each side.
4. Check whether new files are untracked or ignored.
5. Reconcile the content before removing conflict markers.
6. Review the complete resulting file.
7. Stage only files that have been reviewed.
8. Run relevant tests.
9. Inspect the final staged diff.

Conflict markers include:

```text
<<<<<<<
=======
>>>>>>>
```

These strings can legitimately occur in documentation, fixtures and tests.

Do not automatically delete every occurrence. Investigate each match in context.

### 3.3 Safe restoration

Before restoring tracked files:

- [ ] Review the proposed changes.
- [ ] Verify that the backup is outside the repository.
- [ ] Confirm that the backup archive is readable.
- [ ] Confirm that new or untracked files are preserved.
- [ ] Identify the exact commit used as the restoration source.
- [ ] Check for untracked and ignored path obstructions.
- [ ] Obtain explicit confirmation before proceeding.

Restoring from `HEAD` discards staged and unstaged changes to targeted tracked files.

It is not the same as restoring a previous commit or recovering files that were already lost.

The `/ROLLBACK.sh` helper is intended for controlled tracked-file restoration. It must not be treated as a substitute for a tested backup recovery procedure.

### 3.4 Git integrity controls

- [ ] Protect the default branch.
- [ ] Require pull requests for protected-branch changes.
- [ ] Require appropriate reviews before merging.
- [ ] Require CI checks before merging.
- [ ] Restrict force pushes.
- [ ] Restrict branch deletion.
- [ ] Review repository collaborator permissions.
- [ ] Remove unused deploy keys and personal access tokens.
- [ ] Review GitHub Apps and connected integrations.
- [ ] Review repository rulesets periodically.

## 4. Secret Management

### 4.1 Prohibited repository contents

Do not commit:

- Production credentials or database passwords.
- Private keys or certificates containing private keys.
- Session secrets and authentication tokens.
- Cloud-provider credentials.
- Payment gateway secrets.
- Private webhook URLs or deployment hooks.
- SMTP passwords and email service tokens.
- AI provider API keys.
- User identity documents.
- Confidential student application records.
- Database dumps containing personal information.
- Production logs containing sensitive information.

### 4.2 Configuration practices

- [ ] Store local secrets in an ignored `.env` file.
- [ ] Commit a sanitized `.env.example` containing placeholders only.
- [ ] Read secrets from environment variables or an approved secret manager.
- [ ] Validate required environment variables at application startup.
- [ ] Never print secret values in application logs or CI output.
- [ ] Rotate credentials immediately if exposure is suspected.
- [ ] Remove exposed credentials from active use.
- [ ] Review Git history if a secret was committed.
- [ ] Restrict access to production environment variables.

Deleting a secret-containing file does not invalidate a leaked credential. Revoke or rotate the affected credential.

### 4.3 Suggested `.gitignore` entries

Review these entries against actual project requirements before applying them.

```gitignore
# Environment secrets
.env
.env.*
!.env.example

# Private credentials and certificates
*.pem
*.key
*.p12
*.pfx
secrets/
private/
credentials/

# Dependencies
node_modules/
.venv/
venv/
__pycache__/
*.py[cod]

# Generated output
coverage/
dist/
build/
*.log

# Operating system
.DS_Store
Thumbs.db
```

Do not ignore required source files, lockfiles, migrations, deployment configuration or approved public assets.

### 4.4 Secret incident response

If a secret is committed:

1. Stop using the exposed credential.
2. Revoke or rotate it.
3. Identify affected systems.
4. Review relevant Git history and logs.
5. Determine whether unauthorized access occurred.
6. Remove the exposed value from active source and configuration.
7. Review historical copies and backups.
8. Document the incident privately.

History rewriting may be necessary for sensitive exposures, but it requires a separate reviewed recovery and coordination plan. It is not a routine cleanup operation.

## 5. GitHub Actions Security

### 5.1 Workflow permissions

- [ ] Set workflow permissions to the minimum required.
- [ ] Prefer `contents: read` for validation workflows.
- [ ] Grant write permissions only to jobs that need them.
- [ ] Pin third-party actions to verified full commit SHAs where practical.
- [ ] Avoid executing untrusted pull-request code with privileged secrets.
- [ ] Do not expose deployment credentials to forked pull requests.
- [ ] Use protected environments for production deployments.
- [ ] Require review for sensitive workflow changes.
- [ ] Set appropriate job timeouts.
- [ ] Upload only necessary artifacts.
- [ ] Avoid uploading secrets, `.env` files or private documents.

Example:

```yaml
permissions:
  contents: read

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
```

Add these settings only where compatible with the workflow.

Workflows that publish releases, create pull requests or deploy may require carefully scoped additional permissions.

### 5.2 CI validation

The validation pipeline should include applicable checks for:

- [ ] JSON syntax.
- [ ] YAML syntax.
- [ ] JavaScript and Node.js syntax.
- [ ] Node.js tests.
- [ ] Python linting and tests.
- [ ] HTML and CSS quality.
- [ ] Dependency and vulnerability review.
- [ ] Secret detection.
- [ ] Conflict-marker detection.
- [ ] Broken internal links and asset references.
- [ ] API schema validation.
- [ ] Database migration validation.
- [ ] Production build validation.
- [ ] Deployment readiness.

A successful syntax check does not prove functional correctness or security.

### 5.3 Workflow isolation

- [ ] Use separate staging and production environments.
- [ ] Avoid sharing production secrets with test jobs.
- [ ] Avoid running untrusted code in privileged deployment contexts.
- [ ] Restrict production deployment to approved branches or releases.
- [ ] Record deployment commit hashes.
- [ ] Retain relevant build and deployment logs.
- [ ] Verify application health independently of deployment-hook success.

## 6. Dependency Security

- [ ] Commit the appropriate package-manager lockfile.
- [ ] Use reproducible installation commands in CI.
- [ ] Review dependency changes in pull requests.
- [ ] Enable Dependabot or another supported update mechanism.
- [ ] Run vulnerability audits.
- [ ] Investigate critical and high-severity findings.
- [ ] Remove unused packages only after verifying they are unnecessary.
- [ ] Test upgrades before deployment.
- [ ] Avoid blindly applying force upgrades.
- [ ] Review transitive dependencies.
- [ ] Review package lifecycle scripts before installing unfamiliar dependencies.

For the Node.js application:

```bash
node —version
npm —version
npm ci
npm audit
npm test
```

Run commands only when compatible with the project configuration and available scripts.

`npm audit` can return a nonzero exit code when vulnerabilities are found. Review the findings rather than suppressing the failure.

Do not replace the lockfile or force dependency upgrades without reviewing the resulting dependency tree and application compatibility.

## 7. Application Security

The following controls apply to the MedOrbits backend and web application.

### 7.1 HTTP security

- [ ] Enable appropriate security headers.
- [ ] Configure Content Security Policy for the actual application.
- [ ] Use HTTPS in production.
- [ ] Set secure cookie attributes where cookies are used.
- [ ] Configure CORS with explicit trusted origins.
- [ ] Apply rate limits to authentication and other sensitive endpoints.
- [ ] Limit request body sizes.
- [ ] Validate and normalize user input.
- [ ] Use parameterized database queries.
- [ ] Avoid exposing stack traces in production responses.
- [ ] Avoid exposing internal configuration or secrets.
- [ ] Configure trusted proxies correctly for the deployment environment.

Security headers must match the actual deployment architecture.

For example, `Strict-Transport-Security` should be sent only when the domain is served over HTTPS and the deployment is configured appropriately.

### 7.2 Authentication and authorization

- [ ] Hash passwords using a suitable password-hashing algorithm.
- [ ] Enforce authorization on every protected server-side operation.
- [ ] Do not trust client-supplied roles, user IDs or ownership claims.
- [ ] Rotate session identifiers after authentication.
- [ ] Apply expiration and revocation policies to sessions and tokens.
- [ ] Protect sensitive actions against CSRF where applicable.
- [ ] Use secure password reset and account recovery flows.
- [ ] Apply rate limits to login and recovery endpoints.
- [ ] Log security-relevant events without recording credentials.
- [ ] Test role-based access control.
- [ ] Test access to administrative endpoints.

### 7.3 File uploads and documents

- [ ] Allow only required file types.
- [ ] Validate file signatures where applicable, not only extensions.
- [ ] Enforce file-size limits.
- [ ] Generate server-side filenames.
- [ ] Store uploads outside publicly executable directories.
- [ ] Require authorization for private document downloads.
- [ ] Scan uploads when appropriate.
- [ ] Prevent path traversal.
- [ ] Prevent unsafe archive extraction.
- [ ] Apply retention and deletion policies to sensitive records.
- [ ] Prevent unauthorized access to student documents.
- [ ] Review download links for unintended public access.

### 7.4 Payment security

- [ ] Keep payment gateway secrets server-side.
- [ ] Verify payment signatures on the server.
- [ ] Validate payment amount and order ownership.
- [ ] Verify webhook signatures.
- [ ] Prevent duplicate payment processing.
- [ ] Record transaction references without logging sensitive payment credentials.
- [ ] Do not trust client-side payment success messages.
- [ ] Test failure, cancellation and refund flows.
- [ ] Restrict access to payment administration.

Payment status must be confirmed by trusted server-side verification, not by a browser redirect alone.

### 7.5 Logging and monitoring

- [ ] Use structured application logs.
- [ ] Avoid logging passwords, tokens, document contents or payment secrets.
- [ ] Restrict access to production logs.
- [ ] Record authentication and authorization failures.
- [ ] Monitor repeated failed login attempts.
- [ ] Monitor unexpected administrative actions.
- [ ] Configure log retention.
- [ ] Avoid exposing detailed internal errors to public users.

## 8. Database and Personal Data

PostgreSQL is the intended canonical application database for this project. Confirm the actual application configuration and migrations before making database changes.

### 8.1 Database controls

- [ ] Use a dedicated database account with restricted permissions.
- [ ] Keep database credentials out of source control.
- [ ] Use version-controlled schema migrations.
- [ ] Back up production data according to an approved schedule.
- [ ] Encrypt connections to remote database services.
- [ ] Restrict database network access.
- [ ] Avoid storing unnecessary personal information.
- [ ] Define retention, access and deletion rules.
- [ ] Test restoration in an isolated environment.
- [ ] Never use real sensitive production data in public test fixtures.
- [ ] Review database roles and privileges periodically.
- [ ] Monitor failed authentication and suspicious database activity.

### 8.2 Database recovery

A repository archive does not back up the database.

Database recovery must be handled separately.

- [ ] Define backup frequency.
- [ ] Define retention periods.
- [ ] Protect backup encryption keys.
- [ ] Restrict backup access.
- [ ] Test restoration using an isolated database.
- [ ] Document recovery objectives.
- [ ] Record the last successful recovery test.

Never run production migrations or destructive schema operations without a reviewed migration plan and a recoverable backup.

### 8.3 Personal data protection

MedOrbits may handle student applications, identity documents, academic records and contact information.

- [ ] Collect only necessary information.
- [ ] Restrict sensitive records to authorized users.
- [ ] Enforce access checks on every document request.
- [ ] Avoid exposing personal data in URLs.
- [ ] Avoid using production personal data in development.
- [ ] Define retention and deletion policies.
- [ ] Review access logs for sensitive records.
- [ ] Protect exports and downloadable reports.
- [ ] Document third-party data processing where applicable.

## 9. Deployment Hardening

Before production deployment:

- [ ] Confirm the intended branch.
- [ ] Confirm the exact commit hash.
- [ ] Verify required environment variables are configured.
- [ ] Confirm database connectivity.
- [ ] Review migration readiness.
- [ ] Run required tests.
- [ ] Run the production build.
- [ ] Check for unintended debug settings.
- [ ] Verify HTTPS and security headers.
- [ ] Check health endpoints.
- [ ] Review application logs.
- [ ] Confirm rollback instructions.
- [ ] Confirm backup availability.
- [ ] Avoid exposing administrative endpoints publicly without authorization.
- [ ] Verify the deployed application after release.
- [ ] Record deployment status and commit hash.

A successful deployment-hook request does not necessarily prove that the application is healthy.

Check deployment status and application health separately.

### 9.1 Render deployment controls

Where Render is used:

- [ ] Store production environment variables in the service configuration.
- [ ] Do not commit Render secrets or deployment hooks.
- [ ] Confirm the production branch.
- [ ] Confirm the build command.
- [ ] Confirm the start command.
- [ ] Review health-check configuration.
- [ ] Confirm database connectivity from the deployed service.
- [ ] Review deployment logs.
- [ ] Verify the application after deployment.
- [ ] Keep staging and production configuration separate.

Do not assume that a successful build proves the database, authentication, payment or document workflows are functioning.

## 10. Repository Audit Reports

Use reports under:

```text
tools/repository-reports/
```

Recommended report files:

| Report | Purpose |
|—|—|
| `summary.json` | Overall audit status |
| `api-routes.json` | API route inventory |
| `broken-references.json` | Broken paths and references |
| `broken-references.csv` | Spreadsheet-friendly reference findings |
| `conflict-markers.json` | Potential merge conflict markers |
| `parse-warnings.json` | Parser and syntax warnings |
| `references.json` | Discovered references |
| `dependency-edges.csv` | Dependency relationships |
| `duplicate-audit.json` | Potential duplicate files |

### 10.1 Report integrity

- [ ] Record the audit timestamp.
- [ ] Record the audited commit hash.
- [ ] Record the command or tool used.
- [ ] Record the actual execution result.
- [ ] Distinguish warnings from failures.
- [ ] Record excluded files and directories.
- [ ] Record known scanner limitations.
- [ ] Review findings before marking an audit successful.

Templates with empty findings are not evidence that the repository passed an audit.

Mark reports as verified only after running the corresponding checks and reviewing their results.

Do not fabricate successful audit results or mark unexecuted checks as passed.

## 11. Recommended Audit Sequence

Run checks in this order to reduce the risk of accidental data loss.

1. Inspect repository status and current commit.
2. Create and verify an external backup.
3. Inventory tracked, untracked and ignored files.
4. Check unresolved merge conflicts.
5. Validate JSON and YAML syntax.
6. Scan for potential conflict markers.
7. Inspect internal references and dependencies.
8. Run secret detection.
9. Review dependency vulnerabilities.
10. Review application configuration and access controls.
11. Execute tests and build validation.
12. Review the complete Git diff.
13. Stage only reviewed files.
14. Commit the reviewed changes.
15. Verify deployment health after release.

For every audit, record:

- Command or tool used.
- Execution date and time.
- Commit hash.
- Result.
- Findings.
- Accepted limitations.
- Follow-up owner.

## 12. Incident Response

If a secret, sensitive document or destructive change is discovered:

1. Stop the affected operation when safe to do so.
2. Preserve logs and the current repository state.
3. Revoke or rotate exposed credentials.
4. Determine affected commits, files, systems and users.
5. Restore files from a verified backup where necessary.
6. Validate the repaired repository before deployment.
7. Review logs for unauthorized activity.
8. Document the cause and preventive actions.
9. Assign remediation ownership.
10. Review whether additional notification or legal obligations apply.

Do not publish sensitive incident details in public issues or pull requests.

## 13. Completion Criteria

Repository hardening is complete only when applicable controls have been implemented and verified.

- [ ] A recovery backup exists and has been validated.
- [ ] Backup restoration has been tested in an isolated environment.
- [ ] No unresolved merge conflicts remain in the intended changeset.
- [ ] Required source and configuration files are preserved.
- [ ] Secret scanning has been completed and findings reviewed.
- [ ] Dependency vulnerabilities have been assessed.
- [ ] Required syntax checks pass.
- [ ] Required tests pass.
- [ ] Production build validation passes.
- [ ] Authorization and sensitive-file access have been reviewed.
- [ ] Database backup and recovery procedures are documented.
- [ ] Deployment and rollback procedures are documented.
- [ ] Audit reports reflect actual checks and their limitations.
- [ ] Outstanding risks have owners and remediation plans.

A checklist item must not be marked complete merely because a script or workflow exists.

## 14. Audit Record

Complete this section after an actual repository audit.

| Field | Value |
|—|—|
| Audit date | Not yet recorded |
| Audited commit | Not yet recorded |
| Auditor | Not yet recorded |
| Repository backup | Not yet verified |
| Database backup | Not yet verified |
| Backup restoration test | Not yet verified |
| Secret scan | Not yet recorded |
| Dependency audit | Not yet recorded |
| Syntax validation | Not yet recorded |
| Test results | Not yet recorded |
| Build result | Not yet recorded |
| Deployment verification | Not yet recorded |
| Open findings | Not yet recorded |
| Accepted risks | Not yet recorded |
| Follow-up owner | Not yet assigned |

## 15. Change History

| Version | Description |
|—|—|
| 1.0.0 | Initial repository hardening checklist |
| 2.0.0 | Expanded Git integrity, CI/CD, application, database, personal-data and deployment controls |

—

**Important:** This document defines a hardening procedure. It does not certify that the MedOrbits repository has been scanned, secured, tested or deployed successfully. Record only verified results as completed.
