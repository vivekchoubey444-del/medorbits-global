MedOrbits Local Agent — Runtime Logs

Directory: .medorbits-local-agent/logs/
Purpose: Local, structured operational logging for the MedOrbits Local Agent.

This directory contains runtime log streams in JSON Lines format (JSONL). Each non-empty line is one independent JSON object. Files are append-oriented and intended for local diagnostics, operational review, and security auditing.

Files

|File                |Purpose                          |Typical events                                                                                            |
|———————|———————————|-———————————————————————————————————|
|`start.log.jsonl`   |Startup and initialization events|Process start, configuration load, dependency checks, service initialization, shutdown                    |
|`error.log.jsonl`   |Errors and exceptions            |Exceptions, failed operations, retries, dependency failures                                               |
|`activity.log.jsonl`|Operational activity             |Agent actions, task lifecycle, resource operations, execution results                                     |
|`audit.log.jsonl`   |Security-relevant audit events   |Authentication decisions, authorization outcomes, configuration changes, access and administrative actions|

JSONL format

• Encoding: UTF-8.
• Record format: one valid JSON object per line.
• Line endings: LF (\n) recommended.
• Timestamps: ISO 8601 / RFC 3339 in UTC, preferably with millisecond precision and a trailing Z.
• Severity: use consistent values such as DEBUG, INFO, WARN, and ERROR.
• Correlation: include a session ID, correlation ID, or request ID when available.
• Optional values: use null when a field is not available; do not invent values.
• Evolution: add fields compatibly. If a record schema changes incompatibly, increment its schema_version.

Example record:

{“timestamp”:”2026-12-15T10:30:00.125Z”,”level”:”INFO”,”event”:”agent.activity”,”session”:{“id”:”session-example”},”activity”:{“action”:”task.completed”,”status”:”success”},”metadata”:{}}

The example uses a placeholder session identifier. Production records must use actual runtime values.

Field conventions

Common fields, where applicable:

|Field                |Meaning                                                                |
|———————|————————————————————————|
|`timestamp`          |Event time in UTC                                                      |
|`level`              |Severity                                                               |
|`event`              |Stable machine-readable event name                                     |
|`schema_version`     |Record schema version, when supplied                                   |
|`agent`              |Agent name, version, and instance identifier                           |
|`session`            |Session and correlation identifiers                                    |
|`process`            |Process ID and component                                               |
|`actor`              |System, user, or service responsible for the action                    |
|`action` / `activity`|Action name, category, and status                                      |
|`target` / `resource`|Resource affected by the event                                         |
|`error`              |Structured error type, code, message, cause, and stack when appropriate|
|`authorization`      |Authorization decision and policy context                              |
|`metadata`           |Small, non-sensitive event-specific attributes                         |

Keep event names stable and machine-readable, for example agent.startup, agent.activity, agent.error, and security.audit.

Writing requirements

1. Append complete JSON objects; never write partial JSON records.
2. Serialize and validate a record before appending it.
3. Use a single logging writer or process-level lock if multiple workers may write to the same file.
4. Handle disk-full and permission errors without recursively attempting to log the logging failure to the same unavailable file.
5. Do not rewrite historical records during normal operation.
6. Do not treat a sample/template record as evidence that an event actually occurred.
7. Use structured error fields; avoid placing arbitrary multiline text in the record.
8. Restrict write access to the local agent identity and read access to authorized operators.

Security and privacy

Never log:

• Passwords, API keys, access tokens, refresh tokens, private keys, or session cookies.
• Full payment-card or bank credentials.
• Authentication headers or raw authorization payloads.
• Unnecessary personal, medical, or other sensitive information.
• Full request or response bodies unless specifically approved, minimized, and redacted.

Redact secrets before serialization. Prefer stable internal identifiers over names, email addresses, or other directly identifying values. Treat stack traces and filesystem paths as potentially sensitive operational information.

audit.log.jsonl should be access-restricted and protected against modification where the host platform permits. For stronger tamper evidence, periodically export audit records to a separately controlled, append-only or immutable store. Local append-only conventions alone do not guarantee tamper resistance.

Rotation and retention

Use the application’s logging library or a dedicated rotation process; do not rely on manual deletion while the agent is running.

Recommended starting policy (adjust to operational, legal, and organizational requirements):

|Log                 |Suggested rotation|Suggested local retention |
|———————|——————|—————————|
|`start.log.jsonl`   |10 MiB per file   |14 days                   |
|`error.log.jsonl`   |20 MiB per file   |30 days                   |
|`activity.log.jsonl`|20 MiB per file   |14 days                   |
|`audit.log.jsonl`   |20 MiB per file   |90 days, subject to policy|

These are example operational defaults, not legal retention requirements. Compress rotated files, enforce a total disk-usage limit, and securely remove expired files in accordance with the applicable retention policy. Audit retention may need to be longer and should be determined by the system owner.

Use a predictable rotation naming convention, such as:

error.log.jsonl
error.log.2026-12-15T103000Z.1.jsonl.gz

Ensure rotation is coordinated with active writers so records are not lost or split.

Git policy

Runtime logs are generated data and should normally not be committed. Add the following entries to the repository’s .gitignore:

# MedOrbits Local Agent runtime logs
/.medorbits-local-agent/logs/*.log.jsonl
/.medorbits-local-agent/logs/*.log.*.jsonl*

If the directory must exist in a fresh checkout, track a placeholder such as .gitkeep instead of runtime log contents. Do not use an automated generated-file commit workflow to publish local runtime logs.

Operational checklist

☐ The agent creates the log directory with restrictive filesystem permissions.
☐ The logger writes one valid JSON object per line.
☐ Timestamps are UTC and event names are stable.
☐ Secrets and sensitive data are redacted.
☐ Correlation identifiers are included when available.
☐ Rotation and disk limits are configured and tested.
☐ Access and retention policies are documented.
☐ Runtime log files are excluded from Git.

Important

The files in this directory are diagnostic records, not the authoritative source of application state. A log entry may be missing if the process terminates abruptly, the filesystem becomes unavailable, or a write fails. Use the application’s durable state store and monitoring systems for critical state, compliance evidence, and alerting.