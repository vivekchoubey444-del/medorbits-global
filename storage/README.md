# MedOrbits Storage

**Project:** MedOrbits  
**Directory:** `/storage/`  
**Document Version:** 1.0.0  
**Classification:** Internal — Data Storage Documentation

—

## 1. Purpose

The `/storage/` directory defines the local storage structure for MedOrbits application data, private documents, database backups, generated files, and temporary processing artifacts.

It provides a consistent organization for:

- Database backups.
- Student and applicant documents.
- Application attachments.
- Private administrative files.
- Generated reports and exports.
- Temporary processing data.
- Recovery artifacts.
- Operational storage.

**Important:** This directory describes the intended storage architecture. It does not automatically implement file uploads, database backups, access control, encryption, or retention policies.

## 2. Directory structure

Recommended structure:

```text
storage/
├── .gitignore
├── .gitkeep
├── README.md
│
├── backups/
│   ├── postgresql/
│   │   ├── README.md
│   │   ├── .gitignore
│   │   ├── .gitkeep
│   │   ├── dumps/
│   │   ├── wal/
│   │   ├── manifests/
│   │   ├── checksums/
│   │   ├── restore-tests/
│   │   ├── logs/
│   │   └── temporary/
│   │
│   ├── mysql/
│   └── mongodb/
│
├── uploads/
│   ├── applications/
│   ├── students/
│   ├── admissions/
│   ├── documents/
│   └── profiles/
│
├── private/
│   ├── identity/
│   ├── academic/
│   ├── financial/
│   ├── verification/
│   └── administrative/
│
├── exports/
│   ├── applications/
│   ├── admissions/
│   ├── reports/
│   └── analytics/
│
├── generated/
│   ├── certificates/
│   ├── receipts/
│   ├── reports/
│   └── documents/
│
├── temporary/
│   ├── uploads/
│   ├── processing/
│   └── conversion/
│
├── logs/
│
└── staging/
```

Directories are proposed organizational categories. Create them when the corresponding application feature is implemented.

## 3. Storage categories

| Category | Purpose | Access |
|—|—|—|
| `backups/` | Database and recovery backups. | Restricted operations access. |
| `uploads/` | User-submitted files. | Authorized application access. |
| `private/` | Sensitive documents and records. | Strictly restricted. |
| `exports/` | Generated downloadable datasets. | Authorized access. |
| `generated/` | Application-generated documents. | Controlled application access. |
| `temporary/` | Short-lived processing files. | Application and worker access. |
| `logs/` | Storage operation logs. | Restricted operations access. |
| `staging/` | Intermediate file-processing data. | Restricted processing access. |

## 4. Data classification

MedOrbits storage should distinguish between the following data categories.

### 4.1 Public data

Examples:

- Public course information.
- Published admission notices.
- Public brochures.
- Approved public reports.

Public data should normally be served through a controlled public-assets mechanism rather than exposing the entire storage directory.

### 4.2 Internal data

Examples:

- Internal operational reports.
- Non-public administrative exports.
- Internal processing metadata.

Access should be limited to authorized staff and services.

### 4.3 Confidential data

Examples:

- Student applications.
- Academic documents.
- Identity documents.
- Payment-related records.
- Verification evidence.

Use authenticated access, authorization checks, and appropriate encryption.

### 4.4 Restricted data

Examples:

- Credentials.
- Encryption keys.
- Authentication secrets.
- Highly sensitive identity information.
- Security incident evidence.

Restricted data must never be publicly served or committed to Git.

## 5. File upload requirements

All uploaded files must pass appropriate validation before permanent storage.

Required controls:

1. Authenticate the submitting user where required.
2. Verify authorization for the target resource.
3. Enforce file size limits.
4. Validate allowed extensions.
5. Verify actual file content and MIME type.
6. Generate server-controlled filenames.
7. Reject path traversal attempts.
8. Apply malware scanning where supported.
9. Store private documents outside the public web root.
10. Record file metadata.
11. Restrict download access.
12. Apply retention and deletion policies.

