MedOrbits Account Portal

Directory: /account/
Main page: /account/index.html
Documentation: /account/README.md
Website: https://medorbits.in
Brand: MedOrbits — Study · Career · Consultancy
Documentation version: 2.0.0
Status: Architecture and implementation specification

⸻

1. Purpose

The MedOrbits Account Portal is the central workspace through which authenticated users manage their profiles, applications, documents, education shortlists, job interests, messages, payments, verification status, privacy preferences, and account security.

The main index.html page provides navigation to account features and displays account summary statistics only when valid information has been successfully retrieved from the authenticated backend.

The portal follows the established MedOrbits sapphire-blue design system, responsive navigation, reusable account layout, and shared website footer.

Implementation principles

1. Account information must be retrieved from an authenticated backend.
2. The server is the authoritative source for private account data.
3. Missing information must never be presented as a real value.
4. Planned pages must not be represented as implemented functionality.
5. Every protected operation must enforce server-side authorization.
6. Shared components should remain consistent across account pages.
7. User privacy and accessibility must be considered throughout implementation.

The interface must distinguish between:

* Loading: Information is currently being retrieved.
* Available: Valid information has been retrieved.
* Unavailable: The information could not be retrieved.
* Not implemented: The feature has not yet been developed.
* Authentication required: The user must authenticate.
* Error: An operation failed.

⸻

2. Account Directory Structure

account/
├── README.md
├── .gitignore
├── .eslintrc.json
├── index.html
├── dashboard.html
├── profile.html
├── edit-profile.html
├── my-applications.html
├── application-details.html
├── my-documents.html
├── messages.html
├── notifications.html
├── payment-history.html
├── receipts.html
├── saved-colleges.html
├── saved-courses.html
├── saved-jobs.html
├── sessions.html
├── security-settings.html
├── privacy-settings.html
├── change-password.html
├── reset-password.html
├── verify-email.html
├── verify-phone.html
├── delete-account.html
└── data-export.html

Implementation status: This is the intended directory structure.

A listed page is considered implemented only after its HTML, required frontend functionality, applicable backend integration, and relevant tests have been completed.

The existence of a filename or navigation link does not establish functional implementation.

⸻

3. Main Account Page — index.html

The account home page serves as the primary entry point for authenticated users.

3.1 Account overview

The overview displays six account summary values.

Statistic	Element ID
Applications	applicationCount
Saved courses	courseCount
Saved colleges	collegeCount
Saved jobs	jobCount
Documents	documentCount
Notifications	notificationCount

Additional interface elements:

Element ID	Responsibility
accountStatus	Displays API and loading status
accountEmail	Displays authenticated account email when returned
refreshSummary	Refreshes account summary information
currentYear	Displays the current calendar year

3.2 Statistic display rules

* Unknown or unavailable counts display —.
* Valid zero counts display 0.
* Counts must be non-negative safe integers.
* Invalid, missing, negative, fractional, or non-numeric values must not be displayed as genuine statistics.
* Account information must originate from an authenticated backend response.
* No fabricated user activity or account statistics are permitted.
* Previously displayed values must not silently appear current after a failed refresh.

3.3 Workspace cards

The workspace provides navigation to:

* My profile.
* Edit profile.
* My applications.
* My documents.
* Messages.
* Notifications.
* Saved colleges.
* Saved courses.
* Saved jobs.
* Payment history.
* Receipts.
* Account security.

3.4 Account activity and security

Provide access to:

* Application details.
* Email verification.
* Phone verification.
* Password management.
* Active sessions.
* Privacy controls.
* Account deletion.
* Personal data export.

3.5 Education and career discovery

Users may navigate to relevant MedOrbits services, including:

* Courses.
* Colleges.
* Universities.
* Entrance examinations.
* Fee information.
* Scholarships.
* Jobs.
* Internships.
* Recruitment services.
* Career guidance.
* Customer support.

All links must resolve to verified published destinations before production deployment.

⸻

4. Account Page Reference

File	Intended responsibility
index.html	Account home and summary
dashboard.html	Detailed account dashboard
profile.html	View account profile
edit-profile.html	Update profile information
my-applications.html	List personal applications
application-details.html	Review an individual application
my-documents.html	Access authorized document records
messages.html	Account messages and conversations
notifications.html	Account alerts and notifications
payment-history.html	Payment and transaction history
receipts.html	Available payment receipts
saved-colleges.html	Saved college shortlist
saved-courses.html	Saved course shortlist
saved-jobs.html	Saved job shortlist
sessions.html	Active session management
security-settings.html	Security preferences and controls
privacy-settings.html	Privacy and communication preferences
change-password.html	Authenticated password change
reset-password.html	Password recovery
verify-email.html	Email verification
verify-phone.html	Phone verification
delete-account.html	Account deletion workflow
data-export.html	Personal data export requests

