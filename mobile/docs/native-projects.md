# MedOrbits Global — Native Projects Guide

**Document ID:** MO-MOBILE-NATIVE-001  
**Application:** MedOrbits Global  
**Version:** 3.2.2  
**Framework:** Capacitor 7  
**Android Application ID:** `com.medorbits.global`  
**iOS Bundle Identifier:** `com.medorbits.global`  
**Status:** Engineering Reference

—

## 1. Purpose

This document establishes standards for managing the native Android and iOS projects of MedOrbits Global.

The application uses Capacitor to package its web-based frontend into native mobile applications.

The native projects provide access to platform capabilities while application business logic and shared presentation remain in the mobile source code.

This guide covers:

- Native project structure.
- Capacitor synchronization.
- Android configuration.
- iOS configuration.
- Native plugin integration.
- Platform permissions.
- Application lifecycle.
- Secure storage.
- Deep links.
- Native builds.
- Code signing.
- Testing.
- Release management.

—

## 2. Native Architecture

MedOrbits uses a shared frontend with separate native platform projects.

```text
                  MEDORBITS MOBILE
                         |
                         |
                Shared Application
                         |
                 Capacitor Runtime
                         |
             +————+————+
             |                       |
             v                       v
        ANDROID PROJECT          iOS PROJECT
             |                       |
             v                       v
        Android SDK              iOS SDK
        Gradle                   Xcode
        Kotlin / Java            Swift
             |                       |
             v                       v
        Android App              iOS App
```

### Architecture principles

1. Shared application code should remain platform-independent wherever possible.
2. Platform-specific functionality must use approved Capacitor plugins or native integrations.
3. Native projects must retain their generated Capacitor integration.
4. Backend business logic must remain on the backend.
5. Native permissions must follow least-privilege principles.
6. Secrets and signing credentials must never be committed to Git.
7. Native project configuration must remain consistent with the root application identity.

—

## 3. Project Directory Structure

Recommended structure:

```text
mobile/
│
├── android/
│   ├── app/
│   │   ├── src/
│   │   │   ├── main/
│   │   │   │   ├── java/
│   │   │   │   ├── res/
│   │   │   │   └── AndroidManifest.xml
│   │   │   └── test/
│   │   ├── build.gradle
│   │   └── proguard-rules.pro
│   ├── gradle/
│   ├── build.gradle
│   ├── settings.gradle
│   ├── gradle.properties
│   ├── gradlew
│   ├── gradlew.bat
│   └── README.md
│
├── ios/
│   ├── App/
│   │   ├── App/
│   │   │   ├── AppDelegate.swift
│   │   │   ├── Info.plist
│   │   │   └── Assets.xcassets/
│   │   ├── App.xcodeproj/
│   │   └── App.xcworkspace/
│   ├── config/
│   │   ├── Info.plist.example
│   │   └── PrivacyInfo.xcprivacy
│   ├── docs/
│   ├── scripts/
│   └── README.md
│
├── src/
├── www/
├── capacitor.config.ts
└── package.json
```

The structure above is a reference. Capacitor-generated directory names and native project files must be confirmed against the actual generated projects.

Do not manually recreate generated native project files unless there is a documented reason.

—

## 4. Shared Capacitor Configuration

Authoritative configuration:

```text
capacitor.config.ts
```

Application identity:

```typescript
appId: ‘com.medorbits.global’
appName: ‘MedOrbits’
webDir: ‘www’
```

Framework:

```text
Capacitor 7
```

### Configuration ownership

| File | Responsibility |
|—|—|
| `capacitor.config.ts` | Capacitor application configuration |
| `package.json` | Capacitor dependencies |
| `package-lock.json` | Dependency resolution |
| `manifest.json` | Project metadata |
| `android/app/build.gradle` | Android application build |
| `android/app/src/main/AndroidManifest.xml` | Android application metadata and permissions |
| `ios/App/App/Info.plist` | iOS application configuration |
| `ios/config/PrivacyInfo.xcprivacy` | Privacy manifest template |

Capacitor configuration and native platform configuration must be kept consistent.

—

## 5. Capacitor Dependencies

The root `/mobile/package.json` is the single dependency authority.

Required core dependencies:

```json
{
  “@capacitor/core”: “^7.0.0”,
  “@capacitor/android”: “^7.0.0”,
  “@capacitor/ios”: “^7.0.0”,
  “@capacitor/app”: “^7.0.0”,
  “@capacitor/browser”: “^7.0.0”,
  “@capacitor/network”: “^7.0.0”,
  “@capacitor/splash-screen”: “^7.0.0”,
  “@capacitor/status-bar”: “^7.0.0”,
  “@capacitor/keyboard”: “^7.0.0”
}
```

