#MedOrbits Career Module — Career Locations

**Directory**: /career/locations/
**Platform**: MedOrbits Global
**Module**: Career Development & Employment Opportunities
**Status**: Documentation and implementation specification

⸻

1. Overview

The Career Locations section helps candidates discover employment opportunities, internships, recruitment information, and career resources based on geographic location.

It provides location-oriented career information for candidates exploring opportunities across Indian cities, states, and selected international markets.

The section is designed to connect location-based career discovery with MedOrbits services, including:

* Job opportunities.
* Internship opportunities.
* Industry and sector information.
* Employer discovery.
* Career guidance.
* Resume and application support.
* Recruitment assistance.

2. Objectives

* Organize career information by geographic location.
* Help candidates explore employment markets.
* Provide location-specific career guidance.
* Connect candidates with relevant job and internship listings.
* Explain regional employment considerations.
* Support employers seeking candidates in different locations.
* Improve geographic discovery and navigation.

3. Recommended Directory Structure

locations/
├── README.md
├── index.html
├── bengaluru/
│   └── index.html
├── chennai/
│   └── index.html
├── delhi/
│   └── index.html
├── guwahati/
│   └── index.html
├── hyderabad/
│   └── index.html
├── kolkata/
│   └── index.html
├── mumbai/
│   └── index.html
├── pune/
│   └── index.html
├── uttar-pradesh/
│   └── index.html
├── others/
│   └── index.html
├── resources/
│   ├── README.md
│   ├── locations.json
│   ├── states.json
│   ├── cities.json
│   └── location-guidelines.json
├── assets/
│   ├── css/
│   │   └── career-locations.css
│   └── js/
│       ├── career-locations.js
│       ├── location-search.js
│       └── location-filters.js
└── tests/
    └── README.md

This is the recommended structure, not a confirmation that these files already exist.

4. Main Location Directory

The main index.html page should provide a searchable overview of supported career locations.

Recommended features

* Search by city or state.
* Browse locations alphabetically.
* Filter by industry or employment type.
* Display available career resources.
* Link to individual location pages.
* Show relevant job and internship listings when verified data is available.

Location categories

Category	Examples
Major employment centres	Bengaluru, Mumbai, Delhi
Technology and IT centres	Hyderabad, Pune, Chennai
Eastern and northeastern India	Kolkata, Guwahati
State-level discovery	Uttar Pradesh
Additional locations	Other supported cities and regions

5. Location Page Requirements

Each location page should provide a consistent structure.

5.1 Location overview

Include:

* City or region name.
* State and country.
* Short geographic introduction.
* Relevant employment sectors.
* Career discovery links.

5.2 Employment opportunities

Display verified information about:

* Full-time jobs.
* Part-time jobs.
* Internships.
* Entry-level positions.
* Experienced professional roles.
* Sector-specific opportunities.

Do not display fabricated vacancies, employers, salary figures, or hiring statistics.

5.3 Industry information

Where reliable information is available, describe relevant industries and employment sectors.

Examples include:

* Information technology.
* Healthcare.
* Finance and banking.
* Education.
* Hospitality.
* Aviation.
* Logistics.
* Manufacturing.
* Retail and customer service.

Industry relevance should be established for each location rather than copied indiscriminately across all pages.

5.4 Career guidance

Provide location-related guidance on:

* Job search preparation.
* Resume customization.
* Interview preparation.
* Relocation considerations.
* Workplace expectations.
* Professional qualification requirements.

5.5 Employer services

Connect employers with relevant MedOrbits services:

* Recruitment assistance.
* Candidate sourcing.
* Job posting.
* Applicant management.
* Internship recruitment.
* Employer registration.

6. Location-Specific Pages

Recommended initial pages:

Directory	Location
bengaluru/	Bengaluru, Karnataka
chennai/	Chennai, Tamil Nadu
delhi/	Delhi
guwahati/	Guwahati, Assam
hyderabad/	Hyderabad, Telangana
kolkata/	Kolkata, West Bengal
mumbai/	Mumbai, Maharashtra
pune/	Pune, Maharashtra
uttar-pradesh/	Uttar Pradesh
others/	Other supported locations

Additional city pages can be introduced as verified content and opportunities become available.

7. Data Management

Use structured JSON resources for reusable location information.

Recommended resources

File	Responsibility
locations.json	Location directory and geographic metadata.
states.json	State and union territory information.
cities.json	Supported city records.
location-guidelines.json	Location-specific career guidance.

Suggested location record

{
  “id”: “LOC-IN-AS-GHY”,
  “name”: “Guwahati”,
  “slug”: “guwahati”,
  “type”: “city”,
  “state”: “Assam”,
  “country”: “India”,
  “countryCode”: “IN”,
  “stateCode”: “AS”,
  “isActive”: true,
  “contentStatus”: “draft”
}

