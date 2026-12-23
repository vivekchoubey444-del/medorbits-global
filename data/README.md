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
**Project:** MedOrbits Global  
**Website:** https://medorbits.in

—

## 1. Overview

The `/data/` directory is the centralized, version-controlled and schema-governed data management layer of MedOrbits Global.

It provides a controlled data environment for:

- Medical and healthcare education.
- NEET UG, NEET PG and other entrance examinations.
- Undergraduate and postgraduate admissions.
- Counselling schedules and admission processes.
- Institution and university information.
- College-wise sanctioned intake and seat matrices.
- Historical examination scores, ranks and cutoffs.
- Tuition fees and financial information.
- Scholarships and financial assistance.
- Regulatory and accreditation authorities.
- Document classification and requirements.
- Data provenance and verification.
- Historical archives and dataset revisions.
- Career, employment and recruitment information where registered.

The data registry supports the MedOrbits website, APIs, administrative dashboards, admission workflows, search services and reporting systems.

### Core principles

1. One centralized data registry.
2. Separation of schemas, registries and datasets.
3. Academic-year-specific data isolation.
4. Official-source-first data collection.
5. Verifiable data provenance.
6. Controlled publication authorization.
7. Historical data preservation.
8. Consistent identifiers and reference integrity.
9. Automated validation.
10. Secure handling of personal information.
11. Explicit implementation status.
12. Auditable changes and releases.

### Implementation principle

A file appearing in documentation, a manifest or a directory architecture does not prove that it exists or is operational.

Implementation must be established through filesystem inspection and successful validation.

—

## 2. Directory Architecture

The following is the target architecture. Individual files and directories are implemented only when they exist and pass their applicable validation requirements.

```text
/data/
│
├── package.json
├── package-lock.json
├── manifest.json
├── version.json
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
│   ├── package.json
│   ├── manifest.json
│   ├── current.json
│   ├── medical/
│   │   ├── ug/
│   │   │   └── neet-ug/
│   │   └── pg/
│   │       └── neet-pg/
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
├── admissions/
│   └── current.json
│
├── fees/
│   ├── current.json
│   ├── medical/
│   ├── engineering/
│   ├── law/
│   └── management/
│
├── archive/
│   ├── README.md
│   └── manifest/
│       ├── archive-index.json
│       └── archive-integrity.json
│
└── scripts/
    ├── check-json.js
    ├── validate-schemas.js
    ├── validate-manifest.js
    ├── validate-references.js
    ├── validate-datasets.js
    ├── validate-academic-years.js
    └── validate-integrity.js
```

**Architecture note:** This is a target architecture, not an implementation inventory. The actual filesystem and central manifest determine which components are present.

Additional datasets and directories may be registered as the platform expands.

—

## 3. Central Manifest

**File:** `/data/manifest.json`

The central manifest is the primary registry for the data directory.

It defines:

- Package identity and version.
- Registry structure.
- Registered datasets.
- Dataset identifiers.
- Dataset paths.
- Academic-year coverage.
- Schema registry location.
- Shared reference files.
- Source registries.
- Validation policies.
- Security requirements.
- Data governance.
- Integrity and release controls.

### Manifest requirements

1. Every registered dataset must have a unique, stable identifier.
2. Every registered dataset must have a valid relative path.
3. Academic-year-specific datasets must declare their academic year.
4. Required datasets must exist before implementation is considered complete.
5. Planned datasets must be distinguishable from configured and registered datasets.
6. Registration must not be treated as verification.
7. Registration must not imply publication authorization.
8. Manifest references must resolve to the expected resources.
9. Manifest modifications must be reviewed and auditable.
10. Removed or superseded identifiers must retain appropriate historical traceability.

### Dataset implementation states

