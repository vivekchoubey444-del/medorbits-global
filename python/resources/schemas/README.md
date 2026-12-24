# MEDORBITS RESOURCE SCHEMAS
## Centralized Data Schema Architecture and Governance Standard

**Application:** MedOrbits  
**Directory:** `python/resources/schemas/`  
**Document Version:** 3.0.0  
**Classification:** Application Data Contracts  
**Status:** Active Governance Specification

—

## 1. PURPOSE

The `python/resources/schemas/` directory maintains centralized, reusable data schemas that define the structure, data types, constraints, relationships, and validation requirements of information processed by MedOrbits.

Schemas establish consistent data contracts across application modules, APIs, database integrations, document-processing services, external integrations, and automated workflows.

Primary objectives:

- Standardize application data structures.
- Define reusable validation contracts.
- Maintain consistent field definitions.
- Prevent invalid and malformed data.
- Support reliable application integration.
- Establish explicit data constraints.
- Reduce duplicated validation definitions.
- Maintain backward and forward compatibility.
- Support controlled schema evolution.
- Improve data integrity and interoperability.

—

## 2. DIRECTORY SCOPE

This directory is reserved for reusable schema definitions and schema-related metadata.

Supported formats may include:

- JSON Schema.
- YAML schema definitions.
- OpenAPI-compatible schema components.
- Reusable primitive schemas.
- Request and response schemas.
- Database-facing data contracts.
- Event and message schemas.
- Configuration schemas.
- Import and export schemas.
- Validation metadata.

Executable validation logic must remain within the designated Python source modules.

Database migration scripts and authoritative database DDL must remain in their designated database or migration directories.

—

## 3. RECOMMENDED DIRECTORY STRUCTURE

```text
python/resources/schemas/
├── README.md
├── index.json
├── metadata/
│   └── README.md
├── primitives/
│   └── README.md
├── common/
│   └── README.md
├── entities/
│   └── README.md
├── requests/
│   └── README.md
├── responses/
│   └── README.md
├── api/
│   └── README.md
├── database/
│   └── README.md
├── admissions/
│   └── README.md
├── academic/
│   └── README.md
├── applications/
│   └── README.md
├── users/
│   └── README.md
├── documents/
│   └── README.md
├── institutions/
│   └── README.md
├── courses/
│   └── README.md
├── integrations/
│   └── README.md
├── events/
│   └── README.md
├── configuration/
│   └── README.md
├── errors/
│   └── README.md
├── validation/
│   └── README.md
└── versioning/
    └── README.md
```

Create domain-specific directories as their schemas are introduced. Do not create artificial schemas or unsupported data contracts merely to populate the directory.

—

## 4. SCHEMA DOMAIN RESPONSIBILITIES

### 4.1 Metadata

Maintains descriptive information about registered schemas.

Recommended metadata:

- Schema identifier.
- Schema name.
- Description.
- Schema type.
- Schema version.
- Schema dialect.
- Owner or responsible module.
- Creation date.
- Last modification date.
- Lifecycle status.
- Compatibility information.

### 4.2 Primitives

Maintains reusable primitive data definitions.

Examples:

- String.
- Number.
- Integer.
- Boolean.
- Date.
- Date-time.
- Email.
- URI.
- Identifier.
- Currency amount.

Primitive schemas must define appropriate constraints and formats.

### 4.3 Common

Maintains reusable structures shared across application domains.

Examples:

- Address.
- Contact information.
- Pagination.
- Timestamps.
- Metadata.
- Audit information.
- Common identifier structures.

Common schemas must not introduce unnecessary dependencies on individual business modules.

### 4.4 Entities

Maintains reusable application entity structures.

Examples:

- Applicant.
- Institution.
- Course.
- Application.
- Document.
- User.
- Organization.

Entity schemas define data structure and constraints, not complete business workflows.

### 4.5 Requests

Maintains request payload schemas.

Examples:

- Registration requests.
- Application submission requests.
- Document upload metadata.
- Search requests.
- Profile update requests.
- Admission enquiry requests.

Request schemas must distinguish required and optional fields.

### 4.6 Responses

Maintains standardized response payload schemas.

Examples:

- Successful operation responses.
- Resource details.
- Collection responses.
- Pagination responses.
- Status responses.
- Validation results.

Response schemas must maintain consistent field naming and predictable structures.

