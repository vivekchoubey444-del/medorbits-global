MedOrbits Global — iOS Application

Project: MedOrbits Global
Version: 3.2.2
Platform: Apple iOS
Framework: Capacitor 7
Bundle Identifier: com.medorbits.app
Package: medorbits-mobile-ios
Deployment Target: iOS 16.0
License: MIT

⸻

1. Overview

The MedOrbits Global iOS application provides mobile access to the MedOrbits education and student-services platform.

Core platform areas include:

* Medical education and admission guidance.
* NEET UG and PG admission information.
* MBBS, BDS, BAMS and allied healthcare courses.
* College and university discovery.
* Student applications and admission workflows.
* Document submission and verification.
* Career guidance and job assistance.
* Recruitment and internship services.
* Student support and notifications.

The iOS application uses Capacitor to package the web-based mobile frontend as a native iOS application.

The native iOS layer provides platform integration, navigation, secure storage, device permissions and other native capabilities.

The backend remains responsible for authentication, authorization, admissions data, document access, payments and business workflows.

⸻

2. Technology Stack

Component	Technology
Mobile framework	Capacitor 7
Native platform	iOS
Native language	Swift
IDE	Xcode
Runtime	Node.js
Package manager	npm
Web frontend	HTML, CSS, JavaScript
Backend integration	HTTPS REST API
Native dependency manager	Swift Package Manager
Distribution	App Store Connect / TestFlight

Supported development environment

* macOS with a supported Xcode release.
* Node.js ^22.19.0 || ^24.0.0 || >=26.0.0.
* npm >=10.9.0.
* Capacitor 7.
* Swift version supported by the installed Xcode.
* Apple Developer account for distribution and signing.

The project uses Swift Package Manager for native dependencies. CocoaPods is not the configured dependency-management approach.

⸻

3. Directory Structure

Current project structure and recommended organization:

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
    ├── AppDelegate.swift.example
    │
    ├── app/
    │   ├── MedOrbits.xcodeproj/
    │   ├── MedOrbits/
    │   │   ├── App/
    │   │   ├── Core/
    │   │   ├── Features/
    │   │   ├── Navigation/
    │   │   ├── Resources/
    │   │   ├── SupportingFiles/
    │   │   └── Assets.xcassets/
    │   └── README.md
    │
    ├── config/
    │   ├── Shared.xcconfig
    │   ├── Debug.xcconfig
    │   ├── Staging.xcconfig
    │   ├── Release.xcconfig
    │   ├── Info.plist.example
    │   ├── PrivacyInfo.xcprivacy
    │   ├── Secrets.example.xcconfig
    │   ├── Entitlements/
    │   │   ├── Development.entitlements
    │   │   ├── Staging.entitlements
    │   │   └── Production.entitlements
    │   ├── Export/
    │   │   └── ExportOptions.plist
    │   └── firebase/
    │       └── GoogleService-Info.example.plist
    │
    ├── docs/
    │   ├── APP_STORE_SUBMISSION.md
    │   ├── ARCHITECTURE.md
    │   ├── BUILD_GUIDE.md
    │   ├── CHANGELOG.md
    │   ├── DEEP_LINKS.md
    │   ├── DEPENDENCY_MANAGEMENT.md
    │   ├── PUSH_NOTIFICATIONS.md
    │   ├── SECURITY_GUIDELINES.md
    │   ├── SIGNING_AND_PROVISIONING.md
    │   └── TROUBLESHOOTING.md
    │
    └── scripts/
        ├── prepare-ios.sh
        ├── build-ios.sh
        ├── archive-ios.sh
        ├── clean-ios.sh
        ├── sync-capacitor.sh
        ├── test-ios.sh
        └── validate-ios.sh

Directory conventions:

* app/ contains the native Xcode project and Swift application source.
* config/ contains environment-specific build configuration, signing references and templates.
* docs/ contains engineering, security, build and release documentation.
* scripts/ contains native build and validation automation.
* www/ contains the web frontend build consumed by Capacitor.

The tree describes the intended organization. Verify individual paths against the actual repository before configuring Xcode build phases.

