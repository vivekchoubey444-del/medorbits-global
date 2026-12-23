# MedOrbits Global — Dependency Security Policy

**Document ID:** MO-SEC-DEP-001  
**Version:** 2.0.0  
**Status:** Proposed policy  
**Classification:** Internal Engineering & Security Policy  
**Owner:** MedOrbits Engineering & Security  
**Effective Date:** 2026-12-13  
**Review Frequency:** Quarterly and after significant security incidents  
**Supersedes:** MO-SEC-DEP-001 v1.0.0

—

## 1. Purpose

This policy establishes mandatory security requirements for selecting, introducing, installing, maintaining, auditing, and deploying third-party software dependencies across MedOrbits Global.

Its objectives are to:

- Reduce vulnerabilities introduced through direct and transitive dependencies.
- Prevent malicious, compromised, abandoned, or untrusted packages from entering the codebase.
- Maintain reproducible and auditable dependency installations.
- Establish consistent vulnerability assessment and remediation deadlines.
- Protect production systems, application data, credentials, and user information.
- Integrate dependency security into development, CI/CD, containerization, and release workflows.
- Improve software supply-chain integrity and incident response readiness.

## 2. Scope

This policy applies to all MedOrbits repositories, applications, services, workspaces, workers, scripts, build systems, containers, and deployment environments.

It covers:

- Runtime dependencies.
- Development and testing dependencies.
- Optional and peer dependencies.
- Direct and transitive dependencies.
- npm workspace dependencies.
- Build tools, CLI utilities, and code generators.
- Node.js and other language runtimes.
- GitHub Actions and reusable workflows.
- Container base images and operating-system packages.
- Private and public package registries.
- External packages downloaded or executed during builds and deployments.
- Software used in local development, CI, staging, and production.

Every team member, contractor, repository maintainer, and automated process that introduces or updates a dependency MUST comply.

## 3. Dependency Management Principles

All dependencies MUST satisfy these principles:

1. **Necessity:** Install only packages required by documented functionality.
2. **Trust:** Prefer established publishers and packages with verifiable maintenance history.
3. **Integrity:** Use committed lockfiles and reproducible installation commands.
4. **Maintenance:** Avoid abandoned, unsupported, or unmaintained packages.
5. **Least privilege:** Minimize package permissions, installation scripts, and runtime capabilities.
6. **Transparency:** Record dependency changes through reviewed commits and pull requests.
7. **Continuous monitoring:** Scan dependencies throughout development and production maintenance.
8. **Reversibility:** Maintain a documented rollback path for dependency upgrades.
9. **Compatibility:** Verify compatibility with the target runtime, workspace, and deployment environment.
10. **Traceability:** Maintain sufficient dependency and build evidence to investigate supply-chain incidents.

A package MUST NOT be added solely for convenience when an existing supported platform capability can perform the same task safely.

## 4. MedOrbits Runtime and Architecture Baseline

### 4.1 Root JavaScript runtime

The root MedOrbits JavaScript application baseline is:

| Component | Baseline |
|—|—|
| Node.js | `>=22.19.0` |
| npm | `>=10.9.0` |
| Package manager | npm |
| Package manager declaration | `npm@10.9.0` |
| Module system | ECMAScript Modules (ESM) |
| Dependency installation | `npm ci` |
| Workspace management | npm workspaces |

The root package manifest, `.nvmrc`, container configuration, and CI runtime configuration MUST remain compatible with the approved runtime baseline.

The baseline MUST be revised when a runtime reaches end-of-life or no longer receives appropriate security maintenance.

### 4.2 Workspace and service-specific requirements

MedOrbits includes independently configured application components, including:

- Root Node.js application and Express API.
- `apps/web` frontend workspace using React, TypeScript, and Vite.
- Additional services, workers, scripts, and deployment components where configured.

Each independently deployable service MAY declare a stricter or different compatible runtime requirement.

Service-specific requirements MUST:

- Be explicitly declared in the relevant package manifest or runtime configuration.
- Be supported by the service’s dependencies.
- Be compatible with the corresponding build and deployment environment.
- Be documented when they differ from the root baseline.

Root configuration MUST NOT silently override a service-specific runtime requirement.

### 4.3 Runtime consistency

The following MUST be reviewed together when runtime requirements change:

