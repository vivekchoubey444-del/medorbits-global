# MedOrbits Local Agent — Agent Backup

> **Backup & Recovery Module**
>
> Controlled archive creation, integrity verification, retention, and isolated restoration for MedOrbits Local Agent.

| Property | Value |
|—|—|
| Module | `agent-backup` |
| Directory | `/local-agent/agent-backup/` |
| Main script | `agent-backup.sh` |
| Detailed documentation | `agent-backup.md` |
| README version | `1.2.0` |
| Compatible script version | `1.2.0` |
| Runtime | Bash 4+ |
| Archive format | TAR.GZ |
| Integrity algorithm | SHA-256 |
| Restore validation | Python 3 |
| Default retention | 30 days |
| Status | Implementation documentation |

—

## 1. Overview

The `agent-backup` module provides backup and recovery utilities for the MedOrbits Local Agent.

It is designed to preserve recoverable copies of project files, verify archive integrity, manage backup retention, and restore archived content into a separate directory without intentionally overwriting the active repository.

### Core capabilities

- Local-agent directory backup.
- Full-repository backup.
- Timestamped compressed archives.
- SHA-256 checksum generation and verification.
- Backup listing.
- Configurable retention.
- Isolated archive restoration.
- Archive path and entry-type validation.
- Concurrency protection using a lock directory.
- Exclusion of common secrets, dependencies, caches, and generated artifacts.

### Operational principle

Backups are created as independent archives. Restoration takes place in a new directory, allowing recovered files to be inspected before they are transferred into the active project.

—

## 2. Directory Structure

Expected module structure:

```text
local-agent/
│
├── agent-backup/
│   ├── README.md
│   ├── agent-backup.md
│   └── agent-backup.sh
│
├── backups/
│   ├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz
│   ├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz.sha256
│   ├── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz
│   └── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz.sha256
│
└── ...
```

### Runtime-generated files

The backup manager may create:

```text
agent-backup/
└── .agent-backup.lock.d/
    └── pid
```

Additional temporary files are created during archive generation, checksum generation, and archive inspection.

Restoration creates a separate directory under the configured backup destination:

```text
backups/
└── restored-YYYYMMDD-HHMMSS-XXXXXXXXXX/
```

Runtime files should not be committed as project artifacts.

### File descriptions

| File | Responsibility |
|—|—|
| `README.md` | Module overview and quick-start instructions |
| `agent-backup.md` | Detailed operational and recovery documentation |
| `agent-backup.sh` | Backup, verification, listing, retention, and restore utility |

—

## 3. Requirements

### Runtime

- Bash 4 or later.
- GNU tar.
- gzip.
- Python 3.
- Sufficient disk space for compressed archives.
- Write permission to the configured backup destination.

### Required commands

| Command | Purpose |
|—|—|
| `tar` | Archive creation and extraction |
| `gzip` | Compression integrity |
| `sha256sum` | Checksum operations |
| `find` | File discovery |
| `sort` | Archive listing |
| `date` | Timestamp generation |
| `mktemp` | Temporary files and directories |
| `mkdir` | Directory and lock creation |
| `rm` | Cleanup |
| `mv` | Archive publication |
| `du` | Archive size reporting |
| `awk` | Size formatting |
| `tr` | Text processing |
| `grep` | Validation checks |
| `dirname` | Path handling |
| `python3` | Archive safety validation |

**Compatibility:** The current implementation targets GNU/Linux. Validate GNU utility availability and behavior before deployment on macOS, Windows Git Bash, MSYS2, or other Unix-like environments.

—

## 4. Installation

From the repository root:

### Set executable permission

```bash
chmod +x local-agent/agent-backup/agent-backup.sh
```

### Validate shell syntax

```bash
bash -n local-agent/agent-backup/agent-backup.sh
```

### Check installed version

```bash
./local-agent/agent-backup/agent-backup.sh —version
```

### Display available commands

```bash
./local-agent/agent-backup/agent-backup.sh —help
```

Expected version output:

```text
MedOrbits Local Agent Backup Manager 1.2.0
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

The backup utility supports these environment variables.

| Variable | Default | Description |
|—|—|—|
| `MEDORBITS_REPO_ROOT` | Automatically detected | Repository root |
| `MEDORBITS_BACKUP_DIR` | `local-agent/backups` | Backup destination |
| `MEDORBITS_BACKUP_RETENTION_DAYS` | `30` | Backup retention period |

### Specify repository root

```bash
export MEDORBITS_REPO_ROOT=“$PWD”
```

### Set a custom backup location

```bash
export MEDORBITS_BACKUP_DIR=“$HOME/medorbits-backups”
```

### Set retention to 14 days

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

The script validates the repository root, backup directory, and retention value before performing operations.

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

Supported backup types:

- `local-agent`
- `repository`

If a timestamp already exists, a numeric suffix is added to avoid overwriting the existing archive.

Each successfully completed backup should have a corresponding SHA-256 sidecar.

—

## 8. Backup Integrity

The backup manager generates a SHA-256 checksum after archive creation and validates archive compression.

### Verify all backups

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

### Independently verify a specific archive

```bash
cd local-agent/backups

sha256sum —check \
  medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz.sha256
