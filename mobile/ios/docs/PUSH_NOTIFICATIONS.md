MedOrbits Global — Push Notifications

Version: 3.2.2
Platform: iOS 16+
Integration: Apple Push Notification Service (APNs)
Optional Provider: Firebase Cloud Messaging (FCM)

1. Overview

Push notifications allow MedOrbits to deliver important updates relating to:

* Admission announcements.
* Application status changes.
* Document verification.
* Counselling notifications.
* Scholarship updates.
* Career and job opportunities.
* Account security alerts.

2. Architecture

MedOrbits Backend
       |
       v
Notification Service
       |
       v
APNs / FCM
       |
       v
Apple Device
       |
       v
MedOrbits AppDelegate
       |
       v
Notification Handler
       |
       v
AppRouter / Destination

3. Apple Developer Configuration

1. Open Apple Developer Account.
2. Select the MedOrbits App ID.
3. Enable Push Notifications.
4. Configure the APNs authentication key.
5. Register the key with your notification provider.
6. Enable the Push Notifications capability in Xcode.
7. Verify signing and provisioning profiles.

Never commit APNs private keys.

4. Xcode Configuration

Enable the following capability:

Signing & Capabilities
└── Push Notifications

For background notification processing, enable:

Background Modes
└── Remote notifications

Only enable background processing when the application actually requires it.

5. Permission Handling

Request notification permission contextually, not automatically at application launch.

Example:

import UserNotifications
func requestNotificationPermission() async throws -> Bool {
    let center = UNUserNotificationCenter.current()
    return try await center.requestAuthorization(
        options: [.alert, .badge, .sound]
    )
}

6. APNs Registration

The existing AppDelegate.swift should register for remote notifications after permission is granted.

import UIKit
func registerForPushNotifications() {
    DispatchQueue.main.async {
        UIApplication.shared.registerForRemoteNotifications()
    }
}

The application delegate should handle both successful registration and registration failures.

Capacitor notification events should be forwarded using the existing notification integration.

7. Device Token Management

After APNs registration:

1. Receive the device token.
2. Convert it into a hexadecimal string.
3. Send it securely to the MedOrbits backend.
4. Associate it with the authenticated user and device.
5. Update the token when it changes.
6. Remove the association during logout or device deregistration.

Never expose device tokens in public logs.

8. Firebase Cloud Messaging (Optional)

If FCM is used:

* Add the Firebase Messaging SDK through SPM.
* Add the generated GoogleService-Info.plist.
* Configure Firebase during application startup.
* Configure APNs credentials in Firebase Console.
* Implement FCM token registration.
* Keep Firebase and APNs token handling consistent.

Do not enable Firebase solely because a configuration template exists.

9. Notification Payload

Example payload:

{
  “aps”: {
    “alert”: {
      “title”: “Application Update”,
      “body”: “Your admission application status has changed.”
    },
    “sound”: “default”,
    “badge”: 1
  },
  “notification_type”: “application_status”,
  “reference_id”: “APPLICATION_REFERENCE”
}

Never include passwords, authentication tokens or sensitive medical information in notification payloads.

10. Notification Categories

Category	Example
Admissions	Counselling updates
Applications	Status changes
Documents	Verification results
Scholarships	Application deadlines
Careers	Job opportunity alerts
Security	Account activity alerts

11. Deep-Link Integration

Notifications may contain safe routing metadata.

Example:

{
  “notification_type”: “application_status”,
  “reference_id”: “APPLICATION_REFERENCE”,
  “route”: “/applications”
}

Validate the destination and user authorization before displaying protected information.

12. Backend Requirements

The backend notification service should support:

* Device-token registration.
* Token updates and removal.
* User-to-device association.
* Notification scheduling.
* Delivery failure handling.
* Retry policies.
* Notification preferences.
* User logout cleanup.
* Delivery auditing.

13. Testing

Test the following:

* Permission granted.
* Permission denied.
* APNs registration success.
* APNs registration failure.
* Foreground notifications.
* Background notifications.
* Notification tap navigation.
* Invalid or expired sessions.
* Multiple registered devices.
* Token updates.
* Logout and token removal.

Use a physical iOS device for APNs testing.

14. Security and Privacy

* Never commit APNs private keys.
* Authenticate device registration requests.
* Validate notification ownership.
* Avoid sensitive notification content.
* Respect notification preferences.
* Avoid duplicate registrations.
* Remove stale device tokens.
* Do not treat notification delivery as proof of application state.

15. Release Checklist

* [ ]	Push Notifications capability enabled.
* [ ]	APNs authentication configured.
* [ ]	Provisioning profile updated.
* [ ]	Notification permission flow implemented.
* [ ]	Device-token registration implemented.
* [ ]	Backend notification service configured.
* [ ]	Firebase integration verified, if applicable.
* [ ]	Deep-link handling tested.
* [ ]	Privacy requirements reviewed.
* [ ]	Physical-device testing completed.

⸻

MedOrbits Global — Push Notification Documentation