Use scripts/ as the canonical directory name. Do not maintain duplicate scripts/ and sripts/ directories.

⸻

4. Package Configuration

The iOS package is defined in:

/mobile/ios/package.json

Package identity:

{
  “name”: “medorbits-mobile-ios”,
  “version”: “3.2.2”,
  “private”: true,
  “license”: “MIT”,
  “type”: “module”,
  “packageManager”: “npm@10.9.0”
}

Capacitor dependencies:

* @capacitor/core
* @capacitor/ios
* @capacitor/cli

Keep all Capacitor packages aligned on compatible major versions.

Install dependencies

cd mobile/ios
npm install

For reproducible CI installation:

npm ci

Available package commands

npm run check:environment
npm run sync
npm run copy
npm run update
npm run open
npm run run
npm run doctor

The Capacitor configuration must be discoverable from the directory where these commands execute. Configure its location explicitly if it is maintained outside /mobile/ios.

⸻

5. Capacitor Configuration

Maintain one authoritative Capacitor configuration for the mobile application.

The configuration should identify:

* Application ID: com.medorbits.app
* Application name: MedOrbits
* Web asset directory: ../www, if the configuration is located in /mobile/ios.
* iOS platform preferences.
* Native plugin configuration.

Example:

import type { CapacitorConfig } from ‘@capacitor/cli’;
const config: CapacitorConfig = {
  appId: ‘com.medorbits.app’,
  appName: ‘MedOrbits’,
  webDir: ‘../www’,
  ios: {
    contentInset: ‘automatic’,
    preferredContentMode: ‘mobile’
  }
};
export default config;

The example assumes the configuration is located at /mobile/ios/capacitor.config.ts.

If it is located at /mobile/capacitor.config.ts, adjust webDir to www.

Do not maintain conflicting app IDs, app names or web directories across configuration files.

The Capacitor configuration, manifest.json, Xcode target and build configurations must agree.

⸻

6. iOS Build Preparation

Requirements

Before building:

1. Install Xcode.
2. Install Node.js and npm.
3. Install package dependencies.
4. Verify Capacitor configuration discovery.
5. Verify the web frontend build.
6. Confirm the iOS bundle identifier.
7. Verify signing and provisioning settings.
8. Resolve Swift Package Manager dependencies.

Check the environment

node —version
npm —version
xcodebuild -version
xcode-select -p

Check Capacitor

npx cap —version
npx cap doctor

Prepare the project

cd mobile/ios
npm ci
npm run check:environment
npm run doctor

Run preparation scripts only after confirming their expected repository paths and configuration files.

⸻

7. Synchronize the iOS Project

Run synchronization from the directory containing the intended Capacitor configuration:

npm run sync

Equivalent command:

npx cap sync ios

Other commands:

npx cap copy ios
npx cap update ios
npx cap open ios

Use sync after changing web assets, Capacitor plugins or native dependencies.

Synchronization can modify generated native project files. Review changes before committing them.

Do not run synchronization from an arbitrary directory.

⸻

8. Open the Xcode Project

The native project is located at:

/mobile/ios/app/MedOrbits.xcodeproj

Open it using:

open mobile/ios/app/MedOrbits.xcodeproj

If a workspace is generated or introduced by a dependency integration, open the appropriate workspace instead.

Xcode configuration

Verify:

* Product name: MedOrbits
* Bundle identifier: com.medorbits.app
* Version: 3.2.2
* Initial build number: 1
* Deployment target: iOS 16.0
* Signing team: authorized Apple Developer team
* Provisioning profile: valid for the selected distribution method
* Scheme: MedOrbits
* Build configurations: Debug, Staging and Release

The project uses Swift Package Manager. Do not assume a CocoaPods workspace exists.

The Xcode project and its active build settings are authoritative for native build configuration.

⸻

9. App Identity and Branding

Use the established MedOrbits brand palette.

Purpose	Color
Primary maroon	#762B3D
Deep maroon	#4A1728
Burgundy	#8B3A50
Rose	#C98591
Champagne	#E8D7B9
Gold	#B99A62
Primary background	#F5EFE8
Secondary background	#EEE4DA
Elevated surface	#E8DDD2

