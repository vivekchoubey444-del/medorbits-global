# MedOrbits Global — Mobile Data Storage Architecture

**Document ID:** MO-MOBILE-ARCH-002  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Architecture:** Secure, Backend-Centric Data Storage  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Status:** Architecture specification

—

## 1. Purpose

This document defines how the MedOrbits Global mobile application stores, retrieves, caches, protects and deletes application data.

The storage architecture covers:

- Authentication credentials.
- Student profiles.
- Academic information.
- Admission enquiries and applications.
- Uploaded documents.
- Course and college information.
- Counselling records.
- Career and internship information.
- Notifications.
- Application preferences.
- Temporary form data.
- Diagnostic and operational information.

The primary objective is to minimize sensitive data stored on the device while keeping the application reliable and responsive.

## 2. Storage Principles

1. The backend is the authoritative source for business records.
2. Store only the minimum data required on the device.
3. Never store authentication secrets in ordinary browser storage.
4. Use native secure storage for sensitive credentials.
5. Do not persist private documents without an approved security design.
6. Apply expiration and deletion policies to cached information.
7. Separate public information from private student information.
8. Avoid storing payment credentials.
9. Protect logs from personal and academic information.
10. Clear user-specific local data during logout and account switching.

## 3. Storage Architecture

```text
┌─────────────────────────────────────────────┐
│             MEDORBITS MOBILE APP            │
│                                             │
│  ┌───────────────────────────────────────┐  │
│  │          PRESENTATION LAYER           │  │
│  └───────────────────┬───────────────────┘  │
│                      │                      │
│  ┌───────────────────▼───────────────────┐  │
│  │          APPLICATION SERVICES         │  │
│  └───────────────────┬───────────────────┘  │
│                      │                      │
│  ┌───────────────────▼───────────────────┐  │
│  │            STORAGE SERVICE            │  │
│  └──────────┬───────────────┬────────────┘  │
│             │               │               │
│             ▼               ▼               │
│  ┌──────────────────┐ ┌──────────────────┐  │
│  │ NATIVE SECURE     │ │ LOCAL APP DATA   │  │
│  │ STORAGE           │ │                  │  │
│  │                  │ │ Preferences      │  │
│  │ Keychain          │ │ Public cache     │  │
│  │ Android Keystore  │ │ Temporary state  │  │
│  └──────────────────┘ └──────────────────┘  │
│                                             │
│             HTTPS API                       │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│                BACKEND                      │
│                                             │
│  Authentication | Business Services         │
│  Database | Protected File Storage           │
│  Audit Logs | Retention Policies             │
└─────────────────────────────────────────────┘
```

## 4. Data Classification

| Classification | Examples | Storage policy |
|—|—|—|
| Public | Published courses, public college details | Cache permitted with expiration |
| Internal | Non-sensitive application configuration | Restricted local storage |
| Confidential | Student profile, enquiries, application status | Backend preferred |
| Highly confidential | Identity documents, academic certificates, financial records | Protected backend storage |
| Authentication secrets | Access and refresh tokens | Native secure storage only |
| Operational | App version, non-sensitive diagnostics | Minimized local or approved monitoring storage |

Classification must be reviewed whenever a new data category is introduced.

## 5. Storage Locations

### 5.1 Backend Database

The backend database is the authoritative storage location for:

- Student accounts.
- Student profiles.
- Admission applications.
- Eligibility assessment records.
- Counselling enquiries.
- Document metadata.
- Verification status.
- Career service applications.
- Payment transaction references.
- Notification records.
- Audit events.

The mobile application must retrieve current records through authorized API requests.

### 5.2 Protected File Storage

Student documents must be stored in protected backend-managed file storage.

Examples:

- Class 10 and 12 certificates.
- Marksheets.
- Identity documents.
- NEET scorecards.
- Admission letters.
- Category certificates.
- Transfer certificates.
- Migration certificates.
- Other institution-required documents.

Requirements:

- Private storage by default.
- Backend authorization on every access.
- Ownership verification.
- Restricted download links.
- File type and size validation.
- Malware scanning where supported.
- Retention and deletion controls.
- Access auditing.

Do not expose permanent public URLs for private student documents.

### 5.3 Native Secure Storage

Use platform-backed secure storage for authentication credentials and other approved secrets.

| Platform | Secure storage mechanism |
|—|—|
| Android | Android Keystore-backed encrypted storage |
| iOS | Apple Keychain |

Requirements:

- Do not implement custom cryptography.
- Do not hardcode encryption keys.
- Do not store tokens in localStorage.
- Do not store tokens in sessionStorage.
- Avoid logging credentials.
- Clear credentials during logout.
- Handle expired and revoked sessions.

A suitable Capacitor secure-storage plugin must be selected, installed and reviewed before implementation.

### 5.4 Local Application Storage

Local application storage may contain:

- Non-sensitive UI preferences.
- Language selection.
- Theme preference.
- Onboarding completion state.
- Non-sensitive display settings.
- Public content cache metadata.

Avoid using localStorage for private student records, documents or credentials.

### 5.5 Temporary Memory Storage

Keep transient information in application memory whenever possible.

Examples:

- Current form input.
- Screen-level filters.
- Temporary API responses.
- Selected tabs.
- Upload progress.
- Loading states.
- Unsaved interface state.

Sensitive values should not remain in memory longer than necessary.

## 6. Data Storage Matrix

| Data type | Preferred location | Local persistence |
|—|—|—|
| Access token | Native secure storage | Yes, protected |
| Refresh token | Native secure storage | Only if backend supports it |
| Student profile | Backend | Minimal cache only |
| Academic records | Backend | No persistent cache by default |
| Admission application | Backend | No persistent cache by default |
| Application status | Backend | Short-lived cache if approved |
| Identity documents | Protected file storage | No persistent copy |
| Marksheets | Protected file storage | No persistent copy |
| Public course data | Backend | Cache permitted |
| Public college data | Backend | Cache permitted |
| Search filters | Application memory | Optional preference |
| Language preference | Local settings | Yes |
| Theme preference | Local settings | Yes |
| Notification records | Backend | Minimal display cache |
| Payment details | Payment provider/backend | No card credentials |
| Diagnostic information | Approved monitoring service | Minimized |

## 7. Authentication Storage

### 7.1 Authentication Flow

```text
User Login
    |
    ▼
Backend Authentication
    |
    ▼
Credential Issued
    |
    ▼
Native Secure Storage
    |
    ▼
Authenticated API Requests
    |
    ▼
Session Expiration / Revocation
    |
    ▼
Clear Credentials and User State
```

### 7.2 Credential Requirements

- Access tokens must be protected.
- Refresh tokens must only be stored if supported by the backend.
- Token expiration must be enforced.
- Refresh operations must handle concurrent requests safely.
- Logout must invalidate the server session where supported.
- Account switching must clear the previous account’s state.
- Failed authentication must not create an infinite retry loop.

### 7.3 Prohibited Storage

Never store authentication secrets in:

```text
localStorage
sessionStorage
URL query parameters
HTML attributes
Application logs
Analytics events
Unencrypted files
Source code
```

## 8. Document Storage and Handling

### 8.1 Upload Flow

```text
Student Selects Document
          |
          ▼
Client Validates Basic File Properties
          |
          ▼
Secure Upload Request
          |
          ▼
Backend Authenticates User
          |
          ▼
Backend Validates Ownership and File
          |
          ▼
Protected File Storage
          |
          ▼
Document Metadata Saved
          |
          ▼
Verification Workflow
```

### 8.2 Download Flow

```text
Student Requests Document
          |
          ▼
Backend Authorization
          |
          ▼
Ownership Verification
          |
          ▼
Short-Lived Authorized Download
          |
          ▼
Secure Viewing or Temporary Access
          |
          ▼
Temporary Data Cleanup
```

### 8.3 Document Security Requirements

- Allow only approved file formats.
- Enforce upload size limits.
- Verify file content rather than trusting file extensions.
- Use HTTPS.
- Prevent unauthorized access.
- Avoid permanent public links.
- Avoid unnecessary document copies.
- Protect temporary files.
- Remove temporary files after use.
- Log access events without logging document contents.

### 8.4 Document Retention

Retention periods must be defined by the business, applicable law and institutional requirements.

The mobile client must not independently determine when official student records should be deleted.

## 9. Cache Architecture

Caching is initially limited to approved non-sensitive information.

### Suitable cache candidates

- Public course catalogues.
- Public college information.
- Public university information.
- Public admission announcements.
- Static educational reference content.

### Cache restrictions

Do not cache by default:

- Authentication credentials outside secure storage.
- Identity documents.
- Private marksheets.
- Financial records.
- Payment credentials.
- Sensitive application attachments.
- Private counselling records.

### Cache metadata

Each cache entry should include:

```json
{
  “key”: “public-courses”,
  “version”: 1,
  “createdAt”: “2026-12-18T00:00:00.000Z”,
  “expiresAt”: “2026-12-19T00:00:00.000Z”,
  “classification”: “public”
}
```

The timestamps above are illustrative. Production timestamps must be generated by the application or backend.

### Cache invalidation

Invalidate cached content when:

- The entry expires.
- The user requests a refresh.
- The backend reports a version change.
- The application version changes and compatibility requires it.
- A cache integrity check fails.

## 10. Offline Storage Strategy

Offline mode remains disabled until a complete synchronization and security implementation exists.

Future offline features may include:

- Public information browsing.
- Non-sensitive saved preferences.
- Temporary non-sensitive form drafts.

Do not queue sensitive application submissions or document uploads without:

- Encrypted storage.
- User identity binding.
- Expiration.
- Idempotency.
- Conflict resolution.
- Retry controls.
- Logout cleanup.
- Secure synchronization.

A device being offline must never be treated as proof that a submission was completed.

## 11. Storage Security Controls

### 11.1 Encryption

Use established platform and backend encryption mechanisms.

- HTTPS for data in transit.
- Platform-backed secure storage for credentials.
- Backend-managed encryption for protected files.
- Approved encryption for any future sensitive local database.
- Managed keys with documented rotation and access controls.

### 11.2 Application Isolation

- Use application-private storage.
- Avoid shared external storage for private data.
- Avoid unnecessary file-sharing capabilities.
- Restrict native file access.
- Do not expose internal application files through public URLs.

### 11.3 Clipboard

Avoid copying sensitive data automatically.

If copying is required:

- Require explicit user action.
- Avoid copying passwords or tokens.
- Provide a clear warning for sensitive information.
- Do not persist copied information in application storage.

### 11.4 Screenshots and App Switching

Assess whether sensitive screens require screenshot or preview protection.

Any restriction must be implemented using supported native platform capabilities and must not interfere with accessibility or legitimate user workflows.

## 12. Data Lifecycle

Every stored data category must have a defined lifecycle.

```text
Data Created
     |
     ▼
Classification
     |
     ▼
Storage Location Selected
     |
     ▼
Access Controlled
     |
     ▼
Use and Update
     |
     ▼
Expiration / Retention Review
     |
     ▼
Deletion or Archival
     |
     ▼
Deletion Verification
```

### Lifecycle requirements

- Define data ownership.
- Define access permissions.
- Define retention duration.
- Define deletion triggers.
- Track applicable legal obligations.
- Preserve records where retention is legally required.
- Verify deletion from caches and temporary files.

## 13. Logout and Account Switching

Logout must:

1. Invalidate the session through the backend where supported.
2. Remove stored authentication credentials.
3. Clear user-specific application state.
4. Clear private cached responses.
5. Remove temporary document files.
6. Stop user-specific background tasks.
7. Clear account-specific notification data where appropriate.
8. Return the application to its unauthenticated state.

Account switching must follow the same cleanup requirements before loading the next account.

## 14. Backup and Restore

### Requirements

- Do not include authentication secrets in device backups.
- Do not include private documents in ordinary application backups.
- Use platform backup exclusion controls where appropriate.
- Restore only data approved for restoration.
- Revalidate authentication after reinstall or restore.
- Fetch authoritative student records from the backend.

Backup behavior must be verified independently on Android and iOS.

## 15. Data Retention and Deletion

Retention policies must distinguish between:

- Student account records.
- Admission applications.
- Uploaded documents.
- Payment records.
- Audit logs.
- Notification history.
- Temporary uploads.
- Cached public content.
- Device preferences.

Deletion must follow the applicable retention policy and legal obligations.

Account deletion requests must be processed by the backend and verified across associated data stores.

The mobile application must not claim that data has been permanently deleted until the backend confirms the relevant operation.

## 16. Logging and Diagnostics

Logs must not contain:

- Passwords.
- Access tokens.
- Refresh tokens.
- Full identity document numbers.
- Full student documents.
- Payment card details.
- Sensitive academic records.
- Private API request bodies.
- Private API response bodies.

Allowed diagnostic fields may include:

- Application version.
- Platform version.
- Non-sensitive error code.
- Request correlation ID.
- Timestamp.
- Non-identifying performance metrics.

Production logging must use an approved privacy-aware configuration.

## 17. Storage Configuration

Recommended policy:

```json
{
  “storage”: {
    “secureCredentials”: {
      “enabled”: true,
      “provider”: “native-secure-storage”,
      “allowBrowserStorageFallback”: false
    },
    “localPreferences”: {
      “enabled”: true,
      “sensitiveDataAllowed”: false
    },
    “publicCache”: {
      “enabled”: false,
      “defaultTtlSeconds”: 3600
    },
    “privateDocumentCache”: {
      “enabled”: false
    },
    “offlineQueue”: {
      “enabled”: false
    },
    “diagnostics”: {
      “enabled”: true,
      “includeSensitiveData”: false
    }
  }
}
```

This is a proposed policy example. It is not automatically loaded by the current application configuration.

## 18. Testing Requirements

### Unit tests

- Storage adapter behavior.
- Secure-storage error handling.
- Cache expiration.
- Cache invalidation.
- Logout cleanup.
- Account switching.
- Serialization and deserialization.
- Invalid storage values.

### Integration tests

- Native secure storage.
- Authentication lifecycle.
- Document upload.
- Document download.
- Backend deletion confirmation.
- Application restart.
- Device backup and restore behavior.

### Security tests

- Token exposure checks.
- Local file inspection.
- Unauthorized document access.
- Cache isolation.
- Account switching.
- Session expiration.
- Temporary file cleanup.
- Backup exclusion.
- Log redaction.

### Platform tests

| Test | Android | iOS |
|—|—|—|
| Secure credential storage | Required | Required |
| Logout cleanup | Required | Required |
| Application restart | Required | Required |
| Backup behavior | Required | Required |
| Document selection | Required | Required |
| Temporary file cleanup | Required | Required |
| Screenshot protection assessment | Required | Required |

## 19. Implementation Roadmap

### Phase 1 — Foundation

- Define storage interfaces.
- Select a maintained secure-storage plugin.
- Integrate Android Keystore-backed storage.
- Integrate iOS Keychain storage.
- Add storage tests.

### Phase 2 — Authentication

- Integrate credential storage.
- Implement session expiration.
- Implement logout cleanup.
- Implement account switching.
- Verify backend session revocation.

### Phase 3 — Documents

- Integrate secure document selection.
- Implement authorized uploads.
- Implement protected downloads.
- Add temporary file cleanup.
- Verify backend access controls.

### Phase 4 — Public Cache

- Introduce cache abstraction.
- Add expiration and invalidation.
- Restrict cache to approved public information.
- Test application restart and stale data behavior.

### Phase 5 — Offline Capabilities

- Define synchronization protocol.
- Implement conflict handling.
- Add encryption and data ownership.
- Perform security testing.
- Enable only after approval.

## 20. Storage Architecture Checklist

### Foundation

- [ ] Data classification approved.
- [ ] Storage interfaces defined.
- [ ] Secure-storage provider selected.
- [ ] Platform storage behavior verified.
- [ ] Storage tests implemented.

### Authentication

- [ ] Credentials stored securely.
- [ ] Browser fallback prohibited for secrets.
- [ ] Session expiration implemented.
- [ ] Logout cleanup verified.
- [ ] Account switching verified.

### Documents

- [ ] Backend storage is private.
- [ ] Ownership checks implemented.
- [ ] Upload validation implemented.
- [ ] Malware scanning reviewed.
- [ ] Temporary file cleanup implemented.
- [ ] Retention policy approved.

### Privacy

- [ ] Sensitive logs removed.
- [ ] Backup exclusions reviewed.
- [ ] Retention policy documented.
- [ ] Deletion workflow verified.
- [ ] Data minimization reviewed.

### Release

- [ ] Android storage tests passed.
- [ ] iOS storage tests passed.
- [ ] Security review completed.
- [ ] Privacy review completed.
- [ ] Release approval recorded.

## 21. Current Implementation Status

| Capability | Status |
|—|—|
| Centralized API client | Source module defined |
| Configuration module | Source module defined |
| Network helper | Source module defined |
| Secure credential storage | Pending integration |
| Local storage abstraction | Pending implementation |
| Public cache | Disabled |
| Private document cache | Disabled |
| Offline queue | Disabled |
| Document storage security | Backend verification required |
| Backup exclusions | Pending platform verification |
| Logout cleanup | Pending implementation |
| Storage security tests | Pending implementation |

## 22. Governance

Any new storage implementation must document:

- Data classification.
- Storage location.
- Data owner.
- Access permissions.
- Encryption requirements.
- Retention period.
- Deletion behavior.
- Backup behavior.
- Security testing.
- Privacy impact.

Changes involving credentials, identity documents, academic records or payment information require security review before production deployment.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Data Storage Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
