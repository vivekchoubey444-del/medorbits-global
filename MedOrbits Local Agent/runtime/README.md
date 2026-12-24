# =============================================================================
# MEDORBITS GLOBAL
# Component      : Local Agent
# Directory      : runtime/
# File           : README.md
# Version        : 3.1.0
# Policy         : MO-LOCAL-AGENT-RUNTIME-001
# Classification : INTERNAL / OPERATIONAL
# Encoding       : UTF-8
# Line Endings   : LF
# =============================================================================

# 1. PURPOSE

The runtime/ directory provides controlled storage for runtime-generated
state, instance information, process coordination, locking and recovery
artifacts of MedOrbits Local Agent.

It supports:

- Runtime instance management.
- Runtime state persistence.
- Process tracking.
- Instance ownership verification.
- Runtime lock coordination.
- Health and lifecycle monitoring.
- Authorized recovery operations.
- Runtime integrity management.

This directory is not a source-code or configuration directory.

# 2. DIRECTORY STRUCTURE

```text id=“b8s2fr”
.medorbits-local-agent/
└── runtime/
    ├── .gitignore
    ├── .gitkeep
    ├── README.md
    ├── runtime-manifest.json
    ├── runtime-state.json
    ├── runtime-instance.json
    ├── runtime-locks.json
    ├── runtime-processes.json
    ├── runtime-health.json
    ├── runtime-events.json
    ├── runtime-integrity.json
    ├── runtime-recovery.json
    └── locks/
        ├── .gitkeep
        └── README.md
```

Runtime-generated files are managed by the Local Agent implementation.
The listed JSON files represent proposed runtime artifacts and must not
be treated as proof of implementation.

# 3. RUNTIME STATE MANAGEMENT

Runtime state records the current operational condition of the agent.

State management must:

- Validate state before loading or updating it.
- Preserve runtime instance identity.
- Use UTC timestamps.
- Apply atomic updates where supported.
- Protect state against unauthorized modification.
- Preserve previous valid state during updates.
- Reject malformed or unverified state.
- Record significant state transitions.

Runtime state must not be silently overwritten.

# 4. RUNTIME INSTANCE MANAGEMENT

The runtime subsystem must maintain a verifiable identity for each
active Local Agent instance.

Instance information should include:

- Instance ID.
- Application identity.
- Application version.
- Process ID.
- Process start identity.
- Host identity where applicable.
- Startup timestamp.
- Current lifecycle status.
- Ownership verification status.

A process ID alone must not be treated as sufficient proof of identity.

Single-instance enforcement must follow the approved runtime configuration.

# 5. PROCESS MANAGEMENT

Process management must operate only on authorized Local Agent processes.

Requirements:

- Verify process identity before management operations.
- Track authorized child processes.
- Enforce configured execution timeouts.
- Apply configured resource limits.
- Prevent unauthorized process replacement.
- Prevent unregistered process execution.
- Record process lifecycle events.
- Avoid uncontrolled detached processes.

Shell execution, arbitrary command execution and unauthorized privilege
escalation must remain prohibited.

# 6. RUNTIME LOCKING

Runtime locks must be stored within:

`runtime/locks/`

The locking subsystem must follow:

`runtime/locks/README.md`

Requirements:

- Use atomic lock acquisition.
- Verify lock ownership before sensitive operations.
- Prevent conflicting runtime instances.
- Never steal or overwrite unverified locks.
- Release locks only through verified ownership procedures.
- Preserve unresolved locks for authorized investigation.
- Record lock acquisition, conflict, release and recovery events.

An ordinary JSON lock registry must not replace an operating-system
locking mechanism.

# 7. HEALTH MONITORING

Runtime health monitoring should evaluate:

- Runtime process availability.
- Instance ownership.
- Configuration validity.
- Runtime state integrity.
- Lock ownership.
- Filesystem permissions.
- Resource consumption.
- Operation queue status.
- Logging availability.
- Recovery status.

Health results should distinguish:

- healthy
- degraded
- unhealthy
- unknown
- not_checked

A health status must not be reported as verified unless the corresponding
checks have actually completed.

# 8. RUNTIME INTEGRITY

Runtime integrity controls should protect:

- Runtime state.
- Instance metadata.
- Process records.
- Lock metadata.
- Recovery records.
- Runtime event records.

SHA-256 may be used to verify persisted runtime artifacts.

Integrity verification must distinguish missing metadata, invalid checksums
and actual integrity mismatches.

Integrity failure must prevent unsafe state recovery or modification.

# 9. RECOVERY MANAGEMENT

Recovery operations must be authorized and auditable.

Before recovery:

1. Validate the runtime configuration.
2. Verify runtime directory ownership.
3. Identify the affected runtime instance.
4. Verify existing state and integrity.
5. Check lock ownership.
6. Determine whether an active process still owns the runtime.
7. Establish an approved recovery plan.
8. Preserve original runtime evidence.
9. Record recovery results.

Automatic restart, lock stealing and unverified state replacement
must not be permitted.

