MEDORBITS

Git Hooks & Repository Protection

Engineering Standard · Repository Governance · Local Validation

Property	Specification
Project	MedOrbits
Component	Repository Engineering
Directory	.husky/
Document Version	3.0.0
Status	Active Development
Hook Manager	Husky 9.x
Runtime	POSIX Shell
Node.js	>=22.0.0
npm	>=10.8.0
Configuration	Root package.json
Enforcement	Local Hooks + Trusted CI/CD

⸻

01. Overview

The .husky/ directory provides the local Git hook infrastructure for MedOrbits. It automates repository validation, commit governance, security checks, and developer workflow controls.

Core Objectives

* Validate staged changes before commits.
* Enforce Conventional Commit standards.
* Detect accidentally staged sensitive files.
* Validate branch and history operations.
* Support optional linting, testing, and type checking.
* Monitor checkout, merge, commit, and rewrite operations.
* Prevent accidental remote branch deletion.
* Provide controlled local diagnostics.
* Maintain consistency with repository-wide CI/CD policies.

Governance principle: Local hooks provide an additional preventive layer. They do not replace GitHub rulesets, required CI checks, server-side validation, or production deployment controls.

02. Directory Architecture

.husky/
│
├── _/                              # Husky-generated runtime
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

Architecture Ownership

Component	Responsibility
_ /	Husky-generated hook runtime
scripts/lib/	Shared shell functions
scripts/validation/	Repository and commit validation
scripts/quality/	Code-quality checks
scripts/security/	Security validation
scripts/utilities/	Supporting utilities
config/	Hook policy configuration
logs/	Local diagnostic records
Root hook files	Git hook entry points

Husky runtime policy: The _/ directory is generated and maintained by Husky. Do not manually create, overwrite, or customize its internal files. The architecture above represents the intended project structure; optional components should be introduced when their implementations are available.

03. Git Hook Responsibilities

Hook	Execution responsibility	Blocking
pre-commit	Validate staged changes	Yes
prepare-commit-msg	Prepare or inspect commit messages	Yes
commit-msg	Enforce commit message policy	Yes
applypatch-msg	Validate git am commit messages	Yes
post-commit	Report completed commits	No
pre-push	Validate outgoing references	Yes
post-checkout	Report checkout activity	No
post-merge	Report completed merges	No
post-rewrite	Report rewritten history	No

Preventive hooks execute before the relevant operation completes. Notification hooks execute after the operation and must not be treated as preventive security controls.

04. Installation & Configuration

Prerequisites

* Node.js 22 or later.
* npm 10.8 or later.
* Git.
* Husky 9.x.
* POSIX-compatible shell.

Install Husky

npm install —save-dev husky

Configure the root package.json:

{
  “scripts”: {
    “prepare”: “husky”
  }
}

Initialize Husky once:

npx husky init

For an existing installation, update the existing hook files instead of repeatedly initializing Husky.

Hook File Permissions

On Linux and macOS:

chmod +x \
  .husky/pre-commit \
  .husky/prepare-commit-msg \
  .husky/commit-msg \
  .husky/applypatch-msg \
  .husky/post-commit \
  .husky/pre-push \
  .husky/post-checkout \
  .husky/post-merge \
  .husky/post-rewrite

Installation Requirements

* Keep hook entry points in .husky/.
* Keep reusable implementation scripts in .husky/scripts/.
* Do not modify Husky-generated runtime files.
* Ensure the root prepare lifecycle script is configured.
* Preserve executable permissions in Git.
* Keep hook behavior consistent with root package scripts.

05. Hook Execution Workflows

Commit Lifecycle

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

Push Lifecycle

git push
    |
    v
pre-push
    |
    v
Remote receives push

Checkout Lifecycle

git checkout / git switch
    |
    v
Checkout completed
    |
    v
post-checkout

Merge Lifecycle

git merge
    |
    v
Merge completed
    |
    v
post-merge

History Rewrite Lifecycle

git rebase / git commit —amend
    |
    v
History rewritten
    |
    v
post-rewrite

Execution note: Git invokes hooks according to its documented lifecycle. prepare-commit-msg runs after pre-commit and before commit-msg. post-rewrite receives rewritten commit SHA pairs through standard input.

06. Conventional Commit Policy

MedOrbits uses Conventional Commits to maintain traceable, consistent, and machine-readable commit history.

Required Format

type(scope): description

Approved Types

Type	Purpose
feat	New functionality
fix	Bug fixes
docs	Documentation
style	Formatting and style
refactor	Code restructuring
perf	Performance improvements
test	Testing
build	Build system
ci	CI/CD changes
chore	Maintenance
revert	Reverting changes
security	Security improvements

Valid Examples

