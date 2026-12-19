# MedOrbits Global — Backup & Recovery

**Directory:** `infrastructure/backup/`  
**Project:** MedOrbits Global  
**Version:** 1.0.0  
**Status:** Implementation documentation

—

## 1. Overview

The `infrastructure/backup/` directory contains database backup, restoration, integrity verification, and disaster-recovery documentation for MedOrbits Global.

Its purpose is to support:

- MySQL database backup generation.
- Compressed backup storage.
- SHA-256 integrity verification.
- Controlled database restoration.
- Backup retention management.
- Disaster-recovery exercises.
- Recovery evidence and operational reporting.

A successful backup operation does not, by itself, establish that a database can be recovered. Restoration and application-level validation are required.

—

## 2. Directory Structure

```text
infrastructure/
└── backup/
    ├── README.md
    ├── mysql-backup.sh
    ├── restore-mysql.sh
    ├── restore-drill.md
    └── evidence/
        └── .gitkeep
```

### File responsibilities

| File | Responsibility |
|—|—|
| `README.md` | Backup architecture, setup, security, and operational documentation. |
| `mysql-backup.sh` | Creates compressed MySQL database backups and checksum files. |
| `restore-mysql.sh` | Verifies and restores an existing MySQL backup. |
| `restore-drill.md` | Documents isolated restoration and disaster-recovery testing. |
| `evidence/` | Restricted storage for approved restore-drill evidence. |

Backup archives should normally be stored outside the Git repository.

—

## 3. Supported Database

The current scripts target MySQL.

Expected environment variables:

| Variable | Required | Description |
|—|—|—|
| `DB_HOST` | Yes | MySQL server hostname or IP address. |
| `DB_PORT` | Yes | MySQL server port. |
| `DB_NAME` | Yes | Database name. |
| `DB_USER` | Yes | Database account. |
| `DB_PASSWORD` | Yes | Database password. |
| `MYSQLDUMP_BIN` | Backup | MySQL dump executable. |
| `MYSQL_BIN` | Restore | MySQL client executable. |
| `BACKUP_DIR` | No | Backup destination directory. |
| `BACKUP_RETENTION_DAYS` | No | Number of days to retain local backups. |
| `DB_CONNECT_TIMEOUT` | No | Connection timeout in seconds. |

Default values and validation are defined in the respective scripts.

### Database compatibility

Confirm that:

- The installed MySQL client is compatible with the database server.
- The dump account has the required privileges.
- The restore account has the required privileges.
- Required routines, triggers, and events are included.
- Database character sets and collations are compatible.

Do not assume that a PostgreSQL backup or migration process can use these MySQL scripts.

—

## 4. Environment Configuration

Configure database credentials through an approved secret-management mechanism.

Example:

```bash
export DB_HOST=“127.0.0.1”
export DB_PORT=“3306”
export DB_NAME=“medorbits”
export DB_USER=“medorbits_app”
export DB_PASSWORD=“REPLACE_WITH_SECRET”
```

Optional settings:

```bash
export BACKUP_DIR=“/secure/backups/mysql”
export BACKUP_RETENTION_DAYS=“14”
export DB_CONNECT_TIMEOUT=“15”
```

### Security requirements

- Never commit real database credentials.
- Never hardcode passwords in scripts.
- Do not expose database credentials in command-line arguments.
- Restrict access to backup destinations.
- Do not store backup archives in publicly served directories.
- Avoid logging credentials or connection strings.
- Prefer a managed secret store for production credentials.
- Use separate accounts for backup, restoration, and application access where practical.

The scripts do not automatically load `.env` files.

—

## 5. MySQL Backup

### Purpose

`mysql-backup.sh` creates a compressed SQL backup.

The process includes:

1. Configuration validation.
2. Dependency verification.
3. Backup-directory preparation.
4. Concurrent-run locking.
5. Temporary MySQL credential creation.
6. Database connectivity verification.
7. SQL dump generation.
8. Gzip compression.
9. Backup integrity verification.
10. Atomic backup publication.
11. SHA-256 checksum generation.
12. Retention cleanup.

### Run a backup

```bash
bash infrastructure/backup/mysql-backup.sh
```

### Make the script executable

```bash
chmod 750 infrastructure/backup/mysql-backup.sh
```

### Example output structure

```text
backups/
└── mysql/
    ├── .mysql-backup.lock
    ├── medorbits_YYYYMMDDTHHMMSSZ.sql.gz
    └── medorbits_YYYYMMDDTHHMMSSZ.sql.gz.sha256
```

### Backup format

The current script uses:

- `mysqldump`
- `—single-transaction`
- `—quick`
- `—routines`
- `—triggers`
- `—events`
- `—hex-blob`
- `gzip`
- `sha256sum`

`—single-transaction` is primarily suitable for transactional tables such as InnoDB. Non-transactional tables may require a different consistency strategy.

—

## 6. Backup Retention

