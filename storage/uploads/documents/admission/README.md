# MedOrbits Global — Admission Document Storage

**Version:** 3.0.0  
**Policy ID:** MO-STORAGE-ADMISSION-003  
**Directory:** `/storage/uploads/documents/admission/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private, flat-file document storage  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory defines the storage architecture for admission-related documents uploaded and managed through MedOrbits Global.

It supports admission applications for:

- MBBS and BDS
- BAMS, BHMS and other AYUSH programmes
- Diploma and paramedical programmes
- Undergraduate programmes
- Postgraduate programmes
- Nursing and allied health programmes
- Engineering and technical programmes
- Management and professional programmes
- Other recognized academic and professional courses

Admission documents may contain personal information, identity records, academic credentials, financial information and application-related evidence.

All uploaded documents must therefore be treated as confidential.

## 2. Directory Structure

This directory uses a strictly flat-file structure.

Category-specific and document-type-specific subdirectories must not be created.

```text

storage/
└── uploads/
    └── documents/
        └── admission/
            ├── .gitkeep
            ├── README.md
            ├── admission-document-types.json
            ├── admission-document.schema.json
            ├── admission-upload.config.json
            ├── admission-security.config.json
            └── admission-storage.config.json


The listed configuration files are proposed architecture components. Create each file when its corresponding functionality is implemented.

Actual uploaded documents must never be committed to Git.

## 3. Supported Admission Document Categories

The admission document registry should support the following categories.

| Category | Examples |
|—|—|
| Identity | Aadhaar, passport, voter ID and other accepted identity documents |
| Photograph | Recent passport-size photograph |
| Signature | Candidate signature |
| Secondary education | Class 10 certificate and marksheet |
| Higher secondary | Class 12 certificate and marksheet |
| Entrance examination | NEET, JEE, CUET and other entrance scorecards |
| Rank and allotment | Rank card, allotment letter and seat confirmation |
| Domicile | Domicile and residence certificates |
| Category | SC, ST, OBC, EWS and applicable reservation certificates |
| Disability | Applicable PwD certificate |
| Income | Income certificate and financial eligibility evidence |
| Academic qualification | Diploma, degree and qualification certificates |
| Transfer | Transfer certificate and school leaving certificate |
| Migration | Migration certificate |
| Character | Character and conduct certificate |
| Medical | Medical fitness certificate and applicable health-related admission documents |
| Counselling | Registration, choice filling and counselling records |
| Admission | Admission application, confirmation and enrollment documents |
| Fee | Fee receipts and payment confirmations |
| Other | Additional documents specifically required by the institution |

Document requirements must be determined by the applicable institution, programme, admission authority and admission year.

Do not treat every category as mandatory for every application.

## 4. Proposed Configuration Files

| File | Responsibility |
|—|—|
| `admission-access-control.config.json` | Roles, permissions, ownership and access restrictions |
| `admission-audit.config.json` | Upload, access, modification and deletion audit events |
| `admission-checksum.config.json` | File integrity and checksum verification |
| `admission-document-types.json` | Admission document category and type registry |
| `admission-document.schema.json` | Main admission document record schema |
| `admission-file-naming.config.json` | Server-generated filename policy |
| `admission-metadata.schema.json` | Structured admission document metadata |
| `admission-mime-types.json` | Supported file formats and signature definitions |
| `admission-retention.config.json` | Document retention and secure deletion policy |
| `admission-security.config.json` | Security and storage protection requirements |
| `admission-size-limits.json` | File, request and document-specific size limits |
| `admission-storage.config.json` | Storage provider and filesystem configuration |
| `admission-upload.config.json` | Upload request and processing configuration |
| `admission-validation.config.json` | Document and metadata validation rules |
| `admission-verification.schema.json` | Verification decisions and evidence records |

## 5. Storage Architecture

Admission documents must be stored in private storage.

Requirements:

- Storage must remain outside the publicly accessible web root.
- Storage paths must be controlled by the backend.
- Client applications must never provide physical storage paths.
- Server-generated filenames must be used.
- Original filenames may be retained as metadata.
- Category and document type must be recorded in metadata.
- Category-specific storage directories are prohibited.
- Temporary and quarantined documents must remain inaccessible to users.
- Database records must reference opaque storage object identifiers.

The application must support private filesystem storage or private object storage through a configurable storage adapter.

## 6. File Upload Requirements

The upload service must enforce:

1. Authentication and authorization.
2. Application ownership and tenant verification.
3. Document category and type validation.
4. File-size and request-size restrictions.
5. MIME detection using file contents.
6. File signature and structural validation.
7. Malware scanning.
8. Checksum generation and integrity verification.
9. Secure temporary storage.
10. Atomic document finalization.
11. Metadata persistence.
12. Audit event recording.

Client-side validation is supplementary. Security-critical validation must execute on the backend.

## 7. File Format Policy

The initial supported formats should be:

| Format | MIME type |
|—|—|
| PDF | `application/pdf` |
| JPEG | `image/jpeg` |
| PNG | `image/png` |

Additional formats must not be enabled without a documented security and compatibility review.

The backend must verify file signatures and actual file structure rather than trusting filename extensions or browser-supplied MIME types.

## 8. Filename Policy

Use server-generated filenames with opaque identifiers.

Suggested pattern:

```text
admission-{documentId}-{documentType}-{timestamp}-{uuid}.{extension}
```

Requirements:

- Use UTC timestamps.
- Use UUID-based uniqueness.
- Validate the extension against detected file content.
- Prevent path traversal and filename injection.
- Prevent accidental file overwrites.
- Never use the original filename as a filesystem path.
- Do not expose physical storage filenames to unauthorized users.

## 9. Security Requirements

