# MEDORBITS GLOBAL
## Function Layer Documentation

**File:** `function/README.md`  
**Version:** 2.0.0  
**Status:** Architecture and Implementation Documentation  
**Project:** MedOrbits — Education, Admissions, Careers & Recruitment  
**Website:** https://www.medorbits.in/

—

## 1. Overview

The `function/` directory contains reusable application functions that support the MedOrbits Global platform.

It provides a centralized location for shared operations, business rules, data transformation, validation, formatting, analytics, and integration helpers.

The function layer supports:

- Medical education and admissions.
- NEET UG and PG counselling.
- College and university directories.
- Student applications and document verification.
- Scholarships and financial assistance.
- Courses and career guidance.
- Jobs, internships, and recruitment.
- Student support services.
- Administrative operations.
- Analytics and reporting.
- API request processing and external integrations.

The function layer should contain reusable logic rather than page-specific UI components.

—

## 2. Core Objectives

The function layer follows these principles:

1. **Reusability** — avoid duplicated business logic.
2. **Consistency** — standardize common application operations.
3. **Separation of concerns** — keep UI, API, and business logic independent.
4. **Type safety** — use explicit types and predictable return values.
5. **Security** — validate and normalize untrusted input.
6. **Maintainability** — organize functions by responsibility.
7. **Testability** — keep functions independently testable.
8. **Performance** — avoid unnecessary computation and repeated requests.
9. **Scalability** — support additional education and business modules.
10. **Compatibility** — maintain consistent contracts across JavaScript and TypeScript modules.

—

## 3. Function Directory Structure

### 3.1 Current documented structure

The following structure consolidates the modules and files established in the current repository work.

```text
function/
│
├── README.md
│
├── api/
│   ├── README.md
│   ├── lead.js
│   ├── contact.js
│   ├── download.js
│   ├── health.js
│   ├── error-handler.ts
│   ├── index.ts
│   ├── request.ts
│   ├── response.ts
│   │
│   └── shared/
│       ├── response.js
│       ├── security.js
│       ├── validation.js
│       └── whatsapp.js
│
├── analytics/
│   ├── index.ts
│   ├── aggregation.ts
│   └── metrics.ts
│
├── helpers/
│   ├── index.ts
│   ├── arrays.ts
│   ├── dates.ts
│   ├── objects.ts
│   └── strings.ts
│
└── __tests__/
    ├── eligibility.test.ts
    ├── formatting.test.ts
    └── validation.test.ts
```

**Important:** This is the documented working structure based on the files discussed and shown. Confirm the live repository inventory before treating it as a complete file listing.

Some tests define contracts for modules that still need corresponding implementations.

### 3.2 Planned expansion structure

The following modules are recommended for future development:

```text
function/
│
├── core/
│   ├── index.ts
│   ├── errors.ts
│   ├── result.ts
│   ├── constants.ts
│   └── types.ts
│
├── auth/
│   ├── index.ts
│   ├── permissions.ts
│   └── session.ts
│
├── validation/
│   ├── index.ts
│   ├── common.ts
│   ├── email.ts
│   ├── phone.ts
│   └── documents.ts
│
├── formatting/
│   ├── index.ts
│   ├── currency.ts
│   ├── dates.ts
│   ├── numbers.ts
│   └── text.ts
│
├── education/
│   ├── index.ts
│   ├── eligibility.ts
│   ├── counselling.ts
│   ├── cutoffs.ts
│   └── admissions.ts
│
├── applications/
│   ├── index.ts
│   ├── application-status.ts
│   ├── application-workflow.ts
│   └── application-documents.ts
│
├── documents/
│   ├── index.ts
│   ├── file-validation.ts
│   └── document-status.ts
│
├── payments/
│   ├── index.ts
│   ├── payment-status.ts
│   └── payment-format.ts
│
└── recruitment/
    ├── index.ts
    ├── job-matching.ts
    └── application-tracking.ts
```

Create these directories and modules as their implementations become necessary. Their inclusion here does not mean they are already operational.

—

## 4. Module Responsibilities

### 4.1 API

**Directory:** `function/api/`

Provides API handler and request-processing utilities.

Responsibilities:

- Lead and admission enquiry submissions.
- Contact form submissions.
- Brochure and resource requests.
- Health checks.
- Request parsing and validation.
- Response normalization.
- Error handling.
- Security controls.
- WhatsApp Business integration.

Current documented files:

- `lead.js`
- `contact.js`
- `download.js`
- `health.js`
- `index.ts`
- `request.ts`
- `response.ts`
- `error-handler.ts`
- `shared/response.js`
- `shared/security.js`
- `shared/validation.js`
- `shared/whatsapp.js`

The deployment platform determines the required function directory, handler format, and routing behavior.

Do not assume that `function/api/` automatically becomes a public serverless endpoint.

