MedOrbits Local Agent — Reports

Directory: .medorbits-local-agent/reports/
Purpose: Machine-readable summaries of startup, activity, security, diagnostics, errors, and runtime health.

Reports are generated from actual agent runtime measurements and structured log records. The JSON files in this directory are templates until populated by the local agent. Placeholder values, zero counters, and not_checked statuses must never be presented as verified operational results.

Report inventory

|File                     |Purpose                                                |Primary source                                  |
|-————————|-——————————————————|————————————————|
|`start-report.json`      |Startup and initialization result                      |`logs/start.log.jsonl` and startup checks       |
|`activity-report.json`   |Activity totals and operational trends                 |`logs/activity.log.jsonl`                       |
|`audit-report.json`      |Security events and authorization outcomes             |`logs/audit.log.jsonl`                          |
|`diagnostics-report.json`|Host, runtime, configuration and dependency diagnostics|Live diagnostic probes and runtime configuration|
|`error-report.json`      |Error classification, impact and retry analysis        |`logs/error.log.jsonl`                          |
|`health-report.json`     |Current readiness, liveness and component health       |Live health checks and service probes           |
|`README.md`              |Report conventions and operating guidance              |Maintained documentation                        |

Common report conventions

• Encoding: UTF-8.
• Format: JSON object, pretty-printed for review.
• Schema version: Every report should include schema_version.
• Report type: report_type identifies the report’s purpose.
• Generation time: generated_at should be an ISO 8601 UTC timestamp, preferably with millisecond precision and a trailing Z.
• Status: report_status describes report generation, not necessarily system health.
• Unknown values: Use null, unknown, not_checked, not_assessed, or not_configured as appropriate. Do not convert missing data into a successful result.
• Counters: Derive counters from the stated source and reporting period. A zero count is meaningful only when the source was available and completely processed.
• Compatibility: Add optional fields without breaking existing consumers. Increment schema_version for incompatible schema changes.

Status semantics

|Value           |Meaning                                                                |
|-—————|————————————————————————|
|`not_generated` |Template exists, but runtime report generation has not completed       |
|`generated`     |Report was generated from its declared inputs                          |
|`partial`       |Report was generated, but one or more inputs or checks were unavailable|
|`failed`        |Report generation failed                                               |
|`not_checked`   |A check has not been executed                                          |
|`not_assessed`  |Evidence is insufficient to make an assessment                         |
|`not_configured`|The feature or integration is not configured                           |
|`unknown`       |The state cannot currently be determined                               |

A generated report can still describe an unhealthy system. Report-generation status and health status are separate concepts.

Report-specific requirements

start-report.json

Record the startup attempt, start and completion timestamps, duration, process/session identity, configuration loading result, initialization checks, service initialization, warnings and errors.

Do not report startup as successful until required startup checks have completed.

activity-report.json

Summarize event totals and outcomes from logs/activity.log.jsonl. Include the reporting period, source availability, records scanned/validated, counts by category/action/status, durations, and relevant recent events.

Do not include full request bodies or unnecessary user data in activity summaries.

audit-report.json

Summarize security-relevant events from logs/audit.log.jsonl, including authentication and authorization outcomes, denied actions, configuration changes, policy violations, findings and integrity verification.

A local append-only convention is not proof of tamper resistance. For stronger audit assurance, export records to a separately controlled append-only or immutable destination and verify integrity using an established mechanism.

diagnostics-report.json

Capture host and runtime information, configuration validation, filesystem access, dependencies, network connectivity, service status, process metrics, logging checks and diagnostic findings.

Do not include secret values. Report whether a required variable is present, not its value.

error-report.json

Summarize errors from logs/error.log.jsonl, grouped by severity, type, code, component, operation and environment. Include retry and resolution statistics only when the source data supports them.

Redact stack traces, file paths and error messages before sharing a report outside the trusted operations team.

health-report.json

Represent current liveness, readiness, overall health, components, services, dependencies, connectivity, database, filesystem, logging, security and active incidents.

Health checks must use real probes. A missing check is not_checked, not a pass. Thresholds should be configurable and tuned to the deployed workload.

