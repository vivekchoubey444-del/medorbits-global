
# MedOrbits — Quick Reference Guide

**Project:** MedOrbits  
**Version:** 3.0.x  
**Last Updated:** 2026-12-05  
**Document Type:** Developer Quick Reference  
**Status:** Architecture and implementation must be verified against the repository

—

## 1. Project Overview

MedOrbits is a medical education and career guidance platform intended to connect students with educational institutions and provide services covering:

- Medical and allied education guidance
- College and university discovery
- MBBS, BDS, BAMS and other course information
- Admission and application assistance
- Study-abroad guidance
- Scholarships and education resources
- Career development and recruitment
- Student accounts and document management
- Payments and subscriptions, where enabled

**Important:** This document is a navigation and development reference. It does not guarantee that every listed page, API endpoint, module, function, or database table exists in the current repository.

## 2. Key Repository Directories

Confirm the actual directory structure before creating or modifying files.

| Directory | Intended responsibility |
|—|—|
| `assets/css/` | Global and page-specific stylesheets |
| `assets/js/` | Frontend application scripts and modules |
| `assets/data/` | Reviewed public JSON datasets |
| `assets/images/` | Public images and media |
| `assets/icons/` | Icons and interface assets |
| `assets/fonts/` | Typography resources |
| `pages/` | Public and user-facing HTML pages |
| `education/` | Education and admission content |
| `career/` | Career and recruitment content |
| `account/` | Account-related interfaces |
| `admin/` | Administrative interfaces |
| `legal/` | Privacy, terms, and legal pages |
| `api/` | API application, routes, middleware, and controllers |
| `modules/` | Reusable business features and integrations |
| `database/` | Database migrations, schema, fixtures, and legacy artifacts |
| `storage/` | Runtime storage, private documents, and temporary files |
| `scripts/` | Validation, maintenance, and operational scripts |
| `tests/` | Automated tests |
| `docs/` | Technical and operational documentation |
| `reports/` | Generated validation and audit reports |
| `.github/workflows/` | CI, security checks, and approved automation |
| `infrastructure/` | Deployment and infrastructure configuration |

### Common Feature Modules

These are intended feature areas, not confirmation of implementation.

- `modules/payment/` — Payment processing
- `modules/subscription/` — Subscription management
- `modules/cart/` — Shopping cart
- `modules/wishlist/` — Saved colleges and resources
- `modules/referral/` — Referral functionality
- `modules/notifications/` — Notification management

## 3. Application Architecture

The intended architecture separates the public web gateway from the API application.

```text
                  USER / BROWSER
                         |
                         | HTTPS
                         v
              PUBLIC WEB GATEWAY
                  server.js
                  Express 5
                         |
              +-———+-———+
              |                     |
              v                     v
         Public Pages          /api/* Requests
         Static Assets                |
         PWA Resources                v
                              API APPLICATION
                                api/app.js
                                Express 4
                                     |
                      +—————+—————+
                      |              |              |
                      v              v              v
                  Middleware       Routes        Services
                      |              |              |
                      +—————+—————+
                                     |
                                     v
                               PostgreSQL
```

### Entry Points

| File | Intended responsibility |
|—|—|
| `server.js` | Public web gateway and production bootstrap |
| `api/app.js` | API Express application |
| `index.html` | Main public website entry page |
| `service-worker.js` | PWA caching and offline behavior |
| `assets/js/pwa-register.js` | Service worker registration and update management |

Verify actual exports, startup scripts, ports, and proxy configuration before relying on this architecture.

**Important:** The gateway and API may use different Express major versions and module systems. Do not assume they can share middleware or startup configuration without compatibility checks.

## 4. Authentication Flow

The following describes an intended secure authentication flow. Confirm actual endpoints and session implementation.

```text
1. User opens the login page.
2. User submits credentials.
3. Browser sends an HTTPS request to the API.
4. Server validates credentials.
5. Server creates a session or issues authentication credentials.
6. Browser receives the appropriate response.
7. User accesses protected resources.
8. Server validates authentication and authorization.
9. Logout invalidates the session or refresh credentials.
```

