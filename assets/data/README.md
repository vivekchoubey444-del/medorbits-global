MedOrbits Global — Data Directory & Governance Guide

Document: assets/data/README.md
Version: 1.2.0
Baseline Date: 2026-10-24
Encoding: UTF-8
Primary Format: JSON
Status: Repository Documentation

⸻

1. Overview

The assets/data/ directory contains structured datasets used by MedOrbits Global for education, admissions, institutional information, scholarships, career services, recruitment, and other platform features.

These datasets provide a consistent data layer for the frontend, backend services, administrative workflows, and supporting applications.

All datasets must follow the repository’s data governance, validation, security, and maintenance standards.

Core objectives

* Maintain a centralized source for structured platform data.
* Use consistent JSON structures and naming conventions.
* Support reliable frontend and backend data integration.
* Preserve traceability to authoritative information sources.
* Reduce duplication and conflicting records.
* Support controlled updates and predictable versioning.
* Prevent unpublished, unverified, or sensitive information from entering public datasets.

⸻

2. Directory Architecture

The directory is organized by functional domain.

assets/
└── data/
    ├── README.md
    │
    ├── admissions/
    │   ├── medical/
    │   │   ├── ug/
    │   │   └── pg/
    │   ├── engineering/
    │   ├── management/
    │   └── other/
    │
    ├── education/
    │   ├── medical/
    │   │   ├── ug/
    │   │   └── pg/
    │   ├── engineering/
    │   ├── management/
    │   └── general/
    │
    ├── institutions/
    │   ├── colleges.json
    │   ├── universities.json
    │   └── institutions.json
    │
    ├── geography/
    │   ├── countries.json
    │   ├── states.json
    │   └── locations.json
    │
    ├── finance/
    │   ├── fees.json
    │   ├── scholarships.json
    │   └── financial-aid.json
    │
    ├── careers/
    │   ├── jobs.json
    │   ├── internships.json
    │   ├── career-options.json
    │   └── recruitment-services.json
    │
    ├── services/
    │   ├── hostels.json
    │   ├── documents.json
    │   ├── counselling.json
    │   └── student-services.json
    │
    ├── reference/
    │   ├── currencies.json
    │   ├── languages.json
    │   ├── qualifications.json
    │   └── entrance-exams.json
    │
    └── shared/
        ├── categories.json
        ├── countries.json
        └── common-options.json

Note: This is the recommended logical organization. The directory listing is not proof that every example file or folder currently exists in the repository.

⸻

3. Data File Standards

All data files must follow these conventions.

Standard	Requirement
File format	JSON
Character encoding	UTF-8
Naming	Lowercase kebab-case
Indentation	Two spaces
Property names	camelCase
Text values	Unicode-compatible
Dates	ISO 8601
Currency	Explicit ISO 4217 currency code
Identifiers	Stable and unique
Trailing commas	Not permitted
Comments	Not permitted in JSON
Duplicate keys	Not permitted

Example

{
  “schemaVersion”: “1.0.0”,
  “lastUpdated”: “2026-10-24”,
  “currency”: “INR”,
  “items”: [
    {
      “id”: “ITEM-001”,
      “name”: “Example Institution”,
      “status”: “active”
    }
  ]
}

⸻

4. Dataset Governance

Every production dataset should have a clearly defined owner, source, update process, and validation requirement.

4.1 Dataset metadata

Where applicable, datasets should include:

Field	Purpose
schemaVersion	Identifies the dataset structure version
lastUpdated	Date of the latest dataset update
generatedAt	Timestamp when a file was generated
source	Primary information source
sources	Supporting source references
status	Publication or record status
currency	Currency used for monetary values
academicSession	Applicable academic session
version	Dataset release version

Metadata requirements should be defined by the relevant JSON Schema rather than assumed to be identical across all datasets.

4.2 Data ownership

Each dataset must have an assigned responsible team or maintainer.

Responsibilities include:

* Maintaining data accuracy.
* Reviewing source authority.
* Updating outdated information.
* Resolving duplicate records.
* Checking schema compatibility.
* Documenting significant changes.
* Approving publication where required.

4.3 Source hierarchy

Use the following source priority when collecting information:

1. Government departments and official portals.
2. Statutory and regulatory authorities.
3. Official counselling committees and examination authorities.
4. Official university and institutional websites.
5. Official admission brochures and notifications.
6. Recognized professional and educational organizations.
7. Secondary publications for supplementary context.

Secondary sources must not override conflicting official information without documented review.

⸻

5. Verification and Publication Status

Data verification and publication approval are separate responsibilities.

Recommended record statuses:

Status	Meaning
draft	Record is being prepared
pending_review	Awaiting review
verified	Checked against acceptable sources
published	Approved for public use
archived	Retained for historical reference
rejected	Not approved for use

Verification requirements

Before publication:

* Confirm the source is identifiable.
* Check the relevant date and academic session.
* Verify important values against official sources.
* Record the verification date.
* Identify the responsible reviewer.
* Confirm that the dataset passes its applicable schema.
* Check that no restricted personal information is exposed.

