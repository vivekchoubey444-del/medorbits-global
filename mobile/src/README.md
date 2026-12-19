# MEDORBITS GLOBAL — MOBILE SOURCE

**Directory:** `/mobile/src`  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Framework:** Capacitor 7  
**Language:** TypeScript / JavaScript  
**Module System:** ECMAScript Modules (ESM)

—

## 1. Purpose

The `src/` directory contains the maintainable application source code for MedOrbits Global Mobile.

It separates application logic from the deployable web assets stored in `/mobile/www` and the generated native platform projects.

The source architecture is responsible for:

- API communication.
- Application configuration.
- Authentication integration.
- Student services.
- Admission workflows.
- Course and college discovery.
- Document management.
- Career and recruitment services.
- Native platform integration.
- Input validation.
- Client-side state management.
- Shared TypeScript definitions.

The backend remains responsible for business rules, authentication enforcement, authorization, payment verification and confidential student data.

—

## 2. Directory Structure

Recommended structure:

```text
src/
│
├── README.md
├── index.ts
│
├── api/
│   ├── index.ts
│   ├── api-client.ts
│   ├── api-endpoints.ts
│   ├── api-errors.ts
│   └── api-types.ts
│
├── config/
│   ├── index.ts
│   ├── config.ts
│   ├── environments.ts
│   └── constants.ts
│
├── constants/
│   ├── index.ts
│   ├── app.constants.ts
│   ├── route.constants.ts
│   └── storage.constants.ts
│
├── hooks/
│   ├── index.ts
│   ├── use-auth.ts
│   ├── use-network.ts
│   └── use-platform.ts
│
├── services/
│   ├── index.ts
│   ├── auth.service.ts
│   ├── admission.service.ts
│   ├── course.service.ts
│   ├── college.service.ts
│   ├── application.service.ts
│   ├── document.service.ts
│   ├── career.service.ts
│   ├── internship.service.ts
│   ├── recruitment.service.ts
│   ├── notification.service.ts
│   └── support.service.ts
│
├── state/
│   ├── index.ts
│   ├── auth.state.ts
│   ├── application.state.ts
│   └── preferences.state.ts
│
├── types/
│   ├── index.ts
│   ├── api.types.ts
│   ├── auth.types.ts
│   ├── admission.types.ts
│   ├── application.types.ts
│   ├── document.types.ts
│   ├── user.types.ts
│   └── platform.types.ts
│
├── utils/
│   ├── index.ts
│   ├── date.utils.ts
│   ├── format.utils.ts
│   ├── logger.utils.ts
│   ├── mobile-bridge.ts
│   ├── network.utils.ts
│   └── security.utils.ts
│
└── validators/
    ├── index.ts
    ├── auth.validator.ts
    ├── application.validator.ts
    ├── document.validator.ts
    └── common.validator.ts
```

This is the recommended architecture. Create modules as their functionality is implemented rather than treating every proposed file as already available.

—

## 3. Architectural Principles

The source code follows these principles:

1. Separation of concerns.
2. Single responsibility.
3. Centralized API communication.
4. Explicit TypeScript contracts.
5. Reusable application services.
6. Platform-independent business interfaces.
7. Secure handling of sensitive information.
8. Consistent error handling.
9. Testable modules.
10. Minimal dependency coupling.

### Application flow

```text
User Interface
      |
      v
Application Hooks / State
      |
      v
Application Services
      |
      v
Centralized API Client
      |
      v
MedOrbits Backend
      |
      v
Database / Business Services
```

Native functionality follows a separate integration path:

```text
Application Services
      |
      v
Mobile Bridge
      |
      v
Capacitor Plugins
      |
      +-— Android
      |
      +-— iOS
      |
      +-— Web Fallback
```

—

## 4. API Layer

Directory:

`src/api/`

The API layer centralizes communication with the MedOrbits backend.

### Responsibilities

