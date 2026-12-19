MedOrbits Global — App Store Submission Guide

Version: 3.2.2
Platform: iOS
Distribution: Apple App Store

1. Prerequisites

* Active Apple Developer Program membership.
* App Store Connect access.
* Registered MedOrbits App ID.
* Valid bundle identifier: com.medorbits.app.
* Production signing configuration.
* Production API endpoint.
* Final app icon and screenshots.

2. App Configuration

Setting	Value
App name	MedOrbits
Bundle ID	com.medorbits.app
Version	3.2.2
Build number	Increment for every upload
Deployment target	iOS 16.0
Configuration	Release
Distribution	App Store

3. Signing and Provisioning

1. Open the Xcode project.
2. Select the MedOrbits application target.
3. Configure the Apple Developer Team.
4. Enable automatic signing or configure manual provisioning.
5. Verify the production bundle identifier.
6. Confirm required capabilities and entitlements.
7. Verify the distribution certificate and provisioning profile.

Never commit private signing credentials.

4. Production Readiness

* Configure production API endpoints.
* Remove development credentials and test data.
* Verify authentication and session handling.
* Validate document uploads and downloads.
* Verify payment integration, if enabled.
* Test deep links and Universal Links.
* Test push notifications, if enabled.
* Review permissions and privacy descriptions.
* Validate offline and error-handling behavior.

5. Privacy and Compliance

Review:

* SupportingFiles/PrivacyInfo.xcprivacy
* App Store privacy disclosures.
* Privacy Policy URL.
* Data collection and retention.
* Third-party SDK privacy manifests.
* Required-reason API declarations.
* Tracking and advertising declarations.
* Account deletion functionality, if accounts can be created.
* Permission usage and purpose strings.

Ensure all privacy declarations reflect actual application behavior.

6. App Store Connect Metadata

Prepare:

* App name and subtitle.
* Promotional text.
* App description.
* Keywords.
* Support URL.
* Privacy Policy URL.
* Marketing URL (optional).
* App category.
* Age rating questionnaire.
* Copyright information.
* App screenshots for required device sizes.
* App preview videos (optional).

7. Build and Archive

From the repository root:

./mobile/ios/scripts/validate-ios.sh
CONFIGURATION=Release \
./mobile/ios/scripts/build-ios.sh
./mobile/ios/scripts/archive-ios.sh

Export the IPA:

EXPORT_OPTIONS_PLIST=“$PWD/mobile/ios/app/SupportingFiles/ExportOptions.plist” \
./mobile/ios/scripts/archive-ios.sh

Ensure the export options specify App Store Connect distribution and the correct Apple Developer Team.

8. Upload to App Store Connect

Upload using either:

* Xcode Organizer.
* Apple Transporter.
* Fastlane upload lane.

After upload:

1. Wait for processing.
2. Review build processing errors.
3. Select the build in App Store Connect.
4. Complete export compliance questions.
5. Complete app privacy information.
6. Attach the build to the app version.

9. Testing

Use TestFlight before public release.

Verify:

* Installation and launch.
* Registration and login.
* OTP verification.
* Password recovery.
* Admissions and course browsing.
* Application workflows.
* Document management.
* Notifications.
* Payment workflows, if enabled.
* Accessibility and Dynamic Type.
* Supported iOS versions.
* Network failure and recovery.

10. App Review Submission

Before submitting:

* Complete all mandatory metadata.
* Provide a working demo account if authentication is required.
* Include review instructions for restricted features.
* Ensure backend services are operational.
* Provide accurate contact information.
* Resolve all outstanding compliance issues.

Submit the build for Apple review.

11. Release Monitoring

After approval:

* Monitor App Store availability.
* Review crash reports.
* Monitor API errors and backend performance.
* Track user feedback.
* Verify production analytics.
* Maintain an incident response process.
* Prepare corrective releases when necessary.

12. Final Submission Checklist

* [ ]	Production bundle identifier verified.
* [ ]	Version and build number updated.
* [ ]	Release configuration verified.
* [ ]	Signing and provisioning valid.
* [ ]	Privacy manifest reviewed.
* [ ]	Privacy disclosures completed.
* [ ]	Screenshots and metadata prepared.
* [ ]	TestFlight testing completed.
* [ ]	App Review information completed.
* [ ]	Export compliance answered.
* [ ]	Production backend operational.
* [ ]	Final build submitted.

⸻

MedOrbits Global
Medical Education · Admissions · Student Services · Career Guidance