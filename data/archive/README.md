# MedOrbits Global — Data Archive

**Directory:** `/data/archive/`  
**Policy ID:** `MO-DATA-ARCHIVE-001`  
**Version:** `1.0.0`  
**Classification:** Data Governance and Historical Records  
**Status:** Active  
**Maintained by:** MedOrbits Global Data Governance

—

## 1. Purpose

The `/data/archive/` directory stores historical, superseded, withdrawn, corrected and preserved datasets used by MedOrbits Global.

Its purpose is to maintain an auditable historical record of education, admission and financial information without allowing outdated information to be mistaken for current information.

Archived datasets may include:

- Previous academic-year admission information.
- Historical NEET UG and NEET PG counselling data.
- Previous college and university records.
- Historical course eligibility and duration information.
- Previous institutional fee structures.
- Superseded seat matrices and counselling schedules.
- Historical scholarship notifications.
- Withdrawn or corrected records.
- Previous versions of source and verification records.
- Approved release snapshots and validation reports.

The archive is a historical preservation layer. It is not the primary source for current admission, eligibility, counselling or fee information.

—

## 2. Directory Structure

Recommended directory structure:

```text
data/
└── archive/
    ├── README.md
    │
    ├── admissions/
    │   ├── 2024-2025/
    │   ├── 2025-2026/
    │   └── 2026-2027/
    │
    ├── education/
    │   ├── medical/
    │   │   ├── ug/
    │   │   └── pg/
    │   ├── engineering/
    │   │   ├── ug/
    │   │   └── pg/
    │   ├── law/
    │   │   ├── ug/
    │   │   └── pg/
    │   └── management/
    │       ├── ug/
    │       └── pg/
    │
    ├── fees/
    │   ├── medical/
    │   │   ├── ug/
    │   │   └── pg/
    │   ├── engineering/
    │   │   ├── ug/
    │   │   └── pg/
    │   ├── law/
    │   │   ├── ug/
    │   │   └── pg/
    │   └── management/
    │       ├── ug/
    │       └── pg/
    │
    ├── colleges/
    ├── universities/
    ├── counselling/
    ├── scholarships/
    │
    ├── reference/
    │
    ├── sources/
    │   ├── provenance/
    │   ├── registry/
    │   ├── verification/
    │   └── update-history/
    │
    ├── releases/
    │
    ├── quarantine/
    │
    ├── reports/
    │   └── integrity/
    │
    ├── audit/
    │
    └── manifest/
        ├── archive-index.json
        └── archive-integrity.json
```

The directory structure is a recommended layout. An entry in a manifest does not establish that its corresponding directory or archived file already exists.

—

## 3. Academic Year Convention

Archive directories use an academic-year identifier.

| Academic year | Archive classification |
|—|—|
| 2024-25 | Historical |
| 2025-26 | Historical |
| 2026-27 | Current cycle |

The canonical academic-year format is `YYYY-YY`.

Examples:

```text
2024-25/
2025-26/
2026-27/
```

Legacy directory names such as `2024-2025/` may be retained when migrating existing archives, but new archive records should use the canonical format.

### Academic-year rules

1. Never combine records from different academic years in one dataset without explicit year-level identification.
2. Preserve historical academic-year datasets independently.
3. Do not overwrite a previous academic-year dataset with a current-year dataset.
4. Preserve original source documents and their provenance.
5. Mark superseded records clearly.
6. Maintain corrections as auditable changes.
7. Do not publish historical records as current admission information.

—

## 4. Archive Categories

### 4.1 Admissions

Stores historical admission workflows, application rules, admission-cycle configurations and approved admission reference records.

### 4.2 Education

Stores historical academic information, including:

- Course eligibility.
- Course duration.
- Examination information.
- Counselling procedures.
- Examination cutoffs.
- Admission ranks.
- Important dates.
- Official notifications.
- Seat matrices.

### 4.3 Fees

Stores historical financial information, including:

- Tuition fees.
- Counselling charges.
- Admission charges.
- Security deposits.
- Hostel fees.
- Scholarship amounts.
- Financial eligibility.
- Refund policies.
- Official fee notifications.

Academic cutoffs, examination ranks and admission eligibility must remain in education datasets rather than being duplicated as financial fee records.

### 4.4 Colleges and Universities

Stores historical institutional reference records, approved institutional metadata and previous versions of college or university information.

### 4.5 Counselling

Stores preserved counselling schedules, choice-filling information, allotment records and official counselling notifications.

### 4.6 Scholarships

Stores historical scholarship notifications, eligibility rules, award information, application schedules and official financial assistance records.

### 4.7 Sources

Stores source provenance, official references, verification records, update history and source integrity metadata.

### 4.8 Releases

Stores approved release manifests, version metadata, validation reports and release snapshots.

—

## 5. Archive Manifest Management

The archive manifest directory contains the central archive configuration files.

| File | Responsibility |
|—|—|
| `manifest/archive-index.json` | Central archive registry, archive categories, paths and historical references. |
| `manifest/archive-integrity.json` | Integrity verification, checksums, corruption detection and restoration controls. |