A verified record must not automatically be treated as published.

⸻

6. Domain-Specific Data Requirements

6.1 Medical education and admissions

Medical education datasets may contain:

* NEET UG and NEET PG information.
* Eligibility requirements.
* Counselling schedules.
* College and university information.
* Seat matrices.
* Category-wise cutoffs.
* Admission quotas.
* Course duration.
* Internship requirements.
* Admission documents.
* Official notifications.

Critical requirements:

* Identify the academic session.
* Identify the relevant counselling authority.
* Distinguish official data from estimates.
* Preserve category and quota definitions.
* Verify seat availability against the applicable official seat matrix.
* Never present historical cutoffs as guaranteed admission thresholds.

6.2 Institutional information

Institution records should include applicable fields such as:

* Institution ID.
* Official institution name.
* Institution type.
* University affiliation.
* Recognition or approval information.
* Address and geographical details.
* Official website.
* Available courses.
* Contact information intended for public display.
* Source references.
* Verification status.

6.3 Fees and financial information

Fee datasets should distinguish:

* Tuition fees.
* Admission fees.
* Registration fees.
* Hostel charges.
* Security deposits.
* Examination fees.
* Other mandatory charges.
* Optional charges.

Every fee record should identify:

* Currency.
* Academic session.
* Applicable course.
* Institution.
* Admission category or quota, where relevant.
* Payment frequency.
* Official source.
* Verification date.

Do not combine one-time charges and recurring charges into an unexplained total.

6.4 Scholarships and financial aid

Scholarship records should capture:

* Scholarship name.
* Provider.
* Eligibility criteria.
* Applicable courses.
* Geographic restrictions.
* Award amount or amount range.
* Application period.
* Official application URL.
* Required documents.
* Verification status.

Expired opportunities should be archived or clearly marked rather than displayed as currently available.

6.5 Careers, jobs and recruitment

Career datasets may include:

* Job opportunities.
* Internships.
* Career pathways.
* Professional qualifications.
* Recruitment services.
* Employer information.
* Application requirements.
* Job locations.
* Experience requirements.
* Compensation ranges, where verified.

Job listings should distinguish verified employer information from third-party listings and user-submitted opportunities.

Do not publish misleading vacancy claims or guarantee employment.

6.6 Geography and international education

Geographical and international education datasets may include:

* Countries.
* States and regions.
* Cities.
* Universities.
* Institutions.
* Languages.
* Currency information.
* International admission requirements.

Use standardized country codes and currency codes wherever applicable.

Country-specific admission, visa, licensing, and recognition requirements must be associated with the relevant jurisdiction and verification date.

⸻

7. Identifiers and Relationships

Use stable identifiers for records that may be referenced by multiple datasets.

Recommended identifier patterns:

Entity	Example
Institution	INST-000001
University	UNIV-000001
Course	COURSE-000001
Scholarship	SCH-000001
Job	JOB-000001
Internship	INTERN-000001
Admission record	ADM-000001

Identifier rules

* IDs must be unique within their defined entity type.
* IDs should remain stable when display names change.
* Slugs should be URL-friendly.
* Relationships should use identifiers rather than duplicated records.
* Deleted or archived IDs should not be reassigned.

Application-level validation must verify that referenced IDs actually exist.

⸻

8. Date, Currency and Number Standards

Dates

Use ISO 8601 date format:

YYYY-MM-DD

Example:

{
  “applicationStartDate”: “2026-08-01”,
  “applicationEndDate”: “2026-09-15”
}

For timestamps, use an explicit timezone:

2026-10-24T10:30:00+05:30

Do not use ambiguous date formats such as 10/11/2026.

Currency

Use ISO 4217 codes:

{
  “amount”: 125000,
  “currency”: “INR”
}

Do not store currency symbols as the only currency identifier.

Numeric values

* Store numerical values as JSON numbers.
* Do not add thousands separators inside numeric values.
* Do not store percentages as formatted text.
* Document whether amounts are annual, monthly, semester-wise, or one-time.

⸻

9. JSON Schema Validation

All structured production datasets should have an associated JSON Schema wherever practical.

Schemas are maintained centrally under:

assets/schemas/

Validation should cover:

* Required properties.
* Data types.
* Enumerated values.
* Identifier formats.
* Date formats.
* Numeric boundaries.
* Array constraints.
* Nested object structures.
* Additional property policies.
* Cross-record relationships where application-level checks are required.

Validation layers

Layer	Responsibility
JSON parsing	Confirms valid JSON syntax
Schema validation	Confirms structural conformance
Data validation	Checks business rules and relationships
Source verification	Checks factual accuracy and authority
Publication review	Confirms approval for public release

Passing JSON Schema validation does not establish factual accuracy.

⸻

10. Data Quality Requirements

Every production dataset should be reviewed for:

* Missing required fields.
* Duplicate identifiers.
* Duplicate records.
* Invalid URLs.
* Broken references.
* Incorrect data types.
* Invalid date ranges.
* Inconsistent currency codes.
* Outdated academic sessions.
* Conflicting institutional information.
* Missing source attribution.
* Unverified financial or admission claims.