This is an illustrative record, not a verified production database entry.

Data quality rules

* Use consistent location identifiers.
* Use lowercase URL-friendly slugs.
* Avoid duplicate city records.
* Maintain accurate state and country relationships.
* Validate JSON before publication.
* Separate draft content from published content.
* Do not invent employment statistics or vacancy counts.

8. Search and Filtering

The location discovery interface may support:

* City search.
* State and region filtering.
* Country filtering.
* Industry filtering.
* Employment-type filtering.
* Internship and full-time job filters.

Search results should link to the corresponding location page or verified job listing.

9. Design System

Follow the MedOrbits Career Module visual identity.

Primary palette: Royal Purple, Aubergine and Antique Gold.

:root {
  —career-purple-900: #32164F;
  —career-purple-800: #452064;
  —career-purple-700: #593078;
  —career-aubergine: #28142F;
  —career-gold-500: #C6A15B;
  —career-gold-400: #D6B779;
  —career-gold-300: #E4CE9D;
  —career-cream: #F7F1E8;
  —career-sand: #EDE2D2;
  —career-text: #30283A;
  —career-muted: #746B79;
}

UI requirements

* Premium tinted backgrounds.
* Clear location cards and navigation.
* Responsive grid layouts.
* Search and filter controls.
* Readable typography.
* Accessible colour contrast.
* Consistent spacing and card styles.
* No horizontal overflow.
* No broken word wrapping.
* Visible focus indicators.

Avoid pure-white page sections and transparent sections without a defined background.

10. Shared MedOrbits Assets

Reuse existing global assets where appropriate:

/assets/images/logo/medorbits-logo.png
/assets/images/hero/hero-home.jpg
/assets/images/backgrounds/education-global.jpg
/assets/images/placeholders/image-placeholder.svg
/assets/css/style.css
/assets/js/config.js
/assets/js/constants.js
/assets/js/utils.js
/assets/js/navigation.js
/assets/js/animations.js
/assets/js/app.js

Use actual existing project assets and avoid creating duplicate global resources.

11. SEO and URL Structure

Recommended public URLs:

/career/locations/
/career/locations/bengaluru/
/career/locations/chennai/
/career/locations/delhi/
/career/locations/guwahati/
/career/locations/hyderabad/
/career/locations/kolkata/
/career/locations/mumbai/
/career/locations/pune/
/career/locations/uttar-pradesh/
/career/locations/others/

SEO requirements:

* Unique page titles.
* Descriptive meta descriptions.
* Canonical URLs.
* Meaningful heading hierarchy.
* Breadcrumb navigation.
* Relevant internal links.
* Accurate structured data only where applicable.
* Inclusion of published pages in the sitemap.

Avoid thin, duplicated, or automatically generated location pages with no useful local information.

12. Accessibility and Performance

* Use semantic HTML.
* Support keyboard navigation.
* Provide accessible search labels.
* Include alternative text for meaningful images.
* Optimize location imagery.
* Lazy-load non-critical images.
* Avoid unnecessary JavaScript dependencies.
* Provide useful empty states when no jobs are available.
* Ensure mobile and tablet compatibility.

13. Security and Privacy

* Do not expose private candidate information.
* Validate search and filter parameters.
* Escape dynamically rendered content.
* Do not expose internal employer records.
* Use approved APIs for live vacancy data.
* Do not collect precise location data without a clear purpose and appropriate consent.

14. Integration with Other Career Sections

The locations module should connect with:

* Job Listings.
* Job Categories.
* Internship Listings.
* Employer Services.
* Recruitment Services.
* Application Preparation.
* Resume Support.
* Interview Preparation.
* Career Guidance.
* Career Resources.

Use shared navigation and consistent internal URL conventions.

15. Quality Assurance Checklist

* [ ]	Main location directory loads correctly.
* [ ]	All location links resolve.
* [ ]	Location records pass JSON validation.
* [ ]	Duplicate location entries are prevented.
* [ ]	Search and filters work correctly.
* [ ]	Empty search results display useful messages.
* [ ]	Job listings show verified information only.
* [ ]	Mobile layouts work correctly.
* [ ]	Accessibility checks pass.
* [ ]	SEO metadata is unique and accurate.
* [ ]	Sitemap includes published location pages.
* [ ]	No private candidate or employer information is exposed.

16. Implementation Status

This document defines the recommended architecture, content structure, design requirements, and integration expectations.

The directory structure, location pages, data resources, search features, and APIs must be implemented and tested before being described as operational.

Location-specific employment information should be reviewed and updated using reliable sources before publication.

⸻

MedOrbits Global
Career Discovery · Location-Based Opportunities · Employment Guidance · Recruitment Support