# MedOrbits Global — Uploaded Documents Storage

**Project:** MedOrbits Global  
**Directory:** `/storage/uploads/documents/`  
**Document Version:** 2.0.0  
**Policy:** `MO-STORAGE-DOCUMENTS-002`  
**Classification:** Internal — Confidential Document Storage  
**Status:** Active Documentation

—

## 1. Purpose

The `/storage/uploads/documents/` directory is designated for application-managed document uploads associated with MedOrbits Global.

It provides an organized storage location for documents submitted by students, applicants, authorized staff, and other permitted application users.

Potential document categories include:

- Academic certificates.
- Mark sheets and examination records.
- Identity and address verification documents.
- Admission application attachments.
- Counselling documents.
- Eligibility certificates.
- Scholarship supporting documents.
- Employment and internship documents.
- Other authorized application attachments.

This directory is intended for controlled document storage.

**Important:** This directory does not automatically implement upload APIs, document validation, encryption, malware scanning, authorization, or retention enforcement.

—

## 2. Directory Structure

Recommended organizational structure:

```text
documents/
├── README.md
├── .gitkeep
│
├── academic/
│   ├── README.md
│   └── .gitkeep
│
├── identity/
│   ├── README.md
│   └── .gitkeep
│
├── admission/
│   ├── README.md
│   └── .gitkeep
│
├── counselling/
│   ├── README.md
│   └── .gitkeep
│
├── eligibility/
│   ├── README.md
│   └── .gitkeep
│
├── scholarship/
│   ├── README.md
│   └── .gitkeep
│
├── employment/
│   ├── README.md
│   └── .gitkeep
│
├── internship/
│   ├── README.md
│   └── .gitkeep
│
├── supporting/
│   ├── README.md
│   └── .gitkeep
│
└── miscellaneous/
    ├── README.md
    └── .gitkeep
```

Directories are proposed organizational categories. Create them when their corresponding application workflows are implemented.

Do not create unnecessary duplicate document copies simply to represent different application categories.

—

## 3. Document Categories

| Category | Purpose | Classification |
|—|—|—|
| `academic/` | Mark sheets, certificates and transcripts | Confidential |
| `identity/` | Identity and address verification | Restricted |
| `admission/` | Admission application documents | Confidential |
| `counselling/` | Counselling-related attachments | Confidential |
| `eligibility/` | Eligibility and supporting certificates | Confidential |
| `scholarship/` | Scholarship application evidence | Confidential |
| `employment/` | Employment-related documents | Confidential |
| `internship/` | Internship applications and records | Confidential |
| `supporting/` | Additional application evidence | Confidential |
| `miscellaneous/` | Approved documents without a dedicated category | Classification required |

Document classification must be determined by content and sensitivity, not solely by its directory name.

—

## 4. Supported Document Types

The application should define an explicit upload allowlist based on business requirements.

Potential formats include:

| Format | Extension | Typical purpose |
|—|—|—|
| PDF | `.pdf` | Certificates and application documents |
| JPEG | `.jpg`, `.jpeg` | Scanned documents and photographs |
| PNG | `.png` | Scanned documents and images |
| WebP | `.webp` | Optimized images |

Additional formats should be enabled only when necessary.

### 4.1 File validation

The application must validate:

1. File extension.
2. Detected MIME type.
3. Actual file signature or content.
4. File size.
5. File structure where applicable.
6. Filename safety.
7. Upload ownership.
8. Target application authorization.

The browser-provided MIME type must never be treated as authoritative.

### 4.2 Prohibited content

Reject files containing:

- Executable payloads.
- Malware or known malicious content.
- Invalid or malformed document structures.
- Unexpected embedded executable content.
- Prohibited file formats.
- Files exceeding configured size limits.
- Files that fail required security checks.

—

## 5. Upload Workflow

Recommended document-processing workflow:

```text
USER SUBMISSION
       |
       v
AUTHENTICATION
       |
       v
APPLICATION AUTHORIZATION
       |
       v
UPLOAD SIZE VALIDATION
       |
       v
FORMAT AND CONTENT VALIDATION
       |
       v
TEMPORARY STORAGE
       |
       v
MALWARE SCANNING
       |
       v
QUARANTINE OR APPROVAL
       |
       v
DOCUMENT STORAGE
       |
       v
METADATA REGISTRATION
       |
       v
AUTHORIZED DOCUMENT ACCESS
```

