# MEDORBITS LOCAL AGENT
# Recovery Backup Management
# Directory: .medorbits-local-agent/backups/recovery/
# Version: 1.0.0
# Policy: MO-BACKUP-RECOVERY-001

## 1. Purpose

This directory stores verified recovery points and supporting metadata
required to restore the MedOrbits Local Agent configuration after
configuration corruption, accidental changes, failed upgrades, or
operational failures.

It is intended for controlled recovery operations, not temporary
backup creation or extraction.

Temporary recovery operations must use:

`backups/temporary/recovery/`

## 2. Directory Structure

```text
backups/
└── recovery/
    ├── README.md
    ├── .gitkeep
    ├── verified/
    │   └── .gitkeep
    ├── manifests/
    │   └── .gitkeep
    └── history/
        └── .gitkeep
```

### Directory responsibilities

| Directory | Responsibility |
|—|—|
| `verified/` | Stores completed and verified recovery archives. |
| `manifests/` | Stores backup metadata, checksums, and verification records. |
| `history/` | Stores recovery operation history and outcome records. |

## 3. Recovery Point Classification

Recovery points should be classified accurately.

- `pre_upgrade`: Created before an application or dependency upgrade.
- `pre_restore`: Created before restoring an earlier configuration.
- `known_good`: Verified configuration suitable for recovery.
- `incident_recovery`: Created during an operational incident.
- `manual_recovery`: Created through an authorized manual operation.

Do not classify an archive as `known_good` until its integrity and
restoration compatibility have been verified.

## 4. File Naming Convention

Use UTC timestamps and unique identifiers.

Recommended archive format:

`medorbits-recovery-<TYPE>-<VERSION>-<UTC_TIMESTAMP>-<ID>.tar.gz`

Encrypted archive format:

`medorbits-recovery-<TYPE>-<VERSION>-<UTC_TIMESTAMP>-<ID>.tar.gz.enc`

Example:

`medorbits-recovery-pre-upgrade-v3.0.0-20261221T120000Z-a81f2c.tar.gz`

Recommended manifest format:

`<ARCHIVE_NAME>.manifest.json`

Use UTC timestamps in filenames and metadata.

## 5. Backup Scope

A recovery archive may include explicitly approved configuration and
application metadata required to restore the local agent.

Potential sources include:

- `.env` configuration, only when securely protected.
- Approved configuration files.
- Agent version and compatibility metadata.
- Approved service configuration.
- Required recovery documentation.
- Dependency lockfiles when necessary for reproducibility.

The backup process must use an explicit allowlist.

Do not automatically archive the entire project directory.

### Excluded data

Unless a separately approved recovery procedure requires otherwise,
exclude:

- `node_modules/`
- Runtime logs.
- PID and lock files.
- Temporary staging files.
- Caches and build artifacts.
- Active process state.
- Unrelated databases and user data.
- Unencrypted private keys and credentials.
- Temporary extraction directories.

## 6. Recovery Archive Requirements

Every recovery archive must have:

1. A unique recovery identifier.
2. A documented recovery classification.
3. Source agent version.
4. Creation timestamp in UTC.
5. Archive format.
6. File inventory.
7. SHA-256 checksum.
8. Encryption status.
9. Verification status.
10. Compatibility information.

Incomplete archives must never be promoted to `verified/`.

## 7. Manifest Specification

Each recovery archive should have a corresponding JSON manifest.

Example:

```json
{
  “schema_version”: “1.0.0”,
  “record_type”: “recovery_backup_manifest”,
  “recovery_id”: “REC-20261221-A81F2C”,
  “recovery_type”: “pre_upgrade”,
  “status”: “verified”,
  “created_at”: “2026-12-21T12:00:00Z”,
  “source”: {
    “application”: “MedOrbits Local Agent”,
    “version”: “3.0.0”
  },
  “archive”: {
    “filename”: “medorbits-recovery-pre-upgrade-v3.0.0-20261221T120000Z-a81f2c.tar.gz”,
    “format”: “tar.gz”,
    “size_bytes”: null,
    “sha256”: null,
    “encrypted”: true
  },
  “verification”: {
    “checksum_verified”: false,
    “archive_integrity_verified”: false,
    “restore_tested”: false,
    “verified_at”: null
  },
  “retention”: {
    “classification”: “protected”,
    “expires_at”: null
  }
}
```

