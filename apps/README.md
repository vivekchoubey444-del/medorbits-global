MedOrbits Application

Directory: /app/
Project: MedOrbits
Version: 3.1.0
Framework: Next.js App Router
Runtime: Node.js
Database: PostgreSQL
Architecture: Modular Application Structure
Status: Development

⸻

Table of Contents

1. Overview
2. Directory Structure
3. Application Architecture
4. Application Routing
5. Authentication and Authorization
6. Student and Admission Services
7. Payment Integration
8. Document Management
9. Design and User Experience
10. Security Requirements
11. Performance and Reliability
12. Testing
13. Local Development
14. Deployment Checklist
15. Maintenance and Contribution Rules
16. Documentation References

⸻

1. Overview

The /app/ directory contains the application layer of MedOrbits.

It provides the frontend pages, layouts, server-side route handlers, reusable components, and application-level functionality required to operate the MedOrbits platform.

MedOrbits is designed to support:

* Medical and higher education guidance.
* MBBS, BDS, BAMS, BHMS, and other course admissions.
* Student registration and account management.
* Admission enquiries and application management.
* Secure document handling.
* Payment processing.
* College and university information.
* Career guidance and job assistance.
* Educational consultancy services.
* Administrative operations.

The application follows a modular architecture intended to support maintainability, security, scalability, and future feature development.

Technology Overview

Component	Technology
Application framework	Next.js
Routing	Next.js App Router
Runtime	Node.js
Database	PostgreSQL
Database driver	pg
Payment integration	Razorpay / Stripe
Styling	Application design system
API architecture	Server-side route handlers
Deployment	Compatible Node.js hosting

Actual integrations and installed dependencies must be verified against the repository configuration.

⸻

2. Directory Structure

The following structure represents the intended application organization.

It is illustrative and must be reconciled with the actual repository before adding missing directories or files.

app/
│
├── README.md
├── layout.js
├── page.js
├── globals.css
│
├── api/
│   ├── README.md
│   │
│   ├── contact/
│   ├── download/
│   ├── health/
│   ├── lead/
│   └── payment/
│
├── about/
│   └── page.js
│
├── admissions/
│   └── page.js
│
├── courses/
│   └── page.js
│
├── colleges/
│   └── page.js
│
├── universities/
│   └── page.js
│
├── careers/
│   └── page.js
│
├── contact/
│   └── page.js
│
├── login/
│   └── page.js
│
├── register/
│   └── page.js
│
├── dashboard/
│   └── page.js
│
└── components/
    └── README.md

Structure Guidelines

* Use page.js for App Router page implementations.
* Use layout.js for shared layouts.
* Use route.js for Next.js API route handlers.
* Keep reusable components separate from individual page implementations.
* Preserve existing modules and their dependencies.
* Do not create duplicate routes or components without reviewing existing functionality.

⸻

3. Application Architecture

The application follows a modular architecture consisting of frontend, API, database, and shared component layers.

3.1 Frontend Layer

Responsible for:

* Page rendering.
* Navigation.
* Shared layouts.
* Forms and input interfaces.
* User interfaces.
* Responsive design.
* Accessibility.
* User-facing validation and feedback.

Frontend components must not be treated as the enforcement layer for security-sensitive operations.

3.2 API Layer

Located in /app/api/.

Responsible for:

* HTTP request processing.
* Input validation.
* Authentication integration.
* Authorization checks.
* Database operations.
* Payment integration.
* Secure file access.
* Health monitoring.

See /app/api/README.md for API-specific documentation.

3.3 Database Layer

PostgreSQL provides persistent storage for supported application features.

Database access should use:

* Centralized connection management.
* Reusable connection pooling.
* Parameterized SQL queries.
* Explicit transaction handling.
* Controlled database migrations.
* Appropriate database indexes.
* Safe connection shutdown.

The application should not create independent database connections for every request.

3.4 Shared Components

Reusable UI components should be maintained separately from individual page implementations.

Examples include:

* Navigation components.
* Footer components.
* Form controls.
* Admission cards.
* Course cards.
* Authentication interfaces.
* Dashboard components.
* Reusable feedback and notification components.

Components should have clearly defined responsibilities and consistent interfaces.

