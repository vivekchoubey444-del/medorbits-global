MedOrbits Global — iOS Application

Version: 3.2.2
Platform: iOS
Framework: Capacitor + Swift
Minimum iOS Version: 16.0
Dependency Manager: Swift Package Manager (SPM)

⸻

1. Overview

The MedOrbits iOS application provides mobile access to the MedOrbits Global medical education, admissions, student services and career guidance platform.

The iOS application uses Capacitor for native application integration and Swift for native iOS functionality.

2. Project Structure

mobile/ios/app/
├── MedOrbits.xcodeproj/
│   ├── project.pbxproj
│   └── project.xcworkspace/
├── MedOrbits/
│   ├── App/
│   │   ├── AppDelegate.swift
│   │   ├── MedOrbitsApp.swift
│   │   ├── SceneDelegate.swift
│   │   └── DependencyContainer.swift
│   ├── Navigation/
│   ├── Features/
│   │   └── Authentication/
│   ├── Core/
│   ├── Resources/
│   └── SupportingFiles/
├── SupportingFiles/
│   ├── ExportOptions.plist
│   ├── GoogleService-Info.example.plist
│   └── PrivacyInfo.xcprivacy
├── scripts/
│   ├── archive.sh
│   ├── build.sh
│   ├── lint.sh
│   └── test.sh
├── Debug.xcconfig
├── Staging.xcconfig
├── Release.xcconfig
├── Shared.xcconfig
├── Secrets.example.xcconfig
├── Package.swift
├── .gitignore
├── .swiftlint.yml
└── README.md

The structure is the intended organization. Keep the actual Xcode project synchronized with files present in the repository.

3. Requirements

Install the following development tools:

* macOS with a supported version of Xcode.
* Xcode Command Line Tools.
* Swift 5.10 or compatible.
* Node.js 20 or later.
* npm 10 or compatible.
* Capacitor dependencies matching the web application.
* SwiftLint for code-quality checks.

Check installed versions:

xcodebuild -version
swift —version
node —version
npm —version

4. Dependency Management

This project uses Swift Package Manager for native dependencies.

CocoaPods is not required.

Open the project in Xcode and resolve packages:

cd mobile/ios/app
xcodebuild -resolvePackageDependencies \
  -project MedOrbits.xcodeproj \
  -scheme MedOrbits

Ensure the Capacitor Swift package version is compatible with the JavaScript Capacitor packages.

Package.swift is optional and should only be used if the project intentionally builds a separate Swift package target. The Xcode project remains the application build configuration.

5. Environment Configuration

The project supports three environments:

Environment	Configuration	Bundle identifier
Development	Debug	com.medorbits.app.dev
Staging	Staging	com.medorbits.app.staging
Production	Release	com.medorbits.app

Configuration files

* Shared.xcconfig — shared build settings.
* Debug.xcconfig — development settings.
* Staging.xcconfig — staging settings.
* Release.xcconfig — production settings.
* Secrets.example.xcconfig — configuration template.

Create a local Secrets.xcconfig from the example and provide the appropriate environment values.

Never commit actual credentials, private keys or signing certificates.

Ensure the Xcode project assigns the correct .xcconfig file to each build configuration.

6. Firebase Configuration

Firebase is optional and must be configured only when the application uses Firebase services.

1. Create or select the Firebase project.
2. Register the iOS application using the correct bundle identifier.
3. Download the generated GoogleService-Info.plist.
4. Add it to the appropriate Xcode target.
5. Keep the example template in source control, not the actual environment-specific configuration.

Do not use the example plist as a production configuration.

7. Build the Application

From the iOS application directory:

cd mobile/ios/app
chmod +x scripts/*.sh

Build for the simulator:

./scripts/build.sh

Build for a specific configuration:

CONFIGURATION=Staging ./scripts/build.sh

Build for a physical device:

PLATFORM=device ./scripts/build.sh

Use the script’s supported options and ensure the Xcode scheme and destinations exist.

8. Run Code Quality Checks

Run SwiftLint and available formatting checks:

./scripts/lint.sh

For strict validation:

./scripts/lint.sh —strict

Apply supported automatic formatting fixes:

./scripts/lint.sh —fix

Follow .swiftlint.yml as the project’s lint configuration.

9. Run Tests

Execute the test script:

./scripts/test.sh

Tests require a configured Xcode test target and a valid scheme with test actions.

Review generated .xcresult bundles for test failures and coverage information.

10. Archive and Export

Create an iOS archive:

./scripts/archive.sh

Export an IPA using an export options plist:

EXPORT_OPTIONS_PLIST=SupportingFiles/ExportOptions.plist \
./scripts/archive.sh

Before distribution, configure:

* Apple Developer Team ID.
* Signing certificates and provisioning.
* App Store Connect application record.
* Correct bundle identifier.
* Valid export options.

The archive script does not automatically guarantee App Store submission.

11. Privacy and Security

Privacy manifest

SupportingFiles/PrivacyInfo.xcprivacy declares applicable privacy practices and required-reason API usage.

Review declarations against actual application behavior and all included SDKs before release.

Secrets

Never commit:

* Production API credentials.
* Private signing keys.
* .p12 certificates.
* Provisioning profiles.
* Firebase service-account private keys.
* Local secrets configuration.

Authentication

* Store sensitive tokens in Keychain.
* Do not store passwords in UserDefaults.
* Validate and refresh sessions through the backend.
* Enforce authorization and validation server-side.
* Apply appropriate rate limits to authentication endpoints.

Network security

* Use HTTPS for production API communication.
* Validate TLS certificates.
* Maintain certificate pins and backup pins if certificate pinning is enabled.
* Never disable App Transport Security in production without a documented security requirement.

12. Deep Links

The application supports the configured MedOrbits URL scheme:

medorbits://

The intended website domain is:

https://medorbits.in

Configure Universal Links using:

* Associated Domains entitlement.
* Apple App Site Association (AASA) file.
* Matching application identifier.
* Valid URL routing in the application.

Validate authentication tokens and sensitive route parameters on the backend.

13. Git Policy

The .gitignore file excludes local build artifacts, signing materials, secrets and environment-specific Firebase configuration.

Keep the following project files tracked:

* project.pbxproj
* Package.swift (if used)
* Package.resolved
* .xcconfig templates
* PrivacyInfo.xcprivacy
* ExportOptions.plist template
* .swiftlint.yml
* Build and test scripts

Do not commit generated archives, DerivedData or private signing assets.

14. Release Checklist

* [ ]	Correct production bundle identifier.
* [ ]	Correct app version and build number.
* [ ]	Production API endpoint configured.
* [ ]	Firebase configuration verified, if applicable.
* [ ]	Privacy manifest reviewed.
* [ ]	Unused permission descriptions removed.
* [ ]	Push notification capability configured, if applicable.
* [ ]	Universal Links configured, if applicable.
* [ ]	Signing and provisioning verified.
* [ ]	Dependencies resolved successfully.
* [ ]	SwiftLint checks reviewed.
* [ ]	Unit and integration tests completed.
* [ ]	Physical-device testing completed.
* [ ]	Archive and export completed.
* [ ]	App Store privacy disclosures reviewed.

15. Maintenance

Keep the following aligned when upgrading the application:

* Capacitor JavaScript and Swift package versions.
* Xcode and Swift toolchain requirements.
* iOS deployment target.
* Privacy manifests for third-party SDKs.
* API environment configuration.
* Build scripts and CI workflows.
* App Store signing and distribution settings.

⸻

MedOrbits Global
Medical Education · Admissions · Student Services · Career Guidance

Repository: MedOrbits Global
Application Version: 3.2.2