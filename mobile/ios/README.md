# MedOrbits Global — iOS Application

**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Platform:** Apple iOS  
**Framework:** Capacitor 7  
**Bundle Identifier:** `com.medorbits.global`  
**Package:** `medorbits-mobile-ios`  
**License:** MIT

—

## 1. Overview

The MedOrbits Global iOS application provides mobile access to the MedOrbits education and student-services platform.

Core platform areas include:

- Medical education and admission guidance.
- NEET UG and PG admission information.
- MBBS, BDS, BAMS and allied healthcare courses.
- College and university discovery.
- Student applications and admission workflows.
- Document submission and verification.
- Career guidance and job assistance.
- Recruitment and internship services.
- Student support and notifications.

The iOS application uses Capacitor to package the web-based mobile frontend as a native iOS application.

The backend remains responsible for authentication, authorization, admissions data, document access, payments and business workflows.

—

## 2. Technology Stack

| Component | Technology |
|—|—|
| Mobile framework | Capacitor 7 |
| Native platform | iOS |
| Native language | Swift |
| IDE | Xcode |
| Runtime | Node.js |
| Package manager | npm |
| Web frontend | HTML, CSS, JavaScript |
| Backend integration | HTTPS REST API |
| Native dependency manager | CocoaPods, when required |
| Distribution | App Store Connect / TestFlight |

### Supported development environment

- macOS with a supported Xcode release.
- Node.js `^22.19.0 || ^24.0.0 || >=26.0.0`.
- npm `>=10.9.0`.
- Capacitor 7.
- Apple Developer account for distribution and signing.

Use JavaScript and Swift tooling supported by the actual installed Capacitor and Xcode versions.

—

## 3. Directory Structure

Recommended structure:

```text
mobile/
├── www/
│   ├── index.html
│   ├── manifest.json
│   ├── assets/
│   ├── pages/
│   ├── data/
│   └── locales/
│
└── ios/
    ├── package.json
    ├── package-lock.json
    ├── manifest.json
    ├── README.md
    │
    ├── AppDelegate.swift.example
    │
    ├── App/
    │   ├── App/
    │   │   ├── AppDelegate.swift
    │   │   ├── Info.plist
    │   │   ├── Assets.xcassets/
    │   │   └── Base.lproj/
    │   │
    │   └── App.xcodeproj/
    │
    ├── docs/
    │   ├── PRIVACY_REVIEW.md
    │   └── RELEASE_CHECKLIST.md
    │
    ├── scripts/
    │   └── prepare-ios.sh
    │
    └── sripts/
        └── prepare-ios.sh
```

**Note:** `sripts/` is retained as a legacy directory name if that is where the existing script resides. The recommended conventional directory is `scripts/`.

The actual generated Capacitor directory structure may differ. Treat the Xcode project as authoritative.

—

## 4. Package Configuration

The iOS package is defined in:

`/mobile/ios/package.json`

Package identity:

```json
{
  “name”: “medorbits-mobile-ios”,
  “version”: “3.2.2”,
  “private”: true,
  “type”: “module”,
  “packageManager”: “npm@10.9.0”
}
```

Capacitor dependencies should use compatible major versions:

- `@capacitor/core`
- `@capacitor/ios`
- `@capacitor/cli`

Keep Capacitor packages aligned on the same major version.

Install dependencies:

```bash
cd mobile/ios
npm install
```

For reproducible CI installation when a lockfile exists:

```bash
npm ci
```

—

## 5. Capacitor Configuration

The Capacitor configuration should be maintained in the mobile project root or another explicitly configured location.

Example configuration:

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

The example assumes the configuration is located at `/mobile/capacitor.config.ts`, with `/mobile/www` as the web directory.

If the configuration is located inside `/mobile/ios`, update `webDir` and all command paths accordingly.

Do not maintain conflicting app IDs, app names or web directories across configuration files.

—

## 6. iOS Build Preparation

### Requirements

Before building:

1. Install Xcode.
2. Install Node.js and npm.
3. Install the project dependencies.
4. Verify the Capacitor configuration.
5. Verify the web frontend build.
6. Confirm the iOS bundle identifier.
7. Verify signing and provisioning settings.

Check the environment:

```bash
node —version
npm —version
xcodebuild -version
xcode-select -p
```

Check Capacitor:

```bash
npx cap —version
npx cap doctor
```

—

## 7. Synchronize the iOS Project

From the directory containing the Capacitor configuration:

```bash
npx cap sync ios
```

This synchronizes the web assets and native plugin dependencies.

Other commands:

```bash
npx cap copy ios
npx cap update ios
npx cap open ios
```

Use `sync` after changing web assets, Capacitor plugins or native dependencies.

Do not run synchronization from an arbitrary directory. Run it where the intended Capacitor configuration is available.

—

## 8. Open the Xcode Project

Open the generated workspace when present:

```bash
open ios/App/App.xcworkspace
```

Alternatively, open the project:

```bash
open ios/App/App.xcodeproj
```

Use the workspace when the project uses CocoaPods.

The actual path depends on the generated Capacitor project structure.

