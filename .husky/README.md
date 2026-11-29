
# MedOrbits / GHAR — Git Hooks

**Directory:** `.husky/`  
**Version:** 2.0.0  
**Purpose:** Automated Git quality control, commit validation, repository diagnostics, and pre-push verification.

—

## 1. Overview

MedOrbits and GHAR use Git hooks to maintain code quality, enforce commit conventions, detect potentially sensitive files, and validate application changes.

The hooks provide automated checks at important stages of the Git workflow.

### Objectives

- Maintain consistent commit messages.
- Validate staged source files.
- Detect invalid JSON and Python syntax.
- Check Node.js project configuration.
- Identify dependency changes.
- Detect potentially sensitive files.
- Run automated tests before pushing.
- Validate production builds.
- Provide repository diagnostics.
- Prevent accidental pushes when blocking checks fail.

### Security principles

The hooks must never:

- Automatically install or upgrade dependencies.
- Automatically modify environment files.
- Execute database migrations.
- Deploy applications.
- Automatically create commits.
- Perform destructive Git operations.
- Display environment variable values.
- Delete or overwrite developer changes.

—

## 2. Directory Structure

```text
.husky/
│
├── README.md
│
├── pre-commit
│   └── Validate staged files and source code.
│
├── prepare-commit-msg
│   └── Optional commit-message preparation.
│
├── commit-msg
│   └── Validate Conventional Commit messages.
│
├── post-checkout
│   └── Run repository diagnostics after checkout.
│
├── post-merge
│   └── Inspect changes after merge.
│
├── pre-push
│   └── Execute quality and security checks.
│
└── _
    └── Husky internal hook support files.
```

—

## 3. Hook Responsibilities

### 3.1 pre-commit

**File:** `.husky/pre-commit`

Runs before creating a commit.

Responsibilities:

- Detect staged changes.
- Check staged whitespace errors.
- Validate staged JSON files.
- Validate package.json metadata.
- Validate staged Python syntax.
- Execute lint-staged when configured.
- Detect staged environment files.
- Detect potential private keys.

Blocking conditions:

- Invalid JSON.
- Invalid Python syntax.
- Invalid package configuration.
- Sensitive environment files.
- Detected private-key content.
- Failed configured lint-staged commands.

Recommended tools:

- Node.js
- Python 3
- lint-staged
- ESLint
- Prettier
- Gitleaks

### 3.2 commit-msg

**File:** `.husky/commit-msg`

Validates the commit message.

Required format:

```text
type(scope): description
```

Breaking change format:

```text
type(scope)!: description
```

Supported types:

| Type | Purpose |
|—|—|
| feat | New feature |
| fix | Bug fix |
| docs | Documentation |
| style | Formatting |
| refactor | Code restructuring |
| perf | Performance improvement |
| test | Testing |
| build | Build configuration |
| ci | CI/CD configuration |
| chore | Maintenance |
| revert | Reverting changes |
| security | Security improvement |

Examples:

```text
feat: add student dashboard
feat(auth): implement OAuth login
fix(api): resolve request validation
docs: update installation guide
refactor(database): optimize queries
security(upload)!: improve file validation
chore(deps): update dependencies
```

### 3.3 post-checkout

**File:** `.husky/post-checkout`

Runs after Git checkout.

Responsibilities:

- Detect current branch.
- Identify current commit.
- Check runtime availability.
- Detect Node.js and Python projects.
- Identify package managers.
- Detect missing node_modules.
- Check environment templates.
- Inspect GitHub Actions configuration.
- Check Git submodules.
- Detect Git LFS availability.
- Report working-tree status.

This hook is diagnostic only.

It must not block checkout or modify repository files.

### 3.4 post-merge

**File:** `.husky/post-merge`

Runs after a successful merge.

Responsibilities:

- Identify the current branch and commit.
- Detect changed files.
- Identify dependency manifest changes.
- Detect Node.js lockfiles.
- Detect Python dependency changes.
- Check environment templates.
- Validate package.json.
- Detect missing dependencies.
- Display recommended follow-up actions.

Recommended manual commands:

```bash
npm ci
npm test
npm run build

python3 -m pip install -r requirements.txt
```

Only execute commands appropriate to the project and its package manager.

The hook must not install dependencies automatically.

### 3.5 pre-push

**File:** `.husky/pre-push`

Runs before pushing commits to a remote repository.

Responsibilities:

- Check Git repository integrity.
- Inspect push references.
- Validate package.json.
- Validate lockfile syntax.
- Check installed dependencies.
- Run automated tests.
- Run ESLint when installed.
- Check Prettier formatting.
- Execute production builds.
- Validate Python syntax.
- Detect potentially sensitive files.
- Execute Gitleaks when available.

Blocking conditions:

- Git integrity failures.
- Invalid project configuration.
- Failed tests.
- ESLint failures when configured.
- Formatting failures when configured.
- Failed production builds.
- Python syntax failures.

Recommended CI checks should independently repeat these validations.

—

## 4. Installation

Run these commands from the repository root.

### Step 1: Create Husky directory

```bash
mkdir -p .husky
```

### Step 2: Configure Git hooks path

```bash
git config core.hooksPath .husky
```

### Step 3: Set executable permissions

```bash
chmod +x .husky/pre-commit
chmod +x .husky/commit-msg
chmod +x .husky/post-checkout
chmod +x .husky/post-merge
chmod +x .husky/pre-push
```

### Step 4: Validate shell syntax

```bash
for hook in \
    pre-commit \
    commit-msg \
    post-checkout \
    post-merge \
    pre-push
do
    if [ -f “.husky/$hook” ]; then
        echo “Checking $hook”
        sh -n “.husky/$hook” || exit 1
    fi
done
```

### Step 5: Verify Git configuration

```bash
git config —get core.hooksPath
```

Expected:

```text
.husky
```

—

## 5. Required Development Tools

### Node.js

Recommended:

- Node.js 20 or later.
- npm compatible with the project lockfile.

Verify:

```bash
node —version
npm —version
```

### Python

Recommended:

- Python 3.10 or later.

Verify:

```bash
python3 —version
```

### Optional development tools

```bash
npm install —save-dev eslint prettier lint-staged
```

Install Gitleaks separately using its official installation instructions.

Verify:

```bash
gitleaks version
```

—

## 6. Recommended package.json Configuration

Example lint-staged configuration:

```json
{
  “scripts”: {
    “test”: “node —test”,
    “lint”: “eslint .”,
    “format:check”: “prettier —check .”,
    “build”: “node scripts/build.js”
  },
  “lint-staged”: {
    “*.{js,jsx,ts,tsx,mjs,cjs}”: [
      “eslint —fix”,
      “prettier —write”
    ],
    “*.{json,css,scss,html,md,yml,yaml}”: [
      “prettier —write”
    ]
  }
}
```

Adapt the scripts to the actual application.

Do not add placeholder commands that reference files or tools that do not exist.

—

## 7. Git Workflow

Recommended developer workflow:

```bash
# 1. Check current branch
git branch —show-current

# 2. Review changes
git status

# 3. Stage changes
git add .

# 4. Commit
git commit -m “feat: add new application feature”

# 5. Push
git push origin main
```

Automatic hook execution:

```text
git add
   |
   v
pre-commit
   |
   v
git commit
   |
   v
commit-msg
   |
   v
commit created
   |
   v
git push
   |
   v
pre-push
   |
   v
remote repository
```

Post-checkout and post-merge execute independently when their respective Git operations occur.

—

## 8. Manual Testing

### Test pre-commit

```bash
git add .
.husky/pre-commit
```

### Test commit-msg

```bash
echo “feat: add dashboard” > /tmp/commit-message.txt

.husky/commit-msg /tmp/commit-message.txt
```

### Test post-checkout

```bash
.husky/post-checkout \
    “$(git rev-parse HEAD)” \
    “$(git rev-parse HEAD)” \
    1
```

### Test post-merge

```bash
.husky/post-merge 0
```

### Test pre-push

```bash
.husky/pre-push origin https://example.invalid/repository.git
```

