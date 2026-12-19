# MedOrbits Global — Release and Configuration Architecture

**Document ID:** MO-MOBILE-ARCH-012  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Architecture:** Environment Configuration and Release Management  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the release engineering and configuration architecture for the MedOrbits Global mobile application.

It establishes standards for:

- Environment management.
- Application configuration.
- Build configuration.
- Dependency management.
- Version management.
- Android releases.
- iOS releases.
- Build validation.
- Signing and credentials.
- CI/CD.
- Release approval.
- Store submission.
- Production deployment.
- Rollback and recovery.
- Post-release monitoring.

The objective is to maintain consistent, secure and reproducible application releases across Android and iOS.

## 2. Objectives

1. Maintain consistent application identity.
2. Separate development, staging and production environments.
3. Prevent production secrets from entering mobile builds.
4. Standardize build and release processes.
5. Validate configuration before compilation.
6. Maintain version and build-number consistency.
7. Protect signing credentials.
8. Automate quality checks.
9. Maintain release traceability.
10. Support controlled production rollouts.
11. Detect release regressions.
12. Establish repeatable recovery procedures.

## 3. Architecture Principles

- Configuration must have a clearly defined source of truth.
- Environment-specific values must not be scattered across source files.
- Secrets must never be embedded in the mobile application.
- Release builds must use approved production configuration.
- Android and iOS must share the same application identity.
- Dependencies must be locked for reproducible builds.
- Native projects must be synchronized with approved web assets.
- Every release must have a unique build number.
- Production releases must pass required quality gates.
- Signing credentials must be stored securely.
- Build artifacts must be traceable to a source revision.
- Configuration changes must be reviewed and documented.

## 4. Release Architecture Overview

```text
┌──────────────────────────────────────────────┐
│               SOURCE REPOSITORY              │
│                                              │
│ Application Source | Config | Tests           │
│ Android | iOS | Documentation                 │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│             CONFIGURATION VALIDATION          │
│                                              │
│ Schema | Environment | Identity | Security    │
│ Dependency | Version | API Endpoint           │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│               QUALITY GATES                   │
│                                              │
│ Lint | Typecheck | Tests | Security Review    │
│ Web Validation | Native Validation            │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│                BUILD PIPELINE                 │
│                                              │
│ Web Assets | Capacitor Sync | Native Build    │
│ Android APK/AAB | iOS Archive                 │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│             RELEASE APPROVAL                  │
│                                              │
│ QA | Privacy | Security | Product             │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│              DISTRIBUTION                     │
│                                              │
│ Google Play | TestFlight | App Store           │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│          PRODUCTION MONITORING                │
│                                              │
│ Crashes | API Health | Performance             │
│ Release Health | Incident Management           │
└──────────────────────────────────────────────┘
```

This is the intended release architecture, not evidence that the pipeline or store integrations are already operational.

## 5. Application Identity

The application identity must remain consistent across the mobile configuration and native projects.

| Property | Approved value |
|—|—|
| Application name | MedOrbits |
| Display name | MedOrbits Global |
| Package name | `medorbits-mobile` |
| Application ID | `com.medorbits.global` |
| Android namespace | `com.medorbits.global` |
| iOS bundle identifier | `com.medorbits.global` |
| Current application version | `3.2.2` |
| Initial build number | `1` |
| Capacitor major version | `7` |

Changing the application ID or bundle identifier after store publication requires a separate application identity and migration strategy.

## 6. Configuration Sources of Truth

The mobile project contains multiple configuration files. Their responsibilities must remain distinct.

| File | Responsibility |
|—|—|
| `package.json` | Dependencies, scripts and package metadata |
| `package-lock.json` | Exact npm dependency resolution |
| `capacitor.config.ts` | Capacitor application and native configuration |
| `tsconfig.json` | TypeScript compiler configuration |
| `eslint.config.js` | Linting configuration |
| `.env.example` | Environment variable documentation |
| `config/mobile.example.json` | Application configuration template |
| `manifest.json` | Custom mobile project metadata |
| `app.json` | Supplementary application metadata |
| Android Gradle files | Android build configuration |
| iOS Xcode project | iOS build configuration |

Rules:

- `package.json` is the dependency authority.
- `package-lock.json` is the dependency resolution authority.
- `capacitor.config.ts` is the Capacitor configuration authority.
- Native Gradle and Xcode settings are authoritative for native compilation.
- `manifest.json` and `app.json` are supplementary metadata, not replacements for platform build files.
- `.env.example` documents environment variables but does not automatically load them.

