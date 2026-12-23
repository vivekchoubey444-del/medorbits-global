# MEDORBITS GLOBAL
## MEDORBITS LOCAL AGENT
### Runtime Lock Management Directory

**Document:** Runtime Locks Directory Governance  
**Document Version:** 9.0.0  
**Agent Version:** 4.4.0  
**Project Version:** 4.3.0  
**Directory:** `.medorbits-local-agent/runtime/locks/`  
**Domain:** `medorbits.in`  
**Classification:** Internal Runtime Infrastructure  
**Status:** Controlled — Runtime Integration Required  
**Policy:** Fail-Closed · Default-Deny · Verified Ownership

—

## 1. Purpose

The runtime locks directory is a controlled infrastructure location for machine-generated lock records used to coordinate exclusive operations within the MedOrbits Local Agent.

Its responsibilities include:

- Preventing conflicting agent runtime instances.
- Coordinating startup and shutdown operations.
- Maintaining exclusive resource ownership.
- Recording verified agent-instance and process identity.
- Preventing duplicate initialization and conflicting lifecycle operations.
- Supporting controlled lock acquisition, verification and release.
- Preserving lock-related failure information for investigation.
- Providing a defined integration boundary for future filesystem or PostgreSQL lock management.

This directory is not general-purpose storage. Runtime records must only be created, modified or released by an authorised lock-management implementation.

Documentation, directory creation and schema definitions do not independently activate locking functionality.

## 2. Directory Architecture

```text
.medORbits-local-agent/
└── runtime/
    └── locks/
        ├── .gitkeep
        ├── README.md
        ├── agent.lock
        ├── startup.lock
        └── shutdown.lock
```

The structure represents the intended lock-management architecture.

The presence of a file does not establish that a lock has been acquired or that the corresponding operation is operational.

Runtime status must be determined from verified implementation state and ownership information.

### 2.1 File Responsibilities

| File | Responsibility |
|—|—|
| `agent.lock` | Agent-wide exclusive runtime ownership |
| `startup.lock` | Exclusive startup-operation coordination |
| `shutdown.lock` | Exclusive shutdown-operation coordination |
| `README.md` | Directory governance and implementation requirements |
| `.gitkeep` | Git directory-preservation marker |

The agent-wide lock and lifecycle-operation locks must remain logically distinct.

## 3. Agent Runtime Lock

**Resource:** `medorbits-agent-runtime`

**Intended path:** `runtime/locks/agent.lock`

The agent runtime lock protects the agent against conflicting simultaneous runtime instances.

Responsibilities:

- Establish exclusive agent-instance ownership.
- Prevent duplicate active runtime instances.
- Associate ownership with a verified process identity.
- Preserve the original ownership record during conflicts.
- Support ownership-protected release.
- Prevent unauthorised ownership transfer.

### 3.1 Existing Implementation Boundary

The current Node.js agent implementation uses:

```text
runtime/agent.lock
runtime/agent.pid
```

The canonical migration to:

```text
runtime/locks/agent.lock
```

requires an explicit implementation change.

The existing and proposed lock paths must not be treated as interchangeable without a controlled migration.

A second lock must not be introduced in a way that permits two independent ownership records to represent the same agent instance.

## 4. Startup Lock

**Resource:** `medorbits-agent-startup`

**Intended path:** `runtime/locks/startup.lock`

The startup lock coordinates exclusive initialization operations.

Responsibilities:

- Prevent duplicate initialization.
- Reject concurrent startup attempts.
- Require successful acquisition of the agent-wide runtime lock.
- Record startup operation identity.
- Preserve startup failure information.
- Prevent startup from proceeding during an incompatible shutdown operation.

Acquiring the startup lock does not prove that initialization succeeded.

Startup success must only be recorded after all required initialization stages have completed and their results have been verified.

## 5. Shutdown Lock

**Resource:** `medorbits-agent-shutdown`

**Intended path:** `runtime/locks/shutdown.lock`

The shutdown lock coordinates exclusive shutdown operations.

Responsibilities:

- Prevent conflicting shutdown sequences.
- Reject duplicate shutdown operations.
- Record shutdown operation identity and phase.
- Coordinate controlled request draining and resource release.
- Preserve shutdown failure information.
- Require verified ownership before release.

A shutdown request must not automatically imply that the agent has stopped successfully.

Shutdown completion must be recorded only after the required shutdown stages have completed.

## 6. Runtime Ownership Model

Every acquired lock must have a verifiable owner.

Required ownership attributes:

| Attribute | Purpose |
|—|—|
| `lock_id` | Unique lock identity |
| `agent_instance_id` | Unique agent-instance identity |
| `process_id` | Operating-system process identifier |
| `process_start_time` | Process identity verification |
| `hostname` | Execution-host identification |
| `acquired_at` | Acquisition timestamp |

A PID alone is insufficient proof of ownership because operating systems may reuse process identifiers.

Ownership verification must consider:

1. Agent-instance identity.
2. Process identifier.
3. Process start time.
4. Hostname and execution context.
5. Lock identifier.
6. Current lock state.

A lock must not be released merely because a process with a matching PID is found.

If ownership cannot be established reliably, the operation must fail closed.

## 7. Atomic Lock Acquisition

Lock acquisition must use a mechanism that establishes exclusive ownership atomically.

The intended acquisition sequence is:

```text
REQUEST
   |
   v
VALIDATE RESOURCE
   |
   v
CHECK EXISTING OWNERSHIP
   |
   v
VERIFY OWNER IDENTITY
   |
   v
ATOMIC ACQUISITION
   |
   v
RECORD OWNER
   |
   v
VERIFY ACQUISITION
   |
   v
ALLOW OPERATION
```

The implementation must:

- Validate the requested resource.
- Reject conflicting acquisition attempts.
- Prevent concurrent acquisition races.
- Establish ownership atomically.
- Record the verified owner.
- Record the acquisition timestamp.
- Confirm successful acquisition before proceeding.

A normal file existence check followed by a file write is not sufficient to establish atomic locking.

Filesystem implementations must use an appropriate exclusive creation or locking mechanism.

Database implementations must use transactionally controlled acquisition or an appropriate database locking primitive.

## 8. Lock Lifecycle and State Management

The intended lock lifecycle is:

```text
NOT_ACQUIRED
     |
     v
ACQUIRING
     |
     v
ACQUIRED
     |
     v
RELEASING
     |
     v
RELEASED
```

Failure and uncertainty states must be preserved.

Supported logical states may include:

- `not_acquired`
- `acquiring`
- `acquired`
- `releasing`
- `released`
- `failed`
- `unknown`

### 8.1 State Integrity

The runtime must not infer successful acquisition from file existence alone.

Likewise:

- `acquiring` does not mean acquired.
- `releasing` does not mean released.
- `failed` must not be silently converted to `released`.
- `unknown` must not be treated as safe ownership.
- A failed verification must not be represented as successful verification.

State transitions must be recorded only after the corresponding operation has been confirmed.

## 9. Lock Protection Policy

The following operations are prohibited by default:

| Operation | Policy |
|—|—|
| Automatic lock stealing | Prohibited |
| Automatic stale-lock removal | Prohibited |
| Automatic ownership transfer | Prohibited |
| Automatic process termination | Prohibited |
| Unverified lock release | Prohibited |
| Foreign resource modification | Prohibited |
| Unverified cleanup | Prohibited |
| PID-only ownership verification | Insufficient |
| Automatic recovery | Disabled |

Potentially stale or abandoned locks must be preserved for investigation.

A suspected stale lock must not be removed solely because its timestamp is old or its recorded process identifier appears inactive.

Any future manual recovery procedure must establish ownership, resource status and operational impact before authorising modification.

## 10. Failure Handling

The lock-management subsystem follows a fail-closed policy.

### 10.1 Acquisition Failure

When acquisition fails:

- Reject the conflicting operation.
- Preserve the existing lock record.
- Avoid modifying another process’s resources.
- Record the failure through the implemented logging subsystem.
- Preserve relevant diagnostic information.
- Require controlled investigation where ownership is uncertain.

### 10.2 Ownership Verification Failure