### Authentication Security Rules

- Hash passwords using an approved password-hashing algorithm.
- Never store plaintext passwords.
- Prefer Secure, HttpOnly, SameSite cookies for browser sessions.
- Avoid storing long-lived authentication tokens in `localStorage`.
- Validate authorization on the server for every protected resource.
- Verify ownership before returning private records or documents.
- Protect password recovery and email verification workflows.
- Apply rate limits to login, registration, and recovery endpoints.
- Rotate session identifiers after authentication and privilege changes.
- Never trust client-supplied roles or account permissions.

## 5. Payment Flow

The following is the intended Razorpay-style payment lifecycle, if that integration is enabled.

```text
1. User selects a subscription or service.
2. Browser requests payment initiation.
3. API validates the user, plan, and amount.
4. Backend creates a payment order with the provider.
5. Browser opens the approved checkout interface.
6. User completes or abandons payment.
7. Provider sends the payment result or webhook.
8. Backend verifies the provider signature.
9. Backend validates transaction identity and amount.
10. Backend records the verified payment.
11. Subscription or service access is updated.
12. Payment status is reconciled with provider records.
```

### Payment Security

- Keep provider secrets on the server.
- Never trust browser redirects as proof of payment.
- Verify webhook signatures using the provider’s documented process.
- Make webhook processing idempotent.
- Validate amount, currency, order ID, and transaction state.
- Keep test and live credentials separate.
- Do not store raw card details.
- Reconcile payment records with the payment provider.

## 6. API Reference

The following endpoint names are illustrative. Confirm the actual mounted routes, HTTP methods, authentication requirements, and request schemas in the API source code.

### Authentication

| Method | Example endpoint | Intended purpose |
|—|—|—|
| POST | `/api/auth/register` | Register an account |
| POST | `/api/auth/login` | Authenticate a user |
| POST | `/api/auth/logout` | End a session |
| POST | `/api/auth/refresh` | Refresh credentials, if implemented |
| POST | `/api/auth/forgot-password` | Request password recovery |
| POST | `/api/auth/reset-password` | Complete password recovery |

### Payments

| Method | Example endpoint | Intended purpose |
|—|—|—|
| GET | `/api/payments/history` | Retrieve payment history |
| POST | `/api/payments/initiate` | Initiate a payment |
| POST | `/api/payments/verify` | Verify payment information |
| GET | `/api/payments/invoice/:id` | Retrieve an authorized invoice |
| POST | `/api/payments/refund` | Request a refund |

### Subscriptions

| Method | Example endpoint | Intended purpose |
|—|—|—|
| GET | `/api/subscriptions/plans` | Retrieve available plans |
| GET | `/api/subscriptions` | Retrieve the current user’s subscription |
| POST | `/api/subscriptions/subscribe` | Subscribe to a plan |
| POST | `/api/subscriptions/cancel` | Request cancellation |
| POST | `/api/subscriptions/upgrade` | Change subscription plan |
| GET | `/api/subscriptions/history` | Retrieve subscription history |

### Colleges and Education

| Method | Example endpoint | Intended purpose |
|—|—|—|
| GET | `/api/colleges` | Search or list colleges |
| GET | `/api/colleges/:id` | Retrieve a college |
| GET | `/api/courses` | Retrieve courses |
| GET | `/api/universities` | Retrieve universities |
| GET | `/api/scholarships` | Retrieve scholarship information |

### Cart and Wishlist

| Method | Example endpoint | Intended purpose |
|—|—|—|
| GET | `/api/cart` | Retrieve the user’s cart |
| POST | `/api/cart/add` | Add an item |
| POST | `/api/cart/remove/:id` | Remove an item |
| POST | `/api/cart/checkout` | Initiate checkout |
| GET | `/api/wishlist` | Retrieve saved items |
| POST | `/api/wishlist/add` | Save an item |
| POST | `/api/wishlist/remove/:id` | Remove a saved item |