These are intended page responsibilities, not confirmations of implementation.

⸻

5. Design System

All account pages should maintain visual consistency with the supplied account home page.

5.1 Colour palette

CSS variable	Value	Purpose
—bg	#071629	Main background
—bg-soft	#0b203b	Secondary background
—surface	#102947	Main content surface
—surface-2	#153657	Elevated surface
—accent	#8bbcff	Accent colour
—accent-bright	#d9e9ff	Highlights and headings
—text	#f2f7ff	Primary text
—text-soft	#c7d8ee	Secondary text
—muted	#9db2cc	Supporting text
—success	#a8f0d0	Success state
—warning	#ffdfa2	Warning state
—danger	#ffc1ca	Error and sensitive-action state

5.2 Typography

* Primary font: DM Sans.
* Display font: Playfair Display.
* Sans-serif fallback: sans-serif.
* Display fallback: Georgia, serif.

5.3 Shared interface styles

The account interface uses:

* Dark sapphire gradient backgrounds.
* Subtle blue borders and shadows.
* Rounded content panels.
* Sticky navigation.
* Responsive account sidebar.
* Reusable button styles.
* Accessible status messages.
* Responsive cards and grids.
* Five-column desktop footer adapting to smaller screens.
* Reduced-motion support.
* Consistent spacing and typography.
* Visible keyboard focus indicators.

5.4 Shared stylesheet

/assets/css/style.css

Page-specific styles may initially remain within individual HTML documents.

Common styles should be moved into shared CSS only after verifying that all affected account pages continue to render correctly.

Avoid introducing duplicate global selectors or conflicting CSS variables.

⸻

6. Navigation and URL Conventions

Use absolute, root-relative URLs for internal navigation.

Examples:

<a href=“/account/index.html”>Account home</a>
<a href=“/account/my-applications.html”>My applications</a>
<a href=“/account/my-documents.html”>My documents</a>
<a href=“/account/security-settings.html”>Security settings</a>
<a href=“/account/privacy-settings.html”>Privacy settings</a>
<a href=“/account/delete-account.html”>Delete account</a>

The primary header, account sidebar, breadcrumbs, and footer must use consistent URL conventions.

Navigation requirements

* Verify that linked destinations exist.
* Avoid broken or placeholder production links.
* Identify the active navigation destination.
* Use aria-current=“page” for the active page.
* Keep internal navigation independent of the current page’s directory depth.
* Use consistent navigation labels across account pages.
* Ensure mobile navigation is keyboard-operable.
* Do not link to unfinished pages as though they are operational.

Intended related destinations

/courses/
/colleges/
/universities/
/entrance-exams/
/fees/
/scholarships/
/jobs/
/internships/
/recruitment/
/career-guidance/
/support/
/legal/privacy-policy.html
/legal/terms.html

These paths must be verified against the actual published website routes.

⸻

7. Account Summary API

The account home page expects the following endpoint:

GET /api/account/summary

7.1 Illustrative response

{
  “summary”: {
    “applications”: 0,
    “savedCourses”: 0,
    “savedColleges”: 0,
    “savedJobs”: 0,
    “documents”: 0,
    “notifications”: 0
  },
  “user”: {
    “email”: “user@example.com”
  }
}

This is an illustrative response schema, not real account information.

7.2 Response validation

The frontend should validate the response before updating the interface.

Expected structure:

Field	Expected type	Validation
summary	Object	Required
summary.applications	Number	Non-negative safe integer
summary.savedCourses	Number	Non-negative safe integer
summary.savedColleges	Number	Non-negative safe integer
summary.savedJobs	Number	Non-negative safe integer
summary.documents	Number	Non-negative safe integer
summary.notifications	Number	Non-negative safe integer
user	Object	Required
user.email	String	Valid email when provided

A malformed response must not be treated as a successful account summary.

The backend should return all six summary fields consistently. If the backend cannot provide a statistic, it should return an appropriate error or an explicitly documented availability representation rather than substituting a fabricated zero.

7.3 Endpoint configuration

The frontend may read an optional endpoint override from:

window.MEDORBITS_CONFIG.accountSummaryEndpoint

Default endpoint:

/api/account/summary

Example configuration:

window.MEDORBITS_CONFIG = {
  ...(window.MEDORBITS_CONFIG || {}),
  accountSummaryEndpoint: “/api/account/summary”
};

