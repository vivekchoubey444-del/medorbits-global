MedOrbits Global — Web Application

Version: 3.2.2
Directory: /mobile/www
Platform: Web · Progressive Web App (PWA) · Capacitor
Status: Development

⸻

1. Overview

MedOrbits Global is a medical education, admissions, student services and career guidance platform.

The web application provides a responsive interface for students, parents, educational institutions and other platform users.

Core areas

* Medical and allied-health course information
* College and university discovery
* Admission guidance and application support
* Scholarships and student services
* Career guidance and job assistance
* Recruitment services
* Help centre and contact support

2. Technology Stack

Component	Technology
Frontend	HTML5, CSS3, JavaScript
Module system	ES Modules
Build tool	Vite
Package manager	npm
PWA	Web App Manifest
Native integration	Capacitor 7
Mobile support	Responsive design
Version	3.2.2

3. Directory Structure

www/
├── index.html
├── 404.html
├── offline.html
├── manifest.json
├── robots.txt
├── sitemap.xml
├── package.json
├── package-lock.json
│
├── assets/
│   ├── css/
│   ├── js/
│   ├── images/
│   │   ├── icons/
│   │   └── illustrations/
│   ├── fonts/
│   └── media/
│
├── pages/
│   ├── about.html
│   ├── courses.html
│   ├── contact.html
│   ├── help-centre.html
│   ├── career-guidance.html
│   └── request-guidance.html
│
├── data/
│   ├── courses.json
│   ├── colleges.json
│   ├── universities.json
│   ├── scholarships.json
│   └── faqs.json
│
└── dist/
    └── Generated production build

This is the recommended structure. Create only the directories and files required by the implementation.

4. Installation

Requirements:

* Node.js 22.19.0 or compatible supported version
* npm 10.9.0 or later

From this directory:

cd mobile/www
npm install

5. Development Commands

Command	Purpose
npm run dev	Start development server
npm run build	Generate production build
npm run preview	Preview production build
npm run check	Run validation checks
npm run check:html	Validate HTML files
npm run check:json	Validate JSON configuration
npm run clean	Remove generated build

Start development:

npm run dev

Build for production:

npm run build

Preview the production build:

npm run preview

6. Design System

The website uses a forest-green and champagne-gold visual identity.

Primary palette

Token	Colour
Forest Green	#162D25
Deep Green	#203B30
Secondary Green	#315344
Champagne Gold	#D6B779
Light Gold	#E4CB91
Cream	#FBF5E9
Warm Cream	#F5EBD8
Sand	#E8DDC9

Design requirements

* Responsive desktop, tablet and mobile layouts.
* Consistent typography, spacing and component styling.
* Strong contrast and accessible focus states.
* No pure-white or transparent content sections.
* Premium, subtle backgrounds.
* Reduced-motion support.
* Consistent navigation and footer components.

7. Progressive Web App

The PWA manifest is located at:

/manifest.json

It defines:

* Application name and short name
* Application icons
* Theme and background colours
* Display mode
* Start URL and application scope
* Application shortcuts

The homepage should reference the manifest:

<link rel=“manifest” href=“/manifest.json”>

Ensure all referenced icon files exist before deployment.

A service worker must be implemented and registered separately before offline caching is available. The offline.html page alone does not provide offline functionality.

8. SEO Configuration

SEO-related files:

/robots.txt
/sitemap.xml
/404.html

Requirements:

* Page-specific titles and descriptions.
* Canonical URLs for indexable pages.
* Appropriate Open Graph metadata.
* Structured data where applicable.
* Accurate sitemap URLs.
* Correct HTTP 404 response for the error page.
* No indexing of private or administrative pages.

robots.txt is a crawler instruction file, not an access-control mechanism.

9. Application Data

Public frontend data may be stored in JSON files.

Examples:

/data/courses.json
/data/colleges.json
/data/universities.json
/data/scholarships.json
/data/faqs.json

Data management requirements:

* Validate JSON before deployment.
* Keep data structures consistent.
* Avoid duplicating records.
* Include source and last-updated metadata where appropriate.
* Do not store passwords, tokens, private student records or confidential documents in public frontend files.

10. Backend Integration

The frontend may communicate with the MedOrbits backend through configured API services.

Implementation requirements:

* Use a central API configuration.
* Keep environment-specific URLs outside source code where practical.
* Handle network failures and invalid responses.
* Validate user input on both frontend and backend.
* Enforce authentication and authorization server-side.
* Never embed private API keys or server credentials in browser code.

No production API endpoint is assumed by this README. Confirm the actual backend routes before integration.

11. Capacitor Integration

The web application can be packaged for native mobile deployment using Capacitor.

If the Capacitor configuration is located in /mobile/ios/ and Vite builds to /mobile/www/dist, configure:

const config = {
  appId: ‘com.medorbits.app’,
  appName: ‘MedOrbits Global’,
  webDir: ‘../www/dist’
};
export default config;

Synchronize the native project after building:

npm run build
cd ../ios
npx cap sync ios

The configured webDir must point to the actual generated production directory.

12. Accessibility

Follow these standards:

* Semantic HTML elements.
* Descriptive labels for form controls.
* Keyboard-accessible navigation.
* Visible focus indicators.
* Alternative text for meaningful images.
* Appropriate ARIA attributes.
* Sufficient text and interface contrast.
* Reduced-motion support.

13. Security Requirements

* Use HTTPS in production.
* Never expose private credentials in frontend files.
* Validate all submitted data on the server.
* Apply appropriate Content Security Policy headers.
* Prevent unsafe HTML injection.
* Restrict file uploads by type, size and content.
* Protect private routes with backend authorization.
* Avoid storing authentication tokens in local storage.
* Do not cache authenticated responses or private documents in public service-worker caches.

14. Production Deployment

Before deployment:

1. Install dependencies using the lockfile.
2. Run HTML and JSON validation.
3. Review environment configuration.
4. Build the production frontend.
5. Verify all internal links and assets.
6. Verify PWA manifest and icon paths.
7. Confirm sitemap and robots configuration.
8. Test the 404 and offline fallback behavior.
9. Verify HTTPS and security headers.
10. Test mobile and desktop layouts.

Production build:

npm ci
npm run check
npm run build

Deploy the generated dist/ directory using the configured hosting provider.

15. Maintenance

For every release:

* Update the package version.
* Review dependency vulnerabilities.
* Validate HTML, CSS, JavaScript and JSON.
* Check broken links and missing assets.
* Review SEO metadata.
* Verify accessibility.
* Test native Capacitor synchronization.
* Update release documentation.

16. Project Information

Project: MedOrbits Global
Version: 3.2.2
Frontend directory: /mobile/www
Native iOS directory: /mobile/ios
Production domain: https://medorbits.in

⸻

MedOrbits Global — Medical Education, Admissions, Student Services and Career Guidance.