Failed recovery must preserve the original evidence.

# 10. SHUTDOWN MANAGEMENT

The runtime should support controlled shutdown.

Shutdown procedures should:

- Stop accepting new operations.
- Complete or safely cancel pending operations.
- Flush required logging and audit records.
- Persist authorized runtime state.
- Close owned resources.
- Release verified locks.
- Clean up only verified agent-owned temporary artifacts.
- Record the shutdown result.

Unverified cleanup or lock release must not be performed.

# 11. SECURITY AND FILESYSTEM POLICY

The runtime storage boundary is:

`.medorbits-local-agent/runtime/`

Security requirements:

- Reject path traversal.
- Reject unauthorized symbolic links.
- Prevent external and cross-project path access.
- Verify directory and file ownership.
- Reject unexpected file types.
- Restrict access to authorized runtime processes.
- Protect state and lock metadata.
- Never store credentials or private keys.
- Apply least-privilege permissions.

Recommended permissions:

| Resource | Permission |
|—|—:|
| runtime/ directory | 0700 |
| Private runtime files | 0600 |
| locks/ directory | 0700 |
| Lock files | 0600 |

# 12. PYTHON PROJECT ISOLATION

The Python project is independently managed.

The Local Agent runtime must not:

- Discover Python scripts.
- Execute Python scripts.
- Manage Python runtime processes.
- Modify Python project state.
- Share runtime locks with Python.
- Access Python project configuration or logs.

Python integration requires separate authorization, security and runtime
management.

# 13. LOGGING AND AUDIT

Runtime operations must use the approved shared logging configuration.

Relevant events include:

- Runtime startup and shutdown.
- Instance registration.
- Process creation and termination.
- State changes.
- Health checks.
- Lock operations.
- Recovery requests and outcomes.
- Integrity verification.
- Runtime failures.

Logs must not contain credentials, tokens, private keys or unrestricted
sensitive payloads.

# 14. GIT POLICY

The `.gitignore` file excludes generated runtime state, process records,
locks, temporary files and sensitive artifacts.

The following documentation files may remain tracked:

- README.md
- .gitkeep
- locks/README.md
- locks/.gitkeep

Generated runtime artifacts must not be committed to Git.

Git ignore rules do not replace runtime access control or filesystem
security.

# 15. CONFIGURATION INTEGRATION

The runtime subsystem must follow the approved configuration files:

| Configuration | Responsibility |
|—|—|
| agent.config.json | Application identity and general settings |
| runtime.config.json | Runtime execution and lifecycle |
| paths.config.json | Runtime paths and filesystem boundaries |
| security.config.json | Authorization and runtime security |
| logging.config.json | Runtime logging and audit |
| retention.config.json | Runtime artifact retention |
| integrations.config.json | Integration access restrictions |

Configuration versions, paths and security requirements must be
validated before runtime operations.

# 16. POSTGRESQL INTEGRATION

PostgreSQL integration is currently disabled and proposed.

Future database integration may support:

- Runtime instance registration.
- Runtime lifecycle events.
- Runtime health history.
- Runtime state records.
- Lock ownership records.
- Execution history.
- Recovery records.

Potential future tables:

- local_agent_runtime_instances
- local_agent_runtime_events
- local_agent_runtime_health
- local_agent_runtime_state
- local_agent_runtime_locks
- local_agent_runtime_executions
- local_agent_runtime_recovery

Database schema creation, migrations and application integration
require separate review and approval.

Database records must not replace operating-system-level process
verification or atomic lock management.

# 17. IMPLEMENTATION STATUS

| Component | Responsibility |
|—|—|
| Runtime initialization | Runtime implementation |
| State management | Runtime implementation |
| Instance management | Runtime implementation |
| Process tracking | Runtime implementation |
| Lock coordination | Runtime implementation |
| Health monitoring | Runtime implementation |
| Integrity verification | Runtime implementation |
| Recovery management | Runtime implementation |
| Shutdown management | Runtime implementation |

Implementation statuses must remain distinct:

- proposed
- not_implemented
- partially_implemented
- implemented
- verified
- deprecated

Documentation and configuration declarations do not establish
that runtime functionality has been implemented or verified.

# 18. MAINTENANCE AND CHANGE CONTROL

Changes to runtime management must be reviewed for:

- Configuration compatibility.
- Process ownership.
- Locking behavior.
- State integrity.
- Filesystem boundaries.
- Security controls.
- Recovery safety.
- Logging and audit requirements.
- Python project isolation.

Changes must not weaken verified-ownership or fail-closed policies
without explicit review and approval.

# 19. FINAL GOVERNANCE STATEMENT

The runtime/ directory is the controlled operational storage boundary
of MedOrbits Local Agent.

All runtime operations must follow validated configuration,
verified ownership, explicit authorization and fail-closed behavior.

Runtime state, locking, process management, health monitoring and
recovery capabilities must be independently implemented and verified.

No documentation, registry or configuration declaration should be
treated as proof of operational implementation.

# =============================================================================
# END OF FILE
# =============================================================================
