
# MedOrbits Local Agent — Backup Manager

**File:** `/local-agent/agent-backup/agent-backup.md`  
**Script:** `/local-agent/agent-backup/agent-backup.sh`  
**Documentation version:** `1.1.0`  
**Target runtime:** Bash 4+  
**Dependencies:** `tar`, `gzip`, `sha256sum`, `find`, `sort`, `date`, `mktemp`, `mkdir`, `rm`, `flock` (if used for locking)

—

## 1. Purpose

The MedOrbits Local Agent Backup Manager provides a controlled backup and recovery mechanism for the local-agent project and its parent repository.

It supports:

- Local-agent directory backups.
- Full-repository backups.
- Timestamped compressed archives.
- SHA-256 checksum generation and verification.
- Backup listing.
- Configurable backup retention.
- Safe restoration into a separate destination.
- Exclusion of environment secrets, private keys, caches, and generated artifacts.
- Basic concurrency protection for backup and restore operations.
- Backup integrity checks before restoration.

The backup manager is intended for local development, maintenance, and disaster recovery preparation.

—

## 2. Directory Structure

Expected project structure:

```text
repository-root/
├── local-agent/
│   ├── agent-backup/
│   │   ├── agent-backup.sh
│   │   └── agent-backup.md
│   ├── backups/
│   │   ├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz
│   │   ├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz.sha256
│   │   ├── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz
│   │   └── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz.sha256
│   └── ...
├── ...
└── .git/
```

### Runtime files

The backup manager may create temporary files during operations:

- Lock files.
- Temporary checksum files.
- Temporary archive files.
- Temporary extraction directories.

These files must be removed when operations complete successfully or fail.

The backup destination must be excluded from the source archive to prevent recursive backups.

The active lock file must also be excluded from backup archives.

—

## 3. Installation

From the repository root:

```bash
chmod +x local-agent/agent-backup/agent-backup.sh
```

Check the installed script version:

```bash
./local-agent/agent-backup/agent-backup.sh —version
```

Display available commands:

```bash
./local-agent/agent-backup/agent-backup.sh —help
```

Check shell syntax:

```bash
bash -n local-agent/agent-backup/agent-backup.sh
```

—

## 4. Commands

### 4.1 Create a local-agent backup

```bash
./local-agent/agent-backup/agent-backup.sh backup
```

Creates a timestamped compressed archive of the local-agent directory.

The archive should exclude:

- `.env` files.
- Private keys and certificates.
- Runtime logs.
- Python caches.
- Node.js dependencies.
- Generated reports.
- Local databases.
- AI model files.
- Existing backup archives.
- Temporary files.
- Active lock files.

### 4.2 Create a full-repository backup

```bash
./local-agent/agent-backup/agent-backup.sh backup —full
```

Creates a timestamped archive of the repository root.

The full-repository backup should exclude:

- `.git/` metadata by default.
- `node_modules/`.
- Python virtual environments.
- Build and distribution folders.
- Environment secrets.
- Private credentials.
- Local backup storage.
- Temporary files.
- Runtime caches.

### 4.3 List available backups

```bash
./local-agent/agent-backup/agent-backup.sh list
```

Displays recognized backup archives, including:

- Archive filename.
- Backup type.
- File size.
- Modification date.
- Checksum availability.

### 4.4 Verify backups

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

Verification should:

1. Locate recognized backup archives.
2. Check whether their SHA-256 sidecar files exist.
3. Verify archive checksums.
4. Test archive readability.
5. Report successful and failed verification results.

A backup without a checksum file should be reported as unverified.

### 4.5 Restore a backup

```bash
./local-agent/agent-backup/agent-backup.sh restore \
  /path/to/medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz
```

The restore operation must:

1. Confirm that the archive exists.
2. Verify its checksum when a sidecar is available.
3. Test archive readability.
4. Inspect archive entries for unsafe paths.
5. Reject path traversal and unsafe extraction targets.
6. Create a new, separate restoration directory.
7. Extract without overwriting the active repository.
8. Report the restoration destination.

