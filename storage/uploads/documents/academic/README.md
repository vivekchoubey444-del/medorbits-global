# Academic Documents Storage

**Project:** MedOrbits Global  
**Directory:** `storage/uploads/documents/academic/`  
**Version:** 3.0.0  
**Policy:** MO-STORAGE-ACADEMIC-003  
**Classification:** Confidential — Personal Academic Records

—

## 1. Purpose

This directory defines the storage location for academic documents uploaded through MedOrbits Global.

All academic document categories use individual files and configuration files directly within this directory. Do not create category-specific subdirectories.

## 2. Supported Document Categories

- Class 10 marksheets and certificates.
- Class 12 marksheets and certificates.
- Diploma certificates and marksheets.
- Undergraduate and postgraduate degrees.
- Academic transcripts and consolidated marksheets.
- School leaving and transfer certificates.
- Migration certificates.
- Bonafide and study certificates.
- Equivalence and recognition certificates.
- Other authorized academic documents.

## 3. File-Based Directory Structure

Use individual files instead of folders.

```text
academic/
├── .gitkeep
├── README.md
├── academic-document.schema.json
├── academic-document-types.json
├── academic-upload.config.json
├── academic-validation.config.json
├── academic-security.config.json
├── academic-retention.config.json
├── academic-metadata.schema.json
├── academic-verification.schema.json
├── academic-file-naming.config.json
├── academic-mime-types.json
├── academic-size-limits.json
├── academic-access-control.config.json
├── academic-audit.config.json
├── academic-checksum.config.json
└── academic-storage.config.json
```

These are proposed application configuration and schema files. Create and maintain them according to the actual application architecture.

**Directory rule:** Do not create `secondary/`, `diploma/`, `undergraduate/`, `transcripts/` or other category folders.

## 4. File Naming Convention

Use server-generated filenames for uploaded documents.

Recommended pattern:

```text
ACADEMIC-{USER_ID}-{DOCUMENT_TYPE}-{UTC_TIMESTAMP}-{UUID}.{EXT}
```

Requirements:

- Generate filenames on the server.
- Validate document-type identifiers.
- Prevent path traversal and filename collisions.
- Store original filenames as controlled metadata when necessary.
- Do not expose internal storage paths.

## 5. Supported Formats

Configure permitted formats explicitly.

| Format | Purpose |
|—|—|
| PDF | Certificates, marksheets and transcripts |
| JPG / JPEG | Scanned documents |
| PNG | Scanned documents and images |

Validate file signatures and actual content. Do not rely exclusively on extensions or client-provided MIME types.

## 6. Security Requirements

- Require authentication for uploads and retrieval.
- Enforce ownership and role-based authorization.
- Validate file size, extension, MIME type and file signature.
- Scan files for malware before processing.
- Generate server-side filenames.
- Reject executable and unauthorized file types.
- Keep uploaded documents outside the public web root.
- Encrypt data in transit and at rest where supported.
- Protect download endpoints.
- Maintain access and modification audit records.
- Apply retention and secure-deletion policies.
- Never expose documents through predictable public URLs.

## 7. Metadata Management

Maintain metadata separately from document binaries.

Recommended fields:

- Document ID.
- User ID.
- Document category.
- Academic level.
- Original filename.
- Generated storage filename.
- MIME type.
- File size.
- SHA-256 checksum.
- UTC upload timestamp.
- Verification status.
- Verification timestamp.
- Reviewer ID, where applicable.
- Retention and deletion status.

## 8. Verification Lifecycle

```text
UPLOADED
   |
   v
PENDING_VALIDATION
   |
   v
SECURITY_SCAN
   |
   v
PENDING_REVIEW
   |
   +——> VERIFIED
   |
   +——> REJECTED
   |
   +——> REQUIRES_CORRECTION
```

Only authorized personnel or approved workflows may change verification status.

## 9. Backup and Recovery

- Include academic documents in approved encrypted backups.
- Maintain separate backup access controls.
- Generate SHA-256 checksums.
- Maintain backup manifests and audit records.
- Test restoration procedures periodically.
- Apply retention requirements to backup copies.
- Never commit production documents or backup archives to Git.

## 10. Git Repository Policy

Permitted repository files:

- README.md
- .gitkeep
- Approved non-sensitive schemas.
- Approved non-sensitive configuration examples.

Prohibited repository content:

- Actual user academic documents.
- Personal certificates and marksheets.
- Production upload archives.
- Unencrypted backups.
- Private metadata and credentials.
- Authentication tokens and secrets.

Git ignore rules do not remove previously tracked files. Review tracked files and repository history separately.

## 11. Operational Responsibilities

Application developers are responsible for implementing upload validation, authorization, malware scanning and secure storage.

Administrators and reviewers must access documents only for legitimate operational purposes and within their assigned permissions.

Users must be informed about document collection, usage, retention and deletion through the applicable privacy notice.

## 12. Maintenance

Review the implementation when document categories, permitted formats, upload limits, access policies, retention requirements or backup architecture change.

—

**Document classification:** Confidential  
**Storage policy:** MO-STORAGE-ACADEMIC-003  
**Status:** Directory documentation  
**Structure:** File-based; no category subdirectories.
