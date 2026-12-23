# MedOrbits API Schemas — Data Contracts and Validation Standards

**Project:** MedOrbits Global  
**Directory:** `api/schemas/`  
**Document:** `README.md`  
**Document Version:** 2.0.0  
**Status:** Engineering Standard  
**Schema Standards:** JSON Schema and OpenAPI 3.x  
**Primary Format:** JSON  
**Contract Scope:** API requests, responses, shared data models and integration payloads  
**Maintenance Owner:** Backend Engineering  
**Last Updated:** 2026-12-22

—

## 1. Purpose

The `api/schemas/` directory stores reusable API data schemas, JSON Schema definitions, OpenAPI component schemas, request and response structures, data type specifications, field constraints, validation rules, serialization formats, error response models and shared data contracts.

Its purpose is to establish a consistent, reusable and version-controlled source of truth for data structures exchanged across MedOrbits API endpoints and services.

Schemas MUST support:

- Consistent request and response structures.
- Reliable server-side data validation.
- Standardized field definitions and data types.
- Reusable API contract components.
- Controlled serialization and deserialization.
- Predictable error response structures.
- Interoperability between frontend and backend services.
- Integration compatibility with approved external systems.
- Backward-compatible API evolution.
- Automated schema validation and contract testing.

## 2. Scope

This directory MAY contain:

- JSON Schema documents.
- OpenAPI component schema definitions.
- Shared request schemas.
- Shared response schemas.
- Common data type definitions.
- Reusable field definitions.
- Pagination schemas.
- Error and validation schemas.
- Authentication-related data contracts.
- Application and admission data contracts.
- Document metadata schemas.
- Payment and transaction data schemas.
- Notification and communication schemas.
- Career and recruitment data schemas.
- External integration payload schemas.
- Schema examples and fixtures.
- Schema compatibility documentation.

This directory MUST contain contract definitions rather than runtime business logic.

The following MUST remain in their designated application directories:

- Runtime validators and middleware.
- Controllers and route handlers.
- Database models and migrations.
- Repository implementations.
- Business logic.
- Authentication implementations.
- Serialization service implementations.
- External integration clients.

## 3. Recommended Directory Structure

```text
api/
└── schemas/
    ├── README.md
    ├── index.json
    ├── common/
    │   ├── identifiers.schema.json
    │   ├── timestamps.schema.json
    │   ├── pagination.schema.json
    │   ├── metadata.schema.json
    │   └── address.schema.json
    ├── primitives/
    │   ├── string.schema.json
    │   ├── number.schema.json
    │   ├── boolean.schema.json
    │   ├── date.schema.json
    │   └── email.schema.json
    ├── requests/
    │   └── .gitkeep
    ├── responses/
    │   └── .gitkeep
    ├── errors/
    │   ├── error.schema.json
    │   └── validation-error.schema.json
    ├── authentication/
    │   └── .gitkeep
    ├── users/
    │   └── .gitkeep
    ├── education/
    │   └── .gitkeep
    ├── admissions/
    │   └── .gitkeep
    ├── applications/
    │   └── .gitkeep
    ├── documents/
    │   └── .gitkeep
    ├── payments/
    │   └── .gitkeep
    ├── scholarships/
    │   └── .gitkeep
    ├── careers/
    │   └── .gitkeep
    ├── recruitment/
    │   └── .gitkeep
    ├── notifications/
    │   └── .gitkeep
    ├── integrations/
    │   └── .gitkeep
    ├── examples/
    │   └── .gitkeep
    ├── fixtures/
    │   └── .gitkeep
    └── changelog/
        └── .gitkeep
```

This structure is a recommendation. Create directories as actual schema requirements arise.

## 4. Schema Standards

### 4.1 Supported Standards

Schema definitions SHOULD use:

- JSON Schema Draft 2020-12 for standalone JSON Schema documents.
- OpenAPI 3.x-compatible Schema Objects for OpenAPI component definitions.
- JSON as the primary schema serialization format.

JSON Schema and OpenAPI Schema Objects MUST NOT be treated as automatically interchangeable in every context.

