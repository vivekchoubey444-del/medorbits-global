# MEDORBITS GLOBAL
# iOS RELEASE CHECKLIST

**Document ID:** MO-IOS-REL-001  
**Application:** MedOrbits Global  
**Application Version:** 3.2.2  
**Platform:** Apple iOS  
**Framework:** Capacitor 7  
**Release Type:** Production Release  
**Status:** Release Preparation

—

## 1. Release Information

Complete the following information before starting a release.

| Field | Value |
|—|—|
| Application | MedOrbits Global |
| Bundle Identifier | `com.medorbits.global` |
| Version Name | `3.2.2` |
| Build Number | `1` |
| Platform | iOS |
| Framework | Capacitor 7 |
| Website | https://medorbits.in |
| Release Channel | App Store |
| Release Manager | Pending assignment |
| Release Date | Pending |
| Git Commit | Pending |
| Release Status | Not Approved |

**Important:** Increment the iOS build number for every uploaded build. Keep the marketing version aligned with the approved project release.

## 2. Pre-Release Requirements

### 2.1 Development environment

- [ ] macOS development environment available.
- [ ] Supported Node.js version installed.
- [ ] npm version verified.
- [ ] Xcode installed.
- [ ] Xcode command-line tools configured.
- [ ] iOS SDK available.
- [ ] CocoaPods installed if required by dependencies.
- [ ] Git working tree reviewed.
- [ ] Release branch created.
- [ ] Dependencies installed successfully.

Verify:

```bash
node —version
npm —version
xcodebuild -version
xcode-select -p
```

### 2.2 Project configuration

- [ ] `/mobile/package.json` reviewed.
- [ ] `package-lock.json` synchronized.
- [ ] Capacitor configuration reviewed.
- [ ] iOS platform configuration verified.
- [ ] Application bundle identifier verified.
- [ ] Marketing version verified.
- [ ] Build number verified.
- [ ] Minimum iOS deployment target verified.
- [ ] Production environment selected.
- [ ] No development-only configuration included.

## 3. Source Code Validation

### 3.1 Frontend

- [ ] `/mobile/www/index.html` reviewed.
- [ ] All frontend routes verified.
- [ ] Navigation links tested.
- [ ] Responsive layout tested.
- [ ] No horizontal overflow.
- [ ] Loading states verified.
- [ ] Error states verified.
- [ ] Form validation verified.
- [ ] Search functionality verified.
- [ ] Accessibility reviewed.
- [ ] No unnecessary external dependencies.
- [ ] No broken images or assets.

### 3.2 Native iOS

- [ ] AppDelegate integration reviewed.
- [ ] Native application lifecycle verified.
- [ ] Capacitor bridge initialized correctly.
- [ ] URL handling verified.
- [ ] Universal Links configured where required.
- [ ] Native plugins reviewed.
- [ ] No duplicate application entry point.
- [ ] No unused native permissions.
- [ ] No development debugging configuration in release.

### 3.3 Source quality

- [ ] No unresolved merge conflicts.
- [ ] No unintended debug code.
- [ ] No hardcoded credentials.
- [ ] No private API keys.
- [ ] No exposed administrative tokens.
- [ ] No sensitive personal information in source files.
- [ ] No unnecessary test fixtures in production assets.

## 4. Capacitor Synchronization

Run from `/mobile`:

```bash
npm ci
```

Synchronize the iOS platform:

```bash
npx cap sync ios
```

Verify:

- [ ] Capacitor synchronization completed.
- [ ] iOS platform exists.
- [ ] Native plugin dependencies resolved.
- [ ] Generated configuration reviewed.
- [ ] Web assets copied successfully.
- [ ] No missing native resources.
- [ ] No unexpected generated-file modifications.

Open Xcode:

```bash
npx cap open ios
```

Do not manually overwrite generated Capacitor configuration files.

## 5. Dependency and Build Validation

### 5.1 Dependency review