The example is a template. Do not mark a real recovery archive as
verified until the verification fields are populated from actual checks.

## 8. Recovery Archive Creation

Recommended workflow:

1. Confirm that the agent is in a known operational state.
2. Validate the backup source paths.
3. Confirm available disk space.
4. Generate a unique recovery identifier.
5. Create an archive in `backups/temporary/staging/`.
6. Validate the archive contents.
7. Generate a SHA-256 checksum.
8. Encrypt the archive when it contains sensitive configuration.
9. Generate the corresponding manifest.
10. Verify archive and manifest consistency.
11. Promote the verified archive to `verified/`.
12. Store its manifest in `manifests/`.
13. Record the operation outcome in `history/`.

Never write directly to the final archive filename before verification.

## 9. Integrity Verification

Use SHA-256 to verify recovery archive integrity.

Example:

```bash
sha256sum medorbits-recovery-archive.tar.gz
```

Compare the calculated checksum with the trusted manifest value.

A checksum match confirms that the file matches the recorded digest.
It does not independently prove that the archive is safe, complete,
authentic, or restorable.

Additional checks should include:

- Archive readability.
- Expected file inventory.
- File path validation.
- File permission validation.
- Archive size validation.
- Manifest consistency.
- Compatibility with the target agent version.

Where possible, test restoration in an isolated environment.

## 10. Restoration Procedure

Restoration must be an explicit, authorized operation.

### Pre-restoration checks

- Identify the requested recovery point.
- Verify its checksum.
- Verify archive readability.
- Confirm compatibility with the target version.
- Inspect the archive file inventory.
- Confirm sufficient disk space.
- Confirm required decryption keys are available.
- Create a backup of the current configuration.

### Restoration workflow

1. Copy the selected recovery archive into the temporary recovery workspace.
2. Verify its integrity again.
3. Decrypt it using an approved method, if encrypted.
4. Extract into an isolated working directory.
5. Reject unsafe archive paths and symbolic links.
6. Validate extracted configuration.
7. Compare the recovery version with the current version.
8. Obtain authorization before replacing active files.
9. Apply the restoration.
10. Verify file permissions and configuration syntax.
11. Restart the agent using the approved procedure.
12. Check `/health`, `/ready`, and `/status`.
13. Record the restoration outcome.

Do not overwrite the current configuration until the recovery archive
has passed all required checks.

## 11. Security and Encryption

Recovery archives may contain sensitive configuration.

Required controls:

- Restrict directory access to the authorized operating-system user.
- Use directory permissions of `0700`.
- Use file permissions of `0600` for sensitive archives and manifests.
- Encrypt sensitive archives at rest.
- Store encryption keys separately from recovery archives.
- Never commit encryption keys or credentials to Git.
- Never include secrets in filenames or logs.
- Do not expose recovery archives through agent HTTP endpoints.

Do not use the same directory to store both an encrypted archive and
its plaintext decryption key.

## 12. Recovery Compatibility

Before restoration, verify:

- Agent version compatibility.
- Configuration schema compatibility.
- Runtime requirements.
- Required environment variables.
- Dependency compatibility.
- Operating-system compatibility.
- File ownership and permission requirements.

If the recovery point is incompatible, stop restoration and report
the incompatibility. Do not force an unsafe restoration.

## 13. Retention Policy

Recommended retention:

| Recovery point | Suggested retention |
|—|—|
| Latest known-good recovery | Keep until replaced by a verified newer point |
| Pre-upgrade recovery | Keep until upgrade validation is complete |
| Pre-restore recovery | Keep until restoration is verified |
| Incident recovery | Keep according to incident policy |
| Superseded recovery | Retain according to approved retention schedule |

Retention must not delete the only verified recovery point.

Cleanup must verify that another usable recovery point exists before
removing an older archive.