Admission documents must be protected through:

- Authentication and role-based authorization.
- Deny-by-default access control.
- Application and tenant isolation.
- Encryption at rest.
- TLS-protected data transmission.
- Secure key management outside the repository.
- Malware scanning and quarantine.
- SHA-256 integrity verification.
- Restricted document downloads.
- Audit logging and security monitoring.
- Controlled backup and restoration.
- Secure deletion after approved retention periods.

Sensitive identity documents must not be exposed through public URLs or unrestricted file-serving endpoints.

## 10. Document Verification

Admission document verification should support:

- Document completeness checks.
- Candidate identity consistency.
- Academic qualification checks.
- Entrance examination record checks.
- Domicile and category certificate checks.
- Institution and board confirmation.
- Counselling and allotment document checks.
- Fee payment evidence checks.
- Manual reviewer decisions.
- Resubmission requests.
- Verification history and evidence references.

Possible verification statuses:

```text
pending
in_review
verified
rejected
requires_resubmission
unable_to_verify
cancelled
expired
```

Verification status must be controlled by authorized backend workflows, not by user-submitted metadata.

## 11. Metadata Requirements

Every admission document record should support:

- Unique document ID.
- User ID.
- Tenant ID, where applicable.
- Admission application ID.
- Institution ID.
- Course and programme reference.
- Admission year.
- Document category and type.
- Original filename.
- Generated storage filename.
- MIME type and extension.
- File size.
- SHA-256 checksum.
- Upload timestamp.
- Validation status.
- Malware scan status.
- Verification status.
- Reviewer reference.
- Retention information.
- Audit references.

Do not store document binaries, passwords, access tokens or encryption keys inside metadata records.

## 12. Access Control

Access must be restricted according to authorized roles and application relationships.

Potential roles:

- `user`
- `reviewer`
- `counsellor`
- `admin`
- `system`

All permissions must be explicitly defined in the access-control configuration.

Users must not access documents belonging to other users or unauthorized applications.

Administrative access must also be authenticated, authorized and audited.

## 13. Retention and Deletion

Admission documents must follow an approved retention policy.

The implementation must consider:

- Admission application completion.
- Counselling and admission disputes.
- Institutional record requirements.
- Applicable legal obligations.
- Active application dependencies.
- Legal holds.
- Backup and disaster-recovery requirements.

Deletion must require authorization, be audited and be verified.

Retention periods must be configurable and reviewed against applicable legal and institutional requirements. No universal retention duration is assumed by this README.

## 14. Backup and Recovery

Backup procedures must provide:

- Encrypted backups.
- Restricted backup access.
- Integrity verification.
- Backup manifests.
- Recovery testing.
- Document and metadata consistency checks.
- Retention-policy compliance.
- Audit records for backup and restoration operations.

Restored documents must undergo integrity and security checks before becoming available.

## 15. Git and Repository Protection

The repository must contain configuration files, schemas and documentation only.

The following must never be committed:

- Actual admission documents.
- Candidate photographs and signatures.
- Identity documents.
- Academic certificates.
- Financial records.
- Medical documents.
- Temporary uploads.
- Quarantined files.
- Production credentials.
- Encryption keys.
- Private storage manifests containing sensitive information.

Example `.gitignore` rules:

```gitignore
# Admission document runtime storage
/storage/uploads/documents/admission/*
!/storage/uploads/documents/admission/.gitkeep
!/storage/uploads/documents/admission/README.md

# Runtime upload artifacts
*.upload
*.partial
*.tmp

# Sensitive runtime data
*.private
*.secret
*.key
```

Review these rules against the repository’s existing ignore configuration. Do not accidentally ignore approved JSON configuration files or schemas.

## 16. Backend Integration

The backend should implement separate services for:

- Admission document upload.
- Document classification.
- File validation.
- Metadata validation.
- Malware scanning.
- Checksum verification.
- Private storage operations.
- Access authorization.
- Document verification.
- Audit event creation.
- Retention and deletion.
- Backup and restoration.

Suggested API endpoints:

```text
POST   /api/v1/admission-documents/upload
POST   /api/v1/admission-documents/upload/batch
GET    /api/v1/admission-documents/:documentId
GET    /api/v1/admission-documents/:documentId/download
PATCH  /api/v1/admission-documents/:documentId/metadata
POST   /api/v1/admission-documents/:documentId/replace
POST   /api/v1/admission-documents/:documentId/verify
GET    /api/v1/admission-documents/:documentId/verification
DELETE /api/v1/admission-documents/:documentId
```

Every endpoint must enforce authentication, authorization, ownership checks and audit requirements.

## 17. Operational and Testing Requirements

Before production deployment, test:

- Valid and invalid document uploads.
- Unsupported MIME types.
- File signature mismatches.
- Oversized files and requests.
- Malformed PDF and image files.
- Malware scanner failures.
- Storage permission failures.
- Interrupted uploads.
- Duplicate upload requests.
- Unauthorized document access.
- Cross-user and cross-tenant access.
- Path traversal attempts.
- Concurrent replacement operations.
- Checksum mismatches.
- Retention and deletion workflows.
- Backup restoration.

Configuration files must be validated at application startup. Invalid security-critical configuration must prevent sensitive upload operations.

## 18. Implementation Notice

This README is an architectural and operational specification. It does not itself implement upload processing, storage isolation, encryption, malware scanning, verification or authorization.

All security-critical controls must be implemented and tested in backend services and deployment infrastructure.

—

**MedOrbits Global — Admission Document Storage**

**Policy:** MO-STORAGE-ADMISSION-003  
**Storage classification:** Restricted  
**Directory model:** Flat-file  
**Repository policy:** No actual uploaded documents in Git