### 4.7 API

Maintains reusable API-facing schema definitions.

Examples:

- API request components.
- API response components.
- Parameter structures.
- Authentication-related payload structures.
- Shared API data models.

OpenAPI documentation should reference the appropriate canonical schema definitions where practical.

### 4.8 Database

Maintains database-facing data contracts and validation structures.

Examples:

- Database record representations.
- Data transfer structures.
- Database import and export formats.
- Column-level data constraints.
- Database serialization contracts.

Database schemas must reflect the actual configured database engine and deployed schema.

JSON Schema definitions must not be treated as substitutes for SQL constraints, indexes, foreign keys, or migrations.

### 4.9 Admissions

Maintains admission-related data structures.

Examples:

- Admission enquiry data.
- Counselling application structures.
- Admission session information.
- Admission document metadata.
- Admission workflow payloads.

Official eligibility rules and regulatory requirements must be maintained from verified authoritative sources.

### 4.10 Academic

Maintains academic data contracts.

Examples:

- Academic qualification records.
- Examination details.
- Academic session structures.
- Marks and grading information.
- Education history.

### 4.11 Applications

Maintains application-management data contracts.

Examples:

- Application records.
- Application submission payloads.
- Review information.
- Application status structures.
- Application metadata.

Schema definitions must remain compatible with the actual application data model and approved workflow.

### 4.12 Users

Maintains user-related data contracts.

Examples:

- User profiles.
- Account metadata.
- Contact information.
- User preferences.
- Role references.

Authentication credentials and sensitive security material must not be embedded in ordinary profile schemas.

### 4.13 Documents

Maintains document-related data structures.

Examples:

- Document metadata.
- Document classification.
- Upload information.
- Verification records.
- Document processing results.

Binary file storage and document access control must be implemented by the appropriate application services.

### 4.14 Institutions

Maintains institution-related data structures.

Examples:

- Institution profiles.
- Institutional identifiers.
- University affiliations.
- Institution classification.
- Institution contact information.

### 4.15 Courses

Maintains course-related data contracts.

Examples:

- Course identifiers.
- Course names.
- Qualification levels.
- Course classifications.
- Course availability information.

### 4.16 Integrations

Maintains data contracts used for external system communication.

Examples:

- External API payloads.
- Third-party integration responses.
- Webhook payloads.
- Import and export structures.
- External identifier relationships.

External schemas must retain source-system provenance.

### 4.17 Events

Maintains event and message payload schemas.

Examples:

- Application submitted events.
- Document verification events.
- Payment status events.
- Notification events.
- Administrative activity events.

Event schemas should include event identity, event type, timestamp, and version where applicable.

### 4.18 Configuration

Maintains validation schemas for application configuration resources.

Examples:

- Environment configuration.
- Service configuration.
- Feature configuration.
- Integration configuration.
- Runtime configuration.

Secret values must not be stored in schema definitions.

### 4.19 Errors

Maintains standardized error structures.

Examples:

- General application errors.
- Validation errors.
- Authentication errors.
- Authorization errors.
- Resource-not-found errors.
- Integration errors.

Error schemas must not expose internal stack traces or sensitive implementation information.

### 4.20 Validation

Maintains schema-validation specifications.

Examples:

- Validation profiles.
- Reusable constraints.
- Schema compatibility definitions.
- Validation metadata.
- Cross-field validation references.

Complex business validation must remain in the appropriate application service layer.

—

## 5. SCHEMA FORMAT STANDARDS

JSON Schema should be the primary format for portable JSON data contracts unless a domain has an approved alternative.

Use an explicitly declared schema dialect.

Recommended baseline:

`https://json-schema.org/draft/2020-12/schema`

Every independently maintained JSON Schema should define:

- `$schema`
- `$id`
- `title`
- `description`
- `type`
- `properties`, where applicable
- `required`, where applicable
- `additionalProperties` policy
- Appropriate constraints

Example structural definition:

```json
{
  “$schema”: “https://json-schema.org/draft/2020-12/schema”,
  “$id”: “https://medorbits.in/schemas/example.schema.json”,
  “title”: “Example Schema”,
  “description”: “Illustrative reusable data contract.”,
  “type”: “object”,
  “properties”: {
    “identifier”: {
      “type”: “string”,
      “minLength”: 1
    }
  },
  “required”: [
    “identifier”
  ],
  “additionalProperties”: false
}
```

