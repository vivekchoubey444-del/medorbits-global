# =============================================================================
# MEDORBITS GLOBAL
# Component      : Local Agent
# Directory      : runtime/locks/
# File           : README.md
# Version        : 3.1.0
# Policy         : MO-LOCAL-AGENT-RUNTIME-LOCK-001
# Classification : INTERNAL / OPERATIONAL
# Encoding       : UTF-8
# Line Endings   : LF
# =============================================================================

# 1. PURPOSE

The runtime/locks/ directory provides controlled storage for runtime
lock artifacts used by MedOrbits Local Agent.

It supports:

- Runtime instance coordination.
- Single-instance enforcement.
- Exclusive lock ownership.
- Operation-level locking.
- Process coordination.
- Lock ownership verification.
- Authorized stale-lock recovery.
- Lock lifecycle auditing.

This directory is part of the Local Agent runtime boundary.

It is not a general-purpose file storage directory.

# 2. DIRECTORY STRUCTURE

```text
.medorbits-local-agent/
└── runtime/
    └── locks/
        ├── .gitkeep
        ├── README.md
        ├── instance.lock
        ├── operation.lock
        ├── lock-manifest.json
        ├── lock-registry.json
        ├── lock-ownership.json
        ├── lock-events.json
        ├── lock-integrity.json
        └── lock-recovery.json
```

The actual lock files and runtime metadata are created and maintained
by the Local Agent implementation.

The listed filenames describe the proposed organization and do not
establish that each artifact is implemented.

# 3. LOCK TYPES

## 3.1 Instance lock

The instance lock coordinates ownership of the Local Agent runtime.

Recommended filename:

`instance.lock`

Responsibilities:

- Identify the owning runtime instance.
- Prevent unauthorized concurrent instance ownership.
- Record process identity and ownership metadata.
- Support verified acquisition and release.
- Detect ownership conflicts.

## 3.2 Operation locks

Operation locks coordinate operations that must not execute concurrently.

Responsibilities:

- Identify the protected operation.
- Associate the lock with its owning runtime instance.
- Prevent conflicting operations.
- Verify ownership before updates or release.
- Preserve evidence of unresolved conflicts.

Operation locks must not override instance ownership controls.

# 4. LOCK OWNERSHIP POLICY

Every lock must have a verifiable owner.

Ownership metadata should identify:

- Lock ID.
- Lock type.
- Application identity.
- Runtime instance ID.
- Process ID.
- Process start identity or equivalent verification data.
- Host identity where applicable.
- Acquisition timestamp in UTC.
- Owning operation where applicable.
- Lock lifecycle status.

A process ID alone is insufficient to establish ownership because
process identifiers can be reused.

Ownership must be verified using the available process and runtime
identity information.

Unverified ownership must never be treated as valid ownership.

# 5. LOCK ACQUISITION

Before acquiring a lock, the implementation must:

1. Validate the requested lock type.
2. Validate the lock path.
3. Verify the runtime directory boundary.
4. Verify directory ownership and permissions.
5. Check for an existing lock.
6. Verify existing lock ownership and metadata.
7. Acquire the lock using an atomic operating-system-supported mechanism.
8. Record the acquisition event.
9. Confirm the resulting lock ownership.

Lock acquisition must fail closed when:

- The lock already belongs to another active instance.
- Ownership cannot be verified.
- Lock metadata is malformed.
- The lock path is outside the approved directory.
- The filesystem operation fails.
- An ownership conflict cannot be resolved safely.

Never use an ordinary file-existence check followed by an unprotected
write as a substitute for atomic lock acquisition.

# 6. LOCK OWNERSHIP VERIFICATION

Ownership verification is mandatory before sensitive lock operations.

Verification should cover:

- Lock identity.
- Runtime instance identity.
- Process identity.
- Process start information.
- Lock type.
- Acquisition metadata.
- Lock path.
- Filesystem ownership.
- Applicable security policy.

The implementation must reject:

- Missing ownership metadata.
- Invalid process identity.
- Conflicting runtime instances.
- Unexpected lock replacement.
- Malformed lock contents.
- Unverifiable process ownership.
- Unrecognized lock types.

