# MEDORBITS GLOBAL
# iOS APPLICATION PRIVACY REVIEW

**Document ID:** MO-IOS-PRIVACY-001  
**Application:** MedOrbits Global  
**Version:** 3.2.2  
**Platform:** Apple iOS  
**Review Type:** Mobile Application Privacy and Data Protection  
**Document Classification:** Internal — Privacy and Security  
**Status:** Pending Technical and Legal Verification  
**Website:** https://medorbits.in

—

## 1. Purpose

This document defines the privacy review requirements for the MedOrbits Global iOS application.

The review evaluates how the application collects, processes, stores, transmits, accesses, and deletes user information.

The objective is to ensure that personal information is handled transparently, securely, and only for legitimate application purposes.

The review covers:

- Student registration and authentication.
- Medical education and admission applications.
- Student profiles.
- Academic information.
- Identity and educational documents.
- Counselling and admission assistance.
- Payments and financial transactions.
- Notifications.
- Career and recruitment services.
- Analytics and diagnostics.
- Third-party SDKs.
- Native iOS permissions.
- Data retention and deletion.
- Apple App Store privacy disclosures.

This document is a review framework. It does not establish that the application is compliant until the required technical, operational, and legal checks have been completed.

## 2. Scope

### 2.1 Application components

| Component | Privacy review |
|—|—|
| iOS native application | Required |
| Capacitor bridge | Required |
| Mobile web frontend | Required |
| Backend APIs | Required |
| Authentication services | Required |
| Database | Required |
| Document storage | Required |
| Payment integrations | Required |
| Analytics integrations | Required |
| Push notifications | Required |
| Third-party SDKs | Required |

### 2.2 Data processing boundaries

The review covers data processing performed by:

1. The iOS application.
2. MedOrbits backend services.
3. Connected third-party service providers.
4. Payment processors.
5. Notification providers.
6. Hosting and infrastructure providers.

All data processors must be documented before production release.

## 3. Data Classification

MedOrbits should classify information according to its sensitivity and business purpose.

| Classification | Examples | Protection |
|—|—|—|
| Public | Published courses, college information | Integrity controls |
| Internal | Operational configuration | Access controls |
| Personal | Name, email, phone | Restricted access |
| Confidential | Academic records, applications | Strong access controls |
| Highly sensitive | Identity documents, financial records, health-related records | Enhanced protection |

Information should not be classified as public merely because it is displayed in a user interface.

## 4. Personal Information Inventory

The following inventory identifies information that the application may process.

Actual collection must be verified against implemented forms, API requests, databases, logs, and third-party integrations.

### 4.1 Identity information

Potential information:

- Full name.
- Date of birth.
- Email address.
- Mobile number.
- Residential address.
- Country and nationality.
- Profile photograph.
- Account identifiers.

Purpose:

- Account creation.
- Identity verification.
- Admission assistance.
- Student communication.
- Account management.

### 4.2 Academic information

Potential information:

- Educational qualifications.
- Class 10 and Class 12 results.
- Board examination details.
- Entrance examination information.
- NEET application details.
- NEET score and rank.
- Course preferences.
- College preferences.
- Counselling details.
- Academic history.

Purpose:

- Admission eligibility assessment.
- Counselling assistance.
- Course recommendations.
- Application management.

### 4.3 Document information

Potential documents:

- Identity proof.
- Academic certificates.
- Mark sheets.
- Entrance examination scorecards.
- Transfer certificates.
- Migration certificates.
- Domicile certificates.
- Category certificates.
- Passport documents.
- Admission-related documents.

Requirements:

- Document access must be restricted.
- Uploads must use authenticated endpoints.
- Downloads must be authorized.
- Public document URLs must not be exposed.
- Temporary files must have defined retention periods.
- Document access must be auditable.

### 4.4 Financial information

Potential information:

- Transaction references.
- Payment status.
- Invoice details.
- Refund status.
- Subscription information.

Payment card numbers, CVV values, and banking credentials should be handled by authorized payment providers rather than stored directly by the MedOrbits application.

### 4.5 Technical information

Potential information:

- Device model.
- iOS version.
- Application version.
- Crash reports.
- Diagnostic information.
- Network request metadata.
- Application usage events.
- Push notification tokens.

Collection should be limited to operational requirements and disclosed appropriately.

## 5. Health-Related Information

MedOrbits operates in the medical education domain.

The application must distinguish between:

- Medical education information.
- Student academic information.
- Clinical or patient information.
- Personal health information.

These categories are not interchangeable.

If the application processes patient records, medical reports, prescriptions, diagnostic information, or other personal health data, enhanced privacy and security controls are required.

### Requirements

- Do not collect health information without a defined purpose.
- Obtain appropriate consent or establish another lawful basis where required.
- Restrict access to authorized personnel.
- Encrypt information in transit and at rest.
- Avoid placing health information in analytics events.
- Avoid including health information in crash reports.
- Define specific retention and deletion rules.
- Review any external health-data processor.

**Current status:** Actual health-data collection has not been verified.

## 6. Authentication and Account Security

Authentication must be enforced by the backend.

### Requirements

- Use HTTPS for all production authentication requests.
- Never embed administrative credentials in the application.
- Never store passwords in plaintext.
- Use secure password hashing on the backend.
- Apply appropriate session expiration.
- Implement logout and session invalidation.
- Protect password reset workflows.
- Apply rate limits to authentication endpoints.
- Prevent unauthorized account access.
- Use secure native storage for authentication tokens where appropriate.

### iOS storage requirements

Avoid storing authentication secrets in:

- Ordinary UserDefaults.
- Unencrypted local files.
- Web localStorage.
- Application logs.
- Analytics events.

Use the iOS Keychain through an appropriately reviewed native implementation when secure token storage is required.

## 7. Document Upload and Download Privacy

Document handling is a high-priority privacy area.

### Upload requirements

- Authenticate every upload request.
- Validate file extensions and actual file content.
- Apply file-size limits.
- Reject executable and unexpected file types.
- Scan uploaded files where appropriate.
- Generate server-side storage identifiers.
- Prevent filename-based path traversal.
- Avoid exposing storage paths.

### Download requirements

- Verify user authorization for every document.
- Use short-lived access mechanisms where appropriate.
- Prevent cross-user document access.
- Avoid public bucket access.
- Record sensitive access events.
- Remove temporary downloaded files according to retention requirements.

### Local storage

Sensitive documents must not be stored indefinitely in application caches.

If temporary local storage is necessary:

- Use protected application storage.
- Apply appropriate iOS file protection.
- Avoid unnecessary backup inclusion.
- Delete temporary files after the defined workflow.
- Avoid saving sensitive documents to shared photo libraries without explicit user action.

## 8. iOS Permissions Review

The application must request permissions only when the corresponding feature requires them.

| Permission | Possible purpose | Review requirement |
|—|—|—|
| Camera | Document capture | Request when needed |
| Photo Library | Selecting documents or images | Prefer limited access or document picker |
| Microphone | Audio communication, if implemented | Do not request otherwise |
| Location | Location-based services, if implemented | Explain purpose |
| Notifications | Admission and application updates | Request appropriate authorization |
| Contacts | Contact-related features, if implemented | Avoid unless essential |
| Face ID | Optional local authentication | Explain usage and provide fallback |

### Permission principles

1. Do not request all permissions at startup.
2. Explain why a permission is required.
3. Request access in the context of the relevant feature.
4. Handle denied permissions gracefully.
5. Provide alternative workflows where practical.
6. Never treat permission denial as authorization to access another data source.

### Permission audit

Before release, inspect:

- `Info.plist`.
- Entitlements.
- Capacitor plugins.
- Native Swift files.
- Third-party SDK manifests.

Remove unused permission descriptions and capabilities.

## 9. Data Transmission

All production application traffic must use HTTPS.

### Requirements

- Use valid TLS certificates.
- Avoid cleartext production traffic.
- Validate server certificates.
- Do not disable certificate validation.
- Avoid sending personal information through URL query parameters.
- Restrict sensitive information in HTTP headers.
- Avoid sending confidential data to analytics providers.
- Use appropriate request authentication.
- Protect document upload and download endpoints.

### API security

The backend must enforce:

- Authentication.
- Authorization.
- Input validation.
- Rate limiting.
- Request size limits.
- Access logging.
- Secure error responses.

Frontend validation alone is insufficient.

## 10. Local Data Storage

The application must document every category of locally stored data.

| Storage | Permitted use | Restriction |
|—|—|—|
| Keychain | Authentication secrets | Controlled access |
| UserDefaults | Non-sensitive preferences | No passwords or tokens |
| Application container | Temporary application files | Defined retention |
| Web storage | Non-sensitive UI preferences | No sensitive credentials |
| Cache directory | Re-creatable temporary content | Automatic cleanup policy |

### Requirements

- Minimize local persistence.
- Protect sensitive files.
- Clear authentication data on logout.
- Prevent accidental document exposure.
- Review iCloud backup behavior.
- Avoid unnecessary caching of personal records.

## 11. Analytics and Diagnostics

Analytics must be reviewed before activation.

### Allowed examples, subject to disclosure

- Application launch.
- Feature availability.
- Non-sensitive navigation events.
- Performance metrics.
- Application crash information.

### Prohibited analytics payloads

Do not include:

- Passwords.
- Access tokens.
- Identity document numbers.
- Student document contents.
- Medical reports.
- Financial credentials.
- Full application forms.
- Private contact information.

### Analytics configuration

Analytics should:

- Be documented.
- Use data minimization.
- Respect applicable consent requirements.
- Have defined retention periods.
- Support appropriate user choices.
- Avoid unnecessary cross-app tracking.

If tracking under Apple’s App Tracking Transparency rules is performed, implement the applicable permission workflow.

Do not request tracking authorization merely because analytics are installed.

## 12. Third-Party SDK Inventory

Every third-party SDK must be documented.

| SDK category | Review requirements |
|—|—|
| Capacitor | Native bridge permissions |
| Authentication | Data access and token handling |
| Payment | Financial data processing |
| Analytics | Event collection and tracking |
| Crash reporting | Diagnostic data collection |
| Push notifications | Device token handling |
| File processing | Document access |
| Advertising | Tracking and consent |

For every SDK, record:

- Provider name.
- SDK name.
- SDK version.
- Business purpose.
- Data collected.
- Data transmitted.
- Processing location.
- Retention policy.
- Privacy policy URL.
- Data sharing arrangements.

Do not mark an SDK as privacy-reviewed until its actual implementation and disclosures have been inspected.

## 13. Push Notification Privacy

Push notifications may contain information about admissions, applications, and student services.

### Requirements

- Obtain notification authorization where required.
- Protect device registration tokens.
- Associate tokens with authenticated accounts.
- Remove invalid or revoked tokens.
- Support notification preferences.
- Avoid confidential information in notification previews.
- Avoid placing identity numbers or sensitive application details in push payloads.

Prefer generic messages such as:

“Your admission application has an update.”

Avoid including sensitive student records in notification content.

## 14. Data Retention

Every data category must have a documented retention period.

| Data category | Retention requirement |
|—|—|
| Account information | Defined account lifecycle |
| Academic information | Defined admission and service requirements |
| Application records | Applicable legal and operational requirements |
| Uploaded documents | Defined purpose and retention period |
| Authentication sessions | Defined expiration |
| Device tokens | Until invalidated or no longer needed |
| Analytics events | Documented retention period |
| Crash reports | Documented retention period |
| Payment records | Applicable financial and legal requirements |

Retention periods must be based on actual legal, contractual, and operational requirements.

Do not retain information indefinitely by default.

## 15. Account Deletion and Data Erasure

The application should provide an accessible account deletion workflow where required.

### Required behavior

- Authenticate the deletion request.
- Clearly explain its consequences.
- Delete or anonymize eligible account information.
- Revoke active sessions.
- Remove associated device registrations.
- Remove unnecessary uploaded files.
- Handle third-party processor deletion requests where applicable.
- Maintain only records that must legally be retained.
- Explain any exceptions to deletion.

### Deletion verification

Maintain an auditable record of the deletion operation without retaining unnecessary personal information.

Account deactivation must not be represented as complete data deletion unless the relevant data has actually been deleted or anonymized.

