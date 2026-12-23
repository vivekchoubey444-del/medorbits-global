# MedOrbits Shell

**Project:** MedOrbits Global  
**Package:** `@medorbits/shell`  
**Version:** 4.1.0  
**Directory:** `/shell/`  
**Runtime:** Bash 4+  
**License:** UNLICENSED  
**Status:** Active Development

—

## 1. Overview

The `shell/` directory contains command-line utilities, operational scripts, administrative tools, development launchers, validation utilities, and automation workflows for managing the MedOrbits Global repository.

It provides a dedicated shell tooling layer for:

- Repository administration.
- Development environment management.
- Build and deployment orchestration.
- Filesystem and maintenance operations.
- Runtime and environment validation.
- Security and repository auditing.
- PostgreSQL database utilities.
- Database backup and restoration.
- Automated shell testing.
- CI/CD integration.

The shell package is a private repository component and is not intended for independent public distribution.

Its package metadata and operational policies are maintained through:

- `package.json`
- `manifest.json`
- `README.md`

These files describe the intended package configuration. Their declarations do not independently establish that every referenced component has been implemented.

—

## 2. Recommended Directory Structure

The following structure represents the recommended architecture, not a declaration that every file or directory currently exists.

```text
shell/
├── README.md
├── package.json
├── manifest.json
│
├── bin/
│   ├── medorbits
│   ├── medorbits-admin
│   └── medorbits-dev
│
├── commands/
│   ├── database.sh
│   ├── diagnostics.sh
│   ├── health-check.sh
│   ├── maintenance.sh
│   ├── migrations.sh
│   └── security-check.sh
│
├── config/
│   ├── commands.config.sh
│   ├── paths.config.sh
│   ├── shell.config.sh
│   └── src.config.sh
│
├── environment/
│   ├── environment.example
│   ├── load-env.sh
│   └── validate-env.sh
│
├── functions/
│   ├── colors.sh
│   ├── filesystem.sh
│   ├── git.sh
│   ├── logging.sh
│   ├── network.sh
│   └── validation.sh
│
├── lib/
│
├── scripts/
│   ├── audit.sh
│   ├── build.sh
│   ├── clean.sh
│   ├── deploy.sh
│   ├── dev.sh
│   ├── install.sh
│   ├── lint.sh
│   ├── restore.sh
│   ├── setup.sh
│   └── test.sh
│
├── tests/
│   ├── commands.test.sh
│   ├── environment.test.sh
│   ├── functions.test.sh
│   ├── scripts.test.sh
│   └── database.test.sh
│
├── database/
│   ├── migrations/
│   ├── schema/
│   └── seeds/
│
└── logs/
```

Additional directories may be introduced when justified by implementation requirements.

Do not create placeholder files merely to satisfy this architectural description.

—

## 3. Component Responsibilities

| Component | Responsibility |
|—|—|
| `bin/` | Executable command-line launchers |
| `commands/` | Operational command implementations |
| `config/` | Centralized shell configuration |
| `environment/` | Environment templates, loading and validation |
| `functions/` | Reusable shell functions |
| `lib/` | Shared internal shell libraries |
| `scripts/` | Build, deployment, auditing and maintenance automation |
| `tests/` | Automated shell tests |
| `database/` | Shell-package database resources, where implemented |
| `logs/` | Local execution logs and diagnostic output |

### CLI entrypoints

| Entry point | Purpose |
|—|—|
| `bin/medorbits` | Main command-line interface |
| `bin/medorbits-admin` | Administrative operations |
| `bin/medorbits-dev` | Development and validation operations |

Entry point availability and executable permissions must be verified independently.

—

## 4. Supported Environments

### Operating systems

- Linux.
- macOS.
- Windows through WSL.
- Git Bash on Windows, subject to compatibility testing.
- CI/CD environments supporting Bash.

### Runtime requirements

| Component | Requirement |
|—|—|
| Bash | 4.0 or later |
| Node.js | `^22.19.0 || ^24.0.0 || >=26.0.0` |
| npm | `>=10.9.0` |
| Package manager | npm 10.9.0 |
| Python | 3.12 or later, optional |
| PostgreSQL client tools | Optional, according to operation |

Node.js and npm support package orchestration, metadata validation and integration with the main MedOrbits application.

PostgreSQL is the canonical database provider. Database client tools are required only for operations that use them.

### Script interpreter

Shell scripts should explicitly declare their interpreter:

```bash
#!/usr/bin/env bash

set -Eeuo pipefail
```