CLI dependency:

```json
{
  “@capacitor/cli”: “^7.0.0”
}
```

### Plugin responsibilities

| Plugin | Responsibility |
|—|—|
| App | Native lifecycle and app state |
| Browser | Native browser presentation |
| Network | Network connectivity |
| Splash Screen | Launch screen |
| Status Bar | Status bar appearance |
| Keyboard | Native keyboard behavior |

A package declaration does not automatically integrate a plugin into application source code.

Plugins must be imported and used according to their supported APIs.

—

# PART I — ANDROID

## 6. Android Project

Native project directory:

```text
android/
```

Application ID:

```text
com.medorbits.global
```

Namespace:

```text
com.medorbits.global
```

### 6.1 Android development requirements

| Component | Target |
|—|—|
| Capacitor | 7 |
| Android Studio | Compatible current release |
| Gradle | 8.11.1 reference |
| Android Gradle Plugin | 8.7.2 reference |
| Build JDK | 21 reference |
| Java source compatibility | 17 |
| Minimum SDK | 23 |
| Compile SDK | 35 |
| Target SDK | 35 |

These are project reference values, not a guarantee that every generated Capacitor 7 project uses the same Gradle and Android Gradle Plugin versions.

Verify the actual generated project and current Google Play requirements before release.

### 6.2 Android configuration

The Android application should use:

```text
Application ID: com.medorbits.global
Namespace:      com.medorbits.global
Version Name:   3.2.2
Version Code:   1
```

The application ID must remain stable after publication.

The version code must increase for every new Google Play release.

### 6.3 Android manifest

Primary file:

```text
android/app/src/main/AndroidManifest.xml
```

Responsibilities:

- Application identity.
- Main activity registration.
- Launcher configuration.
- Internet access.
- App theme.
- Supported intent filters.
- Permission declarations.
- Backup and data extraction policies.

Do not declare permissions unless the application actually requires them.

Example baseline:

```xml
<manifest xmlns:android=“http://schemas.android.com/apk/res/android”>

    <uses-permission android:name=“android.permission.INTERNET” />

    <application
        android:allowBackup=“false”
        android:label=“MedOrbits”
        android:usesCleartextTraffic=“false”
        android:theme=“@style/AppTheme”>

        <!— Keep the generated Capacitor activity declaration. —>

    </application>
</manifest>
```

This is an illustrative fragment, not a complete replacement for the generated manifest.

Retain the correct generated activity name, exported attributes, intent filters and Capacitor integration.

### 6.4 Android permissions

Initial permission policy:

| Permission | Initial status |
|—|—|
| Internet | Required |
| Camera | Disabled |
| Photo library | Disabled |
| Location | Disabled |
| Microphone | Disabled |
| Notifications | Disabled |
| Background processing | Disabled |

Request additional permissions only when a feature requires them.

For Android 13 and later, notification permission must be handled according to the platform’s runtime permission requirements if push notifications are introduced.

### 6.5 Android security

Required controls:

- HTTPS communication.
- Cleartext traffic disabled.
- WebView debugging disabled in production.
- No hardcoded signing credentials.
- Secure native credential storage.
- Restricted exported components.
- Appropriate backup and data-extraction policies.
- Protected document downloads.
- No unnecessary permissions.

Never use production builds with WebView debugging enabled.

### 6.6 Android application lifecycle

The application should handle:

- Activity creation.
- Foreground and background transitions.
- Back button behavior.
- Keyboard display and dismissal.
- Network changes.
- Application termination.
- Deep-link handling when enabled.

Use the Capacitor App plugin where applicable instead of implementing duplicate lifecycle mechanisms in JavaScript.

### 6.7 Android build commands

From `/mobile`:

```bash
# Synchronize Android project
npx cap sync android

# Open Android Studio
npx cap open android

# Run on connected device
npx cap run android
```

For Gradle builds:

```bash
cd android

# Debug build
./gradlew assembleDebug

# Release APK
./gradlew assembleRelease

# Release App Bundle
./gradlew bundleRelease
```

On Windows:

```powershell
.\gradlew.bat assembleDebug
.\gradlew.bat bundleRelease
```

A release build requires correctly configured signing credentials.

### 6.8 Android signing

Never commit:

- Keystore files.
- Keystore passwords.
- Key passwords.
- Signing credentials.
- Private certificates.

Use protected CI/CD secrets or a secure local signing configuration.

