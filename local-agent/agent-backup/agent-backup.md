# MedOrbits Local Agent — Backup Manager

> **Technical Documentation · Backup & Recovery · Local Operations**

| Document property | Value |
|—|—|
| Document | `agent-backup.md` |
| Script | `agent-backup.sh` |
| Documentation version | `1.2.0` |
| Compatible script version | `1.2.0` |
| Runtime | Bash 4+ |
| Archive format | TAR.GZ |
| Integrity algorithm | SHA-256 |
| Restore validation | Python 3 |
| Default retention | 30 days |
| Operational scope | Local-agent / Full repository |

—

## 1. Overview

The MedOrbits Local Agent Backup Manager provides a controlled mechanism for creating, verifying, listing, retaining, and restoring project backups.

It supports two backup scopes:

- **Local-agent backup:** Archives the `local-agent/` directory.
- **Full-repository backup:** Archives the detected repository root.

The implementation creates compressed timestamped archives, generates SHA-256 checksum sidecars, validates archive contents, and restores backups into isolated directories.

### Core capabilities

| Capability | Description |
|—|—|
| Local backup | Back up the local-agent directory |
| Full backup | Back up the repository |
| Compression | GNU TAR with gzip |
| Integrity | SHA-256 checksum generation and verification |
| Listing | Discover recognized backup archives |
| Retention | Remove expired recognized backup archives |
| Restoration | Extract into a separate destination |
| Archive validation | Reject unsafe paths, links, and special entries |
| Concurrency | Exclusive lock directory |
| Configuration | Environment-variable based settings |

**Operational objective:** Maintain recoverable project copies without directly overwriting the active repository during restoration.

—

## 2. Directory Structure

Expected repository layout:

```text
repository-root/
│
├── local-agent/
│   │
│   ├── agent-backup/
│   │   ├── agent-backup.sh
│   │   └── agent-backup.md
│   │
│   ├── backups/
│   │   ├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz
│   │   ├── medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz.sha256
│   │   ├── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz
│   │   └── medorbits-repository-YYYYMMDD-HHMMSS.tar.gz.sha256
│   │
│   └── ...
│
├── .git/
├── package.json
└── ...
```

The actual backup location can be changed through `MEDORBITS_BACKUP_DIR`.

### Runtime-generated files

During execution, the script may create:

- Temporary archive files.
- Temporary checksum files.
- Lock directories and PID files.
- Temporary archive-inspection files.
- Isolated restoration directories.

Temporary files are removed during normal cleanup and handled termination.

A partially restored directory may remain after extraction failure so that its contents can be inspected. Remove it manually after review.

### Backup naming convention

```text
medorbits-{type}-{timestamp}.tar.gz
```

Supported types:

- `local-agent`
- `repository`

Timestamp format:

```text
YYYYMMDD-HHMMSS
```

A numeric suffix is added when an archive with the same timestamp already exists.

—

## 3. Installation

Run from the repository root.

### Step 1 — Set executable permission

```bash
chmod +x local-agent/agent-backup/agent-backup.sh
```

### Step 2 — Validate shell syntax

```bash
bash -n local-agent/agent-backup/agent-backup.sh
```

### Step 3 — Check the version

```bash
./local-agent/agent-backup/agent-backup.sh —version
```

### Step 4 — Display help

```bash
./local-agent/agent-backup/agent-backup.sh —help
```

Expected version output:

```text
MedOrbits Local Agent Backup Manager 1.2.0
```

—

## 4. Runtime Requirements

### Required software

| Dependency | Purpose |
|—|—|
| Bash 4+ | Script execution |
| GNU tar | Archive creation and extraction |
| gzip | Compression validation |
| sha256sum | Checksum generation and verification |
| find | File discovery |
| sort | Archive listing order |
| date | Timestamp generation |
| mktemp | Secure temporary files and directories |
| mkdir | Directory and lock creation |
| rm | Temporary and expired-file cleanup |
| mv | Archive publication |
| du | Archive size reporting |
| awk | Size formatting |
| tr | Supporting text processing |
| grep | Validation checks |
| Python 3 | Archive-member safety validation |