When sharing definitions between standards, verify compatibility with the selected OpenAPI version and validation tooling.

### 4.2 Schema Requirements

Every maintained schema SHOULD:

- Have a unique and descriptive identifier.
- Define its intended purpose.
- Declare the applicable schema dialect.
- Use explicit property types.
- Define required fields.
- Define appropriate field constraints.
- Document enumerated values.
- Use reusable references where appropriate.
- Avoid unnecessary duplication.
- Define additional-property behavior deliberately.
- Include valid examples where useful.
- Be version-controlled.
- Be validated in CI.

### 4.3 Schema Identifiers

Use stable identifiers for reusable JSON Schema documents.

Example:

```json
{
  “$schema”: “https://json-schema.org/draft/2020-12/schema”,
  “$id”: “https://medorbits.in/schemas/common/identifiers.schema.json”,
  “title”: “Common Identifier”,
  “description”: “Reusable identifier definition for MedOrbits API contracts.”,
  “type”: “string”,
  “minLength”: 1,
  “maxLength”: 128
}
```

Schema identifiers MUST remain stable and unique.

Do not change a schema identifier merely because its file has been reorganized.

## 5. Naming Conventions

Use descriptive, consistent filenames.

Recommended conventions:

| Schema type | Naming convention |
|—|—|
| Request | `*.request.schema.json` |
| Response | `*.response.schema.json` |
| Shared model | `*.schema.json` |
| Error | `*.error.schema.json` |
| Validation | `*.validation.schema.json` |
| Pagination | `pagination.schema.json` |
| Authentication | `authentication.schema.json` |
| Integration | `*.integration.schema.json` |

Use lowercase kebab-case filenames.

Use consistent JSON property naming across public contracts. The recommended convention is camelCase.

Example:

```json
{
  “userId”: “user-identifier”,
  “createdAt”: “2026-12-22T12:00:00.000Z”,
  “applicationStatus”: “submitted”
}
```

## 6. Shared Data Types and Field Constraints

Common field definitions SHOULD be reused where practical.

### 6.1 String Fields

Define:

- Minimum length.
- Maximum length.
- Allowed patterns.
- Format where supported.
- Normalization expectations.

### 6.2 Numeric Fields

Define:

- Minimum and maximum values.
- Integer versus decimal behavior.
- Precision and scale where applicable.
- Unit and currency where relevant.
- Whether negative values are allowed.

### 6.3 Boolean Fields

Use explicit boolean values.

Do not use ambiguous string representations such as `”yes”`, `”no”`, `”true”` or `”false”` where a JSON boolean is expected.

### 6.4 Date and Time Fields

Use documented date and time formats.

Recommended formats:

| Type | Format |
|—|—|
| Date | `YYYY-MM-DD` |
| UTC timestamp | ISO 8601 date-time |
| Time | Documented ISO-compatible time representation |

Example:

```json
{
  “dateOfBirth”: “2002-04-15”,
  “createdAt”: “2026-12-22T12:00:00.000Z”
}
```

Date-only values MUST NOT be silently interpreted as UTC timestamps.

Timestamp fields SHOULD use UTC unless the contract explicitly requires another timezone representation.

### 6.5 Identifiers

Identifiers MUST have documented:

- Data type.
- Format.
- Length limits.
- Case-sensitivity behavior.
- Uniqueness expectations.
- Scope.

Do not expose database-specific identifiers or internal keys unless they are intentionally part of the public API contract.

## 7. Required and Optional Properties

Schema authors MUST distinguish required and optional properties.

Example:

```json
{
  “type”: “object”,
  “properties”: {
    “name”: {
      “type”: “string”,
      “minLength”: 1,
      “maxLength”: 120
    },
    “email”: {
      “type”: “string”,
      “format”: “email”
    },
    “phone”: {
      “type”: [“string”, “null”]
    }
  },
  “required”: [“name”, “email”],
  “additionalProperties”: false
}
```

Requirements:

- Required fields MUST be explicitly listed.
- Optional fields MUST have documented behavior.
- Nullable fields MUST be distinguished from omitted fields.
- Defaults MUST NOT be assumed unless defined by the contract.
- Unknown properties MUST be handled deliberately.
- Write schemas SHOULD reject unexpected writable fields where appropriate.

A property that is optional is not necessarily nullable.

A property that is nullable is not necessarily optional.

## 8. Request and Response Schemas

Request and response contracts SHOULD be defined separately.

### 8.1 Request Schemas

Request schemas MUST define:

- Accepted fields.
- Required properties.
- Data types.
- Field constraints.
- Allowed enumerations.
- Nested object structure.
- Cross-field validation requirements where expressible.
- Additional-property behavior.

Request schemas MUST NOT permit unauthorized modification of protected fields.

### 8.2 Response Schemas

Response schemas SHOULD define:

- Returned fields.
- Data types.
- Nullability.
- Collection structures.
- Metadata.
- Pagination.
- Error representations.
- Date and time formats.

Response schemas MUST reflect the actual public API contract rather than exposing complete database models.

### 8.3 Separate Read and Write Contracts

Where appropriate, define separate schemas for:

- Resource creation.
- Resource updates.
- Resource retrieval.
- Administrative views.
- Public views.
- Internal integration payloads.

Do not reuse one unrestricted schema for every operation when the allowed fields differ.

## 9. Reusable Components and References

Use `$ref` to reuse common definitions where appropriate.

Example:

```json
{
  “$schema”: “https://json-schema.org/draft/2020-12/schema”,
  “$id”: “https://medorbits.in/schemas/common/timestamps.schema.json”,
  “title”: “Timestamp Fields”,
  “type”: “object”,
  “properties”: {
    “createdAt”: {
      “type”: “string”,
      “format”: “date-time”
    },
    “updatedAt”: {
      “type”: [“string”, “null”],
      “format”: “date-time”
    }
  },
  “required”: [“createdAt”],
  “additionalProperties”: false
}
```

Example reference:

```json
{
  “$schema”: “https://json-schema.org/draft/2020-12/schema”,
  “type”: “object”,
  “properties”: {
    “id”: {
      “$ref”: “../common/identifiers.schema.json”
    }
  },
  “required”: [“id”],
  “additionalProperties”: false
}
```

Reference requirements:

- References MUST resolve correctly.
- External references MUST use approved sources.
- Circular references MUST be handled deliberately.
- Untrusted remote schema references MUST NOT be loaded automatically.
- Schema resolution MUST be restricted to approved locations.
- Schema references MUST be tested in CI.

Avoid deeply nested or unnecessarily complicated reference chains.

## 10. Validation Rules

Schemas MUST define structural validation rules.

Depending on the data type, use:

- `type`
- `required`
- `properties`
- `items`
- `minLength`
- `maxLength`
- `minimum`
- `maximum`
- `exclusiveMinimum`
- `exclusiveMaximum`
- `minItems`
- `maxItems`
- `uniqueItems`
- `pattern`
- `enum`
- `const`
- `format`
- `additionalProperties`
- `minProperties`
- `maxProperties`
- `oneOf`
- `anyOf`
- `allOf`
- `not`

Validation behavior MUST be consistent with the selected JSON Schema dialect and validator implementation.

### 10.1 Format Validation

Common formats include:

- `date`
- `date-time`
- `time`
- `email`
- `uri`
- `uuid`
- `hostname`
- `ipv4`
- `ipv6`

A format annotation does not guarantee that every validator enforces format assertions.

Configure and test format validation explicitly.

### 10.2 Business Validation

Not every business rule can be represented by JSON Schema.

Examples:

- User ownership.
- Application eligibility.
- Payment status transitions.
- Admission deadlines.
- Resource availability.
- Cross-record consistency.
- Role-based permissions.

These MUST also be enforced by appropriate backend services and authorization policies.

A valid schema does not establish that a business operation is authorized or valid.

## 11. Error Response Schemas

Reusable error schemas SHOULD define a stable error contract.

