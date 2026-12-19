# MedOrbits Global — Mobile Release Checklist

**Document ID:** MO-MOBILE-REL-001  
**Application:** MedOrbits Global  
**Version:** 3.2.2  
**Android Application ID:** `com.medorbits.global`  
**iOS Bundle Identifier:** `com.medorbits.global`  
**Framework:** Capacitor 7  
**Release Type:** Android / iOS  
**Status:** Release Template

—

## 1. Release Information

Complete this section for every release.

| Field | Value |
|—|—|
| Application | MedOrbits Global |
| Application version | 3.2.2 |
| Android version name | 3.2.2 |
| Android version code | 1 (initial reference) |
| iOS marketing version | 3.2.2 |
| iOS build number | 1 (initial reference) |
| Capacitor version | 7 |
| Release channel | Development / Staging / Production |
| Release date | To be assigned |
| Release owner | To be assigned |
| Build owner | To be assigned |
| QA owner | To be assigned |
| Security reviewer | To be assigned |
| Approval status | Pending |

**Release rule:** Increase Android `versionCode` and iOS `CURRENT_PROJECT_VERSION` for every new store submission. Confirm version values against the actual native projects.

—

## 2. Release Readiness Principles

A release must not proceed unless:

- Source code has been reviewed.
- Dependencies are installed from the committed lockfile.
- Automated checks pass.
- API compatibility is verified.
- Native projects build successfully.
- Security and privacy reviews are complete.
- Critical defects are resolved.
- Store metadata is reviewed.
- Signing credentials are protected.
- Release approval is recorded.

A successful build does not automatically mean the application is production-ready.

—

# PHASE 1 — SOURCE CODE AND REPOSITORY

## 3. Repository Validation

- [ ] Correct Git repository selected.
- [ ] Correct release branch selected.
- [ ] Working tree reviewed.
- [ ] No unintended uncommitted changes.
- [ ] No unresolved merge conflicts.
- [ ] Release commit identified.
- [ ] Version tags reviewed.
- [ ] Required documentation updated.
- [ ] No temporary development files included.
- [ ] No generated build artifacts committed unintentionally.
- [ ] `.gitignore` reviewed.
- [ ] `.env` files excluded.
- [ ] Lockfile committed.
- [ ] No private credentials committed.

### Required files

- [ ] `package.json`
- [ ] `package-lock.json`
- [ ] `manifest.json`
- [ ] `app.json`
- [ ] `capacitor.config.ts`
- [ ] `tsconfig.json`
- [ ] `eslint.config.js`
- [ ] `.env.example`
- [ ] `www/index.html`
- [ ] `src/README.md`
- [ ] `docs/architecture.md`
- [ ] `docs/api-integration.md`
- [ ] `docs/native-projects.md`
- [ ] `docs/offline-strategy.md`
- [ ] `docs/release-checklist.md`

—

# PHASE 2 — DEPENDENCIES AND QUALITY

## 4. Environment Validation

Required environment:

| Component | Requirement |
|—|—|
| Node.js | `^22.19.0 || ^24.0.0 || >=26.0.0` |
| npm | `>=10.9.0` |
| Capacitor | 7.x |
| TypeScript | 5.7+ |
| ESLint | 9.x |
| Android build JDK | 21 reference |
| Xcode | Compatible with installed Capacitor and iOS SDK |

Commands:

```bash
node —version
npm —version
npm run check:environment
npm run doctor
```

- [ ] Node version validated.
- [ ] npm version validated.
- [ ] Android toolchain validated where applicable.
- [ ] iOS toolchain validated on macOS.
- [ ] Required environment variables configured.
- [ ] No development-only settings enabled in production.

## 5. Dependency Validation

```bash
npm ci
npm audit
npx cap doctor
```

- [ ] Dependencies installed from lockfile.
- [ ] Capacitor packages use compatible versions.
- [ ] Native plugins verified.
- [ ] No unintended dependency upgrades.
- [ ] No unresolved critical dependency vulnerabilities.
- [ ] High-severity vulnerabilities reviewed.
- [ ] License compliance reviewed.
- [ ] Deprecated dependencies reviewed.
- [ ] Dependency lockfile updated if required.
- [ ] Dependency changes reviewed.

