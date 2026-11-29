
# MedOrbits Local Agent — API Documentation

**File:** `/local-agent/docs/API.md`  
**API Specification Version:** `1.0.0`  
**Local Agent Engine:** `1.2.0`  
**Backup Manager:** `1.1.0`  
**Runtime:** Python 3.10+  
**Transport:** HTTP/JSON (proposed)  
**Default Bind Address:** `127.0.0.1:8765`  
**API Prefix:** `/api/v1`  
**Status:** Proposed API contract — implementation required

—

## 1. Overview

The MedOrbits Local Agent API defines a controlled interface for local repository inspection, validation, file operations, backup management, and task execution.

The API is designed to connect the existing Python-based local agent utilities with a future authenticated HTTP service.

The architecture separates:

- API transport and request handling.
- Authentication and authorization.
- Repository inspection and validation.
- File-generation operations.
- Backup and recovery services.
- Task execution and monitoring.
- Logging and audit records.

**Implementation status:** The existing `agent.py` is a command-line utility. It does not currently expose the HTTP endpoints described in this document. These endpoints are proposed contracts and must not be advertised as operational until implemented and tested.

—

## 2. Current Implementation and Planned API

The following distinction is important.

| Component | Current status | Responsibility |
|—|—|—|
| `agent.py` | CLI implementation | Repository inspection, validation, inventory and specification-based file generation |
| `API_agent.py` | Python API client | Outbound communication with the MedOrbits backend |
| `agent-backup.sh` | Bash implementation | Backup, listing, verification, retention and restoration |
| `server.js` | Local HTTP server | Existing Node.js local-agent interface, subject to actual route implementation |
| Python HTTP API | Proposed | Unified authenticated API |
| Task registry | Proposed | Allowlisted task dispatch and execution |
| API authentication | Proposed for Python API | Request authentication and action-level authorization |

The outbound API client and inbound local HTTP API are different components:

- `API_agent.py` sends requests to the MedOrbits backend.
- The proposed Python HTTP API receives requests from authorized local clients.

Do not confuse these two interfaces.

—

## 3. Directory Structure

Proposed structure:

```text
local-agent/
│
├── agent.py
├── API_agent.py
├── server.js
│
├── api/
│   ├── __init__.py
│   ├── app.py
│   ├── routes.py
│   ├── schemas.py
│   ├── errors.py
│   └── authentication.py
│
├── core/
│   ├── __init__.py
│   ├── agent.py
│   ├── task_runner.py
│   ├── permissions.py
│   └── registry.py
│
├── services/
│   ├── __init__.py
│   ├── repository.py
│   ├── backup.py
│   ├── validation.py
│   └── file_service.py
│
├── agent-backup/
│   ├── README.md
│   ├── agent-backup.md
│   └── agent-backup.sh
│
├── docs/
│   └── API.md
│
├── tests/
│   ├── test_api.py
│   ├── test_authentication.py
│   ├── test_permissions.py
│   ├── test_repository.py
│   ├── test_backup.py
│   └── test_validation.py
│
└── config/
    └── agent.example.json
```

This is a proposed structure. Do not overwrite existing files or create duplicate modules without reviewing the current repository.

—

## 4. Design Principles

### 4.1 Local-first

Repository operations should execute locally whenever possible.

### 4.2 Modular

Separate HTTP handlers, task execution, validation, repository access, and backup operations.

### 4.3 Safe by default

- Reject path traversal.
- Reject unauthorized operations.
- Validate all incoming parameters.
- Avoid destructive actions without explicit authorization.
- Do not trust repository content as executable instructions.

### 4.4 Auditable

Record operation identifiers, timestamps, execution status, and relevant error codes.

### 4.5 Recoverable

Use the existing backup manager for approved backup and restoration operations.

### 4.6 Least privilege

Give each component access only to the files, commands, and operations it requires.

### 4.7 Fail independently

Recoverable failures in optional tasks should not unnecessarily prevent independent tasks from running.

Critical security and integrity failures must stop the affected operation.