Example:

```json
{
  “$schema”: “https://json-schema.org/draft/2020-12/schema”,
  “$id”: “https://medorbits.in/schemas/errors/error.schema.json”,
  “title”: “API Error Response”,
  “type”: “object”,
  “properties”: {
    “success”: {
      “const”: false
    },
    “message”: {
      “type”: “string”,
      “minLength”: 1
    },
    “error”: {
      “type”: “object”,
      “properties”: {
        “code”: {
          “type”: “string”,
          “minLength”: 1
        },
        “details”: {
          “type”: “array”,
          “items”: {
            “type”: “object”
          }
        }
      },
      “required”: [“code”],
      “additionalProperties”: false
    },
    “meta”: {
      “type”: “object”
    }
  },
  “required”: [“success”, “message”, “error”, “meta”],
  “additionalProperties”: false
}
```

Error schemas MUST NOT permit:

- Stack traces.
- Database exception messages.
- SQL statements.
- Credentials.
- Authentication tokens.
- Internal filesystem paths.
- Sensitive submitted values.

Error details SHOULD use stable machine-readable codes.

## 12. Pagination and Collection Schemas

Reusable pagination definitions SHOULD be used for collection endpoints.

Recommended fields:

```json
{
  “page”: 1,
  “limit”: 20,
  “total”: 100,
  “totalPages”: 5,
  “hasNextPage”: true,
  “hasPreviousPage”: false
}
```

Pagination schemas SHOULD define:

- Page number or cursor.
- Page-size limits.
- Total count behavior where supported.
- Continuation behavior.
- Empty-result behavior.

Collection schemas MUST NOT permit unbounded response structures without an explicit reason.

## 13. Domain-Specific Schema Governance

Schemas SHOULD be organized by business domain.

Potential domains include:

| Domain | Schema responsibility |
|—|—|
| Authentication | Credentials, tokens and session contracts |
| Users | Profiles and account data |
| Education | Courses and educational information |
| Admissions | Admission requirements and counselling |
| Applications | Application records and status |
| Documents | Document metadata and verification |
| Payments | Transactions and payment states |
| Scholarships | Scholarship details and eligibility |
| Careers | Career guidance and employment |
| Recruitment | Job listings and recruitment workflows |
| Notifications | Notification payloads and preferences |
| Integrations | External provider contracts |

Domain schemas MUST use stable field definitions and documented relationships.

Sensitive domain data MUST be limited to fields necessary for the relevant operation.

## 14. Serialization and Deserialization

Serialization and deserialization MUST follow documented contract rules.

### 14.1 Serialization

- Return only approved response properties.
- Use documented JSON data types.
- Serialize timestamps consistently.
- Avoid leaking internal model fields.
- Handle null and omitted values deliberately.
- Preserve documented numeric precision.
- Avoid inconsistent enum representations.

### 14.2 Deserialization

- Validate incoming JSON before business processing.
- Reject or deliberately handle unsupported fields.
- Enforce field constraints.
- Prevent unsafe type coercion.
- Avoid trusting client-provided defaults.
- Validate nested objects and arrays.
- Reject malformed or unsupported payloads.

### 14.3 Numeric Precision

For financial values, define currency and precision explicitly.

Avoid floating-point calculations for monetary arithmetic where they can introduce precision errors.

Use an approved decimal or integer minor-unit representation consistently across the API contract.

## 15. Sensitive Data and Privacy

Schemas MUST consider data classification and privacy requirements.

Sensitive fields may include:

- Personal identifiers.
- Contact details.
- Date of birth.
- Identity documents.
- Academic records.
- Application information.
- Payment references.
- Authentication-related information.

Requirements:

- Do not expose unnecessary personal fields.
- Separate public and private response contracts.
- Restrict sensitive fields to authorized operations.
- Do not include credentials in examples.
- Use synthetic data in fixtures.
- Avoid storing actual identity documents in this directory.
- Document data-retention requirements where relevant.
- Apply appropriate access and audit controls in runtime services.

Schema validation MUST NOT be treated as a substitute for authorization or privacy enforcement.