## 16. Privacy Policy

The application must provide a publicly accessible privacy policy.

Recommended sections:

1. Organization identity.
2. Information collected.
3. Purpose of collection.
4. Processing and lawful basis, where applicable.
5. Data sharing.
6. Third-party service providers.
7. Data storage and security.
8. Data retention.
9. User rights.
10. Account deletion.
11. Children’s privacy.
12. International transfers.
13. Contact information.
14. Policy updates.

The policy must accurately describe implemented application behavior.

Do not publish hypothetical capabilities as existing data practices.

## 17. Apple App Store Privacy Requirements

Before App Store submission, review the current Apple requirements for:

- App Privacy Details.
- Privacy policy URL.
- Required reason API declarations.
- Privacy manifests.
- Third-party SDK signatures.
- Tracking and ATT requirements.
- Permission usage descriptions.
- Account deletion functionality.
- Export compliance disclosures, where applicable.

### App Privacy Details

The App Store Connect privacy declarations must reflect actual application and third-party data collection.

Evaluate relevant categories such as:

- Contact information.
- Identifiers.
- User content.
- Financial information.
- Location.
- Usage data.
- Diagnostics.
- Health and fitness information, if applicable.

For each category, determine:

- Whether it is collected.
- Whether it is linked to the user.
- Whether it is used for tracking.
- Whether it is shared with third parties.

Do not select privacy declarations based solely on this template.

### Apple documentation

- App Privacy Details: https://developer.apple.com/app-store/app-privacy-details/
- Privacy manifests: https://developer.apple.com/documentation/bundleresources/privacy_manifest_files
- App Tracking Transparency: https://developer.apple.com/documentation/apptrackingtransparency
- App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/

## 18. India Privacy and Regulatory Review

Because MedOrbits operates in the Indian market, its data processing practices should be reviewed against applicable Indian privacy and data protection requirements.

Review relevant provisions of:

- Digital Personal Data Protection Act, 2023.
- Applicable rules and commencement notifications.
- Information Technology Act, 2000, where applicable.
- Applicable contractual and sector-specific obligations.

### Review areas

- Notice and transparency.
- Appropriate consent or other lawful processing basis.
- Purpose limitation.
- Data minimization.
- Reasonable security safeguards.
- Retention and erasure.
- Grievance handling.
- Data principal rights.
- Children’s personal data requirements, where applicable.
- Processor and vendor responsibilities.
- Cross-border data processing requirements.

The applicable legal position must be verified as of the release date.

Do not assume that collecting information for educational admission purposes automatically authorizes every secondary use.

## 19. Children’s Privacy

The application must establish whether it is directed to or permits use by individuals under 18.

Where children may use the application, assess applicable legal requirements, including parental consent and restrictions on processing children’s personal data.

### Requirements

- Establish an appropriate age-handling process.
- Provide transparent privacy notices.
- Implement required parental authorization.
- Avoid unnecessary profiling.
- Restrict targeted advertising where prohibited.
- Review document collection practices.

Do not collect age or parental information without a defined requirement.

## 20. Privacy Incident Management

A privacy incident may include:

- Unauthorized account access.
- Exposure of student documents.
- Database disclosure.
- Lost authentication credentials.
- Unauthorized data sharing.
- Improper access by staff.
- Third-party security incidents.

### Response procedure

1. Detect and document the incident.
2. Restrict unauthorized access.
3. Preserve relevant evidence.
4. Identify affected data categories.
5. Assess potential impact.
6. Notify responsible security and privacy personnel.
7. Determine legally required notifications.
8. Inform affected individuals where required.
9. Correct the underlying weakness.
10. Record remediation and lessons learned.

Incident notification deadlines must follow applicable law and contractual obligations.

## 21. Privacy Review Checklist

### Data collection

- [ ] Data inventory completed.
- [ ] Every collection point documented.
- [ ] Collection purposes defined.
- [ ] Unnecessary fields removed.
- [ ] Privacy notices reviewed.

### Authentication

- [ ] Secure authentication implemented.
- [ ] Sessions protected.
- [ ] Tokens stored securely.
- [ ] Logout invalidates sessions.
- [ ] Password reset verified.