—

## 5. API Base and Transport

Recommended default configuration:

| Setting | Value |
|—|—|
| Base URL | `http://127.0.0.1:8765/api/v1` |
| Bind address | `127.0.0.1` |
| Port | `8765` |
| API prefix | `/api/v1` |
| Content type | `application/json` |
| Character encoding | UTF-8 |
| Authentication | High-entropy bearer token |
| Default exposure | Localhost only |
| Request timeout | 30 seconds |
| Maximum request body | 1 MB |

These values are configuration defaults, not confirmation that a server is running.

The local API must not bind to `0.0.0.0` by default.

Remote access requires a separately reviewed authentication, authorization, TLS, network exposure, and rate-limiting configuration.

—

## 6. Authentication and Authorization

### 6.1 Authentication header

Authenticated requests should use:

```http
Authorization: Bearer YOUR_LOCAL_AGENT_TOKEN
Content-Type: application/json
Accept: application/json
```

Never place tokens in:

- Source code.
- Public configuration files.
- URL query parameters.
- Git repositories.
- Error messages.
- Application logs.

### 6.2 Token configuration

Example environment variables:

```dotenv
LOCAL_AGENT_HOST=127.0.0.1
LOCAL_AGENT_PORT=8765
LOCAL_AGENT_API_TOKEN=
LOCAL_AGENT_REQUIRE_AUTH=true
LOCAL_AGENT_MAX_REQUEST_BYTES=1048576
LOCAL_AGENT_REQUEST_TIMEOUT=30
```

The token must be generated securely and supplied through a protected environment or secrets mechanism.

Do not generate a production token from a predictable default value.

### 6.3 Authorization

Authentication alone does not authorize every operation.

Suggested permissions:

| Permission | Operations |
|—|—|
| `agent.read` | Health, status and inventory |
| `repository.read` | Repository metadata and file inspection |
| `repository.validate` | Approved validation operations |
| `repository.write` | Explicit file-generation operations |
| `backup.read` | List and verify backups |
| `backup.create` | Create approved backups |
| `backup.restore` | Restore approved archives |
| `tasks.execute` | Submit allowlisted tasks |
| `tasks.cancel` | Cancel eligible running tasks |

Sensitive operations should require explicit authorization.

—

## 7. Common Request and Response Format

### 7.1 Request

```json
{
  “request_id”: “req-001”,
  “action”: “repository.status”,
  “parameters”: {}
}
```

Fields:

| Field | Type | Required | Description |
|—|—|—|—|
| `request_id` | String | Recommended | Client-generated correlation identifier |
| `action` | String | Yes | Registered operation identifier |
| `parameters` | Object | Yes | Action-specific parameters |

The server must validate the request before dispatching an operation.

### 7.2 Successful response

```json
{
  “ok”: true,
  “request_id”: “req-001”,
  “data”: {},
  “error”: null
}
```

### 7.3 Error response

```json
{
  “ok”: false,
  “request_id”: “req-001”,
  “data”: null,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “The supplied parameters are invalid.”
  }
}
```

### 7.4 Response requirements

- Use a consistent JSON structure.
- Never expose stack traces to clients.
- Never expose API tokens or environment secrets.
- Include a correlation identifier when available.
- Return an appropriate HTTP status code.
- Do not return success before an operation has actually succeeded.

—

## 8. Endpoint Specification

All endpoints in this section are proposed. Their existence must be confirmed against the actual HTTP server and its route handlers.

### 8.1 Health Check

`GET /api/v1/health`

Purpose: Confirm that the local API process is responsive.

Example response:

```json
{
  “ok”: true,
  “request_id”: null,
  “data”: {
    “status”: “healthy”,
    “service”: “medorbits-local-agent”
  },
  “error”: null
}
```

Requirements:

- No filesystem listing.
- No secret configuration disclosure.
- No unnecessary repository scanning.
- No automatic task execution.

### 8.2 Agent Status

`GET /api/v1/agent/status`

