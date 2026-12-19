#MedOrbits Career Module — India Locations

**Repository path**: career/locations/india/README.md
**Platform**: MedOrbits Global
**Module**: Career Locations
**Geographic scope**: India
**Status**: Documentation and implementation specification

⸻

1. Purpose

The India Locations section organizes career-related information by Indian states, union territories, cities, and employment regions.

It helps candidates discover location-based:

* Job opportunities.
* Internships.
* Industry and sector information.
* Employer and recruitment services.
* Career guidance.
* Application preparation resources.
* Resume and interview support.

This directory is part of the MedOrbits Career Module and should integrate with the main career locations directory.

2. Scope

The India directory is intended to cover:

1. States and union territories.
2. Major employment cities.
3. Regional employment markets.
4. Location-specific career guidance.
5. Verified job and internship listings.
6. Employer and recruitment information.

Location coverage should expand progressively as reliable content and verified opportunities become available.

3. Recommended Directory Structure

india/
├── README.md
├── index.html
├── states/
│   ├── README.md
│   ├── assam/
│   ├── bihar/
│   ├── delhi/
│   ├── gujarat/
│   ├── haryana/
│   ├── karnataka/
│   ├── kerala/
│   ├── maharashtra/
│   ├── tamil-nadu/
│   ├── telangana/
│   ├── uttar-pradesh/
│   └── west-bengal/
├── cities/
│   ├── README.md
│   ├── bengaluru/
│   ├── chennai/
│   ├── delhi/
│   ├── guwahati/
│   ├── hyderabad/
│   ├── kolkata/
│   ├── mumbai/
│   └── pune/
├── regions/
│   ├── README.md
│   ├── north-india/
│   ├── south-india/
│   ├── east-india/
│   ├── west-india/
│   └── north-east-india/
├── resources/
│   ├── README.md
│   ├── states.json
│   ├── union-territories.json
│   ├── cities.json
│   └── regions.json
└── tests/
    └── README.md

This is a proposed structure. Confirm actual tracked directories and files before implementing links or integrations.

4. Main India Directory

The index.html page should serve as the main discovery page for Indian career locations.

Expected responsibilities:

* Introduce location-based career discovery in India.
* Display supported states and union territories.
* Provide city and regional navigation.
* Support location search.
* Link to relevant career sectors.
* Display verified opportunities when available.
* Connect candidates with MedOrbits career services.

5. Geographic Organization

5.1 States and union territories

Maintain separate, accurate records for India’s states and union territories.

Do not treat cities, states, and union territories as interchangeable geographic entities.

5.2 Cities

City pages should contain relevant employment information, such as:

* Location overview.
* Relevant industries.
* Verified job listings.
* Internship opportunities.
* Employer information.
* Career resources.
* Relocation guidance, where relevant.

5.3 Regions

Regional pages should provide broader geographic discovery.

Recommended regions:

Region	Coverage
North India	Northern states and territories
South India	Southern states and territories
East India	Eastern states
West India	Western states
Northeast India	Northeastern states

Regional classifications should be documented consistently and should not replace official state and union territory records.

6. Location Page Content Standards

Each published location page should provide:

1. Location name and geographic classification.
2. State or union territory.
3. Country.
4. Overview of the local employment market.
5. Relevant employment sectors.
6. Verified job and internship opportunities, if available.
7. Career guidance resources.
8. Related location links.
9. Breadcrumb navigation.
10. Relevant MedOrbits services.

Do not publish fabricated employers, vacancies, salaries, hiring statistics, or recruitment claims.

7. Career Sectors

Location pages may connect with the wider MedOrbits sector directory:

* Aviation.
* Finance.
* Healthcare.
* Hospitality.
* Information technology.
* Logistics.
* Manufacturing.
* Education.
* Retail and customer service.
* Other verified employment sectors.

Only show sectors that are relevant to the location and supported by reliable information.

8. Data Management

Use structured JSON resources for geographic metadata.

