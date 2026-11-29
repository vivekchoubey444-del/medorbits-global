
# Changelog — MedOrbits Local Agent

All notable changes to the MedOrbits Local Agent are documented in this file.

This project follows a versioned release process based on Semantic Versioning.
Dates use ISO 8601 format (`YYYY-MM-DD`).
Unreleased changes are listed first.

—

## [Unreleased]

### Added
- Additional repository validation and diagnostic improvements.
- Improved developer documentation and release procedures.

### Security
- Continued review of local API authentication and filesystem boundaries.
- Continued improvements to secret detection and safe repository operations.

—

## [1.2.0] - 2026-11-29

### Added
- Added standalone Node.js HTTP server at `server.js`.
- Added API endpoints for agent status, configuration, task history, task submission, audit, syntax checks, and cancellation.
- Added bounded task queue with configurable concurrency.
- Added task execution timeouts and graceful shutdown.
- Added allowlisted Python utility execution without shell invocation.
- Added static dashboard file serving from the public directory.
- Added configurable CORS origin allowlisting.
- Added optional bearer-token authentication.
- Added public configuration endpoint with feature and resource limits.
- Added `FAST.sh` concurrent repository verification launcher.
- Added `COMMIT.sh` safe Git commit helper.
- Added Python dependency configuration in `requirements.txt`.
- Added Python project metadata and development tooling in `pyproject.toml`.
- Added ESLint 9 flat configuration in `eslint.config.mjs`.
- Added Git lockfile synchronization and verification documentation.

### Security
- Restricted Python task execution to predefined utility scripts.
- Disabled arbitrary shell execution.
- Required an API token for non-loopback server binding.
- Added minimum API token length checks for network exposure.
- Added request-body size limits and JSON validation.
- Added task output and task-history bounds.
- Added static-file path validation and real-path containment checks.
- Added protection against serving files through symlinks outside the public directory.
- Added security response headers.
- Added temporary-index support for Git commit dry runs.
- Added secret-looking filename exclusions during automatic staging.
- Added staged-diff checks for common private-key and token patterns.
- Avoided writing Python bytecode during the commit helper’s syntax validation.

### Changed
- Standardized the Node.js HTTP server on CommonJS for compatibility with `require()` and `module.exports`.
- Updated the local server version to `1.1.0`.
- Updated the ESLint configuration to support Node.js, browser, and test files.
- Added configurable Python executable selection.
- Added configurable task, request, and shutdown timeouts.
- Improved task lifecycle and cancellation handling.
- Improved error handling and structured runtime logging.
- Updated Git commit workflow to require explicit interactive confirmation.
- Improved validation reporting and failure exit codes.

### Fixed
- Improved timeout handling for child processes.
- Improved cleanup of completed and cancelled tasks.
- Fixed dry-run staging behavior by using a temporary Git index.
- Prevented static-file symlink traversal outside the public directory.
- Improved request URL parsing without trusting the incoming Host header.
- Improved handling of malformed request bodies and unsupported methods.
- Improved handling of unavailable Python utility scripts.
- Prevented accidental empty commits.
- Improved handling of existing staged changes.

### Known limitations
- Task history is stored in memory and is lost when the server restarts.
- The HTTP server requires the four allowlisted Python utility scripts to exist.
- The dashboard requires compatible files in the `public/` directory.
- The server does not implement arbitrary file modification, deployment, or Git push operations.
- CORS is not a replacement for authentication.
- Loopback access without a token assumes the local machine is trusted.
- The security scanner and secret detection patterns are heuristic.
- Static-file serving does not provide a complete production-grade reverse-proxy or TLS configuration.
- The Python package configuration requires an importable package structure matching its package-discovery settings.
- The dependency lockfile must be generated from the actual `package.json` using npm.
- SQLite-backed offline functionality, where used by the Python agent, remains separate from the Node.js server task history.

—

## [1.1.0] - 2026-10-29

