MedOrbits — Source Directory Documentation

Directory: /src/
Project: MedOrbits
Runtime: Node.js >= 22
Module System: ES Modules (ESM)
Backend Framework: Express 5

⸻

1. Purpose

The /src/ directory contains the application source code and server-side application modules for MedOrbits.

It provides the foundation for:

* Medical education and admission services.
* College, university, and course information.
* Student applications and application tracking.
* Official document management.
* Career guidance and recruitment services.
* Authentication and user management.
* API integration and application workflows.
* Customer support and notifications.

The source directory follows a modular architecture designed to separate application initialization, HTTP server management, business logic, configuration, and reusable frontend resources.

Architecture principle: The actual repository implementation is the source of truth. Recommended directories in this document are architectural guidance, not confirmation that those directories or files already exist.

2. Current Source Entry Points

The following files define the current source-level architecture.

File	Responsibility
index.js	Exposes service metadata and runtime information.
exports.js	Central public API export point.
app.js	Configures the Express application, middleware, health endpoints, and error handling.
server.js	Initializes the HTTP server, PostgreSQL connection pool, startup, and graceful shutdown.
.gitignore	Excludes local and generated files within /src/.
.eslintrc.json	Legacy ESLint configuration, if retained.

The root repository eslint.config.js is the preferred ESLint configuration when using ESLint flat config.

Application architecture

The application and server have separate responsibilities:

app.js

* Creates and configures the Express application.
* Applies security and CORS middleware.
* Configures request parsing.
* Provides liveness and readiness endpoints.
* Mounts application routes.
* Handles 404 responses and application errors.

server.js

* Loads environment configuration.
* Initializes the PostgreSQL connection pool.
* Registers database readiness checks.
* Starts the HTTP listener.
* Handles shutdown signals.
* Closes HTTP and database resources gracefully.

Do not create a second Express application in server.js.

3. Recommended Directory Organization

The following structure is the intended modular organization. Create directories and files only when required by an implemented feature.

src/
├── README.md
├── index.js
├── exports.js
├── app.js
├── server.js
├── .gitignore
│
├── config/
│   ├── env.js
│   ├── logger.js
│   ├── cors.js
│   ├── security.js
│   └── README.md
│
├── routes/
│   ├── auth.routes.js
│   ├── user.routes.js
│   ├── application.routes.js
│   ├── document.routes.js
│   ├── admissions.routes.js
│   └── README.md
│
├── controllers/
│   └── README.md
│
├── services/
│   └── README.md
│
├── models/
│   └── README.md
│
├── middleware/
│   └── README.md
│
├── database/
│   └── README.md
│
├── js/
│   ├── README.md
│   ├── main.js
│   ├── bootstrap.js
│   ├── config/
│   ├── utils/
│   ├── services/
│   ├── security/
│   ├── components/
│   ├── modules/
│   ├── pages/
│   ├── state/
│   ├── accessibility/
│   └── analytics/
│
├── css/
│   ├── README.md
│   ├── tokens.css
│   ├── base.css
│   ├── layout.css
│   ├── utilities.css
│   ├── components/
│   └── pages/
│
├── assets/
│   ├── images/
│   ├── icons/
│   ├── fonts/
│   └── media/
│
├── data/
│   ├── README.md
│   ├── courses.json
│   ├── colleges.json
│   ├── universities.json
│   ├── scholarships.json
│   ├── fees.json
│   ├── entrance-exams.json
│   ├── documents.json
│   ├── career-options.json
│   ├── jobs.json
│   ├── faqs.json
│   ├── services.json
│   └── notifications.json
│
└── templates/
    ├── components/
    ├── emails/
    └── documents/

Important: This is a reference structure, not a mandatory migration. Preserve existing repository paths and filenames. Do not duplicate resources that already exist elsewhere in the repository.

4. Architectural Boundaries

Layer	Responsibility
Application	Express application configuration and middleware.
Server	HTTP lifecycle, database initialization, startup, and shutdown.
Configuration	Validated environment and application settings.
Routes	HTTP endpoint definitions and router registration.
Controllers	Request handling and response coordination.
Services	Business logic and external integrations.
Models	Data access and domain representations.
Middleware	Authentication, authorization, validation, and request processing.
Database	Connection management, migrations, and database utilities.
JavaScript	Browser-side interactions and application workflows.
CSS	Design tokens, responsive layouts, and component styling.
Assets	Public images, icons, fonts, and media.
Data	Public structured content.
Templates	Reusable interface, email, and document templates.

