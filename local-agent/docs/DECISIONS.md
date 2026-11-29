
# MedOrbits Local Agent — Architecture Decision Records

**File:** `/local-agent/docs/DECISIONS.md`  
**Document Version:** `1.1.0`  
**Status:** Active Decision Register  
**Scope:** Local agent, repository automation, backup, validation, security, and API integration  
**Minimum Python Version:** `3.10`

—

## 1. Purpose

This document records the architectural and engineering decisions governing the MedOrbits Local Agent.

It establishes consistent rules for implementation, security, reliability, maintainability, and compatibility across local-agent modules.

Each decision includes its status, rationale, consequences, and implementation requirements.

**Important:** An accepted architectural decision is not evidence that the corresponding feature has been implemented. Implementation status must be supported by source-code inspection and appropriate verification.

## 2. Decision Status Definitions

| Status | Meaning |
|—|—|
| Proposed | Under consideration; not yet approved |
| Accepted | Approved architectural direction |
| Implemented | Verified in source code and applicable tests |
| Deprecated | No longer recommended |
| Superseded | Replaced by a later decision |
| Rejected | Reviewed and intentionally not adopted |

A decision may remain Accepted while implementation is incomplete.

Only mark a decision Implemented when its requirements have been verified.

## 3. Decision Index

| ID | Decision | Status |
|—|—|—|
| ADR-001 | Python for agent orchestration | Accepted |
| ADR-002 | Local-first execution | Accepted |
| ADR-003 | Repository-root confinement | Accepted |
| ADR-004 | Independent task execution and failure isolation | Accepted |
| ADR-005 | Explicit allowlists for executable actions | Accepted |
| ADR-006 | Timestamped, verifiable backups | Accepted |
| ADR-007 | Structured logs and audit events | Accepted |
| ADR-008 | Versioned API contracts | Accepted |
| ADR-009 | Configuration and secret management | Accepted |
| ADR-010 | Validation before file mutation | Accepted |
| ADR-011 | Controlled recovery and rollback | Accepted |
| ADR-012 | Automated testing and verification gates | Accepted |

These statuses describe approved design directions, not verified implementation.

—

## ADR-001 — Python for Agent Orchestration

**Status:** Accepted

### Context

The agent coordinates repository tools, inspects files, executes validators, manages task results, and supports automation across a mixed-language codebase.

### Decision

Use Python as the primary orchestration language.

Keep Bash scripts for focused operating-system tasks where they provide a practical interface, such as the existing backup manager.

### Alternatives considered

- Node.js for all orchestration.
- Bash for the complete automation layer.
- A mixed Python and Node.js architecture.

Python is selected for core orchestration because of its filesystem, validation, testing, and process-management capabilities.

### Consequences

- Shared Python utilities can coordinate independent operations.
- Type hints and structured exceptions should be used in core modules.
- Shell scripts remain separate, documented interfaces.
- Dependencies must be reviewed and maintained.
- The minimum supported Python version is 3.10.

### Implementation requirements

- Use `pathlib` for filesystem paths.
- Use `subprocess.run()` with argument arrays.
- Apply explicit subprocess timeouts.
- Avoid executing arbitrary code obtained from repository files.
- Keep dependency declarations synchronized between `requirements.txt` and `pyproject.toml`.

### Security implications

Python modules must not execute untrusted repository content or accept arbitrary commands from API clients.

### Acceptance criteria

- Python 3.10+ compatibility is declared.
- Core modules have appropriate tests.
- External process execution uses controlled arguments and timeouts.

—

## ADR-002 — Local-First Execution

**Status:** Accepted

### Context

Repository automation should work without requiring a continuously available external service.

### Decision

Run core agent functions locally. External integrations must be optional and explicitly configured.

### Consequences

- Core validation and file inspection should work offline when dependencies are installed.
- Network-dependent operations must report unavailable services clearly.
- Remote integrations must not silently replace local behavior.
- Public network exposure is not required for ordinary repository operations.

### Implementation requirements

- Set local-only binding as the default for local HTTP services.
- Apply bounded timeouts to external requests.
- Avoid automatic retries for non-idempotent operations unless an idempotency mechanism is provided.
- Keep offline-capable operations independent of remote service availability.