| State | Meaning |
|—|—|
| `planned` | Identified as a future requirement |
| `configured` | Defined in configuration or architecture |
| `registered` | Recorded in the applicable registry |
| `active` | Operational and available for its intended internal use |
| `inactive` | Registered but not currently active |
| `archived` | Retained as historical data |
| `deprecated` | Retained for compatibility or historical reference |
| `deleted` | Removed under an authorized lifecycle process |

The application must not infer implementation status merely from a manifest entry.

—

## 4. JSON Schema Registry

**Directory:** `/data/schemas/`

The schema registry defines the structural contracts for MedOrbits datasets.

### Schema requirements

- Use JSON Schema Draft 2020-12.
- Assign every schema a unique `$id`.
- Prefer reusable definitions from shared schemas.
- Use local references wherever practical.
- Avoid unnecessary remote schema dependencies.
- Never execute untrusted remote schemas.
- Validate schema references and dependencies.
- Preserve compatibility with existing consumers.
- Document breaking contract changes.
- Separate schema versioning from academic-year versioning.

### Schema registry responsibilities

The schema registry must validate:

1. JSON structure.
2. Required fields.
3. Field types and formats.
4. Enumerated values.
5. Dataset identifiers.
6. Academic-year formats.
7. Source references.
8. Reference registry relationships.
9. Cross-field constraints.
10. Domain-specific business rules.

### Schema versioning

| Change | Version |
|—|—|
| Breaking structural change | Major |
| Backward-compatible addition | Minor |
| Backward-compatible correction | Patch |

A schema’s version is independent of the data package version and academic year.

### Schema execution security

- Do not permit arbitrary remote `$ref` resolution.
- Resolve local references against approved registry paths.
- Reject unresolved required references.
- Prevent directory traversal in schema resolution.
- Validate schema dependencies in CI.

—

## 5. Reference Registry

**Directory:** `/data/reference/`

Reference files provide controlled vocabularies, standardized classifications and reusable identifiers.

| File | Responsibility |
|—|—|
| `status-codes.json` | Workflow, verification, publication and lifecycle statuses |
| `document-types.json` | Document classification |
| `qualification-levels.json` | Education and qualification levels |
| `regulatory-authorities.json` | Regulatory and related authority classifications |
| `accreditation-bodies.json` | Accreditation and quality-assurance organizations |
| `admission-categories.json` | Admission routes, modes and categories |
| `reservation-categories.json` | Reservation classifications |

### Reference data requirements

1. Use stable identifiers.
2. Prevent duplicate identifiers within each reference domain.
3. Preserve historical identifiers.
4. Record replacement or supersession relationships.
5. Distinguish central and state-specific classifications.
6. Record verification status.
7. Require authoritative evidence for regulatory claims.
8. Avoid treating reference registration as proof of factual correctness.
9. Validate references from datasets at runtime.
10. Prevent invalid or deprecated identifiers from being silently accepted.

### Authority classification

The following roles must remain distinct:

- Regulatory authorities.
- Examination authorities.
- Counselling authorities.
- Accreditation and quality-assurance bodies.
- Ranking organizations.
- Universities and institutions.
- Central and state government authorities.

For example, an examination authority must not automatically be classified as the regulator of the programme it examines.

### Reference validation

Dataset validation must explicitly check:

- Referenced identifier existence.
- Reference domain compatibility.
- Identifier uniqueness.
- Allowed status.
- Effective dates, where applicable.
- Historical compatibility.
- Supersession relationships.

A valid JSON file does not necessarily contain valid reference relationships.

—

## 6. Source and Provenance Management

**Directory:** `/data/sources/`

The source registry and provenance system maintain traceability for important factual claims and dataset revisions.

### Source registry

**File:** `source-registry.json`

Maintains approved source identities, authority classifications and permitted data scopes.

Examples include:

- National Testing Agency.
- Medical Counselling Committee.
- National Medical Commission.
- State counselling authorities.
- Universities and institutional authorities.
- Applicable AYUSH regulatory authorities.
- Government departments and official notification portals.

A source must not be classified as an official authority merely because it publishes information about an examination or admission process.

