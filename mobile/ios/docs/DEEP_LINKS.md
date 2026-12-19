MedOrbits Global — Deep Links & Universal Links

Version: 3.2.2
Platform: iOS 16+
Custom Scheme: medorbits://
Website Domain: https://medorbits.in

1. Overview

MedOrbits supports:

* Custom URL schemes.
* Apple Universal Links.
* Authentication navigation.
* Admissions and course navigation.
* Application and document navigation.
* External website routing.

2. URL Structure

Custom scheme

medorbits://login
medorbits://register
medorbits://home
medorbits://admissions
medorbits://courses
medorbits://applications
medorbits://profile
medorbits://settings

Universal Links

https://medorbits.in/login
https://medorbits.in/register
https://medorbits.in/admissions
https://medorbits.in/courses
https://medorbits.in/applications
https://medorbits.in/profile

Use only routes supported by AppRoute.

3. Required iOS Configuration

Configure the custom URL scheme in Info.plist:

<key>CFBundleURLTypes</key>
<array>
    <dict>
        <key>CFBundleURLSchemes</key>
        <array>
            <string>medorbits</string>
        </array>
    </dict>
</array>

Configure Associated Domains entitlement:

applinks:medorbits.in
applinks:www.medorbits.in

4. Apple App Site Association

Host the following file at:

https://medorbits.in/.well-known/apple-app-site-association

Example:

{
  “applinks”: {
    “apps”: [],
    “details”: [
      {
        “appIDs”: [
          “YOUR_TEAM_ID.com.medorbits.app”
        ],
        “components”: [
          {
            “/“: “/*”,
            “comment”: “MedOrbits Universal Links”
          }
        ]
      }
    ]
  }
}

Replace YOUR_TEAM_ID with the actual Apple Developer Team ID.

The file must be served over HTTPS without a redirect and with a valid JSON content type.

5. Application Components

Component	Responsibility
AppRoute	Route definitions
AppRouter	Navigation state
DeepLinkHandler	URL validation and handling
NavigationCoordinator	Navigation coordination
AppDelegate	Capacitor lifecycle forwarding

6. URL Handling Flow

Incoming URL
     |
     v
AppDelegate / Capacitor
     |
     v
DeepLinkHandler
     |
     v
Validate Scheme and Domain
     |
     v
AppRoute.from(url:)
     |
     v
AppRouter
     |
     v
Destination View

Unknown or invalid routes should be rejected safely.

7. Authentication Deep Links

Supported authentication routes may include:

medorbits://login
medorbits://register
medorbits://forgot-password
medorbits://reset-password?token=TOKEN
medorbits://verify-otp?destination=EMAIL

Security requirements:

* Validate reset tokens on the backend.
* Enforce token expiration and single use.
* Never log authentication tokens.
* Avoid placing sensitive credentials in URLs.
* Do not treat a deep link as proof of authentication.
* Require server-side authorization.

Prefer short-lived, single-use tokens for sensitive workflows.

8. Testing

Test custom schemes:

xcrun simctl openurl booted “medorbits://login”

Test Universal Links:

xcrun simctl openurl booted “https://medorbits.in/admissions”

Verify:

* Application opens correctly.
* Correct destination is displayed.
* Invalid URLs are rejected.
* Authentication state is respected.
* Cold-start and warm-start behavior works.
* Website fallback works when the application is unavailable.

9. Troubleshooting

Issue	Check
App does not open	URL scheme registration
Universal Link opens Safari	Associated Domains entitlement and AASA
Incorrect destination	AppRoute mapping
Duplicate navigation	Multiple URL handlers
Authentication fails	Token expiry and backend validation
Link works only after reinstall	AASA caching and entitlement configuration

10. Release Checklist

* [ ]	Custom scheme registered.
* [ ]	Associated Domains entitlement configured.
* [ ]	AASA file published.
* [ ]	Team ID and bundle ID verified.
* [ ]	All supported routes mapped.
* [ ]	Invalid URLs rejected.
* [ ]	Authentication links secured.
* [ ]	Simulator testing completed.
* [ ]	Physical-device testing completed.
* [ ]	Website fallback verified.

⸻

MedOrbits Global — Deep Linking Documentation