The frontend and backend must agree on:

* Endpoint URL.
* Authentication method.
* Response schema.
* Error response format.
* Caching policy.
* Session-expiration behavior.

The endpoint override must be validated as an approved URL. Do not permit arbitrary third-party endpoints to receive authenticated account requests.

7.4 Backend responsibilities

The server must:

1. Authenticate every account summary request.
2. Determine the current user from the authenticated session or token.
3. Retrieve account statistics belonging only to that user.
4. Return a valid JSON response.
5. Validate and serialize returned values.
6. Return appropriate HTTP status codes.
7. Avoid exposing private account information in error messages.
8. Prevent access to another user’s account records.
9. Apply suitable request and response security controls.
10. Apply appropriate database access restrictions.
11. Log operational failures without exposing private account information.

The server must never trust a client-supplied user ID as proof of authorization.

7.5 Expected frontend behavior

HTTP status	Expected behavior
200 OK	Validate and display the returned summary
401 Unauthorized	Explain that authentication is required
403 Forbidden	Display an authorization error
404 Not Found	Explain that the endpoint is unavailable or not configured
429 Too Many Requests	Ask the user to retry later
500–599	Display a suitable service error
Network failure	Display a connection error without fabricating values

The frontend should distinguish a missing API endpoint from an unauthenticated user wherever the server provides sufficient error information.

Additional considerations:

* A 200 response with malformed JSON is a response-validation failure.
* A 200 response with an invalid summary is not a valid successful summary.
* A 204 No Content response does not satisfy the documented summary contract.
* A redirect to a login page must not be interpreted as a successful JSON response.
* Unexpected response content types must be handled safely.

7.6 Request handling

Private account requests should:

* Use the configured authentication mechanism.
* Use same-origin credentials when cookie-based sessions are used.
* Disable browser caching for sensitive account responses.
* Handle expired sessions.
* Validate response content before updating the interface.
* Avoid displaying sensitive backend error details.
* Avoid logging authentication credentials or private response bodies.

Example cookie-based request:

fetch(“/api/account/summary”, {
  method: “GET”,
  credentials: “same-origin”,
  cache: “no-store”,
  headers: {
    Accept: “application/json”
  }
});

If the backend uses a different authentication mechanism, implement the corresponding approved request configuration.

The example is illustrative and does not establish that the actual MedOrbits backend already supports this endpoint.

7.7 Refresh behavior

The refresh control must:

1. Indicate that a request is in progress.
2. Prevent accidental duplicate requests where appropriate.
3. Retrieve a fresh server response.
4. Validate the response.
5. Update all dependent statistics consistently.
6. Display a clear error if refreshing fails.
7. Restore the control to an operable state.

Do not generate or increment statistics in the browser.

⸻

8. Shared JavaScript

The supplied page references the following shared scripts:

<script src=“/assets/js/config.js” defer></script>
<script src=“/assets/js/utils.js” defer></script>
<script src=“/assets/js/security.js” defer></script>
<script src=“/assets/js/account.js” defer></script>
<script src=“/assets/js/app.js” defer></script>
<script src=“/assets/js/main.js” defer></script>

Script responsibilities

Script	Intended responsibility
config.js	Shared application configuration
utils.js	Reusable utility functions
security.js	Shared security-related frontend utilities
account.js	Account page interactions and API helpers
app.js	Application-wide behavior
main.js	Global interface and navigation behavior

Loading requirements

* Preserve dependency order when using classic deferred scripts.
* Do not load the same functionality multiple times.
* Avoid defining competing global configuration objects.
* Use module scripts consistently if the application adopts ES modules.
* Do not mix classic-script assumptions with module-only exports.
* Inspect existing files before moving, duplicating, or replacing functionality.

Classic deferred scripts execute in document order after HTML parsing. Module scripts have their own loading and execution semantics and should be configured accordingly.

Frontend security utilities are not a replacement for server-side authentication, authorization, or validation.

⸻

9. Security Requirements

All private account features must be protected by backend authentication and authorization.

Required controls

* Secure authentication and session management.
* Server-side authorization on every protected endpoint.
* Input validation and output encoding.
* CSRF protection for applicable cookie-authenticated state-changing requests.
* Rate limiting for login, recovery, and verification endpoints.
* Secure password hashing using an approved password-hashing algorithm.
* Safe session invalidation and expiration.
* Appropriate logging of sensitive security events.
* Protection of private documents and payment records.
* No credentials or sensitive account data in application logs.
* No reliance on frontend visibility or browser-side checks for authorization.
* Appropriate controls against account enumeration and verification abuse.
* Secure transport through HTTPS.
* Appropriate security headers.
* Safe handling of uploaded files.
* Protection against insecure direct object references.