Release signing must be verified before distribution.

### 6.9 Android testing

Test on:

- Minimum supported Android version.
- Current supported Android version.
- Different screen sizes.
- Different screen densities.
- Physical devices.
- Emulators.
- Slow and interrupted networks.

Test:

- Launch behavior.
- Login and logout.
- Back navigation.
- Keyboard behavior.
- Network transitions.
- Document upload.
- Document download.
- External browser handling.
- Application background and resume.

—

# PART II — iOS

## 7. iOS Project

Native project directory:

```text
ios/
```

Bundle identifier:

```text
com.medorbits.global
```

Application display name:

```text
MedOrbits
```

### 7.1 iOS development requirements

| Component | Target |
|—|—|
| Capacitor | 7 |
| Development platform | macOS |
| IDE | Xcode |
| Language | Swift |
| Deployment target | iOS 15.0 reference |
| Build system | Xcode |
| Distribution | App Store / TestFlight |

Actual Xcode and SDK versions must be verified against the Capacitor 7 project and current Apple requirements.

### 7.2 iOS project configuration

The generated project normally contains:

```text
ios/App/App.xcodeproj
ios/App/App.xcworkspace
```

The exact paths must be confirmed after Capacitor synchronization.

Configuration values:

```text
Bundle Identifier: com.medorbits.global
Display Name: MedOrbits
Version: 3.2.2
Build Number: 1
Deployment Target: 15.0
```

The build number must increase for every new App Store submission.

### 7.3 Info.plist

Primary generated file:

```text
ios/App/App/Info.plist
```

Example template:

```text
ios/config/Info.plist.example
```

Responsibilities:

- Application display name.
- Bundle configuration.
- Supported orientations.
- URL schemes where required.
- App transport security.
- Permission usage descriptions.
- Application scene configuration.
- Encryption declaration where applicable.

The generated Xcode project’s Info.plist configuration is authoritative.

Do not copy the example template over the generated file without reviewing all generated Capacitor settings.

### 7.4 iOS permissions

Initial permission policy:

| Permission | Initial status |
|—|—|
| Camera | Disabled |
| Photo library | Disabled |
| Location | Disabled |
| Microphone | Disabled |
| Notifications | Disabled |
| Biometrics | Disabled |
| Background processing | Disabled |

If a future feature requires protected system access:

1. Identify the exact feature requirement.
2. Add the required capability.
3. Add the appropriate permission declaration.
4. Provide a clear user-facing explanation.
5. Request permission at the appropriate point.
6. Document the data handling.
7. Update the privacy disclosures.

Do not add unused permission descriptions.

### 7.5 AppDelegate

Reference template:

```text
ios/App/App/AppDelegate.swift
```

The generated Capacitor AppDelegate is authoritative.

If custom lifecycle or URL handling is introduced:

- Preserve Capacitor lifecycle integration.
- Forward supported URLs through the appropriate Capacitor application delegate proxy.
- Avoid creating a second application entry point.
- Verify notification handling against the installed plugin versions.
- Test URL handling on real devices.

### 7.6 iOS privacy manifest

Reference file:

```text
ios/config/PrivacyInfo.xcprivacy
```

The privacy manifest must reflect actual application and SDK behavior.

Review:

- Tracking declarations.
- Collected data categories.
- Data use purposes.
- Required-reason API declarations.
- Third-party SDK privacy requirements.

An empty template does not establish that the application collects no data.

Include the final privacy manifest in the built application bundle and validate it before release.

### 7.7 iOS security

Required controls:

- HTTPS.
- Keychain-backed credential storage.
- Protected document access.
- Restricted URL handling.
- No embedded secrets.
- Appropriate App Transport Security configuration.
- Correct privacy declarations.
- Secure logging.
- Account and data deletion workflows.

Do not disable App Transport Security globally to accommodate an insecure backend.

### 7.8 iOS build commands

Run on macOS:

```bash
# Synchronize iOS project
npx cap sync ios

# Open Xcode
npx cap open ios
```

Inspect available schemes:

```bash
xcodebuild -list -workspace ios/App/App.xcworkspace
```

Example build command:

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

Workspace and scheme names must match the generated project.

For App Store distribution, configure signing and provisioning profiles in Xcode or the approved CI/CD environment.

### 7.9 iOS signing

Required components:

- Apple Developer account.
- Application identifier.
- Signing certificate.
- Provisioning profile.
- Distribution configuration.
- App Store Connect application record.

Signing certificates and private keys must not be committed to Git.

### 7.10 iOS testing

