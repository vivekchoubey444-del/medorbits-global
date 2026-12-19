#MedOrbits Career Module

**Module**: Career, Recruitment & Employer Services
**Directory**: career/
**Brand**: MedOrbits Global
**Design system**: Royal Purple / Aubergine and Antique Gold
**Runtime**: Browser-based frontend with backend API integration 
**Status**: Frontend module architecture and implementation documentation

⸻

1. Overview

The MedOrbits Career Module provides a unified platform for candidates, job seekers, interns, employers, recruiters, and recruitment-service users.

It brings together:

* Career discovery and employment listings.
* Internship opportunities.
* Candidate registration and career profiles.
* Employer registration and authentication.
* Job posting and management.
* Applicant management and recruitment workflows.
* Career guidance and professional development.
* Resume preparation and resume-building resources.
* Interview preparation.
* Industry-specific career information.
* Location-based career discovery.

The module reuses the existing MedOrbits website architecture, shared assets, navigation, components, and design tokens.

Core objectives

1. Provide a central career discovery hub.
2. Organize jobs and internships by sector and location.
3. Support candidate registration and career-related workflows.
4. Provide employer registration and secure authentication.
5. Support job creation, review, publication, and management.
6. Provide authorized applicant-management interfaces.
7. Integrate approved and verified backend data.
8. Protect candidate, employer, and recruitment information.
9. Maintain consistent responsive design and accessibility.
10. Support future recruitment and career-service integrations.

Implementation principle: A frontend page or form does not establish that its corresponding backend feature is operational. Production functionality requires implemented APIs, authentication, authorization, validation, persistence, and integration testing.

2. Directory Structure

Recommended module structure:

career/
├── README.md
├── index.html
├── jobs.html
├── job-details.html
├── job-categories.html
├── internships.html
├── internship-details.html
├── register.html
├── employer-services.html
├── employer-login.html
├── employer-register.html
├── employer-dashboard.html
├── post-job.html
├── manage-jobs.html
├── applicants.html
├── recruitment.html
├── guidance.html
├── resume-support.html
├── resume-builder.html
├── interview-preparation.html
│
├── locations/
│   ├── README.md
│   ├── index.html
│   ├── bengaluru.html
│   ├── chennai.html
│   ├── delhi.html
│   ├── guwahati.html
│   ├── hyderabad.html
│   ├── kolkata.html
│   ├── mumbai.html
│   ├── pune.html
│   ├── uttar-pradesh.html
│   └── others.html
│
├── resources/
│   ├── README.md
│   ├── index.html
│   ├── faqs.html
│   ├── guides.html
│   ├── interview-questions.html
│   ├── job-fraud-awareness.html
│   ├── resume-templates.html
│   └── salary-guide.html
│
└── sectors/
    ├── README.md
    ├── index.html
    ├── aviation.html
    ├── finance.html
    ├── healthcare.html
    ├── hospitality.html
    ├── it.html
    ├── logistics.html
    ├── manufacturing.html
    └── others.html

This is the intended architecture, not a verified inventory of existing files. Check actual filenames, capitalization, and directory contents before treating it as exhaustive.

3. Main Pages and Responsibilities

File	Responsibility
index.html	Career landing page and navigation
jobs.html	Job discovery, search, and filtering
job-details.html	Job details and application instructions
job-categories.html	Job category directory
internships.html	Internship discovery
internship-details.html	Internship information
register.html	Candidate registration
employer-services.html	Employer and recruitment services
employer-login.html	Employer authentication
employer-register.html	Employer account registration
employer-dashboard.html	Employer dashboard
post-job.html	Job submission
manage-jobs.html	Employer job management
applicants.html	Authorized applicant management
recruitment.html	Recruitment services
guidance.html	Career guidance
resume-support.html	Resume preparation guidance
resume-builder.html	Resume creation interface
interview-preparation.html	Interview preparation resources

Page classification

Public pages

* Career homepage.
* Job listings.
* Job details.
* Job categories.
* Internship listings.
* Internship details.
* Career guidance.
* Resume support.
* Interview preparation.
* Location and sector directories.
* Public career resources.

Authenticated candidate pages

* Candidate profile.
* Saved opportunities, if implemented.
* Application history, if implemented.
* Resume management, if implemented.

Authenticated employer pages

* Employer dashboard.
* Job submission.
* Job management.
* Applicant management.
* Recruitment operations.

Protected pages must enforce authorization through backend APIs. Hiding links or redirecting users in JavaScript is not sufficient security.

4. Locations Directory

Path: career/locations/