### Security implications

Remote access must require a separate review of authentication, authorization, transport security, and network exposure.

### Acceptance criteria

- Offline-compatible operations are documented.
- External calls have bounded timeouts.
- Network failures are reported without silently discarding unrelated task results.

—

## ADR-003 — Repository-Root Confinement

**Status:** Accepted

### Context

The agent may read or modify files, create artifacts, execute validators, and restore backups. Unrestricted filesystem access creates unnecessary risk.

### Decision

All routine repository operations must be confined to a trusted repository root unless an explicitly authorized operation permits a different location.

### Requirements

1. Resolve paths against a trusted root.
2. Reject absolute paths where repository-relative paths are required.
3. Reject path traversal outside the approved root.
4. Detect symbolic-link escapes.
5. Minimize time-of-check/time-of-use vulnerabilities.
6. Reject unsupported special files.
7. Apply file-size and directory-depth limits where appropriate.
8. Restrict backup and restore destinations.
9. Require explicit approval for operations outside the repository boundary.

### Consequences

Some legitimate operations outside the repository require separate configuration or approval.

This restriction is intentional.

### Security implications

Path validation must not rely solely on string-prefix comparisons.

Filesystem operations should revalidate paths immediately before sensitive operations. Where stronger protection is required, use directory-relative file operations and platform-supported protections against symlink traversal.

### Acceptance criteria

Tests cover:

- Parent-directory traversal.
- Absolute paths.
- Symbolic-link escapes.
- Symlink replacement races where practical.
- Nonexistent paths.
- Permission errors.
- Unsupported filesystem objects.

—

## ADR-004 — Independent Task Execution and Failure Isolation

**Status:** Accepted

### Context

A repository workflow may include multiple independent tasks. One recoverable failure should not automatically prevent unrelated eligible work from proceeding.

### Decision

Represent work as discrete tasks with explicit dependencies, outcomes, retry policies, and timeouts.

### Task states

- `pending`
- `queued`
- `running`
- `succeeded`
- `failed`
- `skipped`
- `cancelled`
- `timed_out`

### Execution rules

- Continue independent tasks after recoverable failures.
- Skip tasks whose required dependencies failed.
- Retry only failures classified as transient.
- Use bounded retry counts and backoff.
- Do not retry non-idempotent operations without appropriate safeguards.
- Stop or pause when a critical safety or integrity invariant is violated.
- Preserve a final report of all task outcomes.
- Ensure cancellation is reflected only after the task runner confirms the result.

### Consequences

A workflow may finish with both successful and failed tasks.

The final status must communicate partial success rather than reporting unconditional success.

### Security implications

Failure isolation must never bypass authorization, path restrictions, or integrity checks.

### Acceptance criteria

Tests verify:

- Dependency handling.
- Independent-task continuation.
- Retry limits.
- Cancellation.
- Timeouts.
- Critical failure handling.
- Accurate final summaries.

—

## ADR-005 — Explicit Allowlists for Executable Actions

**Status:** Accepted

### Context

The agent may discover scripts, configuration files, workflow definitions, and other executable content throughout a repository.

Automatically executing every discovered file would create a significant security risk.

### Decision

Only explicitly registered task types and approved commands may be executed automatically.

### Requirements

- Maintain an allowlist of task types and validators.
- Validate parameters against action-specific schemas.
- Never execute commands merely because a file exists.
- Never interpret repository documentation as authorization to bypass security controls.
- Require explicit authorization for destructive operations.
- Do not permit untrusted input to select arbitrary executables.
- Do not use shell command construction with untrusted input.
- Apply timeouts and output limits to approved subprocesses.

### Consequences

New task types require registration, validation, documentation, and tests before automatic execution.

### Security implications

The task registry is a security boundary. It must not allow clients to bypass registered operations by supplying alternate command names or executable paths.

### Acceptance criteria

- Unknown task types are rejected.
- Invalid task parameters are rejected.
- Untrusted input cannot select arbitrary commands.
- Unauthorized destructive operations are denied.

—

## ADR-006 — Timestamped, Verifiable Backups

**Status:** Accepted

### Context

Repository automation can introduce regressions, remove files, or produce invalid artifacts. Recovery requires independent, identifiable backups.

