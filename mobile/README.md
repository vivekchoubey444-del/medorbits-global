# MEDORBITS GLOBAL — MOBILE APPLICATION

**Project:** MedOrbits Global  
**Package:** `medorbits-mobile`  
**Version:** 3.2.2  
**Platforms:** Android and iOS  
**Framework:** Capacitor 7  
**License:** MIT  
**Bundle ID:** `com.medorbits.global`  
**Website:** https://medorbits.in

—

## 1. Project Overview

MedOrbits Global Mobile is the cross-platform mobile application for the MedOrbits education, admissions, student-services and career-guidance ecosystem.

The application provides students, applicants and other authorized users with mobile access to MedOrbits services.

### Core platform areas

- Medical education and admission guidance.
- NEET UG and PG information.
- MBBS, BDS, BAMS and allied healthcare courses.
- College and university discovery.
- Admission and counselling information.
- Student registration and applications.
- Document submission and verification.
- Student dashboards.
- Career guidance and job assistance.
- Internship and recruitment services.
- Notifications and support services.

The application uses a web frontend packaged as a native Android and iOS application through Capacitor.

The backend remains the authority for authentication, authorization, student records, admission workflows, payments and document permissions.

—

## 2. Technology Stack

| Layer | Technology |
|—|—|
| Mobile framework | Capacitor 7 |
| Frontend | HTML, CSS, JavaScript, TypeScript |
| Module system | ECMAScript Modules |
| Type checking | TypeScript |
| Runtime | Node.js |
| Package manager | npm |
| Android | Native Android / Gradle |
| iOS | Swift / Xcode |
| API integration | HTTPS REST API |
| Testing | Node.js built-in test runner |
| Version control | Git |
| CI/CD | GitHub Actions |

### Supported development environment

- Node.js: `^22.19.0 || ^24.0.0 || >=26.0.0`
- npm: `>=10.9.0`
- Package manager declaration: `npm@10.9.0`
- Capacitor: major version 7
- Android Studio and Android SDK for Android development.
- macOS and Xcode for iOS development.

—

## 3. Repository Architecture

```text
mobile/
│
├── README.md
├── package.json
├── package-lock.json
├── tsconfig.json
├── manifest.json
├── SCAFOLD_MANIFEST.json
├── capacitor.config.ts
├── .gitignore
│
├── src/
│   ├── api/
│   ├── config/
│   ├── constants/
│   ├── hooks/
│   ├── services/
│   ├── state/
│   ├── types/
│   ├── utils/
│   └── validators/
│
├── www/
│   ├── index.html
│   ├── manifest.json
│   ├── assets/
│   ├── data/
│   ├── icons/
│   ├── images/
│   ├── locales/
│   └── pages/
│
├── assets/
│   ├── icons/
│   └── images/
│
├── config/
│
├── tests/
│   ├── README.md
│   ├── api-client.test.mjs
│   ├── config.test.mjs
│   └── mobile-bridge.test.mjs
│
├── docs/
│
├── scripts/
│
├── android/
│   ├── README.md
│   ├── app/
│   ├── gradle/
│   └── scripts/
│
└── ios/
    ├── README.md
    ├── package.json
    ├── manifest.json
    ├── AppDelegate.swift.example
    ├── config/
    │   ├── Info.plist.example
    │   └── PrivacyInfo.xcprivacy
    ├── docs/
    │   ├── PRIVACY_REVIEW.md
    │   └── RELEASE_CHECKLIST.md
    └── scripts/
```

**Architecture note:** This is the intended source structure. The actual generated Capacitor platform projects may contain additional files and directories. Do not manually replace generated native project files without checking their existing configuration.

—

## 4. Installation

Clone or navigate to the repository:

```bash
cd mobile
```

Check Node.js and npm:

```bash
node —version
npm —version
```

Install dependencies:

```bash
npm install
```

For reproducible CI or an existing lockfile:

```bash
npm ci
```

Verify Capacitor:

```bash
npx cap —version
npx cap doctor
```

—

## 5. Root Package Management

The root `/mobile/package.json` is the preferred dependency authority.

It manages:

- Capacitor Core.
- Capacitor CLI.
- Capacitor Android.
- Capacitor iOS.
- TypeScript.
- Node.js type definitions.
- Test and validation scripts.

