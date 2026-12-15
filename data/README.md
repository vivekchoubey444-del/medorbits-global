
# MedOrbits Global — Data Registry

**Package:** `medorbits-data`  
**Version:** `3.2.2`  
**Policy:** `MO-DATA-README-001`  
**Classification:** Internal Data Registry  
**Data Format:** JSON  
**Schema Standard:** JSON Schema Draft 2020-12  
**Runtime:** Node.js 22.19+ / 24.x / 26.x  
**Package Manager:** npm 10.9.0+  
**Database:** PostgreSQL  

—

## 1. Overview

The `/data/` directory is the centralized data management layer of MedOrbits Global.

It provides a structured, version-controlled and schema-governed environment for managing:

- Medical and healthcare education.
- NEET UG and other entrance examinations.
- Undergraduate and postgraduate admissions.
- Counselling schedules and admission processes.
- Institution and university information.
- College-wise seat matrices.
- Historical opening and closing ranks.
- Tuition fees and financial information.
- Scholarships and financial assistance.
- Regulatory and accreditation authorities.
- Document classification and requirements.
- Data provenance and verification.
- Historical archives and dataset revisions.

The data registry is designed to support the MedOrbits website, APIs, administrative dashboards, admission workflows, search services and reporting systems.

### Core principles

1. One centralized data registry.
2. Separate schemas and datasets.
3. Academic-year-specific data isolation.
4. Official-source-first data collection.
5. Verifiable data provenance.
6. Controlled publication.
7. Historical data preservation.
8. Consistent institution identifiers.
9. Automated validation.
10. Secure handling of personal information.

—

## 2. Directory Architecture

```text
/data/
│
├── package.json
├── package-lock.json
├── manifest.json
├── index.js
├── README.md
│
├── schemas/
│   ├── package.json
│   ├── manifest.json
│   ├── common.schema.json
│   ├── admission.schema.json
│   ├── college.schema.json
│   ├── country.schema.json
│   ├── document-index.schema.json
│   ├── fee.schema.json
│   ├── global-directory.schema.json
│   ├── job.schema.json
│   ├── scholarship.schema.json
│   └── university.schema.json
│
├── reference/
│   ├── status-codes.json
│   ├── document-types.json
│   ├── qualification-levels.json
│   ├── regulatory-authorities.json
│   ├── accreditation-bodies.json
│   ├── admission-categories.json
│   └── reservation-categories.json
│
├── sources/
│   ├── source-registry.json
│   ├── data-provenance.json
│   ├── verification-status.json
│   └── update-history.json
│
├── education/
│   ├── current.json
│   └── medical/
│       └── ug/
│           └── neet-ug/
│               ├── manifest.json
│               └── 2024-25/
│                   ├── counselling.json
│                   ├── cutoffs.json
│                   ├── eligibility.json
│                   └── seat-matrix.json
│
├── admissions/
│   └── current.json
│
├── fees/
│   └── current.json
│
└── archive/
    ├── README.md
    └── manifest/
        ├── archive-index.json
        └── archive-integrity.json
```

**Note:** The architecture above is the target registry structure. A directory or file listed here is not considered implemented until it exists and passes validation.

—

## 3. Central Manifest

File:

`/data/manifest.json`

The central manifest is the primary registry for the data directory.

It defines:

- Package identity and version.
- Data directory structure.
- Registered datasets.
- Academic-year coverage.
- Schema registry location.
- Shared reference files.
- Source registries.
- Validation policies.
- Security requirements.
- Data governance.
- Integrity and release controls.

### Manifest rules

- Every registered dataset must have a unique identifier.
- Every dataset must have a valid path.
- Academic-year-specific datasets must identify their academic year.
- Required datasets must exist.
- Planned datasets must be distinguished from registered datasets.
- Dataset registration does not imply verification.
- Manifest changes must be reviewed.

—

## 4. JSON Schema Registry

Directory:

`/data/schemas/`

The schema registry defines the expected structure of MedOrbits datasets.

### Available schemas