The locations section organizes career information geographically.

File	Responsibility
index.html	Location directory
bengaluru.html	Bengaluru career information
chennai.html	Chennai career information
delhi.html	Delhi career information
guwahati.html	Guwahati career information
hyderabad.html	Hyderabad career information
kolkata.html	Kolkata career information
mumbai.html	Mumbai career information
pune.html	Pune career information
uttar-pradesh.html	Uttar Pradesh career information
others.html	Other supported locations

Location pages should share:

* Common page structure.
* Consistent metadata.
* Shared search and filtering components.
* Standardized job-listing cards.
* Location-specific data contracts.
* Appropriate empty and loading states.

Do not invent local vacancies, employers, salary ranges, or hiring-demand statistics.

Location-specific information must originate from approved records or appropriately identified and verified sources.

5. Resources Directory

Path: career/resources/

The resources section provides educational information for candidates and job seekers.

File	Responsibility
index.html	Resource directory
faqs.html	Career FAQs
guides.html	Career and job-search guides
interview-questions.html	Interview preparation
job-fraud-awareness.html	Employment fraud awareness
resume-templates.html	Resume templates
salary-guide.html	Compensation research

Content requirements

* Review content for accuracy.
* Identify outdated recommendations.
* Use reliable sources for factual claims.
* Include publication or review dates where appropriate.
* Distinguish general guidance from professional or legal advice.
* Avoid guaranteeing employment or compensation outcomes.

Salary information must identify relevant location, role, experience level, reporting period, and source.

Job-fraud awareness resources should encourage independent verification of employers, recruiters, payment requests, and application channels.

6. Sectors Directory

Path: career/sectors/

The sectors section organizes career pathways by industry.

File	Responsibility
index.html	Sector directory
aviation.html	Aviation careers
finance.html	Finance careers
healthcare.html	Healthcare careers
hospitality.html	Hospitality careers
it.html	Information technology careers
logistics.html	Logistics careers
manufacturing.html	Manufacturing careers
others.html	Other industries

Sector pages may include:

* Career pathways.
* Common job roles.
* Qualification requirements.
* Skills and competencies.
* Training opportunities.
* Professional development.
* Relevant job and internship listings.
* Related career resources.

Industry-specific licensing, recognition, eligibility, and qualification requirements must be verified before publication.

7. Design System and Shared Layout

The Career Module must use the existing MedOrbits design architecture.

7.1 Brand direction

Design element	Specification
Primary palette	Royal Purple
Secondary palette	Aubergine
Accent palette	Antique Gold
Typography	Existing MedOrbits typography
Backgrounds	Premium tinted backgrounds
Cards	Consistent shared card system
Buttons	Shared MedOrbits button styles
Forms	Shared accessible form components
Navigation	Existing global navigation

Suggested design tokens, subject to the existing global design system:

:root {
  —career-purple-900: #32164F;
  —career-purple-800: #452064;
  —career-purple-700: #593078;
  —career-aubergine: #28142F;
  —career-gold-500: #C6A15B;
  —career-gold-400: #D6B779;
  —career-gold-300: #E4CE9D;
  —career-cream: #F5EBDD;
  —career-sand: #E9DDCD;
  —career-text-primary: #291D32;
  —career-text-secondary: #65566B;
}

These are proposed module tokens. Integrate them with existing global variables rather than introducing conflicting duplicate definitions.

Do not use pure-white or transparent backgrounds as the default section treatment. Maintain strong contrast and a premium visual hierarchy.

7.2 Shared website elements

Reuse the existing implementations of:

* Opening animation.
* Announcement strip.
* Brand logo.
* Primary navigation.
* Header and footer.
* Typography and spacing.
* Responsive layout utilities.
* Shared JavaScript utilities.
* Search components.
* Accessible form controls.
* Notification and feedback components.

Do not independently recreate shared functionality when an established component already exists.

7.3 Page-specific styling

Page-specific styles must:

* Respect global design tokens.
* Avoid unintended global selectors.
* Remain responsive.
* Prevent horizontal overflow.
* Preserve text readability.
* Support visible focus states.
* Avoid conflicting with shared JavaScript.
* Support reduced-motion preferences.

8. Shared Asset Paths

The Career Module reuses shared MedOrbits assets.

Asset	Public path
Brand logo	/assets/images/logo/medorbits-logo.png
Homepage hero	/assets/images/hero/hero-home.jpg
Education background	/assets/images/backgrounds/education-global.jpg
Image placeholder	/assets/images/placeholders/image-placeholder.svg
Global stylesheet	/assets/css/style.css
Constants	/assets/js/constants.js
Configuration	/assets/js/config.js
Utilities	/assets/js/utils.js
Navigation	/assets/js/navigation.js
Search	/assets/js/search.js
Animations	/assets/js/animations.js
Main application	/assets/js/app.js

