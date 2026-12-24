# MEDORBITS PYTHON RESOURCES
## Centralized Resource Architecture and Governance Standard

**Application:** MedOrbits  
**Directory:** `python/resources/`  
**Document Version:** 4.0.0  
**Classification:** Shared Application Resources  
**Status:** Active Governance Specification

—

## 1. PURPOSE

The `python/resources/` directory provides a centralized repository for reusable, structured, application-independent and domain-specific resources consumed by MedOrbits Python modules and services.

It establishes a consistent location for resource definitions that should remain separate from executable application code, runtime state, temporary artifacts, and deployment-specific configuration.

Primary objectives:

- Centralize reusable application resources.
- Establish consistent resource organization.
- Reduce duplicated resource definitions.
- Support controlled resource discovery.
- Maintain data integrity and provenance.
- Standardize reusable schemas, templates, and mappings.
- Support multilingual and domain-specific resources.
- Maintain compatibility across application modules.
- Enable controlled resource versioning.
- Improve maintainability and operational reliability.

—

## 2. DIRECTORY SCOPE

This directory may contain:

- Structured resource definitions.
- Mapping catalogues.
- Reusable templates.
- Data schemas.
- Reference datasets.
- Static application catalogues.
- Localization resources.
- Validation definitions.
- Resource metadata.
- Resource documentation.
- Approved static configuration resources.

This directory must not become a general-purpose storage location for:

- Executable application modules.
- Temporary processing files.
- Runtime logs.
- User-uploaded documents.
- Database backups.
- Production secrets.
- Private credentials.
- Uncontrolled generated outputs.

—

## 3. RECOMMENDED DIRECTORY STRUCTURE

```text
python/resources/
├── README.md
├── index.json
├── mappings/
│   └── README.md
├── templates/
│   └── README.md
├── schemas/
│   └── README.md
├── datasets/
│   └── README.md
├── catalogues/
│   └── README.md
├── constants/
│   └── README.md
├── enums/
│   └── README.md
├── localization/
│   └── README.md
├── translations/
│   └── README.md
├── reference-data/
│   └── README.md
├── taxonomies/
│   └── README.md
├── validation/
│   └── README.md
├── metadata/
│   └── README.md
├── policies/
│   └── README.md
├── examples/
│   └── README.md
└── versioning/
    └── README.md
```

The proposed directories should be introduced according to actual application requirements. Do not populate directories with fabricated or unsupported production data.

—

## 4. RESOURCE DOMAIN RESPONSIBILITIES

### 4.1 Mappings

Maintains reusable relationships between internal and external values.

Examples:

- Identifier mappings.
- Institution mappings.
- Course mappings.
- Academic classifications.
- Admission classifications.
- Geographic relationships.
- External system identifiers.

Refer to `mappings/README.md` for detailed mapping governance.

### 4.2 Templates

Maintains reusable content and presentation templates.

Examples:

- HTML templates.
- Email templates.
- Document templates.
- Report templates.
- Notification templates.
- Application templates.
- Print layouts.

Refer to `templates/README.md` for template governance.

### 4.3 Schemas

Maintains reusable data-contract definitions.

Examples:

- JSON Schema definitions.
- Primitive schemas.
- Request schemas.
- Response schemas.
- Entity schemas.
- API contract schemas.
- Database-facing data contracts.

Refer to `schemas/README.md` for schema governance.

### 4.4 Datasets

Maintains approved static datasets required by application services.

Examples:

- Verified reference datasets.
- Approved classification datasets.
- Static lookup datasets.
- Controlled sample datasets.

Datasets must include provenance and update information where applicable.

### 4.5 Catalogues

Maintains structured collections of recognized application resources.

Examples:

- Service catalogues.
- Course catalogues.
- Institution catalogues.
- Document catalogues.
- Application resource catalogues.

Catalogue records must have defined identifiers and ownership.

### 4.6 Constants

Maintains reusable non-secret application constants.

Examples:

- Supported format identifiers.
- Standard resource names.
- Shared application labels.
- Stable operational values.

Runtime configuration and environment-specific values must remain in their designated configuration locations.

### 4.7 Enums

Maintains controlled enumerations and finite classification definitions.

Examples:

- Application status classifications.
- Document status classifications.
- Processing states.
- Service categories.

Enum changes must be reviewed for compatibility with database values, API consumers, and application workflows.

### 4.8 Localization

Maintains language and locale-related resource definitions.

Examples:

- Locale identifiers.
- Date-format definitions.
- Number-format definitions.
- Currency-format references.
- Language preferences.

### 4.9 Translations

Maintains translated application resource content.

Examples:

- Interface labels.
- Notification messages.
- Error messages.
- Help content.
- Template translations.

Translation resources must preserve the meaning and placeholders of their original content.

### 4.10 Reference Data

Maintains authoritative or verified reference information used across application domains.

Examples:

- Geographic references.
- Recognized institution identifiers.
- Academic classification references.
- Standardized terminology.

Reference data must include source provenance and review information.

