# MedOrbits Global — Storage Architecture

**Project:** MedOrbits Global  
**Directory:** `/storage/`  
**Document Version:** 3.0.0  
**Policy:** `MO-STORAGE-ARCHITECTURE-003`  
**Classification:** Internal — Data Storage Documentation  
**Status:** Active Documentation  
**Owner:** MedOrbits Global Engineering

—

## 1. Purpose

The `/storage/` directory defines the architecture and governance requirements for application-managed files, private documents, database backups, generated resources, temporary processing artifacts and operational recovery data.

It establishes a consistent storage framework for:

- Database backups and recovery artifacts.
- Student and applicant documents.
- Application attachments.
- Identity and academic documents.
- Private administrative records.
- Generated reports and exports.
- Certificates and payment receipts.
- Temporary upload and processing data.
- File-validation and quarantine workflows.
- Operational logs and storage metadata.
- Disaster recovery and restoration activities.

This architecture is designed to support secure, maintainable and scalable storage operations across MedOrbits application services.

**Implementation boundary:** This document describes intended architecture and governance. It does not independently implement uploads, backups, encryption, authorization, malware scanning, replication or retention enforcement.

—

## 2. Architecture Principles

All storage implementations should follow these principles:

1. **Least privilege:** Grant only the permissions required for each operation.
2. **Data isolation:** Enforce user, tenant and resource boundaries.
3. **Privacy by design:** Minimize unnecessary storage of personal information.
4. **Defense in depth:** Combine application authorization, filesystem permissions, validation and encryption.
5. **Integrity:** Detect incomplete, corrupted or inconsistent files.
6. **Recoverability:** Maintain verified backup and restoration procedures.
7. **Lifecycle management:** Define creation, processing, access, retention and deletion.
8. **Traceability:** Record important storage operations.
9. **Backend independence:** Avoid coupling business logic to physical storage paths.
10. **Operational observability:** Monitor storage health, capacity and failures.

—

## 3. Directory Structure

The following is the recommended logical structure.

```text
storage/
├── .gitignore
├── .gitkeep
├── README.md
│
├── backups/
│   ├── README.md
│   ├── .gitkeep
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
│   ├── mysql/
│   └── mongodb/
│
├── uploads/
│   ├── README.md
│   ├── .gitkeep
│   ├── temporary/
│   ├── quarantine/
│   └── documents/
│
├── private/
│   ├── README.md
│   ├── .gitkeep
│   ├── identity/
│   ├── academic/
│   ├── financial/
│   ├── verification/
│   └── administrative/
│
├── exports/
│   ├── README.md
│   ├── .gitkeep
│   ├── applications/
│   ├── admissions/
│   ├── reports/
│   └── analytics/
│
├── generated/
│   ├── README.md
│   ├── .gitkeep
│   ├── certificates/
│   ├── receipts/
│   ├── reports/
│   └── documents/
│
├── temporary/
│   ├── README.md
│   ├── .gitkeep
│   ├── uploads/
│   ├── processing/
│   └── conversion/
│
├── quarantine/
│   ├── README.md
│   └── .gitkeep
│
├── metadata/
│   ├── README.md
│   └── .gitkeep
│
├── logs/
│   ├── README.md
│   └── .gitkeep
│
└── staging/
    ├── README.md
    └── .gitkeep
```

Directories are organizational recommendations. Create them when the corresponding capability is implemented.

Database-specific directories must reflect actual deployed database engines. Their presence does not indicate that a database engine is configured or active.

### 3.1 Directory ownership

| Directory | Primary responsibility | Recommended access |
|—|—|—|
| `backups/` | Backup and recovery | Restricted operations |
| `uploads/` | User-submitted files | Authorized application |
| `private/` | Sensitive application documents | Strictly restricted |
| `exports/` | Downloadable exports | Authorized application |
| `generated/` | Generated certificates and documents | Controlled application |
| `temporary/` | Short-lived processing artifacts | Application and workers |
| `quarantine/` | Suspicious or unverified files | Restricted security |
| `metadata/` | Storage metadata and indexes | Restricted application |
| `logs/` | Storage diagnostics | Restricted operations |
| `staging/` | Intermediate processing data | Restricted processing |