## 7. Environment Architecture

The application should support four environments.

| Environment | Purpose |
|—|—|
| Development | Local engineering work |
| Test | Automated and manual testing |
| Staging | Pre-production validation |
| Production | Public release |

### 7.1 Development

- Uses development API endpoints.
- Enables approved diagnostic logging.
- Uses test accounts and synthetic data.
- Does not access production credentials.
- Allows local debugging.

### 7.2 Test

- Uses controlled test services.
- Runs automated integration tests.
- Uses synthetic student records.
- Validates error handling.
- Does not send real user notifications.

### 7.3 Staging

- Mirrors production configuration where practical.
- Uses staging backend services.
- Validates native integration.
- Tests release candidates.
- Uses non-production credentials.

### 7.4 Production

- Uses approved production API endpoints.
- Requires HTTPS.
- Disables development diagnostics.
- Excludes test credentials.
- Uses production signing.
- Enables only approved features.
- Requires release approval.

## 8. Environment Variables

Recommended environment variables:

```dotenv
APP_ENV=development
APP_NAME=MedOrbits
APP_VERSION=3.2.2
APP_ID=com.medorbits.global

API_BASE_URL=https://medorbits.in/api
API_TIMEOUT_MS=15000

ENABLE_LOGGING=false
ENABLE_ANALYTICS=false
ENABLE_CRASH_REPORTING=false
ENABLE_PUSH_NOTIFICATIONS=false
ENABLE_OFFLINE_MODE=false
```

These values are illustrative configuration examples.

### Rules

- Never put private credentials in environment variables that are bundled into client-side assets.
- Do not embed database credentials.
- Do not embed payment provider secrets.
- Do not embed FCM server credentials.
- Do not embed APNs private keys.
- Do not embed signing passwords in application code.
- Use CI secret management for build-only credentials.
- Validate environment values before building.

Capacitor does not automatically load `.env` files. The project must implement an explicit, controlled configuration-loading process.

## 9. Application Configuration

The configuration template is:

```text
config/mobile.example.json
```

Recommended configuration areas:

- Application identity.
- Environment.
- API endpoint.
- Network timeout.
- Navigation.
- Feature flags.
- Authentication.
- Document handling.
- Notification settings.
- Offline policy.
- Logging.
- Security.
- Privacy.
- Branding.
- Platform requirements.

### Configuration validation

Before building:

1. Parse the configuration.
2. Validate required properties.
3. Check application identity.
4. Validate API URL.
5. Check production HTTPS requirements.
6. Validate feature flags.
7. Reject embedded secrets.
8. Verify platform version consistency.
9. Check required assets.
10. Fail the build on critical errors.

Configuration must be validated using a schema or equivalent explicit validation logic.

## 10. Feature Flags

Feature flags control whether application features are available.

Recommended feature flags:

| Feature | Initial policy |
|—|—|
| Authentication | Enabled after integration verification |
| Dashboard | Enabled after implementation |
| Courses | Enabled after implementation |
| Colleges | Enabled after implementation |
| Admissions | Enabled after backend verification |
| Applications | Controlled release |
| Documents | Controlled release |
| Counselling | Controlled release |
| Careers | Controlled release |
| Internships | Controlled release |
| Recruitment | Controlled release |
| Notifications | In-app first |
| Push notifications | Disabled |
| Payments | Disabled |
| Offline mode | Disabled |
| Analytics | Disabled pending approval |

Feature flags must not replace backend authorization.

Sensitive operations must always be authorized by the backend.

## 11. Version Management

The mobile application follows semantic versioning for the public application version.

Format:

```text
MAJOR.MINOR.PATCH
```

Example:

```text
3.2.2
```

### Version rules

- MAJOR: Breaking application changes.
- MINOR: Backward-compatible feature releases.
- PATCH: Bug fixes and compatible improvements.

### Build numbers

Android and iOS require monotonically increasing build identifiers within their respective distribution channels.

Recommended mapping:

| Application version | Android versionCode | iOS build number |
|—|—:|—:|
| 3.2.2 | 1 | 1 |
| 3.2.3 | 2 | 2 |
| 3.3.0 | 3 | 3 |

This table illustrates the initial sequence. Actual build numbers must be managed independently if platform release histories diverge.

Never reuse a build number already submitted to the relevant distribution platform.

## 12. Dependency Management

Dependencies must be managed from the mobile project root.

Requirements:

- Use the approved Node.js engine.
- Use the approved npm version.
- Maintain `package-lock.json`.
- Install CI dependencies using `npm ci`.
- Avoid unreviewed dependency additions.
- Keep Capacitor packages on compatible major versions.
- Review dependency vulnerabilities.
- Remove unused packages.
- Review native plugin permissions.
- Verify plugin compatibility with Android and iOS.

Recommended installation:

```bash
npm ci
```

Dependency updates must be reviewed before release.

Do not run `npm audit fix —force` automatically in production release pipelines.

## 13. Web Build Architecture

The current Capacitor configuration uses:

```text
webDir: www
```

The expected web asset entry point is:

```text
www/index.html
```

Recommended build sequence:

```text
Application Source
       |
       ▼
Configuration Validation
       |
       ▼
Frontend Build
       |
       ▼
www/ Asset Validation
       |
       ▼
Capacitor Sync
       |
       ├── Android
       |
       └── iOS
```

The actual frontend build command must match the selected frontend toolchain.

If the application uses a Vite build in the future, the build output directory and Capacitor `webDir` must be aligned.

Do not assume that `src/` is automatically compiled into `www/`.

## 14. Capacitor Configuration

The authoritative Capacitor configuration is:

```text
capacitor.config.ts
```

Important properties include:

- `appId`.
- `appName`.
- `webDir`.
- Android configuration.
- iOS configuration.
- Plugin configuration.
- Server configuration.

Before each native release:

```bash
npx cap sync
npx cap doctor
```

Review generated native changes before committing them.

Do not overwrite custom native project configuration without reviewing the generated diff.

## 15. Android Release Configuration

### 15.1 Platform Requirements

Current project reference values:

| Setting | Value |
|—|—|
| Application ID | `com.medorbits.global` |
| Namespace | `com.medorbits.global` |
| Minimum SDK | 23 |
| Compile SDK | 35 |
| Target SDK | 35 |
| Java source compatibility | 17 |
| Recommended build JDK | 21 |
| Capacitor | 7 |

These values are project references and must be checked against the actual Android Gradle project and current Google Play requirements before release.

### 15.2 Android Build

Recommended process:

```bash
npm ci
npm run lint:check
npm run typecheck
npm test

npx cap sync android

cd android
./gradlew clean
./gradlew test
./gradlew bundleRelease
```

The exact Gradle task and working directory must match the generated Android project.

### 15.3 Release Artifact

The preferred Google Play release artifact is generally:

```text
AAB — Android App Bundle
```

APK files may be used for controlled testing and other approved distribution workflows.

### 15.4 Signing

Requirements:

- Use the approved release signing configuration.
- Keep private keys outside source control.
- Store passwords in CI secret management.
- Restrict signing access.
- Back up signing material securely.
- Verify signing certificate fingerprints.
- Use Google Play App Signing where appropriate.

Never commit keystores or signing passwords.

## 16. iOS Release Configuration

### 16.1 Platform Requirements

Current project reference values:

| Setting | Value |
|—|—|
| Bundle identifier | `com.medorbits.global` |
| Display name | MedOrbits Global |
| Marketing version | 3.2.2 |
| Initial build number | 1 |
| Deployment target | iOS 15.0 |
| Capacitor | 7 |

The deployment target must be checked against the actual generated Xcode project, installed plugins and current App Store requirements.

### 16.2 iOS Build

Recommended process:

```bash
npm ci
npm run lint:check
npm run typecheck
npm test

npx cap sync ios
npx cap open ios
```

Build and archive through the approved Xcode scheme and configuration.

A command-line build can be used when the workspace and scheme have been verified:

```bash
xcodebuild \
  -workspace ios/App/App.xcworkspace \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination ‘generic/platform=iOS’ \
  archive
```

The workspace path and scheme are examples and must match the generated project.

### 16.3 Signing

Requirements:

- Approved Apple Developer account.
- Correct bundle identifier.
- Valid signing certificate.
- Provisioning profile.
- Required capabilities.
- Associated domains configuration where applicable.
- Push notification capability only when push integration is enabled.
- Secure CI signing configuration.

Signing credentials must never be committed to source control.

## 17. Build Reproducibility

Every release build should record:

- Git commit SHA.
- Application version.
- Build number.
- Node.js version.
- npm version.
- Capacitor version.
- Dependency lockfile checksum.
- Build environment.
- Build timestamp.
- Platform.
- Signing identity reference.
- Artifact checksum.

Recommended release metadata:

