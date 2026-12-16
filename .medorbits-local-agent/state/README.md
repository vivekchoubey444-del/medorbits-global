# MedOrbits Local Agent — State Management

**Directory:** `.medorbits-local-agent/state/`  
**Component:** MedOrbits Local Agent  
**Version:** 1.0.0  
**Status:** Development  
**Scope:** Local runtime state and persistence management

—

## 1. Overview

This directory contains runtime state used by the MedOrbits Local Agent.

It provides an organized storage location for:

- Agent runtime state.
- Session information.
- Local cache.
- Runtime logs.
- Temporary execution data.
- State recovery and backup information.

Runtime-generated information is stored locally and must not be committed to the Git repository.

## 2. Directory Structure

```text
state/
├── README.md
├── state.config.json
├── agent/
│   └── .gitkeep
├── sessions/
├── cache/
├── logs/
└── tmp/
```

### Directory Responsibilities

| Directory/File | Responsibility |
|—|—|
| `state.config.json` | Central state configuration |
| `agent/` | Agent-specific runtime state |
| `sessions/` | Local session persistence |
| `cache/` | Temporary cached information |
| `logs/` | Agent runtime logs |
| `tmp/` | Temporary execution files |
| `README.md` | State management documentation |

## 3. Configuration

Configuration is maintained in:

`state.config.json`

It defines:

- Runtime environment.
- Storage locations.
- Persistence settings.
- Backup and recovery policies.
- Security restrictions.
- Storage limits.
- Cleanup policies.
- Logging behavior.
- Git tracking policies.

The runtime must validate this configuration before initializing state storage.

## 4. State Persistence

State persistence is intended to support:

- Saving agent execution state.
- Restoring previously saved state.
- Maintaining local session information.
- Atomic file updates.
- Controlled backup creation.
- Recovery after unexpected termination.

Persistence operations must use validated paths and safe file-writing procedures.

## 5. Security Policy

The following security requirements apply:

1. Never store plaintext credentials.
2. Never commit authentication tokens.
3. Protect sensitive runtime state.
4. Redact confidential information from logs.
5. Restrict filesystem permissions where supported.
6. Validate all state files before loading.
7. Prevent directory traversal and unauthorized file access.
8. Do not expose internal state through public APIs.

Encryption must be implemented by the runtime before sensitive state is persisted.

## 6. Git Management

The state directory is primarily local and runtime-managed.

### Tracked

- `README.md`
- `state.config.json`
- `agent/.gitkeep`

### Not Tracked

- Runtime state files.
- Session data.
- Cache files.
- Log files.
- Temporary files.
- Backups containing runtime information.

Do not commit sensitive or machine-specific information.

## 7. Data Retention and Cleanup

The cleanup mechanism should:

- Remove expired sessions.
- Remove temporary files.
- Expire outdated cache entries.
- Enforce configured storage limits.
- Retain only the configured number of backups.
- Avoid deleting active or locked state files.

Cleanup operations must be safe and recoverable.

## 8. Recovery and Backup

The recovery subsystem is responsible for:

- Detecting corrupted state files.
- Validating backup integrity.
- Restoring valid previous state.
- Preventing incomplete writes.
- Recording recovery events.

Recovery must not overwrite valid state without verification.

## 9. Operational Requirements

Before using this directory, the local agent should:

1. Load `state.config.json`.
2. Validate configuration values.
3. Resolve storage paths against the repository root.
4. Verify filesystem permissions.
5. Initialize required directories.
6. Validate existing state.
7. Initialize persistence services.
8. Start the configured cleanup process.

## 10. Design Principles

- Local-first state management.
- Explicit persistence policies.
- Secure-by-default storage.
- Predictable directory organization.
- Minimal filesystem permissions.
- Configurable retention.
- Controlled recovery.
- Git-safe runtime separation.

## 11. Implementation Status

This directory defines the intended state-management structure and policies.

The following capabilities require runtime implementation and testing:

- State serialization and deserialization.
- Atomic persistence.
- Encryption and decryption.
- Backup rotation.
- State recovery.
- Session expiration.
- Cache eviction.
- Automated cleanup.

Configuration values alone do not implement these capabilities.

—

**Maintainer:** MedOrbits Engineering  
**Component:** Local Agent State Management  
**Configuration:** `state.config.json`  
**Repository Policy:** Runtime state must remain local.
