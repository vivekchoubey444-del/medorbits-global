##MED ORBITS GLOBAL — LOCAL AGENT ROOT POLICY

**Directory**: .medorbits-local-agent/
**Policy**: MO-LOCAL-AGENT-ROOT-001
**Document version**: 2.0.0
**Project version**: 4.2.0
**Classification**: Internal
**Status**: Active policy specification
**Owner**: MedOrbits Global
**Review cadence**: On material architectural, operational or security changes

⸻

1. Purpose

The .medorbits-local-agent/ directory contains local configuration, operational logs, generated reports, disposable cache data, temporary working files, runtime state, and backup-related resources used by the MedOrbits Local Agent.

It is a controlled operational workspace. It is not a replacement for:

* The MedOrbits application’s authoritative database.
* The authoritative source-code repository.
* An approved secret-management platform.
* Production application storage.
* The production backup and disaster-recovery platform.
* A formally managed security audit or compliance evidence repository.

The directory must operate according to the following principles:

1. Least-privilege access.
2. Explicit ownership and data classification.
3. Data minimization.
4. Safe filesystem operations.
5. Controlled configuration and versioning.
6. Defined retention and disposal.
7. Integrity verification.
8. Fail-safe behavior.
9. Auditable operational changes.
10. Separation of temporary, persistent and authoritative data.

All runtime components must enforce the policies applicable to their responsibilities.

A documented configuration value must not be interpreted as proof that the corresponding control is implemented or active.

2. Directory structure

The following is the approved logical directory structure:

.medorbits-local-agent/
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

Directory contents may be created at runtime.

Empty directories may be represented in Git using .gitkeep files where the applicable nested ignore policy explicitly permits them.

The following structural rules apply:

* Directory names must remain consistent across Python, Node.js, shell scripts, configuration and documentation.
* Runtime paths must be resolved relative to the agent’s approved workspace root.
* Runtime code must not assume that an optional directory exists.
* Required directories must be created and validated before the associated subsystem starts.
* A directory must not be followed through an unexpected symbolic link.
* Runtime-created files must not escape their assigned storage boundaries.
* Directory creation must use controlled permissions where supported.
* Directory ownership and permissions must be checked before sensitive operations.

The directory tree defines the approved architecture. It does not require every runtime artifact to be committed to Git.

3. Component responsibilities

Component	Responsibility	Data classification
config/	Agent and logging configuration templates.	Internal configuration; no secrets
logs/	Startup, error, activity and security audit event streams.	Operational; may contain sensitive metadata
reports/	Generated activity, audit, diagnostics, error and health summaries.	Operational; validate and redact
cache/	Disposable, regenerable cached data and indexes.	Temporary; restricted
backups/	Backup manifests, snapshots and recovery materials.	Restricted; potentially sensitive
temp/	Short-lived upload, download, processing, import and export files.	Temporary; untrusted input
state/	Local agent, session, task, workflow, checkpoint and synchronization state.	Internal operational state

Each component must have:

1. A defined owner or responsible runtime subsystem.
2. An approved storage boundary.
3. A documented data classification.
4. An explicit retention policy.
5. Defined read and write permissions.
6. A failure-handling strategy.
7. An integrity-validation strategy where applicable.
8. A cleanup or recovery procedure.

No component may silently assume ownership of another component’s files.

4. Configuration management

The config/ directory is intended for versioned, non-secret configuration templates.

Configuration requirements:

1. Validate configuration files against their corresponding JSON Schemas before use.
2. Declare configuration schema versions explicitly.
3. Declare application and component compatibility versions where necessary.
4. Use environment variables or an approved secret manager for credentials.
5. Never commit production secrets, private keys, access tokens or machine-specific credentials.
6. Reject malformed, unsupported or unsafe configuration.
7. Reject unknown configuration properties where strict validation is required.
8. Define secure defaults for optional configuration.
9. Distinguish required settings from optional settings.
10. Document the operational effect of every security-sensitive setting.
11. Record configuration changes without recording secret values.
12. Preserve the last valid configuration when an update fails.

