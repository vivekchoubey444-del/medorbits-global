# MedOrbits Global — Android Application

**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Platform:** Android  
**Framework:** Capacitor 7  
**Language:** Java, JavaScript  
**Build System:** Gradle  
**License:** MIT  
**Status:** Development

—

## 1. Overview

The MedOrbits Global Android application provides a native Android interface for the MedOrbits education, admissions, student services, and career guidance platform.

The application uses Capacitor to integrate the existing MedOrbits web application with Android native capabilities.

### Core objectives

- Deliver the MedOrbits web platform as an Android application.
- Support secure communication with MedOrbits APIs.
- Provide native Android application lifecycle integration.
- Support application notifications.
- Support document access and uploads where authorized.
- Provide admission and application updates.
- Support student services and career guidance.
- Maintain compatibility with modern Android devices.

## 2. Technology Stack

| Technology | Configuration |
|—|—|
| Android | Native Android |
| Capacitor | 7.x |
| Java | 21 build environment |
| Java source compatibility | 17 |
| Gradle | 8.11.1 |
| Android Gradle Plugin | 8.7.2 |
| Compile SDK | 35 |
| Target SDK | 35 |
| Minimum SDK | 23 |
| Build configuration | Gradle |
| Testing | JUnit and AndroidX Test |
| UI automation | Espresso |

Verify these versions against the installed Capacitor dependencies and Android development environment before building.

## 3. Application Identity

| Property | Value |
|—|—|
| Application name | MedOrbits Global |
| Application ID | `com.medorbits.global` |
| Android namespace | `com.medorbits.global` |
| Version name | `3.2.2` |
| Version code | `1` |
| License | MIT |

The application ID is the permanent Android package identity used for installation and Play Store distribution.

Changing it after publishing creates a different application identity.

## 4. Directory Structure

```text
mobile/android/
│
├── app/
│   ├── build.gradle
│   ├── proguard-rules.pro
│   │
│   └── src/
│       ├── main/
│       │   ├── AndroidManifest.xml
│       │   │
│       │   ├── java/
│       │   │   └── in/
│       │   │       └── medorbits/
│       │   │           └── app/
│       │   │               └── MainActivity.java
│       │   │
│       │   └── res/
│       │       ├── drawable/
│       │       │   └── ic_launcher.xml
│       │       │
│       │       └── values/
│       │           ├── strings.xml
│       │           └── styles.xml
│       │
│       ├── test/
│       │   └── java/
│       │       └── in/
│       │           └── medorbits/
│       │               └── app/
│       │                   └── PackageIdentityTest.java
│       │
│       └── androidTest/
│           └── java/
│               └── in/
│                   └── app/
│                       └── LaunchSmokeTest.java
│
├── gradle/
│   └── wrapper/
│       └── gradle-wrapper.properties
│
├── build.gradle
├── gradle.properties
├── settings.gradle
├── package.json
├── manifest.json
└── README.md
```

Generated Capacitor files and directories may also appear after synchronization.

Do not manually overwrite generated Capacitor configuration files.

## 5. Application Configuration

### Root Gradle configuration

File:

`build.gradle`

Responsibilities:

- Android Gradle Plugin configuration.
- SDK version declarations.
- AndroidX dependency versions.
- Repository configuration.
- Root build tasks.

### Application Gradle configuration

File:

`app/build.gradle`

Responsibilities:

- Application namespace.
- Application ID.
- Version information.
- Release and debug build types.
- Java compatibility.
- AndroidX dependencies.
- R8 and resource shrinking.

### Gradle properties

File:

`gradle.properties`

Responsibilities:

- AndroidX configuration.
- Gradle JVM memory.
- Build caching.
- Build performance.
- Resource processing settings.

### Gradle settings

File:

`settings.gradle`

Responsibilities:

- Root project declaration.
- Plugin repositories.
- Application module inclusion.
- Capacitor module integration.

## 6. Capacitor Integration

Capacitor connects the MedOrbits web application with the native Android environment.

The Android platform must be synchronized after changes to:

- Web application assets.
- Capacitor configuration.
- Native plugins.
- Android platform dependencies.

From the mobile project directory:

```bash
npx cap sync android
```

Open Android Studio:

```bash
npx cap open android
```

### Generated Capacitor files