These are public URLs, not filesystem paths.

They assume deployment at the domain root. If the website uses a subdirectory or configured application base path, asset and routing resolution must be updated consistently.

Verify that every referenced asset exists. Provide approved fallbacks for optional imagery.

9. Routing and Internal Links

The intended public module root is:

/career/

Examples:

/career/
/career/jobs.html
/career/job-details.html
/career/internships.html
/career/locations/
/career/resources/
/career/sectors/

Use a consistent URL strategy:

* Root-relative paths for domain-root deployment.
* Configured base paths for subdirectory deployments.
* Explicit routing rules where extensionless routes are introduced.
* Valid internal links from nested pages.

Do not assume that creating an HTML file automatically configures a server route.

Backend authorization and frontend routing are separate concerns.

10. Frontend and Backend Integration

Production functionality requires documented API contracts and server-side implementation.

10.1 Proposed API architecture

The following are proposed endpoint contracts, not confirmation that the endpoints currently exist.

Method	Endpoint	Responsibility
POST	/api/career/register	Candidate registration
GET	/api/career/jobs	Public job listing
GET	/api/career/jobs/:jobId	Public job details
GET	/api/career/internships	Internship listing
GET	/api/career/internships/:internshipId	Internship details
POST	/api/employer/register	Employer registration
POST	/api/employer/login	Employer authentication
GET	/api/employer/jobs	Employer-owned job listings
POST	/api/employer/jobs	Create job listing
PATCH	/api/employer/jobs/:jobId	Update owned job listing
DELETE	/api/employer/jobs/:jobId	Withdraw or remove an authorized listing
GET	/api/employer/jobs/:jobId/applicants	Authorized applicant listing
POST	/api/career/resumes	Create or save a resume, if supported
GET	/api/career/resumes/:resumeId	Retrieve an authorized resume
DELETE	/api/career/resumes/:resumeId	Delete an authorized resume

The final API contract must define:

* HTTP method.
* Request schema.
* Response schema.
* Authentication requirements.
* Authorization requirements.
* Validation rules.
* Error codes.
* Rate limits.
* Pagination.
* Data-retention requirements.
* Audit requirements.

10.2 Candidate registration

Requirements:

* Server-side validation.
* Duplicate-account handling.
* Secure password hashing.
* Appropriate privacy notices.
* Consent collection where required.
* Abuse prevention.
* Clear success and failure responses.
* Controlled account verification.

Collect only information required for the stated purpose.

10.3 Employer authentication and registration

Requirements:

* Secure password hashing.
* Session lifecycle management.
* Secure cookies or approved token handling.
* Rate limiting.
* Account verification and approval where applicable.
* Account recovery controls.
* Employer ownership validation.
* Security-related audit events.

Never store plaintext passwords or expose authentication secrets to browser code.

10.4 Job submission and management

The backend must verify employer permissions before accepting or modifying listings.

A production workflow should define:

1. Job creation.
2. Input validation.
3. Employer ownership checks.
4. Draft and submission states.
5. Administrative review where required.
6. Publication approval.
7. Expiry and withdrawal.
8. Listing history.
9. Audit events.
10. External application URL validation.

Suggested lifecycle:

draft
  |
submitted
  |
under_review
  |
  +-— approved -— published
  |
  +-— rejected
  |
published
  |
  +-— paused
  |
  +-— closed
  |
  +-— expired

The backend must enforce permitted transitions.

A submitted listing must not automatically become public unless the approved publication policy explicitly permits it.

10.5 Applicant management

Applicant information must be accessible only to authorized users.

The backend must enforce:

* Employer ownership.
* Job-level access restrictions.
* Applicant privacy.
* Authorized viewing and updating.
* Controlled export and deletion.
* Secure document access.
* Audit history for sensitive operations.

Hiding applicant data in the frontend does not provide access control.

10.6 Resume builder and resume support

Separate the following capabilities:

1. Public resume guidance.
2. Resume templates.
3. User-entered personal information.
4. Generated resume documents.
5. Saved resumes and backend records.

Personal information must not be persisted or transmitted without an appropriate purpose, disclosure, and security controls.

For resume uploads or downloads, implement:

* File-type validation.
* File-size restrictions.
* Malware scanning.
* Private storage.
* Authorized downloads.
* Retention and deletion policies.

