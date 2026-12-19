# MedOrbits Global — Deep Links and Universal Links Architecture

**Document ID:** MO-MOBILE-ARCH-003  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the architecture for opening MedOrbits Global application screens through external URLs.

Deep links allow users to access specific application content from:

- Websites.
- Emails.
- SMS messages.
- Push notifications.
- QR codes.
- Search results.
- Social media.
- Approved third-party applications.

The implementation must support Android App Links, iOS Universal Links and controlled custom URL schemes where necessary.

## 2. Objectives

- Provide consistent navigation across Android and iOS.
- Support verified website-to-app links.
- Route users to specific application screens.
- Preserve authentication and authorization boundaries.
- Validate all incoming URLs.
- Prevent unauthorized resource access.
- Support fallback to the website.
- Handle links when the application is closed or already running.
- Avoid exposing sensitive information in URLs.

## 3. Deep-Link Architecture

```text
External URL
     |
     ▼
Operating System
     |
     ├── Android App Links
     |
     ├── iOS Universal Links
     |
     └── Custom URL Scheme
              |
              ▼
       Native Application
              |
              ▼
       Capacitor App Plugin
              |
              ▼
       Deep-Link Handler
              |
              ▼
       URL Validation
              |
              ▼
       Authentication Check
              |
              ▼
       Authorization Check
              |
              ▼
       Internal Navigation
              |
              ▼
        Target Screen
```

The operating system verifies domain association for App Links and Universal Links. The application must still validate every incoming route and enforce backend authorization.

## 4. Domain and Application Identity

| Property | Value |
|—|—|
| Application name | MedOrbits Global |
| Android application ID | `com.medorbits.global` |
| iOS bundle identifier | `com.medorbits.global` |
| Primary domain | `medorbits.in` |
| Website domain | `www.medorbits.in` |
| Android link type | Verified App Links |
| iOS link type | Universal Links |
| Runtime | Capacitor 7 |

Only domains controlled and verified by MedOrbits should be associated with the application.

## 5. Supported Link Types

### 5.1 Android App Links

Use verified HTTPS links.

Example:

```text
https://medorbits.in/app/admissions
```

Android verifies domain ownership using:

```text
https://medorbits.in/.well-known/assetlinks.json
```

### 5.2 iOS Universal Links

Use verified HTTPS links.

Example:

```text
https://medorbits.in/app/courses
```

Apple verifies the association through:

```text
https://medorbits.in/.well-known/apple-app-site-association
```

The association file must be served over HTTPS without an inappropriate redirect.

### 5.3 Custom URL Scheme

An optional custom scheme may be used for controlled integrations:

```text
medorbits://app/admissions
```

Custom URL schemes are not domain-verified and may be claimed by another application. Do not use them for sensitive authentication callbacks unless a more secure flow is implemented.

Verified HTTPS links should be preferred.

## 6. Recommended URL Structure

Use predictable, versionable URL paths.

| Feature | Deep link |
|—|—|
| Home | `/app` |
| Login | `/app/login` |
| Register | `/app/register` |
| Dashboard | `/app/dashboard` |
| Courses | `/app/courses` |
| Course details | `/app/courses/:courseId` |
| Colleges | `/app/colleges` |
| College details | `/app/colleges/:collegeId` |
| Universities | `/app/universities` |
| Admission guidance | `/app/admissions` |
| Admission application | `/app/applications/:applicationId` |
| Application status | `/app/applications/:applicationId/status` |
| Document centre | `/app/documents` |
| Counselling | `/app/counselling` |
| Careers | `/app/careers` |
| Internships | `/app/internships` |
| Job assistance | `/app/job-assistance` |
| Notifications | `/app/notifications` |
| Support | `/app/support` |
| Profile | `/app/profile` |

These are proposed navigation paths. Each route must be mapped to an implemented screen before being advertised externally.

## 7. URL Design Rules

All deep links must follow these rules:

1. Use HTTPS.
2. Use the approved MedOrbits domain.
3. Use stable route names.
4. Use opaque resource identifiers where appropriate.
5. Avoid personal information in paths.
6. Avoid credentials in query parameters.
7. Avoid sensitive information in URL fragments.
8. Validate every route parameter.
9. Reject unknown route patterns.
10. Apply authorization on the backend.

Never include:

- Passwords.
- Access tokens.
- Refresh tokens.
- Identity document numbers.
- Full student names where unnecessary.
- Private document URLs.
- Payment credentials.
- Sensitive application data.