### Archive index

The archive index identifies:

- Archive entry identifiers.
- Archive categories.
- Academic years.
- Source paths.
- Archive paths.
- Original filenames.
- Source authorities.
- Source URLs.
- Publication dates.
- Retrieval timestamps.
- Verification status.
- Archive status.
- Checksum references.

An empty archive registry is valid when no archive entries have been verified and registered.

### Integrity configuration

The integrity configuration defines:

- SHA-256 checksum requirements.
- File-level verification.
- Archive manifest verification.
- Source integrity checks.
- Duplicate-content detection.
- Corruption detection.
- Quarantine procedures.
- Restoration verification.
- Audit requirements.

The configuration itself does not prove that archived files have been verified.

—

## 6. Archive Entry Requirements

Every registered archive entry should contain the following information:

| Field | Requirement |
|—|—|
| `archive_entry_id` | Unique archive identifier. |
| `category` | Archive category. |
| `module` | Related education or fee module, when applicable. |
| `academic_year` | Applicable academic year, when applicable. |
| `source_path` | Original dataset location. |
| `archive_path` | Preserved archive location. |
| `original_filename` | Original filename. |
| `archive_filename` | Preserved filename. |
| `source_authority` | Issuing authority, when applicable. |
| `source_url` | Official source URL, when available. |
| `publication_date` | Original publication date, when verified. |
| `retrieved_at` | Source retrieval timestamp. |
| `archived_at` | Actual archive creation timestamp. |
| `checksum_algorithm` | SHA-256. |
| `checksum` | Verified file checksum. |
| `verification_status` | Verification result. |
| `archive_status` | Archive lifecycle status. |

Unknown values must remain `null` rather than being invented.

Do not register a file as archived or verified before the corresponding operation has actually completed.

—

## 7. Source Provenance and Verification

Every historical record intended for publication must have traceable source information.

Preferred sources include:

1. National examination authorities.
2. Government ministries and departments.
3. National and state counselling authorities.
4. Regulatory authorities.
5. Official university websites.
6. Official institutional admission portals.
7. Official government notifications.

Third-party websites may be retained as supplementary research references but must not replace official primary sources.

Source provenance should preserve:

- Issuing authority.
- Official document title.
- Original source URL.
- Publication date.
- Retrieval timestamp.
- Applicable academic year.
- Verification status.
- Original document checksum, where applicable.

Unverified information must not be represented as officially confirmed.

—

## 8. Integrity and Checksum Policy

MedOrbits Global uses SHA-256 for archive file integrity verification.

### Required checks

- Verify source file checksum before archiving.
- Verify archived file checksum after copying.
- Verify checksums before restoration.
- Verify restored file checksums after restoration.
- Detect missing files.
- Detect unexpected files.
- Detect duplicate content.
- Detect checksum mismatches.
- Validate archive manifest references.
- Validate academic-year consistency.
- Preserve original checksum records.

### Checksum requirements

- Use raw file bytes for checksum calculation.
- Store hexadecimal SHA-256 checksums.
- Use relative POSIX-style archive paths.
- Do not silently replace existing checksums.
- Preserve previous checksum records.
- Require an audit record for approved corrections.

A checksum mismatch must trigger quarantine or another approved incident-handling procedure. It must never be silently corrected by generating a replacement checksum.

—

## 9. Historical Record Preservation

Historical data must remain distinguishable from current-cycle information.

The following rules apply:

1. Preserve original published records.
2. Preserve superseded datasets.
3. Maintain previous academic-year snapshots.
4. Do not silently modify historical records.
5. Record corrections separately.
6. Preserve original source documents.
7. Retain the original checksum.
8. Maintain change history.
9. Require approval before replacing or deleting historical records.
10. Preserve a clear relationship between corrected and superseded records.

Historical datasets should be treated as immutable after publication. Corrections must be separately documented and auditable.

—

## 10. Quarantine Policy

Files suspected of corruption, tampering, invalid provenance or unauthorized modification must be isolated.

Recommended location:

```text
data/archive/quarantine/
```

Quarantined files must retain:

- Original archive path.
- Original checksum.
- Detection timestamp.
- Failure reason.
- Integrity report.
- Related archive entry identifier.
- Review status.

Quarantine does not authorize automatic deletion.

A quarantined file must not be restored or published until it has passed the required review and integrity checks.

—

## 11. Restoration Policy

Archived files may be restored for historical reference, correction, recovery or controlled data migration.

### Restoration requirements

1. Verify archive entry registration.
2. Verify the original archive checksum.
3. Confirm restoration authorization.
4. Restore to a temporary location first.
5. Validate file structure and schema.
6. Verify source provenance.
7. Verify academic-year consistency.
8. Compare the restored checksum.
9. Record the restoration operation.
10. Approve final placement.

Never overwrite an active dataset without explicit approval and a recoverable backup.

—

## 12. Retention and Deletion Policy

| Archive type | Retention policy |
|—|—|
| Historical academic datasets | Indefinite |
| Official notifications | Indefinite |
| Source provenance | Indefinite |
| Approved release snapshots | Indefinite |
| Integrity reports | Policy-defined |
| Temporary build artifacts | Policy-defined |
| Quarantined files | Until reviewed and disposition approved |

