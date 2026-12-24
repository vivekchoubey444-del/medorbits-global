# MEDORBITS RESOURCE MAPPINGS
## Mapping Architecture and Governance Standard

**Application:** MedOrbits  
**Directory:** `python/resources/mappings/`  
**Document Version:** 3.0.0  
**Classification:** Application Resource Configuration  
**Status:** Active Governance Specification

—

## 1. PURPOSE

The `python/resources/mappings/` directory maintains centralized mapping definitions used by MedOrbits Python modules and application services.

Mappings establish consistent relationships between different identifiers, names, codes, categories, statuses, classifications, external references, and normalized application values.

The directory provides a reusable and controlled source of mapping information across application components.

Primary objectives:

- Standardize application data representations.
- Maintain consistent identifier relationships.
- Normalize external and internal data values.
- Reduce duplicated mapping definitions.
- Support reliable data transformation and integration.
- Maintain traceability of mapping changes.
- Improve interoperability between application modules.
- Support validation and controlled mapping evolution.

—

## 2. DIRECTORY SCOPE

This directory is reserved for reusable mapping resources.

It may contain:

- JSON mapping definitions.
- YAML mapping definitions.
- CSV mapping datasets where appropriate.
- Versioned mapping catalogues.
- Mapping metadata.
- Mapping validation specifications.
- Mapping documentation.
- External-to-internal identifier relationships.

Application execution logic must remain in the appropriate Python source modules.

—

## 3. RECOMMENDED DIRECTORY STRUCTURE

```text
python/resources/mappings/
├── README.md
├── index.json
├── metadata/
│   └── README.md
├── identifiers/
│   └── README.md
├── academic/
│   └── README.md
├── admissions/
│   └── README.md
├── institutions/
│   └── README.md
├── geography/
│   └── README.md
├── courses/
│   └── README.md
├── categories/
│   └── README.md
├── statuses/
│   └── README.md
├── external/
│   └── README.md
├── normalization/
│   └── README.md
├── aliases/
│   └── README.md
├── validation/
│   └── README.md
└── versioning/
    └── README.md
```

The proposed subdirectories should be created when their mapping domains are introduced. Do not create empty mapping files containing invented application data.

—

## 4. MAPPING DOMAIN RESPONSIBILITIES

### 4.1 Identifiers

Maintains relationships between internal application identifiers and external reference identifiers.

Examples:

- Application identifiers.
- Student identifiers.
- Institution identifiers.
- Course identifiers.
- External system identifiers.

Requirements:

- Identifier uniqueness within the defined scope.
- Explicit identifier namespace.
- Stable references.
- No accidental identifier reassignment.

### 4.2 Academic

Maintains standardized academic terminology and classification mappings.

Examples:

- Academic qualifications.
- Academic streams.
- Examination categories.
- Academic session classifications.
- Education-level relationships.

### 4.3 Admissions

Maintains admission-related classification and terminology mappings.

Examples:

- Admission categories.
- Counselling classifications.
- Admission stages.
- Quota classifications.
- Application process terminology.

Official admission rules and eligibility criteria must be maintained in their authoritative domain resources rather than inferred from mapping values.

### 4.4 Institutions

Maintains institution-related mapping relationships.

Examples:

- Institution codes.
- Institution types.
- University affiliations.
- Internal institution references.
- External institution identifiers.

### 4.5 Geography

Maintains standardized geographical references.

Examples:

- Country codes.
- State and territory codes.
- District identifiers.
- Geographic aliases.
- Administrative area relationships.

Use authoritative geographic code systems where applicable.

### 4.6 Courses

Maintains course identifiers and standardized course classification relationships.

Examples:

- Course codes.
- Course names.
- Degree classifications.
- Course aliases.
- Internal and external course references.

### 4.7 Categories

Maintains reusable category relationships across application domains.

Examples:

- User categories.
- Document categories.
- Service classifications.
- Application classifications.