Configuration precedence must be documented and deterministic.

The implementation must explicitly define precedence between:

* Built-in defaults.
* Version-controlled configuration templates.
* Environment variables.
* Approved secret sources.
* Explicit command-line overrides.

Secret values must not be written into generated reports, diagnostic output, logs or exception messages.

Configuration files describe intended behavior. They do not independently implement logging, encryption, cache eviction, retention, locking, backups or recovery.

Only a control that is implemented, enabled and verified may be reported as active.

5. Logging policy

The logs/ directory contains separate JSON Lines streams.

File	Purpose
start.log.jsonl	Agent startup and initialization events.
error.log.jsonl	Runtime errors, exceptions and recovery outcomes.
activity.log.jsonl	Operational actions and task activity.
audit.log.jsonl	Security-relevant events and controlled changes.

5.1 Logging requirements

1. Write exactly one valid JSON object per line.
2. Use UTC timestamps in a consistent ISO 8601 format.
3. Include a stable event name and severity.
4. Include component identity and process or operation correlation identifiers where applicable.
5. Redact secrets and sensitive fields before serialization.
6. Never log passwords, tokens, private keys, payment credentials, authentication headers or private document contents.
7. Apply rotation, retention and access restrictions in the logging implementation.
8. Bound log record size and prevent unbounded logging.
9. Handle logging failures without exposing sensitive information.
10. Avoid recording raw untrusted input unless specifically required and safely redacted.
11. Use consistent event naming and field conventions.
12. Preserve timestamps and event context during log rotation.

5.2 Audit requirements

Audit records must identify, where applicable:

* Event identifier.
* Timestamp.
* Actor or executing component.
* Operation.
* Target resource.
* Authorization outcome.
* Operation result.
* Correlation identifier.
* Failure reason, safely redacted.

Audit-log append-only and integrity controls are implementation requirements, not assumptions.

A normal writable JSONL file must not be described as tamper-proof or immutable.

Where stronger audit integrity is required, implement an independently protected destination, integrity verification or an approved append-only logging service.

5.3 Log retention

Retention must be configurable within approved limits.

The logging subsystem must:

* Enforce maximum file sizes.
* Enforce archive-count or retention-period limits.
* Prevent uncontrolled disk consumption.
* Avoid deleting actively written logs.
* Record rotation and retention outcomes.
* Protect active and archived logs with appropriate permissions.

6. Reports policy

The reports/ directory holds generated operational summaries.

Reports must identify, where applicable:

* Report type.
* Report schema version.
* Agent and project version.
* Generation timestamp.
* Reporting period.
* Source data and source identifiers.
* Execution status.
* Validation status.
* Missing or unavailable measurements.
* Redaction status.
* Integrity information where implemented.

6.1 Reporting requirements

1. Do not represent missing measurements as successful checks.
2. Use explicit states such as unknown, not_checked, unavailable, passed, failed and not_applicable.
3. Distinguish zero observed events from unavailable source data.
4. Redact sensitive values before report generation.
5. Regenerate reports from trusted source logs and runtime probes whenever possible.
6. Validate generated reports against their schemas.
7. Use atomic writes for report replacement.
8. Preserve the previous valid report when generation fails.
9. Record report-generation failures.
10. Prevent reports from including credentials, private documents or unrestricted environment dumps.

A report is not authoritative evidence unless its source, integrity and generation process have been verified.

A successful report-generation operation does not establish that the underlying service is healthy.

7. Cache policy

The cache/ directory is disposable and must be regenerable from authoritative sources.

7.1 Cache requirements

