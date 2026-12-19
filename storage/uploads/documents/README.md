# MedOrbits — Uploaded Documents Storage

**Project:** MedOrbits  
**Directory:** `/storage/uploads/documents/`  
**Document Version:** 1.0.0  
**Classification:** Confidential  
**Storage Type:** Private Application Storage

—

## 1. Purpose

This directory is intended for securely storing documents uploaded through MedOrbits applications and workflows.

Supported business use cases include:

- Student registration.
- MBBS and BDS admissions.
- NEET UG counselling.
- Academic qualification verification.
- Identity verification.
- Admission applications.
- Scholarship applications.
- Employment and recruitment.
- Internship applications.
- Document verification.
- Administrative review.

**Security requirement:** Uploaded documents must not be directly accessible through public URLs or static web-server directory access.

## 2. Directory structure

Recommended organization:

```text
storage/
└── uploads/
    └── documents/
        ├── README.md
        ├── .gitkeep
        ├── applications/
        ├── identity/
        ├── academic/
        ├── admission/
        ├── counselling/
        ├── scholarships/
        ├── employment/
        ├── internships/
        ├── verification/
        ├── administrative/
        ├── quarantine/
        └── temporary/
```

| Directory | Purpose |
|—|—|
| `applications/` | Application-related uploads. |
| `identity/` | Identity verification documents. |
| `academic/` | Mark sheets, certificates, and transcripts. |
| `admission/` | Admission-related records. |
| `counselling/` | Counselling and seat-allocation documents. |
| `scholarships/` | Scholarship application documents. |
| `employment/` | Employment and recruitment documents. |
| `internships/` | Internship application documents. |
| `verification/` | Documents awaiting or undergoing verification. |
| `administrative/` | Restricted administrative documents. |
| `quarantine/` | Suspicious or unverified uploads. |
| `temporary/` | Intermediate upload and processing files. |

Directories should be created when the associated functionality is implemented.

## 3. Document categories

### 3.1 Identity documents

Examples:

- Government-issued identity documents.
- Passport.
- Other approved identity evidence.

Access must be restricted to authorized verification workflows.

### 3.2 Academic documents

Examples:

- Class 10 certificates.
- Class 12 mark sheets.
- Transfer certificates.
- Migration certificates.
- Graduation certificates.
- Academic transcripts.
- Entrance examination scorecards.

### 3.3 Admission documents

Examples:

- Admission application forms.
- Counselling allotment letters.
- Admission confirmation letters.
- Fee receipts.
- Institution-issued documents.

### 3.4 Scholarship documents

Examples:

- Scholarship applications.
- Income certificates.
- Academic performance evidence.
- Supporting eligibility documents.

### 3.5 Employment documents

Examples:

- Resumes.
- Experience certificates.
- Qualification certificates.
- Recruitment-related supporting documents.

Collect only documents required for the relevant business purpose.

## 4. File naming convention

Use server-generated identifiers instead of original filenames.

Recommended format:

```text
DOC-<YYYYMMDD>-<UNIQUE_ID>.<extension>
```

Examples:

```text
DOC-20261218-000001.pdf
DOC-20261218-000002.jpg
DOC-20261218-000003.png
```

Requirements:

- Do not include personal names in stored filenames.
- Do not include mobile numbers.
- Do not include email addresses.
- Do not include identity numbers.
- Do not trust client-provided file paths.
- Preserve original filenames only as protected metadata when necessary.

## 5. Accepted file formats

The application must explicitly define allowed formats for each document category.

Possible formats include:

| Format | Extension | Typical use |
|—|—|—|
| PDF | `.pdf` | Certificates and application documents. |
| JPEG | `.jpg`, `.jpeg` | Scanned documents and photographs. |
| PNG | `.png` | Document images. |
| WebP | `.webp` | Approved image uploads. |

Other formats should be enabled only when a documented business requirement exists.

Do not allow executable files or arbitrary archives as document uploads.

File extensions and browser-supplied MIME types are not sufficient evidence of file safety.

## 6. Upload validation requirements

Every uploaded document must pass server-side validation.

### Required checks

1. Authentication.
2. Resource authorization.
3. File size validation.
4. Extension allowlist validation.
5. MIME type verification.
6. File signature or magic-byte verification.
7. Filename normalization.
8. Random or server-generated storage name.
9. Path traversal protection.
10. Malware scanning where available.
11. Storage permission validation.
12. Integrity checksum generation.

