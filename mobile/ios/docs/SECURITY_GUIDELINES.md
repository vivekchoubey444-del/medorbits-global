MedOrbits Global — iOS Security Guidelines

Version: 3.2.2
Platform: iOS 16+
Classification: Internal Security Standards

1. Security Principles

* Apply least-privilege access.
* Protect personal and sensitive information.
* Use secure communication.
* Validate all external input.
* Enforce authorization server-side.
* Minimize stored data.
* Never expose credentials or private keys.

2. Authentication

* Use secure authentication workflows.
* Store access and refresh tokens in Keychain.
* Never store passwords locally.
* Validate sessions with the backend.
* Implement token expiration and refresh.
* Apply login and OTP rate limits.
* Support secure logout.
* Require reauthentication for sensitive operations.

3. Secure Storage

Storage	Permitted use
Keychain	Authentication tokens and secrets
UserDefaults	Non-sensitive preferences
Core Data	Approved local application records
FileManager	Protected application documents
CacheManager	Temporary, non-sensitive cached data

Do not store passwords, private keys or authentication tokens in UserDefaults.

Use appropriate iOS file-protection attributes for sensitive documents.

4. Network Security

* Enforce HTTPS.
* Maintain valid TLS certificate verification.
* Avoid disabling App Transport Security.
* Apply certificate pinning only with a rotation and recovery strategy.
* Validate API responses.
* Apply request timeouts.
* Avoid sending sensitive information in URL query parameters.
* Never log authorization headers.

5. API Security

Every protected backend endpoint must:

* Authenticate the requesting user.
* Verify resource ownership.
* Enforce role-based authorization.
* Validate request payloads.
* Apply rate limiting.
* Return safe error messages.
* Record relevant security events.

Client-side validation does not replace backend validation.

6. File and Document Security

MedOrbits supports document-related workflows.

Security requirements:

* Restrict permitted file types.
* Validate actual file content, not only extensions.
* Apply file-size limits.
* Generate safe filenames.
* Prevent path traversal.
* Use protected temporary storage.
* Remove temporary files after processing.
* Verify upload authorization.
* Scan uploaded files server-side where appropriate.

Do not trust filenames or MIME types supplied by users.

7. Biometric Authentication

Use LocalAuthentication for supported biometric workflows.

* Support appropriate device passcode fallback.
* Never store biometric templates.
* Do not treat local biometric success as backend authentication.
* Protect sensitive actions with appropriate session checks.
* Provide a secure fallback when biometrics are unavailable.

8. Deep-Link Security

* Allow only approved URL schemes and domains.
* Validate URL structure.
* Reject malformed and unexpected parameters.
* Never trust a deep link as proof of authentication.
* Validate sensitive tokens server-side.
* Use short-lived, single-use recovery tokens.
* Prevent unauthorized resource access.

9. Privacy Protection

* Request permissions only when necessary.
* Explain the purpose of each permission.
* Minimize personal data collection.
* Avoid sensitive notification content.
* Review PrivacyInfo.xcprivacy.
* Maintain accurate App Store privacy disclosures.
* Apply appropriate data retention policies.
* Provide account deletion where required.

10. Logging and Monitoring

Use centralized AppLogger.

Never log:

* Passwords.
* OTP values.
* Access or refresh tokens.
* Private API keys.
* Full payment credentials.
* Sensitive personal documents.
* Unnecessary personal identifiers.

Security logs should be controlled, access-restricted and appropriately retained.

11. Dependency Security

* Use trusted dependency sources.
* Commit dependency lockfiles.
* Review third-party SDK permissions.
* Monitor security advisories.
* Remove unused packages.
* Review Swift Package Manager dependencies.
* Run npm audit for JavaScript dependencies.
* Review dependency updates before merging.

12. Build and Release Security

* Keep secrets outside source control.
* Protect signing certificates.
* Restrict access to provisioning profiles.
* Separate development, staging and production.
* Disable development-only functionality in production.
* Verify production endpoints.
* Review entitlements before release.
* Protect CI/CD credentials.
* Review release artifacts before distribution.

13. Incident Response

For suspected security incidents:

1. Record the incident.
2. Determine affected accounts and systems.
3. Revoke compromised credentials.
4. Disable affected integrations if necessary.
5. Investigate relevant security logs.
6. Notify affected users where required.
7. Apply and verify remediation.
8. Document lessons learned.

14. Security Review Checklist

* [ ]	Keychain storage implemented.
* [ ]	Backend session validation enabled.
* [ ]	HTTPS enforced.
* [ ]	TLS verification enabled.
* [ ]	API authorization verified.
* [ ]	File uploads validated.
* [ ]	Deep links validated.
* [ ]	Sensitive logging removed.
* [ ]	Privacy manifest reviewed.
* [ ]	Dependencies audited.
* [ ]	Signing credentials protected.
* [ ]	Production configuration reviewed.
* [ ]	Incident response process documented.

⸻

MedOrbits Global — Security Guidelines
Version 3.2.2