# MedOrbits — End-to-End Testing

**Directory:** `tests/e2e/`  
**Framework:** Playwright Test  
**Runtime:** Node.js 20+  
**Module System:** ECMAScript Modules (ESM)  
**Configuration:** `playwright.config.mjs`

—

## 1. Purpose

The MedOrbits end-to-end (E2E) test suite validates user journeys through the browser, including:

- Authentication and session management
- Application submission
- Document uploads
- Administrative workflows
- Payment checkout
- Authorization boundaries
- User-facing validation and error handling

E2E tests complement unit, integration, security, and accessibility tests. They do not replace those test layers.

**Important:** The test inventory describes intended coverage. A passing test does not prove that every behavior listed in this document has been comprehensively verified.

Keep this README synchronized with the actual test implementation, selectors, application routes, and test results.

—

## 2. Test Inventory

| Test file | Primary coverage |
|—|—|
| `admin-workflow.e2e.test.js` | Administrator authentication, dashboard access, user management, application review, authorization boundaries, logout |
| `application-submission.e2e.test.js` | Application form rendering, required fields, input validation, submission feedback, document selection |
| `authentication.e2e.test.js` | Login, invalid credentials, required-field validation, protected routes, session persistence, logout |
| `document-upload.e2e.test.js` | File selection, permitted extensions, size validation, upload feedback, sensitive path exposure |
| `payment-checkout.e2e.test.js` | Checkout rendering, amount and currency display, form validation, payment action visibility, cancellation, secret exposure |

The presence of a test file does not establish that all listed behaviors are implemented or passing.

—

## 3. Prerequisites

Before running the suite:

- Install Node.js 20 or later.
- Install project dependencies using the committed lockfile.
- Install the required Playwright browser binaries.
- Configure `playwright.config.mjs`.
- Start MedOrbits in a dedicated test environment.
- Create synthetic test accounts and test data.
- Use an isolated test database and test document storage.
- Configure required backend APIs and dependent services.
- Use a deterministic payment mock or provider sandbox for payment integration tests.

### Install Playwright if it is not already declared

```bash
npm install —save-dev @playwright/test
npx playwright install
```

For Linux CI environments:

```bash
npx playwright install —with-deps
```

If Playwright is already declared in `package.json`, use the existing dependency and lockfile rather than installing a duplicate version.

—

## 4. Configuration

The tests use environment variables to configure the application URL, routes, credentials, and test behavior.

### 4.1 Core variables

| Variable | Default | Purpose |
|—|—|—|
| `E2E_BASE_URL` | `http://127.0.0.1:3000` | Base URL of the test application |
| `PLAYWRIGHT_BASE_URL` | Not set | Fallback base URL used by Playwright configuration |
| `E2E_LOGIN_PATH` | `/login` | Login route |
| `E2E_DASHBOARD_PATH` | `/dashboard` | User dashboard route |
| `E2E_PROTECTED_PATH` | `/dashboard` | Route requiring authentication |
| `E2E_ADMIN_DASHBOARD_PATH` | `/admin` | Administrator dashboard |
| `E2E_ADMIN_USERS_PATH` | `/admin/users` | User management |
| `E2E_ADMIN_APPLICATIONS_PATH` | `/admin/applications` | Application review |
| `E2E_APPLICATION_PATH` | `/applications/new` | Application submission |
| `E2E_DOCUMENT_UPLOAD_PATH` | `/documents/upload` | Document upload |
| `E2E_CHECKOUT_PATH` | `/checkout` | Payment checkout |
| `E2E_LOGOUT_PATH` | Not set | Optional logout route |
| `E2E_REGISTER_PATH` | `/register` | Registration route |

Route defaults are examples, not authoritative MedOrbits routes.

Override them to match the actual application.

### 4.2 Test accounts and feature settings