### Compatibility

The implementation targets GNU/Linux environments with GNU tar and standard GNU utilities.

macOS, Windows Git Bash, MSYS2, and other Unix-like environments may require dependency adjustments.

The script explicitly checks for GNU tar and Python 3.

—

## 5. Available Commands

### 5.1 Local-agent backup

```bash
./local-agent/agent-backup/agent-backup.sh backup
```

Creates a compressed backup of:

```text
repository-root/local-agent/
```

The archive excludes configured secret files, private-key patterns, caches, dependencies, generated artifacts, and backup storage.

### 5.2 Full-repository backup

```bash
./local-agent/agent-backup/agent-backup.sh backup —full
```

Creates a compressed backup of the detected repository root.

The full backup excludes Git metadata and configured runtime, dependency, cache, secret, and generated-file patterns.

### 5.3 List backups

```bash
./local-agent/agent-backup/agent-backup.sh list
```

Displays recognized archives, their sizes, and checksum availability.

### 5.4 Verify backups

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

The verification procedure:

1. Discovers recognized archive files.
2. Checks for the matching `.sha256` sidecar.
3. Verifies the SHA-256 checksum.
4. Tests gzip integrity.
5. Validates archive member paths and entry types.
6. Reports individual success or failure.
7. Returns a failure status if one or more backups fail verification.

A missing checksum is treated as a verification failure.

### 5.5 Restore a backup

```bash
./local-agent/agent-backup/agent-backup.sh restore \
  /path/to/medorbits-local-agent-YYYYMMDD-HHMMSS.tar.gz
```

Restoration takes place in a newly created directory under the configured backup directory.

Example destination:

```text
local-agent/backups/
└── restored-20261212-020000-XXXXXXXXXX/
```

The exact suffix is generated automatically.

The active repository is not intentionally overwritten.

### 5.6 Help and version

```bash
./local-agent/agent-backup/agent-backup.sh —help

./local-agent/agent-backup/agent-backup.sh —version
```

—

## 6. Backup Exclusion Policy

The backup manager excludes common sensitive and generated content.

| Category | Examples |
|—|—|
| Git metadata | `.git/` |
| Dependencies | `node_modules/` |
| Python environments | `.venv/`, `venv/`, `env/` |
| Python caches | `__pycache__/`, `.pytest_cache/` |
| Build output | `dist/`, `build/`, `.next/` |
| Environment files | `.env`, `.env.*` |
| Private keys | `*.pem`, `*.key`, `*.p12`, `*.pfx` |
| Credential files | `credentials.json`, `secrets.json` |
| SSH keys | `id_rsa`, `id_ed25519`, related patterns |
| Local databases | `*.sqlite`, `*.sqlite3`, `*.db` |
| Runtime files | `*.log`, `*.pid`, `*.tmp` |
| AI model files | `*.gguf`, `*.safetensors`, `*.onnx` |
| Backup storage | `backups/` |
| Backup locks | `.agent-backup.lock.d/` |

### Symbolic links

The current implementation excludes symbolic links from newly generated archives.

This is a deliberate restriction to reduce the risk of restoring links that point outside the intended destination.

### Important exclusion limitation

Exclusion patterns are not a complete secret-detection system.

A secret stored under an unexpected filename, embedded in application data, or included in a permitted file may still enter the archive.

Inspect backup contents before transferring them outside the machine.

```bash
tar -tzf backup-file.tar.gz
```

Also review the actual exclusion patterns in `agent-backup.sh` whenever new sensitive or generated directories are introduced.

—

## 7. Configuration

The backup manager uses environment variables.

| Variable | Default | Description |
|—|—|—|
| `MEDORBITS_REPO_ROOT` | Auto-detected | Explicit repository root |
| `MEDORBITS_BACKUP_DIR` | `local-agent/backups` | Backup storage directory |
| `MEDORBITS_BACKUP_RETENTION_DAYS` | `30` | Retention period in days |

