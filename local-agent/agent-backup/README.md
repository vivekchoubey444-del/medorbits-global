
# MedOrbits Local Agent — Agent Backup

**Directory:** `/local-agent/agent-backup/`  
**Component:** Local Agent Backup and Recovery  
**Version:** `1.1.0`  
**Runtime:** Bash 4+  
**Status:** Implementation documentation

—

## 1. Overview

The `agent-backup` module provides backup and recovery utilities for the MedOrbits Local Agent.

It is designed to preserve recoverable copies of project files, verify archive integrity, manage backup retention, and restore archived files into a separate directory without intentionally overwriting the active repository.

### Core capabilities

- Local-agent directory backup.
- Full-repository backup.
- Timestamped compressed archives.
- SHA-256 checksum generation.
- Backup integrity verification.
- Backup listing.
- Configurable retention.
- Isolated archive restoration.
- Concurrency protection using a lock directory.
- Exclusion of common secrets, caches, build artifacts, and runtime files.

—

## 2. Directory Contents

```text
local-agent/
└── agent-backup/
    ├── README.md
    ├── agent-backup.md
    └── agent-backup.sh
```

Additional runtime directories:

```text
local-agent/
├── agent-backup/
│   ├── .agent-backup.lock.d/
│   │   └── pid
│   └── ...
└── backups/
    ├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz
    ├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz.sha256
    ├── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz
    └── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz.sha256
```

### File descriptions

| File | Purpose |
|—|—|
| `README.md` | Module overview and quick-start instructions |
| `agent-backup.md` | Detailed backup and recovery documentation |
| `agent-backup.sh` | Backup, verification, listing, rotation, and restore utility |

Runtime files are created when operations execute. They should not be committed as project artifacts.

—

## 3. Requirements

### Runtime

- Bash 4 or later.
- GNU-compatible TAR utilities recommended.
- Sufficient disk space for compressed archives.
- Write permission to the backup destination.

### Required commands

- `tar`
- `gzip`
- `sha256sum`
- `find`
- `sort`
- `date`
- `mktemp`
- `mkdir`
- `rm`
- `mv`
- `du`
- `awk`
- `dirname`

The script uses Bash features and utility options that may differ on macOS and other Unix-like systems. Validate compatibility before deployment.

—

## 4. Installation

From the repository root:

```bash
chmod +x local-agent/agent-backup/agent-backup.sh
```

Validate shell syntax:

```bash
bash -n local-agent/agent-backup/agent-backup.sh
```

Display the installed version:

```bash
./local-agent/agent-backup/agent-backup.sh —version
```

Display available commands:

```bash
./local-agent/agent-backup/agent-backup.sh —help
```

—

## 5. Quick Start

### Create a local-agent backup

```bash
./local-agent/agent-backup/agent-backup.sh backup
```

Creates an archive of the local-agent directory.

### Back up the complete repository

```bash
./local-agent/agent-backup/agent-backup.sh backup —full
```

Creates an archive of the detected repository root.

### List available archives

```bash
./local-agent/agent-backup/agent-backup.sh list
```

### Verify archive integrity

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

### Restore an archive

```bash
./local-agent/agent-backup/agent-backup.sh restore \
  /path/to/medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz
```

Restoration extracts the archive into a newly created directory under the configured backup location.

Review restored files before copying them into the active repository.

—

## 6. Configuration

The backup utility supports the following environment variables.

| Variable | Default | Description |
|—|—|—|
| `MEDORBITS_REPO_ROOT` | Automatically detected | Repository root |
| `MEDORBITS_BACKUP_DIR` | `local-agent/backups` | Backup destination |
| `MEDORBITS_BACKUP_RETENTION_DAYS` | `30` | Backup retention period |

### Example: Specify repository root

```bash
export MEDORBITS_REPO_ROOT=“$PWD”
```

### Example: Set a custom backup location

```bash
export MEDORBITS_BACKUP_DIR=“$HOME/medorbits-backups”
```

### Example: Set retention to 14 days

```bash
MEDORBITS_REPO_ROOT=“$PWD” \
MEDORBITS_BACKUP_RETENTION_DAYS=14 \
./local-agent/agent-backup/agent-backup.sh backup —full
```

### Disable automatic rotation

```bash
MEDORBITS_BACKUP_RETENTION_DAYS=0 \
./local-agent/agent-backup/agent-backup.sh backup
```

Setting retention to `0` disables automatic removal of expired backups.

—

## 7. Archive Naming

Backup archives use timestamp-based filenames.

```text
backups/
├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz
├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz.sha256
├── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz
└── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz.sha256
```

If a timestamp already exists, the script adds a numeric suffix to avoid overwriting the existing archive.

Each successful backup should have a corresponding SHA-256 sidecar file.

—

## 8. Backup Integrity

The backup manager verifies archive compression and generates a SHA-256 checksum after creating the archive.

Verify all available backups:

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

Independent verification:

```bash
cd local-agent/backups

sha256sum —check \
  medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz.sha256
```

A checksum detects differences between an archive and its checksum file. It does not independently prove authenticity if both files can be modified by an attacker.

For critical backups, store signed checksums or authenticated manifests separately.

—

## 9. Security

The backup utility excludes common generated directories and environment or private-key files according to its configured TAR exclusion patterns.

### Security recommendations

