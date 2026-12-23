# =============================================================================
# MEDORBITS GLOBAL — LOCAL AGENT HEALTH DIRECTORY
# =============================================================================
#
# PROJECT GOVERNANCE
# ——————————————————————————
# Project                 : MedOrbits Global
# Component               : MedOrbits Local Agent
# Directory               : runtime/health/
# Project Version         : 4.3.0
# Agent Source Version    : 4.4.0
# Health Policy Version   : 8.0.0
# File                    : README.md
# File Classification     : Runtime Directory Governance Specification
# Environment             : Local Runtime
# Default Runtime State   : Not Started
# Network Boundary        : Loopback Only
# Security Model          : Default Deny / Fail Closed
#
# =============================================================================
# PURPOSE
# =============================================================================
#
# Define the governance, structure, security requirements, persistence rules
# and operational boundaries for health-related runtime metadata belonging
# to the MedOrbits Local Agent.
#
# The runtime/health/ directory is reserved for machine-generated health
# observations, monitoring results and operational health-state records.
#
# This README is documentation only.
#
# It does not execute health checks, establish process ownership, activate
# heartbeat scheduling, determine readiness or perform automatic recovery.
#
# Only verified runtime observations may establish an actual health state.
#
# =============================================================================
# 1. DIRECTORY RESPONSIBILITIES
# =============================================================================
#
# The health directory provides a controlled storage boundary for:
#
# - Overall agent health status.
# - Individual subsystem health observations.
# - Heartbeat execution and monitoring state.
# - Process liveness and responsiveness observations.
# - Application startup and service readiness.
# - Health-check execution history.
# - Diagnostic and failure metadata.
# - Health-state transitions.
# - Monitoring counters and observation timestamps.
# - Recovery-required indicators.
# - Health-record integrity metadata.
#
# Responsibilities are limited to observation, reporting and persistence.
#
# This directory does not independently authorise process termination,
# service restart, lock removal, ownership transfer or automatic recovery.
#
# =============================================================================
# 2. STANDARD DIRECTORY STRUCTURE
# =============================================================================
#
# runtime/
# └── health/
#     ├── README.md
#     ├── .gitkeep
#     ├── health-status.json
#     ├── heartbeat.json
#     ├── liveness.json
#     └── readiness.json
#
# FILE RESPONSIBILITIES
# ——————————————————————————
#
# health-status.json
#   Consolidated agent health state, subsystem observations, health summaries
#   and the latest overall health evaluation.
#
# heartbeat.json
#   Heartbeat policy metadata, execution state, latest observation and
#   heartbeat failure information.
#
# liveness.json
#   Process existence, responsiveness observations and process identity
#   verification information.
#
# readiness.json
#   Startup readiness, required service checks, readiness gates and
#   request-acceptance eligibility.
#
# .gitkeep
#   Directory-preservation marker for Git.
#
# README.md
#   Directory governance and operational documentation.
#
# Additional health files require documented ownership, schema, lifecycle,
# retention and security requirements before introduction.
#
# =============================================================================
# 3. HEALTH MODEL
# =============================================================================
#
# Health monitoring must maintain independent evaluation dimensions.
#
# 3.1 OVERALL HEALTH
# ——————————————————————————
# Represents the operational condition of the agent and its required
# subsystems.
#
# Suggested states:
#
#   unknown
#   healthy
#   degraded
#   unhealthy
#   failed
#
# Overall health must be derived from actual observations and defined
# subsystem criticality rules.
#
# 3.2 HEARTBEAT
# ——————————————————————————
# Represents the execution state of the configured heartbeat operation.
#
# Suggested states:
#
#   unknown
#   not_started
#   pending
#   active
#   successful
#   failed
#   delayed
#   disabled
#
# A successful heartbeat proves only that the relevant heartbeat operation
# completed. It does not prove full application health or readiness.
#
# 3.3 LIVENESS
# ——————————————————————————
# Represents whether the agent process is demonstrably alive and responsive.
#
# Suggested states:
#
#   unknown
#   not_checked
#   alive
#   unresponsive
#   terminated
#   failed
#
# Process existence alone does not establish application responsiveness.
#
# 3.4 READINESS
# ——————————————————————————
# Represents whether the agent has completed its mandatory initialization
# and is eligible to accept requests.
#
# Suggested states:
#
#   unknown
#   not_started
#   pending
#   not_ready
#   ready
#   failed
#   shutting_down
#
# Readiness must be evaluated independently of liveness and heartbeat.
#
# =============================================================================
# 4. STATE CONSISTENCY REQUIREMENTS
# =============================================================================
#
# The following distinctions are mandatory:
#
# - Alive does not necessarily mean healthy.
# - Healthy does not necessarily mean ready.
# - Heartbeat success does not establish readiness.
# - Process existence does not establish responsiveness.
# - Server listening does not establish that every required subsystem is ready.
# - A successful startup attempt must not be inferred from lock acquisition.
# - An unavailable observation must not be interpreted as a successful check.
#
# Initial or unobserved conditions must remain explicitly unknown, pending,
# not_started or not_checked, as appropriate.
#
# Never initialise an unverified health record with fabricated healthy,
# alive, responsive or ready values.
#
# =============================================================================
# 5. HEALTH OBSERVATION REQUIREMENTS
# =============================================================================
#
# Each health observation should identify, where applicable:
#
# - Observation identifier.
# - Observation type.
# - Observation timestamp.
# - Observation result.
# - Relevant agent instance identifier.
# - Relevant process identity.
# - Check name.
# - Check outcome.
# - Failure classification.
# - Diagnostic summary.
# - Duration, if actually measured.
# - Previous state, where recorded.
# - Current state.
#
# Runtime values must be generated from actual observations.
#
# Rules:
#
# - Use UTC timestamps with explicit timezone information.
# - Preserve null when a value is unavailable.
# - Do not fabricate durations or counters.
# - Do not invent process identifiers or UUIDs.
# - Do not claim verification without a completed verification operation.
# - Preserve factual failure information.
# - Avoid contradictory state transitions.
# - Do not interpret missing data as a successful observation.
#
# =============================================================================
# 6. HEARTBEAT GOVERNANCE
# =============================================================================
#
# Heartbeat monitoring may be used to observe whether the agent’s configured
# monitoring operation is executing successfully.
#
# Where implemented, heartbeat records should distinguish:
#
# - Heartbeat enabled or disabled.
# - Scheduled execution.
# - Execution in progress.
# - Last successful execution.
# - Last failed execution.
# - Last observed timestamp.
# - Consecutive failure count.
# - Consecutive success count.
# - Missed heartbeat observations.
#
# A heartbeat interval, timeout or threshold must come from an explicit
# configuration or verified runtime policy.
#
# Do not invent heartbeat intervals or treat a missing heartbeat as proof
# that the agent process has terminated.
#
# Heartbeat scheduling is not established merely by the existence of
# heartbeat.json.
#
# =============================================================================
# 7. LIVENESS AND PROCESS IDENTITY
# =============================================================================
#
# Liveness observations must distinguish process identity from process
# responsiveness.
#
# Relevant identity attributes may include:
#
# - Agent instance identifier.
# - Process identifier.
# - Process start time.
# - Hostname.
# - Runtime state.
# - Observation timestamp.
#
# A PID alone is insufficient proof of process identity because process
# identifiers may be reused.
#
# Ownership and process identity must be verified before trusting process
# metadata as evidence of the current agent instance.
#
# Liveness checks must not:
#
# - Automatically terminate an unresponsive process.
# - Kill a process based only on PID.
# - Delete a conflicting lock.
# - Transfer resource ownership.
# - Modify another process’s resources.
#
# =============================================================================
# 8. READINESS AND REQUEST-ACCEPTANCE POLICY
# =============================================================================
#
# Readiness is an explicit operational gate.
#
# Required checks must pass before the agent reports ready.
#
# Depending on the actual configured runtime, readiness checks may include:
#
# 1. Environment validation.
# 2. Configuration validation.
# 3. Agent instance identity initialisation.
# 4. Runtime lock acquisition and ownership verification.
# 5. Required filesystem access.
# 6. Required runtime dependency initialisation.
# 7. Required subsystem initialisation.
# 8. HTTP server listening confirmation.
# 9. Final readiness evaluation.
#
# Requirements:
#
# - Required startup checks must complete successfully.
# - Failed mandatory checks must keep readiness false.
# - Optional disabled services must not block readiness unless explicitly
#   designated as required.
# - Readiness must not be inferred from process existence.
# - Requests must not be accepted before mandatory readiness gates pass.
# - Shutdown initiation must invalidate normal request readiness.
#
# A readiness response must reflect the current state, not merely the
# historical result of a previous startup.
#
# =============================================================================
# 9. SUBSYSTEM HEALTH
# =============================================================================
#
# Each monitored subsystem should have an independently identifiable result.
#
# Where applicable, subsystem health records should include:
#
# - Subsystem identifier.
# - Enabled or disabled state.
# - Required or optional classification.
# - Current health status.
# - Latest check timestamp.
# - Latest check result.
# - Failure reason.
# - Diagnostic information.
#
# Disabled subsystems must not be reported as operational.
#
# Optional subsystem failures must be evaluated according to documented
# criticality policy.
#
# No subsystem should be represented as healthy without a supporting
# observation or an explicitly defined disabled/not-applicable state.
#
# =============================================================================
# 10. SECURITY AND NETWORK BOUNDARY
# =============================================================================
#
# NETWORK
# ——————————————————————————
#
# - The local agent must bind to 127.0.0.1.
# - Health endpoints must not be exposed on public interfaces.
# - Unauthorised remote health probes are prohibited.
# - Health responses must not reveal unnecessary internal information.
#
# PROCESS OWNERSHIP
# ——————————————————————————
#
# - Verify the current agent instance identity.
# - Verify process identity before trusting ownership information.
# - Verify lock ownership before reporting ownership as confirmed.
# - Preserve conflicting or unverified lock records.
# - Never terminate processes automatically during health checks.
#
# SENSITIVE INFORMATION
# ——————————————————————————
#
# Health records and diagnostics must not contain:
#
# - Passwords.
# - Access tokens.
# - API keys.
# - Session secrets.
# - Database credentials.
# - Private authentication material.
# - Unnecessary personal information.
#
# Diagnostic messages must be sanitised before persistence or logging.
#
# =============================================================================
# 11. FAILURE DETECTION AND RECOVERY BOUNDARIES
# =============================================================================
#
# Health monitoring may record:
#
# - Failed health checks.
# - Failed readiness gates.
# - Heartbeat failures.
# - Unresponsive process observations.
# - Lock ownership conflicts.
# - Dependency failures.
# - Consecutive failure counts.
# - Recovery-required indicators.
# - Recovery completion observations, when verified.
#
# FAILURE HANDLING
# ——————————————————————————
#
# - Preserve the original failure context.
# - Record factual diagnostic information.
# - Avoid replacing a failure state with an unverified success state.
# - Keep unknown states distinct from failed states.
# - Require explicit evidence before recording recovery completion.
#
# AUTOMATIC RECOVERY
# ——————————————————————————
#
# The health directory does not authorise automatic recovery.
#
# Automatic restart, process termination, stale-lock deletion, ownership
# transfer and automatic recovery remain disabled unless separately
# implemented, reviewed and authorised.
#
# =============================================================================
# 12. HEALTH DATA INTEGRITY
# =============================================================================
#
# Runtime health records should be structured and machine-readable.
#
# Where JSON is used:
#
# - Validate records against their corresponding JSON Schemas.
# - Reject malformed records.
# - Enforce required fields.
# - Validate timestamp formats.
# - Validate UUID formats.
# - Enforce permitted state values.
# - Validate state-transition consistency.
#
# Where records are updated:
#
# - Avoid partial writes.
# - Use controlled write and replacement operations.
# - Preserve the previous valid record when an update fails.
# - Prevent untrusted path manipulation.
# - Avoid following untrusted symbolic links.
#
# A checksum field alone does not establish data integrity.
#
# Checksum generation and verification must be implemented independently
# before an integrity status can be reported as verified.
#
# =============================================================================
# 13. PERSISTENCE AND RETENTION
# =============================================================================
#
# Health records are runtime operational data.
#
# Persistence requirements must be defined separately for:
#
# - Current health state.
# - Latest heartbeat observation.
# - Latest liveness observation.
# - Current readiness state.
# - Historical health events, if implemented.
#
# Do not assume that every health observation must be stored permanently.
#
# Retention and cleanup must:
#
# - Preserve required diagnostic evidence.
# - Avoid deleting records during active writes.
# - Avoid unverified cleanup.
# - Respect configured retention policy.
# - Keep runtime data separate from repository source files.
#
# Archival is not considered active merely because retention metadata exists.
#
# =============================================================================
# 14. LOGGING AND MONITORING
# =============================================================================
#
# Health events should use the agent’s structured logging subsystem where
# logging integration is implemented.
#
# Relevant events include:
#
# - Health evaluation started.
# - Health evaluation completed.
# - Heartbeat succeeded or failed.
# - Liveness check succeeded or failed.
# - Readiness gate passed or failed.
# - Subsystem state changed.
# - Ownership verification failed.
# - Health record validation failed.
# - Recovery-required state detected.
#
# Logging must not disclose secrets or unnecessary sensitive information.
#
# Remote monitoring, external alert delivery and third-party telemetry are
# not authorised by this directory specification.
#
# =============================================================================
# 15. GIT AND VERSION CONTROL POLICY
# =============================================================================
#
# The health directory must remain present in the repository without
# committing machine-specific runtime state.
#
# Recommended .gitignore rules:
#
#   /runtime/health/*
#   !/runtime/health/.gitkeep
#   !/runtime/health/.gitignore
#   !/runtime/health/README.md
#
# These paths assume the .gitignore file is located at:
#
#   .medorbits-local-agent/.gitignore
#
# Confirm actual Git ignore behaviour after modifying repository policy.
#
# The following files must not contain live machine-specific values in
# version-controlled commits:
#
# - health-status.json
# - heartbeat.json
# - liveness.json
# - readiness.json
#
# .gitkeep must remain an empty directory-preservation marker.
#
# =============================================================================
# 16. IMPLEMENTATION BOUNDARY
# =============================================================================
#
# This README does not implement or activate:
#
# - Health-check execution.
# - Heartbeat scheduling.
# - Liveness probes.
# - Readiness evaluation.
# - Subsystem monitoring.
# - Health-state persistence.
# - Historical health collection.
# - External monitoring.
# - Alert delivery.
# - Integrity verification.
# - Automatic restart.
# - Automatic recovery.
#
# Every capability requires an independently implemented and reviewed
# runtime component.
#
# Schema declarations and policy documentation do not establish enforcement.
#
# =============================================================================
# 17. CURRENT SUBSYSTEM STATUS
# =============================================================================
#
# Node Agent             : Primary local runtime component
# Node HTTP Health       : Existing /health endpoint
# Node HTTP Readiness    : Existing /ready endpoint
# Node HTTP Status       : Existing /status endpoint
# Python Agent           : Disabled
# IPC / Socket Subsystem : Disabled
# Remote IPC             : Not Authorised
# Archive Subsystem      : Disabled
# Backup                 : Pending Implementation
# Restoration            : Pending Implementation
# Encryption             : Pending Implementation
# Automation             : Pending Activation
# Automatic Recovery     : Disabled
#
# These entries describe documented project status.
# They are not live health observations.
#
# =============================================================================
# 18. MAINTENANCE AND CHANGE CONTROL
# =============================================================================
#
# - Keep health filenames and responsibilities consistent.
# - Document new health records before implementation.
# - Maintain corresponding JSON Schemas.
# - Preserve existing runtime endpoint contracts.
# - Review security implications before changing health policy.
# - Review persistence and retention before adding generated records.
# - Do not commit machine-specific runtime observations.
# - Update the policy version when governance changes.
# - Verify implementation before declaring a capability operational.
#
# =============================================================================
# 19. GOVERNANCE SUMMARY
# =============================================================================
#
# Owner                   : MedOrbits Local Agent
# Project                 : MedOrbits Global
# Directory               : runtime/health/
# Policy Version          : 8.0.0
# Data Classification     : Operational Runtime Metadata
# Repository Policy       : Preserve Marker; Exclude Generated State
# Network Exposure        : Loopback Only
# Health Evidence         : Actual Runtime Observations
# Process Identity        : Verification Required
# Lock Ownership          : Verification Required
# Readiness               : Mandatory Gates
# Failure Handling        : Fail Closed
# Automatic Lock Removal  : Prohibited
# Automatic Process Kill  : Prohibited
# Automatic Recovery      : Disabled
# Archive Subsystem       : Disabled
#
# =============================================================================
# 20. FINAL DECLARATION
# =============================================================================
#
# The MedOrbits Local Agent health directory is a controlled operational
# metadata boundary.
#
# Health, heartbeat, liveness and readiness must remain distinct,
# evidence-based runtime conditions.
#
# All health information must be accurate, traceable and consistent with
# actual runtime observations.
#
# No placeholder, static template or documentation file independently
# establishes agent health or readiness.
#
# MEDORBITS GLOBAL
# MEDORBITS LOCAL AGENT
# HEALTH DIRECTORY GOVERNANCE
#
# =============================================================================
# END OF MEDORBITS LOCAL AGENT HEALTH DIRECTORY GOVERNANCE
# =============================================================================