Reject files that fail validation.

Never trust the browser to enforce upload security.

## 7. File size limits

Define file-size limits according to document type and infrastructure capacity.

Illustrative starting limits:

| Document type | Suggested maximum |
|—|—:|
| PDF document | 10 MB |
| Image | 5 MB |
| Academic certificate | 10 MB |
| Supporting document | 10 MB |

These values are proposed defaults, not verified application configuration.

Apply limits consistently at:

- Reverse proxy.
- Application request parser.
- Upload middleware.
- Storage service.

## 8. Document metadata

Document metadata should be stored separately from the physical file.

Suggested database structure:

| Field | Type | Purpose |
|—|—|—|
| `id` | UUID or string | Unique document identifier. |
| `owner_id` | UUID or string | Authorized document owner. |
| `application_id` | UUID or string | Associated application. |
| `document_type` | String | Document classification. |
| `original_name` | String | Original uploaded filename. |
| `stored_name` | String | Server-generated filename. |
| `storage_key` | String | Internal storage reference. |
| `mime_type` | String | Verified MIME type. |
| `size_bytes` | Integer | File size. |
| `checksum_sha256` | String | Integrity verification. |
| `verification_status` | String | Review status. |
| `uploaded_at` | Timestamp | Upload timestamp. |
| `verified_at` | Timestamp | Verification timestamp. |
| `created_at` | Timestamp | Record creation. |
| `updated_at` | Timestamp | Last update. |

This is a suggested data model, not a declaration that these columns already exist in MedOrbits.

## 9. Document lifecycle

Recommended lifecycle:

```text
Upload initiated
       |
       v
Temporary storage
       |
       v
File validation
       |
       v
Security scanning
       |
       +——> Rejected / Quarantined
       |
       v
Permanent private storage
       |
       v
Metadata registration
       |
       v
Pending verification
       |
       +——> Approved
       |
       +——> Rejected
       |
       v
Retention and archival
       |
       v
Authorized deletion
```

The actual implementation should use explicit states and controlled transitions.

A file must not become available to users before the required validation and storage operations succeed.

## 10. Verification statuses

Suggested status values:

| Status | Meaning |
|—|—|
| `uploaded` | Upload received. |
| `pending_scan` | Awaiting security scanning. |
| `quarantined` | Isolated for further review. |
| `pending_verification` | Awaiting authorized verification. |
| `verified` | Verification completed successfully. |
| `rejected` | Document rejected. |
| `expired` | Document is no longer valid. |
| `deleted` | Document deletion recorded. |

Use a controlled state-transition policy.

Do not allow clients to directly set privileged verification statuses.

## 11. Access control

All document operations must enforce server-side authorization.

### Student access

Students may access only documents associated with their authorized accounts and applications.

### Administrative access

Administrative access must be restricted by assigned permissions and business responsibilities.

### Verification access

Verification staff should access only documents required for their assigned verification tasks.

### API security requirements

- Verify document ownership.
- Verify application ownership.
- Enforce role-based permissions.
- Prevent IDOR vulnerabilities.
- Validate every document identifier.
- Restrict bulk downloads.
- Audit sensitive access.
- Prevent public filesystem access.

An unguessable document identifier is not a substitute for authorization.

## 12. Private download requirements

Documents should be retrieved through authenticated application endpoints.

Example conceptual route:

```text
GET /api/documents/:documentId/download
```

Expected processing:

1. Authenticate the requester.
2. Retrieve the document metadata.
3. Verify resource ownership or assigned permissions.
4. Verify the document is available.
5. Resolve the storage key safely.
6. Stream the file.
7. Record access where required.

This is an architectural example, not confirmation that the endpoint currently exists.

Recommended response headers include:

```http
Cache-Control: private, no-store
X-Content-Type-Options: nosniff
Content-Disposition: attachment
```

Use a validated content type and a safely encoded download filename.

## 13. Encryption and security

Uploaded documents may contain sensitive personal and academic information.

Required safeguards:

- Private storage outside the public web root.
- Encryption at rest where required.
- TLS for transfers.
- Restricted filesystem permissions.
- Secure encryption-key management.
- Malware scanning.
- Integrity checks.
- Access auditing.
- Secure deletion.
- Protected backup storage.

Never store encryption keys in the same directory as encrypted documents.

## 14. Malware and quarantine handling

Suspicious uploads must be isolated.