### Data provenance

**File:** `data-provenance.json`

Important dataset records should preserve:

- Source identifier.
- Source document URL.
- Source document title.
- Document publication date.
- Collection method.
- Collection timestamp.
- Reviewer.
- Verification status.
- Dataset revision.
- Applicable academic year.
- Relevant source evidence.
- Revision history.

### Verification status registry

**File:** `verification-status.json`

Maintains verification records, evidence references, verification methods, reviewers and review outcomes.

### Update history

**File:** `update-history.json`

Maintains auditable records of:

- Dataset creation.
- Dataset modifications.
- Corrections.
- Source changes.
- Verification decisions.
- Publication decisions.
- Supersession.
- Withdrawal.
- Archive and restoration events.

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
```

Additional verification outcomes:

- `rejected`
- `conflicting`
- `expired`
- `superseded`
- `withdrawn`

These statuses describe verification outcomes and must not be treated as publication states.

### Publication authorization lifecycle

```text
draft
  |
  v
approved
  |
  v
published
  |
  v
unpublished
```

Publication status must be managed independently of verification status.

**Critical governance rule:** A verified dataset is not automatically approved for publication. Publication requires a separate authorization decision.

—

## 7. Education Data

**Directory:** `/data/education/`

The education registry manages academic information across disciplines, programme levels and academic years.

### Central education registry

**File:** `/data/education/current.json`

The central education registry identifies the education modules and their dataset coverage.

### Supported education modules

| Discipline | Level | Module |
|—|—|—|
| Medical | UG | NEET UG |
| Medical | PG | NEET PG |
| Engineering | UG | Engineering UG |
| Engineering | PG | Engineering PG |
| Law | UG | Law UG |
| Law | PG | Law PG |
| Management | UG | Management UG |
| Management | PG | Management PG |

The module registry must identify the academic-year coverage and implementation status of each module.

### Standard education datasets

Where applicable, education modules use the following datasets:

- `counselling.json`
- `cutoffs.json`
- `eligibility.json`
- `important-dates.json`
- `official-notifications.json`
- `seat-matrix.json`

A dataset may be empty or incomplete when authoritative information has not yet been collected. Empty data must not be replaced with fabricated records.

### Academic-year organization

Current academic year:

`2026-27`

Historical academic year:

`2025-26`

Academic-year records must remain isolated.

Each dataset must identify its applicable academic year and must not mix records from different cycles without explicit year-specific classification.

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

Course eligibility and entrance-examination requirements must be validated independently for the relevant programme, institution, authority and academic year.

The presence of a course identifier does not establish that a particular examination is required for that course.

—

## 8. NEET UG Historical and Current Data

**Directory:** `/data/education/medical/ug/neet-ug/`

The NEET UG registry manages examination, counselling and admission-related information across academic years.

### Dataset responsibilities

| File | Responsibility |
|—|—|
| `counselling.json` | Counselling authorities, procedures and rounds |
| `cutoffs.json` | Qualifying percentiles, examination cutoffs and admission ranks |
| `eligibility.json` | Examination and admission eligibility |
| `important-dates.json` | Officially announced dates and deadlines |
| `official-notifications.json` | Official notices and amendments |
| `seat-matrix.json` | Institution-wise sanctioned and counselling seat information |

The actual dataset availability must be reconciled with the filesystem and applicable module manifest.

### Academic-year policy

| Academic year | Classification |
|—|—|
| `2026-27` | `current_cycle` |
| `2025-26` | `historical` |

Other academic years must be classified according to their actual status and supporting records.

### Dataset separation

The following information must remain distinct:

1. NEET qualifying percentile.
2. NEET examination score.
3. All India Rank.
4. Category rank.
5. Opening rank.
6. Closing rank.
7. Sanctioned institutional intake.
8. Counselling seat availability.
9. Vacant seats.
10. Allotted seats.
11. Joined seats.

These values are not interchangeable.

For example, an examination score must not be inferred from an All India Rank, and a sanctioned intake must not be treated as actual counselling availability.

### Historical data policy

- Preserve the original academic-year identity.
- Do not overwrite previous counselling rounds.
- Record official amendments and revisions.
- Preserve source documents and provenance.
- Do not infer historical scores from ranks.
- Do not fabricate institution seat counts.
- Identify incomplete or partially verified datasets.
- Preserve historical records when current information changes.
- Record the source and date of every material correction.

—

## 9. Admission and Fee Data

Admission and fee information must be maintained in separate domain registries.

### Admissions

**File:** `/data/admissions/current.json`

Responsible for:

- Admission notifications.
- Course eligibility.
- Admission modes.
- Counselling schedules.
- Application deadlines.
- Admission stages.
- Admission status.
- Official source references.
- Academic-year applicability.

Admission records must distinguish application, counselling, allotment, acceptance and joining where these stages are applicable.

### Fees

**File:** `/data/fees/current.json`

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
- Other officially documented educational charges.

### Fee integrity rules

1. Never invent fee amounts.
2. Store currency explicitly.
3. Separate one-time and recurring fees.
4. Record the applicable academic year.
5. Preserve historical revisions.
6. Distinguish refundable and non-refundable charges.
7. Identify the responsible institution or authority.
8. Preserve official source evidence.
9. Record effective dates where applicable.
10. Distinguish application, examination, admission and counselling charges.

### Financial record requirements

Where applicable, fee records should identify:

- Amount.
- Currency.
- Charge category.
- Payment frequency.
- Refundability.
- Applicable programme.
- Institution.
- Academic year.
- Source.
- Verification status.
- Publication authorization.

Unknown values must remain null or unpopulated according to the relevant schema.

—

## 10. Historical Archive

**Directory:** `/data/archive/`

The archive preserves historical datasets, original records, revisions and integrity metadata.

### Archive documentation

- `archive/README.md`
- `archive/manifest/archive-index.json`
- `archive/manifest/archive-integrity.json`

### Archive responsibilities

- Preserve original dataset files.
- Maintain versioned archive paths.
- Generate SHA-256 checksums.
- Maintain archive indexes.
- Record restoration operations.
- Preserve source provenance.
- Retain historical academic-year identity.
- Prevent silent historical overwrites.
- Support controlled restoration.

### Archive integrity

SHA-256 checksums must be calculated against the original file bytes.

Checksum integrity and factual accuracy are separate controls:

- A valid checksum establishes that file contents match the recorded digest.
- It does not establish that the information in the file is accurate.
- Factual accuracy requires independent source verification.

### Archive path convention

Academic-year directories use:

```text
2025-26/
2026-27/
```

Legacy paths may be retained during controlled migration. New archive entries should follow the canonical academic-year naming convention.

### Restoration requirements

Restoration operations must:

1. Identify the archived record.
2. Verify the recorded checksum.
3. Preserve the original archive.
4. Record the restoration operator.
5. Record the restoration timestamp.
6. Maintain an audit record.
7. Validate the restored dataset.
8. Prevent unauthorized production publication.

—

## 11. Dataset Status Model

Dataset verification, dataset lifecycle and publication authorization are separate governance domains.

### A. Verification status

| Status | Meaning |
|—|—|
| `not_verified` | No verification completed |
| `pending` | Awaiting verification |
| `under_review` | Currently being reviewed |
| `partially_verified` | Some claims verified |
| `verified` | Required evidence checks completed |
| `rejected` | Data rejected |
| `conflicting` | Conflicting evidence identified |
| `expired` | Verification validity expired |
| `superseded` | Replaced by a newer record |
| `withdrawn` | Withdrawn from use |

### B. Publication authorization

| Status | Meaning |
|—|—|
| `draft` | Work in progress |
| `approved` | Authorized for publication |
| `published` | Publicly available |
| `unpublished` | Not publicly available |

### C. Dataset lifecycle

| Status | Meaning |
|—|—|
| `planned` | Planned but not configured |
| `configured` | Defined in configuration |
| `registered` | Registered in the applicable manifest |
| `active` | Operational for intended internal use |
| `inactive` | Not currently active |
| `in_progress` | Implementation or processing underway |
| `on_hold` | Temporarily suspended |
| `archived` | Preserved as historical data |
| `deprecated` | Retained for compatibility or historical reference |
| `deleted` | Removed through an authorized process |

### Enforcement requirements

The application must enforce the following independently:

- Dataset lifecycle status.
- Verification status.
- Publication authorization.
- Academic-year applicability.
- Source validity.
- Reference integrity.

A dataset must not become publicly available merely because it is registered or marked verified.

—

## 12. Security and Privacy

MedOrbits data must follow privacy-by-design and security-by-design principles.

### Security requirements

- Never store passwords or API secrets in JSON datasets.
- Never expose private candidate documents.
- Keep identity and financial documents in private storage.
- Apply access control to sensitive records.
- Validate all imported JSON.
- Reject untrusted remote schema resolution.
- Audit administrative changes.
- Apply data minimization.
- Protect personal information from unauthorized publication.
- Restrict access to administrative and verification functions.
- Preserve security-related audit records.

### Sensitive information

The following must not be included in public datasets:

- Identity document contents.
- Personal telephone numbers.
- Personal email addresses.
- Medical records.
- Financial documents.
- Authentication credentials.
- Private candidate records.
- Unnecessary personal identifiers.

### Document handling

Document metadata may be maintained in the data registry when permitted by the applicable schema.

Actual private documents must be stored in approved secure storage with access controls.

Public registry records must not expose private storage paths, unrestricted document URLs or authentication information.

### Data validation

All imported data must be checked for:

- Valid JSON syntax.
- Schema compliance.
- Unexpected fields.
- Invalid identifiers.
- Unsafe paths.
- Invalid source references.
- Sensitive information leakage.
- Unauthorized publication status.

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

### Runtime requirements

- Node.js `^22.19.0 || ^24.0.0 || >=26.0.0`
- npm `>=10.9.0`
- Package manager: `npm@10.9.0`

Use the committed lockfile for reproducible dependency installation.

The package installation process must not silently modify registered production datasets.

—

## 14. Validation Commands

The following commands are intended package-level validation interfaces. They are operational only when their corresponding scripts and dependencies exist.

### JSON syntax

```bash
npm run check:json
```

Checks JSON syntax across the configured data registry.

### Schema validation

```bash
npm run check:schemas
```

Validates registered JSON Schema definitions and their local references.

### Manifest validation

```bash
npm run check:manifest
```

Validates the central manifest and registered dataset metadata.

### Reference validation

```bash
npm run check:references
```

Checks reference identifiers, uniqueness and applicable relationships.

### Dataset validation

```bash
npm run check:datasets
```

Validates registered dataset structures against their applicable schemas.

### Academic-year validation

```bash
npm run check:academic-years
```

Checks academic-year consistency and dataset isolation.

### Integrity validation

```bash
npm run check:integrity
```

Validates checksum metadata and applicable archive integrity records.

### Complete validation

```bash
npm run validate
```

### CI validation and formatting

```bash
npm run ci
```

### Operational requirement

These commands depend on corresponding scripts and package configuration.

Referenced scripts must exist, be correctly configured and pass their own tests before the commands can be considered operational.

A documented command must not be represented as successfully implemented without execution evidence.

—

## 15. GitHub Actions Integration

The data registry should be validated as part of the MedOrbits repository CI pipeline.

### Recommended CI sequence

1. Checkout repository.
2. Configure a supported Node.js runtime.
3. Install dependencies using the committed lockfile.
4. Validate JSON syntax.
5. Validate JSON Schemas.
6. Validate central and domain manifests.
7. Resolve local schema references.
8. Validate dataset dependencies.
9. Validate reference registries.
10. Check academic-year consistency.
11. Validate historical data integrity.
12. Check source and provenance references.
13. Check publication authorization.
14. Run formatting checks.
15. Publish validation results.

### CI requirements

- Fail on malformed JSON.
- Fail on unresolved required references.
- Fail on duplicate dataset IDs.
- Fail on duplicate controlled vocabulary identifiers.
- Fail on missing required registered datasets.
- Fail on invalid schema definitions.
- Fail on invalid academic-year assignments.
- Fail on invalid provenance references.
- Fail on checksum mismatches.
- Fail on unauthorized public publication.
- Do not automatically publish production data.

### Publication gate

Public data releases must require:

1. Structural validation.
2. Schema validation.
3. Reference validation.
4. Source and provenance review.
5. Domain review.
6. Verification decision.
7. Separate publication authorization.

Successful CI execution does not automatically authorize public publication.

—

## 16. Data Contribution Workflow

All data modifications must follow a controlled and auditable workflow.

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
Provenance Recording
      |
      v
Domain Review
      |
      v
Verification Decision
      |
      v
Publication Authorization
      |
      v
Controlled Release
      |
      v
Historical Preservation
```

