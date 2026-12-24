# MedOrbits Local Agent — Configuration Management

**Document Version:** 3.1.0  
**Agent Version:** 3.1.0  
**Configuration Directory:** `config/local_agent/`  
**Runtime Directory:** `.medorbits-local-agent/`  
**Classification:** Internal  
**Owner:** MedOrbits Global  
**Maintained By:** MedOrbits Engineering  
**Status:** Proposed — Pending Review

—

## 1. Purpose

The `config/local_agent/` directory contains the authoritative configuration files and JSON Schema definitions for the MedOrbits Local Agent.

It establishes centralized configuration management for:

- Agent identity and general behavior.
- Logging and event recording.
- Security and access control.
- Runtime lifecycle and process management.
- Repository and filesystem path management.
- Data retention and lifecycle policies.
- External integration controls.

Every configuration instance must have a corresponding JSON Schema and must be validated before the configuration is accepted by the runtime.

This directory contains configuration source files only. Runtime-generated files, logs, reports, temporary data, backups and state must be stored separately.

## 2. Directory Structure

```text
config/
└── local_agent/
    ├── README.md
    ├── index.config.js
    │
    ├── agent.config.json
    ├── agent.config.schema.json
    │
    ├── logging.config.json
    ├── logging.config.schema.json
    │
    ├── security.config.json
    ├── security.config.schema.json
    │
    ├── runtime.config.json
    ├── runtime.config.schema.json
    │
    ├── paths.config.json
    ├── paths.config.schema.json
    │
    ├── retention.config.json
    ├── retention.config.schema.json
    │
    ├── integrations.config.json
    └── integrations.config.schema.json
```

The configuration directory is a source-controlled configuration boundary.

The runtime must not use it as a writable storage location.

## 3. Configuration File Registry

| Configuration | Schema | Responsibility |
|—|—|—|
| `agent.config.json` | `agent.config.schema.json` | Main agent identity, application settings and feature controls |
| `logging.config.json` | `logging.config.schema.json` | Logging, event streams, rotation, redaction and audit recording |
| `security.config.json` | `security.config.schema.json` | Authentication, authorization, access control and security policies |
| `runtime.config.json` | `runtime.config.schema.json` | Runtime lifecycle, process control, execution and health |
| `paths.config.json` | `paths.config.schema.json` | Repository boundaries, filesystem paths and directory permissions |
| `retention.config.json` | `retention.config.schema.json` | Retention periods, archival, deletion approval and legal holds |
| `integrations.config.json` | `integrations.config.schema.json` | Database, API, authentication, storage and external service integrations |

`index.config.js` is the configuration loading and validation entry point.

It is not a substitute for any individual configuration instance or schema.

## 4. Configuration Ownership and Responsibilities

### 4.1 Agent configuration

`agent.config.json` is the primary configuration for the Local Agent.

It defines:

- Application identity and version.
- Repository scope.
- Main agent behavior.
- Feature availability.
- Logging and reporting references.
- Runtime and state references.
- Security requirements.
- Integration and Python isolation settings.

Other configuration files must remain consistent with its application identity and repository boundaries.

### 4.2 Logging configuration

`logging.config.json` controls the shared logging system.

It defines:

- Log formats and severity levels.
- Console and file output.
- Event stream definitions.
- Log rotation and archival.
- Redaction and sensitive-data protection.
- Audit logging requirements.
- Logging failure behavior.
- Monitoring and shutdown flushing.

All Local Agent components must use the shared logging configuration rather than introducing uncontrolled independent log destinations.

### 4.3 Security configuration

`security.config.json` defines the central security policy.

It controls:

- Agent, process and actor identity.
- Authentication and authorization.
- Resource-level access permissions.
- Repository and filesystem isolation.
- Process and execution restrictions.
- Network access restrictions.
- Secret management.
- Data protection.
- Audit and integrity requirements.
- Security monitoring and incident handling.

The default authorization model is deny.

Unknown, unregistered, unauthorized or unverified operations must be rejected.

Security policy cannot be bypassed through another configuration file.

### 4.4 Runtime configuration

`runtime.config.json` defines the runtime lifecycle and operational limits.

It controls:

- Startup and shutdown.
- Process identity and instance locking.
- Registered operation execution.
- CPU, memory, disk and file descriptor limits.
- Concurrency and operation queues.
- Persistent runtime state.
- Health checks and watchdog monitoring.
- Recovery authorization.
- Environment compatibility.

A configuration flag declaring a resource limit does not itself enforce that limit. Runtime implementation must provide actual enforcement.

### 4.5 Paths configuration

`paths.config.json` defines the permitted repository and filesystem boundaries.

It controls:

- Repository root resolution.
- Configuration file locations.
- Runtime storage directories.
- Canonical path validation.
- Symlink and traversal rejection.
- File ownership verification.
- Directory creation.
- Filesystem permissions.
- Temporary storage cleanup.
- Backup and restore path validation.

All filesystem operations must be checked against the configured repository and runtime boundaries.

### 4.6 Retention configuration

`retention.config.json` defines the lifecycle policies for retained data.