- [ ] npm dependencies reviewed.
- [ ] Capacitor dependencies aligned.
- [ ] Native plugin versions compatible.
- [ ] CocoaPods dependencies resolved where applicable.
- [ ] Known vulnerabilities reviewed.
- [ ] Unused dependencies removed.
- [ ] Third-party SDK inventory updated.

### 5.2 Build validation

- [ ] Debug build succeeds.
- [ ] Release build succeeds.
- [ ] No compiler errors.
- [ ] No unresolved linker errors.
- [ ] No missing frameworks.
- [ ] No missing resources.
- [ ] Release configuration verified.
- [ ] Build warnings reviewed.

Command-line build example:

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

The workspace and scheme paths must be checked against the actual generated Capacitor project.

## 6. Version and Bundle Identity

Verify the following values in the final Xcode archive configuration.

| Property | Expected value |
|—|—|
| Bundle ID | `com.medorbits.global` |
| Marketing Version | `3.2.2` |
| Build Number | `1` for initial build |
| Display Name | MedOrbits Global |
| Platform | iOS |

- [ ] Bundle ID matches App Store Connect.
- [ ] Marketing version is correct.
- [ ] Build number is unique and incremented.
- [ ] Display name is correct.
- [ ] App icon is configured.
- [ ] Launch screen is configured.
- [ ] Supported device families verified.
- [ ] Minimum iOS version verified.

Never change the production bundle identifier unintentionally.

## 7. Branding and User Interface

### 7.1 Brand identity

| Element | Brand specification |
|—|—|
| Forest Green | `#162D25` |
| Deep Green | `#203B30` |
| Champagne Gold | `#D6B779` |
| Warm Cream | `#F5EBD8` |
| Warm Sand | `#E8DDC9` |

- [ ] MedOrbits logo verified.
- [ ] Application icon verified.
- [ ] Launch screen verified.
- [ ] Typography consistent.
- [ ] Navigation consistent.
- [ ] Buttons accessible.
- [ ] Premium visual identity maintained.
- [ ] No pure-white content sections.
- [ ] Dark status and navigation appearance reviewed.

### 7.2 Device compatibility

- [ ] Small iPhone tested.
- [ ] Large iPhone tested.
- [ ] Safe-area spacing verified.
- [ ] Notch and Dynamic Island layouts reviewed.
- [ ] Landscape behavior reviewed where supported.
- [ ] Keyboard behavior tested.
- [ ] Scroll behavior tested.
- [ ] Dynamic text sizing reviewed.
- [ ] VoiceOver navigation tested.

## 8. Backend and API Integration

### 8.1 Production connectivity

- [ ] Production API endpoint configured.
- [ ] HTTPS enforced.
- [ ] TLS certificate verified.
- [ ] API health endpoint tested.
- [ ] Authentication endpoint tested.
- [ ] Session expiration tested.
- [ ] API error handling verified.
- [ ] Request timeout handling verified.
- [ ] Network interruption handling verified.
- [ ] CORS and origin policies reviewed where applicable.

### 8.2 Application workflows

- [ ] Registration verified.
- [ ] Login verified.
- [ ] Logout verified.
- [ ] Password reset verified.
- [ ] Profile management verified.
- [ ] Course discovery verified.
- [ ] College discovery verified.
- [ ] Admission information verified.
- [ ] Application submission verified.
- [ ] Application status verified.
- [ ] Student support verified.
- [ ] Career services verified.

### 8.3 Document workflows

- [ ] Document upload tested.
- [ ] Document download tested.
- [ ] File size limits enforced.
- [ ] File type validation enforced.
- [ ] Unauthorized access rejected.
- [ ] Cross-user access rejected.
- [ ] Temporary file handling reviewed.
- [ ] Document deletion verified.

### 8.4 Payment workflows

If payment functionality is included:

- [ ] Payment provider configuration verified.
- [ ] Production payment environment selected.
- [ ] Payment authorization tested.
- [ ] Duplicate transaction prevention tested.
- [ ] Failed payments handled.
- [ ] Refund workflow verified.
- [ ] Payment receipts verified.
- [ ] Payment secrets remain server-side.
- [ ] Apple payment rules reviewed for applicable digital purchases.

## 9. Security Review