```

A successful checksum comparison establishes that the archive matches the checksum value stored in the sidecar.

It does not independently prove authenticity if both files can be modified by an attacker.

For critical backups, use signed checksums or authenticated manifests stored separately.

### Verification behavior

The `verify` command checks:

1. Archive discovery.
2. Checksum sidecar availability.
3. SHA-256 checksum validity.
4. Gzip integrity.
5. Archive path safety.
6. Archive member types.

Archives without checksum sidecars are reported as failed verification.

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

### Exclusion limitations

Exclusion patterns do not guarantee that every secret or sensitive file will be omitted.

The current implementation excludes several common secret filenames, extensions, and runtime directories. It is not a complete data-loss-prevention system.

Inspect archive contents before transferring or sharing them:

```bash
tar -tzf backup-file.tar.gz
```

### Symbolic links

The current implementation intentionally excludes symbolic links when creating backups.

The restore validator also rejects symbolic links, hard links, and special archive entries.

This restriction reduces link-based extraction risks but means that project structures relying on symbolic links may require separate handling.

—

## 10. Concurrency Protection

The backup manager uses an exclusive lock directory:

```text
local-agent/agent-backup/.agent-backup.lock.d/
└── pid
```

The PID file identifies the process that acquired the lock.

The lock prevents another instance from starting a conflicting backup or restore operation while the lock is held.

### Lock behavior

- Acquired before backup and restore operations.
- Records the current process ID.
- Released during normal cleanup.
- Released during handled interruption and termination.
- Existing locks are not automatically removed.
- Potentially stale locks require manual review.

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

A daily backup can be scheduled using cron after successful manual validation.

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
- Confirm required utilities are available in the cron environment.
- Configure log rotation.
- Periodically verify generated backups.
- Perform scheduled test restorations.

A successful cron invocation alone does not establish that a backup is recoverable.

—

## 12. Recovery Workflow

Follow this procedure when recovering project files.

1. Identify the required backup archive.
2. Verify its checksum when available.
3. Confirm archive compression integrity.
4. Validate archive paths and entry types.
5. Restore into a separate directory.
6. Inspect restored files and configuration.
7. Recover only the required files.
8. Run repository tests and security checks.
9. Validate application configuration.
10. Resume services after confirming recovery.

### Restore restrictions

The current script rejects:

- Absolute archive paths.
- Parent-directory traversal paths.
- Duplicate normalized paths.
- Symbolic links.
- Hard links.
- Special filesystem entries.

These restrictions are intentionally conservative.

Archives containing legitimate links require a separately reviewed restoration process.

Never extract an untrusted archive directly into the production repository.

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

Database backups should have their own retention, integrity, encryption, and recovery procedures.

—

## 14. Validation

Run these checks after installation.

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

### Create local-agent backup

```bash
./local-agent/agent-backup/agent-backup.sh backup
```

### Create full-repository backup

```bash
./local-agent/agent-backup/agent-backup.sh backup —full
```

### Verify backups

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
- Environment files and common private-key patterns are excluded.
- SHA-256 checksums do not independently establish authenticity.
- Retention is based on filesystem modification time.
- Symbolic links are intentionally excluded.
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
- Validation procedures.

Review the exclusion list whenever new sensitive, cache, database, or runtime directories are introduced into MedOrbits Local Agent.

—

## 17. Implementation Checklist

### Installation and runtime

- [ ] Script is executable.
- [ ] Bash 4+ is available.
- [ ] GNU tar is available.
- [ ] Python 3 is available.
- [ ] Required utilities are installed.
- [ ] Shell syntax validation succeeds.

### Backup creation

- [ ] Local-agent backup works.
- [ ] Full-repository backup works.
- [ ] Timestamp naming works.
- [ ] Duplicate timestamps are handled.
- [ ] Backup destination is excluded.
- [ ] Active lock directory is excluded.
- [ ] Sensitive-file exclusions are reviewed.
- [ ] Temporary files are cleaned up.
- [ ] Archive publication succeeds.

### Integrity and verification

- [ ] SHA-256 checksums are generated.
- [ ] Checksum verification works.
- [ ] Gzip integrity checks work.
- [ ] Archive path validation works.
- [ ] Unsafe entry types are rejected.
- [ ] Missing checksums are reported.

### Listing and retention

- [ ] Archive listing works.
- [ ] Archive sizes are displayed.
- [ ] Checksum availability is displayed.
- [ ] Retention period is configurable.
- [ ] Retention value `0` disables rotation.
- [ ] Only recognized archives are removed.

### Restoration

- [ ] Missing archives are rejected.
- [ ] Available checksums are verified.
- [ ] Unsafe archive paths are rejected.
- [ ] Links and special entries are rejected.
- [ ] Restoration uses a separate destination.
- [ ] Active repository files are not intentionally overwritten.
- [ ] Restored content is manually inspected.
- [ ] A complete restoration test succeeds.

### Security and operations

- [ ] Backup directory permissions are restricted.
- [ ] Lock behavior is tested.
- [ ] Stale locks are reviewed manually.
- [ ] Secret exclusions are reviewed.
- [ ] External backup storage is configured.
- [ ] Encryption requirements are addressed.
- [ ] Scheduled backups are monitored.
- [ ] Recovery procedures are documented.

—

## 18. Release Information

| Field | Status |
|—|—|
| Product | MedOrbits Local Agent |
| Module | Agent Backup |
| README version | 1.2.0 |
| Script version | 1.2.0 |
| Detailed documentation | 1.2.0 |
| Archive format | TAR.GZ |
| Integrity | SHA-256 |
| Restore mode | Isolated directory |
| Retention default | 30 days |
| Documentation status | Updated |
| Runtime verification | Pending |
| Restoration test | Pending |
| Production approval | Pending |

**Module objective:** Provide a documented, verifiable, and recoverable backup process for MedOrbits Local Agent without intentionally overwriting active repository files.

**Release note:** This README describes the v1.2.0 backup implementation. Documentation alignment does not constitute runtime verification. Successful backup creation, checksum verification, retention testing, and a complete restoration test are required before production approval.

—

*MedOrbits Local Agent · Agent Backup & Recovery*
