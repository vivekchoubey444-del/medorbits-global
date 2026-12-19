# MedOrbits Global — Database Fixtures

**Directory:** `/database/fixtures/`  
**Purpose:** Development, testing, demonstration, and controlled database seeding  
**Data classification:** Synthetic development data  
**Status:** Starter fixture collection — schema compatibility must be verified

—

## 1. Overview

This directory contains structured JSON fixtures representing sample records used throughout the MedOrbits Global platform.

Fixtures help developers:

- Populate development and test databases.
- Validate database relationships.
- Test API endpoints and business workflows.
- Demonstrate platform functionality.
- Test role-based access control.
- Verify application and admission workflows.
- Test subscription and payment scenarios.
- Build repeatable integration tests.

**Important:** Fixture records are illustrative. They are not official admission records, verified institutional information, real customer records, actual payments, or published commercial pricing.

Never import development fixtures directly into production.

—

## 2. Directory Structure

```text
database/
└── fixtures/
    ├── README.md
    ├── applications.fixture.json
    ├── colleges.fixture.json
    ├── courses.fixture.json
    ├── documents.fixture.json
    ├── payments.fixture.json
    ├── roles-permissions.fixture.json
    ├── subscriptions.fixture.json
    └── users.fixture.json
```

Additional fixture files should follow the established naming convention.

—

## 3. Fixture Inventory

| Fixture | Responsibility |
|—|—|
| `users.fixture.json` | Synthetic user and staff accounts |
| `roles-permissions.fixture.json` | Roles, permissions, and role assignments |
| `applications.fixture.json` | Admission and service applications |
| `colleges.fixture.json` | Illustrative institutional records |
| `courses.fixture.json` | Course catalogue records |
| `documents.fixture.json` | Document metadata and verification examples |
| `payments.fixture.json` | Payment and refund examples |
| `subscriptions.fixture.json` | Plans, subscriptions, and billing examples |

—

## 4. Naming Conventions

Use the following naming pattern:

```text
<entity>.fixture.json
```

Examples:

```text
users.fixture.json
applications.fixture.json
payments.fixture.json
```

Use stable synthetic identifiers.

| Entity | Identifier pattern |
|—|—|
| User | `USER-FIX-...` |
| Role | `ROLE-...` |
| Permission | `PERM-...` |
| Application | `APP-FIX-...` |
| College | `COL-FIX-...` |
| Course | `COURSE-...` |
| Document | `DOC-FIX-...` |
| Payment | `PAY-FIX-...` |
| Subscription | `SUB-FIX-...` |
| Plan | `PLAN-FIX-...` |

Identifiers must remain consistent across related fixture files.

Do not generate new identifiers for an existing entity every time a fixture is updated.

—

## 5. Data Standards

### 5.1 JSON format

All fixture files must:

- Use valid JSON.
- Use UTF-8 encoding.
- Use double-quoted property names and string values.
- Avoid comments and trailing commas.
- Use consistent field naming.
- Include a fixture version.
- Include a synthetic-data declaration where appropriate.

Recommended metadata:

```json
{
  “fixtureVersion”: “1.0.0”,
  “fixtureName”: “example”,
  “environment”: “development”,
  “syntheticData”: true
}
```

### 5.2 Dates and timestamps

Use ISO 8601 timestamps with timezone information.

Example:

```json
{
  “createdAt”: “2026-12-01T10:30:00.000Z”,
  “updatedAt”: “2026-12-01T10:30:00.000Z”
}
```

Use `null` for genuinely unavailable optional values.

Do not use ambiguous date formats.

### 5.3 Monetary values

For INR monetary values, use integer paise when the fixture explicitly declares minor-unit storage.

Example:

```json
{
  “currency”: “INR”,
  “amount”: 29900
}
```

This represents ₹299.00.

Never use floating-point arithmetic for financial calculations.

The fixture’s declared amount unit must agree with the database and payment service conventions.

### 5.4 Synthetic personal information

Use fictional identities and reserved example email domains.

Never include:

- Real passwords.
- Password hashes copied from production.
- Real identity document numbers.
- Real bank account details.
- Real payment credentials.
- Actual customer records.
- Production API keys or secrets.

—

## 6. Cross-Fixture Relationships

Fixtures must maintain referential consistency.

Expected relationships include:

```text
users
  ├── applications
  │     ├── documents
  │     └── payments
  │
  ├── subscriptions
  │     └── plans
  │
  └── role assignments
        ├── roles
        └── permissions

colleges
  └── courses
```

### 6.1 Canonical applicant IDs

Use these identifiers when referencing the five synthetic applicants:

| Applicant | User ID |
|—|—|
| Aarav Sharma | `USER-FIX-APPLICANT-001` |
| Diya Verma | `USER-FIX-APPLICANT-002` |
| Ishaan Das | `USER-FIX-APPLICANT-003` |
| Meera Patel | `USER-FIX-APPLICANT-004` |
| Kabir Singh | `USER-FIX-APPLICANT-005` |

Use the matching user ID in applications, documents, payments, and subscriptions.

### 6.2 Course references

Use canonical course IDs from `courses.fixture.json`.

Examples:

```text
COURSE-MBBS-001
COURSE-BDS-001
COURSE-BAMS-001
COURSE-BUMS-001
COURSE-BSC-MLT-001
```