1. Enforce configured size limits.
2. Enforce configured entry-count limits.
3. Enforce TTL and expiration policies.
4. Validate cache keys and serialized values.
5. Use safe atomic writes.
6. Use appropriate concurrency controls.
7. Verify integrity where enabled.
8. Keep cache data separate from authoritative application data.
9. Prevent cache operations from modifying source-of-truth records.
10. Exclude generated cache payloads and indexes from version control.

7.2 Prohibited cache contents

Never cache:

* Credentials and API secrets.
* Authentication tokens.
* Session cookies.
* Payment credentials or payment information.
* Health information.
* Private document contents.
* Unredacted personal data unless specifically authorized by an approved data-handling policy.

7.3 Failure behavior

Cache misses and cache corruption must be recoverable.

Where safe:

* Treat a cache miss as a normal cache miss.
* Rebuild invalid entries from an authoritative source.
* Quarantine suspicious or corrupted entries.
* Record material cache failures.
* Apply bounded retries and backoff.
* Prevent cache failure from corrupting primary application data.

Cache cleanup must not delete active entries or locks belonging to live operations.

8. Temporary workspace policy

The temp/ directory is for short-lived intermediate artifacts only.

8.1 Input handling

Uploads and downloaded resources must be treated as untrusted.

Before processing, validate:

* File type and actual content.
* Maximum file size.
* File extension where relevant.
* Destination path.
* Filename and character restrictions.
* Archive contents and extraction paths.
* Content-specific security requirements.
* Expected operation ownership.

A file extension alone is not sufficient evidence of file type.

8.2 Filesystem controls

1. Use unique operation-specific names.
2. Prevent path traversal.
3. Reject unsafe symbolic links.
4. Keep temporary writes within the approved root.
5. Use atomic staging and promotion.
6. Apply restrictive permissions.
7. Avoid predictable temporary filenames.
8. Prevent collisions between concurrent operations.
9. Never execute files from temporary storage as code.
10. Do not expose temporary files through unrestricted HTTP routes.

8.3 Cleanup and quarantine

Expired artifacts may be cleaned only when they are not owned by active operations.

Cleanup must:

* Respect operation locks and ownership metadata.
* Use a bounded cleanup scope.
* Avoid following symbolic links.
* Record cleanup outcomes.
* Preserve evidence where incident-response requirements apply.
* Avoid deleting files outside the approved temporary workspace.

Quarantine access must be restricted.

Restoration from quarantine requires explicit review and authorization.

Temporary storage must never be treated as permanent application storage.

9. State management policy

The state/ directory stores local operational metadata needed for task continuity and recovery.

9.1 State integrity

1. Version every state record.
2. Validate records before loading.
3. Use atomic writes.
4. Use explicit concurrency controls.
5. Verify integrity before resuming operations.
6. Apply only supported and deterministic schema migrations.
7. Preserve the last valid state when writes or migrations fail.
8. Record migration outcomes.
9. Detect unsupported future schema versions.
10. Avoid partial state replacement.

9.2 Recovery and quarantine

Invalid or unsupported records must be quarantined for review.

The runtime must not:

* Automatically trust quarantined data.
* Execute serialized state as code.
* Resume unverified operations.
* Silently replace a valid state record with an invalid one.
* Treat a missing state file as proof that the system has never run.

Recovery must use validated checkpoints or approved recovery sources.

9.3 Prohibited state contents

Do not store:

* Credentials.
* Authentication tokens.
* Session cookies.
* Payment data.
* Health data.
* Private document contents.
* Unnecessary personal information.

State records should contain only the minimum metadata needed for deterministic task continuity.

10. Backup policy

The backups/ directory is intended for controlled backup artifacts and manifests.

10.1 Backup metadata

Every backup manifest must identify, where applicable:

* Backup identifier.
* Backup scope.
* Source component.
* Owner.
* Creation timestamp.
* Agent version.
* Project version.
* Schema version.
* Artifact size.
* Checksum algorithm.
* Checksum value.
* Encryption status.
* Retention classification.
* Backup operation status.
* Verification status.