### Added
- Improved standalone `agent.py` repository utility.
- Added escaped HTML scaffold metadata to prevent unsafe markup injection.
- Added reusable validation and inventory commands.
- Added explicit apply controls for scaffold generation.
- Added repository utility tools for validation, inventory, and file cataloguing.
- Added JSON specification support for controlled file generation.
- Added dry-run planning for file creation and scaffolding.
- Added repository-relative path validation and symbolic-link checks.
- Added timestamped backups before replacing existing files.
- Added Python and JSON syntax validation.
- Added HTML local-reference checks.
- Added read-only security scanning utilities.
- Added shared JavaScript helpers for path validation, task normalization, and secret redaction.
- Added environment configuration template for local development.
- Added Git ignore rules for secrets, caches, runtime state, and generated reports.
- Added dashboard structure for status, tasks, activity, and health views.

### Security
- Disabled arbitrary shell execution by default.
- Disabled file writes and deletions by default in the agent configuration.
- Restricted generation specifications to a bounded number of entries.
- Added output-size limits for generated files.
- Added exclusions for dependency directories, caches, and Git metadata.
- Added warnings for missing local HTML references.
- Documented that local AI providers must not receive private repository content without explicit authorization.
- Added sensitive-filename checks for generated outputs.
- Added bounded specification and generated-file sizes.
- Added repository containment checks and rejection of symbolic-link paths.
- Added temporary-file writes to reduce partial-write risk.
- Added backup creation before replacing existing files.

### Changed
- Standardized the Local Agent on Python’s standard library for baseline repository tools.
- Added explicit command-line options for planning and applying scaffolds.
- Added structured error messages and non-zero exit codes for failed checks.
- Improved validation and inventory command behavior.

### Fixed
- Improved error handling for invalid JSON specifications.
- Added HTML checks for missing local references and repository path escapes.
- Clarified the distinction between preview and write operations.

### Known limitations
- The dashboard requires a compatible server implementation and API routes.
- The security scanner is heuristic and cannot guarantee that a repository contains no secrets or vulnerabilities.
- HTML reference checking does not replace a full browser or accessibility test.
- File-generation checks cannot eliminate every filesystem race condition.
- Long-running Python operations cannot safely interrupt non-cooperative code merely by timing out a parent operation.
- Environment variables must be wired into the actual configuration loader; example variables alone do not configure the application.

—

## [1.0.0] - 2026-10-29

### Added
- Initial Local Agent configuration and utility structure.
- Initial repository inspection, validation, and cataloguing utilities.
- Initial dashboard HTML, CSS, and JavaScript integration.
- Initial safe-mode defaults and local development documentation.

—

## Dashboard Integration Update — 2026-11-01

### Added
- Replaced the simulated dashboard with a real API-connected dashboard served from `public/index.html`.
- Added live polling for server status, configuration, and task history.
- Connected the four server-allowlisted operations:
  - Repository validation.
  - Security audit.
  - Syntax check.
  - File catalog.
- Added backend-confirmed task output inspection and cancellation controls.

### Changed
- Removed unsupported SSE/start/pause/stop assumptions from the dashboard.
- Changed the default `npm start` entry point to `server.js`.
- Retained the separate orchestration CLI as `npm run start:cli`.
- Documented local-only defaults, runtime requirements, and public-exposure restrictions.

—

## Versioning Policy

This project follows Semantic Versioning:

- **MAJOR** — Incompatible API, configuration, or file-format changes.
- **MINOR** — Backward-compatible functionality.
- **PATCH** — Backward-compatible fixes and security improvements.

Release version format:

`MAJOR.MINOR.PATCH`

## Release Checklist

- [ ] Validate Python syntax.
- [ ] Validate JavaScript syntax.
- [ ] Validate JSON configuration files.
- [ ] Validate shell scripts.
- [ ] Run repository security checks.
- [ ] Run automated tests.
- [ ] Verify dashboard API compatibility.
- [ ] Verify all allowlisted Python utility scripts.
- [ ] Verify Node.js and Python runtime requirements.
- [ ] Verify `package.json` and `package-lock.json` consistency.
- [ ] Verify `requirements.txt` and `pyproject.toml` consistency.
- [ ] Review environment-variable documentation.
- [ ] Check that no secrets or generated runtime files are committed.
- [ ] Document known limitations and migration requirements.
- [ ] Confirm the release version matches package metadata.
- [ ] Review Git changes before creating a release commit.
- [ ] Confirm that no unintended deployment or push occurs.

## Security Reporting

Do not publish credentials, access tokens, private keys, or sensitive repository data in issues or changelog entries.

Report security issues through the project’s designated private reporting channel.

If no private reporting channel has been configured, establish one before publishing security-reporting instructions.