### 4.11 Taxonomies

Maintains hierarchical classification structures.

Examples:

- Course classification hierarchies.
- Academic subject taxonomies.
- Document classification hierarchies.
- Service classification structures.

Taxonomy relationships must be validated for uniqueness, consistency, and hierarchy integrity.

### 4.12 Validation

Maintains reusable validation definitions and resource validation specifications.

Examples:

- Resource validation rules.
- Dataset validation definitions.
- Metadata validation requirements.
- Cross-resource consistency specifications.

Executable validation engines must remain within application source code.

### 4.13 Metadata

Maintains descriptive information about registered resources.

Examples:

- Resource identifiers.
- Resource names.
- Resource versions.
- Resource ownership.
- Resource formats.
- Source references.
- Lifecycle status.

### 4.14 Policies

Maintains approved, reusable resource governance definitions.

Examples:

- Resource retention references.
- Resource lifecycle definitions.
- Classification policies.
- Resource access requirements.

Policies must not override higher-level security, legal, or organizational requirements.

### 4.15 Examples

Maintains non-production examples for development and validation.

Examples:

- Sample JSON payloads.
- Synthetic reference records.
- Schema validation fixtures.
- Template rendering examples.

Examples must not contain real personal records, credentials, or confidential production information.

### 4.16 Versioning

Maintains resource versioning standards and compatible resource history references.

Examples:

- Resource release metadata.
- Version compatibility records.
- Deprecation references.
- Change history metadata.

Authoritative Git history should remain the primary source of repository change history.

—

## 5. RESOURCE CLASSIFICATION

Every resource should have a clearly defined classification.

Recommended classifications:

| Classification | Description |
|—|—|
| Static | Changes infrequently and is version-controlled. |
| Reference | Represents recognized or authoritative reference information. |
| Reusable | Shared across multiple application modules. |
| Domain-specific | Belongs to a defined application domain. |
| Localized | Contains language or locale-specific content. |
| Template | Used to generate structured output. |
| Contract | Defines an expected data structure. |
| Example | Used for development and testing only. |

A resource must not be treated as authoritative solely because it is stored in this directory.

—

## 6. RESOURCE NAMING CONVENTIONS

Resource names must be descriptive and predictable.

Requirements:

- Use lowercase filenames.
- Use hyphens or underscores consistently.
- Avoid ambiguous abbreviations.
- Use meaningful domain identifiers.
- Distinguish templates from schemas and datasets.
- Avoid duplicate resource identifiers.
- Use explicit file extensions.
- Maintain stable names for referenced resources.

Recommended examples:

- `application-statuses.json`
- `institution-catalogue.json`
- `course-mappings.json`
- `application.schema.json`
- `application-acknowledgement.html`
- `resource-index.json`

—

## 7. RESOURCE METADATA STANDARD

Registered resources should maintain descriptive metadata where applicable.

Recommended fields:

- `resource_id`
- `resource_name`
- `resource_type`
- `description`
- `domain`
- `format`
- `version`
- `status`
- `source`
- `owner`
- `created_at`
- `updated_at`
- `effective_from`
- `effective_until`

Metadata requirements must reflect the actual resource type.

Do not require irrelevant fields for simple resources such as primitive definitions.

—

## 8. RESOURCE INDEX AND DISCOVERY

The root `index.json` may provide a machine-readable catalogue of registered resources.

Recommended responsibilities:

- Identify registered resource files.
- Describe resource categories.
- Maintain stable resource identifiers.
- Record resource versions.
- Identify lifecycle status.
- Support controlled resource discovery.
- Avoid hardcoded filesystem assumptions in application modules.

Index requirements:

- Valid JSON syntax.
- Unique resource identifiers.
- Valid relative paths.
- No references outside the approved resource directory.
- No duplicate resource registration.
- Consistent metadata.
- Explicit handling of missing resources.

The index must not become an uncontrolled duplicate of the actual resource definitions.

—

## 9. RESOURCE LOADING GOVERNANCE

Python application modules must use approved resource-loading mechanisms.

Requirements:

- Resolve resource paths independently of the current working directory.
- Validate file existence before loading.
- Validate resource format.
- Handle missing or malformed resources explicitly.
- Prevent path traversal.
- Avoid arbitrary filesystem access.
- Support deterministic resource selection.
- Maintain appropriate caching and invalidation policies.
- Avoid loading untrusted external resources automatically.

Resource-loading implementation must remain in the appropriate Python source modules.

—

## 10. DATA INTEGRITY AND CONSISTENCY

All resources must follow appropriate data integrity requirements.

Validation should include:

- Syntax validation.
- Structural validation.
- Identifier uniqueness.
- Required metadata checks.
- Reference integrity.
- Duplicate detection.
- Data type validation.
- Domain consistency.
- Version compatibility.
- Source provenance verification.

Invalid resources must not silently enter production workflows.

—

## 11. SOURCE AUTHORITY AND PROVENANCE

Resources derived from external sources must maintain traceability.

