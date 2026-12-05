
# MEDORBITS — MASTER REPOSITORY GOVERNANCE & REPAIR INSTRUCTIONS

**File:** `tools/MASTER-REPOSITORY-INSTRUCTIONS.md`  
**Document Version:** 2.0.0  
**Project:** MedOrbits  
**Minimum Python:** 3.10  
**Minimum Node.js:** 22.0.0  
**Minimum npm:** 10.8.0  
**Operating Principle:** Audit first, review findings, authorize changes explicitly.

—

## 1. PURPOSE

This document defines the operating standards for repository auditing, validation, maintenance, repair, and release preparation.

The objective is to maintain a secure, consistent, maintainable, and deployable MedOrbits repository without allowing automated tools to make uncontrolled changes.

The repository may contain:

- Medical education and admission guidance pages.
- College, university, and course directories.
- Student registration and authentication.
- Student applications and document management.
- Payment processing integrations.
- Administrative dashboards.
- Career guidance and recruitment services.
- APIs and backend services.
- Database integrations.
- Security and deployment configurations.
- Automated repository validation tools.

All these components must follow the same repository governance standards.

—

## 2. CORE GOVERNANCE PRINCIPLES

Every repository maintenance operation must follow these principles:

1. Inspect before modifying.
2. Preserve valid existing functionality.
3. Never silently discard configuration.
4. Never replace unknown working code with placeholder implementations.
5. Never invent successful test results.
6. Never expose credentials, tokens, private keys, or personal documents.
7. Never execute application code as part of a read-only audit.
8. Never install dependencies without explicit authorization.
9. Never perform database migrations automatically.
10. Never deploy automatically without explicit release authorization.
11. Keep generated reports separate from application source files.
12. Record failures and incomplete checks accurately.
13. Prefer small, reversible changes.
14. Require human review before production-impacting changes.

—

## 3. REPOSITORY OPERATING MODES

Repository tools must distinguish between the following operating modes.

### 3.1 Audit mode

Purpose:

- Inspect repository structure.
- Inventory files.
- Calculate file hashes.
- Validate supported source syntax.
- Detect duplicate files.
- Identify suspicious filenames.
- Detect conflict markers.
- Inspect local references.
- Identify API routes.
- Review package configuration.
- Generate audit reports.

Restrictions:

- No source modification.
- No dependency installation.
- No application execution.
- No database connections.
- No deployment.
- No Git commits or pushes.

Audit mode must be the default.

### 3.2 Check-only mode

Purpose:

- Run permitted static validation.
- Return a concise pass/fail summary.
- Identify issues requiring manual review.

Restrictions:

- No generated report files unless explicitly requested.
- No source modification.
- No dependency installation.
- No application execution.

### 3.3 Repair-preview mode

Purpose:

- Identify proposed corrections.
- Show affected paths.
- Explain the reason for each proposed change.
- Identify dependencies and potential side effects.

Requirements:

- No source changes.
- No deletion.
- No overwriting.
- No automated execution of proposed repairs.

### 3.4 Repair mode

Repair mode is permitted only after explicit authorization.

Requirements:

- A defined file allowlist.
- A documented repair plan.
- A backup or recoverable change history.
- Validation of the proposed result.
- A clear change summary.

A repair tool must not interpret a general audit request as permission to repair.

### 3.5 Release mode

Release mode requires separate authorization.

It may include:

- Production configuration review.
- Dependency lockfile verification.
- Security review.
- Build validation.
- Deployment preparation.
- Release approval.

Deployment, database migration, remote Git operations, and production changes must never be implied by a successful audit.

—

## 4. REPOSITORY STRUCTURE

The repository should maintain a clear separation of responsibilities.

