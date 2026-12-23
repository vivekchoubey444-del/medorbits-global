# MedOrbits Global — Counselling Document Storage

**Version:** 3.0.0  
**Policy ID:** MO-STORAGE-COUNSELLING-001  
**Directory:** `/storage/uploads/documents/counselling/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private, flat-file document storage  
**Status:** Production Architecture Specification  
**Last Updated:** 2026-12-22

—

## 1. Purpose

This directory defines the storage architecture for documents uploaded, generated, received, verified, and managed during the counselling and seat-allocation process within MedOrbits Global.

It provides a controlled storage boundary for counselling-related applicant documents and supporting records.

The storage architecture is designed to support:

- NEET UG and other entrance examination counselling.
- National and state-level counselling workflows.
- Medical, dental, AYUSH, and allied admission counselling.
- Registration and application submissions.
- Choice filling and choice locking.
- Merit-list and rank-related records.
- Seat allotment and admission reporting.
- Document verification.
- Fee and security deposit receipts.
- Counselling correspondence and official notices.
- Withdrawal, resignation, and subsequent-round records.

This directory must remain private and must never be exposed as a publicly accessible web directory.

—

## 2. Security Classification

All documents stored under this directory are classified as:

**Restricted / Confidential Applicant Data**

Documents may contain:

- Applicant names and personal details.
- Application and registration identifiers.
- Examination roll numbers.
- NEET score and rank information.
- Category and reservation information.
- Domicile and eligibility records.
- Academic qualifications.
- Financial transaction information.
- Seat-allocation and admission information.
- Official counselling communications.

Access must be restricted to authenticated and authorized users with a legitimate operational requirement.

—

## 3. Directory Structure

The counselling storage directory is logically organized as follows:

```text
storage/
└── uploads/
    └── documents/
        └── counselling/
            ├── README.md
            ├── .gitkeep
            ├── counselling-document-types.json
            ├── counselling-document.schema.json
            ├── counselling-security.config.json
            ├── counselling-storage.config.json
            └── counselling-upload.config.json