```json
{
  “application”: “MedOrbits Global”,
  “version”: “3.2.2”,
  “build”: 1,
  “platform”: “android”,
  “environment”: “production”,
  “runtime”: “Capacitor 7”,
  “sourceRevision”: “REPLACE_WITH_COMMIT_SHA”,
  “builtAt”: “2026-12-18T10:00:00.000Z”
}
```

This is an illustrative release record. Do not use placeholder source revisions in an actual release.

## 18. CI/CD Architecture

Recommended pipeline stages:

### Stage 1 — Source Validation

- Checkout source.
- Validate repository state.
- Validate package metadata.
- Validate required files.
- Validate configuration.
- Verify lockfile.

### Stage 2 — Dependency Installation

```bash
npm ci
```

### Stage 3 — Quality Checks

```bash
npm run lint:check
npm run typecheck
npm test
```

Run only commands that are defined and supported by the actual project.

### Stage 4 — Security Checks

- Dependency vulnerability review.
- Secret scanning.
- Configuration scanning.
- Static analysis.
- License review.
- Native permission review.

### Stage 5 — Web Validation

- Build frontend assets.
- Validate `www/index.html`.
- Check asset references.
- Inspect production configuration.
- Verify no development credentials are included.

### Stage 6 — Native Synchronization

```bash
npx cap sync
npx cap doctor
```

### Stage 7 — Platform Builds

- Android release build.
- iOS archive.
- Artifact signing.
- Build metadata generation.

### Stage 8 — Approval

- QA approval.
- Security approval.
- Privacy approval.
- Product approval.
- Release manager approval.

### Stage 9 — Distribution

- Google Play internal testing.
- TestFlight.
- Staged rollout.
- App Store release.

### Stage 10 — Monitoring

- Crash monitoring.
- API health.
- Performance monitoring.
- Release regression monitoring.
- Incident response.

## 19. Release Quality Gates

A production release must not proceed if any mandatory gate fails.

| Quality gate | Requirement |
|—|—|
| Source validation | Pass |
| Dependency installation | Pass |
| Lint | Pass |
| Type checking | Pass |
| Automated tests | Pass |
| Configuration validation | Pass |
| Security review | Approved |
| Privacy review | Approved |
| Android build | Pass |
| iOS build | Pass |
| Device testing | Approved |
| Release signing | Verified |
| Store metadata | Approved |
| Release authorization | Approved |

Warnings must be reviewed and documented. Critical security failures must block release.

## 20. Store Distribution

### Google Play

Recommended release progression:

1. Internal testing.
2. Closed testing.
3. Open testing where appropriate.
4. Production rollout.

Before submission:

- Review application metadata.
- Review screenshots.
- Review privacy policy.
- Complete data safety declarations.
- Verify target SDK.
- Review permissions.
- Verify signing.
- Complete content rating.
- Test installation and upgrade behavior.

### Apple App Store

Recommended release progression:

1. Development testing.
2. TestFlight internal testing.
3. TestFlight external testing where appropriate.
4. App Store review.
5. Production release.

Before submission:

- Review application metadata.
- Review screenshots.
- Verify privacy policy.
- Complete App Privacy disclosures.
- Review permission descriptions.
- Verify signing and capabilities.
- Check export compliance.
- Test installation and upgrade behavior.

Store policies and technical requirements change. Verify current requirements before each submission.

## 21. Release Approval

Recommended approval roles:

| Role | Responsibility |
|—|—|
| Engineering | Build and technical quality |
| QA | Functional and regression testing |
| Security | Security assessment |
| Privacy | Data collection and disclosure |
| Product | Feature and user experience approval |
| Release manager | Final release authorization |

A single person may hold multiple responsibilities in a small team, but required reviews must still be documented.

## 22. Configuration Security

Production configuration must be reviewed for:

- Correct API base URL.
- HTTPS enforcement.
- No embedded credentials.
- No development endpoints.
- No debug interfaces.
- No test accounts.
- No unsafe WebView settings.
- No unintended native permissions.
- Correct feature flags.
- Correct application identity.
- Approved logging settings.

Do not rely on client-side configuration to enforce access control.

All protected operations must be authorized by the backend.

## 23. Secrets Management

Sensitive build credentials include:

- Android signing keystore.
- Android signing passwords.
- Apple signing certificates.
- Apple provisioning profiles.
- Apple Developer credentials.
- Firebase service credentials.
- APNs private keys.
- Third-party provider secrets.

Rules:

1. Store secrets in an approved secret manager.
2. Limit access to release automation.
3. Use short-lived credentials where supported.
4. Never print secrets in CI logs.
5. Rotate compromised credentials.
6. Audit access.
7. Keep credentials outside mobile application bundles.
8. Separate staging and production credentials.

