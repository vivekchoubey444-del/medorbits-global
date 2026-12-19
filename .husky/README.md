MEDORBITS GLOBAL — HUSKY GIT HOOKS

File: /.husky/README.md
Version: 1.0.0
Component: Git Hooks and Repository Enforcement
Runtime: Node.js 22+ · npm 10.8+ · Husky 9+

⸻

1. Purpose

The MedOrbits Husky integration provides automated local Git validation before and after repository operations.

Its objectives are to:

* Enforce Conventional Commits.
* Validate staged files before commits.
* Detect accidentally staged credentials and secrets.
* Enforce branch naming conventions.
* Run tests and quality checks before pushing.
* Validate repository configuration.
* Maintain consistent Git workflows.
* Complement GitHub Actions and remote branch protection.

Husky provides the local Git hook integration. Actual validation is performed by MedOrbits scripts and configuration files.

2. Directory Structure

.husky/
│
├── _/
│   ├── .gitignore
│   └── Husky-managed internal files
│
├── config/
│   ├── branch-rules.json
│   ├── commit-rules.json
│   ├── hooks.json
│   ├── security-rules.json
│   └── validation-rules.json
│
├── scripts/
│   └── (optional hook-specific scripts)
│
├── applypatch-msg
├── commit-msg
├── post-checkout
├── post-commit
├── post-merge
├── post-rewrite
├── pre-commit
├── pre-push
├── prepare-commit-msg
│
├── .gitignore
└── README.md

Central validation scripts are maintained separately:

scripts/
└── git/
    ├── validate-commit-message.js
    ├── run-hook-validation.js
    ├── prepare-commit-message.js
    ├── post-commit.js
    ├── post-merge.js
    └── post-rewrite.js

The optional scripts must be implemented before their corresponding integrations can run.

3. Hook Responsibilities

Hook	Responsibility
applypatch-msg	Validate messages created through git am.
commit-msg	Validate commit message format.
prepare-commit-msg	Prepare commit message context.
pre-commit	Validate staged changes.
pre-push	Run pre-push quality and security checks.
post-checkout	Report branch checkout information.
post-commit	Perform post-commit diagnostics.
post-merge	Perform post-merge verification.
post-rewrite	Process rebase and amend notifications.

Execution principles

Pre-operation hooks

These hooks can reject an operation by returning a non-zero exit code:

* applypatch-msg
* commit-msg
* prepare-commit-msg
* pre-commit
* pre-push

Post-operation hooks

These hooks run after Git has completed the corresponding operation:

* post-checkout
* post-commit
* post-merge
* post-rewrite

Post-operation hooks must not be treated as rollback mechanisms.

4. Central Configuration

branch-rules.json

Defines:

* Approved branch prefixes.
* Branch naming patterns.
* Protected branches.
* Merge targets.
* Pull request requirements.
* Branch workflow policies.

commit-rules.json

Defines:

* Conventional Commit types.
* Header length limits.
* Scope requirements.
* Description requirements.
* Breaking-change notation.
* Placeholder message restrictions.

hooks.json

Defines:

* Registered hooks.
* Hook execution policies.
* Validation sequences.
* Runtime requirements.
* CI integration expectations.

security-rules.json

Defines:

* Secret scanning.
* Credential detection.
* Sensitive file protection.
* Dependency auditing.
* Container security.
* Permission validation.
* Security exception policies.

validation-rules.json

Defines:

* JavaScript and TypeScript validation.
* Python quality checks.
* JSON and YAML validation.
* HTML and CSS validation.
* Dockerfile validation.
* Database configuration checks.
* Test and build requirements.

Important: These JSON files are policy configuration. Husky does not automatically interpret them. MedOrbits validation scripts must implement the configured policies.

5. Installation

Install Husky as a development dependency:

npm install —save-dev husky

Configure the root package.json:

{
  “scripts”: {
    “prepare”: “husky”,
    “lint”: “eslint .”,
    “format:check”: “prettier —check .”,
    “typecheck”: “tsc —noEmit”,
    “test”: “node —test”,
    “build”: “vite build”
  }
}

Preserve existing project scripts when integrating this configuration.

Initialize Husky:

npx husky init

Verify Git hook configuration:

git config —get core.hooksPath

For Husky 9, the expected hooks directory is:

.husky/_

Do not manually replace Husky-generated internal bootstrap files. Regenerate them through the installed Husky version when upgrading.

6. Hook Permissions

Ensure project-level hook scripts are executable:

chmod +x .husky/applypatch-msg
chmod +x .husky/commit-msg
chmod +x .husky/prepare-commit-msg
chmod +x .husky/pre-commit
chmod +x .husky/pre-push
chmod +x .husky/post-checkout
chmod +x .husky/post-commit
chmod +x .husky/post-merge
chmod +x .husky/post-rewrite

Verify permissions:

ls -la .husky/

7. Commit Message Standards

MedOrbits follows Conventional Commits 1.0.0.

Accepted examples

feat(admissions): add NEET UG counselling workflow
fix(api): resolve document upload validation error
security(auth): strengthen session validation
docs(deployment): update production Docker instructions
ci(github): improve repository enforcement workflow
refactor(database): optimize application repository

Breaking changes

feat(database)!: migrate application schema

Or:

feat(database): migrate application schema
BREAKING CHANGE: Existing database migration procedures must be updated.

Commit validation is performed by:

.husky/commit-msg
    ↓
scripts/git/validate-commit-message.js
    ↓
.husky/config/commit-rules.json

8. Pre-Commit Validation

