# MedOrbits Local Agent — Changelog

All notable changes to the MedOrbits Local Agent are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0),
and versioning follows Semantic Versioning where applicable.

## [Unreleased]

### Planned
- Align dashboard, API client and backend endpoint contracts.
- Add automated configuration validation.
- Add integration tests for task lifecycle operations.
- Improve task dependency failure and recovery reporting.
- Add structured security audit reports.
- Improve runtime health diagnostics.
- Add API authentication and CSRF integration tests.

—

## [3.1.0] - 2026-12-19

### Added
- Added `AGENT_API_URL` for the Python API client.
- Added `AGENT_API_TOKEN` configuration placeholder.
- Added `AGENT_API_TIMEOUT` configuration.
- Added environment validation configuration.
- Added explicit API client configuration documentation.
- Expanded production security configuration guidance.

### Changed
- Updated environment template version to `3.1.0`.
- Updated application version to `3.1.0`.
- Updated HTTP user-agent version to `3.1.0`.
- Improved configuration documentation for local-first operation.
- Clarified API listener and application listener alignment.
- Clarified that feature flags require backend implementation.
- Improved documentation for SSRF, redirect and private-network protections.
- Clarified production cookie and secret requirements.

### Security
- Retained read-only repository diagnostics as the default.
- Retained disabled shell and arbitrary command execution.
- Retained disabled automatic package installation.
- Retained disabled Git write and deployment operations.
- Retained fail-closed security configuration.
- Reinforced secret masking and credential-handling requirements.
- Clarified that API authentication and authorization must be enforced server-side.

### Documentation
- Updated `.env.example` configuration documentation.
- Documented API client environment variables.
- Documented production configuration expectations.

—

## [3.0.0] - 2026-12-16

### Added
- Introduced the MedOrbits Local Agent v3 configuration baseline.
- Added application runtime configuration.
- Added Node.js runtime configuration.
- Added offline, online and automatic execution mode settings.
- Added task execution policy configuration.
- Added AI provider configuration.
- Added local AI runtime configuration.
- Added API server configuration.
- Added authentication and session configuration.
- Added CSRF protection configuration.
- Added database configuration.
- Added cache and Redis configuration.
- Added task queue and worker configuration.
- Added local storage configuration.
- Added document processing configuration.
- Added external integration configuration.
- Added network policy configuration.
- Added rate limiting configuration.
- Added security control configuration.
- Added structured logging configuration.
- Added monitoring and health-check configuration.
- Added Python runtime configuration.
- Added resource limits.
- Added feature flags.
- Added development and testing configuration.
- Added shutdown and task recovery configuration.

### Security
- Established read-only diagnostics as the default execution policy.
- Disabled arbitrary shell access.
- Disabled arbitrary command execution.
- Disabled automatic package installation.
- Disabled Git write operations.
- Disabled deployment operations.
- Disabled automatic file mutation.
- Added explicit task approval configuration.
- Added path traversal protection configuration.
- Added secret masking configuration.
- Added TLS verification configuration.
- Added production secret validation settings.
- Added fail-closed security policy.

### Documentation
- Established the `.env.example` setup procedure.
- Documented local-first execution principles.
- Documented the separation between configuration and implementation.
- Documented credential and secret-management requirements.

—

## Versioning Policy

MedOrbits Local Agent uses the following versioning convention:

| Version component | Meaning |
|—|—|
| MAJOR | Breaking changes to configuration, API contracts or execution behavior |
| MINOR | Backward-compatible functionality and configuration additions |
| PATCH | Backward-compatible fixes and documentation corrections |

## Change Categories

- **Added** — New functionality.
- **Changed** — Changes to existing functionality.
- **Deprecated** — Features scheduled for removal.
- **Removed** — Removed functionality.
- **Fixed** — Bug fixes.
- **Security** — Security-related changes.

## Release Integrity

- Every release must identify its version and release date.
- Breaking configuration changes must be documented.
- Security-sensitive changes must include appropriate validation.
- API contract changes must document affected endpoints and clients.
- Changelog entries must describe actual changes, not planned or assumed functionality.
- Unreleased items must not be represented as completed features.

—

[Unreleased]: https://github.com/vivekchoubey366-dot/MedOrbits/compare/v3.1.0...HEAD
[3.1.0]: https://github.com/vivekchoubey366-dot/MedOrbits/releases/tag/v3.1.0
[3.0.0]: https://github.com/vivekchoubey366-dot/MedOrbits/releases/tag/v3.0.0