| Variable | Default | Purpose |
|—|—|—|
| `E2E_USER_EMAIL` | Not set | Synthetic user account email |
| `E2E_USER_PASSWORD` | Not set | Synthetic user account password |
| `E2E_ADMIN_EMAIL` | Not set | Synthetic administrator email |
| `E2E_ADMIN_PASSWORD` | Not set | Synthetic administrator password |
| `E2E_APPLICATION_REQUIRES_AUTH` | `false` | Whether application submission requires login |
| `E2E_DOCUMENT_REQUIRES_AUTH` | `false` | Whether document upload requires login |
| `E2E_CHECKOUT_REQUIRES_AUTH` | `false` | Whether checkout requires login |
| `E2E_ALLOWED_DOCUMENT_EXTENSIONS` | `.pdf,.jpg,.jpeg,.png` | Expected permitted document extensions |
| `E2E_MAX_UPLOAD_BYTES` | `5242880` | Expected maximum upload size in bytes |
| `E2E_PAYMENT_MODE` | `mock` | Permitted non-live payment test mode |
| `E2E_ALLOW_REMOTE_TEST_TARGET` | Not set | Explicit opt-in for a remote test target |

Some test files may use additional variables or implement only a subset of these settings.

Check the relevant test file before assuming a variable is supported.

### 4.3 Recommended local environment

Create a local, untracked `.env.e2e` file:

```env
E2E_BASE_URL=http://127.0.0.1:3000

E2E_LOGIN_PATH=/login
E2E_DASHBOARD_PATH=/dashboard
E2E_PROTECTED_PATH=/dashboard

E2E_ADMIN_DASHBOARD_PATH=/admin
E2E_ADMIN_USERS_PATH=/admin/users
E2E_ADMIN_APPLICATIONS_PATH=/admin/applications

E2E_APPLICATION_PATH=/applications/new
E2E_DOCUMENT_UPLOAD_PATH=/documents/upload
E2E_CHECKOUT_PATH=/checkout
E2E_REGISTER_PATH=/register

E2E_USER_EMAIL=student@example.test
E2E_USER_PASSWORD=replace-with-a-test-only-password

E2E_ADMIN_EMAIL=admin@example.test
E2E_ADMIN_PASSWORD=replace-with-a-test-only-password

E2E_APPLICATION_REQUIRES_AUTH=false
E2E_DOCUMENT_REQUIRES_AUTH=false
E2E_CHECKOUT_REQUIRES_AUTH=false

E2E_PAYMENT_MODE=mock

E2E_ALLOWED_DOCUMENT_EXTENSIONS=.pdf,.jpg,.jpeg,.png
E2E_MAX_UPLOAD_BYTES=5242880
```

These are example values, not working credentials.

Create synthetic accounts in the dedicated test environment.

### 4.4 Git ignore rules

Add the following to the repository `.gitignore`:

```gitignore
# E2E environment and credentials
.env.e2e
.env.e2e.*
!.env.e2e.example
```

Do not commit real credentials, session tokens, authorization headers, or payment secrets.

An example environment file should contain placeholders only.

### 4.5 Loading environment variables

Playwright does not automatically load `.env.e2e`.

If `dotenv` is already installed, load it at the beginning of `playwright.config.mjs`, before reading environment-dependent configuration:

```javascript
import “dotenv/config”;
```

The default dotenv configuration loads `.env`, not `.env.e2e`. To load the E2E-specific file explicitly, use:

```javascript
import dotenv from “dotenv”;

dotenv.config({
  path: “.env.e2e”,
});
```

Place this before the configuration reads `process.env`.

If dotenv is not installed:

```bash
npm install —save-dev dotenv
```

Alternatively, configure the environment variables through your shell or CI secret manager.

—

## 5. Running Tests

Use the canonical repository configuration:

`playwright.config.mjs`

### 5.1 List discovered tests

```bash
npx playwright test —config=playwright.config.mjs —list
```

### 5.2 Run the complete E2E suite

```bash
npx playwright test —config=playwright.config.mjs
```