## 8. Link Processing Lifecycle

### 8.1 Cold Start

A cold-start deep link occurs when the application is not running.

```text
User Opens HTTPS Link
        |
        ▼
Operating System Verifies Association
        |
        ▼
Application Launches
        |
        ▼
Capacitor Receives URL
        |
        ▼
Deep-Link Handler Validates URL
        |
        ▼
Application Initializes
        |
        ▼
Authentication and Authorization
        |
        ▼
Navigate to Requested Screen
```

### 8.2 Warm Start

A warm-start deep link occurs when the application is already running.

```text
Incoming Link
      |
      ▼
Capacitor App URL Event
      |
      ▼
Validate URL
      |
      ▼
Resolve Internal Route
      |
      ▼
Check Authentication
      |
      ▼
Navigate or Queue Pending Route
```

### 8.3 Authentication Required

If a protected route is opened without an authenticated session:

1. Save the validated internal destination in temporary application state.
2. Redirect the user to login.
3. Complete backend authentication.
4. Revalidate the destination.
5. Check access permissions through the backend.
6. Navigate to the destination if authorized.
7. Clear the pending destination.

Never trust a stored or incoming route merely because it was previously validated.

## 9. Deep-Link Handler Responsibilities

The deep-link handler should:

- Receive incoming URLs.
- Parse URLs safely.
- Validate scheme and hostname.
- Validate path patterns.
- Validate route parameters.
- Reject unexpected query parameters where appropriate.
- Resolve application routes.
- Coordinate authentication.
- Prevent navigation loops.
- Handle duplicate events.
- Queue links during application initialization.
- Provide safe fallback behavior.

The handler must not directly retrieve protected application data without using authorized domain services.

## 10. Recommended Source Structure

```text
mobile/
└── src/
    ├── navigation/
    │   ├── deep-link-handler.js
    │   ├── deep-link-routes.js
    │   ├── deep-link-validator.js
    │   └── pending-navigation.js
    │
    ├── services/
    │   └── navigation.service.js
    │
    └── mobile-bridge.js
```

These are recommended future modules. The existing mobile bridge does not by itself provide a complete deep-link routing implementation.

## 11. Capacitor Integration

The Capacitor App plugin provides application URL events.

Install the compatible Capacitor 7 plugin from the mobile project root:

```bash
npm install @capacitor/app@^7.0.0
npx cap sync
```

The plugin must also be included in the root mobile package dependencies and lockfile.

Example integration:

```javascript
import { App } from ‘@capacitor/app’;

export async function registerDeepLinkListener(handler) {
  if (typeof handler !== ‘function’) {
    throw new TypeError(‘A deep-link handler function is required.’);
  }

  const listener = await App.addListener(
    ‘appUrlOpen’,
    ({ url }) => {
      if (typeof url === ‘string’) {
        void handler(url);
      }
    }
  );

  return () => listener.remove();
}
```

The application must also process any URL delivered during native application startup. Verify the installed Capacitor App plugin’s startup URL behavior and generated native integration before release.

## 12. URL Validation Requirements

The validation layer must reject:

- Non-HTTPS URLs for verified web links.
- Unknown hostnames.
- URL credentials.
- Unexpected ports.
- Malformed URLs.
- Unsupported paths.
- Invalid identifiers.
- Unexpected route parameters.
- Excessively long URLs.

Example validation contract:

```javascript
const ALLOWED_HOSTS = new Set([
  ‘medorbits.in’,
  ‘www.medorbits.in’
]);

export function validateDeepLink(input) {
  if (typeof input !== ‘string’ || input.length > 2048) {
    return {
      valid: false,
      reason: ‘INVALID_URL’
    };
  }

  let url;

  try {
    url = new URL(input);
  } catch {
    return {
      valid: false,
      reason: ‘MALFORMED_URL’
    };
  }

  if (url.protocol !== ‘https:’) {
    return {
      valid: false,
      reason: ‘UNSUPPORTED_SCHEME’
    };
  }

  if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) {
    return {
      valid: false,
      reason: ‘UNTRUSTED_HOST’
    };
  }

  if (url.username || url.password) {
    return {
      valid: false,
      reason: ‘URL_CREDENTIALS_NOT_ALLOWED’
    };
  }

  if (url.port && url.port !== ‘443’) {
    return {
      valid: false,
      reason: ‘UNEXPECTED_PORT’
    };
  }

  if (!url.pathname.startsWith(‘/app’)) {
    return {
      valid: false,
      reason: ‘UNSUPPORTED_PATH’
    };
  }

  return {
    valid: true,
    pathname: url.pathname,
    searchParams: url.searchParams
  };
}
```