```text
MEDORBITS/
│
├── .github/
│   ├── workflows/
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE/
│
├── config/
│   ├── app.js
│   ├── database.js
│   ├── security.js
│   └── environment.js
│
├── controllers/
├── middleware/
├── models/
├── routes/
├── services/
├── validators/
│
├── data/
│   ├── schemas/
│   └── reference-data/
│
├── pages/
├── assets/
│   ├── css/
│   ├── js/
│   ├── images/
│   └── fonts/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── security/
│
├── tools/
│   ├── MASTER-REPOSITORY-INSTRUCTIONS.md
│   ├── master_repository_repair.py
│   ├── generate_package_json.py
│   └── validation utilities
│
├── scripts/
├── deployment/
├── docs/
├── repository-reports/
│
├── .env.example
├── .gitignore
├── .npmrc
├── .nvmrc
├── package.json
├── package-lock.json
├── server.js
└── README.md
```

This is a reference structure, not an instruction to create every directory automatically.

Existing project architecture must be inspected before moving, renaming, or restructuring files.

—

## 5. FILESYSTEM SAFETY

All repository utilities must follow filesystem safety rules.

### 5.1 Root validation

- Resolve the intended repository root.
- Reject missing or inaccessible roots.
- Reject symbolic-link roots where a real directory is required.
- Do not silently switch to another repository.
- Keep all repository operations inside the selected root.

### 5.2 Symbolic links

- Do not follow symbolic links during recursive inventory.
- Do not hash or parse linked files as if they were repository-owned regular files.
- Record skipped links when appropriate.
- Reject symbolic-link report destinations.
- Reject unexpected symbolic-link components in paths used for writes.

### 5.3 File-size limits

Default audit limits:

| Resource | Maximum |
|—|—:|
| Individual source file | 20 MiB |
| Generated report | 50 MiB |
| Package manifest | 5 MiB |
| Default command timeout | 120 seconds |

Tools must report files skipped because of size limits.

Do not silently treat skipped files as successfully validated.

### 5.4 File encoding

- Prefer UTF-8.
- Accept UTF-8 BOM where appropriate.
- Report invalid text encoding.
- Do not silently replace invalid characters.
- Treat binary files as non-text assets.

—

## 6. PACKAGE MANAGEMENT

The root `package.json` is the authoritative Node.js project manifest.

The `package-lock.json` must remain synchronized with it.

### Requirements

- Preserve existing dependency declarations.
- Preserve valid custom scripts.
- Preserve project metadata.
- Validate JSON before writing.
- Do not invent dependencies.
- Do not install dependencies during package generation.
- Do not automatically regenerate the lockfile.
- Review lockfile changes separately.

### Runtime requirements

```json
{
  “engines”: {
    “node”: “>=22.0.0”,
    “npm”: “>=10.8.0”
  }
}
```

The actual runtime and package manager versions must be checked in the build environment.

### Dependency policy

Use:

- Exact versions where reproducibility requires them.
- A committed lockfile.
- `npm ci` for reproducible CI installation.
- Regular security audits.
- Controlled dependency upgrades.

Do not use `npm audit fix —force` as an automatic repair.

A security audit identifies potential vulnerabilities; it does not establish that an application is secure.

—

## 7. DATABASE GOVERNANCE

The database implementation must have one explicitly selected canonical adapter.

Possible database technologies include:

- PostgreSQL
- MongoDB
- MySQL

Do not assume that multiple database drivers indicate a supported multi-database architecture.

Before changing database configuration, inspect:

1. Existing database adapter.
2. Connection configuration.
3. Models and schemas.
4. Migration strategy.
5. Transaction handling.
6. Environment variable names.
7. Existing production data dependencies.

### Mandatory safeguards

- Never expose database credentials.
- Never print complete connection strings.
- Never execute migrations during repository auditing.
- Never drop or recreate production tables automatically.
- Never seed production data without authorization.
- Require backup and rollback planning for schema changes.

A database migration must be a separate, reviewed operation.

—

## 8. SECURITY REQUIREMENTS

### 8.1 Secrets

Never commit:

- API keys.
- Database passwords.
- JWT signing secrets.
- Payment gateway secrets.
- SMTP passwords.
- Private keys.
- Production environment files.
- Access tokens.

Keep `.env.example` limited to variable names and safe placeholders.

### 8.2 Authentication

Authentication implementations should provide:

- Secure password hashing.
- Input validation.
- Rate limiting.
- Session or token expiration.
- Secure cookie settings where cookies are used.
- Appropriate authorization checks.
- Account recovery controls.
- Protection against brute-force attempts.

Never store plaintext passwords.

### 8.3 Authorization

Every protected API must enforce server-side authorization.

Hiding a button or dashboard section is not authorization.

Check:

- User identity.
- Role.
- Resource ownership.
- Permission scope.
- Administrative privileges.

### 8.4 HTTP security

Review:

- Helmet configuration.
- CORS allowlists.
- Request size limits.
- Rate limiting.
- Input validation.
- Output encoding.
- Error handling.
- Secure transport configuration.

Do not use unrestricted CORS as a production default.

### 8.5 File uploads

Document uploads must use:

- File-size limits.
- Extension allowlists.
- MIME-type verification.
- File-signature validation where appropriate.
- Randomized storage names.
- Access-controlled downloads.
- Malware scanning where available.
- Safe storage outside executable public directories.

Do not trust the filename or MIME type supplied by a client.

### 8.6 Payment processing

Payment workflows must:

- Verify gateway signatures server-side.
- Validate payment amounts and currency.
- Verify transaction ownership.
- Handle duplicate webhook deliveries.
- Use idempotent payment processing.
- Keep gateway secrets server-side.
- Maintain transaction records.

A successful browser redirect alone is not proof of payment.

—

## 9. APPLICATION DATA AND PRIVACY

MedOrbits may process student and applicant information.

Treat personal information and uploaded documents as confidential.

### Requirements

- Collect only information necessary for the stated service.
- Restrict access by role and purpose.
- Avoid personal data in application logs.
- Avoid personal data in audit reports.
- Protect uploaded documents.
- Use appropriate retention and deletion policies.
- Secure administrative exports.
- Do not expose applicant records through public APIs.

Audit reports must contain paths, findings, hashes, and validation metadata only where appropriate.

Never include file contents, passwords, private documents, or credentials.

—

## 10. STATIC VALIDATION STANDARDS

Repository auditors should validate supported files without executing application code.

| File type | Preferred validation |
|—|—|
| Python | AST parsing or compilation |
| JavaScript | Node syntax check |
| Shell | Bash syntax check |
| JSON | Strict JSON parser |
| JSONC | JSONC-aware parser |
| YAML | YAML-aware parser |
| TOML | Python `tomllib` |
| XML | XML parser |
| HTML | HTML5-aware parser |
| CSS | CSS-aware parser |
| SQL | Database-specific parser or linter |

### Important limitations

A syntax check does not prove runtime correctness.

An HTML parser does not guarantee accessibility or visual correctness.

A CSS delimiter scan does not replace a CSS parser.

A JavaScript import scan based on regular expressions does not replace module resolution.

A route-discovery scan does not prove that routes are correctly authorized.

Every report must distinguish:

- PASS
- FAIL
- WARN
- SKIP
- REVIEW
- NOT_CHECKED

Never report a skipped check as a pass.

—

## 11. LOCAL REFERENCE VALIDATION

Local references should be checked for:

- Missing JavaScript modules.
- Missing CSS assets.
- Missing images.
- Missing HTML pages.
- Missing stylesheet imports.
- Missing same-page fragments.
- Broken relative links.

Reference validation must:

- Ignore external URLs.
- Ignore data URLs.
- Avoid network requests.
- Handle URL encoding.
- Prevent paths escaping the repository.
- Avoid following unsafe symbolic links.
- Account for valid asset extensions and index files.

Dynamic references and framework-generated URLs may require manual review.

A missing reference candidate is not automatically proof of a broken application feature.

—

## 12. DUPLICATE FILE DETECTION

Use SHA-256 to identify byte-identical files.

Report:

- Hash.
- Relative file paths.
- File sizes.
- Duplicate groups.

Do not delete duplicate files automatically.

Identical files may be intentionally maintained in different deployment locations.

Semantic similarity is not the same as byte-identical content.

—

## 13. GIT GOVERNANCE

Git inspection is permitted only within the selected repository.

Recommended checks:

```bash
git status —short —branch
git diff —check
git diff —stat
git diff —name-only
```

