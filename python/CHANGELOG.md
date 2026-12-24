# Changelog

All notable changes to the MedOrbits Python project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Planned improvements to Python automation and repository maintenance.
- Additional dependency audit reporting and validation capabilities.
- Improved integration between dependency inventories, SBOM records, license records and historical audit archives.
- Additional integrity and provenance verification capabilities.

### Changed
- Planned improvements to reporting consistency and repository governance.
- Continued standardization of configuration and metadata registries.

### Security
- Security improvements remain subject to implementation, testing and verification.

—

## [3.2.3] - YYYY-MM-DD

### Changed
- Upgraded package metadata and project manifest configuration.
- Standardized package identity and version metadata.
- Documented Node.js and npm engine compatibility requirements.
- Retained ECMAScript module configuration.
- Improved package manifest governance and validation metadata.

### Security
- Retained private package publication restrictions.
- Documented lockfile integrity and dependency installation requirements.

### Notes
- This release entry documents the intended metadata upgrade.
- Replace the placeholder release date with the actual release date.
- Confirm that `package.json`, the package manifest and `package-lock.json` are synchronized before release.

—

## [3.2.2] - Previous release

### Added
- Initial package metadata baseline for the `medorbits-python` project.
- Node.js engine compatibility configuration.
- npm package manager version declaration.
- ECMAScript module configuration.

### Changed
- Established the MedOrbits Global project description.
- Declared the package as private.
- Defined the package license as `UNLICENSED`.

—

## Versioning Policy

MedOrbits uses Semantic Versioning:

`MAJOR.MINOR.PATCH`

- **MAJOR:** Incompatible changes to existing interfaces or behavior.
- **MINOR:** Backward-compatible functionality additions.
- **PATCH:** Backward-compatible bug fixes and maintenance updates.

## Change Categories

Changes should be recorded under the following categories where applicable:

- **Added:** New features or capabilities.
- **Changed:** Changes to existing functionality.
- **Deprecated:** Features scheduled for removal.
- **Removed:** Removed features or functionality.
- **Fixed:** Bug fixes.
- **Security:** Security-related improvements and fixes.

## Release Management

1. Confirm the intended release version.
2. Update package metadata and version references.
3. Synchronize `package.json` and `package-lock.json`.
4. Run applicable automated tests and validation checks.
5. Review dependency and security audit results.
6. Verify generated reports and relevant integrity records.
7. Update this changelog with the actual release date.
8. Commit the release changes and create the corresponding Git tag.

## Documentation Integrity

- Changelog entries must describe actual changes.
- Planned changes must remain under `Unreleased`.
- Do not record an item as completed until implementation evidence exists.
- Do not invent release dates, test results, security fixes or deployment outcomes.
- Historical release entries must not be silently rewritten.
- Corrections to published release records should be documented transparently.

—

[Unreleased]: https://github.com/medorbits/medorbits-python/compare/v3.2.3...HEAD
[3.2.3]: https://github.com/medorbits/medorbits-python/releases/tag/v3.2.3
[3.2.2]: https://github.com/medorbits/medorbits-python/releases/tag/v3.2.2