Scripts should target Bash rather than assume POSIX `sh` compatibility.

—

## 5. Execution Standards

All production shell scripts should follow these standards:

1. Use strict Bash execution mode where appropriate.
2. Declare required arguments and supported options.
3. Validate user input before executing operations.
4. Check required commands and dependencies.
5. Quote variable expansions.
6. Handle errors explicitly.
7. Return meaningful exit codes.
8. Avoid destructive defaults.
9. Support non-interactive CI execution.
10. Avoid exposing credentials or sensitive environment values.
11. Use temporary files and directories safely.
12. Provide predictable and documented command behavior.
13. Preserve existing user data unless an explicitly authorized operation requires modification.
14. Avoid sourcing untrusted shell configuration.

### Recommended script header

```bash
#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: scripts/example.sh
# Version: 1.0.0
# Policy: MO-SHELL-EXAMPLE-001
#
# PURPOSE
#   Describe the script’s responsibility.
#
# RUNTIME
#   Bash >= 4
#
# USAGE
#   bash scripts/example.sh —help
# =============================================================================

set -Eeuo pipefail

SCRIPT_NAME=“example.sh”

main() {
  printf ‘%s\n’ “MedOrbits shell operation”
}

main “$@“
```

The version and policy identifiers must be assigned according to the actual script release and project governance.

—

## 6. Common Commands

Run a script from the repository root:

```bash
bash shell/scripts/audit.sh
```

Make a script executable:

```bash
chmod +x shell/scripts/audit.sh
```

Validate shell syntax:

```bash
bash -n shell/scripts/audit.sh
```

Run ShellCheck:

```bash
shellcheck -s bash shell/scripts/*.sh
```

Run the shell package tests:

```bash
cd shell

npm run test:all
```

Run individual tests:

```bash
npm run test:commands
npm run test:environment
npm run test:functions
npm run test:scripts
npm run test:database
```

Run database test help:

```bash
npm run test:database:help
```

Run strict database validation:

```bash
npm run test:database:strict
```

Strict database validation requires an appropriately configured and reachable PostgreSQL environment.

### Package validation

```bash
npm run metadata:check
npm run lint:shell
npm run validate
```

Strict validation:

```bash
npm run validate:strict
```

The commands above are package-script interfaces. Their successful execution depends on the corresponding scripts, dependencies and configuration being present.

—

## 7. Database Standards

PostgreSQL is the canonical database provider for MedOrbits Global.

The shell package may provide utilities for:

- Database configuration validation.
- PostgreSQL connection checks.
- Database health diagnostics.
- Migration discovery and management.
- Database backup.
- Database restoration.
- Database maintenance.
- Database operational reporting.

### Database configuration

The main application database configuration is maintained separately from the shell package.

Expected repository locations:

```text
src/
├── config/
│   └── database/
│       ├── health-check.config.json
│       ├── migrations.config.json
│       ├── pool.config.json
│       ├── retention.config.json
│       ├── seeds.config.json
│       ├── ssl.config.json
│       └── transactions.config.json
│
└── database/
    └── database.js
```

The paths above are expected integration locations and must be verified against the actual repository.

### Database environment variables

| Variable | Purpose |
|—|—|
| `DATABASE_URL` | PostgreSQL connection URL |
| `DATABASE_CLIENT` | Database provider identifier |
| `DATABASE_HOST` | Database hostname |
| `DATABASE_USER` | Database username |
| `DATABASE_PASSWORD` | Database password |
| `DATABASE_REQUIRED` | Whether database availability is mandatory |
| `DATABASE_TEST_CMD` | Optional trusted database test command |
| `DATABASE_TEST_SKIP_CONNECTIVITY` | Controls optional connectivity validation |

### Database safety requirements

- Never print database credentials.
- Never execute migrations automatically during ordinary validation.
- Never reset a production database by default.
- Never execute database rollback without explicit authorization.
- Protect backup files and restoration procedures.
- Validate database configuration before use.
- Distinguish URL-format validation from actual connectivity.
- Require explicit approval for destructive database operations.

Database configuration checks do not prove that migrations are correct or that the database is operational.

—

## 8. Security Guidelines

All shell utilities must follow the MedOrbits security policy.

### Credential protection

- Never hardcode API keys, tokens or passwords.
- Never commit populated `.env` files.
- Use `.env.example` for non-sensitive templates.
- Use deployment secret managers or protected environment variables.
- Never print secrets in terminal output or CI logs.
- Avoid placing credentials in command-line arguments where they may be exposed in process listings.

