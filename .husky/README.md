
# MedOrbits Git Hooks

**Version:** 3.0.0  
**Directory:** `.husky/`  
**Purpose:** Automated repository quality checks and Git workflow protection.

—

## 1. Overview

MedOrbits uses Git hooks to validate changes at important stages of the development lifecycle.

The hooks help prevent:

- Invalid commit messages.
- Accidental commits of environment secrets.
- Common private-key and credential exposure.
- JavaScript syntax errors.
- Invalid package configuration.
- Unreviewed dependency changes.
- Incomplete repository validation.

Git hooks provide an additional quality-control layer. They do not replace GitHub Actions, application tests, security audits, or deployment checks.

## 2. Hook Inventory

| Hook | Execution point | Purpose |
|—|—|—|
| `pre-commit` | Before commit | Validate staged changes |
| `commit-msg` | After message entry | Enforce commit-message conventions |
| `post-checkout` | After checkout | Inspect repository environment |
| `post-merge` | After merge | Inspect merged changes |
| `pre-push` | Before push | Validate outgoing changes |

### Hook responsibilities

#### `pre-commit`

Checks:

- Staged file availability.
- Whitespace errors.
- Environment files.
- Selected secret patterns.
- Merge conflict markers.
- Root `package.json`.
- JavaScript syntax.
- Dependency manifest changes.

A failed validation blocks the commit.

#### `commit-msg`

Checks:

- Commit message presence.
- Conventional Commit format.
- Header length.
- Description length.
- Merge and revert message exceptions.

A failed validation blocks the commit.

#### `post-checkout`

Reports:

- Current branch and commit.
- Node.js and npm availability.
- Python availability.
- Package manager and lockfiles.
- Environment configuration.
- Repository configuration.
- GitHub Actions workflows.

This hook is diagnostic and must not block checkout.

#### `post-merge`

Reports:

- Merge type.
- Changed files.
- Dependency manifest changes.
- Environment template changes.
- Package configuration.
- Python environment.
- CI/CD configuration.

This hook is diagnostic and must not block a completed merge.

#### `pre-push`

Checks:

- Remote configuration.
- Outgoing references.
- Working-tree state.
- Tracked environment files.
- Selected secret patterns in outgoing commits.
- Package configuration.
- Lockfile configuration.
- JavaScript syntax.
- CI/CD configuration.

A failed validation blocks the push.

—

## 3. Recommended Directory Structure

```text
.husky/
│
├── README.md
│
├── pre-commit
├── commit-msg
├── post-checkout
├── post-merge
└── pre-push
```

Keep each hook focused on one responsibility. Avoid placing application business logic or database operations inside Git hooks.

—

## 4. Requirements

Recommended development environment:

| Component | Requirement |
|—|—|
| Git | Version 2.30 or newer |
| Node.js | 22 or newer |
| npm | 10.8 or newer |
| Python | 3.10 or newer |
| Operating system | Linux, macOS, or compatible POSIX shell |

Some checks are skipped or reported as unavailable if the corresponding runtime is not installed.

The Git hooks use POSIX shell syntax. Node.js is required for JavaScript syntax and package validation.

—

## 5. Installation

### Step 1: Verify Git

```sh
git —version
```

### Step 2: Verify Node.js

```sh
node —version
npm —version
```

### Step 3: Verify hook files

```sh
ls -la .husky/
```

### Step 4: Set executable permissions

```sh
chmod +x .husky/pre-commit
chmod +x .husky/commit-msg
chmod +x .husky/post-checkout
chmod +x .husky/post-merge
chmod +x .husky/pre-push
```

Working Copy may not expose all Unix permission controls. Confirm executable file modes in Git before relying on hooks.

### Step 5: Configure Husky

If the repository uses Husky, configure its installation using the version-compatible setup documented for the installed Husky version.

For Husky 9, the typical package script is:

```json
{
  “scripts”: {
    “prepare”: “husky”
  }
}
```

Do not add another Husky installation mechanism without checking the existing package configuration.

—

## 6. Commit Workflow

Recommended workflow:

```sh
git status —short
git add .
git diff —cached
git commit
```

The following checks run automatically when the corresponding hooks are installed:

1. `pre-commit`
2. `commit-msg`

If validation fails:

1. Read the reported error.
2. Correct the affected file.
3. Stage the corrected file.
4. Review the staged diff again.
5. Retry the commit.

Do not bypass a failed security check simply to complete a commit.

—

## 7. Push Workflow

Recommended sequence:

```sh
git status —short
git log -5 —oneline
git diff origin/main...HEAD
git push origin main
```

Replace `main` with the intended branch.

The `pre-push` hook runs before Git sends the outgoing references to the remote.

A successful hook does not guarantee that the remote will accept the push. Branch protection, authentication, CI requirements, and remote policies still apply.

—

## 8. Commit Message Convention

Use Conventional Commits.

Format:

```text
type(scope): description
```

Examples:

```text
feat(auth): add student registration
fix(payment): correct payment verification
docs(api): update endpoint documentation
refactor(database): improve connection handling
test(admission): add eligibility tests
security(auth): strengthen token validation
ci(workflows): improve validation pipeline
chore(deps): update dependencies
```

Common types:

| Type | Purpose |
|—|—|
| `feat` | New feature |
| `fix` | Bug correction |
| `docs` | Documentation |
| `style` | Formatting |
| `refactor` | Code restructuring |
| `perf` | Performance improvement |
| `test` | Test changes |
| `build` | Build system |
| `ci` | CI/CD changes |
| `chore` | Maintenance |
| `security` | Security improvements |
| `revert` | Reverting changes |

Use a clear, concise description.

—

## 9. Security Policy

### Environment files

Do not commit:

```text
.env
.env.local
.env.development.local
.env.production.local
.env.test.local
```

Safe templates may be committed:

```text
.env.example
.env.template
.env.sample
```

Templates must contain placeholder values, never real credentials.

### Secrets

Never commit:

- Database passwords.
- JWT secrets.
- Razorpay secret keys.
- SMTP passwords.
- Cloud credentials.
- API tokens.
- Private SSH keys.
- Production access credentials.

If a secret is exposed:

1. Revoke or rotate it immediately.
2. Remove it from active application configuration.
3. Review repository history.
4. Follow the organization’s incident-response procedure.
5. Do not assume deleting the latest file removes a secret from Git history.

### Secret scanning limitations

The built-in hook checks selected credential patterns. It cannot detect every secret format or guarantee that a repository is secret-free.

Use a dedicated secret-scanning solution in CI.

—

## 10. Dependency Management

MedOrbits should use one clearly defined package manager.

Recognized lockfiles include:

| Package manager | Lockfile |
|—|—|
| npm | `package-lock.json` |
| npm shrinkwrap | `npm-shrinkwrap.json` |
| pnpm | `pnpm-lock.yaml` |
| Yarn | `yarn.lock` |
| Bun | `bun.lock` or `bun.lockb` |

Do not maintain multiple competing lockfiles without a documented reason.

For npm:

```sh
npm ci
npm test
npm run lint
npm audit
```

Only run dependency installation when explicitly intended and when the project environment permits it.

Do not automatically use `npm audit fix —force`; it can introduce breaking dependency changes.

—

## 11. Validation Commands

### Shell syntax

```sh
sh -n .husky/pre-commit
sh -n .husky/commit-msg
sh -n .husky/post-checkout
sh -n .husky/post-merge
sh -n .husky/pre-push
```

### Repository status

```sh
git status —short
git diff —check
git diff —cached —check
```

### JavaScript syntax

```sh
node —check server.js
```

For individual files:

```sh
node —check path/to/file.js
```

### Package validation

```sh
npm run validate
```

Run this only if the script exists in `package.json`.

### Full project validation

```sh
npm test
npm run lint
npm audit
```

Run only the commands supported by the actual repository configuration.

—

## 12. Troubleshooting

### Hook does not execute

Check:

```sh
git config —get core.hooksPath
```

Then verify:

```sh
ls -la .husky/
```

Confirm that the hook is installed through the project’s configured Husky version and that the executable bit is committed.

### Permission denied

On a suitable shell:

```sh
chmod +x .husky/pre-commit
```

Repeat for the affected hook.

### Commit blocked

Inspect:

```sh
git status —short
git diff —cached
git diff —cached —check
```

Correct the reported issue and stage the corrected file.

### Push blocked

Inspect:

```sh
git log -5 —oneline
git status —short
git diff origin/main...HEAD
```

Review the reported security or validation issue before retrying.

### Node.js unavailable

Install or select the project’s required Node.js version in an appropriate development environment. Do not assume Working Copy provides a complete Node.js runtime.

—

## 13. Working Copy on iOS

When editing through Working Copy:

1. Open the repository.
2. Navigate to `.husky/`.
3. Select the hook.
4. Replace the complete file contents.
5. Save the file.
6. Review the Git diff.
7. Commit the changes.

Important:

- Working Copy may not provide the same shell environment as a desktop terminal.
- Some hook execution and permission operations may require a compatible shell or Git environment.
- Do not assume a hook has executed merely because its file is present.
- Verify hook execution with an intentional, harmless test commit in a test branch.

—

## 14. Operational Safety Rules

The hooks must remain limited to validation and diagnostics.

They must not:

- Install or upgrade packages automatically.
- Modify application source files.
- Change environment configuration.
- Print secret values.
- Execute database migrations.
- Trigger production deployment.
- Rewrite Git history.
- Delete project files.
- Execute arbitrary Python scripts.

Any additional automation must be reviewed and explicitly authorized.

—

## 15. CI/CD Responsibilities

Git hooks provide local checks. GitHub Actions should perform the authoritative repository validation.

Recommended CI stages:

1. Dependency and lockfile validation.
2. JavaScript linting.
3. Unit tests.
4. Integration tests.
5. API validation.
6. Security audit.
7. Secret scanning.
8. Build validation.
9. Deployment approval.

Production deployment should require successful CI and the appropriate deployment authorization.

—

## 16. Maintenance

Review the hooks whenever:

- Node.js requirements change.
- The package manager changes.
- Husky is upgraded.
- The repository structure changes.
- New application modules are introduced.
- Security policies are updated.
- CI validation rules change.

Keep this README synchronized with the actual hook implementations.

—

## 17. Final Principle

**Local Git hooks are an early-warning and quality-control system, not a security boundary.**

MedOrbits must retain independent server-side validation, protected branches, CI security checks, access controls, backups, and deployment authorization.