10.2 Backup integrity

1. Generate checksums for backup artifacts.
2. Verify checksums after creation.
3. Verify integrity before restoration.
4. Reject incomplete or malformed manifests.
5. Detect missing, truncated or corrupted artifacts.
6. Preserve the previous valid backup when a new operation fails.
7. Record backup and verification outcomes.

10.3 Encryption and access

Encrypt backups when their contents or threat model require it.

Encryption requirements:

* Use an approved, authenticated encryption implementation.
* Keep encryption keys separate from the backups they protect.
* Never store plaintext encryption keys in repository configuration.
* Define key ownership and rotation procedures.
* Validate encrypted artifacts before restoration.
* Do not silently fall back to plaintext when encryption is required.

Access to backup and recovery materials must be restricted.

10.4 Restoration

A successful backup operation alone does not prove recoverability.

Restoration procedures must be tested and documented.

A restoration operation must:

1. Verify authorization.
2. Validate the manifest.
3. Verify artifact integrity.
4. Validate the target location.
5. Protect existing valid state.
6. Use staging before final replacement.
7. Record the result.
8. Support rollback where technically feasible.

Never automatically restore untrusted backup or quarantine content.

Backup artifacts must remain outside Git unless a specific, approved, non-sensitive artifact is explicitly intended for tracking.

11. Security baseline

The local agent must enforce the following controls as applicable.

11.1 Filesystem security

* Least-privilege filesystem permissions.
* Path resolution constrained to approved workspace roots.
* Protection against path traversal.
* Rejection of unsafe symbolic links.
* Safe atomic writes.
* Explicit file and directory ownership.
* Protection against unexpected file replacement.
* Bounded file operations.

11.2 Application security

* Input validation for files, configuration and persisted records.
* Strict HTTP request parsing.
* Bounded request and response sizes.
* Authentication where required.
* Explicit authorization for sensitive operations.
* Rate limiting and concurrency limits.
* Command allowlisting.
* No arbitrary shell execution.
* Safe process execution without shell interpolation.
* Bounded command execution time and output.

11.3 Information security

* Secret management outside tracked configuration.
* Redaction before logs and reports are written.
* Data minimization.
* Appropriate data retention and disposal.
* Restricted access to operational artifacts.
* No unnecessary disclosure of environment variables or runtime internals.

11.4 Runtime security

* Safe startup and shutdown.
* Lock ownership verification.
* Bounded retries and processing time.
* Controlled background operations.
* Resource exhaustion protection.
* Security-event auditing.
* Fail-safe handling of unexpected exceptions.

11.5 Execution restrictions

Do not execute files from:

* temp/
* cache/
* state/
* Any quarantine/ directory.

Only explicitly approved executables and arguments may be executed.

No HTTP endpoint may provide arbitrary unauthenticated command execution.

Destructive operations, state replacement and recovery must require explicit authorization.

12. Git and repository policy

The root .gitignore and nested .gitignore files define exclusions for local runtime data.

Expected tracked content is limited to:

* Approved documentation.
* Non-secret configuration templates.
* Approved configuration schemas.
* Intentional .gitkeep placeholders.
* Approved policy and operational reference files.
* Explicitly reviewed, non-sensitive examples.

The following must not be committed by default:

* Runtime logs.
* Generated reports.
* Cache payloads and indexes.
* Temporary files.
* Live state.
* Backup artifacts.
* Credentials and secrets.
* Machine-specific data.
* PID files and lock files.
* Unreviewed diagnostic dumps.

12.1 Pre-commit requirements

Before committing:

1. Inspect git status —short.
2. Review all staged changes.
3. Check for secrets and sensitive metadata.
4. Verify that runtime files are excluded.
5. Confirm nested ignore rules behave as intended.
6. Confirm approved documentation and placeholders remain trackable.
7. Review unexpected binary and generated files.
8. Confirm no unintended permission changes are staged.