Default retention:

```bash
BACKUP_RETENTION_DAYS=14
```

Set a custom retention period:

```bash
export BACKUP_RETENTION_DAYS=“30”
```

Disable automatic cleanup:

```bash
export BACKUP_RETENTION_DAYS=“0”
```

### Retention policy

- Retain backups according to approved business requirements.
- Preserve corresponding checksum files.
- Do not delete the only available verified backup.
- Keep off-site backups independently protected.
- Review storage capacity regularly.
- Consider applicable data-retention obligations.

The current script applies retention based on filesystem modification time. It does not implement a complete backup lifecycle or off-site retention policy.

—

## 7. Backup Integrity Verification

Check gzip integrity:

```bash
gzip -t backups/mysql/medorbits_YYYYMMDDTHHMMSSZ.sql.gz
```

Verify the checksum:

```bash
cd backups/mysql

sha256sum —check \
  medorbits_YYYYMMDDTHHMMSSZ.sql.gz.sha256
```

### Expected result

```text
medorbits_YYYYMMDDTHHMMSSZ.sql.gz: OK
```

A matching checksum confirms that the file matches the checksum record. It does not establish the authenticity of the backup if both files could have been modified by an attacker.

For stronger protection, store checksums or signed manifests separately from the backup archive.

—

## 8. MySQL Restoration

### Purpose

`restore-mysql.sh` provides controlled restoration of a compressed SQL backup.

Its current workflow includes:

- Backup file validation.
- Gzip integrity checking.
- Checksum verification when a checksum file exists.
- Private temporary credential creation.
- SQL extraction into a private temporary file.
- Database connectivity testing.
- Explicit restoration confirmation.
- MySQL SQL execution.

### Usage

```bash
bash infrastructure/backup/restore-mysql.sh \
  backups/mysql/medorbits_YYYYMMDDTHHMMSSZ.sql.gz
```

For an approved non-interactive operation:

```bash
RESTORE_CONFIRM=YES \
bash infrastructure/backup/restore-mysql.sh \
  backups/mysql/medorbits_YYYYMMDDTHHMMSSZ.sql.gz
```

### Important restoration limitation

The current backup script uses:

```bash
mysqldump —databases “${DB_NAME}”
```

This embeds the original database name in the SQL dump.

The current restore script executes the dump as supplied. It does not:

- Rename the embedded database.
- Automatically create a different target database.
- Drop an existing database.
- Guarantee restoration into an alternate database.

**Never run a production-named backup against a server connected to the live production database during a routine restore drill.**

Implement and test a dedicated isolated restore-to-alternate-database procedure before using production backups in a drill environment.

—

## 9. Restore Drill

The disaster-recovery exercise is documented in:

`infrastructure/backup/restore-drill.md`

Recommended procedure:

1. Select a verified backup.
2. Verify the checksum.
3. Prepare an isolated MySQL environment.
4. Confirm the SQL dump’s embedded database name.
5. Restore using an approved procedure.
6. Validate database structure.
7. Validate critical data.
8. Test application connectivity.
9. Measure actual RTO and RPO.
10. Record evidence.
11. Complete cleanup and corrective actions.

### Proposed recovery objectives

| Metric | Proposed target |
|—|—:|
| RPO | 24 hours |
| RTO | 4 hours |
| Backup frequency | Daily |
| Local retention | 14 days |
| Restore drill | Monthly |

These are planning targets, not confirmed service commitments. Approve targets based on business impact, actual backup frequency, infrastructure capacity, and recovery requirements.

—

## 10. Security Requirements

### 10.1 Credential protection

- Use restricted MySQL accounts.
- Store credentials using an approved secret-management process.
- Protect temporary credential files.
- Avoid exposing credentials in shell history.
- Rotate credentials according to the security policy.
- Restrict database network access.

### 10.2 Backup storage

- Restrict backup-directory permissions.
- Use encrypted storage for sensitive production backups.
- Maintain a protected off-site copy.
- Apply independent retention controls.
- Monitor backup access.
- Prevent public access to backup archives.

### 10.3 Restore protection

- Use an isolated recovery environment.
- Require explicit operator approval.
- Verify backup integrity before restoration.
- Prevent accidental production database selection.
- Disable live external integrations during drills.
- Record restoration activity.

### 10.4 Data protection

Database backups can contain personal, educational, employment, financial, and operational information.

Handle them as confidential data.

Apply appropriate access controls, retention rules, encryption, and secure disposal procedures.

—

## 11. Monitoring and Operational Alerts

A production backup system should monitor:

- Backup job completion.
- Backup job failures.
- Backup age.
- Backup archive size.
- Checksum verification.
- Available storage.
- Retention cleanup failures.
- Off-site upload status.
- Restore-test outcomes.

### Recommended alert conditions