### 5.3 Run individual test files

```bash
npx playwright test —config=playwright.config.mjs tests/e2e/authentication.e2e.test.js
```

```bash
npx playwright test —config=playwright.config.mjs tests/e2e/admin-workflow.e2e.test.js
```

```bash
npx playwright test —config=playwright.config.mjs tests/e2e/application-submission.e2e.test.js
```

```bash
npx playwright test —config=playwright.config.mjs tests/e2e/document-upload.e2e.test.js
```

```bash
npx playwright test —config=playwright.config.mjs tests/e2e/payment-checkout.e2e.test.js
```

### 5.4 Run with a visible browser

```bash
npx playwright test —config=playwright.config.mjs —headed
```

### 5.5 Run in debug mode

```bash
npx playwright test —config=playwright.config.mjs tests/e2e/authentication.e2e.test.js —debug
```

### 5.6 Run tests matching a title

```bash
npx playwright test —config=playwright.config.mjs -g “invalid credentials”
```

### 5.7 Open the HTML report

```bash
npx playwright show-report playwright-report
```

### 5.8 Start the application

Start the application in a separate terminal unless `playwright.config.mjs` already defines a working `webServer` configuration.

The current Playwright configuration uses:

```bash
npm run start
```

Confirm that this command starts the correct MedOrbits test application and that the configured readiness URL responds successfully.

—

## 6. Authentication and Authorization

Authentication tests should validate:

- Valid credentials establish an authenticated session.
- Invalid credentials do not establish a session.
- Required credential fields are validated.
- Protected pages and APIs reject unauthenticated requests.
- Sessions behave correctly after navigation and page refresh.
- Logout invalidates the session.
- Administrative routes reject ordinary users.
- Users cannot access another user’s protected records.

Do not rely exclusively on hidden navigation links or frontend route guards.

Verify authorization on the server for:

- Protected pages.
- Protected APIs.
- Individual application records.
- User-specific documents.
- Administrative operations.
- Payment and transaction records.

Use dedicated administrator and ordinary-user accounts with the minimum permissions needed for each scenario.

—

## 7. Application Submission

Application tests should validate:

- The application page renders successfully.
- Required fields cannot be omitted.
- Invalid input is rejected.
- Valid synthetic submissions produce appropriate confirmation.
- Errors do not disclose internal implementation details.
- Repeated submissions do not create unintended duplicate records.
- Document selection behaves correctly.

A successful browser interaction does not prove that a correct record was persisted.

Use integration tests to verify:

- Database persistence.
- Record ownership.
- Status transitions.
- Duplicate-submission protection.
- Validation at the API boundary.
- Correct association of uploaded documents.

Use synthetic applicant information only.

—

## 8. Document Uploads

Document upload tests should cover:

- File input availability.
- Permitted file extensions.
- Actual file types and content.
- File-size limits and boundary conditions.
- Empty-file submission.
- Upload success and failure feedback.
- Authorization for uploading and accessing documents.
- Prevention of unauthorized downloads.
- Safe error messages and storage-path handling.

The HTML `accept` attribute is a user-interface hint, not a security boundary.

The backend must independently validate:

- File size.
- File signatures.
- MIME type.
- Extension.
- User authorization.
- Storage permissions.
- Upload destination.
- File access permissions.

Apply malware scanning where appropriate.

Store uploaded files outside publicly executable directories and serve them through authorized download endpoints.

Use synthetic test files.

Never use real passports, identity documents, educational certificates, medical records, or other personal records.

—

## 9. Payment Checkout

Payment tests must use a deterministic mock or provider sandbox.

Validate:

- The checkout page displays the expected amount and currency.
- The server derives payable amounts from trusted records.
- Invalid checkout inputs are rejected.
- Cancellation and failure states are handled correctly.
- Repeated requests do not create duplicate charges.
- A payment is considered successful only after server-side verification.
- Webhooks are authenticated and processed idempotently.
- Refunds and payment status changes are authorized and auditable.