### 3.2 Directory creation policy

- Create directories through deployment provisioning or controlled application initialization.
- Do not assume that a directory exists merely because it appears in this document.
- Do not create production storage directories with unrestricted permissions.
- Do not use directory names as a substitute for data classification.
- Maintain a documented owner for each operational storage category.

—

## 4. Storage Categories and Data Classification

### 4.1 Public data

Examples:

- Published course information.
- Public admission notices.
- Approved brochures.
- Publicly available reports.
- Approved website assets.

Public data should normally be served through a controlled public-assets mechanism rather than exposing the entire storage directory.

### 4.2 Internal data

Examples:

- Internal operational reports.
- Non-sensitive administrative exports.
- Processing metadata.
- Internal system documentation.

Access must be limited to authorized staff and services.

### 4.3 Confidential data

Examples:

- Student applications.
- Academic documents.
- Identity documents.
- Payment-related records.
- Verification evidence.
- Private applicant correspondence.

Apply authenticated access, resource authorization, appropriate encryption and audit logging.

### 4.4 Restricted data

Examples:

- Authentication secrets.
- Encryption keys.
- Private credentials.
- Highly sensitive identity information.
- Security incident evidence.

Restricted data must never be publicly served or committed to Git.

### 4.5 Classification requirements

Every storage workflow should determine:

1. Data classification.
2. Authorized owner.
3. Permitted access roles.
4. Tenant or organizational boundary.
5. Storage location.
6. Encryption requirements.
7. Retention requirements.
8. Deletion requirements.
9. Audit requirements.
10. Backup and recovery requirements.

Classification should be recorded in the document metadata where applicable.

—

## 5. File Upload Requirements

All uploaded files must pass appropriate validation before permanent storage.

Required controls:

1. Authenticate the submitting user where required.
2. Verify authorization for the target resource.
3. Enforce configurable file-size limits.
4. Validate allowed file extensions.
5. Verify actual file content and detected MIME type.
6. Inspect file signatures where supported.
7. Generate server-controlled storage identifiers.
8. Reject path traversal attempts.
9. Apply malware scanning where supported.
10. Store private documents outside the public web root.
11. Record relevant file metadata.
12. Restrict download and preview access.
13. Apply retention and deletion policies.
14. Handle interrupted uploads safely.
15. Prevent conflicting upload operations where necessary.
16. Record validation and processing outcomes.

Never trust the original filename, browser-provided MIME type or file extension as proof that a file is safe.

### 5.1 Upload lifecycle

```text
UPLOAD REQUEST
      |
      v
AUTHENTICATION
      |
      v
AUTHORIZATION
      |
      v
SIZE AND FORMAT VALIDATION
      |
      v
TEMPORARY STORAGE
      |
      v
CONTENT INSPECTION
      |
      v
MALWARE SCANNING
      |
      v
QUARANTINE OR APPROVAL
      |
      v
PERMANENT STORAGE
      |
      v
METADATA REGISTRATION
      |
      v
AUTHORIZED ACCESS
```

A completed upload must not automatically become downloadable.

### 5.2 Upload state model

Recommended lifecycle states:

| State | Meaning |
|—|—|
| `initiated` | Upload request accepted |
| `uploading` | Data transfer in progress |
| `uploaded` | Temporary upload completed |
| `validating` | File validation in progress |
| `scanning` | Security inspection in progress |
| `quarantined` | File isolated for security review |
| `approved` | File passed required checks |
| `stored` | File promoted to managed storage |
| `rejected` | File failed validation or security requirements |
| `failed` | Processing failed |
| `deleted` | File has been deleted |

Actual application status names may differ, but transitions must be explicitly defined.

### 5.3 Upload failure handling