**Never extract an untrusted archive directly into the production repository.**

Review restored files before transferring them into the active project.

—

## 5. Configuration

Configuration is supplied through environment variables.

| Variable | Default | Purpose |
|—|—|—|
| `MEDORBITS_REPO_ROOT` | Auto-detected | Explicit repository root |
| `MEDORBITS_BACKUP_DIR` | `local-agent/backups` | Backup storage directory |
| `MEDORBITS_BACKUP_RETENTION_DAYS` | `30` | Backup retention period |
 
### Example: Set repository root

```bash
export MEDORBITS_REPO_ROOT=“$PWD”
```

### Example: Set a custom backup directory

```bash
export MEDORBITS_BACKUP_DIR=“$HOME/medorbits-backups”
```

### Example: Change retention to 14 days

```bash
MEDORBITS_REPO_ROOT=“$PWD” \
MEDORBITS_BACKUP_RETENTION_DAYS=14 \
./local-agent/agent-backup/agent-backup.sh backup —full
```

### Disable automatic retention rotation

```bash
MEDORBITS_BACKUP_RETENTION_DAYS=0 \
./local-agent/agent-backup/agent-backup.sh backup
```

A retention value of `0` should disable automatic deletion of old backups.

Retention cleanup should only operate on recognized backup files inside the configured backup directory. It must never delete arbitrary files or follow symlinks outside that directory.

—

## 6. Backup Integrity

Every successful backup should generate a SHA-256 checksum file alongside the archive.

Example:

```text
medorbits-local-agent-20261129-020000.tar.gz
medorbits-local-agent-20261129-020000.tar.gz.sha256
```

Verify a specific archive independently:

```bash
cd local-agent/backups

sha256sum —check \
  medorbits-local-agent-20261129-020000.tar.gz.sha256
```

A successful checksum comparison establishes that the archive matches its checksum file.

It does not establish authenticity if an attacker can modify both files.

For stronger protection, store signed checksums or authenticated backup manifests separately from the backup archive.

—

## 7. Security Requirements

The backup manager must follow these security requirements:

1. Never intentionally include `.env` files or production secrets.
2. Exclude private keys, credentials, and certificates.
3. Restrict access to the backup directory.
4. Avoid following symbolic links outside the intended source directory.
5. Exclude the backup destination from the archive source.
6. Validate archive paths before extraction.
7. Reject absolute paths and `..` path traversal entries.
8. Never overwrite the active repository during restoration.
9. Verify checksums before restoration whenever possible.
10. Do not execute restored scripts automatically.
11. Encrypt backups before transferring them to external storage.
12. Maintain at least one backup outside the primary machine.
13. Avoid placing backup archives in public web-accessible directories.

### Important

Excluding common secret filenames and extensions is not a complete data-loss-prevention mechanism.

Before transferring or sharing an archive, inspect its contents:

```bash
tar -tzf backup-file.tar.gz
```

Check for potentially sensitive filenames and unexpected files.

—

## 8. Concurrency Protection

Backup and restore operations should use a lock mechanism to prevent conflicting operations.

The lock should:

- Be acquired before modifying backup storage.
- Prevent simultaneous backup or restore operations where necessary.
- Be released on normal exit.
- Be released on handled interruption or failure.
- Avoid deleting a lock owned by another running process.

Stale lock files must be reviewed before removal.

Do not automatically delete a lock simply because its file exists. Confirm that the owning process is no longer running.

If the implementation uses `flock`, verify that it is available on the target operating system.

—

## 9. Automation and Scheduling

A daily backup can be scheduled through cron.

Example — execute every day at 02:00:

```cron
0 2 * * * cd /path/to/repository && ./local-agent/agent-backup/agent-backup.sh backup >> /var/log/medorbits-backup.log 2>&1
```

Replace `/path/to/repository` with the actual repository path.

Before enabling scheduled execution:

1. Test the command manually.
2. Verify the backup destination permissions.
3. Confirm the required commands are available in the cron environment.
4. Check that the backup destination has sufficient disk space.
5. Verify the resulting archive and checksum.
6. Configure log rotation for the backup log.