- HTTP request handling.
- Request headers.
- Authentication integration.
- Request timeouts.
- Response parsing.
- Error normalization.
- Network failure handling.
- Request cancellation.
- Response typing.

### Recommended modules

| File | Responsibility |
|—|—|
| `api-client.ts` | Central HTTP client |
| `api-endpoints.ts` | Endpoint definitions |
| `api-errors.ts` | Standardized API errors |
| `api-types.ts` | Request and response contracts |
| `index.ts` | Public API exports |

### API rules

- Use HTTPS in production.
- Never hardcode credentials.
- Validate server responses.
- Avoid exposing sensitive information in errors.
- Do not implement authorization solely in the frontend.
- Keep endpoint definitions centralized.

Production API base URL:

`https://medorbits.in/api`

Verify the deployed endpoint before integration.

—

## 5. Configuration Layer

Directory:

`src/config/`

This directory contains application runtime configuration.

### Responsibilities

- Environment selection.
- API configuration.
- Application metadata.
- Feature flags.
- Runtime validation.
- Default values.

### Recommended files

| File | Responsibility |
|—|—|
| `config.ts` | Main configuration |
| `environments.ts` | Environment definitions |
| `constants.ts` | Configuration constants |
| `index.ts` | Public exports |

Supported environments:

- Development.
- Staging.
- Production.

Do not expose private server credentials through client-side environment variables.

All frontend-bundled configuration must be treated as publicly accessible.

—

## 6. Constants

Directory:

`src/constants/`

Contains application-wide values that should not be duplicated.

Examples:

- Application identifiers.
- Route names.
- Storage key identifiers.
- Supported locales.
- Pagination defaults.
- Request timeout defaults.
- Feature identifiers.

Avoid storing passwords, private keys, tokens or confidential student information in constants.

—

## 7. Hooks

Directory:

`src/hooks/`

Contains reusable stateful application hooks.

Potential hooks:

| Hook | Purpose |
|—|—|
| `use-auth.ts` | Authentication state |
| `use-network.ts` | Network connectivity |
| `use-platform.ts` | Platform detection |

Hooks should:

- Have clear input and output contracts.
- Avoid hidden global side effects.
- Clean up event listeners.
- Handle asynchronous failures.
- Remain reusable across application screens.

If the frontend does not use React, implement equivalent reusable functions rather than importing React solely to support this directory.

—

## 8. Services

Directory:

`src/services/`

Services encapsulate communication and orchestration for MedOrbits platform modules.

### Authentication service

`auth.service.ts`

Responsibilities:

- Login integration.
- Registration integration.
- Logout.
- Session refresh.
- Authentication status.

The backend must validate all credentials and enforce session permissions.

### Admission service

`admission.service.ts`

Responsibilities:

- Admission information.
- Counselling information.
- Eligibility information.
- Admission status retrieval.

### Course service

`course.service.ts`

Responsibilities:

- Course discovery.
- Course details.
- Course categories.
- Course search.

### College service

`college.service.ts`

Responsibilities:

- College discovery.
- College details.
- University information.
- College search.

### Application service

`application.service.ts`

Responsibilities:

- Application creation.
- Application retrieval.
- Application status.
- Application updates.

### Document service

`document.service.ts`

Responsibilities:

- Document upload.
- Document listing.
- Document verification status.
- Authorized document downloads.

Never expose private documents through public static assets.

### Career service

`career.service.ts`

Responsibilities:

- Career guidance.
- Career information.
- Job assistance.
- Career resources.

### Internship service

Responsibilities:

- Internship discovery.
- Internship applications.
- Internship status.

### Recruitment service

Responsibilities:

- Recruitment opportunities.
- Candidate workflows.
- Employer-related information.

### Notification service

Responsibilities:

- Notification retrieval.
- Read and unread status.
- Notification preferences.

### Support service

Responsibilities:

- Support requests.
- Help-centre integration.
- Support ticket status.