```

### File responsibilities

| File | Responsibility |
|—|—|
| `README.md` | Architecture and operational documentation |
| `.gitkeep` | Preserves the directory in Git |
| `counselling-document-types.json` | Approved counselling document catalogue |
| `counselling-document.schema.json` | Document metadata validation schema |
| `counselling-security.config.json` | Security and access-control specification |
| `counselling-storage.config.json` | Storage lifecycle and filesystem configuration |
| `counselling-upload.config.json` | Upload validation and processing configuration |

These files describe the storage architecture. Actual enforcement must be implemented by the backend, filesystem, database, encryption services, and security infrastructure.

—

## 4. Supported Document Categories

The storage system may support the following categories.

### 4.1 Registration Documents

- Counselling registration confirmation.
- Registration application form.
- Registration payment receipt.
- Applicant registration acknowledgement.
- Application correction confirmation.

### 4.2 Entrance Examination Documents

- NEET admit card.
- NEET scorecard.
- NEET rank card.
- Examination result.
- Examination eligibility record.

### 4.3 Merit and Eligibility Documents

- Provisional merit list.
- Final merit list.
- State merit rank.
- Category merit rank.
- Eligibility verification record.
- Official merit-related correspondence.

### 4.4 Choice Filling Documents

- Choice filling confirmation.
- Submitted preference list.
- Choice locking confirmation.
- Choice modification acknowledgement.
- Final choice submission receipt.

### 4.5 Seat Allotment Documents

- Provisional seat allotment letter.
- Final seat allotment letter.
- Round-wise allotment result.
- Seat acceptance confirmation.
- Upgradation confirmation.
- Seat allocation status record.

### 4.6 Verification Documents

- Document verification acknowledgement.
- Verification status report.
- Deficiency notice.
- Document discrepancy report.
- Correction submission confirmation.
- Verification completion certificate.

### 4.7 Fee and Payment Documents

- Counselling registration fee receipt.
- Security deposit receipt.
- Seat acceptance fee receipt.
- Tuition fee receipt.
- Refund acknowledgement.
- Payment transaction confirmation.

### 4.8 Reporting and Admission Documents

- College reporting acknowledgement.
- Admission reporting form.
- Joining confirmation.
- Provisional admission confirmation.
- Original document submission acknowledgement.
- Admission completion record.

### 4.9 Withdrawal and Resignation Documents

- Seat withdrawal application.
- Resignation acknowledgement.
- Cancellation confirmation.
- Refund application.
- Refund status record.

### 4.10 Communication and Other Documents

- Official counselling notices.
- Counselling authority correspondence.
- Applicant support correspondence.
- Grievance acknowledgement.
- Appeal or representation documents.
- Other approved counselling-related records.

Only document types defined in the approved document catalogue should be accepted by the application.

—

## 5. Storage Principles

The following principles are mandatory architectural requirements.

### 5.1 Private Storage

- Store files outside the public web root.
- Do not expose physical storage paths through APIs.
- Do not generate public URLs for confidential documents.
- Use authenticated backend download handlers.
- Do not permit direct filesystem access from frontend code.
- Do not serve files through unrestricted static middleware.

### 5.2 Applicant Isolation

Every document must be associated with an authorized ownership context.

Recommended ownership metadata:

- `applicantId`
- `applicationId`
- `counsellingId`
- `documentId`
- `documentTypeId`
- `uploadedBy`
- `institutionId`, where applicable.

Access checks must verify ownership and applicable institutional permissions.

Knowing a document ID or storage key must never be sufficient to access a document.

### 5.3 Data Integrity

- Generate a SHA-256 checksum for every accepted document.
- Verify file integrity during retrieval where required.
- Use atomic file operations.
- Prevent accidental overwriting of existing documents.
- Record document replacement as a separate auditable operation.
- Preserve original filenames as metadata only.

### 5.4 Encryption

Confidential documents should be encrypted at rest using an approved encryption mechanism.

Recommended requirements:

- AES-256-GCM or an approved equivalent.
- Encryption keys managed through a KMS or equivalent secure key-management system.
- No encryption keys stored in source control.
- Key rotation and access logging.
- TLS-protected data transfer.

Encryption must be implemented by the application or storage infrastructure. Configuration declarations alone do not encrypt files.

—

## 6. File Upload Requirements

Every uploaded file must pass server-side validation.

### 6.1 Accepted File Types

The default approved formats are:

- PDF
- JPG
- JPEG
- PNG

Additional formats require an explicit policy change and security review.

### 6.2 File Validation

The backend must validate:

1. File extension.
2. Detected MIME type.
3. File signature or magic bytes.
4. File size.
5. File integrity.
6. Document type authorization.
7. Applicant and application ownership.
8. Upload authorization.
9. Malware scan result.
10. Storage destination.

The server must not trust browser-provided MIME types or filenames.

### 6.3 File Size

The default maximum file size is **10 MB per document**, unless an approved document-type or upload policy specifies a stricter limit.

### 6.4 Upload Processing

Recommended upload lifecycle:

```text
UPLOAD_REQUESTED
       |
       v
AUTHORIZATION_CHECK
       |
       v
TEMPORARY_UPLOAD
       |
       v
FILE_VALIDATION
       |
       v
MALWARE_SCAN
       |
       v
CHECKSUM_GENERATION
       |
       v
ENCRYPTION
       |
       v
PRIVATE_STORAGE_COMMIT
       |
       v
METADATA_PERSISTENCE
       |
       v