## 14. Recovery History

The `history/` directory should record recovery operations.

Recommended event fields:

- Recovery operation ID.
- Recovery archive ID.
- Operation type.
- Start and completion timestamps.
- Initiating account or process identity.
- Verification outcome.
- Restoration outcome.
- Failure code, if applicable.
- Agent version.
- Final status.

Do not log plaintext secrets, credentials, private keys, or decrypted
configuration values.

## 15. Failure Handling

| Failure | Required response |
|—|—|
| Checksum mismatch | Reject the archive. |
| Invalid archive | Reject and quarantine for investigation. |
| Missing manifest | Do not promote to verified storage. |
| Decryption failure | Stop and report the failure. |
| Incompatible version | Abort restoration. |
| Insufficient disk space | Stop before modifying active files. |
| Unsafe archive path | Reject extraction. |
| Permission failure | Stop and report the affected path. |
| Restoration failure | Preserve the pre-restoration backup and report the failure. |

Never silently continue after a failed integrity or authorization check.

## 16. Git Policy

Track documentation and placeholder files only.

Recommended tracked files:

- `README.md`
- `.gitkeep` files.

Do not commit:

- Recovery archives.
- Encrypted or unencrypted configuration snapshots.
- Runtime recovery records.
- Sensitive manifests.
- Decryption keys.
- Credentials.
- Extracted recovery data.

Generated recovery artifacts must remain outside source control.

## 17. Recommended Git Ignore Rules

Add the following rules to the applicable `.gitignore` file.
If a parent directory such as `backups/` is already ignored, explicitly
unignore the parent directories before these child exceptions.

```gitignore
# Recovery storage
/.medorbits-local-agent/backups/recovery/*
!/.medorbits-local-agent/backups/recovery/README.md
!/.medorbits-local-agent/backups/recovery/.gitkeep

# Verified recovery archives
/.medorbits-local-agent/backups/recovery/verified/*
!/.medorbits-local-agent/backups/recovery/verified/.gitkeep

# Recovery manifests
/.medorbits-local-agent/backups/recovery/manifests/*
!/.medorbits-local-agent/backups/recovery/manifests/.gitkeep

# Recovery history
/.medorbits-local-agent/backups/recovery/history/*
!/.medorbits-local-agent/backups/recovery/history/.gitkeep
```

Check the final behavior with:

```bash
git check-ignore -v .medorbits-local-agent/backups/recovery/README.md
git status —short
```

Adjust parent-directory negation rules if Git still ignores the
documentation or placeholder files.

## 18. Implementation Components

A complete automated recovery system may require:

- Recovery archive manager.
- Backup manifest generator.
- SHA-256 integrity verifier.
- Encryption and decryption service.
- Archive path validator.
- Recovery compatibility validator.
- Restoration manager.
- Recovery history logger.
- Retention manager.
- Recovery authorization controls.

These components must be implemented and tested before automated
recovery can be considered operational.

## 19. Operational Checklist

Before accepting a recovery point:

- [ ] Archive created from approved sources.
- [ ] Unique recovery ID assigned.
- [ ] Archive contents inspected.
- [ ] SHA-256 checksum generated.
- [ ] Encryption applied where required.
- [ ] Manifest generated.
- [ ] Manifest and archive matched.
- [ ] Compatibility checked.
- [ ] Restoration test completed where required.
- [ ] Archive promoted to verified storage.
- [ ] Recovery history recorded.
- [ ] File permissions validated.

## 20. Current Implementation Limitation

This directory structure and documentation define the intended recovery
policy. They do not independently implement backup creation, encryption,
verification, restoration, or retention.

Until the corresponding recovery modules are implemented and tested,
all recovery operations must be performed through a separately approved
and verified procedure.

## 21. Maintenance

Review this policy whenever:

- Agent configuration schemas change.
- Runtime requirements change.
- Backup formats change.
- Encryption methods change.
- Recovery procedures change.
- Security requirements change.

Maintain compatibility between recovery archives, manifests, and the
agent version they are intended to restore.

—

**END OF DOCUMENT**