### Referral and Notifications

| Method | Example endpoint | Intended purpose |
|—|—|—|
| GET | `/api/referral/info` | Retrieve referral information |
| POST | `/api/referral/generate` | Generate a referral code |
| POST | `/api/referral/apply` | Apply a referral |
| GET | `/api/notifications` | Retrieve notifications |
| POST | `/api/notifications/mark-read/:id` | Mark a notification as read |

Do not assume these routes exist merely because they are documented here.

## 7. Frontend JavaScript Reference

The following function names are examples of common frontend helpers. Confirm their actual definitions before calling them.

### API Requests

```javascript
// Example only: adapt to the actual API client implementation.

const response = await fetch(“/api/example”, {
  method: “GET”,
  credentials: “same-origin”,
  headers: {
    Accept: “application/json”
  }
});

if (!response.ok) {
  throw new Error(`Request failed: ${response.status}`);
}

const data = await response.json();
```

For JSON POST requests:

```javascript
const response = await fetch(“/api/example”, {
  method: “POST”,
  credentials: “same-origin”,
  headers: {
    “Content-Type”: “application/json”,
    Accept: “application/json”
  },
  body: JSON.stringify({
    example: “value”
  })
});

if (!response.ok) {
  throw new Error(`Request failed: ${response.status}`);
}

const result = await response.json();
```

For state-changing requests, implement the CSRF protection required by the actual authentication architecture.

### Formatting Helpers

Possible shared helper names:

```javascript
formatCurrency(amount);
formatDate(date);
showNotification(title, message, type);
```

These names are illustrative. Verify their source files and function signatures.

### Notification Types

A typical notification interface may support:

```text
info
success
warning
error
```

Never expose private notification content to another user’s account.

## 8. Local Storage and Browser Storage

Do not store sensitive authentication credentials or private documents in browser storage.

Suitable non-sensitive preferences may include:

```javascript
localStorage.setItem(“theme”, “dark”);

const theme = localStorage.getItem(“theme”);

localStorage.removeItem(“theme”);
```

For non-sensitive application preferences, use an approved storage abstraction if one exists.

### Storage Rules

| Storage mechanism | Suitable use |
|—|—|
| `localStorage` | Non-sensitive persistent preferences |
| `sessionStorage` | Short-lived, non-sensitive tab state |
| HttpOnly cookies | Server-managed browser session credentials |
| IndexedDB | Structured client-side data where privacy and lifecycle are considered |
| Server-side storage | Authoritative account, payment, application, and private document records |

Do not use `localStorage.clear()` as a routine logout mechanism. Clear only the application-owned keys that should be removed, and invalidate the server-side session.

## 9. Database Reference

**Canonical database:** PostgreSQL.

**Intended active migration directory:** `database/postgresql/migrations/`

**Legacy database material:** `database/legacy/`

Do not execute legacy MySQL scripts as PostgreSQL migrations.

### Intended Business Entities

| Entity | Example data |
|—|—|
| Users | Account identity, contact information, authentication metadata |
| Colleges | College details, location, affiliation, course information |
| Courses | Course name, eligibility, duration, and category |
| Applications | User reference, application status, selected institution |
| Payments | Order reference, provider transaction ID, amount, currency, status |
| Subscriptions | User reference, plan, status, billing period |
| Cart | User reference and selected items |
| Wishlist | User reference and saved items |
| Referrals | Referral code, owner, and referral status |
| Notifications | Recipient, message, type, read status |
| Documents | Private storage reference, owner, metadata, access permissions |

These are conceptual entities, not confirmed database table names or column definitions.

### Database Rules

- Use parameterized queries.
- Enforce appropriate database constraints.
- Use transactions for related financial and application changes.
- Do not store plaintext passwords.
- Do not expose private document paths.
- Keep migrations version-controlled.
- Separate seed data from production migrations.
- Test migrations against staging before production.
- Back up the database and test restoration.