AVAILABLE
```

Any failed validation must prevent the document from becoming available.

—

## 7. Malware Protection

All uploaded documents must be scanned before being made available.

Requirements:

- Use an approved malware scanning engine.
- Scan files in quarantine or temporary storage.
- Do not release files while scanning is pending.
- Reject or quarantine infected files.
- Record scanner name and version.
- Record scan timestamp and result.
- Define safe handling for scanner outages.
- Never treat a failed or unavailable scan as a clean result.

Recommended scan statuses:

- `pending`
- `clean`
- `infected`
- `error`
- `not_scanned`

Only a successfully scanned and validated document may transition to `available`.

—

## 8. File Naming and Storage Keys

Original filenames must not determine physical storage locations.

Use server-generated identifiers.

Recommended storage-key format:

```text
counselling/{applicantId}/{counsellingId}/{documentId}
```

The physical storage key must be generated and validated by trusted backend code.

Requirements:

- Do not use raw applicant names in physical filenames.
- Do not trust client-supplied paths.
- Prevent path traversal.
- Prevent filename collisions.
- Do not expose internal storage keys unnecessarily.
- Keep original filenames in protected metadata.
- Do not allow users to select arbitrary destination directories.

—

## 9. Document Metadata

Every stored document should have a corresponding metadata record.

Recommended metadata fields:

| Field | Description |
|—|—|
| `documentId` | Unique document identifier |
| `documentTypeId` | Approved document type |
| `applicationId` | Associated application |
| `applicantId` | Applicant owner |
| `counsellingId` | Counselling workflow identifier |
| `originalFilename` | Original uploaded filename |
| `storedFilename` | Server-generated filename |
| `storageKey` | Private storage reference |
| `mimeType` | Detected MIME type |
| `fileExtension` | Validated extension |
| `fileSizeBytes` | File size |
| `checksum` | SHA-256 checksum |
| `uploadStatus` | Upload lifecycle status |
| `verificationStatus` | Document verification status |
| `createdAt` | Creation timestamp |
| `updatedAt` | Last update timestamp |

The metadata record must not contain passwords, access tokens, encryption keys, or other authentication secrets.

—

## 10. Access Control

Access must be enforced by the backend on every document operation.

### 10.1 Applicant

An applicant may:

- Upload permitted documents.
- View their own authorized documents.
- Download their own available documents.
- View verification status.
- Replace documents when the workflow permits.
- Submit requested corrections.

An applicant must not access another applicant’s documents.

### 10.2 Counselling Administrator

An authorized counselling administrator may:

- View documents within assigned administrative scope.
- Review submitted documents.
- Update verification status.
- Request corrections.
- Record verification remarks.
- Access permitted counselling records.

### 10.3 Verification Officer

An authorized verification officer may:

- Review assigned documents.
- Approve or reject documents.
- Record verification remarks.
- Request resubmission.
- View relevant document history.

### 10.4 System Administrator

A system administrator may manage infrastructure and authorized system operations.

Administrative access must not automatically grant unrestricted document access. Sensitive document access should require an explicit permission and be audited.

### 10.5 API Security

Every API operation must validate:

- Authentication.
- Authorization.
- Applicant ownership.
- Counselling ownership.
- Role and permission.
- Document lifecycle status.
- Request validity.

Prevent insecure direct object references (IDOR), privilege escalation, and cross-applicant access.

—

## 11. Document Verification Lifecycle

Recommended verification statuses:

```text
pending
under_review
verified
rejected
correction_required
expired
```

### Status definitions

| Status | Meaning |
|—|—|
| `pending` | Awaiting verification |
| `under_review` | Being reviewed |
| `verified` | Accepted by an authorized verifier |
| `rejected` | Rejected with a recorded reason |
| `correction_required` | Applicant must submit a correction |
| `expired` | No longer valid for the applicable workflow |

Every verification action must record:

- Previous status.
- New status.
- Verifier identifier.
- Timestamp.
- Remarks or rejection reason.
- Applicable document version.

Verification status must not be changed solely through an applicant-facing request.

—

## 12. Document Versioning

Document replacement must preserve an auditable history.

Requirements:

- Assign a unique document ID to every document record.
- Track document versions.
- Preserve previous metadata.
- Record who initiated the replacement.
- Record replacement reason.
- Record timestamps.
- Apply access controls to previous versions.
- Prevent silent overwriting.

A replaced document must not automatically erase the historical verification record.

—

## 13. Download and Preview Security

Documents must be delivered through authenticated backend endpoints.

Recommended controls:

- Verify ownership and permissions before every download.
- Use short-lived, access-controlled download tokens where necessary.
- Set safe `Content-Disposition` headers.
- Set the correct detected `Content-Type`.
- Use `X-Content-Type-Options: nosniff`.
- Prevent public caching of confidential documents.
- Apply download rate limits.
- Record download audit events.
- Prevent unauthorized bulk downloads.

Document previews must use a secure rendering process.

Do not execute uploaded files or render untrusted active content directly in the application origin.

—

## 14. Audit Logging

All sensitive document operations must be auditable.

Recommended audit events:

- `COUNSELLING_DOCUMENT_UPLOAD_REQUESTED`
- `COUNSELLING_DOCUMENT_UPLOADED`
- `COUNSELLING_DOCUMENT_VALIDATION_FAILED`
- `COUNSELLING_DOCUMENT_SCAN_COMPLETED`
- `COUNSELLING_DOCUMENT_QUARANTINED`
- `COUNSELLING_DOCUMENT_AVAILABLE`
- `COUNSELLING_DOCUMENT_VIEWED`
- `COUNSELLING_DOCUMENT_DOWNLOADED`
- `COUNSELLING_DOCUMENT_VERIFIED`
- `COUNSELLING_DOCUMENT_REJECTED`
- `COUNSELLING_DOCUMENT_CORRECTION_REQUESTED`
- `COUNSELLING_DOCUMENT_REPLACED`
- `COUNSELLING_DOCUMENT_DELETED`
- `COUNSELLING_DOCUMENT_ACCESS_DENIED`

Audit records should contain:

- Event ID.
- Event type.
- Actor ID.
- Applicant ID, where applicable.
- Document ID.
- Timestamp.
- Result.
- Request correlation ID.
- Relevant security context.

Do not log document contents, passwords, encryption keys, access tokens, or unnecessary sensitive personal information.

Audit logs must be protected against unauthorized modification and deletion.

—

## 15. Retention and Deletion

Document retention must follow an approved legal, regulatory, contractual, and operational retention policy.

Requirements:

- Define retention by document category and purpose.
- Apply legal holds where required.
- Prevent deletion while a valid hold exists.
- Record deletion authorization.
- Record deletion timestamps and actor identifiers.
- Define backup expiration and deletion propagation.
- Use secure deletion procedures appropriate to the storage technology.
- Retain only the minimum information required after document deletion.

Do not apply a universal retention period without an approved policy.

Deletion from primary storage does not automatically mean that the document has been removed from backups.

—

## 16. Backup and Disaster Recovery

Counselling documents must be included in the approved protected backup strategy.

Requirements:

- Encrypt backups.
- Restrict backup access.
- Maintain documented recovery procedures.
- Test restoration periodically.
- Protect backup integrity.
- Define recovery point objective (RPO).
- Define recovery time objective (RTO).
- Apply retention and deletion policies to backups.
- Record backup and restoration operations.

Backup files must never be committed to Git.

—

## 17. Environment Configuration

Recommended environment-specific storage configuration:

| Environment | Storage requirement |
|—|—|
| Development | Isolated private test storage |
| Testing | Synthetic or approved test documents |
| Staging | Restricted non-production storage |
| Production | Dedicated private storage with encryption |

Production documents must never be copied into local development or testing environments without an approved, secure data-handling process.

Recommended environment variables:

```dotenv
COUNSELLING_DOCUMENT_STORAGE_ROOT=
COUNSELLING_DOCUMENT_MAX_SIZE_BYTES=10485760
COUNSELLING_DOCUMENT_ALLOWED_EXTENSIONS=pdf,jpg,jpeg,png
COUNSELLING_DOCUMENT_ENCRYPTION_ENABLED=true
COUNSELLING_DOCUMENT_MALWARE_SCAN_REQUIRED=true
COUNSELLING_DOCUMENT_CHECKSUM_ALGORITHM=sha256
COUNSELLING_DOCUMENT_PRIVATE_ACCESS=true
```

These variables are configuration inputs, not proof that the corresponding controls are implemented.

Secrets and encryption keys must be supplied through an approved secrets-management system.

—

## 18. Git and Repository Policy

This directory contains architecture and configuration files only.

### Permitted Git-tracked files

- `README.md`
- `.gitkeep`
- `counselling-document-types.json`
- `counselling-document.schema.json`
- `counselling-security.config.json`
- `counselling-storage.config.json`
- `counselling-upload.config.json`

### Prohibited Git-tracked content

- Actual applicant documents.
- NEET scorecards belonging to real applicants.
- Identity documents.
- Academic certificates.
- Domicile certificates.
- Counselling registration records containing personal data.
- Seat allotment letters belonging to real applicants.
- Payment receipts containing sensitive transaction data.
- Private storage payloads.
- Encryption keys and credentials.
- Production backups.
- Malware quarantine files.

The repository must never be used as a document storage system.

The root `.gitignore` must exclude counselling upload payloads while preserving approved configuration files and `.gitkeep`.

—

## 19. Operational Monitoring

The application should monitor:

- Upload success and failure rates.
- File validation failures.
- Malware scan failures.
- Quarantine volume.
- Storage capacity.
- Encryption failures.
- Checksum mismatches.
- Unauthorized access attempts.
- Download activity.
- Metadata persistence failures.
- Retention job failures.
- Backup and restoration status.

Security-sensitive failures should generate alerts for authorized operational personnel.

—

## 20. Failure Handling

The application must fail securely.

| Failure | Required behavior |
|—|—|
| Authentication failure | Deny request |
| Authorization failure | Deny request and audit |
| Invalid file type | Reject upload |
| File too large | Reject upload |
| Malware detected | Quarantine or reject |
| Scanner unavailable | Keep file unavailable |
| Encryption failure | Abort storage commit |
| Checksum mismatch | Reject or quarantine |
| Metadata persistence failure | Prevent document availability and reconcile storage |
| Storage unavailable | Return controlled service error |
| Unauthorized download | Deny and audit |

Temporary files must be cleaned up safely after failed or abandoned uploads.

—

## 21. Compliance and Privacy

The implementation must follow applicable Indian data protection requirements, including the Digital Personal Data Protection Act, 2023 and applicable rules and commencement provisions.

The organization must establish:

- A documented purpose for document collection.
- Appropriate notice and consent where required.
- Access restrictions.
- Data minimization.
- Retention and deletion procedures.
- Security safeguards.
- Incident response procedures.
- Grievance and applicant support mechanisms.
- Appropriate processor and vendor controls.

This documentation is an engineering specification and does not itself establish legal compliance.

—

## 22. Implementation Requirements

Before production activation, verify that:

- [ ] Storage is outside the public web root.
- [ ] Directory permissions are restricted.
- [ ] Backend authorization is implemented.
- [ ] Applicant-level isolation is tested.
- [ ] MIME and file-signature validation is implemented.
- [ ] File-size limits are enforced.
- [ ] Malware scanning is operational.
- [ ] Encryption at rest is operational.
- [ ] SHA-256 integrity checks are implemented.
- [ ] Atomic storage operations are implemented.
- [ ] Metadata persistence is transactional or safely reconciled.
- [ ] Document versioning is implemented.
- [ ] Secure download and preview endpoints are implemented.
- [ ] Audit logging is operational.
- [ ] Retention and deletion jobs are tested.
- [ ] Backup and restoration procedures are tested.
- [ ] Monitoring and alerting are configured.
- [ ] Git ignore rules protect uploaded documents.
- [ ] Automated security and access-control tests pass.

—

## 23. Related Architecture

This directory works with:

- Admission document storage.
- Applicant profile management.
- Counselling registration.
- Application management.
- Document verification.
- Seat allotment workflows.
- Payment and transaction management.
- Notification services.
- Audit logging.
- Authentication and authorization.
- Secure file delivery.
- Backup and disaster recovery.

Recommended related directory:

```text
storage/uploads/documents/admission/
```

Admission and counselling documents must maintain separate document classifications and workflow ownership, even when they refer to the same applicant or admission application.

—

## 24. Final Security Declaration

The `/storage/uploads/documents/counselling/` directory is designated for private counselling-document storage architecture.

All real applicant documents must be stored outside the public web root, protected through server-side authorization, validated before acceptance, scanned for malware, encrypted where required, and covered by auditable lifecycle controls.

No real applicant document, private upload, credential, encryption key, or production backup may be committed to the source-code repository.

**Policy:** `MO-STORAGE-COUNSELLING-001`  
**Version:** `3.0.0`  
**Classification:** `Restricted / Confidential`  
**Owner:** MedOrbits Global Engineering and Security  
**Review:** Before production deployment and whenever storage or security architecture changes.