Never trust the original filename, browser MIME type, or file extension as proof that a file is safe.

## 6. File naming convention

Use opaque, server-generated identifiers for stored user files.

Recommended format:

```text
<document-id>.<validated-extension>
```

Example:

```text
DOC-20261218-000001.pdf
DOC-20261218-000002.jpg
```

Keep the original filename as protected metadata if it is required for user-facing downloads.

Do not use email addresses, phone numbers, identity numbers, or other personal information in storage filenames.

## 7. File metadata

Where applicable, maintain metadata in the application’s database.

Suggested fields:

| Field | Description |
|—|—|
| `id` | Unique document identifier. |
| `owner_id` | Authorized resource owner. |
| `original_name` | Original uploaded filename. |
| `stored_name` | Server-generated filename. |
| `storage_key` | Internal storage location identifier. |
| `mime_type` | Verified media type. |
| `size_bytes` | File size. |
| `checksum_sha256` | File integrity checksum. |
| `status` | Processing or verification status. |
| `created_at` | Creation timestamp. |
| `updated_at` | Last update timestamp. |

This is a suggested metadata model, not a declaration that a matching database table already exists.

## 8. Access control

Storage access must be controlled by application authorization and filesystem permissions.

Recommended controls:

- Apply least-privilege access.
- Restrict private documents to authorized users.
- Validate ownership on every document request.
- Prevent insecure direct object references (IDOR).
- Use short-lived signed URLs only when appropriate.
- Audit sensitive document access.
- Restrict administrative operations.
- Prevent directory listing.
- Do not expose internal filesystem paths.

Knowing a document identifier must never be sufficient to access a private document.

## 9. Security and encryption

Sensitive storage requires appropriate protection at rest and in transit.

Recommended controls:

- Encrypted disks or encrypted object storage.
- TLS for network transfers.
- Secure encryption-key management.
- Restricted service accounts.
- Malware scanning.
- Integrity verification.
- Access auditing.
- Secure deletion.
- Backup encryption.

Do not store encryption keys alongside the encrypted backup they protect.

## 10. Database backup integration

Database backups are maintained separately from ordinary application uploads.

Current documented PostgreSQL backup location:

```text
/storage/backups/postgresql/
```

Related documentation:

```text
/storage/backups/postgresql/README.md
```

PostgreSQL backup procedures should address:

- Logical backups.
- Physical backups where required.
- WAL archiving.
- Point-in-time recovery.
- Checksums.
- Backup manifests.
- Restoration testing.
- Retention.
- Off-site copies.

Additional database-specific directories, such as `mysql/` or `mongodb/`, should be created only when those database engines are actually used.

Do not assume the production database engine from the directory structure.

## 11. Temporary storage

Temporary files should have a defined lifecycle.

Examples:

- Multipart upload fragments.
- File conversion intermediates.
- Document preview generation.
- Import processing.
- Export preparation.

Requirements:

1. Use unique temporary filenames.
2. Restrict access.
3. Prevent execution of uploaded content.
4. Clean up abandoned files.
5. Avoid placing temporary files in public directories.
6. Handle interrupted operations.
7. Preserve files required for active recovery operations.

Temporary storage must not become an undocumented permanent document repository.

## 12. Export and generated document controls

Generated files may contain confidential information.

Before allowing downloads:

- Verify user permissions.
- Verify document ownership.
- Apply appropriate expiration.
- Avoid exposing direct filesystem paths.
- Audit sensitive downloads.
- Remove expired exports according to policy.

Generated certificates, receipts, and reports must be traceable to their originating application or transaction where appropriate.

## 13. Retention and deletion

Retention periods must be established according to business requirements, contractual obligations, and applicable law.

Consider separate retention policies for:

- Student applications.
- Academic records.
- Identity documents.
- Financial records.
- Generated certificates.
- Temporary uploads.
- Database backups.
- Operational logs.

Deletion processes should:

1. Confirm authorization.
2. Identify the exact target.
3. Check legal and operational retention requirements.
4. Record the deletion event where required.
5. Remove associated files and metadata consistently.
6. Account for backup retention and restoration behavior.

Deleting a live file does not automatically remove copies from retained backups.

## 14. Git protection

The `/storage/.gitignore` file should prevent private and generated data from being committed.

Expected exclusions include:

- Database dumps.
- Uploaded documents.
- Private files.
- Temporary files.
- Generated exports.
- Operational logs.
- Credentials.
- Recovery artifacts.

Documentation and approved `.gitkeep` placeholders may remain tracked.

Verify ignore rules:

```bash
git check-ignore -v storage/backups/postgresql/example.dump
git check-ignore -v storage/uploads/example.pdf
git status —short storage/
```

Git ignore rules do not remove previously tracked files.

## 15. Filesystem permissions

Apply restrictive filesystem permissions appropriate to the deployment environment.

Example Linux approach:

```bash
chmod 750 storage
chmod 750 storage/backups
chmod 750 storage/backups/postgresql
```

The actual owner, group, and permissions must be determined by the deployment architecture.

Do not grant unrestricted write access to the web server or all system users.

## 16. Monitoring

Monitor:

- Available disk space.
- Storage growth.
- Failed uploads.
- Failed downloads.
- Backup completion.
- Checksum verification.
- Malware scanning failures.
- Failed cleanup jobs.
- Unauthorized access attempts.
- Storage permission errors.

Set alerts for storage capacity and backup failures.

## 17. Disaster recovery

A production recovery plan should include:

1. Identify the affected storage system.
2. Contain unauthorized access if applicable.
3. Preserve incident evidence.
4. Identify the most recent verified recovery point.
5. Verify backup integrity.
6. Restore into an isolated environment.
7. Validate recovered records and files.
8. Confirm application connectivity.
9. Obtain authorization before production cutover.
10. Document recovery results.

Do not assume that restoring the database alone restores uploaded documents. Database metadata and file storage must be recovered consistently.

## 18. Production architecture considerations

Local filesystem storage may be appropriate for development or specific controlled deployments.

For distributed production environments, evaluate:

- Private object storage.
- Persistent volumes.
- Encrypted remote backups.
- Multi-instance access.
- Lifecycle policies.
- Storage replication.
- Signed download URLs.
- Disaster recovery regions.

The chosen architecture must support the application’s availability and recovery objectives.

## 19. Storage readiness checklist

### Security

- [ ] Private storage is outside the public web root.
- [ ] Filesystem permissions are restricted.
- [ ] Upload validation is implemented.
- [ ] Document ownership is verified.
- [ ] Path traversal protection is implemented.
- [ ] Sensitive files are encrypted where required.
- [ ] Secrets are stored separately.

### Reliability

- [ ] Backup procedures are documented.
- [ ] Backup integrity is verified.
- [ ] Restore procedures are tested.
- [ ] Storage capacity is monitored.
- [ ] Temporary-file cleanup is implemented.
- [ ] Database and file recovery are coordinated.

### Repository hygiene

- [ ] `/storage/.gitignore` exists.
- [ ] `/storage/.gitkeep` exists.
- [ ] No private documents are tracked.
- [ ] No production database dumps are tracked.
- [ ] No credentials are committed.

—

## 20. Important limitations

This README defines the intended storage architecture and operating standards.

It does not itself implement:

- Upload APIs.
- Download authorization.
- File scanning.
- Encryption.
- Database backups.
- Backup scheduling.
- Storage replication.
- Retention automation.
- Disaster recovery automation.

Each capability must be implemented, configured, and tested separately.

—

**Maintained by:** MedOrbits Project Maintainers  
**Directory:** `/storage/`  
**End of document**