Server-side authorization, database access, private configuration, and authoritative validation must remain on the backend.

5. JavaScript Modules

Recommended location: /src/js/

The JavaScript layer supports client-side application initialization, reusable components, API communication, and feature-specific interactions.

Responsibilities include:

* Authentication and account interactions.
* Medical education and admission workflows.
* Application creation and status tracking.
* Document listing and upload interfaces.
* Career and recruitment interactions.
* Search, filtering, and pagination.
* Support and notification interfaces.
* Accessible loading, success, and error states.

Use ES modules with explicit imports and exports.

Shared utilities

Recommended location: /src/js/utils/

This directory may contain:

* Constants.
* Formatters.
* Validators.
* Reusable helpers.

Use constants.js for new files. If an existing file is named contants.js, verify its imports before renaming it.

API services

Recommended location: /src/js/services/

Centralize backend communication and domain-specific API operations.

Suggested modules:

* api.services.js
* auth.services.js
* application.services.js
* document.services.js

A frontend service must not be treated as proof that its corresponding backend endpoint exists.

Security utilities

Recommended location: /src/js/security/

Client-side validation and safe-error helpers improve usability. They do not replace backend authorization, validation, or security controls.

6. CSS and Design System

Recommended location: /src/css/

Organize styles into reusable layers:

* Design tokens: Colors, typography, spacing, radii, shadows, and animation timing.
* Base styles: Resets, typography, body styles, and accessibility defaults.
* Layout styles: Containers, grids, navigation, and responsive structures.
* Component styles: Buttons, cards, forms, dialogs, and notifications.
* Page styles: Page-specific styling.
* Utilities: Reusable layout and display helpers.

MedOrbits visual standards

* Preserve the established premium midnight-sapphire visual identity.
* Use the approved design tokens consistently.
* Maintain strong text-to-background contrast.
* Avoid pure-white or transparent sections where the established design system requires tinted or dark surfaces.
* Support mobile, tablet, and desktop screens.
* Respect prefers-reduced-motion.
* Provide visible keyboard focus indicators.
* Prevent horizontal overflow and unintended text clipping.
* Avoid duplicated design-token definitions.

7. Static Assets

Recommended location: /src/assets/

Organize assets into:

* images/
* icons/
* fonts/
* media/

Requirements:

* Use descriptive and consistent filenames.
* Prefer optimized formats such as WebP and AVIF where appropriate.
* Include alternative text for meaningful images.
* Use empty alternative text for decorative images.
* Avoid embedding large media files in JavaScript.
* Verify asset paths and filename casing.
* Use appropriately licensed assets.
* Never store private student documents, identity records, or server secrets in publicly served asset directories.

If assets already exist in /assets/ or another repository location, preserve their location and document the actual path.

8. Structured Data

Recommended location: /src/data/

Public structured data may support:

* Courses and educational programs.
* Colleges and universities.
* Scholarships.
* Fee information.
* Entrance examinations.
* Document checklists.
* Career options and jobs.
* FAQs and notifications.
* Public consultancy services.

Example JSON record

{
  “id”: “course-example-001”,
  “title”: “Bachelor of Medicine and Bachelor of Surgery”,
  “shortName”: “MBBS”,
  “category”: “medical”,
  “status”: “draft”
}

This is an illustrative record, not an authoritative course listing.

Data requirements

* Maintain valid JSON syntax.
* Use consistent identifiers and property names.
* Document required and optional fields.
* Prevent duplicate identifiers.
* Validate records before publication.
* Maintain source and verification metadata for changing information.
* Verify admission requirements, deadlines, eligibility, and fees against authoritative sources.

Never put credentials, private student records, payment information, or confidential documents in browser-accessible JSON files.

9. Templates

Recommended location: /src/templates/

Reusable templates may support:

* Shared interface components.
* Transactional emails.
* Application confirmations.
* Document layouts.
* Notifications.
* Printable summaries.

Requirements:

* Escape untrusted values.
* Verify generated links and recipient information.
* Avoid exposing confidential application information.
* Generate user-specific values through trusted application logic.

10. Frontend–Backend Integration

Keep frontend modules synchronized with the implemented backend.

Before integrating a feature, verify:

1. The backend route exists.
2. The HTTP method and URL are correct.
3. Request and response payloads match the defined schemas.
4. Authentication and authorization requirements are documented.
5. Error codes and response formats are consistent.
6. Upload limits and accepted file types match server configuration.
7. API documentation reflects the implemented endpoint.
8. Integration tests cover successful and unsuccessful requests.

Where maintained, the API contract should be documented in /api/openapi.yaml.

Do not invent endpoint paths or assume that an undocumented endpoint is implemented.

11. Security Standards

All source code must follow these requirements:

* Never expose server secrets in browser-delivered files.
* Never rely on client-side role checks for authorization.
* Validate and authorize requests on the backend.
* Use secure authentication and session-management practices.
* Protect cookie-authenticated state-changing requests against CSRF where applicable.
* Avoid unsafe HTML injection.
* Validate uploaded file contents on the server.
* Restrict access to private application and identity documents.
* Apply rate limits to sensitive operations.
* Avoid logging passwords, tokens, payment information, or private document contents.
* Use HTTPS in production.
* Apply appropriate privacy and data-retention policies.

Security controls must remain effective even when the frontend is bypassed.

12. Accessibility and Responsive Design

Interactive features should support:

* Keyboard navigation.
* Visible focus states.
* Semantic HTML.
* Accessible form labels.
* Screen-reader announcements for meaningful updates.
* Appropriate focus management in dialogs.
* Sufficient text and interface contrast.
* Reduced-motion preferences.
* Responsive layouts across supported viewport sizes.

Do not rely on color alone to communicate errors, selections, or status.

13. Performance and Maintainability

* Load only the scripts required by each page.
* Avoid duplicate event listeners.
* Minimize unnecessary DOM updates.
* Use pagination for large result sets.
* Debounce expensive search operations.
* Cancel obsolete network requests where practical.
* Optimize images and font loading.
* Avoid unnecessary render-blocking scripts.
* Use caching only when compatible with data freshness and privacy requirements.
* Keep functions focused and module interfaces explicit.
* Remove obsolete code only after checking its dependencies.

14. Testing Strategy

Functional testing

Test:

* Navigation and page initialization.
* Form validation and submission.
* Search and pagination.
* Authentication workflows.
* Application creation and status tracking.
* Document upload and download.
* Support and notification interactions.

Integration testing

Test:

* Frontend service and backend route compatibility.
* Request and response schema compliance.
* Session handling and authorization.
* Error handling and timeout behavior.
* File upload and download behavior.

Quality and security checks

Run appropriate checks for:

* JavaScript syntax and module imports.
* JSON validity.
* CSS and responsive layouts.
* Accessibility.
* Dependency vulnerabilities.
* Authorization and document access.
* Production asset paths.

Report tests as passing only after they have actually been executed.

15. Deployment Checklist

Before releasing a version:

* [ ]	Required source files exist at their expected paths.
* [ ]	JavaScript imports and exports resolve.
* [ ]	JSON data files parse correctly.
* [ ]	CSS and assets load successfully.
* [ ]	API paths match the deployed backend.
* [ ]	No secrets are included in public bundles.
* [ ]	Authentication and authorization are verified.
* [ ]	Sensitive document access is restricted.
* [ ]	Mobile and desktop layouts are checked.
* [ ]	Accessibility and reduced-motion behavior are checked.
* [ ]	Production errors do not expose internal implementation details.
* [ ]	Relevant unit and integration tests have been executed.
* [ ]	Documentation reflects the implemented architecture.

16. Documentation Maintenance

Keep documentation close to the code it describes.

Documentation	Purpose
/src/README.md	Source architecture and shared development standards.
/src/js/README.md	JavaScript modules and client-side conventions.
/src/js/utils/README.md	Constants, formatting, and validation utilities.
/src/js/services/README.md	API services and domain workflows.
/src/data/README.md	Structured data formats and verification requirements.
/api/README.md	Backend architecture and API integration.
/api/openapi.yaml	API contract, where maintained.

Update documentation whenever module responsibilities, public interfaces, data schemas, or integration contracts change.

17. Final Architecture Principle

The /src/ directory must provide a consistent, modular, secure, accessible, and maintainable foundation for MedOrbits.

The actual repository structure, implemented modules, backend routes, data schemas, and deployment configuration remain the authoritative source of truth.

This document defines development standards and intended architecture. It does not imply that every recommended directory, module, API endpoint, or feature already exists.