Useful verification commands:

git status —short
git diff —cached —stat
git diff —cached —check
git check-ignore -v .medorbits-local-agent/logs/example.log
git check-ignore -v .medorbits-local-agent/state/example.json

The examples above are intended to verify ignore behavior; actual tracked placeholder files should be checked separately.

12.2 Previously tracked files

.gitignore does not untrack files that have already been committed.

If runtime files are already tracked, remove them from the index using an explicitly reviewed operation.

If secrets were committed:

* Revoke or rotate the affected credentials.
* Investigate possible exposure.
* Follow the repository incident-response procedure.
* Review history and distribution exposure.
* Do not assume that deleting a file in a later commit removes the original secret from repository history.

13. Startup and shutdown lifecycle

The local agent must follow a deterministic lifecycle.

13.1 Startup sequence

1. Resolve and validate the workspace root.
2. Validate the Python and Node.js runtime requirements where applicable.
3. Load configuration and validate schemas.
4. Verify directory permissions and required paths.
5. Initialize logging before substantial operational work.
6. Acquire the process lock safely.
7. Validate state before resuming tasks.
8. Initialize cache as an optional, disposable subsystem.
9. Initialize required service interfaces.
10. Verify readiness conditions.
11. Run only configured and authorized tasks.
12. Report successful initialization only after required checks pass.

13.2 Shutdown sequence

On shutdown:

1. Stop accepting new work.
2. Reject new state-changing operations.
3. Finish or safely cancel active operations within the configured timeout.
4. Flush pending logs and state.
5. Persist valid checkpoints where supported.
6. Release owned locks safely.
7. Clean up only safe, expired temporary artifacts.
8. Close network listeners and resources.
9. Record the shutdown outcome.

13.3 Lifecycle guarantees

The exact sequence must be implemented and tested by the runtime.

The agent must not:

* Claim readiness before required initialization succeeds.
* Delete a lock merely because it appears old.
* Release another process’s lock.
* Report successful shutdown before required cleanup completes.
* Resume unverified tasks after an interrupted operation.

14. Failure handling and recovery

The agent must fail safely and preserve valid data.

14.1 Configuration failures

* Fail safely when required configuration is invalid.
* Do not silently downgrade security controls.
* Do not substitute insecure defaults for required credentials.
* Record redacted configuration-validation failures.
* Keep secrets out of diagnostics.

14.2 Filesystem failures

* Preserve the last valid state when a write fails.
* Avoid partial file replacement.
* Detect permission and storage errors.
* Reject paths outside approved roots.
* Do not follow unexpected symbolic links.
* Avoid destructive cleanup when ownership is uncertain.

14.3 Subsystem failures

* Treat cache failure as a cache miss where safe.
* Quarantine corrupted or unsupported state for review.
* Avoid marking failed subsystems as healthy.
* Bound retries and use backoff for transient failures.
* Keep optional subsystem failures separate from mandatory service failures.
* Report degraded operation explicitly.

14.4 Recovery controls

* Do not automatically restore untrusted backup or quarantine content.
* Require explicit authorization for recovery operations.
* Verify artifact integrity before restoration.
* Preserve recovery evidence.
* Record redacted diagnostic and audit events for material failures.
* Use deterministic recovery procedures.
* Test rollback and recovery outcomes.

A recovery operation must not overwrite valid data without an approved replacement procedure.

15. Operational verification checklist

The following checklist defines the minimum operational acceptance requirements.

15.1 Workspace and configuration

* [ ]	Root path is resolved within the approved local workspace.
* [ ]	Directory structure matches the approved architecture.
* [ ]	Required directories are present or created safely.
* [ ]	Configuration files are schema-validated.
* [ ]	Schema and configuration versions are compatible.
* [ ]	Secrets are provided through an approved secret source.
* [ ]	Invalid and unknown critical configuration is rejected.
* [ ]	Filesystem permissions follow least privilege.