When ownership cannot be verified:

- Reject the release operation.
- Preserve the existing record.
- Do not transfer ownership.
- Do not terminate the recorded process.
- Do not perform automatic cleanup.

### 10.3 Startup and Shutdown Failure

Startup and shutdown failures must preserve their corresponding operation states.

A failed startup must not be reported as successful initialization.

A failed shutdown must not be reported as completed shutdown.

Automatic recovery and restart must not be assumed unless separately implemented and authorised.

## 11. Data Format and Schema Validation

Runtime lock records should use structured, machine-readable representations.

Where JSON records are used, each record must be validated against its corresponding JSON Schema.

Expected schema definitions include:

```text
schemas/
└── runtime/
    └── locks/
        ├── agent-runtime-lock.schema.json
        ├── startup-lock.schema.json
        └── shutdown-lock.schema.json
```

Validation should cover:

- Document type and version.
- Required properties.
- UUID formats.
- Timestamp formats.
- Lock status.
- Resource identity.
- Process identity.
- Ownership verification.
- Protection-policy values.
- Integrity metadata.
- Lifecycle-state consistency.

JSON Schema validation verifies document structure and defined conditions. It does not prove that a process owns a resource or that acquisition was atomic.

A declared checksum field does not provide integrity protection unless checksum generation and verification are implemented.

## 12. File-System Security

The runtime lock directory must be writable only by the authorised agent execution identity and approved administrative processes.

Required security considerations:

- Restrict directory and file permissions.
- Prevent untrusted modification of lock records.
- Validate paths before file operations.
- Avoid following untrusted symbolic links.
- Protect against path traversal.
- Use exclusive filesystem operations where applicable.
- Preserve records during failure handling.
- Avoid exposing internal ownership information through public HTTP endpoints.

The agent must not expose arbitrary filesystem modification or lock-management operations through its HTTP interface.

The local agent remains bound to:

```text
127.0.0.1:4317
```

Remote lock administration is not authorised by this governance document.

## 13. PostgreSQL Coordination

PostgreSQL may be introduced as an authoritative coordination mechanism through a separate, controlled integration.

If implemented, the database design must provide:

- Explicit resource identity.
- Unique resource constraints.
- Atomic acquisition.
- Transaction-controlled ownership changes.
- Ownership-verified release.
- Database-session lifecycle handling.
- Failure-state preservation.
- Reconciliation of persistent records with actual lock ownership.

### 13.1 Database Session Considerations

A persistent database row does not independently prove that a process still owns a lock.

PostgreSQL advisory locks are associated with database sessions or transactions, depending on the locking function used.

If the owning session ends, the corresponding advisory lock is released. A separate persistent registry record may remain.

The application must therefore reconcile database lock ownership and registry state.

### 13.2 Separation of Locking Mechanisms

Filesystem locking and PostgreSQL locking are different coordination mechanisms.

They must not be treated as interchangeable without a defined migration and consistency strategy.

Only one authoritative acquisition mechanism should control a given resource at a time.

## 14. Logging and Audit Requirements

Lock-related events should be recorded through the agent’s structured logging subsystem.

Relevant events include:

- Acquisition request.
- Acquisition success or failure.
- Ownership verification.
- Ownership verification failure.
- Lock conflict.
- Startup operation initiation.
- Startup operation failure.
- Shutdown operation initiation.
- Shutdown operation failure.
- Release request.
- Release success or failure.
- Integrity verification failure.

Logs must not expose:

- Authentication tokens.
- Passwords.
- API credentials.
- Private keys.
- Other sensitive runtime information.

The existing agent logging implementation provides structured JSONL logs with redaction and bounded rotation.

Cryptographic log signing, tamper-evident chaining and external audit storage must not be considered implemented unless separately verified.

## 15. Runtime Permissions and Resource Isolation

The runtime directory must be protected against unauthorised access.

The lock manager must:

1. Validate the target resource.
2. Validate the expected directory.
3. Verify the execution identity.
4. Avoid untrusted symbolic-link resolution.
5. Prevent unauthorised file replacement.
6. Preserve existing ownership records.
7. Avoid modifying resources outside its authorised scope.