This example is a basic validation contract. Production code must additionally validate individual route patterns, query parameter allowlists, encoded path segments and resource identifiers.

## 13. Android Configuration

### 13.1 Manifest Intent Filter

Configure the main activity to receive verified HTTPS links.

Illustrative manifest configuration:

```xml
<intent-filter android:autoVerify=“true”>
    <action android:name=“android.intent.action.VIEW” />

    <category android:name=“android.intent.category.DEFAULT” />
    <category android:name=“android.intent.category.BROWSABLE” />

    <data
        android:scheme=“https”
        android:host=“medorbits.in”
        android:pathPrefix=“/app” />
</intent-filter>
```

Add a separate filter for `www.medorbits.in` if that hostname is also intended to open the application.

Do not add an unrestricted wildcard hostname.

### 13.2 Android Asset Links

Location:

```text
mobile/www/.well-known/assetlinks.json
```

Illustrative content:

```json
[
  {
    “relation”: [
      “delegate_permission/common.handle_all_urls”
    ],
    “target”: {
      “namespace”: “android_app”,
      “package_name”: “com.medorbits.global”,
      “sha256_cert_fingerprints”: [
        “REPLACE_WITH_REAL_SIGNING_CERTIFICATE_SHA256”
      ]
    }
  }
]
```

Requirements:

- Replace the fingerprint with the real signing certificate fingerprint.
- Include the production signing certificate.
- Include the Play App Signing certificate when applicable.
- Use the correct package name.
- Serve the file from the exact `.well-known` URL.
- Verify the response over HTTPS.

Never publish placeholder fingerprints.

## 14. iOS Configuration

### 14.1 Associated Domains

Enable the Associated Domains capability in the iOS application target.

Add:

```text
applinks:medorbits.in
applinks:www.medorbits.in
```

The associated domains must match the hostnames configured in the Apple association file.

### 14.2 Apple App Site Association

Location:

```text
mobile/www/.well-known/apple-app-site-association
```

Illustrative content:

```json
{
  “applinks”: {
    “details”: [
      {
        “appIDs”: [
          “TEAM_ID.com.medorbits.global”
        ],
        “components”: [
          {
            “/“: “/app/*”,
            “comment”: “MedOrbits application routes”
          }
        ]
      }
    ]
  }
}
```

Replace `TEAM_ID` with the actual Apple Developer Team ID.

Requirements:

- Use the exact bundle identifier.
- Serve the file over HTTPS.
- Do not add a `.json` extension.
- Avoid redirects.
- Verify the file is publicly accessible.
- Confirm the application entitlement matches the domain.

## 15. Custom URL Scheme Configuration

If a custom scheme is required, register it in the native platform configuration.

Example:

```text
medorbits://app/admissions
```

Security requirements:

- Never trust the custom scheme’s caller.
- Validate all incoming parameters.
- Do not treat the scheme as proof of application identity.
- Do not include secrets in the URL.
- Prefer HTTPS Universal Links and App Links for externally shared content.

## 16. Authentication and Authorization

Deep links do not bypass authentication.

| Destination | Authentication requirement |
|—|—|
| Public course catalogue | Not required |
| Public college details | Not required |
| Public admission guidance | Not required |
| Student dashboard | Required |
| Student application | Required |
| Private documents | Required |
| Counselling records | Required |
| Account profile | Required |
| Administrative screens | Required with appropriate permissions |

The backend must independently verify access to every private resource.

An application ID in a URL is not proof that the user owns that application.

## 17. Deferred Deep Linking

Deferred deep linking refers to preserving a destination when a user opens a link before installing the application.

Potential workflow:

1. User opens a shared link.
2. Application is not installed.
3. Website presents an appropriate installation option.
4. User installs the application.
5. Application opens.
6. Destination is recovered through a supported attribution or deferred-linking mechanism.

This capability requires a separate implementation and privacy review.

Do not assume ordinary Universal Links or Android App Links automatically preserve the original destination through an app installation.

## 18. Fallback Behavior

When the application is unavailable or a route cannot be resolved:

- Open the corresponding public website page when safe.
- Display a clear unavailable-content message for unsupported routes.
- Redirect unauthenticated users to login for protected routes.
- Preserve only validated internal destinations.
- Avoid exposing private resource details.
- Never redirect to arbitrary incoming hostnames.

Recommended fallback pattern:

```text
https://medorbits.in/app/admissions
                |
                ├── App installed
                │      └── Open application
                │
                └── App unavailable
                       └── Open website page
```

## 19. Notification Deep Links

Push and in-app notifications may contain approved internal navigation references.

Example payload:

```json
{
  “type”: “APPLICATION_STATUS”,
  “route”: “/app/applications/APP-123/status”
}
```

Requirements:

- Treat notification payloads as untrusted input.
- Validate the route.
- Authenticate the user.
- Verify resource ownership.
- Avoid embedding private student information.
- Do not expose tokens or permanent document URLs.
- Handle expired and deleted resources gracefully.

## 20. QR Code Integration

QR codes may contain approved public deep links.

Potential uses:

- Course information.
- College profiles.
- Admission guidance.
- Event registration.
- Counselling information.
- Public enquiry forms.

Before opening a scanned URL:

- Display the destination where appropriate.
- Validate the hostname.
- Reject unsafe schemes.
- Apply route validation.
- Require authentication for private resources.

## 21. Analytics and Privacy

Deep-link analytics must be privacy-conscious.

Permitted event examples:

```text
deep_link_received
deep_link_validated
deep_link_rejected
deep_link_navigation_completed
deep_link_fallback_opened
```

Do not include:

- Full personal URLs containing private identifiers.
- Authentication tokens.
- Student names.
- Identity document numbers.
- Private application details.

Use normalized route names and non-sensitive event metadata.

## 22. Testing Requirements

### Unit tests

- URL parsing.
- Hostname validation.
- Scheme validation.
- Path matching.
- Identifier validation.
- Query parameter allowlists.
- Invalid URL rejection.
- Authentication routing.
- Duplicate event handling.

### Android tests

- Verified App Link opens the application.
- Unverified domain does not receive verified status.
- Cold-start navigation works.
- Warm-start navigation works.
- Invalid paths are rejected.
- Website fallback works.

### iOS tests

- Universal Link opens the application.
- Associated Domains entitlement is correct.
- Cold-start navigation works.
- Warm-start navigation works.
- Invalid links are rejected.
- Website fallback works.

### Security tests

- Malicious hostname.
- URL credentials.
- Unexpected ports.
- Encoded traversal attempts.
- Invalid identifiers.
- Unauthorized application IDs.
- Expired sessions.
- Duplicate links.
- Untrusted custom schemes.
- Malicious notification payloads.

## 23. Deployment Checklist

### Domain

- [ ] Production HTTPS enabled.
- [ ] `assetlinks.json` publicly accessible.
- [ ] Apple association file publicly accessible.
- [ ] No unexpected redirects.
- [ ] Correct MIME and response behavior verified.

### Android

- [ ] Application ID verified.
- [ ] Signing certificate fingerprint verified.
- [ ] Intent filters configured.
- [ ] App Links verified on devices.
- [ ] Cold-start tested.
- [ ] Warm-start tested.

### iOS

- [ ] Bundle identifier verified.
- [ ] Team ID verified.
- [ ] Associated Domains enabled.
- [ ] Universal Links entitlement included.
- [ ] Device testing completed.
- [ ] Cold-start and warm-start tested.

### Application

- [ ] URL validator implemented.
- [ ] Route registry implemented.
- [ ] Authentication integration completed.
- [ ] Backend authorization verified.
- [ ] Fallback behavior implemented.
- [ ] Notification routing tested.
- [ ] Security tests passed.

## 24. Implementation Status

| Component | Status |
|—|—|
| Primary domain defined | Defined |
| Application identity | Defined |
| URL conventions | Proposed |
| Deep-link route registry | Pending |
| Deep-link handler | Pending |
| Capacitor App plugin | Requires installation and synchronization |
| Android intent filters | Requires native configuration |
| Android asset links | Requires production certificate |
| iOS associated domains | Requires Apple Team ID |
| Apple association file | Requires deployment |
| Authentication routing | Pending |
| Notification routing | Pending |
| Deferred deep linking | Not implemented |
| Platform testing | Pending |

## 25. Governance

All deep-link changes must:

1. Follow the approved URL structure.
2. Preserve existing public URLs where possible.
3. Validate incoming URLs.
4. Enforce authentication and authorization.
5. Avoid sensitive information in URLs.
6. Update platform association files when required.
7. Include unit and native platform tests.
8. Maintain safe website fallback behavior.
9. Document breaking route changes.
10. Receive security review before production release.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Deep Links and Universal Links Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
