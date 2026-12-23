# MedOrbits Global — Local Agent IPC

> **Project:** MedOrbits Global  
> **Component:** MedOrbits Local Agent  
> **Directory:** `.medorbits-local-agent/runtime/ipc/`  
> **Project Version:** `4.3.0`  
> **Agent Source Version:** `4.4.0`  
> **IPC Policy Version:** `5.1.0`  
> **Environment:** Local Runtime  
> **Default IPC Status:** Disabled  
> **Network Scope:** Local Host Only

—

## 1. Overview

The `runtime/ipc/` directory is reserved for controlled inter-process communication (IPC) resources and operational metadata used by the MedOrbits Local Agent.

Its purpose is to establish a documented location and governance boundary for future communication between authorised local components.

The IPC subsystem is not currently activated.

This directory documentation does not create communication channels, sockets, named pipes, message queues, sessions, servers or client connections.

## 2. Objectives

When implemented, the IPC subsystem is expected to provide:

- Controlled local process-to-process communication.
- Verified component and agent-instance identity.
- Explicit authentication and authorisation.
- Versioned communication protocols.
- Strict message and payload validation.
- Bounded resource consumption.
- Request-response correlation.
- Defined timeout and retry behaviour.
- Safe channel lifecycle management.
- Structured operational logging and auditing.
- Graceful shutdown and resource cleanup.

All capabilities must be implemented and verified before being represented as active.

## 3. Current Directory Structure

The following is the intended logical structure. Directories are reserved for future implementation and are not necessarily present.

```text
runtime/ipc/
├── .gitkeep
├── README.md
├── channels/
├── sockets/
├── pipes/
├── queues/
├── sessions/
├── messages/
└── locks/
```

| Resource | Intended responsibility |
|—|—|
| `channels/` | Channel registration and metadata |
| `sockets/` | Local socket resources or references |
| `pipes/` | Named-pipe communication resources |
| `queues/` | Message queue metadata |
| `sessions/` | IPC session lifecycle information |
| `messages/` | Temporary message-processing metadata |
| `locks/` | IPC-specific coordination metadata |

Do not create unused directories or runtime resources solely to match this illustrative structure.

## 4. IPC Activation Policy

The IPC subsystem must remain disabled until all required implementation and security conditions have been satisfied.

| Control | Default policy |
|—|—|
| IPC subsystem | Disabled |
| Remote IPC | Not authorised |
| Local communication | Requires implementation |
| Authentication | Required when activated |
| Authorisation | Required when activated |
| Message validation | Required |
| Protocol versioning | Required |
| Resource limits | Required |
| Audit logging | Required |
| Automatic recovery | Disabled |

A configuration declaration alone does not activate IPC functionality.

## 5. Transport Security

A future implementation must select a transport appropriate to the operating system and communication requirements.

Potential transports include:

- Unix-domain sockets.
- Operating-system named pipes.
- Loopback TCP bound to `127.0.0.1`.
- Other explicitly reviewed local IPC mechanisms.

Security requirements:

1. Do not expose IPC services on public network interfaces.
2. Do not bind local services to `0.0.0.0` by default.
3. Restrict access using operating-system permissions.
4. Verify communication participant identity.
5. Do not treat loopback connectivity as proof of identity.
6. Verify ownership before modifying or deleting IPC resources.
7. Reject unauthorised connections.
8. Prevent unsafe symbolic-link and path traversal behaviour.

## 6. Process and Instance Identity

IPC participants must be associated with verified runtime identities.

Potential identity fields include:

- Agent instance UUID.
- Process ID.
- Component identifier.
- Agent version.
- IPC protocol version.
- Session identifier.
- Channel identifier.

The implementation must not trust client-supplied identity information without verification.

A process ID alone must not be treated as a secure identity credential because process identifiers may be reused.

Identity mismatches must cause security-sensitive operations to fail closed.

## 7. Message Protocol

Future message-based IPC must use an explicitly defined and versioned message envelope.

Recommended logical structure:

```json
{
  “protocol_version”: “1.0.0”,
  “message_id”: “unique-message-id”,
  “correlation_id”: “request-correlation-id”,
  “channel_id”: “channel-identifier”,
  “session_id”: “session-identifier”,
  “sender”: {
    “component”: “sender-component”,
    “instance_uuid”: null,
    “process_id”: null
  },
  “recipient”: {
    “component”: “recipient-component”
  },
  “message_type”: “request”,
  “operation”: “example.operation”,
  “created_at”: null,
  “expires_at”: null,
  “payload”: {},
  “metadata”: {}
}
```

The example is illustrative. It is not an active protocol contract.

Message validation must cover:

- Required fields.
- Data types.
- Field lengths.
- Supported protocol versions.
- Allowed message types.
- Allowed operations.
- Payload structure.
- Message expiration.
- Maximum message size.
- Sender and recipient permissions.

Reject malformed, unsupported or unauthorised messages.

Never execute message payloads as shell commands, source code or unrestricted filesystem instructions.

## 8. Message Processing and Delivery

The implementation must explicitly document its delivery semantics.

Possible models include:

- At-most-once processing.
- At-least-once delivery with deduplication.
- Request-response communication.

Do not claim exactly-once delivery without an implementation that can establish and enforce that guarantee under failure and restart conditions.

Additional requirements:

- Correlate requests and responses.
- Detect duplicate messages where necessary.
- Define acknowledgement behaviour.
- Apply message expiry.
- Define retry limits.
- Protect non-idempotent operations from unsafe retries.
- Handle unavailable consumers.
- Apply backpressure when queues reach capacity.
- Preserve important failure information.

## 9. Resource Limits

Every active IPC transport must define enforceable resource limits.

| Resource | Required control |
|—|—|
| Message size | Maximum payload size |
| Connections | Maximum concurrent connections |
| Sessions | Maximum active sessions |
| Queues | Maximum queue depth |
| Processing | Per-message timeout |
| Connection | Connection establishment timeout |
| Response | Response timeout |
| Retry | Bounded retry count |
| Throughput | Appropriate rate limits |
| Memory | Bounded buffering |

Limits must be enforced by runtime code, not merely documented.

## 10. Authentication and Authorisation

Authentication and authorisation are separate controls.

Authentication establishes the identity of a communicating component.

Authorisation determines which operations that component may perform.

Requirements:

- Apply least-privilege permissions.
- Maintain an explicit operation allowlist.
- Reject unauthorised operations by default.
- Protect credentials and secrets.
- Do not store plaintext credentials in this directory.
- Do not log authentication tokens or secret values.
- Invalidate compromised or expired credentials.
- Fail closed when identity or permissions cannot be verified.

## 11. Channel Lifecycle

An implemented IPC channel should follow a controlled lifecycle:

1. Load and validate configuration.
2. Validate the selected transport.
3. Verify process and instance identity.
4. Verify resource permissions.
5. Create the communication resource.
6. Register the channel.
7. Complete readiness checks.
8. Accept authorised communication.
9. Monitor channel health.
10. Stop accepting new messages during shutdown.
11. Handle pending messages according to policy.
12. Close owned resources.
13. Record final operational state.

A channel must not be advertised as ready before its required checks pass.

## 12. Timeout and Failure Handling

Potential IPC failures include:

- Channel unavailable.
- Connection refused.
- Connection timeout.
- Response timeout.
- Invalid message.
- Unsupported protocol version.
- Authentication failure.
- Authorisation failure.
- Identity mismatch.
- Permission failure.
- Queue exhaustion.
- Consumer unavailability.
- Unexpected channel closure.

The implementation must:

- Use bounded timeouts.
- Limit retries.
- Avoid uncontrolled retry loops.
- Distinguish transient and permanent failures.
- Preserve diagnostic context.
- Avoid silently discarding important messages.
- Fail closed for security-sensitive operations.

Automatic process termination and automatic removal of unverified resources are prohibited by default.

## 13. Filesystem and Resource Ownership

IPC resources must be created and managed using safe filesystem practices.

Required safeguards:

- Restrictive permissions.
- Verified resource ownership.
- Safe temporary-file creation.
- Path validation.
- Symbolic-link protections.
- Exclusive resource creation where supported.
- Controlled resource cleanup.
- No arbitrary filesystem access through IPC messages.

A component must not modify or remove resources owned by another instance.

## 14. Logging and Auditing

IPC events should integrate with the existing local agent logging policy.

Existing log destinations:

```text
runtime/logs/agent.log
runtime/logs/error.log
```

Recommended events:

- Channel creation and registration.
- Connection accepted or rejected.
- Identity verification.
- Authentication and authorisation failures.
- Message accepted or rejected.
- Message processing completion.
- Message expiration.
- Timeout detection.
- Queue exhaustion.
- Channel closure.
- Resource cleanup.
- Ownership conflict.

Recommended audit fields:

- Timestamp.
- Event identifier.
- Channel identifier.
- Message identifier.
- Correlation identifier.
- Sender and recipient components.
- Operation.
- Result.
- Duration.
- Error classification.

Never log passwords, bearer tokens, private keys, session secrets or unrestricted sensitive message payloads.

## 15. Health and Readiness Integration

When IPC is implemented, its operational state may be integrated with:

```text
runtime/health/health-status.json
runtime/health/heartbeat.json
runtime/health/liveness.json
runtime/health/readiness.json
```

Possible monitoring indicators:

- Channel availability.
- Channel ownership.
- Connection status.
- Queue depth.
- Processing latency.
- Timeout frequency.
- Rejected message count.
- Consumer responsiveness.

An available IPC channel does not automatically establish application readiness.

Only IPC channels explicitly marked as required should block readiness when they fail.

## 16. Compatibility and Protocol Versioning

The IPC protocol version must be managed independently of the agent source version.

# Requirements:

- Define an explicit protocol version.
- Document supported versions.
- Reject unsupported versions safely.
- Document breaking changes.
- Avoid silently reinterpreting older messages.
- Maintain protocol schemas under source control when introduced.
- Test compatibility between communicating components.

An agent source version update does not automatically imply an IPC protocol version change.

## 17. Privacy and Data Retention

IPC messages may contain operational or user-related information.

The implementation must:

- Transfer only necessary information.
- Avoid unnecessary data duplication.
- Protect stored messages and session metadata.
- Define message retention and deletion rules.
- Avoid persistent payload storage unless required.
- Redact sensitive diagnostic information.
- Restrict access to temporary communication data.

## 18. Integration Boundaries

The IPC subsystem must preserve the existing local agent architecture.

| Component | Integration responsibility |
|—|—|
| Node Agent | Primary local runtime |
| Python Agent | Disabled until separately activated |
| Runtime Lock | Protects agent instance ownership |
| Instance State | Identifies the active agent instance |
| Health System | Observes IPC health when implemented |
| Readiness System | Evaluates required IPC dependencies |
| Logging | Records operational IPC events |
| Security Policy | Defines identity and permission boundaries |

IPC must not bypass the agent’s existing authentication, configuration, filesystem or process-ownership safeguards.

## 19. Version Control Policy

The directory is preserved using `.gitkeep`.

Suggested rules for `.medorbits-local-agent/.gitignore`:

```gitignore
# Runtime IPC resources
/runtime/ipc/*
!/runtime/ipc/.gitkeep
!/runtime/ipc/.gitignore
!/runtime/ipc/README.md
```

These patterns assume the `.gitignore` file is located at the `.medorbits-local-agent/` root.

Review ignore-rule ordering before adding static protocol schemas or other source-controlled files.

Do not commit runtime-generated sockets, pipes, queues, sessions, messages, locks or machine-specific communication state.

## 20. Implementation and Activation Checklist

Before enabling IPC, complete the following:

- [ ] Define a concrete IPC use case.
- [ ] Select and document the transport.
- [ ] Define trusted communication participants.
- [ ] Implement identity verification.
- [ ] Implement authentication.
- [ ] Implement authorisation.
- [ ] Define and version the message protocol.
- [ ] Implement schema validation.
- [ ] Enforce payload and resource limits.
- [ ] Define timeout and retry behaviour.
- [ ] Define message delivery semantics.
- [ ] Implement safe channel lifecycle management.
- [ ] Implement resource ownership verification.
- [ ] Integrate structured logging and auditing.
- [ ] Integrate health and readiness checks.
- [ ] Define shutdown and cleanup behaviour.
- [ ] Add automated tests.
- [ ] Perform security review.
- [ ] Explicitly approve activation.

*The subsystem must remain disabled until the required implementation and verification work is complete.*

## 21. Current Subsystem Status

| Subsystem | Documented status |
|—|—|
| Node Agent | Primary local runtime component |
| Python Agent | Disabled |
| IPC | Reserved / Not Activated |
| Archive | Disabled |
| Backup | Pending implementation |
| Restoration | Pending implementation |
| Encryption | Pending implementation |
| Automation | Pending activation |
| Automatic Recovery | Disabled |
| Remote IPC | Not authorised |

These are documented project states, not live runtime observations.

## 22. Governance and Change Control

**Owner:** MedOrbits Local Agent  
**Project:** MedOrbits Global  
**Directory:** `runtime/ipc/`  
**Data classification:** Local operational communication metadata  
**Default IPC state:** Disabled  
**Network exposure:** Local host only  
**Identity verification:** Required  
**Authentication:** Required when activated  
**Authorisation:** Required when activated  
**Message validation:** Required  
**Resource limits:** Required  
**Sensitive payload logging:** Prohibited  
**Unverified resource cleanup:** Prohibited  
**Automatic process termination:** Disabled  
**Automatic recovery:** Disabled  

*Changes to the IPC architecture, transport, message contract, permissions or lifecycle policy must be documented and reviewed.*

—

**End of MedOrbits Local Agent IPC Documentation**