## 16. Schema Versioning and Backward Compatibility

Schemas MUST evolve in a controlled manner.

### 16.1 Versioning Principles

- Preserve compatibility where practical.
- Document breaking changes.
- Avoid silently changing field meaning.
- Avoid changing established data types.
- Avoid removing required contract properties without a migration plan.
- Keep version-specific contracts available where necessary.
- Review dependent endpoints and services before changing shared schemas.

### 16.2 Generally Non-Breaking Changes

Subject to actual client behavior:

- Adding an optional field.
- Adding a new independent schema.
- Adding a new endpoint-specific contract.
- Adding optional metadata.

### 16.3 Potentially Breaking Changes

- Removing a field.
- Renaming a field.
- Changing a field type.
- Making an optional field required.
- Narrowing accepted enum values.
- Changing nullability.
- Changing field meaning.
- Changing serialization behavior.
- Tightening validation for previously accepted client input.

Even adding a response field can affect strict clients. Compatibility MUST be evaluated rather than assumed.

### 16.4 Shared Schema Changes

Changes to shared schemas require impact analysis.

Review:

- All referencing schemas.
- OpenAPI components.
- API endpoints.
- Frontend consumers.
- Background workers.
- External integrations.
- Existing stored data.
- Automated contract tests.

## 17. Testing and Quality Assurance

Schema definitions MUST be validated before integration.

### 17.1 Required Validation

Where applicable, validate:

- JSON syntax.
- Schema dialect.
- Schema structure.
- Schema references.
- Example payloads.
- Required fields.
- Data types.
- Field constraints.
- Enumerations.
- Nested object structures.
- Request and response compatibility.
- OpenAPI references.

### 17.2 Test Categories

- Schema syntax tests.
- JSON Schema validation tests.
- Positive validation tests.
- Negative validation tests.
- Boundary-value tests.
- Nullability tests.
- Reference-resolution tests.
- OpenAPI compatibility tests.
- API contract tests.
- Backward-compatibility tests.
- Regression tests.

### 17.3 Test Fixtures

Fixtures MUST:

- Use synthetic data.
- Avoid production credentials.
- Avoid real personal documents.
- Represent valid and invalid cases.
- Remain deterministic where practical.
- Be traceable to the relevant schema.

### 17.4 CI Requirements

CI SHOULD validate:

1. All maintained schema files parse successfully.
2. Schema identifiers are unique.
3. Schema references resolve.
4. Schema dialects are supported.
5. Examples conform to their schemas.
6. OpenAPI references remain valid.
7. Contract changes are reviewed.
8. Breaking changes are identified.

A schema validation failure MUST prevent the relevant contract from being treated as verified.

## 18. Security Requirements

Schema processing MUST be performed safely.

- Restrict external reference resolution.
- Avoid automatic retrieval of untrusted remote schemas.
- Prevent excessive nesting and pathological payload sizes.
- Apply request-size limits before schema validation.
- Use maintained validation libraries.
- Avoid unsafe regular expressions.
- Control validation time and resource consumption.
- Avoid exposing raw validation internals to API clients.
- Prevent schema examples from containing real secrets.
- Review schemas that accept arbitrary nested objects.

Schemas using `additionalProperties: true` or unrestricted object structures SHOULD receive additional review.

## 19. Documentation and Examples

Every important reusable schema SHOULD include:

- Title.
- Description.
- Schema identifier.
- Schema dialect.
- Properties.
- Required fields.
- Field constraints.
- Example payloads where useful.
- Compatibility notes for public contracts.

Examples MUST be valid against their associated schemas.

Examples MUST NOT contain real credentials, personal documents or production data.

## 20. Schema Change Management

Every meaningful schema modification SHOULD be documented.

Recommended changelog structure:

```markdown
# Schema Changelog

## [2.0.0] - YYYY-MM-DD

### Added
- New reusable data contracts.

### Changed
- Updated schema definitions and constraints.

### Deprecated
- Legacy schema definitions.

### Removed
- Retired schema contracts.

### Fixed
- Schema validation defects.

### Security
- Security-related schema restrictions.
```