Never use live payment credentials or create real charges in automated tests.

A success URL, frontend message, or client-supplied transaction status is not proof of completed payment.

Backend integration tests should verify:

- Provider references.
- Transaction amount.
- Currency.
- Provider authentication.
- Record ownership.
- Webhook signature verification.
- Duplicate webhook handling.
- Final server-side transaction status.

**Current UI-only checkout coverage:** The existing checkout test file inspects checkout rendering, amount and currency, form validation, payment action visibility, cancellation, and sensitive error exposure. It deliberately does not submit a payment.

The payment-submission test is intentionally skipped until a dedicated mock or sandbox integration and server-side transaction assertions are implemented.

—

## 10. Test Data and Cleanup

Use isolated synthetic records for each scenario.

Recommended practices:

- Use reserved `.test` email addresses.
- Keep test accounts separate from real accounts.
- Generate unique identifiers for records created by tests.
- Avoid shared mutable fixtures across parallel tests.
- Clean up records created by each test where appropriate.
- Preserve failure artifacts only when permitted by the data-handling policy.
- Ensure cleanup cannot delete production data.
- Make tests repeatable and safe to rerun.

Tests that depend on pre-created accounts must document how those accounts are provisioned.

Do not assume a fixture factory automatically creates database records or establishes authenticated sessions.

Tests that share accounts, mutate the same records, or depend on shared state may require isolated fixtures or controlled execution instead of full parallelization.

—

## 11. Playwright Configuration

The canonical configuration file is:

`playwright.config.mjs`

It defines:

- E2E test directory.
- Test discovery patterns.
- Excluded directories.
- Execution timeouts.
- Browser projects.
- Base URL.
- Reporting.
- Failure artifacts.
- Application startup.

### 11.1 Test discovery

The configuration should discover JavaScript and ESM test files:

```javascript
testDir: “./tests”,

testMatch: [
  “**/*.spec.js”,
  “**/*.spec.mjs”,
  “**/*.test.js”,
  “**/*.test.mjs”,
],

testIgnore: [
  “**/unit/**”,
  “**/units/**”,
  “**/__unit__/**”,
  “**/node_modules/**”,
  “**/dist/**”,
  “**/build/**”,
  “**/coverage/**”,
  “**/fixtures/**”,
  “**/helpers/**”,
  “**/support/**”,
],
```

This allows the current `.e2e.test.js` files to be discovered while excluding unit-test and support directories.

### 11.2 Example configuration structure

The following is an illustrative configuration structure, not a replacement for the repository’s full configuration:

```javascript
import { defineConfig, devices } from “@playwright/test”;

export default defineConfig({
  testDir: “./tests”,

  testMatch: [
    “**/*.spec.js”,
    “**/*.spec.mjs”,
    “**/*.test.js”,
    “**/*.test.mjs”,
  ],

  testIgnore: [
    “**/unit/**”,
    “**/units/**”,
    “**/__unit__/**”,
    “**/node_modules/**”,
    “**/dist/**”,
    “**/build/**”,
    “**/coverage/**”,
    “**/fixtures/**”,
    “**/helpers/**”,
    “**/support/**”,
  ],

  timeout: 30_000,

  expect: {
    timeout: 5_000,
  },

  fullyParallel: true,

  forbidOnly: process.env.CI === “true”,

  retries: process.env.CI === “true” ? 2 : 0,

  reporter: [
    [“list”],
    [“html”, {
      outputFolder: “playwright-report”,
      open: “never”,
    }],
  ],

  use: {
    baseURL:
      process.env.PLAYWRIGHT_BASE_URL ||
      “http://127.0.0.1:3000”,

    trace: “retain-on-failure”,
    screenshot: “only-on-failure”,
    video: “retain-on-failure”,
  },

  projects: [
    {
      name: “chromium”,
      use: {
        ...devices[“Desktop Chrome”],
        browserName: “chromium”,
      },
    },
  ],
});
```