- [ ] HTTPS enforced.
- [ ] No cleartext production traffic.
- [ ] Certificate validation enabled.
- [ ] No embedded API secrets.
- [ ] Authentication tokens protected.
- [ ] Keychain integration reviewed.
- [ ] Sensitive local storage reviewed.
- [ ] Session invalidation verified.
- [ ] Server-side authorization verified.
- [ ] Rate limiting verified.
- [ ] Input validation verified.
- [ ] File upload security reviewed.
- [ ] Sensitive information excluded from logs.
- [ ] Crash reporting reviewed.
- [ ] Third-party SDK security reviewed.
- [ ] Release build configuration reviewed.
- [ ] Dependency vulnerabilities assessed.

## 10. Privacy and Compliance

Reference document:

`/mobile/ios/docs/PRIVACY_REVIEW.md`

### 10.1 Data protection

- [ ] Data inventory completed.
- [ ] Data collection purposes documented.
- [ ] Privacy notices reviewed.
- [ ] Consent mechanisms reviewed where applicable.
- [ ] Retention periods documented.
- [ ] Account deletion tested.
- [ ] Document deletion tested.
- [ ] Third-party sharing documented.
- [ ] Analytics payloads reviewed.
- [ ] Health-related data handling reviewed if applicable.

### 10.2 iOS privacy

- [ ] `Info.plist` reviewed.
- [ ] Privacy usage descriptions reviewed.
- [ ] Entitlements reviewed.
- [ ] Privacy manifest reviewed where required.
- [ ] Required reason APIs reviewed.
- [ ] Tracking behavior assessed.
- [ ] App Tracking Transparency implemented if applicable.
- [ ] App Privacy Details prepared.

### 10.3 India privacy review

- [ ] Applicable DPDP requirements reviewed.
- [ ] Privacy notices reviewed.
- [ ] Data principal rights workflow reviewed.
- [ ] Grievance contact identified.
- [ ] Processor arrangements reviewed.
- [ ] Children’s data requirements assessed.
- [ ] Cross-border processing reviewed.
- [ ] Legal review completed.

## 11. Permissions Review

Only request permissions required by implemented features.

| Permission | Review |
|—|—|
| Camera | [ ] |
| Photo Library | [ ] |
| Microphone | [ ] |
| Location | [ ] |
| Notifications | [ ] |
| Contacts | [ ] |
| Face ID | [ ] |

- [ ] Permission purpose clearly explained.
- [ ] Permissions requested contextually.
- [ ] Denied permission behavior tested.
- [ ] Unused permission declarations removed.
- [ ] Privacy descriptions are accurate.

## 12. Push Notifications

If push notifications are enabled:

- [ ] APNs configuration completed.
- [ ] Push entitlement configured.
- [ ] Device token registration tested.
- [ ] Token association secured.
- [ ] Invalid tokens handled.
- [ ] Notification authorization tested.
- [ ] Notification preferences available.
- [ ] Sensitive notification content avoided.
- [ ] Foreground notifications tested.
- [ ] Background notifications tested.

## 13. Deep Links and Universal Links

- [ ] Custom URL scheme reviewed.
- [ ] Universal Links configured.
- [ ] Associated Domains entitlement configured.
- [ ] Apple App Site Association file published.
- [ ] HTTPS domain verified.
- [ ] Invalid URLs rejected.
- [ ] Authentication required for protected destinations.
- [ ] Redirect behavior reviewed.
- [ ] Deep-link navigation tested.

## 14. Accessibility

- [ ] VoiceOver tested.
- [ ] Accessible labels implemented.
- [ ] Focus order verified.
- [ ] Contrast reviewed.
- [ ] Dynamic Type tested.
- [ ] Button touch targets reviewed.
- [ ] Form error messages accessible.
- [ ] Reduced-motion support verified.
- [ ] Keyboard navigation reviewed.

## 15. Performance and Reliability