| Schema | Purpose |
|—|—|
| `common.schema.json` | Shared reusable definitions |
| `admission.schema.json` | Admission records |
| `college.schema.json` | College records |
| `country.schema.json` | Country information |
| `document-index.schema.json` | Document metadata |
| `fee.schema.json` | Fee structures |
| `global-directory.schema.json` | Global directory records |
| `job.schema.json` | Employment and recruitment |
| `scholarship.schema.json` | Scholarships |
| `university.schema.json` | University records |

### Schema requirements

- Use JSON Schema Draft 2020-12.
- Use unique schema IDs.
- Prefer shared definitions from `common.schema.json`.
- Use local references where possible.
- Do not execute remote schemas.
- Do not silently change published schema contracts.
- Validate references and dependencies in CI.

### Schema versioning

Follow semantic versioning:

| Change | Version |
|—|—|
| Breaking structural change | Major |
| Backward-compatible addition | Minor |
| Backward-compatible correction | Patch |

—

## 5. Reference Registry

Directory:

`/data/reference/`

Reference files provide controlled vocabularies and reusable identifiers.

| File | Responsibility |
|—|—|
| `status-codes.json` | Workflow and record statuses |
| `document-types.json` | Document classification |
| `qualification-levels.json` | Education and qualification levels |
| `regulatory-authorities.json` | Regulatory and examination authorities |
| `accreditation-bodies.json` | Accreditation organizations |
| `admission-categories.json` | Admission quota categories |
| `reservation-categories.json` | Reservation classifications |

### Reference data requirements

- Use stable identifiers.
- Avoid duplicate reference records.
- Preserve historical identifiers.
- Distinguish central and state-specific classifications.
- Record verification status.
- Require official sources for regulatory claims.
- Do not assume that a reference registry automatically validates every dataset. Runtime validation must explicitly enforce the relevant relationships.

—

## 6. Source and Provenance Management

Directory:

`/data/sources/`

Files:

- `source-registry.json`
- `data-provenance.json`
- `verification-status.json`
- `update-history.json`

### Source registry

Maintains approved source identities and their permitted data scopes.

Examples include:

- National Testing Agency.
- Medical Counselling Committee.
- National Medical Commission.
- State counselling authorities.
- University and institutional authorities.
- Applicable AYUSH regulators.

### Data provenance

Each important dataset should preserve:

- Source identifier.
- Source document URL.
- Document publication date.
- Collection method.
- Collection timestamp.
- Reviewer.
- Verification status.
- Revision history.

### Verification lifecycle

```text
not_verified
      |
      v
   pending
      |
      v
  under_review
      |
      v
partially_verified
      |
      v
  verified
      |
      v
   approved
      |
      v
   published
```

Additional outcomes may include:

- Rejected.
- Conflicting.
- Expired.
- Superseded.
- Withdrawn.

**Important:** Verification and publication approval are separate operations. A verified record is not automatically authorized for public publication.

—

## 7. Education Data

Directory:

`/data/education/`

The education registry manages academic information across different levels and disciplines.

### Main dataset

`/data/education/current.json`

It provides the current education registry.

### Medical education structure

```text
education/
└── medical/
    ├── ug/
    │   └── neet-ug/
    │       ├── manifest.json
    │       └── 2024-25/
    │           ├── counselling.json
    │           ├── cutoffs.json
    │           ├── eligibility.json
    │           └── seat-matrix.json
    │
    └── pg/
```

### Supported undergraduate course identifiers

- MBBS
- BDS
- BAMS
- BHMS
- BUMS
- BSMS
- BNYS
- BPT
- BSc Nursing
- GNM
- ANM
- BPharm
- PharmD
- Paramedical

Course eligibility and entrance-examination requirements must be validated independently.

—

## 8. NEET UG Historical Data

Directory:

`/data/education/medical/ug/neet-ug/`

The NEET UG registry manages examination-specific datasets across academic years.

### Academic year 2024–25

| File | Responsibility |
|—|—|
| `counselling.json` | Counselling authorities and processes |
| `cutoffs.json` | Qualifying percentiles and admission cutoffs |
| `eligibility.json` | Examination and admission eligibility |
| `seat-matrix.json` | Institution-wise seat availability |

