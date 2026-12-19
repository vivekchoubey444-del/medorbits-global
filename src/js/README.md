# MedOrbits JavaScript Modules

**Version:** 3.2.2  
**Directory:** `/src/js`  
**Module System:** ECMAScript Modules (ESM)  
**License:** MIT

## 1. Overview

The `/src/js` directory contains reusable JavaScript modules for the MedOrbits platform.

It provides shared functionality for frontend applications, browser interactions, API communication, authentication helpers, form processing, validation, internationalization, integrations, and application state management.

The architecture emphasizes modularity, reusability, security, maintainability, and separation of concerns.

## 2. Package Configuration

The directory uses its own `package.json`.

| Property | Configuration |
|—|—|
| Package | `medorbits-src-js` |
| Version | `3.2.2` |
| Private | Yes |
| Module system | ESM |
| Node.js | `^22.19.0 || ^24.0.0 || >=26.0.0` |
| npm | `>=10.9.0` |
| Package manager | `npm@10.9.0` |

## 3. Directory Structure

```text
src/js/
├── README.md
├── package.json
├── manifest.json
├── api/
├── auth/
├── components/
├── config/
├── constants/
├── data/
├── dom/
├── events/
├── forms/
├── hooks/
├── i18n/
├── integrations/
├── navigation/
├── services/
├── state/
├── storage/
├── utils/
├── validation/
└── workers/
```

Create directories as implementation requirements arise. The manifest documents the intended architecture and does not automatically create these directories.

## 4. Module Responsibilities

| Directory | Responsibility |
|—|—|
| `api/` | API clients and HTTP request helpers |
| `auth/` | Authentication and authorization utilities |
| `components/` | Reusable component behavior |
| `config/` | JavaScript configuration |
| `constants/` | Shared application constants |
| `data/` | Data transformation and processing |
| `dom/` | Browser DOM utilities |
| `events/` | Client-side event handling |
| `forms/` | Form processing and submission |
| `hooks/` | Reusable application hooks |
| `i18n/` | Localization and translation |
| `integrations/` | Third-party integrations |
| `navigation/` | Routing and navigation helpers |
| `services/` | Frontend application services |
| `state/` | Client-side state management |
| `storage/` | Browser storage abstractions |
| `utils/` | General-purpose utilities |
| `validation/` | Input and data validation |
| `workers/` | Web workers and background tasks |

## 5. JavaScript Standards

All JavaScript source files use ECMAScript Modules.

### Import

```js
import { formatDate } from ‘../utils/date.utils.js’;
import { API_BASE_URL } from ‘../constants/api.constants.js’;
```

### Export

```js
export function calculateTotal(items = []) {
  return items.reduce(
    (total, item) => total + Number(item.price || 0),
    0,
  );
}
```

### Naming conventions

| Element | Convention | Example |
|—|—|—|
| Files | kebab-case | `date.utils.js` |
| Directories | kebab-case | `api/` |
| Variables | camelCase | `userProfile` |
| Functions | camelCase | `formatDate()` |
| Classes | PascalCase | `ApiClient` |
| Constants | UPPER_SNAKE_CASE | `API_BASE_URL` |

Always include explicit file extensions in relative ESM imports.

## 6. Browser and Server Compatibility

Keep browser-specific and Node.js-specific modules separate.

**Browser modules**
- May use DOM APIs and browser events.
- May use Fetch API and supported Web APIs.
- Must not import Node.js built-in modules.
- Must not assume server-side environment variables exist.

**Node.js modules**
- May use supported Node.js APIs.
- Must not assume `window`, `document`, or `localStorage` exist.
- Must validate external input and configuration.

Shared modules should avoid environment-specific side effects during import.

## 7. API Communication

API clients should centralize:

- Base URL configuration.
- Request headers.
- Authentication handling.
- Request serialization.
- Response parsing.
- Timeout and cancellation behavior.
- Error normalization.
- Retry policies where safe.

Example:

```js
export async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      Accept: ‘application/json’,
      ...options.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  return response.json();
}
```