- [ ] Cold launch tested.
- [ ] Warm launch tested.
- [ ] Application memory reviewed.
- [ ] CPU usage reviewed.
- [ ] Network performance reviewed.
- [ ] Image loading optimized.
- [ ] Large documents handled appropriately.
- [ ] Background behavior reviewed.
- [ ] Crash-free operation tested.
- [ ] Low-memory behavior reviewed.
- [ ] Poor-network behavior tested.
- [ ] Offline behavior reviewed.

## 16. Automated Testing

### Unit tests

From `/mobile`:

```bash
npm test
```

- [ ] API client tests passed.
- [ ] Configuration tests passed.
- [ ] Mobile bridge tests passed.
- [ ] No skipped critical tests.
- [ ] No unhandled promise rejections.

### Native iOS tests

- [ ] XCTest unit tests passed.
- [ ] UI tests passed.
- [ ] Launch tests passed.
- [ ] Native plugin tests passed.
- [ ] Lifecycle tests passed.

### Device testing

- [ ] Physical iPhone tested.
- [ ] Supported iOS versions tested.
- [ ] Fresh installation tested.
- [ ] Upgrade installation tested.
- [ ] Logout and reinstall behavior reviewed.

## 17. App Store Assets

Prepare and verify:

- [ ] App icon.
- [ ] App Store screenshots.
- [ ] Application description.
- [ ] Promotional text.
- [ ] Keywords.
- [ ] Support URL.
- [ ] Privacy policy URL.
- [ ] Marketing URL.
- [ ] Category selection.
- [ ] Age rating questionnaire.
- [ ] App Privacy Details.
- [ ] Review notes.
- [ ] Demo account if required.
- [ ] Subscription information if applicable.

All screenshots and descriptions must accurately represent the production application.

Do not use placeholder screenshots for final submission.

## 18. Signing and Provisioning

### Apple Developer configuration

- [ ] Apple Developer account verified.
- [ ] App ID registered.
- [ ] Bundle identifier matches.
- [ ] Distribution certificate valid.
- [ ] Provisioning profile valid.
- [ ] Signing team selected.
- [ ] Entitlements reviewed.
- [ ] Push notification capability configured if required.
- [ ] Associated Domains capability configured if required.

### Signing security

- [ ] Private signing keys protected.
- [ ] Certificate files not committed to Git.
- [ ] Provisioning profiles handled securely.
- [ ] CI signing secrets protected.
- [ ] No signing credentials embedded in application files.

## 19. Archive Creation

In Xcode:

1. Open the generated iOS workspace.
2. Select the application scheme.
3. Select a generic iOS device destination.
4. Choose the Release configuration.
5. Verify bundle identifier and version.
6. Verify signing configuration.
7. Select Product → Archive.
8. Wait for archive validation.
9. Inspect archive information.
10. Export or distribute the archive.

### Archive verification

- [ ] Archive created successfully.
- [ ] Correct application target selected.
- [ ] Correct version selected.
- [ ] Correct build number selected.
- [ ] Correct bundle identifier.
- [ ] No development-only configuration.
- [ ] Correct distribution signing.
- [ ] Export validation completed.

## 20. TestFlight

Before public App Store submission:

- [ ] Upload build to App Store Connect.
- [ ] Wait for processing.
- [ ] Resolve processing warnings.
- [ ] Add internal testers.
- [ ] Complete external beta review if needed.
- [ ] Test authentication.
- [ ] Test admission workflows.
- [ ] Test document operations.
- [ ] Test payment workflows if implemented.
- [ ] Test notifications.
- [ ] Test deep links.
- [ ] Collect feedback.
- [ ] Resolve critical defects.
- [ ] Approve final release candidate.

## 21. App Store Submission

- [ ] Correct app record selected.
- [ ] Correct version selected.
- [ ] Correct build selected.
- [ ] Metadata completed.
- [ ] Screenshots uploaded.
- [ ] Privacy details completed.
- [ ] Export compliance answered.
- [ ] Age rating completed.
- [ ] Review contact information supplied.
- [ ] Review notes supplied.
- [ ] Demo credentials supplied where necessary.
- [ ] Privacy policy accessible.
- [ ] Support URL accessible.
- [ ] App Review Guidelines reviewed.
- [ ] Submission authorized.