Branding guidelines:

* Use consistent MedOrbits logos and app icons.
* Maintain readable text contrast.
* Avoid pure-white sections in the web interface.
* Use premium, softly tinted backgrounds.
* Use native iOS system conventions for navigation and interaction.
* Support light and dark appearance where implemented.
* Ensure launch-screen branding matches the app icon.
* Keep native and web branding consistent.

The native application should use the centralized Swift design system rather than duplicating color definitions throughout feature files.

⸻

10. API Integration

The iOS application communicates with the MedOrbits backend through HTTPS.

The API base URL must be configured through the environment-specific build configuration.

Example production endpoint:

https://medorbits.in/api

Confirm the deployed API prefix before release.

Environment configuration

Environment	Configuration
Development	Debug.xcconfig
Staging	Staging.xcconfig
Production	Release.xcconfig

The environment-specific API URL is supplied through:

API_BASE_URL = $(PRODUCTION_API_BASE_URL)

Development and staging configurations must use their corresponding environment variables.

API integration requirements

* Use a centralized API client.
* Apply request timeouts.
* Handle network failures.
* Validate server responses.
* Handle expired sessions.
* Support safe retries for eligible requests.
* Avoid exposing API secrets in frontend code.
* Do not log passwords, access tokens or sensitive documents.

Backend responsibilities

The backend must enforce:

* User authentication.
* Role-based authorization.
* Application ownership.
* Document access permissions.
* Payment verification.
* Admission workflow validation.
* Audit logging.
* Rate limiting.

The mobile frontend must never be treated as an authorization boundary.

⸻

11. Authentication and Secure Storage

Authentication should use the backend’s approved session or token mechanism.

Security requirements:

* Store sensitive authentication credentials using iOS Keychain.
* Avoid storing credentials in localStorage.
* Do not hardcode secrets in application bundles.
* Expire and revoke sessions appropriately.
* Handle logout and account switching.
* Validate restored sessions with the backend.
* Protect sensitive screens when sessions expire.
* Avoid including authentication data in analytics or logs.

Biometric authentication may be used as a local authentication convenience. It does not replace server-side session validation.

Never assume that hiding a frontend control provides access protection.

⸻

12. Document Management

MedOrbits may support:

* Academic certificates.
* Identity documents.
* Admission application documents.
* Eligibility certificates.
* Supporting application records.
* Other authorized student documents.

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

⸻

13. Native Permissions

Request permissions only when a corresponding feature requires them.

Potential permissions:

Capability	Purpose
Camera	Photographing documents
Photo library	Selecting document images
Notifications	Admission and application updates
Face ID	Optional biometric authentication
Location	Only for a genuine location-based feature
Microphone	Only for a supported feature
Contacts	Only for a documented contact feature

For every enabled permission:

* Add a clear usage description.
* Explain the purpose to users.
* Request permission at the point of use.
* Provide a fallback when permission is denied.
* Avoid collecting unnecessary data.

Remove unused permission descriptions from the production Info.plist.

Do not enable background modes without a documented requirement.

⸻

14. Push Notifications

Push notifications may support:

* Admission deadlines.
* Application status updates.
* Document verification updates.
* Counselling notifications.
* Important institutional announcements.
* Support responses.

Before enabling push notifications:

1. Configure Apple Push Notification service.
2. Enable the appropriate Xcode capability.
3. Configure the backend notification provider.
4. Register and manage device tokens securely.
5. Obtain user permission where required.
6. Handle token refresh and invalidation.
7. Avoid putting sensitive student information in notification previews.

The production and staging entitlements must match their respective signing and provisioning configurations.

Push notifications are not considered implemented merely because the application has a notification screen.

⸻

15. Deep Links and Universal Links

Potential supported routes:

https://medorbits.in/mobile/
https://medorbits.in/admissions/
https://medorbits.in/student/
https://medorbits.in/applications/

Custom URL scheme:

medorbits://

Before enabling Universal Links:

* Configure Associated Domains in Xcode.
* Publish the Apple App Site Association file.
* Validate domain ownership and HTTPS.
* Verify routing inside the application.
* Handle unsupported and expired routes safely.
* Validate sensitive route parameters on the backend.

