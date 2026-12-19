#MedOrbits Local Agent

**Directory:** ` .medorbits-local-agent/`
**Policy:** MO-LOCAL-AGENT-ROOT-001
**Document version:** 1.0.0
**Classification:** Internal

##1. Purpose

The .medorbits-local-agent/ directory contains local configuration, operational logs, generated reports, disposable cache data, temporary working files, runtime state, and backup-related resources used by the MedOrbits Local Agent.

It is an operational workspace. It is not a replacement for the MedOrbits application’s authoritative database, source repository, secure secret store, or production backup platform.

The directory must follow least-privilege access, explicit retention, data minimization, safe filesystem handling, and repository exclusion policies.

##2. Directory structure

```text
.medорbits-local-agent/
├── README.md
├── .gitignore
├── config/
│   ├── agent.config.json
│   └── logging.config.json
├── logs/
│   ├── README.md
│   ├── start.log.jsonl
│   ├── error.log.jsonl
│   ├── activity.log.jsonl
│   └── audit.log.jsonl
├── reports/
│   ├── README.md
│   ├── activity-report.json
│   ├── audit-report.json
│   ├── diagnostics-report.json
│   ├── error-report.json
│   └── health-report.json
├── cache/
│   ├── README.md
│   ├── .gitignore
│   ├── cache.config.json
│   ├── index/
│   ├── application/
│   ├── api/
│   ├── dependencies/
│   ├── temporary/
│   ├── locks/
│   └── quarantine/
├── backups/
│   ├── README.md
│   ├── .gitignore
│   ├── manifest/
│   ├── snapshots/
│   ├── configuration/
│   ├── state/
│   ├── reports/
│   ├── metadata/
│   └── quarantine/
├── temp/
│   ├── README.md
│   ├── .gitignore
│   ├── uploads/
│   ├── downloads/
│   ├── processing/
│   ├── exports/
│   ├── imports/
│   ├── staging/
│   ├── locks/
│   └── quarantine/
└── state/
    ├── README.md
    ├── .gitignore
    ├── state.config.json
    ├── agent/
    ├── sessions/
    ├── checkpoints/
    ├── tasks/
    ├── workflows/
    ├── integrations/
    ├── synchronization/
    ├── recovery/
    └── quarantine/
    ```

Directory contents may be created at runtime. Empty directories can be represented in Git with .gitkeep files where the applicable nested ignore policy permits them.

##3. Component responsibilities

|Component |Responsibility                                                              |Data classification                        |
|-———|-—————————————————————————|-——————————————|
|`config/` |Agent and logging configuration templates.                                  |Internal configuration; no secrets         |
|`logs/`   |Startup, error, activity, and security audit event streams.                 |Operational; may contain sensitive metadata|
|`reports/`|Generated activity, audit, diagnostics, error, and health summaries.        |Operational; validate and redact           |
|`cache/`  |Disposable, regenerable cached data and indexes.                            |Temporary; restricted                      |
|`backups/`|Backup manifests, snapshots, and recovery materials.                        |Restricted; potentially sensitive          |
|`temp/`   |Short-lived upload, download, processing, import, and export files.         |Temporary; untrusted input                 |
|`state/`  |Local agent, session, task, workflow, checkpoint, and synchronization state.|Internal operational state                 |

##4. Configuration management

The config/ directory is intended for versioned, non-secret configuration templates.

• Validate configuration files against their corresponding JSON Schemas before use.
• Keep schema versions and configuration versions explicit.
• Use environment variables or an approved secret manager for credentials.
• Do not commit real production secrets or machine-specific credentials.
• Reject unknown or invalid configuration where safe operation depends on it.
• Document defaults and distinguish configured policy from controls actually enforced by code.

Configuration files describe intended behavior. They do not, by themselves, implement logging, encryption, cache eviction, retention, locking, backups, or recovery.

##5. Logging policy

The logs/ directory contains separate JSON Lines streams:

|File                |Purpose                                           |
|———————|—————————————————|
|`start.log.jsonl`   |Agent startup and initialization events.          |
|`error.log.jsonl`   |Runtime errors, exceptions, and recovery outcomes.|
|`activity.log.jsonl`|Operational actions and task activity.            |
|`audit.log.jsonl`   |Security-relevant events and controlled changes.  |

Logging requirements:

#1. Write one valid JSON object per line.
#2. Use UTC timestamps in a consistent ISO 8601 format.
#3. Redact secrets and sensitive fields before serialization.
#4. Do not log passwords, tokens, private keys, payment data, or document contents.
#5. Apply rotation, retention, and access restrictions in the logging implementation.
#6. Treat audit-log append-only and integrity controls as implementation requirements, not assumptions.

##6. Reports policy

The reports/ directory holds generated summaries. Reports must identify their generation time, reporting period, source data, schema version, and execution status where applicable.

• Do not represent missing measurements as successful checks.
• Use explicit values such as unknown, not_checked, or unavailable where appropriate.
• Distinguish zero observed events from unavailable source data.
• Redact sensitive values before report generation.
• Regenerate reports from trusted source logs and runtime probes when possible.
• Do not treat a report as authoritative evidence unless its source and integrity are verified.

##7. Cache policy

The cache/ directory is disposable and must be regenerable from authoritative sources.

