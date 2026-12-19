#MedOrbits Administration Portal

**Directory**: /admin/
**Project**: MedOrbits Global
**Purpose**: Centralised administration of education, admissions, student services, documents, employers, recruitment, platform security, and reporting.
**Website**: https://medorbits.in
**Documentation**: /admin/README.md

⸻

1. Overview

The MedOrbits Administration Portal provides authorised administrators with a central workspace for managing platform operations.

The interface follows the MedOrbits premium dark design system, using midnight navy, sapphire blue, champagne gold, subtle gradients, responsive layouts, and image-led content sections.

The administration portal integrates with authenticated backend APIs. All operational data, dashboard statistics, records, and status information must reflect actual server responses rather than fabricated demonstration data.

Core principles

* Authentication and role-based access control.
* Responsive desktop, tablet, and mobile layouts.
* Consistent styling and navigation across administration pages.
* Server-side validation and authorisation for protected operations.
* Safe handling of student, employer, applicant, and employee information.
* Auditable administrative actions.
* Accessible forms, tables, dialogs, and navigation.
* No exposure of passwords, API secrets, private file paths, or access tokens.
* Clear loading, empty, error, and success states.
* Least-privilege access to sensitive operations.

2. Directory Structure

The following is the intended administration page structure. Individual pages should be created as their corresponding modules are implemented.

admin/
├── README.md
├── package.json
├── manifest.json
├── .gitignore
├── index.html
├── login.html
├── profile.html
├── settings.html
│
├── users.html
├── roles.html
├── access-control.html
│
├── applications.html
├── admissions.html
├── counselling.html
│
├── documents.html
├── document-review.html
├── official-resources.html
│
├── courses.html
├── colleges.html
├── universities.html
│
├── employers.html
├── jobs.html
├── recruitment.html
├── candidates.html
├── interviews.html
│
├── payments.html
├── transactions.html
│
├── reports.html
├── analytics.html
├── audit-log.html
│
├── security.html
├── backup-status.html
├── notifications.html
├── support-tickets.html
└── system-health.html

Implementation note: This is the intended module layout, not confirmation that every file exists. Keep navigation links aligned with actual deployed routes.

3. Module Responsibilities

Page	Responsibility
index.html	Administrative overview, operational summaries, and authorised shortcuts
login.html	Administrator authentication
profile.html	Current administrator profile
settings.html	Supported administrative preferences
users.html	User records and permitted account administration
roles.html	Role definitions and permission assignments
access-control.html	Access policies and administrative permissions
applications.html	Application records and status tracking
admissions.html	Admission workflows and records
counselling.html	Counselling records and workflows
documents.html	Document centre and submission metadata
document-review.html	Document review and verification workflow
official-resources.html	Official resources and reference metadata
courses.html	Course catalogue administration
colleges.html	College records and institutional metadata
universities.html	University records and institutional metadata
employers.html	Employer profiles and verification status
jobs.html	Job listings and publication status
recruitment.html	Recruitment workflows and coordination
candidates.html	Candidate profiles and recruitment records
interviews.html	Interview schedules and workflow records
payments.html	Payment status and administrative metadata
transactions.html	Transaction references and reconciliation
reports.html	Operational and administrative reports
analytics.html	Aggregated metrics from authorised services
audit-log.html	Administrative and security events
security.html	Security monitoring and configuration status
backup-status.html	Backup status from the configured backup service
notifications.html	Notification records and delivery status
support-tickets.html	Support requests and resolution status
system-health.html	API, service, and infrastructure health

Every module must enforce the permissions appropriate to its operations.

4. Employer and Recruitment Administration

The employer module supports authorised management of organisations using MedOrbits for recruitment and career opportunities.

4.1 Employers — employers.html

Expected functionality:

* Employer directory and search.
* Organisation name and unique employer reference.
* Industry or organisation category.
* Employer contact information, subject to permissions.
* Verification status and verification timestamps.
* Account status.
* Employer-created job listing counts when returned by the API.
* Registration and modification timestamps.
* Employer record inspection.
* Pagination, sorting, and filtering.
* Export of approved metadata, when authorised.
* Links to related jobs and recruitment workflows.

Do not expose confidential verification documents, private contact details, or internal risk assessments to users without explicit permission.

4.2 Jobs — jobs.html

Expected functionality:

* Job title and job reference.
* Employer reference.
* Employment type and work arrangement.
* Location and eligibility requirements.
* Job description and application instructions.
* Publication status.
* Application deadline.
* Creation and modification timestamps.
* Approval and publication workflow, when implemented by the backend.

Job publication and withdrawal must be authorised server-side.

4.3 Recruitment — recruitment.html