Authentication and authorization

The backend must establish the authenticated user’s identity from a trusted authentication mechanism.

Every account resource request must verify that the authenticated principal has permission to access the requested resource.

Changing a URL, record identifier, hidden form field, or browser state must never grant access to another user’s records.

Session management

Session management should include:

* Secure cookie attributes where applicable.
* Appropriate expiration and inactivity policies.
* Session invalidation after logout.
* Session invalidation after sensitive credential changes where appropriate.
* Protection against session fixation.
* A mechanism to revoke other active sessions.

Password management

Password operations must:

* Be processed server-side.
* Use secure password hashing.
* Avoid revealing whether an unrelated account exists.
* Apply suitable rate limits.
* Use secure, time-limited recovery tokens.
* Invalidate recovery tokens after successful use.
* Avoid sending passwords or tokens to application logs.

A page being publicly accessible does not mean its data endpoints should be publicly accessible.

⸻

10. Privacy Requirements

The account portal may process:

* Profile information.
* Education preferences.
* Applications.
* Documents.
* Messages.
* Payment records.
* Communication preferences.
* Verification records.

The implementation should:

1. Collect only necessary personal information.
2. Explain relevant data processing in the privacy policy.
3. Provide appropriate data access and correction workflows.
4. Provide authorized export and deletion request workflows.
5. Respect applicable consent and communication requirements.
6. Keep optional promotional communications separate from essential service communications.
7. Apply appropriate retention and deletion procedures.
8. Restrict personal records to authorized users.
9. Avoid storing passwords, authentication tokens, or sensitive account records in unsafe browser storage.
10. Verify and authorize account deletion and data export requests on the server.
11. Maintain appropriate audit records for sensitive account operations.
12. Protect personal documents from unauthorized access.

Related pages

/account/privacy-settings.html
/account/data-export.html
/account/delete-account.html
/account/security-settings.html
/legal/privacy-policy.html
/legal/terms.html

Data export

A data export workflow must:

* Authenticate the requesting user.
* Authorize access to the requested records.
* Generate exports on the server.
* Protect generated files.
* Apply an appropriate download expiration.
* Prevent access by other users.
* Record relevant request and completion events.

Account deletion

Account deletion must not be implemented as an unprotected browser-side action.

The server must verify the user’s identity and authorization, apply the documented deletion or retention policy, and communicate the outcome accurately.

Where legal or operational retention is required, explain the applicable limitations rather than promising immediate removal of every record.

⸻

11. Accessibility and Responsive Design

All account pages should provide:

* Semantic HTML landmarks and heading hierarchy.
* A skip-to-content link.
* Visible keyboard focus indicators.
* Accessible form labels and button names.
* Correct aria-expanded and aria-controls attributes.
* aria-current=“page” for active navigation.
* Live announcements for asynchronous status updates.
* Keyboard-operable navigation.
* Reduced-motion support.
* Responsive layouts for phones, tablets, and desktops.
* Flexible grids and text wrapping to prevent horizontal overflow.
* Accessible validation and error messages.
* Sufficient colour contrast.
* Meaningful alternative text for informative images.

Responsive requirements

The interface should support:

* Mobile portrait and landscape.
* Tablet layouts.
* Laptop screens.
* Desktop and wide-screen layouts.

Avoid fixed widths that force horizontal scrolling.

The account sidebar should adapt to smaller screens without making essential navigation inaccessible.

Test navigation and controls with keyboard input and assistive technologies.

⸻

12. Testing Checklist

12.1 Page and navigation

* [ ]	Main account page loads correctly.
* [ ]	Shared logo and stylesheet load successfully.
* [ ]	Header dropdowns work on desktop and mobile.
* [ ]	Account sidebar links point to valid routes.
* [ ]	Breadcrumbs and footer links are correct.
* [ ]	Current page is indicated accessibly.
* [ ]	No horizontal overflow occurs on small screens.
* [ ]	Missing destination pages are not presented as operational features.
* [ ]	Internal URLs work independently of directory depth.
* [ ]	No broken images, scripts, or stylesheet references remain.

12.2 Account API

* [ ]	Successful summary responses display correct counts.
* [ ]	Missing or invalid values are not displayed as real statistics.
* [ ]	Valid zero counts display as 0.
* [ ]	Negative counts are rejected.
* [ ]	Fractional counts are rejected.
* [ ]	Invalid JSON is handled safely.
* [ ]	Unexpected response structures are rejected.
* [ ]	Unauthenticated requests are handled correctly.
* [ ]	Unauthorized users cannot retrieve private records.
* [ ]	API failures do not generate fake data.
* [ ]	Refreshing the summary does not cause unintended changes.
* [ ]	Expired sessions are handled appropriately.
* [ ]	Network failures display a suitable message.
* [ ]	Rate limiting is handled correctly.
* [ ]	Response validation rejects malformed data.