### Xcode configuration

Verify:

- Product name: `MedOrbits`
- Bundle identifier: `com.medorbits.global`
- Version: `3.2.2`
- Build number: `1` for the initial release
- Deployment target: aligned with the generated project
- Signing team: authorized Apple Developer team
- Provisioning profile: valid for the selected distribution method

Do not assume the deployment target in `manifest.json` automatically configures Xcode.

—

## 9. App Identity and Branding

Use the following brand palette:

| Purpose | Color |
|—|—|
| Primary forest green | `#162D25` |
| Deep green | `#203B30` |
| Champagne gold | `#D6B779` |
| Warm cream | `#F5EBD8` |
| Warm sand | `#E8DDC9` |

Branding guidelines:

- Use consistent MedOrbits logos and app icons.
- Maintain readable text contrast.
- Avoid pure-white page sections in the web interface.
- Use native iOS system conventions for navigation and interaction.
- Support light and dark appearance where implemented.
- Ensure splash-screen branding matches the app icon.

—

## 10. API Integration

The iOS application should communicate with the MedOrbits backend through HTTPS.

Example production API base URL:

```text
https://medorbits.in/api
```

Confirm the actual deployed API prefix before release.

### API integration requirements

- Use a centralized API client.
- Apply request timeouts.
- Handle network failures.
- Validate server responses.
- Handle expired sessions.
- Support safe retries for eligible requests.
- Avoid exposing API secrets in frontend code.
- Do not log passwords, access tokens or sensitive documents.

### Backend responsibilities

The backend must enforce:

- User authentication.
- Role-based authorization.
- Application ownership.
- Document access permissions.
- Payment verification.
- Admission workflow validation.
- Audit logging.
- Rate limiting.

The mobile frontend must never be treated as an authorization boundary.

—

## 11. Authentication and Secure Storage

Authentication should use the backend’s approved session or token mechanism.

Security requirements:

- Store sensitive authentication credentials using iOS Keychain through an appropriate native integration.
- Avoid storing credentials in `localStorage`.
- Do not hardcode secrets in application bundles.
- Expire and revoke sessions appropriately.
- Handle logout and account switching.
- Protect sensitive screens when the session expires.
- Avoid including authentication data in analytics or logs.

Never assume that hiding a frontend control provides access protection.

—

## 12. Document Management

MedOrbits may support:

- Academic certificates.
- Identity documents.
- Admission application documents.
- Eligibility certificates.
- Supporting application records.
- Other authorized student documents.

Document handling requirements:

1. Authenticate the user.
2. Validate file type and size.
3. Upload using HTTPS.
4. Enforce server-side ownership and access controls.
5. Store documents securely on the backend.
6. Avoid exposing permanent public document URLs.
7. Use short-lived authorized download links where appropriate.
8. Record important access and modification events.
9. Support document deletion according to the retention policy.

Do not place confidential student documents in an unrestricted application directory.

—

## 13. Native Permissions

Request permissions only when a corresponding feature requires them.

Potential future permissions:

| Capability | Purpose |
|—|—|
| Camera | Photographing documents |
| Photo library | Selecting document images |
| Notifications | Admission and application updates |
| Face ID | Optional biometric authentication |
| Location | Only if a genuine location-based feature exists |
| Microphone | Only if a supported feature requires it |

For every enabled permission:

- Add a clear usage description.
- Explain the purpose to users.
- Request permission at the point of use.
- Provide a fallback when permission is denied.
- Avoid collecting unnecessary data.

Do not enable background modes without a documented requirement.

—

## 14. Push Notifications

Push notifications may eventually support:

- Admission deadlines.
- Application status updates.
- Document verification updates.
- Counselling notifications.
- Important institutional announcements.
- Support responses.

Before enabling push notifications:

1. Configure the Apple Push Notification service.
2. Enable the appropriate Xcode capability.
3. Configure the backend notification provider.
4. Register and manage device tokens securely.
5. Obtain user permission where required.
6. Avoid putting sensitive student information in notification previews.

Push notifications are not considered implemented merely because the application has a notification screen.

—

## 15. Deep Links and Universal Links

Potential supported routes:

```text
https://medorbits.in/mobile/
https://medorbits.in/admissions/
https://medorbits.in/student/
https://medorbits.in/applications/
```

Before enabling Universal Links:

- Configure Associated Domains in Xcode.
- Publish the Apple App Site Association file.
- Validate domain ownership and HTTPS.
- Verify routing inside the application.
- Handle unsupported and expired routes safely.

Do not enable Associated Domains until the required domain configuration is deployed.

—

## 16. Privacy and Compliance

Maintain the privacy review document:

`docs/PRIVACY_REVIEW.md`

Before submission:

- Publish an accessible privacy policy.
- Identify all categories of collected data.
- Document collection purposes.
- Document retention and deletion procedures.
- Review third-party SDK data collection.
- Complete Apple’s App Privacy disclosures accurately.
- Review Apple’s privacy manifest requirements.
- Review applicable Indian data protection requirements.
- Provide an account deletion process when required.
- Avoid collecting unnecessary personal information.