Do not run `npm audit fix —force` as a routine release step. Review breaking dependency changes before applying them.

## 6. Static Quality Checks

```bash
npm run lint:check
npm run typecheck
npm test
npm run check
```

- [ ] ESLint passes.
- [ ] TypeScript validation passes.
- [ ] API client tests pass.
- [ ] Configuration tests pass.
- [ ] Mobile bridge tests pass.
- [ ] Additional integration tests pass.
- [ ] No unexpected test skips.
- [ ] No unresolved test failures.
- [ ] Test reports reviewed.

If a test depends on a source module or backend contract that has not been implemented, record that as an unresolved release blocker rather than treating the test as passed.

—

# PHASE 3 — CONFIGURATION

## 7. Application Identity

Verify all identity settings.

| Configuration | Expected value |
|—|—|
| Package name | `medorbits-mobile` |
| Application name | `MedOrbits` |
| Application version | `3.2.2` |
| Android application ID | `com.medorbits.global` |
| Android namespace | `com.medorbits.global` |
| iOS bundle identifier | `com.medorbits.global` |
| Capacitor major | 7 |
| Web directory | `www` |

- [ ] `package.json` verified.
- [ ] `manifest.json` verified.
- [ ] `app.json` verified.
- [ ] `capacitor.config.ts` verified.
- [ ] Android identity verified.
- [ ] iOS identity verified.
- [ ] Version values synchronized.
- [ ] Build numbers incremented.
- [ ] Application display name verified.

## 8. Environment Configuration

- [ ] Production API URL verified.
- [ ] Production API uses HTTPS.
- [ ] Staging API separated from production.
- [ ] No localhost endpoint in production.
- [ ] No development credentials in production.
- [ ] No secrets in frontend environment variables.
- [ ] Debug tools disabled.
- [ ] Production logging restricted.
- [ ] Analytics configuration reviewed.
- [ ] Crash reporting configuration reviewed.
- [ ] Feature flags reviewed.

Production API reference:

```text
https://medorbits.in/api
```

Verify the deployed backend before release. Do not assume that the reference URL guarantees that every API endpoint is available.

—

# PHASE 4 — FRONTEND BUILD

## 9. Frontend Validation

- [ ] Source code reviewed.
- [ ] Frontend build process configured.
- [ ] Build output generated successfully.
- [ ] `www/index.html` exists.
- [ ] Required assets are present.
- [ ] Images optimized.
- [ ] Fonts verified.
- [ ] Icons verified.
- [ ] Manifest verified.
- [ ] No missing asset references.
- [ ] No development server references.
- [ ] No debug code in production output.
- [ ] No embedded credentials.
- [ ] Mobile viewport verified.
- [ ] Accessibility reviewed.
- [ ] Loading and error states reviewed.

### Build staging

```bash
npm run stage:web:production
```

The staging script validates and copies existing web assets. It does not replace the frontend compiler or bundler.

- [ ] Actual frontend build completed before staging.
- [ ] Staged files reviewed.
- [ ] Staging manifest reviewed.
- [ ] Generated staging output excluded from release source unless explicitly required.

—

# PHASE 5 — API AND BACKEND

## 10. Backend Integration

- [ ] Production API reachable.
- [ ] API health endpoint verified.
- [ ] Authentication endpoints verified.
- [ ] Session refresh verified.
- [ ] Logout behavior verified.
- [ ] User profile endpoints verified.
- [ ] Course endpoints verified.
- [ ] College endpoints verified.
- [ ] University endpoints verified.
- [ ] Admission endpoints verified.
- [ ] Application endpoints verified.
- [ ] Document endpoints verified.
- [ ] Career endpoints verified.
- [ ] Internship endpoints verified.
- [ ] Recruitment endpoints verified.
- [ ] Notification endpoints verified.
- [ ] Error response contracts verified.
- [ ] Request validation verified.
- [ ] Rate limiting verified.
- [ ] API timeout behavior verified.
- [ ] Server-side authorization verified.

### Backend security