Expected functionality:

* Employer and vacancy references.
* Recruitment stage and assignment.
* Candidate application references.
* Interview and follow-up status.
* Communication history, where authorised.
* Workflow ownership.
* Recruitment audit events.

4.4 Suggested employer status model

Use the backend’s established status values.

A possible model is:

* pending_verification
* verified
* rejected
* active
* inactive
* suspended

These are suggested values only. Do not impose a new status vocabulary on an existing database or API without an approved backend contract and migration plan.

5. Shared Design System

Administration pages must use the existing global stylesheet:

<link rel=“stylesheet” href=“/assets/css/style.css”>

Use page-specific CSS only for layouts or components that cannot be provided by the shared stylesheet.

5.1 Visual conventions

* Midnight navy and deep-blue surfaces.
* Sapphire-blue interactive elements.
* Champagne-gold accents for premium emphasis.
* Soft gradients and subtle ambient backgrounds.
* DM Sans for interface text.
* Playfair Display for editorial headings.
* Rounded cards and restrained borders.
* High-contrast labels and readable muted text.
* Responsive tables with horizontal scrolling when necessary.
* Reduced-motion support.
* Visible keyboard-focus indicators.

5.2 Avoid

* Unstyled default browser forms.
* Inconsistent spacing between modules.
* Low-contrast text.
* Fixed-width layouts that overflow on mobile.
* Excessive decorative effects.
* Exposing private information in dashboard cards or tables.
* Treating visual status badges as proof of backend verification.

5.3 Shared resources

/assets/
├── css/
│   └── style.css
├── js/
│   ├── config.js
│   ├── utils.js
│   ├── security.js
│   ├── app.js
│   └── main.js
└── images/
    └── logo/
        └── medorbits-logo.png

Reuse existing project resources where available. Do not create duplicate shared assets unnecessarily.

6. Standard Administration Page Structure

Administration pages should follow a consistent document outline:

1. Document metadata and shared styles.
2. Skip-to-content link.
3. Administration announcement or workspace banner.
4. Sticky header and responsive main navigation.
5. Breadcrumb navigation.
6. Page heading and primary actions.
7. Administration sidebar.
8. Main content panels.
9. API connection and record status.
10. Search, filters, and data tables where applicable.
11. Supporting guidance and security notice.
12. Shared footer.
13. Page-specific JavaScript.
14. Required shared JavaScript.

Navigation conventions

Use absolute root-relative URLs.

<a href=“/admin/index.html”>Dashboard</a>
<a href=“/admin/employers.html”>Employers</a>
<a href=“/admin/jobs.html”>Jobs</a>
<a href=“/admin/recruitment.html”>Recruitment</a>
<a href=“/admin/audit-log.html”>Audit log</a>

Requirements:

* Mark the current page with aria-current=“page”.
* Use consistent active navigation styling.
* Verify every linked destination before deployment.
* Ensure the corresponding backend permissions are configured.
* Do not expose privileged links as proof of access rights.

7. API Integration

The frontend must consume the project’s actual API contracts rather than assume a particular route or response structure.

7.1 Example endpoint configuration

window.MEDORBITS_CONFIG = {
  adminEmployersEndpoint: ‘/api/admin/employers’
};

This is an illustrative configuration. Use the actual endpoint defined by the backend.

7.2 Example request

async function fetchEmployers() {
  const endpoint =
    window.MEDORBITS_CONFIG?.adminEmployersEndpoint ||
    ‘/api/admin/employers’;
  const response = await fetch(endpoint, {
    method: ‘GET’,
    credentials: ‘same-origin’,
    cache: ‘no-store’,
    headers: {
      Accept: ‘application/json’
    }
  });
  if (response.status === 401) {
    throw new Error(‘Authentication required.’);
  }
  if (response.status === 403) {
    throw new Error(
      ‘You do not have permission to view employer records.’
    );
  }
  if (!response.ok) {
    throw new Error(‘Unable to retrieve employer records.’);
  }
  return response.json();
}

Adapt authentication, request headers, pagination, and response parsing to the actual server implementation.

For state-changing requests, use the project’s established CSRF protection mechanism where applicable.

7.3 Example list response contract

Where practical, standardise list responses using a documented structure:

{
  “employers”: [],
  “meta”: {
    “total”: 0,
    “page”: 1,
    “pageSize”: 20,
    “totalPages”: 0
  }
}

The empty arrays and zero values illustrate the response shape. They are not live employer statistics.

If the existing API uses items, records, results, a nested data property, or another structure, preserve that contract or introduce an explicitly versioned migration.

7.4 Integration requirements

