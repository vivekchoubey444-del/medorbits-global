MedOrbits Global — iOS Signing & Provisioning

Version: 3.2.2
Platform: iOS 16+
Distribution: Apple Developer Program

1. Overview

Code signing verifies the identity of the developer and allows iOS to install and run the MedOrbits application.

This guide covers:

* Apple Developer certificates.
* App identifiers.
* Provisioning profiles.
* Xcode signing configuration.
* Fastlane Match.
* App Store distribution.

2. Bundle Identifiers

Environment	Bundle identifier
Development	com.medorbits.app.dev
Staging	com.medorbits.app.staging
Production	com.medorbits.app

Each identifier must be registered in the Apple Developer account.

3. Required Apple Developer Access

You need:

* Active Apple Developer Program membership.
* App ID registration access.
* Certificate management access.
* Provisioning profile management access.
* App Store Connect access for distribution.

4. Signing Certificates

Certificate	Purpose
Apple Development	Development and device testing
Apple Distribution	App Store distribution

Keep private signing keys secure.

Never commit .p12, .p8, .cer or provisioning profile files.

5. Provisioning Profiles

Provisioning profiles associate:

* Application identifier.
* Signing certificate.
* Authorized capabilities.
* Device registration where applicable.
* Distribution method.

Use the appropriate profile for each environment.

6. Xcode Configuration

Open:

mobile/ios/app/MedOrbits.xcodeproj

Select the MedOrbits application target.

Navigate to:

Signing & Capabilities

Configure:

* Team.
* Bundle identifier.
* Automatically manage signing.
* Required capabilities.

For production, verify the signing configuration before archiving.

7. Build Configurations

Configuration	Environment	Bundle ID
Debug	Development	com.medorbits.app.dev
Staging	Staging	com.medorbits.app.staging
Release	Production	com.medorbits.app

Ensure the correct .xcconfig is assigned to each Xcode configuration.

8. Automatic Signing

Recommended for standard development and small release teams.

1. Open the Xcode project.
2. Select the application target.
3. Enable Automatically manage signing.
4. Select the correct Team.
5. Verify the bundle identifier.
6. Confirm required capabilities.

9. Fastlane Match

Fastlane Match can manage shared signing assets for a development team.

Example environment variables:

APPLE_TEAM_ID=YOUR_TEAM_ID
IOS_BUNDLE_IDENTIFIER=com.medorbits.app
MATCH_GIT_URL=YOUR_PRIVATE_CERTIFICATE_REPOSITORY
MATCH_PASSWORD=YOUR_MATCH_PASSWORD

Use a private, access-controlled certificate repository.

Never place real values in committed configuration files.

10. Validate Signing

Inspect available signing identities:

security find-identity -v -p codesigning

Inspect provisioning profiles:

ls “$HOME/Library/MobileDevice/Provisioning Profiles”

Inspect archive signing information:

codesign -dv —verbose=4 path/to/MedOrbits.app

11. Archive and Export

Create a release archive:

CONFIGURATION=Release \
./mobile/ios/scripts/archive-ios.sh

Export the IPA:

EXPORT_OPTIONS_PLIST=“$PWD/mobile/ios/app/SupportingFiles/ExportOptions.plist” \
./mobile/ios/scripts/archive-ios.sh

Verify the export method and signing settings before distribution.

12. Security Requirements

* Store signing credentials securely.
* Restrict certificate repository access.
* Use strong Match encryption passwords.
* Rotate compromised certificates.
* Revoke compromised credentials promptly.
* Protect CI/CD signing secrets.
* Avoid sharing private signing keys.
* Keep development and production identities separate where appropriate.

13. Troubleshooting

Issue	Recommended action
No signing certificate	Create or import a valid certificate
Provisioning mismatch	Verify App ID and capabilities
Bundle ID conflict	Check registered App ID
Team unavailable	Verify Apple Developer access
Export failure	Review ExportOptions.plist
Missing entitlement	Update App ID and provisioning profile
Certificate expired	Renew signing assets

14. Release Checklist

* [ ]	Apple Developer membership active.
* [ ]	Production App ID registered.
* [ ]	Bundle identifier verified.
* [ ]	Apple Distribution certificate valid.
* [ ]	Provisioning profile valid.
* [ ]	Required capabilities enabled.
* [ ]	Entitlements reviewed.
* [ ]	Team ID configured.
* [ ]	Export options verified.
* [ ]	Signing secrets protected.
* [ ]	Release archive successfully generated.

⸻

MedOrbits Global — Signing & Provisioning