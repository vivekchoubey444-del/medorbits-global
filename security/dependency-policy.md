MedOrbits — Dependency Security Policy

Document ID: MO-SEC-DEP-001
Version: 1.0.0
Status: Proposed policy
Owner: MedOrbits Engineering & Security
Effective Date: 2026-12-13
Review Frequency: Quarterly and after significant security incidents

⸻

1. Purpose

This policy defines mandatory security requirements for selecting, installing, maintaining, auditing, and deploying third-party software dependencies used by MedOrbits.

Its objectives are to:

* Reduce vulnerabilities introduced through direct and transitive dependencies.
* Prevent malicious, compromised, abandoned, or untrusted packages from entering the codebase.
* Maintain reproducible and auditable dependency installations.
* Establish consistent vulnerability remediation deadlines.
* Protect production systems, application data, credentials, and user information.
* Integrate dependency security into continuous integration and release workflows.

2. Scope

This policy applies to all MedOrbits repositories, applications, services, workers, scripts, build systems, and deployment environments.

It covers:

* Runtime dependencies.
* Development and testing dependencies.
* Transitive dependencies.
* Optional and peer dependencies.
* Build tools, CLI utilities, and code generators.
* Container base images and operating-system packages.
* GitHub Actions and other CI/CD dependencies.
* External packages downloaded or executed during builds and deployments.

Every team member and automated process that introduces or updates a dependency must comply.

3. Dependency Management Principles

All dependencies MUST satisfy the following principles:

1. Necessity: Install only packages required by documented application functionality.
2. Trust: Prefer established publishers and packages with verifiable maintenance history.
3. Integrity: Use committed lockfiles and reproducible installation commands.
4. Maintenance: Avoid abandoned or unsupported packages.
5. Least privilege: Minimize package permissions, installation scripts, and runtime capabilities.
6. Transparency: Record dependency changes through reviewed commits and pull requests.
7. Continuous monitoring: Scan dependencies throughout development and production maintenance.
8. Reversibility: Maintain a documented rollback path for dependency upgrades.

A package must not be added solely for convenience when an existing supported platform capability can perform the same task safely.

4. Approved Runtime Baseline

MedOrbits JavaScript and Node.js projects MUST declare supported runtime requirements in their package manifests.

The root application baseline is Node.js >=22.13.0 and npm >=10.8.0, unless an approved service-specific configuration defines a stricter or different compatible requirement.

The API package may maintain its separately declared runtime baseline. Service-specific requirements MUST NOT be silently overridden by root configuration.

Requirements:

* Use supported, security-maintained Node.js releases.
* Pin CI and container runtimes to an explicitly selected major or supported release.
* Keep .nvmrc, package engines, Docker images, and CI configuration consistent.
* Review runtime upgrades before production deployment.
* Do not use end-of-life Node.js versions in production.

5. Package Selection Requirements

Before adding a dependency, the author MUST evaluate:

* Whether the package is necessary.
* Whether the package is actively maintained.
* Whether the package has a credible security history.
* Whether its license is compatible with MedOrbits.
* Whether its publisher and package identity are authentic.
* Whether the package introduces native binaries or installation scripts.
* Whether it creates excessive transitive dependencies.
* Whether a safer or smaller alternative exists.
* Whether its supported Node.js versions match the target environment.

The following are prohibited without documented security approval:

* Packages with known malicious behavior.
* Packages from unverified or impersonating publishers.
* Packages with unresolved critical vulnerabilities.
* Abandoned packages with no acceptable maintenance alternative.
* Dependencies obtained from unofficial mirrors without integrity verification.
* Git or URL dependencies that do not reference an immutable commit or verifiable release.
* Packages whose license or distribution terms are incompatible with the project.

Package names MUST be checked carefully to avoid typosquatting and dependency confusion.

6. Versioning and Lockfile Integrity

All deployable Node.js applications MUST commit the appropriate lockfile.

For npm projects:

* package-lock.json MUST be tracked in Git.
* Lockfiles MUST be updated together with intentional dependency changes.
* Production installations MUST use npm ci where applicable.
* CI MUST fail when the manifest and lockfile are inconsistent.
* Lockfile changes MUST be reviewed in pull requests.
* Dependency versions MUST NOT be updated by manually editing lockfile contents.
* Lockfile integrity metadata MUST be preserved.
* Lockfiles MUST NOT be excluded through .gitignore.

Avoid unbounded version declarations such as *, latest, or unrestricted Git references in production dependency manifests.

Use deliberate version ranges and lockfile-resolved versions. Pinning a dependency does not remove the need for security updates.

6.1 Reproducible installation

Use:

npm ci

For production-only installation:

npm ci —omit=dev

Installation flags MUST be consistent with the lockfile-generation process.

Do not disable lifecycle scripts globally without evaluating package requirements. If scripts are disabled for security reasons, explicitly identify and safely handle packages that require approved installation steps.

7. Vulnerability Severity and Remediation

MedOrbits uses vulnerability severity, exploitability, exposure, and business impact to prioritize remediation.