Keep Capacitor packages on the same major version.

Avoid independently installing conflicting versions in nested platform directories.

### Useful commands

```bash
npm run check:environment
npm run typecheck
npm test
npm run check
```

If a script has not yet been implemented or a referenced source file is missing, complete that dependency before treating the command as a release gate.

—

## 6. Capacitor Configuration

The central configuration should be located at:

`capacitor.config.ts`

Example:

```ts
import type { CapacitorConfig } from ‘@capacitor/cli’;

const config: CapacitorConfig = {
  appId: ‘com.medorbits.global’,
  appName: ‘MedOrbits’,
  webDir: ‘www’,
  bundledWebRuntime: false,
  ios: {
    contentInset: ‘automatic’,
    preferredContentMode: ‘mobile’
  },
  server: {
    androidScheme: ‘https’
  }
};

export default config;
```

This configuration assumes that the file is located directly inside `/mobile`.

The web directory must contain the application entry point:

```text
mobile/www/index.html
```

Do not maintain conflicting application IDs or web directory values across the root manifest, Capacitor configuration and native projects.

—

## 7. Frontend Architecture

The frontend is separated into two main areas.

### Source code

`/mobile/src`

Contains maintainable application logic:

- API clients.
- Configuration.
- Services.
- Hooks.
- Types.
- Validators.
- Utility functions.
- Client-side state.

### Deployable web assets

`/mobile/www`

Contains files copied into the native application:

- HTML.
- CSS.
- JavaScript bundles.
- Images.
- Icons.
- Public data.
- Localization resources.

The `www` directory is the Capacitor web asset directory.

Do not store confidential student records, credentials or private uploaded documents in this directory.

### Frontend design standards

Use the MedOrbits brand system:

| Purpose | Color |
|—|—|
| Primary forest green | `#162D25` |
| Deep green | `#203B30` |
| Champagne gold | `#D6B779` |
| Warm cream | `#F5EBD8` |
| Warm sand | `#E8DDC9` |

Design requirements:

- Mobile-first responsive layouts.
- Consistent spacing and typography.
- Accessible text contrast.
- Touch-friendly controls.
- Safe-area support.
- Keyboard-aware forms.
- No horizontal overflow.
- No pure-white page sections.
- Consistent navigation across application screens.

—

## 8. Application Modules

Recommended functional modules:

| Module | Responsibility |
|—|—|
| Authentication | Login, registration and sessions |
| Dashboard | User-specific overview |
| Courses | Course discovery |
| Colleges | College and university discovery |
| Admissions | Admission guidance |
| NEET | Examination and counselling information |
| Applications | Application management |
| Documents | Secure document workflows |
| Careers | Career guidance |
| Jobs | Job assistance |
| Internships | Internship opportunities |
| Recruitment | Recruitment services |
| Notifications | User notifications |
| Support | Help and assistance |

A module should not be marked complete simply because its directory or navigation item exists.

Its API integration, permissions, validation, error handling and tests must also be completed.

—

## 9. Backend API Integration

Production API base URL:

```text
https://medorbits.in/api
```

Verify the deployed API prefix and actual endpoints before enabling production workflows.

The mobile application should use a centralized API client.

### API requirements

- HTTPS-only communication.
- Request timeouts.
- Consistent response parsing.
- Structured error handling.
- Authentication headers where required.
- Session expiration handling.
- Network failure handling.
- Safe retry behavior.
- Request cancellation where appropriate.
- No embedded production secrets.

### Backend responsibilities

The backend must enforce:

- Authentication.
- Role-based authorization.
- User and application ownership.
- Document permissions.
- Payment verification.
- Admission workflow validation.
- Audit logging.
- Rate limiting.
- Data retention policies.

Frontend validation is for usability. It does not replace backend validation or authorization.

—

## 10. Authentication and Session Security

Use the authentication mechanism provided by the MedOrbits backend.

Security requirements:

1. Never hardcode passwords or API secrets.
2. Avoid storing sensitive credentials in `localStorage`.
3. Use native secure storage for sensitive authentication credentials.
4. Support token expiration and revocation.
5. Clear local session state on logout.
6. Protect authenticated screens.
7. Avoid exposing tokens in logs.
8. Handle account switching safely.