This example is illustrative and does not define an actual MedOrbits business entity.

—

## 6. SCHEMA NAMING CONVENTIONS

Schema filenames should be descriptive and predictable.

Recommended format:

`<domain>.<entity-or-purpose>.schema.json`

Examples:

- `application.schema.json`
- `application-request.schema.json`
- `application-response.schema.json`
- `document.schema.json`
- `validation-error.schema.json`
- `email.schema.json`
- `identifier.schema.json`

Naming requirements:

- Use lowercase characters.
- Use hyphens consistently.
- Include the schema purpose.
- Avoid ambiguous filenames.
- Avoid duplicate schema identifiers.
- Maintain stable `$id` values.
- Distinguish primitive, entity, request, and response schemas.

—

## 7. FIELD DEFINITION GOVERNANCE

Every schema field should have a clearly defined purpose.

Recommended field properties include:

- Data type.
- Description.
- Required or optional status.
- Minimum and maximum constraints.
- String format.
- Enumeration values.
- Pattern restrictions.
- Nullability.
- Default behavior where appropriate.
- Deprecation status where applicable.

Requirements:

1. Use consistent field names.
2. Define appropriate data types.
3. Avoid ambiguous or overloaded fields.
4. Distinguish identifiers from display labels.
5. Define date and timestamp formats explicitly.
6. Avoid unnecessary unrestricted fields.
7. Define nullable behavior deliberately.
8. Document externally sourced values.
9. Preserve compatibility where required.

—

## 8. REQUIRED AND OPTIONAL FIELD POLICY

Schemas must clearly distinguish required and optional properties.

Requirements:

- Required fields must be listed explicitly.
- Optional fields must have documented behavior.
- Nullable values must be distinguished from missing properties.
- Default values must not be assumed unless explicitly defined.
- Conditional requirements must be documented.
- Dependent fields must use appropriate schema constraints.

Missing required information must produce a validation failure.

—

## 9. REUSABLE SCHEMA REFERENCES

Common definitions should be reused through controlled schema references.

Recommended mechanisms:

- `$ref`
- `$defs`
- Shared primitive schemas.
- Common entity definitions.
- Versioned schema identifiers.

Requirements:

- References must resolve correctly.
- Circular references must be controlled.
- External references must use approved sources.
- Referenced schema versions must remain compatible.
- Schema loaders must handle unresolved references safely.

Avoid copying identical schema definitions into multiple domain directories.

—

## 10. VALIDATION REQUIREMENTS

Schema resources must be validated before application use.

Validation should include:

- JSON syntax validation.
- YAML syntax validation where applicable.
- Schema dialect validation.
- Schema meta-validation.
- Unique `$id` checks.
- Reference resolution.
- Required field validation.
- Data type validation.
- Format validation.
- Enumeration validation.
- Constraint consistency.
- Circular reference detection.
- Compatibility checks.
- Duplicate definition detection.

Invalid schemas must not silently enter production validation workflows.

—

## 11. VERSIONING AND COMPATIBILITY

Schema changes must follow controlled version management.

Major changes:

- Removing required properties.
- Changing existing field types incompatibly.
- Changing identifier semantics.
- Removing supported enumeration values.
- Breaking existing consumer contracts.

Minor changes:

- Adding compatible optional properties.
- Introducing new supported schema definitions.
- Adding compatible metadata.

Patch changes:

- Correcting descriptions.
- Fixing non-breaking constraints.
- Updating documentation.
- Correcting schema metadata.

Compatibility must be assessed against actual consumers rather than assumed from version numbers alone.

Historical schemas should remain traceable where audit, integration, or document reproducibility requirements demand them.

—

## 12. API CONTRACT GOVERNANCE

API schemas must maintain consistent contracts between clients and services.

Requirements:

- Request and response structures must be explicit.
- Error response formats must be standardized.
- Pagination structures must be consistent.
- Authentication and authorization requirements must be documented separately.
- API version compatibility must be maintained.
- Deprecated fields must follow a controlled transition.
- OpenAPI references must resolve successfully.

Schema validation does not replace endpoint-level authorization or business-rule enforcement.

—

## 13. DATABASE CONTRACT GOVERNANCE

Database-facing schemas must reflect the actual database implementation.