15.2 Logging and reporting

* [ ]	Logs contain valid JSONL records.
* [ ]	Timestamps use UTC and a consistent format.
* [ ]	Sensitive values are redacted.
* [ ]	Log rotation and retention are enforced.
* [ ]	Audit events identify relevant operations and outcomes.
* [ ]	Reports distinguish unknown from successful results.
* [ ]	Report schemas are validated.
* [ ]	Report generation failures are observable.

15.3 Cache and temporary storage

* [ ]	Cache size, entry limits and TTL are enforced.
* [ ]	Cache eviction is tested.
* [ ]	Cache corruption is handled safely.
* [ ]	Temporary files are validated before processing.
* [ ]	Temporary paths are contained within approved roots.
* [ ]	Active-operation files are protected from cleanup.
* [ ]	Quarantine restoration requires review.

15.4 State and backups

* [ ]	State records are versioned and validated.
* [ ]	State writes are atomic.
* [ ]	Concurrency controls are tested.
* [ ]	State migrations are deterministic.
* [ ]	Invalid state is quarantined.
* [ ]	Backup manifests contain required metadata.
* [ ]	Backup checksums are verified.
* [ ]	Backup encryption is verified where required.
* [ ]	Restoration procedures are tested.
* [ ]	Recovery preserves valid prior state.

15.5 Runtime and repository

* [ ]	Runtime data is excluded from Git.
* [ ]	No secrets are staged or committed.
* [ ]	Lock ownership and release are tested.
* [ ]	HTTP authentication and authorization are tested where enabled.
* [ ]	Request size and concurrency limits are enforced.
* [ ]	Command execution is allowlisted and disabled by default.
* [ ]	Shutdown flushes pending writes and releases owned locks.
* [ ]	Security and failure paths are covered by automated tests.
* [ ]	Node.js and Python agent lifecycle integration is tested.
* [ ]	Operational evidence is available for every claimed active control.

15.6 Verification evidence

Each applicable checklist item must have a corresponding verification result.

Acceptable evidence may include:

* Automated test results.
* Schema-validation results.
* Configuration-validation output.
* Filesystem permission checks.
* Log-integrity or redaction tests.
* Backup verification reports.
* Restoration test records.
* Security test results.
* Runtime health and readiness checks.

A checked box without supporting evidence is not sufficient verification for a security-critical control.

16. Implementation status

This document defines the intended local-agent workspace, architecture and operational policies.

It does not prove that any control is implemented, enabled, enforced or currently functioning.

The runtime implementation must provide automated tests and observable evidence for each applicable control.

16.1 Implementation status definitions

Status	Meaning
planned	The control is documented but implementation has not been established.
implemented	The implementation exists but has not completed verification.
configured	The required configuration is present.
enabled	The control is active in the running component.
verified	The control has passed its defined verification procedure.
failed	Verification or runtime execution failed.
not_applicable	The control does not apply to the component, with justification recorded.
unknown	Evidence is insufficient to determine implementation status.

16.2 Implementation requirements

1. Maintain consistency between policy, code, schemas and configuration.
2. Verify every security-sensitive control.
3. Record test results and implementation status.
4. Document known limitations and accepted risks.
5. Do not claim encryption, immutability, isolation, authorization or retention enforcement without corresponding implementation and verification.
6. Update documentation when runtime behavior changes.
7. Preserve compatibility across the Node.js agent, Python agent, launcher and configuration files.
8. Review security-sensitive changes before deployment.

16.3 Policy ownership

**Maintainer**: MedOrbits Global
**Policy**: MO-LOCAL-AGENT-ROOT-001
**Document version**: 2.0.0
**Project version**: 4.2.0
**Classification**: Internal
**Status**: Root-level policy and architecture documentation

*This document must be reviewed whenever the directory structure, runtime behavior, data classification, retention requirements or security policy changes.*