# MedOrbits JavaScript Scripts

**Directory:** `/src/js/scripts/`  
**Version:** 3.2.2  
**Module System:** ECMAScript Modules (ESM)

## 1. Overview

This directory contains executable JavaScript scripts used for application initialization, automation, maintenance, development utilities, and operational tasks within MedOrbits.

Scripts should be independently executable, purpose-specific, documented, and safe to run repeatedly where applicable.

## 2. Recommended Directory Structure

```text
scripts/
├── README.md
├── bootstrap/
├── build/
├── deployment/
├── development/
├── diagnostics/
├── maintenance/
├── migration/
├── security/
├── setup/
├── testing/
└── validation/
```

## 3. Directory Responsibilities

| Directory | Responsibility |
|—|—|
| `bootstrap/` | Application initialization scripts |
| `build/` | Build and asset-generation scripts |
| `deployment/` | Deployment preparation and release tasks |
| `development/` | Local development utilities |
| `diagnostics/` | System diagnostics and troubleshooting |
| `maintenance/` | Cleanup and maintenance operations |
| `migration/` | Data and schema migration utilities |
| `security/` | Security audits and configuration checks |
| `setup/` | Initial environment and project setup |
| `testing/` | Test execution and test-data utilities |
| `validation/` | Repository and configuration validation |

## 4. Naming Conventions

Use descriptive kebab-case filenames.

Examples:

```text
check-environment.js
validate-config.js
generate-sitemap.js
cleanup-temp-files.js
audit-dependencies.js
verify-deployment.js
```

Conventions:

- Use `.js` for JavaScript scripts.
- Use ESM imports and exports.
- Include explicit relative import extensions.
- Prefer descriptive action-oriented filenames.
- Avoid ambiguous names such as `test.js` or `run.js`.

## 5. Script Standards

Every production-quality script should:

1. Have one clearly defined responsibility.
2. Validate required configuration.
3. Handle errors explicitly.
4. Return meaningful process exit codes.
5. Avoid unnecessary global state.
6. Support repeatable execution where practical.
7. Log useful operational information.
8. Avoid exposing secrets.
9. Document required permissions.
10. Avoid destructive operations without explicit safeguards.

## 6. Execution Standards

Run scripts from the repository root unless their documentation specifies otherwise.

Example:

```bash
node src/js/scripts/validation/validate-config.js
```

For npm integration, define scripts in the appropriate `package.json`:

```json
{
  “scripts”: {
    “scripts:validate”: “node scripts/validation/validate-config.js”
  }
}
```

The command above assumes the npm working directory is `/src/js` and the referenced script exists.

## 7. Error Handling

Use appropriate process exit codes:

| Exit code | Meaning |
|—|—|
| `0` | Successful execution |
| `1` | General execution failure |
| `2` | Invalid arguments or configuration |
| `3` | Missing required dependency or resource |
| `4` | Validation failure |

Example:

```js
try {
  await main();
  process.exitCode = 0;
} catch (error) {
  console.error(‘Script execution failed:’, error.message);
  process.exitCode = 1;
}
```

Prefer `process.exitCode` over immediate `process.exit()` so pending output and cleanup can complete.

## 8. Security Requirements

- Never hardcode credentials or API keys.
- Never print environment variables containing secrets.
- Validate user-supplied paths and arguments.
- Prevent path traversal.
- Avoid executing untrusted shell commands.
- Require confirmation for destructive operations.
- Use least-privilege filesystem permissions.
- Protect production databases and uploaded documents.
- Keep audit records for sensitive maintenance operations.

## 9. Environment Configuration

Scripts must use validated configuration.

Recommended practices:

- Document required environment variables.
- Provide safe defaults only where appropriate.
- Fail clearly when mandatory configuration is missing.
- Never commit real `.env` files.
- Never print secret values in logs.
- Distinguish development, staging, and production environments.

## 10. Logging

Use structured logging where practical.

Include:

- Script name.
- Execution timestamp.
- Execution identifier.
- Operation summary.
- Success or failure status.
- Duration where relevant.

Avoid logging passwords, tokens, personal documents, or payment information.

## 11. Testing Requirements

Scripts should be tested for:

- Successful execution.
- Invalid arguments.
- Missing configuration.
- Permission failures.
- Filesystem errors.
- Database errors.
- Repeated execution.
- Unexpected input.
- Production safety.

Destructive scripts should include tests proving that protected resources cannot be deleted accidentally.

## 12. Documentation Requirements

Each significant script should document:

- Purpose.
- Execution command.
- Required permissions.
- Environment variables.
- Input arguments.
- Expected output.
- Exit codes.
- Side effects.
- Rollback or recovery procedure.

## 13. CI/CD Integration

Scripts may be integrated into GitHub Actions or other CI/CD workflows for:

- Configuration validation.
- Repository audits.
- Dependency checks.
- Build verification.
- Test execution.
- Release preparation.
- Deployment validation.

Production deployment scripts must use protected credentials and environment-specific approvals.

## 14. Operational Safety

Before running a script against production:

1. Confirm the target environment.
2. Verify required permissions.
3. Review the intended operation.
4. Confirm backup availability for destructive changes.
5. Validate rollback procedures.
6. Record the execution result.

## 15. Implementation Status

This README defines the intended directory architecture and engineering standards. It does not confirm that all recommended directories or scripts have been implemented.

## 16. Architectural Principle

MedOrbits scripts should be predictable, auditable, secure, repeatable, and independently maintainable. Scripts must not bypass application authorization, business validation, or established data-access controls.