⸻

4. Application Routing

MedOrbits uses Next.js App Router conventions.

4.1 Page Routes

File	Purpose
app/page.js	Homepage
app/layout.js	Root application layout
app/about/page.js	About page
app/admissions/page.js	Admission information
app/courses/page.js	Course directory
app/colleges/page.js	College directory
app/universities/page.js	University directory
app/careers/page.js	Career services
app/contact/page.js	Contact interface
app/login/page.js	Login interface
app/register/page.js	Registration interface
app/dashboard/page.js	User dashboard

4.2 API Routes

Example:

app/api/health/route.js

A route handler should export supported HTTP methods, such as:

export async function GET(request) {
  return Response.json({
    status: “ok”
  });
}

This is an illustrative example, not a replacement for the actual health endpoint.

4.3 Routing Rules

* Use page.js for page routes.
* Use layout.js for shared layouts.
* Use route.js for API route handlers.
* Keep server-side functionality on the server.
* Validate incoming request data.
* Return appropriate HTTP status codes.
* Avoid exposing internal exceptions or stack traces.
* Do not assume a directory is a functioning route simply because it exists.

⸻

5. Authentication and Authorization

Authentication must protect user accounts and private application resources.

Expected Capabilities

* Student registration.
* Secure login.
* Session management.
* Logout.
* Password recovery.
* Account status management.
* Role-based access control.
* Email verification.
* Administrative access control.

Supported Role Categories

* Student.
* Counsellor.
* Recruiter.
* Administrator.
* Super administrator.

Role names must remain consistent with the database schema and authorization implementation.

Security Requirements

* Verify credentials on the server.
* Hash passwords using an appropriate password-hashing algorithm.
* Protect authentication sessions.
* Regenerate sessions after successful authentication.
* Apply login rate limiting.
* Validate account status before granting access.
* Enforce authorization on every protected server operation.
* Restrict access to administrative operations.

Important: Hiding frontend elements is not an access-control mechanism.

Authorization must be enforced on the server. Private resources must also enforce ownership and permission checks.

⸻

6. Student and Admission Services

The application may provide the following student and admission services:

Student Services

* Student registration.
* Student profile management.
* Course discovery.
* College and university information.
* Admission eligibility guidance.
* Application tracking.
* Document submission.
* Counselling support.
* Admission updates.
* Fee information.

Course Categories

The platform may support:

* MBBS.
* BDS.
* BAMS.
* BHMS.
* BUMS.
* Nursing.
* Paramedical courses.
* Allied health sciences.
* Other undergraduate and postgraduate programmes.

Admission Information Standards

Admission information should be maintained using verified and appropriately dated sources.

The application must distinguish between:

* Official admission notifications.
* Indicative fee information.
* Historical cutoff information.
* Eligibility guidance.
* Counselling schedules.
* Admission outcomes.

Do not represent indicative fees, eligibility information, or cutoff estimates as guaranteed admission outcomes.

⸻

7. Payment Integration

Payment functionality should be handled through dedicated API endpoints and trusted payment providers.

Supported provider integrations may include:

* Razorpay.
* Stripe.

Payment Responsibilities

The payment API must handle:

1. Server-side payment amount calculation.
2. Payment order creation.
3. Provider communication.
4. Payment verification.
5. Webhook processing.
6. Duplicate-event protection.
7. Payment status tracking.
8. Payment record management.

Security Requirements

* Never trust payment success information submitted directly by the browser.
* Verify payment signatures on the server.
* Validate webhook signatures.
* Use idempotency controls.
* Prevent duplicate payment processing.
* Record payment status transitions.
* Never store card numbers, CVVs, or banking credentials.
* Never expose payment provider secrets to frontend code.

See /app/api/payment/README.md for implementation-specific details.

⸻

8. Document Management

Document management may support:

* Admission documents.
* Identity records.
* Educational records.
* Application attachments.
* Supporting certificates.
* Downloadable brochures.

Document Security Requirements

* Restrict private storage.
* Validate file types and sizes.
* Validate file signatures where appropriate.
* Prevent path traversal.
* Generate safe storage identifiers.
* Enforce resource ownership.
* Avoid public exposure of private documents.
* Use secure download mechanisms.
* Maintain appropriate document access records.
* Apply malware scanning where available.