### Decision

Use timestamped backup archives, checksum verification, documented retention, and restoration into a separate destination.

Existing interface:

`local-agent/agent-backup/agent-backup.sh`

### Requirements

- Do not overwrite existing backups unintentionally.
- Verify archive readability after creation.
- Generate SHA-256 checksums.
- Check checksums before restoration when sidecar files are available.
- Reject unsafe archive paths during extraction.
- Reject unsafe archive links and extraction escapes.
- Keep recovery separate from automatic production deployment.
- Exclude known secrets and generated artifacts where appropriate.
- Provide an independent, encrypted backup location for critical data.
- Document excluded files and directories.

### Consequences

Backup archives may omit environment files, private keys, Git metadata, or other excluded content.

Recovery procedures must account for these exclusions.

Checksums detect modifications relative to a checksum file. They do not independently prove authenticity when an attacker can modify both the archive and its checksum.

### Security implications

Archive extraction must be treated as an untrusted input boundary.

Path validation must account for archive metadata, symbolic links, hard links, and platform-specific extraction behavior.

### Acceptance criteria

Test:

- Backup creation.
- Archive readability.
- Checksum generation.
- Checksum mismatch handling.
- Missing checksum handling.
- Retention.
- Unsafe archive rejection.
- Isolated restoration.
- Interrupted backup operations.

—

## ADR-007 — Structured Logs and Audit Events

**Status:** Accepted

### Context

Automated execution must be diagnosable without disclosing confidential information.

### Decision

Use consistent, structured log events for task lifecycle, validation results, subprocess failures, backup operations, and security-relevant actions.

### Recommended fields

- `timestamp`
- `level`
- `request_id`
- `task_id`
- `action`
- `duration_ms`
- `status`
- `error_code`

### Security requirements

- Never log access tokens, passwords, private keys, or complete environment dumps.
- Sanitize untrusted text to prevent log injection.
- Apply configurable retention.
- Restrict access to logs.
- Separate diagnostic logs from security audit records when required.
- Apply file-size and rotation limits.
- Avoid logging unnecessary personal information.

### Consequences

Operational events become easier to correlate, but logging must remain bounded to avoid unbounded disk consumption.

### Acceptance criteria

Tests verify:

- Secret redaction.
- Consistent event fields.
- Correct failure reporting.
- Log rotation or size limits.
- Safe handling of untrusted log values.

—

## ADR-008 — Versioned API Contracts

**Status:** Accepted

### Context

Local agent modules and external integrations need stable interfaces.

### Decision

Use explicit API versioning for any HTTP API exposed by the agent.

Documented initial prefix:

`/api/v1`

API specification:

`local-agent/docs/API.md`

### Requirements

- Validate request schemas.
- Use stable error codes and documented status codes.
- Enforce authentication and action-level authorization.
- Bind to localhost by default.
- Apply request-size limits and execution timeouts.
- Do not expose endpoints until their handlers and tests exist.
- Treat breaking changes as versioned migrations.
- Keep API documentation synchronized with registered routes.

### Consequences

API evolution requires compatibility review, tests, and synchronized documentation.

### Security implications

Authentication does not automatically grant permission to execute every operation.

Each endpoint must enforce its required authorization scope.

### Acceptance criteria

Contract tests cover:

- Valid requests.
- Invalid requests.
- Authentication.
- Authorization.
- Request-size limits.
- Error responses.
- Unknown endpoints.

—

## ADR-009 — Configuration and Secret Management

**Status:** Accepted

### Context

Repository tooling needs configurable paths, limits, service options, and external integrations without embedding credentials in source code.

### Decision

Use validated configuration with safe defaults.

Store non-secret example settings in version-controlled templates and load credentials through approved environment or secret-management mechanisms.

### Requirements

- Provide documented example configuration.
- Validate configuration types and allowed values.
- Fail closed when a required security setting is invalid.
- Never commit real credentials.
- Avoid logging configuration values that may contain secrets.
- Keep local development and production configuration separate.
- Restrict permissions on local secret files.
- Document required environment variables.

### Consequences

Incorrect configuration may prevent startup.

This is preferable to silently disabling security controls.

### Security implications

Secret values must not appear in error messages, generated reports, API responses, or debug output.