Purpose: Retrieve the local agent’s operational status.

Suggested response:

```json
{
  “ok”: true,
  “request_id”: null,
  “data”: {
    “status”: “running”,
    “version”: “1.2.0”,
    “active_tasks”: 0,
    “uptime_seconds”: null
  },
  “error”: null
}
```

Return only values supported by the actual runtime.

### 8.3 Repository Status

`GET /api/v1/repository/status`

Purpose: Inspect basic repository metadata.

Suggested response:

```json
{
  “ok”: true,
  “request_id”: null,
  “data”: {
    “repository_detected”: true,
    “git_available”: null,
    “working_tree”: “unknown”
  },
  “error”: null
}
```

Do not infer Git status from the existence of a `.git` directory.

### 8.4 Repository Inventory

`GET /api/v1/repository/inventory`

Purpose: List approved repository-relative file paths.

Requirements:

- Use the configured repository root.
- Exclude dependency and generated directories.
- Skip symbolic links.
- Enforce an inventory limit.
- Do not allow arbitrary filesystem enumeration.

The existing `agent.py inventory` command can serve as the initial implementation reference.

### 8.5 Repository Validation

`POST /api/v1/repository/validate`

Purpose: Execute registered repository validation checks.

Example request:

```json
{
  “checks”: [
    “python.syntax”,
    “json.syntax”,
    “html.references”
  ],
  “continue_on_error”: true
}
```

Allowed check identifiers must be registered explicitly.

Suggested checks:

| Identifier | Purpose |
|—|—|
| `python.syntax` | Validate Python syntax |
| `json.syntax` | Validate JSON files |
| `html.references` | Inspect local HTML references |
| `javascript.syntax` | Validate JavaScript syntax using an approved parser or tool |
| `repository.security` | Run an approved security inspection |

The existing `agent.py validate` command currently checks Python syntax, JSON syntax, and HTML references.

It does not implement every proposed check above.

Example response:

```json
{
  “ok”: true,
  “request_id”: “req-002”,
  “data”: {
    “status”: “completed”,
    “checks”: [],
    “passed”: 0,
    “failed”: 0,
    “skipped”: 0
  },
  “error”: null
}
```

Return actual check results. The empty array is illustrative only.

### 8.6 Task Submission

`POST /api/v1/tasks`

Purpose: Submit an approved operation to the task registry.

Example request:

```json
{
  “task_type”: “repository.validate”,
  “parameters”: {
    “checks”: [
      “python.syntax”,
      “json.syntax”
    ]
  }
}
```

Example response:

```json
{
  “ok”: true,
  “request_id”: “req-003”,
  “data”: {
    “task_id”: “generated-task-id”,
    “status”: “queued”
  },
  “error”: null
}
```

Requirements:

- Generate task IDs on the server.
- Allowlist task types.
- Validate task-specific parameters.
- Apply timeouts and resource limits.
- Record task execution status.
- Limit concurrent tasks.
- Prevent unauthorized task cancellation.
- Never execute arbitrary commands supplied by clients.

### 8.7 Task Status

`GET /api/v1/tasks/{task_id}`

Purpose: Retrieve a task’s execution status.

Allowed statuses:

- `queued`
- `running`
- `succeeded`
- `failed`
- `cancelled`
- `timed_out`

Return `404` for unknown task identifiers.

Do not disclose another client’s task information without authorization.

### 8.8 Task Cancellation

`POST /api/v1/tasks/{task_id}/cancel`

Purpose: Request cancellation of an eligible running task.

Requirements:

- Validate the task identifier.
- Confirm the task is cancellable.
- Record cancellation status.
- Do not claim cancellation until the task runner confirms the result.

### 8.9 Backup Creation

`POST /api/v1/backups`

Purpose: Create a backup through the approved backup service.

Example request:

```json
{
  “scope”: “local-agent”
}
```

Supported scopes:

- `local-agent`
- `repository`

The backup service may use:

```text
local-agent/agent-backup/agent-backup.sh
```

Corresponding commands:

```bash
./local-agent/agent-backup/agent-backup.sh backup
```

```bash
./local-agent/agent-backup/agent-backup.sh backup —full
```

Requirements:

1. Resolve the repository root from trusted configuration.
2. Validate the requested backup scope.
3. Use a fixed script path.
4. Do not accept arbitrary executable paths.
5. Enforce operation timeouts.
6. Prevent concurrent backup conflicts.
7. Capture the process exit code.
8. Confirm the archive exists.
9. Confirm its checksum file exists.
10. Verify the archive before reporting success.

Example response:

```json
{
  “ok”: true,
  “request_id”: “req-004”,
  “data”: {
    “status”: “completed”,
    “archive”: “medorbits-local-agent-20261129-020000.tar.gz”,
    “verified”: true
  },
  “error”: null
}
```

Only return this successful response after verification has actually completed.

### 8.10 Backup Listing

`GET /api/v1/backups`

Purpose: List recognized backup archives in the configured backup directory.

Suggested fields:

- Archive filename.
- File size.
- Modification timestamp.
- Checksum availability.
- Verification status, if verified.

Do not accept arbitrary directory paths from clients.

### 8.11 Backup Verification

`POST /api/v1/backups/verify`

Purpose: Verify one approved archive or all recognized archives.

Example request:

```json
{
  “scope”: “all”
}
```

Supported scopes:

- `all`
- `local-agent`
- `repository`

Requirements:

- Verify checksum sidecars where available.
- Test archive readability.
- Return individual verification results.
- Distinguish missing checksums from failed checksums.
- Do not claim authenticity based on SHA-256 alone.

### 8.12 Backup Restoration

`POST /api/v1/backups/restore`

Purpose: Restore an approved backup into a separate destination.

Example request:

```json
{
  “archive”: “medorbits-local-agent-20261129-020000.tar.gz”
}
```

Requirements:

1. Accept only a filename from the configured backup directory.
2. Reject absolute paths and path traversal.
3. Reject symbolic-link escapes.
4. Verify checksum where available.
5. Validate archive readability.
6. Extract into a newly created directory.
7. Never overwrite the active repository.
8. Record the restoration destination.
9. Require the `backup.restore` permission.

The API must not accept an arbitrary extraction directory from an untrusted client.

### 8.13 File Inspection

`POST /api/v1/files/inspect`

Purpose: Inspect metadata for an approved repository file.

Example request:

```json
{
  “path”: “local-agent/docs/API.md”
}
```

Requirements:

- Resolve paths against the configured root.
- Reject absolute paths.
- Reject `..` traversal.
- Reject symlink escapes.
- Reject device files, sockets, and unsupported file types.
- Enforce file-size limits.
- Do not execute or interpret file contents as trusted instructions.

### 8.14 File Generation

`POST /api/v1/files/generate`

Purpose: Generate files from a validated JSON specification.

Example request:

```json
{
  “spec”: {
    “files”: [
      {
        “path”: “generated/README.md”,
        “kind”: “markdown”
      }
    ]
  },
  “apply”: false,
  “force”: false
}
```

Requirements:

- Validate the complete specification before writing.
- Enforce the existing file and specification limits.
- Reject sensitive paths.
- Reject traversal and symlink paths.
- Skip existing files unless explicitly authorized to replace them.
- Back up existing files before replacement.
- Use atomic writes.
- Report partial success accurately.

The API should use the existing `agent.py` generation logic through a controlled Python service rather than duplicating its file-generation implementation.

Do not accept arbitrary Python source code or shell commands as a generation specification.

—

## 9. HTTP Status Codes

| Status | Meaning |
|—|—|
| `200` | Request completed successfully |
| `202` | Task accepted for asynchronous execution |
| `400` | Malformed request |
| `401` | Authentication required or invalid |
| `403` | Operation not permitted |
| `404` | Resource not found |
| `409` | Conflicting operation |
| `413` | Request body too large |
| `422` | Valid JSON but invalid parameters |
| `429` | Rate limit exceeded |
| `500` | Unexpected internal error |
| `503` | Service temporarily unavailable |