Storage Policy

Uploaded file contents must remain in private storage.

The database should store document metadata and storage references rather than the actual uploaded file contents.

See /app/api/download/README.md for download endpoint documentation.

⸻

9. Design and User Experience

The MedOrbits interface should follow a consistent design system.

Design Requirements

* Responsive desktop and mobile layouts.
* Accessible navigation and forms.
* Consistent typography.
* Reusable components.
* Clear content hierarchy.
* High-contrast text.
* Consistent spacing.
* Accessible interactive elements.
* Optimized image delivery.
* Predictable loading and error states.

Visual Direction

Use premium, non-white background palettes with suitable text contrast.

Preferred palette directions include:

* Sapphire blue.
* Champagne and warm grey.
* Burgundy and soft gold.
* Sage and muted neutral.
* Lavender and blue-grey.

Animation and Interaction

Subtle animation may be used where it improves the experience.

Animations must not:

* Interfere with navigation.
* Reduce readability.
* Cause unnecessary layout shifts.
* Introduce excessive client-side processing.
* Ignore reduced-motion preferences.

Accessibility and performance take precedence over decorative effects.

⸻

10. Security Requirements

All application functionality must follow secure development practices.

Application Security

* Validate all untrusted input.
* Enforce server-side authorization.
* Protect private user data.
* Use parameterized database queries.
* Store secrets outside source control.
* Apply rate limiting to public endpoints.
* Protect authentication sessions.
* Avoid exposing internal errors.
* Use secure file storage.
* Verify payment-provider responses.
* Maintain appropriate audit records.

Database Security

* Use restricted database credentials.
* Avoid administrative database privileges for ordinary application operations.
* Validate database input.
* Use parameterized queries.
* Apply appropriate transaction boundaries.
* Protect sensitive database records.
* Keep database credentials outside source control.

API Security

* Validate request methods.
* Validate request bodies and parameters.
* Apply authentication where required.
* Enforce resource ownership.
* Apply request size limits.
* Implement appropriate rate limiting.
* Return controlled error responses.

Secret Management

Never commit:

* .env files containing credentials.
* Database passwords.
* JWT secrets.
* Session secrets.
* Payment provider secrets.
* SMTP passwords.
* Private certificates.
* Private API keys.

Security checks must be implemented and tested rather than assumed from documentation.

⸻

11. Performance and Reliability

The application should prioritize:

* Server-side rendering where appropriate.
* Efficient data fetching.
* Reusable components.
* Optimized images.
* Minimal unnecessary client-side JavaScript.
* Database connection reuse.
* Request timeouts.
* Safe error boundaries.
* Appropriate caching.
* Production monitoring.
* Controlled background processing.

Database Performance

* Reuse database connection pools.
* Add indexes for frequently queried columns.
* Avoid unnecessary database requests.
* Use pagination for large datasets.
* Avoid unbounded query results.
* Use transactions for related operations.
* Monitor slow database queries.

Reliability

* Handle failed external service requests.
* Use bounded retry mechanisms.
* Prevent duplicate processing.
* Support graceful application shutdown.
* Maintain health and readiness checks.
* Log operational failures without exposing sensitive data.

⸻

12. Testing

Tests should cover application behavior and critical business operations.

Recommended Checks

Run only commands that are configured in the root package.json.

npm test
npm run lint
npm run build

Recommended Test Coverage

Area	Testing responsibility
Page rendering	Verify page availability and rendering
Form validation	Validate accepted and rejected input
Authentication	Verify login and logout behavior
Authorization	Verify roles and resource ownership
API responses	Verify HTTP status codes and response formats
Database operations	Verify queries and transactions
Payment verification	Verify signatures and payment status
Document access	Verify access restrictions
Error handling	Verify safe failure responses
Mobile responsiveness	Verify responsive layouts

Test Data Policy

* Use isolated test databases.
* Use synthetic test data.
* Never use production credentials.
* Never run destructive tests against production records.
* Disable real payments during automated testing.
* Mock external integrations where appropriate.
* Clean up temporary test artifacts safely.

⸻

13. Local Development

All commands must be executed from the repository root unless otherwise specified.