## 24. Release Rollback and Recovery

Mobile applications cannot generally be rolled back like backend deployments.

Recovery strategy:

### Immediate Response

- Stop or pause staged rollout where supported.
- Identify the affected release.
- Review crash and error telemetry.
- Assess backend compatibility.
- Disable affected remote features where safe.
- Communicate user impact.

### Corrective Release

- Prepare a fixed build.
- Increment build number.
- Complete regression testing.
- Obtain required approvals.
- Submit the corrective build.
- Monitor rollout.

### Backend Compatibility

Backend changes should support the currently distributed mobile versions during the agreed compatibility period.

Do not assume every user installs a new mobile release immediately.

## 25. Release Monitoring

After distribution, monitor:

- Crash-free sessions.
- Startup performance.
- API failure rates.
- Authentication failures.
- Application submission failures.
- Document upload failures.
- Notification failures.
- Device compatibility.
- Support incidents.
- Store feedback.

Compare metrics against the previous release and agreed reliability objectives.

See:

```text
architecture/observability.md
architecture/error-handling.md
architecture/security.md
```

## 26. Release Documentation

Each release should include:

```text
mobile/
└── releases/
    └── 3.2.2/
        ├── release-notes.md
        ├── build-metadata.json
        ├── test-report.md
        ├── security-review.md
        ├── privacy-review.md
        ├── approval-record.md
        └── artifact-checksums.txt
```

Release records must not contain signing secrets, access tokens or private user data.

## 27. Release Checklist

### Configuration

- [ ] Application identity verified.
- [ ] Environment verified.
- [ ] API endpoint verified.
- [ ] Feature flags reviewed.
- [ ] Production HTTPS enforced.
- [ ] No embedded secrets.
- [ ] Platform configuration reviewed.

### Dependencies and Source

- [ ] Node.js version verified.
- [ ] npm version verified.
- [ ] Lockfile committed.
- [ ] Dependencies installed with `npm ci`.
- [ ] Dependency vulnerabilities reviewed.
- [ ] Source revision recorded.

### Quality

- [ ] Lint passed.
- [ ] Type checking passed.
- [ ] Automated tests passed.
- [ ] Integration tests passed.
- [ ] Android tests passed.
- [ ] iOS tests passed.
- [ ] Accessibility reviewed.

### Security and Privacy

- [ ] Security review approved.
- [ ] Privacy review approved.
- [ ] Native permissions reviewed.
- [ ] Data collection reviewed.
- [ ] Signing credentials protected.
- [ ] Production logs sanitized.

### Android

- [ ] Application ID verified.
- [ ] SDK configuration verified.
- [ ] Release signing verified.
- [ ] AAB generated.
- [ ] Installation tested.
- [ ] Upgrade tested.

### iOS

- [ ] Bundle identifier verified.
- [ ] Deployment target verified.
- [ ] Signing verified.
- [ ] Archive generated.
- [ ] TestFlight tested.
- [ ] Upgrade tested.

### Distribution

- [ ] Store metadata approved.
- [ ] Privacy disclosures completed.
- [ ] Release notes approved.
- [ ] QA approval received.
- [ ] Release authorization received.
- [ ] Rollout plan approved.

### Post-release

- [ ] Monitoring active.
- [ ] Crash rate reviewed.
- [ ] API health reviewed.
- [ ] Critical workflows checked.
- [ ] Support team informed.
- [ ] Release record archived.

## 28. Current Implementation Status

| Capability | Status |
|—|—|
| Release architecture | Defined |
| Environment template | Created |
| Application metadata | Created |
| Capacitor configuration | Defined |
| Dependency manifest | Created |
| Lockfile | Must be verified |
| Configuration validation | Script drafted |
| Stage validation | Script drafted |
| Web staging script | Drafted |
| Android native project | Requires verification |
| iOS native project | Requires verification |
| CI/CD release pipeline | Requires implementation |
| Android signing | Not verified |
| iOS signing | Not verified |
| Store submission | Pending |
| Production monitoring | Not verified |

## 29. Governance

Every production release must:

1. Use approved source code.
2. Use validated production configuration.
3. Pass mandatory quality gates.
4. Protect signing credentials.
5. Maintain version traceability.
6. Complete security and privacy reviews.
7. Verify Android and iOS builds.
8. Record release approvals.
9. Maintain backend compatibility.
10. Monitor production health.
11. Document incidents and corrective releases.
12. Preserve release evidence.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Release and Configuration Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