- Root `package.json`.
- Workspace package manifests.
- `.nvmrc`.
- `package-lock.json`.
- Dockerfiles and container image tags.
- GitHub Actions runtime configuration.
- Deployment platform runtime settings.
- Runtime compatibility documentation.

Do not use end-of-life Node.js releases in production.

## 5. Package Selection Requirements

Before adding a dependency, the author MUST evaluate:

- Whether the package is necessary.
- Whether the package is actively maintained.
- Whether its publisher and package identity are authentic.
- Whether it has a credible security history.
- Whether its license is compatible with MedOrbits.
- Whether it introduces native binaries or installation scripts.
- Whether it creates excessive transitive dependencies.
- Whether a safer or smaller alternative exists.
- Whether its supported runtime versions match the target environment.
- Whether its maintenance and release history are acceptable.
- Whether the package accesses sensitive data, filesystem resources, networks, or credentials.

The following are prohibited without documented security approval:

- Packages with known malicious behavior.
- Packages from unverified or impersonating publishers.
- Packages with unresolved critical vulnerabilities.
- Abandoned packages without an acceptable maintenance justification.
- Dependencies obtained from unofficial mirrors without integrity verification.
- Git or URL dependencies that do not reference an immutable commit or verifiable release.
- Packages whose licensing or distribution terms are incompatible with the project.

Package names MUST be checked carefully to prevent typosquatting and dependency confusion.

New dependencies SHOULD be evaluated using package metadata, release history, advisory databases, publisher identity, and dependency-tree analysis.

## 6. Versioning and Lockfile Integrity

All deployable Node.js applications MUST commit the appropriate lockfile.

For npm projects:

- `package-lock.json` MUST be tracked in Git.
- Lockfiles MUST be updated together with intentional dependency changes.
- Production installations MUST use `npm ci` where applicable.
- CI MUST validate manifest and lockfile consistency.
- Lockfile changes MUST be reviewed in pull requests.
- Dependency versions MUST NOT be updated by manually editing lockfile contents.
- Lockfile integrity metadata MUST be preserved.
- Lockfiles MUST NOT be excluded through `.gitignore`.
- Dependency changes MUST NOT silently introduce unexpected registries or package sources.

Avoid unbounded dependency declarations such as:

- `*`
- `latest`
- Unrestricted Git references.
- Unversioned external URLs.

Use deliberate version ranges and lockfile-resolved versions. Pinning a dependency does not remove the need for security updates.

### 6.1 Reproducible installation

Standard installation:

```bash
npm ci
```

Production-only installation:

```bash
npm ci —omit=dev
```

Installation flags MUST be consistent with the lockfile-generation process.

Do not disable lifecycle scripts globally without evaluating package requirements. If scripts are disabled for security reasons, explicitly identify and safely handle packages that require approved installation steps.

CI MUST fail when a clean installation cannot be reproduced from the committed manifests and lockfile.

### 6.2 Workspace integrity

For npm workspaces:

- Root and workspace manifests MUST be reviewed together.
- Workspace dependency declarations MUST use intentional version requirements.
- Workspace lockfile changes MUST be generated using the approved npm version.
- Workspace-specific installation behavior MUST be tested.
- Root and workspace dependency versions MUST NOT be assumed to be interchangeable.
- Production deployment MUST install the dependency set required by the deployed service.

## 7. Vulnerability Severity and Remediation

MedOrbits prioritizes vulnerabilities using severity, exploitability, exposure, affected functionality, and business impact.

| Severity | Required response | Target remediation |
|—|—|—|
| Critical | Immediate assessment, escalation, and mitigation | Within 24 hours |
| High | Prioritized remediation | Within 7 calendar days |
| Moderate | Planned remediation | Within 30 calendar days |
| Low | Routine maintenance | Within 90 calendar days |

These are maximum target periods, not permission to delay urgent remediation.

The response clock begins when the vulnerability is identified or otherwise becomes known to the responsible team.

### 7.1 Risk assessment

Security reviews MUST consider:

- CVSS severity and vulnerability details.
- Public exploit availability.
- Known or suspected exploitation.
- Whether the affected dependency is reachable in MedOrbits.
- Whether vulnerable functionality is enabled.
- Whether the dependency runs in production.
- Whether sensitive data or privileged operations are exposed.
- Whether a patched release or safe mitigation is available.
- Whether the vulnerability affects build or deployment infrastructure.
- Whether the dependency is present in deployed artifacts.