Do not assume that a successful cron invocation means the backup is valid. Monitor the backup verification results.

—

## 10. Recovery Procedure

Follow this procedure when restoring a backup.

### Step 1 — Stop modifying processes

Stop application processes that may modify files being recovered.

### Step 2 — Identify the backup

```bash
./local-agent/agent-backup/agent-backup.sh list
```

Select the appropriate archive.

### Step 3 — Verify integrity

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

### Step 4 — Restore separately

```bash
./local-agent/agent-backup/agent-backup.sh restore \
  /path/to/backup-file.tar.gz
```

### Step 5 — Inspect restored content

Review the restored directory and compare it with the active repository.

### Step 6 — Recover required files

Copy only the files that are required.

Avoid blindly replacing the entire production repository.

### Step 7 — Validate the project

Run applicable checks:

```bash
bash -n local-agent/agent-backup/agent-backup.sh

python -m compileall -q local-agent

npm run lint
```

Run only the checks supported by the actual project configuration.

### Step 8 — Resume services

Restart application services after confirming that the restored files are correct.

—

## 11. Operational Limitations

The backup manager has the following limitations:

- It is not a live database backup system.
- Files modified during archive creation may not represent a consistent snapshot.
- Git metadata is excluded by default.
- Environment files and common private-key files are intentionally excluded.
- SHA-256 sidecar files are not independently signed.
- Retention is based on filesystem modification time.
- A backup cannot guarantee recovery of files excluded by its configuration.
- External storage and encryption are separate operational responsibilities.
- Platform-specific commands may require adjustments on Windows or non-GNU Unix systems.

### Database backups

Use database-native backup utilities for database recovery.

For example:

- PostgreSQL: `pg_dump`
- MySQL: `mysqldump`
- SQLite: SQLite backup API or a coordinated database backup

Coordinate database backups with application activity to avoid inconsistent data.

—

## 12. Recommended Validation

Run these commands after installing the backup manager:

### Syntax validation

```bash
bash -n local-agent/agent-backup/agent-backup.sh
```

### Help

```bash
./local-agent/agent-backup/agent-backup.sh —help
```

### Version

```bash
./local-agent/agent-backup/agent-backup.sh —version
```

### Create a backup

```bash
./local-agent/agent-backup/agent-backup.sh backup
```

### Verify backups

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

### List backups

```bash
./local-agent/agent-backup/agent-backup.sh list
```

### Test restoration

Restore a test archive into a separate directory and inspect the resulting files.

Do not rely on the backup system for disaster recovery until a complete test restoration has been successfully performed.

—

## 13. Maintenance

Update this document whenever the backup implementation changes.

Keep the following synchronized:

- Script version.
- Supported operating systems.
- Runtime dependencies.
- Backup naming conventions.
- Exclusion rules.
- Configuration variables.
- Retention behavior.
- Restore behavior.
- Security controls.
- Validation commands.

Review the backup exclusion list whenever new secret, cache, database, or runtime directories are added to MedOrbits Local Agent.

—

## 14. Implementation Checklist

- [ ] Script supports `—help`.
- [ ] Script supports `—version`.
- [ ] Local-agent backup works.
- [ ] Full-repository backup works.
- [ ] Backup storage is excluded from source archives.
- [ ] Temporary files are cleaned up.
- [ ] Checksum files are generated.
- [ ] Checksum verification works.
- [ ] Archive readability is tested.
- [ ] Backup listing works.
- [ ] Retention behavior is correct.
- [ ] Restore uses a separate destination.
- [ ] Unsafe archive paths are rejected.
- [ ] Concurrent operations are controlled.
- [ ] Secret exclusions are reviewed.
- [ ] Test restoration succeeds.

—

**Documentation status:** Prepared for MedOrbits Local Agent Backup Manager.

**Release status:** Documentation only. The installed `agent-backup.sh` must be inspected and tested against these requirements before declaring the backup manager production-ready.
