MedOrbits Global — iOS Troubleshooting Guide

Version: 3.2.2
Platform: iOS 16+
Build System: Xcode + Swift Package Manager

1. Environment Issues

Problem	Resolution
Xcode not found	Install Xcode and Command Line Tools
Swift unavailable	Verify Xcode toolchain selection
Node.js missing	Install Node.js 20+
npm command unavailable	Reinstall or configure Node.js
Incorrect toolchain	Check xcode-select -p

Useful commands:

xcodebuild -version
swift —version
xcode-select -p
node —version
npm —version

2. Xcode Build Issues

Problem	Resolution
Project not found	Verify .xcodeproj path
Scheme unavailable	Check shared Xcode schemes
Bundle ID conflict	Verify build configuration
Swift compilation failure	Review compiler diagnostics
Missing source file	Check project file membership
Deployment target mismatch	Verify iOS deployment settings

Clean generated build artifacts:

./mobile/ios/scripts/clean-ios.sh

3. Swift Package Manager

Package resolution failure

cd mobile/ios/app
xcodebuild \
  -resolvePackageDependencies \
  -project MedOrbits.xcodeproj \
  -scheme MedOrbits

Check:

* Network connectivity.
* Package repository availability.
* Version constraints.
* Xcode compatibility.
* Package product linkage.

Keep Package.resolved synchronized with the project.

4. Capacitor Issues

Problem	Resolution
Capacitor CLI missing	Install project dependencies
Native plugin unavailable	Verify plugin installation
Web assets missing	Check web build directory
Native project mismatch	Run Capacitor synchronization
Version conflict	Align Capacitor package versions

Run:

./mobile/ios/scripts/sync-capacitor.sh

Review native changes before committing synchronization results.

5. Code Signing Problems

Problem	Resolution
Signing certificate missing	Verify Apple Developer certificates
Provisioning profile invalid	Refresh provisioning profile
Team not selected	Configure development team
Entitlement mismatch	Verify App ID capabilities
IPA export failure	Review export options and signing

Inspect certificates:

security find-identity -v -p codesigning

6. Simulator Issues

Simulator unavailable

xcrun simctl list devices available

Boot a simulator

xcrun simctl boot “iPhone 17”

Open application

xcrun simctl openurl booted “medorbits://login”

Verify the simulator runtime is installed and compatible with the Xcode version.

7. Test Failures

Problem	Resolution
Test target missing	Add an Xcode test target
Test scheme unavailable	Configure a shared test scheme
Simulator test fails	Verify simulator destination
UI test cannot launch	Check application launch configuration
Result bundle missing	Review xcodebuild output

Run:

./mobile/ios/scripts/test-ios.sh

8. Authentication Issues

Check:

* API endpoint configuration.
* Network connectivity.
* Token expiration.
* Backend authentication responses.
* Keychain access.
* Device date and time.
* OTP expiry and rate limits.

Never print passwords, OTPs or authentication tokens while debugging.

9. API and Network Issues

Problem	Resolution
Connection timeout	Verify backend availability
HTTP 401	Check session validity
HTTP 403	Verify authorization
HTTP 404	Check endpoint configuration
HTTP 429	Review rate limits
TLS failure	Verify certificates and hostname
Upload failure	Check file size and server limits

Use AppLogger and sanitized diagnostic information.

10. Push Notification Issues

Check:

* Push Notifications capability.
* APNs authentication configuration.
* Provisioning profile.
* Device registration.
* Notification permission.
* Backend device-token registration.
* Firebase configuration, if used.

Use a physical device for APNs testing.

11. Deep-Link Issues

Verify:

* medorbits URL scheme.
* Associated Domains entitlement.
* AASA file availability.
* AppRoute mappings.
* Domain validation.
* Authentication state.

Test:

xcrun simctl openurl booted “medorbits://login”

12. Privacy and Permission Issues

Check:

* Info.plist usage descriptions.
* Runtime permission requests.
* Privacy manifest declarations.
* App Store privacy disclosures.
* Entitlements and capabilities.

Request only permissions required by the active feature.

13. Diagnostic Workflow

Recommended order:

Environment Validation
        |
        v
Project Validation
        |
        v
Dependency Resolution
        |
        v
Capacitor Synchronization
        |
        v
SwiftLint and Syntax Checks
        |
        v
Simulator Build
        |
        v
Automated Tests
        |
        v
Device Testing
        |
        v
Release Archive

Run validation:

./mobile/ios/scripts/validate-ios.sh

14. Reporting an Issue

Include:

* iOS version.
* Xcode version.
* Device or simulator model.
* Build configuration.
* Exact error message.
* Relevant sanitized logs.
* Steps to reproduce.
* Expected behavior.
* Actual behavior.

Never attach credentials, private keys or personal documents.

15. Recovery Checklist

* [ ]	Environment validated.
* [ ]	Xcode project verified.
* [ ]	Dependencies resolved.
* [ ]	Capacitor synchronized.
* [ ]	Build errors reviewed.
* [ ]	Tests reviewed.
* [ ]	Signing configuration checked.
* [ ]	Privacy settings reviewed.
* [ ]	Device behavior verified.

⸻

MedOrbits Global — iOS Troubleshooting