Lock-management operations must not be used as a general-purpose process-control mechanism.

The lock manager must never terminate an unrelated process to resolve a conflict.

## 16. Runtime Integration Status

| Capability | Current status |
|—|—|
| Directory governance | Defined |
| Agent runtime lock | Existing implementation uses `runtime/agent.lock` |
| Canonical `runtime/locks/agent.lock` | Migration pending |
| Startup lock integration | Pending |
| Shutdown lock integration | Pending |
| Dedicated lock manager | Requires implementation verification |
| Atomic lock acquisition | Requires implementation verification |
| Ownership verification policy | Defined |
| Automatic stale-lock deletion | Prohibited |
| Automatic lock stealing | Prohibited |
| Automatic ownership transfer | Prohibited |
| Automatic process termination | Prohibited |
| PostgreSQL coordination | Separate integration required |
| JSON Schema definitions | Defined separately |
| Schema validation execution | Requires execution |
| Automatic recovery | Disabled |

This status table describes governance and known implementation boundaries. It must be updated only when corresponding functionality has been implemented and verified.

## 17. Version Control and Git Protection

The `.gitkeep` file exists only to preserve the directory in Git.

It must remain empty and must never contain active runtime information.

The following data must not be committed:

- Active lock records.
- Process identifiers.
- Agent-instance identifiers.
- Runtime lock identifiers.
- Acquisition and release timestamps.
- Temporary ownership information.
- Credentials or authentication material.

Recommended `.gitignore` rules:

```gitignore
# MedOrbits runtime lock records
/.medorbits-local-agent/runtime/locks/agent.lock
/.medorbits-local-agent/runtime/locks/startup.lock
/.medorbits-local-agent/runtime/locks/shutdown.lock

# Preserve governance files
!/.medorbits-local-agent/runtime/locks/README.md
!/.medorbits-local-agent/runtime/locks/.gitkeep
```

These rules protect the specified runtime lock files from ordinary Git tracking. They do not remove files that are already tracked; existing tracked runtime records require a separate controlled repository cleanup.

## 18. Activation Requirements

The runtime lock-management directory may be declared operational only after all applicable requirements have been completed and verified.

1. Dedicated lock-manager implementation.
2. Atomic acquisition mechanism.
3. Verified owner identity.
4. Process start-time verification.
5. Agent-wide runtime lock integration.
6. Startup lock integration.
7. Shutdown lock integration.
8. Ownership-protected release.
9. Failure-state preservation.
10. Runtime directory permission verification.
11. JSON Schema validation.
12. Lock conflict and concurrency testing.
13. Controlled migration from the existing agent lock path.
14. Verification that no competing authoritative lock mechanism exists.
15. Documentation and implementation-status reconciliation.

Until these conditions are satisfied, the directory remains governed infrastructure with runtime integration pending.

## 19. Operational Safety Declaration

The following principles are mandatory:

- Default deny.
- Fail closed.
- Exclusive ownership.
- Atomic acquisition.
- Verified process identity.
- Ownership-protected release.
- No automatic stale-lock deletion.
- No automatic lock stealing.
- No unauthorised ownership transfer.
- No automatic process termination.
- No unverified foreign-resource modification.
- Manual investigation when ownership is uncertain.

No lock record may be modified or released merely to make the runtime appear healthy.

## 20. Final Declaration

The MedOrbits Local Agent runtime locks directory is a controlled infrastructure boundary for exclusive runtime coordination.

Its purpose is to protect agent-instance ownership, coordinate lifecycle operations, preserve failure information and prevent conflicting resource access.

All future lock-management implementations must follow the principles of atomic acquisition, verified ownership, fail-closed handling, resource isolation and controlled release.

Documentation, JSON Schemas, directory markers and placeholder files do not independently activate runtime locking.

**MEDORBITS GLOBAL**  
**MEDORBITS LOCAL AGENT**  
**Runtime Lock Management — Controlled Infrastructure**

**Document Version:** 9.0.0  
**Agent Version:** 4.4.0  
**Project Version:** 4.3.0
