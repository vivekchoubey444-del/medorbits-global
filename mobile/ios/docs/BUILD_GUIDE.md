MedOrbits Global — iOS Build Guide

Version: 3.2.2
Platform: iOS 16+
Build System: Xcode + Swift Package Manager
Framework: Capacitor + Swift

1. Prerequisites

* macOS
* Xcode
* Xcode Command Line Tools
* Swift 5.10+
* Node.js 20+
* npm 10+
* Apple Developer account for device distribution

Verify installation:

xcodebuild -version
swift —version
node —version
npm —version

2. Project Structure

mobile/ios/
├── app/
│   ├── MedOrbits.xcodeproj/
│   ├── MedOrbits/
│   ├── SupportingFiles/
│   ├── scripts/
│   ├── Package.swift
│   └── README.md
├── docs/
└── scripts/
    ├── prepare-ios.sh
    ├── validate-ios.sh
    ├── sync-capacitor.sh
    ├── build-ios.sh
    ├── test-ios.sh
    ├── archive-ios.sh
    └── clean-ios.sh

3. Prepare the Environment

From the repository root:

chmod +x mobile/ios/scripts/*.sh
./mobile/ios/scripts/prepare-ios.sh

This prepares dependencies, synchronizes Capacitor when available and resolves Xcode packages.

4. Capacitor Synchronization

Run after updating web assets or Capacitor dependencies:

./mobile/ios/scripts/sync-capacitor.sh

Ensure the Capacitor configuration points to the correct web build directory.

5. Validate the Project

./mobile/ios/scripts/validate-ios.sh

This checks project structure, configuration, shell syntax and available SwiftLint rules.

6. Build Configurations

Configuration	Purpose
Debug	Development
Staging	Pre-production
Release	Production

Debug build

./mobile/ios/scripts/build-ios.sh

Staging build

CONFIGURATION=Staging \
./mobile/ios/scripts/build-ios.sh

Release build

CONFIGURATION=Release \
./mobile/ios/scripts/build-ios.sh

7. Simulator Build

PLATFORM=simulator \
./mobile/ios/scripts/build-ios.sh

Specify a simulator:

DESTINATION=“platform=iOS Simulator,name=iPhone 17 Pro” \
./mobile/ios/scripts/build-ios.sh

8. Physical Device Build

PLATFORM=device \
CONFIGURATION=Release \
./mobile/ios/scripts/build-ios.sh

Configure signing and provisioning in Xcode before deploying to a physical device.

9. Run Tests

./mobile/ios/scripts/test-ios.sh

Custom simulator:

DESTINATION=“platform=iOS Simulator,name=iPhone 17 Pro” \
./mobile/ios/scripts/test-ios.sh

A valid Xcode test target and scheme Test action are required.

10. Create an Archive

./mobile/ios/scripts/archive-ios.sh

The archive is generated under:

mobile/ios/app/build/

11. Export IPA

EXPORT_OPTIONS_PLIST=“$PWD/mobile/ios/app/SupportingFiles/ExportOptions.plist” \
./mobile/ios/scripts/archive-ios.sh

Ensure the export options use the correct Apple Developer Team and distribution method.

12. Build Artifacts

Expected outputs:

app/build/
├── DerivedData/
├── MedOrbits-Release.xcarchive
├── export/
└── test-results/

Actual output locations depend on script configuration.

13. Clean Build Artifacts

./mobile/ios/scripts/clean-ios.sh

Optional global cleanup:

CLEAN_GLOBAL_DERIVED_DATA=true \
./mobile/ios/scripts/clean-ios.sh

This removes Xcode DerivedData for all projects on the Mac.

14. Troubleshooting

Problem	Recommended action
Xcode not found	Install Xcode and Command Line Tools
Package resolution failure	Check network and SPM dependencies
Capacitor sync failure	Check npm dependencies and Capacitor versions
Signing failure	Verify Team ID and provisioning
Simulator unavailable	Check installed simulator runtimes
Scheme not found	Verify the MedOrbits scheme
Test target missing	Configure an Xcode test target
Build configuration missing	Check Debug, Staging and Release configurations

15. Build Best Practices

* Keep Capacitor JavaScript and native versions compatible.
* Commit Package.resolved.
* Use environment-specific configuration files.
* Never commit production secrets.
* Run validation before archiving.
* Test on physical devices before release.
* Review privacy manifests before App Store submission.

⸻

MedOrbits Global
Medical Education · Admissions · Student Services · Career Guidance