The pre-commit hook should validate:

1. Central configuration integrity.
2. Staged-file syntax.
3. JSON and YAML validity.
4. Secret and credential exposure.
5. File integrity and permissions.
6. Formatting and linting where configured.

Expected execution:

Git Commit
    |
    v
Husky pre-commit
    |
    v
run-hook-validation.js
    |
    +—> Configuration validation
    |
    +—> Staged-file validation
    |
    +—> Secret scanning
    |
    +—> JSON/YAML validation
    |
    +—> File integrity checks
    |
    v
PASS / REJECT

Validation must inspect staged content rather than assuming that the working-tree version is identical to the staged version.

9. Pre-Push Validation

The pre-push hook should execute:

1. Branch policy validation.
2. Outgoing reference validation.
3. Unit tests.
4. Integration tests.
5. TypeScript checks.
6. Python type checks.
7. Dependency security audits.
8. Production build validation.

Expected execution:

Git Push
    |
    v
Husky pre-push
    |
    v
run-hook-validation.js
    |
    +—> Branch validation
    |
    +—> Outgoing commit validation
    |
    +—> Test execution
    |
    +—> Type checking
    |
    +—> Security auditing
    |
    +—> Build validation
    |
    v
PASS / REJECT

The validation runner must correctly consume Git’s pre-push standard input.

10. Security Requirements

The following information must never be committed:

* Production environment credentials.
* Database passwords.
* Private keys.
* Cloud service credentials.
* Active access tokens.
* Session signing secrets.
* Encryption keys.
* Private certificates and keystores.

Security checks should use maintained scanners such as Gitleaks or TruffleHog.

Security output must redact detected secret values.

If an actual secret has been committed, removing it from the latest file version is insufficient. Rotate the credential and follow an appropriate Git history remediation process.

11. GitHub Actions Integration

Local hooks provide early feedback, but they are not a security boundary.

Critical checks must also run in GitHub Actions.

Recommended CI checks:

* Repository validation.
* Secret scanning.
* Dependency auditing.
* Unit and integration tests.
* Type checking.
* Build verification.
* Docker validation.

Configure GitHub branch protection or repository rulesets for:

* Required pull requests.
* Required status checks.
* Required code reviews.
* Restricted force pushes.
* Restricted direct pushes to production branches.

12. Environment Requirements

Component	Minimum requirement
Node.js	22.0.0
npm	10.8.0
Husky	9.x
Git	Version supporting configured hooks
Python	3.12+
Database	PostgreSQL

Install development dependencies:

npm ci

For Python development tools:

python3 -m pip install -e “.[dev]”

13. Validation Commands

Inspect hook configuration:

git config —get core.hooksPath

Inspect staged changes:

git diff —cached

Validate configuration JSON:

node -e “
const fs = require(‘node:fs’);
for (const file of [
  ‘.husky/config/branch-rules.json’,
  ‘.husky/config/commit-rules.json’,
  ‘.husky/config/hooks.json’,
  ‘.husky/config/security-rules.json’,
  ‘.husky/config/validation-rules.json’
]) {
  JSON.parse(fs.readFileSync(file, ‘utf8’));
  console.log(‘VALID:’, file);
}
“

Check hook permissions:

find .husky -maxdepth 1 -type f -exec ls -l {} \;

Run project checks:

npm run lint
npm run format:check
npm run typecheck
npm test
npm run build

Run Python checks:

ruff check .
ruff format —check .
mypy
pytest
bandit -c pyproject.toml -r src/python
pip-audit

Run repository enforcement:

bash tools/ENFORCE.sh

Only run commands whose scripts and dependencies are configured in the repository.

14. Troubleshooting

Hooks are not executing

Check:

git config —get core.hooksPath

Reinitialize Husky if necessary:

npx husky

Permission denied

Run:

chmod +x .husky/pre-commit
chmod +x .husky/commit-msg
chmod +x .husky/pre-push

Missing validation runner

Verify:

test -f scripts/git/run-hook-validation.js

Invalid JSON configuration

Run:

node -e “
const fs = require(‘node:fs’);
for (const f of fs.readdirSync(‘.husky/config’)) {
  if (f.endsWith(‘.json’)) {
    JSON.parse(fs.readFileSync(‘.husky/config/‘ + f, ‘utf8’));
    console.log(‘VALID:’, f);
  }
}
“

Hooks fail after a Husky upgrade

Regenerate the Husky internal directory using the installed version. Do not manually copy bootstrap files from another Husky release.

15. Operational Security Policy

* Never commit real credentials.
* Never store secrets in hook configuration JSON.
* Never expose secrets in terminal output.
* Never automatically modify staged files without explicit policy.
* Never silently skip required security checks.
* Keep generated reports outside source-controlled configuration.
* Keep local hooks and CI enforcement consistent.
* Require review for security policy changes.
* Treat Git hooks as developer safeguards, not remote enforcement.

16. Implementation Status

The following integrations are referenced by the current hook scripts and must exist before the associated checks can operate:

Component	Required implementation
Commit validator	scripts/git/validate-commit-message.js
Validation runner	scripts/git/run-hook-validation.js
Message preparation	scripts/git/prepare-commit-message.js
Post-commit diagnostics	scripts/git/post-commit.js
Post-merge diagnostics	scripts/git/post-merge.js
Post-rewrite diagnostics	scripts/git/post-rewrite.js

A referenced script must not be considered implemented merely because its path appears in a hook.

⸻

MEDORBITS GLOBAL

Secure Development · Repository Governance · Automated Quality Assurance

End of Document