Requirements:

- Identify the target database engine.
- Maintain consistency with the deployed database structure.
- Validate data types and nullability.
- Review primary and foreign key relationships.
- Review uniqueness constraints.
- Maintain compatibility with approved migrations.
- Distinguish database records from API response models.
- Avoid treating JSON Schema as executable database DDL.

Changes to database structures must follow the approved migration process.

—

## 14. SECURITY AND DATA PROTECTION

Schema definitions must follow MedOrbits security requirements.

- Do not embed credentials or access tokens.
- Avoid unnecessary personal information.
- Define appropriate input constraints.
- Restrict unexpected properties where appropriate.
- Validate untrusted input.
- Prevent unsafe type coercion.
- Avoid excessive payload sizes.
- Protect sensitive field definitions.
- Prevent uncontrolled external schema retrieval.
- Use approved schema sources.
- Avoid exposing internal implementation details through error responses.

Schemas are validation contracts, not substitutes for access control, encryption, or data protection mechanisms.

—

## 15. SENSITIVE DATA CLASSIFICATION

Where schemas represent sensitive information, document the relevant data classification.

Possible classifications:

- Public.
- Internal.
- Confidential.
- Restricted.

Sensitive field definitions should identify appropriate handling requirements.

Do not place actual personal records or confidential production data inside schema fixtures or examples.

—

## 16. TESTING REQUIREMENTS

Schema changes should include automated validation tests.

Recommended coverage:

- Valid sample payload acceptance.
- Invalid payload rejection.
- Required field enforcement.
- Data type enforcement.
- Boundary constraints.
- Enumeration validation.
- Reference resolution.
- Cross-schema compatibility.
- Backward compatibility.
- Regression testing.
- Security-related input validation.

Tests must use synthetic or appropriately anonymized sample data.

—

## 17. CHANGE MANAGEMENT

Schema modifications must follow a controlled lifecycle:

1. Identify the data-contract requirement.
2. Select the appropriate schema domain.
3. Define the schema identifier and dialect.
4. Review existing schema dependencies.
5. Prepare the schema change.
6. Validate syntax and structure.
7. Run automated schema tests.
8. Review compatibility with consumers.
9. Obtain required approval.
10. Release the approved schema.
11. Maintain version and change history.

Production schema changes must not bypass validation and compatibility review.

—

## 18. OPERATIONAL RESTRICTIONS

The following are prohibited:

- Unvalidated schemas in production workflows.
- Duplicate or conflicting schema identifiers.
- Uncontrolled external references.
- Unreviewed breaking contract changes.
- Credentials inside schema resources.
- Unsupported or ambiguous data types.
- Silent acceptance of malformed payloads.
- Uncontrolled schema dialect mixing.
- Database changes performed through JSON Schema alone.
- Business authorization implemented only through schema validation.
- Removal of historical schemas without required review.

—

## 19. MAINTENANCE

The schema directory must be reviewed periodically.

Maintenance responsibilities include:

- Reviewing outdated schema definitions.
- Checking unresolved references.
- Validating schema dialect consistency.
- Identifying duplicated definitions.
- Reviewing deprecated properties.
- Checking consumer compatibility.
- Updating metadata and documentation.
- Maintaining schema test coverage.
- Reviewing security constraints.
- Maintaining reproducible schema releases.

—

## 20. DEFINITION OF DONE

A schema is considered ready for controlled application use when:

- Its purpose and domain are documented.
- Its identifier is unique and stable.
- Its schema dialect is declared.
- Its structure is valid.
- Its references resolve correctly.
- Required fields and constraints are defined.
- Compatibility has been reviewed.
- Security requirements are satisfied.
- Relevant automated tests pass.
- Version information is maintained.
- Required approvals are completed.

—

## 21. GOVERNANCE OWNERSHIP

**Application:** MedOrbits  
**Resource Domain:** Centralized Data Schemas  
**Directory:** `python/resources/schemas/`  
**Primary Format:** JSON Schema  
**Recommended Dialect:** Draft 2020-12  
**Classification:** Application Data Contracts  
**Persistence:** Version-controlled  
**Validation:** Required before production use  
**Compatibility:** Controlled  
**Change Management:** Controlled  
**Security:** Restricted modification access  

**Document Version:** 3.0.0  
**Status:** Active Governance Specification