### 4.8 Statuses

Maintains controlled status mappings.

Examples:

- Application statuses.
- Document statuses.
- Review statuses.
- Processing statuses.
- Workflow classifications.

Do not silently replace existing application status values. Status transitions must follow their designated workflow rules.

### 4.9 External

Maintains mappings between MedOrbits values and external provider or integration values.

Requirements:

- Identify the external system.
- Record source identifiers.
- Maintain mapping provenance.
- Validate external references.
- Support controlled updates when external systems change.

### 4.10 Normalization

Maintains standardized transformation relationships for application data.

Examples:

- Text normalization references.
- Case normalization.
- Standardized naming relationships.
- Formatting classifications.
- Canonical value relationships.

Normalization must not destroy original source information where preservation is required.

### 4.11 Aliases

Maintains approved alternative names and equivalent terminology.

Examples:

- Institution aliases.
- Course aliases.
- Abbreviated names.
- Legacy identifiers.
- Alternative recognized labels.

Aliases must resolve to an explicitly defined canonical value.

—

## 5. MAPPING DATA STANDARDS

Every mapping resource should follow a predictable structure.

Recommended metadata fields:

- `mapping_id`
- `mapping_name`
- `mapping_type`
- `description`
- `version`
- `source_system`
- `target_system`
- `created_at`
- `updated_at`
- `effective_from`
- `effective_until`
- `status`
- `source_reference`

Recommended mapping entry fields:

- `source_value`
- `target_value`
- `source_code`
- `target_code`
- `canonical_value`
- `aliases`
- `active`
- `metadata`

Fields must be selected according to the actual mapping domain. They are not mandatory for every mapping resource.

—

## 6. IDENTIFIER GOVERNANCE

All identifier mappings must follow controlled identity management principles.

Requirements:

1. Identifiers must be unique within their defined namespace.
2. Internal identifiers must not be confused with external identifiers.
3. Identifier formats must be documented.
4. Existing identifiers must not be silently reassigned.
5. Deprecated identifiers must retain traceability where required.
6. External identifier changes must be reviewed.
7. Duplicate mapping relationships must be detected.
8. Referential integrity must be validated.

Identifiers must not contain confidential personal information unless explicitly required and governed by the relevant data policy.

—

## 7. VERSION CONTROL

Mapping resources must be version-controlled.

Version changes should distinguish:

- Major changes: Breaking mapping relationships or incompatible structure changes.
- Minor changes: New compatible mapping entries or supported classifications.
- Patch changes: Corrections, metadata updates, and non-breaking improvements.

Every material mapping change should include:

- Change description.
- Reason for modification.
- Affected mapping domain.
- Source or authority.
- Effective date where applicable.
- Reviewer or approval reference where required.

Historical mapping information should remain traceable where operational or regulatory requirements demand it.

—

## 8. VALIDATION REQUIREMENTS

Mapping resources must be validated before application use.

Validation should include:

- JSON or YAML syntax validation.
- Required field validation.
- Data type validation.
- Unique identifier checks.
- Duplicate source-value detection.
- Duplicate relationship detection.
- Canonical target validation.
- Alias resolution validation.
- Referential integrity checks.
- Version metadata validation.
- Effective-date consistency.
- Unsupported or deprecated value detection.

Invalid mapping resources must not silently enter production processing.

Validation failures should produce clear diagnostic information.

—

## 9. SECURITY AND DATA PROTECTION

Mapping resources must follow MedOrbits security and data governance requirements.

- Do not store passwords or API credentials.
- Do not store access tokens or private keys.
- Avoid unnecessary personal information.
- Protect confidential external identifiers.
- Validate imported mapping datasets.
- Restrict unauthorized modifications.
- Review third-party mapping sources before adoption.
- Preserve data provenance.
- Avoid exposing internal mapping information through public endpoints without authorization.