Typical generated files include:

```text
capacitor.settings.gradle
capacitor.build.gradle
capacitor-cordova-android-plugins/
```

These are maintained by Capacitor synchronization.

## 7. Native Android Activity

File:

`app/src/main/java/in/medorbits/app/MainActivity.java`

The main activity extends:

```java
com.getcapacitor.BridgeActivity
```

Responsibilities:

- Initialize the Capacitor bridge.
- Launch the web application.
- Participate in Android lifecycle management.
- Provide a native integration entry point.

Keep activity initialization lightweight.

Avoid placing database operations, network requests, or lengthy startup processes directly inside `onCreate()`.

## 8. Android Manifest

File:

`app/src/main/AndroidManifest.xml`

The manifest defines:

- Application identity.
- Main activity.
- Launcher intent.
- Internet permission.
- Network-state permission.
- Application theme.
- Backup policy.
- Cleartext traffic policy.

### Current baseline permissions

```xml
<uses-permission android:name=“android.permission.INTERNET” />

<uses-permission android:name=“android.permission.ACCESS_NETWORK_STATE” />
```

Add additional permissions only when a native feature actually requires them.

Examples include camera, location, notifications, and document-related access.

Permission declarations must be accompanied by appropriate runtime permission handling where Android requires it.

## 9. Branding and Resources

MedOrbits uses a premium forest-green, champagne-gold, and warm-cream visual identity.

### Brand palette

| Color | Hex |
|—|—|
| Forest Green | `#162D25` |
| Deep Green | `#203B30` |
| Champagne Gold | `#D6B779` |
| Warm Cream | `#F5EBD8` |
| Warm Sand | `#E8DDC9` |

### Resource files

| File | Purpose |
|—|—|
| `strings.xml` | Application labels and native strings |
| `styles.xml` | Android application themes |
| `ic_launcher.xml` | Vector launcher artwork |

### Launcher icon requirements

For modern Android launcher compatibility, provide adaptive icon resources:

```text
res/
├── drawable/
│   ├── ic_launcher.xml
│   ├── ic_launcher_foreground.xml
│   └── ic_launcher_background.xml
│
└── mipmap-anydpi-v26/
    ├── ic_launcher.xml
    └── ic_launcher_round.xml
```

A standard vector drawable is not automatically an adaptive launcher icon.

## 10. Security

Security is a core requirement for the MedOrbits Android application.

### Network security

- Use HTTPS for production API communication.
- Disable cleartext traffic in production.
- Validate server certificates.
- Do not bypass TLS validation.
- Avoid exposing internal API endpoints unnecessarily.

### Application credentials

Never embed the following in the Android application:

- Private API keys.
- Database credentials.
- SMTP passwords.
- Payment gateway secrets.
- Private signing keys.
- Administrative tokens.

Keep sensitive credentials on the backend.

### Local storage

Avoid storing sensitive information in ordinary preferences or unencrypted files.

Use an appropriate secure storage implementation for authentication credentials and sensitive application data.

### Backup

Review Android backup behavior before enabling it.

Sensitive authentication and application documents should not be included in unrestricted device backups.

### Code protection

File:

`app/proguard-rules.pro`

Release builds use R8 for code shrinking and obfuscation.

Obfuscation is not encryption and does not protect secrets embedded in the application.

## 11. Testing

The project supports local JVM tests and Android instrumentation tests.

### Unit tests

Directory:

`app/src/test/`

Example:

`PackageIdentityTest.java`

Responsibilities:

- Verify application identity.
- Verify version information.
- Validate generated BuildConfig values.

Run:

```bash
./gradlew testDebugUnitTest
```

### Instrumentation tests

Directory:

`app/src/androidTest/`

Example:

`LaunchSmokeTest.java`

Responsibilities:

- Verify application package availability.
- Verify main activity startup.
- Verify native activity initialization.
- Verify launcher intent availability.

Run:

```bash
./gradlew connectedDebugAndroidTest
```

An Android emulator or connected device is required.

## 12. Build Instructions

### Prerequisites

Install:

- Node.js supported by the mobile project.
- npm.
- JDK 21.
- Android Studio.
- Android SDK Platform 35.
- Android SDK Build Tools compatible with AGP 8.7.2.
- Gradle wrapper configured for Gradle 8.11.1.