11. Listings and Data Sources

Job, internship, employer, and applicant data must originate from approved backend records or explicitly approved external datasets.

Never publish illustrative records as real vacancies or verified employers.

Recommended listing fields

Field	Purpose
publicId	Stable public identifier
title	Job or internship title
employerName	Approved employer display name
location	Opportunity location
employmentType	Employment category
description	Opportunity details
publishedAt	Publication timestamp
expiresAt	Expiry timestamp
applicationUrl	Approved application destination
status	Publication status
verificationStatus	Verification state

The exact data contract must follow the actual backend model.

Publication rules

* Display only approved public listings.
* Distinguish verified employers from unverified submissions.
* Exclude expired and withdrawn listings from active results.
* Do not expose applicant records through public APIs.
* Validate external application destinations.
* Preserve source and verification metadata.

For datasets under assets/data/, follow the canonical rules in assets/data/README.md.

12. Accessibility and Responsive Design

All pages must support mobile, tablet, and desktop.

Requirements:

* Semantic HTML.
* Correct heading hierarchy.
* Accessible form labels.
* Keyboard-operable controls.
* Visible focus indicators.
* Appropriate text contrast.
* Accessible validation messages.
* Responsive tables.
* Meaningful image alternatives.
* Reduced-motion support.
* Screen-reader-friendly status messages.

Test long job titles, employer names, validation errors, empty states, and large listing collections.

Avoid horizontal overflow and unintended word breaking.

13. Security and Privacy

Production deployment requires:

1. HTTPS.
2. Server-side input validation.
3. Server-side authorization.
4. Appropriate CSRF protection for cookie-based authentication.
5. Secure session cookies.
6. Rate limiting.
7. Protected server-side secrets.
8. Private applicant document storage.
9. Output escaping for untrusted content.
10. Safe external redirects and application URLs.
11. Appropriate audit logging.
12. Data-retention and deletion policies.
13. Privacy notices and applicable consent mechanisms.
14. Authentication and authorization integration tests.
15. Employer and applicant data-isolation tests.

Frontend validation is a usability feature, not a security boundary.

14. Testing and Release Checklist

Structure and assets

* [ ]	All documented HTML files exist.
* [ ]	Locations, resources, and sectors directories are present.
* [ ]	Shared stylesheets and scripts resolve.
* [ ]	Logo and image assets resolve.
* [ ]	Internal links use valid deployment paths.

User interface

* [ ]	Shared header and footer are consistent.
* [ ]	Royal Purple, Aubergine, and Antique Gold styling is maintained.
* [ ]	Responsive layouts work.
* [ ]	Forms provide accessible validation.
* [ ]	Loading, empty, success, and failure states work.
* [ ]	Reduced-motion preferences are respected.

Backend

* [ ]	API contracts are documented.
* [ ]	Candidate registration is tested.
* [ ]	Employer authentication is tested.
* [ ]	Employer ownership is enforced.
* [ ]	Job publication is authorized.
* [ ]	Applicant records are protected.
* [ ]	Document access is controlled.
* [ ]	Rate limiting and audit requirements are implemented.

Release

* [ ]	No placeholder vacancies appear as verified listings.
* [ ]	Data sources are reviewed.
* [ ]	Accessibility checks pass.
* [ ]	Security checks pass.
* [ ]	Integration tests pass.
* [ ]	Deployment paths are verified.
* [ ]	Documentation reflects the actual implementation.

15. Maintenance Guidelines

When adding or modifying a page:

1. Update this README and the relevant subdirectory README.
2. Reuse shared components and design tokens.
3. Verify all asset paths and internal links.
4. Document new API contracts.
5. Add or update integration tests.
6. Review accessibility and security.
7. Verify responsive layouts.
8. Confirm listing data accuracy.
9. Update deployment documentation when routing changes.

16. Implementation Status

This document describes the intended Career Module architecture and integration requirements.

It does not certify that every page, endpoint, dashboard, listing, or workflow is implemented or operational.

Before production release, verify the corresponding frontend files, backend routes, database models, authentication, authorization, validation, persistence, and automated tests.

Career information is provided for informational purposes. Job listings and recruitment services do not guarantee employment, interviews, compensation, or recruitment outcomes.

⸻

Ownership: MedOrbits Engineering
Module root: career/
Public route: /career/
Design system: Royal Purple / Aubergine and Antique Gold
Runtime: Browser frontend with backend API integration
Maintenance policy: Keep documentation, pages, routes, assets, APIs, and deployed functionality synchronized.