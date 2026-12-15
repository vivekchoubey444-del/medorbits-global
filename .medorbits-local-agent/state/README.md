MedOrbits Local Agent — State Management

Directory: .medorbits-local-agent/state/
Policy: MO-LOCAL-STATE-001
Document version: 1.0.0
Classification: Internal

1. Purpose

This directory stores local, non-secret runtime state required by the MedOrbits Local Agent to resume work, coordinate tasks, track workflow progress, and recover from interruptions.

State is operational data, not authoritative business data. It must be versioned, validated, protected against partial writes, and recoverable. The application must be able to detect missing, stale, incompatible, or corrupted state and respond safely.

2. Directory structure

state/
├── README.md
├── .gitignore
├── state.config.json
├── agent/
│   └── .gitkeep
├── sessions/
│   └── .gitkeep
├── checkpoints/
│   └── .gitkeep
├── tasks/
│   └── .gitkeep
├── workflows/
│   └── .gitkeep
├── integrations/
│   └── .gitkeep
├── synchronization/
│   └── .gitkeep
├── recovery/
│   └── .gitkeep
└── quarantine/
    └── .gitkeep

|Directory         |Responsibility                                                        |
|——————|-———————————————————————|
|`agent/`          |Agent instance metadata, lifecycle status, and local runtime markers. |
|`sessions/`       |Non-secret session metadata and resumable session status.             |
|`checkpoints/`    |Execution checkpoints that allow supported tasks to resume safely.    |
|`tasks/`          |Task identifiers, progress, status, and completion metadata.          |
|`workflows/`      |Workflow execution state, step status, and transition metadata.       |
|`integrations/`   |Integration status and non-secret synchronization metadata.           |
|`synchronization/`|Sync cursors, version markers, and last-successful-sync metadata.     |
|`recovery/`       |Recovery manifests and metadata for controlled restoration.           |
|`quarantine/`     |Invalid, incompatible, or corrupted state records isolated for review.|

3. State design principles

1. Store only information needed to resume or coordinate local agent operations.
2. Keep authoritative application records in their designated application databases or services.
3. Do not store credentials, passwords, API keys, access tokens, refresh tokens, cookies, or private keys.
4. Assign every state record a schema version and a stable record identifier.
5. Include creation and update timestamps in a consistent UTC format.
6. Validate records before reading them into active runtime state.
7. Use atomic writes so interrupted writes do not replace a valid state record with a partial one.
8. Use locking or another explicit concurrency-control strategy for shared state.
9. Make state transitions explicit and reject invalid transitions.
10. Treat missing or corrupt state as a recoverable condition where possible; never silently interpret invalid data as successful completion.

4. Recommended record envelope

State files should use a documented, versioned envelope. A representative structure is:

{
  “schema_version”: “1.0.0”,
  “record_type”: “task”,
  “record_id”: “generated-opaque-id”,
  “created_at”: “2026-01-01T00:00:00.000Z”,
  “updated_at”: “2026-01-01T00:00:00.000Z”,
  “status”: “pending”,
  “revision”: 1,
  “payload”: {},
  “integrity”: {
    “algorithm”: “sha256”,
    “checksum”: “computed-by-runtime”
  }
}

This is an illustrative envelope, not a complete schema. The runtime must define required fields and validate each record type against its own schema. Do not use the sample identifier or checksum as real values.

5. Atomic writes and integrity

For file-backed state, use a safe write protocol:

1. Serialize and validate the new record.
2. Write it to a uniquely named temporary file inside the same approved state filesystem.
3. Flush the file where supported.
4. Calculate and store an integrity checksum using a documented canonicalization procedure.
5. Atomically rename the temporary file into place.
6. Flush the containing directory where supported.
7. Release the associated lock.
8. Clean up abandoned temporary files only after confirming they are not owned by an active operation.

Checksums detect accidental corruption; they do not provide authenticity against an attacker who can modify both the record and checksum. Use a keyed integrity mechanism or protected storage if tamper resistance is required.

6. Concurrency and locking

• Use a documented lock strategy for each mutable record or namespace.
• Apply bounded lock acquisition timeouts.
• Use leases or process ownership metadata where stale-lock recovery is required.
• Never remove a lock solely because its modification time is old.
• Ensure locks are released during normal shutdown.
• Handle process crashes and abandoned locks through a tested recovery procedure.
• Avoid concurrent writers to the same state record unless the storage layer supports safe transactions.

7. State lifecycle and retention

Each state category must have an explicit lifecycle and retention policy.