The repository’s full configuration also defines Firefox, WebKit, application startup, reporting, and output handling. Preserve those settings when making changes.

Review `fullyParallel` before enabling it. Tests that share mutable accounts or records may need isolated fixtures or serial execution.

The example does not start the application automatically. Add a `webServer` configuration only after confirming the correct MedOrbits startup command and readiness URL.

—

## 12. CI Recommendations

A CI workflow should:

1. Install dependencies using the committed lockfile.
2. Install the required Playwright browser and system dependencies.
3. Start MedOrbits in an isolated test environment.
4. Initialize the test database and synthetic accounts.
5. Configure credentials through the CI secret manager.
6. Run the E2E suite.
7. Store reports and failure traces under the approved retention policy.
8. Clean up temporary records and test services.

Never print credentials, session cookies, authorization headers, payment tokens, or sensitive upload contents in CI logs.

Run critical security and payment tests whenever relevant code changes.

Broader browser and regression suites can run on pull requests or scheduled builds.

—

## 13. Failure Diagnosis

| Symptom | Investigation |
|—|—|
| Connection refused | Confirm the application is running and `E2E_BASE_URL` is correct. |
| Element not found | Update selectors to match the actual page markup. |
| Login test skipped | Configure test credentials and inspect the test’s skip conditions. |
| Login succeeds but a protected page fails | Check session cookies, redirects, and authorization middleware. |
| Upload rejected | Check backend file policies, request limits, and storage configuration. |
| Payment test fails | Verify mock/sandbox configuration and payment status handling. |
| Intermittent failures | Inspect shared state, asynchronous UI updates, parallel execution, and backend dependencies. |
| Screenshot or trace missing | Review Playwright configuration and artifact permissions. |
| Test not discovered | Check `testMatch`, `testIgnore`, and the explicit configuration path. |
| Browser executable missing | Install the browser required by the configured Playwright project. |

Prefer condition-based waits and observable application states over arbitrary delays.

—

## 14. Security and Privacy Requirements

- Never run destructive E2E tests against production.
- Never commit credentials, private keys, session tokens, or payment secrets.
- Never log full payment payloads or sensitive document contents.
- Do not treat frontend validation as a substitute for backend validation.
- Do not disable authorization checks to make tests pass.
- Do not use real personal data in automated fixtures.
- Enforce server-side permissions for administrative and document endpoints.
- Ensure errors do not leak stack traces, secrets, or internal storage paths.
- Protect screenshots and traces because they can contain sensitive information.
- Restrict remote E2E targets to explicitly approved test environments.
- Keep payment test credentials separate from production payment credentials.
- Ensure test cleanup is restricted to test-owned records.

—

## 15. Definition of Done

An E2E test is ready for CI when:

- It targets the actual MedOrbits route and interface.
- Its test data is isolated and synthetic.
- It asserts a meaningful observable result.
- It handles asynchronous behavior without arbitrary sleeps.
- It cleans up created records where required.
- It is safe to repeat and run in parallel, or explicitly configured otherwise.
- It does not depend on live payment processing.
- Its behavior has been verified against the current application.
- Its environment variables and selectors are documented.
- Its failure behavior is understandable and actionable.

—

## 16. Current Testing Status

<escape>**Documentation status:**</escape> Defines the intended MedOrbits E2E testing standard.

<escape>**Test implementation status:**</escape> The five listed test files provide browser-level checks, but their actual coverage depends on the current source code, selectors, route configuration, and test environment.

<escape>**Verification status:**</escape> This README does not claim that the tests have passed. Run the Playwright suite and review its reports before treating the E2E layer as verified.

Route defaults, selectors, environment variables, and test behavior must be reconciled with the actual MedOrbits implementation.

**A test file existing in the repository does not establish that the test passes or that the underlying feature is secure.**