### Dataset separation

The following must remain separate:

- NEET qualifying percentile.
- NEET examination score.
- All India Rank.
- Category rank.
- Opening rank.
- Closing rank.
- Sanctioned institutional intake.
- Counselling seat availability.
- Vacant seats.
- Allotted seats.
- Joined seats.

### Historical data policy

- Preserve the original academic year.
- Do not overwrite previous counselling rounds.
- Record official revisions.
- Preserve source documents.
- Do not infer historical scores from ranks.
- Do not fabricate institution seat counts.
- Clearly identify incomplete datasets.

—

## 9. Admission and Fee Data

### Admissions

File:

`/data/admissions/current.json`

Responsible for:

- Current admission notifications.
- Course eligibility.
- Admission modes.
- Counselling schedules.
- Application deadlines.
- Admission status.
- Official source references.

### Fees

File:

`/data/fees/current.json`

Responsible for:

- Tuition fees.
- Admission fees.
- Registration fees.
- Counselling charges.
- Hostel fees.
- Mess charges.
- Security deposits.
- Examination charges.
- Refund policies.
- Scholarships and financial assistance.

### Fee integrity rules

1. Never invent fee amounts.
2. Store currency explicitly.
3. Separate one-time and recurring fees.
4. Record the applicable academic year.
5. Preserve historical revisions.
6. Distinguish refundable and non-refundable charges.
7. Verify fee information against authoritative sources.

—

## 10. Historical Archive

Directory:

`/data/archive/`

The archive stores historical dataset versions and supporting integrity information.

### Archive policies

- Preserve original dataset files.
- Use versioned archive paths.
- Generate SHA-256 checksums.
- Maintain archive indexes.
- Record restoration operations.
- Never silently overwrite historical records.
- Treat checksum integrity and factual accuracy as separate concerns.

Archive documentation:

- `archive/README.md`
- `archive/manifest/archive-index.json`
- `archive/manifest/archive-integrity.json`

—

## 11. Dataset Status Model

Dataset lifecycle and publication lifecycle must be handled separately.

### Data verification

| Status | Meaning |
|—|—|
| `not_verified` | No verification completed |
| `pending` | Awaiting verification |
| `under_review` | Currently being reviewed |
| `partially_verified` | Some claims verified |
| `verified` | Evidence checks completed |
| `rejected` | Data rejected |
| `conflicting` | Conflicting evidence |
| `expired` | Verification validity expired |
| `superseded` | Replaced by a newer record |
| `withdrawn` | Withdrawn from use |

### Publication authorization

| Status | Meaning |
|—|—|
| `draft` | Work in progress |
| `approved` | Approved for publication |
| `published` | Publicly available |
| `unpublished` | Not publicly available |

The application must enforce publication authorization independently from verification.

—

## 12. Security and Privacy

MedOrbits data must follow privacy-by-design principles.

### Security requirements

- Never store passwords or API secrets in JSON datasets.
- Do not expose private candidate documents.
- Keep identity and financial documents in private storage.
- Use access control for sensitive records.
- Validate imported JSON.
- Reject untrusted remote schema resolution.
- Audit administrative changes.
- Apply data minimization.
- Protect personal information from unauthorized publication.

### Sensitive information

The following must not be included in public datasets:

- Identity document contents.
- Personal telephone numbers.
- Personal email addresses.
- Medical records.
- Financial documents.
- Authentication credentials.
- Private candidate records.

—

## 13. Installation

Navigate to the data directory:

```bash
cd data
```

Install dependencies:

```bash
npm install
```

Check the runtime:

```bash
npm run check:runtime
```

The package requires:

- Node.js 22.19 or newer within supported release lines.
- npm 10.9 or newer.

—

## 14. Validation Commands

The following commands are defined in `/data/package.json`.

```bash
npm run check:json
```

Checks JSON syntax.

```bash
npm run check:schemas
```

Validates registered JSON Schema definitions.

```bash
npm run check:manifest
```

Validates the central manifest.

```bash
npm run check:references
```

Checks reference integrity.

```bash
npm run check:datasets
```

Validates registered dataset structures.