Refer to `function/api/README.md` for API architecture and deployment guidance.

### 4.2 Analytics

**Directory:** `function/analytics/`

Contains reusable business and operational analytics calculations.

Current modules:

- `aggregation.ts`
- `metrics.ts`
- `index.ts`

#### Aggregation responsibilities

- Numeric aggregation.
- Sum and average calculations.
- Median and percentile calculations.
- Grouping and counting.
- Status distributions.
- Time-series aggregation.
- Conversion and percentage calculations.
- Period comparisons.

#### Metrics responsibilities

- Application completion rates.
- Admission conversion.
- Seat utilization.
- Student activity.
- Course completion.
- Candidate placement.
- Interview conversion.
- Payment success.
- Revenue calculations.
- Document verification.
- Support resolution.
- Workflow completion.
- Period-over-period growth.

Analytics calculations must use verified source data and clearly defined business rules.

Do not present calculated metrics as official platform statistics unless the underlying data has been verified.

### 4.3 Helpers

**Directory:** `function/helpers/`

Contains small, reusable utility functions.

Current modules:

- `arrays.ts`
- `dates.ts`
- `objects.ts`
- `strings.ts`
- `index.ts`

#### Array helpers

- Array normalization.
- Unique value extraction.
- Filtering and searching.
- Sorting.
- Grouping.
- Pagination.
- Chunking.
- Array comparison.

#### Date helpers

- Date parsing.
- Date validation.
- Date formatting.
- Date arithmetic.
- Date comparisons.
- Age calculation.
- Date range operations.
- Timezone-aware formatting.

#### Object helpers

- Object inspection.
- Deep cloning.
- Object merging.
- Property selection.
- Nested property access.
- Object normalization.
- Equality checks.

#### String helpers

- String normalization.
- Case conversion.
- Slug generation.
- Text truncation.
- Search normalization.
- Email and URL syntax checks.
- Numeric and alphabetic checks.
- Text masking.

Keep generic utilities independent of education, admission, and payment business rules.

### 4.4 Core — Planned

**Directory:** `function/core/`

Provides foundational types and utilities shared by other modules.

Responsibilities:

- Common application errors.
- Standard result structures.
- Shared constants.
- Common interfaces.
- Reusable type definitions.

Core modules should not depend on page components or browser-specific UI.

### 4.5 Authentication — Planned

**Directory:** `function/auth/`

Contains reusable authentication-related logic.

Responsibilities:

- Session state helpers.
- Role and permission checks.
- Access-control utilities.
- Authentication state interpretation.

Security-sensitive authorization must also be enforced by the backend.

Frontend permission checks are not a security boundary.

### 4.6 Validation — Planned

**Directory:** `function/validation/`

Provides reusable input validation.

Responsibilities:

- Email addresses.
- Phone numbers.
- Names.
- Dates.
- Required fields.
- Application forms.
- Admission documents.
- File extensions and MIME types.

Client-side validation improves usability but does not replace server-side validation.

Avoid duplicating validation rules already provided by `function/api/shared/validation.js` without defining which module owns each contract.

### 4.7 Formatting — Planned

**Directory:** `function/formatting/`

Provides consistent presentation formatting.

Responsibilities:

- Currency formatting.
- Indian number formatting.
- Date and time formatting.
- Text normalization.
- Percentage formatting.
- File size formatting.

Use `Intl` APIs where appropriate and respect the user’s selected language and locale.

### 4.8 Education — Planned

**Directory:** `function/education/`

Contains reusable education-related business calculations and rules.

Responsibilities:

- Admission eligibility.
- Course duration calculations.
- Counselling data processing.
- Cutoff comparisons.
- Academic qualification checks.
- Education record normalization.

Admission eligibility and counselling rules must be based on applicable official notifications and the correct academic session.

Never hardcode historical cutoffs as current admission guarantees.

### 4.9 Applications — Planned

**Directory:** `function/applications/`

Provides reusable application workflow operations.

Responsibilities:

- Application status interpretation.
- Workflow transition validation.
- Application data normalization.
- Document completeness checks.
- Application progress calculations.

The backend remains authoritative for application status and permitted workflow transitions.

### 4.10 Documents — Planned

**Directory:** `function/documents/`

Handles document-related utility operations.

Responsibilities:

- File metadata validation.
- MIME type checks.
- File size checks.
- Document status formatting.
- Document category normalization.

Do not treat a file extension or browser MIME type as proof that a document is safe or authentic.

### 4.11 Payments — Planned

**Directory:** `function/payments/`

Contains payment presentation and workflow helpers.

Responsibilities:

- Payment status formatting.
- Currency formatting.
- Transaction reference normalization.
- Payment result interpretation.

Payment authorization, verification, refunds, and reconciliation must be performed by trusted backend services and payment providers.

Never store payment credentials or secret keys in frontend code.