Before accepting changes:

- Review modified files.
- Review newly created files.
- Review deleted files.
- Review ignored and untracked files separately.
- Check for accidentally committed secrets.
- Confirm the intended branch.
- Confirm the target remote before any remote operation.

Never automatically:

- Commit.
- Push.
- Force-push.
- Reset.
- Rebase.
- Delete branches.
- Rewrite Git history.

These operations require separate explicit authorization.

—

## 14. MASTER AUDITOR OPERATING PROCEDURE

The master auditor should follow this sequence:

1. Validate command-line arguments.
2. Resolve the repository root.
3. Confirm the root is safe.
4. Inventory files using bounded traversal.
5. Identify skipped files and symbolic links.
6. Calculate hashes for eligible regular files.
7. Parse supported source formats.
8. Run permitted syntax-only checks.
9. Inspect package configuration.
10. Inspect local references.
11. Detect duplicate content.
12. Detect conflict markers.
13. Inspect sensitive-looking filenames.
14. Discover API route candidates.
15. Map existing folder index files.
16. Optionally inspect installed npm dependency metadata.
17. Calculate audit status.
18. Generate reports only when requested.
19. Print a concise summary.
20. Return an appropriate exit code.

### Exit codes

| Exit code | Meaning |
|—:|—|
| 0 | Audit completed without blocking failures |
| 1 | Audit completed with one or more failures |
| 2 | Audit could not complete safely |

Warnings do not automatically indicate a failed audit.

Skipped checks must be visible in the report.

—

## 15. REPORT MANAGEMENT

Reports belong in:

```text
repository-reports/
```

Recommended outputs:

```text
repository-reports/
│
├── summary.json
├── file-inventory.json
├── file-inventory.csv
├── validation-results.json
├── parse-errors.json
├── broken-references.json
├── broken-references.csv
├── conflict-markers.json
├── duplicate-ids.json
├── missing-alt.json
├── duplicate-files.json
├── api-routes.json
├── folder-index-map.json
└── sensitive-file-review.json
```

### Report requirements

- UTF-8 encoding.
- Valid JSON or CSV.
- Stable and descriptive filenames.
- No credentials or file contents.
- No absolute secret-bearing paths where avoidable.
- Accurate generation timestamps.
- Explicit skipped-check reporting.
- Atomic writes where practical.
- Restricted file permissions where supported.

Only the auditor’s documented report files may be replaced.

Never overwrite application source files through the report-writing subsystem.

—

## 16. MASTER AUDITOR COMMANDS

Run these commands from a suitable Python shell at the repository root.

### Syntax check

```bash
python -m py_compile tools/master_repository_repair.py
```

### Help

```bash
python tools/master_repository_repair.py —help
```

### Read-only audit

```bash
python tools/master_repository_repair.py —root .
```

### Check-only audit

```bash
python tools/master_repository_repair.py —root . —check-only
```

### Optional npm dependency inspection

```bash
python tools/master_repository_repair.py —root . —dependencies
```

The dependency inspection must not install or update packages.

### Report review

Review the following first:

1. `summary.json`
2. `validation-results.json`
3. `parse-errors.json`
4. `broken-references.json`
5. `conflict-markers.json`
6. `sensitive-file-review.json`

Do not start automated repairs merely because the auditor generated reports.

—

## 17. REPAIR AUTHORIZATION

Every repair must have an explicit scope.

A valid repair request should identify:

- The repository root.
- The intended files or directories.
- The problem to correct.
- Whether backups are required.
- Whether the repair may create files.
- Whether the repair may replace existing files.
- Which validation checks may be run afterward.

### Default-deny rule

If a repair operation is not explicitly authorized, do not perform it.

A tool must not infer permission from:

- A successful audit.
- A clean Git working tree.
- An existing backup.
- An available script.
- An environment variable alone.
- A previous repair request with a different scope.

The repair utility must not execute arbitrary Python files or every script found in the repository.

—

## 18. WORKING COPY AND MOBILE EDITING

When editing through Working Copy on iOS:

1. Confirm the repository and current branch.
2. Open the exact target file.
3. Replace the complete file only when a full replacement is intended.
4. Preserve the filename and directory structure.
5. Review indentation and line endings.
6. Save the file.
7. Inspect the Git diff.
8. Confirm that unrelated files were not changed.
9. Commit only after reviewing the changes.

Do not assume a shell, Python interpreter, Node.js runtime, or dependency manager is available inside the mobile Git editor.

Run validation in an appropriate local or CI environment.

—

## 19. CI/CD GOVERNANCE

CI workflows may perform approved validation tasks.

Recommended CI stages:

1. Checkout.
2. Runtime setup.
3. Dependency installation from the lockfile.
4. Static syntax validation.
5. JSON/YAML/TOML validation.
6. Unit tests.
7. Integration tests using isolated test services.
8. Dependency security review.
9. Build validation.
10. Artifact generation.

Production deployment must be a separate controlled stage.

### CI restrictions

- Do not expose secrets in logs.
- Do not use untrusted pull-request input in privileged workflows.
- Pin third-party actions to reviewed immutable commit references where practical.
- Use least-privilege workflow permissions.
- Do not execute pull-request code with production secrets.
- Do not run production migrations during ordinary validation.
- Do not treat a successful CI run as proof of production security.

—

## 20. DEPLOYMENT READINESS

Before production deployment, review:

- Node.js and npm versions.
- Package manifest and lockfile consistency.
- Required environment variables.
- Database connectivity.
- Database backup and migration plan.
- Authentication and authorization.
- Payment webhook verification.
- CORS configuration.
- Rate limits.
- Error handling.
- Logging and monitoring.
- File upload security.
- HTTPS configuration.
- Health-check endpoints.
- Rollback procedure.

Deployment requires explicit approval.

The auditor must never deploy the application.

—

## 21. DATABASE AND ENVIRONMENT CONSISTENCY

The package manifest, database adapter, environment schema, and application code must agree.

Do not declare a database as supported merely because an environment variable exists.

Verify:

- Actual installed database driver.
- Actual application adapter.
- Model implementation.
- Connection lifecycle.
- Migration tooling.
- Test database isolation.
- Production environment configuration.

Any mismatch must be reported for review rather than automatically resolved by selecting a new database.

—

## 22. KNOWN AUDITOR LIMITATIONS

The master auditor is a diagnostic tool, not a complete application verification system.

It cannot independently guarantee:

- Correct business logic.
- Authentication security.
- Authorization correctness.
- Payment settlement.
- Database integrity.
- API compatibility.
- Browser rendering.
- Accessibility compliance.
- Mobile responsiveness.
- SEO quality.
- Production availability.
- Legal or regulatory compliance.

Static analysis findings may contain false positives and false negatives.

Manual review and dedicated tests remain necessary.

—

## 23. ACCEPTANCE CRITERIA

The repository may be considered ready for a maintenance review when:

- Repository root validation succeeds.
- File inventory completes within configured limits.
- No unexplained parsing failures remain.
- No unresolved Git conflict markers remain.
- Critical local reference failures are resolved.
- Package metadata is valid.
- Dependencies and lockfile are reviewed.
- Sensitive-looking files are reviewed.
- Skipped checks are documented.
- Required tests are completed in an authorized environment.
- No unauthorized source modifications occurred.
- All repair changes are reviewed.

A successful repository audit does not automatically authorize production release.

—

## 24. FINAL GOVERNANCE RULE

**MEDORBITS MUST REMAIN AUDITABLE, CONTROLLED, REVERSIBLE, AND SECURE.**

The master auditor identifies problems.

The repair tools propose or perform only explicitly authorized changes.

The test suite verifies permitted behavior.

The release process controls production changes.

No single script may silently take over all four responsibilities.

—

**Document Version:** 2.0.0  
**Status:** Repository governance reference  
**Default Mode:** Read-only  
**Automatic Dependency Installation:** Prohibited  
**Automatic Database Migration:** Prohibited  
**Automatic Deployment:** Prohibited  
**Automatic Git Commit or Push:** Prohibited