```bash
npm run check:academic-years
```

Checks academic-year consistency.

```bash
npm run check:integrity
```

Validates checksum and integrity metadata.

Run the complete validation:

```bash
npm run validate
```

Run CI validation and formatting:

```bash
npm run ci
```

**Implementation requirement:** These commands depend on their corresponding scripts in `/data/scripts/`. They must be implemented before the commands can succeed.

—

## 15. GitHub Actions Integration

The data registry should be validated as part of the MedOrbits repository CI pipeline.

Recommended CI sequence:

1. Checkout repository.
2. Configure supported Node.js runtime.
3. Install dependencies from the committed lockfile.
4. Validate JSON syntax.
5. Validate JSON Schemas.
6. Validate central and domain manifests.
7. Resolve local schema references.
8. Validate dataset dependencies.
9. Validate reference registries.
10. Check academic-year consistency.
11. Validate historical data integrity.
12. Run formatting checks.
13. Publish validation results.

### CI requirements

- Fail on malformed JSON.
- Fail on unresolved required references.
- Fail on duplicate dataset IDs.
- Fail on missing required datasets.
- Fail on invalid schema definitions.
- Fail on unverified public publication.
- Do not automatically publish production data.

—

## 16. Data Contribution Workflow

All data modifications should follow this workflow:

```text
Official Source
      |
      v
Data Collection
      |
      v
Dataset Preparation
      |
      v
JSON Syntax Validation
      |
      v
Schema Validation
      |
      v
Reference Validation
      |
      v
Domain Review
      |
      v
Verification Approval
      |
      v
Publication Approval
      |
      v
Controlled Release
```

### Contribution rules

- Follow existing dataset naming conventions.
- Reuse canonical institution identifiers.
- Preserve source provenance.
- Do not duplicate existing reference values.
- Do not overwrite historical data.
- Update manifests when adding datasets.
- Update schemas when introducing new structures.
- Include appropriate tests for new validation rules.

—

## 17. Versioning and Change Management

The data package follows semantic versioning.

Current package version:

`3.2.2`

### Versioning principles

- Package version and dataset version are independent.
- Schema versions are independent from academic years.
- Historical records retain their original academic-year identity.
- Breaking data-contract changes require a major schema version.
- Backward-compatible additions require a minor version.
- Corrections require a patch version.
- Every approved historical correction must remain auditable.

—

## 18. Known Implementation Dependencies

The following components are referenced by the package configuration and must exist before the associated functionality is operational.

```text
/data/
├── index.js
├── scripts/
│   ├── check-json.js
│   ├── validate-schemas.js
│   ├── validate-manifest.js
│   ├── validate-references.js
│   ├── validate-datasets.js
│   ├── validate-academic-years.js
│   └── validate-integrity.js
│
└── schemas/
    └── manifest.schema.json
```

The central registry must also be reconciled with the actual filesystem before strict CI validation is enabled.

—

## 19. Operational Checklist

- [ ] Central manifest created.
- [ ] Data package manifest created.
- [ ] Package lockfile generated and committed.
- [ ] Schema registry established.
- [ ] Shared common schema references resolved.
- [ ] Reference registries validated.
- [ ] Source registry validated.
- [ ] Dataset IDs reconciled with manifests.
- [ ] NEET UG historical datasets reviewed.
- [ ] Historical data source documents collected.
- [ ] Validation scripts implemented.
- [ ] CI integration completed.
- [ ] Integrity checks enabled.
- [ ] Privacy and access controls reviewed.
- [ ] Production publication approval configured.

—

## 20. Governance Statement

The MedOrbits Global data directory is an internally governed data registry.

Its purpose is to maintain structured, traceable and verifiable information for education, medical admissions, counselling, institutions, fees, scholarships and related services.

No dataset should be treated as officially verified merely because it exists in the repository.

All public-facing information must satisfy applicable source verification, data validation, regulatory review and publication authorization requirements.

**End of Document**

**Maintained by:** MedOrbits Global Engineering  
**Package:** `medorbits-data`  
**Version:** `3.2.2`  
**Policy:** `MO-DATA-README-001`