### Contribution rules

- Follow existing dataset naming conventions.
- Reuse canonical institution identifiers.
- Preserve source provenance.
- Do not duplicate reference values.
- Do not overwrite historical data.
- Update manifests when adding registered datasets.
- Update schemas when introducing new structures.
- Include tests for new validation rules.
- Preserve source document details.
- Record material corrections.
- Separate factual corrections from publication decisions.
- Retain an auditable change history.

### Source priority

Use authoritative sources appropriate to the specific information being collected.

For example:

- Examination information should be supported by the relevant examination authority.
- Counselling information should be supported by the responsible counselling authority.
- Regulatory claims should be supported by the applicable regulator.
- Institutional fee information should be supported by the institution or authorized government source.

One authority must not be assumed to validate information outside its jurisdiction.

—

## 17. Versioning and Change Management

The data package follows semantic versioning.

**Current package version:** `3.2.2`

### Versioning principles

- Package version and dataset version are independent.
- Schema versions are independent of academic years.
- Historical records retain their original academic-year identity.
- Breaking data-contract changes require a major schema version.
- Backward-compatible additions require a minor version.
- Backward-compatible corrections require a patch version.
- Every approved historical correction must remain auditable.
- Manifest changes must be reviewed.
- Source and verification history must be retained.

### Version separation

