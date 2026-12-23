# MedOrbits Global — Eligibility Document Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-ELIGIBILITY-001  
**Directory:** `/storage/uploads/documents/eligibility/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private file storage  
**Status:** Active

—

## 1. Purpose

This directory manages documents submitted, generated, reviewed, and verified for applicant eligibility assessment within MedOrbits Global.

Supported workflows include:

- Academic eligibility.
- Entrance examination eligibility.
- Age verification.
- Domicile eligibility.
- Category and reservation eligibility.
- Nationality and citizenship requirements.
- Income and financial eligibility.
- Disability and special-category eligibility.
- Institutional and course-specific eligibility.

—

## 2. Directory Structure

```text
storage/
└── uploads/
    └── documents/
        └── eligibility/
            ├── README.md
            ├── .gitkeep
            ├── eligibility-document-types.json
            ├── eligibility-document.schema.json
            ├── eligibility-security.config.json
            ├── eligibility-storage.config.json
            └── eligibility-upload.config.json
```

### File responsibilities

| File | Purpose |
|—|—|
| `README.md` | Storage documentation |
| `.gitkeep` | Preserves the directory in Git |
| `eligibility-document-types.json` | Approved document catalogue |
| `eligibility-document.schema.json` | Document metadata validation |
| `eligibility-security.config.json` | Security and access policies |
| `eligibility-storage.config.json` | Filesystem and lifecycle settings |
| `eligibility-upload.config.json` | Upload processing configuration |

—

## 3. Supported Document Categories

| Category | Example documents |
|—|—|
| Academic | Marksheets, certificates, transcripts |
| Entrance examination | Admit cards, scorecards, rank cards |
| Age verification | Birth certificate, Class 10 certificate |
| Domicile | Domicile and residence certificates |
| Nationality | Citizenship and nationality proof |
| Reservation | Category, caste and EWS certificates |
| Disability | Valid disability certificate |
| Income | Income certificate and supporting records |
| Financial | Income and fee eligibility records |
| Course-specific | Regulatory eligibility documents |
| Other | Approved supporting documents |

Document requirements must be determined by the relevant course, institution, counselling authority, jurisdiction, and admission year.

—

## 4. Storage and Security Requirements

All eligibility documents are private applicant records.

Mandatory requirements:

- Store files outside the public web root.
- Disable public directory listing and static file access.
- Require authenticated and authorized access.
- Enforce applicant and application ownership.
- Use server-generated filenames and storage keys.
- Prevent path traversal and unauthorized file replacement.
- Validate extensions, detected MIME types and file signatures.
- Apply malware scanning before availability.
- Encrypt documents at rest and in transit.
- Generate SHA-256 checksums.
- Use atomic storage operations.
- Maintain document version history.
- Record sensitive operations in protected audit logs.

**Default upload limit:** 10 MB per document.

**Default accepted formats:** PDF, JPG, JPEG and PNG.

—

## 5. Document Lifecycle

```text
UPLOAD
  |
  v
AUTHORIZATION
  |
  v
FILE VALIDATION
  |
  v
MALWARE SCANNING
  |
  v
CHECKSUM
  |
  v
ENCRYPTION
  |
  v
PRIVATE STORAGE
  |
  v
METADATA PERSISTENCE
  |
  v
AVAILABLE
  |
  v
ELIGIBILITY REVIEW
  |
  v
VERIFIED / REJECTED / CORRECTION REQUIRED
```

Unvalidated, infected, or unscanned documents must never become available.

—

## 6. Access Control

| Role | Access |
|—|—|
| Applicant | Own eligibility documents |
| Eligibility officer | Assigned eligibility records |
| Counselling administrator | Authorized assigned records |
| Institution administrator | Assigned institutional records |
| Compliance officer | Approved audit and retention operations |
| System administrator | Infrastructure management only by default |

Every request must validate authentication, permissions, ownership, and applicable institutional scope.

Administrative roles must not automatically receive unrestricted document-content access.

—

## 7. Metadata Requirements

Each document should maintain:

- `documentId`
- `documentTypeId`
- `documentCode`
- `applicantId`
- `applicationId`
- `originalFilename`
- `storedFilename`
- `storageKey`
- `mimeType`
- `fileSizeBytes`
- `checksum`
- `uploadStatus`
- `verificationStatus`
- `uploadedBy`
- `createdAt`
- `updatedAt`

Sensitive personal information must not be unnecessarily duplicated in metadata.

—

## 8. Verification

Supported verification statuses:

- `pending`
- `under_review`
- `verified`
- `rejected`
- `correction_required`
- `expired`

Verification records must preserve the officer identifier, timestamp, remarks, and status history.

Uploading a document does not establish eligibility. Eligibility decisions must be made by authorized personnel using applicable official admission rules.

—

## 9. Retention and Backup

- Apply a separately approved retention policy.
- Support legal holds.
- Prevent unauthorized deletion.
- Preserve required audit records.
- Encrypt backups.
- Restrict backup access.
- Verify integrity during restoration.
- Apply deletion requirements to backup copies.
- Never commit production documents or backups to Git.

—

## 10. Git Policy

**Allowed:**

- README and configuration files.
- JSON schemas.
- Document catalogues.
- `.gitkeep`.

**Prohibited:**

- Real applicant certificates.
- Identity and domicile documents.
- Income and reservation certificates.
- Academic records.
- Disability records.
- Uploaded document payloads.
- Production backups.
- Encryption keys and credentials.

The root `.gitignore` must exclude actual eligibility uploads while preserving approved configuration files.

—

## 11. Implementation Checklist

- [ ] Private storage outside public web root.
- [ ] Restricted filesystem permissions.
- [ ] Authentication and authorization middleware.
- [ ] Applicant-level isolation.
- [ ] File signature and MIME validation.
- [ ] Upload size enforcement.
- [ ] Malware scanner integration.
- [ ] Encryption and key management.
- [ ] SHA-256 integrity verification.
- [ ] Atomic file storage.
- [ ] Metadata schema validation.
- [ ] Document catalogue validation.
- [ ] Verification workflow.
- [ ] Audit logging.
- [ ] Retention and deletion controls.
- [ ] Encrypted backup and recovery.
- [ ] Automated security testing.

—

## 12. Final Declaration

The `/storage/uploads/documents/eligibility/` directory is designated exclusively for private eligibility-document storage.

All applicant documents must be protected through server-side authorization, validation, malware scanning, encryption, integrity verification, and auditable lifecycle management.

This README defines architectural requirements. Actual security enforcement must be implemented by the backend and supporting infrastructure.

**Policy:** `MO-STORAGE-ELIGIBILITY-001`  
**Version:** `1.0.0`  
**Owner:** MedOrbits Global Engineering and Security