|State category |Lifecycle guidance                                                                                         |
|—————|————————————————————————————————————|
|Agent metadata |Retain while the local agent instance is configured; update through controlled transitions.                |
|Sessions       |Expire or remove after the session is closed and any required recovery window ends.                        |
|Checkpoints    |Retain only while a task can legitimately resume or until its recovery window expires.                     |
|Tasks          |Retain minimal completion metadata for the configured operational period; archive or purge expired records.|
|Workflows      |Retain active execution state; expire completed or abandoned workflow state according to policy.           |
|Integrations   |Keep non-secret status and cursors; obtain credentials from a secure secret source.                        |
|Synchronization|Preserve the last validated cursor needed for safe continuation; validate before advancing.                |
|Recovery       |Retain only approved recovery metadata and manifests for the configured recovery window.                   |
|Quarantine     |Restrict access and require review before deletion or restoration.                                         |

Do not invent retention periods at runtime. Define them in state.config.json or a centralized policy, and ensure cleanup does not remove records needed by active operations or investigations.

8. Recovery and migration

When the agent starts or loads state:

1. Resolve the state root and verify that it is within the approved local workspace.
2. Check file permissions and expected directory structure.
3. Validate record format, schema version, revision, and integrity metadata.
4. Detect incomplete writes and abandoned temporary files.
5. Apply only supported, deterministic schema migrations.
6. Preserve a recoverable copy before performing a migration that changes stored data.
7. Quarantine records that cannot be safely interpreted.
8. Rebuild derived indexes from valid source records when supported.
9. Report recovery actions and failures without logging sensitive payloads.

Do not automatically promote quarantined state into active state. Restoration must be an explicit, validated operation.

9. Privacy and security

Never persist the following in this directory:

• Passwords, API keys, private keys, or other credentials.
• Access tokens, refresh tokens, session cookies, or authorization headers.
• Payment-card details or payment authentication data.
• Health records or sensitive personal information.
• Unredacted identity documents or private application documents.

Store secret references or opaque identifiers only when necessary; resolve the actual secret through an approved secret-management mechanism. Restrict filesystem permissions to the local agent account and authorized operators. Reject path traversal and unsafe symlinks. Encrypt state at rest if the threat model or organizational policy requires it.

10. Git and repository policy

The adjacent .gitignore excludes generated runtime state and preserves the approved structure.

Expected tracked files:

• README.md
• .gitignore
• state.config.json
• .gitkeep placeholders in the designated directories

Do not commit live sessions, task records, workflow execution data, checkpoints, sync cursors, recovery payloads, quarantine contents, database files, logs, credentials, or generated snapshots.

A .gitignore rule does not remove files already tracked by Git. If state data was previously committed, remove it from the index separately and follow the repository’s sensitive-data incident process if secrets were exposed.

11. Observability and audit

Record state operations using the agent’s approved audit and activity logging facilities. Useful metadata includes:

• Record type and opaque record identifier.
• Operation (create, read, update, migrate, recover, quarantine, delete).
• Outcome and duration.
• Schema version and revision.
• Recovery or validation result.

Do not log serialized payloads, credentials, tokens, private document contents, or unnecessary personal information. Restrict access to audit logs and apply the relevant retention policy.

12. Failure handling

• On validation failure, do not load the record as trusted active state.
• On checksum mismatch, quarantine the record and attempt a documented recovery path.
• On unsupported schema versions, stop or use a safe compatibility path; do not guess.
• On write failure, preserve the previous valid record.
• On lock timeout, fail the affected operation safely rather than racing another writer.
• On migration failure, retain the original data and report the failure.
• On state-directory unavailability, do not silently redirect state to an uncontrolled location.

13. Implementation responsibilities

This document defines intended policy and directory organization. It does not itself implement schema validation, atomic writes, checksums, encryption, locking, migrations, cleanup, or recovery.

The local-agent runtime must implement and test each enabled control. Configuration must be validated at startup. Unsupported controls must be reported as unavailable rather than represented as active.

14. Operational checklist

☐ State root is resolved within the approved workspace.
☐ Directory and file permissions follow least privilege.
☐ State records have explicit types and schema versions.
☐ Input is validated before state is loaded.
☐ Writes are atomic and preserve the last valid record.
☐ Integrity verification is implemented and tested.
☐ Concurrent writes are controlled.
☐ Migrations are versioned, deterministic, and recoverable.
☐ Stale-lock recovery verifies ownership or lease expiry.
☐ Quarantined records are not automatically trusted.
☐ Secrets and sensitive payloads are excluded.
☐ Retention and cleanup rules are enforced.
☐ Runtime state is excluded from Git.
☐ Recovery and failure scenarios are covered by tests.

────────

Maintainer: MedOrbits Global
Status: Policy documentation; runtime enforcement must be verified independently.