MedOrbits Application

Directory: /app/
Project: MedOrbits
Framework: Next.js App Router
Runtime: Node.js
Database: PostgreSQL
Architecture: Modular application structure
Status: Development

⸻

1. Overview

The /app/ directory contains the application layer of MedOrbits.

It provides the frontend pages, layouts, server-side route handlers, reusable components, and application-level functionality required to operate the MedOrbits platform.

MedOrbits is designed to support:

* Medical and higher education guidance
* MBBS, BDS, BAMS, BHMS and other course admissions
* Student registration and account management
* Admission enquiry and application management
* Secure document handling
* Payment processing
* College and university information
* Career guidance and job assistance
* Consultancy services
* Administrative operations

2. Directory structure

The following is the intended application structure. It should be reconciled with the actual repository before adding missing directories or files.

app/
│
├── README.md
├── layout.js
├── page.js
├── globals.css
│
├── api/
│   ├── README.md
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

This structure is illustrative. Existing repository architecture takes precedence.

3. Application architecture

The application follows a modular structure.

Frontend layer

Responsible for:

* Page rendering
* Navigation
* Layouts
* Forms
* User interfaces
* Responsive design
* Accessibility

API layer

Located in /app/api/.

Responsible for:

* Request processing
* Input validation
* Authentication integration
* Database operations
* Payment integration
* File access
* Health checks

See /app/api/README.md for API-specific documentation.

Database layer

PostgreSQL provides persistent storage for supported application features.

Database access should use centralized connection management and parameterized queries.

Shared components

Reusable UI components should be maintained separately from individual page implementations.

Examples include:

* Navigation components
* Footer components
* Form controls
* Admission cards
* Course cards
* Authentication interfaces
* Dashboard components

4. Application routing

MedOrbits uses Next.js App Router conventions.

Examples:

File	Purpose
app/page.js	Homepage
app/layout.js	Root application layout
app/about/page.js	About page
app/courses/page.js	Course directory
app/login/page.js	Login interface
app/register/page.js	Registration interface
app/api/health/route.js	Health API endpoint

Use page.js for page routes and route.js for API route handlers.

Do not assume that a directory becomes a working page or endpoint simply because it exists.

5. Authentication and authorization

Authentication should protect user accounts and private application resources.

Expected capabilities include:

* Student registration
* Secure login
* Session management
* Logout
* Password recovery
* Account status management
* Role-based access control

Possible roles include:

* Student
* Counsellor
* Administrator
* Super administrator

Authorization must be enforced on the server. Hiding frontend elements is not an access-control mechanism.

Private resources must also enforce ownership and permission checks.

6. Student and admission services

The application may provide:

* Course discovery
* College and university information
* Admission eligibility guidance
* Enquiry submission
* Application tracking
* Document submission
* Counselling support
* Admission updates
* Fee information

Admission information should be maintained using verified and appropriately dated sources.

Do not represent indicative fees, eligibility, or cutoffs as guaranteed admission outcomes.

7. Payment integration

Payment functionality should be handled through dedicated API endpoints and trusted payment providers.

Expected responsibilities:

* Server-side payment amount calculation
* Payment order creation
* Payment verification
* Provider webhook processing
* Payment status tracking
* Duplicate-event protection
* Payment records

Never trust payment success information submitted directly by the browser.

See /app/api/payment/README.md for implementation-specific details.

8. Document management

Document management may support:

* Admission documents
* Identity and educational records
* Application attachments
* Downloadable brochures
* Supporting certificates

Security requirements:

* Restrict private storage.
* Validate file types and sizes.
* Prevent path traversal.
* Enforce resource ownership.
* Avoid public exposure of private documents.
* Use secure download mechanisms.

See /app/api/download/README.md for download endpoint documentation.

9. Design and user experience

The MedOrbits interface should follow a consistent design system.

Design requirements

* Responsive desktop and mobile layouts
* Accessible navigation and forms
* Consistent typography
* Reusable components
* Clear content hierarchy
* High-contrast text
* Consistent spacing
* Accessible interactive elements
* Optimized image delivery

Visual direction

Use premium, non-white background palettes with suitable text contrast.

Preferred palette directions include:

* Sapphire blue
* Champagne and warm grey
* Burgundy and soft gold
* Sage and muted neutral
* Lavender and blue-grey

Subtle animation may be used where it improves the experience without affecting accessibility or performance.

10. Security requirements

All application functionality must follow secure development practices.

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

Security checks must be implemented and tested rather than assumed from documentation.

11. Performance and reliability

The application should prioritize:

* Server-side rendering where appropriate
* Efficient data fetching
* Reusable components
* Optimized images
* Minimal unnecessary client-side JavaScript
* Database connection reuse
* Request timeouts
* Safe error boundaries
* Appropriate caching
* Production monitoring

Avoid unnecessary database requests and duplicated application logic.

12. Testing

Tests should cover application behavior and critical business operations.

Recommended checks:

npm test
npm run lint
npm run build

Run only commands that are configured in the root package.json.

Testing should cover:

* Page rendering
* Form validation
* Authentication
* Authorization
* API responses
* Database operations
* Payment verification
* Document access
* Error handling
* Mobile responsiveness

Use isolated test data and never run destructive tests against production records.

13. Local development

From the repository root:

Install dependencies

npm install

Configure environment

Create .env using .env.example as a reference.

Configure PostgreSQL and any required external services.

Start development server

npm run dev

Production build

npm run build

Production server

npm start

The commands above depend on the scripts defined in the root package.json.

14. Deployment checklist

* [ ]	Application routes follow Next.js conventions.
* [ ]	Required environment variables are configured.
* [ ]	PostgreSQL connectivity is verified.
* [ ]	Database migrations are applied.
* [ ]	Authentication is configured.
* [ ]	Authorization is enforced.
* [ ]	Private files are protected.
* [ ]	Payment integrations are verified.
* [ ]	API validation is implemented.
* [ ]	Security checks pass.
* [ ]	Tests pass.
* [ ]	Lint checks pass.
* [ ]	Production build succeeds.
* [ ]	Deployment health checks are configured.
* [ ]	Monitoring and logging are configured.

15. Maintenance and contribution rules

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

Do not replace existing application files or remove functionality without reviewing their dependencies and purpose.

16. Documentation references

Documentation	Responsibility
/README.md	Repository overview
/app/README.md	Application architecture
/app/api/README.md	API architecture and endpoints
/app/api/health/README.md	Health monitoring
/app/api/download/README.md	File downloads
/app/api/lead/README.md	Admission enquiries
/app/api/payment/README.md	Payment integration

Only documentation files that actually exist should be treated as available references.

⸻

MedOrbits Application

A modular, secure, maintainable application architecture for medical education, admissions, consultancy, and career services.