Use HTTP status codes consistently.

Do not return `200` for failed operations.

—

## 10. Error Codes

| Code | Meaning |
|—|—|
| `VALIDATION_ERROR` | Invalid request or parameters |
| `AUTHENTICATION_REQUIRED` | Missing or invalid credentials |
| `PERMISSION_DENIED` | Action not authorized |
| `RESOURCE_NOT_FOUND` | Requested resource does not exist |
| `PATH_NOT_ALLOWED` | Path is outside the permitted scope |
| `TASK_NOT_FOUND` | Task identifier is unknown |
| `TASK_TIMEOUT` | Task exceeded its execution limit |
| `TASK_FAILED` | Task execution failed |
| `BACKUP_FAILED` | Backup operation failed |
| `VERIFICATION_FAILED` | Integrity verification failed |
| `RESTORE_FAILED` | Restore operation failed |
| `CONFLICT` | Operation conflicts with an existing task |
| `RATE_LIMITED` | Request rate exceeded |
| `INTERNAL_ERROR` | Unexpected internal failure |

Return stable error codes separately from human-readable messages.

—

## 11. Process Execution Policy

If an API operation needs to invoke an external process:

- Use subprocess argument arrays.
- Do not use `shell=True`.
- Use a fixed executable and fixed script path.
- Validate every argument.
- Apply execution timeouts.
- Restrict the child process environment.
- Limit captured output.
- Check the exit status.
- Never interpret repository files as executable instructions.

Example of the intended execution pattern:

```python
import subprocess
from pathlib import Path

script = Path(“/trusted/repository/local-agent/agent-backup/agent-backup.sh”)

result = subprocess.run(
    [“/bin/bash”, str(script), “backup”],
    cwd=“/trusted/repository”,
    shell=False,
    capture_output=True,
    text=True,
    timeout=300,
    check=False,
)

if result.returncode != 0:
    raise RuntimeError(“Backup operation failed.”)
```

This is an illustrative pattern. The actual service must derive trusted paths from configuration, validate them, restrict the environment, and capture output safely.

Do not copy the placeholder repository path into production.

—

## 12. Audit Logging

Record:

- Request identifier.
- Timestamp.
- Action identifier.
- Task identifier, where applicable.
- Operation outcome.
- Execution duration.
- Safe error code.
- Authenticated client identity, if supported.

Do not record:

- Bearer tokens.
- Passwords.
- Full environment dumps.
- Private keys.
- Unnecessary personal data.
- Sensitive request payloads.

Logs should have size limits, retention controls, and restricted filesystem permissions.

—

## 13. Configuration Example

Proposed file:

`local-agent/config/agent.example.json`

```json
{
  “service”: {
    “name”: “medorbits-local-agent”,
    “version”: “1.0.0”,
    “host”: “127.0.0.1”,
    “port”: 8765,
    “api_prefix”: “/api/v1”
  },
  “repository”: {
    “root”: “.”,
    “allow_external_paths”: false
  },
  “tasks”: {
    “max_concurrent”: 2,
    “default_timeout_seconds”: 300,
    “continue_on_recoverable_error”: true
  },
  “security”: {
    “require_authentication”: true,
    “allow_arbitrary_commands”: false,
    “allow_remote_access”: false
  },
  “logging”: {
    “level”: “INFO”,
    “redact_secrets”: true
  }
}
```

This is an example configuration, not an active runtime configuration.

Do not place actual credentials in this file.

The application must validate configuration values before starting.

—

## 14. Testing Requirements

Minimum test coverage:

### API tests

- Valid and invalid request schemas.
- Missing and malformed authorization headers.
- Unauthorized operations.
- Request-size limits.
- Consistent error responses.
- Unknown routes and task identifiers.

### Filesystem tests

- Absolute path rejection.
- Parent traversal rejection.
- Symlink escape rejection.
- Non-regular file rejection.
- File-size restrictions.
- Atomic file generation.
- Backup-before-replacement behavior.