Generation workflow

A recommended report-generation sequence:

1. Establish the reporting period and capture the report generation timestamp.
2. Verify that each required source log or runtime probe is available.
3. Parse input records independently and validate their structure.
4. Count valid and invalid records; preserve source completeness information.
5. Aggregate only records inside the requested reporting period.
6. Redact secrets and sensitive information before writing report output.
7. Calculate summaries and findings using documented rules.
8. Validate the completed JSON against the report schema.
9. Write to a temporary file in the same directory, flush and close it, then atomically rename it to the target report path where the platform supports this.
10. Record generation outcome and errors without recursively depending on a failed report writer.

For reproducibility, retain the report schema version, reporting period, source file identity or safe source metadata, and generation timestamp. Avoid including sensitive absolute paths.

Data integrity and correctness

• Never fabricate events, timestamps, host metrics, check results, or findings.
• Distinguish 0 from null: zero means measured and none found; null means unavailable or not applicable.
• Include source availability and record-validation counts for log-derived reports.
• Record partial processing when logs are truncated, malformed, rotated during reading, or inaccessible.
• Use UTC consistently for comparisons and aggregation.
• Define event de-duplication rules if logs may be replayed or merged.
• Keep report-generation code deterministic for the same inputs and configuration wherever practical.
• Do not claim a security audit passed merely because no findings were supplied.

Security and privacy

Reports may contain operational details that reveal system configuration, service names, software versions, resource paths, security posture, or failure conditions.

Never write the following into reports:

• Passwords, API keys, access tokens, refresh tokens, private keys, session cookies, or authorization headers.
• Full payment or bank credentials.
• Unnecessary personal, medical, or other sensitive information.
• Raw environment dumps or unredacted configuration objects.
• Full request/response bodies unless specifically approved, minimized and redacted.

Apply restrictive filesystem permissions. Limit report access to authorized operators. Review reports before attaching them to issues, support requests, or public repositories.

Retention and rotation

Reports are snapshots, not append-only event streams. Use a controlled retention process and retain only the versions needed for operations, incident response, and applicable policy.

Suggested starting defaults (not legal requirements):

|Report                   |Suggested local retention              |
|-————————|—————————————|
|`start-report.json`      |Keep latest plus 14 days of history    |
|`activity-report.json`   |Keep latest plus 30 days of history    |
|`audit-report.json`      |90 days or longer as required by policy|
|`diagnostics-report.json`|Keep latest plus 14 days of history    |
|`error-report.json`      |Keep latest plus 30 days of history    |
|`health-report.json`     |Keep latest plus 14 days of history    |

If historical snapshots are retained, store them in a separate history location with timestamps in their filenames. Apply access controls and disk-usage limits. Audit report retention must be approved by the system owner and any applicable compliance policy.

Git policy

Generated reports can expose operational details and may contain sensitive information. They should normally not be committed.

Recommended .gitignore entries:

# MedOrbits Local Agent generated reports
/.medorbits-local-agent/reports/*.json
/.medorbits-local-agent/reports/history/

Track this README.md as documentation if desired, but keep generated report data local. If a fresh checkout needs the directory, retain a .gitkeep file rather than committing runtime report contents.

Do not include .medorbits-local-agent/reports/ in broad automated commit-and-push path lists.

Operational checklist

☐ Report schemas are versioned and validated.
☐ Reports are generated from real source records and probes.
☐ Source availability and completeness are recorded.
☐ null, zero, unknown and not-checked states are distinguished.
☐ Secrets and sensitive data are redacted.
☐ Files are written atomically where supported.
☐ Access permissions and retention are configured.
☐ Historical report snapshots are controlled.
☐ Generated JSON reports are excluded from Git.
☐ Security findings are reviewed by an authorized operator.

Important

These reports are operational summaries, not the authoritative source of application state or compliance evidence by themselves. Critical state belongs in the application’s durable data store. Security evidence requiring tamper resistance should be exported to a separately controlled system. Monitoring and alerting should operate independently of local report generation so that a report-writing failure does not hide an agent outage.