Failure to verify ownership must result in a safe refusal.

# 7. LOCK RELEASE POLICY

A lock may be released only by an authorized operation that has
verified ownership.

Before release:

1. Identify the requested lock.
2. Verify the owning runtime instance.
3. Verify process identity.
4. Confirm the lock is not owned by another process.
5. Confirm the protected operation has completed or is authorized to stop.
6. Record the release operation.
7. Release the lock using the approved mechanism.
8. Verify the resulting lock state.

The implementation must never:

- Release another instance’s lock.
- Delete a lock based only on its filename.
- Remove an unverified lock.
- Silently replace a lock.
- Treat an unsuccessful release as successful.
- Remove lock evidence required for investigation.

# 8. STALE LOCK MANAGEMENT

A lock must not be considered stale merely because it is old.

Stale-lock assessment must consider:

- Process existence.
- Process start identity.
- Runtime instance identity.
- Lock ownership metadata.
- Host identity where applicable.
- Last verified activity.
- Active operation status.
- Recovery authorization.

Stale-lock recovery must require:

- Verified evidence that the original owner is no longer active.
- Authorization for recovery.
- Verification of the lock path.
- Preservation of original lock metadata.
- An auditable recovery operation.
- Confirmation that another active instance has not acquired ownership.

If ownership cannot be verified, preserve the lock and fail closed.

Never automatically steal, overwrite or delete an unverified lock.

# 9. LOCK INTEGRITY

Lock metadata must be protected against unauthorized modification.

The implementation should verify:

- Required metadata fields.
- Lock identity consistency.
- Runtime instance consistency.
- Ownership information.
- Timestamp validity.
- Expected file type.
- Filesystem permissions.
- Integrity information where configured.

SHA-256 may be used for integrity verification of persisted lock
metadata where the implementation requires it.

A checksum alone does not establish lock ownership or prove that
a process is still active.

# 10. SECURITY AND FILESYSTEM CONTROLS

The lock directory must remain inside:

`.medorbits-local-agent/runtime/locks/`

Security requirements:

- Reject path traversal.
- Reject unauthorized symbolic links.
- Prevent external path access.
- Prevent cross-project access.
- Verify directory and file ownership.
- Reject unexpected file types.
- Restrict access to authorized Local Agent processes.
- Protect lock metadata against unauthorized modification.
- Do not store passwords, tokens, API keys or private keys.
- Do not expose lock metadata through unauthenticated endpoints.

Recommended permissions:

| Resource | Permission |
|—|—:|
| locks/ directory | 0700 |
| Private lock files | 0600 |
| Private lock metadata | 0600 |

Ownership and permissions must be verified before sensitive operations.

# 11. LOCK EVENTS AND AUDITING

Relevant lock lifecycle events should be recorded through the
approved runtime logging and audit mechanisms.

Recommended events:

- LOCK_ACQUISITION_REQUESTED
- LOCK_ACQUIRED
- LOCK_ACQUISITION_FAILED
- LOCK_OWNERSHIP_VERIFIED
- LOCK_OWNERSHIP_FAILED
- LOCK_CONFLICT_DETECTED
- LOCK_RENEWED
- LOCK_RELEASE_REQUESTED
- LOCK_RELEASED
- LOCK_RELEASE_FAILED
- LOCK_STALE_SUSPECTED
- LOCK_RECOVERY_REQUESTED
- LOCK_RECOVERY_APPROVED
- LOCK_RECOVERY_REJECTED
- LOCK_RECOVERY_COMPLETED

Event records should contain:

- Event ID.
- Lock ID.
- Lock type.
- Runtime instance ID.
- Process identity.
- UTC timestamp.
- Operation result.
- Correlation ID.
- Non-sensitive diagnostic context.

Never include credentials or sensitive payloads in lock events.

# 12. FAILURE HANDLING

The lock subsystem must fail closed when:

- Lock ownership cannot be verified.
- Runtime identity is invalid.
- Lock metadata is malformed.
- Filesystem ownership is uncertain.
- Path validation fails.
- A conflicting lock is detected.
- Atomic acquisition fails.
- Lock integrity verification fails.
- Authorized release cannot be completed.
- Recovery authorization is missing.