A document must not become available for download until required validation and approval steps have completed.

### 5.1 Processing states

Suggested application-level statuses:

- `uploaded`
- `pending_validation`
- `scanning`
- `quarantined`
- `approved`
- `rejected`
- `processing_failed`
- `deleted`

These are proposed application statuses, not a declaration that a matching database enum already exists.

—

## 6. File Naming Convention

Use opaque, server-generated identifiers.

Recommended format:

```text
<DOCUMENT-ID>.<VALIDATED-EXTENSION>
```

Examples:

```text
DOC-20261222-000001.pdf
DOC-20261222-000002.jpg
DOC-20261222-000003.png
```

### 6.1 Naming requirements

- Use unique document identifiers.
- Use validated extensions.
- Prevent filename collisions.
- Avoid personal information in filenames.
- Avoid using original filenames as filesystem paths.
- Prevent path traversal.
- Keep identifiers independent of user-controlled input.

### 6.2 Original filenames

The original filename may be retained as protected metadata when required.

It must not be trusted for:

- Filesystem location.
- Authorization.
- MIME detection.
- Security classification.
- Document identity.

—

## 7. Document Metadata

Maintain relevant metadata in the application database or an appropriate metadata service.

Suggested fields:

| Field | Description |
|—|—|
| `id` | Unique document identifier |
| `tenant_id` | Tenant or organization identifier |
| `owner_id` | Authorized document owner |
| `application_id` | Associated application identifier |
| `document_type` | Document category |
| `original_name` | Original filename |
| `stored_name` | Server-generated filename |
| `storage_key` | Internal storage location |
| `mime_type` | Verified media type |
| `size_bytes` | File size |
| `checksum_sha256` | Integrity checksum |
| `classification` | Data classification |
| `status` | Document processing status |
| `created_at` | Creation timestamp |
| `updated_at` | Last update timestamp |
| `deleted_at` | Deletion timestamp, where applicable |

This is a recommended metadata model. It does not establish that a matching database schema has already been implemented.

### 7.1 Metadata integrity

- Validate metadata before persistence.
- Associate documents with authorized resources.
- Maintain tenant isolation.
- Record document status changes.
- Avoid unnecessary personal information.
- Reconcile missing and orphaned files.
- Use transactions where appropriate.
- Record replacement and deletion events.

—

## 8. Access Control

Uploaded documents are private by default.

Access must be authorized through the application.

Required controls:

- Authenticate users where required.
- Verify document ownership.
- Verify application association.
- Enforce role-based permissions.
- Enforce tenant isolation.
- Prevent insecure direct object references.
- Restrict administrative operations.
- Prevent directory listing.
- Avoid exposing filesystem paths.
- Audit sensitive document access.

Knowing a document ID must never be sufficient to retrieve a private document.

### 8.1 Access operations

Authorization should distinguish between:

- Upload.
- View.
- Preview.
- Download.
- Replace.
- Approve.
- Reject.
- Quarantine.
- Restore.
- Delete.

Permission to view a document does not automatically grant permission to replace or delete it.

—

## 9. Privacy and Sensitive Documents

Documents may contain sensitive personal and financial information.

Examples:

- Identity records.
- Academic records.
- Financial supporting documents.
- Address information.
- Personal photographs.
- Admission-related evidence.

### 9.1 Privacy requirements

- Collect only documents required for the relevant purpose.
- Restrict access to authorized personnel.
- Avoid unnecessary duplication.
- Do not expose private documents through public URLs.
- Avoid logging document contents.
- Protect original filenames and metadata.
- Apply appropriate retention requirements.
- Handle deletion requests through authorized workflows.

### 9.2 Identity documents

Identity documents require additional protection.

Do not:

- Include identity numbers in filenames.
- Expose identity documents in public directories.
- Return identity documents through unprotected API endpoints.
- Include document contents in application logs.
- Use document identifiers as access credentials.

—

## 10. Encryption and Security

Confidential documents should be protected at rest and in transit.

Recommended controls:

- Encrypted storage volumes or object storage.
- TLS for network transfers.
- Secure encryption-key management.
- Restricted service accounts.
- Malware scanning.
- Integrity verification.
- Access auditing.
- Secure deletion.
- Backup encryption.

Encryption keys must be managed separately from the encrypted files.

Never hardcode encryption keys or credentials in the repository.

—

## 11. Document Download and Preview

Document retrieval must use controlled application endpoints.

Recommended process:

1. Authenticate the requester.
2. Verify authorization.
3. Retrieve document metadata.
4. Confirm document availability.
5. Confirm the document has passed required security checks.
6. Resolve the internal storage location.
7. Return the document using safe response headers.
8. Record sensitive access events where required.

### 11.1 Response security

Where appropriate:

- Use `Content-Disposition: attachment`.
- Set a verified `Content-Type`.
- Set `X-Content-Type-Options: nosniff`.
- Prevent public caching of confidential documents.
- Use short-lived signed URLs only when justified.
- Avoid exposing internal storage paths.

Do not render untrusted uploaded HTML or active content directly in the application origin.

—

## 12. Document Replacement

Document replacement must be an authorized and auditable operation.

Recommended process:

1. Verify document ownership.
2. Verify replacement permission.
3. Validate the replacement file.
4. Process and scan the replacement.
5. Store the replacement using a new server-generated identifier.
6. Update metadata transactionally.
7. Preserve required audit history.
8. Apply retention policy to the previous version.

Avoid overwriting an existing document before the replacement has passed validation.

—

## 13. Retention and Deletion

Retention periods must be established according to business requirements, contractual obligations, and applicable law.

Consider separate retention policies for:

- Student application documents.
- Academic certificates.
- Identity records.
- Admission evidence.
- Counselling attachments.
- Scholarship documents.
- Employment records.
- Supporting documents.

### 13.1 Deletion workflow

1. Confirm authorization.
2. Identify the exact document.
3. Check active applications and dependencies.
4. Check retention requirements.
5. Check legal holds.
6. Record the deletion request where required.
7. Remove or invalidate the document according to policy.
8. Update metadata.
9. Record the outcome.
10. Account for retained backup copies.

Deleting a document from live storage does not automatically remove copies from backups.

—

## 14. Git Protection

The `/storage/.gitignore` file must prevent uploaded documents and private data from entering version control.

Expected exclusions include:

- Uploaded academic documents.
- Identity documents.
- Admission attachments.
- Counselling evidence.
- Scholarship documents.
- Employment documents.
- Temporary uploads.
- Generated document copies.
- Private metadata.
- Runtime artifacts.

Approved documentation and `.gitkeep` placeholders may remain tracked.

### 14.1 Validation

Run:

```bash
git check-ignore -v storage/uploads/documents/example.pdf
git check-ignore -v storage/uploads/documents/identity/example.jpg
git status —short storage/uploads/documents/
git status —short —ignored storage/uploads/documents/
```

Git ignore rules do not remove files that were previously tracked.

Previously committed sensitive files require separate repository remediation.

—

## 15. Filesystem Permissions

Apply restrictive permissions appropriate to the deployment environment.

Example Linux approach:

```bash
chmod 750 storage/uploads
chmod 750 storage/uploads/documents
```

The actual owner, group, and permissions must be determined by deployment requirements.

Recommended principles:

- Dedicated application service account.
- Least-privilege filesystem permissions.
- No unrestricted write access.
- No world-readable private documents.
- No execution permissions for uploaded content.
- Separate backup and application access where practical.

Do not apply recursive permission changes without reviewing the deployment environment.

—

## 16. Monitoring and Audit

Monitor:

- Upload volume.
- Upload failures.
- Validation failures.
- Malware scanning failures.
- Quarantined documents.
- Unauthorized access attempts.
- Download activity.
- Document replacement operations.
- Deletion failures.
- Storage capacity.
- Orphaned files.
- Metadata inconsistencies.

### 16.1 Audit events

Suggested audit event types:

- `document.uploaded`
- `document.validated`
- `document.quarantined`
- `document.approved`
- `document.rejected`
- `document.viewed`
- `document.downloaded`
- `document.replaced`
- `document.deleted`