- [ ] Authentication enforced.
- [ ] Role-based authorization enforced.
- [ ] User ownership checks enforced.
- [ ] Administrative access restricted.
- [ ] Sensitive operations audited.
- [ ] Document access protected.
- [ ] API request validation enabled.
- [ ] Production CORS configuration reviewed for web clients.

Only test endpoints that actually exist in the deployed backend.

—

# PHASE 6 — AUTHENTICATION AND STUDENT DATA

## 11. Authentication

- [ ] Login tested.
- [ ] Registration tested if enabled.
- [ ] Password recovery tested.
- [ ] Invalid credentials handled.
- [ ] Expired sessions handled.
- [ ] Refresh behavior tested.
- [ ] Logout tested.
- [ ] Revoked sessions rejected.
- [ ] Authentication errors handled safely.
- [ ] No credentials logged.

## 12. Student Data

- [ ] User profiles load correctly.
- [ ] Profile updates are validated.
- [ ] Student application records are protected.
- [ ] Unauthorized users cannot access another user’s data.
- [ ] Sensitive data is not exposed in UI errors.
- [ ] User-specific cache is cleared on logout.
- [ ] Account deletion workflow reviewed.
- [ ] Data retention requirements reviewed.

—

# PHASE 7 — DOCUMENTS AND FILE SECURITY

## 13. Document Management

- [ ] Document selection tested.
- [ ] File size limits verified.
- [ ] File type restrictions verified.
- [ ] MIME validation verified.
- [ ] Server-side content validation verified.
- [ ] Malware scanning verified.
- [ ] Upload authorization verified.
- [ ] Download authorization verified.
- [ ] Document ownership verified.
- [ ] Unauthorized access rejected.
- [ ] Temporary files cleaned up.
- [ ] File names sanitized.
- [ ] Document deletion tested where supported.
- [ ] Sensitive documents excluded from ordinary caches.
- [ ] Audit logging reviewed.

Do not release document-management functionality merely because the upload screen works. Backend access control and file security must also be verified.

—

# PHASE 8 — SECURITY AND PRIVACY

## 14. Application Security

- [ ] HTTPS enforced.
- [ ] No embedded API secrets.
- [ ] No private keys in repository.
- [ ] Secure token storage implemented.
- [ ] Session expiration handled.
- [ ] External URLs validated.
- [ ] Insecure HTTP traffic disabled.
- [ ] Sensitive logs removed.
- [ ] Input validation reviewed.
- [ ] Dependency vulnerabilities reviewed.
- [ ] Native component exposure reviewed.
- [ ] Application backup policy reviewed.
- [ ] Local data handling reviewed.
- [ ] Release build debug settings reviewed.

## 15. Privacy Review

- [ ] Privacy policy URL verified.
- [ ] Data collection inventory completed.
- [ ] Personal data categories reviewed.
- [ ] Student document handling reviewed.
- [ ] Analytics disclosures reviewed.
- [ ] Crash reporting disclosures reviewed.
- [ ] Third-party SDKs reviewed.
- [ ] Permission usage justified.
- [ ] Account deletion process verified.
- [ ] Retention policy reviewed.
- [ ] Data minimization reviewed.
- [ ] Privacy manifest reviewed.
- [ ] App Store privacy declarations reviewed.
- [ ] Google Play Data safety declarations reviewed.
- [ ] Applicable Indian data protection requirements reviewed.

Relevant internal references:

```text
ios/docs/PRIVACY_REVIEW.md
ios/config/PrivacyInfo.xcprivacy
```

An empty privacy manifest or disabled analytics flag does not prove that the application collects no personal data.

—

# PHASE 9 — ANDROID RELEASE

## 16. Android Build Validation

Reference settings:

| Setting | Value |
|—|—|
| Application ID | `com.medorbits.global` |
| Namespace | `com.medorbits.global` |
| Version name | `3.2.2` |
| Initial version code | `1` |
| Minimum SDK | `23` |
| Compile SDK | `35` reference |
| Target SDK | `35` reference |
| Build JDK | `21` reference |
| Java source compatibility | `17` |

Verify current Google Play target SDK requirements before submission.

### Build commands

```bash
npx cap sync android
npx cap open android
```