### Filesystem protection

- Validate paths before deletion or modification.
- Avoid unrestricted recursive deletion.
- Protect application storage and user uploads.
- Avoid following untrusted symbolic links.
- Use private permissions for temporary files.
- Restrict sensitive files to the minimum necessary permissions.

### Operational protection

- Require explicit confirmation for destructive actions.
- Protect production deployment operations.
- Require authorization for database restoration.
- Do not execute untrusted downloaded scripts.
- Use least-privilege execution.
- Keep operational logs free of sensitive values.

Security flags and environment variables are not substitutes for actual access control or authorization.

—

## 9. Logging and Exit Codes

Use standard output for normal results and standard error for failures.

Logs should include:

- UTC timestamps.
- Operation identifiers.
- Severity levels.
- Execution context.
- Relevant non-sensitive diagnostic information.
- Final operation status.

Never include passwords, tokens, private keys or connection credentials.

### Standard exit codes

| Exit code | Meaning |
|—|—|
| `0` | Success |
| `1` | General failure |
| `2` | Invalid arguments |
| `3` | Missing dependency |
| `4` | Validation failure |
| `5` | Permission or security failure |

Individual scripts may document additional exit codes where necessary. Their documented behavior must remain consistent across CLI and CI integrations.

—

## 10. CI/CD Integration

Shell scripts may be integrated with:

- GitHub Actions.
- Render deployment workflows.
- Local development environments.
- Scheduled maintenance jobs.
- Repository quality checks.
- Database maintenance workflows.

### CI requirements

Scripts should:

1. Support non-interactive execution.
2. Use deterministic validation procedures.
3. Return meaningful exit codes.
4. Avoid modifying production data during ordinary checks.
5. Avoid depending on interactive terminal input.
6. Keep credentials out of logs.
7. Support explicit configuration through environment variables.
8. Provide actionable failure messages.
9. Clean up temporary resources.
10. Avoid claiming that optional checks succeeded when they were skipped.

### Suggested validation sequence

```bash
npm run metadata:check
npm run lint:shell
npm run test:commands
npm run test:environment
npm run test:functions
npm run test:scripts
npm run test:database
```

Database connectivity should be enabled only in CI environments with an appropriately configured PostgreSQL service.

—

## 11. Maintenance Checklist

Before merging or releasing shell changes:

- [ ] Validate Bash syntax.
- [ ] Run ShellCheck.
- [ ] Test supported Bash versions.
- [ ] Verify executable permissions.
- [ ] Check argument validation.
- [ ] Review error handling and exit codes.
- [ ] Review destructive commands.
- [ ] Verify secret handling.
- [ ] Validate filesystem operations.
- [ ] Test CI compatibility.
- [ ] Verify database safety.
- [ ] Update package metadata.
- [ ] Update the manifest where necessary.
- [ ] Update documentation.
- [ ] Review changes before deployment.

—

## 12. Development Policy

Keep shell scripts small, focused, reusable and independently testable.

Prefer dedicated scripts for individual responsibilities rather than one large script handling unrelated operations.

Follow these principles:

- Single responsibility.
- Explicit interfaces.
- Predictable execution.
- Reusable functions.
- Centralized configuration.
- Minimal external dependencies.
- Secure defaults.
- Clear operational documentation.
- Automated validation.
- Backward compatibility where practical.

All production scripts must be reviewed and tested before deployment.

Changes affecting package metadata, database operations, security policies or deployment behavior must be reviewed for compatibility with the main MedOrbits application.

—

## 13. Versioning and Governance

The shell package follows the MedOrbits Global project release policy.

| Metadata | Value |
|—|—|
| Project | MedOrbits Global |
| Package | `@medorbits/shell` |
| Project version | 4.1.0 |
| Package version | 4.1.0 |
| Package manager | npm 10.9.0 |
| Shell runtime | Bash 4+ |
| Database provider | PostgreSQL |
| License | UNLICENSED |
| Package visibility | Private |
| Maintainer | MedOrbits Global |

The package version is maintained in `package.json` and synchronized with the project version.

The manifest has its own independent schema/manifest version.

Changes to the package interface, runtime requirements, security policy or operational behavior must be reflected in the relevant documentation and metadata.

—

**Maintainer:** MedOrbits Global  
**Project Version:** 4.1.0  
**Package:** `@medorbits/shell`  
**License:** UNLICENSED  
**Status:** Active Development