### 7.1 Configure repository root

```bash
export MEDORBITS_REPO_ROOT=“$PWD”
```

### 7.2 Configure a custom backup destination

```bash
export MEDORBITS_BACKUP_DIR=“$HOME/medorbits-backups”
```

### 7.3 Set retention to 14 days

```bash
MEDORBITS_REPO_ROOT=“$PWD” \
MEDORBITS_BACKUP_RETENTION_DAYS=14 \
./local-agent/agent-backup/agent-backup.sh backup —full
```

### 7.4 Disable automatic retention

```bash
MEDORBITS_BACKUP_RETENTION_DAYS=0 \
./local-agent/agent-backup/agent-backup.sh backup
```

A value of `0` disables automatic backup rotation.

### Configuration validation

The script validates:

- Retention is a non-negative integer.
- The repository root exists.
- The local-agent directory exists.
- The backup destination can be created and resolved.
- The backup directory is not the repository root, local-agent directory, or backup script directory.

Use a dedicated backup destination with restricted filesystem permissions.

—

## 8. Backup Integrity

Every successfully published backup should have a corresponding SHA-256 checksum sidecar.

Example:

```text
medorbits-local-agent-20261212-020000.tar.gz
medorbits-local-agent-20261212-020000.tar.gz.sha256
```

### Checksum generation

The script generates the checksum from the completed temporary archive and publishes it alongside the final archive.

### Independent checksum verification

```bash
cd local-agent/backups

sha256sum —check \
  medorbits-local-agent-20261212-020000.tar.gz.sha256
```

Expected output:

```text
medorbits-local-agent-20261212-020000.tar.gz: OK
```

### Integrity interpretation

A successful checksum comparison establishes that the archive matches the checksum value in its sidecar.

It does not establish authenticity if an attacker can modify both files.

For stronger protection:

- Sign backup manifests.
- Store signatures separately.
- Keep an independent copy of checksums.
- Use encrypted external storage.
- Restrict write access to backup destinations.

—

## 9. Archive Validation and Restore Safety

Before extraction, the script validates archive contents using Python 3.

### Rejected archive entries

The current implementation rejects:

- Absolute archive paths.
- Parent-directory traversal (`..`).
- Invalid or empty member names.
- Backslash-based paths.
- Duplicate normalized member paths.
- Symbolic links.
- Hard links.
- Special filesystem entries.
- Archives exceeding the configured member-count limit.

The restore procedure also:

1. Checks archive existence.
2. Verifies the checksum when a sidecar exists.
3. Tests gzip integrity.
4. Validates archive member paths and types.
5. Creates a new isolated destination.
6. Restricts destination directory permissions.
7. Extracts without restoring original ownership or permissions.
8. Reports the destination.

### Missing checksum behavior

If the checksum sidecar is missing, restoration reports a warning.

The archive may still be restored after compression and archive-safety checks, but its integrity cannot be independently verified against a trusted checksum.

### Security warning

Archive validation reduces common extraction risks but cannot guarantee safety against every malicious archive, parser vulnerability, filesystem race, or resource-exhaustion attack.

Do not restore untrusted archives on a production machine.

Never extract directly into the active repository.

—

## 10. Concurrency Protection

The script uses an exclusive lock directory:

```text
local-agent/agent-backup/
└── .agent-backup.lock.d/
    └── pid
```

The lock is acquired before backup or restore operations.

### Lock behavior

- A running operation prevents another operation from acquiring the lock.
- The current process records its PID.
- The lock is released during normal cleanup and handled termination.
- An existing lock is not automatically removed.
- A lock that appears stale is reported for manual review.

### Stale lock handling

If the recorded PID no longer appears to be running, the script reports a possible stale lock.

Inspect the lock before removing it:

```bash
cat local-agent/agent-backup/.agent-backup.lock.d/pid
```

Confirm that no backup or restore process is active before manual removal.