* Confirm endpoint and HTTP method with the backend.
* Handle 401, 403, 404, 409, 422, 429, and server errors appropriately.
* Use server-side pagination for large datasets.
* Perform authorisation on every protected request.
* Validate filters and sorting parameters on the server.
* Avoid logging sensitive request bodies.
* Never treat hiding a button as permission enforcement.
* Never display fake records when an API request fails.
* Distinguish zero results from failed requests.
* Clarify whether displayed totals represent loaded records or the full dataset.
* Avoid caching sensitive administration responses in shared caches.

8. Security Requirements

The administration frontend is not a security boundary. All critical controls must be enforced by the backend and infrastructure.

8.1 Authentication and authorisation

* Require authentication for all protected administration routes.
* Enforce role-based access control on every sensitive API endpoint.
* Apply least-privilege permissions to documents, employers, jobs, payments, and user records.
* Revalidate permissions for sensitive actions.
* Protect sessions and implement appropriate expiration and revocation.
* Use CSRF protection for cookie-authenticated state-changing requests.

8.2 Input and output handling

* Validate and normalise all server inputs.
* Use parameterised database queries.
* Encode user-controlled output.
* Avoid inserting API data directly into innerHTML.
* Prefer textContent and safe DOM creation.
* Validate uploaded files, MIME types, and sizes.
* Use appropriate upload scanning and secure storage.
* Prevent CSV formula injection in exports.
* Validate redirect targets and URLs returned by the backend.

8.3 Sensitive information

* Never place credentials, API secrets, or private keys in browser JavaScript.
* Do not expose password hashes, session tokens, or access tokens.
* Do not reveal private document-storage URLs.
* Avoid unnecessarily exposing personal contact information.
* Restrict sensitive exports and record access.
* Use encryption in transit and appropriate encryption at rest.
* Apply approved retention and deletion policies.
* Protect audit logs against unauthorised modification.

8.4 Employer-specific safeguards

* Verify employer ownership and organisation permissions server-side.
* Restrict access to private employer verification records.
* Prevent unauthorised changes to verification status.
* Audit account activation, suspension, and verification decisions.
* Validate job ownership before allowing employer-specific updates.
* Restrict candidate information to authorised recruitment personnel.

9. Data Tables, Filtering, and Pagination

Pages that manage records should provide consistent table behaviour.

Recommended features

* Search by approved record identifiers and relevant metadata.
* Filters for documented status and category values.
* Sorting by supported fields.
* Pagination with clear current-page information.
* Empty-state messages when no records match.
* Loading indicators during requests.
* Error messages when requests fail.
* Keyboard-accessible row actions.
* Responsive horizontal scrolling on narrow screens.

Pagination

Use server-side pagination for large datasets.

Client-side pagination must only operate on records already loaded. It must not be presented as the complete database unless the API confirms complete coverage.

Keep pagination metadata consistent with the backend response.

Export

Provide export features only when authorised and required.

* Export only necessary fields.
* Apply server-side permission checks for sensitive exports.
* Defend against spreadsheet formula injection.
* Avoid including credentials, signed file URLs, or private file paths.
* Audit sensitive bulk exports.
* Apply retention and access controls to generated files.

10. Administrative Audit Trail

Sensitive actions should generate server-side audit events.

Examples:

* Employer verification decisions.
* Employer activation or suspension.
* Job publication or withdrawal.
* Changes to access roles and permissions.
* Document review decisions.
* Application status changes.
* Sensitive record exports.
* Changes to platform settings.

Where appropriate, an audit event should include:

* Event identifier.
* Timestamp.
* Authenticated actor identifier.
* Action and target record reference.
* Outcome.
* Reason or change summary, where applicable.
* Request correlation identifier.

Never store passwords, session tokens, authentication headers, or unnecessary personal information in audit logs.

Reuse the existing audit-service implementation where available. Opening an administration page does not automatically mean an audit event has been recorded.

11. Shared JavaScript Conventions

Use shared JavaScript resources consistently.

File	Intended responsibility
/assets/js/config.js	Runtime configuration and API endpoint settings
/assets/js/utils.js	Formatting, DOM, and general utilities
/assets/js/security.js	Shared frontend security-related helpers
/assets/js/app.js	Shared application behaviour and integration
/assets/js/main.js	Common navigation and site-wide interactions

Include only scripts that exist and are required by the page.

Example:

<script src=“/assets/js/config.js” defer></script>
<script src=“/assets/js/utils.js” defer></script>
<script src=“/assets/js/security.js” defer></script>
<script src=“/assets/js/app.js” defer></script>
<script src=“/assets/js/main.js” defer></script>

Keep module-specific filtering, table rendering, and dialog behaviour in the relevant page module or a dedicated reusable module.