Test on:

- Supported iPhone devices.
- Supported iPad devices if enabled.
- Minimum deployment target.
- Current supported iOS versions.
- Different screen sizes.
- Physical devices.
- Simulator environments.

Test:

- Application launch.
- Login and logout.
- Foreground and background transitions.
- URL handling.
- Keyboard behavior.
- Document upload and download.
- Network interruption.
- Secure credential persistence.
- Privacy permission behavior.

—

## 8. Capacitor Synchronization

Capacitor synchronization copies the configured web assets and updates native plugin integration.

Recommended command:

```bash
npx cap sync
```

Platform-specific commands:

```bash
npx cap sync android
npx cap sync ios
```

### Recommended workflow

```text
Application Source Changes
          |
          v
Frontend Build
          |
          v
Updated www Directory
          |
          v
Capacitor Sync
          |
          +-—————+
          |                |
          v                v
       Android            iOS
          |                |
          v                v
       Build              Build
          |                |
          v                v
       Test               Test
```

Do not manually edit generated plugin registration files unless the change is supported and documented.

After changing Capacitor dependencies:

```bash
npm install
npx cap sync
```

—

## 9. Native Plugin Integration

Plugins should be imported from their packages rather than assuming that every plugin is globally available through `Capacitor.Plugins`.

Example:

```javascript
import { App } from ‘@capacitor/app’;
import { Browser } from ‘@capacitor/browser’;
import { Network } from ‘@capacitor/network’;
```

### Plugin responsibilities

| Plugin | Integration |
|—|—|
| `@capacitor/app` | Lifecycle, back button, URL events |
| `@capacitor/browser` | External browser presentation |
| `@capacitor/network` | Connectivity monitoring |
| `@capacitor/splash-screen` | Splash screen |
| `@capacitor/status-bar` | Status bar |
| `@capacitor/keyboard` | Keyboard behavior |

Plugin APIs and configuration options must be checked against the installed version.

—

## 10. Native Credential Storage

Authentication credentials must not be stored in ordinary local storage.

Recommended platform mechanisms:

| Platform | Secure storage |
|—|—|
| Android | Android Keystore-backed storage |
| iOS | Apple Keychain |

A secure-storage plugin or native implementation must be explicitly selected and integrated.

Requirements:

- Store only necessary credentials.
- Protect refresh tokens.
- Avoid exposing secrets to logs.
- Clear credentials on logout.
- Handle session expiration.
- Handle device-level storage failures.
- Revalidate sessions with the backend.

The current Capacitor dependency list does not by itself provide a complete secure-storage implementation.

—

## 11. Deep Links and External URLs

Deep links are currently disabled in project metadata.

Before enabling them:

- Define approved URL patterns.
- Validate incoming parameters.
- Associate the iOS application with the relevant website domains.
- Configure Android intent filters.
- Verify domain ownership.
- Validate authentication state.
- Prevent unauthorized document access.
- Test malicious and malformed links.

External URLs must use an approved scheme and domain policy.

Do not trust incoming URL parameters as authorization evidence.

—

## 12. Native Permissions Policy

MedOrbits follows least-privilege permission management.

Before adding a permission:

1. Confirm the business requirement.
2. Identify the platform-specific permission.
3. Document why access is required.
4. Define the data handling policy.
5. Update privacy disclosures.
6. Implement runtime permission handling.
7. Test permission denial and revocation.
8. Review store submission requirements.

Permission denial must not cause unrelated application features to fail.

—

## 13. Native Data Storage

Use the following storage policy:

| Data category | Recommended handling |
|—|—|
| Access tokens | Secure native storage |
| Refresh tokens | Secure native storage |
| Public application settings | Non-sensitive local storage |
| Temporary UI state | In-memory state |
| Student documents | Protected backend storage |
| Application records | Backend-controlled persistence |
| Sensitive profile data | Minimize local persistence |
| Diagnostic information | Sanitized logging |

Do not treat a local database or browser storage as an authorization boundary.

—

## 14. Build Environments

### Android

Required:

- Node.js.
- npm.
- JDK.
- Android Studio.
- Android SDK.
- Gradle wrapper.

### iOS

Required:

- macOS.
- Node.js.
- npm.
- Xcode.
- iOS SDK.
- CocoaPods when required by the generated native project.

iOS compilation and signing must be performed in an appropriate macOS/Xcode environment.

—

## 15. Native Project Maintenance

### Dependency updates