Note: Direct manual execution of `pre-push` does not provide Git’s normal push-reference input. Use an actual push to test the complete hook.

—

## 9. Troubleshooting

### Hooks are not executing

Check:

```bash
git config —get core.hooksPath
```

Correct:

```bash
git config core.hooksPath .husky
```

### Permission denied

Run:

```bash
chmod +x .husky/*
```

### Node.js unavailable

Install the required Node.js version.

Verify:

```bash
node —version
npm —version
```

### lint-staged unavailable

Install project dependencies using the correct package manager.

### Invalid commit message

Use:

```text
feat: meaningful description
```

### Push validation failed

Review the failed check, correct the underlying issue, and repeat the push.

Do not bypass validation simply to force a push.

—

## 10. GitHub Actions Integration

Local Git hooks are not a replacement for CI/CD.

Recommended GitHub Actions validations:

1. Node.js setup.
2. Python setup.
3. Dependency installation using the lockfile.
4. JSON validation.
5. ESLint.
6. Prettier.
7. Python syntax and tests.
8. Automated application tests.
9. Production build.
10. Gitleaks security scanning.

Configure branch protection so pull requests cannot merge until required CI checks pass.

—

## 11. Security Policy

The following policies apply to all repository hooks.

| Security control | Policy |
|—|—|
| Environment secrets | Never commit |
| Private keys | Never commit |
| Dependency upgrades | Manual approval |
| Database migrations | Explicit execution |
| Production deployments | CI/CD authorization |
| Git history rewriting | Explicit approval |
| Automated commits | Disabled |
| Automatic push | Disabled |
| Secret scanning | Recommended mandatory CI check |

Environment templates may be committed if they contain placeholders rather than real credentials.

Examples:

```text
.env.example
.env.template
.env.sample
```

Never store actual production credentials in these files.

—

## 12. Development Standards

All developers contributing to MedOrbits and GHAR should:

- Follow Conventional Commits.
- Maintain valid JSON configuration.
- Write syntactically valid Python and JavaScript.
- Keep dependency lockfiles synchronized.
- Add or update tests for application changes.
- Avoid committing generated files unless required.
- Never commit credentials.
- Review changes before pushing.
- Ensure CI checks pass before merging.

—

## 13. Maintenance

When modifying a Git hook:

1. Update its version.
2. Validate shell syntax.
3. Run ShellCheck.
4. Test successful execution.
5. Test expected failures.
6. Verify that no unintended files are modified.
7. Update this README if behaviour changes.

Recommended static validation:

```bash
shellcheck .husky/pre-commit
shellcheck .husky/commit-msg
shellcheck .husky/post-checkout
shellcheck .husky/post-merge
shellcheck .husky/pre-push
```

—

## 14. Important Notes

- Post-checkout and post-merge hooks are diagnostic.
- Pre-commit and commit-msg hooks validate local commits.
- Pre-push performs additional quality checks.
- Git hooks can be bypassed by users with local repository access.
- GitHub Actions and branch protection provide independent enforcement.
- Validation should not modify unrelated developer files.
- Full builds and integration tests should be performed in CI where practical.

—

## 15. Version History

| Version | Description |
|—|—|
| 1.0.0 | Initial Git hook documentation |
| 2.0.0 | Updated validation architecture and security policies |

—

**Maintained by:** MedOrbits / GHAR Development Team

**Document:** Git Hook Architecture and Developer Guidelines

**Status:** Active development documentation.
```

## 2. Important consistency note

Your existing hooks have different capabilities and some limitations. In particular:

- `pre-commit` validates staged content for JSON and Python, but ESLint/Prettier execution depends on your `lint-staged` configuration.
- `pre-push` currently validates the working checkout, not an isolated copy of every commit being pushed.
- `post-merge` uses first-parent comparisons for standard merges, which is suitable for ordinary merge inspection but not a complete inventory of all commits introduced by every possible merge strategy.

The README documents these distinctions rather than promising checks that are not actually implemented.

**Next recommended file:** `.github/workflows/ci.yml` — this should independently enforce the same quality and security requirements on GitHub.