Schema changes SHOULD include:

- Change description.
- Reason for change.
- Affected schemas.
- Affected API endpoints.
- Compatibility assessment.
- Test evidence.
- Migration requirements where applicable.

Do not record a change as released until the corresponding release has been verified.

## 21. Development Checklist

### Schema Design

- [ ] Schema has a clear purpose.
- [ ] Schema identifier is unique.
- [ ] Schema dialect is declared.
- [ ] Naming conventions are followed.
- [ ] Properties use explicit data types.
- [ ] Required and optional fields are defined.
- [ ] Nullability is intentional.
- [ ] Constraints are documented.
- [ ] Additional-property behavior is deliberate.
- [ ] Reusable definitions are referenced appropriately.

### Contract Integrity

- [ ] Request and response schemas are separated where necessary.
- [ ] Internal database fields are not unnecessarily exposed.
- [ ] Error structures follow approved conventions.
- [ ] Examples conform to their schemas.
- [ ] References resolve correctly.
- [ ] Date and time formats are consistent.
- [ ] Numeric precision is defined where necessary.
- [ ] Shared schema dependencies have been reviewed.

### Security and Privacy

- [ ] Sensitive fields are minimized.
- [ ] Unauthorized writable fields are restricted.
- [ ] No real credentials are included.
- [ ] No production personal data is included.
- [ ] External references are controlled.
- [ ] Complex validation cannot cause excessive resource consumption.
- [ ] Runtime authorization remains separately enforced.

### Quality and Release

- [ ] JSON syntax validation passes.
- [ ] Schema validation passes.
- [ ] Reference validation passes.
- [ ] Positive tests are included.
- [ ] Negative tests are included.
- [ ] Compatibility impact is reviewed.
- [ ] OpenAPI documentation is synchronized.
- [ ] Schema changelog is updated where appropriate.

## 22. Engineering Ownership

| Responsibility | Owner |
|—|—|
| Schema architecture | Backend Engineering |
| Shared data contracts | Backend Engineering |
| Request and response schemas | Backend Engineering |
| JSON Schema validation | Backend Engineering |
| OpenAPI integration | Backend Engineering |
| Security review | Security Engineering |
| Contract testing | Quality Engineering |
| Compatibility review | Backend Engineering |
| Documentation maintenance | Engineering |

Changes to shared schemas, authentication contracts, payment contracts, document contracts and other sensitive data structures SHOULD receive appropriate engineering review.

## 23. Implementation Verification

This directory defines reusable data contracts.

It does not establish that a schema is actively used by a runtime endpoint.

Before treating a schema as operational, verify:

| Area | Required evidence |
|—|—|
| Schema file | Existing maintained schema |
| Dialect | Supported schema declaration |
| References | Successfully resolved dependencies |
| Validator | Actual runtime or test integration |
| Endpoint | Implemented route using the contract |
| Request | Verified request validation |
| Response | Verified response serialization |
| OpenAPI | Synchronized API documentation |
| Tests | Relevant contract test evidence |
| Compatibility | Reviewed downstream impact |

Do not create duplicate schema definitions when an existing approved contract already serves the same purpose.

## 24. Document Maintenance

**Project:** MedOrbits Global  
**Directory:** `api/schemas/`  
**Document:** `README.md`  
**Document Version:** 2.0.0  
**Schema Standards:** JSON Schema and OpenAPI 3.x  
**Primary Format:** JSON  
**Maintenance Owner:** Backend Engineering  
**Last Updated:** 2026-12-22

This document establishes the standards for reusable API schemas, data contracts, validation structures and shared payload definitions across MedOrbits Global.

Review and update it whenever schema architecture, data types, validation rules, API contracts, serialization requirements or compatibility policies change.

**Implementation Rule:** A schema definition is not proof of runtime validation. Verify its actual use in API request processing, response generation and automated contract testing before describing it as enforced.

—

**MedOrbits Global — Study · Work · Grow**