### 4.12 Recruitment — Planned

**Directory:** `function/recruitment/`

Supports job and career-service operations.

Responsibilities:

- Job data normalization.
- Job category formatting.
- Candidate application tracking.
- Recruitment workflow presentation.
- Job matching utilities.

Job matching results must not be represented as guaranteed employment outcomes.

### 4.13 Tests

**Directory:** `function/__tests__/`

Contains automated tests for reusable function modules.

Current documented test files:

- `eligibility.test.ts`
- `formatting.test.ts`
- `validation.test.ts`

Tests should verify:

- Input and output contracts.
- Normal and invalid values.
- Boundary conditions.
- Error handling.
- Data normalization.
- Security-sensitive behavior.
- Regression protection.

A test file does not establish that its corresponding implementation exists or that the test passes.

—

## 5. Naming Conventions

Use clear, descriptive names.

| Item | Convention | Example |
|—|—|—|
| Files | kebab-case | `application-status.ts` |
| Functions | camelCase | `calculateEligibility()` |
| Types | PascalCase | `ApplicationStatus` |
| Interfaces | PascalCase | `PaginationOptions` |
| Constants | UPPER_SNAKE_CASE | `DEFAULT_PAGE_SIZE` |
| Directories | lowercase | `validation/` |
| Tests | descriptive | `eligibility.test.ts` |

Prefer named exports for reusable functions.

Avoid ambiguous names such as:

- `helper.ts`
- `common.ts`
- `utils2.ts`
- `function1.ts`
- `misc.ts`

Use names that describe the responsibility of the module.

—

## 6. Function Design Standards

Every reusable function should:

- Have one clearly defined responsibility.
- Accept explicit parameters.
- Return predictable values.
- Handle invalid input appropriately.
- Avoid hidden side effects.
- Avoid unnecessary global state.
- Include TypeScript types.
- Be independently testable.
- Document non-obvious business rules.

Example:

```typescript
export function calculatePercentage(
  obtained: number,
  maximum: number,
): number | null {
  if (
    !Number.isFinite(obtained) ||
    !Number.isFinite(maximum) ||
    maximum <= 0 ||
    obtained < 0
  ) {
    return null;
  }

  return Number(
    ((obtained / maximum) * 100).toFixed(2),
  );
}
```

This example is illustrative and does not establish a complete business rule for academic eligibility.

—

## 7. Error Handling

Use consistent error-handling conventions.

Functions should distinguish between:

- Invalid input.
- Missing data.
- Network failures.
- Authentication failures.
- Permission failures.
- External service failures.
- Unexpected application errors.

Avoid silently swallowing exceptions.

Do not expose:

- Database credentials.
- API secrets.
- Authentication tokens.
- Internal stack traces.
- Sensitive document information.

Return safe, actionable error messages to the frontend.

API-specific error handling should remain consistent with the contracts documented in `function/api/`.

—

## 8. Security Standards

All function modules must follow these security principles:

1. Treat user input as untrusted.
2. Validate data before processing.
3. Never embed server secrets in frontend code.
4. Never trust frontend authorization checks.
5. Avoid logging sensitive personal information.
6. Sanitize data before rendering.
7. Use approved API clients.
8. Avoid unsafe dynamic code execution.
9. Do not expose private document URLs without authorization.
10. Follow applicable privacy and retention policies.
11. Verify external service responses.
12. Prevent duplicate execution of sensitive operations where necessary.

For sensitive operations, enforce authorization and validation on the backend.

—

## 9. TypeScript Standards

Use strict TypeScript wherever supported.

Recommended compiler settings:

- `strict`
- `noImplicitAny`
- `strictNullChecks`
- `noUnusedLocals`
- `noUnusedParameters`

Prefer:

```typescript
export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
}
```

Avoid:

```typescript
export function processData(data: any): any {
  return data;
}
```

Use `unknown` when the input type is not known and validate it before use.

### JavaScript and TypeScript compatibility

The current API directory contains both `.js` and `.ts` modules.

Maintain consistent module boundaries.

- Use compatible import and export conventions.
- Compile TypeScript where the runtime requires it.
- Avoid importing uncompiled TypeScript into incompatible JavaScript runtimes.
- Keep duplicated contracts synchronized.
- Avoid circular dependencies.

—

## 10. Testing Strategy

Test reusable functions independently.

| Category | Testing focus |
|—|—|
| Core | Result handling and errors |
| API | Request and response normalization |
| Validation | Valid and invalid input |
| Formatting | Locale and boundary cases |
| Education | Eligibility and session rules |
| Applications | Workflow transitions |
| Documents | Type and size restrictions |
| Payments | Status interpretation |
| Recruitment | Matching and normalization |
| Analytics | Aggregation and calculations |
| Helpers | Array, object, string and date operations |

Tests should cover:

- Normal input.
- Empty input.
- Null and undefined values.
- Invalid input.
- Boundary conditions.
- Unexpected API responses.
- Security-sensitive cases.

Use synthetic data in automated tests.

### Test execution

Use the test framework and scripts configured in the root `package.json`.

For a Vitest configuration, a possible command is:

```bash
npx vitest run function/__tests__
```

Run the actual configured test command in CI rather than assuming a particular script exists.

—

## 11. Import and Export Standards

Use explicit module exports.

Example:

```typescript
export {
  calculatePercentage,
} from ‘./numbers’;

export {
  formatCurrency,
} from ‘./currency’;
```

Avoid circular imports between business modules.

### Recommended dependency direction

```text
Core
  |
  v
Helpers / Formatting / Validation
  |
  v
Domain Functions
  |
  v
Application Integration
```

The API layer may consume shared validation, security, and formatting utilities where compatible.

Keep the function layer independent of UI components.

### Barrel files

Use `index.ts` files to expose stable public interfaces.

Examples:

- `function/helpers/index.ts`
- `function/analytics/index.ts`

Only export modules that exist and have stable contracts.

Avoid exporting planned or unfinished modules.

—

## 12. Performance Guidelines

- Avoid repeated calculations inside render cycles.
- Use memoization only when it provides measurable value.
- Avoid unnecessary API requests.
- Debounce search-related operations where appropriate.
- Avoid loading large datasets when only a small subset is required.
- Process large files on the backend or through suitable background services.
- Avoid synchronous heavy computation on the browser main thread.
- Prefer database aggregation for large datasets.
- Avoid unbounded retries for external requests.

—

## 13. Integration with Other Directories

The function layer may be used by:

| Directory | Integration |
|—|—|
| `hooks/` | Shared logic used by React hooks |
| `components/` | Formatting and validation |
| `pages/` | Page-level business operations |
| `services/` | Reusable service operations |
| `api/` | Request and response utilities |
| `types/` | Shared TypeScript contracts |
| `data/` | Data normalization |
| `tests/` | Unit and integration tests |

Avoid circular dependencies.

The exact import paths must match the repository’s TypeScript and Vite configuration.

—

## 14. Development Workflow

For every new function module:

1. Identify its business responsibility.
2. Check whether an equivalent utility already exists.
3. Select the appropriate subdirectory.
4. Define input and output types.
5. Implement the function.
6. Handle invalid input and errors.
7. Add unit tests.
8. Check formatting and lint rules.
9. Verify imports and exports.
10. Verify runtime compatibility.
11. Update documentation when public contracts change.

For changes to shared modules, check existing consumers before modifying exported function signatures.

—

## 15. Quality Checklist

Before merging a new function:

- [ ] File follows the naming convention.
- [ ] Function has a single responsibility.
- [ ] TypeScript types are defined.
- [ ] No unnecessary `any` types.
- [ ] Input validation is implemented.
- [ ] Errors are handled consistently.
- [ ] No secrets or credentials are included.
- [ ] No sensitive information is logged.
- [ ] Unit tests are included.
- [ ] No circular dependencies are introduced.
- [ ] Existing functionality remains compatible.
- [ ] Imports and exports are verified.
- [ ] Runtime compatibility is checked.
- [ ] Documentation is updated where necessary.

—

## 16. Implementation Status

This README describes the function-layer architecture and development standards.

It distinguishes between:

- **Current documented modules:** modules identified in the existing repository work.
- **Planned modules:** proposed future functionality.
- **Test contracts:** expected behavior that must be matched by implementations.
- **Verified functionality:** code that has been implemented and successfully tested.

A file’s presence does not establish that its implementation is complete.

A test file’s presence does not establish that its tests pass.

Track implementation status through repository inventory, code review, and CI results.

—

## 17. Future Improvements

Potential improvements include:

- Shared result and error framework.
- Standardized API response normalization.
- Reusable admission eligibility engine.
- Configurable counselling rule engine.
- Document validation pipeline.
- Centralized permission utilities.
- Payment status reconciliation helpers.
- Recruitment matching engine.
- Internationalization-aware formatting.
- Expanded unit and integration test coverage.
- Centralized analytics definitions.
- API contract and schema validation.
- Improved observability and error classification.

Implement these incrementally according to actual platform requirements.

—

## 18. Maintenance

Review this documentation whenever:

- The function directory structure changes.
- Shared contracts are modified.
- A new business domain is introduced.
- API integration patterns change.
- Security requirements are updated.
- TypeScript standards change.
- Public exports change.
- Tests or runtime requirements change.

Keep this document aligned with the actual repository structure.

—

**MedOrbits Global**  
*Medical Education, Admissions, Student Services and Career Guidance Platform*

**Document:** `function/README.md`  
**Version:** `2.0.0`  
**Maintainer:** MedOrbits Engineering