Official references:

- https://developer.apple.com/app-store/
- https://developer.apple.com/app-store/review/guidelines/
- https://developer.apple.com/help/app-store-connect/

## 22. Production Release

Before releasing:

- [ ] App Store approval received.
- [ ] Release notes reviewed.
- [ ] Production backend operational.
- [ ] Monitoring enabled.
- [ ] Crash reporting operational.
- [ ] Support team informed.
- [ ] Incident response contacts available.
- [ ] Release communication prepared.
- [ ] Rollback or mitigation plan prepared.

### Release strategy

Use a phased release where appropriate.

Monitor:

- Application crashes.
- Launch failures.
- Authentication failures.
- API availability.
- Document workflow failures.
- Payment failures.
- Notification delivery.
- User support reports.

## 23. Post-Release Monitoring

### First 24 hours

- [ ] Verify App Store availability.
- [ ] Verify installation.
- [ ] Monitor crash reports.
- [ ] Monitor backend errors.
- [ ] Verify authentication.
- [ ] Verify critical student workflows.
- [ ] Review user feedback.

### First 7 days

- [ ] Review crash-free sessions.
- [ ] Review performance.
- [ ] Review support requests.
- [ ] Review API error trends.
- [ ] Review payment failures where applicable.
- [ ] Review privacy incidents.
- [ ] Prioritize defects.

### Ongoing

- [ ] Maintain dependency updates.
- [ ] Review security advisories.
- [ ] Review privacy changes.
- [ ] Monitor API availability.
- [ ] Maintain backup and recovery procedures.
- [ ] Review retention and deletion controls.

## 24. Release Rollback and Incident Plan

If a critical issue occurs:

1. Confirm the incident.
2. Assess severity and affected functionality.
3. Notify the release owner.
4. Restrict affected functionality where necessary.
5. Mitigate backend issues.
6. Prepare a corrected build.
7. Submit an expedited review request if appropriate.
8. Communicate with affected users where required.
9. Record root cause and remediation.

An already published iOS binary cannot generally be remotely rolled back like a backend deployment. Use phased release controls, server-side feature flags, and a corrected App Store release where appropriate.

## 25. Final Release Approval

| Approval | Responsible party | Status |
|—|—|—|
| Engineering approval | Mobile Engineering Lead | Pending |
| Backend approval | Backend Engineering Lead | Pending |
| Security approval | Security Reviewer | Pending |
| Privacy approval | Privacy Reviewer | Pending |
| Legal approval | Legal Reviewer | Pending |
| Product approval | Product Owner | Pending |
| Release approval | Release Manager | Pending |

### Final decision

- [ ] Approved for production.
- [ ] Approved with documented exceptions.
- [ ] Rejected — remediation required.

**Release must not proceed while critical security, privacy, signing, or functional defects remain unresolved.**

—

## 26. Release Evidence

Retain the following release evidence:

```text
mobile/ios/
│
├── docs/
│   ├── PRIVACY_REVIEW.md
│   ├── RELEASE_CHECKLIST.md
│   └── release/
│       ├── RELEASE_NOTES.md
│       ├── BUILD_METADATA.md
│       ├── TEST_REPORT.md
│       ├── SECURITY_APPROVAL.md
│       ├── PRIVACY_APPROVAL.md
│       └── RELEASE_APPROVAL.md
│
└── artifacts/
    └── release/
        └── .gitkeep
```

Do not commit signed archives, private keys, provisioning credentials, or confidential user data to the repository.

Store release artifacts in an approved secure distribution location.

## 27. Document Control

| Field | Value |
|—|—|
| Document ID | MO-IOS-REL-001 |
| Version | 1.0.0 |
| Application Version | 3.2.2 |
| Owner | MedOrbits Global |
| Classification | Internal |
| Review Frequency | Every production release |
| Status | Release preparation |

—

**MedOrbits Global**

Medical Education · Admissions · Student Services · Career Guidance · Recruitment Services

Website: https://medorbits.in

**Document status:** Release checklist template. All items require evidence-based verification before production approval.