Services must use the centralized API client instead of creating independent HTTP clients.

—

## 9. State Management

Directory:

`src/state/`

Contains client-side application state.

Recommended state domains:

- Authentication.
- User preferences.
- Application workflow.
- Navigation state.
- Notification state.

State management must not be treated as a secure storage system.

Do not persist confidential documents, passwords or sensitive records in ordinary browser storage.

The backend remains the source of truth for application and student records.

—

## 10. Type Definitions

Directory:

`src/types/`

Contains shared TypeScript interfaces and types.

Recommended domains:

| Type file | Responsibility |
|—|—|
| `api.types.ts` | API contracts |
| `auth.types.ts` | Authentication contracts |
| `admission.types.ts` | Admission data |
| `application.types.ts` | Application data |
| `document.types.ts` | Document metadata |
| `user.types.ts` | User profile contracts |
| `platform.types.ts` | Native platform contracts |

Use explicit types for:

- API requests.
- API responses.
- Error objects.
- Authentication sessions.
- Application statuses.
- Document metadata.
- Platform capabilities.

Avoid unnecessary use of `any`.

—

## 11. Utilities

Directory:

`src/utils/`

Contains reusable, framework-independent helper functions.

Recommended modules:

- Date formatting.
- Currency formatting.
- Input formatting.
- Logging.
- Network helpers.
- Platform abstraction.
- Security helpers.

### Logger requirements

The logger must:

- Avoid logging passwords.
- Avoid logging authentication tokens.
- Avoid logging document contents.
- Avoid logging sensitive student information.
- Disable verbose logging in production.

### Security utility requirements

Security utilities may support:

- Safe input normalization.
- Sensitive-data redaction.
- Secure random identifier generation.
- Safe URL validation.

They must not replace server-side security controls.

—

## 12. Validators

Directory:

`src/validators/`

Provides user-interface input validation.

Potential validators:

- Login input.
- Registration input.
- Application forms.
- Document metadata.
- Common text and identifier formats.

Client-side validation improves usability.

The backend must independently validate all incoming requests.

—

## 13. Mobile Bridge

Recommended location:

`src/utils/mobile-bridge.ts`

The mobile bridge provides a consistent interface to Capacitor functionality.

Potential capabilities:

- Platform detection.
- Native plugin availability.
- App lifecycle events.
- Network status.
- Keyboard handling.
- Status bar.
- Splash screen.
- Secure storage integrations.

### Requirements

- Detect Android, iOS and web.
- Check plugin availability.
- Handle unsupported features.
- Remove event listeners when no longer required.
- Provide safe fallback behavior.
- Avoid direct native plugin calls throughout unrelated modules.

Only use installed Capacitor plugins.

—

## 14. Import Conventions

Use ESM imports.

Example:

```ts
import { createApiClient } from ‘../api/api-client.js’;

import type { ApiResponse } from ‘../types/api.types.js’;
```

If the TypeScript bundler uses extensionless imports, follow the project’s configured convention consistently.

Recommended aliases from the root TypeScript configuration:

| Alias | Target |
|—|—|
| `@/*` | `src/*` |
| `@config/*` | `src/config/*` |
| `@services/*` | `src/services/*` |
| `@utils/*` | `src/utils/*` |
| `@types/*` | `src/types/*` |
| `@api/*` | `src/api/*` |

TypeScript aliases must also be supported by the actual bundler or runtime.

—

## 15. Error Handling

Use consistent error contracts across application modules.

Error categories may include:

- Network errors.
- Authentication errors.
- Authorization errors.
- Validation errors.
- Resource-not-found errors.
- Rate-limit errors.
- Server errors.
- Timeout errors.

Requirements:

1. Normalize API errors centrally.
2. Avoid leaking backend internals.
3. Display understandable messages.
4. Preserve useful diagnostic information.
5. Never expose credentials in error messages.
6. Handle offline and timeout conditions.

—

## 16. Security Requirements