Audit logs must not contain document contents, credentials, or unnecessary sensitive information.

—

## 17. Backup and Recovery

Document storage must be included in the application’s backup and recovery strategy.

Backup requirements:

- Encrypt backup artifacts.
- Restrict backup access.
- Verify backup integrity.
- Maintain appropriate retention.
- Test restoration.
- Protect backup credentials.
- Coordinate document backups with database metadata.

### 17.1 Consistency

Document metadata and physical files must be recoverable consistently.

A restored application database must not reference missing documents.

A restored document repository must not silently introduce files without corresponding ownership and authorization metadata.

### 17.2 Recovery testing

Test:

- File restoration.
- Metadata restoration.
- Document integrity.
- Ownership associations.
- Tenant isolation.
- Authorized download behavior.

—

## 18. Production Architecture

Local filesystem storage may be appropriate for development or controlled deployments.

For distributed production environments, evaluate private object storage or persistent storage volumes.

Recommended capabilities:

- Private object storage.
- Encrypted storage.
- Controlled access policies.
- Storage versioning where appropriate.
- Lifecycle management.
- Replication.
- Integrity checks.
- Recovery support.
- Monitoring and alerting.

Application code should use a storage abstraction rather than embedding filesystem paths throughout controllers and services.

Suggested operations:

```text
put()
get()
delete()
exists()
metadata()
checksum()
copy()
move()
```

The storage abstraction must not replace application authorization.

—

## 19. Document Storage Readiness Checklist

### Security

- [ ] Private documents are outside the public web root.
- [ ] Upload authentication is implemented.
- [ ] Authorization is enforced.
- [ ] Tenant isolation is enforced.
- [ ] File size limits are configured.
- [ ] MIME and content validation are implemented.
- [ ] Path traversal protection is implemented.
- [ ] Malware scanning is configured where required.
- [ ] Sensitive documents are encrypted where required.
- [ ] Unauthorized downloads are prevented.

### Reliability

- [ ] Metadata is stored consistently.
- [ ] File integrity checks are implemented.
- [ ] Replacement workflows are safe.
- [ ] Temporary files are cleaned up.
- [ ] Retention rules are defined.
- [ ] Backup procedures include document files.
- [ ] Restoration procedures are tested.
- [ ] Orphaned file reconciliation is available.

### Repository Hygiene

- [ ] `/storage/.gitignore` exists.
- [ ] `/storage/uploads/documents/.gitkeep` exists.
- [ ] No real student documents are tracked.
- [ ] No identity documents are tracked.
- [ ] No production application attachments are tracked.
- [ ] Documentation remains trackable.

### Operations

- [ ] Filesystem ownership is configured.
- [ ] Filesystem permissions are reviewed.
- [ ] Storage capacity is monitored.
- [ ] Audit events are recorded.
- [ ] Recovery objectives are documented.
- [ ] Retention jobs are monitored.

—

## 20. Important Limitations and Governance

This README defines the intended document-storage architecture.

It does not itself implement:

- Upload APIs.
- Document validation.
- Malware scanning.
- Encryption.
- Authentication.
- Authorization.
- Document preview.
- Download controls.
- Retention automation.
- Backup automation.
- Disaster recovery.

Each capability must be implemented, configured, and tested separately.

### 20.1 Change management

Changes to document storage should:

1. Identify affected document categories.
2. Assess privacy and security risks.
3. Review access-control requirements.
4. Review retention and deletion requirements.
5. Update metadata and application contracts where necessary.
6. Update automated tests.
7. Update related storage documentation.
8. Obtain appropriate review before production deployment.

### 20.2 Related documentation

| File | Responsibility |
|—|—|
| `/storage/README.md` | Overall storage architecture |
| `/storage/.gitignore` | Storage Git exclusion policy |
| `/storage/uploads/documents/.gitkeep` | Directory preservation |
| `/storage/uploads/documents/README.md` | Document storage governance |
| `/storage/backups/postgresql/README.md` | PostgreSQL backup and recovery |

—

**Maintained by:** MedOrbits Global Project Maintainers  
**Directory:** `/storage/uploads/documents/`  
**Policy:** `MO-STORAGE-DOCUMENTS-002`  
**End of Document**