1. Review Capacitor release compatibility.
2. Update root package dependencies.
3. Install dependencies.
4. Synchronize native projects.
5. Review generated changes.
6. Run Android and iOS builds.
7. Test plugin functionality.
8. Update project documentation.

### Generated files

Do not manually overwrite generated files without reviewing their purpose.

Examples include:

- Capacitor plugin registration.
- Gradle generated metadata.
- CocoaPods integration files.
- Xcode project settings.
- Native build artifacts.

### Version consistency

Keep these values synchronized:

```text
package.json version
manifest.json version
Android versionName
Android versionCode
iOS MARKETING_VERSION
iOS CURRENT_PROJECT_VERSION
```

Version codes and build numbers must increase for subsequent store releases.

—

## 16. Native Build and Release Workflow

### Development

```bash
npm ci
npm run doctor
npm run check
npx cap sync
```

### Android

```bash
npx cap open android
```

Build and test using Android Studio or Gradle.

### iOS

```bash
npx cap open ios
```

Build and test using Xcode on macOS.

### Production release

```text
Source Review
     |
     v
Dependency Audit
     |
     v
Frontend Build
     |
     v
Capacitor Sync
     |
     v
Android / iOS Build
     |
     v
Native Testing
     |
     v
Security Review
     |
     v
Privacy Review
     |
     v
Signing
     |
     v
Release Approval
     |
     v
Store Submission
```

—

## 17. Native Troubleshooting

| Problem | Recommended investigation |
|—|—|
| Capacitor sync fails | Check dependencies and configuration |
| Android Gradle build fails | Check JDK, Gradle and SDK compatibility |
| iOS build fails | Check Xcode version and project settings |
| Plugin unavailable | Verify installation, imports and native synchronization |
| App crashes at launch | Inspect native logs and startup initialization |
| Web assets missing | Verify `www` and frontend build output |
| Permission denied | Inspect manifest, plist and runtime permission handling |
| Browser does not open | Verify Browser plugin integration and URL validation |
| Network unavailable | Inspect DNS, TLS and API connectivity |
| Signing failure | Verify certificates and provisioning profiles |

Useful commands:

```bash
npx cap doctor
npx cap sync
npm run doctor
```

—

## 18. Native Project Security Checklist

### Android

- [ ] Application ID verified.
- [ ] Manifest reviewed.
- [ ] Cleartext traffic disabled.
- [ ] WebView debugging disabled in release.
- [ ] Exported components reviewed.
- [ ] Permissions minimized.
- [ ] Signing credentials protected.
- [ ] Document access secured.
- [ ] Backup policy reviewed.

### iOS

- [ ] Bundle identifier verified.
- [ ] Info.plist reviewed.
- [ ] App Transport Security enabled.
- [ ] Privacy manifest reviewed.
- [ ] Permission descriptions accurate.
- [ ] Keychain integration reviewed.
- [ ] Signing credentials protected.
- [ ] Universal links reviewed if enabled.
- [ ] App Store privacy disclosures reviewed.

### Shared

- [ ] HTTPS verified.
- [ ] No embedded secrets.
- [ ] API authorization verified.
- [ ] Native plugins reviewed.
- [ ] Error logging sanitized.
- [ ] Account deletion workflow reviewed.
- [ ] Release build tested.

—

## 19. Implementation Status

| Component | Reference status |
|—|—|
| Capacitor configuration | Source file provided |
| Android documentation | Provided |
| iOS documentation | Provided |
| Android native project | Generation must be verified |
| iOS native project | Generation must be verified |
| Android manifest | Must be checked against generated project |
| iOS AppDelegate | Template provided |
| iOS Info.plist | Example template provided |
| iOS privacy manifest | Template provided |
| Native secure storage | Not verified |
| Push notifications | Disabled |
| Deep links | Disabled |
| Production signing | Not verified |

Documentation, configuration templates and generated native projects are separate deliverables.

—

## 20. Final Engineering Rules

1. Maintain one shared application source.
2. Keep Android and iOS configuration platform-specific.
3. Use Capacitor-supported plugin integrations.
4. Do not replace generated native integration files casually.
5. Use platform-secure storage for authentication credentials.
6. Minimize permissions.
7. Keep backend authorization authoritative.
8. Protect student documents.
9. Keep signing credentials outside Git.
10. Test native behavior on physical devices.
11. Verify platform requirements before store submission.
12. Update documentation whenever native architecture changes.

—

**Document Owner:** MedOrbits Global Engineering  
**Version:** 3.2.2  
**Status:** Native Platform Engineering Reference  
**Review Cycle:** Capacitor, Android SDK, iOS SDK or native architecture changes