Use iOS Keychain and Android Keystore-backed storage through an appropriate native integration.

—

## 11. Student Document Management

Potential document categories include:

- Academic certificates.
- Identity documents.
- Examination records.
- Eligibility certificates.
- Admission application documents.
- Supporting documents.

### Security requirements

- Authenticate every upload and download request.
- Validate file type and size.
- Use HTTPS.
- Enforce server-side document ownership.
- Keep private documents outside the public web directory.
- Avoid permanent public download links.
- Use short-lived authorized access where appropriate.
- Audit important document operations.
- Apply a defined retention and deletion policy.

Do not assume that a hidden download button protects a document.

—

## 12. Android Application

Android native project:

`/mobile/android`

Refer to:

`/mobile/android/README.md`

### Android requirements

- Correct application ID.
- Consistent namespace.
- Valid Gradle configuration.
- Compatible Android Gradle Plugin.
- Valid SDK configuration.
- Secure manifest settings.
- Appropriate permission declarations.
- Valid signing configuration.

### Development commands

```bash
npx cap sync android
npx cap open android
```

Run on a connected device or emulator:

```bash
npx cap run android
```

### Release requirements

- Verify release signing.
- Test on physical devices.
- Validate permissions.
- Generate the Android App Bundle.
- Test the release build.
- Complete Google Play Console requirements.

Never commit production signing keys or passwords.

—

## 13. iOS Application

iOS native project:

`/mobile/ios`

Refer to:

- `/mobile/ios/README.md`
- `/mobile/ios/docs/PRIVACY_REVIEW.md`
- `/mobile/ios/docs/RELEASE_CHECKLIST.md`

### iOS requirements

- Bundle identifier: `com.medorbits.global`
- Display name: `MedOrbits`
- Version: `3.2.2`
- Build number: initially `1`
- Valid Xcode project.
- Valid signing and provisioning.
- Appropriate privacy manifest.
- Appropriate permission descriptions.
- App Store metadata.

### Development commands

```bash
npx cap sync ios
npx cap open ios
```

Run on a simulator or connected device:

```bash
npx cap run ios
```

iOS development, native builds and App Store signing require macOS with Xcode.

—

## 14. Native Platform Bridge

Use a centralized mobile bridge to access native functionality.

Potential integrations:

- Platform detection.
- Secure storage.
- Network status.
- App lifecycle.
- Notifications.
- File handling.
- Camera.
- Photo library.
- Biometric authentication.

Requirements:

- Detect web, Android and iOS correctly.
- Check plugin availability before use.
- Provide web fallbacks where practical.
- Handle native plugin errors.
- Avoid direct native API calls throughout unrelated modules.

Only install plugins that the application actually requires.

—

## 15. Permissions

Request permissions only when the corresponding feature needs them.

| Permission | Possible purpose |
|—|—|
| Camera | Photographing application documents |
| Photo library | Selecting document images |
| Notifications | Admission and application updates |
| Biometrics | Optional secure access |
| Location | Only for a genuine location-based feature |
| Microphone | Only for a supported feature |

Each permission must have:

- A documented business purpose.
- A platform usage description.
- An appropriate user-facing explanation.
- A denial fallback.
- A privacy review.

Do not enable unused permissions or background execution modes.

—

## 16. Internationalization

The mobile application should support the languages required by the MedOrbits platform.

Recommended locale structure:

```text
www/locales/
├── en/
│   └── common.json
├── hi/
│   └── common.json
├── bn/
│   └── common.json
├── as/
│   └── common.json
└── ...
```

Requirements:

- Centralized translation resources.
- Consistent translation keys.
- Language switching.
- Appropriate font support.
- Unicode-safe rendering.
- Locale-aware dates and numbers.
- Fallback to English when a translation is unavailable.

Do not place private user information in public locale files.

—

## 17. Offline Support

Offline capabilities should be implemented deliberately.

Potential features:

- Cached public admission information.
- Cached course information.
- Offline navigation shell.
- Network status indicators.
- Retry after connectivity returns.

Do not cache sensitive documents, authentication credentials or private application records without an approved security design.

The current application manifest should accurately describe whether offline support is implemented.

—

## 18. Testing Strategy

Tests are maintained under:

`/mobile/tests`

Current test files:

```text
tests/
├── README.md
├── api-client.test.mjs
├── config.test.mjs
└── mobile-bridge.test.mjs
```

### Run tests

```bash
npm test
```

Run individual test suites:

```bash
npm run test:api-client
npm run test:config
npm run test:mobile-bridge
```

Run TypeScript checking:

```bash
npm run typecheck
```

### Testing areas

- API request and response handling.
- Authentication failures.
- Configuration validation.
- Native bridge behavior.
- Error handling.
- Input validation.
- Session expiration.
- Accessibility.
- Platform-specific behavior.
- Document access controls.

The current test suites assume specific source-module exports. Align the implementations and test contracts before relying on CI results.

—

## 19. Security Standards

Security is a release requirement.

### Repository security

- No production secrets in Git.
- No private signing keys in Git.
- No committed production environment files.
- Dependency lockfile maintained.
- Dependencies audited regularly.

### Application security

- HTTPS-only production APIs.
- Secure token storage.
- Backend authorization.
- Protected document access.
- Safe error handling.
- No sensitive debug logging in release builds.
- Appropriate session expiration.
- Secure file upload validation.

### Data security

Treat the following as confidential:

- Student identity information.
- Academic records.
- Admission applications.
- Uploaded certificates.
- Financial transaction records.
- Authentication credentials.

Do not expose sensitive data through logs, analytics, public URLs or application assets.

—

## 20. Privacy and Data Protection

Maintain platform privacy documentation.

Important files:

```text
ios/config/PrivacyInfo.xcprivacy
ios/docs/PRIVACY_REVIEW.md
ios/docs/RELEASE_CHECKLIST.md
```

Review:

- Data collection purposes.
- Third-party SDK behavior.
- Data retention.
- Account deletion.
- Privacy policy.
- Consent management.
- Apple privacy disclosures.
- Android data safety disclosures.
- Applicable Indian data protection requirements.

Privacy manifests and store disclosures must describe actual application and SDK behavior.

Do not claim compliance without a completed review.

—

## 21. Build and Synchronization Workflow

From `/mobile`:

### Step 1: Install dependencies

```bash
npm ci
```

### Step 2: Check the environment

```bash
npm run check:environment
```

### Step 3: Type-check

```bash
npm run typecheck
```

### Step 4: Run tests

```bash
npm test
```

### Step 5: Verify Capacitor

```bash
npx cap doctor
```

### Step 6: Synchronize native platforms

```bash
npx cap sync
```

### Step 7: Open native IDEs

Android:

```bash
npx cap open android
```

iOS:

```bash
npx cap open ios
```

The iOS command requires macOS and Xcode.

—

## 22. Environment Configuration

Keep environment-specific configuration separate from committed source code.

Example template:

```dotenv
APP_ENV=development
APP_VERSION=3.2.2
API_BASE_URL=https://medorbits.in/api
API_TIMEOUT_MS=30000
ENABLE_LOGGING=true
ENABLE_ANALYTICS=false
```

Store actual secrets in an appropriate secret-management system.

Important:

- Do not embed private API keys in frontend bundles.
- Do not commit `.env` files containing credentials.
- Use separate development, staging and production environments.
- Validate configuration before application startup.

—

## 23. CI/CD

Recommended automated pipeline:

```text
Repository Push
      |
      v
Dependency Installation
      |
      v
Environment Validation
      |
      v
TypeScript Validation
      |
      v
Automated Tests
      |
      v
Security and Dependency Audit
      |
      v
Capacitor Validation
      |
      v
Android Build
      |
      v
iOS Build
      |
      v
Release Approval
      |
      v
Store Distribution
```

CI requirements:

- Use lockfile-based installation.
- Pin or control toolchain versions.
- Protect signing credentials.
- Separate test and production environments.
- Store build artifacts securely.
- Record build identifiers and Git commits.
- Require approval for production releases.

iOS builds must run on an appropriate macOS runner.

—

## 24. Version Management

Current application version:

```text
3.2.2
```

Versioning policy:

- MAJOR: Breaking changes.
- MINOR: Backward-compatible features.
- PATCH: Bug fixes and maintenance.

Keep the following values synchronized:

- Root `package.json`.
- Root `manifest.json`.
- Capacitor configuration where applicable.
- Android version name and version code.
- iOS marketing version and build number.