Resource	Responsibility
states.json	Indian state records.
union-territories.json	Union territory records.
cities.json	City records and geographic relationships.
regions.json	Regional groupings.

Suggested city record

{
  “id”: “LOC-IN-AS-GHY”,
  “name”: “Guwahati”,
  “slug”: “guwahati”,
  “type”: “city”,
  “stateCode”: “AS”,
  “countryCode”: “IN”,
  “isActive”: true,
  “contentStatus”: “draft”
}

This is an illustrative schema, not a confirmed production database contract.

Data validation rules

* Use stable location identifiers.
* Use consistent state and territory codes.
* Prevent duplicate records.
* Validate geographic relationships.
* Use URL-safe slugs.
* Validate JSON before deployment.
* Separate draft and published content.
* Keep geographic metadata independent from job vacancy data.

9. Search and Navigation

The India directory may support:

* Search by city.
* Search by state or union territory.
* Browse by region.
* Filter by employment sector.
* Filter by job type.
* Navigate between related locations.

Search must handle empty results gracefully and must not expose private employer or candidate information.

10. Design and User Experience

Follow the MedOrbits Career Module design system.

Visual identity: Royal Purple, Aubergine and Antique Gold.

Suggested design tokens:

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

Requirements:

* Responsive layouts.
* Premium tinted backgrounds.
* Readable location cards.
* Accessible search controls.
* Clear navigation hierarchy.
* Consistent typography and spacing.
* No horizontal overflow.
* No broken word wrapping.
* Keyboard accessibility.
* Sufficient text contrast.

Reuse shared MedOrbits assets and styles rather than creating unnecessary duplicates.

11. SEO and URL Conventions

Recommended URL patterns:

/career/locations/india/
/career/locations/india/states/assam/
/career/locations/india/cities/guwahati/
/career/locations/india/cities/kolkata/
/career/locations/india/cities/bengaluru/
/career/locations/india/regions/north-east-india/

SEO requirements:

* Unique page titles and descriptions.
* Canonical URLs.
* Semantic headings.
* Breadcrumb navigation.
* Relevant internal links.
* Accurate structured data where applicable.
* Sitemap inclusion for published pages.

Avoid duplicate or thin location pages created solely for search-engine indexing.

12. Security and Privacy

* Do not commit credentials or API tokens.
* Do not expose private candidate or employer records.
* Validate user-provided search parameters.
* Escape dynamically rendered content.
* Use approved APIs for live vacancy information.
* Collect location-related personal data only when necessary and with appropriate consent.
* Do not expose internal database identifiers unnecessarily.

13. Testing and Quality Assurance

Before publishing changes, verify:

* [ ]	India directory loads correctly.
* [ ]	State and union territory navigation works.
* [ ]	City and region links resolve.
* [ ]	Geographic records are valid.
* [ ]	Duplicate locations are prevented.
* [ ]	Search and filters work.
* [ ]	Empty states are handled.
* [ ]	Only verified opportunities are displayed.
* [ ]	Mobile layouts are responsive.
* [ ]	Accessibility checks pass.
* [ ]	SEO metadata is accurate.
* [ ]	Sitemap includes published pages.
* [ ]	No secrets or private data are committed.

Use the repository root README.md for the authoritative validation and test commands.

14. Maintenance

* Keep geographic records aligned with authoritative administrative information.
* Review location content periodically.
* Remove outdated vacancy information.
* Maintain consistent URL conventions.
* Update documentation when the directory structure changes.
* Add tests when introducing executable behavior.
* Keep changes small and reviewable.

15. Implementation Status

This document describes the intended scope, responsibilities, data organization, and operating practices for the India Career Locations section.

It does not confirm the implementation of individual state pages, city pages, regional pages, APIs, or live job integrations. Verify those features against the actual repository before relying on them in production.

⸻

MedOrbits Global
India Career Locations · Employment Discovery · Career Guidance · Recruitment Support