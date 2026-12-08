
# MedOrbits — Git Hooks & Repository Protection

**Directory:** `.husky/`  
**Project:** MedOrbits  
**Version:** 3.x  
**Hook Manager:** Husky 9.x  
**Runtime:** POSIX Shell  
**Node.js:** >= 22  
**Package Manager:** npm >= 10.8

—

## 1. Overview

The `.husky/` directory contains Git hooks that automate local
repository validation and enforce development workflow policies.

The MedOrbits Git hooks system is designed to:

- Validate staged changes before committing.
- Enforce Conventional Commit messages.
- Detect accidentally staged sensitive files.
- Validate branch and history operations.
- Perform optional code-quality checks.
- Monitor repository changes.
- Protect against accidental remote branch deletion.
- Improve development consistency.
- Support local diagnostics and troubleshooting.

Git hooks provide an additional layer of protection.
They do not replace GitHub Actions, CI/CD validation,
branch protection or server-side security controls.

—

## 2. Directory Structure

```text
.husky/
│
├── _/                         # Husky-generated internal files
│
├── scripts/
│   ├── lib/
│   │   ├── common.sh
│   │   ├── environment.sh
│   │   ├── error-handler.sh
│   │   └── logging.sh
│   │
│   ├── validation/
│   │   ├── validate-branch.sh
│   │   ├── validate-commit.sh
│   │   ├── validate-staged.sh
│   │   ├── validate-secrets.sh
│   │   ├── validate-json.sh
│   │   ├── validate-config.sh
│   │   └── validate-repository.sh
│   │
│   ├── quality/
│   │   ├── lint.sh
│   │   ├── format.sh
│   │   ├── typecheck.sh
│   │   ├── python-check.sh
│   │   └── shell-check.sh
│   │
│   ├── security/
│   │   ├── secret-scan.sh
│   │   ├── dependency-audit.sh
│   │   ├── permissions-check.sh
│   │   └── sensitive-files.sh
│   │
│   └── utilities/
│       ├── changed-files.sh
│       ├── cleanup.sh
│       └── verify-tools.sh
│
├── pre-commit
├── prepare-commit-msg
├── commit-msg
├── applypatch-msg
├── post-commit
├── pre-push
├── post-checkout
├── post-merge
├── post-rewrite
│
├── config/
│   ├── hooks.json
│   ├── commit-rules.json
│   ├── branch-rules.json
│   ├── security-rules.json
│   └── validation-rules.json
│
├── logs/
│   └── .gitkeep
│
├── .gitignore
└── README.md
```

**Important:** The `_/` directory is managed by Husky.
Do not manually maintain or overwrite its generated files.
Its contents may change between Husky releases.

The scripts and configuration directories above describe
the intended architecture. Create each component when its
implementation is added to the repository.

—

## 3. Git Hook Responsibilities

| Hook | Responsibility | Can reject operation? |
|—|—|—|
| `pre-commit` | Validate staged changes | Yes |
| `prepare-commit-msg` | Inspect proposed commit message | Yes |
| `commit-msg` | Enforce commit message policy | Yes |
| `applypatch-msg` | Validate messages from `git am` | Yes |
| `post-commit` | Report completed commits | No |
| `pre-push` | Validate outgoing references | Yes |
| `post-checkout` | Report checkout activity | No |
| `post-merge` | Report completed merges | No |
| `post-rewrite` | Report rewritten history | No |

Post-operation hooks must not be treated as preventive
security controls because their Git operation has already
completed when they execute.

—

## 4. Installation

### Requirements

- Node.js 22 or later.
- npm 10.8 or later.
- Git.
- Husky 9.x.
- A POSIX-compatible shell.

### Install Husky

```bash
npm install —save-dev husky
```

Configure the root `package.json`:

```json
{
  “scripts”: {
    “prepare”: “husky”
  }
}
```

Initialize Husky:

```bash
npx husky init
```

If Husky has already been initialized, do not repeatedly
reinitialize it. Add or update the required hook files.

—

## 5. Hook Execution Order

### Commit workflow

```text
git commit
    |
    v
pre-commit
    |
    v
prepare-commit-msg
    |
    v
commit-msg
    |
    v
Commit created
    |
    v
post-commit
```

### Push workflow

```text
git push
    |
    v
pre-push
    |
    v
Remote receives push
```

### Checkout workflow

```text
git checkout / git switch
    |
    v
Checkout completed
    |
    v
post-checkout
```

### Merge workflow

```text
git merge
    |
    v
Merge completed
    |
    v
post-merge
```

### History rewrite workflow

```text
git rebase / git commit —amend
    |
    v
History rewritten
    |
    v
post-rewrite
```

—

## 6. Conventional Commit Policy

MedOrbits uses Conventional Commits.

### Required format

```text
type(scope): description
```

### Supported types

| Type | Purpose |
|—|—|
| `feat` | New functionality |
| `fix` | Bug fixes |
| `docs` | Documentation |
| `style` | Formatting and style |
| `refactor` | Code restructuring |
| `perf` | Performance improvements |
| `test` | Testing |
| `build` | Build system |
| `ci` | CI/CD changes |
| `chore` | Maintenance |
| `revert` | Reverting changes |
| `security` | Security improvements |

### Valid examples

```text
feat(auth): add secure registration
fix(api): resolve request validation issue
docs(readme): update installation instructions
security(core): strengthen access controls
test(database): add connection integration tests
refactor(api): improve controller organization
```

### Invalid examples

```text
updated code
fix bug
new feature
changes
test
```

### Subject policy

- Maximum subject length: 100 bytes.
- Description must not be empty.
- Subject must use an approved type.
- Scope is recommended.
- Commit body must be separated from the subject
  by a blank line.