Do not delete a lock belonging to an active process.

—

## 11. Backup Retention

Automatic rotation runs after successful backup creation.

Default retention:

```text
30 days
```

The script identifies recognized archive files in the configured backup directory using filesystem modification time.

Expired archives are removed together with their matching checksum sidecars.

### Retention controls

| Value | Behavior |
|—|—|
| `0` | Disable automatic rotation |
| `7` | Retain approximately the most recent seven days |
| `14` | Retain approximately the most recent fourteen days |
| `30` | Default retention |
| `90` | Retain approximately the most recent ninety days |

Retention is based on filesystem modification time, not archive creation metadata.

Only recognized `medorbits-*.tar.gz` archives and their matching checksum sidecars are targeted.

Review retention settings before enabling scheduled backups.

—

## 12. Automation and Scheduling

A daily backup can be scheduled using cron.

Example: run every day at 02:00.

```cron
0 2 * * * cd /path/to/repository && ./local-agent/agent-backup/agent-backup.sh backup >> /var/log/medorbits-backup.log 2>&1
```

Replace `/path/to/repository` with the actual repository path.

### Before enabling cron

1. Test the backup manually.
2. Verify backup destination permissions.
3. Confirm dependencies are available in the cron environment.
4. Check available disk space.
5. Verify the generated archive and checksum.
6. Configure log rotation.
7. Schedule periodic restoration tests.

A successful cron invocation alone does not establish that a backup is recoverable.

Use the `verify` command and perform regular test restorations.

—

## 13. Recovery Procedure

Follow this sequence during recovery.

### Step 1 — Stop modifying processes

Stop application processes that may be writing to files being recovered.

For database-backed applications, coordinate recovery with database operations.

### Step 2 — Identify the backup

```bash
./local-agent/agent-backup/agent-backup.sh list
```

Select the appropriate archive.

### Step 3 — Verify backup integrity

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

### Step 4 — Restore into an isolated directory

```bash
./local-agent/agent-backup/agent-backup.sh restore \
  /path/to/backup-file.tar.gz
```

### Step 5 — Inspect restored content

Review the restored directory.

Check:

- Expected project files.
- Configuration templates.
- Application source.
- Dependency manifests.
- Required documentation.
- Unexpected or sensitive files.

### Step 6 — Recover required files

Copy only the required files into the active repository.

Avoid blindly replacing the complete production project.

### Step 7 — Validate the project

Run checks supported by the actual repository configuration.

```bash
bash -n local-agent/agent-backup/agent-backup.sh

python3 -m compileall -q local-agent

npm run lint
```

The final command should only be executed if the relevant `package.json` defines a `lint` script.

### Step 8 — Resume services

Restart application services after confirming that recovered files are correct.

—

## 14. Database Backup Responsibilities

The Backup Manager is a filesystem archive utility.

It is not a live database backup system and does not guarantee transactionally consistent database snapshots.

Use database-native tools for database recovery.

| Database | Recommended backup utility |
|—|—|
| PostgreSQL | `pg_dump` |
| MySQL | `mysqldump` |
| SQLite | SQLite backup API or coordinated backup |

Database backup procedures should account for:

- Active transactions.
- Database writes.
- Backup consistency.
- Credentials and encryption.
- Retention.
- Independent recovery testing.

Store database backups separately when their operational requirements differ from filesystem backups.

—

## 15. Security and Operational Requirements

The following controls are required for responsible operation.

1. Never intentionally include production `.env` files or secrets.
2. Exclude private keys and known credential files.
3. Restrict access to the backup directory.
4. Avoid following symbolic links during backup and restoration.
5. Exclude backup storage from source archives.
6. Validate archive paths before extraction.
7. Reject unsafe archive entry types.
8. Never intentionally overwrite the active repository during restoration.
9. Verify checksums whenever a trusted sidecar is available.
10. Do not execute restored scripts automatically.
11. Encrypt backups before transferring them to external storage.
12. Maintain at least one backup outside the primary machine.
13. Avoid public web-accessible backup destinations.
14. Periodically test restoration.
15. Monitor backup failures and storage capacity.