Severity	Required response	Target remediation
Critical	Immediate security assessment and mitigation	Within 24 hours
High	Prioritized remediation	Within 7 calendar days
Moderate	Planned remediation	Within 30 calendar days
Low	Routine maintenance	Within 90 calendar days

These are maximum target periods, not permission to delay an urgent fix.

7.1 Risk assessment

Security reviews MUST consider:

* CVSS severity and vulnerability details.
* Whether a public exploit exists.
* Whether exploitation is known or suspected.
* Whether the affected dependency is reachable in MedOrbits.
* Whether the vulnerable functionality is enabled.
* Whether the dependency runs in production.
* Whether sensitive data or privileged operations are exposed.
* Whether a patched release or safe mitigation is available.

A vulnerability must not be dismissed solely because a scanner labels it development-only or because exploitation has not yet been observed.

7.2 Unavailable fixes

If no patched version exists:

1. Record the vulnerability and affected package.
2. Assess application exposure and exploitability.
3. Apply a safe mitigation, if available.
4. Restrict or disable the affected functionality where necessary.
5. Create a tracked remediation issue.
6. Assign an accountable owner and review date.
7. Obtain documented security approval for any temporary exception.

Critical and high-risk exposures MUST be escalated immediately.

8. Mandatory Security Scanning

Dependency scanning MUST be included in the development and release process.

Approved scanning mechanisms may include:

* npm audit for npm dependency vulnerability reports.
* GitHub Dependabot alerts and security updates.
* GitHub dependency review for pull requests.
* Software composition analysis (SCA) tools.
* Container image vulnerability scanners.
* Software bill of materials (SBOM) generation and analysis.
* Secret scanning and repository security scanning.

Recommended commands:

npm audit
npm audit —omit=dev
npm audit —json

The production dependency audit MUST be run separately where appropriate.

CI MUST:

* Detect vulnerable direct and transitive dependencies.
* Report the affected package and dependency path.
* Fail according to the configured security severity threshold.
* Preserve machine-readable reports where supported.
* Avoid printing credentials, tokens, or private registry configuration.
* Distinguish scanner errors from successful scans with findings.

A successful scan execution does not mean the dependency tree is vulnerability-free.

9. Automated Dependency Updates

Dependabot or an equivalent approved dependency automation tool SHOULD be configured for:

* npm dependencies.
* GitHub Actions.
* Container images.
* Supported infrastructure dependencies.

Automated updates MUST:

1. Use pull requests rather than direct production changes.
2. Respect repository branch protection.
3. Run required validation and security checks.
4. Include readable dependency-change information.
5. Receive human review where required by repository policy.
6. Avoid automatic merging of security-sensitive production changes unless a separately approved, tested automation policy explicitly permits it.

Security updates should receive higher priority than routine version updates.

10. Dependency Change Review

Every dependency addition, removal, or upgrade MUST be reviewable.

Pull requests SHOULD document:

* Package name and purpose.
* Previous and proposed versions.
* Direct or transitive dependency status.
* Security advisories, if applicable.
* License changes, if applicable.
* Lockfile changes.
* Compatibility or migration considerations.
* Relevant test and build results.

Reviewers MUST inspect unexpected dependency-tree changes, new install scripts, native binaries, new publishers, and unexpected registry sources.

11. Lifecycle Scripts and Package Execution

Package installation scripts can execute arbitrary code during dependency installation.

MedOrbits MUST:

* Review newly introduced packages with lifecycle scripts.
* Avoid unnecessary installation-time code execution.
* Use controlled CI environments with restricted credentials.
* Avoid exposing production secrets during dependency installation.
* Review preinstall, install, postinstall, prepare, and related scripts.
* Verify native binaries and downloaded artifacts.
* Use explicit approvals for packages that require exceptional installation behavior.

Do not run untrusted package scripts locally or in CI with privileged credentials.

12. Private Registries and Authentication

Private registry credentials MUST be stored in approved secret-management systems.

Requirements:

* Never commit registry tokens or credentials.
* Never place credentials directly in package manifests or lockfiles.
* Use least-privilege, short-lived credentials where supported.
* Restrict publishing permissions.
* Protect .npmrc files containing authentication configuration.
* Review registry URL changes.
* Use HTTPS for package registry communication.
* Rotate credentials immediately if exposure is suspected.

Public package installation MUST NOT silently fall back to an untrusted registry.

13. GitHub Actions and CI/CD Dependencies

GitHub Actions and reusable workflows are part of the software supply chain.

MedOrbits MUST:

* Prefer trusted publishers and maintained actions.
* Pin third-party actions to full commit SHAs where practical.
* Review action source and requested permissions.
* Restrict workflow token permissions using least privilege.
* Avoid executing untrusted pull-request code with privileged secrets.
* Monitor action updates and security advisories.
* Review reusable workflow changes.
* Protect release and deployment credentials.

Workflow permissions MUST be explicitly declared whenever possible.

14. Container and Operating-System Dependencies

Container images and operating-system packages MUST be included in supply-chain security reviews.

Requirements:

* Prefer official and maintained base images.
* Use supported Node.js image releases.
* Scan images for known vulnerabilities.
* Keep operating-system packages updated.
* Avoid unnecessary packages and utilities in production images.
* Run application processes as non-root users where practical.
* Avoid embedding secrets in image layers.
* Use reproducible image build inputs.
* Record the base image and build version used for production releases.

A clean npm audit does not establish that a container image is secure.

15. Software Bill of Materials (SBOM)

For production releases, MedOrbits SHOULD generate an SBOM using a recognized format such as:

* CycloneDX.
* SPDX.

The SBOM SHOULD include:

* Package name and version.
* Package ecosystem.
* Dependency relationships.
* License information where available.
* Package identifiers and integrity information where supported.
* Build or release association.

SBOM files MUST be stored as release artifacts or in an approved internal location.

Do not publish confidential internal dependency information without authorization.

16. Exceptions and Risk Acceptance

Exceptions MUST be limited, documented, and time-bound.

Every exception MUST contain:

* Affected package and version.
* Vulnerability or policy requirement.
* Technical justification.
* Risk assessment.
* Compensating controls.
* Responsible owner.
* Approval authority.
* Expiration date.
* Remediation plan.

An exception MUST NOT be treated as a permanent vulnerability waiver.

Expired exceptions MUST be reassessed and either remediated or formally renewed.

Critical vulnerabilities MUST NOT receive routine waivers for convenience.

17. Security Incident Response

A suspected compromised or malicious dependency MUST trigger an immediate security review.

The response process MUST include:

1. Identify affected package versions and applications.
2. Determine affected branches, builds, and deployed releases.
3. Stop further installations or deployments when necessary.
4. Remove or isolate the affected dependency.
5. Upgrade to a verified safe release or apply an approved mitigation.
6. Review CI/CD logs and package installation activity.
7. Rotate exposed credentials and secrets.
8. Assess possible unauthorized access or data exposure.
9. Preserve relevant evidence and audit logs.
10. Document remediation and recovery actions.

If compromise is suspected, do not rely exclusively on a clean scan after upgrading.

18. CI/CD Release Gate

A production release MUST NOT proceed when any of the following conditions apply:

* Required lockfile is missing or inconsistent.
* Dependency installation fails.
* Required security scanning has not completed.
* An unapproved critical vulnerability remains.
* A high-severity vulnerability exceeds its remediation deadline without an approved exception.
* A prohibited package or untrusted registry is detected.
* Required tests or build validation fail.
* A dependency change bypasses mandatory review.
* Required release artifacts cannot be verified.

Security gates MUST report actionable failure details without disclosing secrets.

19. Audit Evidence and Reporting

MedOrbits SHOULD retain:

* Dependency manifests and lockfiles.
* Dependency audit reports.
* Pull-request review records.
* Vulnerability remediation issues.
* Approved exception records.
* SBOM release artifacts.
* Container scan results.
* Relevant CI/CD security logs.

Reports MUST identify the scan date, tool, scope, result, and unresolved findings.

Retention periods MUST follow the applicable repository and organizational records policies.

20. Roles and Responsibilities

Role	Responsibility
Developer	Select, update, and document dependencies securely
Reviewer	Examine dependency changes and lockfile modifications
Repository maintainer	Enforce branch protection and CI requirements
Security owner	Assess vulnerabilities and approve documented exceptions
Release owner	Verify security gates before production deployment
Automation	Run repeatable dependency and supply-chain checks

Responsibilities may be assigned to the same individual in a small team, but approval and accountability MUST remain documented.

21. Compliance and Enforcement

Failure to follow this policy may result in:

* Rejection of a dependency-related pull request.
* Blocking of a production release.
* Removal of an unapproved package.
* Revocation of compromised credentials.
* Mandatory remediation work.
* A security incident review.

All production-bound repositories MUST implement the applicable controls.

22. Policy Maintenance

This document MUST be reviewed at least quarterly and whenever a significant change occurs in:

* Node.js or npm security requirements.
* Dependency management practices.
* GitHub security features.
* Container infrastructure.
* Applicable legal or licensing requirements.
* MedOrbits application architecture.
* Threat intelligence or supply-chain attack patterns.

Changes MUST be reviewed and versioned through the repository’s normal governance process.

⸻

23. Implementation Checklist

* [ ]	Node.js and npm versions declared and consistent.
* [ ]	Dependency manifests reviewed.
* [ ]	Lockfiles committed and validated.
* [ ]	npm ci used for reproducible CI installation.
* [ ]	Runtime and development dependency audits configured.
* [ ]	Dependabot or equivalent update automation enabled.
* [ ]	GitHub Actions dependencies reviewed and pinned appropriately.
* [ ]	Lifecycle scripts reviewed.
* [ ]	Registry credentials protected.
* [ ]	Container image scanning configured.
* [ ]	Vulnerability remediation tracking implemented.
* [ ]	Security exceptions documented and time-bound.
* [ ]	Production release security gates enforced.
* [ ]	SBOM generation evaluated for production releases.
* [ ]	Incident response procedure documented.

End of Policy

Document ID: MO-SEC-DEP-001
Classification: Internal Engineering & Security Policy
Owner: MedOrbits Engineering & Security