—

## 7. Environment Configuration

The following environment variables are supported by
the current hook implementations.

| Variable | Default | Purpose |
|—|—|—|
| `MEDORBITS_HOOK_VERBOSE` | `0` | Detailed hook diagnostics |
| `MEDORBITS_HOOK_LOGGING` | `0` | Enable local hook logs |
| `MEDORBITS_HOOK_RUN_NPM` | `0` | Enable optional npm checks |
| `MEDORBITS_ALLOW_FORCE_PUSH` | `0` | Permit non-fast-forward pushes |
| `MEDORBITS_ALLOW_BRANCH_DELETE` | `0` | Permit remote branch deletion |

Set variables for individual commands:

```bash
MEDORBITS_HOOK_VERBOSE=1 git commit -m \
  “feat(core): improve validation”
```

Run optional npm checks:

```bash
MEDORBITS_HOOK_RUN_NPM=1 git push origin main
```

Do not store credentials or API keys in hook configuration.

—

## 8. Security Policy

### Sensitive files

The following files should not be committed:

- `.env`
- `.env.production`
- `.env.local`
- Private SSH keys
- Private certificates
- Service-account credentials
- Database passwords
- API tokens
- Authentication secrets
- Production credentials

### Required security controls

1. Secret scanning.
2. Staged-file validation.
3. Dependency vulnerability scanning.
4. Secure file permissions.
5. Protected production branches.
6. Required CI checks.
7. Restricted deployment permissions.
8. Dependency lockfile validation.

### Important

Local filename checks cannot guarantee that a staged
file contains no credentials.

Use a dedicated secret scanner and GitHub security
workflows to inspect actual file contents.

Never rely exclusively on local hooks for security.

—

## 9. Logging Policy

Optional hook logs are stored locally:

```text
.husky/logs/
```

Example:

```text
.husky/logs/
├── .gitkeep
├── post-commit.log
├── post-checkout.log
├── post-merge.log
└── post-rewrite.log
```

Logs must:

- Remain excluded from Git.
- Use restrictive local file permissions.
- Avoid credentials and personal information.
- Avoid recording environment variables.
- Be rotated or cleaned periodically.

The `.gitkeep` placeholder may remain tracked.

—

## 10. Validation Commands

### Validate shell syntax

```bash
find .husky -maxdepth 1 -type f \
  -exec sh -n {} \;
```

### Check executable permissions

```bash
ls -la .husky/
```

### Check configured hooks path

```bash
git config —get core.hooksPath
```

With Husky 9, the expected path is:

```text
.husky/_
```

### Check Git status

```bash
git status —short
```

### Check installed Husky version

```bash
npm ls husky
```

### Run repository tests

```bash
npm test
```

### Run lint

```bash
npm run lint
```

### Run type checking

```bash
npm run typecheck
```

These npm commands require corresponding scripts
to exist in the root `package.json`.

—

## 11. Troubleshooting

### Hooks are not executing

Check:

```bash
git config —get core.hooksPath
```

Then verify:

```bash
test -x .husky/pre-commit
```

Ensure Husky is installed and the `prepare` lifecycle
script is configured correctly.

### Permission denied

On Linux or macOS:

```bash
chmod +x .husky/*
```

On Windows, use Git Bash or another compatible
POSIX shell and ensure executable file modes are
preserved by Git.

### Commit message rejected

Use the required format:

```text
feat(scope): description
```

### Hook fails due to missing dependencies

Install project dependencies:

```bash
npm ci
```

### Temporarily skip Husky

For exceptional, authorized maintenance only:

```bash
HUSKY=0 git commit -m “chore(core): emergency maintenance”
```

Do not use hook bypasses to evade security checks
or repository policies.

—

## 12. Developer Workflow

Recommended daily workflow:

```bash
git pull —rebase origin main

git status

git add .

git diff —cached

git commit -m “feat(auth): add secure registration”

git push origin main
```

Before merging into production:

1. Ensure all tests pass.
2. Review staged changes.
3. Verify dependency changes.
4. Check for exposed secrets.
5. Review the GitHub Actions results.
6. Obtain required code review approvals.

—

## 13. Production Enforcement

The local Husky hooks are only one layer of the
MedOrbits repository protection architecture.

The following controls should also be configured
on GitHub:

- Branch protection or repository rulesets.
- Required pull requests.
- Required status checks.
- Restricted force pushes.
- Restricted branch deletion.
- Secret scanning where available.
- Dependency security alerts.
- Dependabot security updates.
- Deployment environment protection.
- Least-privilege repository permissions.

Critical deployment and security checks must execute
in trusted CI/CD environments.

—

## 14. Maintenance Policy

When adding a new Git hook:

1. Use POSIX-compatible shell syntax.
2. Validate arguments before processing them.
3. Quote variable expansions.
4. Avoid exposing secrets in logs.
5. Avoid destructive Git commands.
6. Return non-zero only when a preventive hook
   must reject the operation.
7. Keep notification hooks non-blocking.
8. Validate syntax before committing.
9. Document environment variables.
10. Add automated tests for complex validation logic.

Shared validation functions should be placed in:

```text
.husky/scripts/lib/
```

Avoid duplicating security and validation logic
across multiple hooks.

—

## 15. Project Ownership

**Project:** MedOrbits  
**Component:** Repository Engineering  
**Directory:** `.husky/`  
**Runtime:** POSIX Shell  
**Hook Manager:** Husky 9.x  
**Node.js:** >= 22  
**Status:** Active development

This directory is part of the MedOrbits local
repository validation and development workflow.

All changes must remain compatible with the
root package configuration and GitHub CI/CD policies.

—

**End of MedOrbits Git Hooks Documentation**