Or:

```bash
cd android
./gradlew clean
./gradlew test
./gradlew bundleRelease
```

- [ ] Gradle build succeeds.
- [ ] Android manifest reviewed.
- [ ] Main activity configuration verified.
- [ ] Native plugins registered.
- [ ] App icon verified.
- [ ] Splash screen verified.
- [ ] Status bar verified.
- [ ] Keyboard behavior verified.
- [ ] Back navigation verified.
- [ ] Release signing configured.
- [ ] AAB generated.
- [ ] AAB signature verified.
- [ ] Bundle identifier verified.
- [ ] Version code verified.

### Android signing

- [ ] Release keystore available.
- [ ] Keystore password protected.
- [ ] Key password protected.
- [ ] Signing configuration reviewed.
- [ ] Signing credentials excluded from Git.
- [ ] Google Play App Signing configuration reviewed.

Do not place keystores or passwords in the repository.

### Android device testing

- [ ] Supported Android devices tested.
- [ ] Minimum SDK compatibility tested.
- [ ] Current Android version tested.
- [ ] Small screen tested.
- [ ] Large screen tested.
- [ ] Network interruption tested.
- [ ] Background and resume tested.
- [ ] Application restart tested.
- [ ] Document workflows tested.
- [ ] Permission denial tested.

—

# PHASE 10 — iOS RELEASE

## 17. iOS Build Validation

Reference settings:

| Setting | Value |
|—|—|
| Bundle identifier | `com.medorbits.global` |
| Display name | `MedOrbits` |
| Marketing version | `3.2.2` |
| Initial build number | `1` |
| Deployment target | iOS 15.0 reference |

Verify compatibility against the actual Xcode and iOS SDK versions used for release.

### Build commands

Run on macOS:

```bash
npx cap sync ios
npx cap open ios
```

Inspect project schemes:

```bash
xcodebuild -list \
  -workspace ios/App/App.xcworkspace
```

Example build:

```bash
xcodebuild \
  -workspace ios/App/App.xcworkspace \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination ‘generic/platform=iOS’ \
  build
```

- [ ] Xcode build succeeds.
- [ ] Bundle identifier verified.
- [ ] Version verified.
- [ ] Build number incremented.
- [ ] AppDelegate reviewed.
- [ ] Info.plist reviewed.
- [ ] Privacy manifest included.
- [ ] Permission declarations reviewed.
- [ ] URL handling tested.
- [ ] App icon verified.
- [ ] Launch screen verified.
- [ ] Native plugins verified.
- [ ] Keychain integration reviewed.
- [ ] Signing configured.
- [ ] Archive generated.
- [ ] Archive validated.
- [ ] TestFlight build uploaded.

### iOS signing

- [ ] Apple Developer account verified.
- [ ] App identifier registered.
- [ ] Distribution certificate available.
- [ ] Provisioning profile verified.
- [ ] Signing team verified.
- [ ] Private keys protected.
- [ ] App Store Connect record verified.

### iOS device testing

- [ ] Supported iPhone devices tested.
- [ ] iPad tested if supported.
- [ ] Minimum deployment target reviewed.
- [ ] Current supported iOS version tested.
- [ ] Application lifecycle tested.
- [ ] Keyboard behavior tested.
- [ ] Browser integration tested.
- [ ] Network interruption tested.
- [ ] Document workflows tested.
- [ ] Permission denial tested.

—

# PHASE 11 — FUNCTIONAL QA

## 18. Core Application Testing

### Authentication

- [ ] Login.
- [ ] Registration if enabled.
- [ ] Password recovery.
- [ ] Logout.
- [ ] Session expiration.
- [ ] Session restoration.

### Education

- [ ] Course discovery.
- [ ] Course details.
- [ ] College discovery.
- [ ] College details.
- [ ] University discovery.
- [ ] Admission guidance.
- [ ] NEET information.

### Student services

- [ ] Student dashboard.
- [ ] Profile management.
- [ ] Application management.
- [ ] Document management.
- [ ] Application status tracking.

### Career services

- [ ] Career guidance.
- [ ] Job discovery.
- [ ] Internship discovery.
- [ ] Recruitment services.