1. Restrict access to backup archives.
2. Do not commit backups containing confidential information.
3. Store production credentials separately in an approved secrets manager.
4. Encrypt backups before transferring them outside the local machine.
5. Verify archives before restoration.
6. Treat restored scripts and configuration files as untrusted until reviewed.
7. Maintain a separate backup copy outside the repository.
8. Review archive contents before sharing.
9. Avoid storing backups in publicly accessible web directories.
10. Regularly test restoration procedures.

### Important limitations

Exclusion patterns do not guarantee that every secret or sensitive file will be omitted.

The current script excludes several common secret filenames and extensions, but it is not a complete data-loss-prevention system.

Inspect archive contents before transferring or sharing them:

```bash
tar -tzf backup-file.tar.gz
```

—

## 10. Concurrency Protection

The backup manager uses a lock directory:

```text
local-agent/agent-backup/.agent-backup.lock.d/
```

The lock directory contains a PID file identifying the process that acquired the lock.

It prevents another instance of the script from starting a conflicting backup or restore operation while the lock is held.

### Stale lock handling

If the process terminates unexpectedly, the lock directory may remain.

Before removing it:

1. Read the recorded PID.
2. Check whether the process is still running.
3. Confirm that no backup or restore operation is active.
4. Remove the stale lock directory only after manual review.

Never remove a lock directory belonging to an active operation.

—

## 11. Automation

A daily backup can be scheduled with cron after manual validation.

Example — every day at 02:00:

```cron
0 2 * * * cd /path/to/repository && ./local-agent/agent-backup/agent-backup.sh backup >> /var/log/medorbits-backup.log 2>&1
```

Replace `/path/to/repository` with the actual repository location.

Before enabling scheduling:

- Test the command manually.
- Confirm directory permissions.
- Verify the backup destination.
- Check available disk space.
- Confirm that required utilities are available in the cron environment.
- Configure log rotation.
- Periodically verify generated backups.

—

## 12. Recovery Workflow

Follow this procedure when recovering project files.

1. Identify the required backup archive.
2. Verify its checksum when available.
3. Confirm archive readability.
4. Restore into a separate directory.
5. Inspect restored files and configuration.
6. Recover only the required files.
7. Run repository tests and security checks.
8. Validate application configuration.
9. Resume services after confirming recovery.

### Important restore restrictions

The current script rejects symbolic and hard links in restore archives.

This is intentionally restrictive to reduce link-based extraction risks. Archives containing legitimate links require a separately reviewed restoration process.

The script also rejects unsafe archive paths, but restoration should still be performed only with trusted archives.

—

## 13. Database Backup Limitations

The agent backup manager does not provide a consistent live database backup.

Use database-native utilities for database recovery.

| Database | Recommended backup utility |
|—|—|
| PostgreSQL | `pg_dump` |
| MySQL | `mysqldump` |
| SQLite | SQLite backup API or coordinated backup |

Coordinate database backups with application activity to avoid inconsistent data.

—

## 14. Validation

Run the following checks after installation.

### Syntax validation

```bash
bash -n local-agent/agent-backup/agent-backup.sh
```

### Version check

```bash
./local-agent/agent-backup/agent-backup.sh —version
```

### Help check

```bash
./local-agent/agent-backup/agent-backup.sh —help
```

### Create backup

```bash
./local-agent/agent-backup/agent-backup.sh backup
```

### Verify backup

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

### List backups

```bash
./local-agent/agent-backup/agent-backup.sh list
```

### Restoration test

Restore a test archive into a separate directory and inspect the recovered content.

Do not rely on this utility for disaster recovery until a complete test restoration has been performed successfully.

—

## 15. Operational Limitations

- Database contents require database-native backup procedures.
- Concurrent file modifications can produce an inconsistent snapshot.
- Git metadata is excluded by default.
- Environment files and common private-key extensions are excluded.
- SHA-256 checksums do not independently establish authenticity.
- Retention is based on filesystem modification time.
- External storage and encryption are separate responsibilities.
- Platform compatibility must be validated.
- A backup cannot recover files that were excluded or never successfully archived.

—

## 16. Maintenance

Keep this README synchronized with:

- `agent-backup.sh`
- `agent-backup.md`

Update documentation whenever the following change:

- Script version.
- Supported operating systems.
- Runtime dependencies.
- Backup naming conventions.
- Exclusion rules.
- Environment variables.
- Retention behavior.
- Locking mechanism.
- Archive verification.
- Restoration behavior.
- Security requirements.

—

## 17. Implementation Checklist

- [ ] Script supports `—help`.
- [ ] Script supports `—version`.
- [ ] Local-agent backup works.
- [ ] Full-repository backup works.
- [ ] Backup directory is excluded from source archives.
- [ ] Archive naming avoids overwriting existing files.
- [ ] Temporary files are cleaned up.
- [ ] SHA-256 checksums are generated.
- [ ] Checksum verification works.
- [ ] Archive readability is checked.
- [ ] Backup listing works.
- [ ] Retention behavior is correct.
- [ ] Restore uses a separate destination.
- [ ] Unsafe archive paths are rejected.
- [ ] Link-based extraction risks are addressed.
- [ ] Concurrent operations are controlled.
- [ ] Secret exclusions are reviewed.
- [ ] Test restoration succeeds.

—

**Module objective:** Provide a documented, verifiable, and recoverable backup process for MedOrbits Local Agent without intentionally overwriting active repository files.

**Release note:** Documentation version 1.1.0 is aligned with the proposed backup script version 1.1.0. Production readiness remains subject to execution and restoration testing on the target repository.