| Version type | Purpose |
|—|—|
| Package version | Data package release |
| Dataset version | Individual dataset revision |
| Schema version | Structural contract revision |
| Academic year | Applicable education or admission cycle |
| Archive revision | Preserved historical file revision |

Changing one version type must not automatically change the others.

### Change management

Material changes should record:

- Change identifier.
- Affected dataset.
- Previous revision.
- New revision.
- Reason for change.
- Source evidence.
- Reviewer.
- Approval status.
- Timestamp.
- Historical preservation reference.

—

## 18. Known Implementation Dependencies

The following components are required by the intended package architecture.

Their presence and operational status must be confirmed against the actual filesystem.

```text
/data/
├── index.js
├── package.json
├── package-lock.json
├── manifest.json
├── version.json
│
├── scripts/
│   ├── check-json.js
│   ├── validate-schemas.js
│   ├── validate-manifest.js
│   ├── validate-references.js
│   ├── validate-datasets.js
│   ├── validate-academic-years.js
│   └── validate-integrity.js
│
├── schemas/
│   └── manifest.schema.json
│
├── reference/
│   └── status-codes.json
│
└── sources/
    ├── source-registry.json
    ├── data-provenance.json
    ├── verification-status.json
    └── update-history.json
```

### Dependency requirements

- `index.js` must expose only supported registry functionality.
- `package.json` must define the actual available scripts.
- `package-lock.json` must correspond to the package configuration.
- The central manifest must accurately represent registered datasets.
- Schema references must resolve.
- Reference identifiers must be consistent.
- Source records must have valid provenance.
- Validation scripts must be implemented before their commands are advertised as operational.