## 10. CSS Class Reference

The following class names are examples. Confirm that the relevant stylesheet defines them.

### Grid Systems

| Class | Intended layout |
|—|—|
| `.grid-2` | Two-column grid |
| `.grid-3` | Three-column grid |
| `.grid-4` | Four-column grid |

### Buttons and Cards

| Class | Intended purpose |
|—|—|
| `.card` | Content card |
| `.btn` | Primary button |
| `.btn-secondary` | Secondary button |
| `.btn-danger` | Destructive action button |

### Application Status

| Class | Intended status |
|—|—|
| `.app-status.draft` | Draft |
| `.app-status.submitted` | Submitted |
| `.app-status.accepted` | Accepted |
| `.app-status.rejected` | Rejected |

### Transaction Status

| Class | Intended status |
|—|—|
| `.transaction.pending` | Pending |
| `.transaction.failed` | Failed |
| `.transaction.completed` | Completed |
| `.transaction.refunded` | Refunded |

## 11. Responsive Breakpoints

Example responsive breakpoints:

```css
/* Mobile */
@media (max-width: 767px) {
  /* Mobile layout */
}

/* Tablet */
@media (min-width: 768px) and (max-width: 1024px) {
  /* Tablet layout */
}

/* Desktop */
@media (min-width: 1025px) {
  /* Desktop layout */
}
```

Intended grid behavior:

| Grid | Mobile | Desktop |
|—|—:|—:|
| `.grid-2` | 1 column | 2 columns |
| `.grid-3` | 1 column | 3 columns |
| `.grid-4` | 1 column | 4 columns |

Verify the actual breakpoints in the project’s CSS design system.

## 12. PWA Reference

The intended PWA resources include:

| File | Responsibility |
|—|—|
| `manifest.json` | Application metadata and installation configuration |
| `service-worker.js` | Caching, offline behavior, and service worker lifecycle |
| `assets/js/pwa-register.js` | Service worker registration and update management |
| `offline.html` | Offline fallback page |
| `assets/pwa/` | Application icons |

### Registration

Example HTML integration:

```html
<link rel=“manifest” href=“/manifest.json”>

<script
  src=“/assets/js/pwa-register.js”
  defer
></script>
```

### PWA Requirements

- HTTPS is required outside supported local development environments.
- Service worker scope and asset paths must match the deployment structure.
- Cache only approved public resources.
- Do not cache authenticated API responses or private documents.
- Review cache invalidation and update behavior.
- Test installation and offline navigation on supported browsers.
- Avoid registering competing service workers.

## 13. Environment Configuration

Use `.env.example` as a template. Configure actual production secrets through the hosting provider’s secret manager.

The following names are illustrative and must be checked against the application configuration.

```dotenv
NODE_ENV=production
PORT=3000

DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE

SESSION_SECRET=REPLACE_WITH_A_HIGH_ENTROPY_SECRET
JWT_SECRET=REPLACE_WITH_A_HIGH_ENTROPY_SECRET

APP_URL=https://medorbits.in
CORS_ORIGINS=https://medorbits.in

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=

SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=

OPENAI_API_KEY=
```

Do not copy example values into production without reviewing the actual configuration requirements.

**Never commit `.env` files or real credentials.**

## 14. Quick Start

First inspect `package.json`, the lockfile, and the deployment documentation.

### Requirements

- Node.js version supported by the project (currently intended: Node.js 22 or later).
- npm version supported by the project (currently intended: npm 10.8.0 or later).
- PostgreSQL version supported by the database implementation.
- Git.
- Python only where repository tools require it.

### Install Dependencies

```bash
npm ci
```

If no valid committed lockfile exists, resolve that issue through a reviewed dependency-management process rather than assuming `npm ci` will work.

### Validate the Project

Check which scripts are actually defined:

```bash
npm run
```

Then run the available checks, for example:

```bash
npm test
npm run lint
npm run check
```