Do not enable Associated Domains until the required domain configuration is deployed.

See docs/DEEP_LINKS.md.

⸻

16. Privacy and Compliance

Maintain the privacy review documentation and the application’s privacy manifest.

Relevant files:

config/PrivacyInfo.xcprivacy
docs/SECURITY_GUIDELINES.md
docs/APP_STORE_SUBMISSION.md

Before submission:

* Publish an accessible privacy policy.
* Identify all categories of collected data.
* Document collection purposes.
* Document retention and deletion procedures.
* Review third-party SDK data collection.
* Complete Apple App Privacy disclosures accurately.
* Review Apple privacy manifest requirements.
* Verify required-reason API declarations and reason codes.
* Review applicable Indian data protection requirements.
* Provide an account deletion process where required.
* Avoid collecting unnecessary personal information.

The privacy manifest must reflect actual application and SDK behavior. Do not treat example declarations as automatically compliant.

Do not claim regulatory or App Store compliance until the required reviews and evidence are complete.

⸻

17. Testing

Test on both simulator and physical devices.

Functional testing

* Application launch.
* Login and logout.
* Navigation.
* Course discovery.
* Search.
* Admission information.
* Application workflows.
* Document upload and download.
* Session expiry.
* Network failure handling.
* Notifications, if implemented.
* Deep links, if implemented.

Device testing

Test:

* Supported iPhone screen sizes.
* Portrait and landscape behavior where applicable.
* Safe areas.
* Keyboard interaction.
* Dynamic text sizes.
* Accessibility labels.
* Dark appearance, if supported.
* Slow and interrupted network connections.

Security testing

Verify:

* No secrets in the application bundle.
* No unrestricted document access.
* No sensitive debug logging.
* No insecure HTTP API requests.
* No unauthorized access through manipulated client requests.
* Correct logout and session expiration.
* Correct entitlement and provisioning alignment.

Use the available project scripts where their prerequisites are satisfied:

./scripts/validate-ios.sh
./scripts/build-ios.sh
./scripts/test-ios.sh

A test command requires a valid test target and shared Xcode scheme.

⸻

18. Build Commands

Build the web frontend first using its actual package scripts.

Then synchronize Capacitor:

cd mobile/ios
npm run sync

Resolve native dependencies:

xcodebuild \
  -resolvePackageDependencies \
  -project app/MedOrbits.xcodeproj \
  -scheme MedOrbits

Build for the simulator:

xcodebuild \
  -project app/MedOrbits.xcodeproj \
  -scheme MedOrbits \
  -configuration Debug \
  -sdk iphonesimulator \
  CODE_SIGNING_ALLOWED=NO \
  build

Build for a generic iOS device:

xcodebuild \
  -project app/MedOrbits.xcodeproj \
  -scheme MedOrbits \
  -configuration Release \
  -sdk iphoneos \
  -destination ‘generic/platform=iOS’ \
  CODE_SIGNING_ALLOWED=NO \
  build

The scheme must exist in the Xcode project.

For an App Store archive, configure valid signing and provisioning settings instead of using the unsigned build example.

⸻

19. TestFlight Distribution

Recommended release process:

1. Set the release version.
2. Increment the build number.
3. Run frontend and native tests.
4. Synchronize Capacitor.
5. Validate the release configuration.
6. Resolve Swift Package Manager dependencies.
7. Archive through Xcode.
8. Validate signing and entitlements.
9. Upload the archive to App Store Connect.
10. Distribute to internal testers.
11. Resolve reported defects.
12. Complete the required App Store review information.

Use the production bundle identifier:

com.medorbits.app

Do not reuse an already submitted build number.

⸻

20. App Store Release

Before submission, verify:

* App name and subtitle.
* App icon.
* Screenshots.
* Description.
* Keywords.
* Support URL.
* Privacy policy URL.
* App Privacy disclosures.
* Age rating.
* Export compliance answers.
* Sign-in requirements for reviewers.
* Account deletion information where applicable.
* Review notes.
* Production backend availability.
* Production signing and provisioning.
* Privacy manifest and SDK declarations.

Apple resources:

* App Store Connect: https://appstoreconnect.apple.com/
* App Store Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
* App Store Connect Help: https://developer.apple.com/help/app-store-connect/
* Human Interface Guidelines: https://developer.apple.com/design/human-interface-guidelines/

⸻

21. Release Documentation

Maintain these documents:

Document	Purpose
README.md	iOS project documentation
manifest.json	Project metadata
docs/BUILD_GUIDE.md	Build instructions
docs/ARCHITECTURE.md	Native architecture
docs/SECURITY_GUIDELINES.md	Security requirements
docs/DEEP_LINKS.md	Deep-link configuration
docs/PUSH_NOTIFICATIONS.md	Notification integration
docs/PRIVACY_REVIEW.md	Privacy and data review
docs/RELEASE_CHECKLIST.md	Release readiness
docs/APP_STORE_SUBMISSION.md	Store submission
docs/CHANGELOG.md	Version history

The privacy review and release checklist should be added if they are not yet present.

Record each release with:

* Version.
* Build number.
* Git commit.
* Build environment.
* Test results.
* Signing identity.
* Release date.
* Known issues.
* Approval status.

⸻

22. Troubleshooting

Capacitor CLI not found

cd mobile/ios
npm install
npx cap —version

Capacitor configuration not found

Verify the location of capacitor.config.ts or capacitor.config.json.

Run Capacitor commands from the configured project root, or pass the appropriate configuration path.

iOS platform not synchronized

npm run sync

Xcode project not found

find . -name “*.xcworkspace” -o -name “*.xcodeproj”

Swift Package Manager errors

Resolve dependencies:

xcodebuild \
  -resolvePackageDependencies \
  -project app/MedOrbits.xcodeproj \
  -scheme MedOrbits

Xcode signing errors

Verify:

* Apple Developer team.
* Bundle identifier.
* Provisioning profile.
* Certificate validity.
* Entitlements.
* Associated Domains registration.
* App Groups registration.
* Keychain access group registration.

Missing web assets

Verify that the configured webDir exists and contains the application entry point.

Plugin errors

Verify that Capacitor packages use compatible major versions, then run:

npm run sync
npm run doctor

Build configuration errors

Verify:

* The selected .xcconfig is attached to the correct Xcode configuration.
* Shared.xcconfig resolves correctly.
* Secrets.xcconfig exists locally when required.
* Info.plist exists at the configured path.
* The selected entitlement file exists.
* The scheme and target names match the project.

⸻

23. Production Readiness

The following are release gates, not claims that the features are already implemented.

* [ ]	Capacitor configuration verified.
* [ ]	Native Xcode project verified.
* [ ]	Bundle identifier verified.
* [ ]	iOS deployment target verified.
* [ ]	App icons and launch screen completed.
* [ ]	Production API verified.
* [ ]	Authentication and Keychain integration tested.
* [ ]	Document access controls tested.
* [ ]	Privacy review approved.
* [ ]	Privacy manifest validated.
* [ ]	Permission descriptions reviewed.
* [ ]	Associated Domains configured, if used.
* [ ]	Push notifications tested, if used.
* [ ]	Accessibility testing completed.
* [ ]	Physical-device testing completed.
* [ ]	TestFlight testing completed.
* [ ]	App Store metadata completed.
* [ ]	Signing and provisioning verified.
* [ ]	Release approval recorded.

⸻

24. Project Ownership and Maintenance

The iOS application is part of the MedOrbits Global platform.

Maintain the following principles:

1. Keep native configuration version-controlled.
2. Keep secrets outside the repository.
3. Keep Capacitor dependencies compatible.
4. Use Swift Package Manager for native dependency management.
5. Review native plugin permissions.
6. Test after every major dependency update.
7. Maintain privacy and release documentation.
8. Keep API contracts synchronized with the backend.
9. Use versioned releases and traceable build numbers.
10. Do not ship unverified placeholder routes or mock workflows.
11. Keep student information protected throughout the application lifecycle.
12. Maintain one authoritative source for bundle identifiers, deployment targets and environment settings.

⸻

MedOrbits Global
Medical Education · Admissions · Student Services · Career Guidance