12.3 Security and privacy

* [ ]	All private endpoints enforce server-side authentication.
* [ ]	Users cannot access another user’s records.
* [ ]	Sensitive actions require appropriate verification.
* [ ]	State-changing requests have applicable CSRF protection.
* [ ]	Passwords and tokens are not stored in unsafe locations.
* [ ]	Data export and deletion workflows are authorized.
* [ ]	Privacy settings reflect server-confirmed values.
* [ ]	Private documents are not publicly accessible.
* [ ]	Sensitive information is excluded from application logs.
* [ ]	Session invalidation works correctly.
* [ ]	Recovery tokens expire and cannot be reused.
* [ ]	Uploaded files receive server-side validation.

12.4 Accessibility

* [ ]	Keyboard navigation works.
* [ ]	Focus indicators are visible.
* [ ]	Form controls have accessible labels.
* [ ]	Status changes are announced appropriately.
* [ ]	Colour contrast is sufficient.
* [ ]	Reduced-motion preferences are respected.
* [ ]	Navigation works with assistive technologies.
* [ ]	Interactive controls have meaningful accessible names.

12.5 Implementation status

* [ ]	Every published account link has a verified destination.
* [ ]	Every operational feature has the required backend integration.
* [ ]	Every protected endpoint has authorization tests.
* [ ]	API response contracts are documented.
* [ ]	Failed or incomplete features are clearly identified.
* [ ]	Relevant automated tests pass.

⸻

13. Deployment Procedure

Before production deployment:

1. Verify the account directory and all linked files.
2. Confirm shared CSS and JavaScript assets are available.
3. Implement and test the account summary endpoint.
4. Connect the API to the authenticated account data source.
5. Verify authorization and response validation.
6. Test unauthenticated and authenticated behavior.
7. Test expired sessions and authorization failures.
8. Test responsive layouts and keyboard accessibility.
9. Confirm HTTPS and appropriate caching policies.
10. Review privacy and security workflows.
11. Confirm all production navigation destinations exist.
12. Run repository linting, validation, and test commands.
13. Review dependency and security audit results.
14. Confirm sensitive information is excluded from version control.
15. Update this README whenever the page inventory, API contract, or security behavior changes.

Do not deploy an account page as a completed feature solely because its HTML file exists.

⸻

14. Maintenance Rules

* Preserve the established MedOrbits sapphire-blue design.
* Use consistent root-relative paths.
* Keep account data server-authoritative.
* Do not claim a feature is operational until it has been implemented and tested.
* Document new endpoints and their response schemas.
* Avoid duplicate shared scripts and conflicting styles.
* Keep privacy, security, and account-management behavior consistent across pages.
* Maintain backward compatibility when changing shared account interfaces.
* Keep implementation changes small and reviewable.
* Preserve reproducible dependency lockfiles.
* Do not commit credentials, private documents, or production account data.
* Maintain automated tests for critical account workflows.
* Review authorization whenever an endpoint or resource-access rule changes.

⸻

15. Implementation Status

This document defines the intended account portal architecture, page inventory, design conventions, API expectations, security requirements, accessibility standards, and maintenance procedures.

It does not independently confirm that all listed pages, backend endpoints, authentication integrations, or account workflows are implemented.

Maintain an accurate implementation inventory.

Component	Status
Account home page	Verify implementation
Account summary API	Verify implementation
Authentication integration	Verify implementation
Profile management	Verify implementation
Application management	Verify implementation
Document management	Verify implementation
Messages and notifications	Verify implementation
Payment and receipts	Verify implementation
Saved education and job lists	Verify implementation
Security and session management	Verify implementation
Privacy and data export	Verify implementation
Account deletion	Verify implementation
Accessibility testing	Verify implementation
Production integration testing	Verify implementation

Confirm actual implementation details against the adjacent source files, backend routes, controllers, services, database models, and tests before relying on them in production.

⸻

16. Document Ownership

Maintainer: MedOrbits Global
Primary entry point: /account/index.html
Documentation: /account/README.md
Design reference: MedOrbits Account Home Page
Shared stylesheet: /assets/css/style.css
Production domain: https://medorbits.in

Brand identity: MedOrbits — Study · Career · Consultancy

⸻

End of document.