### Synchronize Android

From `/mobile`:

```bash
npx cap sync android
```

### Build debug APK

```bash
cd android

./gradlew clean

./gradlew :app:assembleDebug
```

Expected output:

```text
app/build/outputs/apk/debug/app-debug.apk
```

### Build release APK

```bash
./gradlew :app:assembleRelease
```

Expected output:

```text
app/build/outputs/apk/release/app-release-unsigned.apk
```

The actual release output name can vary according to Gradle signing and build configuration.

### Build Android App Bundle

```bash
./gradlew :app:bundleRelease
```

Expected output:

```text
app/build/outputs/bundle/release/app-release.aab
```

A signed release artifact is required for Play Store distribution.

## 13. Release Signing

Configure release signing through environment variables or a protected local Gradle configuration.

Never commit:

- Keystore files.
- Keystore passwords.
- Key passwords.
- Signing credentials.

Recommended release checks:

- Application ID verified.
- Version code incremented.
- Version name updated.
- Release signing configured.
- R8 build tested.
- Native permissions reviewed.
- Privacy policy verified.
- Production API environment selected.
- APK or AAB installation tested.

## 14. Application Versioning

MedOrbits Android follows the root project version.

Current version:

```text
3.2.2
```

Android version configuration:

```groovy
versionCode 1
versionName ‘3.2.2’
```

Increment `versionCode` for every new Play Store release.

Keep the version name aligned with the main MedOrbits project release.

## 15. Operational Requirements

Before production deployment:

1. Confirm Capacitor dependencies are installed.
2. Verify Android namespace and application ID.
3. Verify the launcher activity declaration.
4. Verify all referenced Android classes exist.
5. Verify themes and drawable resources.
6. Confirm API base URLs use production HTTPS.
7. Test authentication and session handling.
8. Verify document upload and download behavior.
9. Test notification permissions and channels.
10. Validate release signing.
11. Run unit and instrumentation tests.
12. Test on supported Android devices.

## 16. Current Integration Issues to Resolve

The currently drafted Android files contain several configuration details that must be aligned before a successful build.

### A. Java package and Android namespace

Current configuration:

| Component | Package |
|—|—|
| Gradle namespace | `com.medorbits.global` |
| Application ID | `com.medorbits.global` |
| MainActivity | `in.medorbits.app` |
| PackageIdentityTest | `in.medorbits.app` |
| LaunchSmokeTest | `in.app` |

These packages can technically differ, but the manifest must reference the correct fully qualified activity class.

Recommended approach:

- Keep `com.medorbits.global` as the Android namespace and application ID.
- Either move `MainActivity` to `com.medorbits.global` or explicitly reference `in.medorbits.app.MainActivity` in the manifest.
- Align the instrumentation test package with the intended test namespace.

### B. MainApplication

The drafted manifest references:

```xml
android:name=“.MainApplication”
```

No corresponding `MainApplication.java` has yet been established.

Remove that attribute unless the class is actually implemented and required.

### C. Splash screen

The splash-screen theme must be configured consistently with the installed AndroidX Core SplashScreen version and Capacitor theme conventions.

Verify that the referenced drawable is suitable for the splash screen.

### D. Instrumentation dependencies

Ensure the Android module declares the AndroidX Test Core, JUnit extension, runner, and Espresso dependencies used by the instrumentation tests.

### E. Build configuration

Verify that all Gradle variables referenced by `app/build.gradle` are defined in the root build configuration.

Do not assume a generated Capacitor project file exists before synchronization.

## 17. Maintenance

When modifying this Android project:

- Preserve the existing application ID.
- Maintain ESM compatibility in JavaScript tooling.
- Keep Gradle and Capacitor versions compatible.
- Use generated Capacitor files only through synchronization.
- Keep signing credentials outside Git.
- Update tests when native behavior changes.
- Review R8 rules when adding reflection-based libraries.
- Update this documentation when build architecture changes.

## 18. Version History

| Version | Description |
|—|—|
| 3.2.2 | Initial MedOrbits Android platform documentation |

—

**MedOrbits Global**

Medical Education · Admissions · Student Services · Career Guidance · Recruitment Services

Website: https://medorbits.in

**Document status:** Development documentation. Actual build, device compatibility, and production deployment must be independently verified.