Do not automatically retry non-idempotent requests without an explicit idempotency strategy.

## 8. Security Requirements

All modules must follow these requirements:

1. Never hardcode API keys, passwords, or secrets.
2. Validate untrusted input.
3. Avoid unsafe HTML injection.
4. Prefer `textContent` over `innerHTML` for untrusted text.
5. Never expose server-side credentials in frontend bundles.
6. Do not store sensitive authentication secrets in localStorage.
7. Use secure authentication and session-management mechanisms.
8. Respect consent and privacy preferences.
9. Avoid logging sensitive user information.
10. Use HTTPS for external API communication.

Client-side validation improves usability but never replaces server-side validation.

## 9. Internationalization

The `i18n/` directory manages language selection, translation loading, locale formatting, and language preferences.

MedOrbits should support the configured platform languages through centralized translation resources.

Requirements:

- Avoid hardcoded user-facing text.
- Use translation keys.
- Support Unicode text.
- Handle missing translations gracefully.
- Format dates, numbers, and currencies using locale-aware APIs.
- Respect right-to-left languages where applicable.

## 10. Forms and Validation

Form modules should support:

- Required-field validation.
- Email and phone validation.
- Input normalization.
- File validation.
- Error messages.
- Accessible validation feedback.
- Submission state management.
- Server-side error handling.

Never rely exclusively on browser-side validation for admissions, payments, or document submissions.

## 11. State Management

The `state/` directory contains shared client-side state utilities.

State modules should:

- Maintain predictable updates.
- Avoid unnecessary global mutable state.
- Separate transient UI state from persistent application data.
- Handle asynchronous operations explicitly.
- Avoid storing confidential information unnecessarily.

## 12. Storage

The `storage/` directory provides browser storage abstractions.

Use:
- `sessionStorage` for suitable short-lived, non-sensitive session data.
- `localStorage` for non-sensitive persistent preferences.
- IndexedDB for larger structured client-side data.

Do not treat browser storage as a secure credential vault.

## 13. Third-Party Integrations

The `integrations/` directory contains external service integrations.

Each integration should:

- Have a clear provider boundary.
- Keep credentials outside frontend source code.
- Normalize provider responses.
- Handle network failures.
- Respect provider usage limits.
- Document required configuration.
- Avoid exposing private server endpoints or credentials.

Sensitive integrations must be mediated by the backend.

## 14. Testing

Recommended testing tools:

- Node.js built-in test runner.
- Vitest.
- Jest.
- Browser-based integration tests where required.

Test cases should cover:

- Normal execution.
- Invalid input.
- Missing configuration.
- API failures.
- Browser compatibility.
- Edge cases.
- Security-sensitive behavior.

Recommended minimum coverage targets:

| Metric | Target |
|—|—:|
| Statements | 80% |
| Branches | 75% |
| Functions | 80% |
| Lines | 80% |

These are project targets, not verified coverage results.

## 15. Documentation

Every significant module should document:

- Purpose.
- Public exports.
- Parameters and return values.
- Dependencies.
- Error behavior.
- Configuration.
- Usage examples.
- Browser or Node.js compatibility.

## 16. Performance Guidelines

- Avoid unnecessary dependencies.
- Prefer modular imports.
- Avoid expensive work during module initialization.
- Use lazy loading for large optional features.
- Debounce or throttle high-frequency UI events where appropriate.
- Clean up event listeners and observers.
- Avoid memory leaks from unmanaged subscriptions.
- Use Web Workers for suitable CPU-intensive browser tasks.

## 17. Quality Assurance

Before merging changes:

- Validate ESM imports.
- Run linting and formatting.
- Run relevant unit tests.
- Check browser compatibility.
- Review security-sensitive changes.
- Verify accessibility.
- Update documentation.
- Review dependency vulnerabilities.

## 18. Architectural Principle

The `/src/js` directory is the shared JavaScript foundation of MedOrbits.

Modules should remain small, independently testable, environment-aware, secure by default, and reusable across the platform without creating unnecessary coupling.