A vulnerability MUST NOT be dismissed solely because a scanner labels it development-only or exploitation has not yet been observed.

### 7.2 Unavailable fixes

If no patched version exists:

1. Record the vulnerability and affected package.
2. Identify affected applications, versions, and dependency paths.
3. Assess application exposure and exploitability.
4. Apply a safe mitigation where available.
5. Restrict or disable affected functionality when necessary.
6. Create a tracked remediation issue.
7. Assign an accountable owner and review date.
8. Document compensating controls.
9. Obtain documented security approval for a temporary exception.

Critical and high-risk exposures MUST be escalated immediately.

### 7.3 Remediation verification

A vulnerability MUST NOT be marked resolved solely because a package manifest was modified.

Verification SHOULD include:

- Updated dependency resolution.
- Successful clean installation.
- Re-run vulnerability scanning.
- Relevant tests and build validation.
- Confirmation that the affected version is absent from the resulting production dependency tree.
- Review of deployed artifacts where the vulnerable version may already have been released.

## 8. Mandatory Security Scanning

Dependency scanning MUST be included in development and release processes.

Approved scanning mechanisms may include:

- `npm audit`.
- GitHub Dependabot alerts and security updates.
- GitHub dependency review.
- Software composition analysis (SCA) tools.
- Container image vulnerability scanners.
- Software bill of materials (SBOM) generation and analysis.
- Secret scanning.
- Repository security scanning.

Recommended commands:

```bash
npm audit
npm audit —omit=dev
npm audit —json
npm audit —audit-level=high
```

The production dependency audit MUST be run separately where appropriate.

### 8.1 CI scanning requirements

CI MUST:

- Detect vulnerable direct and transitive dependencies.
- Report affected packages and dependency paths.
- Apply configured severity thresholds.
- Preserve machine-readable reports where supported.
- Distinguish scanner execution failures from successful scans with findings.
- Avoid printing credentials, tokens, and private registry configuration.
- Retain sufficient evidence to support remediation.
- Scan the dependency tree associated with the actual deployment target.

### 8.2 Audit interpretation

A successful scan execution does not establish that the dependency tree is vulnerability-free.

The following outcomes MUST be distinguished:

1. **Clean result:** Scan completed without findings at the configured threshold.
2. **Findings:** Scan completed and identified vulnerabilities.
3. **Execution failure:** Scan could not complete because of registry, network, authentication, configuration, or tool errors.
4. **Incomplete coverage:** Required dependency scopes or deployment artifacts were not scanned.

A scanner failure MUST NOT be reported as a successful security check.

## 9. Automated Dependency Updates

Dependabot or an equivalent approved dependency automation tool SHOULD be configured for:

- npm dependencies.
- GitHub Actions.
- Container images.
- Supported infrastructure dependencies.

Automated updates MUST:

1. Use pull requests rather than direct production changes.
2. Respect repository branch protection.
3. Run required validation and security checks.
4. Include readable dependency-change information.
5. Receive human review where required by repository policy.
6. Avoid automatic merging of security-sensitive production changes unless a separately approved, tested automation policy explicitly permits it.
7. Preserve lockfile consistency.
8. Avoid introducing unsupported runtime requirements.

Security updates SHOULD receive higher priority than routine version updates.

Automated dependency updates MUST NOT bypass mandatory release controls.

## 10. Dependency Change Review

Every dependency addition, removal, or upgrade MUST be reviewable.

Pull requests SHOULD document:

- Package name and purpose.
- Previous and proposed versions.
- Direct or transitive dependency status.
- Security advisories, if applicable.
- License changes, if applicable.
- Lockfile changes.
- Compatibility and migration considerations.
- Runtime requirements.
- Installation script changes.
- Relevant test, build, and audit results.

Reviewers MUST inspect:

- Unexpected dependency-tree changes.
- New installation scripts.
- Native binaries.
- New publishers.
- Unexpected registry sources.
- Changes to package resolution.
- Unexpected package size or transitive dependency growth.
- Changes that introduce or remove runtime functionality.

## 11. Lifecycle Scripts and Package Execution

Package installation scripts can execute arbitrary code during dependency installation.

MedOrbits MUST:

- Review newly introduced packages with lifecycle scripts.
- Avoid unnecessary installation-time code execution.
- Use controlled CI environments with restricted credentials.
- Avoid exposing production secrets during dependency installation.
- Review `preinstall`, `install`, `postinstall`, `prepare`, and related scripts.
- Verify native binaries and downloaded artifacts.
- Use explicit approvals for packages requiring exceptional installation behavior.
- Avoid executing untrusted package scripts locally or in CI with privileged credentials.

Lifecycle-script exceptions MUST be documented and reviewed.

## 12. Private Registries and Authentication

Private registry credentials MUST be stored in approved secret-management systems.

Requirements:

- Never commit registry tokens or credentials.
- Never place credentials directly in package manifests or lockfiles.
- Use least-privilege, short-lived credentials where supported.
- Restrict package publishing permissions.
- Protect `.npmrc` files containing authentication configuration.
- Review registry URL changes.
- Use HTTPS for package registry communication.
- Rotate credentials immediately if exposure is suspected.
- Avoid printing authentication configuration in CI logs.
- Restrict registry access to authorized workflows and maintainers.

Public package installation MUST NOT silently fall back to an untrusted registry.

## 13. GitHub Actions and CI/CD Dependencies

GitHub Actions and reusable workflows are part of the software supply chain.

MedOrbits MUST:

- Prefer trusted publishers and maintained actions.
- Pin third-party actions to full commit SHAs where practical.
- Review action source and requested permissions.
- Restrict workflow token permissions using least privilege.
- Avoid executing untrusted pull-request code with privileged secrets.
- Monitor action updates and security advisories.
- Review reusable workflow changes.
- Protect release and deployment credentials.
- Restrict access to publishing and deployment environments.
- Review workflow changes that modify dependency installation or release behavior.

Workflow permissions MUST be explicitly declared whenever possible.

Release workflows MUST NOT expose publishing credentials to untrusted pull-request execution.

## 14. Container and Operating-System Dependencies

Container images and operating-system packages MUST be included in supply-chain security reviews.

Requirements:

- Prefer official and maintained base images.
- Use supported Node.js image releases.
- Scan images for known vulnerabilities.
- Keep operating-system packages updated.
- Avoid unnecessary packages and utilities in production images.
- Run application processes as non-root users where practical.
- Avoid embedding secrets in image layers.
- Use reproducible image build inputs.
- Record the base image and build version used for production releases.
- Review changes to Dockerfiles and container build configuration.
- Verify the actual runtime dependencies included in the final image.

A clean `npm audit` does not establish that a container image is secure.

Container security scanning SHOULD be performed against the final image intended for deployment, not only an intermediate build stage.

## 15. Software Bill of Materials (SBOM)

For production releases, MedOrbits SHOULD generate an SBOM using a recognized format such as:

- CycloneDX.
- SPDX.

The SBOM SHOULD include:

- Package name and version.
- Package ecosystem.
- Dependency relationships.
- License information where available.
- Package identifiers and integrity information where supported.
- Build or release association.
- Relevant container image and operating-system package information.

SBOM files MUST be stored as release artifacts or in an approved internal location.

SBOM generation MUST reflect the relevant release artifact and dependency scope.

Do not publish confidential internal dependency information without authorization.

## 16. Exceptions and Risk Acceptance

Exceptions MUST be limited, documented, approved, and time-bound.

Every exception MUST contain:

- Affected package and version.
- Vulnerability or policy requirement.
- Technical justification.
- Risk assessment.
- Compensating controls.
- Responsible owner.
- Approval authority.
- Approval date.
- Expiration date.
- Remediation plan.
- Review schedule.

An exception MUST NOT be treated as a permanent vulnerability waiver.

Expired exceptions MUST be reassessed and either remediated or formally renewed.

Critical vulnerabilities MUST NOT receive routine waivers for convenience. Any exceptional risk acceptance requires explicit security leadership approval and immediate escalation.

## 17. Security Incident Response

A suspected compromised, malicious, or unauthorized dependency MUST trigger an immediate security review.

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
11. Review whether affected release artifacts must be withdrawn or rebuilt.
12. Confirm recovery through appropriate security validation.

If compromise is suspected, do not rely exclusively on a clean scan after upgrading.

Incident handling MUST follow the applicable MedOrbits security incident response procedures.

## 18. CI/CD Release Gate

A production release MUST NOT proceed when any of the following conditions apply:

- A required lockfile is missing or inconsistent.
- Dependency installation fails.
- Required security scanning has not completed.
- A required security scan reports an execution failure.
- An unapproved critical vulnerability remains.
- A high-severity vulnerability exceeds its remediation deadline without an approved exception.
- A prohibited package or untrusted registry is detected.
- Required tests or build validation fail.
- A dependency change bypasses mandatory review.
- Required release artifacts cannot be verified.
- The runtime is unsupported or violates the approved service baseline.
- Required container security checks have not completed.

Security gates MUST report actionable failure details without disclosing secrets.

A release MUST NOT treat skipped, unavailable, or incomplete security checks as successful checks.

## 19. Audit Evidence and Reporting

MedOrbits SHOULD retain:

- Dependency manifests and lockfiles.
- Dependency audit reports.
- Pull-request review records.
- Vulnerability remediation issues.
- Approved exception records.
- SBOM release artifacts.
- Container scan results.
- Relevant CI/CD security logs.
- Dependency update records.
- Release and deployment verification evidence.

Reports MUST identify:

- Scan date and time.
- Tool and tool version.
- Scan scope.
- Application or release identifier.
- Result and severity threshold.
- Unresolved findings.
- Execution failures or coverage limitations.
- Remediation status where available.

Retention periods MUST follow applicable repository and organizational records policies.

## 20. Roles and Responsibilities

| Role | Responsibility |
|—|—|
| Developer | Select, update, and document dependencies securely |
| Reviewer | Examine dependency changes and lockfile modifications |
| Repository maintainer | Enforce branch protection and CI requirements |
| Security owner | Assess vulnerabilities and approve documented exceptions |
| Release owner | Verify security gates before production deployment |
| Automation | Run repeatable dependency and supply-chain checks |

Responsibilities MAY be assigned to the same individual in a small team, but approval and accountability MUST remain documented.

## 21. Compliance and Enforcement

Failure to follow this policy may result in:

- Rejection of a dependency-related pull request.
- Blocking of a production release.
- Removal of an unapproved package.
- Revocation of compromised credentials.
- Mandatory remediation work.
- A security incident review.
- Suspension of affected deployment automation where necessary.

All production-bound repositories MUST implement applicable controls.

Repository maintainers MUST ensure that security requirements are reflected in branch protection, CI/CD workflows, and release procedures.

## 22. Policy Maintenance

This document MUST be reviewed at least quarterly and whenever a significant change occurs in:

- Node.js or npm security requirements.
- Dependency management practices.
- GitHub security features.
- Container infrastructure.
- Applicable legal or licensing requirements.
- MedOrbits application architecture.
- Threat intelligence or supply-chain attack patterns.
- Vulnerability remediation standards.

Changes MUST be reviewed and versioned through the repository’s normal governance process.

## 23. Implementation Checklist

### Runtime and package management

- [ ] Node.js and npm versions declared and consistent.
- [ ] Service-specific runtime requirements documented.
- [ ] Package manifests reviewed.
- [ ] Workspace dependency declarations reviewed.
- [ ] Lockfiles committed and validated.
- [ ] `npm ci` used for reproducible CI installation.
- [ ] Production installation scope verified.
- [ ] Dependency changes reviewed through pull requests.

### Security scanning and remediation

- [ ] Runtime dependency audits configured.
- [ ] Development dependency audits configured.
- [ ] CI severity thresholds defined.
- [ ] Scanner execution failures distinguished from findings.
- [ ] Dependabot or equivalent update automation enabled.
- [ ] Vulnerability remediation tracking implemented.
- [ ] Security exceptions documented and time-bound.

### Supply-chain security

- [ ] GitHub Actions dependencies reviewed and pinned appropriately.
- [ ] Workflow permissions restricted.
- [ ] Lifecycle scripts reviewed.
- [ ] Registry credentials protected.
- [ ] Registry sources verified.
- [ ] Container image scanning configured.
- [ ] Operating-system dependencies reviewed.
- [ ] SBOM generation evaluated for production releases.

### Release governance

- [ ] Production release security gates enforced.
- [ ] Required tests and build validation enforced.
- [ ] Dependency rollback procedures documented.
- [ ] Incident response procedure documented.
- [ ] Audit evidence retained.
- [ ] Policy ownership and review schedule assigned.

—

**End of Policy**

**Document ID:** MO-SEC-DEP-001  
**Version:** 2.0.0  
**Classification:** Internal Engineering & Security Policy  
**Owner:** MedOrbits Engineering & Security
