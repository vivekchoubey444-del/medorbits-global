MedOrbits — Deployment Status Records

Directory: /deployment/status/
Project: MedOrbits
Documentation Version: 1.0.0

1. Purpose

The status directory stores structured deployment and operational records for MedOrbits.

These files help deployment automation and administrators track:

* Current deployment state
* Application and infrastructure health
* Production incidents
* Release history
* Rollback operations
* Recovery and verification results

All records must reflect actual events and verified results. Initial templates must not be interpreted as successful deployment records.

2. Directory Structure

deployment/
└── status/
    ├── README.md
    ├── deployment-status.json
    ├── health-report.json
    ├── incident-log.json
    ├── release-history.json
    └── rollback-history.json

3. File Reference

File	Purpose
deployment-status.json	Current deployment state, environment, database, build, tests, and verification status
health-report.json	Application, API, database, frontend, HTTPS, and security-header health checks
incident-log.json	Operational incidents, investigation, mitigation, and resolution records
release-history.json	Chronological release and deployment history
rollback-history.json	Application rollback and database recovery records

4. Status Values

Use consistent status values across the directory.

General status values

* not_checked — Verification has not been performed.
* pending — An operation is waiting to start or finish.
* in_progress — An operation is currently running.
* success — The operation completed and passed verification.
* failed — The operation failed.
* unknown — The state cannot currently be determined.
* not_deployed — No deployment has been recorded.

Incident severity

* critical
* high
* medium
* low

Incident lifecycle

* open
* investigating
* mitigated
* resolved
* closed

5. Update Responsibilities

File	Recommended update event
deployment-status.json	Deployment start, deployment completion, failure, or health verification
health-report.json	Each health-check execution
incident-log.json	Incident creation, investigation, status change, or resolution
release-history.json	Actual release or deployment attempt
rollback-history.json	Rollback initiation, progress, completion, or failure

Automation should update records using atomic file replacement where possible. This reduces the risk of leaving partially written JSON files.

6. JSON Validation

Before committing or using a status file:

1. Validate JSON syntax.
2. Check required fields.
3. Verify that status values are allowed.
4. Confirm that counters match the records.
5. Check that timestamps use ISO 8601 format.
6. Ensure no credentials or personal information are included.

Validate an individual file using Python:

python -m json.tool deployment/status/deployment-status.json
python -m json.tool deployment/status/health-report.json
python -m json.tool deployment/status/incident-log.json
python -m json.tool deployment/status/release-history.json
python -m json.tool deployment/status/rollback-history.json

Validate all JSON files in the directory:

python -c “import json,pathlib,sys; files=list(pathlib.Path(‘deployment/status’).glob(‘*.json’)); errors=[]; [(json.loads(p.read_text(encoding=‘utf-8’))) for p in files]; print(f’Validated {len(files)} JSON files’)”

The second command stops at the first invalid JSON file. Use a dedicated validator if you need a complete list of all errors.

7. Timestamp Standard

Use UTC timestamps in ISO 8601 format.

Example:

2026-12-08T00:30:00Z

Use null when a timestamp is not yet available. Do not invent deployment or incident timestamps.

8. Security and Privacy

Status files must contain operational metadata only.

Never store:

* Database passwords
* DATABASE_URL values containing credentials
* API keys
* JWT or session secrets
* Cloudflare or deployment access tokens
* SMTP passwords
* Payment gateway secrets
* Private keys or certificates
* Student names, phone numbers, identity documents, or other personal information

Store secrets in the deployment provider’s secret manager or protected environment configuration.

9. Release and Rollback Consistency

Keep the following references consistent:

* Release IDs in release-history.json
* Deployment IDs in deployment-status.json
* Incident references in incident-log.json
* Source and target release IDs in rollback-history.json

A rollback must reference an existing release whenever release history is available.

Do not report a rollback as successful until the application and required services have been verified.

Database restoration is a separate recovery operation. Do not automatically restore the database merely because an application release failed.

10. Initial Repository State

When these files are first added to the repository, use these initial conditions:

Record	Initial state
Deployment	not_deployed
Health checks	not_checked
Database	unknown
Incidents	Empty array
Releases	Empty array
Rollbacks	Empty array

These values represent an unverified initial state, not a failed deployment.

11. Operational Workflow

Recommended deployment record lifecycle:

1. Validate repository configuration.
2. Run dependency and security checks.
3. Build the application.
4. Run automated tests.
5. Execute database migrations when required.
6. Deploy the application.
7. Execute application and API health checks.
8. Verify frontend and database connectivity.
9. Update deployment and release records.
10. Record incidents or rollback operations if necessary.

A deployment should only be marked successful after all required verification steps pass.

12. Maintenance

* Keep historical release, incident, and rollback records.
* Recalculate summary counters from the actual records.
* Avoid manually editing generated reports while automation is running.
* Review records during deployment audits.
* Keep status files free of sensitive information.
* Validate the JSON files in CI before accepting changes.

13. Important Limitation

These files are record formats. Creating them does not automatically connect them to the application, deployment provider, monitoring system, or database.

The corresponding deployment scripts and workflows must explicitly read, validate, and update the files.

End of document — MedOrbits Deployment Status Records.