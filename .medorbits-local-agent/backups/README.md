MedOrbits Local Agent — Backups

Directory: .medorbits-local-agent/backups/
Purpose: Controlled local recovery copies of approved agent configuration, persistent state, and selected operational metadata.

Backups are recovery artifacts. They are not a substitute for source control, durable application databases, off-host disaster recovery, or a verified restore procedure. Backup creation and restoration must be implemented by the agent’s backup subsystem; the presence of this directory alone does not perform backups.

Directory structure

backups/
├── README.md
├── .gitignore
├── manifest/
│   └── backup-manifest.json
├── snapshots/
│   └── .gitkeep
├── configuration/
│   └── .gitkeep
├── state/
│   └── .gitkeep
├── reports/
│   └── .gitkeep
├── metadata/
│   └── .gitkeep
└── quarantine/
    └── .gitkeep

|Directory       |Purpose                                                    |
|-—————|————————————————————|
|`manifest/`     |Current backup inventory and backup metadata               |
|`snapshots/`    |Complete, timestamped backup archives                      |
|`configuration/`|Approved, sanitized configuration recovery copies          |
|`state/`        |Persistent agent state snapshots                           |
|`reports/`      |Optional selected report snapshots                         |
|`metadata/`     |Checksums, verification results and restore history        |
|`quarantine/`   |Isolated invalid, incomplete or suspicious backup artifacts|

Use a unique backup identifier for every backup. Do not overwrite a previously verified snapshot.

Backup scope

Include only when explicitly approved

• Sanitized agent configuration files.
• Persistent state required to resume or recover the local agent.
• Backup manifests and non-sensitive metadata.
• Selected reports when their retention and privacy requirements permit it.

Exclude by default

• Runtime logs.
• Cache contents and temporary files.
• Node modules, package caches and build output.
• Credentials, API keys, access tokens, private keys, cookies and secret environment variables.
• Database dumps unless a separate, approved database-backup procedure is used.
• User data or sensitive records that are not required for agent recovery.

Never copy secrets into a backup merely because a configuration file references them. Store secret references or environment-variable names instead.

Naming convention

Use UTC timestamps and unique identifiers. Example:

medorbits-agent-backup-20261215T103000Z-<backup-id>.tar.gz

Related metadata may use the same backup ID:

metadata/<backup-id>.sha256
metadata/<backup-id>.verification.json
metadata/<backup-id>.restore.json

The placeholder <backup-id> must be replaced by a generated, collision-resistant identifier. Do not use user-provided path fragments as filenames.

Manifest

The manifest should be machine-readable JSON and should record at least:

• schema_version
• backup_id
• created_at in UTC
• agent_name and agent_version
• backup_type (for example, configuration, state, or full-approved)
• status (in_progress, completed, failed, or quarantined)
• archive_path relative to the backup root
• archive_size_bytes
• file_count
• included_paths
• excluded_categories
• checksum_algorithm and checksum
• encryption status and key reference, never the key itself
• verification_status and verified_at
• retention_expiry
• errors and warnings

A manifest entry must not claim that a backup is verified until checksum and archive validation have succeeded.

Backup creation procedure

1. Acquire a backup lock so overlapping backup jobs cannot corrupt the same destination.
2. Validate the backup configuration and destination permissions.
3. Resolve and validate every source path. Reject path traversal and symbolic-link escapes.
4. Apply the allowlist. Exclude credentials, logs, cache, temporary data and all unapproved paths.
5. Create the archive in a temporary location under the backup filesystem.
6. If encryption is required, use an established authenticated-encryption implementation and retrieve the key from an approved secret manager. Never implement custom cryptography or store keys alongside archives.
7. Flush and close the archive, then calculate its SHA-256 checksum.
8. Validate archive readability and expected file inventory.
9. Atomically rename the completed archive into snapshots/.
10. Write and validate the manifest and verification metadata.
11. Mark the backup completed only after all required checks pass.
12. Release the backup lock and emit a sanitized audit event.

If any step fails, mark the attempt as failed, preserve diagnostic metadata, and do not expose a partial archive as a valid snapshot.

Integrity verification

Use SHA-256 or a stronger approved digest to detect accidental corruption. A checksum proves that the archive matches the checksum recorded at verification time; it does not independently prove who created the archive or prevent an attacker from replacing both the archive and checksum.