It controls:

- Retention periods.
- Archive eligibility.
- Deletion authorization.
- Legal holds.
- Data integrity checks.
- Ownership verification.
- Dry-run execution.
- Retention policy approval.
- Lifecycle event recording.

Retention periods are proposed policy values, not proof of statutory or contractual compliance.

Automatic deletion and purge must remain disabled unless separately reviewed, approved and implemented.

### 4.7 Integrations configuration

`integrations.config.json` defines permitted external integration capabilities.

It controls:

- Database connectivity.
- API integrations.
- Authentication providers.
- Storage providers.
- Notifications.
- Monitoring services.
- Secret providers.
- Connection lifecycle.
- Integration health verification.
- PostgreSQL integration proposals.

Integrations are disabled by default.

No external connection, automatic discovery, remote extension or unregistered integration is permitted without explicit authorization and implementation.

## 5. Configuration Loading and Validation

The configuration loader must operate through:

`config/local_agent/index.config.js`

The loader is responsible for:

1. Resolving the repository root.
2. Resolving the configuration directory.
3. Loading the registered configuration files.
4. Rejecting external and traversal paths.
5. Verifying file types and ownership.
6. Loading the corresponding schemas.
7. Validating each configuration independently.
8. Checking schema and configuration version alignment.
9. Checking application identity.
10. Checking cross-configuration path references.
11. Enforcing security and Python project boundaries.
12. Rejecting invalid or unverified configuration.
13. Producing an immutable validated configuration result.

A configuration must not be used before its validation succeeds.

### 5.1 Schema validation standard

All JSON configuration schemas must use:

**JSON Schema Draft 2020-12**

The recommended validation implementation is:

- Ajv 8 with the Draft 2020-12 implementation.
- `ajv-formats` for applicable format assertions.
- Strict schema compilation.
- Rejection of unknown properties.
- Validation of required properties.
- Type and enum validation.
- Version and identity checks.
- Explicit handling of schema compilation errors.

Schema validation and runtime security enforcement are separate responsibilities.

A valid JSON document is not automatically an approved or secure runtime configuration.

### 5.2 Validation failure behavior

The loader must fail closed when:

- A required configuration file is missing.
- A schema file is missing.
- JSON parsing fails.
- Schema compilation fails.
- Configuration validation fails.
- Schema and configuration versions conflict.
- Application identity is invalid.
- A required path is outside the repository boundary.
- A symlink or ownership violation is detected.
- A required security configuration cannot be verified.
- A configuration dependency is unresolved.

The loader must not silently substitute defaults for invalid security-critical settings.

## 6. Configuration Loading Order

The recommended loading sequence is:

| Order | Configuration | Purpose |
|—:|—|—|
| 1 | `agent.config.json` | Establish agent identity and base settings |
| 2 | `paths.config.json` | Establish and verify repository boundaries |
| 3 | `security.config.json` | Establish security policy and access controls |
| 4 | `logging.config.json` | Initialize shared logging and audit facilities |
| 5 | `runtime.config.json` | Initialize runtime lifecycle and process controls |
| 6 | `retention.config.json` | Load data lifecycle and retention policies |
| 7 | `integrations.config.json` | Load integration definitions without activating disabled integrations |

The loader must validate each configuration against its own schema before accepting it.

This sequence is a dependency order, not permission to execute operations during configuration loading.

## 7. Version Management

All configuration instances and schemas currently target:

`3.1.0`

Each configuration must maintain matching values for:

- `schema_version`
- `config_version`

Each schema must declare the same supported version.

The application identity and version must also remain aligned with the agent’s approved release metadata.

### 7.1 Version change requirements

A configuration version change requires:

1. Review of the proposed configuration changes.
2. Corresponding schema changes.
3. Cross-configuration compatibility review.
4. Migration requirements, if applicable.
5. Validation against representative configuration instances.
6. Review of security implications.
7. Approval and documented change history.

Do not change only the version string while leaving incompatible properties or schemas unchanged.

## 8. Runtime Storage Separation

Configuration files must remain separate from runtime-generated data.

The canonical runtime storage root is:

`.medorbits-local-agent/`

Expected runtime storage areas include:

| Directory | Purpose |
|—|—|
| `.medorbits-local-agent/backups/` | Verified backups |
| `.medorbits-local-agent/cache/` | Re-creatable cache data |
| `.medorbits-local-agent/logs/` | Runtime logs |
| `.medorbits-local-agent/logs/archive/` | Archived logs |
| `.medorbits-local-agent/reports/` | Generated reports |
| `.medorbits-local-agent/reports/history/` | Report history |
| `.medorbits-local-agent/runtime/` | Runtime process and lock data |
| `.medorbits-local-agent/state/` | Persistent runtime state |
| `.medorbits-local-agent/temp/` | Temporary runtime files |

Runtime components must not write logs, reports, temporary files or mutable state into `config/local_agent/`.

Runtime directories must be ownership-verified before use.

## 9. Python Project Isolation

The Python project is independently managed.

Its canonical root is:

`python/`

Its scripts directory is:

`python/scripts/`