• Enforce configured size, entry, and TTL limits.
• Validate cache keys and serialized values.
• Use safe atomic writes and concurrency control.
• Verify integrity where enabled.
• Never cache credentials, session tokens, payment information, health data, or private document contents.
• Treat cache misses and cache corruption as recoverable; do not allow cache failure to corrupt primary application data.
• Exclude generated cache payloads and indexes from version control.

##8. Temporary workspace policy

The temp/ directory is for short-lived intermediate artifacts only.

• Treat uploads and downloaded resources as untrusted.
• Validate file type, size, content, and destination before processing.
• Use unique operation-specific names and prevent path traversal.
• Keep temporary writes within the approved root.
• Clean up expired artifacts without deleting files owned by active operations.
• Restrict quarantine access and require review before restoration.
• Do not use temporary storage as permanent application storage.

##9. State management policy

The state/ directory stores local operational metadata needed for task continuity and recovery.

• Version and validate every state record.
• Use atomic writes and explicit concurrency controls.
• Verify integrity before loading state.
• Apply only supported, deterministic schema migrations.
• Preserve valid prior state when writes or migrations fail.
• Quarantine invalid records; never automatically trust quarantined data.
• Do not store credentials, tokens, cookies, payment data, health data, or private document contents.

##10. Backup policy

The backups/ directory is intended for controlled backup artifacts and manifests.

• Define backup scope, owner, creation time, version, and retention.
• Generate and verify checksums for backup artifacts.
• Encrypt backups when their contents or threat model require it.
• Restrict access to backup and recovery materials.
• Test restoration procedures; a successful backup operation alone does not prove recoverability.
• Never store encryption keys alongside the backups they protect.
• Keep backup artifacts out of Git unless a specific, approved non-sensitive artifact is explicitly intended for tracking.

##11. Security baseline

The local agent must enforce the following controls as applicable:

• Least-privilege filesystem permissions.
• Path resolution constrained to approved workspace roots.
• Protection against path traversal and unsafe symlinks.
• Input validation for files, configuration, and persisted records.
• Secret management outside tracked configuration.
• Redaction before logs and reports are written.
• Bounded resource usage, retries, and processing time.
• Explicit authorization for destructive operations and recovery.
• Safe shutdown, flush, and lock-release behavior.
• Auditing of security-sensitive actions.

Do not execute files from temp/, cache/, state/, or quarantine/ as code.

##12. Git and repository policy

The root .gitignore and nested .gitignore files define exclusions for local runtime data.

Expected tracked content is limited to approved documentation, non-secret configuration templates, schemas, and intentional .gitkeep placeholders. Runtime logs, generated reports, cache payloads, temporary files, live state, backup artifacts, credentials, and machine-specific data must not be committed by default.

Before committing:

#1. Inspect git status —short.
#2. Review staged changes and verify no runtime data or secrets are included.
#3. Confirm nested ignore rules behave as intended.
#4. Remember that .gitignore does not untrack files already committed.
#5. If secrets were committed, rotate/revoke them and follow the repository’s incident procedure; removing the file from a later commit is not sufficient.

##13. Startup and shutdown lifecycle

A robust agent lifecycle should:

#1. Resolve and validate the workspace root.
#2. Load and validate configuration and schemas.
#3. Verify directory permissions and required paths.
#4. Initialize logging before performing substantial work.
#5. Validate state before resuming tasks.
#6. Initialize cache as an optional, disposable subsystem.
#7. Run only configured and authorized tasks.
#8. On shutdown, stop accepting new work, finish or safely cancel active operations, flush logs and state, release locks, and clean up safe temporary artifacts.

The exact sequence must be implemented and tested by the runtime.

##14. Failure handling and recovery

• Fail safely when required configuration is invalid.
• Do not silently downgrade security controls.
• Preserve the last valid state when a write fails.
• Treat cache failure as a cache miss where safe.
• Quarantine corrupted or unsupported state for review.
• Do not automatically restore untrusted backup or quarantine content.
• Bound retries and use backoff for transient failures.
• Emit redacted diagnostic and audit events for material failures.
• Never claim a subsystem is healthy merely because its configuration enables it.

##15. Operational verification checklist

☐ Root path is resolved within the approved local workspace.
☐ Configuration files are schema-validated.
☐ Secrets are provided through an approved secret source.
☐ Filesystem permissions follow least privilege.
☐ Logs use valid JSONL and redact sensitive values.
☐ Reports distinguish unknown from successful results.
☐ Cache limits, TTLs, and eviction are enforced.
☐ Temporary files are validated and cleaned safely.
☐ State writes, migrations, and recovery are tested.
☐ Backup integrity and restore procedures are tested.
☐ Runtime data is excluded from Git.
☐ Shutdown flushes pending writes and releases locks.
☐ Security and failure paths are covered by automated tests.

##16. Implementation status

This document describes the intended local-agent workspace and its operational policies. It does not prove that any control is implemented, enabled, or currently functioning.

The runtime implementation must provide tests and observable evidence for each control. Mark a feature as enabled only when its implementation is present, configured, and verified.

────────

*Maintainer:* MedOrbits Global
*Status:* Root-level policy and architecture documentation
*Review cadence:* Review when directory structure, runtime behavior, or security policy changes.