Do not claim regulatory or App Store compliance until the required reviews and evidence are complete.

—

## 17. Testing

Test on both simulator and physical devices.

### Functional testing

- Application launch.
- Login and logout.
- Navigation.
- Course discovery.
- Search.
- Admission information.
- Application workflows.
- Document upload and download.
- Session expiry.
- Network failure handling.
- Notifications, if implemented.
- Deep links, if implemented.

### Device testing

Test:

- Supported iPhone screen sizes.
- Portrait and landscape behavior where applicable.
- Safe areas.
- Keyboard interaction.
- Dynamic text sizes.
- Accessibility labels.
- Dark appearance, if supported.
- Slow and interrupted network connections.

### Security testing

Verify:

- No secrets in the application bundle.
- No unrestricted document access.
- No sensitive debug logging.
- No insecure HTTP API requests.
- No unauthorized access through manipulated client requests.
- Correct logout and session expiration.

—

## 18. Build Commands

Build the web frontend first using its actual package scripts.

Then synchronize:

```bash
npx cap sync ios
```

Build for the simulator or device through Xcode.

A command-line build example:

```bash
xcodebuild \
  -workspace ios/App/App.xcworkspace \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination ‘generic/platform=iOS’ \
  CODE_SIGNING_ALLOWED=NO \
  build
```

The workspace, scheme and destination must match the generated Xcode project.

For an App Store archive, configure valid signing and provisioning settings instead of using the unsigned build example.

—

## 19. TestFlight Distribution

Recommended release process:

1. Set the release version.
2. Increment the build number.
3. Run frontend and native tests.
4. Synchronize Capacitor.
5. Validate the release configuration.
6. Archive through Xcode.
7. Validate signing.
8. Upload the archive to App Store Connect.
9. Distribute to internal testers.
10. Resolve reported defects.
11. Complete the required App Store review information.

Do not reuse an already submitted build number.

—

## 20. App Store Release

Before submission, verify:

- App name and subtitle.
- App icon.
- Screenshots.
- Description.
- Keywords.
- Support URL.
- Privacy policy URL.
- App Privacy disclosures.
- Age rating.
- Export compliance answers.
- Sign-in requirements for reviewers.
- Account deletion information where applicable.
- Review notes.
- Production backend availability.

Apple resources:

- App Store Connect: https://appstoreconnect.apple.com/
- App Store Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- App Store Connect Help: https://developer.apple.com/help/app-store-connect/
- Human Interface Guidelines: https://developer.apple.com/design/human-interface-guidelines/

—

## 21. Release Documentation

Maintain these documents:

| Document | Purpose |
|—|—|
| `README.md` | iOS project documentation |
| `manifest.json` | Project metadata |
| `docs/PRIVACY_REVIEW.md` | Privacy and data review |
| `docs/RELEASE_CHECKLIST.md` | Release readiness |
| `AppDelegate.swift.example` | Native lifecycle reference |

Record each release with:

- Version.
- Build number.
- Git commit.
- Build environment.
- Test results.
- Signing identity.
- Release date.
- Known issues.
- Approval status.

—

## 22. Troubleshooting

### Capacitor CLI not found

```bash
npm install
npx cap —version
```

### iOS platform not synchronized

```bash
npx cap sync ios
```

### Workspace not found

Check the generated project:

```bash
find . -name “*.xcworkspace” -o -name “*.xcodeproj”
```

### Xcode signing errors

Verify:

- Apple Developer team.
- Bundle identifier.
- Provisioning profile.
- Certificate validity.
- Signing configuration.

### Missing web assets

Verify that the configured `webDir` exists and contains the application entry point.

### Plugin errors

Verify that all Capacitor packages use compatible major versions, then run:

```bash
npx cap sync ios
npx cap doctor
```

—

## 23. Production Readiness

The following are release gates, not claims that the features are already implemented.

- [ ] Capacitor configuration verified.
- [ ] Native Xcode project generated.
- [ ] Bundle identifier verified.
- [ ] App icons and splash screen completed.
- [ ] Production API verified.
- [ ] Authentication and Keychain integration tested.
- [ ] Document access controls tested.
- [ ] Privacy review approved.
- [ ] Permission descriptions reviewed.
- [ ] Accessibility testing completed.
- [ ] Physical-device testing completed.
- [ ] TestFlight testing completed.
- [ ] App Store metadata completed.
- [ ] Signing and provisioning verified.
- [ ] Release approval recorded.

—

## 24. Project Ownership and Maintenance

The iOS application is part of the MedOrbits Global platform.

Maintain the following principles:

1. Keep native configuration version-controlled.
2. Keep secrets outside the repository.
3. Keep Capacitor dependencies compatible.
4. Review native plugin permissions.
5. Test after every major dependency update.
6. Maintain privacy and release documentation.
7. Keep API contracts synchronized with the backend.
8. Use versioned releases and traceable build numbers.
9. Do not ship unverified placeholder routes or mock workflows.
10. Keep student information protected throughout the application lifecycle.

—

**MedOrbits Global**  
Medical Education · Admissions · Student Services · Career Guidance