Acceptable source references may include:

- Official government publications.
- Recognized regulatory authorities.
- Official institutional publications.
- Approved integration specifications.
- Verified internal application catalogues.
- Approved organizational documentation.

Where a source cannot be verified, identify the resource as unverified.

Conflicting source information must be reviewed before modifying an authoritative resource.

—

## 12. VERSIONING AND LIFECYCLE

Resource changes must follow controlled version management.

Major changes:

- Breaking resource structures.
- Removing established identifiers.
- Changing resource semantics incompatibly.
- Breaking dependent application integrations.

Minor changes:

- Adding compatible resource entries.
- Introducing new supported resource definitions.
- Adding optional metadata.

Patch changes:

- Correcting metadata.
- Fixing non-breaking resource definitions.
- Updating descriptions.
- Correcting non-breaking formatting issues.

Resource lifecycle states may include:

- Draft.
- Under review.
- Approved.
- Active.
- Deprecated.
- Retired.

Only approved resources should enter production workflows where approval is required.

—

## 13. SECURITY AND DATA PROTECTION

Resource files must follow MedOrbits security and privacy requirements.

- Never store passwords or API credentials.
- Do not embed private access tokens.
- Avoid unnecessary personal information.
- Protect confidential reference datasets.
- Validate imported resource files.
- Restrict unauthorized modifications.
- Prevent path traversal during resource loading.
- Avoid uncontrolled external resource retrieval.
- Review third-party resource provenance.
- Prevent exposure of internal resource information.
- Use synthetic data in development examples.

Resource storage does not automatically grant permission to access or disclose its contents.

—

## 14. DEPENDENCY AND INTEGRATION GOVERNANCE

Resource dependencies must be explicit and controlled.

Requirements:

- Document cross-resource dependencies.
- Maintain stable resource references.
- Avoid circular dependencies where possible.
- Validate referenced resources.
- Review dependent application modules before breaking changes.
- Maintain compatibility between schemas, templates, mappings, and datasets.
- Avoid duplicated definitions across resource domains.

A change to a shared resource must include an assessment of all known consumers.

—

## 15. TESTING REQUIREMENTS

Resource changes should include suitable automated validation tests.

Recommended test coverage:

- Resource discovery.
- Resource loading.
- File format validation.
- Schema compliance.
- Reference resolution.
- Identifier uniqueness.
- Mapping consistency.
- Template rendering.
- Localization integrity.
- Version compatibility.
- Missing resource handling.
- Invalid resource rejection.
- Security-related validation.

Tests should use synthetic or appropriately anonymized data.

—

## 16. CHANGE MANAGEMENT

Resource modifications must follow a controlled lifecycle:

1. Identify the resource requirement.
2. Select the appropriate resource domain.
3. Verify the authoritative source where applicable.
4. Define resource metadata.
5. Prepare the resource.
6. Validate structure and content.
7. Review dependencies.
8. Run automated tests.
9. Obtain required approval.
10. Release the approved resource.
11. Maintain version and change history.

Production resource changes must not bypass applicable validation and approval requirements.

—

## 17. OPERATIONAL RESTRICTIONS

The following are prohibited:

- Unverified reference data presented as authoritative.
- Credentials stored in resource files.
- Uncontrolled external resource dependencies.
- Duplicate or conflicting resource identifiers.
- Unreviewed breaking changes.
- Temporary runtime files stored as permanent resources.
- User-uploaded files stored in this directory.
- Business logic embedded in static resource definitions.
- Unvalidated resource loading.
- Silent replacement of approved resources.
- Unauthorized modification of production resource definitions.

—

## 18. MAINTENANCE

The resource directory must be reviewed periodically.

Maintenance responsibilities include:

- Reviewing outdated resources.
- Checking resource index accuracy.
- Validating resource references.
- Identifying duplicate definitions.
- Reviewing deprecated resources.
- Verifying source provenance.
- Checking compatibility with application modules.
- Updating resource documentation.
- Maintaining automated validation coverage.
- Reviewing security and access requirements.

—

## 19. DEFINITION OF DONE

A resource is considered ready for controlled application use when:

- Its purpose and domain are documented.
- Its classification is defined.
- Its format is valid.
- Its identifiers are consistent.
- Its source is traceable where applicable.
- Its metadata is maintained.
- Its dependencies are reviewed.
- Its security requirements are satisfied.
- Relevant automated tests pass.
- Its version and lifecycle status are defined.
- Required approvals are completed.

—

## 20. GOVERNANCE OWNERSHIP

**Application:** MedOrbits  
**Resource Domain:** Centralized Python Resources  
**Directory:** `python/resources/`  
**Classification:** Shared Application Resources  
**Persistence:** Version-controlled  
**Discovery:** Controlled resource index  
**Validation:** Required before production use  
**Source Authority:** Traceable where applicable  
**Change Management:** Controlled  
**Security:** Restricted modification access  

**Document Version:** 4.0.0  
**Status:** Active Governance Specification