The Local Agent configuration must not be interpreted as permission to:

- Read Python project files.
- Modify Python project files.
- Discover Python scripts.
- Execute Python scripts.
- Create Python processes.
- Control Python project configuration.
- Share runtime state or logging.
- Override independent Python security controls.

Any future integration must undergo a separate authorization and security review.

## 10. Cross-Configuration Consistency

The following relationships must be maintained:

| Source | Related configuration | Required consistency |
|—|—|—|
| Agent | All configuration files | Application identity and version |
| Paths | All configuration files | Repository and runtime boundaries |
| Security | Runtime | Execution authorization and process restrictions |
| Security | Logging | Audit and sensitive-data redaction |
| Security | Integrations | Registration, authorization and network restrictions |
| Runtime | Logging | Shared logging configuration |
| Runtime | Retention | Shared retention policy |
| Runtime | Integrations | Integration activation and health requirements |
| Retention | Logging | Retention event recording |
| Integrations | Security | Explicit authorization and approved destinations |

Cross-configuration consistency must be checked by application-level validation in addition to individual JSON Schema validation.

## 11. Security Requirements

The configuration manager must enforce the following principles:

- Default deny.
- Least privilege.
- Explicit authorization.
- Verified process and resource ownership.
- Repository boundary enforcement.
- Rejection of path traversal.
- Rejection of unauthorized symlink access.
- No uncontrolled shell execution.
- No arbitrary or remote code execution.
- No automatic privilege escalation.
- No unapproved external connections.
- No plaintext secret storage.
- No secret values in logs or reports.
- Append-only audit requirements.
- Fail-closed security error handling.

Security-critical configuration changes must be reviewed and approved.

## 12. PostgreSQL Integration

PostgreSQL integration is proposed and disabled by default.

Configuration files may describe proposed database schemas and table names, but they do not establish that:

- A database connection exists.
- Tables have been created.
- Migrations have been implemented.
- Database permissions have been granted.
- Runtime persistence has been integrated.

Database implementation requires separate schema review, migration approval, backup planning, least-privilege permissions and audit controls.

## 13. Implementation Status

Configuration metadata must distinguish between:

| Status | Meaning |
|—|—|
| `proposed` | Suggested configuration or capability awaiting review |
| `not_implemented` | No implementation exists |
| `partially_implemented` | Some functionality exists, but implementation is incomplete |
| `implemented` | Implementation exists |
| `verified` | Implementation has passed its required verification |
| `deprecated` | Capability or configuration is no longer supported |

A schema-valid configuration does not establish that its declared functionality is implemented.

Approval status must also be tracked independently from implementation status.

## 14. Change Management

Configuration changes must follow a controlled process:

1. Identify the affected configuration.
2. Identify dependent schemas and components.
3. Review security and compatibility implications.
4. Update the configuration instance.
5. Update the matching JSON Schema.
6. Validate both files.
7. Run cross-configuration checks.
8. Review implementation requirements.
9. Record the change.
10. Obtain required approval before deployment.

Unapproved changes must not be activated in production.

## 15. Validation Checklist

Before accepting a configuration release, verify:

- [ ] All required configuration files exist.
- [ ] All corresponding schema files exist.
- [ ] All JSON files parse successfully.
- [ ] All schemas compile successfully.
- [ ] Every configuration passes its corresponding schema.
- [ ] Schema versions match configuration versions.
- [ ] Application identity is consistent.
- [ ] Repository paths match the canonical structure.
- [ ] Runtime paths remain inside `.medorbits-local-agent/`.
- [ ] Python project isolation is preserved.
- [ ] Security defaults remain deny-by-default.
- [ ] Shared logging and retention references are valid.
- [ ] Integration settings remain disabled unless approved.
- [ ] PostgreSQL status is accurate.
- [ ] Implementation and approval statuses are truthful.
- [ ] No secrets or sensitive values are committed.

## 16. Operational Restrictions

The configuration directory must not be used for:

- Runtime-generated logs.
- Temporary data.
- Runtime state.
- Lock files.
- Database files.
- Generated reports.
- Backup archives.
- Credentials or plaintext secrets.
- Unreviewed executable content.

Configuration files must be treated as controlled source artifacts.

## 17. Maintenance

**Responsible Team:** MedOrbits Engineering

The team is responsible for:

- Maintaining configuration instances and schemas.
- Reviewing configuration changes.
- Maintaining version alignment.
- Reviewing security policies.
- Verifying cross-configuration references.
- Maintaining configuration documentation.
- Recording implementation status.
- Coordinating runtime integration.
- Reviewing deprecated configuration properties.

## 18. Final Governance Statement

The `config/local_agent/` directory is the authoritative source for MedOrbits Local Agent configuration definitions.

All runtime components must consume approved, schema-valid and verified configurations.

Configuration validation, security enforcement, runtime ownership verification and operational implementation are distinct requirements. None may be treated as complete solely because a configuration file exists or passes JSON Schema validation.

The agent must reject invalid, unauthorized, unverified or boundary-violating configuration states rather than silently continuing with unsafe defaults.