Do not introduce alternative IDs for an existing course without updating all dependent fixtures.

### 6.3 Relationship validation

Before importing fixtures, verify:

- Every referenced user exists.
- Every referenced application exists.
- Every referenced college exists.
- Every referenced course exists.
- Every referenced plan exists.
- Every referenced payment exists where required.
- Every role assignment references an existing user and role.
- Every permission code exists in the permission catalogue.

—

## 7. Fixture Validation

Validate JSON syntax before importing.

From the repository root:

```bash
find database/fixtures -type f -name “*.fixture.json” -print
```

Validate all JSON fixture files:

```bash
find database/fixtures -type f -name “*.fixture.json” -print0 |
while IFS= read -r -d ‘’ file; do
  echo “Validating: $file”
  node -e ‘
    const fs = require(“node:fs”);
    const file = process.argv[1];
    JSON.parse(fs.readFileSync(file, “utf8”));
    console.log(“Valid JSON:”, file);
  ‘ “$file” || exit 1
done
```

A successful JSON parse confirms syntax only. It does not validate database constraints or relationships.

### Recommended validation checks

| Check | Requirement |
|—|—|
| JSON syntax | Must pass |
| Required fields | Must match schema |
| Unique IDs | No duplicates |
| Foreign keys | All references must resolve |
| Enum values | Must match application definitions |
| Dates | Must be valid ISO 8601 values |
| Monetary fields | Must use the declared storage unit |
| Sensitive data | Must not contain real secrets |
| Status values | Must match supported workflow states |

—

## 8. Import and Seeding Policy

Fixtures must be imported through a controlled seed process.

Recommended sequence:

1. Validate fixture syntax.
2. Validate fixture structure against the database schema.
3. Validate identifiers and foreign-key references.
4. Create or reset the isolated development database.
5. Import foundational records.
6. Import dependent records.
7. Run database integrity checks.
8. Run application and API tests.

Suggested dependency order:

```text
1. Courses
2. Colleges
3. Roles and permissions
4. Users
5. Applications
6. Documents
7. Payments
8. Subscriptions
```

The actual order must follow the database’s foreign-key constraints.

Do not assume that this directory already has a working seed runner.

—

## 9. Security Requirements

Fixture handling must follow these rules:

- Never seed synthetic accounts into production.
- Never store production secrets in fixture files.
- Never expose private document storage paths publicly.
- Never use fixture payment IDs as real gateway transactions.
- Never treat fixture verification flags as actual verification.
- Never grant privileged production access from fixture role assignments.
- Restrict seed commands to approved environments.
- Keep production data separate from development data.
- Audit administrative fixture import operations.

Development fixture credentials, if introduced later, must be provisioned separately through a secure test-only mechanism.

—

## 10. Subscription and Payment Considerations

Subscription fixtures are useful for testing:

- Free plans.
- Monthly and annual plans.
- Active subscriptions.
- Failed renewals.
- Past-due subscriptions.
- Cancellation.
- Expiration.
- Billing cycles.
- Payment reconciliation.

The subscription service must independently verify:

- Plan price.
- Billing interval.
- Payment status.
- Provider subscription status.
- Renewal eligibility.
- Cancellation date.
- Entitlement access.

Do not trust frontend-submitted subscription prices or status values.

—

## 11. Fixture Maintenance

When updating a fixture:

1. Preserve stable IDs.
2. Update dependent fixtures where necessary.
3. Keep fixture versions consistent with their format.
4. Validate JSON syntax.
5. Validate cross-file references.
6. Review changes before committing.
7. Update this README when adding or removing fixture categories.

Avoid silently changing identifiers or deleting records that other fixtures reference.

—

## 12. Git and Repository Policy

Fixture files may be committed when they contain only synthetic, non-sensitive data.

Before committing:

```bash
git status —short
git diff —check
```

Review fixture changes:

```bash
git diff — database/fixtures/
```

Do not commit:

- Production database exports.
- Real applicant records.
- Real identity documents.
- Payment gateway secrets.
- Private credentials.
- Unredacted database backups.

—

## 13. Completion Checklist

- [ ] Fixture files use valid JSON.
- [ ] All records are synthetic.
- [ ] IDs are stable and unique.
- [ ] Cross-fixture references are consistent.
- [ ] Course IDs match the course catalogue.
- [ ] User IDs match the users fixture.
- [ ] Monetary units are explicitly defined.
- [ ] Dates use ISO 8601.
- [ ] No production secrets are present.
- [ ] Database schema compatibility is verified.
- [ ] Import order follows foreign-key dependencies.
- [ ] Development and production environments are isolated.

—

## 14. Important Implementation Note

This directory defines sample fixture data, not the authoritative database schema.

The actual database migrations, models, repositories, validators, and seed scripts must remain the source of truth for:

- Column names and data types.
- Primary and foreign keys.
- Unique constraints.
- Enumerated values.
- Nullability.
- Indexes.
- Transaction behavior.
- Referential integrity.

All fixtures must be reconciled with those implementations before database import.

—

**MedOrbits Global**  
Database Fixtures Documentation  
Version: 1.0.0  
Classification: Internal Development Documentation