- Do not mark incomplete uploads as successful.
- Prevent partial files from entering permanent storage.
- Clean up abandoned temporary uploads.
- Preserve security evidence where required.
- Make retry operations safe and idempotent.
- Avoid duplicate document creation during network retries.

—

## 6. File Naming Convention

Use opaque, server-generated identifiers for stored user files.

Recommended format:

```text
<DOCUMENT-ID>.<VALIDATED-EXTENSION>
```

Examples:

```text
DOC-20261218-000001.pdf
DOC-20261218-000002.jpg
DOC-20261218-000003.png
```

### 6.1 Naming requirements

- Use unique identifiers.
- Use validated extensions.
- Avoid user-controlled filesystem paths.
- Avoid personally identifiable information in filenames.
- Prevent filename collisions.
- Keep storage identifiers independent of original filenames.
- Do not use predictable identifiers as authorization credentials.

The original filename may be retained as protected metadata when required for user-facing downloads.

### 6.2 Prohibited filename information

Do not include:

- Email addresses.
- Phone numbers.
- Aadhaar or other identity numbers.
- Passport numbers.
- Full residential addresses.
- Passwords or authentication tokens.
- Sensitive personal details.

### 6.3 Storage identifier requirements

A storage identifier should:

- Be unique within its defined namespace.
- Be immutable after creation where practical.
- Be independent of the user’s original filename.
- Not grant access by itself.
- Be safe for use as an internal metadata reference.

—

## 7. File Metadata and Integrity

Maintain file metadata in the application database or a dedicated metadata service.

Suggested fields:

| Field | Description |
|—|—|
| `id` | Unique document identifier |
| `owner_id` | Authorized resource owner |
| `tenant_id` | Tenant or organizational boundary |
| `application_id` | Related application, where applicable |
| `document_type` | Document classification |
| `original_name` | Original uploaded filename |
| `stored_name` | Server-generated filename |
| `storage_key` | Internal storage location identifier |
| `mime_type` | Verified media type |
| `size_bytes` | File size |
| `checksum_sha256` | File integrity checksum |
| `status` | Processing or verification status |
| `classification` | Data classification |
| `created_at` | Creation timestamp |
| `updated_at` | Last update timestamp |
| `deleted_at` | Logical deletion timestamp, where applicable |

This is a suggested metadata model, not a declaration that a matching database table already exists.

### 7.1 Metadata integrity

- Validate metadata before persistence.
- Keep metadata and physical file state consistent.
- Use database transactions where applicable.
- Record file replacement and deletion events.
- Avoid storing unnecessary sensitive information.
- Reconcile orphaned files and missing file references.
- Do not treat a checksum as proof of authenticity or malware-free content.

### 7.2 File integrity verification

Where appropriate:

1. Calculate the checksum after successful storage.
2. Persist the checksum with document metadata.
3. Verify it during integrity checks or restoration.
4. Record checksum mismatches.
5. Isolate corrupted files.
6. Investigate unexpected modifications.

A checksum verifies content consistency against a known value; it does not establish that the original content was trustworthy.

### 7.3 Metadata and file consistency

The application must handle failures between database and storage operations.

Recommended approach:

- Use explicit processing states.
- Avoid assuming filesystem writes participate in database transactions.
- Use compensating cleanup operations.
- Record incomplete operations for reconciliation.
- Make retry operations idempotent.
- Run periodic orphan-file and missing-file checks.

—

## 8. Access Control and Tenant Isolation

Storage access must be controlled through application authorization and filesystem permissions.

Recommended controls:

- Apply least-privilege access.
- Restrict private documents to authorized users.
- Validate ownership on every document request.
- Enforce tenant isolation.
- Prevent insecure direct object references (IDOR).
- Use short-lived signed URLs only when appropriate.
- Audit sensitive document access.
- Restrict administrative operations.
- Prevent directory listing.
- Avoid exposing internal filesystem paths.
- Revalidate authorization during sensitive file operations.

Knowing a document identifier must never be sufficient to access a private document.

### 8.1 Authorization requirements

Authorization should consider:

- Authenticated identity.
- User role and permissions.
- Tenant membership.
- Document ownership.
- Resource association.
- Document classification.
- Requested operation.
- Document lifecycle status.

### 8.2 Supported operations

Access control should distinguish between:

- Upload.
- Read.
- Download.
- Preview.
- Replace.
- Move.
- Approve.
- Quarantine.
- Restore.
- Delete.
- Export.

Permission to view a document does not automatically grant permission to replace or delete it.

### 8.3 Tenant isolation

For multi-tenant workflows:

- Verify tenant ownership using trusted server-side context.
- Do not rely on tenant identifiers supplied by clients.
- Scope metadata queries to the authorized tenant.
- Validate ownership before storage retrieval.
- Prevent cross-tenant path construction.
- Test access boundaries across all storage operations.

—

## 9. Security and Encryption

Sensitive storage requires appropriate protection at rest and in transit.

Recommended controls:

- Encrypted disks or encrypted object storage.
- TLS for network transfers.
- Secure encryption-key management.
- Restricted service accounts.
- Malware scanning.
- Integrity verification.
- Access auditing.
- Secure deletion procedures.
- Backup encryption.
- Secure temporary-file handling.
- Dependency and storage-service security reviews.

### 9.1 Encryption requirements

Encryption implementation should define:

- Approved encryption algorithms.
- Key generation.
- Key storage.
- Key rotation.
- Key revocation.
- Recovery procedures.
- Access auditing.
- Encryption failure handling.

Do not store encryption keys alongside the encrypted backup they protect.

Do not hardcode encryption keys in source code, configuration files, container images or repository history.

### 9.2 Application security

Storage security must be integrated with:

- Authentication.
- Authorization.
- Input validation.
- Session security.
- Tenant isolation.
- Audit logging.
- API rate limiting.
- Secure error handling.

### 9.3 Malware scanning

Where scanning is required:

- Scan before promoting files to approved storage.
- Treat scanner failures according to an explicit fail-safe policy.
- Do not silently approve files when scanning is unavailable.
- Restrict access to quarantined files.
- Record scanner results and processing status.
- Define controlled manual-review procedures.

—

## 10. Database Backup Integration

Database backups are maintained separately from ordinary application uploads.

Documented PostgreSQL backup location:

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
- Backup encryption.
- Recovery authorization.

### 10.1 Database engine separation

Additional directories may include:

```text
/storage/backups/mysql/
/storage/backups/mongodb/
```

Create these only when the corresponding database engine is actually used.

Do not assume the production database engine from the directory structure.

### 10.2 Backup consistency

Database backups and uploaded-file backups must be coordinated when application records reference stored documents.

A recovery operation must avoid:

- Restoring database metadata that references missing files.
- Restoring files without corresponding application records.
- Restoring incompatible document versions.
- Mixing backup generations without a documented recovery procedure.

### 10.3 Backup verification

Verification should include:

- Backup file existence.
- Expected file size.
- Checksum verification.
- Backup completion status.
- Database-specific integrity checks.
- Restoration into an isolated environment.
- Application-level consistency checks.

A successful backup command does not prove that a backup is recoverable.

### 10.4 Backup manifest

A backup manifest may record:

- Backup identifier.
- Database engine.
- Source environment identifier.
- Backup type.
- Creation timestamp.
- Backup completion status.
- Artifact storage key.
- Artifact size.
- Checksum algorithm and value.
- Encryption status.
- Application release identifier.
- Recovery dependencies.

Manifests must not contain passwords, tokens or encryption keys.

—

## 11. Temporary Storage and Processing

Temporary files should have a defined lifecycle.

Examples:

- Multipart upload fragments.
- File conversion intermediates.
- Document preview generation.
- Import processing.
- Export preparation.
- Thumbnail generation.
- Malware scanning intermediates.

Requirements:

1. Use unique temporary filenames.
2. Restrict access.
3. Prevent execution of uploaded content.
4. Clean up abandoned files.
5. Avoid placing temporary files in public directories.
6. Handle interrupted operations.
7. Preserve files required for active recovery operations.
8. Prevent collisions between concurrent processing jobs.
9. Track processing ownership where necessary.
10. Apply expiration and cleanup monitoring.

Temporary storage must not become an undocumented permanent document repository.

### 11.1 Cleanup safety

Cleanup operations must:

- Use an explicitly configured storage root.
- Reject unsafe paths.
- Avoid following unintended symbolic links.
- Exclude active processing resources.
- Respect legal holds.
- Record cleanup outcomes.
- Support dry-run verification where appropriate.

### 11.2 Processing isolation

Where possible:

- Separate file conversion from application request handling.
- Use restricted worker identities.
- Apply CPU, memory and execution-time limits.
- Prevent converted content from overwriting original documents.
- Validate generated output before publication.
- Keep processing artifacts private until approved.

—

## 12. Quarantine Management

Quarantine storage is reserved for files that:

- Fail security validation.
- Fail malware scanning.
- Contain unsupported or suspicious content.
- Require manual security review.
- Cannot be safely processed.

Requirements:

- Restrict quarantine access.
- Prevent ordinary download and preview operations.
- Preserve security-relevant metadata.
- Record quarantine reasons.
- Audit manual review operations.
- Define retention and deletion policies.
- Prevent automatic promotion without successful review.

Quarantine release must be an authorized operation with a recorded decision.

—

## 13. Export and Generated Document Controls

Generated files may contain confidential information.

Before allowing downloads:

- Verify user permissions.
- Verify document ownership.
- Apply appropriate expiration.
- Avoid exposing direct filesystem paths.
- Audit sensitive downloads.
- Remove expired exports according to policy.
- Validate generated document integrity.
- Prevent unauthorized document replacement.

Generated certificates, receipts and reports must be traceable to their originating application or transaction where appropriate.

### 13.1 Generated document categories

```text
generated/
├── certificates/
├── receipts/
├── reports/
└── documents/
```

### 13.2 Export lifecycle

```text
REQUEST
   |
   v
AUTHORIZATION
   |
   v
DATA SELECTION
   |
   v
DOCUMENT GENERATION
   |
   v
VALIDATION
   |
   v
PRIVATE STORAGE
   |
   v
CONTROLLED DOWNLOAD
   |
   v
EXPIRATION OR RETENTION
```

### 13.3 Export security

- Restrict bulk exports.
- Limit export size and frequency.
- Avoid embedding secrets in exported documents.
- Apply appropriate access expiration.
- Protect generated archives.
- Prevent unauthorized cross-tenant exports.
- Audit sensitive export creation and retrieval.

—

## 14. Retention and Deletion

Retention periods must be established according to business requirements, contractual obligations and applicable law.

Consider separate retention policies for:

- Student applications.
- Academic records.
- Identity documents.
- Financial records.
- Generated certificates.
- Temporary uploads.
- Database backups.
- Operational logs.
- Security incident evidence.
- Export files.

### 14.1 Deletion requirements

Deletion processes should:

1. Confirm authorization.
2. Identify the exact target.
3. Check legal and operational retention requirements.
4. Check for active legal holds.
5. Record the deletion event where required.
6. Remove associated files and metadata consistently.
7. Account for backup retention and restoration behavior.
8. Verify the deletion outcome.
9. Handle failed deletions safely.

Deleting a live file does not automatically remove copies from retained backups.

### 14.2 Deletion lifecycle

Where appropriate, use:

- Active.
- Pending deletion.
- Soft deleted.
- Retention expired.
- Permanently deleted.

The lifecycle must be implemented consistently across application metadata and physical storage.

### 14.3 Retention policy register

Maintain a separate, approved retention policy identifying:

| Data category | Retention owner | Retention period | Deletion method |
|—|—|—|—|
| Student documents | Designated data owner | To be defined | Approved deletion workflow |
| Identity documents | Designated data owner | To be defined | Restricted deletion workflow |
| Financial records | Designated data owner | To be defined | Policy-controlled deletion |
| Temporary uploads | Application operations | Configured expiration | Automated cleanup |
| Generated exports | Application operations | Configured expiration | Automated cleanup |
| Database backups | Database operations | Approved backup policy | Backup lifecycle management |
| Security evidence | Security owner | Incident-specific policy | Controlled disposition |

Do not invent retention durations. Establish them through approved legal, operational and business requirements.

—

## 15. Git Protection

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
- Quarantined files.
- Runtime metadata.

Documentation and approved `.gitkeep` placeholders may remain tracked.

### 15.1 Git validation

Run from the repository root:

```bash
git check-ignore -v storage/backups/postgresql/example.dump
git check-ignore -v storage/uploads/example.pdf
git check-ignore -v storage/private/identity/document.png
git check-ignore -v storage/temporary/example.tmp
git check-ignore -v storage/quarantine/suspicious.pdf
```

Check repository status:

```bash
git status —short storage/
```

Inspect ignored files:

```bash
git status —short —ignored storage/
```

Verify documentation and placeholders:

```bash
git check-ignore -v —no-index storage/README.md
git check-ignore -v —no-index storage/.gitkeep
git check-ignore -v —no-index storage/uploads/README.md
```

Git ignore rules do not remove previously tracked files.

For a file already tracked by Git, removing it from the index requires a separate operation, for example:

```bash
git rm —cached — storage/path/to/file
```

Do not execute this command against production data or important files without verifying the exact target.

If sensitive files were committed previously, repository-history remediation may also be necessary. Adding an ignore rule does not remove sensitive content from Git history.

—

## 16. Filesystem Permissions

Apply restrictive filesystem permissions appropriate to the deployment environment.

Example Linux approach:

```bash
chmod 750 storage
chmod 750 storage/backups
chmod 750 storage/private
chmod 750 storage/uploads
chmod 750 storage/quarantine
```

The actual owner, group and permissions must be determined by the deployment architecture.

### 16.1 Permission requirements

- Use dedicated service accounts where practical.
- Grant only required read and write permissions.
- Separate backup access from application upload access.
- Restrict administrative operations.
- Prevent execution of uploaded content.
- Avoid unrestricted write access.
- Avoid world-readable private documents.
- Restrict access to encryption keys and credentials.

Example ownership configuration:

```bash
chown -R medorbits:medorbits storage
```

Replace the example account and group with verified deployment identities.

Do not apply recursive ownership or permission changes without reviewing the target directory and deployment requirements.

### 16.2 Deployment considerations

Filesystem permissions must account for:

- Container user identities.
- Persistent volume ownership.
- Shared worker access.
- Backup service access.
- Host operating system.
- Storage provider permissions.
- Deployment automation.

—

## 17. Monitoring and Observability

Monitor the following storage operations:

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
- Quarantine growth.
- File-processing failures.
- Orphaned storage objects.
- Failed restoration tests.

### 17.1 Alerting

Define alerts for:

- Critical disk capacity.
- Backup failures.
- Repeated unauthorized access.
- Storage service unavailability.
- Unexpected storage growth.
- Malware scanning failures.
- Failed retention jobs.
- Missing backup artifacts.
- Repeated integrity failures.
- Unusual bulk download activity.

### 17.2 Logging requirements

Storage logs should include appropriate operational context:

- Operation type.
- Result.
- Timestamp.
- Correlation identifier.
- Authorized actor reference.
- Resource reference.
- Failure category.

Do not log:

- Document contents.
- Passwords.
- Access tokens.
- Encryption keys.
- Unnecessary personal information.
- Full sensitive document paths.

### 17.3 Operational metrics

Where applicable, expose:

- Upload success rate.
- Upload processing duration.
- Storage utilization.
- Backup success rate.
- Restore test success rate.
- Quarantine volume.
- Cleanup failure rate.
- Integrity verification failure rate.

—

## 18. Disaster Recovery

A production recovery plan should include:

1. Identify the affected storage system.
2. Contain unauthorized access if applicable.
3. Preserve incident evidence.
4. Identify the most recent verified recovery point.
5. Verify backup integrity.
6. Restore into an isolated environment.
7. Validate recovered records and files.
8. Confirm application connectivity.
9. Verify authorization and tenant isolation.
10. Obtain authorization before production cutover.
11. Document recovery results.

### 18.1 Recovery planning

| Recovery metric | Meaning |
|—|—|
| RPO | Maximum acceptable data loss measured in time |
| RTO | Target time to restore service |
| Backup frequency | How often backups are created |
| Retention | How long recovery points are preserved |
| Recovery scope | Database, files, metadata or complete application |

Actual values must be defined by the project and deployment owners.

### 18.2 Recovery consistency

Do not assume that restoring the database alone restores uploaded documents.

Database metadata, uploaded files, generated documents and associated storage metadata must be recovered consistently.

### 18.3 Recovery testing

Recovery tests should be:

- Performed in an isolated environment.
- Authorized and documented.
- Based on verified backup artifacts.
- Checked for data integrity.
- Checked for application consistency.
- Recorded with actual recovery duration.
- Repeated at a defined operational interval.

### 18.4 Recovery authorization

Production restoration must have:

- An identified incident or recovery reason.
- An authorized operator.
- A documented recovery point.
- Verified backup artifacts.
- A rollback or contingency plan.
- Recorded validation results.

—

## 19. Production Storage Architecture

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
- Storage capacity scaling.
- Object versioning.
- Access auditing.

### 19.1 Storage abstraction