### General application behavior

- [ ] Navigation.
- [ ] Search.
- [ ] Loading states.
- [ ] Error states.
- [ ] Empty states.
- [ ] Form validation.
- [ ] Accessibility.
- [ ] Responsive layouts.
- [ ] Localization where enabled.

Only mark features as tested if the actual workflow is implemented and exercised.

—

# PHASE 12 — OFFLINE AND NETWORK TESTING

## 19. Network Scenarios

- [ ] Online startup.
- [ ] Offline startup.
- [ ] Wi-Fi disconnection.
- [ ] Mobile data disconnection.
- [ ] API unavailable.
- [ ] Slow connection.
- [ ] Request timeout.
- [ ] Reconnection.
- [ ] Session expiration while offline.
- [ ] Duplicate submission prevention.

Current offline mode is disabled in project metadata.

If offline capabilities are introduced, complete the separate offline security and synchronization review before enabling them.

Reference:

```text
docs/offline-strategy.md
```

—

# PHASE 13 — PERFORMANCE AND ACCESSIBILITY

## 20. Performance

- [ ] Startup time reviewed.
- [ ] API response times reviewed.
- [ ] Large lists paginated.
- [ ] Images optimized.
- [ ] Unnecessary network calls removed.
- [ ] Memory usage reviewed.
- [ ] Battery usage reviewed.
- [ ] WebView performance reviewed.
- [ ] Application crash behavior reviewed.
- [ ] Slow-device behavior reviewed.

## 21. Accessibility

- [ ] Text contrast reviewed.
- [ ] Text resizing tested.
- [ ] Screen reader labels reviewed.
- [ ] Touch target sizes reviewed.
- [ ] Keyboard navigation reviewed where applicable.
- [ ] Form errors accessible.
- [ ] Focus order reviewed.
- [ ] Language and direction handling reviewed.

—

# PHASE 14 — STORE PREPARATION

## 22. Google Play Store

- [ ] Developer account verified.
- [ ] Application record created.
- [ ] Application ID verified.
- [ ] Store title reviewed.
- [ ] Short description reviewed.
- [ ] Full description reviewed.
- [ ] App icon prepared.
- [ ] Screenshots prepared.
- [ ] Feature graphic prepared where required.
- [ ] Privacy policy URL verified.
- [ ] Data safety form completed.
- [ ] Content rating completed.
- [ ] Target audience reviewed.
- [ ] Permissions declaration completed where applicable.
- [ ] App access instructions provided if required.
- [ ] Internal testing completed.
- [ ] Release track selected.
- [ ] Store review notes prepared.

Use current Google Play specifications for asset dimensions, target SDK and declarations.

## 23. Apple App Store

- [ ] Apple Developer membership verified.
- [ ] App Store Connect record created.
- [ ] Bundle identifier verified.
- [ ] App name reviewed.
- [ ] Subtitle reviewed.
- [ ] Description reviewed.
- [ ] Keywords reviewed.
- [ ] App icon prepared.
- [ ] Screenshots prepared.
- [ ] Privacy policy URL verified.
- [ ] App Privacy details completed.
- [ ] Age rating completed.
- [ ] Export compliance reviewed.
- [ ] Review contact details completed.
- [ ] Review notes prepared.
- [ ] TestFlight testing completed.
- [ ] Release method selected.

Store requirements can change. Verify current platform documentation before submission.

—

# PHASE 15 — RELEASE APPROVAL

## 24. Final Approval Gates

| Gate | Responsible party | Status |
|—|—|—|
| Source review | Engineering | Pending |
| Dependency review | Engineering | Pending |
| Automated tests | QA / Engineering | Pending |
| Backend verification | Backend team | Pending |
| Security review | Security reviewer | Pending |
| Privacy review | Privacy reviewer | Pending |
| Android validation | Android owner | Pending |
| iOS validation | iOS owner | Pending |
| Store metadata | Product owner | Pending |
| Release approval | Release owner | Pending |

### Release decision

Select one:

- [ ] Approved for production.
- [ ] Approved for limited testing.
- [ ] Rejected — blocking issues remain.
- [ ] Deferred — additional validation required.