These commands are conditional on the corresponding scripts existing.

### Start the Application

Use the actual startup command documented by `package.json` and the deployment configuration.

For example, if the gateway is configured as the default entry point:

```bash
npm start
```

If the API is deployed as a separate service, follow its own startup instructions.

Do not start both services using the same port unless the architecture explicitly supports that configuration.

## 15. Health and Troubleshooting

Check the actual health endpoints implemented by each service.

Potential checks include:

```text
GET /health
GET /health/ready
```

These are examples, not guaranteed routes.

### Common Troubleshooting

| Problem | Initial checks |
|—|—|
| Server fails to start | Node version, package scripts, environment variables, module system |
| API returns 404 | Gateway proxy configuration, API mount path, route registration |
| Database connection fails | `DATABASE_URL`, network access, credentials, TLS, database availability |
| Login fails | Authentication route, session configuration, password verification |
| Payment verification fails | Order identity, webhook signature, provider credentials, amount and currency |
| Upload fails | File size, type validation, storage permissions, authorization |
| PWA does not install | HTTPS, manifest, icons, service worker registration |
| Offline page does not load | Service worker scope, cache strategy, fallback resource |
| CSS or JS missing | Asset paths, static middleware, build output, browser network requests |

### Debugging Guidelines

1. Check browser console errors.
2. Inspect the browser Network panel.
3. Review gateway logs.
4. Review API logs.
5. Check database connectivity and migration status.
6. Verify environment variables without printing secret values.
7. Check the hosting platform’s deployment and restart logs.

Never expose production secrets, private user information, or authentication tokens in diagnostic output.

## 16. Security Quick Checklist

- [ ] Production HTTPS enabled.
- [ ] Secrets managed outside source control.
- [ ] Authentication and authorization tested.
- [ ] Private documents stored outside public static directories.
- [ ] Database access restricted.
- [ ] Parameterized database queries used.
- [ ] Input validation enabled.
- [ ] CORS restricted to approved origins.
- [ ] CSRF protections configured where applicable.
- [ ] Rate limits configured for sensitive endpoints.
- [ ] Payment signatures verified where payments are enabled.
- [ ] Logs redact sensitive information.
- [ ] Dependency vulnerabilities reviewed.
- [ ] Backups and restoration tested.
- [ ] Rollback procedure documented.

## 17. Development Best Practices

- Keep CSS modular and maintain shared design tokens.
- Use reusable JavaScript modules.
- Separate controllers, services, and data-access responsibilities.
- Keep route handlers focused on HTTP concerns.
- Validate input at API boundaries.
- Use migrations for database schema changes.
- Write tests for security-sensitive business logic.
- Keep public datasets separate from private user records.
- Document environment variables and API contracts.
- Avoid committing generated files, logs, secrets, and database dumps.
- Review all automated file modifications before committing.
- Use pull requests and required CI checks for significant changes.

## 18. Important Documentation

Review these files when working on the corresponding area, if present:

| Document | Purpose |
|—|—|
| `README.md` | Project overview and setup |
| `README-PRODUCTION.md` | Production deployment and operations |
| `README-PWA.md` | PWA installation and integration |
| `SETUP.md` | Development setup |
| `SECURITY.md` | Security reporting and policies |
| `CONTRIBUTING.md` | Contribution guidelines |
| `CHANGELOG.md` | Release history |
| `docs/DATABASE-DECISION.md` | Database architecture decision |
| `docs/IMPLEMENTATION-STATUS.md` | Implementation status |
| `reports/VALIDATION-RESULTS.md` | Validation evidence, if maintained |

Always check the latest version of a document before relying on it.

—

## 19. Final Reference

**MedOrbits**  
Education · Admissions · Careers · Recruitment  
*Study · Work · Grow*

**Developer reminder:** This guide is a quick reference, not an implementation specification. Confirm actual source code, route registrations, database migrations, environment configuration, and deployment behavior before making production changes.