Avoid duplicate event handlers, conflicting global variables, and assumptions about configuration execution order.

12. Accessibility and Responsive Behaviour

All administration modules should support:

* Semantic headings and landmarks.
* Skip-to-content navigation.
* Keyboard navigation.
* Visible focus indicators.
* Descriptive form labels.
* Accessible button names.
* aria-current on active navigation links.
* aria-live for appropriate asynchronous status updates.
* Proper table header associations.
* Dialog labelling and keyboard dismissal.
* Sufficient text contrast.
* Reduced-motion preferences.
* Usable layouts on small screens.

Test navigation and essential workflows without a mouse. Do not communicate status through colour alone.

13. Error Handling and Operational States

Each API-connected page must distinguish these states:

State	Expected behaviour
Initial	Explain that records have not yet been loaded.
Loading	Indicate that the API request is in progress.
Success	Render returned records and metadata.
Empty	Explain that the API returned no matching records.
Unauthenticated	Direct the administrator to the approved sign-in flow.
Forbidden	Explain that the account lacks permission.
Not found	Identify a missing or incorrectly configured route.
Rate limited	Explain that the request must be retried later.
Server failure	Display a safe error without internal details.
Invalid response	Report an incompatible response structure.
Network failure	Explain that records could not be retrieved.

Preserve clear distinctions between an empty dataset, a permission failure, and an unavailable service.

14. Testing Checklist

Interface

* [ ]	Page title and metadata are correct.
* [ ]	Shared styles and logo load successfully.
* [ ]	Navigation points to valid routes.
* [ ]	Active navigation reflects the current page.
* [ ]	Layout works on desktop, tablet, and mobile.
* [ ]	Tables remain usable on small screens.
* [ ]	Buttons, filters, and dialogs work with a keyboard.
* [ ]	Reduced-motion preferences are respected.

API

* [ ]	Endpoint matches the backend route.
* [ ]	Authentication is enforced.
* [ ]	Authorisation is enforced server-side.
* [ ]	Success responses match the documented contract.
* [ ]	Empty datasets render correctly.
* [ ]	Loading and error states work.
* [ ]	Filters and pagination behave correctly.
* [ ]	Statistics reflect actual API responses.
* [ ]	Invalid records do not break the page.
* [ ]	State-changing actions use approved workflows.

Security

* [ ]	User-controlled data is rendered safely.
* [ ]	No secrets are included in frontend files.
* [ ]	Sensitive data is not unnecessarily displayed or exported.
* [ ]	File access uses authorised backend mechanisms.
* [ ]	Employer and candidate permissions are checked.
* [ ]	CSV exports are protected against formula injection.
* [ ]	Sensitive actions produce intended audit events.
* [ ]	Error messages do not expose stack traces or database details.

Release

* [ ]	All required files exist in the deployed repository.
* [ ]	Browser console errors are resolved.
* [ ]	Network requests use intended endpoints.
* [ ]	Production authentication and session behaviour are verified.
* [ ]	Required database migrations are applied.
* [ ]	API permissions are tested with authorised and unauthorised accounts.
* [ ]	Production build and deployment health checks pass.

15. Development Conventions

Follow these conventions when adding or modifying administration modules:

1. Inspect existing routes, controllers, services, schemas, and database models before creating API contracts.
2. Reuse the shared MedOrbits design system.
3. Preserve existing API response formats unless a migration is explicitly planned.
4. Keep frontend and backend responsibilities clearly separated.
5. Use consistent naming for routes, record identifiers, and status fields.
6. Do not invent live statistics, employer records, or verification outcomes.
7. Do not implement destructive actions as frontend-only interactions.
8. Require server-side authorisation for every privileged operation.
9. Add automated tests for new endpoints and critical workflows.
10. Update this README whenever administration routes or module responsibilities change.

16. Implementation and Production Readiness

This README describes the intended administration portal architecture and operational standards.

It does not create missing HTML pages, API routes, database tables, permission policies, or backend services.

Before integrating a module, verify the actual repository structure and backend implementation.

In particular, confirm the following before enabling employer verification or recruitment management:

* Employer API and database schema.
* Job API and publication workflow.
* Authentication middleware.
* Role and permission assignments.
* Audit service.
* Document access and storage controls.
* Recruitment workflow and candidate access policies.

Do not mark a module production-ready until its frontend, backend, authorisation, data handling, and tests have been verified.

⸻

Maintainer: MedOrbits Global
Directory: /admin/
Primary entry point: /admin/index.html
Documentation: /admin/README.md
Production domain: https://medorbits.in

MedOrbits Administration — Study · Work · Grow