No release should be marked approved while a critical security, privacy, data integrity or authorization issue remains unresolved.

—

# PHASE 16 — DEPLOYMENT

## 25. Deployment Sequence

```text
Final Source Commit
        |
        v
Dependency Installation
        |
        v
Automated Quality Checks
        |
        v
Frontend Build
        |
        v
Capacitor Synchronization
        |
        +———————+
        |                    |
        v                    v
  Android Build          iOS Build
        |                    |
        v                    v
   Device QA              Device QA
        |                    |
        +———+-———+
                  |
                  v
          Security Review
                  |
                  v
           Release Approval
                  |
                  v
           Store Submission
                  |
                  v
           Review Approval
                  |
                  v
          Phased Distribution
```

### Release commands

```bash
npm ci
npm run doctor
npm run check
npx cap sync
```

Build and sign each platform separately.

—

# PHASE 17 — POST-RELEASE MONITORING

## 26. Monitoring Checklist

- [ ] Release availability verified.
- [ ] Installation tested.
- [ ] Login tested in production.
- [ ] API connectivity verified.
- [ ] Crash reports reviewed.
- [ ] Backend errors monitored.
- [ ] Authentication failures monitored.
- [ ] Document upload failures monitored.
- [ ] Application submission failures monitored.
- [ ] Performance reviewed.
- [ ] User support channels monitored.
- [ ] Store reviews monitored.
- [ ] Security incidents monitored.

### Operational metrics

Recommended metrics:

- Crash-free sessions.
- Application startup time.
- API success rate.
- API response latency.
- Authentication success rate.
- Application submission success rate.
- Document upload success rate.
- Network error rate.
- Version adoption.

Collect only approved telemetry and avoid sensitive student data.

—

## 27. Rollback and Recovery

Mobile application releases cannot generally be rolled back in the same way as a backend deployment.

Recovery options include:

1. Disable a problematic backend feature using a controlled feature flag.
2. Restore compatible backend behavior.
3. Pause staged distribution.
4. Provide a corrected mobile release.
5. Communicate critical issues to affected users.
6. Revoke compromised credentials where necessary.
7. Investigate and document the incident.

Do not assume users can automatically downgrade an installed mobile application.

Backend changes should maintain compatibility with supported installed app versions wherever possible.

—

## 28. Release Evidence

Store the following evidence for each release:

```text
release/
├── 3.2.2/
│   ├── source-commit.txt
│   ├── dependency-audit.txt
│   ├── test-results.txt
│   ├── build-information.json
│   ├── android/
│   │   ├── build-report.txt
│   │   └── artifact-checksum.txt
│   ├── ios/
│   │   ├── archive-report.txt
│   │   └── artifact-checksum.txt
│   ├── security-review.md
│   ├── privacy-review.md
│   ├── qa-report.md
│   └── release-approval.md
```

Never store signing private keys, passwords, authentication tokens or other secrets in release evidence.

—

## 29. Final Release Sign-Off

### Release details

| Field | Entry |
|—|—|
| Version | 3.2.2 |
| Android build | To be recorded |
| iOS build | To be recorded |
| Git commit | To be recorded |
| Release date | To be recorded |
| Release owner | To be recorded |

### Approval

**Engineering**

- Reviewer:
- Date:
- Decision:

**Quality Assurance**

- Reviewer:
- Date:
- Decision:

**Security and Privacy**

- Reviewer:
- Date:
- Decision:

**Product / Release Owner**

- Reviewer:
- Date:
- Decision:

—

## 30. Final Release Rules

1. Never release with unresolved critical vulnerabilities.
2. Never ship production credentials inside the application.
3. Never bypass backend authorization.
4. Never publish unverified document workflows.
5. Never skip native platform testing.
6. Never assume store acceptance from a successful local build.
7. Never submit an inaccurate privacy declaration.
8. Never reuse a previous build number.
9. Never commit signing credentials.
10. Preserve release evidence.
11. Verify the production backend before distribution.
12. Record approval before releasing.

—

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 3.2.2  
**Status:** Release Checklist Template  
**Approval:** Required for every production release