### Documents

- [ ] Upload authorization verified.
- [ ] File validation implemented.
- [ ] Private storage enforced.
- [ ] Download authorization verified.
- [ ] Retention and deletion defined.

### Native iOS

- [ ] `Info.plist` permissions reviewed.
- [ ] Entitlements reviewed.
- [ ] Capacitor plugins reviewed.
- [ ] Unused permissions removed.
- [ ] Local storage reviewed.

### Third parties

- [ ] SDK inventory completed.
- [ ] Privacy policies reviewed.
- [ ] Data sharing documented.
- [ ] Analytics payloads inspected.
- [ ] Processor arrangements reviewed.

### Apple submission

- [ ] Privacy policy URL available.
- [ ] App Privacy Details completed.
- [ ] Privacy manifests reviewed.
- [ ] Required reason APIs reviewed.
- [ ] ATT requirements assessed.
- [ ] Account deletion reviewed.

### Governance

- [ ] Retention policy approved.
- [ ] Deletion workflow verified.
- [ ] Incident response procedure established.
- [ ] India privacy review completed.
- [ ] Legal approval obtained.

## 22. Risk Register

| ID | Risk | Severity | Required action |
|—|—|—|—|
| PRIV-001 | Unauthorized student document access | Critical | Enforce object-level authorization |
| PRIV-002 | Authentication token exposure | Critical | Use secure token storage |
| PRIV-003 | Sensitive information in logs | High | Implement log redaction |
| PRIV-004 | Excessive data collection | High | Apply data minimization |
| PRIV-005 | Inaccurate App Privacy disclosures | High | Audit actual SDK behavior |
| PRIV-006 | Unrestricted document retention | High | Define retention and deletion |
| PRIV-007 | Sensitive push notifications | Medium | Use privacy-safe payloads |
| PRIV-008 | Excessive native permissions | Medium | Apply permission minimization |
| PRIV-009 | Incomplete account deletion | High | Verify end-to-end deletion |
| PRIV-010 | Unreviewed third-party SDKs | High | Maintain SDK inventory |

Severity ratings are preliminary assessments and must be confirmed through a technical risk assessment.

## 23. Review Evidence

The following evidence should be retained for the final privacy review:

```text
mobile/ios/
│
├── docs/
│   ├── PRIVACY_REVIEW.md
│   └── privacy/
│       ├── DATA_INVENTORY.md
│       ├── SDK_INVENTORY.md
│       ├── DATA_RETENTION.md
│       ├── DATA_DELETION.md
│       ├── PERMISSIONS_REVIEW.md
│       ├── PRIVACY_INCIDENTS.md
│       └── APP_STORE_PRIVACY.md
│
└── app/
    ├── AppDelegate.swift
    ├── Info.plist
    └── PrivacyInfo.xcprivacy
```

This is a recommended documentation structure. Create the supporting files as the corresponding reviews are completed.

Evidence should not contain real student documents, passwords, access tokens, or other unnecessary personal information.

## 24. Review Approval

The following approvals are required before production release.

| Reviewer | Responsibility | Status |
|—|—|—|
| Mobile Engineering | iOS implementation review | Pending |
| Backend Engineering | API and storage review | Pending |
| Security | Security controls assessment | Pending |
| Privacy Officer / Responsible Reviewer | Privacy review | Pending |
| Legal Reviewer | Applicable legal requirements | Pending |
| Product Owner | Final release authorization | Pending |

### Final review decision

**Current decision:** NOT YET APPROVED

This status reflects that the document is a review framework and that implementation evidence and formal approvals have not been supplied.

Production approval must be granted only after the relevant controls have been tested and documented.

—

## 25. Document Control

| Field | Value |
|—|—|
| Document ID | MO-IOS-PRIVACY-001 |
| Version | 1.0.0 |
| Application version | 3.2.2 |
| Owner | MedOrbits Global |
| Classification | Internal |
| Review frequency | Before major releases and after material privacy changes |
| Next review | Before App Store submission |
| Status | Pending verification |

**MedOrbits Global**

Medical Education · Admissions · Student Services · Career Guidance · Recruitment Services

Website: https://medorbits.in