feat(auth): add secure registration
fix(api): resolve request validation issue
docs(readme): update installation instructions
security(core): strengthen access controls
test(database): add connection integration tests
refactor(api): improve controller organization

Invalid Examples

updated code
fix bug
new feature
changes
test

Subject Requirements

* Maximum subject length: 100 bytes.
* Description must not be empty.
* Type must belong to the approved list.
* Scope is recommended.
* Subject must follow the configured commit format.
* If a commit body exists, separate it from the subject with a blank line.
* Avoid trailing whitespace.

Policy distinction: Scope recommendation and scope enforcement are different. The configured validator determines whether a scope is mandatory.

07. Environment Configuration

The following variables control optional hook behavior.

Variable	Default	Purpose
MEDORBITS_HOOK_VERBOSE	0	Enable detailed diagnostics
MEDORBITS_HOOK_LOGGING	0	Enable local diagnostic logs
MEDORBITS_HOOK_RUN_NPM	0	Enable optional npm checks
MEDORBITS_ALLOW_FORCE_PUSH	0	Permit local non-fast-forward updates
MEDORBITS_ALLOW_BRANCH_DELETE	0	Permit local remote-branch deletion

Enable Verbose Diagnostics

MEDORBITS_HOOK_VERBOSE=1 \
git commit -m “feat(core): improve validation”

Enable Optional Quality Checks

MEDORBITS_HOOK_RUN_NPM=1 \
git push origin main

Enable Local Logging

MEDORBITS_HOOK_LOGGING=1 \
git commit -m “fix(api): correct validation”

Exceptional Push Overrides

MEDORBITS_ALLOW_FORCE_PUSH=1 \
git push origin feature/example
MEDORBITS_ALLOW_BRANCH_DELETE=1 \
git push origin —delete feature/example

Security restriction: Override variables are local developer controls, not authorization mechanisms. Server-side branch protection and repository rulesets remain authoritative. Never store passwords, API keys, tokens, or credentials in hook configuration.

08. Security Policy

Sensitive File Protection

The following files and materials must not be committed without explicit authorization:

* .env and environment-specific files.
* Private SSH keys.
* Private certificates.
* Service-account credentials.
* Database passwords.
* API tokens.
* Authentication secrets.
* Production credentials.
* Private keystores.
* Sensitive deployment configuration.

Required Security Controls

1. Staged-file validation.
2. Secret-content scanning.
3. Sensitive-file detection.
4. Dependency vulnerability scanning.
5. File-permission validation.
6. Protected production branches.
7. Required CI checks.
8. Restricted deployment permissions.
9. Lockfile integrity validation.
10. Server-side security enforcement.

Secret Scanning

Filename checks alone cannot establish whether a file contains credentials. A secret scanner should inspect staged content and, where appropriate, repository history.

Recommended integration:

* Gitleaks or an equivalent dedicated secret scanner.
* GitHub secret scanning where available.
* Dependency vulnerability scanning.
* CodeQL security analysis.
* Automated CI validation.

Security Principles

* Never print secrets to terminal output.
* Never write credentials to local logs.
* Avoid exposing remote URLs containing embedded credentials.
* Use restrictive permissions for diagnostic files.
* Treat hook bypasses as exceptional maintenance operations.
* Rotate credentials immediately if they are accidentally exposed.

09. Logging & Retention Policy

Optional local logs are stored under:

.husky/logs/

Expected Structure

.husky/logs/
├── .gitkeep
├── post-commit.log
├── post-checkout.log
├── post-merge.log
└── post-rewrite.log

Logging Requirements

* Logs must remain excluded from Git.
* Use restrictive local file permissions.
* Avoid credentials and personal information.
* Never record environment variables indiscriminately.
* Apply periodic cleanup or rotation.
* Keep logging disabled by default.
* Do not rely on local logs as an audit system.

The .gitkeep placeholder may remain tracked. Diagnostic log files must remain untracked.

10. Validation & Verification Commands

Validate Hook Syntax

find .husky -maxdepth 1 -type f \
  -exec sh -n {} \;

Check Hook Permissions

ls -la .husky/

Verify Husky Hook Path

git config —get core.hooksPath

Expected Husky 9.x hook path:

.husky/_

Verify Installation

npm ls husky

Check Repository State

git status —short

Run Tests

npm test

Run Lint

npm run lint

Run Type Checking

npm run typecheck

These npm commands require the corresponding scripts to exist in the root package.json.

Additional Security Validation

npm audit

If available, run the project’s configured secret scanner and shell static analyzer as part of CI.

11. Troubleshooting

Hooks Are Not Executing

Check the configured hooks directory:

git config —get core.hooksPath

Check the Husky installation:

npm ls husky

Verify the root package configuration:

{
  “scripts”: {
    “prepare”: “husky”
  }
}

Ensure the hook entry point exists and is executable.

Permission Denied

On Linux or macOS:

chmod +x .husky/pre-commit
chmod +x .husky/commit-msg
chmod +x .husky/pre-push

Use Git Bash or another compatible POSIX shell on Windows. Preserve executable file modes in Git.

Commit Message Rejected

Use the required format:

feat(scope): description

Review the configured Conventional Commit rules and ensure the subject is not empty.

Missing Dependencies

Install dependencies from the committed lockfile:

npm ci

Shell Syntax Errors

Validate the affected hook:

sh -n .husky/pre-commit

Validate all root hooks:

find .husky -maxdepth 1 -type f \
  -exec sh -n {} \;

Temporarily Disable Husky

For exceptional, authorized maintenance only:

HUSKY=0 git commit -m “chore(core): emergency maintenance”

Do not use bypasses to evade repository security controls, required reviews, or production policies.

12. Standard Developer Workflow

Daily Development

git pull —rebase origin main
git status
git add .
git diff —cached
git commit -m “feat(auth): add secure registration”
git push origin main

Before Production Integration

1. Confirm all automated tests pass.
2. Review staged changes.
3. Validate dependency modifications.
4. Check for exposed credentials.
5. Review GitHub Actions results.
6. Verify branch protection requirements.
7. Obtain required code review approvals.
8. Confirm deployment authorization.

Recommended Engineering Practices

* Commit focused, logically grouped changes.
* Keep commit messages descriptive.
* Avoid committing generated secrets or local logs.
* Review dependency lockfile changes.
* Use feature branches for development.
* Integrate through reviewed pull requests.
* Keep local and CI validation rules aligned.

13. Production Enforcement & CI/CD Integration

Local Git hooks form only one layer of MedOrbits repository protection.

Required GitHub Controls

* Branch protection or repository rulesets.
* Required pull requests.
* Required status checks.
* Restricted force pushes.
* Restricted branch deletion.
* Secret scanning where available.
* Dependency security alerts.
* Dependabot security updates.
* Deployment environment protection.
* Least-privilege repository permissions.

Trusted CI/CD Responsibilities

Critical validation must execute in trusted CI/CD environments, including:

* Unit and integration tests.
* Linting and type checking.
* Dependency audits.
* CodeQL analysis.
* Secret scanning.
* Build verification.
* Configuration validation.
* Deployment authorization.

Production rule: Local hook results must never be considered sufficient evidence of production readiness. GitHub and deployment-side enforcement must independently validate critical operations.

14. Maintenance & Extension Policy

All new hooks and shared scripts must comply with the following requirements:

1. Use POSIX-compatible shell syntax.
2. Validate arguments before processing.
3. Quote variable expansions.
4. Handle missing dependencies safely.
5. Avoid exposing credentials in output.
6. Avoid destructive Git operations.
7. Return non-zero only when a preventive hook must reject an operation.
8. Keep notification hooks non-blocking.
9. Validate syntax before committing.
10. Add automated tests for complex validation logic.
11. Document supported environment variables.
12. Maintain compatibility with Node.js and npm requirements.
13. Keep shared security checks consistent across hooks.
14. Preserve executable permissions.
15. Keep hook implementations aligned with CI/CD policies.

Shared Function Ownership

Reusable shell functions belong in:

.husky/scripts/lib/

Recommended responsibilities:

File	Responsibility
common.sh	Shared utilities
environment.sh	Environment validation
error-handler.sh	Error reporting
logging.sh	Controlled local logging

Avoid duplicating security and validation logic across hook entry points.

Implementation Quality

* Keep root hook files small.
* Delegate complex operations to reusable scripts.
* Use explicit configuration defaults.
* Make optional checks opt-in.
* Keep generated runtime files under Husky ownership.
* Test both successful and rejected execution paths.

15. Project Ownership & Document Control

Field	Value
Project	MedOrbits
Component	Repository Engineering
Directory	.husky/
Document	Git Hooks & Repository Protection
Version	3.0.0
Runtime	POSIX Shell
Hook Manager	Husky 9.x
Node.js	>=22.0.0
npm	>=10.8.0
Status	Active Development
Governance	Repository Engineering

Change Management

Changes to hook policies, security checks, validation rules, and shared scripts must be reviewed and tested before integration into the production branch.

The .husky/ directory is part of the MedOrbits local repository validation and developer workflow infrastructure.

All implementations must remain compatible with the root package configuration, repository architecture, and GitHub CI/CD policies.

⸻

MEDORBITS
Repository Engineering · Development Governance · Security & Quality Assurance

End of Document