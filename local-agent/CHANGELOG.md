# MedOrbits Local Agent — Changelog

All notable changes to the MedOrbits Local Agent are documented in this file.

This project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Changes are organized by release version and category to support traceability, maintenance, and upgrade planning.

- **Date format:** `YYYY-MM-DD` (ISO 8601)
- **Release format:** `MAJOR.MINOR.PATCH`
- **Latest release:** `1.2.0`
- **Latest release date:** `2026-11-29`
- **Current development:** `Unreleased`

Unreleased changes describe work in progress and are not considered part of a published release.

—

## Table of Contents

- [Unreleased](#unreleased)
- [Version 1.2.0](#120—2026-11-29)
- [Version 1.1.0](#110—2026-10-29)
- [Version 1.0.0](#100—2026-10-29)
- [Dashboard Integration Update](#dashboard-integration-update—2026-11-01)
- [Versioning Policy](#versioning-policy)
- [Release Management](#release-management)
- [Release Checklist](#release-checklist)
- [Security Reporting](#security-reporting)
- [Compatibility and Maintenance](#compatibility-and-maintenance)

—

## [Unreleased]

> Development changes intended for the next release. These entries are not yet included in a published version.

### Added
- Additional repository validation and diagnostic capabilities.
- Expanded developer documentation and release-management procedures.

### Changed
- Continued refinement of local-agent configuration and operational workflows.
- Ongoing improvements to task lifecycle management and repository diagnostics.

### Security
- Continued review of local API authentication and filesystem security boundaries.
- Ongoing improvements to secret detection and safe repository operations.
- Continued assessment of local execution privileges and exposed interfaces.

### Maintenance
- Improved consistency across configuration, validation, and documentation.
- Continued review of dependency health and runtime compatibility.

—

## [1.2.0] - 2026-11-29

### Added

**HTTP API and Task Management**
- Introduced a standalone Node.js HTTP server through `server.js`.
- Added API endpoints for:
  - Agent status.
  - Runtime configuration.
  - Task history.
  - Task submission.
  - Audit information.
  - Syntax validation.
  - Task cancellation.
- Implemented a bounded task queue with configurable concurrency.
- Added task execution timeouts and graceful shutdown handling.
- Added allowlisted Python utility execution without shell invocation.

**Dashboard and Developer Experience**
- Added static dashboard serving from the `public/` directory.
- Introduced configurable CORS origin allowlisting.
- Added an optional bearer-token authentication mechanism.
- Added a public configuration endpoint exposing supported features and resource limits.
- Added `FAST.sh` for concurrent repository verification.
- Added `COMMIT.sh` for controlled Git commit operations.

**Development Tooling**
- Added Python dependency configuration through `requirements.txt`.
- Added Python project metadata and development tooling through `pyproject.toml`.
- Introduced ESLint 9 flat configuration in `eslint.config.mjs`.
- Added Git lockfile synchronization and verification documentation.

### Security

- Restricted Python task execution to predefined utility scripts.
- Disabled arbitrary shell execution through the task API.
- Required API-token authentication for non-loopback server binding.
- Added minimum API-token length requirements for network exposure.
- Enforced request-body size limits and JSON validation.
- Bounded task output and in-memory task history.
- Added static-file path validation and real-path containment checks.
- Prevented static-file access through symbolic links resolving outside the public directory.
- Added security-related HTTP response headers.
- Implemented temporary Git index support for commit dry runs.
- Excluded secret-looking filenames from automatic staging.
- Added staged-diff checks for common private-key and token patterns.
- Avoided Python bytecode generation during commit-helper syntax validation.

### Changed

- Standardized the Node.js HTTP server on CommonJS for compatibility with `require()` and `module.exports`.
- Updated the local server version to `1.1.0`.
- Expanded ESLint configuration to support Node.js, browser, and test environments.
- Added configurable Python executable selection.
- Introduced configurable task, request, and shutdown timeouts.
- Improved task lifecycle and cancellation handling.
- Enhanced structured runtime logging and error reporting.
- Updated the Git commit workflow to require explicit interactive confirmation.
- Improved validation reporting and process exit codes.

### Fixed

- Improved timeout handling for child processes.
- Improved cleanup of completed and cancelled tasks.
- Corrected dry-run staging behavior through a temporary Git index.
- Prevented static-file symbolic-link traversal outside the public directory.
- Improved request URL parsing without trusting the incoming `Host` header.
- Improved handling of malformed request bodies and unsupported HTTP methods.
- Improved handling of unavailable Python utility scripts.
- Prevented accidental empty commits.
- Improved handling of pre-existing staged changes.

### Known Limitations

- Task history is stored in memory and is lost when the server restarts.
- The HTTP server requires four allowlisted Python utility scripts to be available.
- The dashboard depends on compatible assets in the `public/` directory.
- The server does not provide arbitrary file modification, deployment, or Git push operations.
- CORS is not an authentication or authorization mechanism.
- Token-free loopback access assumes the local machine and its users are trusted.
- Security scanning and secret-detection rules are heuristic and may produce false positives or miss threats.
- Static-file serving does not replace production-grade reverse-proxy, TLS, or network-security infrastructure.
- Python package installation requires an importable package structure compatible with the configured package-discovery rules.
- The dependency lockfile must be generated and maintained against the actual `package.json`.
- SQLite-backed offline functionality, where used by the Python agent, remains separate from Node.js server task history.

—

## [1.1.0] - 2026-10-29

### Added

**Repository Utilities**
- Improved the standalone `agent.py` repository utility.
- Added reusable repository validation and inventory commands.
- Added explicit apply controls for scaffold generation.
- Introduced repository tools for validation, inventory, and file cataloguing.
- Added JSON specification support for controlled file generation.
- Added dry-run planning for file creation and scaffolding.
- Added repository-relative path validation and symbolic-link checks.
- Added timestamped backups before replacing existing files.
- Added Python and JSON syntax validation.
- Added HTML local-reference validation.
- Introduced read-only security-scanning utilities.

**Shared Components**
- Added reusable JavaScript helpers for:
  - Path validation.
  - Task normalization.
  - Secret redaction.
- Added an environment configuration template for local development.
- Added Git ignore rules for secrets, caches, runtime state, and generated reports.
- Added a dashboard structure for status, tasks, activity, and health views.

### Security

- Disabled arbitrary shell execution by default.
- Disabled file writes and deletions by default in the agent configuration.
- Restricted generation specifications to a bounded number of entries.
- Enforced output-size limits for generated files.
- Added exclusions for dependency directories, caches, and Git metadata.
- Added warnings for missing local HTML references.
- Documented that local AI providers must not receive private repository content without explicit authorization.
- Added sensitive-filename checks for generated outputs.
- Added bounded specification and generated-file sizes.
- Enforced repository containment checks and symbolic-link path rejection.
- Introduced temporary-file writes to reduce partial-write risk.
- Added backup creation before replacing existing files.

### Changed

- Standardized baseline repository utilities on Python’s standard library.
- Added explicit command-line options for planning and applying scaffolds.
- Introduced structured error messages and non-zero exit codes for failed checks.
- Improved validation and inventory command behavior.

### Fixed

- Improved error handling for invalid JSON specifications.
- Added HTML checks for missing local references and repository path escapes.
- Clarified the distinction between preview and write operations.

### Known Limitations

- The dashboard requires a compatible server implementation and API routes.
- The security scanner is heuristic and cannot guarantee the absence of secrets or vulnerabilities.
- HTML reference checking does not replace browser-based or accessibility testing.
- File-generation checks cannot eliminate every filesystem race condition.
- Long-running Python operations cannot safely interrupt non-cooperative code merely by timing out a parent operation.
- Environment variables must be connected to the actual configuration loader; example variables alone do not configure the application.

—

## [1.0.0] - 2026-10-29

### Added

- Established the initial MedOrbits Local Agent configuration and utility structure.
- Introduced initial repository inspection, validation, and cataloguing utilities.
- Added initial dashboard HTML, CSS, and JavaScript integration.
- Established safe-mode defaults and local development documentation.

—

## Dashboard Integration Update - 2026-11-01

> Historical integration milestone documenting the transition from a simulated dashboard to API-connected functionality. This entry is not a separate Semantic Versioning release.

### Added

- Replaced the simulated dashboard with an API-connected dashboard served from `public/index.html`.
- Implemented live polling for server status, configuration, and task history.
- Connected the four server-allowlisted operations:
  - Repository validation.
  - Security audit.
  - Syntax checking.
  - File cataloguing.
- Added backend-confirmed task-output inspection.
- Added task cancellation controls.

### Changed

- Removed unsupported SSE, start, pause, and stop assumptions from the dashboard.
- Changed the default `npm start` entry point to `server.js`.
- Retained the separate orchestration CLI through `npm run start:cli`.
- Documented local-only defaults, runtime requirements, and public-exposure restrictions.

—

## Versioning Policy

MedOrbits Local Agent follows [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html).

| Version component | Increment when |
|—|—|
| MAJOR | An incompatible API, configuration, runtime, or file-format change is introduced. |
| MINOR | Backward-compatible functionality is added. |
| PATCH | Backward-compatible bug fixes, reliability improvements, or security corrections are released. |

### Release Naming

Release versions use the following format:

`MAJOR.MINOR.PATCH`

Examples:

- `1.0.0` — Initial stable release.
- `1.1.0` — Backward-compatible feature release.
- `1.1.1` — Backward-compatible maintenance release.
- `2.0.0` — Release containing incompatible changes.

### Changelog Maintenance Rules

- Keep the `[Unreleased]` section at the beginning.
- Use ISO 8601 dates for published releases.
- Document user-visible changes and important internal changes.
- Record security improvements without disclosing exploitable details.
- Identify breaking changes and migration requirements explicitly.
- Move completed Unreleased entries into the appropriate release when publishing.
- Keep version references consistent with package metadata and release tags.
- Do not describe planned functionality as completed functionality.

—

## Release Management

Every release should pass the project’s applicable validation and review processes before publication.

### Release Preparation

1. Review all changes since the previous release.
2. Confirm that documented features exist in the implementation.
3. Update the version in the applicable package metadata.
4. Synchronize package lockfiles using npm.
5. Update this changelog.
6. Review configuration and environment-variable documentation.
7. Execute the applicable automated validation and test suites.
8. Review security-sensitive changes.
9. Confirm that no unintended deployment, publication, or Git push operation is triggered.

### Release Verification

Before tagging a release:

- Verify runtime compatibility.
- Verify dependency consistency.
- Verify API and dashboard compatibility.
- Confirm the changelog and package versions agree.
- Review the final Git diff.
- Confirm that generated files, secrets, and local runtime state are excluded.

—

## Release Checklist

### Code Quality and Validation

- [ ] Validate Python syntax.
- [ ] Validate JavaScript syntax.
- [ ] Validate JSON configuration files.
- [ ] Validate JSON Schema definitions.
- [ ] Validate shell scripts.
- [ ] Run repository security checks.
- [ ] Run automated tests.
- [ ] Review linting and formatting results.

### Runtime and Integration

- [ ] Verify Node.js runtime requirements.
- [ ] Verify Python runtime requirements.
- [ ] Verify dashboard API compatibility.
- [ ] Verify all allowlisted Python utility scripts.
- [ ] Verify task execution and cancellation behavior.
- [ ] Verify timeout and concurrency limits.
- [ ] Verify graceful shutdown behavior.

### Dependencies and Configuration

- [ ] Verify `package.json` and `package-lock.json` consistency.
- [ ] Verify `requirements.txt` and `pyproject.toml` consistency.
- [ ] Review environment-variable documentation.
- [ ] Verify configuration defaults and validation.
- [ ] Review CORS and authentication settings.
- [ ] Confirm sensitive values are not exposed in logs or public endpoints.

### Security and Repository Hygiene

- [ ] Confirm that no secrets or generated runtime files are committed.
- [ ] Review filesystem path-confinement controls.
- [ ] Review backup-script permissions and execution scope.
- [ ] Review Git staging and commit safeguards.
- [ ] Confirm that no unintended deployment or push occurs.
- [ ] Document known limitations and migration requirements.

### Release Approval

- [ ] Confirm the release version matches package metadata.
- [ ] Confirm the changelog accurately describes the release.
- [ ] Review Git changes before creating a release commit.
- [ ] Confirm all required CI checks have passed.
- [ ] Approve the release before publishing tags or artifacts.

—

## Security Reporting

Security vulnerabilities must be reported through the project’s designated private security-reporting channel.

**Do not publish the following information in public issues or changelog entries:**

- API tokens, passwords, or credentials.
- Private keys, certificates, or authentication material.
- Sensitive repository contents.
- Exploit instructions or unpatched vulnerability details.
- Personal or confidential information.

If a private reporting channel has not yet been configured, establish and verify one before publishing security-reporting instructions.

Security reports should include, where safe and appropriate:

- A concise vulnerability description.
- The affected component and version.
- Reproduction conditions.
- Potential impact.
- Suggested remediation, if known.

Do not include live credentials or sensitive production data in a security report.

—

## Compatibility and Maintenance

The Local Agent is maintained as a repository-local service. Its runtime, dependencies, configuration, and integrations must be reviewed together when changes are introduced.

### Compatibility Requirements

- Maintain compatibility with the Node.js version declared by the applicable package metadata.
- Maintain compatibility with the Python version declared by project configuration.
- Keep API contracts synchronized between the HTTP server and dashboard.
- Keep CLI commands consistent with the registered task handlers.
- Keep schemas synchronized with the data structures they validate.
- Keep dependency manifests and lockfiles consistent.

### Maintenance Principles

- Prefer explicit allowlists over unrestricted execution.
- Apply bounded resource limits to externally supplied input.
- Keep filesystem operations within approved repository boundaries.
- Avoid exposing sensitive runtime information.
- Preserve backward compatibility where practical.
- Document migration requirements when compatibility cannot be maintained.

—

**End of Changelog**

Maintained as part of the MedOrbits Local Agent project.