### Recommended backup storage permissions

The backup directory should only be accessible to authorized users.

Example on Linux:

```bash
chmod 700 local-agent/backups
```

For external backup storage, apply the corresponding access-control policy.

### Off-machine protection

A backup stored only on the same machine does not protect against every hardware failure, theft, ransomware incident, or filesystem loss.

Maintain a separate, protected copy.

—

## 16. Operational Limitations

| Limitation | Explanation |
|—|—|
| No live snapshot | Files changing during backup may produce an inconsistent point-in-time copy |
| Git metadata excluded | Repository history and Git configuration are not included by default |
| Secrets excluded | Recovery may require restoring configuration separately |
| No database snapshot | Database-native backup tools are required |
| Unsigned checksums | SHA-256 sidecars are not authenticated |
| Retention by mtime | Rotation uses filesystem modification time |
| Symbolic links excluded | Link-based project structures may require separate handling |
| GNU dependency | Non-GNU platforms may require adjustments |
| No automatic encryption | Encryption is an external operational responsibility |
| No offsite synchronization | External storage must be configured separately |

Review these limitations before adopting the utility as the only recovery mechanism.

—

## 17. Recommended Validation

Run the following checks after installation.

### Shell syntax

```bash
bash -n local-agent/agent-backup/agent-backup.sh
```

### Version

```bash
./local-agent/agent-backup/agent-backup.sh —version
```

### Help

```bash
./local-agent/agent-backup/agent-backup.sh —help
```

### Local-agent backup

```bash
./local-agent/agent-backup/agent-backup.sh backup
```

### Full-repository backup

```bash
./local-agent/agent-backup/agent-backup.sh backup —full
```

### List archives

```bash
./local-agent/agent-backup/agent-backup.sh list
```

### Verify archives

```bash
./local-agent/agent-backup/agent-backup.sh verify
```

### Test restoration

Restore a test archive into a separate destination and inspect the resulting files.

Do not declare the backup system production-ready until a complete restoration test has succeeded.

—

## 18. Implementation Checklist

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

### Integrity

- [ ] SHA-256 sidecars are generated.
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

- [ ] Restore rejects missing archives.
- [ ] Restore verifies available checksums.
- [ ] Restore rejects traversal paths.
- [ ] Restore rejects links and special entries.
- [ ] Restore uses a separate destination.
- [ ] Restore does not intentionally overwrite the active repository.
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

## 19. Maintenance and Version Policy

Update this document whenever the backup implementation changes.

Keep the following synchronized:

- Script version.
- Documentation version.
- Runtime requirements.
- Supported operating systems.
- Dependency requirements.
- Archive naming conventions.
- Exclusion patterns.
- Environment variables.
- Retention behavior.
- Lock behavior.
- Restore validation.
- Security controls.
- Validation commands.

### Versioning

Use semantic versioning for implementation changes:

- **Major:** Incompatible command or archive-format changes.
- **Minor:** New capabilities or backward-compatible operational improvements.
- **Patch:** Bug fixes, security corrections, and documentation alignment.

The documentation version should track the compatible script release.

—

## 20. Release Information

| Field | Status |
|—|—|
| Product | MedOrbits Local Agent Backup Manager |
| Script version | 1.2.0 |
| Documentation version | 1.2.0 |
| Archive format | TAR.GZ |
| Integrity | SHA-256 |
| Restore mode | Isolated directory |
| Retention default | 30 days |
| Documentation status | Updated |
| Runtime verification | Pending |
| Recovery test | Pending |
| Production approval | Pending |

**Release note:** This document describes the v1.2.0 implementation. Documentation alignment does not constitute runtime verification. The script must be tested in the target repository, including successful backup creation, checksum verification, retention behavior, and a complete restoration test, before production approval.

—

*MedOrbits Local Agent · Backup & Recovery Documentation*