For stronger tamper resistance:

• Store a signed manifest using a key held separately from the backup directory.
• Keep a copy of the manifest or verification record in a separately controlled location.
• Restrict write and delete permissions.
• Consider immutable or off-host storage for important recovery points.
• Periodically perform a full restore test in an isolated directory.

Never execute scripts or binaries directly from an unverified archive.

Restore procedure

Restoration is a privileged operation and must require explicit authorization.

1. Select a completed backup with a valid manifest.
2. Verify its checksum and, when configured, its manifest signature.
3. Inspect the archive inventory and reject absolute paths, .. traversal, unsafe symbolic links, and unexpected file types.
4. Confirm the backup’s agent and schema versions are compatible with the target installation.
5. Extract into a new, isolated staging directory. Do not extract directly over the live agent directory.
6. Validate configuration schemas, file permissions and state compatibility.
7. Review the proposed changes and obtain operator approval.
8. Stop the agent gracefully and preserve the current state before applying the restore.
9. Apply the approved files atomically where supported.
10. Start the agent and run startup, health and integrity checks.
11. Record the restore result, operator identity, backup ID and timestamp in the audit log.
12. If validation fails, stop the agent and follow the documented rollback procedure.

Do not automatically restore a backup after a failed startup without an explicit recovery policy and authorization.

Retention policy

Suggested starting defaults (not legal or regulatory requirements):

|Backup category           |Suggested retention                  |
|—————————|-————————————|
|Configuration snapshots   |10 most recent verified versions     |
|State snapshots           |7 most recent verified versions      |
|Approved full snapshots   |5 most recent verified versions      |
|Failed/incomplete attempts|7 days for troubleshooting           |
|Quarantined artifacts     |Until reviewed and explicitly cleared|

Retention must be configurable and approved by the system owner. Before deleting an expired backup, verify that the required number of newer, independently verified recovery points remains available.

Do not run cleanup while a backup or restore operation is active. Log every deletion as an audit event.

Security and permissions

• Restrict the backup root to the local agent service identity and authorized operators.
• Use least-privilege filesystem permissions.
• Do not follow symbolic links outside the approved backup root.
• Never store plaintext credentials or private keys in backups.
• Encrypt backups when they contain confidential operational data.
• Keep encryption keys separate from the backup files.
• Do not expose backup archives through a public web directory.
• Treat quarantined files as untrusted.
• Do not automatically execute content restored from an archive.
• Redact sensitive paths and metadata in reports and logs.

Git policy

Backups may contain sensitive configuration or operational state. They should not be committed to Git.

Recommended .gitignore entries:

# MedOrbits Local Agent backup data
/.medorbits-local-agent/backups/*
!/.medorbits-local-agent/backups/README.md
!/.medorbits-local-agent/backups/.gitignore
!/.medorbits-local-agent/backups/manifest/
!/.medorbits-local-agent/backups/snapshots/
!/.medorbits-local-agent/backups/configuration/
!/.medorbits-local-agent/backups/state/
!/.medorbits-local-agent/backups/reports/
!/.medorbits-local-agent/backups/metadata/
!/.medorbits-local-agent/backups/quarantine/

The directory placeholders and documentation may be tracked if required, but do not track actual backup archives, state snapshots, manifests containing sensitive metadata, or restore artifacts. Keep the backup root out of broad automated commit-and-push path lists.

Operational checklist

☐ Backup scope is allowlisted and reviewed.
☐ Secrets, logs, cache and temporary data are excluded.
☐ Backup paths are checked against traversal and symlink escape.
☐ Archive creation is atomic and collision-safe.
☐ Manifest is schema-validated.
☐ SHA-256 verification completes successfully.
☐ Encryption keys, if used, are stored separately.
☐ Access controls and retention are configured.
☐ Restore is staged and requires explicit approval.
☐ Restore tests are performed periodically.
☐ Backup creation, verification, restore and deletion are audited.
☐ Backup data is excluded from Git.

Important

A backup is useful only if it can be restored. A successful archive operation is not proof of recoverability. The agent must distinguish created, verified, and restore_tested states, and must never report a restore-tested backup unless an actual isolated restore test has succeeded.