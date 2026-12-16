# MedOrbits — Staging Data Directory

**Directory:** `data/staging/`  
**Category:** Data Management  
**Purpose:** Temporary storage and controlled processing of imported, pending, unverified, or pre-publication datasets before they are validated and promoted into production data directories.

—

## 1. Directory Structure

```text
data/
└── staging/
    ├── README.md
    ├── imports/
    │   └── .gitkeep
    ├── exports/
    │   └── .gitkeep
    ├── pending/
    │   └── .gitkeep
    ├── processed/
    │   └── .gitkeep
    ├── rejected/
    │   └── .gitkeep
    ├── quarantine/
    │   └── .gitkeep
    ├── manifests/
    │   └── .gitkeep
    ├── reports/
    │   └── .gitkeep
    └── temp/
        └── .gitkeep
```

Create subdirectories only when required by an implemented workflow.

## 2. Directory Responsibilities

| Directory | Responsibility |
|—|—|
| `imports/` | Newly received source datasets |
| `exports/` | Temporary export files awaiting review |
| `pending/` | Files awaiting validation or approval |
| `processed/` | Successfully processed staging files |
| `rejected/` | Files that failed validation |
| `quarantine/` | Suspicious, unsafe or untrusted files |
| `manifests/` | Import metadata and processing manifests |
| `reports/` | Validation and processing reports |
| `temp/` | Short-lived intermediate files |

## 3. Supported Data Categories

Staging workflows may handle:

- Educational institutions
- Universities and colleges
- Courses and academic programmes
- NEET UG and other entrance examinations
- Admission eligibility criteria
- Counselling schedules
- Seat matrices
- Cutoff datasets
- Fee structures
- Scholarships
- Recruitment and career information
- Platform configuration datasets

Staging data must not be treated as verified public information.

## 4. Processing Lifecycle

Every staged dataset should follow a controlled lifecycle:

```text
SOURCE
  |
  v
IMPORT
  |
  v
PENDING
  |
  v
VALIDATION
  |
  +———————+
  |                    |
  v                    v
APPROVED             REJECTED
  |                    |
  v                    v
PROCESSED           QUARANTINE
  |
  v
PRODUCTION PROMOTION
  |
  v
AUDIT AND REPORTING
```

Production promotion must occur only after successful validation and any required human approval.

## 5. File Naming Convention

Use predictable, lowercase filenames.

Recommended pattern:

```text
{domain}-{dataset}-{source}-{date}-{version}.{extension}
```

Examples:

```text
medical-colleges-nmc-20261216-v1.json
neet-ug-seat-matrix-mcc-20261216-v1.json
neet-ug-cutoffs-wbmcc-20261216-v1.csv
university-directory-import-20261216-v1.json
```

Naming rules:

- Use lowercase letters.
- Separate words with hyphens.
- Use ISO 8601 dates in `YYYYMMDD` format.
- Include a version when multiple revisions exist.
- Avoid spaces and special characters.
- Never include passwords, tokens or personal identifiers in filenames.

## 6. Data Validation Requirements

Before promotion, validate:

1. File format and encoding.
2. JSON, CSV or other supported syntax.
3. Required fields and data types.
4. Unique identifiers and duplicate records.
5. Referential integrity.
6. Date and numeric formats.
7. Source attribution and retrieval date.
8. Data completeness.
9. Unexpected fields and malformed records.
10. Sensitive information and security risks.

Invalid datasets must not be promoted.

## 7. Dataset Manifest

Each import should have a corresponding manifest where the ingestion workflow supports it.

Example:

```json
{
  “manifest_version”: “1.0”,
  “dataset_id”: “STG-NEET-2026-001”,
  “dataset_name”: “NEET UG Seat Matrix”,
  “domain”: “medical-admissions”,
  “source”: {
    “name”: “Official Source”,
    “url”: null,
    “retrieved_at”: null
  },
  “file”: {
    “name”: “neet-ug-seat-matrix-20261216-v1.json”,
    “format”: “json”,
    “encoding”: “utf-8”,
    “sha256”: null
  },
  “validation”: {
    “status”: “pending”,
    “errors”: 0,
    “warnings”: 0
  },
  “approval”: {
    “status”: “pending”,
    “approved_by”: null,
    “approved_at”: null
  },
  “processing”: {
    “status”: “pending”,
    “processed_at”: null
  }
}
```

Replace placeholder values with actual source and processing metadata. Do not treat a manifest as proof of verification.

## 8. Security and Privacy

- Treat all imported files as untrusted input.
- Validate file extensions and actual file content.
- Enforce file-size limits.
- Reject executable files unless explicitly required by an approved workflow.
- Scan uploaded files for malware where scanning is available.
- Prevent path traversal and unsafe archive extraction.
- Never execute staged files.
- Keep secrets and credentials outside the data directory.
- Restrict access to staging and quarantine directories.
- Avoid storing unnecessary personal or sensitive information.
- Apply appropriate retention and deletion policies.

## 9. Git Management

Staging data should not be committed indiscriminately.

Recommended `.gitignore` rules:

```gitignore
# Temporary staging content
/data/staging/imports/*
/data/staging/exports/*
/data/staging/pending/*
/data/staging/processed/*
/data/staging/rejected/*
/data/staging/quarantine/*
/data/staging/temp/*

# Preserve directory structure
!/data/staging/imports/.gitkeep
!/data/staging/exports/.gitkeep
!/data/staging/pending/.gitkeep
!/data/staging/processed/.gitkeep
!/data/staging/rejected/.gitkeep
!/data/staging/quarantine/.gitkeep
!/data/staging/manifests/.gitkeep
!/data/staging/reports/.gitkeep
!/data/staging/temp/.gitkeep
```

Commit only intentionally maintained documentation, schemas, templates and non-sensitive reference metadata.

Do not commit actual uploaded documents, temporary exports, private records, or unverified datasets.

## 10. Operational Rules

- Never write directly into production data from an import operation.
- Preserve original source files until processing is complete, subject to retention policy.
- Record validation outcomes.
- Make processing operations idempotent where practical.
- Prevent duplicate imports.
- Use atomic promotion where supported.
- Maintain an audit trail for approvals and production changes.
- Separate rejected data from potentially malicious data.
- Delete expired temporary files through a controlled cleanup process.

## 11. Completion Checklist

- [ ] Source file received.
- [ ] Import metadata recorded.
- [ ] File format validated.
- [ ] Schema validation passed.
- [ ] Duplicate checks completed.
- [ ] Source attribution recorded.
- [ ] Security checks completed.
- [ ] Human approval obtained where required.
- [ ] Production promotion completed.
- [ ] Processing report generated.
- [ ] Retention policy applied.

—

**Project:** MedOrbits  
**Owner:** Engineering and Data Operations  
**Directory:** `data/staging/`  
**Classification:** Internal operational data  
**Status:** Documentation and workflow specification