Application code should ideally use a storage service abstraction rather than embedding filesystem paths throughout controllers and business logic.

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
list()
```

The implementation should enforce authorization and classification requirements independently of the storage backend.

### 19.2 Storage adapter responsibilities

A storage adapter should define:

- Backend initialization.
- Object creation.
- Object retrieval.
- Object deletion.
- Metadata retrieval.
- Integrity verification.
- Error handling.
- Retry behavior.
- Resource cleanup.

Business logic should not assume that every backend supports identical filesystem operations.

### 19.3 Environment configuration

Recommended configuration keys:

```text
STORAGE_DRIVER
STORAGE_ROOT
STORAGE_PRIVATE_ROOT
STORAGE_PUBLIC_ROOT
STORAGE_TEMP_ROOT
STORAGE_QUARANTINE_ROOT
STORAGE_MAX_UPLOAD_BYTES
STORAGE_ALLOWED_MIME_TYPES
STORAGE_RETENTION_DAYS
STORAGE_ENCRYPTION_ENABLED
STORAGE_QUARANTINE_ENABLED
```

These are configuration recommendations, not automatically active settings.

Production paths and storage credentials must be explicitly configured and validated during application startup.

### 19.4 Configuration validation

Startup validation should check:

- Required configuration values.
- Storage backend availability.
- Directory existence where required.
- Directory permissions.
- Storage capacity where measurable.
- Encryption configuration.
- Quarantine configuration.
- Upload size limits.
- Allowed file types.

Do not silently fall back to public or unrestricted storage when private storage initialization fails.

—

## 20. Storage Readiness Checklist

### 20.1 Security

- [ ] Private storage is outside the public web root.
- [ ] Filesystem permissions are restricted.
- [ ] Upload validation is implemented.
- [ ] Document ownership is verified.
- [ ] Tenant isolation is enforced.
- [ ] Path traversal protection is implemented.
- [ ] Sensitive files are encrypted where required.
- [ ] Secrets are stored separately.
- [ ] Malware scanning is configured where required.
- [ ] Quarantine workflows are implemented.
- [ ] Sensitive document access is audited.
- [ ] Direct filesystem exposure is prevented.

### 20.2 Reliability

- [ ] Backup procedures are documented.
- [ ] Backup integrity is verified.
- [ ] Restore procedures are tested.
- [ ] Storage capacity is monitored.
- [ ] Temporary-file cleanup is implemented.
- [ ] Database and file recovery are coordinated.
- [ ] Retention rules are defined.
- [ ] Failed processing operations are recoverable.
- [ ] Storage metadata reconciliation is available.
- [ ] Recovery authorization is documented.

### 20.3 Repository hygiene

- [ ] `/storage/.gitignore` exists.
- [ ] `/storage/.gitkeep` exists.
- [ ] No private documents are tracked.
- [ ] No production database dumps are tracked.
- [ ] No credentials are committed.
- [ ] Generated runtime files are excluded.
- [ ] Ignore rules have been verified.
- [ ] Existing tracked sensitive files have been reviewed.
- [ ] Repository history has been reviewed for exposed secrets where appropriate.

### 20.4 Operations

- [ ] Storage ownership is configured.
- [ ] Storage permissions are reviewed.
- [ ] Backup monitoring is configured.
- [ ] Capacity alerts are configured.
- [ ] Recovery objectives are documented.
- [ ] Recovery tests are recorded.
- [ ] Retention jobs are monitored.
- [ ] Operational responsibilities are assigned.
- [ ] Storage failures have defined escalation procedures.

—

## 21. Operational Responsibilities

Assign ownership for each operational area.

| Responsibility | Suggested owner |
|—|—|
| Upload processing | Backend engineering |
| Document authorization | Application security |
| Storage infrastructure | Infrastructure operations |
| Database backups | Database operations |
| Encryption and keys | Security operations |
| Retention and deletion | Designated data owner |
| Malware scanning | Security operations |
| Monitoring and alerting | Infrastructure operations |
| Recovery approval | Authorized operations owner |
| Architecture maintenance | Engineering maintainers |

These are suggested responsibilities. Actual personnel and ownership must be assigned by the project.

—

## 22. Important Limitations and Governance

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
- Storage monitoring.
- Filesystem permission enforcement.

Each capability must be implemented, configured and tested separately.

### 22.1 Change management

Changes to storage architecture should:

1. Identify affected storage categories.
2. Assess confidentiality and integrity risks.
3. Review access-control implications.
4. Review retention and recovery implications.
5. Update related documentation.
6. Update application configuration.
7. Add or update automated tests.
8. Obtain appropriate review before production deployment.

### 22.2 Documentation maintenance

Review this document whenever:

- A new storage category is introduced.
- A database engine changes.
- The backup architecture changes.
- A storage provider changes.
- File classification requirements change.
- Retention requirements change.
- Recovery procedures change.
- Security requirements change.
- Storage configuration or ownership changes.

### 22.3 Related documentation

| File | Responsibility |
|—|—|
| `/storage/.gitignore` | Git exclusion policy |
| `/storage/.gitkeep` | Directory preservation and governance marker |
| `/storage/uploads/README.md` | Upload storage requirements |
| `/storage/backups/README.md` | Backup storage governance |
| `/storage/backups/postgresql/README.md` | PostgreSQL backup and recovery |
| `/storage/backups/postgresql/.gitignore` | PostgreSQL backup artifact exclusions |

—

## 23. Validation Commands

Run from the repository root.

### Git formatting and status

```bash
git diff —check
git status —short storage/
```

### Ignore policy checks

```bash
git check-ignore -v storage/uploads/documents/sample.pdf
git check-ignore -v storage/private/identity/document.png
git check-ignore -v storage/backups/postgresql/example.dump
git check-ignore -v storage/temporary/example.tmp
git check-ignore -v storage/quarantine/suspicious.pdf
```

### Documentation and placeholder checks

```bash
git check-ignore -v —no-index storage/README.md
git check-ignore -v —no-index storage/.gitkeep
git check-ignore -v —no-index storage/uploads/README.md
```

These commands inspect Git policy behavior; they do not verify application security, backup recoverability or storage permissions.

—

**Maintained by:** MedOrbits Global Project Maintainers  
**Directory:** `/storage/`  
**Document Version:** 3.0.0  
**Policy:** `MO-STORAGE-ARCHITECTURE-003`  
**End of Document**