### Task tests

- Unknown task type.
- Invalid task parameters.
- Execution timeout.
- Process failure.
- Cancellation behavior.
- Concurrency limits.

### Backup tests

- Successful archive creation.
- Checksum generation.
- Missing checksum handling.
- Checksum mismatch handling.
- Corrupted archive handling.
- Unsafe archive path rejection.
- Separate-directory restoration.
- Concurrent backup prevention.

### Security tests

- Token redaction.
- No arbitrary command execution.
- No arbitrary filesystem access.
- No unauthenticated destructive operations.
- No public network binding by default.

Use isolated temporary directories and test fixtures.

Do not run destructive tests against a production repository.

—

## 15. Implementation Roadmap

### Phase 1 — Foundation

- [ ] Establish API application.
- [ ] Implement request and response schemas.
- [ ] Implement authentication.
- [ ] Implement authorization.
- [ ] Configure localhost-only binding.
- [ ] Implement centralized error handling.

### Phase 2 — Existing utility integration

- [ ] Connect repository status.
- [ ] Connect repository inventory.
- [ ] Connect Python syntax validation.
- [ ] Connect JSON validation.
- [ ] Connect HTML reference validation.
- [ ] Connect approved file generation.

### Phase 3 — Backup integration

- [ ] Integrate `agent-backup.sh`.
- [ ] Implement backup listing.
- [ ] Implement checksum verification.
- [ ] Implement safe restoration.
- [ ] Add concurrency controls.

### Phase 4 — Task management

- [ ] Implement task registry.
- [ ] Implement task submission.
- [ ] Implement task status.
- [ ] Implement cancellation.
- [ ] Add execution timeouts.
- [ ] Add bounded output capture.

### Phase 5 — Testing and release

- [ ] Add unit tests.
- [ ] Add integration tests.
- [ ] Add security tests.
- [ ] Validate documentation against actual routes.
- [ ] Confirm all permissions.
- [ ] Perform test restoration.
- [ ] Document deployment and recovery procedures.

—

## 16. Compatibility Policy

The API uses `/api/v1` as its versioned contract.

Backward-compatible additions may be made without changing the API prefix.

Breaking changes require an explicit versioning review.

Examples of breaking changes:

- Removing existing response fields.
- Renaming existing endpoints.
- Changing required request parameters.
- Changing existing response semantics.
- Removing previously supported operations.

The API specification version is independent of the local-agent engine version.

—

## 17. Related Documentation

| Document | Purpose |
|—|—|
| `local-agent/agent.py` | Repository utility and file generation |
| `local-agent/API_agent.py` | Outbound MedOrbits API client |
| `local-agent/agent-backup/README.md` | Backup module overview |
| `local-agent/agent-backup/agent-backup.md` | Detailed backup documentation |
| `local-agent/agent-backup/agent-backup.sh` | Backup implementation |
| `local-agent/requirements.txt` | Python dependencies |
| `local-agent/pyproject.toml` | Python project configuration |

—

## 18. Release Checklist

- [ ] API server implemented.
- [ ] Routes registered.
- [ ] Request schemas implemented.
- [ ] Response schemas implemented.
- [ ] Authentication enabled.
- [ ] Authorization enforced.
- [ ] Localhost-only binding confirmed.
- [ ] Repository boundaries enforced.
- [ ] Task registry implemented.
- [ ] Backup service integrated.
- [ ] Archive verification integrated.
- [ ] Restoration tested separately.
- [ ] Audit logging implemented.
- [ ] Secrets redacted.
- [ ] API tests passing.
- [ ] Security tests passing.
- [ ] Documentation synchronized with actual implementation.

—

**Document owner:** MedOrbits Local Agent  
**API specification:** `1.0.0`  
**Implementation status:** Proposed contract  
**Production status:** Not yet verified

**Release condition:** An endpoint may be marked implemented only after its route, handler, authorization rules, validation, and corresponding tests exist and pass.