### Filesystem reconciliation

Before enabling strict CI validation:

1. Inspect the actual data directory.
2. Identify missing files.
3. Identify unregistered files.
4. Resolve manifest discrepancies.
5. Validate local schema references.
6. Verify dataset identifiers.
7. Check academic-year paths.
8. Confirm source and provenance references.
9. Confirm validation scripts and package commands.
10. Record unresolved implementation dependencies.

—

## 19. Operational Checklist

### Registry and package

- [ ] Central manifest created and validated.
- [ ] Data package configuration validated.
- [ ] Package lockfile generated and committed.
- [ ] Package version reconciled.
- [ ] Filesystem reconciled with the central manifest.

### Schemas and references

- [ ] Schema registry established.
- [ ] JSON Schema Draft 2020-12 confirmed.
- [ ] Unique schema IDs enforced.
- [ ] Shared schema references resolved.
- [ ] Reference registries validated.
- [ ] Duplicate identifiers checked.
- [ ] Runtime reference relationships enforced.

### Sources and provenance

- [ ] Source registry validated.
- [ ] Source authority classifications reviewed.
- [ ] Provenance structure validated.
- [ ] Verification records reviewed.
- [ ] Update history operational.
- [ ] Official source evidence preserved.

### Education and fees

- [ ] Education modules reconciled with the filesystem.
- [ ] Academic-year coverage validated.
- [ ] Current-cycle datasets reviewed.
- [ ] Historical datasets preserved.
- [ ] NEET UG historical datasets reviewed.
- [ ] Seat matrix sources reviewed.
- [ ] Fee records verified against authoritative sources.
- [ ] Incomplete datasets clearly identified.