### Acceptance criteria

Tests cover:

- Missing required settings.
- Malformed configuration.
- Invalid paths.
- Invalid security settings.
- Secret redaction.
- Example configuration validity.

—

## ADR-010 — Validation Before File Mutation

**Status:** Accepted

### Context

Automated code generation and repair can affect many files, including configuration and production-facing source code.

### Decision

Validate intended changes and create recoverable checkpoints before applying significant mutations.

### Required workflow

1. Resolve the target repository.
2. Identify intended file changes.
3. Validate paths and permissions.
4. Check for conflicting modifications.
5. Preserve existing files where recovery is needed.
6. Write changes to temporary files where practical.
7. Validate syntax and applicable schemas.
8. Run relevant tests.
9. Apply changes only after required checks pass.
10. Report changed, created, skipped, and failed files.

### Consequences

Some operations require additional time and temporary storage.

This reduces the risk of leaving the repository partially modified.

### Security implications

A validation failure must not silently result in an overwrite.

The agent must not treat successful file creation as proof that the generated application is correct.

### Acceptance criteria

Tests verify:

- Invalid content does not silently replace valid files.
- Existing files are backed up when required.
- Partial failures are reported accurately.
- Temporary files are cleaned up safely.
- Conflicting modifications are not silently discarded.

—

## ADR-011 — Controlled Recovery and Rollback

**Status:** Accepted

### Context

Automatic rollback can itself cause data loss if it restores stale files over newer work.

### Decision

Rollback must be based on a known checkpoint, a clearly defined change set, and explicit authorization where the operation could overwrite user data.

### Requirements

- Identify the checkpoint and affected files.
- Preserve unrelated modifications.
- Never delete unknown files as part of generic cleanup.
- Do not restore stale configuration over newer configuration without review.
- Report incomplete rollback operations.
- Require explicit approval for high-impact recovery actions.
- Verify restored files after recovery.
- Preserve recovery logs.

### Consequences

Some recovery operations cannot be fully automatic.

The agent must prioritize data integrity over unconditional completion.

### Security implications

Restoration must not bypass repository-root restrictions or archive validation.

### Acceptance criteria

Recovery tests include:

- Conflicting changes.
- Missing backup files.
- Failed restoration.
- Interrupted operations.
- Partial rollback.
- Verification of restored content.

—

## ADR-012 — Automated Testing and Verification Gates

**Status:** Accepted

### Context

A repository may contain Python, JavaScript, HTML, CSS, JSON, shell scripts, and database schemas.

A single test cannot validate every artifact.

### Decision

Use layered verification appropriate to each file type and project component.

### Recommended verification layers

1. File and path checks.
2. Python syntax checks.
3. JavaScript syntax and lint checks.
4. HTML and CSS validation.
5. JSON and schema validation.
6. Shell syntax checks.
7. Unit tests.
8. Integration tests.
9. Dependency and security audits.
10. Deployment-specific health checks.

### Requirements

- Run checks applicable to changed files.
- Include relevant integration checks before deployment.
- Report skipped checks explicitly.
- Do not interpret a missing optional tool as successful validation.
- Preserve exit codes and diagnostic output.
- Avoid running destructive tests against production resources.
- Distinguish syntax validation from functional testing.
- Do not claim deployment readiness from static checks alone.

### Consequences

Validation effort increases, but regressions are more likely to be detected before release.

### Security implications

Verification tools must run within approved filesystem and process boundaries.

### Acceptance criteria

Verification scripts return nonzero status when required checks fail and produce a machine-readable summary where supported.

—

## 4. Cross-Cutting Rules

The following requirements apply to every local-agent module:

1. Security controls take precedence over automatic task completion.
2. Destructive operations require explicit authorization.
3. Eligible independent tasks may continue after recoverable failures.
4. Critical integrity failures must not be ignored.
5. Generated artifacts must have predictable locations.
6. Existing user data must not be silently overwritten.
7. Configuration, documentation, and tests must remain synchronized.
8. Implemented behavior must be distinguished from proposed behavior.
9. External network access must be explicit and bounded.
10. Recovery procedures must be documented and tested.
11. Secrets must never be included in ordinary logs.
12. Unknown task types and unsupported operations must fail safely.
13. Partial success must be reported accurately.
14. Security exceptions must be documented and approved.