All source modules must follow these requirements:

- No production secrets in source code.
- No hardcoded credentials.
- No sensitive information in logs.
- HTTPS production communication.
- Secure authentication storage.
- Backend-enforced authorization.
- Protected document operations.
- Safe file validation.
- Controlled error reporting.
- Dependency security review.

Never trust client-side roles, permissions or application status values without backend verification.

—

## 17. Testing

Test files are maintained under:

`/mobile/tests/`

Recommended test coverage:

| Source area | Test focus |
|—|—|
| API | Requests and responses |
| Config | Environment validation |
| Services | Business API integration |
| Validators | Invalid and valid inputs |
| State | State transitions |
| Mobile bridge | Platform and plugin behavior |
| Utilities | Formatting and error handling |

Run tests:

```bash
npm test
```

Run TypeScript validation:

```bash
npm run typecheck
```

Run linting:

```bash
npm run lint:check
```

Test implementations must match the actual exported interfaces.

—

## 18. Coding Standards

The source directory follows these standards:

### TypeScript

- Strict mode.
- Explicit public interfaces.
- Consistent type imports.
- Avoid unnecessary `any`.
- Avoid non-null assertions where possible.
- Handle nullable values.
- Prefer immutable constants.

### JavaScript

- ECMAScript Modules.
- Strict equality.
- Explicit error handling.
- No `eval`.
- No production debugging statements.

### Naming

| Item | Convention |
|—|—|
| Directories | `kebab-case` |
| Files | `kebab-case` |
| Functions | `camelCase` |
| Variables | `camelCase` |
| Types | `PascalCase` |
| Interfaces | `PascalCase` |
| Constants | `UPPER_SNAKE_CASE` |
| Test files | `*.test.mjs` |

—

## 19. Build Integration

The source directory is not the Capacitor web directory.

The intended build relationship is:

```text
/mobile/src
      |
      v
Frontend Build Process
      |
      v
/mobile/www
      |
      v
Capacitor Synchronization
      |
      +-— Android
      |
      +-— iOS
```

The actual frontend build command must be defined in the root `/mobile/package.json` when a build system is introduced.

Do not assume TypeScript type-checking alone generates deployable frontend assets.

—

## 20. Implementation Checklist

### Architecture

- [ ] API client implemented.
- [ ] Runtime configuration implemented.
- [ ] Service interfaces defined.
- [ ] Shared types defined.
- [ ] Error handling centralized.
- [ ] Mobile bridge implemented.

### Application services

- [ ] Authentication service.
- [ ] Admission service.
- [ ] Course service.
- [ ] College service.
- [ ] Application service.
- [ ] Document service.
- [ ] Career service.
- [ ] Internship service.
- [ ] Recruitment service.
- [ ] Notification service.
- [ ] Support service.

### Quality

- [ ] TypeScript validation.
- [ ] ESLint validation.
- [ ] Unit tests.
- [ ] API integration tests.
- [ ] Security review.
- [ ] Platform integration tests.

—

## 21. Architecture Rules

1. Keep source code separate from generated web output.
2. Keep native integration behind the mobile bridge.
3. Keep API communication centralized.
4. Keep domain workflows in services.
5. Keep shared contracts in the types directory.
6. Keep input validation reusable.
7. Keep confidential information out of client-side source.
8. Keep backend authorization authoritative.
9. Avoid circular imports.
10. Export only intentional public interfaces.
11. Add tests for critical behavior.
12. Update documentation when architecture changes.

—

## 22. Project Status

This README defines the intended source architecture.

It does not claim that all listed modules have already been implemented.

Before production integration, verify:

- Actual source files.
- Exported function signatures.
- API contracts.
- Capacitor plugin integrations.
- TypeScript path resolution.
- Frontend build process.
- Test coverage.
- Security controls.

—

**MEDORBITS GLOBAL**

Medical Education · Admissions · Student Services · Career Guidance · Recruitment