| Condition | Severity |
|—|—|
| Scheduled backup failed | Critical |
| Backup older than approved threshold | Critical |
| Checksum mismatch | Critical |
| Backup storage nearly full | High |
| Off-site copy missing | High |
| Restore drill failed | High |
| Retention cleanup failed | Medium |

The current scripts log to standard error. Centralized monitoring and alert delivery require separate integration.

—

## 12. Scheduling

The backup script can be scheduled using cron or an approved job scheduler.

Example daily cron entry:

```cron
0 2 * * * /usr/bin/env bash /absolute/path/to/infrastructure/backup/mysql-backup.sh
```

Before enabling scheduling:

- Verify the executable path.
- Configure the required environment variables securely.
- Confirm the scheduler’s execution user.
- Confirm the destination is writable.
- Configure output and failure monitoring.
- Verify the scheduled job with a test execution.

Do not place passwords directly in a crontab entry.

For production, prefer a scheduler integrated with a secret manager and centralized monitoring.

—

## 13. Disaster Recovery Roadmap

The following capabilities are recommended for a stronger production recovery system.

| Capability | Current status |
|—|—|
| Compressed SQL backup | Implemented in script |
| SHA-256 checksum | Implemented in script |
| Local retention cleanup | Implemented in script |
| Restore script | Implemented with limitations |
| Isolated restore testing | Documented; requires alternate-target workflow |
| Encrypted backup archives | Not implemented |
| Off-site backup storage | Not implemented |
| Binary log archival | Not implemented |
| Point-in-time recovery | Not implemented |
| Automated restore verification | Not implemented |
| Application smoke tests | Not implemented |
| Recovery monitoring | Not implemented |
| Full infrastructure recovery | Not implemented |

Do not describe planned capabilities as operational until they have been implemented and tested.

—

## 14. Operational Checklist

### Backup

- [ ] Database credentials supplied securely.
- [ ] Backup command completed.
- [ ] Backup file exists.
- [ ] Backup file is non-empty.
- [ ] Gzip integrity passes.
- [ ] Checksum file exists.
- [ ] Checksum verification passes.
- [ ] Backup permissions are restricted.
- [ ] Off-site copy is available, where required.

### Restoration

- [ ] Backup source verified.
- [ ] Target environment isolated.
- [ ] Database name confirmed.
- [ ] Restoration credentials verified.
- [ ] Explicit confirmation obtained.
- [ ] Restore completed.
- [ ] Database structure validated.
- [ ] Critical records validated.
- [ ] Application validation passed.
- [ ] Recovery metrics recorded.

### Maintenance

- [ ] Retention reviewed.
- [ ] Storage capacity reviewed.
- [ ] Access permissions reviewed.
- [ ] Credentials reviewed.
- [ ] Restore drill completed.
- [ ] Corrective actions tracked.

—

## 15. Troubleshooting

| Problem | Investigation |
|—|—|
| `mysqldump: command not found` | Install MySQL client utilities or configure `MYSQLDUMP_BIN`. |
| `mysql: command not found` | Install MySQL client utilities or configure `MYSQL_BIN`. |
| Access denied | Review database credentials and required privileges. |
| Connection refused | Check MySQL service, host, port, and firewall. |
| Gzip verification failed | Reject the backup and locate another verified copy. |
| Checksum mismatch | Investigate file corruption or tampering. |
| Backup directory not writable | Review directory ownership and permissions. |
| Restore target incorrect | Stop and verify the SQL dump’s embedded database name. |
| Missing stored routines | Review dump options and MySQL account privileges. |
| Restore drill failed | Record the failure and follow `restore-drill.md`. |

Never attempt repeated production restoration without understanding the cause of the previous failure.

—

## 16. Ownership and Maintenance

| Responsibility | Suggested owner |
|—|—|
| Backup execution | Infrastructure team |
| Backup storage | Infrastructure team |
| Database permissions | Database administrator |
| Restoration | Authorized database operator |
| Application verification | Application engineering |
| Security review | Security owner |
| Recovery approval | Designated operational owner |

Replace suggested team labels with actual accountable owners.

Review this documentation whenever:

- Database architecture changes.
- MySQL versions change.
- Backup formats change.
- Credentials or storage arrangements change.
- Retention requirements change.
- Disaster-recovery objectives change.
- New application data stores are introduced.

—

## 17. Final Production Readiness Requirements

Before declaring the MedOrbits backup and recovery system production-ready:

1. Implement encrypted backup storage.
2. Configure protected off-site copies.
3. Implement a safe alternate-database restore workflow.
4. Test recovery using isolated production-equivalent infrastructure.
5. Establish approved RTO and RPO targets.
6. Implement backup monitoring and alerting.
7. Evaluate binary log archival and point-in-time recovery.
8. Automate restoration verification.
9. Document access and escalation procedures.
10. Complete and approve an end-to-end disaster-recovery drill.

**Operational rule:** A backup is considered recoverable only after a successful restoration and documented validation.

—

**End of document — MedOrbits Global**