Automatic deletion of historical academic records is prohibited.

Deletion requires:

- Authorized approval.
- Documented reason.
- Impact assessment.
- Audit record.
- Confirmation that retention obligations permit deletion.

—

## 13. Security and Privacy

The archive must not contain unnecessary sensitive information.

The following must be excluded from public archive datasets:

- Passwords.
- API keys.
- Authentication tokens.
- Database credentials.
- Private keys.
- Payment credentials.
- Session data.
- Unnecessary personal identifiers.
- Private student documents.
- Confidential financial documents.

Student identity documents, application documents and private financial records must use an appropriately secured document-storage system with access controls rather than public JSON archive datasets.

Archive processing must:

- Reject path traversal.
- Reject untrusted archive paths.
- Avoid following symbolic links.
- Prevent unauthorized overwrites.
- Restrict access to sensitive records.
- Maintain audit logs.

—

## 14. Archive Lifecycle

```text
Source Dataset
      |
      v
Source Verification
      |
      v
Archive Preparation
      |
      v
SHA-256 Generation
      |
      v
Archive Creation
      |
      v
Post-Archive Verification
      |
      v
Archive Registration
      |
      v
Integrity Report
      |
      v
Approved Historical Archive
```

If verification fails:

```text
Integrity Failure
      |
      v
Quarantine
      |
      v
Investigation
      |
      v
Authorized Review
      |
      +-—> Rejected
      |
      +-—> Corrected and Reverified
```

—

## 15. Integration with MedOrbits Data Architecture

The archive is integrated with the following data modules:

| Module | Primary responsibility |
|—|—|
| `/data/education/` | Academic and admission information. |
| `/data/admissions/` | Admission workflow and admission configuration. |
| `/data/fees/` | Financial and fee information. |
| `/data/reference/` | Shared reference datasets. |
| `/data/sources/` | Source registry and provenance. |
| `/data/archive/` | Historical preservation and recovery. |
| `/data/schemas/` | JSON Schema definitions. |

The PostgreSQL database remains the canonical operational database. JSON files in the data package are structured datasets and archive records, not a replacement for the operational database.

Archive manifests must remain consistent with the central data manifest and relevant module manifests.

—

## 16. Validation Requirements

Before an archive release is approved, the archive validation process should check:

- JSON syntax.
- JSON Schema compliance.
- Archive index consistency.
- Archive manifest references.
- Archive path containment.
- Academic-year consistency.
- Source provenance.
- SHA-256 checksum validity.
- Duplicate archive entries.
- Missing files.
- Unexpected files.
- Historical record preservation.
- Privacy and security requirements.
- Restoration integrity.

An empty archive registry is acceptable during initial setup.

A configured archive must not be described as verified until its actual files have been inspected and checksums have been calculated.

—

## 17. Versioning and Change Management

Archive configuration follows semantic versioning.

| Change type | Version impact |
|—|—|
| Documentation clarification | PATCH |
| Backward-compatible metadata or policy addition | MINOR |
| Breaking archive structure or manifest changes | MAJOR |

Every approved change should record:

- Previous version.
- New version.
- Change description.
- Change reason.
- Approval reference.
- Timestamp.
- Responsible actor.

Historical archive content must not be silently rewritten when configuration versions change.

—

## 18. Operational Commands

### Validate archive index

```bash
python -m json.tool data/archive/manifest/archive-index.json
```

### Validate archive integrity configuration

```bash
python -m json.tool data/archive/manifest/archive-integrity.json
```

### Check archive directory

```bash
test -d data/archive && echo “Archive directory exists” || echo “Archive directory missing”
```

### Inspect archive files

```bash
find data/archive -type f -not -path ‘*/node_modules/*’ -print
```

### Generate a SHA-256 checksum

```bash
sha256sum path/to/archive-file
```

### Verify an existing checksum file

```bash
sha256sum —check data/archive/checksums.sha256
```

The checksum command should only be used after the checksum file has been generated and its paths have been confirmed.

—

## 19. Governance Rules

The following rules are mandatory:

1. No fabricated historical records.
2. No fabricated source references.
3. No fabricated verification results.
4. No unverified publication.
5. No silent replacement of historical files.
6. No unapproved deletion.
7. No checksum substitution.
8. No mixing of academic-year datasets.
9. No public exposure of confidential student documents.
10. No restoration without integrity verification.
11. No publication when required validation fails.
12. All material archive changes must be auditable.

—

## 20. Final Declaration

The `/data/archive/` directory is the historical preservation and recovery layer of MedOrbits Global.

It is designed to protect historical education, admissions, fee and institutional records while maintaining source traceability, integrity verification, privacy controls and controlled restoration.

All archived information must remain clearly distinguishable from current-cycle information.

**Maintained by:** MedOrbits Global Data Governance  
**Policy:** `MO-DATA-ARCHIVE-001`  
**Archive Index:** `manifest/archive-index.json`  
**Integrity Configuration:** `manifest/archive-integrity.json`