### Archive and security

- [ ] Archive index validated.
- [ ] Archive integrity policy implemented.
- [ ] SHA-256 checksums verified.
- [ ] Restoration procedures tested.
- [ ] Privacy controls reviewed.
- [ ] Sensitive document access restricted.
- [ ] Administrative changes audited.

### Automation and publication

- [ ] Validation scripts implemented.
- [ ] Package commands tested.
- [ ] CI integration completed.
- [ ] Publication authorization enforced.
- [ ] Unverified public records blocked.
- [ ] Production publication approval configured.

—

## 20. Governance Statement

The MedOrbits Global data directory is an internally governed data registry.

Its purpose is to maintain structured, traceable, consistent and verifiable information for education, medical admissions, counselling, institutions, fees, scholarships, employment and related services.

The central manifest is the primary registry of registered datasets. Reference registries provide controlled identifiers. Schemas define structural contracts. Source and provenance registries establish traceability. Verification records establish evidence-review status. Publication authorization controls public availability. Archive records preserve historical integrity.

These responsibilities must remain logically separate.

No dataset should be treated as officially verified merely because it exists in the repository, appears in a manifest, passes JSON syntax validation or satisfies a schema.

A checksum does not establish factual accuracy. A schema-valid dataset does not establish source authenticity. A verified dataset does not automatically receive publication authorization.

All public-facing information must satisfy the applicable requirements for:

1. Authoritative source verification.
2. Data and schema validation.
3. Reference integrity.
4. Academic-year consistency.
5. Provenance completeness.
6. Regulatory and domain review.
7. Separate publication authorization.
8. Security and privacy compliance.

MedOrbits Global Engineering is responsible for maintaining the data architecture, validation controls, registry consistency and governance processes.

**End of Document**

**Maintained by:** MedOrbits Global Engineering  
**Package:** `medorbits-data`  
**Version:** `3.2.2`  
**Policy:** `MO-DATA-README-001`