13.1 Install Dependencies

npm install

13.2 Configure Environment

Create .env using .env.example as a reference.

Configure:

* PostgreSQL connectivity.
* Authentication secrets.
* Application URLs.
* Required external service credentials.
* Local storage directories.

Never commit the populated .env file.

13.3 Configure PostgreSQL

Ensure that:

* PostgreSQL is installed and available.
* The application database exists.
* Database credentials are configured.
* The application database role has appropriate permissions.
* Required migrations have been applied.

13.4 Start Development Server

npm run dev

13.5 Run Production Build

npm run build

13.6 Start Production Server

npm start

The commands above depend on the scripts defined in the root package.json.

⸻

14. Deployment Checklist

Before deploying the application, verify the following.

Application

* [ ]	Application routes follow Next.js conventions.
* [ ]	Required application files are present.
* [ ]	Required environment variables are configured.
* [ ]	Application dependencies are installed.
* [ ]	Production build succeeds.

Database

* [ ]	PostgreSQL connectivity is verified.
* [ ]	Database migrations are applied.
* [ ]	Database permissions are restricted.
* [ ]	Database backups are configured.
* [ ]	Connection pooling is configured.

Security

* [ ]	Authentication is configured.
* [ ]	Authorization is enforced.
* [ ]	Private files are protected.
* [ ]	API validation is implemented.
* [ ]	Rate limiting is configured.
* [ ]	Payment integrations are verified.
* [ ]	Secrets are not committed.
* [ ]	Internal errors are not exposed.

Quality Assurance

* [ ]	Tests pass.
* [ ]	Lint checks pass.
* [ ]	Security checks pass.
* [ ]	Type checks pass where configured.
* [ ]	No unintended debug endpoints are exposed.

Operations

* [ ]	Deployment health checks are configured.
* [ ]	Monitoring and logging are configured.
* [ ]	Graceful shutdown is supported.
* [ ]	Production environment variables are configured.
* [ ]	External integrations are tested.
* [ ]	Rollback procedures are documented.

⸻

15. Maintenance and Contribution Rules

When modifying the application:

1. Follow the existing repository structure.
2. Preserve working functionality.
3. Avoid unnecessary dependency changes.
4. Use reusable components.
5. Maintain consistent coding standards.
6. Validate server-side requests.
7. Add or update relevant tests.
8. Update affected README files.
9. Update environment documentation when necessary.
10. Run the available repository checks.
11. Review security implications before changing authentication or authorization.
12. Preserve compatibility between database schemas and application queries.
13. Avoid introducing duplicate implementations.
14. Document important architectural decisions.
15. Use controlled database migrations for schema changes.

Change Management

Before replacing or removing an existing application file:

* Review its current contents.
* Identify its imports and dependencies.
* Check its references throughout the repository.
* Review associated routes and components.
* Preserve working functionality.
* Validate affected workflows.

Do not replace existing application files or remove functionality without reviewing their dependencies and purpose.

⸻

16. Documentation References

The following documents describe the intended documentation organization.

Only documentation files that actually exist should be treated as available references.

Documentation	Responsibility
/README.md	Repository overview
/app/README.md	Application architecture
/app/api/README.md	API architecture and endpoints
/app/api/health/README.md	Health monitoring
/app/api/download/README.md	File downloads
/app/api/lead/README.md	Admission enquiries
/app/api/payment/README.md	Payment integration

Update the relevant documentation whenever application architecture, API contracts, environment configuration, or operational behavior changes.

⸻

Application Architecture Principles

MedOrbits application development follows these principles:

Principle	Requirement
Modularity	Keep responsibilities separated
Security	Enforce controls on the server
Maintainability	Prefer readable, reusable implementations
Data integrity	Use controlled database operations
Reliability	Handle errors and external service failures
Performance	Avoid unnecessary processing and queries
Accessibility	Support accessible interfaces
Scalability	Keep components and services independently maintainable
Documentation	Maintain accurate implementation documentation

⸻

MedOrbits Application

A modular, secure, maintainable application architecture for medical education, admissions, consultancy, and career services.

Document: /app/README.md
Version: 3.1.0
Status: Development
Database: PostgreSQL
Framework: Next.js App Router