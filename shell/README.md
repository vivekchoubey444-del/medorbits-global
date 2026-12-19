# MedOrbits Shell

**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Directory:** `/shell/`

## 1. Overview

The shell directory contains command-line utilities, operational scripts, development tools and automation workflows for managing the MedOrbits repository.

## 2. Recommended Structure

```text
shell/
├── README.md
├── scripts/
│   ├── audit.sh
│   ├── backup.sh
│   ├── build.sh
│   ├── clean.sh
│   ├── deploy.sh
│   ├── health-check.sh
│   ├── install.sh
│   ├── lint.sh
│   ├── test.sh
│   └── validate.sh
│
├── config/
├── commands/
├── utilities/
└── logs/
```

This is the recommended structure, not a declaration that every file exists.

## 3. Responsibilities

| Component | Purpose |
|—|—|
| `scripts/` | Shell automation |
| `config/` | Script configuration |
| `commands/` | Reusable operational commands |
| `utilities/` | Shared shell functions |
| `logs/` | Local execution logs |

## 4. Supported Environments

- Linux
- macOS
- Windows through WSL or Git Bash
- CI/CD environments with Bash

Scripts should target Bash and declare their interpreter explicitly.

```bash
#!/usr/bin/env bash
set -Eeuo pipefail
```

## 5. Execution Standards

All scripts should:

- Use strict Bash mode.
- Validate required arguments.
- Check command availability.
- Quote variable expansions.
- Handle errors explicitly.
- Return meaningful exit codes.
- Avoid destructive defaults.
- Support non-interactive CI execution.
- Avoid exposing credentials.

## 6. Common Commands

Run a script from the repository root:

```bash
bash shell/scripts/audit.sh
```

Make a script executable:

```bash
chmod +x shell/scripts/audit.sh
```

Run shell syntax validation:

```bash
bash -n shell/scripts/audit.sh
```

Check scripts with ShellCheck:

```bash
shellcheck shell/scripts/*.sh
```

## 7. Security Guidelines

- Never hardcode API keys or passwords.
- Never commit `.env` files or private credentials.
- Validate file paths before deletion or modification.
- Avoid executing untrusted downloaded scripts.
- Use least-privilege permissions.
- Protect deployment and database operations.
- Do not print secrets in CI logs.
- Require explicit confirmation for destructive actions.

## 8. Logging and Exit Codes

Use standard output for normal results and standard error for failures.

| Exit code | Meaning |
|—|—|
| `0` | Success |
| `1` | General failure |
| `2` | Invalid arguments |
| `3` | Missing dependency |
| `4` | Validation failure |
| `5` | Permission or security failure |

Logs should include timestamps and operation context without sensitive values.

## 9. CI/CD Integration

Shell scripts may be used by:

- GitHub Actions.
- Render deployment workflows.
- Local development environments.
- Scheduled maintenance jobs.
- Repository quality checks.

Scripts should be deterministic and safe to rerun.

## 10. Maintenance Checklist

- [ ] Validate Bash syntax.
- [ ] Run ShellCheck.
- [ ] Test on supported environments.
- [ ] Verify file permissions.
- [ ] Check error handling.
- [ ] Review destructive commands.
- [ ] Verify secret handling.
- [ ] Update documentation.
- [ ] Test CI compatibility.

## 11. Development Policy

Keep shell scripts small, focused and reusable.

Prefer dedicated scripts for individual operations rather than one large script handling unrelated tasks.

All production scripts must be reviewed and tested before deployment.

—

**Maintainer:** MedOrbits Global  
**Version:** 3.2.2  
**License:** MIT