Mapping resources must not be treated as access-control policies unless explicitly designed and reviewed for that purpose.

—

## 10. SOURCE AUTHORITY AND PROVENANCE

Mapping relationships must be traceable to their source.

Acceptable source references may include:

- Official government publications.
- Recognized regulatory authorities.
- Official university or institutional records.
- Approved external integration specifications.
- Verified internal application catalogues.
- Approved business requirements.

Where a source cannot be verified, the mapping must be identified as unverified and must not be presented as an authoritative classification.

Conflicting sources require review before changing an existing authoritative mapping.

—

## 11. APPLICATION INTEGRATION

Python application modules should load mappings through centralized resource access mechanisms.

Recommended integration principles:

- Avoid hardcoded duplicate mapping dictionaries.
- Use validated resource loaders.
- Resolve resource paths independently of the current working directory.
- Validate mapping structure before use.
- Handle missing mapping resources explicitly.
- Avoid silent fallback to unrelated mapping values.
- Cache only when invalidation and refresh behavior are defined.
- Preserve mapping version information in relevant processing logs.

Mapping resources should remain separate from application business logic.

—

## 12. TESTING REQUIREMENTS

Mapping changes should be accompanied by suitable tests.

Recommended test coverage:

- Mapping file loading.
- Schema compliance.
- Identifier uniqueness.
- Duplicate detection.
- Alias resolution.
- Canonical value resolution.
- Invalid input handling.
- Deprecated mapping behavior.
- External mapping compatibility.
- Regression testing of dependent modules.

Mapping changes that affect admissions, institutions, courses, or application workflows require regression testing of dependent functionality.

—

## 13. CHANGE MANAGEMENT

Mapping changes must follow a controlled lifecycle:

1. Identify the mapping requirement.
2. Verify the authoritative source.
3. Review existing relationships.
4. Prepare the proposed mapping update.
5. Validate structure and identifiers.
6. Run relevant automated tests.
7. Review affected application dependencies.
8. Approve the change where required.
9. Release the updated mapping resource.
10. Maintain change history and provenance.

Production mapping changes must not be introduced through unreviewed temporary files.

—

## 14. OPERATIONAL RESTRICTIONS

The following are prohibited:

- Unverified mapping relationships presented as authoritative.
- Silent reassignment of established identifiers.
- Uncontrolled duplicate mappings.
- Unreviewed external source replacement.
- Credentials embedded in mapping files.
- Direct modification of production mapping resources without authorization.
- Deletion of historically required mapping relationships.
- Mapping changes that bypass validation.
- Business logic embedded in static mapping data.

—

## 15. MAINTENANCE

The mapping directory must be reviewed periodically.

Maintenance responsibilities include:

- Reviewing outdated mapping relationships.
- Identifying duplicate or unused entries.
- Checking external source changes.
- Maintaining canonical identifiers.
- Reviewing deprecated values.
- Validating mapping metadata.
- Updating documentation.
- Monitoring dependent application modules.
- Maintaining reproducible mapping releases.

—

## 16. DEFINITION OF DONE

A mapping resource is considered ready for controlled application use when:

- Its purpose and domain are documented.
- Its source authority is identified.
- Its structure is valid.
- Identifiers and relationships are validated.
- Duplicate and conflicting mappings are reviewed.
- Required tests pass.
- Dependent application modules are reviewed.
- Version information is maintained.
- Security requirements are satisfied.
- Approval requirements are fulfilled.

—

## 17. GOVERNANCE OWNERSHIP

**Application:** MedOrbits  
**Resource Domain:** Centralized Mapping Resources  
**Directory:** `python/resources/mappings/`  
**Classification:** Controlled Application Resources  
**Persistence:** Version-controlled  
**Validation:** Required before production use  
**Change Management:** Controlled  
**Source Authority:** Traceable  
**Security:** Restricted modification access  

**Document Version:** 3.0.0  
**Status:** Active Governance Specification