Recommended quarantine rules:

1. Do not serve quarantined files.
2. Do not execute uploaded content.
3. Restrict access to security personnel.
4. Record the reason for quarantine.
5. Record scanning results.
6. Permit release only through an authorized process.
7. Securely delete confirmed malicious files according to policy.

A failed or unavailable malware scanner must not silently convert an unverified upload into an approved document.

## 15. Storage integrity

Generate SHA-256 checksums after successful storage.

Example:

```bash
sha256sum DOC-20261218-000001.pdf
```

Use checksums to detect accidental corruption and verify backup copies.

Checksum verification does not establish that a document is authentic or legitimate.

## 16. Retention and deletion

Retention periods must follow business requirements and applicable legal obligations.

Consider separate retention policies for:

- Identity documents.
- Academic records.
- Admission applications.
- Counselling records.
- Scholarship evidence.
- Employment applications.
- Rejected uploads.
- Quarantined files.
- Temporary uploads.

Deletion must include:

1. Authorization.
2. Resource ownership verification.
3. Retention-policy validation.
4. Audit record creation.
5. Database metadata handling.
6. Physical file handling.
7. Backup-retention consideration.

A deleted live document may still exist in an older retained backup.

## 17. Backup and recovery

Document files and database metadata must be backed up consistently.

Related storage location:

```text
/storage/backups/
```

Requirements:

- Back up document files.
- Back up associated metadata.
- Maintain consistent recovery points.
- Encrypt backup archives.
- Verify checksums.
- Test restoration.
- Restrict backup access.
- Maintain independent recovery copies.

Restoring the database without restoring its referenced document files can leave broken document records.

Restoring files without the corresponding metadata can create orphaned documents.

## 18. Logging and audit events

Record relevant events:

- Upload initiated.
- Upload completed.
- Upload rejected.
- File quarantined.
- Security scan completed.
- Document downloaded.
- Document verified.
- Document rejected.
- Document deleted.
- Unauthorized access attempted.

Audit records should include:

- Event identifier.
- Document identifier.
- Actor identifier.
- Event type.
- Timestamp.
- Result.
- Relevant request correlation identifier.

Do not log document contents, passwords, access tokens, or unnecessary personal information.

## 19. Performance and scalability

For larger deployments, evaluate:

- Private object storage.
- Multipart uploads.
- Streaming downloads.
- Background malware scanning.
- Asynchronous document conversion.
- Storage lifecycle policies.
- CDN use only for approved public content.
- Database and object-storage consistency.
- Storage replication.

Avoid loading large documents completely into application memory when streaming is practical.

## 20. Git protection

Actual uploaded documents must never be committed to the repository.

The parent storage ignore policy should exclude uploaded data.

Only approved documentation and placeholder files should be tracked.

Verify:

```bash
git check-ignore -v storage/uploads/documents/example.pdf
git status —short storage/uploads/documents/
```

Ignore rules do not remove files already tracked by Git.

## 21. Operational checklist

### Upload security

- [ ] Authentication enforced.
- [ ] Authorization enforced.
- [ ] File size limits enforced.
- [ ] MIME and file signatures verified.
- [ ] Filename generated by server.
- [ ] Path traversal prevented.
- [ ] Malware scanning integrated.
- [ ] Private storage configured.

### Document access

- [ ] Ownership checked.
- [ ] Role permissions checked.
- [ ] IDOR protection tested.
- [ ] Download headers configured.
- [ ] Sensitive access audited.
- [ ] Public access disabled.

### Reliability

- [ ] Metadata and file operations coordinated.
- [ ] Checksums generated.
- [ ] Backups configured.
- [ ] Restoration tested.
- [ ] Retention policy defined.
- [ ] Temporary files cleaned.

### Repository security

- [ ] Uploads excluded from Git.
- [ ] Private documents not tracked.
- [ ] No secrets committed.
- [ ] Storage permissions reviewed.

## 22. Implementation limitations

This document describes the intended MedOrbits document-storage standard.

It does not itself implement:

- Upload routes.
- Download routes.
- Database models.
- Document repositories.
- Malware scanning.
- Encryption.
- Verification workflows.
- Retention automation.
- Backup automation.

Each capability must be implemented and tested independently.

—

**Maintained by:** MedOrbits Project Maintainers  
**Directory:** `/storage/uploads/documents/`  
**Classification:** Confidential  
**End of document**