Increment native build numbers for every submitted store build.

—

## 25. Dependency Management

Before adding a dependency:

1. Verify its maintenance status.
2. Review its security history.
3. Check Capacitor compatibility.
4. Review its native permissions.
5. Check privacy manifest requirements.
6. Evaluate bundle-size impact.
7. Add tests for critical behavior.

Update dependencies deliberately:

```bash
npm outdated
npm audit
```

Do not automatically apply breaking dependency upgrades to production without testing.

—

## 26. Release Checklist

### Application

- [ ] Application launches correctly.
- [ ] Navigation works.
- [ ] Authentication tested.
- [ ] API integration verified.
- [ ] Error handling verified.
- [ ] Responsive layouts tested.
- [ ] Accessibility reviewed.

### Security

- [ ] No embedded production secrets.
- [ ] Secure token storage verified.
- [ ] Backend authorization verified.
- [ ] Document permissions tested.
- [ ] HTTPS verified.
- [ ] Release logging reviewed.

### Android

- [ ] Gradle build succeeds.
- [ ] Release signing verified.
- [ ] Physical-device testing completed.
- [ ] App Bundle validated.
- [ ] Play Console metadata completed.

### iOS

- [ ] Xcode build succeeds.
- [ ] Signing verified.
- [ ] Privacy manifest reviewed.
- [ ] Physical-device testing completed.
- [ ] TestFlight validation completed.
- [ ] App Store metadata completed.

### Final approval

- [ ] Automated tests pass.
- [ ] Privacy review approved.
- [ ] Security review approved.
- [ ] Release notes prepared.
- [ ] Version and build numbers verified.
- [ ] Release approval recorded.

—

## 27. Troubleshooting

### Capacitor command not found

```bash
npm install
npx cap —version
```

### Native project not synchronized

```bash
npx cap sync
```

### TypeScript errors

```bash
npm run typecheck
```

### Tests failing

```bash
npm test
```

Check that test files and their expected source modules exist.

### Android build failure

Verify:

- JDK and Gradle compatibility.
- Android SDK installation.
- Gradle wrapper.
- Application ID.
- Native plugin configuration.

### iOS build failure

Verify:

- Xcode installation.
- Bundle identifier.
- Signing team.
- Provisioning profile.
- Capacitor plugin synchronization.
- Workspace and scheme paths.

—

## 28. Documentation Index

| Document | Responsibility |
|—|—|
| `README.md` | Mobile project overview |
| `manifest.json` | Application metadata |
| `SCAFOLD_MANIFEST.json` | Repository scaffold definition |
| `tsconfig.json` | TypeScript configuration |
| `capacitor.config.ts` | Capacitor configuration |
| `tests/README.md` | Testing documentation |
| `android/README.md` | Android documentation |
| `ios/README.md` | iOS documentation |
| `ios/docs/PRIVACY_REVIEW.md` | iOS privacy review |
| `ios/docs/RELEASE_CHECKLIST.md` | iOS release checklist |

—

## 29. Engineering Principles

All mobile development must follow these principles:

1. Keep the mobile application modular.
2. Maintain one authoritative dependency configuration.
3. Keep backend business logic on the backend.
4. Protect student and applicant information.
5. Use secure native storage for sensitive credentials.
6. Avoid unnecessary native permissions.
7. Keep Android and iOS configurations consistent.
8. Maintain reproducible builds.
9. Test platform-specific behavior.
10. Document architectural changes.
11. Keep privacy disclosures accurate.
12. Do not mark incomplete functionality as production-ready.

—

## 30. Project Status

This README documents the intended architecture and engineering standards.

The following must be verified against the actual repository before production deployment:

- [ ] Root Capacitor configuration.
- [ ] Source directory implementation.
- [ ] API client implementation.
- [ ] Runtime configuration implementation.
- [ ] Native bridge implementation.
- [ ] Android generated project.
- [ ] iOS generated project.
- [ ] Secure storage integration.
- [ ] Document management integration.
- [ ] Production API connectivity.
- [ ] Automated test execution.
- [ ] Store signing and release configuration.

A documented feature is not necessarily an implemented feature.

—

**MEDORBITS GLOBAL**

Medical Education · Admissions · Student Services · Career Guidance · Recruitment