Automated checks should run during development and CI workflows.

Manual review remains necessary for factual and regulatory information.

⸻

11. Data Lifecycle and Freshness

Datasets should follow a controlled lifecycle:

Collection
    ↓
Normalization
    ↓
Validation
    ↓
Source Verification
    ↓
Review and Approval
    ↓
Publication
    ↓
Monitoring
    ↓
Update or Archival

Freshness requirements

Data category	Recommended review
Admission notifications	On every official update
Counselling schedules	On every official update
Seat matrices	On every official revision
Fee structures	Each academic session and upon revision
Scholarships	Before and during application periods
Job listings	At the defined listing expiry or review date
Institution profiles	Periodically and when changes are reported
General reference data	When authoritative changes occur

These are maintenance recommendations, not claims that the datasets are automatically refreshed.

⸻

12. Security and Privacy

The assets/data/ directory is intended for approved application data and public reference datasets.

Never store:

* Passwords.
* API keys.
* Access tokens.
* Database credentials.
* Private authentication data.
* Unredacted identity documents.
* Confidential student records.
* Sensitive personal information without an approved protected-data architecture.

Private records must be handled through secured backend services and appropriate access controls.

Public data rules

* Publish only information approved for public access.
* Remove unnecessary personal contact information.
* Avoid exposing internal administrative identifiers.
* Sanitize user-generated content before rendering.
* Validate URLs before using them.
* Do not treat frontend visibility controls as security controls.

⸻

13. Frontend and Backend Integration

Datasets may be consumed by frontend applications and backend services.

Integration principles

* Use centralized data-loading utilities.
* Avoid hardcoding large datasets inside UI components.
* Validate API responses.
* Handle missing and unavailable data.
* Use stable record identifiers.
* Apply filtering and pagination for large collections.
* Keep public and private data access separate.
* Avoid exposing internal filesystem paths.

Recommended data flow

JSON Dataset
     ↓
Validation Layer
     ↓
Data Access Layer
     ↓
Application Services
     ↓
API / Frontend
     ↓
User Interface

The actual integration method may differ by dataset and deployment environment.

⸻

14. Change Management

Every significant dataset change should be traceable.

Record:

* Dataset name.
* Change date.
* Changed fields.
* Reason for change.
* Source reference.
* Reviewer, where applicable.
* Compatibility impact.

Versioning

Use semantic versioning for independently versioned dataset contracts where appropriate:

Change	Version impact
Backward-compatible correction	Patch
Backward-compatible new fields	Minor
Breaking structural change	Major

Data content updates do not automatically require a schema major-version change.

Breaking changes should include migration guidance and compatibility review.

⸻

15. Maintenance Responsibilities

Repository maintainers should:

1. Keep directory structures consistent.
2. Review new datasets before merging.
3. Validate JSON syntax and schemas.
4. Check references and identifiers.
5. Verify official sources.
6. Remove obsolete or duplicate records.
7. Preserve historical information where required.
8. Update documentation when structures change.
9. Review security and privacy implications.
10. Keep automated validation workflows operational.

⸻

16. Validation Commands

Validate an individual JSON file:

python -m json.tool assets/data/example.json

Validate all JSON files in the data directory:

find assets/data -type f -name “*.json” -print0 |
while IFS= read -r -d ‘’ file; do
    python -m json.tool “$file” > /dev/null || exit 1
done

Run the repository’s dedicated validator, if available:

python scripts/validate-assets-data.py

Run project checks:

npm run check

Commands must be aligned with the scripts and tools actually present in the repository. JSON syntax validation alone does not perform schema validation or factual verification.

⸻

17. Contribution Checklist

Before adding or updating a dataset, confirm:

* [ ]	The file is stored in the correct domain directory.
* [ ]	The filename follows kebab-case.
* [ ]	The file uses valid UTF-8 JSON.
* [ ]	Duplicate JSON keys are absent.
* [ ]	Required metadata is present.
* [ ]	Identifiers are stable and unique.
* [ ]	Dates and currency values follow project standards.
* [ ]	Applicable JSON Schema validation passes.
* [ ]	External references are valid and traceable.
* [ ]	Official sources support important claims.
* [ ]	Sensitive information is excluded.
* [ ]	Changes are documented.
* [ ]	Related application integrations remain compatible.

⸻

18. Important Disclaimer

MedOrbits Global provides educational, admission, institutional, financial, and career-related information for general guidance.

Admission rules, eligibility criteria, counselling schedules, seat availability, fee structures, scholarships, employment opportunities, and regulatory requirements may change.

Users should confirm important decisions through the relevant official authority, institution, employer, or government portal.

The presence of a dataset in this directory does not, by itself, establish that its information is current, verified, approved, or suitable for a particular decision.

⸻

19. Document Maintenance

Property	Value
Document	Data Directory & Governance Guide
Path	assets/data/README.md
Version	1.2.0
Format	Markdown
Encoding	UTF-8
Baseline date	2026-10-24
Owner	MedOrbits Global
Review cycle	Periodic and upon structural changes

End of Document