Failure handling must:

- Preserve existing lock artifacts.
- Avoid unauthorized lock deletion.
- Preserve relevant diagnostic evidence.
- Record the failure through the approved logging mechanism.
- Prevent conflicting operations from proceeding.
- Require authorized intervention when necessary.

# 13. RUNTIME CONFIGURATION INTEGRATION

Lock operations must align with:

| Configuration | Responsibility |
|—|—|
| agent.config.json | Application identity and runtime paths |
| runtime.config.json | Runtime instance and locking controls |
| paths.config.json | Directory boundaries and filesystem permissions |
| security.config.json | Lock authorization and ownership verification |
| logging.config.json | Lock lifecycle event recording |
| retention.config.json | Applicable runtime artifact retention |
| integrations.config.json | Integration access restrictions |

The runtime implementation must validate configuration compatibility
before performing lock operations.

The canonical runtime lock location must remain:

`.medorbits-local-agent/runtime/`

The operation lock directory must remain inside the approved runtime
boundary.

# 14. PYTHON PROJECT ISOLATION

The Python project is independently managed.

The Local Agent runtime lock subsystem must not:

- Discover Python project locks.
- Acquire Python project locks.
- Release Python project locks.
- Modify Python process ownership.
- Control Python runtime instances.
- Share lock ownership with Python scripts.

Python execution and locking require separate authorization,
security and runtime management.

# 15. GIT REPOSITORY POLICY

The `.gitignore` file must exclude generated runtime lock artifacts.

The following files may remain tracked:

- README.md
- .gitkeep

Generated lock files, process identifiers and runtime ownership
records must not be committed to Git.

Git tracking is not a runtime locking mechanism.

# 16. POSTGRESQL INTEGRATION

PostgreSQL integration is currently disabled and proposed.

Future database integration may support:

- Runtime instance registration.
- Lock ownership records.
- Lock lifecycle events.
- Lock conflict history.
- Recovery authorization records.
- Lock integrity metadata.

Potential future tables may include:

- local_agent_runtime_locks
- local_agent_runtime_instances
- local_agent_runtime_events
- local_agent_runtime_recovery

Database integration must require separate schema review,
authorization, migration approval, backup procedures and
least-privilege access.

Database records must not replace operating-system-level atomic
lock acquisition or live ownership verification.

No database integration is implied by this documentation.

# 17. IMPLEMENTATION STATUS

| Component | Responsibility |
|—|—|
| Instance locking | Runtime implementation |
| Operation locking | Runtime implementation |
| Atomic lock acquisition | Runtime implementation |
| Ownership verification | Runtime implementation |
| Lock conflict detection | Runtime implementation |
| Lock release | Runtime implementation |
| Stale-lock assessment | Runtime implementation |
| Authorized recovery | Runtime implementation |
| Integrity verification | Runtime implementation |
| Audit recording | Runtime implementation |

Implementation statuses must remain distinct:

- proposed
- not_implemented
- partially_implemented
- implemented
- verified
- deprecated

Documentation or configuration declarations do not prove that
a lock mechanism is implemented or verified.

# 18. MAINTENANCE AND CHANGE CONTROL

Changes to runtime lock management must be reviewed for:

- Ownership verification.
- Atomic acquisition behavior.
- Process identity validation.
- Runtime compatibility.
- Security policy consistency.
- Lock recovery safety.
- Filesystem boundary enforcement.
- Audit and integrity requirements.
- Backward compatibility.

Changes must not weaken verified-ownership or fail-closed policies
without explicit security review and approval.

# 19. FINAL GOVERNANCE STATEMENT

The runtime/locks/ directory is a protected coordination boundary
for MedOrbits Local Agent runtime locking.

Every lock operation must follow verified ownership, explicit
authorization, safe filesystem handling and fail-closed behavior.

No lock may be stolen, overwritten, released or deleted when
ownership cannot be established.

Actual locking, process verification, recovery and audit capabilities
must be independently implemented and verified.

# =============================================================================
# END OF FILE
# =============================================================================