—

## 5. Technology and Compatibility Baseline

| Component | Baseline |
|—|—|
| Python | `>=3.10` |
| Node.js | Follow the repository `package.json` engine requirement |
| npm | Follow the repository `package.json` engine requirement |
| Python packaging | `pyproject.toml` |
| Python dependencies | `requirements.txt` |
| HTTP API prefix | `/api/v1` |
| Default API binding | `127.0.0.1` |
| Backup checksum | SHA-256 |
| Configuration | Validated JSON and environment variables |

The actual package manifests remain authoritative for installed dependencies and runtime compatibility.

Do not introduce a conflicting runtime requirement in documentation.

—

## 6. How to Propose a New Decision

Use the following template:

```markdown
## ADR-NNN — Decision Title

**Status:** Proposed

### Context

Describe the problem and constraints.

### Decision

State the selected approach.

### Alternatives Considered

List viable alternatives and explain why they were not selected.

### Consequences

Describe benefits, costs, and operational risks.

### Security Implications

Describe trust boundaries and required safeguards.

### Validation

List tests and acceptance criteria.

### References

Link related implementation files and documentation.
```

Assign the next unused ADR number.

Do not reuse an existing number when superseding a decision. Record the relationship between the decisions.

—

## 7. Review and Maintenance

Review this register whenever a change affects:

- Execution permissions or trust boundaries.
- Repository path handling.
- Task scheduling or failure behavior.
- Backup and recovery.
- API compatibility.
- Secret management.
- Verification requirements.
- Deployment or network exposure.
- Runtime compatibility.
- Dependency management.

When a decision changes:

1. Update its status.
2. Add a new decision explaining the replacement.
3. Record the relationship between the decisions.
4. Update related implementation documentation.
5. Add or update verification tests.

Keep historical decisions available for auditability.

—

## 8. Implementation Tracking

The decision register documents the intended architecture.

Maintain a separate implementation record identifying:

- Decisions implemented in source code.
- Decisions partially implemented.
- Decisions awaiting implementation.
- Tests verifying each decision.
- Known deviations.
- Approved exceptions.
- Outstanding security risks.

Recommended tracking format:

| Decision | Implementation reference | Verification | Status |
|—|—|—|—|
| ADR-001 | Python project files | Runtime compatibility tests | Pending verification |
| ADR-002 | Local agent modules | Offline operation tests | Pending verification |
| ADR-003 | `agent.py` | Path security tests | Pending verification |
| ADR-004 | Task runner | Dependency and failure tests | Pending verification |
| ADR-005 | Task registry | Allowlist tests | Pending verification |
| ADR-006 | `agent-backup/agent-backup.sh` | Backup and restore tests | Pending verification |
| ADR-007 | Logging modules | Redaction tests | Pending verification |
| ADR-008 | `docs/API.md` and API handlers | Contract tests | Pending verification |
| ADR-009 | Configuration modules | Configuration security tests | Pending verification |
| ADR-010 | `agent.py` | File mutation tests | Pending verification |
| ADR-011 | Recovery modules | Rollback tests | Pending verification |
| ADR-012 | `FAST.sh` and test suite | Verification pipeline | Pending verification |

Do not mark a decision as Implemented until its behavior has been verified.

—

## 9. Related Documentation

| Document | Purpose |
|—|—|
| `local-agent/agent.py` | Repository utility and file generation |
| `local-agent/API_agent.py` | Outbound MedOrbits API client |
| `local-agent/docs/API.md` | Local API contract |
| `local-agent/agent-backup/README.md` | Backup module overview |
| `local-agent/agent-backup/agent-backup.md` | Detailed backup documentation |
| `local-agent/agent-backup/agent-backup.sh` | Backup implementation |
| `local-agent/requirements.txt` | Python dependencies |
| `local-agent/pyproject.toml` | Python project configuration |
| `local-agent/FAST.sh` | Repository verification helper |

—

**Document Owner:** MedOrbits Local Agent  
**Document Version:** `1.1.0`  
**Review Cadence:** At each significant architectural change  
**Decision Register Status:** Active  
**Implementation Status:** Requires individual verification
